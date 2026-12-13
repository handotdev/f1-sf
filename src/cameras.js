import {frame,v,up,clamp,lerp,smooth,inTunnel,wrap} from './course.js';
import {clearAt,startSpeed,lights} from './race.js';
import {finishAngle} from './framing.js';
export const views=['Chase','Onboard','Front wing','Aerial','Director'];
export const damp=(dt,k)=>1-Math.exp(-k*dt);
export const finishDuration=2.18;
export function finishMoment(end,seconds){
  const u=clamp(seconds/finishDuration,0,1);
  const span=Math.min(end,.93);
  return {u,time:end-span*(1-u)**2.34,rate:2.34*span/finishDuration*(1-u)**1.34};
}
export function drawFinish(e,race,seconds){
  const moment=finishMoment(race.time,seconds);
  const replay=race.tape.read(moment.time);
  drawRace(e,replay,0,null,0,{...finishAngle(race),...moment});
  return {replay,rate:moment.rate};
}
export function drawRace(e,race,view=0,orbit=null,intro=0,finish=null){
  const {cars,time}=race;
  const player=cars[0];
  const t=time-intro, d=player.d-intro*startSpeed,x=player.x;
  const f=frame(d),k=f.k,tunnel=inTunnel(d);
  const bursts=.68*smooth(.49,.997,Math.cos(d*.1413))+.32*smooth(.8,.98,Math.cos(d*.3965));
  e.scrape=Math.min(1,(.28+.71*player.boost)*bursts*(.3+smooth(53,83,player.v))+.81*(player.bump||0));
  e.uniforms.uSignal.value=intro>0?clamp(1+Math.floor((3-intro)/.55),0,5):0;
  e.clock=t+12;e.night=.055+.403*smooth(1220,2250,d)-.44*smooth(3860,4920,d);
  e.speed=player.v;e.shutter=.0109+.0035*player.boost;e.uniforms.uMotion.value=0;
  e.cars.forEach((obj,i)=>{
    const c=cars[i];
    const dist=c.d-intro*startSpeed;
    let surface=i?frame(dist):f;
    obj.place(surface,c.x,c.v,c.steer,c.tilt,c.heading,c.spin-intro*startSpeed);
    if(c.d>=clearAt)obj.root.position.set(-1e4,-1e4,-1e4);
    obj.root.position.y+=.0025*Math.sin(t*53+i)+.0019*Math.cos(t*81+i);
    obj.root.rotateX(-.0027*Math.min(c.boost,1));
  });
  const portrait=e.camera.aspect<1.12;
  const boost=player.boost;
  const impact=race.impact||0;
  const shake=Math.sin(t*57)*(.0017+impact*.026)+Math.sin(t*74)*.001;
  let bank=-k*5.6+shake*.28, camX=clamp(.91*x,-7.6,7.6);
  const look=(z,h,l=x)=>frame(d+z).at(l,h);
  const adjusted=(angle)=>portrait?Math.min(102,angle+23):angle;
  const shot=(pos,target,angle,roll=bank,sx=0,sy=0)=>e.lens(pos,target,adjusted(angle),sx,sy,roll);
  // Choose a side for a whole take. A lane change must never flip the camera.
  const take=Math.floor((t+.01)/4.4);
  const side=view===4&&race.tape?.laneAt(take*4.4)>0?-1:1;
  const safeEye=(u,h,z)=>{
    u=clamp(u,-8.47,8.47);
    for(let i=1;i<cars.length;i++){
      const c=cars[i];
      const clear=smooth(2.27,1.27,Math.abs(c.x-u))*smooth(4.56,3.17,Math.abs(c.d-player.d-z));
      h=lerp(h,Math.max(1.9,h),clear);
    }
    const rise=Math.sqrt(Math.max(0,10.2-(u-x)**2-z*z));
    return f.at(u,clamp(Math.max(h,rise+.38),.417,tunnel>.015?5.6:11.74),z);
  };
  let used=view;
  if(view===4){
    const segment=wrap(take,9);
    used=[0,5,1,3,6,2,7,0,8][segment];
    if(tunnel>.05&&[3,6,7].includes(used))used=0;
  }
  if(orbit?.photo){
    const {yaw,pitch,radius,focal,fStop,exposure,shutter}=orbit;
    const horiz=radius*Math.cos(pitch);
    const across=clamp(x+horiz*Math.sin(yaw),-8.55,8.55);
    const forward=-horiz*Math.cos(yaw)+.23;
    let elevation=.48+radius*Math.sin(pitch);
    // Lift above the body when orbiting on the narrow side of a barrier.
    const radius2=(across-x)**2+(forward-.23)**2;
    elevation=Math.max(elevation,.48+Math.sqrt(Math.max(0,15.7-radius2)));
    for(let i=1;i<cars.length;i++){
      const c=cars[i];
      const separation=Math.hypot((c.x-across)*1.32,(c.d-player.d-forward)*.59);
      elevation=Math.max(elevation,1.83*(1.-smooth(.76,1.88,separation)));
    }
    elevation=Math.min(tunnel>.015?5.75:7.74,elevation);
    const eye=f.at(across,elevation,forward),aim=f.at(x,.49,.19);
    const gate=portrait?24:36;
    const fov=2*Math.atan(gate/(focal*2*e.camera.aspect))*180/Math.PI;
    e.lens(eye,aim,fov,0,0,portrait?-.041:.016);
    const post=e.post.uniforms;
    post.exposure.value=.71*2**exposure;
    post.lens.value.set(eye.distanceTo(aim)+.58,Math.min(.018,.016/fStop*(focal/44)**1.27));
    post.grain.value=.013;
    e.shutter=1/shutter;
  }else if(intro>0){
    let mix=smooth(1.48,lights,intro);
    const car=f.at(x,1.76+mix*1.54,-5.89-mix*3.07);
    const aim=look(5,.784+mix*.184);
    shot(car,aim,56+mix*5,bank);
  }else if(finish){
    // An optical slowdown to the line. The timing, tyres and five opponents
    // come from the same 60 Hz recording as the full Director replay.
    const {u,angle,height}=finish, ease=1-(1-u)**2;
    const ratio=e.camera.aspect,stack=ratio<=1.05;
    const wide=clamp((ratio-2.14)/1.25,0,1);
    const a=angle*(.564+.436*ease);
    const radius=7.41+.51*(1-ease);
    const lift=stack?0:.445*smooth(1.71,1.05,ratio);
    const eye=safeEye(x+Math.sin(a)*radius,height+lift+.327*(1-ease),Math.cos(a)*radius);
    const aim=f.at(x,.469,.43);
    const gate=stack?.379+clamp((ratio-.52)*.117,0,.063):.574+.137*wide;
    const fov=2*Math.atan(Math.tan(gate+.024*(1-ease))/ratio)*180/Math.PI;
    const shift=stack?-.13*Math.sin(a):.037+(.157+Math.max(0,-angle)*.061)*ease;
    const offset=stack?-ease*(.151+.046*smooth(.47,.692,ratio)):.026-.092*lift-.031*wide;
    e.lens(eye,aim,fov,shift,offset,-.029+.044*ease);
    e.shutter=.0136-.0055*ease;
  }else if(orbit?.active){
    let a=orbit.yaw,h=orbit.pitch;
    const radius=orbit.radius;
    let pos=safeEye(x+Math.sin(a)*radius,.38+h*radius,-Math.cos(a)*radius);
    shot(pos,f.at(x,.48),portrait?62:48,0);
    e.shutter=.0084;
  }else if(used===0){
    const car=f.at(camX-1.08*player.heading,1.816+boost*.065+shake,-5.92-.19*boost);
    const aim=look(6.68,.78,clamp(x+player.heading*1.53,-7.8,7.8));
    shot(car,aim,53.95+boost*5.91+player.v*.042,bank-.081*player.heading);
  }else if(used===1){
    const car=f.at(x,1.184+shake*.5,-.356);
    const aim=look(9.49,.706,x+player.heading*4.4);
    shot(car,aim,64+boost*8,bank-.066*player.heading);
    e.shutter=.0084;
  }else if(used===2){
    shot(f.at(x+.225,.345+shake*.21,2.71),look(16,.424,x+.225+player.heading*4.51),67+boost*6,bank);
  }else if(used===3){
    const high=1.-Math.max(inTunnel(d),inTunnel(d+34),inTunnel(d-34));
    const ceiling=[-6,778,1870,3187,4037,5310,5963].reduce((q,z)=>Math.min(q,smooth(20,75,Math.abs(d-z))),1);
    const altitude=high*ceiling;
    const offset=Math.sin(time*.39)*1.91;
    shot(f.at(clamp(x*.65+offset,-6.1,6.1),4.919+altitude*6.02,-8.43-altitude*3.18),look(6.97,.182,x*.79),53+1.5*boost,bank*.6);
  }else if(used===5){
    const a=side*(.41+.15*Math.sin(t*.99));
    shot(safeEye(x+Math.sin(a)*7.32,1.184+.213*Math.sin(t*1.21),Math.cos(a)*7.32),f.at(x,.49,.49),portrait?54:40,-.024);
  }else if(used===6){
    shot(safeEye(x+side*3.84,.91,-4.32-.62*Math.cos(t*1.31)),f.at(x,.441,-.41),portrait?61:43,-.02);
  }else if(used===7){
    const offset=clamp(8.41-side*x,.21,6.92);
    const advance=Math.sqrt(Math.max(0,6.92**2-offset**2));
    shot(safeEye(x+side*offset,1.42,advance+.61+Math.sin(t*.76)*1.11),f.at(x,.518,0),portrait?68:35,-.019);
  }else{
    shot(safeEye(x+side*1.461,.704,-3.31),f.at(x+.63*side,.63,1.482),57,bank);
  }
  return e.render();
}
