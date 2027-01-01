import bpy,mathutils,math,os
from mathutils import Vector
from pathlib import Path
assets=Path(__file__).resolve().parents[2]/'assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(assets/'headquarters.glb'))
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=int(os.getenv('N','2'))
scene.cycles.max_bounces=4
scene.cycles.use_denoising=True
scene.render.resolution_x=int(os.getenv('WIDTH','880'))
scene.render.resolution_y=int(scene.render.resolution_x*.625)
scene.render.resolution_percentage=100
scene.render.filepath='/tmp/swarm-render.png'
scene.world=bpy.data.worlds.new('World')
scene.world.color=(.009,.012,.022)
scene.view_settings.view_transform='AgX'
bpy.ops.object.camera_add(location=(7,-24,16))
cam=bpy.context.object
scene.camera=cam
cam.data.type='ORTHO'
cam.data.ortho_scale=20.416
cam.rotation_euler=(Vector((0,0,1.97))-cam.location).to_track_quat('-Z','Y').to_euler()
def light(p,power,color,size):
    bpy.ops.object.light_add(type='AREA',location=p)
    l=bpy.context.object;l.data.energy=power;l.data.color=color;l.data.size=size
    l.rotation_euler=(Vector((0,0,1))-l.location).to_track_quat('-Z','Y').to_euler()
light((-4,-3,10),2100,(1,.74,.48),6)
light((6,-1,7),1200,(.34,.56,1),5)
light((0,4,7),1300,(1,.48,.16),4)
for m in bpy.data.materials:
    if m.node_tree:
        for node in m.node_tree.nodes:
            if node.type=='EMISSION':node.inputs['Strength'].default_value=2.6
scene.render.use_persistent_data=True
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.film_transparent=False
frames=int(os.getenv('FRAMES','1'))
out=Path(os.getenv('OUTDIR','/tmp/swarm-frames'))
out.mkdir(exist_ok=True)
for i in range(frames):
    phase=math.tau*i/frames
    cam.location.x=6.6+3*math.sin(phase)
    cam.location.z=16+math.sin(phase+.5)
    cam.rotation_euler=(Vector((0,0,1.97))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=19.65-1.4*math.cos(phase)
    for obj in bpy.data.objects:
        for part in ['Head','Arm.L','Arm.R']:
            if obj.name.startswith(part):
                offset=sum(map(ord,obj.name))
                obj.rotation_mode='XYZ'
                if part=='Head':
                    obj.rotation_euler.x=.1+.16*math.cos(phase*2+offset)
                    obj.rotation_euler.y=.29*math.sin(phase*2+offset)
                else:
                    obj.rotation_euler.x=-.43+.24*math.sin(phase*8+offset)
    scene.render.filepath=str(out/f'{i:04d}.png')
    bpy.ops.render.render(write_still=True)
