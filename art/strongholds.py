"""Bake the two casts per structure role. Run this in the same authoring
checkout as reconstruct.py. Compressed heights and widths are in metres.
The triangle ordering supports bottom-up assembly with matching shadows."""
from pathlib import Path
import sys,json,base64
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.ndimage import maximum_filter
import sites,rig

# The simulation owns height. Match the horizontal envelope to the footprint.
width=[6,2.12,2,3.2,2,2.74]
height=[6.8,2.7,2.35,3.3,2.2,1.23]
def asset(t,k):
    name=rig.names[k]
    m=rig.prepare(k,[76000,42000,46000,50000,50000,36000][k])
    if '--prepare' in sys.argv:return
    # Correct the turntable to face local +Z, retaining a naturally pitched top.
    path=Path(name+'-proj.npy')
    if path.is_file(): R=np.load(path)
    else:
        R=rig.fit_camera(m.vertices,k,0)
        np.save(path,R)
    img,mask,lo,hi=rig.reference(k)
    azimuth=Rotation.from_euler('y',np.arctan2(R[0,2],R[0,0])).as_matrix()
    v=m.vertices@azimuth.T
    v-=(v.min(0)+v.max(0))*.5
    v[:,1]-=v[:,1].min()
    extent=np.ptp(v,axis=0)
    H=1.39 if k==5 and t else height[k]
    W=width[k]
    D=(.98 if t else .65) if k==5 else np.clip(W*extent[2]/extent[0],W*(.32 if k==3 else .64),W*1.13)
    print(name,np.round(extent,2),np.round([W,H,D],2),flush=True)
    # Project the same motifs on the rear. Recompute visibility from that
    # side, so gilding does not shine through overlapping petals or pillars.
    rgb,uv,w=rig.paint(k,m,R,azimuth@R.T,np.zeros(3))
    back=(m.vertices@azimuth.T)*[-1,1,-1]
    camera=R@azimuth.T
    back=back@camera.T
    proj=rig.project(back,lo,hi)
    ij=tuple(np.rint(proj).astype(int)[:,::-1].T)
    facing=((m.vertex_normals@azimuth.T)*[-1,1,-1]@camera.T)[:,2]
    depth=np.full(mask.shape,-10.)
    np.maximum.at(depth,ij,back[:,2])
    valid=(back[:,2]+.095>=maximum_filter(depth,size=7)[ij])&mask[ij]&(facing>.15)&(w<.07)
    uv[valid]=((proj+rig.boxes[k][:2]+np.array([.5,.5]))/[1536,1024])[valid]
    w[valid]=np.clip(facing[valid]*1.31,0,.88)
    rgb[valid]=img[ij][:,:3][valid]
    pos=v/extent*[W,H,D]
    pos[:,1]=np.maximum(0,pos[:,1]-.025)*(H/(H-.025))
    ao=np.load(name+'-ao.npy')
    n=len(v)
    assert n<65536
    stream=np.empty((n,14),np.uint8)
    def pack(values):
        return np.ascontiguousarray(values).view(np.uint8).reshape(n,-1)
    stream[:,:6]=pack(np.rint(pos*4500).astype('<i2'))
    stream[:,6:9]=np.rint(rgb)
    stream[:,9]=np.rint(w*15)+16*np.rint(np.clip(ao*1.4,0,1)*15)
    stream[:,10:14]=pack(np.rint(uv*65535).astype('<u2'))
    # Assemble layers with small offsets at seams between lobes / buttresses.
    xyz=pos[m.faces].mean(1)
    x,y,z=xyz.T
    seam=.019*np.cos(x*13+z*8) if t else .006*np.floor(np.cos(x*6))
    ranks=np.clip(np.floor((y/H+seam)*96),0,95).astype(int)
    limits=(np.bincount(ranks,minlength=96).cumsum()*3).tolist()
    ordered=m.faces[np.argsort(ranks,kind='stable')]
    raw=stream.tobytes()+ordered.astype('<u2').tobytes()
    return [n,H,round(float(D),4),limits,base64.b64encode(raw).decode()]

assets={}
for t in range(2):
    rig.sheet=sites.sheet(t)
    rig.boxes=sites.boxes(t)
    rig.names=[k+str(t) for k in sites.kinds]
    for k,name in enumerate(rig.names):
        if not Path(name+'.ply').exists() and '--prepare' in sys.argv:continue
        assets[name]=asset(t,k)
if '--prepare' not in sys.argv:
    (sites.ROOT/'strongholds.js').write_text('export default '+json.dumps(assets,separators=(',',':'))+'\n')
