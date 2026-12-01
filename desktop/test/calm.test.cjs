'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{later}=require('../../shared/calm.cjs');
test('idle work rechecks interaction when idle callback arrives after a scroll starts',()=>{
 const old=Date.now;let time=1000,called=0;Date.now=()=>time;
 const events={},timers=[],idle=[],w={addEventListener:(name,fn)=>events[name]=fn,setTimeout:(fn,delay)=>(timers.push({fn,delay}),timers.length),requestIdleCallback:fn=>idle.push(fn)};
 try{
  later(w,()=>called++,0);timers.shift().fn();assert.equal(idle.length,1);
  events.touchstart();idle.shift()({didTimeout:true,timeRemaining:()=>0});assert.equal(called,0);
  assert.equal(timers[0].delay,300);time+=300;timers.shift().fn();idle.shift()({didTimeout:false,timeRemaining:()=>5});assert.equal(called,1);
 }finally{Date.now=old;}
});
test('idle work yields when the browser has almost no frame budget',()=>{
 const timers=[],idle=[],w={addEventListener(){},setTimeout:(fn,delay)=>(timers.push({fn,delay}),timers.length),requestIdleCallback:fn=>idle.push(fn)};
 let called=0;later(w,()=>called++,0);timers.shift().fn();idle.shift()({didTimeout:false,timeRemaining:()=>1});assert.equal(called,0);assert.equal(timers[0].delay,32);timers.shift().fn();idle.shift()({didTimeout:true,timeRemaining:()=>0});assert.equal(called,1);
});
