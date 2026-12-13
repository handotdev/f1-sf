import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Vector2,Vector3} from 'three';
import {Race} from '../src/race.js';
import {drawRace,views,drawFinish,finishMoment,finishDuration} from '../src/cameras.js';
import {frame,inTunnel} from '../src/course.js';
import {shoot,cutNames} from '../src/film.js';

const unit=y=>({value:y});
function rig(){
  const cars=Array.from({length:6},()=>({
    root:new Group(),
    place(f,x,speed,steer,tilt,turn,spin){
      this.f=f;this.x=x;this.speed=speed;this.steer=steer;this.tilt=tilt;this.turn=turn;this.spin=spin;
      this.root.position.copy(f.at(x,.009));this.root.quaternion.copy(f.q);
    }
  }));
  return {camera:new PerspectiveCamera(37,1.77,.077,4050),cars,
    uniforms:{uMotion:unit(0),uSignal:unit(0)},post:{uniforms:{lens:unit(new Vector2()),exposure:unit(1),grain:unit(.02)}},
    lens(eye,target,fov,sx,sy,roll){
      this.eye=eye;this.target=target;this.fov=fov;
      this.camera.position.copy(eye);this.camera.lookAt(target);
      this.camera.fov=fov;this.camera.rotateZ(roll);this.camera.updateMatrixWorld();this.camera.updateProjectionMatrix();
    },
    render(){return this.eye}
  };
}
function finite(e){
  for(const q of [e.eye,e.target,e.cars[0].root.position])assert.ok(Number.isFinite(q.x+q.y+q.z));
  assert.ok(e.fov>9&&e.fov<149);
  assert.ok(e.eye.distanceTo(e.target)>.18);
}
test('all 12 film takes and their shutter samples have finite cameras, avoid body overlap and clear the guardrails',()=>{
  const e=rig(),shots=new Set();
  for(let n=120;n<810;n++){
    const shot=shoot(e,n,false);
    shots.add(shot);
    finite(e);
    assert.ok(e.previous.elements.every(Number.isFinite),'Invalid projection at '+n);
    for(let j=0;j<e.cars.length;j++){
      const a=e.cars[j];
      assert.ok(Math.abs(a.x)<8.16);
      for(let k=j+1;k<e.cars.length;k++){
        const b=e.cars[k];
        const contact=Math.abs(a.x-b.x)<2.25&&Math.abs(a.f.d-b.f.d)<5.77;
        assert.ok(!contact,'Overlapping cars at frame '+n+', '+j+' and '+k);
      }
    }
  }
  assert.equal(shots.size,cutNames.length);
});
test('replay and live Director cameras choose the same stable side, including steering through the centre',()=>{
  const race=new Race(),live=rig(),replay=rig();
  const forward=new Vector3(0,0,1);
  let prior=-1;
  while(!race.finished){
    race.tick({boost:race.time%16<3,lane:Math.sin(race.time*.972)*5.5});
    if(race.frames%6!==0||race.finished)continue;
    const t=race.time;
    drawRace(live,race,4);drawRace(replay,race.tape.read(t),4);
    finite(live);finite(replay);
    assert.ok(live.eye.distanceTo(replay.eye)<.025,'Director changed sides at '+t);
    const take=Math.floor((t+.01)/4.4);
    const dir=live.eye.clone().sub(live.target).normalize();
    if(prior===take&&inTunnel(race.cars[0].d)===0){
      assert.ok(forward.dot(dir)>.71,'Unmotivated jump at '+t);
    }
    if(inTunnel(race.cars[0].d)>0)prior=-1;
    else prior=take;
    forward.copy(dir);
  }
});
test('all 5 gameplay cameras, drag orbit and photo mode stay above the surface and under the tunnel',()=>{
  const e=rig(),race=new Race();
  const check=()=>{
    finite(e);
    const player=race.cars[0],f=frame(player.d),z=e.eye.clone().sub(f.p).dot(f.f);
    const surface=frame(player.d+z);
    const h=e.eye.clone().sub(surface.p).dot(surface.h);
    assert.ok(h>.11,'Below road at '+race.time);
    if(inTunnel(player.d+z)>.79)assert.ok(h<7.24,'Above ceiling at '+race.time);
  };
  while(!race.finished){
    race.tick({boost:true});
    if(race.frames%12!==0)continue;
    e.camera.aspect=race.frames%24===0?390/844:1440/900;
    for(let i=0;i<views.length;i++){drawRace(e,race,i);check()}
    const orbit={active:true,yaw:race.time*2.41,radius:7.3,pitch:.513+.49*Math.sin(race.time)};
    drawRace(e,race,0,orbit);check();
    drawRace(e,race,0,{...orbit,photo:true,focal:43,fStop:2.8,exposure:0,shutter:80});check();
  }
});

