"""Build a Blender motion study directly from the live skinned bodies.
blender -b --factory-startup --python-exit-code 1 -P art/poses/studio.py
"""
import bpy, json, math, base64, subprocess, tempfile, sys
import numpy as np
from pathlib import Path
from mathutils import Vector, Quaternion, Euler
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
import actions

def unpack(b,t):
    return np.frombuffer(base64.b64decode(b),dtype=t)

def surface(data,name,body=False):
    geo=bpy.data.meshes.new(name)
    points=unpack(data['xyz'],'f')
    idx=unpack(data['indices'],'H' if body else 'I').astype(np.int32)
    geo.vertices.add(len(points)//3)
    geo.vertices.foreach_set('co',points)
    geo.loops.add(len(idx))
    geo.loops.foreach_set('vertex_index',idx)
    geo.polygons.add(len(idx)//3)
    geo.polygons.foreach_set('loop_start',np.arange(0,len(idx),3,dtype=np.int32))
    geo.polygons.foreach_set('use_smooth',np.ones(len(idx)//3,dtype=bool))
    geo.update(calc_edges=True)
    colors=unpack(data['rgb'],'f').reshape(-1,3)
    rgba=np.ones((len(colors),4),np.float32)
    rgba[:,:3]=colors
    geo.color_attributes.new('pigment','BYTE_COLOR','POINT').data.foreach_set('color',rgba.ravel())
    geo.materials.append(mat)
    ob=bpy.data.objects.new(name,geo)
    collection.objects.link(ob)
    return ob

def make_armature(k,name,data):
    arm=bpy.data.armatures.new(name)
    rig=bpy.data.objects.new(name,arm)
    collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bones=[]
    for idx,(label,parent,*head) in enumerate(data['bones']):
        b=arm.edit_bones.new(label)
        b.head=head
        child=next((c[2:] for c in data['bones'] if c[1]==idx),None)
        b.tail=child or (Vector(head)+Vector((0,0,-.097)))
        if parent!=-1:b.parent=bones[parent]
        bones.append(b)
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.display_type='STICK'
    arm.show_names=False
    rig.rotation_euler.x=math.pi*.5
    rig.location.x=[-5.1,-2.6,.3,3.05,6.25,-7.3][k]
    rig['model']=k
    rig['bind']=json.dumps(data['bones'])
    rig.animation_data_create()
    body=surface(data,name+' • skin',True)
    body.parent=rig
    ids=unpack(data['skin'],'H').reshape(-1,4)
    weights=unpack(data['weight'],'f').reshape(-1,4)
    for idx,(label,*_) in enumerate(data['bones']):
        g=body.vertex_groups.new(name=label)
        vert,element=np.where((ids==idx)&(weights>0))
        wt=np.rint(weights[vert,element]*255).astype(int)
        for w in np.unique(wt):
            if w:g.add(vert[wt==w].tolist(),int(w)/255,'REPLACE')
    body.modifiers.new('Rig','ARMATURE').object=rig
    for i,piece in enumerate(data['extras']):
        ob=surface(piece,'Vanguard fitting %02d'%i)
        ob.parent=rig
        ob.vertex_groups.new(name='body').add(list(range(len(ob.data.vertices))),1,'REPLACE')
        ob.modifiers.new('Rig','ARMATURE').object=rig
    rig.select_set(False)
    return rig

def key(rig,bind,label,frame,basis,rotation,offset):
    pb=rig.pose.bones[label]
    axis=basis[label]
    rot=axis.inverted() @ rotation @ axis
    if pb.rotation_quaternion.dot(rot)<0:rot.negate()
    pb.rotation_quaternion=rot
    pb.keyframe_insert('rotation_quaternion',frame=frame,group=label)
    if label=='body':
        pb.location=axis.inverted() @ offset
        pb.keyframe_insert('location',frame=frame,group=label)

def animate(rig,kind,k,name,data):
    bind={b[0]:Vector(b[2:]) for b in data['bones']}
    basis={b.name:b.matrix_local.to_quaternion() for b in rig.data.bones}
    act=bpy.data.actions.new(name+' | '+kind)
    act.use_fake_user=True
    act['take']=kind
    act['model']=k
    rig.animation_data.action=act
    # Key a complete loop, including the repeated closing pose.
    for tick in range(25):
        offset,rot=actions.pose(k,bind,tick/24,kind)
        for label in bind:
            key(rig,bind,label,1+tick*2,basis,rot.get(label,Quaternion()),offset)
    for f in act.fcurves:
        for p in f.keyframe_points:
            p.handle_left_type=p.handle_right_type='AUTO_CLAMPED'
        if kind in ('stride','stalk'):f.modifiers.new('CYCLES')
    return act

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name='The Hollow Sun • motion stage'
scene.frame_start=1
scene.frame_end=48
scene.render.fps=96
mat=bpy.data.materials.new('Sculpt pigment')
mat.use_nodes=True
tree=mat.node_tree
node=tree.nodes.new('ShaderNodeVertexColor')
node.layer_name='pigment'
tree.links.new(node.outputs['Color'],tree.nodes['Principled BSDF'].inputs['Base Color'])
with tempfile.TemporaryDirectory() as d:
    f=Path(d)/'rigs.json'
    subprocess.check_call(['node',here/'rigs.mjs',f])
    rigs=json.loads(f.read_text())
for k,name in enumerate(('Skitter','Ravager','Spitter','Luna','Behemoth','Vanguard')):
    collection=bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    rig=make_armature(k,name,rigs[k])
    for kind in actions.takes(k):
        animate(rig,kind,k,name,rigs[k])
    if k==5:
        rig.select_set(True)
        bpy.context.view_layer.objects.active=rig
for frame,label in ((1,'Plant'),(9,'Compression'),(17,'Pass'),(25,'Opposite plant'),(33,'Compression'),(41,'Pass')):
    scene.timeline_markers.new(label,frame=frame)
scene.frame_set(1)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='VERTEX'
            space.shading.show_cavity=True
            space.region_3d.view_distance=14
            space.region_3d.view_location=(0,0,1.28)
            space.region_3d.view_rotation=Euler((1.46,0,2.97)).to_quaternion()
            space.region_3d.view_perspective='ORTHO'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Hollow Sun.blend'),compress=True)
import export_motion
export_motion.export()
