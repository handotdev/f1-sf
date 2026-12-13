// Standard Gamepad layout. Driving is level-triggered. Menu actions use
// rising edges so holding boost cannot also dismiss the results screen.
import {clamp} from './course.js';
const $=id=>document.getElementById(id);
export function axis(raw,zone=.135){
  if(!Number.isFinite(raw)||Math.abs(raw)<=zone)return 0;
  const v=clamp((Math.abs(raw)-zone)/(1-zone),0,1);
  return Math.sign(raw)*v*(.52+.48*v);
}
export function readPad(pad,previous=0){
  let mask=0;
  pad.buttons.slice(0,17).forEach((b,i)=>{
    if(b.pressed||b.value>.33)mask|=1<<i;
  });
  const held=n=>!!(mask&(1<<n));
  const pressed=n=>!!((mask&~previous)&(1<<n));
  const stick=axis(pad.axes[0]);
  const steer=Number(held(15))-Number(held(14))||stick;
  const look=axis(pad.axes[2],.19),lift=axis(pad.axes[3],.19);
  return {
    mask,pressed,look,lift,steer,
    brake:held(6)||held(1),boost:held(7)||held(0),
    active:!!mask||!!(steer||look||lift)
  };
}

function navigate(parent,input){
  const choices=[...parent.querySelectorAll('select,input[type=range],button')].filter(el=>!el.disabled&&el.getClientRects().length);
  if(!choices.length)return;
  const current=document.activeElement;
  const idx=choices.indexOf(current);
  const vertical=Number(input.pressed(13))-Number(input.pressed(12));
  const horizontal=Number(input.pressed(15))-Number(input.pressed(14));
  if(!vertical&&horizontal&&idx>=0){
    if(current.tagName==='SELECT'){
      current.selectedIndex=(current.selectedIndex+current.options.length+horizontal)%current.options.length;
      current.dispatchEvent(new Event('change',{bubbles:true}));
      return;
    }
    if(current.tagName==='INPUT'){
      if(horizontal>0)current.stepUp();else current.stepDown();
      current.dispatchEvent(new Event('input',{bubbles:true}));
      return;
    }
  }
  const move=vertical||horizontal;
  if(move||idx<0){
    const initial=parent.id==='photo'?$('focal'):$('resume');
    const el=idx<0?initial:choices[(idx+move+choices.length)%choices.length];
    el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'});
  }else if(input.pressed(0)&&current.tagName==='BUTTON')current.click();
}

