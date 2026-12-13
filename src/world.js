import * as T from 'three';
import {frame,v,up,node,length,sectors,halfWidth,seeded,nearCourse,inTunnel,smooth} from './course.js';
import * as S from './shaders.js';
import {buildDistricts} from './districts.js';
const warm=0xffad67,white=0xb8dfff,red=0xff3413;
const box=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,12),thin=new T.CylinderGeometry(.5,.5,1,6);
const spire=new T.CylinderGeometry(.024,.5,1,4,1,false,Math.PI*.25);
// A single instanced profile for the grandstands. Height also supplies the
// material boundaries for the jacket, neck, face and hat.
function seatedFan(simple=false){
  const geom=new T.BufferGeometry(),p=[],ix=[],n=simple?4:7;
  const tiers=simple?[[-.5,.51,.514],[.116,.469,.535],[.197,.232,.243],[.36,.286,.297],[.497,.179,.177]]:[[-.50,.41,.423],[-.165,.44,.49],[.105,.39,.46],[.184,.217,.258],
               [.203,.127,.142],[.228,.204,.212],[.346,.251,.237],[.426,.231,.241],[.489,.157,.16],[.506,.04,.041]];
  for(let j=0;j<tiers.length;j++){
    const [y,w,d]=tiers[j];
    for(let k=0;k<n;k++){
      let a=(k+.5)*2*Math.PI/n;
      p.push(w*Math.cos(a),y,d*Math.sin(a));
      const q=j*n+k,r=j*n+(k+1)%n;
      if(j)ix.push(q-n,q,r-n,r,r-n,q);
    }
  }
  geom.setAttribute('position',new T.Float32BufferAttribute(p,3));geom.setIndex(ix);geom.computeVertexNormals();
  return geom;
}
const batchShapes={box,round,thin,spire,fan:seatedFan()};
const distantSpectator=seatedFan(true);
const identity=new T.Quaternion();
const multiply=(hex,gain=1)=>new T.Color(hex).multiplyScalar(gain);
export class City{
  constructor(scene,uniforms){
    this.scene=scene;this.batches=new Map();this.parts=[];this.grandstands=[];
    this.material=new T.ShaderMaterial({uniforms,vertexShader:S.structureVert,fragmentShader:S.structureFrag});
    this.random=seeded(728);
    this.makeRoad(uniforms);
    this.bridge();
    this.railings();
    this.downtown();
    this.subway();
    buildDistricts(this);
    this.bake();
  }
  part(label,cull){this.label=label;this.cull=cull}
  add(p,x,y,z,hex,type=0,q=identity,gain=1,shape='box'){
    if(!q.isQuaternion||!Number.isFinite(x+y+z+p.x+p.y+p.z+q.w+gain))throw new RangeError('Invalid transform in '+this.label);
    if(Math.min(x,y,z)<.0001)return;
    const span=shape==='fan'?48:158;
    const chunk=this.cull>0?Math.floor(p.x/span)+':'+Math.floor(p.z/span):'global';
    const key=this.label+' '+chunk+' '+shape;
    if(!this.batches.has(key))this.batches.set(key,{shape,items:[],range:this.cull,label:this.label});
    const color=multiply(hex,gain);
    this.batches.get(key).items.push({matrix:new T.Matrix4().compose(p,q,v(x,y,z)),color:[color.r,color.g,color.b,type]});
  }
  bar(a,b,r,color,type=0,gain=1,flat=false,depth=r){
    const diff=b.clone().sub(a);
    const p=a.clone().lerp(b,.5);
    this.add(p,r,diff.length(),depth,color,type,new T.Quaternion().setFromUnitVectors(up,diff.normalize()),gain,flat?'box':'thin');
  }
  bake(){
    for(const [key,{shape,items,range,label}] of this.batches){
      const geo=batchShapes[shape].clone();
      const data=new Float32Array(items.length*4);
      const batch=new T.InstancedMesh(geo,this.material,items.length);
      for(let i=0;i<items.length;i++){
        batch.setMatrixAt(i,items[i].matrix);
        data.set(items[i].color,i*4);
      }
      geo.setAttribute('surface',new T.InstancedBufferAttribute(data,4));
      batch.computeBoundingSphere();
      batch.name=key;
      batch.userData={label,shape,range,underground:/^(02 |03 |07 |08 |09 )/.test(label)};
      if(shape==='fan'){
        const low=distantSpectator.clone();
        low.setAttribute('surface',geo.attributes.surface);
        batch.userData.full=geo;batch.userData.low=low;
        this.grandstands.push(batch);
      }
      this.parts.push(batch);
      this.scene.add(batch);
    }
    this.batches.clear();
  }
  update(pos,metres,cinema=false){
    // Cull the exterior after the entry bend hides the portal. Lights and
    // guardrails are retained in both the direct and reflected views.
    const enclosed=metres>sectors[3].from+193&&metres<sectors[4].from-184;
    this.enclosed=enclosed;
    this.water.visible=this.headlands.visible=!enclosed;
    for(const batch of this.parts){
      const {range,underground}=batch.userData;
      batch.visible=(!enclosed||underground)&&(!range||batch.boundingSphere.center.distanceToSquared(pos)<(range+batch.boundingSphere.radius)**2);
    }
    for(const batch of this.grandstands){
      const {full,low}=batch.userData;
      const sphere=batch.boundingSphere;
      batch.geometry=cinema||sphere.center.distanceToSquared(pos)<(81+sphere.radius)**2?full:low;
    }
  }
  makeRoad(uniforms){
    const steps=Math.ceil(length/3.1),points=[],normals=[],uv=[],indices=[];
    for(let i=0;i<=steps;i++){
      const d=length*i/steps,F=frame(d);
      for(const side of [-1,1]){
        points.push(...F.at(side*(halfWidth+.14)).toArray());
        normals.push(...F.h.toArray());
        uv.push(side*(halfWidth+.14),d);
      }
      if(i){let k=i*2;indices.push(k-2,k-1,k,k-1,k+1,k)}
    }
    const geo=new T.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const material=new T.ShaderMaterial({uniforms,vertexShader:S.roadVert,fragmentShader:S.roadFrag,side:T.DoubleSide});
    this.road=new T.Mesh(geo,material);
    this.road.name='Pacific circuit';
    this.scene.add(this.road);
    this.water=new T.Mesh(new T.PlaneGeometry(10500,10500),new T.ShaderMaterial({uniforms,
      vertexShader:'varying vec3 P; void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}',
      fragmentShader:'varying vec3 P; uniform sampler2D uNoise;\n'+S.shared+'\n'+
      `void main(){
        vec3 D=normalize(P-cameraPosition);
        vec2 st=P.xz*vec2(.00084,.00397);
        vec3 g=texture2D(uNoise,st+uTime*.00012).rgb*.56+texture2D(uNoise,st*2.41-uTime*.00024).rgb*.31+texture2D(uNoise,st*6.+uTime*.001).rgb*.13;
        vec3 d=reflect(D,normalize(vec3(.119*(g.x-.5),1.,.27*(g.y-.5))));
        vec3 c=sky(d)*(.064+.41*pow(1.-abs(D.y),4.))*vec3(.41,.574,.83)+vec3(.006,.029,.048);
        c*=.79+.45*g.z;
        c+=vec3(.96,.47,.173)*pow(max(0.,dot(d,uSun)),271.)*(.35+g.r)*.553;
        float farHaze=smoothstep(1400.,3660.,length(P-cameraPosition));
        gl_FragColor=vec4(mix(mix(air(c,P),c,.27),sky(D),farHaze),1.);
      }`
    }));
    this.water.rotation.x=-Math.PI*.5;this.water.position.y=-3;
    this.scene.add(this.water);
  }
  bridge(){
    const iron=0xd03b20,edge=0xf45a28,shade=0x751c13;
    this.part('01 • Golden Gate',0);
    for(const z of [-321,321]){
      const block=(x,y,w,h,d,c=iron,t=0,dz=0,l=1)=>this.add(v(x,29+y,z+dz),w,h,d,c,t,identity,l);
      block(0,-30,39,13,20,0x4d4645,3);
      block(0,-23,36,3,15,shade);
      for(const side of [-1,1]){
        const x=side*14.55;
        for(let level=0;level<5;level++){
          const y=-22+level*26,w=5.37-level*.37,depth=8.4-.72*level;
          block(x,y+13.1,w,26.23,depth,iron);
          for(const k of [-1,1]){
            block(x+side*(w*.5),y+13,.42,26.16,depth+.23,shade);
            for(let j=-1;j<=1;j++) block(x+j*(w*.37),y+13,.36,26.28,.31,edge,0,k*(depth*.5+.07));
            block(x,y+25.84,w+.56,.44,depth+.51,shade);
            block(x+side*(w*.5-.28),y+13,.073,25.72,.086,0xff7c41,1,k*(depth*.5+.24),2.64);
          }
        }
        block(x,108.71,4.96,1.87,6.53,iron);
        block(x,110.09,3.22,1.03,4.71,edge);
        block(x,111.4,.14,1.76,.14,shade);
        block(x,112.3,.64,.73,.64,red,1,0,12);
        for(let j=0;j<14;j++)block(x,105.41+j*.26,4.23,.09,5.91,shade);
      }
      for(const [y,h] of [[-6,6],[21,4.4],[48,4.8],[74,5.2],[99,6.8]]){
        block(0,y,29,h,4.86,iron);
        for(let k of [-1,1]){
          block(0,y+k*(h*.5-.07),28,.31,5.51,edge);
          block(0,y+.14,25,.19,.21,shade,0,k*2.44);
          for(let i=-6;i<=6;i++)block(i*1.907,y,.18,h,.21,edge,0,k*2.44);
          block(0,y-h*.5-.17,24,.072,.138,warm,1,k*2.67,2);
        }
      }
      for(const sign of [-1,1]){
        this.bar(v(sign*12.5,9,z),v(-sign*12.5,23,z),2.2,iron,0,1,true);
        this.bar(v(sign*12.5,23,z),v(-sign*12.5,28,z),1.8,iron,0,1,true);
      }
    }
    for(const side of [-1,1]){
      const at=z=>v(side*13.69,29+(Math.abs(z)<=321?8.6+101.2*(z/321)**2:6+103.8*((647-Math.abs(z))/326)**2),z);
      for(let z=-645;z<645;z+=6){
        const a=at(z),b=at(z+6);
        this.bar(a,b,.767,iron);
        this.bar(a.clone().add(v(-side*.25,.24,0)),b.clone().add(v(-side*.25,.24,0)),.159,edge);
        if((z+645)%12===0){
          this.bar(a,v(a.x,28.2,z),.136,iron);
          this.add(a,1.04,1.03,.42,shade);
          this.add(a.clone().add(v(-side*.59,.12,0)),.225,.225,.226,warm,1,identity,5.82);
        }
      }
      for(let z=-642;z<642;z+=12){
        let x=side*12.52;
        this.add(v(x,27.33,z+6),3.07,2.01,12.03,shade);
        this.add(v(x,28.76,z+6),3.62,.8,12.05,iron);
        this.add(v(x,29.186,z+6),3.21,.061,11.92,0x4a3a3b,3);
        this.add(v(x+side*1.55,29.96,z+6),.087,.09,12.13,iron);
        this.add(v(x+side*1.55,29.62,z+6),.070,.067,12.13,iron);
        for(let q=0;q<4;q++)this.add(v(x+side*1.55,29.53,z+3*q),.103,.97,.12,shade);
        this.add(v(x,29.234,z+6),.052,.027,11.85,warm,1,identity,1.26);
        this.add(v(x,23.51,z+6),1.1,.8,12.07,iron);
        this.bar(v(x,23.66,z),v(x,27.44,z+6),.58,iron,0,1,true);
        this.bar(v(x,27.44,z+6),v(x,23.66,z+12),.58,iron,0,1,true);
      }
    }
  }
  railings(){
    const width=halfWidth;
    const segments=Math.ceil(length/6.1);
    const sep=length/segments;
    for(let i=0;i<segments;i++){
      const d=(i+.5)*sep,F=frame(d);
      const bridge=d<640||d>length-640;
      const tunnel=inTunnel(d)>.42;
      const set=(x,y,w,h,l,c,t=0,gain=1,z=0)=>this.add(F.at(x,y,z),w,h,l,c,t,F.q,gain);
      this.part('02 • Guideway',880);
      set(0,-1.31,width*2+2.4,1.84,sep+1.41,0x252f3c,3);
      if(i%6===0&&!bridge){
        this.add(F.at(0,-16),3.2,31,4.46,0x424555,3);
        set(0,-2.9,16.8,1.77,4.68,0x5a6270,3);
      }
      for(const s of [-1,1]){
        this.part('02 • Guideway',880);
        const x=width*s;
        const neon=tunnel?0x09d4ff:bridge?0xff531f:0x60cfff;
        const lit=(i%7===0)?white:neon;
        set(x+s*.46,.387,1.,1.077,sep+1.31,0x465363,3);
        set(x+s*.35,.903,.831,.11,sep+1.1,0x151c27);
        set(x+s*.12,1.052,.235,.202,sep+1.2,0x1e2733);
        set(x+s*.467,-.117,1.068,.187,sep+1.37,0x212934);
        this.part('03 • Light rails',438);
        set(x-s*.091,.714,.078,.072,sep+.1,lit,1,2.1);
        if(i%4!==0)set(x-s*.098,.197,.089,.045,sep*.923,lit,1,3.1);
        set(x+s*.019,1.164,.049,.026,sep+1.23,0x8f9da6);
        if(i%2===0){
          set(x+s*.194,.627,.35,1.21,.198,0x131820);
          set(x-s*.122,.665,.104,.257,.145,warm,1,2.1);
        }
        if(Math.abs(F.k)>.006&&Math.sign(F.k)===-s&&i%2===0){
          set(x+s*.28,1.69,.184,1.74,2.44,0x0b101b);
          for(let k of [-1,1]){
            this.bar(F.at(x+s*.12,1.68,-.5),F.at(x+s*.12,1.68+k*.66,.22),.24,0xff5c14,1,4,true);
          }
        }
        if(i%5===0&&!tunnel){
          const a=F.at(x+s*1.11,.92),b=F.at(x+s*1.41,7.5),c=F.at(x-s*.56,8.28);
          this.bar(a,b,.181,0x242631);
          this.bar(b,c,.12,0x242631);
          this.bar(c,F.at(x-s*1.71,8.29),.209,0x2b3142,0,1,true);
          this.bar(c,F.at(x-s*1.7,8.27),.129,bridge?warm:white,1,9);
          set(x+s*1.12,6.3,.068,1.66,.087,lit,1,4);
        }
      }
    }
  }
  tower(x,z,w,d,h,tone,style=0){
    const R=this.random;
    const floor=-2.8;
    const block=(y,a,b,c,kind=2,color=tone,gain=1,dx=0,dz=0,shape='box')=>this.add(v(x+dx,y+floor,z+dz),a,b,c,color,kind,identity,gain,shape);
    const color=R()<.3?0xff8b4c:R()<.45?0x61e7fd:0x9fb7ed;
    const shape=style===2?'round':'box';
    // Occupied floors sit above the quay. Recessed lobbies and roof services
    // give even distant silhouettes a foundation, crown and individual footprint.
    const sill=style===3?1.04:1.;
    block(1.38,w*sill+5.4,4.31,d*sill+5.4,3,0x313b48);
    block(3.69,w*sill+5.66,.34,d*sill+5.66,0,0x667483);
    block(4.52,w*sill+2.75,1.35,d*sill+2.75,0,0x202432);
    block(5.14,w*sill+2.92,.094,d*sill+2.92,1,0xffae68,.87);
    block(5.37,w*sill+3.06,.33,d*sill+3.06,0,0x434956);
    if(style===3){
      block(h*.5,w*1.346,h,d*1.346,2,0xadb5b9,1,0,0,'spire');
      block(h*.47,w*.656,h*.093,d*.22,2,0x858e9a);
      block(h*.93,1.91,h*.18,1.91,0,0xd9e5ef);
      block(h,1,1.8,1,1,red,7);
      return;
    }
    block(h*.5,w,h,d,2,tone,1,0,0,shape);
    block(h-1,w+.22,2,d+.22,0,0x202735,1,0,0,shape);
    block(h+1.27,w*.76,2.56,d*.72,2,tone,1,0,0,shape);
    if(style===2){
      for(let i=0;i<9;i++){
        const a=1-(i/9)**2*.76;
        block(h+(i+.5)*h*.015,w*a,h*.0154,d*a,2,tone,1,0,0,shape);
        block(h+(i+.97)*h*.015,w*a+.13,.27,d*a+.13,1,i>5?white:color,1.42,0,0,shape);
      }
    }else{
      if(style===1){
        block(h*.498,w*.78,h*1.09,d*.78,2,tone);
        block(h*1.039,w*.78+.15,.58,d*.78+.15,1,color,2.25);
      }
      for(let s of [-1,1]){
        block(h*.67,.46,h*.651,.46,0,0x9fa5ad,1,w*.5*s,d*.5);
        if(R()<.47)block(h*.72,.332,h*.54,.344,1,color,1.9,w*.502*s,-d*.503);
      }
      if(R()<.59)block(h-.66,w+.36,.474,d+.36,1,color,1.37);
      if(R()<.48){
        block(h+6,.44,15,.44,0,0x5a6671);
        block(h+13.6,.52,.86,.52,1,red,5.42);
      }
    }
    if(h>44&&R()<.4){
      for(let i=1;i<=4;i++)
        block(h*(.24+i*.14),w+.4,.91,d+.4,0,0x394250,1,0,0,shape);
    }
  }
  downtown(){
    const R=this.random;
    this.part('04a • Downtown quays',1160);
    // Streets and piers under the elevated racing surface. The bay remains
    // visible between the southern islands and through the headlands.
    for(const [a,b,l,r] of [
      [-1360,-1134,882,1518],[-1134,-941,441,1518],[-941,-668,184,1518],
      [-668,289,289,1518],[289,342,294,1185],[342,796,337,1185]
    ]){
      const type=0x313a46;
      const add=(x,y,z,w,h,d,c,t=3,g=1)=>this.add(v(x,y,z),w,h,d,c,t,identity,g);
      add((l+r)/2,-1.81,(a+b)/2,r-l,4.25,b-a,type);
      add(l-.153,-.17,(a+b)/2,.71,1.86,b-a,0x57606a);
      add(l-.47,.609,(a+b)/2,.35,.119,b-a,0xff9f62,1,1.6);
      for(let z=a+15;z<b-11;z+=26){
        add(l+2.25,2.27,z,.157,4.37,.157,0x2f3643);
        add(l+2.25,4.45,z,.32,.73,.32,0xffc38e,1,5.4);
      }
    }
    this.part('04b • Street grid',395);
    for(let x=222;x<1495;x+=52){
      for(let z=-1309;z<766;z+=52){
        if(x<340&&z>300||x<296&&z>-648||x>1150&&z>270||x<455&&z<-945||x<890&&z<-1130)continue;
        if(nearCourse(x,z)>164)continue;
        this.add(v(x+4,.346,z+4),7.82,.062,52.12,0x23232a);
        this.add(v(x+4,.346,z+4),52.12,.066,7.82,0x23232a);
        for(let s of [-1,1]){
          this.add(v(x+4+3.97*s,.473,z+4),.152,.18,43.7,0xa7aaa8);
          this.add(v(x+4,.455,z+4+3.97*s),43.7,.18,.15,0x657183);
        }
        const warm=((x+z)%17)<7;
        this.add(v(x+4,.385,z+7.9),7.55,.014,.183,warm?0xffab4b:0x709ac9,1,identity,.65);
      }
    }
    this.part('04 • Transamerica and Salesforce',0);
    this.tower(498,-553,51,51,284,0x637787,3);
    this.tower(588,-485,65,65,292,0x395068,2);
    this.tower(1024,-715,52,53,226,0x334961,2);
    this.part('05 • Financial District',1190);
    for(let x=196;x<=1480;x+=52)for(let z=-1335;z<=785;z+=52){
      if(x<368&&z>331)continue;
      if(x<305&&z>-670)continue;
      if(x<238&&z<-790)continue;
      if(x>1140&&z>290)continue;
      const a=x+R()*9,b=z+R()*9;
      const dist=nearCourse(a,b);
      if(dist<49||dist>492)continue;
      if(a<462&&b<-960)continue;
      if(a<905&&b<-1156)continue;
      if([[498,-553],[588,-485],[1024,-715]].some(([X,Z])=>Math.hypot(a-X,b-Z)<66))continue;
      const density=smooth(490,26,Math.hypot(a-631,b+513))+.39*smooth(603,120,Math.hypot(a-914,b+430));
      let h=18+R()**1.76*(57+132*density);
      let style=R()<.066?2:R()<.287?1:0;
      if(b>350)h*=.47;
      if(a<300&&b<-911)h*=.58;
      this.tower(a,b,21+R()*19,21+R()*21,h,[0x46627b,0x4d5b63,0x374854,0x344657,0x5f6a73,0x70727a][Math.floor(R()*6)],style);
    }
    this.part('06 • Waterfront',740);
    for(let z=-930;z<=333;z+=32){
      let x=z<-660?188:299;
      if(nearCourse(x,z)>54){
        this.add(v(x+75,-2,z),172,6,34,0x39424e,3);
        this.add(v(x-37,-1,z),68,2.4,16,0x624e44,3);
        for(let i=0;i<3;i++)this.add(v(x-9-i*24,-2,z),3,8,16,0x313844,3);
      }
    }
  }
  subway(){
    this.part('07 • Presidio',385);
    const a=sectors[3].from,b=sectors[4].from;
    for(let d=a;d<b;d+=4.2){
      const F=frame(d),i=Math.floor((d-a)/4.2+.01);
      const color=i%26<4?0xff3814:0x82e5ff;
      const piece=(x,y,w,h,l,c,t=4,g=1)=>this.add(F.at(x,y),w,h,l,c,t,F.q,g);
      piece(0,8.48,23,1.03,5.68,0x434e62);
      for(let s of [-1,1]){
        piece(s*10.4,3.82,1,8.93,5.25,0x404b61);
        piece(s*8.97,7.21,2.48,2.12,5.61,0x404b61);
        piece(s*6.4,7.92,.44,.13,3.81,color,1,3.12);
        piece(s*9.867,4.78,.31,.086,4.36,0x83e6ff,1,2.1);
        piece(s*9.831,1.56,.24,.22,4.82,0xff3b0d,1,3.1);
        if(i%3===0){
          piece(s*9.69,3.52,.53,6.75,.62,0x717788,0);
          piece(s*9.41,3.66,.06,4.89,.129,color,1,2.72);
          this.bar(F.at(s*9.43,5.6),F.at(s*6.87,7.76),.153,color,1,3.1);
        }
      }
      if(i%3===0)piece(0,7.78,14,.188,.282,color,1,3.6);
    }
  }
}
