/* Check the swept racing surface against oriented bounds in the exact export.
   The full width accounts for the normal playable lane and both front wings. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Matrix3,Vector3} from 'three';
import {OBB} from 'three/addons/math/OBB.js';
import {frame,length} from '../src/course.js';
import assert from 'node:assert/strict';
const snapshot=JSON.parse(gunzipSync(readFileSync(process.argv[2]||'.work/circuit.json.gz')));
const resolution=Number(process.env.COURSE_STEP||.29),roadHalf=Number(process.env.COURSE_HALF_WIDTH||9.12),floor=.046,roof=4.18,cell=32;
const bins=new Map(),boxes=[];
const grid=(x,z,w,l,fn)=>{
  for(let a=Math.floor((x-w)/cell);a<=Math.floor((x+w)/cell);a++){
    for(let b=Math.floor((z-l)/cell);b<=Math.floor((z+l)/cell);b++)fn(a*131072+b);
  }
};
function insert(label,m,shape='box'){
  const center=new Vector3(m[12],m[13],m[14]);
  const len=i=>Math.hypot(m[i],m[i+1],m[i+2]);
  const x=len(0),y=len(4),z=len(8);
  assert.ok(Number.isFinite(x+y+z)&&Math.min(x,y,z)>0,'Degenerate object '+label);
  const halfSize=new Vector3(x/2,y/2,shape==='screen'?.034:z/2);
  const rotation=new Matrix3().set(m[0]/x,m[4]/y,m[8]/z,m[1]/x,m[5]/y,m[9]/z,m[2]/x,m[6]/y,m[10]/z);
  const box=new OBB(center,halfSize,rotation);
  const record={id:boxes.length,label,box,shape};
  boxes.push(record);
  const reach=i=>.5*(Math.abs(m[i])+Math.abs(m[4+i])+Math.abs(m[8+i]))+.041;
  grid(center.x,center.z,reach(0),reach(2),code=>{
    let members=bins.get(code);
    if(!members)bins.set(code,members=[]);
    members.push(record);
  });
}
for(const batch of snapshot.elements){
  for(let j=0;j<batch.matrices.length;j+=16)insert(batch.label,batch.matrices.slice(j,j+16),batch.shape);
}
for(const sign of snapshot.screens)insert('Sign '+sign.id,sign.m,'screen');
const hazards=new Map();
let slices=0,candidates=0;
function probe(d){
  const f=frame(d);
  const normal=f.h,across=f.r,back=f.f.clone().negate();
  const axis=new Matrix3().set(across.x,normal.x,back.x,across.y,normal.y,back.y,across.z,normal.z,back.z);
  const road=new OBB(f.at(0,(floor+roof)/2),new Vector3(roadHalf,(roof-floor)/2,resolution*.535),axis);
  const offset=(i)=>roadHalf*Math.abs(across[i])+(roof-floor)/2*Math.abs(normal[i])+.37;
  grid(road.center.x,road.center.z,offset('x'),offset('z'),code=>{
    for(let obj of bins.get(code)||[]){
      if(obj.last===slices)continue;
      obj.last=slices;candidates++;
      if(!road.intersectsOBB(obj.box,.000002))continue;
      const {id,label,box,shape}=obj;
      if(!hazards.has(id))hazards.set(id,{label,id,shape,
        position:box.center.toArray().map(x=>+x.toFixed(2)),size:box.halfSize.toArray().map(x=>+(x*2).toFixed(2)),first:+d.toFixed(2)});
      hazards.get(id).last=+d.toFixed(2);
    }
  });
  slices++;
}
for(let d=0;d<length;d+=resolution)probe(d);
const encounters=Array.from(hazards.values());
const result={boxes:boxes.length,slices,metres:length,interval:resolution,width:roadHalf*2,floor,roof,candidates,encounters};
mkdirSync('review',{recursive:true});
writeFileSync('review/clearance.json',JSON.stringify(result,null,2)+'\n');
console.log('Objects',boxes.length,'slices',slices,'intersections',encounters.length);
if(encounters.length){
  console.log('Groups',Object.entries(Object.groupBy(encounters,x=>x.label)).map(([label,group])=>[label,group.length,group[0].first,group.at(-1).last]));
  console.table(encounters.slice(0,6));
  process.exitCode=1;
}
