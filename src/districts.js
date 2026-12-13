import * as T from 'three';
import {length,up,frame,v,seeded,node,nearCourse} from './course.js';
import {shared} from './shaders.js';

const sky=0xc4ebff,cyan=0x4ed5ff,amber=0xffa44e,red=0xff3415,navy=0x142238,ink=0x1c2938;
const align=(forward,normal=up)=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
  normal.clone().cross(forward).normalize(),normal,forward
));
function graphics(){
  const tex=document.createElement('canvas');
  const w=2048,h=2048;tex.width=w;tex.height=h;
  const ctx=tex.getContext('2d');
  const type=(string,x,y,font,color='#fff',align='center',max=980)=>{
    ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(string,x,y,max);
  };
  function bars(x,y,size,count,col){
    ctx.save();ctx.translate(x,y);ctx.transform(1,0,-.42,1,0,0);
    for(let i=0;i<count;i++){
      ctx.fillStyle=col;ctx.fillRect(i*size*.56,0,size*.37,size);
    }
    ctx.restore();
  }
  const flag=(x,y,n,sz)=>{
    ctx.fillStyle='white';
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)if((i+j)%2===0)ctx.fillRect(x+i*sz,y+j*sz,sz,sz);
  };
  const labels=['SAN FRANCISCO','EMBARCADERO','FINANCIAL DISTRICT','PRESIDIO TUNNEL','MARIN HEADLANDS','GOLDEN GATE','APEX','2086',
    '100','50','APEX','SAN FRANCISCO','APEX','PACIFIC','07','SF'];
  for(let i=0;i<16;i++){
    ctx.save();ctx.translate((i%2)*1024,Math.floor(i/2)*256);
    ctx.beginPath();ctx.rect(0,0,1024,256);ctx.clip();
    ctx.fillStyle=['#0b111e','#1c2737','#081326','#ff3e13','#122634','#0c1021','#fa3d17','#121525',
      '#e6ebed','#e6ebed','#111522','#101520','#101520','#142139','#fc4114','#173755'][i];
    ctx.fillRect(0,0,1024,256);
    if(i<6){
      if(i===0){
        flag(30,49,6,26);flag(838,49,6,26);
      }else{
        bars(75,74,102,3,i===3?'#fff':'#ff4916');
        bars(853,74,102,3,i===3?'#fff':'#ff4916');
      }
      type(labels[i],512,111,'italic 900 109px Inter','#fcfdff','center',580);
      type(i===0?'G R A N D    P R I X     /     2 0 8 6':'A P E X    /    S E C T O R    0 '+i,512,194,'600 33px Inter','#e6f2ff');
      ctx.fillStyle='#fff3';ctx.fillRect(0,8,1024,3);ctx.fillRect(0,244,1024,3);
    }else if(i===8||i===9){
      type(labels[i],512,128,'900 254px Inter','#0b1526','center',870);
    }else if(i===11||i===12){
      type(i===11?'S A N   F R A N C I S C O':'P O R T    O F',512,132,'800 200px Inter','#ffeeb5','center',960);
    }else if(i===13){
      type('PACIFIC',512,112,'italic 920 187px Inter','#d7f7ff');
      type('T R A N S I T   /   S A N   F R A N C I S C O',512,212,'700 34px Inter','#66e0ff');
    }else if(i===14||i===15){
      type(labels[i],512,130,'italic 900 268px Inter','#ffffff','center',932);
    }else{
      bars(88,57,138,3,i===10?'#ff4916':'#ffffff');
      type(labels[i],613,130,'italic 900 226px Inter','#fff','center',646);
    }
    ctx.restore();
  }
  const map=new T.CanvasTexture(tex);
  map.anisotropy=8;
  return map;
}
class Screens{
  constructor(city){
    this.city=city;this.map=graphics();this.signs=[];
  }
  add(id,p,q,w,h,g=1){
    const m=new T.Matrix4().compose(p,q,v(w,h,1));
    this.signs.push({m,id,g});
  }
  finish(){
    const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
      uniforms:{...this.city.material.uniforms,sheet:{value:this.map}},side:T.DoubleSide,
      vertexShader:`attribute vec2 style;varying vec2 st;varying float gain;varying vec3 P;
      void main(){P=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      vec2 tile=vec2(mod(style.x,2.),7.-floor(style.x/2.));
      st=(tile+mix(vec2(.006),vec2(.994),uv))/vec2(2.,8.);
      gain=style.y;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
      fragmentShader:shared+`varying vec2 st;varying vec3 P;varying float gain;uniform sampler2D sheet;
      void main(){vec3 albedo=pow(texture2D(sheet,st).rgb,vec3(2.2));
        vec3 c=albedo*(gain+.06*sin(st.y*5600.));
        gl_FragColor=vec4(air(c,P),1.);}`
    }),this.signs.length);
    const data=[];
    this.signs.forEach(({m,id,g},i)=>{mesh.setMatrixAt(i,m);data.push(id,g)});
    mesh.geometry.setAttribute('style',new T.InstancedBufferAttribute(new Float32Array(data),2));
    mesh.name='Circuit signage';this.city.scene.add(mesh);
    this.mesh=mesh;
  }
}
function circuits(city,screens){
  const rotation=new T.Quaternion().setFromAxisAngle(up,Math.PI);
  function arch(d,id){
    const f=frame(d);
    const set=(x,y,z,w,h,l,c,t=0,g=1)=>city.add(f.at(x,y,z),w,h,l,c,t,f.q,g);
    const H=id===0?8.3:7.5;
    set(0,H,0,22.6,2.98,1.44,ink);
    set(0,H+1.51,0,23,.148,1.71,0x526979);
    set(0,H-1.43,0,23,.114,1.81,ink);
    set(0,H-1.6,0,20,.071,.633,id===3?red:sky,1,3.2);
    screens.add(id,f.at(0,H,-.757),f.q,16.62,2.7,1.42);
    screens.add(10,f.at(0,H,.757),f.q.clone().multiply(rotation),10.1,2.57,1.54);
    for(const s of [-1,1]){
      set(s*10.49,H*.5,0,.85,H,1.22,0x3d4857);
      set(s*10.49,H*.5,-.67,.17,H,.1,id===0?red:cyan,1,4);
      for(let j=0;j<3;j++){
        const p=s*(8.83+j*.72);
        city.bar(f.at(p-.29,H-.85,-.84),f.at(p+.29,H+.85,-.84),.21,red,1,2.21,true);
      }
      city.bar(f.at(s*10.21,4.17,0),f.at(s*8.2,H-1.,0),.354,0x526273,0,1,true);
      if(id===0)for(let j=0;j<5;j++){
        set(s*10.38,1.84+.69*j,-.76,.46,.368,.16,red,1,2.9);
      }
    }
    if(id===0){
      set(0,H-2.051,0,4.8,1.176,1.02,0x0b101b);
      for(let i=-2;i<=2;i++){
        set(i*.89,H-2.09,-.532,.645,.628,.104,0x530909,1,.74);
        set(i*.89,H-2.09,-.648,.36,.391,.174,red,9+i,1.73);
      }
    }
  }
  city.part('08 • Race gantries',620);
  for(let [d,id] of [[length-6,0],[778,1],[1870,2],[3187,3],[4037,4],[5310,5]])arch(d,id);
  for(let d of [742,1736,2112,2662,3355,4158,4802,5068]){
    for(let [gap,id] of [[100,8],[50,9]]){
      const f=frame(d-gap),s=Math.sign(f.k)||1;
      city.add(f.at(-s*10.08,2.17),.094,2.42,.096,ink,0,f.q);
      city.add(f.at(-s*10.08,3.3),1.62,1.23,.135,ink,0,f.q);
      screens.add(id,f.at(-s*10.08,3.3,-.083),f.q,1.54,1.14,.923);
    }
  }
  city.part('09 • Circuit displays',369);
  for(let [a,b] of [[792,910],[1208,1421],[1605,1713],[1981,2105],[2300,2475],[2540,2645],[2776,3064],[4108,4211],[4455,4611],[4785,4908],[5076,5216]]){
    for(let d=a;d<b;d+=10){
      const f=frame(d);
      const s=d<1000?1:Math.sign(frame(a).k)||1;
      const q=f.q.clone().multiply(new T.Quaternion().setFromAxisAngle(up,-s*Math.PI*.5));
      const id=[10,6,7,10,13,10,6][Math.floor(d/27)%7];
      city.add(f.at(s*10.2,1.864),.27,2.05,10.47,ink,0,f.q);
      screens.add(id,f.at(s*10,1.85),q,9.95,1.787,1.12);
      if((d-a)%30===0){
        city.add(f.at(s*10.36,4.51),.121,4.3,.12,0x728498,0,f.q);
        screens.add(id===10?14:15,f.at(s*10.45,5.07,-.08),f.q,1.25,2.731,1.43);
      }
    }
  }
}
function ferry(city,screens){
  const stone=0xceb298,copper=0x476766;
  city.part('10 • Ferry Building',1000);
  // The pier faces the bend. Its southeast corner stays clear of both
  // carriageways, including the racing surface at mezzanine height.
  const orientation=new T.Quaternion().setFromAxisAngle(up,.39);
  const face=orientation.clone().multiply(new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI*.5));
  const anchor=v(320,0,-1001);
  const at=(x,y,z)=>v(x,y,z).applyQuaternion(orientation).add(anchor);
  function part(x,y,z,a,b,c,color=stone,t=3,g=1,shape='box'){
    city.add(at(x,y,z),a,b,c,color,t,orientation,g,shape);
  }
  part(0,0,-2,185,8,68,0x685753);
  part(0,9,-2,165,13,29);
  part(0,15.46,-2,169,.912,31,copper);
  part(0,19,0,159,6.6,23);
  part(0,22.81,0,166,1.29,25,copper);
  part(0,25.03,-1,162,3,18,copper);
  part(0,16.34,12.72,164,.42,1.6,0xb59574);
  part(0,22.05,12.08,162,.45,1.23,0xf0d7ad);
  part(0,22.41,12.12,164,.23,1.78,0x926445);
  part(0,15.67,14.17,167,.091,.39,amber,1,1.37);
  for(let i=-12;i<=12;i++){
    let x=i*6.34;
    part(x,8,12.62,4.03,9,.527,0x373336);
    part(x,8,13,2.93,6,.37,0xffc68d,1,.61);
    // Recessed, round-headed arcade with a transom and a central mullion.
    const disk=(d,z,color,t=0,g=1)=>city.add(at(x,19.39,z),d,.151,d,color,t,face,g,'round');
    disk(4.54,11.89,0xb39378,3);
    disk(3.99,12.05,0x483b38);
    disk(3.21,12.16,0xf09d5b,1,.544);
    part(x,18.063,11.97,4.01,2.71,.4,0x483b38);
    part(x,18.158,12.211,3.21,2.51,.15,0xffbb79,1,.47);
    part(x,18.86,12.36,.149,4.44,.181,0x50382f);
    part(x,19.411,12.36,3.48,.19,.187,0x614834);
    part(x,16.835,12.054,4.52,.24,1.01,0xe2ba91);
    part(x+3.16,18.924,11.671,.56,5.59,1.08,0xe1c5a6);
    part(x+3.16,21.456,11.956,1.07,.46,.853,0xe9d3b1);
    part(x+2.71,11.03,13,.62,12,1.22);
    part(x,23.72,11,.63,2.27,.46,0xe4caac);
    if(i%4===0)part(x,15.1,13.5,1.46,.22,.54,amber,1,2);
  }
  for(let side of [-1,1]){
    part(side*43,26,8,51,4.5,.31,ink);
    screens.add(side<0?12:11,at(side*43,26,8.27),orientation,51,4.4,2.5);
  }
  part(0,28,0,16,32,16);
  part(0,43,0,18,2.08,18);
  part(0,53,0,14,19,14);
  part(0,62.4,0,16,1.19,16);
  for(let i=-1;i<=1;i++)for(let s of [-1,1]){
    part(i*3.8,35,s*8.06,2.18,11,.55,0x58463d);
    part(s*8.06,35,i*3.8,.55,11,2.18,0x58463d);
    part(i*3.8,59.7,s*7.07,1.46,2.91,.35,0x6d5340);
  }
  for(let i=0;i<4;i++){
    const q=orientation.clone().multiply(new T.Quaternion().setFromAxisAngle(up,i*Math.PI/2));
    const n=v(0,0,1).applyQuaternion(q),r=v(1,0,0).applyQuaternion(q);
    const center=at(0,51.76,0).addScaledVector(n,7.491);
    city.bar(center.clone().addScaledVector(n,-.44),center,10.7,ink);
    city.add(center.clone().addScaledVector(n,.12),9.47,.32,9.47,0xffdec1,1,q.clone().multiply(new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI*.5)),1.7,'round');
    const dial=(a,k)=>center.clone().addScaledVector(n,.37).addScaledVector(up,k*Math.cos(a)).addScaledVector(r,k*Math.sin(a));
    for(let j=0;j<12;j++)city.bar(dial(j*Math.PI/6,3.68),dial(j*Math.PI/6,4.33),.22,ink);
    for(let a of [-1,.47])city.bar(dial(a,0),dial(a,a<0?2.36:3.34),.321,ink);
  }
  for(let side of [-1,1])for(let edge of [-1,1]){
    part(side*7.685,34.53,edge*7.685,.92,17.1,.92,0xe6d0ac);
    part(side*6.82,53,edge*6.82,.79,18.92,.79,0xe0caac);
    part(side*6.82,60.73,edge*6.82,.067,5.43,.872,amber,1,2.2);
  }
  for(let y of [27.4,41.68,44.52,57.71,61.53]){
    const w=y<43?17.6:15.21;
    part(0,y,0,w,.42,w,0xab8e6b);part(0,y+.34,0,w+.275,.152,w+.275,0xf2deb3);
  }
  part(0,64,0,10.74,4,10.74);
  part(0,71.47,0,16.16,13.12,16.16,copper,0,1,'spire');
  part(0,80.1,0,.267,8.43,.267,ink);
  part(0,84.14,0,.91,.91,.91,red,1,6);
}
function stands(city){
  const R=seeded(816);
  city.part('11 • Grandstands',294);
  for(let [a,b,side] of [[905,1065,1],[1405,1681,-1],[2776,3035,1],[4655,4816,-1]]){
    for(let d=a;d<b;d+=12){
      const f=frame(d),s=side;
      const part=(x,y,z,w,h,l,c,t=0,g=1)=>city.add(f.at(x*s,y,z),w,h,l,c,t,f.q,g);
      part(16.94,-1,0,13,2.14,12.9,0x192431);
      part(21.3,4.2,0,.51,17.31,.49,0x425466);
      part(17.1,11.04,0,12.75,.47,12.9,0x364557);
      city.bar(f.at(s*21.31,8.83),f.at(s*11.04,10.975),.16,0xa2a7ad);
      part(11,10.7,0,.22,.161,11.71,sky,1,3.3);
      // Section dividers, fascia, aisle lamps and a railing in front of row one.
      part(10.72,.96,0,.18,2.77,12.34,0x283346);
      part(10.54,2.22,0,.17,.127,12.1,0x758598);
      part(10.60,.678,0,.107,.074,11.75,0xffac7a,1,2.09);
      part(10.83,2.826,0,.05,.066,12.54,0x879bad);
      for(const z of [-5.96,-3,0,3]){
        part(10.85,2.52,z,.068,.79,.078,0x81929e);
        city.bar(f.at(s*11,10.94,z),f.at(s*21.4,9.56,z),.055,0x939fae);
      }
      for(let j=0;j<8;j++){
        const x=12+j*1.135,h=1+j*.686;
        part(x,h-1.08,0,1.2,2.25,12.91,0x3b4253);
        part(x-.66,h,0,.075,.076,12.61,0x576073);
        part(x+.23,h+.424,0,.083,.891,11.335,0x253041);
        part(x+.075,h+.128,0,.421,.094,11.31,0x41536d);
        part(x-.46,h+.058,5.71,.704,.079,.215,0xd6e7ff,1,1.43);
        for(let i=0;i<13;i++){
          const col=[0x41556f,0xa1382c,0x111826,0xcbd0dc,0xe45936,0x293949,0x408aa3,0x664e4a,0x433264][Math.floor(R()*9)];
          if(R()<.091)continue;
          let dz=-5.28+i*.874+R()*.16,hh=.821+R()*.329;
          const side=R()<.5?-1:1;
          let base=x-.08;
          city.add(f.at(base*s,h+.186+hh*.5,dz),.52,hh,.552,col,12+Math.floor(R()*5),f.q,1.12,'fan');
          if(R()<.24){
            const up=R()<.5;
            const elbow=f.at((base-.13)*s,h+.81,dz+side*.37);
            const hand=f.at((base-.31)*s,h+hh+(up?.417:.036),dz+side*(up?.53:.21));
            city.bar(f.at(base*s,h+.767,dz+side*.17),elbow,.127,col);
            city.bar(elbow,hand,.111,col);
            city.add(hand,.116,.145,.122,0xc48c68);
            if(R()<.34){
              part(base-.36,h+hh+(up?.541:.151),dz+side*(up?.53:.21),.063,.189,.109,ink);
              part(base-.41,h+hh+(up?.573:.193),dz+side*(up?.53:.21),.026,.065,.043,sky,5,5.8);
            }
          }
        }
      }
      if((d-a)%36===0)part(15,10.49,.02,2.73,.32,.271,sky,1,3.96);
    }
  }
}
function hills(city){
  const random=seeded(839);
  const geo=new T.PlaneGeometry(3250,4300,144,186);
  geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    let x=pos.getX(i),z=pos.getZ(i);
    const H=(x,z,w,a)=>a*Math.exp(-(x*x+z*z)/(w*w));
    let h=H(x+737,z+944,336,98)+H(x-1366,z-1048,303,110)+H(x-721,z+1690,311,108);
    const n=Math.sin(x*.012+z*.005)+.55*Math.sin(x*.037-z*.011)+.56*Math.sin(z*.05);
    const peaks=H(x+546,z+801,219,61)+H(x+1014,z+774,286,117)+H(x+336,z+1588,238,77);
    const texture=1+.067*Math.sin(x*.069)*Math.cos(z*.047)+.043*Math.cos(x*.158+z*.232);
    h=(h+peaks)*texture*(1+.13*n)-30+random()*4.1;
    if(x>-165&&z<955&&x<1136&&z>-1294)h=Math.min(-7,h);
    pos.setY(i,h);
  }
  geo.computeVertexNormals();
  // The underwater faces are invisible. Preserve the original coastline
  // vertex normals, then remove the submerged area from both draw passes.
  const coast=[],indices=geo.index.array;
  for(let i=0;i<indices.length;i+=3){
    let a=indices[i],b=indices[i+1],c=indices[i+2];
    if(Math.max(pos.getY(a),pos.getY(b),pos.getY(c))>=-3.2)coast.push(a,b,c);
  }
  geo.setIndex(coast);
  const mat=new T.ShaderMaterial({
    uniforms:city.material.uniforms,
    vertexShader:`varying vec3 P,N;void main(){P=position;N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
    fragmentShader:shared+`varying vec3 P,N;uniform sampler2D uNoise;
    void main(){
      vec3 n=normalize(N);
      vec2 s=P.xz+P.y*vec2(.8,.37);
      vec3 b=texture2D(uNoise,s*.000194).rgb;
      vec3 g=texture2D(uNoise,s*.00071).rgb;
      float relief=dot(n,normalize(vec3(-.36,.11,.923)))+.42*(b.r+g.g-1.);
      vec3 cliff=mix(vec3(.012,.019,.036),vec3(.098,.052,.049),smoothstep(-.1,.81,relief));
      float trees=smoothstep(.16,.68,g.x+b.y*.28);
      cliff*=.66+.63*trees;
      float haze=smoothstep(280.,1540.,length(cameraPosition-P));
      vec3 distant=vec3(.072,.072,.106)+vec3(.12,.049,.03)*(1.-smoothstep(0.,171.,P.y));
      cliff=mix(cliff,distant,.66*haze);
      cliff*=1.-.65*uNight;
      vec2 cell=P.xz*vec2(.144,.113);
      float homes=smoothstep(.955,1.,hash(floor(cell)))*smoothstep(3.,31.,P.y)*(1.-smoothstep(.52,.966,P.y*.007))*smoothstep(.1,.91,n.y);
      homes*=1.-smoothstep(.03,.26,length(fract(cell)-.5));
      cliff+=homes*vec3(1.,.46,.18)*1.7;
      gl_FragColor=vec4(cliff,1.);
    }`
  });
  city.headlands=new T.Mesh(geo,mat);city.headlands.name='Marin hills';city.scene.add(city.headlands);
}
function skyline(city,screens){
  city.part('12 • Sky rail',599);
  for(let [d1,d2,start,end] of [[1430,1950,1,1],[2113,2482,1,-1],[2503,2799,-1,1],[2786,3190,1,-1],[4266,4580,1,-1]]){
    const at=d=>{
      const f=frame(d),u=(d-d1)/(d2-d1);
      const offset=16*(start+(end-start)*(.5-.5*Math.cos(Math.PI*u)));
      return f.at(offset,17+3.3*Math.cos(2*Math.PI*u));
    };
    for(let d=d1;d<d2;d+=8){
      const a=at(d),b=at(d+8);
      const dir=b.clone().sub(a).normalize();
      const q=align(dir);
      const p=a.clone().lerp(b,.5),len=a.distanceTo(b);
      city.add(p,4.74,1.42,len+.46,0x212e3a,0,q);
      for(let j of [-1,1]){
        const edge=v(2.39*j,.071,0).applyQuaternion(q);
        city.add(p.clone().add(edge),.068,.175,len+.56,cyan,1,q,3.11);
      }
      if((d-d1)%48===0&&nearCourse(a.x,a.z)>13.75){
        city.add(a.clone().add(v(0,-28,0)),1.44,56,2.43,0x545965);
        city.add(a.clone().add(v(0,-1.11,0)),5.6,1.36,3.5,0x8794a3);
      }
    }
  }
  city.part('13 • Digital facades',509);
  for(let [d,s,w,h,id,y] of [[1540,1,21,24,15,19],[1771,-1,13,36,14,25],[1953,-1,27,9,13,21],[2192,1,37,9,6,27],[2382,-1,21,39,15,25],[2710,-1,15,29,14,23],[2920,-1,25,15,10,19],[3102,1,24,12,13,20],[4340,1,36,12,6,22]]){
    const f=frame(d),p=f.at(s*21,y),q=f.q.clone().multiply(new T.Quaternion().setFromAxisAngle(up,-s*1.13));
    const standoff=v(0,0,.49).applyQuaternion(q);
    city.add(p,w+.56,h+.56,.88,ink,0,q);
    city.add(p.clone().add(v(0,-h*.32,0)),w*.59,h*.56,2,ink,0,q);
    screens.add(id,p.clone().add(standoff).add(standoff).add(standoff),q,w,h,1.64);
    for(let x of [-.46,.46]){
      const support=v(x*w,-31,-1.34).applyQuaternion(q);
      city.add(p.clone().add(support),.66,63,.66,0x506076,0,q);
    }
  }
}
export function buildDistricts(city){
  const screens=city.screens=new Screens(city);
  circuits(city,screens);
  ferry(city,screens);
  stands(city);
  hills(city);
  skyline(city,screens);
  screens.finish();
}
