'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{later}=require('../../shared/media-calm.cjs');
test('Android external gesture gates work across frame ports, even after idle timeout',()=>{
 const {configureBackground,setExternalTouch,interactionDelay}=require('../../shared/media-calm.cjs');const old=Date.now;let time=1000;Date.now=()=>time;
 const events={},timers=[],idle=[],w={addEventListener:(name,fn)=>events[name]=fn,setTimeout:(fn,delay)=>(timers.push({fn,delay}),timers.length),requestIdleCallback:fn=>idle.push(fn)};
 try{configureBackground(w);let calls=0;later(w,()=>calls++);timers.shift().fn();setExternalTouch(w,true);idle.shift()({didTimeout:true,timeRemaining:()=>0});assert.equal(calls,0);time+=2000;assert.ok(interactionDelay(w)>0);setExternalTouch(w,false);assert.equal(interactionDelay(w),900);time+=1000;timers.shift().fn();idle.shift()({didTimeout:true,timeRemaining:()=>0});assert.equal(calls,0);timers.shift().fn();idle.shift()({didTimeout:false,timeRemaining:()=>8});assert.equal(calls,1);}finally{Date.now=old;}
});
