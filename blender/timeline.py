"""Build the editable 30-second cut, its synchronized stems, and a native title scene.

The release strip references the sibling 4K master. The channel beneath it
is made entirely of linked Blender scenes, including a local animated ident.
Run from the project root after rendering and mixing. See README.md.
"""
from pathlib import Path
import re,sys
import bpy as B
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.basePen import BasePen
from fontTools.svgLib.path import parse_path

root=Path.cwd()
work=root/'.work'
source=root/'blender'
review=root/'review'
work.mkdir(exist_ok=True)
review.mkdir(exist_ok=True)
B.ops.wm.read_factory_settings(use_empty=True)
B.context.preferences.filepaths.save_version=0
B.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
edit=B.context.scene
edit.name='00    /    APEX   •   Theatrical cut'
card=B.data.scenes.new('05    /    APEX   •   Identity')
for s,n in [(edit,900),(card,90)]:
    s.render.fps=30
    s.render.resolution_x=3840
    s.render.resolution_y=1608
    s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG'
    s.render.image_settings.color_mode='RGB'
    s.view_settings.view_transform='Standard'
    s.render.engine='CYCLES'
    s.cycles.samples=8
    s.cycles.use_denoising=False
    s.cycles.max_bounces=0
    s.frame_start=1
    s.frame_end=n
    s.render.filepath='//output/'+('title_' if s==card else 'cut_')
edit.sync_mode='AUDIO_SYNC'

def obj(name,data,loc=(0,0,0)):
    ob=B.data.objects.new(name,data)
    card.collection.objects.link(ob)
    ob.location=loc
    return ob

camera=obj('01   /   2.39 gate',B.data.cameras.new('Ortho • 1 mm per pixel'),(0,0,5))
camera.data.type='ORTHO'
camera.data.ortho_scale=3.84
card.camera=camera

def rgb(code):
    def linear(n):
        v=int(n,16)/255
        return v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4
    return tuple(linear(code[i:i+2]) for i in range(0,6,2))+(1.,)
dark=rgb('030509')

def emission(name,colour):
    mat=B.data.materials.new(name)
    mat.use_nodes=True
    mat.diffuse_color=rgb(colour)
    nt=mat.node_tree
    nt.nodes.remove(nt.nodes.get('Principled BSDF'))
    lamp=nt.nodes.new('ShaderNodeEmission')
    lamp.inputs[0].default_value=mat.diffuse_color
    nt.links.new(lamp.outputs[0],nt.nodes['Material Output'].inputs[0])
    return mat,lamp.inputs[0]

def quad(name,points,mat):
    mesh=B.data.meshes.new(name)
    mesh.from_pydata(points,[],[(0,1,2,3)])
    mesh.materials.append(mat)
    return obj(name,mesh)

ground,_=emission('01   /   Midnight','030509')
panel=quad('02   /   Falloff',[(-2,-1,-.25),(2,-1,-.25),(2,1,-.25),(-2,1,-.25)],ground)
nodes=ground.node_tree.nodes
link=ground.node_tree.links.new
coords=nodes.new('ShaderNodeTexCoord')
coords.location=(-960,60)
dist=nodes.new('ShaderNodeVectorMath')
dist.operation='DISTANCE'
dist.inputs[1].default_value=(-.04,.033,0)
dist.location=(-732,60)
link(coords.outputs['Object'],dist.inputs[0])
ramp=nodes.new('ShaderNodeMapRange')
ramp.location=(-528,60)
ramp.inputs['From Max'].default_value=1.476
link(dist.outputs['Value'],ramp.inputs[0])
haze=nodes.new('ShaderNodeMixRGB')
haze.location=(-275,60)
haze.inputs[2].default_value=dark
link(ramp.outputs['Result'],haze.inputs[0])
link(haze.outputs[0],nodes['Emission'].inputs[0])

