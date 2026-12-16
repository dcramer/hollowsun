"""Fit the reference to solid meshes. Authoring units are metres, Y up, -Z forward.
Use the reference colour only where a vertex is actually visible. Project it
onto the opposite flank for bilateral parts and interpolate missing colours
over the surface. Joints are bound in rest space, before packing.
"""
from pathlib import Path
import sys, json, base64
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from scipy.ndimage import distance_transform_edt, maximum_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image
import trimesh
import fast_simplification

ROOT=Path(__file__).resolve().parents[1]/'public/art'
names=['skitter','ravager','spitter','luna','behemoth','knight']
boxes=[(0,107,511,461),(999,6,1535,454),(526,0,982,463),(463,484,1024,1024),(1037,454,1536,1023),(63,464,447,1024)]
height=[.66,1.60,1.63,1.96,3.54,1.94]
sheet=np.asarray(Image.open(ROOT/'sculpts.png'))
def reference(k):
    x,y,r,b=boxes[k]
    rgba=sheet[y:b,x:r]
    mask=rgba[:,:,3]>106
    v,u=np.where(mask)
    return rgba,mask,np.array([u.min(),v.min()]),np.array([u.max(),v.max()])

def prepare(k, target=116000):
    name=names[k]
    path=Path(name+'-compact.npz')
    if path.is_file():
        f=np.load(path)
        return trimesh.Trimesh(f['v'],f['f'],process=False)
    m=trimesh.load(name+'.ply',process=False)
    m.remove_unreferenced_vertices()
    m.update_faces(m.nondegenerate_faces())
    _,idx=connected_components(m.edges_sparse,directed=False)
    large=np.bincount(idx)>max(1200,len(idx)*.007)
    m.update_faces(large[idx[m.faces[:,0]]])
    m.remove_unreferenced_vertices()
    v,f=fast_simplification.simplify(m.vertices,m.faces,target_count=min(target,len(m.faces)-1),agg=5)
    m=trimesh.Trimesh(v,f)
    if m.volume<0:m.invert()
    np.savez(path,v=m.vertices,f=m.faces)
    return m

def project(v,lo,hi):
    uv=v[:,:2]*[1,-1]
    return (uv-uv.min(0))*(hi-lo)/np.ptp(uv,axis=0)+lo

def fit_camera(v,k, yaw=None):
    # Camera fit for scans in their canonical orientation. Search a narrow
    # band around the illustrated angle. Measure both silhouette overlap
    # and mismatch along the outline so paws and horns retain their colour.
    from scipy.ndimage import binary_dilation
    from scipy.optimize import minimize
    rgba,mask,lo,hi=reference(k)
    small=mask[::4,::4]
    if yaw is None:yaw=[-34,-58,-23,0,-32,14][k]
    width=np.ptp(v[:,1])
    def score(angles):
        transform=Rotation.from_euler('yx',angles,degrees=True).as_matrix()
        verts=v@transform.T
        pix=project(verts,lo,hi)*.25
        im=np.zeros((small.shape[0]+1,small.shape[1]+1),bool)
        im[tuple(np.rint(pix).astype(int).T[::-1])]=1
        im=binary_dilation(im)[:-1,:-1]
        return 1-(small&im).sum()/(small|im).sum()
    result=minimize(score,[yaw,0],method='Powell',bounds=[(yaw-22,yaw+22),(-14,9)],
                    options={'xtol':.23,'maxiter':4})
    print('UV registration',names[k],round(1-result.fun,3),result.x.round(2))
    return Rotation.from_euler('yx',result.x,degrees=True).as_matrix()

def inspect(m,k,R):
    # Write a diagnostic point cloud with normals in camera space.
    v=m.vertices@R.T
    n=m.vertex_normals@R.T
    v=(v-v.min(0))/np.ptp(v[:,1])
    print(names[k],len(m.vertices),np.round(v.max(0),3),R.round(3),flush=True)
    np.hstack((v,n)).astype('<f4').tofile(names[k]+'.cloud')

