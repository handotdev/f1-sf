/* Render the same Web Audio graph offline, at the 60 Hz replay rate. */
import {launch} from './browser.mjs';
import {mkdirSync,openSync,writeSync,closeSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await launch();
try{
  const page=await browser.newPage({viewport:{width:640,height:360}});
  await page.goto('http://127.0.0.1:5173/?test',{waitUntil:'domcontentloaded'});
  const mix=await page.evaluate(async()=>{
    const {Race,lights}=await import('/src/race.js');
    const {inTunnel}=await import('/src/course.js');
    const {Sound}=await import('/src/sound.js');
    const {finishMoment,finishDuration}=await import('/src/cameras.js');
    const r=new Race(),sound=new Sound(()=>'/assets/slipstream.mp3');
    const rate=48000,seconds=95;
    const ctx=new OfflineAudioContext(2,rate*seconds,rate);
    sound.create(ctx);sound.on=true;await sound.loadMusic();
    if(sound.loops?.length!==3)throw Error('Score failed to decode');
    sound.volume(true,0);
    sound.update({home:true},0);
    const first=2+lights;
    const events=[{name:'Home',time:0},{name:'Rolling start',time:2},{name:'Go',time:first}];
    for(let i=3;i>=0;i--)sound.tone(i?523:1046,i?.147:.349,.19,0,first-i);
    let prevTunnel=false;
    for(let i=0;i<(seconds-3)*60;i++){
      const t=i/60;
      if(t<2)continue;
      if(t>=first){
        const place=r.position;
        r.tick({boost:true});r.tick({boost:true});
        if(r.position!==place)events.push({name:'P'+r.position,time:t});
      }
      const {v,d,boost}=r.cars[0],tunnel=inTunnel(d);
      if((tunnel>.5)!==prevTunnel){
        prevTunnel=tunnel>.5;
        events.push({name:prevTunnel?'Entrance':'Exit',time:t});
      }
      sound.update({speed:v,boost,playing:true,cars:r.cars,tunnel,impact:r.impact},t);
      if(r.finished){
        events.push({name:'Finish',time:t});
        for(let j=1;j/60<finishDuration;j++){
          const {time,rate}=finishMoment(r.time,j/60);
          const shot=r.tape.read(time),car=shot.cars[0];
          sound.update({speed:car.v,boost:car.boost,playing:true,cars:shot.cars,rate:Math.max(.145,rate)},t+j/60);
        }
        const result=t+finishDuration;
        events.push({name:'Results',time:result});
        sound.volume(false,result);
        if(r.position===1)sound.victory(result);
        break;
      }
    }
    const buffer=await ctx.startRendering();
    const a=buffer.getChannelData(0),b=buffer.getChannelData(1);
    const data=new Int16Array(rate*seconds*2);
    let peak=0;
    const db=x=>Math.round(20*Math.log10(Math.max(.000001,x))*100)/100;
    const windows=[];
    for(let s=0;s<seconds;s++){
      let diff=0,rms=0,top=0;
      for(let k=0;k<rate;k++){
        let i=s*rate+k,l=a[i],r=b[i];
        if(!(isFinite(l)&&isFinite(r)))throw Error('Non-finite audio');
        top=Math.max(Math.abs(l),Math.abs(r),top);
        diff+=(l-r)**2;rms+=.5*(l*l+r*r);
        data[i*2]=Math.round(l*32767);data[i*2+1]=Math.round(r*32767);
      }
      peak=Math.max(peak,top);
      windows.push({sec:s,db:db(Math.sqrt(rms/rate)),peak:db(top),stereo:db(Math.sqrt(diff/rate))});
    }
    window.stereoMix=new Uint8Array(data.buffer);
    return {events,layers:sound.loops.length,peak:db(peak),windows,rate,seconds,bytes:data.byteLength};
  });
  assert.ok(mix.peak<-.2&&mix.peak>-19,'Peak '+mix.peak);
  assert.ok(mix.events.some(e=>e.name==='Finish'));
  assert.ok(mix.windows.at(-1).db<-58);
  assert.ok(mix.windows.slice(6,92).every(e=>e.db>-42&&e.stereo>-58),'Missing signal');
  mkdirSync('review',{recursive:true});mkdirSync('.work',{recursive:true});
  const h=Buffer.alloc(44);
  h.write('RIFF');h.writeUInt32LE(36+mix.bytes,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);
  h.writeUInt16LE(1,20);h.writeUInt16LE(2,22);h.writeUInt32LE(mix.rate,24);
  h.writeUInt32LE(mix.rate*4,28);h.writeUInt16LE(4,32);h.writeUInt16LE(16,34);
  h.write('data',36);h.writeUInt32LE(mix.bytes,40);
  const out=openSync('.work/interactive.wav','w');
  try{
    writeSync(out,h);
    for(let i=0;i<mix.bytes;i+=1048576){
      const encoded=await page.evaluate(i=>{
        let s='',b=window.stereoMix.subarray(i,i+1048576);
        for(let j=0;j<b.length;j+=32768)s+=String.fromCharCode(...b.subarray(j,j+32768));
        return btoa(s);
      },i);
      writeSync(out,Buffer.from(encoded,'base64'));
    }
  }finally{closeSync(out)}
  writeFileSync('review/interactive-audio.json',JSON.stringify(mix,null,2)+'\n');
  console.log('Peak',mix.peak,'dBFS',mix.events);
  console.table(mix.windows.filter((_,i)=>[1,4,5,7,8,10,20,38,53,79,90,94].includes(i)));
}finally{await browser.close()}
