"""APEX / Breakwater. A 120 BPM stereo cue and synthesized trackside sound.
48 kHz, one sample clock shared with the 30 fps edit. No samples or source recordings.
Run from the project root. Add --stems for the separate mix elements.
"""
from pathlib import Path
import numpy as np
from scipy import signal, ndimage
from scipy.io import wavfile
import math, sys
R=48000
out=Path('.work')
out.mkdir(exist_ok=True)
tau=2*np.pi
sin=np.sin
exp=np.exp
sqr=np.sqrt
def times(length):return np.arange(round(length*R),dtype=float)/R
def freq(n):return 440*2**((n-69)/12)
def limit(a):return np.clip(a,0,1)
def slope(t,a,b):
    x=limit((t-a)/(b-a))
    return x*x*(3-2*x)
def env(t,a=.004,r=.05):return slope(t,0,a)*slope(t,t[-1],t[-1]-r)
def graph(t,*pairs):return np.interp(t,pairs[::2],pairs[1::2])
def unit(x):return x/(np.sqrt(np.mean(x*x))+1e-9)
def filt(x,lo=0,hi=0,n=2):
    if not (lo or hi):return x
    mode='bandpass' if lo and hi else 'highpass' if lo else 'lowpass'
    coeff=signal.butter(n,[lo,hi] if lo and hi else (lo or hi),mode,fs=R,output='sos')
    return signal.sosfilt(coeff,x,axis=0)
def noise(t,lo,hi,n=2):return unit(filt(rng.standard_normal(len(t)),lo,hi,n))
def bus():return np.zeros((L,2))
def session(seconds,seed=2086):
    global L,T,rng,music,kit,rev,foley,engine,tag
    rng=np.random.default_rng(seed)
    L=R*seconds
    T=times(seconds)
    music,kit,rev,foley,engine,tag=[bus() for _ in range(6)]
def put(b,at,wave,gain=1,pan=0):
    start=int(round(at*R))
    a=max(-start,0)
    z=min(L-start,len(wave))
    if a>=z:return
    part=b[start+a:start+z]
    if wave.ndim==2:
        part+=wave[a:z]*gain
        return
    angle=(np.clip(pan,-1,1)+1)*np.pi/4
    if np.ndim(angle):angle=angle[a:z]
    part[:,0]+=gain*wave[a:z]*np.cos(angle)
    part[:,1]+=gain*wave[a:z]*sin(angle)
def integral(f):return np.cumsum(f)*(tau/R)
def delays(x,taps):
    b=bus()
    for ms,amt,flip in taps:put(b,ms*.001,x[:,::-1] if flip else x,amt)
    return b
def space(x,seconds,damp,pre=0):
    t=times(seconds)
    b=bus()
    for ch in [0,1]:
        w=filt(rng.normal(size=len(t)),160,damp)
        w*=slope(t,pre,pre+.046)*exp(-6.75*t/seconds)
        w/=np.linalg.norm(w)
        direct=x[:,ch]*.65+x[:,1-ch]*.35
        b[:,ch]=signal.oaconvolve(direct,w,mode='full')[:L]
    return b
def contact(at,gain,pan,low=1000):
    t=times(.105)
    c=noise(t,low,8900)
    resonant=sum(sin(tau*t*f)*exp(-t*e) for f,e in [(1732,114),(1090,49),(4390,143)])
    wave=(c*exp(-t*328)+resonant*.41)*env(t,.00012,.031)
    put(foley,at,wave,gain,pan);put(rev,at,wave,gain*.36,pan)
def wind(at,dur,gain,pan,peak=.46,low=80,hi=4500):
    t=times(dur)
    ramp=slope(t,0,dur*peak)*slope(t,dur,dur*peak)
    pos=pan*(1-2*slope(t,0,dur))
    for k in [-1,1]:
        w=noise(t,low,hi*.27)*.75+noise(t,hi*.28,hi)*ramp**3*.5+noise(t,60,170)*.42
        w*=ramp**1.64
        put(foley,at,w,gain*.79,np.clip(pos+k*.27,-1,1))
