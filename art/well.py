"""Model the solar well. Rebuild with blender -b --factory-startup -P art/well.py.
With -- --save the radial arrays remain editable in art/Well.blend.
"""
import bpy, bmesh, sys, json, base64, struct
from math import pi, sin, cos, tau
from mathutils import Vector
from pathlib import Path

root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
palette = {'ash':0x8e8477, 'soot':0x272422, 'slate':0x514c4a, 'brass':0xa57b4c,
           'gold':0xe0b574, 'iron':0x554035, 'enamel':0x293535, 'glass':0xff8c42,
           'ivory':0xb7a077, 'ruby':0x763521, 'horn':0x6b4034}
mats = []
for name, tint in palette.items():
    m = bpy.data.materials.new(name)
    m.diffuse_color = [(((tint >> j)&255)/255)**2.2 for j in (16,8,0)] + [1]
    mats.append(m)
data = {}
verts, faces, tones = [], [], []

def join(points, polys, tint):
    n = len(verts)
    verts.extend(points)
    faces.extend([[n+i for i in face] for face in polys])
    tones.extend([list(palette).index(tint)]*len(polys))

def band(path, tint, sides=8, close=False):
    # Each section has independent width and depth. Transport the local
    # horizontal axis around curves to keep the crest of the rib continuous.
    xyz = [Vector(p[:3]) for p in path]
    rows, polys = [], []
    axis = None
    for i,(p,v) in enumerate(zip(path,xyz)):
        d = (xyz[min(i+1,len(path)-1)] - xyz[max(i-1,0)]).normalized()
        if axis is None: axis = Vector((0,0,1)) if abs(d.z)<.9 else Vector((0,1,0))
        cross = d.cross(axis).normalized()
        axis = cross.cross(d).normalized()
        for j in range(sides):
            a = tau*j/sides
            rows.append(v+cross*(cos(a)*p[3])+axis*(sin(a)*p[-1]))
        if i or close:
            for j in range(sides):
                a = (i-1)%len(path)*sides
                b = i*sides
                k = (j+1)%sides
                polys.append((a+j,a+k,b+k,b+j))
    if not close:
        polys.extend([list(range(sides)), list(range(len(rows)-sides,len(rows)))])
    join(rows,polys,tint)

def lathe(profile, tint, start=-pi/12, end=pi/12, steps=8):
    n = len(profile)
    xyz, faces = [], []
    for j in range(steps+1):
        a = start+(end-start)*j/steps
        xyz.extend((r*cos(a),r*sin(a),z) for r,z in profile)
        if j:
            for k in range(n):
                x = (j-1)*n
                y = (k+1)%n
                faces.append((x+k,x+y,x+n+y,x+n+k))
    faces.extend([list(range(n)),list(range(steps*n,(steps+1)*n))])
    join(xyz,faces,tint)

def rail(r,h,w,t,tint='brass',a=pi/12,steps=8):
    lathe([(r-w,h-t),(r+w,h-t),(r+w,h),(r+w*.75,h+t),(r-w*.78,h+t),(r-w,h)],tint,-a,a,steps)

def leaf(path, tint, height):
    # Chased keel with a folded centre ridge.
    pts, polys = [], []
    for j,(x,y,z,w) in enumerate(path):
        pts.extend([(x,y-w,z),(x,y,z+height),(x,y+w,z),(x,y,z-.013)])
        if j:
            a=4*(j-1)
            for k in range(4):
                h=a+(k+1)%4
                polys.append((a+k,h,h+4,a+4+k))
    polys.extend([[0,1,2,3],list(range(len(pts)-4,len(pts)))])
    join(pts,polys,tint)

def bead(x,y,z,r,tint='gold'):
    band([(x,y,z-r*.7,r*.62),(x,y,z,r),(x,y,z+r*.72,r*.61),(x,y,z+r*.92,r*.26)],tint,7)

