"""Generate the six industrial Vanguard builds. Keep the Brood growth meshes from strongholds.py."""
import sys, struct
from mathutils.bvhtree import BVHTree
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from components import *
import components as geo
from bisect import bisect_right

target=ROOT.parents[1]/'public/art/strongholds.js'
models=json.loads(target.read_text().split('export default ')[1])
b='body'
blue=0x75e5fb
slate=0x536476
rubber=0x1a252f

def box(c,x,y,z,w,h,d,r=.022,a=0):
    slab(b,c,(x,y,z),(w,h,d),r,(0,a,0),3 if c==blue else 0)
def tube(c,y,r,h,n=48,x=0,z=0):
    bonecase(b,c,(x,y-h/2,z),(x,y+h/2,z),r,n=n,coat=3 if c==blue else 0)
def radial(c,a,r,y,w,h,d):
    box(c,r*sin(a),y,r*cos(a),w,h,d,.021,a)
def finish(name,h):
    bm=bmesh.new()
    for pt in geo.verts:bm.verts.new(pt)
    bm.verts.ensure_lookup_table()
    for f in geo.faces:bm.faces.new([bm.verts[i] for i in f])
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.verts.index_update()
    assert len(bm.verts)<65535
    low=min(v.co.y for v in bm.verts)
    ratio=h/(max(v.co.y for v in bm.verts)-low)
    for v in bm.verts:v.co.y=(v.co.y-low)*ratio
    bm.normal_update()
    tree=BVHTree.FromBMesh(bm)
    rays=[V((math.sqrt(1-z*z)*cos(i*2.4),math.sqrt(1-z*z)*sin(i*2.4),z)) for i in range(18) for z in [(i+.5)/9-1]]
    stream=bytearray()
    for v in bm.verts:
        _,c,finish=geo.binding[v.index]
        ao=sum(ray.dot(v.normal) for ray in rays if ray.dot(v.normal)>.02 and tree.ray_cast(v.co+v.normal*.001,ray,.238)[0] is not None)
        stream+=struct.pack('<3h4B2H',*[round(x*4500) for x in v.co],*[(c>>shift)&255 for shift in [16,8,0]],min(14,int(ao*2.69))*16,finish*4096,0)
    triangles=sorted((max(v.co.y for v in f.verts),[v.index for v in f.verts]) for f in bm.faces)
    for _,idx in triangles:stream+=struct.pack('<3H',*idx)
    heights=[y for y,_ in triangles]
    layers=[3*bisect_right(heights,h*(j+1)/96+.00001) for j in range(96)]
    depth=max(v.co.z for v in bm.verts)-min(v.co.z for v in bm.verts)
    print(name,len(bm.verts),len(bm.faces),round(depth,3),flush=True)
    models[name+'0']=[len(bm.verts),h,round(depth,4),layers,base64.b64encode(stream).decode()]
    mesh=bpy.data.meshes.new(name)
    bm.to_mesh(mesh);bm.free()
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(ob)
    ob.rotation_euler.x=pi/2;ob.location.x=[-7,-2.5,0,2.84,5.64,8.7][list(models).index(name+'0')%6]
    colors=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
    for j,(_,c,_) in enumerate(geo.binding):colors.data[j].color_srgb=[((c>>v)&255)/255 for v in [16,8,0]]+[1.]
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    nodes=mat.node_tree.nodes
    vc=nodes.new('ShaderNodeVertexColor');vc.layer_name='Pigment'
    mat.node_tree.links.new(vc.outputs[0],nodes.get('Principled BSDF').inputs[0])
    mesh.materials.append(mat)
    for f in mesh.polygons:f.use_smooth=True

def piston(x,z,y,h,r):
    tube(trim,y,r*.7,h,18,x,z)
    for s in [-1,1]:
        tube(joint,y+s*h*.349,r,h*.33,18,x,z)
        tube(orange,y+s*h*.217,r*1.021,h*.057,18,x,z)
        tube(slate,y+s*h*.474,r*1.06,h*.03,18,x,z)
def base(r,y=.32):
    begin()
    for j,c in enumerate([rubber,slate,black,white]):
        tube(c,(j+.5)*y*.25,r*(1-j*.046),y*.252)
    for j in range(24):
        a=j*pi/12
        radial(orange if j%3==0 else graphite,a,r*.891,y*.688,.194*r,y*.627,.171*r)
        radial(trim,a,r*.887,y*.99,r*.075,y*.072,.088*r)
        radial(black,a,r*.839,y*.59,r*.095,y*.46,.134*r)
