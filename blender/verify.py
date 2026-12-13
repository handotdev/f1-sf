"""Reopen the distributed Blender projects and test their dependencies and animation.
The optional positional argument is a relocated project folder.
"""
import sys, warnings, json, math
from io import BytesIO
from tempfile import TemporaryDirectory
import numpy as np
from scipy.io import wavfile
from pathlib import Path
import bpy as B

warnings.filterwarnings('ignore',category=DeprecationWarning)
base=next((Path(a).resolve() for a in sys.argv[1:] if not a.startswith('--')),Path.cwd())
proofs='--proof' in sys.argv
review=Path('review').resolve()
review.mkdir(exist_ok=True)
results={}

def open_source(name):
    file=base/'blender'/(name+'.blend')
    B.ops.wm.open_mainfile(filepath=str(file))
    sc=B.context.scene
    assert B.data.texts.get('START HERE')
    for path in B.utils.blend_paths(absolute=False,packed=True):
        assert not path or path.startswith('//'),f'Run blender/prepare.py to make this path relative: {path}'
    for lib in B.data.libraries:
        assert lib.filepath.startswith('//'),lib.filepath
        assert Path(B.path.abspath(lib.filepath)).resolve().is_file(),lib.filepath
        assert not lib.is_missing
    for image in B.data.images:
        if image.source=='FILE' and image.type=='IMAGE':
            assert image.packed_file,image.name
    for font in B.data.fonts:
        assert font.packed_file or font.filepath=='<builtin>',font.filepath
    for sound in B.data.sounds:assert sound.packed_file,sound.name
    for item in list(B.data.objects)+list(B.data.scenes)+list(B.data.materials):
        assert not item.is_missing,item.name
    audit=results[name]=dict(scene=sc.name,views=list(B.data.scenes.keys()),objects=len(sc.objects),
        triangles=sum(len(o.data.loop_triangles) for o in sc.objects if o.type=='MESH'),
        materials=len(B.data.materials),frames=sc.frame_end-sc.frame_start+1,rate=sc.render.fps,
        markers=len(sc.timeline_markers),images=sum(bool(x.packed_file) for x in B.data.images),
        packedAudio=len(B.data.sounds),libraries=[x.filepath for x in B.data.libraries])
    print(name,audit,flush=True)
    return sc,audit

def still(sc,frame,name,pct=33,samples=8):
    if not proofs:return
    sc.render.resolution_percentage=pct
    sc.cycles.samples=samples
    sc.frame_set(frame)
    sc.render.filepath=str(review/('reopen-'+name+'.png'))
    B.ops.render.render(write_still=True)

studio,row=open_source('APX-07')
assert studio.camera and row['objects']>350
assert len([o for o in studio.objects if o.type=='LIGHT'])==4
assert row['triangles']>40000
still(studio,1,'studio',62,18)

lights,row=open_source('Light study')
assert lights.camera and row['frames']==120 and row['rate']==30
assert len([o for o in lights.objects if o.type=='LIGHT' and o.animation_data])==5
assert lights.camera.animation_data and lights.camera.data.animation_data
assert row['markers']==2
still(lights,93,'pilot',38,16)

circuit,row=open_source('San Francisco 2086')
assert row['markers']==15 and row['frames']>3300 and row['rate']==30 and row['images']>=3
assert circuit.camera.animation_data and circuit.camera.data.animation_data
fleet=[o for o in circuit.objects if o.name.startswith('Car ') and 'transform' in o.name]
wheels=[o for o in circuit.objects if '  /  Wheel.' in o.name]
streaks=[o for o in circuit.objects if o.name.startswith('Spark ') and o.parent]
assert (len(fleet),len(wheels),len(streaks))==(6,24,132),(len(fleet),len(wheels),len(streaks))
assert all(ob.animation_data for ob in fleet+wheels+streaks)
row.update(cars=len(fleet),wheels=len(wheels),sparks=len(streaks))
lead=next(x for x in fleet if x.name.startswith('Car 07'))
for n in [1,112,219,290,401,513,657,690,721,938,1632,2545,circuit.frame_end]:
    circuit.frame_set(n)
    assert all(math.isfinite(v) for o in fleet+wheels+[circuit.camera] for v in o.matrix_world.translation)
    assert circuit.camera.data.lens>1
    assert (circuit.camera.location-lead.location).length<280
    if n==112:assert sum(o.scale.z>0 for o in streaks)>8
    if n==721:origin=lead.location.copy()
