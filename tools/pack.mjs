/* Offline mesh compiler. Preserve named wheel pivots and the paint palette. */
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Matrix3,Box3} from 'three';
import {MeshoptEncoder as encoder,MeshoptSimplifier as simplify} from 'meshoptimizer';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
await Promise.all([encoder.ready,simplify.ready]);
const {scene,parser}=await new GLTFLoader().parseAsync(new Uint8Array(readFileSync('blender/apx07.glb')).buffer,'');
scene.updateMatrixWorld(true);
const sections={},materials=[];
scene.traverse(o=>{
  if(!o.isMesh)return;
  let p=o;
  while(p.parent&&!p.name.match(/^Wheel[._ ]?[FR][LR]$/))p=p.parent;
  const key=p===scene?'Body':p.name;
  const origin=p.getWorldPosition(new Vector3());
  const section=sections[key]??={origin:origin.toArray(),p:[],n:[],m:[],ix:[],number:[]};
  let id=materials.indexOf(o.material.name);
  if(id<0){id=materials.length; materials.push(o.material.name)}
  if(id>255)throw new Error('More than 256 materials in '+o.name);
  let base=section.m.length;
  const geo=o.geometry;
  const nMat=new Matrix3().getNormalMatrix(o.matrixWorld);
  for(let i=0;i<geo.attributes.position.count;i++){
    section.p.push(...new Vector3().fromBufferAttribute(geo.attributes.position,i).applyMatrix4(o.matrixWorld).sub(origin).toArray());
    section.n.push(...new Vector3().fromBufferAttribute(geo.attributes.normal,i).applyMatrix3(nMat).normalize().toArray());
    section.m.push(id);
    const source=parser.json.nodes[parser.associations.get(o)?.nodes]?.name||o.name;
    section.number.push(source.includes('Livery')&&source.includes('07')?1:0);
  }
  for(let i of geo.index.array)section.ix.push(base+i);
});
console.log(new Box3().setFromObject(scene),materials);
if(Object.keys(sections).length!==5||!sections.Body)throw Error('Expected the body and four wheel groups');
for(const [group,mesh] of Object.entries(sections)){
  if(!mesh.p.every(n=>Number.isFinite(n)&&Math.round(n*10000)>=-32768&&Math.round(n*10000)<=32767))
    throw Error(group+' exceeds the signed 16-bit coordinate range. Check vehicle scale and origin.');
  if(!mesh.n.every(Number.isFinite))throw Error('Invalid vertex normals in '+group);
}
mkdirSync('.work',{recursive:true});
writeFileSync('.work/vertices.json', JSON.stringify(sections));
if (!process.argv.includes('--skip-bake')) execFileSync(process.env.BPY || '.work/py/bin/python', ['blender/bake.py'], {stdio:'inherit'});
const occlusion=readFileSync('.work/occlusion.bin');
let start=0;
const header={materials,parts:[]},chunks=[];
for(const [name,mesh] of Object.entries(sections)){
  const high=new Uint32Array(mesh.ix), positions=new Float32Array(mesh.p);
  for(let lod=0;lod<=2;lod++){
    let indices=high.slice();
    if(lod){
      const [ix]=simplify.simplify(indices,positions,3,Math.floor(indices.length*(lod===1?.23:.055)/3)*3,lod===1?.021:.084,['Prune']);
      indices=ix;
    }
    const [remap,count]=encoder.reorderMesh(indices,true,true);
    const verts=new Uint8Array(12*count),v=new DataView(verts.buffer);
    for(let i=0;i<remap.length;i++){
      if(remap[i]>=count)continue;
      const off=remap[i]*12;
      for(let j=0;j<3;j++){
        v.setInt16(off+2*j,Math.round(mesh.p[3*i+j]*10000),true);
        v.setInt8(off+6+j,Math.round(mesh.n[3*i+j]*127));
      }
      v.setUint8(off+9,mesh.m[i]);
      v.setUint8(off+10,occlusion[start+i]);
      v.setUint8(off+11,mesh.number[i]);
    }
    const a=encoder.encodeVertexBuffer(verts,count,12);
    const b=encoder.encodeIndexBuffer(new Uint8Array(indices.buffer,indices.byteOffset,indices.byteLength),indices.length,4);
    chunks.push(a,b);
    console.log(lod,name, count, indices.length/3, a.byteLength+b.byteLength);
    header.parts.push({name,origin:mesh.origin,lod,count,ni:indices.length,vlen:a.length,ilen:b.length});
  }
  start+=mesh.m.length;
}
if(occlusion.byteLength!==start)throw Error('Re-bake required');
writeFileSync('public/assets/apx07.bin',Buffer.concat([Buffer.from(JSON.stringify(header)+'\n'),...chunks]));
