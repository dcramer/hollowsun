from math import cos, sin
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Bake short-range occlusion into the mesh in its neutral pose. Short rays
# keep the bent leg joints mobile without painting their shadow on the torso.
def bake(bm):
    bm.normal_update()
    tree=BVHTree.FromBMesh(bm)
    samples=28
    unit=[]
    for i in range(samples):
        z=((i+.5)/samples)**.5
        radius=(1-z*z)**.5
        theta=2.399963*i
        unit.append(Vector((cos(theta)*radius,sin(theta)*radius,z)))
    for v in bm.verts:
        n=v.normal
        orient=n.to_track_quat('Z','Y')
        p=v.co+n*.003
        occlusion=0
        for direction in unit:
            hit=tree.ray_cast(p,orient@direction,.28)[3]
            if hit!=None:
                occlusion+=(1-hit/.28)**2
        yield round(127*occlusion/samples)

