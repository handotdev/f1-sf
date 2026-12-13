// Retain five native film frames without the Blender workstation filename.
// Copy the encoded pixels and colour profile verbatim.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';

const shots=[[106,'01-cockpit'],[151,'02-crossing'],[508,'03-undercut'],
             [673,'04-presidio'],[771,'05-golden-hour']];
const base=process.env.OUT||'.work/frames';
const dest='review/stills';
mkdirSync(dest,{recursive:true});
for(const [frame,name] of shots){
  const source=readFileSync(base+'/'+String(frame).padStart(4,'0')+'.png');
  assert.equal(source.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(source.readUInt32BE(16),3840);
  assert.equal(source.readUInt32BE(20),1608);
  const parts=[source.subarray(0,8)];
  let offset=8,last;
  while(offset<source.length){
    const size=source.readUInt32BE(offset);
    last=source.toString('ascii',offset+4,offset+8);
    const end=offset+size+12;
    assert.ok(end<=source.length);
    if(!(last==='tEXt'&&source.toString('ascii',offset+8,offset+13)==='File\0'))
      parts.push(source.subarray(offset,end));
    offset=end;
  }
  assert.equal(last,'IEND');
  const picture=Buffer.concat(parts);
  const path=dest+'/'+name+'.png';
  writeFileSync(path,picture);
  console.log(frame,path,picture.length);
}