# Project the same vector outlines as the navigation mark. Curves are left
# intact and the counterforms in A and P are separate splines.
class Outlines(BasePen):
    def __init__(self,data,letterform):
        super().__init__(None)
        self.data=data
        self.letterform=letterform
    def _moveTo(self,p):
        self.points=[p]
    def _lineTo(self,p):
        self.points.append(p)
    def _qCurveToOne(self,p1,p2):
        p=self.points[-1]
        for j in range(1,13):
            u=j/12
            self._lineTo(tuple((1-u)**2*p[i]+2*u*(1-u)*p1[i]+u*u*p2[i] for i in (0,1)))
    def _curveToOne(self,p1,p2,p3):
        p=self.points[-1]
        for j in range(1,13):
            u=j/12
            self._lineTo(tuple((1-u)**3*p[i]+3*u*(1-u)**2*p1[i]+3*u*u*(1-u)*p2[i]+u**3*p3[i] for i in (0,1)))
    def _closePath(self):
        if self.points[-1]==self.points[0]:self.points.pop()
        spline=self.data.splines.new('POLY')
        spline.points.add(len(self.points)-1)
        for pt,(x,y) in zip(spline.points,self.points):
            if self.letterform:x=x*.91-y*.245+61
            pt.co=((x-87)*.001,(16-y)*.001,0,1)
        spline.use_cyclic_u=True
    _endPath=_closePath

ink,word_colour=emission('02   /   Polar white','fafafa')
shape=B.data.curves.new('APEX   /   Outlines','CURVE')
shape.dimensions='2D'
shape.fill_mode='BOTH'
shape.materials.append(ink)
brand=(root/'index.html').read_text().split('<symbol id="brand"',1)[1].split('</symbol>')[0]
paths=re.findall(r'<path [^>]*?\bd="([^"]+)"',brand)
assert len(paths)==2
for i,path in enumerate(paths):parse_path(path,Outlines(shape,i==1))
mark=obj('03   /   APEX',shape)

