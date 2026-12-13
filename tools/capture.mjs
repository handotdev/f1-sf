/* Offline 4K shutter sampling. The WebGL render is captured without any DOM overlay. */
import {launch} from './browser.mjs';
import {createServer} from 'vite';
import {existsSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const server=await createServer({server:{host:'127.0.0.1',port:5178,strictPort:true,hmr:false,watch:null},logLevel:'error'});
await server.listen();
const folder=resolve(process.env.OUT||'.work/frames');
mkdirSync(folder,{recursive:true});
const first=+(process.argv[2]||120),end=+(process.argv[3]||900);
const width=Number(process.env.WIDTH||3840),height=Math.round(width*1608/3840);
const samples=Number(process.env.SAMPLES||9);
const browser=await launch();
try{
  const p=await browser.newPage({viewport:{width,height}});
  let failure;
  p.on('console',m=>{if(m.type()==='error')failure=m.text()});
  p.on('pageerror',e=>failure=e.message);
  await p.goto('http://127.0.0.1:5178/?movie');
  await p.waitForFunction(()=>!!window.lab);
  await p.evaluate(async({width,height,samples})=>{
    const {shoot}=await import('/src/film.js');
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false});
    const src=document.getElementById('track');
    const icon=document.querySelector('#brand').cloneNode(true);
    const logo=new Image();
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="2610" height="480" viewBox="0 0 174 32" color="#fafafa">'+icon.innerHTML+'</svg>';
    logo.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    await logo.decode();
    await document.fonts.load('650 55px Inter');
    const clamp=n=>Math.min(1,Math.max(0,n));
    const ease=t=>1-(1-clamp(t))**3;
    const titles=n=>{
      let t=(n-810)/30;
      const end=1-clamp((t-2.59)/.36);
      ctx.save();ctx.scale(width/3840,height/1608);
      ctx.fillStyle='#030509';ctx.fillRect(0,0,3840,1608);
      const glow=ctx.createRadialGradient(1880,771,0,1880,771,1476);
      glow.addColorStop(0,'#1b212b');glow.addColorStop(1,'#030509');
      ctx.globalAlpha=end*.74;ctx.fillStyle=glow;ctx.fillRect(0,0,3840,1608);
      for(let i=0;i<3;i++){
        let k=clamp((t-i*.042+.082)/.423);
        let x=-1240+k*6180;
        ctx.save();ctx.transform(1,0,-.45,1,0,0);
        ctx.fillStyle=i===0?'#ff461d':i===1?'#e4320d':'#8d1b0c';
        ctx.globalAlpha=(1-k*.5)*end;
        ctx.fillRect(x,0,347-i*48,1608);ctx.restore();
      }
      const k=ease((t-.055)/.64),w=1542+(1-k)*143+t*6.3;
      ctx.save();ctx.globalAlpha=k*end;ctx.beginPath();
      ctx.rect(0,0,1054+k*1732,1608);ctx.clip();
      ctx.drawImage(logo,1920-w*.5+(k-1)*162,748-w/174*16,w,w*32/174);
      ctx.restore();
      ctx.globalAlpha=ease((t-.396)/.62)*end;
      ctx.font='650 47px Inter';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='#eceff3';
      ctx.letterSpacing=(14+3*t)+'px';
      ctx.fillText('SAN FRANCISCO   /   2086',1920,1036+24*(1-k));
      ctx.restore();
    };
    window.getFrame=n=>{
      if(n<810){
        for(let i=0;i<samples;i++){
          const q=(i+.5)/samples-.5;
          shoot(apex,n+.43*q);
          ctx.globalAlpha=1/(i+1);
          ctx.drawImage(src,0,0);
        }
        ctx.globalAlpha=1;
        if(n>803){
          ctx.fillStyle='rgba(4,6,10,'+((n-803)/7)**2+')';
          ctx.fillRect(0,0,width,height);
        }
      }else{titles(n)}
      return canvas.toDataURL('image/png').split(',')[1];
    };
  },{width,height,samples});
  console.log('Rendering',width,height,first,end,'samples',samples);
  let start=Date.now(),count=0;
  for(let i=first;i<end;i++){
    let path=resolve(folder,String(i).padStart(4,'0')+'.png');
    if(existsSync(path)&&process.env.REPLACE!=='1')continue;
    let data=await p.evaluate(i=>getFrame(i),i);
    if(failure)throw new Error(failure);
    let buf=Buffer.from(data,'base64');
    if(buf.length<2100||buf.readUInt32BE(16)!==width||buf.readUInt32BE(20)!==height)throw Error('Invalid buffer at '+i);
    writeFileSync(path+'.partial',buf);renameSync(path+'.partial',path);
    count++;
    if(i%10===0||count===1||i+1===end)console.log(i,Math.round((Date.now()-start)/count)+'ms/frame',buf.length);
  }
}finally{await browser.close();await server.close()}
