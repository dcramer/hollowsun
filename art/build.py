"""blender --background --factory-startup --python art/build.py
Knights of the buried sun. All authoring coordinates in game space (+Y up).
Export a palette-indexed triangle stream for the game's static mesh batcher.
"""
import bpy, bmesh, json
from mathutils import Vector, Euler
from pathlib import Path

import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from occlusion import bake

import base64
from struct import pack

out = Path(__file__).resolve().parents[1] / 'public' / 'art' / 'meshes.js'
assets = {}
BLACK, IRON, STEEL, WHITE, YELLOW, TEAM, LIGHT, CLOTH, RUST, GOLD = range(10)
bm = bmesh.new()

def finish(name):
    global bm
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.verts.index_update()
    blob=bytearray()
    # Each component uses one material. Share the vertex stream across each
    # indexed triangle, including its baked occlusion and its finish.
    for v,ao in zip(bm.verts,bake(bm)):
        mat=v.link_faces[0].material_index
        blob+=pack('<hhhBB',*[round(x*10000) for x in v.co],mat,ao)
    assert len(bm.verts)<65536
    for face in bm.faces:
        blob+=pack('<HHH',*[v.index for v in face.verts])
    assets[name]=[len(bm.verts),base64.b64encode(blob).decode('ascii')]
    print(name,len(bm.verts),len(bm.faces))
    bm.free()
    bm = bmesh.new()

def part(color,x,y,z,w,h,d,edge=.16,rx=0,ry=0,rz=0,taper=1,shear=0,shape='box'):
    piece=bmesh.new()
    if shape=='box':
        bmesh.ops.create_cube(piece,size=1)
    elif shape=='ball':
        bmesh.ops.create_icosphere(piece,subdivisions=3,radius=.5)
    else:
        bmesh.ops.create_cone(piece,cap_ends=True,segments=24,radius1=.5,radius2=.5,depth=1)
    for v in piece.verts:
        u=v.co.y+.5
        v.co=Vector((v.co.x*w*(1+(taper-1)*u),v.co.y*h,v.co.z*d+shear*u))
    if edge and shape!='ball':
        bmesh.ops.bevel(piece,geom=list(piece.edges)+list(piece.verts),offset=min(w,h,d)*edge,segments=3,affect='EDGES',clamp_overlap=True)
    transform=Euler((rx,ry,rz)).to_matrix()
    verts={v:bm.verts.new(transform@v.co+Vector((x,y,z))) for v in piece.verts}
    for f in piece.faces:
        face=bm.faces.new([verts[v] for v in f.verts])
        face.material_index=color
    piece.free()

# Carved curved claws. Control points and the profile are in model space.
def hook(color,a,b,c,radius,segments=7):
    from math import sin,cos,pi
    a,b,c=map(Vector,(a,b,c))
    prev=None
    for j in range(segments+1):
        t=j/segments
        center=a*(1-t)**2+b*2*t*(1-t)+c*t*t
        tangent=((b-a)*(1-t)+(c-b)*t).normalized()
        axis=tangent.cross(Vector((1,0,0))).normalized()
        side=tangent.cross(axis)
        radius_at=radius*((1-t)**.72+.018)
        ring=[]
        for i in range(7):
            angle=i*pi*2/7
            ring.append(bm.verts.new(center+radius_at*(axis*cos(angle)+side*sin(angle)*.66)))
        if prev:
            for i in range(7):
                face=bm.faces.new([prev[i-1],prev[i],ring[i],ring[i-1]])
                face.material_index=GOLD if j==segments else color
        prev=ring

from math import sin,cos,pi

def jewel(c,x,y,z,w,h,d,**args):
    part(c,x,y,z,w,h,d,shape='ball',**args)

def stud(c,x,y,z,r):
    # Tiny raised rivets on a shallow six-sided base
    ring=[]
    for j in range(6):
        u=j*pi/3
        ring.append(bm.verts.new((x+r*cos(u),y+r*sin(u),z)))
    tip=bm.verts.new((x,y,z-r*.98))
    for j in range(6):
        bm.faces.new((ring[j],ring[j-1],tip)).material_index=c