def paint(k,m,R,rotation,center):
    rgba,mask,lo,hi=reference(k)
    world=m.vertices@R.T
    uv=project(world,lo,hi)
    ij=np.rint(uv).astype(int)[:,::-1].T
    depth=np.full(mask.shape,-10.)
    np.maximum.at(depth,tuple(ij),world[:,2])
    z=maximum_filter(depth,size=7)[tuple(ij)]
    visible=(world[:,2]+.073>=z)&(mask[tuple(ij)])
    color=rgba[tuple(ij)][:,:3].astype(float)
    normals=m.vertex_normals@R.T
    facing=normals[:,2]
    visible&=facing>-.21
    # Match the occluded flank in 3D using both position and surface normal.
    local=world@rotation.T-center
    n=normals@rotation.T
    features=np.hstack((local,n*.036))
    reflected=features.copy()
    reflected[:,[0,3]]*=-1
    tree=cKDTree(features[visible])
    distances,candidates=tree.query(reflected,k=4)
    ids=np.flatnonzero(visible)
    reflected_color=np.mean(color[ids[candidates]],1)
    close=~visible&(distances[:,0]<.119)
    color[close]=reflected_color[close]
    confidence=visible|(close&(k!=5))
    _,neighbor=cKDTree(features[confidence]).query(features[~confidence],k=12)
    fill=color[confidence][neighbor].mean(1)
    color[~confidence]=fill*.69+np.array([22,16,16])
    # Avoid a pasted highlight following the viewer. Keep relief on the
    # illuminated front and taper off the projection at extreme angles.
    luminance=color.mean(1,keepdims=True)
    color=color*(.69+.32*np.clip(118/np.maximum(luminance,8),.4,2.7))+4
    weight=np.clip((facing+.025)*1.69,0,1)*visible
    offset=np.array(boxes[k][:2])
    texture=(uv+offset+.5)/[sheet.shape[1],sheet.shape[0]]
    return np.clip(color,0,255),texture,weight

def scan(k):
    m=prepare(k)
    # The hound is authored side-on, the other five subjects face +Z.
    if k==1:m.apply_transform(trimesh.transformations.rotation_matrix(np.pi/2,[0,1,0]))
    path=Path(names[k]+'-proj.npy')
    if path.exists():R=np.load(path)
    else:
        R=fit_camera(m.vertices,k)
        np.save(path,R)
    return m,R
