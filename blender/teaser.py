"""The first 120 frames of the theatrical cut. Native Cycles camera moves and lighting cues."""
import bpy as B
from mathutils import Vector, Matrix
import sys, math, os, time
from pathlib import Path
from math import sin,cos,pi
root=Path.cwd();args=sys.argv[1:]
B.context.preferences.filepaths.save_version=0
B.ops.wm.open_mainfile(filepath=str(root/'blender/APX-07.blend'))
sc=B.context.scene
sc.name='02    /    Reflection study'
info=B.data.texts.get('START HERE') or B.data.texts.new('START HERE')
info.clear()
info.write("""APEX  /  Studio light study

These are the opening four seconds of the film. The timeline uses 30 frames per second.
Frames 1 to 60 pass over the nose and carbon suspension. Frames 61 to 120 reveal the driver.
Five animated rectangular light sources and a physical camera with nine aperture blades
are keyframed. The aperture changes on the second shot and the focus follows the cockpit.

Use F12 for a single frame. For a sequence, render frames 1 to 120 in Cycles.
The master used 56 samples per frame, denoising and a fade in during editing.
Frame 1 corresponds to master image 0000.png.
""")
sc.render.engine='CYCLES';sc.cycles.samples=56;sc.cycles.use_denoising=True
sc.render.fps=30;sc.frame_start=1;sc.frame_end=120
sc.render.resolution_x=3840;sc.render.resolution_y=1608;sc.render.resolution_percentage=100
sc.render.use_persistent_data=True;sc.render.use_motion_blur=False
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGB'
sc.cycles.max_bounces=5;sc.cycles.diffuse_bounces=2;sc.cycles.glossy_bounces=4
sc.cycles.sample_clamp_indirect=4
sc.view_settings.exposure=-.62
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.007,.012,.026,1)
cam=sc.camera
cam.data.dof.use_dof=True
cam.data.dof.aperture_blades=9;cam.data.dof.aperture_ratio=1.2
cam.data.sensor_fit='HORIZONTAL';cam.data.sensor_width=36
for obj in list(sc.objects):
    if obj.type=='LIGHT':B.data.objects.remove(obj,do_unlink=True)
def bump(material,scale,strength,depth,anisotropy=1):
    mat=B.data.materials.get(material)
    if not mat:return
    nodes=mat.node_tree.nodes
    p=nodes['Principled BSDF']
    def connect(a,aa,b,bb):mat.node_tree.links.new(a.outputs[aa],b.inputs[bb])
    def node(kind,x,y):
        n=nodes.new(kind);n.location=(x,y);return n
    coord=node('ShaderNodeTexCoord',-1340,0)
    adjust=node('ShaderNodeVectorMath',-1130,0);adjust.operation='MULTIPLY';adjust.inputs[1].default_value=(anisotropy,1.,1.)
    connect(coord,'Object',adjust,0)
    tex=node('ShaderNodeTexNoise',-880,0);tex.inputs['Scale'].default_value=scale;tex.inputs['Detail'].default_value=3.1
    connect(adjust,0,tex,'Vector')
    b=node('ShaderNodeBump',-562,-42);b.inputs['Strength'].default_value=strength;b.inputs['Distance'].default_value=depth
    connect(tex,'Fac',b,'Height')
    if p.inputs['Normal'].is_linked:
        previous=p.inputs['Normal'].links[0].from_node
        connect(previous,'Normal',b,'Normal')
        for block in [coord,adjust,tex,b]:block.location.y-=621
    connect(b,'Normal',p,'Normal')
bump('Slick',355,.42,.00143,2.45)
bump('Sidewall',548,.34,.0011)
bump('Carbon',780,.36,.00046)
bump('Graphite',980,.12,.00046)
bump('Rosso',542,.13,.000175)
bump('Titanium',620,.19,.00036)
bump('Stage',46,.148,.0038)
def strip(name,power,rgb,size,depth):
    data=B.data.lights.new(name,'AREA');data.energy=power;data.color=rgb;data.shape='RECTANGLE';data.size=size;data.size_y=depth
    ob=B.data.objects.new(name,data);sc.collection.objects.link(ob);return ob