def halo(r,y,z,thickness,c,x=0,n=30):
    prev=None
    for i in range(n+1):
        angle=i*2*pi/n
        u,v=sin(angle),cos(angle)
        ring=[]
        for j in range(5):
            a=j*2*pi/5
            R=r+thickness*cos(a)
            ring.append(bm.verts.new((x+R*u,y+R*v,z+sin(a)*thickness)))
        if prev:
            for j in range(5):
                face=bm.faces.new([prev[j-1],ring[j-1],ring[j],prev[j]])
                face.material_index=c
        prev=ring

# Weapon, field module and belt fittings are independent of the soldier mesh.
def lengthwise(c,x,y,z,r,length):
    part(c,x,y,z,r,r,length,edge=.045,shape='tube')

# Trace into the actual rest meshes so each row of spines follows the
# animal's back. Export in bind space and attach by joint name.
from struct import iter_unpack
from mathutils.bvhtree import BVHTree
casts=json.loads((out.parent/'casts.js').read_text().split('export default')[1].strip().rstrip(';'))
HORN,EBON,BLOOD,RESIN=10,11,12,13

def barb(a,control,end,radius,tip=HORN,base=EBON,sections=15):
    a,c,b=map(Vector,(a,control,end))
    prev=None
    for j in range(sections+1):
        t=j/sections
        center=a*(1-t)**2+c*2*t*(1-t)+b*t*t
        tangent=(c-a+(a+b-2*c)*t).normalized()
        width=tangent.orthogonal().normalized() if not prev else axis
        axis=(width-tangent*width.dot(tangent)).normalized()
        side=tangent.cross(axis)
        ring=[]
        for i in range(12):
            theta=pi*i/6
            rib=(1+.124*cos(4*theta))*(1+.078*sin(t*40)*(1-t))
            r=radius*rib*((1-t)**.8+.009)
            ring.append(bm.verts.new(center+axis*(cos(theta)*r)+side*(sin(theta)*r*.63)))
        if prev:
            for i in range(12):
                face=bm.faces.new([prev[i-1],prev[i],ring[i],ring[i-1]])
                face.material_index=base if t<.42 else tip if t>.67 else RUST
        prev=ring

for k,(bones,n,encoded) in enumerate(casts[:5]):
    raw=base64.b64decode(encoded)
    verts=[tuple(c/7000 for c in xyz) for xyz in iter_unpack('<hhh16x',raw[:n*22])]
    tree=BVHTree.FromPolygons(verts,list(iter_unpack('<HHH',raw[n*22:])),all_triangles=True)
    def top(x,z):
        return tree.ray_cast((x,4,z),(0,-1,0))[0]
    def face(x,y):
        return tree.ray_cast((x,y,-4),(0,0,1))[0]
    # Layer paired vanes over the two heavy predators' shoulder blades.
    if k in (0,1,4):
        scale=[.415,1,0,0,2.03][k]
        for sign in [-1,1]:
            for j in range(8):
                z=scale*(-.285+.119*j)
                x=sign*scale*(.295+.028*sin(j*.74))*(1.34 if k==4 else 1)
                p=top(x,z)
                if not p or p.y/scale<.98:continue
                size=scale*(1-.052*j)
                p.y-=.072*size
                length=(.21 if k==4 else .282)*size
                barb(p,p+Vector((sign*.051*size,length,.124*size)),
                     p+Vector((sign*.173*size,length*.84,.384*size)),.076*size,
                     tip=HORN if j%3!=1 else EBON)
            # Smaller row of backward pointing barbs along the flank.
            for j in range(5):
                x=sign*scale*(.382+.031*cos(j))*(1.28 if k==4 else 1)
                p=top(x,scale*(-.232+j*.164))
                if not p or p.y/scale<.98:continue
                p.y-=.055*scale
                barb(p,p+Vector((sign*.12,.19,.108))*scale,p+Vector((sign*.199,.1,.273))*scale,.052*scale,EBON,BLOOD)
        finish(str(k)+'body')
        # Irregular cheek fangs and polished, deep-set eyes. These have
        # no emissive material, including on the smallest climber.
        for sign in [-1,1]:
            for j in range(3):
                p=face(sign*scale*(.114+.029*j),scale*(1.097+.023*j))
                if not p:continue
                p.z+=.004*scale
                r=(.057-.009*j)*scale
                jewel(EBON,*p,r*1.75,r,r*1.56)
                p.z-=r*.33
                jewel(BLOOD,*p,r*1.25,r*.69,r*1.12)
                p.z-=r*.5
                jewel(RESIN,*p,r*.41,r*.43,r*.36)
            for j in range(4):
                p=face(sign*scale*(.094+.026*j),scale*(.944+j*.04))
                if not p:continue
                p.z+=.039*scale
                length=(.239-.031*j)*scale
                barb(p,p+Vector((.063*sign,-.061,-.151))*scale,
                     p+Vector((-.04*sign*scale,-length,-.124*scale)),.035*scale,HORN,IRON)
        finish(str(k)+'head')
    if k==2:
        for sign in [-1,1]:
            for j in range(7):
                p=face(sign*(.119+.033*j),.481+.052*j+.046*cos(j*1.33))
                if not p:continue
                r=.046+.017*sin(j*3.4)
                jewel(RUST,*p,r*1.5,r*1.95,r*1.6)
                p.z-=r*.28
                jewel(RESIN,*p,r,r*1.52,r*1.49)
                barb(p,p+Vector((sign*.058,.036,-.085)),p+Vector((sign*.14,-.1,-.122)),.017,EBON)
        finish('2head')
    if k==3:
        for sign,lr in [(1,'l'),(-1,'r')]:
            # Fine branched antennae silhouetted against the wing.
            start=Vector((sign*.04,1.021,.025))
            mid=Vector((sign*.19,1.465,-.092))
            end=Vector((sign*.525,1.572,-.06))
            barb(start,mid,end,.017,EBON,IRON)
            for j in range(18):
                t=.115+j*.045
                p=start*(1-t)**2+2*mid*t*(1-t)+end*t*t
                barb(p,p+Vector((sign*.056,.002,-.034)),p+Vector((sign*.098,.045,-.04)),.006,HORN,EBON,6)
            finish('3palp'+lr)