# For each rest pose, define the torso, neck and chains of joints in fractions
# of its measured standing height. Positive Z points towards the face here.
# Legs are stored shoulder, elbow, ankle, toe. The curved forelimb is the
# attack chain on the Skitter. On the Spitter the tail has three hinges.
def rig(k,v):
    joints=[]
    costs=[]
    def anchor(label,parent,p,q,r):
        a,b=np.array(p),np.array(q)
        d=b-a
        u=np.clip(((v-a)@d)/max(d@d,.000001),0,1)
        dist=np.linalg.norm(v-a-u[:,None]*d,axis=1)
        costs.append(dist-r)
        joints.append([label,parent,*a])
        return len(joints)-1
    torso=[
      ((0,.52,-.33),(0,.651,.292),.18),
      ((0,.49,-.342),(0,.699,.247),.232),
      ((0,.27,-.137),(0,.294,.122),.211),
      ((0,.473,0),(0,.684,0),.047),
      ((0,.53,-.213),(0,.621,.17),.256),
      ((0,.36,0),(0,.757,0),.134),
    ][k]
    neck=[
      ((0,.581,.339),(0,.599,.582),.17),
      ((0,.68,.351),(0,.578,.613),.174),
      ((0,.464,.16),(0,.428,.303),.135),
      ((0,.662,0),(0,.793,.045),.048),
      ((0,.525,.278),(0,.512,.511),.166),
      ((0,.812,.014),(0,.92,.031),.075),
    ][k]
    root=anchor('body',-1,*torso)
    head=anchor('head',0,*neck)
    if k in (0,1,4):
        a,b,r=neck
        anchor('jaw',head,(0,b[1]-.087,b[2]-.118),(0,b[1]-.178,b[2]-.02),.067)
    def chain(label,parent,path):
        for j,(a,b) in enumerate(zip(path,path[1:])):
            parent=anchor(label+str(j),parent,a[:3],b[:3],a[3])
    for i in (-1,1):
        lr='l' if i==-1 else 'r'
        if k==0:
            chain('claw'+lr,0,[(i*.282,.536,.352,.082),(i*.445,.466,.553,.075),(i*.372,.054,.756,.038)])
            chain('front'+lr,0,[(i*.137,.57,.158,.092),(i*.232,.285,.166,.058),(i*.281,.086,.254,.067),(i*.289,.046,.388,0)])
            chain('rear'+lr,0,[(i*.115,.516,-.246,.087),(i*.321,.31,-.21,.085),(i*.445,.086,-.424,.056),(i*.453,.03,-.29,0)])
        if k==1:
            chain('front'+lr,0,[(i*.187,.674,.277,.147),(i*.254,.326,.143,.117),(i*.315,.093,.475,.078),(i*.328,.041,.631,0)])
            chain('rear'+lr,0,[(i*.167,.519,-.246,.132),(i*.224,.295,-.287,.108),(i*.243,.097,-.51,.077),(i*.252,.04,-.317,0)])
        if k==2:
            chain('front'+lr,0,[(i*.161,.398,.102,.085),(i*.25,.293,.122,.073),(i*.254,.072,.224,.071),(i*.286,.039,.332,0)])
            chain('rear'+lr,0,[(i*.178,.188,-.147,.084),(i*.351,.322,-.225,.078),(i*.362,.068,-.229,.058),(i*.369,.032,-.108,0)])
        if k==3:
            wing=anchor('wing'+lr,0,(i*.037,.683,0),(i*.439,.706,0),.015)
            anchor('train'+lr,wing,(i*.16,.492,0),(i*.217,.027,0),.049)
            anchor('palp'+lr,head,(i*.021,.783,0),(i*.211,.976,.032),.016)
            anchor('hook'+lr,root,(i*.029,.507,0),(i*.042,.326,.052),.016)
        if k==4:
            chain('front'+lr,0,[(i*.208,.57,.163,.181),(i*.221,.361,.173,.133),(i*.243,.133,.294,.118),(i*.25,.046,.451,0)])
            chain('rear'+lr,0,[(i*.197,.478,-.25,.147),(i*.22,.319,-.265,.109),(i*.201,.106,-.278,.103),(i*.21,.045,-.131,0)])
        if k==5:
            chain('front'+lr,0,[(i*.065,.455,.015,.046),(i*.109,.241,.041,.055),(i*.137,.071,.028,.043),(i*.154,.034,.094,0)])
    if k==0:
        chain('tail',root,[(0,.351,-.286,.072),(.077,.304,-.462,.089),(.333,.176,-.571,.085),(.445,.273,-.703,.08)])
    if k==2:
        chain('tail',root,[(.053,.334,-.264,.081),(.143,.699,-.237,.068),(.07,.928,.061,.065),(0,.756,.311,.066)])
    if k==5:
        anchor('mantle',0,(0,.662,-.087),(-.074,.176,-.123),.05)
    penalty=np.array(costs).T
    x,y,z=v.T
    for j,(label,parent,*pos) in enumerate(joints):
        if label.startswith(('front','rear')):
            penalty[:,j]+=np.maximum(0,y-.54)*.69
        if label.startswith('head'):
            if k==4:penalty[:,j]-=.57*np.clip(z-.218,0,1)
        if label.startswith('claw'):
            penalty[:,j]+=np.maximum(0,.41-z)
        if k==3:
            if label.startswith('wing'):penalty[:,j]=np.where(np.abs(x)>.052,penalty[:,j]*.35,1)
            # The end of each pennant belongs to its own hinge, including
            # tips turned back towards the body after adding camber.
            if label.startswith('train'):
                same_side=(x<0) if label.endswith('l') else (x>0)
                fold=np.clip((.505-y)*7,0,1)*np.clip((abs(x)-.062)*16,0,1)
                fold=np.maximum(fold,np.clip((.378-y)*12,0,1)*np.clip((z+.36)*-6,0,1))
                penalty[:,j]-=same_side*fold*1.8
            if label.startswith('palp'):penalty[:,j]+=np.maximum(0,.797-y)
        if k==5:
            if label.startswith('front'):
                penalty[:,j]+=np.clip((y-.291)*2,0,1)
            if label=='body':penalty[:,j]+=np.clip(.287-y,0,1)
            if label=='mantle':penalty[:,j]+=np.clip((z+.065)*3,0,1)
    return joints,penalty

