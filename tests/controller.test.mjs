import test from 'node:test';
import assert from 'node:assert/strict';
import {axis,readPad} from '../src/controller.js';

const gamepad=(keys=[],axes=[0,0,0,0])=>({
  axes,buttons:Array.from({length:17},(_,i)=>({value:keys.includes(i)?1:0,pressed:keys.includes(i)}))
});

test('analog steering ignores drift, ramps gradually and always respects full lock',()=>{
  for(const v of [0,.12,-.127,NaN,undefined,Infinity])assert.equal(axis(v),0);
  assert.equal(axis(1),1);
  assert.equal(axis(-2),-1);
  assert.equal(axis(.65),-axis(-.65));
  assert.ok(axis(.44)<.44);
  for(let i=-99;i<=100;i++)assert.ok(axis(i/100)>=axis((i-1)/100));
  assert.equal(readPad(gamepad([14],[.62])).steer,-1);
  assert.equal(readPad(gamepad([15],[-.2])).steer,1);
});

test('a held button boosts continuously but emits a single menu action',()=>{
  const first=readPad(gamepad([0,7]));
  const repeat=readPad(gamepad([0,7]),first.mask);
  assert.ok(first.boost&&first.pressed(0)&&repeat.boost&&!repeat.pressed(0));
  const released=readPad(gamepad(),repeat.mask);
  assert.equal(released.boost,false);
  assert.equal(released.active,false);
  assert.ok(readPad(gamepad([0]),released.mask).pressed(0));
  assert.ok(readPad(gamepad([6])).brake);
  assert.ok(readPad(gamepad([1])).brake);
});