def core():
    base(2.88,.65)
    for c,y,r,h in [(slate,2.31,1.944,3.66),(white,4.13,2.35,.51),(joint,4.56,2.287,.38),(orange,4.826,2.056,.183),(slate,5.166,1.824,.58),(black,5.588,1.384,.399),(trim,5.921,1.66,.241),(graphite,6.149,1.28,.214),(blue,6.353,.65,.288),(white,6.63,.91,.19)]:tube(c,y,r,h,64)
    for j in range(12):
        a=j*pi/6
        x=2.556*sin(a);z=2.556*cos(a)
        radial(joint,a,2.12,2.27,1.072,3.387,.62)
        radial(white,a,2.36,2.047,.996,2.73,.33)
        radial(rubber,a,2.562,2.91,.856,.723,.146)
        for i in range(6):radial(graphite,a,2.639,2.636+i*.095,.735,.052,.071)
        radial(orange,a,2.533,1.053,.975,.368,.084)
        radial(trim,a,2.457,3.626,.897,.376,.237)
        radial(blue,a,2.582,3.598,.623,.055,.051)
        radial(joint,a,2.263,4.287,.922,.614,.462)
        radial(blue,a,2.501,4.318,.582,.119,.024)
        radial(white,a,1.747,5.157,.611,.574,.532)
        if j%2==0:
            piston(x,z,2.26,3.29,.198)
            tube(black,5.371,.083,2.649,12,.7*x,.7*z)
            tube(orange,6.649,.115,.187,12,.7*x,.7*z)
    finish('core',6.8)
def drill():
    base(1.065)
    for j in range(13):
        tube([slate,black,graphite,trim][j%4],.42+j*.124,.539-j*.011,.138)
    for j in range(6):
        a=pi*j/3
        piston(.713*sin(a),.713*cos(a),1.077,1.537,.122)
        radial(white,a,.736,.576,.389,.557,.41)
        radial(orange,a,.732,.804,.401,.127,.428)
        radial(white,a,.61,1.91,.425,.556,.439)
        radial(joint,a,.833,1.91,.215,.459,.064)
    for y,r,h,c in [(2.131,.801,.17,slate),(2.296,.66,.154,rubber),(2.436,.492,.168,orange),(2.581,.252,.241,joint)]:tube(c,y,r,h)
    for j in range(12):
        a=j*pi/6
        for k in range(3):
            radial(slate,a,.441,1.202+.061*k,.226,.043,.088)
    finish('tap',2.7)
def turret():
    base(.904)
    tube(joint,.738,.352,.941)
    for j in range(8):
        a=j*pi/4
        piston(.516*sin(a),.516*cos(a),.703,.807,.101)
        radial(white,a,.634,.443,.248,.329,.22)
    tube(slate,1.153,.649,.279)
    tube(orange,1.258,.664,.06)
    box(black,0,1.68,0,1.456,.683,.882,.111)
    for s in [-1,1]:
        box(white,.644*s,1.666,0,.333,.722,1.107,.092)
        box(orange,.644*s,1.666,.122,.35,.735,.146)
        for y in [1.552,1.804]:
            x=s*.339
            bonecase(b,black,(x,y,.25),(x,y,1.025),.116)
            for j in range(7):bonecase(b,slate,(x,y,.454+j*.08),(x,y,.491+j*.08),.122)
            bonecase(b,black,(x,y,1.024),(x,y,1.055),.076)
    box(trim,0,2.051,0,.741,.361,.491)
    box(black,0,2.136,.233,.625,.236,.102)
    box(blue,0,2.136,.294,.45,.111,.026)
    for s in [-1,1]:
        for j in range(6):
            box(black,s*.831,1.678,-.44+j*.076,.066,.337,.049)
            box(trim,s*.837,1.394,-.44+j*.076,.061,.081,.044)
            box(slate,s*.311,1.49+j*.061,-.461,.516,.031,.092)
    finish('sentry',2.35)
