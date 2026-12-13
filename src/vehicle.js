import * as T from 'three';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import * as S from './shaders.js';
import {v} from './course.js';

const finish={
  Rosso:[0xff310c,.19,.29,0,.94,1], Flare:[0xff6229,.24,.29,0,.8,.74],Oxblood:[0x98210b,.25,.38,0,.68,.69],
  Carbon:[0x22252c,.42,.46,0,.23], Graphite:[0x171a20,.29,.57,0,.37], Occlusion:[0x07080a,.62,.05],
  Titanium:[0x9498a0,.32,.86],Machined:[0xdfe4ef,.18,.84], Magnesium:[0xab8453,.28,.84],
  Slick:[0x24252a,.61,.035], Sidewall:[0x191a20,.5,.055], Graining:[0x18191c,.64,.04],
  Ice:[0xfffdf9,.31,.17,.029,.46], Ink:[0xddd9cf,.58,.02,.025], Soft:[0xff3311,.42,.11,.036],
  'Rain LEDs':[0xff2204,.24,.23,1.0], Beacon:[0xffec0b,.23,.13,.041,.49],
  Iridium:[0xfa9120,.113,.78,0,1],Midnight:[0x112342,.21,.55,0,.9]
};
export async function loadCar(url,fieldUrl){
  const [bytes,numbers]=await Promise.all([fetch(url).then(r=>r.arrayBuffer()),fetch(fieldUrl).then(r=>r.json()),MeshoptDecoder.ready]);
  let data=new Uint8Array(bytes);
  let offset=data.indexOf(10)+1;
  const info=JSON.parse(new TextDecoder().decode(data.subarray(0,offset-1)));
  const palette=info.materials.map(name=>{
    const [col,rough,metal,em=0,coat=0,tint=0]=finish[name]||finish.Carbon;
    return [...new T.Color(col).toArray(),rough,metal,em,coat,tint];
  });
  const result=[[],[],[]];
  for(const part of info.parts){
    const {count,ni,origin,lod,name,vlen,ilen}=part;
    const verts=new Uint8Array(count*12), view=new DataView(verts.buffer);
    MeshoptDecoder.decodeVertexBuffer(verts,count,12,data.subarray(offset,offset+vlen));
    offset+=vlen;
    const ix=new Uint32Array(ni);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ix.buffer),ni,4,data.subarray(offset,offset+ilen));
    offset+=ilen;
    const geom=new T.BufferGeometry(),p=new Float32Array(count*3),n=new Int8Array(count*3);
    const material=new Float32Array(count*9), digits=new Uint8Array(count);
    for(let i=0;i<count;i++){
      let base=i*12;
      for(let j=0;j<3;j++){
        p[3*i+j]=view.getInt16(base+2*j,true)*.0001;
        n[3*i+j]=view.getInt8(base+6+j);
      }
      material.set(palette[verts[base+9]],i*9);
      material[i*9+8]=verts[base+10]/255;
      digits[i]=verts[base+11];
    }
    geom.setAttribute('position',new T.BufferAttribute(p,3));
    geom.setAttribute('normal',new T.BufferAttribute(n,3,true));
    const buffer=new T.InterleavedBuffer(material,9);
    geom.setAttribute('occlusion',new T.InterleavedBufferAttribute(buffer,1,8));
    geom.setAttribute('lacquer',new T.InterleavedBufferAttribute(buffer,4,0));
    geom.setAttribute('properties',new T.InterleavedBufferAttribute(buffer,4,4));
    geom.setIndex(new T.BufferAttribute(count<65536?new Uint16Array(ix):ix,1));
    geom.computeBoundingSphere();
    let plain=geom;
    if(name==='Body'){
      const faces=[];
      for(let j=0;j<ix.length;j+=3){
        if(!digits[ix[j]]&&!digits[ix[j+1]]&&!digits[ix[j+2]])faces.push(ix[j],ix[j+1],ix[j+2]);
      }
      plain=new T.BufferGeometry();
      for(const key of Object.keys(geom.attributes))plain.setAttribute(key,geom.getAttribute(key));
      plain.setIndex(faces);
      plain.boundingSphere=geom.boundingSphere;
    }
    result[lod].push({geom,plain,origin,name});
  }
  result.numbers=numbers;
  return result;
}
export class Formula{
  constructor(model,scene,uniforms,paint,team){
    this.root=new T.Group();
    this.uniforms={...uniforms,uPaint:{value:new T.Color(paint)},uSpeed:{value:0},uRoll:{value:0},uSteer:{value:0}};
    this.lods=model.map(parts=>{
      const group=new T.Group();
      for(const {geom,plain,origin,name} of parts){
        let uWheel=name==='Body'?0:origin[2]<0?1:2;
        const mat=new T.ShaderMaterial({
          vertexShader:S.carVert,fragmentShader:S.carFrag,side:T.DoubleSide,
          uniforms:{...this.uniforms,uWheel:{value:uWheel}}
        });
        const mesh=new T.Mesh(team?plain:geom,mat);
        mesh.position.fromArray(origin);
        mesh.name=name;group.add(mesh);
      }
      this.root.add(group);
      return group;
    });
    if(team){
      const number=['07','12','23','36','44','81'][team];
      const [p,ix]=model.numbers[number];
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(p.map(n=>n*.0001),3));
      geom.setIndex(ix);
      const mesh=this.decals=new T.Mesh(geom,new T.MeshBasicMaterial({color:0xfdf8ea,side:T.DoubleSide}));
      mesh.name='Car number '+number;
      this.root.add(mesh);
    }
    scene.add(this.root);
  }
  place(f,x,speed,steer=0,tilt=0,turn=0,roll=f.d){
    this.root.position.copy(f.at(x,.009));
    this.root.quaternion.copy(f.q);
    this.root.rotateY(-turn);
    this.root.rotateZ(tilt);
    this.uniforms.uRoll.value=(-roll/.362)%(Math.PI*2);
    this.uniforms.uSteer.value=steer;
    this.uniforms.uSpeed.value=speed;
    this.dir=v(0,0,-1).applyQuaternion(this.root.quaternion);
    this.f=f;this.x=x;this.spin=roll;
  }
  choose(camera,master=false,mirror=false){
    let d=this.root.position.distanceTo(camera.position);
    this.root.visible=d<300;
    if(this.decals)this.decals.visible=!mirror&&d<65;
    const lod=mirror?(d<17?1:2):d<(master?45:12)?0:d<(master?97:36)?1:2;
    this.lods.forEach((o,i)=>o.visible=i===lod);
  }
}
