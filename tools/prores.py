"""Optional high-bitrate editing master directly from the original PNG sequence.
The portable project and website use H.264 and do not depend on this file.
"""
from pathlib import Path
import numpy as np
import json,subprocess,sys
from scipy.io import wavfile
from conform import check_source,ff,score,frames

output=Path('APEX-2086-ProRes.mov')
stage=Path('.work/APEX-2086-encode.mov')
dims='3840:1608'
base=[ff,'-hide_banner','-nostdin','-xerror']
def encode():
    missing=check_source()
    if missing:raise RuntimeError(f'{len(missing)} frames unavailable')
    vf='fade=t=in:st=0:d=0.366667,scale='+dims+':flags=lanczos+accurate_rnd:out_color_matrix=bt709:out_range=tv,format=yuv422p10le,setsar=1'
    subprocess.run(base+['-y','-loglevel','warning','-stats','-framerate','30','-start_number','0',
        '-i',str(frames/'%04d.png'),'-i',str(score),
        '-map','0:v:0','-map','1:a:0','-t','30','-vf',vf,
        '-c:v','prores_ks','-profile:v','3','-pix_fmt','yuv422p10le','-threads:v','8',
        '-color_primaries','bt709','-color_trc','iec61966-2-1','-colorspace','bt709','-color_range','tv',
        '-c:a','pcm_s24le','-ar','48000','-ac','2',
        '-timecode','01:00:00:00','-metadata','title=APEX — San Francisco 2086',
        '-metadata','comment=30 fps • Breakwater • Original stereo mix',
        str(stage)],check=True)
    print('Encoded',stage,stage.stat().st_size,flush=True)

def verify(path):
    def decode(opts):
        r=subprocess.run(base+['-i',str(path),*opts],capture_output=True,check=True)
        return r.stdout,r.stderr.decode()
    # Decode every picture and both channels. Compare the measured picture
    # sequence and audio with the compressed release and uncompressed mix.
    probe=['-an','-vf','scale=240:100:flags=area,format=gray','-f','rawvideo','pipe:1']
    y,metadata=decode(probe)
    video=next(x.strip() for x in metadata.splitlines() if 'Video: prores' in x)
    audio=next(x.strip() for x in metadata.splitlines() if 'Audio: pcm_s24le' in x)
    print(video,audio,sep='\n',flush=True)
    assert 'apch' in video and 'yuv422p10le' in video and '3840x1608' in video and '30 fps' in video
    assert '48000 Hz, stereo' in audio and 'Duration: 00:00:30.00' in metadata
    assert '01:00:00:00' in metadata
    pictures=np.frombuffer(y,dtype=np.uint8).reshape(-1,24000)
    assert len(pictures)==900
    release=subprocess.run(base+['-loglevel','error','-i','APEX-2086.mp4',*probe],capture_output=True,check=True)
    alternate=np.frombuffer(release.stdout,dtype=np.uint8).reshape(900,-1)
    error=np.abs(pictures.astype(np.int16)-alternate).mean(axis=1)
    assert error.max()<2.75,(error.max(),error.argmax())
    samples,_=decode(['-vn','-f','f32le','pipe:1'])
    samples=np.frombuffer(samples,dtype='<f4').reshape(-1,2)
    rate,reference=wavfile.read(score)
    assert rate==48000 and samples.shape==reference.shape==(1440000,2)
    difference=float(np.max(np.abs(samples-reference)))
    assert difference<=1.3e-7,difference
    record={'file':str(output),'bytes':path.stat().st_size,'seconds':30,
            'frames':len(pictures),'fps':30,'startTimecode':'01:00:00:00',
            'video':video,'audio':audio,'pcmFrames':len(samples),'maxAudioError':difference,
            'meanLumaDifferenceVsMP4':float(error.mean()),'maxMeanLumaDifferenceVsMP4':float(error.max())}
    Path('review').mkdir(exist_ok=True)
    Path('review/prores.json').write_text(json.dumps(record,indent=2)+'\n')
    print(json.dumps(record,indent=2),flush=True)
if __name__=='__main__':
    if '--verify' in sys.argv:
        verify(stage if stage.exists() else output)
    else:
        encode()
        verify(stage)
    if stage.is_file():stage.replace(output)
