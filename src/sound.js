import {gear,redline,clearAt} from './race.js';
import {clamp,smooth} from './course.js';

const ratios=[.5,1.5,3,1.006];
const rpm=(speed,g)=>clamp(speed/redline[g],.43,1)*13800;

// The listener rides with car 07. The horizontal axis follows the selected
// camera, so passing from left to right also works in a reverse tracking shot.
export function passBy(you,other,cameraRight=null,roots=null){
  const dx=other.x-you.x,dz=other.d-you.d;
  const metres=Math.hypot(dx,dz,1.1);
  if(metres>86||other.d>=clearAt)return null;
  const vx=other.v*Math.sin(other.heading||0)-you.v*Math.sin(you.heading||0);
  const vz=other.v*Math.cos(other.heading||0)-you.v*Math.cos(you.heading||0);
  const radial=clamp((vx*dx+vz*dz)/metres,-51,51);
  let horizontal=dx;
  if(cameraRight&&roots){
    const a=roots[0].root.position,b=roots[other.number].root.position;
    horizontal=(b.x-a.x)*cameraRight[0]+(b.y-a.y)*cameraRight[1]+(b.z-a.z)*cameraRight[2];
  }
  const attenuation=1/(1+.009*metres*metres);
  return {
    pan:clamp(1.32*horizontal/(metres+1.24),-.935,.935),
    gain:attenuation*(1-smooth(49,86,metres)),
    pitch:343/(343+radial),
    hz:1020+3000*attenuation
  };
}

