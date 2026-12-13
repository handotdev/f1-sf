"""Decode both delivery copies and check timing, dynamic range, shot boundaries, and audio."""
import imageio_ffmpeg,subprocess,struct,json,re,sys
import numpy as np
from pathlib import Path
ff=imageio_ffmpeg.get_ffmpeg_exe()
cuts=[0,60,120,210,270,330,390,435,480,540,585,630,690,720,810,900]
probes=[29,106,166,237,298,357,411,459,509,561,612,668,708,771,853]
def call(args):
    return subprocess.run([ff,'-hide_banner','-nostdin','-xerror',*args],stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
def boxes(data):
    pos=0
    while len(data)-pos>=8:
        n,name=struct.unpack_from('>I4s',data,pos)
        skip=8
        if n==1:n=struct.unpack_from('>Q',data,pos+8)[0];skip=16
        if not n:n=len(data)-pos
        if n<skip:raise ValueError(name)
        yield name,data[pos+skip:pos+n]
        pos+=n
def integer(buf,offset=0):return struct.unpack_from('>I',buf,offset)[0]
def audit(file,width,height,tag):
    meta={'file':file,'byteSize':Path(file).stat().st_size,'resolution':[width,height]}
    tree=dict(boxes(memoryview(Path(file).read_bytes())))
    assert list(tree).index(b'moov')<list(tree).index(b'mdat')
    movie=tree[b'moov']
    mvhd=dict(boxes(movie))[b'mvhd']
    duration=integer(mvhd,16)/integer(mvhd,12)
    assert duration==30,duration
    meta['seconds']=duration
    tracks=[]
    for kind,payload in boxes(movie):
        if kind!=b'trak':continue
        tables=dict(boxes(dict(boxes(payload))[b'mdia']))
        media=bytes(tables[b'hdlr'][8:12])
        tracks.append(media)
        if media!=b'vide':continue
        detail=tables[b'mdhd']
        scale=integer(detail,12)
        assert integer(detail,16)==scale*30
        sizes=dict(boxes(dict(boxes(tables[b'minf']))[b'stbl']))
        stts=sizes[b'stts']
        assert integer(stts,4)==1 and integer(stts,8)==900 and integer(stts,12)*30==scale
        assert integer(sizes[b'stsz'],8)==900
        assert struct.unpack_from('>HH',sizes[b'stsd'],40)==(width,height)
    assert tracks==[b'vide',b'soun']
    decoded=call(['-loglevel','error','-i',file,'-an','-vf','scale=240:100:flags=area,format=gray','-f','rawvideo','pipe:1'])
    assert not decoded.stderr,decoded.stderr[:500]
    frames=np.frombuffer(decoded.stdout,dtype=np.uint8).reshape(-1,100,240)
    assert len(frames)==900,len(frames)
    meta['frames']=len(frames);meta['fps']=30
    mean=frames.mean((1,2))
    assert min(mean[13:804])>10 and max(mean)<240
    change=np.abs(np.diff(frames.astype('int16'),axis=0)).mean((1,2))
    freeze=[int(i+1) for i in range(4,806) if change[i]<.028]
    assert not freeze,freeze
    meta['shotStats']=[]
    for a,b in zip(cuts,cuts[1:]):
        meta['shotStats'].append({'start':a,'end':b-1,'luma':round(mean[a:b].mean(),2),'cutDelta':round(change[a-1],2) if a else None,'medianFrameDelta':round(float(np.median(change[a:b-1])),2)})
    # Compare local changes to a shot's median. The opening and the ident
    # include intentional fades and are separately inspected on the sheet.
    jumps=[]
    for cut in meta['shotStats'][2:-1]:
        start,stop=cut['start'],min(803,cut['end'])
        delta=change[start:stop]
        centre=float(np.median(delta))
        for idx in np.where(delta>max(centre*4.5,centre+19))[0]:
            jumps.append([int(start+idx+1),round(float(delta[idx]),3)])
        cut['maximumFrameDelta']=round(float(delta.max()),3)
    meta['reviewTransitions']=jumps
    meta['freezes']=freeze
    audio=call(['-i',file,'-vn','-af','ebur128=peak=true','-f','null','-']).stderr.decode()
    assert '48000 Hz, stereo' in audio
    meta['audioSampleRate']=48000
    pcm=call(['-v','error','-i',file,'-vn','-ac','2','-ar','48000','-f','f32le','pipe:1']).stdout
    waves=np.frombuffer(pcm,dtype='<f4').reshape(-1,2)
    assert 0<=len(waves)-1440000<1024 and np.isfinite(waves).all()
    meta['decodedAudioSamples']=len(waves)
    blocks=waves[:1440000].reshape(300,4800,2)
    means=np.sqrt(np.mean(blocks**2,axis=1))
    assert means[2:-6].min()>.00004
    meta['channelRmsDb']=[round(float(10*np.log10(n)),2) for n in (waves**2).mean(axis=0)]
    meta['LUFS']=float(re.findall(r'I:\s*(-?[\d.]+) LUFS',audio)[-1])
    meta['peakDb']=float(re.findall(r'Peak:\s*(-?[\d.]+) dBFS',audio)[-1])
    assert -16.8<meta['LUFS']<-12.1 and meta['peakDb']<-.5
    print(json.dumps(meta,indent=2),flush=True)
    Path('review').mkdir(exist_ok=True)
    Path('review/'+tag+'-film.json').write_text(json.dumps(meta,indent=2)+'\n')
    filt='select='+'+'.join('eq(n\\,'+str(i)+')' for i in probes)+',scale=548:230:flags=lanczos,tile=3x5:padding=4:margin=4:color=0x080a0d'
    call(['-loglevel','error','-i',file,'-an','-vf',filt,'-frames:v','1','-update','1','-y','review/'+tag+'-sheet.png'])
if __name__=='__main__':
    if '--master' not in sys.argv:audit('public/assets/APEX.mp4',1920,804,'web')
    if '--web' not in sys.argv:audit('APEX-2086.mp4',3840,1608,'master')
