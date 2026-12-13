import {launch} from './browser.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const b=await launch();
try{
  const p=await b.newPage({viewport:{width:1280,height:720}});
  await p.goto('http://127.0.0.1:5173/?test');
  await p.waitForFunction(()=>window.lab);
  const data=await p.evaluate(()=>{
    const {scene,renderer}=apex;
    apex.size(innerWidth,innerHeight,1,2);
    const race=new lab.Race(),stats={};
    const field=new Set();
    for(const car of apex.cars)car.root.traverse(o=>field.add(o));
    let samples=null;
    scene.traverse(o=>{
      if(!o.isMesh)return;
      const key=field.has(o)?'Cars':o.userData.label?o.userData.label+' '+o.userData.shape:o.name||'Other';
      o.onAfterRender=(renderer,scene,camera,geometry)=>{
        const pass=camera===apex.mirror?'mirror':'main';
        const group=samples[key]??={main:0,mirror:0,calls:0};
        group.calls++;
        group[pass]+=(geometry.index?.count??geometry.attributes.position.count)/3*(o.count??geometry.instanceCount??1);
      };
    });
    for(const t of [-1,2,6,13.7,18,22,29,38.9,39.4,52,64,75,83]){
      samples={};
      while(race.time<t)race.tick({boost:true});
      const [triangles,calls]=t<0?apex.hero(0):lab.drawRace(apex,race,0);
      stats[t]={triangles,calls,samples};
    }
    return stats;
  });
  mkdirSync('review',{recursive:true});
  writeFileSync('review/'+(process.argv[2]||'profile')+'.json',JSON.stringify(data,null,2));
  for(const t of [-1,6,13.7,22,39.4,52,75]){
    const {triangles,calls,samples}=data[t];
    const total=e=>e.main+e.mirror;
    const list=Object.entries(samples).sort((a,b)=>total(b[1])-total(a[1])).slice(0,5);
    console.log(t,Math.round(triangles/1000)+'k',calls,list.map(([key,v])=>key+' '+Math.round(total(v)/1000)+'k').join(' · '));
  }
}finally{await b.close()}
