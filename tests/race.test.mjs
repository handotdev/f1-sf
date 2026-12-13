import test from 'node:test';
import assert from 'node:assert/strict';
import {Race,step,progress,raceTime,gear,clearAt} from '../src/race.js';
import {frame,length,curvatureAt,sector,sectors,inTunnel,seeded} from '../src/course.js';

const near=(a,b,d=.0005)=>assert.ok(Math.abs(a-b)<=d,a+' != '+b);
function finish(input=()=>({}),check=()=>{}){
  const r=new Race();
  while(!r.finished){
    r.tick(input(r));
    check(r);
    assert.ok(r.time<520);
  }
  return r;
}
test('the road loops smoothly across the start line with an orthonormal basis',()=>{
  assert.equal(Math.round(length),5969);
  for(let d=-70;d<length+30;d+=1.53){
    const a=frame(d),b=frame(d+length);
    near(a.p.distanceTo(b.p),0,.00001);
    for(const axis of [a.f,a.h,a.r])near(axis.length(),1,.000001);
    near(a.f.dot(a.r),0);near(a.h.dot(a.f),0);near(a.h.dot(a.r),0);
    near(a.p.distanceTo(frame(d+1).p),1,.001);
    assert.ok(Math.abs(curvatureAt(d))<.05);
  }
  for(const [i,q] of sectors.entries())assert.equal(sector(q.from+.001),i);
  near(inTunnel(3550),1);near(inTunnel(90),0);
});
test('steering is responsive, braking decelerates and simultaneous brake inhibits boost',()=>{
  const a=new Race(),b=new Race();
  for(let j=0;j<36;j++){a.tick({steer:-1});b.tick({steer:1})}
  assert.ok(a.cars[0].x+3<b.cars[0].x);
  const start=b.cars[0].v;
  for(let j=0;j<60;j++)b.tick({brake:true,boost:true});
  assert.ok(b.cars[0].v<start-9);
  near(b.energy,100);
});
test('boost depletes, locks, recharges and releases in real time',()=>{
  const race=new Race();
  for(let j=0;j<622;j++)race.tick({boost:true});
  assert.ok(race.cooldown>1.74);
  near(race.energy,0);
  for(let j=0;j<235;j++)race.tick({});
  assert.equal(race.cooldown,0);
  assert.ok(race.energy>8);
  const before=race.energy;
  race.tick({boost:true});assert.ok(race.energy<before);
});
test('a full racing line is deterministic, winnable and faster than coasting',()=>{
  const pattern=r=>({boost:r.time%16<4});
  const a=finish(),b=finish(pattern),c=finish(pattern);
  assert.ok(a.position>1);
  assert.equal(b.position,1);
  assert.ok(b.overtakes>=5);
  assert.ok(b.time+1<a.time);
  assert.equal(b.time,c.time);
  assert.deepEqual(b.cars,c.cars);
  assert.equal(progress(a.cars[0]),1);
  assert.equal(progress(new Race().cars[0]),0);
  const before=structuredClone(b.cars);b.tick({brake:true});assert.deepEqual(before,b.cars);
});
test('interpolated replay includes the exact finish for odd and even clock ticks',()=>{
  for(const input of [()=>({}),()=>({boost:true}),r=>({boost:r.time%8<1})]){
    const race=finish(input,r=>{
      if(r.frames%30===0&&!r.finished){
        const last=r.tape.read(r.time);
        near(last.energy,r.energy);
        for(let i=0;i<6;i++)near(last.cars[i].d,r.cars[i].d);
      }
    });
    near(race.tape.read(0).cars[0].d,-52);
    near(race.tape.read(race.time).cars[0].d,length);
    near(race.tape.read(race.time+.1).cars[0].d,length);
    assert.ok(race.tape.read(race.time-step).cars[0].d<length);
  }
});
test('even with an abnormally slow lap, rivals finish once and coast out of view',()=>{
  const race=finish(()=>({brake:true}));
  assert.ok(race.time>240);
  assert.equal(race.position,6);
  assert.ok(race.cars.slice(1).every(c=>c.finish<100&&c.d>=clearAt&&c.d<clearAt+1));
  assert.ok(race.tape.size>60*240);
  near(race.tape.read(race.time).cars[0].d,length);
});
test('contact and rapid inputs stay inside the guardrails with finite telemetry',()=>{
  const random=seeded(2086);
  let input={};
  const race=finish(r=>{
    if(r.frames%59===0)input={steer:Math.round(random()*2)-1,brake:random()<.05,boost:random()>.28};
    return input;
  },r=>{
    assert.ok(r.energy>=0&&r.energy<=100);
    for(const c of r.cars){
      assert.ok(Math.abs(c.x)<=8.14);
      assert.ok(c.v>0&&c.v<100);
      assert.ok(Number.isFinite(c.d+c.steer+c.tilt+c.heading));
    }
  });
  assert.ok(race.wallHits>0);
});
test('timing and gear labels at their boundaries',()=>{
  assert.equal(raceTime(Infinity),'—');assert.equal(raceTime(59.9999),'0:59.999');
  assert.equal(raceTime(60),'1:00.000');assert.equal(raceTime(86.456,0),'1:26');
  assert.deepEqual([0,22.99,23,44,55,78,95].map(gear),[1,1,2,4,5,7,8]);
});

test('the outer front wing stays inside the cleared track under sustained steering',()=>{
  for(let dir of [-1,1]){
    const r=new Race();
    for(let i=0;i<120*38;i++){
      r.tick({steer:dir,boost:true,brake:i%744<54});
      const c=r.cars[0];
      const extent=Math.abs(c.x)+1.053+2.71*Math.abs(Math.sin(c.heading));
      assert.ok(extent<9.12,'Outer extent '+extent+' m at '+r.time+' s');
    }
    assert.ok(r.wallHits>0);
  }
});

test('rivals use their own battery and compete through the tunnel and closing straight',()=>{
  const spent=[0,0,0,0,0,0],low=[100,100,100,100,100,100],previous=low.slice();
  let lastPass=0,near=0,sideBySide=0,tunnel=0;
  const r=finish(()=>({boost:true}),current=>{
    const [car,...field]=current.cars;
    const gap=field.map(c=>Math.abs(c.d-car.d));
    if(Math.min(...gap)<20)near++;
    if(Math.min(...gap)<5)sideBySide++;
    if(inTunnel(car.d)>.85&&Math.min(...gap)<17)tunnel++;
    if(current.position>1)lastPass=current.time;
    for(const c of field){
      const i=c.number;
      assert.ok(c.energy>=0&&c.energy<=100&&c.cooldown>=0);
      if(c.energy<previous[i])spent[i]+=step;
      low[i]=Math.min(low[i],c.energy);previous[i]=c.energy;
    }
  });
  for(let i=1;i<=5;i++){
    assert.ok(spent[i]>1&&spent[i]<20);
    assert.ok(low[i]<96);
  }
  assert.ok(lastPass>72&&r.time-lastPass>.5,'an early runaway victory');
  assert.ok(near/r.frames>.87&&sideBySide/r.frames>.16);
  assert.ok(tunnel*step>5);
  assert.ok(r.position===1&&r.overtakes>=5);
});
test('boost timing can change the result by multiple places',()=>{
  const strategies=[r=>r.time%11<2,r=>r.time%8<1,r=>r.time<10,()=>false];
  const results=strategies.map(request=>finish(r=>({boost:request(r)})));
  assert.ok(results[0].position<results[1].position&&results[1].position<results[3].position);
  assert.ok(results[2].position>results[0].position);
  assert.ok(results.every((r,i)=>i===0||r.time>results[i-1].time));
});
