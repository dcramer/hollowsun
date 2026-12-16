"""Register one left appendage per form in the concept camera.
We preserve real depth and all back faces. The projected coordinates are
also the UVs for the hand-painted details nearest the camera.
"""
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.optimize import minimize
from scipy.ndimage import distance_transform_edt,binary_dilation
from scipy.sparse.csgraph import connected_components
import fast_simplification, trimesh
from PIL import Image
from pathlib import Path
import sys,base64,json
names=['talons','mandibles','bile','moths','ivory']
art=Path(__file__).resolve().parents[1]/'public/art'

def prepare(name):
    m=trimesh.load(name+'.ply',process=False)
    m.remove_unreferenced_vertices()
    _,idx=connected_components(m.edges_sparse,directed=False)
    large=np.bincount(idx)>len(idx)*.018
    m.update_faces(large[idx[m.faces[:,0]]])
    m.remove_unreferenced_vertices()
    v,f=fast_simplification.simplify(m.vertices,m.faces,target_count=27500,agg=5)
    m=trimesh.Trimesh(v,f)
    if m.volume<0:m.invert()
    return m

def register(m,name):
    ref=np.array(Image.open(art/(name+'.png')))[:,:887]
    mask=ref[:,:,3]>110
    y,x=np.where(mask)
    borders=np.array([x.min(),y.min()])
    spans=np.array([x.max(),y.max()])-borders
    model=np.asarray(m.vertices.T)
    small=mask[::13,::13]
    def transform(a):
        R=Rotation.from_euler('yxz',a,degrees=True).as_matrix()
        projected=R@model
        projected[1]*=-1
        span=np.ptp(projected[:2],axis=1)
        uv=(projected[:2].T-projected[:2].min(1))*spans/span+borders
        return projected,uv,span
    def measure(a):
        _,uv,span=transform(a)
        sample=np.zeros_like(small)
        sample[tuple((uv/13).astype(int).T[::-1])]=1
        sample=binary_dilation(sample)
        return (1-(small&sample).sum()/(small|sample).sum())+.07*abs(np.log(span[0]*spans[1]/(span[1]*spans[0])))
    trials=[(measure([i,j,k]),[i,j,k]) for i in range(-180,180,30) for j in [-90,-60,-30,0,30,60,90] for k in range(-180,180,45)]
    best,a=min(trials)
    for _,angles in sorted(trials)[:5]:
        result=minimize(measure,angles,method='Powell',options={'maxiter':5,'xtol':.35})
        if result.fun<best:best,a=result.fun,result.x
    proj,uv,span=transform(a)
    print(name,round(1-best,4),np.round(a,2),span,flush=True)
    # Propagate edge colour where a horn extends past the alpha contour.
    sample=distance_transform_edt(~mask,return_distances=False,return_indices=True)
    ij=np.rint(uv).astype(int)[:,::-1].T
    rgb=ref[tuple(sample[(slice(None),*ij)])][:,:3]
    depth=(proj[2]-np.median(proj[2]))/np.max(span)
    pos=np.c_[uv[:,0]/887,1-uv[:,1]/887,depth]
    n=len(pos)
    data=np.zeros((n,10),np.uint8)
    data[:,:6]=np.ascontiguousarray(np.rint(pos*26000).astype('<i2')).view(np.uint8).reshape(n,6)
    data[:,6:9]=rgb
    assert np.max(np.abs(pos))<1.26 and n<65536
    return [n,base64.b64encode(data.tobytes()+m.faces.astype('<u2').tobytes()).decode()]

if __name__=='__main__':
    for name in names:
        path=Path(name+'-limb.json')
        if not path.exists() and Path(name+'.ply').exists():
            path.write_text(json.dumps(register(prepare(name),name)))
    if all(Path(n+'-limb.json').exists() for n in names):
        result=[json.loads(Path(n+'-limb.json').read_text()) for n in names]
        (art/'limbs.js').write_text('export default '+json.dumps(result)+'\n')