roof=strip('01 • Travelling ceiling',320,(.73,.86,1),4.1,.46)
edge=strip('02 • Blade',380,(1,.115,.017),5.4,.41)
white=strip('03 • Horizon',153,(1,.82,.63),3.35,.11)
face=strip('04 • Soft fill',32,(.31,.51,1.),3.2,1.63)
bounce=strip('05 • Backlight',115,(1,.46,.26),4.3,.36)
def pose(o,p,target,roll=0):
    o.location=p
    o.rotation_euler=((Vector(target)-Vector(p)).to_track_quat('-Z','Y').to_matrix()@Matrix.Rotation(roll,3,'Z')).to_euler()
    for k in ['location','rotation_euler']:o.keyframe_insert(data_path=k)
def guide(o,p,at,energy):
    pose(o,p,at)
    o.data.energy=energy;o.data.keyframe_insert(data_path='energy')
def lens(p,target,focal,stop,roll,focus=None):
    pose(cam,p,target,roll)
    cam.data.lens=focal;cam.data.keyframe_insert(data_path='lens')
    cam.data.dof.aperture_fstop=stop;cam.data.dof.keyframe_insert(data_path='aperture_fstop')
    cam.data.dof.focus_distance=(Vector(p)-Vector(focus or target)).length;cam.data.dof.keyframe_insert(data_path='focus_distance')
def ease(t):return t*t*(3-2*t)
for i in range(120):
    sc.frame_set(i+1)
    if i<60:
        x=i/59;u=.58*x+.42*ease(x)
        lens((-1.37+.52*u,3.41-.37*u,1.16+.15*u),(-.135+.045*u,1.97-.66*u,.385+.112*u),61+5*u,3.11,-.215+.095*u,(-.067,1.96-.58*u,.448+.097*u))
        guide(roof,(-.16,4.33-4.23*x,3.1),(.14,1.74,.42),32+212*sin(pi*x*.81)**2)
        guide(edge,(2.22,.61,.84),(0,1.13,.42),205)
        guide(white,(-2.65,1.48+1.63*x,.746+.77*x),(0,1.64,.28),44+67*x)
        guide(face,(-3.26,-.27,2.02),(0,1.74,.58),27)
        guide(bounce,(1.127,-2.29,1.06),(.231,.71,.44),72)
    else:
        x=(i-60)/59;u=.72*x+.28*ease(x)
        lens((-2.32-.14*u,-1.36+3.05*u,.68+.913*u),(-.416+.351*u,-.381+.299*u,.49+.326*ease(u)),49+8*u,3.95+.67*u,.056-.114*u,(-.812+.66*ease(u),-.409+.327*u,.431+.391*ease(u)))
        guide(roof,(-1.93+2.19*x,1.39-2.92*x,3.12),(-.511,0,.457),105+129*x)
        guide(edge,(2.22,.085,1.03),(-.31,-.112,.201),376)
        guide(white,(-1.47,-3.78+.77*x,1.61-.81*x),(-.72,.47,.385),168)
        guide(face,(-2.89,.287,1.65),(-.63,-.34,.345),22.7+21*u)
        guide(bounce,(.14,3.22,1.27),(0,-.48,.59),102)
sc.timeline_markers.new('01   /   Chassis',frame=1)
sc.timeline_markers.new('02   /   Driver',frame=61)
sc.frame_set(40);sc.render.filepath='//teaser/intro_'
B.ops.wm.save_as_mainfile(filepath=str(root/'blender/Light study.blend'),compress=True)
if '--proof' in args:
    sc.render.resolution_percentage=38;sc.cycles.samples=9
    folder=root/'review';folder.mkdir(exist_ok=True)
    frames=[0,19,29,45,59,60,91,110,119]
elif '--render' in args:
    folder=root/os.environ.get('OUT','.work/frames');folder.mkdir(parents=True,exist_ok=True)
    frames=range(int(args[args.index('--render')+1]),int(args[args.index('--render')+2]))
    sc.cycles.samples=int(os.environ.get('SAMPLES','56'))
else:frames=[]
for i in frames:
    path=folder/(('studio%03d.png' if '--proof' in args else '%04d.png')%i)
    if '--render' in args and path.is_file():continue
    sc.frame_set(i+1);sc.render.filepath=str(path)
    t=time.monotonic()
    B.ops.render.render(write_still=True)
    print('Frame',i,'in',round(time.monotonic()-t,1),'s',flush=True)
