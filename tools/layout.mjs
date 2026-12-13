// Measure live controls at aspect-ratio breakpoints and render representative frames.
import {launch} from './browser.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const sizes=[
  [320,568],[360,640],[375,667],[390,844],[430,932],
  [568,320],[640,360],[667,375],[740,420],[812,375],[844,390],[932,430],
  [768,1024],[1024,768],[820,820],[744,650],[960,640],[1024,576],
  [1280,720],[1440,900],[1920,1080],[2560,1080]
];
if(process.argv.includes('--extra'))sizes.push([320,480],[360,500],[384,512],[412,400],[480,320],[520,390],[600,500],[725,560],[651,546],[660,1024],[765,546],[1440,640],[2048,1024],[2560,1440],[3200,900]);
const png=process.argv.includes('--all')||process.argv.includes('--proof');
const browser=await launch();
const issues=[],errors=[],frames=[];
mkdirSync('review/layout',{recursive:true});
try {
  for(let mobile of [true,false]){
    const p=await browser.newPage({isMobile:mobile,hasTouch:mobile,viewport:{width:900,height:600},reducedMotion:'reduce'});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    await p.goto('http://127.0.0.1:5173/?test');
    await p.waitForFunction(()=>window.lab);
    await p.evaluate(async()=>{
      await document.fonts.ready;
      const $=s=>document.querySelector(s);
      const {state,setMode,display,drawRace,engine,Race,menu,photo}=lab;
      const racing=new Race(),complete=new Race();
      while(racing.time<7.35)racing.tick({boost:true});
      while(!complete.finished)complete.tick({boost:true});
      state.intro=0;
      window.layoutFrame=async mode=>{
        if($('#menu').open)$('#menu').close();
        if(photo.active)photo.leave();
        state.paused=false;
        state.race=mode==='finish'?complete:racing;
        if(mode==='home'){
          setMode('home');
          engine.hero(.12,0,0,0);
        }else{
          setMode(mode==='replay'?'replay':'race');
          drawRace(engine,state.race,0);
          display(state.race);
          if(mode==='race'){
            $('#boostStatus').textContent='Boost active';
            $('#sectorName').textContent='Financial District';
            $('#power').textContent='100%';
            $('#speed').textContent='324';
          }else if(mode==='replay'){
            $('#replayTime').textContent='1:24';$('#duration').textContent='1:35';
            $('#rate').textContent='0.25×';
          }else if(mode==='pause')menu(false);
          else if(mode==='finish')menu(true);
          else if(mode==='photo')lab.openPhoto();
        }
        await new Promise(requestAnimationFrame);
        const inputs={
          home:['.brand','.tools','.eyebrow','#title','#start','#trailer','.shots'],
          race:['.leaderboard','.tools','#timer','#map','#instruments','.tips','#touch button'],
          replay:['.leaderboard','.tools','#replay button','#timeline','#replayTime','#duration'],
          photo:['.photoHeader','.photoKnobs label','#resetPhoto','#savePhoto'],
          pause:['.panel h2','#viewSelect','#quality','#mix','#takePhoto','#resume','#again','#exit'],
          finish:['.finishMark','.panel .eyebrow','.panel h2','#results > div','#resume','#again','#exit']
        };
        const rects=[];
        let issues=[];
        const w=innerWidth,h=innerHeight;
        for(const query of inputs[mode]){
          for(const el of document.querySelectorAll(query)){
            const {x,y,width,height,left,top,right,bottom}=el.getBoundingClientRect();
            if(width*height<.5)continue;
            if(left<-.5||right>w+.5||top<-.5||bottom>h+.5)issues.push(query+' out of bounds '+[x,y,right,bottom].map(Math.round));
            for(const r of rects){
              const overlapX=Math.min(right,r.right)-Math.max(left,r.left);
              const overlapY=Math.min(bottom,r.bottom)-Math.max(top,r.top);
              if(overlapX>.75&&overlapY>.75)issues.push(query+' overlaps '+r.query+' by '+[overlapX,overlapY].map(Math.round));
            }
            if(el.scrollWidth>el.clientWidth+2&&query!=='.panel h2'&&query!=='#title')issues.push(query+' horizontal overflow '+(el.scrollWidth-el.clientWidth));
            rects.push({query,left,top,right,bottom});
          }
        }
        if(mode==='race'&&$('.boostText').scrollWidth>$('#instruments').offsetWidth+2)
          issues.push('Boost label overflow '+($('.boostText').scrollWidth-$('#instruments').offsetWidth));
        if(mode==='replay'&&$('#timeline').offsetWidth<58)issues.push('Seek width '+$('#timeline').offsetWidth);
        return {issues,controls:rects.length};
      };
    });
    for(const [width,height] of sizes){
      if(mobile!==(width<=932||height<500||width===1024&&height===768))continue;
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const proof=process.argv.includes('--all')||[320,375,568,667,768,820,1024,2560].includes(width);
      for(const mode of ['home','race','pause','photo','replay','finish']){
        const id=width+'x'+height+'-'+mode;
        const r=await p.evaluate(mode=>layoutFrame(mode),mode);
        frames.push([id,r.controls]);
        if(r.issues.length){console.log(id,r.issues);issues.push([id,r.issues])}
        if(png&&(proof||r.issues.length))await p.screenshot({path:'review/layout/'+id+'.jpg',type:'jpeg',quality:91,animations:'disabled'});
      }
    }
    await p.close();
  }
}finally{await browser.close()}
const result={frames:frames.length,controls:frames.reduce((a,[,n])=>a+n,0),sizes,errors,issues};
writeFileSync('review/layout.json',JSON.stringify(result,null,2)+'\n');
console.log(result.frames,'screen states,',result.controls,'controls,',issues.length,'issues,',errors.length,'errors');
assert.ok(!errors.length&&!issues.length);
