// Production stress checks for restoration, storage restrictions and accessible input.
import {launch} from './browser.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const b=await launch();
const url=pathToFileURL(resolve('APEX.html')).href;
mkdirSync('review',{recursive:true});
const log=[],errors=[];
try{
  const p=await b.newPage({viewport:{width:1064,height:706},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text());if(m.type()==='warning'||m.text().includes('Context'))console.log(m.text().slice(0,218))});
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  p.setDefaultTimeout(10500);
  await p.addInitScript(()=>{
    const reject=()=>{throw new DOMException('Disabled storage for QA','SecurityError')};
    Object.defineProperty(window,'localStorage',{get:reject});
    window.draws=0;
    const draw=WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements=function(...args){draws++;return draw.apply(this,args)};
  });
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:38000});
  await p.waitForSelector('body:not(.boot)');
  await p.evaluate(()=>document.fonts.ready);
  assert.ok(await p.locator('#fallback').isHidden());
  const n=await p.evaluate(()=>window.draws);
  assert.ok(n>20);
  await p.waitForTimeout(420);
  assert.equal(await p.evaluate(()=>window.draws),n);
  log.push('Reduced motion keeps the idle menu still with local storage disabled');
  await p.keyboard.press('ArrowRight');
  await p.waitForFunction(()=>document.querySelector('#sceneNumber').innerText==='02');
  await p.waitForTimeout(130);
  assert.ok(await p.evaluate(()=>window.draws)>n);
  await p.keyboard.press('Enter');
  await p.waitForSelector('body[data-mode=race]');
  await p.waitForFunction(()=>document.querySelector('#elapsed').innerText!=='0:00.000');
  const lose=await p.evaluate(()=>{
    const canvas=document.getElementById('track');
    const gl=canvas.getContext('webgl2');
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error before test');
    window.loss=gl.getExtension('WEBGL_lose_context');
    canvas.addEventListener('webglcontextlost',()=>{
      const code=gl.getError();
      console.log('Context loss',code,gl.CONTEXT_LOST_WEBGL);
      if(!gl.isContextLost()||(code!==gl.CONTEXT_LOST_WEBGL&&code!==gl.NO_ERROR))throw Error('Illegal context state');
    },{once:true});
    if(!loss)return false;
    window.restored=false;
    canvas.addEventListener('webglcontextrestored',()=>window.restored=true,{once:true});
    loss.loseContext();
    return true;
  });
  if(lose){
    await p.waitForSelector('#menu[open]');
    const playing=await p.locator('#elapsed').textContent();
    await p.waitForTimeout(530);
    await p.evaluate(()=>loss.restoreContext());
    await p.waitForFunction(()=>window.restored);
    assert.equal(await p.locator('#elapsed').textContent(),playing);
    await p.keyboard.press('p');
    await p.waitForFunction(t=>document.querySelector('#elapsed').textContent!==t,playing);
    await p.waitForTimeout(500);
    await p.screenshot({path:'review/recovered.png'});
    const restored=await p.evaluate(()=>{
      const gl=document.getElementById('track').getContext('webgl2');
      return {lost:gl.isContextLost(),errors:[gl.getError(),gl.getError(),gl.getError()]};
    });
    console.log('After restoration',restored);
    assert.deepEqual(restored,{lost:false,errors:[0,0,0]},'WebGL did not resume cleanly');
    log.push('The race pauses and resumes across a simulated WebGL context loss');
  }
  await p.keyboard.press('v');
  await p.waitForSelector('#photo:not([hidden])');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowUp');
  await p.locator('#focal').press('End');
  assert.equal(await p.locator('#focal').inputValue(),'90');
  await p.keyboard.press('r');
  assert.equal(await p.locator('#focal').inputValue(),'45');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#photo',{state:'hidden'});
  await p.keyboard.press('p');
  await p.waitForSelector('#menu[open]');
  await p.locator('#quality').selectOption('eco');
  await p.keyboard.press('p');
  await p.waitForSelector('#menu',{state:'hidden'});
  await p.keyboard.press('m');
  await p.waitForSelector('#sound[aria-pressed=true]',{timeout:2500});
  await p.keyboard.press('m');
  await p.waitForSelector('#sound[aria-pressed=false]');
  await p.keyboard.press('Escape');
  await p.locator('#exit').click();
  await p.waitForSelector('body[data-mode=home]');
  log.push('Keyboard-only controls, lens, photo reset and settings survive disabled storage');
  assert.equal(await p.evaluate(()=>document.getElementById('track').getContext('webgl2').getError()),0,'A graphics target was invalid after changing quality');
  assert.deepEqual(errors,[]);
  writeFileSync('review/resilience.json',JSON.stringify({log,errors},null,2)+'\n');
  console.log('PASS',log);
}catch(e){
  console.log('Page errors',errors);
  console.log('Completed',log);
  const p=b.contexts()[0]?.pages()[0];
  if(p)await p.screenshot({path:'review/resilience-issue.png'}).catch(()=>{});
  throw e;
}finally{await b.close()}