def thump(at,gain,lift=0):
    t=times(1.86)
    f=44+lift
    phase=tau*(t*f+53*.091*(1-exp(-t/.091))+106*.013*(1-exp(-t/.013)))
    wave=(sin(phase)+.34*sin(phase*2+.08)+.18*sin(phase*3))*exp(-t*2.86)
    hit=noise(t,42,207)*exp(-t*3.78)+.53*noise(t,255,5700)*exp(-t*15.6)
    put(kit,at,env(t,.002,.34)*(wave+.279*hit),gain)
    put(rev,at,hit*env(t,.002,.34),gain*.38)
def kick(at,gain,body=47):
    t=times(.484)
    p=tau*(body*t+5.41*(1-exp(-t*23))+1.36*(1-exp(-t*225)))
    sound=np.tanh(1.44*(sin(p)+.18*sin(2*p+.21)))*exp(-t*8.94)
    click=noise(t,2400,8500)*exp(-t*261)*.461
    put(kit,at,(sound+click)*env(t,.00044,.131),gain)
def snare(at,gain):
    t=times(.625)
    w=noise(t,1050,9900)*exp(-t*19)
    for delta in [0,.011,.019]:
        w+=noise(t,500,3800)*slope(t,delta,delta+.0004)*exp(-np.abs(t-delta)*88)*.66
    w+=sin(tau*(181*t+.91*(1-exp(-t*68))))*exp(-t*22)*.86
    w*=env(t,.00048,.111)
    put(kit,at,w,gain,-.12);put(rev,at,w,gain*.89,.12)
def hat(at,gain,pan,decay=64):
    t=times(.26)
    b=noise(t,7100,13900,4)
    w=(b+.23*sin(tau*10571*t)*sin(tau*3203*t))*exp(-t*decay)*env(t,.00022,.073)
    put(kit,at,w,gain,pan)
def bass(at,dur,n,gain,open=.68):
    t=times(dur+.067)
    f=freq(n)
    p=tau*(f*t+.14*(1-exp(-t*59)))
    wave=.97*sin(p)+.34*sin(2*p+.24)
    for k in [3,4,5,6,7,10,12,15]:
        wave+=1.08/k*open*exp(-t*k*1.38)*sin(k*p+.38*sin(tau*4.65*t))
    wave=filt(np.tanh(wave*1.32),22,740+open*1120)
    put(music,at,wave*env(t,.003,.079)*(.65+.35*exp(-t*2.65)),gain)
def pad(at,dur,notes,gain,attack=.4,release=.84,bright=0):
    t=times(dur)
    w=env(t,attack,release)
    for j,n in enumerate(notes):
        for k in [-1,1]:
            p=tau*(t*freq(n)*(1+k*rng.uniform(.0013,.0049)))+.119*sin(tau*t*.289)+rng.uniform(0,tau)
            a=sin(p)+.37*sin(2*p+.1)+.21*sin(3*p+.13)+.11*sin(4*p)
            if bright:
                for h in range(5,13):a+=bright*1.28*sin(h*p)/h
            cutoff=.837+.163*sin(tau*.64*t+.74*j)
            put(music,at,a*w*cutoff,gain/sqr(len(notes)*1.7),k*.79)
def glass(at,n,gain,pan=0,dur=1.6,b=None,body=1):
    if b is None:b=music
    t=times(dur);p=tau*t*freq(n)
    a=sin(p+.242*sin(p*2.009)*exp(-t*9.))*exp(-t*2.77/dur)
    for ratio,level,fall in [(1.002,.45,4),(2.003,.31,5),(2.998,.28,7),(4.039,.163,13),(6.117,.093,23)]:
        a+=sin(ratio*p)*level*body*exp(-t*fall/dur)
    a*=env(t,.0028,dur*.315)
    put(b,at,a,gain,pan)
    put(rev,at,a,gain*.65,pan)
    for d,g,side in [(.375,.239,-.78),(.75,.087,.68)]:put(b,at+d,a,gain*g,side)
def pluck(at,n,gain,pan,gate=.12):
    t=times(gate+.269)
    p=tau*(freq(n)*t+.024*(1-exp(-t*128)))
    wave=sin(p)+.4*sin(p*1.999)*exp(-t*8)
    for h in [3,4,5,6,7,8,9,10,11]:
        wave+=.91/h*sin(p*h)*exp(-t*h*5)
    w=wave*exp(-t*.94/gate)*env(t,.0015,.16)
    put(music,at,w,gain,pan);put(rev,at,w,gain*.49,pan)
    put(music,at+.375,w,gain*.216,-pan*.88)

