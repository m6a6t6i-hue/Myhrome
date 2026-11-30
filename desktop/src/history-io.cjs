"use strict";
const {httpURL}=require("./core.cjs");
const LIMIT=300,MAX=4*1024*1024;
function parse(text){
 if(typeof text!=="string"||Buffer.byteLength(text,"utf8")>MAX)throw Error("Invalid history");
 const obj=JSON.parse(text.replace(/^\uFEFF/,"")),items=Array.isArray(obj)?obj:obj?.["Browser History"]??obj?.history;
 if(!Array.isArray(items))throw Error("Invalid history");
 const map=new Map();
 for(const r of items){if(!r||typeof r!=="object")continue;const url=httpURL(r.url);if(!url)continue;
 const t=typeof r.time_usec==="number"?r.time_usec/1000:typeof r.time==="number"?r.time:0;
 const time=Number.isFinite(t)&&t>=0&&t<=Date.now()+86400000?Math.floor(t):0;
 const old=map.get(url);if(!old||old.time<time)map.set(url,{url,title:typeof r.title==="string"?r.title.slice(0,512)||url:url,time});}
 return [...map.values()].sort((a,b)=>b.time-a.time).slice(0,LIMIT);
}
function merge(existing,incoming){const next=existing.slice(),seen=new Set(next.map(r=>httpURL(r.url)));for(const r of incoming){if(next.length>=LIMIT)break;if(!seen.has(r.url)){next.push(r);seen.add(r.url);}}return next;}
function serialize(history){return JSON.stringify({format:"myhrome-history",history},null,2)+"\n";}
module.exports={parse,merge,serialize,MAX,LIMIT};
