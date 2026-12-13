import {Engine,asset} from './engine.js';
import {frame,clamp,mapPath,length,inTunnel,sector,sectors} from './course.js';
import {Race,step,lights,raceTime,gear,colors,progress,clearAt} from './race.js';
import {drawRace,drawFinish,finishDuration,views,damp} from './cameras.js';
import {Sound} from './sound.js';
import {PhotoMode} from './photo.js';
import {Controller} from './controller.js';

const $=id=>document.getElementById(id);
const text=(el,value)=>{if(el.textContent!==String(value))el.textContent=value};
const put=(id,value)=>text($(id),value);
const params=new URLSearchParams(location.search);
const filming=params.has('movie'),inspect=filming||params.has('test');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const mobile=()=>matchMedia('(hover:none),(max-width:740px)').matches;
const sceneNames=['Golden Gate','Financial District','Presidio Tunnel'];
const controls=new Set();
const contacts=new Map();
const sound=new Sound(()=>asset('slipstream.mp3'));
const track=$('track');
const engine=new Engine();
const body=document.body;
const localRead=(key,otherwise)=>{try{return localStorage.getItem('apex.'+key)||otherwise}catch{return otherwise}};
const localWrite=(key,value)=>{try{localStorage.setItem('apex.'+key,value)}catch{}};
const state={
  mode:'home',ready:false,paused:false,pending:false,shot:0,heroTime:0,pointerX:0,pointerY:0,px:0,py:0,
  intro:0,outro:0,race:null,rate:1,view:0,scrubbing:false,replayTime:0,acc:0,quality:localRead('graphics','auto'),
  orbit:{active:false,yaw:0,pitch:.26,radius:6.4},toast:0,sceneTime:0,curtain:false
};
const orbit=state.orbit;
const help=$('menu'),film=$('film');
const photo=new PhotoMode(engine,track,closePhoto,toast);
const controller=new Controller(state,photo,toast,wake=>{redrawReplay=true;if(wake)reveal()});
let photoFromMenu=false,drag=null,redrawReplay=true;
let prev=performance.now(),lastFrame=0,lastIntro='',perfTime=0,currentScale=1,measured=0;
let qualitySamples=[],resizeRequest=0,toastTimeout=0;
// A playing replay clears its own overlays. H can also hide the instruments
// during a live lap. Any keyboard focus or new tap always restores access.
let revealUntil=0;
function cleanFrame(on){
  if(body.classList.contains('clean')!==on)body.classList.toggle('clean',on);
}
function reveal(){
  revealUntil=performance.now()+3300;
  cleanFrame(false);
}
function activity(){
  if(state.mode==='replay'&&!photo.active)reveal();
}
addEventListener('pointermove',activity,{passive:true});
addEventListener('pointerdown',reveal,{capture:true,passive:true});
addEventListener('focusin',reveal);
const svgNS='http://www.w3.org/2000/svg';
const line=mapPath();
for(const id of ['route','completed','routeShadow'])$(id).setAttribute('d',line);
const plen=$('completed').getTotalLength();
$('completed').style.strokeDasharray=plen;
const markers=colors.map((color,i)=>{
  const dot=document.createElementNS(svgNS,'circle');
  dot.setAttribute('fill',i?color:'#fff');dot.setAttribute('r',i?'43':'72');
  $('dots').prepend(dot);return dot;
});
for(let [i,name] of views.entries())$('viewSelect').add(new Option(name,i));
$('quality').value=state.quality;
const preferredMix=localRead('mix','cinematic');
if(['score','cinematic','engines'].includes(preferredMix))sound.setMix(preferredMix);
function setMode(mode){
  body.dataset.mode=mode;state.mode=mode;body.classList.remove('finishing');reveal();
  body.classList.toggle('watching',mode==='replay');
  put('lap',mode==='replay'?'Replay':'Lap 1 / 1');
  text(document.querySelector('.leaderboard .micro'),mode==='replay'?'APX-07':'Position');
  $('pause').setAttribute('aria-label',mode==='replay'?'Replay menu':'Pause race');
  $('pause').title=mode==='replay'?'Replay menu (P)':'Pause (P)';
  $('pause').querySelector('use').setAttribute('href',mode==='replay'?'#close':'#ico-pause');
  qualitySamples=[];measured=0;
  resetInput();
}
function resetInput(){
  controls.clear();contacts.clear();orbit.active=false;drag=null;redrawReplay=true;
  document.querySelectorAll('[data-key]').forEach(b=>b.classList.remove('down'));
}
function toast(value,duration=1700){
  clearTimeout(toastTimeout);
  put('status',value);$('status').classList.add('visible');
  toastTimeout=setTimeout(()=>$('status').classList.remove('visible'),duration);
}
function renderScale(){
  const title=state.mode==='home',eco=state.quality==='eco',high=state.quality==='high';
  const budget=eco?1.12e6:high?(mobile()?2.4e6:4.68e6):mobile()?1.57e6:title?3.21e6:2.72e6;
  const ratio=eco?1:Math.max(devicePixelRatio||1,high?1.65:title?1.53:1.23);
  return Math.min(ratio,2.1,Math.sqrt(budget/Math.max(1,innerWidth*innerHeight)));
}
function size(){
  if(!state.ready)return;
  redrawReplay=true;
  const eco=state.quality==='eco';
  currentScale=inspect?1:renderScale();
  engine.size(innerWidth,innerHeight,currentScale,filming?4:eco?0:mobile()?2:4);
  engine.uniforms.uReflect.value=eco?0:1;
  if(photo.active)photo.draw();
  else if(state.mode==='home')engine.hero(state.heroTime,state.shot,state.px,state.py);
  else if(state.paused&&state.race){
    if(help.open&&help.classList.contains('complete'))drawFinish(engine,state.race,finishDuration);
    else drawRace(engine,state.mode==='replay'?state.race.tape.read(state.replayTime):state.race,state.view,orbit,state.intro);
  }
}
function adapt(dt,now){
  if(inspect||state.quality!=='auto'||state.paused||state.mode==='home'||document.hidden||dt>.18||dt<.003)return;
  if(qualitySamples.length<82){qualitySamples.push(dt);return}
  const sorted=qualitySamples.sort((a,b)=>a-b);
  const med=sorted[41],slow=sorted[73];
  qualitySamples=[];
  if(now-perfTime<2350)return;
  const max=renderScale();
  let factor=med>.026||slow>.039?.83:med<.0187&&slow<.023?1.09:1;
  let next=clamp(currentScale*factor,Math.min(.655,max),max);
  if(Math.abs(next-currentScale)>.036){
    currentScale=next;engine.size(innerWidth,innerHeight,currentScale);perfTime=now;
  }
  if(currentScale<=.71&&med>.031)engine.uniforms.uReflect.value=0;
  if(currentScale>.94&&med<.021)engine.uniforms.uReflect.value=1;
}
function transition(callback){
  if(state.curtain)return;
  const curtain=$('curtain');
  state.curtain=true;curtain.style.opacity=1;
  setTimeout(()=>{
    callback();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      curtain.style.opacity=0;state.curtain=false;prev=performance.now();
    }));
  },reduced.matches?0:284);
}
function changeShot(delta){
  if(state.mode!=='home'||film.open||state.curtain)return;
  transition(()=>{
    state.shot=(state.shot+delta+sceneNames.length)%sceneNames.length;
    state.heroTime=0;
    put('sceneName',sceneNames[state.shot]);put('sceneNumber','0'+(state.shot+1));
    if(state.ready)engine.hero(0,state.shot,state.px,state.py);
  });
}
function home(){
  if(film.open)closeFilm();
  if(state.mode==='home')return;
  if(help.open)help.close();
  transition(()=>{
    state.paused=false;state.race=null;state.heroTime=0;state.pending=false;
    setMode('home');size();
    sound.volume(true);sound.update({home:true});
    $('start').focus({preventScroll:true});$('start').blur();
  });
}
function start(){
  if(!state.ready){
    if(body.classList.contains('unavailable'))showFilm();
    else {state.pending=true;putLoading()}
    return;
  }
  if(film.open||state.curtain)return;
  if(help.open)help.close();
  transition(()=>{
    state.race=new Race();state.paused=false;state.acc=0;state.intro=lights;state.outro=0;
    state.view=0;state.replayTime=0;lastIntro='';state.pending=false;
    setMode('race');size();
    $('viewSelect').value='0';$('status').classList.remove('visible');
    if(controller.using)toast('Left stick to steer  ·  '+controller.label[5]+' to boost',2750);
    else if(mobile())toast('Auto throttle on  ·  Tap ⚡ to boost',3250);
    sound.volume(true);
    drawRace(engine,state.race,state.view,orbit,state.intro);
    display(state.race);
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  });
}
function openPhoto(){
  if(!state.race||photo.active||state.curtain||!state.ready||film.open)return;
  if((state.mode==='race'&&state.race.finished)||(help.open&&help.classList.contains('complete')))return;
  reveal();photoFromMenu=help.open;
  if(photoFromMenu)help.close();
  state.paused=true;resetInput();sound.volume(false);
  $('status').classList.remove('visible');
  const replay=state.mode==='replay';
  const snapshot=replay?state.race.tape.read(state.replayTime):state.race;
  photo.open(snapshot,replay?0:state.intro,replay?0:state.outro);
}
function closePhoto(){
  prev=performance.now();resetInput();size();
  state.paused=false;
  if(photoFromMenu||document.hidden){
    if(state.mode==='replay')setReplayPlay(false);
    else menu(false);
  }else sound.volume(state.mode!=='replay'||!state.frozen);
}
function menu(finished=false){
  if(state.mode==='home'||help.open||film.open)return;
  reveal();state.paused=true;resetInput();sound.volume(false);
  const r=state.race;
  help.classList.toggle('complete',finished);
  put('menuEyebrow',finished?'San Francisco  /  Race result':'San Francisco 2086');
  put('menuTitle',finished?(r.position===1?'Victory':'P'+r.position+' finish'):'Race paused');
  if(finished){
    body.classList.add('finishing');
    $('status').classList.remove('visible');
    if(state.ready)drawFinish(engine,r,finishDuration);
    const best=Math.min(+localRead('best',Infinity)||Infinity,r.time);
    localWrite('best',best);
    put('resultTime',raceTime(r.time));put('record',raceTime(best));put('passes',r.overtakes);
  }
  text($('resume').querySelector('span'),finished?'Watch replay':'Resume');
  $('resume').querySelector('use').setAttribute('href',finished?'#play':'#arrow');
  $('viewSelect').value=String(state.view);
  help.showModal();
  if(controller.using)$('resume').focus({preventScroll:true});
  if(finished&&r.position===1&&state.mode==='race')sound.victory();
}
function resume(){
  if(!help.open||!state.ready)return;
  let complete=help.classList.contains('complete');
  help.close();
  // In some browsers the closed dialog keeps focus until the next layout.
  // Release that field immediately so the first driving key gets through.
  if(help.contains(document.activeElement))document.activeElement.blur();
  state.paused=false;sound.volume(true);prev=performance.now();
  if(complete){
    setMode('replay');state.rate=1;state.outro=0;state.view=4;state.replayTime=0;
    state.scrubbing=false;$('timeline').max=Math.ceil(state.race.time*100)/100;put('duration',raceTime(state.race.time,0));
    put('rate','1×');setReplayPlay(true);
    toast(controller.using?'Director  ·  Right stick to orbit':'Director  ·  Drag to orbit');
  }
}
function pause(){if(state.mode!=='home')menu(state.race.finished)}
function setReplayPlay(enabled){
  state.frozen=!enabled;redrawReplay=true;reveal();
  $('replayToggle').querySelector('use').setAttribute('href',enabled?'#ico-pause':'#play');
  $('replayToggle').setAttribute('aria-label',(enabled?'Pause':'Play')+' replay');
  sound.volume(enabled&&!state.scrubbing&&!state.paused);
}
function camera(index){
  state.view=Number(index);
  $('viewSelect').value=String(state.view);
  orbit.active=false;redrawReplay=true;
  if(state.paused)size();
  toast(views[state.view]);
}
function display(r){
  const car=r.cars[0];
  let idx=sector(Math.max(0,car.d));
  put('elapsed',raceTime(r.time));
  put('pos',r.position);put('speed',Math.round(car.v*3.6));put('gear',gear(car.v));
  put('sectorName',sectors[idx].name);
  const active=car.boost>.26&&r.cooldown<=0;
  body.classList.toggle('boosting',active);
  put('power',Math.ceil(r.energy-.000001)+'%');
  put('boostStatus',active?'Boost active':r.cooldown>0?'Charging':r.draft?'Slipstream':'Boost');
  document.querySelector('.charge i').style.transform='scaleX('+r.energy/100+')';
  document.querySelector('#progress i').style.transform='scaleX('+progress(car)+')';
  $('completed').style.strokeDashoffset=plen*(1-clamp(car.d/length,0,1));
  for(let i=0;i<6;i++){
    markers[i].style.display=r.cars[i].d>=clearAt?'none':'';
    const {p}=engine.cars[i].f;
    markers[i].setAttribute('cx',p.x);markers[i].setAttribute('cy',p.z);
  }
  document.querySelector('.tips').style.opacity=r.time<6?1:0;
}
function announce(){
  let name=state.intro>3?'':state.intro>0?String(Math.ceil(state.intro)):state.race.time<.98?'GO':'';
  if(name===lastIntro)return;
  lastIntro=name;
  $('count').classList.remove('animate');
  put('count',name);void $('count').offsetWidth;
  if(name){
    $('count').classList.add('animate');
    sound.tone(name==='GO'?1046:523,name==='GO'?.349:.147);
  }
}
function input(){
  const on=k=>controls.has(k)||Array.from(contacts.values()).includes(k);
  const pad=controller.drive;
  return {
    steer:Number(on('KeyD')||on('ArrowRight'))-Number(on('KeyA')||on('ArrowLeft'))||pad?.steer||0,
    brake:on('KeyS')||on('ArrowDown')||!!pad?.brake,
    boost:on('KeyW')||on('ArrowUp')||on('Space')||!!pad?.boost
  };
}
function raceSound(r,braking=false,rate=state.mode==='replay'?state.rate:1){
  if(!sound.on||state.paused)return;
  const car=r.cars[0];
  sound.update({speed:car.v,boost:car.boost,playing:true,tunnel:inTunnel(car.d),impact:r.impact,
    cars:r.cars,roots:engine.cars,cameraRight:engine.camera.matrixWorld.elements,braking,
    view:orbit.active?0:state.view,rate});
}
function raceFrame(dt){
  let r=state.race,braking=false;
  if(state.mode==='race'){
    if(state.intro>0)state.intro=Math.max(0,state.intro-dt);
    else if(!r.finished){
      state.acc+=dt;
      const command=input();braking=command.brake;
      while(state.acc>=step&&!r.finished){r.tick(command);state.acc-=step}
    }else{
      if(!state.outro){
        body.classList.add('finishing');
        $('status').classList.remove('visible');resetInput();
      }
      state.outro+=dt;
      if(state.outro>=finishDuration||reduced.matches){menu(true);return}
      const {replay,rate}=drawFinish(engine,r,state.outro);
      raceSound(replay,false,Math.max(.145,rate));
      return;
    }
    announce();
    drawRace(engine,r,state.view,orbit,state.intro);
    display(r);
  }else{
    if(!state.frozen&&!state.scrubbing)state.replayTime+=dt*state.rate;
    if(state.replayTime>r.time){
      state.replayTime=r.time;setReplayPlay(false);
    }
    redrawReplay=false;
    let playback=r.tape.read(state.replayTime);
    drawRace(engine,playback,state.view,orbit);
    $('timeline').value=String(state.replayTime);
    put('replayTime',raceTime(state.replayTime,0));
    r=playback;
  }
  if(state.mode!=='replay'||(!state.frozen&&!state.scrubbing))raceSound(r,braking);
}
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min((now-prev)/1000,.125);prev=now;
  controller.poll(now,Math.max(0,dt));
  if(document.hidden||state.paused||film.open||state.curtain||!state.ready)return;
  if(state.mode==='home'){
    if(reduced.matches||now-lastFrame<1000/32)return;
    const elapsed=Math.min(.075,(now-lastFrame)/1000);
    state.heroTime+=elapsed;
    state.px+=damp(elapsed,3.8)*(state.pointerX-state.px);
    state.py+=damp(elapsed,3.8)*(state.pointerY-state.py);
    engine.hero(state.heroTime,state.shot,state.px,state.py);
    sound.update({home:true});
  }else{
    if(state.mode==='replay'&&now>revealUntil&&!state.frozen&&!state.scrubbing&&!drag){
      const focus=document.activeElement;
      if(!focus?.matches('button:focus-visible, input:focus-visible, a:focus-visible'))cleanFrame(true);
    }
    if(state.mode==='replay'&&(state.frozen||state.scrubbing)){
      if(!redrawReplay)return;
    }else adapt(dt,now);
    raceFrame(Math.max(0,dt));
  }
  lastFrame=now;
}
function toggleSound(){
  sound.toggle().then(on=>{
    $('sound').setAttribute('aria-pressed',String(on));
    $('mix').value=on?sound.mix:'off';
    text(document.querySelector('.soundLabel'),'Sound '+(on?'on':'off'));
    if(!on)return;
    if(state.paused||film.open||document.hidden||(state.mode==='replay'&&(state.frozen||state.scrubbing)))sound.volume(false);
    else if(state.mode==='home')sound.update({home:true});
    else raceSound(state.mode==='replay'?state.race.tape.read(state.replayTime):state.race);
  }).catch(()=>toast('Audio unavailable'));
}
async function fullscreen(){
  if($('fullscreen').hidden)return;
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
    else if(document.webkitFullscreenElement)document.webkitExitFullscreen();
    else document.documentElement.webkitRequestFullscreen();
  }catch{$('fullscreen').hidden=true;toast('Full screen is unavailable in this window')}
}
function showFilm(){
  if(film.open)return;
  state.pending=false;sound.volume(false);
  const video=$('movie');
  if(!video.getAttribute('src'))video.src=asset('APEX.mp4');
  film.showModal();video.currentTime=0;
  video.play().catch(()=>{});
}
function closeFilm(){
  $('movie').pause();film.close();sound.volume(true);prev=performance.now();
}
function bind(id,cb){
  $(id).addEventListener('click',e=>{
    // Keep keyboard focus for tab navigation. A pointer click should never steal the next boost.
    if(e.detail>0)e.currentTarget.blur();
    cb(e);
  });
}
bind('start',start);bind('trailer',showFilm);bind('filmClose',closeFilm);
bind('previous',()=>changeShot(-1));bind('next',()=>changeShot(1));
bind('sound',toggleSound);bind('fullscreen',fullscreen);
bind('camera',()=>camera((state.view+1)%views.length));
bind('pause',pause);bind('exit',home);bind('again',start);bind('resume',resume);
bind('takePhoto',openPhoto);bind('replayPhoto',openPhoto);
bind('replayToggle',()=>{
  if(state.replayTime>=state.race.time-.005)state.replayTime=0;
  setReplayPlay(state.frozen);
});
bind('rate',()=>{state.rate=state.rate===1?.5:state.rate===.5?.25:1;put('rate',state.rate+'×')});
$('timeline').oninput=e=>{
  state.replayTime=Math.min(state.race.time,Number(e.target.value));redrawReplay=true;
  if(!state.scrubbing){state.scrubbing=true;sound.volume(false)}
};
function endScrub(){
  if(!state.scrubbing)return;
  reveal();state.scrubbing=false;redrawReplay=true;sound.volume(!state.frozen&&!state.paused&&!document.hidden);
}
$('timeline').onchange=endScrub;
$('timeline').onpointercancel=endScrub;
$('timeline').onblur=endScrub;
$('viewSelect').onchange=e=>camera(e.target.value);
$('quality').onchange=e=>{state.quality=e.target.value;localWrite('graphics',state.quality);size()};
$('mix').onchange=e=>{
  const choice=e.target.value;
  if(choice!=='off'){sound.setMix(choice);localWrite('mix',choice)}
  if(sound.on!==(choice!=='off'))toggleSound();
};
document.querySelector('.brand').onclick=e=>{e.preventDefault();if(state.mode!=='home')home();else if(state.shot)changeShot(-state.shot)};
film.oncancel=e=>{e.preventDefault();closeFilm()};
help.oncancel=e=>{e.preventDefault();if(help.classList.contains('complete'))home();else resume()};
function syncFullscreen(){
  const active=!!(document.fullscreenElement||document.webkitFullscreenElement);
  $('fullscreen').setAttribute('aria-label',active?'Exit full screen':'Enter full screen');
  $('fullscreen').title=active?'Exit full screen (F)':'Enter full screen (F)';
  $('fullscreen').querySelector('use').setAttribute('href',active?'#reduce':'#full');
}
document.addEventListener('fullscreenchange',syncFullscreen);
document.addEventListener('webkitfullscreenchange',syncFullscreen);
if(!document.documentElement.requestFullscreen&&!document.documentElement.webkitRequestFullscreen)$('fullscreen').hidden=true;
addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||film.open)return;
  if(photo.active){photo.key(e);return}
  const key=e.code;
  if(!help.open&&state.mode!=='home'&&key==='KeyH'){
    e.preventDefault();
    if(e.repeat)return;
    if(body.classList.contains('clean'))reveal();
    else{
      cleanFrame(true);
      if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
    }
    return;
  }
  if(key==='Tab')reveal();
  else activity();
  if(key==='KeyV'&&!e.repeat&&state.mode!=='home'){e.preventDefault();openPhoto();return}
  if(help.open){
    if(!e.repeat&&key==='KeyP'&&!state.race.finished)resume();
    return;
  }
  if(state.mode==='race'&&state.race.finished&&!['KeyP','Escape','KeyM','KeyF'].includes(key))return;
  if(state.mode==='replay'&&e.target===$('timeline')&&key.startsWith('Arrow'))return;
  if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(key)&&e.target.matches(':focus-visible')&&e.target.getClientRects().length)return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(key))e.preventDefault();
  if(e.repeat)return;
  controls.add(key);
  if(key==='KeyM')toggleSound();
  if(key==='KeyF')fullscreen();
  if(state.mode==='home'){
    if(key==='ArrowLeft'||key==='ArrowRight')changeShot(key==='ArrowRight'?1:-1);
    if(key==='Enter'||key==='Space')start();
  }else{
    if(key==='KeyC')camera((state.view+1)%views.length);
    if(key==='KeyP'||key==='Escape') {e.preventDefault();pause()}
    if(key==='Space'&&state.mode==='replay')$('replayToggle').click();
  }
});
addEventListener('keyup',e=>controls.delete(e.code));
for(const b of document.querySelectorAll('[data-key]')){
  b.addEventListener('pointerdown',e=>{
    e.preventDefault();b.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,b.dataset.key);b.classList.add('down');
  });
  b.addEventListener('lostpointercapture',e=>{contacts.delete(e.pointerId);b.classList.remove('down')});
  b.oncontextmenu=e=>e.preventDefault();
}
track.addEventListener('pointerdown',e=>{
  if(photo.active||e.button!==0||state.mode==='home')return;
  track.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};orbit.yaw=0;orbit.pitch=.26;
});
track.addEventListener('lostpointercapture',()=>{orbit.active=false;drag=null;redrawReplay=true});
addEventListener('pointermove',e=>{
  state.pointerX=e.clientX*2/innerWidth-1;state.pointerY=e.clientY*2/innerHeight-1;
  if(photo.active||!drag||e.pointerId!==drag.id)return;
  const dx=(e.clientX-drag.x)/innerWidth,dy=(e.clientY-drag.y)/innerHeight;
  if(Math.abs(dx)+Math.abs(dy)>.012)orbit.active=true;
  redrawReplay=true;
  orbit.yaw=-dx*6.28;orbit.pitch=clamp(.26+dy*1.32,.017,1.12);
});
track.addEventListener('wheel',e=>{
  if(orbit.active){orbit.radius=clamp(orbit.radius+e.deltaY*.011,4.31,8.1);redrawReplay=true}
});
addEventListener('resize',()=>{
  cancelAnimationFrame(resizeRequest);
  resizeRequest=requestAnimationFrame(()=>size());
});
addEventListener('blur',()=>resetInput());
document.addEventListener('visibilitychange',()=>{
  prev=performance.now();
  if(document.hidden){
    sound.volume(false);
    if(film.open)$('movie').pause();
    if(state.mode==='race'&&!state.paused&&!state.race.finished)pause();
    if(state.mode==='replay')setReplayPlay(false);
  }else if(!state.paused&&!film.open)sound.volume(state.mode!=='replay'||!state.frozen);
});
function putLoading(){if(state.pending)$('start').firstChild.textContent='Loading… '}
function contextLost(event){
  event.preventDefault();
  state.ready=false;
  // Remove listener references to the old context before resizing any targets
  // on the new one. Three recreates their GPU storage on the next render.
  for(const buffer of [engine.hdr,engine.reflection,engine.bloomX,engine.bloomY])buffer.dispose();
  if(photo.active)photo.leave();
  if(state.mode==='race'&&state.race)menu(state.race.finished);
  if(state.mode==='replay')setReplayPlay(false);
  sound.volume(false);
  body.classList.add('boot');
  for(const id of ['resume','again','takePhoto'])$(id).disabled=true;
}
function contextRestored(){
  state.ready=true;
  for(const id of ['resume','again','takePhoto'])$(id).disabled=false;
  body.classList.remove('boot');
  $('start').firstChild.textContent='Start race';
  size();prev=performance.now();
  if(state.pending)start();
  else if(state.mode==='home'&&!film.open&&!document.hidden)sound.volume(true);
}
body.classList.add('boot');
try{
  await engine.init(track,filming);
  // Register after the renderer. Its own restoration callback must rebuild
  // the framebuffer cache before size() tries to render with that context.
  track.addEventListener('webglcontextlost',contextLost);
  track.addEventListener('webglcontextrestored',contextRestored);
  state.ready=true;size();
  if(import.meta.env.DEV||inspect)window.apex=engine;
  if(inspect)window.lab={state,engine,photo,openPhoto,Race,drawRace,drawFinish,finishDuration,raceFrame,display,loop,start,home,menu,setMode,camera,frame,sound};
  body.classList.remove('boot');
  $('start').firstChild.textContent='Start race';
  if(state.pending)start();
  prev=performance.now();
  if(!inspect)requestAnimationFrame(loop);
}catch(error){
  console.error(error);
  state.ready=false;body.classList.remove('boot');body.classList.add('unavailable');
  $('fallback').hidden=false;$('start').style.display='none';
  document.querySelector('.shots').style.display='none';
  $('trailer').classList.add('primary');
}
