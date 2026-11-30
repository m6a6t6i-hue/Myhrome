"use strict";
const crypto=require("node:crypto"),pairing=require("./pairing.cjs"),auto=require("./auto-sync.cjs"),history=require("./auto-history.cjs");
const CAP=60;
function key(pair,scope){if(!pairing.validId(pair?.id)||!pairing.allows(pair,scope)||!(auto.valid(scope)||history.valid(scope)))throw Error("Invalid sync scope");return crypto.createHmac("sha256",Buffer.from(pair.secret,"hex")).update("myhrome-sync-received:"+pair.id+":"+scope.kind).digest("hex");}
function clean(value,now=Date.now()){if(!Array.isArray(value))return [];const seen=new Set();return value.filter(x=>x&&typeof x.key==="string"&&/^[a-f0-9]{64}$/.test(x.key)&&Number.isSafeInteger(x.time)&&x.time>0&&x.time<=now&&!seen.has(x.key)&&seen.add(x.key)).sort((a,b)=>a.time-b.time).slice(-CAP).map(({key,time})=>({key,time}));}
function last(value,pair,scope,now=Date.now()){return clean(value,now).find(x=>x.key===key(pair,scope))?.time||0;}
function received(value,pair,scope,now=Date.now()){const k=key(pair,scope);return [...clean(value,now).filter(x=>x.key!==k),{key:k,time:now}].slice(-CAP);}
function candidates(pairs,scopes,enabled,request,me){return pairs.flatMap(pair=>scopes.filter(scope=>enabled(scope)&&pairing.autoAllows(pair,scope)&&(request?pair.id===request.id&&scope.kind===request.kind:me<pair.id)).map(scope=>({pair,scope})));}
module.exports={clean,last,received,candidates};