typeface=work/'semibold.ttf'
f=TTFont(root/'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
instantiateVariableFont(f,{'wght':650},inplace=True)
f.flavor=None
f.save(typeface)
sub,caption_colour=emission('03   /   Fog','eceff3')
type_data=B.data.curves.new('Subtitle   /   Inter 650','FONT')
type_data.body='SAN FRANCISCO   /   2086'
type_data.align_x='CENTER'
type_data.align_y='CENTER'
type_data.size=.058
type_data.font=B.data.fonts.load(str(typeface))
type_data.materials.append(sub)
caption=obj('04   /   Location and year',type_data)

slashes=[]
for i,colour in enumerate(['ff461d','e4320d','8d1b0c']):
    falloff,stroke=emission('04   /   Streak %d'%(i+1),colour)
    w=.347-.048*i
    ob=quad('05   /   Red shift %d'%(i+1),[(-.7236,-.804,.04),(w-.7236,-.804,.04),(w,.804,.04),(0,.804,.04)],falloff)
    ob.location.z=-i*.004
    slashes.append((ob,stroke,rgb(colour)))

def clamp(k):return max(0,min(1,k))
def ease(k):return 1-(1-clamp(k))**3
def tone(socket,colour,alpha,n):
    socket.default_value=tuple((1-alpha)*a+alpha*b for a,b in zip(dark,colour))
    socket.keyframe_insert(data_path='default_value',frame=n)

# Blender uses an em-relative tracking value, Canvas uses CSS pixels.
# Measure the actual glyphs so the animated tracking follows the film.
B.context.window.scene=card
B.context.view_layer.update()
type_data.size*=.0347/caption.dimensions.z if caption.dimensions.z>.005 else .0347/caption.dimensions.y
B.context.view_layer.update()
base=caption.dimensions.x
type_data.space_character=2
B.context.view_layer.update()
span=caption.dimensions.x-base
print('Subtitle width, tracking unit and em',base,span,type_data.size,flush=True)
B.context.window.scene=edit
for n in range(1,91):
    t=(n-1)/30
    end=1-clamp((t-2.59)/.36)
    k=ease((t-.055)/.64)
    width=1542+(1-k)*143+t*6.3
    tone(haze.inputs[1],rgb('1b212b'),end*.62,n)
    for i,(line,stroke,colour) in enumerate(slashes):
        x=clamp((t-i*.042+.082)/.423)
        line.location.x=-3.16+x*6.18
        line.keyframe_insert(data_path='location',frame=n)
        tone(stroke,colour,(1-x*.5)*end,n)
    mark.location=((k-1)*.162,.056,0)
    mark.scale=(width/174,)*3
    mark.keyframe_insert(data_path='location',frame=n)
    mark.keyframe_insert(data_path='scale',frame=n)
    tone(word_colour,rgb('fafafa'),k*k*end*end,n)
    u=ease((t-.396)/.62)
    caption.location=(0,-.232-.024*(1-k),0)
    caption.keyframe_insert(data_path='location',frame=n)
    type_data.space_character=1+(.581+(14+3*t)*.024-base)/span
    if n in (1,3,13,14,90):
        caption.hide_render=n<=13 or n==90
        caption.keyframe_insert(data_path='hide_render',frame=n)
        mark.hide_render=n<=2 or n==90
        mark.keyframe_insert(data_path='hide_render',frame=n)
    type_data.keyframe_insert(data_path='space_character',frame=n)
    tone(caption_colour,rgb('eceff3'),u*u*end*end,n)
card.frame_set(48)

def proof(scene,name,frames,pct=28):
    active=B.context.window.scene
    B.context.window.scene=scene
    old=(scene.render.filepath,scene.render.resolution_percentage,scene.frame_current)
    scene.render.resolution_percentage=pct
    for n in frames:
        scene.frame_set(n)
        scene.render.filepath=str(review/(name+str(n)+'.png'))
        B.ops.render.render(scene=scene.name,write_still=True)
    scene.render.filepath,scene.render.resolution_percentage=old[:2]
    scene.frame_set(old[2])
    B.context.window.scene=active

if '--title' in sys.argv:
    proof(card,'native-title',[7,14,48,82])
    sys.exit(0)


# Import read-only scene links. Reopening after any lighting or geometry
# change in a sibling file updates the native source automatically.
def linked_scene(filename, prefix):
    with B.data.libraries.load(str(source/filename),link=True) as (available,load):
        load.scenes=[next(name for name in available.scenes if name.startswith(prefix))]
    return load.scenes[0]
intro=linked_scene('Light study.blend','02')
race=linked_scene('San Francisco 2086.blend','03')
card.cycles.samples=24
print('Linked',intro.name,race.name,flush=True)

seq=edit.sequence_editor_create()
sound_files=['Music','Percussion','Engine','Air','Reflections','Signature','Breakwater']
for i,label in enumerate(sound_files):
    path=work/'stems'/(label+'.wav') if i<6 else work/'score.wav'
    clip=seq.strips.new_sound(label,str(path),i+1,1)
    clip.sound.name='APEX   /   '+label
    clip.volume=.71 if i<6 else 1.
    clip.show_waveform=i==6
    clip.color_tag='COLOR_05' if i<6 else 'COLOR_04'
    assert clip.frame_final_end==901,(label,clip.frame_final_end)
    if not clip.sound.packed_file:clip.sound.pack()
    clip.sound.filepath='//unpacked/'+label+'.wav'
print('Sound packed',len(B.data.sounds),flush=True)

def slate(entries):
    return sorted([(m.frame-1,m.name.split('/')[-1].strip()) for m in entries])
slates=slate(intro.timeline_markers)
slates.extend((n+120,label) for n,label in slate(race.timeline_markers) if n<690)
slates.append((810,'Signature'))
assert len(slates)==15,slates
master=root/'APEX-2086.mp4'
assert master.exists(),master
for i,(offset,title) in enumerate(slates):
    end=slates[i+1][0] if i+1<len(slates) else 900
    name='%02d   /   %s'%(i+1,title)
    edit.timeline_markers.new(name,frame=offset+1)
    scene,start=(intro,1) if offset<120 else (race,121) if offset<810 else (card,811)
    live=seq.strips.new_scene('Scene  '+name,scene,8,start)
    live.scene_input='CAMERA'
    live.frame_final_start=offset+1
    live.frame_final_end=end+1
    live.blend_type='REPLACE'
    # The sequencer views the released movie in Standard. Give the source scenes
    # their own level trim to soften the Cycles highlights in that transform.
    live.color_multiply=.818 if scene==intro else .926 if scene==race else 1.
    live.color_tag='COLOR_03' if scene==intro else 'COLOR_06' if scene==race else 'COLOR_02'
    if i in (0,13):
        live.blend_type='ALPHA_OVER'
        for n in (range(1,13) if i==0 else range(804,811)):
            live.blend_alpha=(n-1)/11 if i==0 else (1-((n-804)/7)**2)
            live.keyframe_insert(data_path='blend_alpha',frame=n)
    # Each strip is independently trimmable at its two edit points.
    picture=seq.strips.new_movie(name,str(master),9,1)
    picture.frame_final_start=offset+1
    picture.frame_final_end=end+1
    picture.blend_type='REPLACE'
    picture.color_tag='COLOR_01' if scene==intro else 'COLOR_02' if scene==race else 'COLOR_08'
    for strip in [live,picture]:
        assert (strip.frame_final_start,strip.frame_final_end)==(offset+1,end+1)
        assert strip.frame_offset_start==offset+1-strip.frame_start
    print(name,offset+1,end,live.frame_offset_start,picture.frame_offset_start,flush=True)
for i,label in enumerate(sound_files+['Blender scenes','Release cut'],1):
    ch=seq.channels[i]
    ch.name=label
    ch.mute=i<=6
for strip in seq.strips:
    strip.select=False
seq.active_strip=next(s for s in seq.strips if s.type=='MOVIE' and s.frame_final_start==121)

edit.frame_set(158)
for area in B.context.screen.areas:
    if area.type=='VIEW_3D':
        area.type='SEQUENCE_EDITOR'
        space=area.spaces.active
        space.view_type='SEQUENCER_PREVIEW'
        space.display_mode='IMAGE'
        space.show_region_ui=False
        space.show_region_toolbar=False
        with B.context.temp_override(area=area,region=next(r for r in area.regions if r.type=='WINDOW')):
            if B.ops.sequencer.view_all.poll():B.ops.sequencer.view_all()
    elif area.type=='OUTLINER':
        area.spaces.active.display_mode='SEQUENCE'
B.context.workspace.name='APEX    /    Edit'
readme=B.data.texts.new('START HERE')
readme.write("""APEX   /   SAN FRANCISCO   /   2086
00.00.30.00     •     3840 × 1608     •     30 fps     •     48 kHz stereo

The release cut on channel 9 contains 15 trimmable shots. The 4K film is linked one
directory above this file. Keep the master and the Blender folder together.

Mute channel 9 to reveal channel 8, which links the full animated source scenes.
Native Cycles renders take longer than playback of the release. The light study
uses physical studio lights. The WebGL racing frames in the release have a separate
colour pass, reflections, motion blur, atmospheric effects and simulated city lights.
The 90-frame title scene is local to this file. Its type and curves are editable.

Channel 7 plays the mastered version of Breakwater. To change the balance, mute 7
and enable channels 1 to 6. The six stems are pre-master, at reduced level for headroom.
All seven sound files are packed. For a fresh mix use the score.py master chain.

To access any shot directly open Light study.blend or San Francisco 2086.blend.
The 3D vehicle can be edited separately in APX-07.blend.
""")
if not type_data.font.packed_file:type_data.font.pack()
type_data.font.filepath='//unpacked/Inter-650.ttf'
target=source/'APEX Edit.blend'
B.ops.wm.save_as_mainfile(filepath=str(target),compress=True,relative_remap=True)
B.ops.file.make_paths_relative()
B.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
print('Saved',target,flush=True)
if '--proof' in sys.argv:
    proof(edit,'timeline-',[43,158,507,786,858])
    seq.channels[9].mute=True
    proof(edit,'native-edit-',[852])
if '--native' in sys.argv:
    seq.channels[9].mute=True
    for scene in [intro,race]:scene.cycles.samples=5
    proof(edit,'native-proof-',[43,232,634],24)
