import {launch} from './browser.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const browser=await launch();
const [spec,output='review',mode='movie']=process.argv.slice(2);
const {width=1080,height=608,setup='',shots}=JSON.parse(readFileSync(spec,'utf8'));
try{
  const p=await browser.newPage({viewport:{width,height}});
  p.on('console',m=>{if(['error','warning'].includes(m.type())) console.log(m.text())});
  p.on('pageerror',e=>console.log(e.stack));
  await p.goto((process.env.URL||'http://127.0.0.1:5173/')+'?'+mode);
  await p.waitForFunction(()=>!!window.apex);
  await p.evaluate(()=>document.fonts.ready);
  if(setup)await p.evaluate(setup);
  for(let [name,expr] of Object.entries(shots)){
    let stats=await p.evaluate(expr);
    console.log(name,stats);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await p.screenshot({path:output+'/'+name+'.png',animations:'disabled'});
  }
} finally{await browser.close()}
