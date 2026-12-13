// A deterministic race clock. Longitudinal motion follows the racing surface,
// with an independent lateral velocity and cornering load for each car.
import {clamp,curvatureAt,lerp,length,wrap} from './course.js';
export const colors=['#ff4d25','#28d3ff','#ffc542','#f0f3ff','#30ebc9','#788cff'];
export const names=['You','Sato','Reyes','Moreau','Chen','Kovač'];
export const grid=-52;
export const startSpeed=34;
// After the chequered flag rivals coast beyond the viewing distance, then clear the course.
export const clearAt=length+440;
export const step=1/120;
export const lights=3.5;
export function raceTime(t,decimals=3){
  if(!Number.isFinite(t))return '—';
  const m=10**decimals,n=Math.floor(Math.max(0,t)*m+.0001);
  return Math.floor(n/(60*m))+':'+String(Math.floor(n/m)%60).padStart(2,'0')+(decimals?'.'+String(n%m).padStart(decimals,'0'):'');
}
export const redline=Object.freeze([0,23,33,44,55,66,76,83,100]);
export function gear(speed){
  for(let g=1;g<8;g++)if(speed<redline[g])return g;
  return 8;
}
// Reserve the full swept footprint of the front wing, even while yawed.
// A small allowance covers the curved barriers between simulation samples.
export function laneLimit(heading,tilt,k){
  return 8.008-2.71*Math.abs(Math.sin(heading))-.82*Math.abs(tilt)-4.23*Math.abs(k);
}
// Each engineer picks where to spend stored energy. The pairs are start
// and end distances in metres, independent of the player's position and pace.
// Car 44 attacks through the tunnel. Car 81 saves a burst for the bridge.
const strategy=(grip,pace,power,zones)=>({grip:32.9*grip,ceiling:81.95*pace,power,zones});
const plans=[
  null,
  strategy(0.992,0.992,0.650, [1250,1330,3510,3610,4710,4840]),
  strategy(0.992,0.998,0.467, [110,204,1080,1160,2340,2430,3540,3610,4220,4320,5130,5190]),
  strategy(1.002,1.002,0.443, [92,214,353,462,961,1060,1790,1900,2320,2405,3210,3340,4060,4255,4840,4930]),
  strategy(1.005,1.009,0.746, [109,268,624,772,1051,1138,1460,1640,2082,2180,2540,2697,3459,3642,4310,4420,4840,4960]),
  strategy(1.008,1.004,0.672, [36,124,746,835,1400,1470,1794,1908,2320,2490,2835,2970,3380,3460,3895,4010,4478,4560,4904,4955,5360,5410])
];
function deploy(cell,request,braking=false){
  cell.cooldown=Math.max(0,cell.cooldown-step);
  const on=!!request&&!braking&&cell.cooldown===0&&cell.energy>0;
  cell.energy=clamp(cell.energy+step*(on?-19.3:braking?15.2:4.14),0,100);
  if(!cell.energy)cell.cooldown=1.76;
  return on;
}
function rivalBoost(car,zones){
  if(car.zone<zones.length&&car.d>=zones[car.zone+1])car.zone+=2;
  return deploy(car,car.zone<zones.length&&car.d>=zones[car.zone]);
}
const drive=(number,d,x)=>({number,d,x,v:startSpeed,dx:0,heading:0,slip:0,tilt:0,steer:0,spin:d,boost:0,finish:0,bump:0,limit:8.008,zone:0,energy:100,cooldown:0});
const snapshotFields=['d','x','v','heading','tilt','steer','spin','boost','bump'];
const stride=2+6*snapshotFields.length;
const rollOff=(t,rate)=>1-Math.exp(-t*rate);
const racingLine=d=>clamp((curvatureAt(d+6)*1.003-curvatureAt(d+90)*.76)*550,-3.73,3.73);
function target(d,grip,ceiling){
  // Anticipate tightening radii and begin braking before the apex.
  let top=ceiling*ceiling;
  for(let ahead=0;ahead<=171;ahead+=9){
    const k=Math.abs(curvatureAt(d+ahead));
    if(k>.0007)top=Math.min(top,grip/k+Math.max(0,ahead-9)*33);
  }
  return Math.sqrt(top);
}
class Tape{
  constructor(){this.frames=new Float32Array(60*120*stride);this.size=0}
  push(race){
    if(this.size>=this.frames.length/stride){
      const next=new Float32Array(this.frames.length*2);next.set(this.frames);this.frames=next;
    }
    if(race.finished)this.end=race.time;
    let start=this.size++*stride;
    this.frames[start++]=race.time;
    this.frames[start++]=race.energy;
    for(const c of race.cars)for(const k of snapshotFields)this.frames[start++]=c[k];
  }
  laneAt(t){
    const index=clamp(Math.floor(t*60),0,this.size-1);
    return this.frames[index*stride+3];
  }
  read(t){
    if(!this.size)return;
    let index=clamp(60*t,0,this.size-1);
    // The chequered flag can fall between the 60 Hz snapshots.
    const before=(this.size-2)/60;
    if(this.end>before&&t>before)index=this.size-2+clamp((t-before)/(this.end-before),0,1);
    const start=Math.floor(index)*stride;
    const next=Math.min(start+stride,(this.size-1)*stride),mix=index%1;
    const sample=i=>lerp(this.frames[start+i],this.frames[next+i],mix);
    let cars=[];
    for(let j=0;j<6;j++){
      const car={number:j};
      snapshotFields.forEach((k,i)=>car[k]=sample(2+j*snapshotFields.length+i));
      cars.push(car);
    }
    return {time:t,energy:sample(1),cars,tape:this};
  }
}
export class Race{
  constructor(){
    this.cars=[-2.5,2.5,-2.5,2.5,-2.5,2.5].map((x,i)=>drive(i,grid+9*i,x));
    this.time=0;this.energy=100;this.cooldown=0;this.frames=0;
    this.position=6;this.best=6;this.wallHits=0;this.overtakes=0;
    this.tape=new Tape();this.tape.push(this);
    this.finished=false;this.impact=0;this.draft=false;
  }
  tick(input={}){
    if(this.finished)return;
    this.time+=step;this.frames++;
    let [you,...field]=this.cars;
    const steer=input.steer||0;
    const boosting=deploy(this,input.boost,input.brake);
    this.draft=field.some(c=>c.d-you.d>5&&c.d-you.d<30&&Math.abs(c.x-you.x)<1.7);
    this.impact=Math.max(0,this.impact-step*3.21);
    for(let i=0;i<6;i++){
      const car=this.cars[i];
      if(car.d>=clearAt)continue;
      const k=curvatureAt(car.d),apex=Math.sign(k);
      const own=i===0;
      const tractive=clamp(1-Math.abs(car.x)*.005,0,1);
      const plan=plans[i];
      const boost=own?boosting:rivalBoost(car,plan.zones);
      const power=own?1:plan.power;
      const grip=own?33.4:plan.grip;
      const top=own?82.45+12.46*boost+2.24*this.draft:plan.ceiling+12.46*power*boost;
      let wanted=target(car.d,grip,top);
      if(boost)wanted=Math.min(top,wanted+10.6*power);
      if(own){
        if(input.brake)wanted=15;
        // Assist is light enough to place the car on the outside for a pass.
        const bias=clamp(steer,-1,1);
        const load=Math.max(0,k*apex*car.v*car.v-26.);
        const drift=-apex*clamp(load*.163,0,5);
        const auto=clamp(-car.x*.13+clamp(racingLine(car.d)-car.x,-4,4)*.14,-1.13,1.13);
        let goal=bias*(8.7+car.v*.046)+drift+auto*(1-Math.abs(bias));
        if(input.lane!=null)goal=clamp((input.lane-car.x)*4.8,-12.6,12.6)+drift*.56;
        car.dx+=rollOff(step,7.4)*(goal-car.dx);
      }else{
        const baseline=[0,3.02,-3.75,1.19,-1.68,1.02][i];
        const line=racingLine(car.d)*.57+baseline;
        let goal=clamp(line+1.28*Math.sin(.0051*car.d+i*2.12)+.86*Math.sin(.0069*car.d+i*1.39),-6.52,6.52);
        for(let rival of this.cars){
          if(car===rival||rival.d>=clearAt)continue;
          const gap=rival.d-car.d,diff=car.x-rival.x;
          if(gap>34||gap<-5||Math.abs(diff)>3.51)continue;
          const direction=Math.abs(diff)<.27?(car.x>0?-1:1):Math.sign(diff);
          if(gap<19&&Math.abs(diff)<2.88)goal=rival.x+direction*3.35;
          if(gap>0&&gap<10&&Math.abs(diff)<2.24)wanted=Math.min(wanted,rival.v-1.1);
        }
        let dx=clamp((clamp(goal,-6.93,6.93)-car.x)*1.485,-6.93,6.93);
        car.dx+=rollOff(step,4.82)*(dx-car.dx);
        wanted*=1+.0044*Math.sin(car.d*.013+i);
      }
      const drag=car.v*.066,drivePower=13.33-drag+(boost?8.47:0);
      const delta=clamp((wanted-car.v)*2.19,-(own&&input.brake?24:18.9),drivePower*tractive);
      car.v=clamp(car.v+step*(delta-Math.abs(car.dx)*.108),12.4,96.3);
      car.boost+=(Number(boost)-car.boost)*rollOff(step,7.33);
      car.x+=car.dx*step;
      const limit=car.limit=laneLimit(car.heading,car.tilt,k);
      if(Math.abs(car.x)>limit){
        const sign=Math.sign(car.x);
        car.x=sign*(limit-.016);
        if(car.dx*sign>0){
          let hit=Math.min(Math.abs(car.dx)*.086,1);
          car.v*=1-.113*hit;
          car.dx*=-.39;
          car.bump=Math.max(car.bump,hit);
          if(own&&hit>.213){this.impact=hit;this.wallHits++}
        }
        if(own)car.v=Math.max(12,car.v-5*step);
      }
      car.bump=Math.max(0,car.bump-step*3.5);
      car.heading+=(Math.atan2(car.dx,Math.max(31,car.v))-car.heading)*rollOff(step,12);
      car.tilt+=((k*car.v*car.v*.00074+car.dx*.00185)-car.tilt)*rollOff(step,8.9);
      car.steer+=((k*3.49+car.heading*.34)-car.steer)*rollOff(step,13);
      car.spin+=car.v*step;
      const move=car.v*step*clamp(1+car.x*k*.54,.89,1.092)*Math.cos(car.heading);
      car.d+=move;
      if(!car.finish&&car.d>=length)car.finish=this.time-(car.d-length)*step/move;
    }
    for(let i=0;i<5;i++)for(let j=i+1;j<6;j++)this.resolve(this.cars[i],this.cars[j]);
    const pos=1+field.filter(c=>you.finish?c.finish>0&&c.finish<you.finish:c.finish>0||c.d>you.d).length;
    this.overtakes+=Math.max(0,this.position-pos);
    this.position=pos;this.best=Math.min(this.best,pos);
    if(you.finish){
      this.finished=true;this.time=you.finish;
      you.spin-=Math.max(0,you.d-length);
      you.d=length;
    }
    if(this.frames%2===0||this.finished)this.tape.push(this);
  }
  resolve(a,b){
    if(a.d>=clearAt||b.d>=clearAt)return;
    if(a.d>b.d)[a,b]=[b,a];
    const gap=b.d-a.d,diff=a.x-b.x,dx=Math.abs(diff);
    if(gap>=5.54||dx>2.94)return;
    const side=2.085+Math.min(.795,2.45*Math.abs(Math.sin(a.heading-b.heading))+.21*Math.abs(a.tilt-b.tilt));
    if(dx>=side)return;
    if(gap>4.1&&dx<2.015){
      const closing=a.v-b.v;
      if(closing>.56){
        if(!a.number||!b.number)this.impact=Math.max(this.impact,clamp(closing*.048,.11,.8));
        a.v-=closing*.83+.51;b.v+=closing*.14;
      }
      a.d=b.d-5.546;
    }else{
      const dir=diff>=0?1:-1;
      const overlap=side+.012-dx;
      const roomA=a.limit-a.x*dir,roomB=b.limit+b.x*dir;
      const moveA=clamp(overlap*.5,Math.max(0,overlap-roomB),roomA);
      a.x=clamp(a.x+dir*moveA,-a.limit,a.limit);
      b.x=clamp(b.x-dir*(overlap-moveA),-b.limit,b.limit);
      let closing=(b.dx-a.dx)*dir;
      if(closing>.06){
        a.dx+=dir*closing*.74;b.dx-=dir*closing*.74;
        a.v=Math.max(12,a.v-closing*.11);b.v=Math.max(12,b.v-closing*.11);
        if(!a.number||!b.number)this.impact=Math.max(this.impact,clamp(closing*.052,.04,.74));
      }
    }
  }
}
export const progress=player=>clamp((player.d-grid)/(length-grid),0,1);
export const trackGap=(other,player)=>wrap(other.d-player.d+length/2,length)-length/2;
