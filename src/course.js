import {CatmullRomCurve3,Vector3,Quaternion,Matrix4,MathUtils} from 'three';
export const {clamp,lerp}=MathUtils;
export const wrap=(d,l)=>d-Math.floor(d/l)*l;
export const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export const up=new Vector3(0,1,0);
export const v=(...a)=>new Vector3(...a);
export const knots=[
  [0,29,0],[0,29,-242],[0,29,-440],[0,28,-620],[21,24,-760],[113,18,-848],[244,16,-883],
  [360,14,-939],[496,10,-1090],[627,8,-1134],[810,8,-1134],[897,8,-1098],
  [924,9,-1015],[884,11,-932],[767,14,-889],[678,20,-841],[654,26,-747],[702,33,-650],
  [830,36,-566],[909,32,-482],[915,25,-364],[886,17,-209],[927,13,-112],[1071,12,5],
  [1108,12,111],[1063,12,199],[876,16,284],[827,20,358],[816,22,512],[758,22,606],
  [664,22,631],[571,21,596],[536,19,507],[490,14,428],[382,12,425],
  [311,12,499],[289,15,692],[232,21,802],[118,26,842],[32,29,786],[0,29,655],[0,29,410],[0,29,209],
];
// Keep the bridge deck straight through the suspension towers. A free
// Catmull–Rom spline overshoots the centre by 3.7 m on the north approach.
class PacificCircuit extends CatmullRomCurve3 {
  getPoint(t,target){
    const p=super.getPoint(t,target);
    if(p.x<50)p.x*=smooth(575,731,Math.abs(p.z));
    return p;
  }
}
const curve=new PacificCircuit(knots.map(k=>v(...k)),true,'centripetal');
// Sample every control-point boundary exactly, including the join into the tunnel.
curve.arcLengthDivisions=knots.length*512;
export const length=curve.getLength();
const count=Math.ceil(length/1.6);
const points=curve.getSpacedPoints(count);
const at=i=>points[wrap(i,count)];
const tangents=points.map((p,i)=>at(i+1).clone().sub(at(i-1)).normalize());
const curvature=points.map((p,i)=>{
  let a=tangents[wrap(i-3,count)],b=tangents[wrap(i+3,count)];
  return (a.x*b.z-a.z*b.x)/(6*length/count);
});
// Spread the bank change across several car lengths so the edges of
// neighbouring track segments remain joined through fast direction changes.
const bankCurve=curvature.map((_,i)=>{
  let value=0,weight=0;
  for(let j=-10;j<=10;j++){
    const w=Math.exp(-j*j/42);
    value+=curvature[wrap(i+j,count)]*w;weight+=w;
  }
  return value/weight;
});
const node=knots.map(k=>{
  let best=Infinity,index=0;
  const q=v(...k);
  for(let i=0;i<count;i++){
    const d=q.distanceToSquared(points[i]);
    if(d<best){best=d;index=i}
  }
  return index*length/count;
});
export {node};
export const sectors=[
  {name:'Golden Gate',from:0,view:0},
  {name:'Embarcadero',from:node[4],view:node[8]+38},
  {name:'Financial District',from:node[12],view:node[18]+38},
  {name:'Presidio Tunnel',from:node[23]-38,view:node[26]-45},
  {name:'Marin Headlands',from:node[29],view:node[37]},
  {name:'Golden Gate',from:node[40],view:0}
];
export function sector(d){return sectors.findLastIndex(s=>s.from<=wrap(d,length))}
export function inTunnel(d){
  const x=wrap(d,length);
  return smooth(sectors[3].from-10,sectors[3].from+22,x)*smooth(sectors[4].from+6,sectors[4].from-24,x);
}
export const halfWidth=9.4;
export function frame(d){
  let u=wrap(d,length)*count/length,i=Math.floor(u),t=u-i;
  if(i===count){i=0;t=0}
  const p=points[i].clone().lerp(points[i+1],t);
  const f=tangents[i].clone().lerp(tangents[i+1],t).normalize();
  const k=lerp(bankCurve[i],bankCurve[i+1],t);
  const r=f.clone().cross(up).normalize().applyAxisAngle(f,clamp(k*7.2,-.126,.126));
  const h=r.clone().cross(f).normalize();
  const q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(r,h,f.clone().negate()));
  return {p,f,r,h,q,k,d,at:(x=0,y=0,z=0)=>p.clone().addScaledVector(r,x).addScaledVector(h,y).addScaledVector(f,z)};
}
export function curvatureAt(d){return curvature[Math.round(wrap(d,length)*count/length)]}
export function seeded(seed=1127){
  let i=seed;
  return ()=>{i=(i*1664525+1013904223)>>>0;return i/4294967296};
}
export function mapPath(){
  return points.filter((_,i)=>i%8===0).map((p,i)=>(i?'L':'M')+p.x.toFixed(1)+' '+p.z.toFixed(1)).join('')+'Z';
}
export function nearCourse(x,z) {
  let result=Infinity;
  for(let i=0;i<points.length;i+=5) {
    const a=points[i];result=Math.min(result,(a.x-x)**2+(a.z-z)**2);
  }
  return Math.sqrt(result);
}
