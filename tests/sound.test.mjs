import test from 'node:test';
import assert from 'node:assert/strict';
import {passBy} from '../src/sound.js';
import {clearAt} from '../src/race.js';

const you={number:0,x:0,v:53,d:3};
const rival={number:1,x:4,v:53,d:3};

test('engine stereo follows horizontal camera direction, including reverse shots',()=>{
  const roots=[[1,2,3],[5,2,3]].map(([x,y,z])=>({root:{position:{x,y,z}}}));
  const front=passBy(you,rival,[1,0,0],roots);
  const rear=passBy(you,rival,[-1,0,0],roots);
  assert.ok(front.pan>.8&&front.pan<=.935);
  assert.equal(front.pan,-rear.pan);
  assert.equal(passBy(you,rival,[0,0,1],roots).pan,0);
  assert.equal(front.gain,rear.gain);
  assert.equal(front.pitch,1);
});

test('an approaching car rises in pitch and a departing car falls',()=>{
  const behind={...rival,v:84,d:you.d-8};
  const ahead={...behind,d:you.d+8};
  assert.ok(passBy(you,behind).pitch>1);
  assert.ok(passBy(you,ahead).pitch<1);
  assert.equal(passBy(you,behind).gain,passBy(you,ahead).gain);
  assert.ok(passBy(you,{...rival,heading:-.3}).pitch>1);
  assert.ok(passBy(you,{...rival,heading:.3}).pitch<1);
});

test('distant engines darken and disappear at the same boundary as cars',()=>{
  const near=passBy(you,rival);
  const far=passBy(you,{...rival,d:you.d+72});
  assert.ok(near.hz>far.hz&&near.gain>far.gain&&far.gain>0);
  assert.equal(passBy(you,{...rival,d:you.d+86}),null);
  assert.equal(passBy({...you,d:clearAt-5},{...rival,d:clearAt}),null);
});
