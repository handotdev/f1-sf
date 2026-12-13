// Exercise the production UI with real browser events. No internal engine hooks.
import {launch} from './browser.mjs';
import {preview} from 'vite';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const flags=process.argv.slice(2),want=s=>flags.includes('--'+s);
const portable=!want('web');
const name=portable?'offline':'production';
const shots='review/'+name+'-';
mkdirSync('review',{recursive:true});
let server;
if(!portable)server=await preview({logLevel:'error',preview:{host:'127.0.0.1',port:4187,strictPort:true}});
const url=portable?pathToFileURL(resolve('APEX.html')).href:'http://127.0.0.1:4187/';
const browser=await launch();
const log=[],errors=[];
async function testPage(options={},fallback=false){
  const page=await browser.newPage({viewport:{width:1440,height:900},...options});
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(m.type()==='error'&&!fallback)errors.push(m.text());
  });
  page.on('requestfailed',r=>{if(!r.url().startsWith('blob:')&&!r.url().endsWith('APEX.mp4'))errors.push(r.url().slice(0,100)+' '+r.failure()?.errorText)});
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&(portable||new URL(r.url()).origin!==new URL(url).origin))errors.push('External request '+r.url().slice(0,128));
  });
  if(fallback)await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(id,...args){return id.startsWith('webgl')?null:original.call(this,id,...args)};
  });
  const start=performance.now();
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForSelector('body:not(.boot)',{timeout:30000});
  await page.evaluate(()=>document.fonts.ready);
  const ok=await page.locator('#fallback').isHidden();
  assert.equal(ok,!fallback,errors.join('\n'));
  log.push({loadMs:Math.round(performance.now()-start),viewport:page.viewportSize(),webgl:ok});
  return page;
}
async function ready(p){
  await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#curtain')).opacity)<.005);
}
async function capture(p,id){
  await p.screenshot({path:shots+id+'.png',animations:'disabled'});
}
async function movie(p,id){
  await p.locator('#trailer').click();
  await p.waitForFunction(()=>document.querySelector('#movie').currentTime>.075);
  const info=await p.locator('#movie').evaluate(v=>{
    v.pause();v.currentTime=24.7;
    return [v.duration,v.videoWidth,v.videoHeight,!!v.error];
  });
  assert.deepEqual(info,[30,1920,804,false]);
  await p.waitForFunction(()=>{const v=document.querySelector('#movie');return !v.seeking&&v.readyState>=2});
  await capture(p,id);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#film',{state:'hidden'});
  assert.ok(await p.locator('#movie').evaluate(v=>v.paused));
  console.log('Verified film playback, seek and close',info);
}
async function photoMode(p,phone=false){
  await p.waitForSelector('#photo',{state:'visible'});
  const id=phone?'photo-portrait':'photo';
  await p.waitForTimeout(188);
  await capture(p,id);
  await p.locator('#fStop').press('Home');
  await p.locator('#ev').press('ArrowRight');
  assert.equal(await p.locator('#evText').textContent(),'+0.1');
  if(!phone){
    const lens=+await p.locator('#focal').inputValue();
    await p.mouse.move(693,535);await p.mouse.down();await p.mouse.move(537,578,{steps:7});await p.mouse.up();
    await p.mouse.wheel(0,131);
    await p.waitForFunction(prior=>document.querySelector('#focal').valueAsNumber<prior,lens);
  }
  await capture(p,id+'-manual');
  const downloading=p.waitForEvent('download');
  await p.locator('#savePhoto').click();
  const image=await downloading;
  const file=shots+id+'-export.png';
  await image.saveAs(file);
  const bytes=readFileSync(file);
  const dims=[bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  assert.ok(bytes.byteLength>140000,'Image unexpectedly small');
  const {width,height}=p.viewportSize();
  assert.ok(Math.abs(width/height-dims[0]/dims[1])<.002);
  assert.ok(Math.max(...dims)>=(phone?2000:3450));
  log.push({savedImage:dims});
  console.log('Saved photograph',dims);
  await p.locator('#resetPhoto').click();
  await p.locator('#closePhoto').click();
  await p.waitForSelector('#photo',{state:'hidden'});
}
async function lap(p){
  const locator=id=>p.locator('#'+id);
  await locator('start').click();
  await p.waitForSelector('body[data-mode=race]');
  await ready(p);
  await p.keyboard.down('Space');
  console.log('Running a complete real-time lap…');
  for(const [when,name] of [['0:38.','stands'],['0:54.','tunnel-pass'],['1:17.','bridge-pass']]){
    await p.waitForFunction(clock=>document.querySelector('#elapsed').innerText.startsWith(clock),when,{timeout:79000});
    await capture(p,name);
    console.log('Passed',name,await locator('elapsed').innerText());
  }
  await p.waitForSelector('body.finishing',{timeout:26000});
  assert.ok(await locator('hud').isHidden());
  await p.waitForTimeout(845);
  await capture(p,'slow-motion');
  await p.waitForSelector('dialog.complete[open]',{timeout:12000});
  await p.keyboard.up('Space');
  const time=await locator('resultTime').innerText();
  const best=await locator('record').innerText();
  const passes=Number(await locator('passes').innerText());
  console.log('Result',time,best,passes);
  assert.equal(time,best);
  assert.ok(time.startsWith('1:')&&passes>=5);
  assert.equal((await locator('menuTitle').innerText()).toLowerCase(),'victory');
  await capture(p,'results');
  await locator('resume').click();
  await p.waitForSelector('body[data-mode=replay]');
  await p.waitForFunction(()=>document.querySelector('#timeline').valueAsNumber>.14);
  await p.mouse.move(730,340);
  await p.waitForSelector('body.clean');
  await p.waitForTimeout(390);
  assert.equal(await locator('replay').evaluate(el=>getComputedStyle(el).opacity),'0');
  await capture(p,'replay-clean');
  await p.mouse.move(736,360);
  await p.waitForSelector('body:not(.clean)');
  await locator('replayToggle').click();
  const t=await locator('timeline').inputValue();
  await p.waitForTimeout(245);
  assert.equal(await locator('timeline').inputValue(),t);
  await locator('rate').click();
  assert.equal(await locator('rate').innerText(),'0.5×');
  await locator('rate').click();
  assert.equal(await locator('rate').innerText(),'0.25×');
  const rect=await locator('timeline').boundingBox();
  await p.mouse.click(rect.x+rect.width*.614,rect.y+rect.height/2);
  assert.ok(+await locator('timeline').inputValue()>40);
  await p.keyboard.press('c');
  await p.waitForTimeout(300);
  await capture(p,'replay');
  await locator('replayPhoto').click();
  await p.waitForSelector('#photo',{state:'visible'});
  await p.keyboard.press('Escape');
  await p.waitForSelector('#photo',{state:'hidden'});
  await locator('timeline').press('End');
  await locator('replayToggle').click();
  await p.waitForFunction(()=>document.querySelector('#timeline').valueAsNumber<2);
  await locator('pause').click();
  await p.waitForSelector('dialog.complete[open]');
  await locator('exit').click();
  await p.waitForSelector('body[data-mode=home]');
  await ready(p);
  log.push({time,best,passes,replay:'pass'});
}
async function desktop(){
  const p=await testPage();
  const locator=id=>p.locator('#'+id);
  await p.waitForTimeout(850);
  await capture(p,'home');
  assert.ok(await p.evaluate(()=>document.fonts.check('400 144px Anton')&&document.fonts.check('500 17px Inter')&&document.fonts.check('500 16px Plex')));
  if(want('lap'))await lap(p);
  if(want('lap-only')){await p.close();return}
  await locator('next').click();
  await p.waitForFunction(()=>document.querySelector('#sceneNumber').textContent==='02');
  await ready(p);
  await capture(p,'city');
  await p.keyboard.press('ArrowRight');
  await p.waitForFunction(()=>document.querySelector('#sceneNumber').textContent==='03');
  await ready(p);
  await capture(p,'tunnel');
  await locator('previous').click();
  await p.waitForFunction(()=>document.querySelector('#sceneNumber').textContent==='02');
  await ready(p);
  await p.locator('.brand').click();
  await p.waitForFunction(()=>document.querySelector('#sceneNumber').textContent==='01');
  await ready(p);
  await p.keyboard.press('m');
  await p.waitForSelector('#sound[aria-pressed=true]');
  await locator('sound').click();
  await p.waitForSelector('#sound[aria-pressed=false]');
  await locator('fullscreen').click();
  await p.waitForFunction(()=>!!document.fullscreenElement||document.querySelector('#fullscreen').hidden);
  if(await p.evaluate(()=>!!document.fullscreenElement)){
    await p.keyboard.press('f');
    await p.waitForFunction(()=>!document.fullscreenElement);
    log.push({fullscreen:'entered and exited'});
  }else{
    assert.ok(await locator('fullscreen').isHidden());
    assert.ok((await locator('status').innerText()).includes('unavailable'));
    log.push({fullscreen:'Chrome denied the request, verified fallback'});
  }
  console.log('Verified title, environments and sound',log.at(-1));
  await movie(p,'film');
  await locator('start').click();
  await p.waitForSelector('body[data-mode=race]');
  await ready(p);
  await p.waitForFunction(()=>document.querySelector('#count').textContent==='2');
  await capture(p,'lights');
  await p.waitForFunction(()=>document.querySelector('#count').textContent==='GO');
  await p.keyboard.down('Space');await p.keyboard.down('ArrowRight');
  await p.waitForFunction(()=>document.body.classList.contains('boosting')&&parseInt(document.querySelector('#power').textContent)<95);
  await p.keyboard.up('ArrowRight');
  await p.waitForTimeout(720);
  await capture(p,'race');
  await p.keyboard.press('h');
  await p.waitForSelector('body.clean');
  await p.keyboard.press('h');
  await p.waitForSelector('body:not(.clean)');
  const speed=+await locator('speed').innerText();
  await p.keyboard.up('Space');await p.keyboard.down('s');await p.waitForTimeout(470);await p.keyboard.up('s');
  assert.ok(+await locator('speed').innerText()<speed-8);
  await locator('camera').click();
  await p.waitForSelector('#status.visible');
  assert.equal(await locator('status').innerText(),'Onboard');
  await p.keyboard.down('Space');
  await p.waitForTimeout(360);
  assert.equal(await locator('boostStatus').innerText().then(s=>s.toLowerCase()),'boost active');
  await p.keyboard.up('Space');
  await p.keyboard.press('c');
  await p.waitForFunction(()=>document.querySelector('#status').textContent==='Front wing');
  await p.mouse.move(710,496);await p.mouse.down();await p.mouse.move(1230,586,{steps:9});
  await p.mouse.wheel(0,-29);await p.waitForTimeout(250);
  await capture(p,'orbit');await p.mouse.up();
  await p.keyboard.press('p');
  await p.waitForSelector('#menu[open]');
  const pausedTime=await locator('elapsed').innerText();
  await locator('takePhoto').click();await photoMode(p);
  await p.waitForSelector('#menu[open]');
  await locator('viewSelect').selectOption('3');
  await locator('quality').selectOption('eco');
  for (const mix of ['cinematic','engines','score','off','cinematic']){
    await locator('mix').selectOption(mix);
    await p.waitForFunction(on=>document.querySelector('#sound').ariaPressed===String(on),mix!=='off');
    assert.equal(await locator('mix').inputValue(),mix);
  }
  log.push({mixes:['cinematic','engines','score','off']});
  await capture(p,'pause');
  assert.equal(pausedTime,await locator('elapsed').innerText());
  await locator('resume').click();
  await p.waitForFunction(t=>document.querySelector('#elapsed').innerText!==t,pausedTime);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#menu[open]');
  await locator('quality').selectOption('high');
  await locator('again').click();
  await p.waitForFunction(()=>document.querySelector('#elapsed').innerText==='0:00.000');
  await ready(p);
  await locator('pause').click();
  await locator('exit').click();
  await p.waitForSelector('body[data-mode=home]');await ready(p);
  console.log('Verified countdown, steering, boost, braking, camera, orbit, quality, restart and exit');
  await p.close();
}
async function phone(){
  const p=await testPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.waitForTimeout(800);await capture(p,'mobile');
  await p.locator('#start').tap();
  await p.waitForSelector('#touch',{state:'visible'});
  await p.waitForFunction(()=>document.querySelector('#count').textContent==='GO');
  const cdp=await p.context().newCDPSession(p);
  const fingers=await Promise.all(['Space','ArrowRight'].map(async(k,id)=>{
    const r=await p.locator('button[data-key="'+k+'"]').boundingBox();
    return {id,x:r.x+r.width/2,y:r.y+r.height/2};
  }));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers});
  await p.waitForFunction(()=>document.body.classList.contains('boosting')&&document.querySelectorAll('#touch .down').length===2);
  await capture(p,'mobile-race');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForFunction(()=>!document.querySelector('#touch .down')&&!document.body.classList.contains('boosting'));
  await p.locator('#pause').tap();await p.locator('#takePhoto').tap();
  await photoMode(p,true);
  await p.locator('#resume').tap();
  await p.setViewportSize({width:844,height:390});
  await p.waitForTimeout(310);
  await capture(p,'landscape-race');
  await p.locator('#pause').tap();
  await capture(p,'landscape-pause');
  await p.locator('#exit').tap();
  await p.waitForSelector('body[data-mode=home]');await ready(p);
  await capture(p,'landscape');
  console.log('Verified portrait and landscape, multi-touch down and release');
  await p.close();
}
async function fallback(){
  const p=await testPage({viewport:{width:390,height:760}},true);
  await capture(p,'fallback');await movie(p,'fallback-film');
  await p.close();
}
try{
  if(!want('phone-only')&&!want('fallback-only'))await desktop();
  if(!want('lap-only')&&!want('desktop-only')&&!want('fallback-only'))await phone();
  if(!want('lap-only')&&!want('desktop-only')&&!want('phone-only'))await fallback();
  assert.deepEqual(errors,[]);
  console.log('PASS',name,log);
  writeFileSync(shots+'test.json',JSON.stringify({log,errors},null,2)+'\n');
}catch(error){
  console.error('Browser errors',errors);
  const p=browser.contexts().at(-1)?.pages().at(-1);
  if(p)await capture(p,'issue').catch(()=>{});
  throw error;
}finally{
  await browser.close();
  if(server)await server.close();
}
