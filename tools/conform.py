"""Deliver the 30 s film and web copy from the full-resolution source sequence."""
import struct,sys,subprocess,time
from pathlib import Path
import imageio_ffmpeg
from scipy.io import wavfile
ff=imageio_ffmpeg.get_ffmpeg_exe()
frames=Path('.work/frames')
score=Path('.work/score.wav')
def check_source():
    missing=[]
    for i in range(900):
        target=frames/f'{i:04d}.png'
        if not target.is_file():
            missing.append(i)
            continue
        with target.open('rb') as f:
            head=f.read(24)
            f.seek(-12,2)
            tail=f.read(12)
        if head[:8]!=b'\x89PNG\r\n\x1a\n' or tail[4:8]!=b'IEND':missing.append(i)
        assert struct.unpack('>II',head[16:])==(3840,1608),target
    return missing
def encode(web):
    filename=Path('public/assets/APEX.mp4' if web else 'APEX-2086.mp4')
    temp=filename.with_name('.'+filename.stem+'-encoding.mp4')
    dims='1920:804' if web else '3840:1608'
    vf='fade=t=in:st=0:d=0.366667,scale='+dims+':flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1'
    args=[ff,'-y','-hide_banner','-loglevel','warning','-stats','-xerror','-framerate','30','-start_number','0','-i',str(frames/'%04d.png'),'-i',str(score),
          '-map','0:v:0','-map','1:a:0','-t','30','-vf',vf,'-c:v','libx264','-preset','slow',
          '-profile:v','high','-level:v','4.1' if web else '5.1','-crf','18.75' if web else '15.25',
          '-color_primaries','bt709','-color_trc','iec61966-2-1','-colorspace','bt709','-color_range','tv',
          '-force_key_frames','2,4,7,9,11,13,14.5,16,18,19.5,21,23,24,27','-g','60',
          '-c:a','aac','-b:a','224k' if web else '288k','-ar','48000','-ac','2',
          '-movflags','+faststart','-metadata','title=APEX — San Francisco 2086','-metadata','artist=APEX',
          '-metadata','comment=Breakwater • Original stereo score and sound design / 30 fps / 2.39:1',str(temp)]
    subprocess.run(args,check=True)
    temp.replace(filename)
    print('\n',filename,filename.stat().st_size,'bytes',flush=True)
if __name__=='__main__':
    rate,samples=wavfile.read(score)
    assert rate==48000 and samples.shape==(30*48000,2)
    missing=check_source()
    while missing and '--wait' in sys.argv:
        print('Awaiting',len(missing),'frames from',missing[0],'to',missing[-1],flush=True)
        time.sleep(18)
        missing=check_source()
    if missing:sys.exit(f'Missing or incomplete frames {missing}')
    if '--master' not in sys.argv:encode(True)
    if '--web' not in sys.argv:encode(False)