for u in range(5):
    x=-.332
    c=[TEAM,YELLOW,WHITE,BLACK,RUST][u]
    part(IRON,x,1.36,0,.081,.154,.173,.21)
    if u==0:
        for j in range(3):
            hook(STEEL,(x,1.34,.013),(x-.12,1.39,.024),(x-.124-j*.038,1.44+.046*j,.16),.034)
    if u==1:
        for j in range(4):
            part(YELLOW,x-.009*j,1.2+.064*j,0,.057,.14,.258,.12,rz=-.19)
    if u==2:
        for a,b in [(.049,.244),(.231,.048)]:
            part(WHITE,x-.02,1.372,-.168,a,b,.038,.09)
    if u==3:
        for j in range(3):
            halo(.076-.015*j,1.426,-.114-.03*j,.011,STEEL,x-.04)
            part(YELLOW,x-.043*j,1.56,.052,.019,.344+j*.06,.021,.11)
    if u==4:
        halo(.261,1.695,.171,.016,YELLOW)
        for j in range(15):
            a=(j-7)*.263
            part(GOLD,.265*sin(a),1.695+.265*cos(a),.168,.023,.117,.018,.09,rz=-a,taper=.12)
    jewel(c,x-.025,1.379,-.112,.121,.12,.076)
    halo(.052,1.379,-.14,.006,YELLOW,x-.025,48)
    halo(.042,1.379,-.147,.002,GOLD,x-.025,48)
    for i in range(12):
        a=i*pi/6
        stud(GOLD,x-.025+.05*sin(a),1.379+.05*cos(a),-.148,.003)
    stud(GOLD,x-.025,1.379,-.151,.012)
    finish('module'+str(u))
for gear in ['capacitor','jump','lance']:
    for i in [-1,1]:
        if gear=='capacitor':
            for j in range(3):
                x=i*(.16+.062*j)
                part(IRON,x,.95,-.21,.061,.169,.091,.115)
                part(YELLOW,x,1.01,-.21,.061,.05,.094,.124)
        if gear=='jump':
            for j in range(5):
                hook(WHITE,(i*.16,1.366,.198),(i*.49,1.721,.297),(i*(.912-.072*j),1.46+.125*j,.421),.059,12)
        if gear=='lance':
            for j in range(3):
                lengthwise(RUST,.082+i*.063,1.357,-.734-j*.019,.067,.026)
                stud(GOLD,.082+i*.063,1.357,-.783,.023)
    finish(gear)

out.write_text('export default '+json.dumps(assets,separators=(',',':'))+'\n',encoding='utf8')
