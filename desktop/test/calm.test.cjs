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

test('Android admission gate spaces simultaneous background jobs',()=>{
 const {configureBackground}=require('../../shared/calm.cjs');const old=Date.now;let time=1000;Date.now=()=>time;
 const events={},timers=[],idle=[],w={addEventListener:(name,fn)=>events[name]=fn,setTimeout:(fn,delay)=>(timers.push({fn,delay}),timers.length),requestIdleCallback:fn=>idle.push(fn)};
 const done=[];try{configureBackground(w);later(w,()=>done.push(1));later(w,()=>done.push(2));timers.shift().fn();timers.shift().fn();idle.shift()({didTimeout:false,timeRemaining:()=>10});idle.shift()({didTimeout:false,timeRemaining:()=>10});assert.deepEqual(done,[1]);assert.ok(timers[0].delay>=16);time+=timers[0].delay;timers.shift().fn();idle.shift()({didTimeout:false,timeRemaining:()=>10});assert.deepEqual(done,[1,2]);}finally{Date.now=old;}
});

test('Android external gesture gates work across frame ports, even after idle timeout',()=>{
 const {configureBackground,setExternalTouch,interactionDelay}=require('../../shared/calm.cjs');const old=Date.now;let time=1000;Date.now=()=>time;
 const events={},timers=[],idle=[],w={addEventListener:(name,fn)=>events[name]=fn,setTimeout:(fn,delay)=>(timers.push({fn,delay}),timers.length),requestIdleCallback:fn=>idle.push(fn)};
 try{configureBackground(w);let calls=0;later(w,()=>calls++);timers.shift().fn();setExternalTouch(w,true);idle.shift()({didTimeout:true,timeRemaining:()=>0});assert.equal(calls,0);time+=2000;assert.ok(interactionDelay(w)>0);setExternalTouch(w,false);assert.equal(interactionDelay(w),900);time+=1000;timers.shift().fn();idle.shift()({didTimeout:true,timeRemaining:()=>0});assert.equal(calls,0);timers.shift().fn();idle.shift()({didTimeout:false,timeRemaining:()=>8});assert.equal(calls,1);}finally{Date.now=old;}
});
