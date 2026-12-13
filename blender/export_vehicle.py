"""Export the saved studio car to the web compiler without rebuilding the .blend.
Run from the project root. Photography stays in the studio. The WebGL palette
is keyed by Blender material names, and the four empty objects are wheel pivots.
"""
import argparse
import json
from pathlib import Path
import struct
import bpy

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source',type=Path,default=Path('blender/APX-07.blend'))
args=parser.parse_args()
if args.source.suffix.lower()!='.blend' or not args.source.is_file():
    parser.error('Provide a saved APX-07 studio .blend')
root=Path.cwd()
target=root/'blender/apx07.glb'
stage=root/'.work/export/apx07.glb'
stage.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
scene=bpy.context.scene
if bpy.context.object and bpy.context.object.mode!='OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
photography=next((c for c in scene.collection.children if c.name.endswith('Photography')),None)
if photography is None:
    raise ValueError('Expected the vehicle studio with its Photography collection')
wheels=['Wheel.FL','Wheel.FR','Wheel.RL','Wheel.RR']
for name in wheels:
    pivot=scene.objects.get(name)
    if pivot is None or pivot.type!='EMPTY' or not pivot.children:
        raise ValueError('Missing wheel assembly '+name)

# Ignore the studio and preserve hierarchy. Restore viewport-hidden panels in
# this in-memory copy. Hidden-for-render objects stay out of the GLB.
for ob in bpy.context.view_layer.objects:
    include=(ob.name not in photography.all_objects and not ob.hide_render and
             ob.type in {'MESH','FONT','CURVE','EMPTY'})
    if include:
        ob.hide_viewport=False
        ob.hide_select=False
        ob.hide_set(False)
    ob.select_set(include)
for name in ('Carbon','Graphite'):
    material=bpy.data.materials.get(name)
    if not material or not material.node_tree:continue
    nodes=material.node_tree
    bsdf=nodes.nodes.get('Principled BSDF')
    if bsdf:
        for key in ['Base Color','Roughness','Normal']:
            for link in list(bsdf.inputs[key].links):nodes.links.remove(link)

bpy.context.view_layer.update()
result=bpy.ops.export_scene.gltf(filepath=str(stage),export_format='GLB',use_selection=True,
    export_apply=True,export_animations=False,export_cameras=False,export_lights=False,export_yup=True)
if 'FINISHED' not in result:raise RuntimeError('GLB export failed')
with stage.open('rb') as f:
    magic,version,size,length,kind=struct.unpack('<4sIII4s',f.read(20))
    if (magic,version,size,kind)!=(b'glTF',2,stage.stat().st_size,b'JSON'):
        raise ValueError('Incomplete GLB')
    model=json.loads(f.read(length))
names={n.get('name') for n in model['nodes']}
if not set(wheels).issubset(names) or 'Cyclorama' in names or not model.get('meshes'):
    raise ValueError('Check the bodywork, wheel pivots and Photography collection in the studio')
stage.replace(target)
print('Exported',len(model['meshes']),'meshes into',target)
print('Run node tools/pack.mjs to bake and compile the mesh for the website.')
