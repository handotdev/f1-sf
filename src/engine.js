import * as T from 'three';
import {Sparks,Transit} from './effects.js';
import {City} from './world.js';
import {Formula,loadCar} from './vehicle.js';
import {frame,v,seeded,inTunnel,sectors,clamp,up} from './course.js';
import * as S from './shaders.js';
const palette=[0xff2907,0x1cc7f8,0xffb91b,0xe2eaf3,0x38dcb5,0x5265ff];
// The standalone edition carries the exact same payloads in inert data blocks.
const urls=new Map();
export function asset(name){
  if(urls.has(name))return urls.get(name);
  const source=document.getElementById('apex:'+name);
  if(!source)return new URL('assets/'+name,location.href).href;
  const data=atob(source.textContent);
  const bytes=new Uint8Array(data.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=data.charCodeAt(i);
  const url=URL.createObjectURL(new Blob([bytes],{type:source.type}));
  urls.set(name,url);
  source.remove();
  return url;
}
const uniform=value=>({value});
function noiseMap(){
  const size=512,bytes=new Uint8Array(size*size*4);
  const random=seeded(245);
  for(let i=0;i<bytes.length;i++)bytes[i]=random()*255;
  let t=new T.DataTexture(bytes,size,size);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipMapLinearFilter;
  t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}
export class Engine{
  async init(canvas,movie=false){
    this.master=movie;
    this.renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:movie});
    const renderer=this.renderer;
    renderer.info.autoReset=false;
    const loader=new T.TextureLoader();
    const [model,sky,ridge]=await Promise.all([
      loadCar(asset('apx07.bin'),asset('field.json')),
      loader.loadAsync(asset('pacific.png')),loader.loadAsync(asset('marin.png'))
    ]);
    this.camera=new T.PerspectiveCamera(38,1,.077,4050);
    this.mirror=new T.PerspectiveCamera();
    const scene=this.scene=new T.Scene();
    this.uniforms={
      uSky:uniform(sky),uRidge:uniform(ridge),uNoise:uniform(noiseMap()),uSun:uniform(v(-.198,.066,.978).normalize()),
      uShutter:uniform(1/80),uSignal:uniform(0),uNight:uniform(0),uTime:uniform(0),uTunnel:uniform(0),uMeters:uniform(0),uMotion:uniform(0),
      uCars:uniform(palette.map(()=>v())),uDirs:uniform(palette.map(()=>v())),
      uMirror:uniform(new T.Matrix4()),uReflection:uniform(null),uReflect:uniform(1)
    };
    const backdrop=new T.Mesh(new T.SphereGeometry(16,36,20),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,uniforms:this.uniforms,vertexShader:S.skyVert,fragmentShader:S.skyFrag
    }));
    backdrop.frustumCulled=false;backdrop.renderOrder=10;scene.add(backdrop);
    if(document.fonts)await document.fonts.load('900 48px Inter');
    this.city=new City(scene,this.uniforms);
    this.sparks=new Sparks(scene);this.transit=new Transit(scene);this.scrape=0;
    this.cars=palette.map((color,i)=>new Formula(model,scene,this.uniforms,color,i));
    const half=renderer.extensions.has('EXT_color_buffer_float');
    const target=(depthBuffer=false)=>new T.WebGLRenderTarget(1,1,{type:half?T.HalfFloatType:T.UnsignedByteType,depthBuffer});
    this.hdr=target(true);
    this.hdr.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
    this.reflection=target(true);
    this.bloomX=target();this.bloomY=target();
    this.hdr.samples=Math.min(movie?4:2,renderer.capabilities.maxSamples);
    this.uniforms.uReflection.value=this.reflection.texture;
    this.screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2));this.quad.frustumCulled=false;
    this.bloom=new T.ShaderMaterial({
      vertexShader:S.screenVert,fragmentShader:S.bloomFrag,
      uniforms:{tex:uniform(null),axis:uniform(new T.Vector2()),pre:uniform(1)}
    });
    this.post=new T.ShaderMaterial({
      vertexShader:S.screenVert,fragmentShader:S.postFrag,defines:movie?{BLUR_TAPS:23,CINEMA:1}:{BLUR_TAPS:9},
      uniforms:{
        tex:uniform(this.hdr.texture),glow:uniform(this.bloomY.texture),depthMap:uniform(this.hdr.depthTexture),
        near:uniform(this.camera.near),far:uniform(this.camera.far),amount:uniform(1),flow:uniform(new T.Vector4()),
        lens:uniform(new T.Vector2(50,0)),transform:uniform(new T.Matrix4()),reproject:uniform(0),px:uniform(new T.Vector2()),grain:uniform(.023),exposure:uniform(.71)
      }
    });
    this.still=false;
    this.stillPost=new T.ShaderMaterial({
      vertexShader:S.screenVert,fragmentShader:S.postFrag,
      uniforms:this.post.uniforms,defines:{BLUR_TAPS:27,CINEMA:1}
    });
    this.size(innerWidth,innerHeight,1);
    this.speed=80;this.shutter=.016;this.night=0;this.clock=0;
    return this;
  }
  size(w,h,scale=1,samples=this.hdr.samples){
    w=Math.max(w,1);h=Math.max(h,1);
    const count=Math.min(samples,this.renderer.capabilities.maxSamples);
    if(count!==this.hdr.samples){
      this.hdr.dispose();this.hdr.samples=count;
    }
    this.w=w;this.h=h;this.scale=scale;
    const W=Math.max(2,Math.round(w*scale)),H=Math.max(2,Math.round(h*scale));
    this.renderer.setSize(W,H,false);
    this.camera.aspect=w/h;
    this.hdr.setSize(W,H);
    const ref=(this.master||this.still)?.62:.42;
    this.reflection.setSize(Math.ceil(W*ref),Math.ceil(H*ref));
    const bloom=this.master?5:4;
    this.bloomX.setSize(Math.ceil(W/bloom),Math.ceil(H/bloom));
    this.bloomY.setSize(this.bloomX.width,this.bloomX.height);
    this.post.uniforms.px.value.set(1/W,1/H);
  }
  lens(pos,aim,fov,offsetX=0,offsetY=0,roll=0){
    const cam=this.camera;
    cam.position.copy(pos);
    cam.fov=fov;cam.up.copy(up);cam.lookAt(aim);
    cam.rotateZ(roll);
    cam.setViewOffset(this.w,this.h,-offsetX*this.w,-offsetY*this.h,this.w,this.h);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
  }
  formation(d,lane,speed,t,travel){
    this.speed=speed;
    // The lead stays inside the title crop. Behind it the tow compresses,
    // then opens again. Wheel phase includes each car's own change of gap.
    const gap=[0,-18,-27,-45,-59,-79],line=[lane,-3.8,3.7,-.64,3.35,-2.36];
    this.cars.forEach((car,i)=>{
      const pulse=(3.4+i*.56)*Math.sin(t*(.513-i*.049))+1.22*Math.sin(t*(.62+i*.039));
      const advance=i>=3?pulse*.47:i?pulse:0;
      const cross=i?(.49+Math.abs(Math.cos(i*1.2)))*Math.sin(t*(.34+i*.063)):.106*Math.sin(t*.429);
      const place=frame(d+gap[i]+advance);
      const yaw=(i?.017:.004)*Math.sin(t*(.648+i*.119));
      car.place(place,line[i]+cross,speed,yaw*.39,yaw*.13,yaw,travel+advance);
      car.root.position.y+=.0034*Math.sin(t*(7+i*.67))+.00161*Math.sin(t*14.539);
    });
  }
  hero(t=0,shot=0,mx=0,my=0){
    const aspect=this.w/this.h,mobile=aspect<=1.05;
    const tablet=clamp((aspect-.52)/.48,0,1);
    const ultra=clamp((aspect-2.14)/1.34,0,1);
    const compact=clamp((561-this.h)/125,0,1);
    const glide=Math.sin(t*.115)*12;
    const d=[180,sectors[2].view,sectors[3].view][shot]+glide;
    this.clock=t;this.uniforms.uSignal.value=0;this.uniforms.uMotion.value=t*18.1;this.scrape=0;
    this.night=[0,.32,.66][shot];
    const lane=shot===0?1.97:0;
    this.formation(d,lane,shot===0?76:61,t,this.uniforms.uMotion.value+glide);
    const f=this.cars[0].f;
    const a=[mobile?-.196:-.351,-.67,-.439][shot]+.017*Math.sin(.22*t)+mx*.031;
    const dist=[6.98,8.2,7.7][shot]+.094*Math.sin(.31*t);
    let height=[1.107,1.04,1.39][shot]+.038*Math.sin(t*.29)+my*.06;
    let fov=2*Math.atan(Math.tan(.554+ultra*.123)/this.camera.aspect)*180/Math.PI;
    let y=.422;
    if(mobile){fov=2*Math.atan(Math.tan((shot===1?.415:.362)+tablet*.032+compact*.038)/this.camera.aspect)*180/Math.PI;height+=.13;y=.49}
    this.lens(f.at(lane-Math.sin(a)*dist,height,Math.cos(a)*dist),f.at(lane,y,.56),
      fov,mobile?-.042+tablet*.039:shot===1?.184:.154,mobile?-.118-tablet*.061-compact*.053:.103-ultra*.046,-.018);
    this.shutter=.016;
    return this.render();
  }
  reflectionPass(f){
    let {camera:cam,mirror,scene,renderer,city,uniforms:u}=this;
    const normal=f.h;
    const reflectPoint=p=>p.clone().addScaledVector(normal,-2*normal.dot(p.clone().sub(f.p)));
    const aim=cam.getWorldDirection(v()).add(cam.position);
    mirror.copy(cam);
    mirror.position.copy(reflectPoint(cam.position));
    mirror.up.set(0,1,0).applyQuaternion(cam.quaternion).reflect(normal).negate();
    mirror.lookAt(reflectPoint(aim));
    // Inverting up mirrors the optical centre. Match vertical lens shift.
    mirror.projectionMatrix.elements[9]*=-1;
    mirror.updateMatrixWorld();
    u.uMirror.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    // The road reflection is a smaller, intentionally rough image. Preserve
    // full geometry for the offline film and photo mode.
    const fast=!this.master&&!this.still;
    if(fast){
      for(const c of this.cars)c.choose(mirror,false,true);
      for(const batch of city.grandstands){
        batch.userData.direct=batch.geometry;
        batch.geometry=batch.userData.low;
      }
    }
    city.road.visible=false;city.water.visible=false;
    renderer.setRenderTarget(this.reflection);
    renderer.render(scene,mirror);
    city.road.visible=true;city.water.visible=!city.enclosed;
    if(fast){
      for(const c of this.cars)c.choose(cam);
      for(const batch of city.grandstands)batch.geometry=batch.userData.direct;
    }
  }
  render(){
    const {uniforms:u,bloom,city,cars,camera,scene,renderer}=this;
    const post=this.still?this.stillPost:this.post;
    renderer.info.reset();
    const f=cars[0].f;
    city.update(camera.position,f.d,this.master||this.still);
    this.sparks.update(cars[0],this.clock,this.speed,this.scrape);
    this.transit.update(this.clock,camera.position,city.enclosed);
    u.uTunnel.value=inTunnel(f.d);u.uNight.value=this.night;
    u.uTime.value=this.clock;u.uMeters.value=f.d+u.uMotion.value;u.uShutter.value=this.shutter;
    cars.forEach((c,i)=>{
      c.choose(camera,this.master||this.still);
      u.uCars.value[i].copy(c.root.position);
      u.uDirs.value[i].copy(c.dir);
    });
    if(u.uReflect.value>.5)this.reflectionPass(f);
    renderer.setRenderTarget(this.hdr);renderer.render(scene,camera);
    const p=post.uniforms;
    p.reproject.value=Number(!!this.previous);
    if(this.previous)p.transform.value.copy(this.previous).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    const vel=cars[0].dir.clone().multiplyScalar(this.speed*this.shutter);
    p.flow.value.set(vel.x,vel.y,vel.z,0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    const bu=bloom.uniforms;
    this.quad.material=bloom;
    bu.tex.value=this.hdr.texture;
    bu.pre.value=1;bu.axis.value.set(1.28/this.bloomX.width,0);
    renderer.setRenderTarget(this.bloomX);renderer.render(this.quad,this.screen);
    bu.tex.value=this.bloomX.texture;
    bu.pre.value=0;bu.axis.value.set(0,1.28/this.bloomX.height);
    renderer.setRenderTarget(this.bloomY);renderer.render(this.quad,this.screen);
    this.quad.material=post;
    renderer.setRenderTarget(null);renderer.render(this.quad,this.screen);
    const info=renderer.info.render;
    return [info.triangles,info.calls];
  }
}
