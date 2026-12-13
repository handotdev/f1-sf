// Measure the actual production animation cadence, including the HUD, sound,
// battery and opponent simulation. Leave the graphics setting on Adaptive.
import {launch} from './browser.mjs';
import {preview} from 'vite';
import {mkdirSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const viewport={width:1512,height:982},deviceScaleFactor=2;
const server=await preview({logLevel:'error',preview:{host:'127.0.0.1',port:4189,strictPort:true}});
let browser;
try{
  browser=await launch();
  const page=await browser.newPage({viewport,deviceScaleFactor});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto('http://127.0.0.1:4189/');
  await page.waitForSelector('body:not(.boot)');
  await page.locator('#sound').click();
  await page.waitForSelector('#sound[aria-pressed=true]');
  await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('slipstream.mp3')&&e.responseEnd));
  await page.locator('#start').click();
  await page.waitForSelector('body[data-mode=race]');
  await page.keyboard.down('Space');
  const data=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const byId=id=>document.getElementById(id);
    const canvas=byId('track'),gl=canvas.getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    const clock=byId('elapsed'),sector=byId('sectorName');
    const samples=[],resolutions=[];
    const stop=setTimeout(()=>reject(Error('No finish after 140 seconds')),140000);
    function frame(t){
      if(document.body.classList.contains('finishing')){
        clearTimeout(stop);
        return resolve({gpu,resolutions,samples,webglError:gl.getError()});
      }
      if(clock.textContent!=='0:00.000'){
        const w=canvas.width,h=canvas.height;
        if(resolutions.at(-1)?.width!==w||resolutions.at(-1)?.height!==h)
          resolutions.push({clock:clock.textContent,width:w,height:h});
        samples.push([t,performance.now(),clock.textContent,sector.textContent]);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }));
  await page.keyboard.up('Space');
  await page.waitForSelector('#menu.complete[open]');
  const finish=await page.locator('#resultTime').innerText();
  assert.equal(finish,'1:25.237');
  const {samples,...info}=data;
  const intervals=samples.slice(1).map(([t,end,clock,sector],i)=>({
    dt:t-samples[i][0],submission:end-samples[i][1],clock,sector
  }));
  const round=n=>Math.round(n*100)/100;
  function summary(rows,key="submission"){
    const sorted=rows.map(r=>r[key]).sort((a,b)=>a-b);
    const percentile=p=>round(sorted[Math.floor((sorted.length-1)*p)]);
    return {intervals:rows.length,fps:round(1000*rows.length/sorted.reduce((s,x)=>s+x,0)),
      medianMs:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),maxMs:percentile(1),
      over25:sorted.filter(n=>n>25).length,over50:sorted.filter(n=>n>50).length};
  }
  const report={viewport,deviceScaleFactor,quality:'Adaptive',sound:'Cinematic',camera:'Chase',finish,
    ...info,total:summary(intervals),animationClock:summary(intervals,"dt"),sections:{},longest:intervals.slice().sort((a,b)=>b.submission-a.submission).slice(0,6).map(r=>({
      clock:r.clock,sector:r.sector,intervalMs:round(r.dt),submissionIntervalMs:round(r.submission)
    })),errors};
  for(const section of new Set(intervals.map(r=>r.sector))){
    report.sections[section]=summary(intervals.filter(r=>r.sector===section));
  }
  assert.equal(info.webglError,0);
  assert.deepEqual(errors,[]);
  console.log(report);
  mkdirSync('review',{recursive:true});
  writeFileSync('review/lap-profile.json',JSON.stringify(report,null,2)+'\n');
}finally{
  await browser?.close();
  await server.close();
}
