"""Slipstream. Three synchronous, sixteen-bar layers for the interactive race.

The cue borrows Breakwater's C#–E–F# signature. Instruments and reverbs from
score.py are printed through the end of their decay and wrapped into the
start. Two seconds of repeated material protect each side of each MP3 loop
from encoder padding. All three playheads run together on the Web Audio clock.
"""
from pathlib import Path
import subprocess
import numpy as np
from scipy.io import wavfile
from scipy import ndimage
import imageio_ffmpeg
import score as s
R=s.R
s.session(40,701)
bars=[0,0,1,2,3,3,2,4,0,1,3,2,1,4,2,5]
harmony=[
 (30,[42,49,57,61,68],[54,61,66,68,73,76]),
 (26,[38,45,54,61,64],[50,57,62,64,69,73]),
 (28,[40,47,56,59,66],[52,59,64,66,71,76]),
 (33,[45,52,57,61,68],[57,64,69,71,73,76]),
 (35,[47,54,57,62,69],[59,62,66,69,73,74]),
 (25,[37,44,52,56,63],[49,56,61,64,68,73])
]
def print_stem(name,x,level=.121):
    out=s.filt(x,27,15800)
    samples=R*32
    # Cut on the downbeat. Fold all tails, including reverb, back into bar 1.
    loop=out[R*2:R*34].copy()
    loop[-R*2:]+=out[:R*2]
    loop[:R*6]+=out[R*34:]
    rms=lambda a:np.sqrt(np.mean(a*a))
    loop*=level/rms(loop)
    loop=.887*np.tanh(1.16*loop)
    print(name,'rms',round(20*np.log10(rms(loop)),2),'dBFS, peak',round(20*np.log10(abs(loop).max()),2))
    return np.concatenate([loop[-R*2:],loop,loop[:R*2]]).astype(np.float32)
def reset():
    for array in [s.music,s.rev,s.kit,s.foley]:array.fill(0)

# Layer 1. Long strings, bowed overtones and a glass motif in the home scene.
for i,chord in enumerate(bars):
    base,notes,pattern=harmony[chord];start=2+2*i
    s.pad(start-.108,2.81,notes,.087,.385,.855,.23)
    if i in [0,4,8,12]:
        s.pad(start-.22,4.93,[notes[0]-12,notes[1]-12],.043,.71,1.52,.04)
    if i in [0,8]:
        for beat,n,g,p in [(0,73,.079,-.33),(.75,76,.071,.39),(1.5,78,.063,-.074)]:
            s.glass(start+beat,n,g,p,2.7,body=.68)
    if i in [3,5,7,11,14,15]:
        s.glass(start+.375,pattern[3],.063,.45,2.76,body=.58)
        s.glass(start+1.245,pattern[1],.048,-.43,1.75,body=.46)
    if i in [3,7,11,15]:s.wind(start+.07,2.14,.019,(-1)**(i//4)*.71,.87,432,8200)
air=print_stem('Sky',s.music+.46*s.space(s.music,3.81,5590,.021)+.57*s.space(s.rev,3.2,6310)+s.foley)
reset()

# Layer 2. A low, syncopated ostinato and a half-time beat. Sub-bass leaves
# space for the crankshaft frequency near 100 Hz.
for i,chord in enumerate(bars):
    root,notes,pattern=harmony[chord];start=2+2*i
    if i%4==0:s.thump(start,.205,2.25)
    for j,at in enumerate(([0,.75,1.5],[0,.625,1.25,1.75],[0,.5,.875,1.5],[0,.75,1.375,1.75])[i%4]):
        s.kick(start+at,.484 if j==0 else .339,46.25)
    s.snare(start+1.004,.119)
    if i%4==3:s.snare(start+1.864,.039)
    for j in range(4):s.hat(start+.257+.5*j,.031+j*.002,(-1)**j*.58,39 if j%2 else 82)
    rhythm=[(0,.467,0),(.62,.242,0),(.894,.08,12),(1.129,.474,0),(1.758,.154,7)]
    if i%4==1:rhythm=[(0,.51,0),(.75,.325,0),(1.25,.224,7),(1.513,.36,0)]
    if i%4==3:rhythm=[(0,.739,0),(.774,.234,12),(1.256,.188,0),(1.5,.265,0)]
    for k,(at,hold,n) in enumerate(rhythm):
        s.bass(start+at+.018,hold,root+n,.214 if n==0 else .164,.42 if n==0 else .76)
duck=ndimage.uniform_filter1d(np.abs(s.unit(s.filt(s.kit,32,94))),round(R*.079),axis=0)
low=print_stem('Pulse',s.kit+s.music*(1-.182*np.minimum(2.6,duck))+.433*s.space(s.rev,1.83,7940),.137)
reset()

# Layer 3. Acceleration, overtakes and boost bring out the upper register.
for i,chord in enumerate(bars):
    _,_,pattern=harmony[chord];start=2+2*i
    for j in range(16):
        t=start+j*.125
        if j in [0,3,6,9,10,12,15] or i%4==3 and j>11:
            n=pattern[([0,3,2,1,5,4,2,1,0,2,5,3,4,3,1,2][j]+(i//4)%2)%6]
            if i%4==2 and j in [3,12]:n+=12
            s.pluck(t,n,.087 if j%3==0 else .067,np.sin(i*4+j*1.16)*.68,.121 if j%4 else .177)
        if j%2 or i%4==3 and j>12:
            s.hat(t+.003,.017 if j%4!=3 else .028,(-1)**(j//2)*.642,74)
    if i%4 in [1,3]:s.contact(start+1.741,.073,-.58)
    if i in [2,6,10,14]:
        for n,d,p in [(pattern[4],.714,.41),(pattern[3],1.23,-.55),(pattern[2],1.718,.27)]:
            s.glass(start+d,n,.047,p,1.54)
top=print_stem('Lift',s.music+s.kit+s.foley+.51*s.space(s.rev,2.84,6370)+.19*s.space(s.music,2.07,4650),.104)
mix=np.concatenate([air,low,top])
assert mix.shape==(108*R,2) and np.isfinite(mix).all()
wav=s.out/'Slipstream.wav'
wavfile.write(wav,R,mix)
dst=Path('public/assets/slipstream.mp3')
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-i',str(wav),
    '-ar',str(R),'-c:a','libmp3lame','-b:a','160k','-metadata','artist=APEX',
    '-metadata','title=Slipstream • Sky / Pulse / Lift',str(dst)],check=True)
print(dst,dst.stat().st_size,'bytes')
