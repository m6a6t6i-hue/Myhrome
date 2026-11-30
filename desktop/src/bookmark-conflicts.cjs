"use strict";
const {httpURL}=require("./core.cjs"),lib=require("./library-sync.cjs"),auto=require("./auto-sync.cjs");
const CAP=100,crypto=require("node:crypto");
const validDecision=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
function decisions(value){return Array.isArray(value)?[...new Set(value.filter(validDecision))].slice(-CAP):[];}
function fingerprint(c){return crypto.createHash("sha256").update(JSON.stringify([c.peer,c.url,c.before.title,c.before.folder,c.after.title,c.after.folder])).digest("hex");}
function remember(value,c){const id=fingerprint(c);return [...decisions(value).filter(x=>x!==id),id].slice(-CAP);}
function fields(b){return {title:String(b.title||b.url),folder:String(b.folder||"")};}
function same(a,b){return !!a&&!!b&&a.title===b.title&&a.folder===b.folder;}
function conflicts(local,payload,deleted,peer){
 const index=new Map(local.map(b=>[httpURL(b.url),b])),blocked=new Set(deleted),out=[];
 for(const remote of lib.entries(payload.bookmarks,false)){
  const item=index.get(remote.url);if(!item||blocked.has(auto.hash(remote.url)))continue;
  const before=fields(item),after=fields(remote);
  if(!same(before,after))out.push({peer:peer.id,name:peer.name,url:remote.url,before,after});
 }
 return out.slice(0,CAP);
}
function key(c){return JSON.stringify([c.peer,c.url]);}
function signature(c){return JSON.stringify([c.before,c.after]);}
function create(){
 const rows=new Map(),ignored=new Map();
 function observe(local,payload,deleted,peer,saved=[]){
  const known=new Set(decisions(saved));
  const fresh=conflicts(local,payload,deleted,peer);
  for(const [k,c] of rows)if(c.peer===peer.id)rows.delete(k);
  for(const c of fresh){const k=key(c);if(known.has(fingerprint(c))||ignored.get(k)===signature(c))continue;ignored.delete(k);if(rows.size<CAP)rows.set(k,c);}
 }
 function current(c,local){return same(c.before,fieldsOrNull(local.find(x=>httpURL(x.url)===c.url)));}
 function fieldsOrNull(b){return b?fields(b):null;}
 function list(local,allowed){return [...rows.values()].filter(c=>current(c,local)&&allowed(c.peer));}
 function dismiss(c){const k=key(c);if(rows.get(k)!==c)return false;rows.delete(k);if(ignored.size>=CAP)ignored.delete(ignored.keys().next().value);ignored.set(k,signature(c));return true;}
 function resolve(c,local,allowed){if(rows.get(key(c))!==c||!allowed(c.peer)||!current(c,local))return null;return local.map(b=>httpURL(b.url)===c.url?{...b,...c.after}:b);}
 return {observe,list,dismiss,resolve,current:(c,local)=>rows.get(key(c))===c&&current(c,local)};
}
module.exports={create,conflicts,decisions,remember};
