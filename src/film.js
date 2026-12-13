// Editorial timecode is expressed as 30 fps frame numbers. Each shot has its
// own spatial and temporal camera path. There is no dependence on wall time.
import {Matrix4} from 'three';
import {frame,smooth,clamp,lerp,v} from './course.js';
const rad=Math.PI/180;
const arc=(v)=>v*v*(3-2*v);
const begin=[120,210,270,330,390,435,480,540,585,630,690,720,810];
export const shotFor=n=>clamp(begin.findLastIndex(a=>a<=n),0,begin.length-2);
export const cutNames=['Crossing','Ignition','Draft','Embarcadero','Cockpit','Switchback','Undercut','Front wing','Slipstream','Presidio','Breakthrough','Golden hour'];
function choreograph(e,n,id=shotFor(n)){
  const u=(n-begin[id])/(begin[id+1]-begin[id]);
  const t=n/30;
  const a=arc(u);
  const mix=(x,y)=>lerp(x,y,u);
  const ease=(x,y)=>lerp(x,y,a);
  const s=Math.sin(u*Math.PI);
  let d,x=0,speed=85,f,lens=29,night=0,shutter=.0153;
  let shake=Math.sin(t*34)*.0037+Math.sin(t*72)*.003;
  let gaps=[0,-8,-15,-29,-40,-53],lanes=[0,-3.53,3.4,.13,-2.5,4];
  let spark=0,spin=null;
  let eye,target,roll=0,sx=0,sy=0;
  switch(id){
    case 0:{
      d=mix(69,230);x=mix(1.5,.12);f=frame(d);
      const travel=1.-(1.-u)**1.45;
      eye=f.at(lerp(3.3,-3,travel),lerp(30,8.05,travel),lerp(147,31,travel));
      target=f.at(-4.3+5*u,lerp(13.1,.32,travel),mix(-23,-4));
      lens=mix(34,21);roll=mix(-.027,.027);sy=mix(.013,.006);
      gaps=[0,7-12*u,-8,-16,-26,-37];lanes=[x,-2.53,3.18,-.31,-3.35,2.75];
      speed=54;shutter=.0127;
      break;
    }
    case 1:{
      d=mix(157,329);x=mix(-1.1,.38);f=frame(d);
      eye=f.at(x+ease(-1.03,-2.32),mix(.49,.907)+shake,-mix(5.28,6.6));
      target=f.at(x,.472,mix(-1.53,-.64));
      lens=mix(25,20);roll=.025-.047*u;
      gaps=[0,10.8-5.7*u,22.7-7.6*u,34.9,47.4,56];lanes=[x,3.32,-3.57,.5,-3.43,3.6];
      spark=(.14+.56*s+.28*Math.cos(16*u))*smooth(.03,.144,u)*smooth(.99,.84,u);
      shutter=.0133;break;
    }
    case 2:{
      d=mix(396,547);x=1.68-.48*a;f=frame(d);
      eye=f.at(x+ease(5.7,2.22),.712+u*.52+shake,mix(4.2,7.2));
      target=f.at(x,.499,mix(.06,.38));
      lens=mix(25,21);roll=.036-.093*u;sx=.01;
      gaps=[0,mix(2.18,-8.67),-10-7*u,-26,-30,-42];lanes=[x,-1.873,3.11,.61,-2.67,4.2];
      speed=77;spark=.318*s;shutter=.012;break;
    }
    case 3:{
      d=mix(961,1102);x=mix(-1.63,-.3);f=frame(d);
      eye=f.at(x+7.73,1.08+1.22*u+shake,mix(4.87,-4.1));target=f.at(x,1.129+.28*s,.679);
      lens=29.8+2.*s;roll=mix(-.101,.048);
      gaps=[0,-9,7-14*u,22,-24,14];lanes=[x,1.21,-5.68,-1.91,3.5,2.5];
      speed=79;shutter=.011;night=.091;break;
    }
    case 4:{
      d=mix(1433,1559);x=-1.1-1.67*a;f=frame(d);
      eye=f.at(x,1.128+shake,-.367);target=frame(d+11).at(x,.03);
      lens=54.31+2*u;roll=-f.k*3.2+.0026*Math.cos(t*54);
      gaps=[0,9-u*10,-9,25-6*u,19,31];lanes=[x,1.189,-.12,-2.13,3.66,.55];
      shutter=.012;night=.22;break;
    }
    case 5:{
      d=mix(1773,1850);x=.68+2.23*s;f=frame(d);
      const angle=mix(-.81,.86);
      eye=f.at(3.17+Math.cos(angle)*5,mix(31,17),Math.sin(angle)*8-2);
      target=frame(d+2.7).at(1,.1);lens=mix(35,39);
      roll=mix(.2,-.34);
      gaps=[0,-11,-25,6.8,-5.7,12.21];lanes=[x,-1.66,2.14,-1.43,-4.55,3.9];
      speed=54;shutter=.014;night=.31;break;
    }
    case 6:{
      d=mix(2149,2278);x=-.282-1.41*s;f=frame(d);
      eye=f.at(x+mix(-3.35,-1.09),mix(.61,1.23)+shake,-5.7-.38*u);
      target=frame(d+3.43).at(x,.378);lens=31.5+2.9*u;
      roll=.045+f.k*-4.71;
      gaps=[0,mix(5.01,-5.03),31,12.25+u*2,24.44,17.92];lanes=[x,2.63,3.469,-3.1,-.65,3.7];
      speed=69;shutter=.014;night=.416;spark=.31*s+.288*s**6;break;
    }
    case 7:{
      d=mix(2436,2555);x=mix(-2.02,.316);f=frame(d);
      eye=f.at(x-1.319,.443+shake,.093);target=frame(d+9.26).at(x-1.742,.346);
      roll=-.037;lens=48;
      gaps=[0,-9,5.06-5*u,20.01,36.91,32.6];lanes=[x,-3.41,3.09,.091,-3.42,2.572];
      speed=80;night=.43;shutter=.0094;break;
    }
    case 8:{
      d=mix(2862,2977);x=1.48;f=frame(d);
      eye=f.at(x+mix(2.73,3.75),.777+.414*u,mix(-1.207,2.48));
      target=f.at(x,.634,mix(-.247,.059));
      lens=22.37+.86*s;roll=.071;night=.555;
      gaps=[0,-6,2.1-7.64*u,18,-10.21,-20.14];lanes=[x,-4.37,-1.506,.6,3.42,-2.72];
      speed=78;shutter=.0143;break;
    }
    case 9:{
      d=mix(3434,3584);x=mix(-1.27,.35);f=frame(d);
      eye=f.at(x+ease(.54,-2.267),mix(1.752,.479)+shake,-mix(7.31,5.13));
      target=frame(d+mix(8.4,.4)).at(x,.521);
      lens=mix(46.17,31.68);roll=.067*Math.sin(u*4.3);
      gaps=[0,-17,-28,6.7-3.7*u,-11,-35];lanes=[x,1.32,-3.63,3.52,-3.99,.5];
      speed=80;night=.65;spark=clamp(.24+.62*s+.28*Math.sin(t*12),0,1);shutter=.013;break;
    }
    case 10:{
      d=mix(3963,4039);x=-1.79+u*2.21;f=frame(d);
      eye=f.at(x,1.194+shake,-.365);target=frame(d+14).at(x,.124);
      lens=58;roll=-.048;night=.37-.27*u;
      gaps=[0,-11,-16,mix(4.18,-.6),-21,-33];lanes=[x,-3.22,-.314,3.7,3.34,-3.5];
      speed=79;shutter=.0116;break;
    }
    case 11:{
      // Slow-motion finish. The shutter closes as the pack separates.
      const delta=57*(1.-(1.-u)**3)+17*u;
      d=106+delta;x=1.47+.24*a;f=frame(d);
      const radius=mix(7.628,8.793);
      const angle=mix(.18,.635);
      eye=f.at(x+Math.sin(angle)*radius,1.353-.586*u+shake*.47,Math.cos(angle)*radius);
      target=f.at(x,.539,.482);
      lens=22.61-.327*s;roll=mix(-.02,.024);sx=.038+.034*u;sy=.069;
      gaps=[0,-.73-12.1*a,-12.29-12*u,-20.27-7*u,-31.631,-46.351];lanes=[x,-1.82,3.95,.136,-3.55,4.15];
      speed=76;shutter=.0124-.0067*a;spark=.291*s**4;break;
    }
  }
  e.clock=t;e.speed=speed;e.shutter=shutter;e.night=night;e.scrape=spark;
  e.uniforms.uMotion.value=0;
  e.cars.forEach((car,i)=>{
    const h=frame(d+gaps[i]);
    const lane=i?lanes[i]+.112*Math.sin(t*2+i):x;
    car.place(h,lane,speed,h.k*3.5,h.k*3.1,0,spin??d+gaps[i]);
    car.root.position.y+=shake*.41;
  });
  e.lens(eye,target,lens,sx,sy,roll);
}
export function shoot(e,n,render=true){
  const shot=shotFor(n);
  choreograph(e,n,shot);
  let shutter=e.shutter;
  choreograph(e,n-shutter*30,shot);
  const previous=new Matrix4().multiplyMatrices(e.camera.projectionMatrix,e.camera.matrixWorldInverse);
  choreograph(e,n,shot);
  e.previous=previous;
  const focus=[[200,0],[7.5,.0063],[10,.0033],[13,.0031],[18,.0014],[28,.00064],[10,.0023],[4,.0046],[6,.0073],[10,.0034],[18,.0026],[11,.0022]][shot];
  e.post.uniforms.lens.value.set(...focus);
  if(render){
    const out=e.render();
    e.previous=null;
    return out;
  }
  return shot;
}