export class Controller{
  constructor(state,photo,toast,redraw){
    this.state=state;this.photo=photo;this.toast=toast;this.redraw=redraw;
    this.drive=null;this.index=null;this.mask=0;
    this.nextScan=0;this.orbiting=false;this.enabled=true;
    window.addEventListener('gamepadconnected',()=>this.nextScan=0);
    window.addEventListener('gamepaddisconnected',e=>{if(this.index===e.gamepad.index)this.release(true)});
    window.addEventListener('blur',()=>this.release(false));
    const physical=()=>{
      if(this.using)this.release(false);
    };
    window.addEventListener('keydown',physical,{capture:true});
    window.addEventListener('pointerdown',physical,{capture:true});
  }
  release(lost){
    const active=this.using;
    this.using=false;this.drive=null;this.index=null;
    this.nextScan=0;
    if(lost)this.mask=0;
    if(this.orbiting){this.state.orbit.active=false;this.redraw()}
    this.orbiting=false;
    document.body.classList.remove('controller');
    if(lost&&active&&this.state.mode==='race'&&!this.state.paused&&!this.state.curtain&&!this.state.race?.finished){
      $('pause').click();
    }
  }
  activate(pad){
    this.using=true;
    const sony=/playstation|dualshock|dualsense|054c/i.test(pad.id||'');
    const label=sony?['×','○','□','△','L2','R2']:['A','B','X','Y','LT','RT'];
    this.label=label;
    document.body.classList.add('controller');
    const hints=['Left stick',label[5],label[4],'Right stick'];
    document.querySelectorAll('.guideRow').forEach((el,i)=>el.dataset.pad=hints[i]);
    document.querySelectorAll('[data-pad-key]').forEach(el=>el.textContent=label[Number(el.dataset.padKey)]);
    if(this.state.mode==='home'&&!$('film').open)this.toast(label[0]+'   Start race   ·   '+label[2]+'   Trailer   ·   D-pad   Scenes',3100);
  }
  poll(now,dt){
    if(!this.enabled||now<this.nextScan||!navigator.getGamepads||document.hidden||!document.hasFocus())return;
    let pads;
    try{pads=navigator.getGamepads()}catch{this.enabled=false;this.release(false);return}
    const usable=p=>p&&p.connected!==false&&p.mapping==='standard';
    let pad=this.index!=null?pads[this.index]:null;
    if(!usable(pad)){
      if(this.index!=null)this.release(true);
      pad=Array.from(pads).find(usable);
      if(!pad){this.nextScan=now+600;return}
    }
    this.index=pad.index;
    const input=readPad(pad,this.mask);
    this.mask=input.mask;
    const s=this.state;
    if(s.curtain){this.drive=null;this.orbiting=false;return}
    if(!input.active&&!this.using)return;
    if(!this.using)this.activate(pad);
    this.drive=input;
    if(s.paused||s.mode==='home')this.orbiting=false;
    const down=input.pressed;
    const nav=Number(down(15)||down(5))-Number(down(14)||down(4));
    if($('film').open){
      const v=$('movie');
      if(down(1)||down(9))$('filmClose').click();
      else if(down(0)){if(v.paused)v.play().catch(()=>{});else v.pause()}
      else if(nav&&v.duration)v.currentTime=clamp(v.currentTime+nav*5,0,v.duration);
      return;
    }
    if(this.photo.active){
      const p=this.photo;
      if(down(1)||down(3)||down(9)){p.leave();return}
      if(down(2)){p.reset();return}
      if(input.look||input.lift){
        p.lens.yaw-=input.look*dt*2.08;
        p.lens.pitch=clamp(p.lens.pitch-input.lift*dt*1.19,-.041,1.43);
        p.invalidate();
      }
      navigate($('photo'),input);
      return;
    }
    if($('menu').open){
      const complete=$('menu').classList.contains('complete');
      if(down(1))$(complete?'exit':'resume').click();
      else if(down(9))$('resume').click();
      else if(!complete&&down(3))$('takePhoto').click();
      else navigate($('menu'),input);
      return;
    }
    if(!s.ready)return;
    if(s.mode==='home'){
      if(down(0)||down(9))$('start').click();
      else if(down(2))$('trailer').click();
      else if(nav)$(nav>0?'next':'previous').click();
      return;
    }
    if(down(9)||(s.mode==='replay'&&down(1))){$('pause').click();return}
    if(down(3)){$(s.mode==='race'?'takePhoto':'replayPhoto').click();return}
    if(down(2))$('camera').click();
    if(s.mode==='replay'){
      if(input.active)this.redraw(true);
      if(down(0))$('replayToggle').click();
      if(down(5))$('rate').click();
      if(down(14)||down(15)){
        const slider=$('timeline');
        slider.value=s.replayTime+(down(15)?5:-5);
        slider.dispatchEvent(new Event('input'));
        slider.dispatchEvent(new Event('change'));
      }
    }
    if(input.look||input.lift){
      if(!this.orbiting){s.orbit.yaw=0;s.orbit.pitch=.26}
      this.orbiting=true;s.orbit.active=true;
      const k=1-Math.exp(-12*dt);
      s.orbit.yaw+=(-input.look*Math.PI-s.orbit.yaw)*k;
      s.orbit.pitch+=(clamp(.26-input.lift*.84,.017,1.1)-s.orbit.pitch)*k;
      this.redraw();
    }else if(this.orbiting){
      const k=1-Math.exp(-16*dt);
      s.orbit.yaw*=1-k;
      s.orbit.pitch+=(.26-s.orbit.pitch)*k;
      if(Math.abs(s.orbit.yaw)+Math.abs(.26-s.orbit.pitch)<.024){
        s.orbit.active=false;this.orbiting=false;
      }
      this.redraw();
    }
  }
}