def smooth_weights(m,penalty,k):
    # Diffuse on connected edges. Two limbs close in space must not
    # influence each other if separated by an air gap.
    from scipy.sparse import diags
    ab=m.edges_unique
    edges=coo_matrix((np.ones(len(ab)),ab.T),shape=(len(m.vertices),)*2).tocsr()
    edges=edges+edges.T
    edges=diags(1/np.maximum(1,np.array(edges.sum(axis=1)).ravel()))@edges
    weights=np.exp(-(penalty-penalty.min(1,keepdims=True))*[64,71,79,138,68,133][k])
    for _ in range(9): weights=(edges@weights)*.78+weights*.22
    ids=np.argsort(-weights,axis=1)[:,:4]
    w=np.take_along_axis(weights,ids,axis=1)
    return ids,w/w.sum(1,keepdims=True)

def export(k,m,R):
    v=m.vertices.copy()
    v-=np.array([0,v[:,1].min(),0])
    v/=np.ptp(v[:,1])
    # Keep the body centered over the collision capsule.
    v[:,0]+=[0,0,0,0,0,.034][k]
    center=np.array([0,m.vertices[:,1].min(),0])
    rgb,uv,w=paint(k,m,R,R.T,center)
    if k==4:
        # Split the tiny bridge at the tips of the tusks and taper each cut.
        x,y,z=v.T
        remove=(y>.981)&(abs(x)<.023)&(z>.18)
        bridge=(x[m.faces].min(1)<0)&(x[m.faces].max(1)>0)&(y[m.faces].min(1)>.915)&(z[m.faces].min(1)>.17)
        faces=m.faces[~(remove[m.faces].any(1)|bridge)]
        v[:,0]+=np.sign(x)*np.clip((y-.793)*.41,0,.093)*(z>.171)
    else:faces=m.faces
    if k==4:v/=v[faces.ravel(),1].max()
    if k==3:
        # Shape each wing in depth with camber and curled trailing lobes.
        x,y,z=v.T
        v[:,2]-=np.abs(x)**1.7*.39+np.maximum(0,.51-y)**2*1.48
    joints,penalty=rig(k,v)
    ids,weights=smooth_weights(m,penalty,k)
    pos=v*height[k]*[-1,1,-1]
    if k==3:pos[:,1]-=.492
    if k==5:
        # Leave the grip and braced gauntlets intact. Everything beyond
        # the forward gauntlet is replaced by the selected equipment.
        x,y,z=v.T
        trim=(x>.177)&(z>.076)&(y>.422)&(y<.665)
        faces=faces[~trim[faces].any(1)]
    for joint in joints:
        joint[2:]=[round(x,5) for x in np.array(joint[2:])*height[k]*[-1,1,-1]]
        if k==3:joint[3]-=.492
    n=len(pos)
    assert n<65536
    stream=np.empty((n,22),np.uint8)
    def pack(values):
        return np.ascontiguousarray(values).view(np.uint8).reshape(n,-1)
    stream[:,:6]=pack(np.rint(pos*7000).astype('<i2'))
    stream[:,6:9]=np.rint(rgb)
    ao=np.load(names[k]+'-ao.npy')
    stream[:,9]=np.rint(w*15)+16*np.rint(np.clip(ao*1.4,0,1)*15)
    stream[:,10:14]=pack(np.rint(uv*65535).astype('<u2'))
    stream[:,14:18]=ids
    stream[:,18:22]=np.rint(weights*255)
    blob=stream.tobytes()+faces.astype('<u2').tobytes()
    return [joints,n,base64.b64encode(blob).decode()]

if __name__=='__main__':
    if '--prepare' in sys.argv:
        for k in range(len(names)):prepare(k)
        sys.exit()
    out=[]
    for k,name in enumerate(names):
        print('binding',name,flush=True)
        out.append(export(k,*scan(k)))
    (ROOT/'casts.js').write_text('export default '+json.dumps(out,separators=(',',':'))+'\n')
