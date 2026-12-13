import {clamp,sectors,sector} from './course.js';
import {raceTime} from './race.js';
import {drawRace} from './cameras.js';
import {photoAngle,photoLens} from './framing.js';
const $=id=>document.getElementById(id);
const aperture=[1.4,2,2.8,4,5.6,8,11,16];
const shutters=[30,48,80,125,250,500,1000,2000];

export class PhotoMode{
  constructor(engine,canvas,exit,notify){
    this.e=engine;this.canvas=canvas;this.exit=exit;this.notify=notify;
    this.active=false;this.points=new Map();this.request=0;
    $('closePhoto').onclick=()=>this.leave();
    $('resetPhoto').onclick=()=>this.reset();
    $('savePhoto').onclick=()=>this.save();
    for(const input of document.querySelectorAll('.photoKnobs input')){
      input.oninput=()=>this.settings();
    }
    const move=ev=>{
      if(!this.active||!this.points.has(ev.pointerId))return;
      const point=this.points.get(ev.pointerId);
      if(this.points.size===1){
        this.lens.yaw-=(ev.clientX-point.x)/innerWidth*Math.PI*2;
        this.lens.pitch=clamp(this.lens.pitch+(ev.clientY-point.y)/innerHeight*1.62,-.041,1.43);
      }
      point.x=ev.clientX;point.y=ev.clientY;
      if(this.points.size===2){
        $('focal').value=this.pinchFocal*this.gap()/this.pinchGap;
        this.settings();
      }else this.invalidate();
    };
    canvas.addEventListener('pointerdown',ev=>{
      if(!this.active||ev.button!==0)return;
      canvas.setPointerCapture(ev.pointerId);
      this.points.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
      if(this.points.size===2){
        this.pinchGap=Math.max(1,this.gap());this.pinchFocal=this.lens.focal;
      }
    });
    canvas.addEventListener('pointermove',move);
    canvas.addEventListener('lostpointercapture',ev=>this.points.delete(ev.pointerId));
    canvas.addEventListener('wheel',ev=>{
      if(!this.active)return;
      ev.preventDefault();
      $('focal').value=this.lens.focal-Math.sign(ev.deltaY)*Math.max(1,Math.abs(ev.deltaY)*.027);
      this.settings();
    },{passive:false});
  }
  gap(){
    const [a,b]=this.points.values();return Math.hypot(a.x-b.x,a.y-b.y);
  }
  open(current,intro=0,outro=0){
    this.active=true;this.e.still=true;this.race=current;this.intro=intro;this.outro=outro;
    this.points.clear();
    document.body.classList.add('photographing');
    $('photo').hidden=false;
    const name=sectors[sector(Math.max(0,current.cars[0].d))].name;
    $('photoStamp').textContent=name+'  /  '+raceTime(current.time);
    this.reset();this.draw();
    $('closePhoto').focus({preventScroll:true});$('closePhoto').blur();
  }
  reset(){
    this.lens=photoAngle(this.race,this.intro,this.outro);
    $('focal').value=photoLens(innerWidth/Math.max(innerHeight,1));
    $('fStop').value=2;$('shutter').value=2;$('ev').value=0;
    this.settings();
  }
  settings(){
    const read=id=>$(id).valueAsNumber;
    const set=(id,text,value)=>{
      const input=$(id);
      input.style.setProperty('--level',((input.valueAsNumber-input.min)/(input.max-input.min))*100+'%');
      input.setAttribute('aria-valuetext',value);
      $(text).value=value;
    };
    const l=this.lens;
    l.focal=read('focal');l.fStop=aperture[read('fStop')];
    l.shutter=shutters[read('shutter')];l.exposure=read('ev');
    set('focal','lensText',l.focal+' mm');set('fStop','fStopText','ƒ/'+l.fStop);
    set('shutter','shutterText','1/'+l.shutter);
    set('ev','evText',(l.exposure>0?'+':'')+l.exposure.toFixed(1));
    this.invalidate();
  }
  invalidate(){
    if(!this.request)this.request=requestAnimationFrame(()=>{this.request=0;if(this.active)this.draw()});
  }
  key(ev){
    const k=ev.code;
    if(k==='Escape'||k==='KeyV'){ev.preventDefault();if(!ev.repeat)this.leave();return}
    if(k==='KeyR'){this.reset();return}
    if(ev.target instanceof HTMLInputElement)return;
    if(k==='ArrowLeft'||k==='ArrowRight')this.lens.yaw+=(k==='ArrowLeft'?1:-1)*.074;
    else if(k==='ArrowUp'||k==='ArrowDown')this.lens.pitch=clamp(this.lens.pitch+(k==='ArrowUp'?1:-1)*.041,-.041,1.43);
    else return;
    ev.preventDefault();this.invalidate();
  }
  draw(){
    drawRace(this.e,this.race,0,this.lens,this.intro,this.outro);
  }
  save(){
    const engine=this.e,canvas=this.canvas;
    const {w,h,scale}=engine,oldSamples=engine.hdr.samples;
    const width=innerWidth,height=innerHeight;
    const touch=matchMedia('(hover:none)').matches;
    const max=Math.min(touch?2160:3840,engine.renderer.capabilities.maxTextureSize);
    const ratio=Math.min(max/Math.max(width,height),Math.sqrt((touch?3.21e6:8.3e6)/(width*height)));
    const name='APEX-'+raceTime(this.race.time).replace(/[:.]/g,'-')+'.png';
    const button=$('savePhoto');
    button.disabled=true;
    const finish=blob=>{
      button.disabled=false;
      if(!blob){this.notify('Image unavailable. Try again at a smaller size.');return}
      const a=document.createElement('a');
      const url=URL.createObjectURL(blob);
      a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),45000);
    };
    try{
      engine.size(width,height,ratio,touch?0:2);
      this.draw();
      canvas.toBlob(finish,'image/png');
      const flash=$('flash');
      flash.classList.remove('expose');void flash.offsetWidth;flash.classList.add('expose');
    }catch{finish(null)}
    finally{engine.size(w,h,scale,oldSamples);this.draw()}
  }
  leave(){
    if(!this.active)return;
    this.active=false;this.points.clear();
    if($('photo').contains(document.activeElement))document.activeElement.blur();
    this.e.still=false;
    const post=this.e.post.uniforms;
    post.exposure.value=.71;post.lens.value.set(50,0);post.grain.value=.023;
    document.body.classList.remove('photographing');$('photo').hidden=true;
    this.race=null;this.exit();
  }
}