def gate():
    base(1.372)
    for s in [-1,1]:
        box(joint,s*.99,1.552,0,.527,2.532,.84,.082)
        piston(s*1.158,.405,1.465,2.221,.126)
        for j in range(9):
            y=.441+j*.261
            box(white if j!=2 else orange,s*.99,y,0,.457,.236,1.078)
            box(black,s*.822,y,.51,.101,.151,.104)
            box(blue,s*.792,y,.567,.046,.132,.03)
        box(slate,s*.776,2.777,0,.721,.44,1.011,.083)
        for j in range(5):
            arc(b,graphite,(s*1.146,.551,.021+j*.069),(s*1.816,.821,.061+j*.069),(s*1.169,2.35,.051+j*.069),.043,.038)
    box(white,0,3.084,0,1.881,.391,1.027,.092)
    box(black,0,3.084,.491,1.251,.286,.101)
    for j in range(6):box(blue,(j-2.5)*.139,3.084,.552,.083,.153,.024)
    for side in [-1,1]:
        for sign in [-1,1]:
            piston(.88*side,sign*.597,1.676,2.15,.091)
            for j in range(6):
                box(joint,side*1.121,1.27+j*.136,sign*.548,.125,.088,.072)
    for j in range(8):box(slate,(j-3.5)*.151,3.291,0,.082,.038,.76)
    finish('gate',3.3)
def rack():
    base(1.117)
    box(black,0,1.151,-.147,1.842,1.77,1.181,.087)
    box(graphite,0,1.148,.463,1.481,1.291,.364,.067)
    for s in [-1,1]:
        box(white,s*.817,1.223,-.016,.371,1.732,1.461,.084)
        piston(.901*s,.697,1.113,1.561,.113)
        box(orange,s*.817,1.53,-.014,.394,.228,1.462)
        box(joint,s*.817,.951,-.748,.267,.584,.063)
        for i in range(6):box(slate,s*.817,.742+i*.083,-.794,.185,.046,.079)
    box(white,0,2.014,-.031,1.897,.369,1.512,.073)
    box(black,0,2.001,-.777,1.385,.231,.177)
    box(blue,0,2.027,-.879,1.05,.057,.026)
    for i in range(4):
        box(joint,0,.631+i*.274,.64,1.297,.238,.092)
        box(trim,0,.631+i*.274,.698,.46,.07,.041)
    for s in [-1,1]:
        piston(.931*s,-.586,1.181,1.764,.098)
        for j in range(6):
            z=(j-2.5)*.19
            box(black,1.014*s,1.208,z,.061,.484,.128)
            box(slate,1.046*s,1.208,z,.041,.418,.081)
            box(trim,1.014*s,1.777,z,.048,.164,.102)
            box(slate,1.014*s,.669,z,.048,.239,.141)
            box(black,s*.726,2.203,z,.19,.035,.121)
            box(trim,s*.512,2.202,z,.168,.047,.127)
        arc(b,joint,(s*.763,1.847,.679),(s*.95,1.344,1.279),(s*.857,.264,.69),.043,.061)
        for t in range(3):
            tube(trim,.333,.071,.291,16,s*.964,(t-1)*.28)
            tube(orange,.331,.076,.071,16,s*.964,(t-1)*.28)
    for j in range(14):box(joint,(j-6.5)*.054,2.192,-.401,.033,.083,.477)
    finish('well',2.2)
def shield():
    begin()
    box(joint,0,.537,0,2.744,.97,.31)
    for j in range(8):
        x=(j-3.5)*.341
        for s in [-1,1]:
            box(white,x,.591,.18*s,.328,1.071,.141)
            box(orange,x,.861,.18*s,.329,.165,.156)
            box(black,x,.517,.26*s,.171,.337,.061)
            for t in range(5):box(graphite,x,.402+t*.061,.296*s,.152,.029,.026,.007)
            for t in [-1,1]:
                for h in [.211,1.047]:
                    bonecase(b,slate,(x+t*.089,h,.23*s),(x+t*.089,h,.273*s),.022,n=10)
            box(slate,x,1.131,.303*s,.212,.102,.033)
            box(orange,x,1.134,.314*s,.149,.067,.041)
            box(black,x,.295,.261*s,.206,.045,.039)
            box(slate,x,.766,.251*s,.209,.031,.031)
            box(black,x,.696,.263*s,.146,.03,.038)
            box(slate,x,.062,.167*s,.336,.123,.316)
            box(joint,x,1.139,.142*s,.333,.182,.299)
    finish('cover',1.23)
core();drill();turret();gate();rack();shield()
target.write_text('export default '+json.dumps(models,separators=(',',':'))+'\n')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Outposts.blend'),compress=True)
