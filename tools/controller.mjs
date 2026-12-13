// Exercise the real event loop in the portable edition with a standard pad fixture.
import {launch} from './browser.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const browser=await launch();
const p=await browser.newPage({viewport:{width:1360,height:768}});
const errors=[],log=[];
p.setDefaultTimeout(8400);
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
mkdirSync('review',{recursive:true});
const id=name=>p.locator('#'+name);
const delay=ms=>p.waitForTimeout(ms);
const press=async i=>{
  await p.evaluate(i=>game.button(i,true),i);
  await delay(105);
  await p.evaluate(i=>game.button(i,false),i);
  await delay(90);
};
const note=label=>{console.log(label);log.push(label)};
const capture=name=>p.screenshot({path:'review/controller-'+name+'.png',animations:'disabled'});
try{
  await p.addInitScript(()=>{
    const pad={mapping:'standard',index:0,connected:true,id:'Standard QA fixture',
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    window.game={pad,button(i,state){pad.buttons[i]={value:state?1:0,pressed:state}}};
    Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[null]});
  });
  await p.goto(pathToFileURL(resolve('APEX.html')).href,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('body:not(.boot)');
  await p.bringToFront();
  await delay(350);
  await press(15);
  await p.waitForFunction(()=>document.getElementById('sceneNumber').innerText==='02');
  await delay(430);
  await capture('home');
  note('Home scene navigation');
  await press(2);
  await p.waitForSelector('#film[open]');
  await press(1);
  await p.waitForSelector('#film',{state:'hidden'});
  await press(0);
  await p.waitForSelector('body.controller[data-mode=race]');
  await p.waitForFunction(()=>document.getElementById('count').innerText==='GO');
  await p.evaluate(()=>{game.pad.axes[0]=.63;game.button(7,true)});
  await p.waitForSelector('body.boosting');
  await delay(775);
  await p.evaluate(()=>{game.pad.axes[0]=0;game.button(7,false)});
  await capture('race');
  let speed=Number(await id('speed').innerText());
  await p.evaluate(()=>game.button(6,true));await delay(380);
  await p.evaluate(()=>game.button(6,false));
  assert.ok(Number(await id('speed').innerText())<speed-5);
  await press(2);
  assert.equal(await id('status').textContent(),'Onboard');
  await p.evaluate(()=>game.pad.axes[2]=.73);
  await delay(542);
  await capture('orbit');
  await p.evaluate(()=>game.pad.axes[2]=0);
  await delay(350);
  note('Rolling start, analog steering, acceleration, braking, camera and orbit');
  await press(3);
  await p.waitForSelector('#photo',{state:'visible'});
  await p.evaluate(()=>game.pad.axes[2]=.69);
  await delay(395);
  await p.evaluate(()=>game.pad.axes[2]=0);
  await press(15);
  assert.equal(await id('focal').inputValue(),'46');
  await capture('photo');
  await press(2);
  assert.equal(await id('focal').inputValue(),'45');
  await press(1);
  await p.waitForSelector('#photo',{state:'hidden'});
  note('Photo framing, focal length, Reset and Back');
  await press(9);
  await p.waitForSelector('#menu[open]');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'resume');
  await press(12);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'takePhoto');
  await press(12);await press(12);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'quality');
  await press(15);
  assert.equal(await id('quality').inputValue(),'eco');
  assert.deepEqual(await p.locator('.guideRow').evaluateAll(rows=>rows.map(r=>[r.firstElementChild.textContent,r.dataset.pad])),[
    ['Steer','Left stick'],['Boost','RT'],['Brake','LT'],['Orbit camera','Right stick']
  ]);
  await capture('menu');
  await press(9);await p.waitForSelector('#menu',{state:'hidden'});
  await p.evaluate(()=>game.pad.connected=false);
  await p.waitForSelector('#menu[open]');
  assert.equal(await p.locator('body.controller').count(),0);
  note('Menu navigation, settings and automatic pause on disconnect');
  await p.keyboard.press('p');
  await p.waitForSelector('#menu',{state:'hidden'});
  await p.keyboard.down('Space');
  await p.waitForSelector('body.boosting');
  await p.keyboard.up('Space');
  note('Return to keyboard input');
  assert.deepEqual(errors,[]);
  writeFileSync('review/controller.json',JSON.stringify({device:'emulated standard mapping',log,errors},null,2)+'\n');
}catch(e){
  console.log(errors);
  await capture('issue');
  throw e;
}finally{await browser.close()}