// No audio is requested until the sound control is used. All tones, tyre
// noise, intake turbulence and passing engines are synthesized locally.
export class Sound {
  constructor(musicAsset=null){
    this.on=false;this.lastGear=0;this.lastTone=-1;this.lastBump=-1;
    this.musicAsset=musicAsset;this.mix='cinematic';
  }
  create(ctx=new AudioContext()){
    if(this.ctx)return;
    this.ctx=ctx;
    const gain=value=>{const g=ctx.createGain();g.gain.value=value;return g};
    const filter=(type,frequency,q=.62)=>{
      const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;return f;
    };
    const oscillator=(dest,harmonics,amount,seed=0)=>{
      const oscillator=ctx.createOscillator();
      const real=new Float32Array(harmonics.length+1),imag=new Float32Array(real.length);
      harmonics.forEach((amp,i)=>{
        const phase=seed*Math.sin(i*1.742);
        real[i+1]=amp*Math.sin(phase);imag[i+1]=amp*Math.cos(phase);
      });
      oscillator.setPeriodicWave(ctx.createPeriodicWave(real,imag));
      oscillator.connect(gain(amount)).connect(dest);oscillator.start();return oscillator;
    };
    const pan=value=>{const p=ctx.createStereoPanner();p.pan.value=value;return p};
    this.bus=gain(0);
    const limit=ctx.createDynamicsCompressor();
    limit.threshold.value=-14;limit.ratio.value=4.5;
    limit.attack.value=.004;limit.release.value=.17;limit.knee.value=10;
    this.bus.connect(limit).connect(ctx.destination);
    this.trackside=gain(0);this.trackside.connect(this.bus);
    this.musicBus=gain(0);this.musicBus.connect(this.bus);
    this.parts=Array.from({length:3},()=>{const g=gain(0);g.connect(this.musicBus);return g});
    this.setMix(this.mix);
    this.drive=gain(0);
    this.filter=filter('lowpass',2150);
    this.drive.connect(this.filter).connect(this.trackside);
    this.reflections=[];
    // Stagger the two returns to give the tunnel a sense of width.
    for(let side of [-1,1]){
      const echo=ctx.createDelay(.4);echo.delayTime.value=side===-1?.114:.167;
      const ret=gain(0);
      this.filter.connect(echo).connect(filter('lowpass',2160)).connect(ret).connect(pan(side*.72)).connect(this.trackside);
      ret.connect(echo);this.reflections.push(ret);
    }
    this.motor=[
      oscillator(this.drive,[.81,.21,.57,.125,.075,.22,.05,.075,.041,.066,.024,.019],.168,1.7),
      oscillator(this.drive,[.53,.33,.27,.16,.12,.09,.04,.059,.032,.023],.115,2.1),
      oscillator(this.drive,[.91,.22,.16,.083,.048],.058,.92),
      oscillator(this.drive,[.74,.19,.26,.18,.14,.11,.086,.053,.031],.091,1.3)
    ];
    this.boost=gain(0);this.boost.connect(this.drive);
    this.whine=oscillator(this.boost,[.76,.09,.023],.052);
    const buffer=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);
    let seed=2086;
    for(let i=0;i<2;i++){
      let channel=buffer.getChannelData(i);
      for(let j=0;j<channel.length;j++){
        seed=(Math.imul(1664525,seed)+1013904223)>>>0;
        channel[j]=seed/2147483648-1;
      }
    }
    const noise=ctx.createBufferSource();noise.buffer=buffer;noise.loop=true;
    this.wind=filter('bandpass',514,.52);
    this.air=gain(0);
    noise.connect(this.wind).connect(this.air).connect(this.trackside);
    this.intake=filter('bandpass',690,.72);
    const exhaust=gain(.158);
    this.motor[0].connect(gain(.127)).connect(exhaust.gain);
    noise.connect(this.intake).connect(exhaust).connect(this.drive);
    this.cut=gain(0);
    noise.connect(filter('lowpass',586)).connect(this.cut).connect(this.trackside);
    this.rubber=gain(0);
    noise.connect(filter('bandpass',1840,1.79)).connect(this.rubber).connect(this.trackside);
    noise.start();
    this.rivals=Array.from({length:5},(_,i)=>{
      const mix=gain(0),panner=pan(0),tone=filter('lowpass',1450);
      const split=1.29+.157*i;
      const bank=oscillator(mix,[.66,.27,.49,.114,.24,.24,.12,.085,.06,.046,.024],.162,split);
      const whirr=oscillator(mix,[.72,.46,.29,.081,.11,.067,.032],.103,2.2-split);
      mix.connect(tone).connect(panner).connect(this.trackside);
      return {bank,whirr,panner,tone,mix};
    });
    this.ambience=gain(0);this.ambience.connect(this.bus);
    for(let [i,f] of [55,82.40689,110.02,164.81,220.13,246.94,329.61].entries()){
      const pos=pan((i%2?1:-1)*Math.min(.67,i*.23));
      pos.connect(this.ambience);
      oscillator(pos,[.8,.12,.022],f<110?.093:.029).frequency.value=f;
    }
  }
  setMix(value){
    this.mix=value;
    if(!this.ctx)return;
    const t=this.ctx.currentTime;
    this.trackside.gain.setTargetAtTime(value==='score'?0:value==='engines'?.906:.672,t,.081);
    this.musicBus.gain.setTargetAtTime(value==='engines'?0:value==='score'?1.52:1,t,.083);
    if(this.on&&value!=='engines')this.loadMusic();
  }
  loadMusic(){
    if(!this.musicAsset||!this.ctx)return;
    if(!this.loading)this.loading=this.buildLoops().catch(()=>{
      this.loading=null;
      if(this.mix==='score')this.setMix('engines');
    });
    return this.loading;
  }
  async buildLoops(){
    const ctx=this.ctx;
    const r=await fetch(this.musicAsset());
    if(!r.ok)throw Error('Audio asset unavailable');
    const song=await ctx.decodeAudioData(await r.arrayBuffer());
    if(song.duration<106.2)throw Error('Audio file incomplete');
    // The three layers have two-second handles on both sides. Starting all
    // sources on one audio clock prevents drift while the mix is changing.
    const start=ctx.currentTime+.036;
    this.loops=this.parts.map((gain,i)=>{
      const player=ctx.createBufferSource();
      player.buffer=song;
      player.loop=true;player.loopStart=i*36+2;player.loopEnd=player.loopStart+32;
      player.connect(gain);player.start(start,player.loopStart);
      return player;
    });
  }
  async toggle(){
    if(!this.ctx)this.create();
    this.on=!this.on;
    clearTimeout(this.muteTimer);
    if(this.ctx.state==='suspended'&&this.on)await this.ctx.resume();
    if(this.on&&this.mix!=='engines')this.loadMusic();
    if(!this.on)this.muteTimer=setTimeout(()=>{if(!this.on)this.ctx.suspend().catch(()=>{})},355);
    this.volume(this.on);
    return this.on;
  }
  volume(active,t=this.ctx?.currentTime){
    if(!this.ctx)return;
    this.bus.gain.setTargetAtTime(active&&this.on?.826:0,t,.043);
  }
  tone(pitch,duration=.131,level=.19,drop=0,t=this.ctx?.currentTime){
    if(!this.on)return;
    const ctx=this.ctx;
    const o=ctx.createOscillator();o.type='sine';
    const g=ctx.createGain();o.connect(g).connect(this.bus);
    o.frequency.value=pitch;
    if(drop)o.frequency.exponentialRampToValueAtTime(drop,t+duration);
    g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(level,t+.008);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.start(t);o.stop(t+duration+.02);
  }
  victory(t=this.ctx?.currentTime){
    if(!this.on)return;
    this.update({},t);this.volume(true,t);
    for(const [n,hz] of [440,660,880].entries())this.tone(hz,.41,.115,0,t+.106*n);
  }
  update({speed=0,boost=0,playing=false,home=false,tunnel=0,impact=0,braking=false,
          cars=null,roots=null,cameraRight=null,view=0,rate=1},t=this.ctx?.currentTime){
    if(!this.on)return;
    const set=(param,value,slew=.045)=>param.setTargetAtTime(value,t,slew);
    const g=gear(speed),pitch=rate**.406;
    const base=(rpm(speed,g)+41*Math.sin(51*t)+39*Math.sin(t*39)+16*Math.sin(t*83))*pitch/60;
    const load=clamp(speed/89,.1,1);
    const onboard=view===1;
    const level=view===3?.695:view===2?.85:1;
    if(g!==this.lastGear&&playing&&this.lastGear>0&&t-this.lastTone>.126){
      this.tone(g>this.lastGear?111:157,.127,.092,39,t);this.lastTone=t;
    }
    this.lastGear=playing?g:0;
    for(let i=0;i<4;i++)set(this.motor[i].frequency,base*ratios[i],.029);
    const shifted=t-this.lastTone<.076;
    set(this.drive.gain,playing?level*(.44+load*.37+boost*.129)*(shifted?.42:braking?.62:1):0,.045);
    set(this.boost.gain,boost*.745,.065);
    set(this.whine.frequency,base*4.276,.139);
    set(this.intake.frequency,382+base*2.42+164*boost);
    set(this.cut.gain,playing&&shifted?.186:0,.026);
    set(this.filter.frequency,((onboard?810:1190)+load*1280+boost*920)*pitch);
    for(const ret of this.reflections)set(ret.gain,tunnel*.313,.126);
    set(this.wind.frequency,home?440:411+load*732);
    set(this.air.gain,playing?(.059+.112*load+boost*.022)*(onboard?.493:level):home?.054:0,.22);
    const slip=clamp(Math.abs(cars?.[0]?.heading||0)*3.7,0,1);
    set(this.rubber.gain,playing?(slip*.098+(braking?.096:0))*load:0,.13);
    const enginesOnly=this.mix==='engines'||!this.musicAsset;
    set(this.ambience.gain,home?(enginesOnly?.84:.176):playing?.069:0,.38);
    const [sky,pulse,lift]=this.parts;
    const distance=cars?.[0]?.d||0;
    const rise=playing?smooth(30,78,speed):0;
    const focus=playing?smooth(4250,5540,distance):0;
    set(sky.gain,home?.345:playing?.186+.071*tunnel:0,.35);
    set(pulse.gain,playing?.104+rise*.198+focus*.037:0,.194);
    set(lift.gain,playing?.024+rise*.094+boost*.142+focus*.085+tunnel*.066:0,.19);
    for(let i=0;i<this.rivals.length;i++){
      const voice=this.rivals[i];
      const car=cars?.[i+1];
      const mix=playing&&car?passBy(cars[0],car,cameraRight,roots):null;
      const level=mix?mix.gain*(onboard?.564:.85):0;
      if(mix){
        const f=rpm(car.v,gear(car.v))*pitch*mix.pitch*(.985+.008*i)/60;
        set(voice.bank.frequency,f*.5,.039);set(voice.whirr.frequency,f*1.503,.032);
        set(voice.panner.pan,mix.pan,.037);set(voice.tone.frequency,mix.hz,.078);
      }
      set(voice.mix.gain,level,.058);
    }
    if(playing&&impact>.21&&t-this.lastBump>.34){
      this.lastBump=t;this.tone(136,.225,.34,29,t);
    }
  }
}
