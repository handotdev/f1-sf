// Choose an opening still. This runs on entry and Reset only. Once the
// photographer moves, their lens is never redirected to avoid another car.
import {Box3,Matrix4,Ray,Vector3} from 'three';
import {clamp,frame} from './course.js';
import {startSpeed} from './race.js';

const box=(w,h,back,nose)=>new Box3(new Vector3(-w,0,back),new Vector3(w,h,nose));
// Separate silhouettes leave the space above the front wing open.
const shells=[box(1.08,.79,-2.68,2.08),box(.46,1.19,-1.69,.41),
              box(1.015,1.02,-2.71,-1.99),box(1.061,.27,1.93,2.76)];
const marks=[
  [-.84,.22,2.54],[.84,.22,2.54],[0,.34,2.28],
  [-.91,.48,1.53],[.91,.48,1.53],[0,.58,.92],
  [0,.879,.04],[0,1.05,-.37],[-.76,.38,-.59],[.76,.38,-.59],
  [-.89,.42,-1.77],[.89,.42,-1.77],[0,.93,-2.47]
];
function chassis(car,f){
  const cos=Math.cos(car.heading),sin=Math.sin(car.heading);
  const right=f.r.clone().multiplyScalar(cos).addScaledVector(f.f,-sin);
  const forward=f.f.clone().multiplyScalar(cos).addScaledVector(f.r,sin);
  return new Matrix4().makeBasis(right,f.h,forward).setPosition(f.at(car.x,.009));
}
function visibility(race,intro,finish){
  const lead=race.cars[0];
  const at=car=>car.d-intro*startSpeed+finish*car.v;
  const surface=frame(at(lead)),model=chassis(lead,surface);
  const rivals=race.cars.slice(1).filter(c=>Math.abs(at(c)-at(lead))<14).map(c=>{
    const inv=chassis(c,frame(at(c))).invert();
    const points=marks.map(p=>new Vector3(...p).applyMatrix4(model).applyMatrix4(inv));
    return {inv,points};
  });
  const ray=new Ray(),hit=new Vector3();
  return (x,y,z)=>{
    let hidden=0;
    const eye=surface.at(x,y,z);
    for(const {inv,points} of rivals){
      ray.origin.copy(eye).applyMatrix4(inv);
      if(shells.some(s=>s.containsPoint(ray.origin)))return marks.length*2;
      for(const p of points){
        const d=ray.origin.distanceToSquared(p);
        ray.direction.subVectors(p,ray.origin).normalize();
        if(shells.some(s=>ray.intersectBox(s,hit)&&hit.distanceToSquared(ray.origin)<d-.01))hidden++;
      }
    }
    return hidden;
  };
}
export function photoAngle(race,intro=0,finish=0){
  const x=race.cars[0].x,preferred=x>0?-1:1;
  const radius=7.55;
  const hidden=visibility(race,intro,finish);
  let best=null,cost=Infinity;
  for(const pitch of [.105,.232,.362,.514]){
    const horizontal=radius*Math.cos(pitch);
    for(const angle of [.51,.29,.741,.15,.976,1.35,2.58]){
      for(const side of [preferred,-preferred]){
        const yaw=side*(Math.PI-angle);
        const across=x+horizontal*Math.sin(yaw);
        // Never open on a camera squeezed between a car and the rail.
        if(Math.abs(across)>8.33)continue;
        const forward=-horizontal*Math.cos(yaw)+.23;
        const elevation=.48+radius*Math.sin(pitch);
        const framing=Math.abs(angle-.51)*.32+(pitch-.105)*.84+(side===preferred?0:.04);
        if(framing>=cost)continue;
        const score=framing+hidden(across,elevation,forward);
        if(score<cost){
          best={photo:true,yaw,pitch,radius};cost=score;
          if(cost===0)return best;
        }
      }
    }
  }
  return best;
}

// A very wide monitor needs a little more vertical room for the front wing.
export function photoLens(aspect){
  return aspect<1.12?30:clamp(Math.round(98/aspect),18,45);
}

// Plan the finish shot from the last second of the actual recording. Test both
// sides of the car before the cut and keep that side through the entire move.
const finishSetups=new WeakMap();
export function finishAngle(race){
  const end=race.time;
  const saved=finishSetups.get(race);
  if(saved?.end===end)return saved;
  const slices=[0,.15,.48,.88].map(delta=>{
    const snap=race.tape.read(Math.max(0,end-delta));
    return {x:snap.cars[0].x,test:visibility(snap,0,0)};
  });
  let best,price=Infinity;
  for(const height of [1.12,1.85,2.67,3.6]){
    for(const angle of [.405,.294,.548,.151,.66]){
      for(const side of [1,-1]){
        const u=side*angle;
        const right=7.41*Math.sin(u),ahead=7.41*Math.cos(u);
        let cost=(height-1.12)*.32+Math.abs(angle-.405)+(side===1?0:.083);
        for(let i=0;i<slices.length;i++){
          const {x,test}=slices[i],across=clamp(x+right,-8.27,8.27);
          cost+=Math.abs(across-x-right)*.38;
          cost+=test(across,height,ahead)*(i===0?1:.18);
        }
        if(cost<price){best={angle:u,height,end};price=cost}
      }
    }
  }
  finishSetups.set(race,best);
  return best;
}
