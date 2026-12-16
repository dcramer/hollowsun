from pathlib import Path
from mathutils.bvhtree import BVHTree
from mathutils import Vector
import sys
sys.path.append(str(Path.cwd()/".venv/lib/python3.12/site-packages"))
import numpy as np
import math

for path in sorted(Path.cwd().glob('*-compact.npz')):
    if Path(str(path)[:-12]+"-ao.npy").is_file():continue
    d=np.load(path)
    v=d['v'];f=d['f']
    bvh=BVHTree.FromPolygons(v.tolist(),f.tolist(),all_triangles=True)
    a,b,c=v[f].transpose(1,0,2)
    face=np.cross(b-a,c-a)
    normal=np.zeros_like(v)
    for idx in range(3):np.add.at(normal,f[:,idx],face)
    normal/=np.maximum(np.linalg.norm(normal,axis=1)[:,None],.00001)
    samples=[]
    for i in range(32):
        h=math.sqrt((i+.5)/32)
        r=math.sqrt(1-h*h)
        samples.append(Vector((math.cos(i*2.39996)*r,math.sin(i*2.39996)*r,h)))
    ao=[]
    for p,n in zip(v,normal):
        point=Vector(p)+Vector(n)*.0024
        basis=Vector(n).to_track_quat('Z','Y')
        occ=0
        for u in samples:
            d=bvh.ray_cast(point,basis@u,.32)[3]
            if d is not None:occ+=(1-d/.32)**2
        ao.append(occ/len(samples))
    np.save(str(path)[:-12]+'-ao.npy',ao)
    print(path.name,np.mean(ao),flush=True)
