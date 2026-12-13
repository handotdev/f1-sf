/* Transfer the world and takes to the native Blender scene builder.
   Source matrices are column-major metres, Y up and -Z forward. */
import {launch} from './browser.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const b=await launch();
try{
  mkdirSync('.work',{recursive:true});
  const p=await b.newPage({viewport:{width:1920,height:804}});
  p.on('pageerror',err=>console.error(err.stack));
  await p.goto('http://127.0.0.1:5173/?movie');
  await p.waitForFunction(()=>window.apex||document.body.classList.contains('unavailable'));
  if(!await p.evaluate(()=>!!window.apex))throw Error('WebGL initialization failed');
  const data=await p.evaluate(async()=>{
    const {shoot,cutNames}=await import('/src/film.js');
    const {length,frame}=await import('/src/course.js');
    const e=window.apex;
    const elements=[];
    const shapes={};
    const {city,cars}=e;
    const snap=v=>{if(!Number.isFinite(v))throw new Error('Non-finite scene data');return Math.round(v*1e5)/1e5};
    const pack=a=>Array.from(a,snap);
    const read=(o,width)=>{let a=o.geometry;return {vertices:pack(a.attributes.position.array),indices:pack(a.index.array),
      uv:a.attributes.uv?pack(a.attributes.uv.array):null}};
    for(let obj of city.parts){
      const {shape,label}=obj.userData;
      const c=obj.geometry.attributes.surface.array;
      if(shape==='fan'&&!shapes[shape])shapes[shape]=read(obj);
      elements.push({shape,label,colors:pack(c),matrices:pack(obj.instanceMatrix.array)});
    }
    const hills=read(city.headlands);
    const road=read(city.road);
    const screens=city.screens.signs.map(row=>({id:row.id,m:row.m.toArray(),g:row.g}));
    const map=city.screens.map.image.toDataURL('image/png').split(',')[1];
    const centers=[];
    for(let d=0;d<length;d+=5)centers.push(frame(d).p.toArray());
    const colors=cars.map(c=>pack(c.uniforms.uPaint.value.toArray()));
    const record=(n,take)=>{
      const packCar=car=>{
        car.root.updateMatrixWorld(true);
        return {m:pack(car.root.matrix.elements),spin:snap(-car.spin/.362),steer:snap(car.uniforms.uSteer.value)};
      };
      return {n,take,clock:snap(e.clock),spark:snap(e.scrape),velocity:snap(e.speed),cam:pack(e.camera.matrixWorld.elements),fov:e.camera.fov,
        shift:[e.camera.projectionMatrix.elements[8],e.camera.projectionMatrix.elements[9]],
        cars:cars.map(packCar)};
    };
    const motion=[];
    for(let n=120;n<810;n++){
      const take=shoot(e,n,false);
      motion.push(record(n-119,take));
    }
    motion.push({...motion.at(-1),n:720});
    const old=e.render;e.render=()=>{};
    const r=new lab.Race();
    let j=0;
    do{
      lab.drawRace(e,r,0);
      motion.push(record(721+j,12));
      for(let i=0;i<4&&!r.finished;i++)r.tick({boost:r.time%16<4});
      j++;
    }while(!r.finished);
    lab.drawRace(e,r,0);motion.push(record(721+j,12));
    const finishFrames=Math.round(lab.finishDuration*30);
    for(let k=0;k<=finishFrames;k++){
      lab.drawFinish(e,r,lab.finishDuration*k/finishFrames);
      motion.push(record(722+j+k,13));
    }
    e.render=old;
    return {colors,elements,shapes,hills,road,screens,map,centers,motion,cuts:[...cutNames,'One lap  /  Chase camera','Finish  /  Slow motion'],length};
  });
  writeFileSync('.work/displays.png',Buffer.from(data.map,'base64'));
  delete data.map;
  writeFileSync('.work/circuit.json.gz',gzipSync(JSON.stringify(data)));
  console.log('course',data.length,'m,',data.elements.length,'batches,',data.elements.reduce((a,x)=>a+x.matrices.length/16,0),'instances,',data.screens.length,'billboards,',data.motion.length,'poses',data.motion.at(-1).n);
}finally{await b.close()}
