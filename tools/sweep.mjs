/* Scan the course for obstructed and discontinuous shots using actual GPU pixels.
   Run against the dev server. Sheets contain equally spaced times, ordered across rows. */
import {launch} from './browser.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const b=await launch();
const portrait=process.argv.includes('--portrait');
const prefix=portrait?'upright':'wide';
const width=portrait?264:480,height=portrait?468:270;
const frequency=Number(process.env.HZ||5);
const folder=process.env.OUT||'review';
mkdirSync(folder,{recursive:true});
try{
  const page=await b.newPage({viewport:{width,height}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto('http://127.0.0.1:5173/?test');
  await page.waitForFunction(()=>window.lab);
  const duration=await page.evaluate(({width,height})=>{
    apex.size(width,height,1,0);
    const race=new lab.Race();while(!race.finished)race.tick({boost:true});
    window.lap=race;return race.time;
  },{width,height});
  const results=[];
  for(const [name,view] of [['chase',0],['cockpit',1],['wing',2],['overhead',3],['director',4]]){
    const report=await page.evaluate(({view,frequency,duration,width,height,portrait})=>{
      const canvas=document.getElementById('track');
      const sample=document.createElement('canvas'),sheet=document.createElement('canvas');
      const sw=portrait?54:96,sh=portrait?96:54;
      const cols=portrait?8:4,rows=portrait?3:6;
      sample.width=sw;sample.height=sh;sheet.width=cols*width;sheet.height=rows*height;
      const points=Array.from({length:cols*rows},(_,i)=>Math.round((i+.5)*duration*frequency/(cols*rows)));
      const probe=sample.getContext('2d',{willReadFrequently:true,alpha:false});
      const output=sheet.getContext('2d',{alpha:false});
      let last=null,metrics=[];
      const round=x=>Math.round(x*100)/100;
      for(let i=0;i<frequency*duration;i++){
        const t=i/frequency,r=lap.tape.read(t);
        const [triangles,calls]=lab.drawRace(apex,r,view);
        probe.drawImage(canvas,0,0,sw,sh);
        const k=points.indexOf(i);
        if(k>=0){
          output.drawImage(canvas,k%cols*width,Math.floor(k/cols)*height);
          output.fillStyle='#020408b9';output.fillRect(k%cols*width,Math.floor(k/cols)*height,58,22);
          output.font='bold 12px monospace';output.fillStyle='white';
          output.fillText(t.toFixed(1)+'s',k%cols*width+5,Math.floor(k/cols)*height+15);
        }
        const buffer=probe.getImageData(0,0,sw,sh).data;
        let delta=0,sum=0,square=0,black=0,max=0;
        const count=sw*sh;
        for(let j=0;j<buffer.length;j+=4){
          const y=(buffer[j]*2+buffer[j+1]*7+buffer[j+2])*.1;sum+=y;square+=y*y;
          max=Math.max(max,y);
          if(y<14)black++;
          if(last)delta+=Math.abs(y-(last[j]*2+last[j+1]*7+last[j+2])*.1);
        }
        let mean=sum/count;
        metrics.push({time:t,d:Math.round(r.cars[0].d),mean:round(mean),sigma:round(Math.sqrt(Math.max(0,square/count-mean*mean))),
          dark:round(100*black/count),max:round(max),delta:round(delta/count),triangles,calls});
        last=buffer;
      }
      return {metrics,screen:sheet.toDataURL('image/jpeg',.907).split(',')[1],error:apex.renderer.getContext().getError()};
    },{view,frequency,duration,width,height,portrait});
    const {metrics,screen,error}=report;
    writeFileSync(folder+'/'+prefix+'-'+name+'.jpg',Buffer.from(screen,'base64'));
    let worst={};
    for(const [key,dir] of Object.entries({mean:-1,sigma:-1,dark:1,delta:1,triangles:1,calls:1})){
      const ranked=metrics.slice().sort((x,y)=>(y[key]-x[key])*dir);
      worst[key]=ranked.slice(0,4).map(m=>[m.time,m[key]]);
    }
    results.push({name,view,error,worst,metrics});
    console.log(prefix,name,metrics.length,error,JSON.stringify(worst));
    if(error!==0)errors.push('WebGL '+error);
  }
  writeFileSync(folder+'/'+prefix+'-sweep.json',JSON.stringify({duration,width,height,frequency,errors,results}));
  assert.deepEqual(errors,[]);
  for(const {name,metrics} of results){
    for(const m of metrics){
      assert.ok(m.mean>13&&m.sigma>10&&m.dark<72,name+' obstructed image at '+m.time);
      assert.ok(m.delta>.12||m.time===0,name+' frozen image at '+m.time);
    }
  }
}finally{await b.close()}
