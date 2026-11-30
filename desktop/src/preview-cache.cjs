"use strict";
// Evict application-owned previews only; never modify a web document.
const LIMIT=8*1024*1024,AGE=5*60*1000;
const bytes=t=>typeof t.shot==="string"?t.shot.length*2:0;
function plan(tabs,active,now=Date.now(),limit=LIMIT,age=AGE){
 const list=Array.from(tabs),remove=[],seen=new Set();let total=list.reduce((n,t)=>n+bytes(t),0);
 const drop=t=>{if(!seen.has(t)&&bytes(t)){seen.add(t);remove.push(t);total-=bytes(t);}};
 for(const t of list)if(t.priv)drop(t);
 const candidates=list.filter(t=>t.id!==active&&!t.priv&&bytes(t)>0).sort((a,b)=>(a.previewAt||0)-(b.previewAt||0));
 for(const t of candidates)if(now-(t.previewAt||0)>=age)drop(t);
 for(const t of candidates)if(total>limit)drop(t);
 return remove;
}
module.exports={LIMIT,AGE,bytes,plan};
