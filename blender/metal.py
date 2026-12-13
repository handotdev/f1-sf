"""Optional Metal worker. Processes the same saved Cycles animation from the end."""
import bpy as b
from pathlib import Path
import time,sys,os
root=Path.cwd()
b.ops.wm.open_mainfile(filepath=str(root/'blender/Light study.blend'))
pref=b.context.preferences.addons['cycles'].preferences
pref.compute_device_type='METAL'
gpu=False
for device in pref.get_devices_for_type('METAL'):
    device.use=device.type=='METAL'
    gpu=gpu or device.use
    print(device.name, device.use, flush=True)
if not gpu:raise RuntimeError('Metal unavailable')
sc=b.context.scene;sc.cycles.device='GPU'
sc.render.use_persistent_data=True;sc.cycles.samples=int(os.environ.get('SAMPLES','56'))
folder=root/os.environ.get('OUT','.work/frames')
folder.mkdir(exist_ok=True,parents=True)
test='--test' in sys.argv
frames=range(120)
if '--select' in sys.argv:frames=[int(k) for k in sys.argv[sys.argv.index('--select')+1].split(',')]
for n in ([119] if test else reversed(frames)):
    file=folder/('%04d.png'%n)
    if file.exists():continue
    if '--share' in sys.argv and (n<2 or (folder/('%04d.png'%(n-2))).is_file()):break
    print('Rendering',n,flush=True)
    sc.frame_set(n+1);temp=file.with_suffix('.partial.png');sc.render.filepath=str(temp)
    begin=time.monotonic()
    b.ops.render.render(write_still=True)
    temp.replace(file)
    print('Frame',n,'in',round(time.monotonic()-begin,2),'s',flush=True)
