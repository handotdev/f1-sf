import {launch} from './browser.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const phone=process.argv.includes('--phone');
mkdirSync('review',{recursive:true});
const b=await launch();
try {
  const p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?3:1});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())});
  await p.goto('http://127.0.0.1:5173/?test');
  await p.waitForFunction(()=>window.lab);
  const test=await p.evaluate(async(phone)=>{
    const e=lab.engine, gl=e.renderer.getContext();
    const samples=phone?2:4;
    e.size(innerWidth,innerHeight,phone?2.1:1.53,samples);
    const stats=[];
    const r=new lab.Race();
    const test=async(name,frames,draw)=>{
      let times=[];
      for(let i=0;i<frames+25;i++){
        await new Promise(requestAnimationFrame);
        draw(i);
        if(i>=25)times.push(performance.now());
      }
      let interval=times.map((t,i)=>i?t-times[i-1]:0).slice(1).sort((a,b)=>a-b);
      const {calls,triangles}=e.renderer.info.render;
      return {name,resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],median_ms:interval[Math.floor(interval.length/2)],p95_ms:interval[Math.floor(interval.length*.95)],fps:1000*(frames-1)/(times.at(-1)-times[0]),calls,triangles};
    };
    stats.push(await test('title-uncapped',120,i=>e.hero(.016*i)));
    e.size(innerWidth,innerHeight,phone?2.1:1.23,samples);
    for(let [name,t,view] of [['bridge',2,0],['harbour',13,0],['glass',22,1],['downtown',31,0],['stands',39.4,0],['tunnel',52,0],['turns',62,0],['return',75,3]]){
      while(r.time<t)r.tick({boost:true});
      stats.push(await test(name,100,i=>{
        r.tick({boost:true});r.tick({boost:true});
        lab.drawRace(e,r,view);
      }));
    }
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {samples,emulatedTouch:phone,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      viewport:[innerWidth,innerHeight],stats,glError:gl.getError()};
  },phone);
  console.log(test,errors);writeFileSync('review/'+(process.argv[2]||'bench')+'.json',JSON.stringify({...test,errors},null,2));
} finally {await b.close()}
