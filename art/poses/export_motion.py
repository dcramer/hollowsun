"""blender -b 'art/poses/Hollow Sun.blend' -P art/poses/export_motion.py"""
from pathlib import Path
from mathutils import Vector
import bpy, json, sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
import actions

def export():
    out={}
    scene=bpy.context.scene
    for rig in scene.objects:
        if rig.type!='ARMATURE' or 'model' not in rig:continue
        k=rig['model']
        bind={b[0]:Vector(b[2:]) for b in json.loads(rig['bind'])}
        poses=out[k]={}
        old=rig.animation_data.action
        axes={b.name:b.matrix_local.to_quaternion() for b in rig.data.bones}
        for act in bpy.data.actions:
            if act.get('model')!=k:continue
            rig.animation_data.action=act
            take=act['take']
            tracks={}
            for f in range(1,50,2):
                scene.frame_set(f)
                for b in rig.pose.bones:
                    name=b.name
                    if name.startswith(('front','rear')):
                        if not name.endswith('2'):continue
                        # Planted feet stay in character space for strafe and slope IK.
                        values=[*(b.head-bind[name]), (b.matrix.to_quaternion() @ axes[name].inverted()).to_euler('XYZ').x]
                    else:
                        axis=axes[name]
                        values=list((axis @ b.rotation_quaternion @ axis.inverted()).to_euler('XYZ'))
                        if name=='body':values=[*(axis @ b.location),*values]
                    tracks.setdefault(name,[]).append([round(v,5) for v in values])
            poses[take]={'gait':(actions.creep[k] if take=='stalk' else actions.gaits[k])[:2],
                         'tracks':{s:v for s,v in tracks.items() if any(any(x) for x in v)}}
        rig.animation_data.action=old
    scene.frame_set(1)
    assert len(out)==6
    dest=here.parents[1]/'public'/'art'/'movement.js'
    dest.write_text('// Baked by art/poses/export_motion.py from the Blender actions.\nexport default '+json.dumps(out,separators=(',',':'))+'\n')
    print('Exported',sum(len(t) for t in out.values()),'actions',dest.stat().st_size,'bytes')
if __name__=='__main__':export()