def finish(name,count,bevel=0,angle=0):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    for mat in mats: me.materials.append(mat)
    for f,tone in zip(me.polygons,tones): f.material_index=tone
    bm=bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    if bevel:
        edges=[e for e in bm.edges if e.is_manifold and e.calc_face_angle()>.85 and e.calc_length()>.055]
        bmesh.ops.bevel(bm,geom=edges,offset=bevel,segments=1,affect='EDGES',clamp_overlap=True)
    for f in bm.faces: f.smooth=True
    for e in bm.edges:
        e.smooth=e.is_manifold and e.calc_face_angle()<.96
    bm.to_mesh(me)
    bm.free()
    me.update()
    obj=bpy.data.objects.new(name,me)
    bpy.context.collection.objects.link(obj)
    for i in range(count):
        piece=obj
        if i:
            piece=obj.copy()
            bpy.context.collection.objects.link(piece)
        piece.rotation_euler.z=tau*i/count+angle
    me.calc_loop_triangles()
    if hasattr(me,'calc_normals_split'):
        me.use_auto_smooth=True
        me.calc_normals_split()
    lookup, idx = {}, bytearray()
    for tri in me.loop_triangles:
        for loop in tri.loops:
            v=me.loops[loop]
            x,y,z=me.vertices[v.vertex_index].co
            a,b,c=v.normal
            key=struct.pack('<3h3bB',*[round(u*8000) for u in (x,z,-y)],
                            *[round(127*u) for u in (a,c,-b)],tri.material_index)
            idx.extend(struct.pack('<H',lookup.setdefault(key,len(lookup))))
    buf=b''.join(lookup.keys())+idx
    data[name]=[count,angle,len(lookup),base64.b64encode(buf).decode()]
    print(name,len(lookup),len(idx)*count//6,flush=True)
    verts.clear()
    faces.clear()
    tones.clear()

# Broken paving, keyed voussoirs, a sunk grille and a double rose window.
lathe([(.015,-.01),(1.95,-.01),(1.92,.036),(.71,.082),(.36,.054),(.015,.046)],'soot')
lathe([(1.88,.003),(2.29,.003),(2.26,.031),(2.19,.057),(1.96,.056),(1.88,.029)],'ash',-.258,.258)
lathe([(.96,.025),(1.87,.022),(1.83,.066),(.96,.09)],'enamel',-.254,.254)
for r,z,w,d,t in [(2.24,.03,.012,.009,'brass'),(2.12,.052,.008,.009,'iron'),(1.96,.05,.018,.012,'gold'),
    (1.87,.062,.047,.018,'iron'),(1.83,.08,.01,.015,'gold'),(1.79,.069,.012,.008,'brass'),
    (1.02,.09,.047,.028,'iron'),(.94,.107,.023,.012,'gold'),(.85,.119,.05,.047,'brass'),
    (.76,.149,.016,.016,'gold'),(.56,.101,.02,.017,'brass'),(.33,.087,.027,.018,'gold')]:
    rail(r,z,w,d,t)
for sign in (-1,1):
    def rib(path,r,t='brass'):
        band([(x,sign*y,z,r) for x,y,z in path],t,6)
    rib([(1.01,.004,.111),(1.14,.164,.112),(1.29,.253,.109),(1.47,.244,.103),
        (1.59,.181,.096),(1.773,0,.089)],.026)
    rib([(1.14,.006,.117),(1.27,.135,.119),(1.37,.147,.113),(1.49,.129,.107),
        (1.55,.065,.1),(1.54,.012,.099),(1.485,.023,.105),(1.487,.055,.109)],.013,'gold')
    rib([(.33,.025,.106),(.48,.092,.132),(.68,.135,.148),(.789,.18,.161)],.013)
    for j in range(3):
        a=.064+j*.079
        bead(1.872*cos(a),sign*1.872*sin(a),.088,.016)
    leaf([(1.72,sign*.31,.076,.007),(1.44,sign*.306,.092,.038),(1.18,sign*.26,.113,.012)],'brass',.021)
leaf([(1.08,0,.09,.012),(1.29,0,.098,.065),(1.44,0,.099,.014)],'ivory',.025)
leaf([(1.86,0,.083,.012),(2.018,0,.083,.081),(2.35,0,.014,.003)],'brass',.024)
bead(2.018,0,.114,.041,'ruby')
rail(.667,.087,.066,.006,'glass',.063,4)
rail(1.881,.084,.024,.007,'glass',.032,3)
rail(.208,.066,.089,.009,'glass')
finish('rose',12)

# Openwork supports and scalloped stone corbels.
for r,h,w,d,t in [(.632,.14,.096,.054,'iron'),(.618,.242,.069,.047,'brass'),(.584,.303,.044,.05,'soot'),
                  (.554,.359,.051,.013,'gold'),(.532,.392,.04,.025,'slate')]:
    rail(r,h,w,d,t)
for sign in (-1,1):
    band([(.977,sign*.171,.104,.037),(.78,sign*.136,.201,.055),(.644,sign*.092,.394,.04),
          (.666,sign*.055,.561,.034),(.794,sign*.03,.669,.021),(.806,sign*.023,.858,.001)],'gold')
    band([(.54,sign*.109,.271,.019),(.449,sign*.094,.399,.034),(.4,sign*.062,.542,.02),
          (.34,sign*.006,.598,.001)],'brass')
    band([(.84,sign*.118,.18,.019),(.917,sign*.123,.299,.017),(.904,sign*.113,.392,.013),
          (.853,sign*.087,.425,.018),(.821,sign*.079,.382,.009)],'brass',6)
    bead(.865,sign*.111,.354,.032,'ivory')
band([(1.047,0,.075,.088,.061),(.827,0,.215,.111,.093),(.695,0,.484,.089,.096),
      (.721,0,.59,.065,.067),(.777,0,.748,.028,.028),(.726,0,.919,.002,.002)],'slate',10)
band([(1.1,0,.113,.024),(.927,0,.226,.043),(.81,0,.495,.03),(.787,0,.59,.015),(.8,0,.69,.003)],'gold')
band([(.522,0,.4,.043),(.483,0,.494,.051),(.45,0,.632,.019),(.498,0,.702,.001)],'iron')
bead(.795,0,.567,.052)
bead(.831,0,.572,.032,'ruby')
finish('claw',12,.004)
# The two pierced astronomical bands turn independently on their axes.
rail(.478,0,.022,.041,'iron')
rail(.502,0,.004,.011,'glass')
for sign in (-1,1):
    rail(.485,sign*.035,.021,.009,'gold')
    bead(.498,sign*.054,0,.013)
    band([(.483,0,sign*.026,.021),(.502,0,sign*.074,.014),(.482,0,sign*.117,.002)],'brass',6)
leaf([(.494,0,0,.023),(.535,0,0,.026),(.59,0,0,.002)],'gold',.014)
bead(.515,0,0,.018,'ruby')
finish('orbit',12)
# Six load-bearing jaws lock the drill to the paving.
for sign in [-1,1]:
    band([(1.44,sign*.12,.083,.06,.04),(1.191,sign*.106,.196,.073,.068),
         (.935,sign*.091,.329,.065,.058),(.8,sign*.081,.66,.054,.047)],'iron',8)
    band([(1.48,sign*.111,.129,.017),(1.214,sign*.102,.253,.026),(.976,sign*.088,.405,.02),
         (.815,sign*.083,.677,.017)],'gold',6)
    bead(1.365,sign*.16,.139,.036)
band([(1.481,0,.126,.095,.054),(1.074,0,.296,.104,.078),(.808,0,.653,.139,.126),
      (.688,0,1.29,.061,.058)],'brass',10)
band([(1.392,0,.194,.049),(1.124,0,.379,.04),(.913,0,.702,.04),(.769,0,1.246,.019)],'slate',7)
for r,z in [(1.296,.235),(1.19,.29),(1.096,.353),(.965,.504),(.88,.678)]:
    band([(r,-.126,z,.026),(r,.126,z,.026)],'gold',7)
finish('jaws',6,.004)
# Parallel root tendons split as they push under the outer stones.
for i in range(3):
    curve=[]
    for j in range(17):
        u=j/16
        w=(1-u)**1.16*(.105 if i==0 else .058)+.002
        curve.append((.47+(1.99-.32*i)*u, .21*(i-1)+.21*sin(5*u+i*3)+.042*sin(17*u),.083+.78*(1-u)**4+.018*sin(26*u), w,w*.82))
    band(curve,'horn' if i else 'ruby',8)
    band([(x,y+w*.33,z+w*.89,w*.184) for x,y,z,w,h in curve],'ivory' if i else 'brass',5)
    for x,y,z,w,h in curve[3:12:3]:
        band([(x,y,z,w*.65),(x+w,y,z+w*1.29,w*.47),(x+2*w,y,z+2.44*w,.001)],'ivory',6)
finish('tendons',7)
(root.parent/'public/art/well.js').write_text('export const colors='+json.dumps(list(palette.values()))+'\nexport default '+json.dumps(data,separators=(',',':'))+'\n')
if '--save' in sys.argv:
    for obj in bpy.context.scene.objects:
        if obj.name.startswith(('jaws','tendons')): obj.hide_set(True)
        if obj.name.startswith('orbit'):
            obj.location.z=.976
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'Well.blend'),compress=True)
