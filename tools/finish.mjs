// Render a complete finish at each position, including a close photo finish
// and a crossing at the barrier. Exercise the production result dialog.
import {launch} from './browser.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await launch();
const errors=[],report=[];
mkdirSync('review',{recursive:true});
try{
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.goto('http://127.0.0.1:5173/?test');
  await p.waitForFunction(()=>window.lab);
  await p.evaluate(async()=>{
    await document.fonts.ready;
    const {Race}=lab;
    const drivers=[()=>({boost:true}),r=>({boost:r.time%11<2}),r=>({boost:r.time%8<1}),
      r=>({boost:r.time<10}),()=>({}),r=>({steer:r.cars[0].d>5810?1:0})];
    window.runners=drivers.map(input=>{
      const r=new Race();
      while(!r.finished)r.tick(input(r));
      return r;
    });
    localStorage.removeItem('apex.best');
  });
  for(const [width,height] of [[1440,900],[390,844],[667,375],[768,1024]]){
    await p.setViewportSize({width,height});
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const result=await p.evaluate(async({width,height})=>{
      const {state,engine,menu,setMode,drawFinish,finishDuration}=lab;
      const output=document.createElement('canvas');
      const w=width>height?592:290,h=Math.round(w*height/width);
      const columns=width>height?2:3;
      output.width=w*columns;output.height=h*6/columns;
      const ctx=output.getContext('2d');
      const cards=[];
      const $=id=>document.getElementById(id);
      for(const [i,r] of runners.entries()){
        $('menu').close();
        state.race=r;state.intro=0;state.outro=finishDuration;
        setMode('race');menu(true);
        const rect=$('menuTitle').getBoundingClientRect();
        const before=$('menuTitle').innerText;
        ctx.drawImage($('track'),w*(i%columns),h*Math.floor(i/columns),w,h);
        cards.push({position:r.position,passes:r.overtakes,time:$('resultTime').innerText,best:$('record').innerText,
          label:before,left:Math.round(rect.left),right:Math.round(rect.right),
          glError:engine.renderer.getContext().getError()});
      }
      return {cards,image:output.toDataURL('image/jpeg',.932).split(',')[1]};
    },{width,height});
    writeFileSync('review/grid-'+width+'.jpg',Buffer.from(result.image,'base64'));
    for(const [idx,card] of result.cards.entries()){
      assert.equal(card.position,idx+1);
      assert.equal(card.glError,0);
      assert.ok(card.left>0&&card.right<width);
      assert.equal(card.best,result.cards[0].time);
      assert.ok(card.label.toUpperCase().includes(idx?'P'+(idx+1):'VICTORY'));
      if([0,1,5].includes(idx)){
        await p.evaluate(i=>{
          document.getElementById('menu').close();
          lab.state.race=runners[i];lab.menu(true);
        },idx);
        await p.screenshot({path:'review/finish-'+width+'-P'+(idx+1)+'.jpg',type:'jpeg',quality:94,animations:'disabled'});
      }
    }
    report.push({width,height,cards:result.cards});
    console.log(width,height,result.cards.map(card=>card.label).join(' • '));
  }
  assert.deepEqual(errors,[]);
  writeFileSync('review/finish.json',JSON.stringify({report,errors},null,2)+'\n');
}finally{await browser.close()}