lap=(origin-lead.location).length
assert 30<lap<85,lap
still(circuit,112,'sparks',36,14)
still(circuit,514,'tunnel',36,14)
still(circuit,657,'bridge',36,14)
finish_start=next(m.frame for m in circuit.timeline_markers if 'Slow motion' in m.name)
assert circuit.frame_end-finish_start==65
row['chase']=[721,finish_start-1]
row['finish']=[finish_start,circuit.frame_end]
def positions(n):
    circuit.frame_set(n)
    return [ob.matrix_world.translation.copy() for ob in fleet]
crossing=positions(finish_start-1)
line=positions(circuit.frame_end)
assert max((a-b).length for a,b in zip(crossing,line))<.002
early,middle,late=[positions(n)[0] for n in [finish_start,finish_start+32,circuit.frame_end]]
assert (early-middle).length>(middle-late).length>1
still(circuit,finish_start-133,'duel',36,14)
still(circuit,circuit.frame_end,'finish',36,14)

edit,row=open_source('APEX Edit')
assert row['frames']==900 and row['rate']==30 and row['markers']==15
assert row['packedAudio']==7 and len(row['libraries'])==2
seq=edit.sequence_editor
assert len(seq.strips)==37
assert all(seq.channels[i].mute==(i<=6) for i in range(1,10))
for i in [8,9]:
    n=1
    for strip in sorted((s for s in seq.strips if s.channel==i),key=lambda s:s.frame_final_start):
        assert strip.frame_final_start==n
        if i==9:
            assert strip.filepath.startswith('//'),strip.filepath
            assert Path(B.path.abspath(strip.filepath)).resolve()==base/'APEX-2086.mp4'
            assert (base/'APEX-2086.mp4').is_file()
        else:
            assert strip.scene and strip.scene.camera
            cfg=strip.scene.render
            assert (cfg.resolution_x,cfg.resolution_y,cfg.resolution_percentage)==(3840,1608,100)
        n=strip.frame_final_end
    assert n==901,n
for strip in (s for s in seq.strips if s.type=='SOUND'):
    assert strip.sound.packed_file.size>1000000
    assert strip.frame_final_start==1 and strip.frame_final_end==901
row.update(nativeShots=15,filmShots=15)
# Compare the actual sequencer output with the packed samples, even if the
# original mix files are no longer present. Ignore only the encoder's tail padding.
audio=[s for s in seq.strips if s.type=='SOUND']
def mixcheck(folder,master):
    for i in range(1,8):seq.channels[i].mute=master!=(i==7)
    edit.frame_set(1)
    path=Path(folder)/('master.wav' if master else 'stems.wav')
    B.ops.sound.mixdown(filepath=str(path),container='WAV',codec='PCM',format='F32')
    rate,data=wavfile.read(path)
    assert rate==48000 and 1440000<=len(data)<1441024
    expected=np.zeros((1440000,2),dtype=np.float32)
    for strip in audio:
        if master!=(strip.channel==7):continue
        rate,source=wavfile.read(BytesIO(strip.sound.packed_file.data))
        assert rate==48000 and source.shape==expected.shape
        expected+=source*strip.volume
    error=float(np.max(np.abs(data[:1440000]-expected)))
    assert error<.00001 and float(np.std(data))>.05,error
    return error
with TemporaryDirectory() as folder:
    row['stemMixError']=mixcheck(folder,False)
    row['masterMixError']=mixcheck(folder,True)
print('Packed soundtrack verified',row['masterMixError'],row['stemMixError'],flush=True)
still(edit,158,'release',33)
still(edit,785,'release-finish',33)
if proofs:
    seq.channels[9].mute=True
    for s in B.data.scenes:
        s.cycles.samples=6
    still(edit,43,'linked-light',23)
    still(edit,232,'linked-race',26)
    still(edit,857,'linked-identity',36)
(review/'blender.json').write_text(json.dumps(results,indent=2,ensure_ascii=False)+'\n')
print('Verified four projects, 15 edits, seven audio tracks and all native scene links.',flush=True)
