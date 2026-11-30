"use strict";
const crypto=require("node:crypto"),{httpURL}=require("./core.cjs"),library=require("./library-sync.cjs"),pairing=require("./pairing.cjs");
const KIND="library-auto-v1",CAP=5000;
const scope={kind:KIND,bookmarks:true,history:false};
function hash(url){const u=httpURL(url);return u?crypto.createHash("sha256").update(u).digest("hex"):null;}
function valid(offer){return offer?.kind===KIND&&offer.bookmarks===true&&offer.history===false;}
function allowed(enabled,ready,p,offer){return enabled===true&&ready===true&&valid(offer)&&pairing.autoAllows(p,scope);}
function suppress(list,url){const key=hash(url);if(!key||list.includes(key))return list.slice();if(list.length>=CAP)throw Error("Suppression list full");return [...list,key];}
function restore(list,url){const key=hash(url);return list.filter(x=>x!==key);}
function merge(store,payload,deleted){if(!Array.isArray(deleted)||deleted.length>CAP||deleted.some(x=>typeof x!=="string"||!/^[a-f0-9]{64}$/.test(x)))throw Error("Invalid suppression list");if(payload?.t!=="library-data"||!Array.isArray(payload.bookmarks)||payload.bookmarks.length>1000||Object.hasOwn(payload,"history")||Buffer.byteLength(JSON.stringify(payload))>4*1024*1024)throw Error("Invalid auto data");const blocked=new Set(deleted);return library.merge(store,{t:"library-data",bookmarks:payload.bookmarks.filter(x=>!blocked.has(hash(x?.url)))},scope);}
function choose(devices,pairs,me,offset){const ids=new Set(pairs.filter(p=>pairing.autoAllows(p,scope)).map(p=>p.id));const found=devices.filter(d=>ids.has(d.id)&&me<d.id).sort((a,b)=>a.id.localeCompare(b.id));return found.length?found[offset%found.length]:null;}
module.exports={KIND,scope,CAP,valid,allowed,hash,suppress,restore,merge,choose};