import {photoAngle,photoLens} from '../src/framing.js';
test('a rival beside the lens makes the opening photo move to its clear side',()=>{
  const r=new Race();
  while(r.time<3.9)r.tick({boost:true});
  while(r.time<18.9)r.tick();
  assert.ok(r.cars[0].x<0&&r.cars[3].x>0);
  assert.ok(photoAngle(r).yaw<0);
  assert.equal(photoLens(390/844),30);
  assert.equal(photoLens(1440/900),45);
  assert.ok(photoLens(32/9)<30);
});
test('initial photo framing is stable between the live race and its replay',()=>{
  const e=rig(),r=new Race();
  let moves=0;
  while(!r.finished){
    r.tick({boost:true});
    if(r.frames%39||r.finished)continue;
    const lens=photoAngle(r);
    const other=photoAngle(r.tape.read(r.time));
    if(Math.abs(lens.yaw-other.yaw)>.04)moves++;
    const x=r.cars[0].x;
    assert.ok(Math.abs(x+Math.cos(lens.pitch)*lens.radius*Math.sin(lens.yaw))<=8.33);
    drawRace(e,r,0,{...lens,focal:45,fStop:2.8,exposure:0,shutter:80});
    finite(e);
  }
  assert.ok(moves<3,'unmotivated camera changes '+moves);
});

test('the finish camera slows to the recorded finish time without changing the result',()=>{
  for(const input of [()=>({boost:true}),r=>({boost:r.time%11<2}),
    r=>({steer:r.cars[0].d>=5880?1:0}),r=>({steer:r.cars[0].d>=5880?-1:0})]){
    const race=new Race(),e=rig();
    while(!race.finished)race.tick(input(race));
    const original=structuredClone(race.cars);
    for(const a of [390/844,1,1440/900,32/9]){
      e.camera.aspect=a;
      let speed=1.1,stamp=-1;
      for(let i=0;i<=65;i++){
        const tick=finishDuration*i/65;
        const {replay,rate}=drawFinish(e,race,tick);
        finite(e);
        assert.ok(rate<=speed&&replay.time>=stamp&&replay.time<=race.time);
        assert.ok(e.eye.y>29.5&&e.eye.y<34.2&&Math.abs(e.eye.x)<8.5);
        speed=rate;stamp=replay.time;
      }
      assert.equal(stamp,race.time);assert.equal(speed,0);
      assert.ok(e.cars[0].f.p.distanceTo(frame(0).p)<.001);
    }
    assert.deepEqual(race.cars,original);
  }
  assert.equal(finishMoment(44,100).time,44);
});

import {Engine} from '../src/engine.js';
test('the idle sequence keeps six independent cars clear as their spacing changes',()=>{
  const e=rig();
  let minGap=Infinity,maxGap=0;
  for(let i=0;i<10000;i++){
    const t=i*.197;
    Engine.prototype.formation.call(e,180,1.97,76,t,t*18.1);
    for(let j=0;j<6;j++){
      const a=e.cars[j];
      assert.ok(Math.abs(a.x)<7);
      for(let k=j+1;k<6;k++){
        const b=e.cars[k],gap=Math.abs(a.f.d-b.f.d);
        assert.ok(Math.abs(a.x-b.x)>2.25||gap>5.88,'Cars too close at '+t);
        if(j===0&&k===1){minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap)}
      }
    }
  }
  assert.ok(minGap>10&&maxGap-minGap>7);
});