if __name__=='__main__':
    session(30)
    # 01 — Light crossing the body, then the driver.
    pad(0,4.11,[42,49,56,64,69],.083,.628,.751)
    bass(.11,1.631,30,.203,.36)
    glass(.255,73,.106,-.41,2.18)
    glass(.996,76,.084,.45,1.97)
    glass(1.741,78,.081,.07,1.74)
    wind(.029,2.08,.047,-.78,.61,260,6600)
    for i,d in enumerate([.347,.371,.491,1.506,1.541,1.789,1.806]):contact(d,.093 if i%2 else .056,-.54 if i<3 else .43)
    thump(1.995,.335,2.25)
    bass(2.008,1.677,30,.218,.57)
    wind(1.84,2.19,.085,.68,.977,31,6200)
    for i,d in enumerate([2,2.375,2.75,3,3.25,3.5,3.625,3.75]):
        pluck(d,[54,61,64,66,69,73,76,78][i],.059+.007*i,(-1)**i*.46,.083)
    for start,end,p1,p2,a in [(1.846,2.92,42,119,.055),(2.59,3.947,64,194,.081)]:
        t=times(end-start);p=integral(p1+(p2-p1)*slope(t,.01,t[-1]))
        w=sin(p)+.37*sin(2*p)+.218*sin(3*p)*sin(.5*p)
        put(foley,start,w*env(t,.33,.059),a)
    # 02 — The score opens on the bridge. Chords sustain across picture edits.
    for j,(at,dur,notes) in enumerate([
        (3.952,4.55,[42,49,57,61,68]),(7.965,2.57,[38,45,54,61,64]),
        (9.96,2.63,[40,47,56,59,66]),(11.95,2.47,[42,49,57,61,68]),
        (13.965,2.48,[38,45,52,57,61]),(15.959,2.52,[42,49,57,61,68]),
        (17.942,2.621,[45,52,59,61,68]),(19.95,2.51,[40,47,54,59,64]),
        (21.953,2.09,[37,44,52,56,64])]):
        pad(at,dur,notes,.09 if j<4 else .112,.125,.677,.58 if j<5 else .9)
    for d in [4.,7.,9.,11.,13.,14.5,16,18,19.5,21,23]:
        thump(d,.353 if d in [4,16,21] else .216,2.25)
    for j,n in enumerate([30,30,26,28,30,26,30,33,28,25]):
        at=4+j*2
        early=j<3
        kicks=[0,.75,1.5] if j==0 else [0,.625,1,1.75] if j in [1,2,4,6] else [0,.5,.875,1.5,1.75]
        if j==5:kicks=[0,.5,1.25,1.5,1.625,1.75]
        if j==9:kicks=[0,.375,.75,1,1.25,1.375,1.5,1.625]
        for k in kicks:
            kick(at+k,.462 if k%1==0 else .323 if k%1==.5 else .273)
        for d in ([1] if j<2 else [.5,1.5]):
            snare(at+d,.114 if j<2 else .136)
        for i in range(16):
            if i%2 and (early or i%4==1):continue
            if j==9 and i>13:continue
            hat(at+i*.125+(i%2)*.009,(.034 if i%4==2 else .017)*rng.uniform(.86,1.19),rng.uniform(-.68,.68),29 if i%8==6 else 82)
        for k,hold,interval in [(0,.32,0),(.38,.106,12),(.626,.251,0),(.997,.244,0),(1.376,.111,7),(1.502,.287,0),(1.876,.095,12)]:
            if j==9 and k>1.6:continue
            bass(at+k,hold,n+interval,.24 if not interval else .115,.61+.035*j)
        motif=[0,7,12,15,19,22,19,12] if n==30 else [0,7,12,16,19,23,19,12]
        if n==25:motif=[0,7,12,15,19,22,19,12]
        for k,i in enumerate(motif):
            if j<2 and k not in [1,3,6]:continue
            if j==9 and k>6:continue
            pluck(at+k*.25,n+12+i,.063+.003*j,(-1)**k*.46,.099+.031*(k%3))
    for at,n in [(4.04,73),(4.756,76),(5.5,78),(7,81),(8.128,78),(9.,76),(10.51,71),
                 (12.011,73),(12.75,76),(13.5,78),(14.507,81),(16.,85),(16.75,88),(17.5,90),
                 (18.53,85),(19.51,83),(20.012,80),(21.,78),(22.,80),(22.75,85)]:
        glass(at,n,.099 if n<82 else .081,rng.uniform(-.6,.6),1.41,body=.64)
    # 03 — Stretched final pass and a three-note signature.
    thump(24,.384,2.25)
    pad(23.953,3.172,[38,45,54,61,64,69,76],.161,.18,.592,.33)
    bass(24,2.453,26,.278,.31)
    glass(24.074,85,.117,-.36,2.138)
    glass(24.796,81,.075,.49,2.14)
    glass(25.543,76,.072,.011,1.52)
    wind(25.657,1.31,.079,.84,.95,310,3900)
    wind(26.836,.64,.072,-.94,.397,75,6700)
    thump(27.012,.451,2.25)
    bass(27.016,1.285,30,.238,.34)
    pad(27.035,2.888,[42,49,57,61,68],.089,.094,1.67)
    for d,n,p in [(27.055,73,-.37),(27.183,76,.21),(27.408,78,.012)]:
        glass(d,n,.143,p,2.265,tag,.77)
        glass(d,n-12,.073,-p*.4,2.078,tag,.57)
        contact(d,.071,p)


    # 04 — Crank, exhaust harmonics, intake flutter, gearbox and wind. RPM envelopes
    # differ between cuts, since the cameras travel with different cars.
    def motor(at,dur,curve,gain,pan=0,shifts=(),muffle=0,wide=0):
        t=times(dur)
        hz=graph(t,*curve)
        gate=env(t,.056,.078)
        for d in shifts:
            gate*=1-.683*slope(t,d-.014,d+.008)*slope(t,d+.102,d+.028)
            u=times(.168)
            thud=sin(tau*(51*u+2.02*(1-exp(-u*52))))*exp(-u*31)+.37*noise(u,145,2130)*exp(-u*49)
            hitGain=graph(d,*gain) if isinstance(gain,tuple) else gain
            put(foley,at+d,env(u,.00041,.05)*thud,hitGain*.82)
            contact(at+d+.022,hitGain*.33,rng.uniform(-.4,.4))
        p=integral(hz*(1+.0035*noise(t,8,54)+.00121*sin(t*263)))
        hiss=noise(t,880,3460)
        mod=.133*sin(.51*p+.4)+.088*noise(t,5,39)
        w=(.331*sin(.5*p)+.481*sin(p)+.368*sin(p*1.5+.48)+.196*sin(2*p)+.143*sin(2.5*p+.62)
           +.591*sin(3*p+mod)+.238*sin(4.5*p+.45)+.24*sin(6*p+2*mod)+.132*sin(9*p+3*mod)
           +.071*sin(12*p)+.083*sin(4*p+.23)+.093*sin(7*p+.375))
        w=np.tanh((w+.078*hiss)*1.39)*(.85+.089*noise(t,5,37))
        turbine=integral(hz*5.56+141+noise(t,2,17)*6)
        w+=.087*sin(turbine)+.081*hiss*(1+.48*sin(3*p))+.059*noise(t,70,730)
        w=filt(w,61,4970-muffle*3470)
        if isinstance(pan,tuple):pan=graph(t,*pan)
        if isinstance(gain,tuple):gain=graph(t,*gain)
        w=w*gate*gain
        put(engine,at,w,1,pan)
        put(engine,at+.0097,w,wide*.21,.86)
        put(engine,at+.0231,w,wide*.154,-.86)
    def passing(at,release,gain,side,rate=199):
        t=times(release)
        u=t/release
        d=(u-.461)*13
        depth=(1+d*d)**.61
        pitch=rate*(1-.236*d/sqr(1+d**2))
        p=integral(pitch*(1+.005*noise(t,9,29)))
        wave=.41*sin(p)+.48*sin(p*1.5+.29)+.68*sin(3*p)+.34*sin(6*p+.47)+.18*sin(9*p+.35)
        w=(np.tanh(wave*1.64)+.29*noise(t,55,940))/depth
        put(engine,at,w*env(t,.08,.118),gain,side*(.72+.17*np.tanh(d)))
        wind(at+.278*release,.39*release,gain*.304,side,.42,37,4170)
    motor(2.61,1.352,[0,62,.24,77,.8,132,1.347,227],.092,-.12,muffle=.73)
    motor(4.168,2.945,[0,149,1.01,191,1.82,220,1.902,182,2.94,214],
          (0,.012,1.61,.048,2.945,.148),(.0,-.71,2.,-.34,2.945,.03),[1.826],.68)
    motor(6.972,2.086,[0,161,.721,224,.783,184,1.67,229,1.753,201,2.08,218],.196,.044,[.732,1.681],.06,1)
    motor(8.95,2.151,[0,193,.523,224,.599,195,1.76,216,2.13,206],.142,(0,.47,2.15,.167),[.531],.39,.5)
    motor(10.931,2.189,[0,212,.786,176,.84,214,1.64,173,1.686,212,2.18,191],.135,(0,-.36,2.18,.286),[.796,1.642],.28,.63)
    motor(12.938,1.659,[0,185,1.1,223,1.18,202,1.65,219],.152,-.043,[1.103],.77,.16)
    motor(14.434,1.688,[0,186,.6,157,.652,184,1.65,203],.092,.14,[.604],.55)
    motor(15.94,2.122,[0,163,.781,224,.829,191,1.936,224,2.11,217],.175,(0,-.274,2.12,.038),[.786],.24,.77)
    motor(17.934,1.672,[0,174,.886,217,.969,188,1.67,212],.133,.343,[.893],.5,.065)
    motor(19.435,1.656,[0,189,.694,218,.807,199,1.656,222],.136,(0,.39,1.66,-.384),[.712],.36,.56)
    motor(20.936,3.048,[0,158,.75,204,1.339,226,1.413,191,2.14,216,2.96,231],.181,-.061,[1.35],0,1)
    motor(23.943,2.911,[0,198,.344,163,1.24,91,2.847,41],(0,.143,.813,.072,2.911,.009),-.18,muffle=.82,wide=.71)
    for cue in [(5.61,2.15,.095,-1,188),(6.22,1.66,.133,1,196),(8.58,1.948,.148,-1,207),
                (10.96,2.25,.137,-1,193),(13.164,1.579,.099,.945,205),(14.39,1.677,.118,-.84,169),
                (16.198,1.969,.146,.882,211),(18.066,1.339,.081,-.931,198),(19.27,1.858,.152,-.966,188),
                (21.518,1.55,.115,1,200),(22.544,1.775,.164,.9,213),(23.26,2.237,.113,-.957,146)]:
        passing(*cue)
    for ch,side in enumerate([-1,1]):
        road=noise(T,55,390)*.51+noise(T,588,5400)*.45+noise(T,3700,8400)*.092
        gusts=noise(T,1,12)
        curve=graph(T,0,0,3.94,0,4.38,.01,5.794,.022,6.982,.052,9,.032,12.93,.046,13.056,.023,14.479,.029,14.586,.015,16,.039,18,.065,19.481,.042,20.915,.029,21.13,.047,23.75,.052,24.192,.024,26.623,.009,26.967,0)
        engine[:,ch]+=road*(1+gusts*.19)*curve
    for d,sign,a in [(6.848,.72,.043),(8.82,-.7,.042),(10.967,.63,.05),(12.934,-.89,.049),(14.485,.82,.049),(15.934,-.61,.061),(17.95,.46,.05),(19.45,-.82,.045),(20.91,.34,.052),(22.93,-.6,.047),(23.94,.83,.086)]:
        wind(d-.371,.827,a,sign,.461,60,4710)
    # Short packets of slip under braking before the overhead switchback.
    for step,pan,f0,level in [(0,-.47,1160,.041),(.09,.41,871,.031)]:
        t=times(1.146)
        slip=slope(t,0,.196)*slope(t,1.145,.597)
        whine=integral(f0*(1-.23*slope(t,.071,.93)+noise(t,7,47)*.024+.006*sin(t*129)))
        w=sin(whine)+.28*sin(whine*2.034)+.68*noise(t,1100,3670)
        put(foley,14.287+step,w*slip*(.66+.35*noise(t,3,23)),level,pan)
    # Tungsten grit and intermittent contact at high load.
    for start,dur,gain in [(7.19,1.67,.055),(9.337,1.12,.026),(16.367,1.34,.034),(21.062,1.833,.059)]:
        t=times(dur)
        wave=noise(t,3480,12820)*(.72+.22*noise(t,5,28))*env(t,.34,.37)
        put(foley,start,wave,gain*.47,.22)
        for dt in rng.uniform(.01,dur-.05,round(49*dur)):
            x=times(rng.uniform(.014,.055))
            ping=(sin(tau*x*rng.uniform(3770,8910))+.65*noise(x,3941,12001))*exp(-x*139)*env(x,.000135,.006)
            put(foley,start+dt,ping,rng.uniform(.18,1.12)*gain,rng.uniform(-.84,.84))
    # Early and late tunnel reflections, then an abrupt opening back into daylight.
    mouth=engine*(slope(T,20.937,21.129)*slope(T,23.938,23.477))[:,None]
    engine+=filt(delays(mouth,[(36,.31,True),(83,.3,False),(139,.248,True),(207,.174,True),(286,.121,False)]),80,3820)+.43*space(mouth,1.53,5370)
    # Tight pumping around the percussion. A short rest before each major downbeat.
    duck=unit(filt(kit,27,91))
    envelope=ndimage.uniform_filter1d(np.abs(duck),round(R*.098),axis=0)
    music*=.973-.146*np.minimum(2.4,envelope)
    music+=.32*space(music,2.34,5730,.026)
    amb=.69*space(rev,3.68,6830,.018)+.248*space(foley,1.05,8700)
    for d,before in [(4,.088),(16,.058),(24,.109),(27.005,.061)]:
        shade=1-.866*slope(T,d-before-.052,d-before)*slope(T,d,d-.006)
        for stem in [music,foley,kit,engine]:stem*=shade[:,None]
    engine*=graph(T,0,1,8.91,1,9.09,.84,12.86,.81,13,.784,14.53,.61,15.928,.64,16.11,.918,18,.83,20.867,.875,21.07,.944,23.88,.933,24.11,1)[:,None]
    for b in [kit,music,engine,foley,amb,tag]:
        b*=(env(T,.08,.751)*graph(T,0,.671,1.91,.691,2,.817,3.7,.929,4,1))[:,None]
    busses={'Music':music,'Percussion':kit,'Engine':engine,'Air':foley,'Reflections':amb,'Signature':tag}
    mix=filt(sum(busses.values()),24,17650)
    rms=lambda x:np.sqrt(np.mean(x*x))
    print('Bus dBFS',[(key,round(float(20*np.log10(rms(b))),1)) for key,b in busses.items()])
    if '--stems' in sys.argv:
        (out/'stems').mkdir(exist_ok=True)
        for key,b in busses.items():wavfile.write(out/'stems'/(key+'.wav'),R,b.astype('float32'))
    # Soft, stereo-linked compression below a true-peak margin for AAC delivery.
    meter=np.max(np.abs(mix),axis=1)
    m=ndimage.uniform_filter1d(meter,round(R*.117))
    ratio=1/(1+np.maximum(m-.132,0)*2.28)
    mix*=ratio[:,None]
    mix=np.tanh(1.36*mix)
    peak=ndimage.maximum_filter1d(np.max(np.abs(mix),axis=1),round(R*.039))
    limiter=np.minimum(.829/(.0001+peak),1.)
    mix*=ndimage.uniform_filter1d(limiter,round(R*.022))[:,None]
    mix*=env(T,.063,.27)[:,None]
    assert np.isfinite(mix).all()
    print('Stereo dBFS',20*np.log10(rms(mix)), 'peak',20*np.log10(np.max(np.abs(mix))),'correlation',np.corrcoef(mix.T)[0,1])
    print('Per-second levels',np.round(20*np.log10(np.sqrt(np.mean(mix.reshape(30,R,2)**2,axis=(1,2)))),1))
    wavfile.write(out/'score.wav',R,mix.astype('float32'))
