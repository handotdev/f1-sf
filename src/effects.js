import * as T from 'three';
import {v,seeded,frame,smooth} from './course.js';

// Scrapes are authored in seconds in the contact frame of the floor. Each
// incandescent particle has a ballistic arc, a first rebound and a cooling tail.
export class Sparks{
  constructor(scene){
    const random=seeded(816252);
    this.n=211;
    const geo=new T.InstancedBufferGeometry();
    const proto=new T.PlaneGeometry(1,1);
    geo.index=proto.index;
    geo.setAttribute('position',proto.attributes.position);
    const seeds=[];
    for(let i=0;i<this.n;i++)seeds.push(random(),random(),random(),random());
    geo.setAttribute('seeds',new T.InstancedBufferAttribute(new Float32Array(seeds),4));
    geo.instanceCount=this.n;
    const uniforms=this.uniforms={
      clock:{value:0},density:{value:0},velocity:{value:0}
    };
    const mat=new T.ShaderMaterial({
      uniforms,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,
      depthWrite:false,
      vertexShader:`attribute vec4 seeds;
        uniform float clock,density,velocity;
        varying vec2 co; varying float intensity,heat;
        void main(){
          float t=fract(seeds.x+clock*(1.45+seeds.z*1.21));
          float life=.25+.32*seeds.w;
          float s=t*life;
          float vy=1.28+seeds.y*5.24;
          float h=.042+vy*s-9.81*s*s;
          if(h<.0)h=abs(h)*.24;
          float z=1.71+s*(velocity*(.18+.35*seeds.z)+2.);
          float side=seeds.w>.52?1.:-1.;
          float x=(.095+seeds.z*.29+s*(.31+seeds.x*3.49))*side;
          vec3 p=vec3(x,h,z);
          vec3 trail=vec3(side*(.16+seeds.x*.8),vy-19.62*s,velocity*.43);
          vec4 point=modelViewMatrix*vec4(p,1.);
          vec4 next=modelViewMatrix*vec4(p+trail*(.0036+.0108*seeds.y),1.);
          vec2 tangent=normalize(next.xy*point.z-point.xy*next.z+vec2(.00001));
          co=position.xy*2.;
          float width=.0027+.0037*seeds.z;
          vec4 q=mix(point,next,.5+position.x);
          q.xy+=vec2(-tangent.y,tangent.x)*width*co.y;
          gl_Position=projectionMatrix*q;
          intensity=step(seeds.x*.32+seeds.w*.68,density)*(1.-t)*.81;
          heat=1.-t*t;
        }`,
      fragmentShader:`varying vec2 co;varying float intensity,heat;
        void main(){
          float a=intensity*(1.-abs(co.y))*(1.-co.x*.72);
          gl_FragColor=vec4(vec3(5.1,1.48*heat,.22*heat),a);
        }`
    });
    this.mesh=new T.Mesh(geo,mat);
    this.mesh.name='Titanium sparks';this.mesh.frustumCulled=false;this.mesh.renderOrder=21;
    scene.add(this.mesh);
  }
  update(car,t,speed,amount){
    this.mesh.visible=amount>.014&&speed>10;
    if(!this.mesh.visible)return;
    this.mesh.position.copy(car.root.position);this.mesh.quaternion.copy(car.root.quaternion);
    this.uniforms.clock.value=t;this.uniforms.density.value=amount;this.uniforms.velocity.value=speed;
  }
}
// Aviation lights, approach drones and suspended tram runs in the middle distance.
export class Transit{
  constructor(scene){
    const random=seeded(372);
    this.units=[];
    const shell=new T.Color(0x232b39),glass=new T.Color(0x5a6c78);
    const glow=new T.Color(2.5,1.53,.7),cold=new T.Color(.28,1.06,2.4);
    const tail=new T.Color(3,.124,.05);
    const geom=new T.BoxGeometry(),material=new T.MeshBasicMaterial();
    // Pack the glazing, running lights and vehicle body into one call.
    const assemble=(name,parts)=>{
      const mesh=new T.InstancedMesh(geom,material,parts.length);
      const transform=new T.Matrix4();
      parts.forEach(([x,y,z,w,h,d,color,yaw=0],i)=>{
        transform.makeRotationY(yaw).scale(v(w,h,d)).setPosition(x,y,z);
        mesh.setMatrixAt(i,transform);mesh.setColorAt(i,color);
      });
      mesh.name=name;mesh.computeBoundingSphere();scene.add(mesh);return mesh;
    };
    const shuttlecraft=[
      [0,0,0,4.96,.62,1.71,shell],[1.24,.087,0,3.17,.48,1.49,shell],
      [.14,.434,0,2.68,.31,1.33,glass],[.36,-.31,0,3.7,.15,1.43,cold],
      [-1.4,.21,0,1.14,.48,1.26,shell]
    ];
    for(const s of [-1,1]){
      shuttlecraft.push([-.24,.02,s*1.65,1.32,.115,2.34,shell,-s*.24],
        [-.51,.051,s*2.754,.88,.192,.29,glow],[-1.98,.252,s*.826,.64,.74,.08,shell],
        [-2.09,.072,s*.826,.35,.21,.33,tail],[-4.517,.072,s*.826,4.41,.036,.04,tail]);
    }
    for(let i=0;i<9;i++){
      const g=assemble('Sky traffic '+i,shuttlecraft);
      this.units.push({g,seed:random(),d:random(),i});
    }
    const train=[];
    for(let j=-1;j<=1;j++){
      const z=j*9.49;
      train.push([0,0,z,3.44,2.34,9.28,shell],[0,.19,z,3.49,.4,8.795,cold],
        [0,-.86,z,3.52,.115,9,glow],[0,1.18,z,3.24,.112,8.94,glass]);
      for(let k=-3;k<=3;k++)train.push([0,.19,z+k*1.14,3.5,.42,.107,shell]);
    }
    train.push([0,0,14.16,3.23,.944,.1,tail],[0,0,-14.16,3.23,.944,.1,glow]);
    this.shuttle=assemble('Pacific transit',train);
  }
  update(t,p,enclosed=false){
    for(const {g,seed,d,i} of this.units){
      if(enclosed){g.visible=false;continue}
      let x=295+Math.sin(seed*9+t*.039)*406;
      let y=71+d*65+Math.sin(seed*13+t*.34)*3;
      let z=[545,482,-683,-712,681,-359,70,343,568][i]+Math.cos(seed*12+t*.08)*42;
      g.position.set(x,y,z);
      g.rotation.y=Math.cos(seed*9+t*.039)<0?Math.PI:0;
      g.visible=g.position.distanceToSquared(p)<850**2;
    }
    const d=1627+Math.sin(t*.41)*167;
    const f=frame(d);
    this.shuttle.position.copy(f.at(16,18.93+3.3*Math.cos(Math.PI*2*(d-1430)/520)));
    this.shuttle.quaternion.copy(f.q);this.shuttle.visible=!enclosed&&p.distanceToSquared(this.shuttle.position)<440**2;
  }
}
