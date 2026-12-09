import test from 'node:test';
import assert from 'node:assert/strict';
import {createActiveWait} from '../public/active-wait.js';

function rig(options={}){
 let time=0,serial=0,count=0;const scheduled=new Map(),past=[];
 const wait=createActiveWait({onReady:()=>{count++;options.onReady?.();},delay:options.delay??1800,now:()=>time,
  setTimer:(fn,ms)=>{const id=serial++;scheduled.set(id,{fn,due:time+ms});past.push(fn);return id;},
  clearTimer:id=>scheduled.delete(id)});
 const advance=ms=>{time+=ms;for(let safety=0;safety<100;safety++){
  const next=[...scheduled].find(([,t])=>t.due<=time);if(!next)return;
  scheduled.delete(next[0]);next[1].fn();
 }throw Error('timer did not settle');};
 return {wait,advance,past,scheduled,get ready(){return count;},get time(){return time;}};
}

test('active wait completes once after 1800ms of active time, never before start',()=>{
 const r=rig();r.advance(5000);assert.equal(r.ready,0);assert.equal(r.scheduled.size,0);
 r.wait.start();r.advance(1799);assert.equal(r.ready,0);r.advance(1);assert.equal(r.ready,1);
 r.advance(10000);assert.equal(r.ready,1);assert.equal(r.scheduled.size,0);
 r.wait.setPaused(true);r.wait.setPaused(false);r.advance(10000);assert.equal(r.ready,1);
});

test('portrait/settings suspension preserves elapsed progress across repeated renders and long pauses',()=>{
 const r=rig();r.wait.start();r.advance(600);r.wait.setPaused(true);
 assert.equal(r.scheduled.size,0);r.advance(60000);r.wait.setPaused(true);r.advance(5000);assert.equal(r.ready,0);
 r.wait.setPaused(false);r.wait.setPaused(false);r.advance(700);assert.equal(r.ready,0);
 r.wait.setPaused(true);r.advance(3600000);r.wait.setPaused(false);
 r.advance(499);assert.equal(r.ready,0);r.advance(1);assert.equal(r.ready,1);
});

test('a wait started while already paused receives its full duration on resume',()=>{
 const r=rig();r.wait.setPaused(true);r.wait.start();r.advance(10000);assert.equal(r.scheduled.size,0);
 r.wait.setPaused(false);r.advance(1799);assert.equal(r.ready,0);r.advance(1);assert.equal(r.ready,1);
});

test('pause and cancel invalidate callbacks already queued by the browser',()=>{
 const r=rig();r.wait.start();const first=r.past.at(-1);r.advance(800);r.wait.setPaused(true);
 r.advance(5000);first();assert.equal(r.ready,0);
 r.wait.setPaused(false);const resumed=r.past.at(-1);r.wait.cancel();r.advance(5000);resumed();first();assert.equal(r.ready,0);
 r.wait.start();r.advance(1800);assert.equal(r.ready,1);
});

test('a new start replaces the prior puzzle wait without inheriting its callback or elapsed time',()=>{
 const r=rig();r.wait.start();const old=r.past.at(-1);r.advance(1600);r.wait.start();
 r.advance(200);old();assert.equal(r.ready,0);r.advance(1599);assert.equal(r.ready,0);r.advance(1);assert.equal(r.ready,1);
});

test('an early timer delivery waits out the remaining active time',()=>{
 const r=rig();r.wait.start();const old=r.past.at(-1);r.scheduled.clear();r.advance(1000);old();
 assert.equal(r.ready,0);assert.equal(r.scheduled.size,1);r.advance(799);assert.equal(r.ready,0);r.advance(1);assert.equal(r.ready,1);
});

test('pausing at the deadline defers completion until the game is active again',()=>{
 const r=rig();r.wait.start();r.scheduled.clear();r.advance(1800);r.wait.setPaused(true);
 r.advance(1000);assert.equal(r.ready,0);r.wait.setPaused(false);assert.equal(r.ready,0);r.advance(0);assert.equal(r.ready,1);
});

test('onReady can start another independent wait without leaving a stale timer',()=>{
 let r;r=rig({delay:10,onReady:()=>{if(r.ready===1)r.wait.start();}});
 r.wait.start();r.advance(10);assert.equal(r.ready,1);r.advance(9);assert.equal(r.ready,1);r.advance(1);assert.equal(r.ready,2);
 assert.equal(r.scheduled.size,0);
});

test('cancel while paused stays cancelled after rotation and a later start is fresh',()=>{
 const r=rig();r.wait.start();r.advance(1200);r.wait.setPaused(true);r.wait.cancel();r.wait.setPaused(false);
 r.advance(10000);assert.equal(r.ready,0);assert.equal(r.scheduled.size,0);
 r.wait.start();r.advance(1800);assert.equal(r.ready,1);
});

test('zero delay remains asynchronous and invalid configuration is rejected',()=>{
 const r=rig({delay:0});r.wait.start();assert.equal(r.ready,0);r.advance(0);assert.equal(r.ready,1);
 assert.throws(()=>createActiveWait(),TypeError);
 for(const delay of [-1,Infinity,NaN])assert.throws(()=>createActiveWait({onReady(){},delay}),RangeError);
});
