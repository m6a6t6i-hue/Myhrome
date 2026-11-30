"use strict";
const fs=require("node:fs"),crypto=require("node:crypto");
const PAIR="library-pair-v1",TRUSTED="library-paired-v1",DEVICE="device-pair-v1";
function deviceScope(o){return o?.kind===DEVICE&&typeof o.bookmarks==="boolean"&&typeof o.history==="boolean"?{bookmarks:o.bookmarks,history:o.history}:null;}
const validId=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
const validSecret=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const hmac=(key,message)=>crypto.createHmac("sha256",key).update(message).digest("hex");
function derive(key,id){return hmac(key,"myhrome-pair-v1:"+id);}
function proof(secret,key,id,role,c){if(!validSecret(secret)||!["sender","receiver"].includes(role))throw Error("Invalid pair");return hmac(Buffer.from(secret,"hex"),(c.kind==="remote-tab-list-v1"?"myhrome-remote-tab-list-v1:":c.kind==="library-auto-history-v1"?"myhrome-auto-history-v1:":c.kind==="library-auto-v1"?"myhrome-auto-v1:":"myhrome-paired-v1:")+key.toString("hex")+":"+id+":"+role+":"+(c.bookmarks?"1":"0")+(c.history?"1":"0"));}
function liveProof(secret,key,id,role){if(!validSecret(secret)||!["sender","receiver"].includes(role))throw Error("Invalid live pair");return hmac(Buffer.from(secret,"hex"),"myhrome-live-paired-v1:"+key.toString("hex")+":"+id+":"+role);}
function verify(value,expected){return validSecret(value)&&validSecret(expected)&&crypto.timingSafeEqual(Buffer.from(value,"hex"),Buffer.from(expected,"hex"));}
function allows(p,c){return !!p&&validSecret(p.secret)&&(!c.bookmarks||p.bookmarks===true)&&(!c.history||p.history===true);}
function autoAllows(p,c){return allows(p,c)&&(!c.bookmarks||p.autoBookmarks!==false)&&(!c.history||p.autoHistory!==false);}
function autoScope(p,c){if(!p||typeof c?.bookmarks!=="boolean"||typeof c?.history!=="boolean"||(c.bookmarks&&!p.bookmarks)||(c.history&&!p.history))throw Error("Invalid auto scope");return {...p,autoBookmarks:c.bookmarks,autoHistory:c.history};}
function normalize(p){if(!p||!validId(p.id)||!validSecret(p.secret)||typeof p.bookmarks!=="boolean"||typeof p.history!=="boolean")throw Error("Invalid pair");return {id:p.id,name:String(p.name||"Myhrome").slice(0,60),secret:p.secret,bookmarks:p.bookmarks===true,history:p.history===true,autoBookmarks:p.bookmarks===true&&p.autoBookmarks!==false,autoHistory:p.history===true&&p.autoHistory!==false};}
function create(file,storage){
 function read(){if(!storage.isEncryptionAvailable())throw Error("Encryption unavailable");if(!fs.existsSync(file))return [];if(fs.statSync(file).size>131072)throw Error("Invalid pairs");const rows=JSON.parse(storage.decryptString(fs.readFileSync(file)));if(!Array.isArray(rows)||rows.length>30)throw Error("Invalid pairs");return rows.map(normalize);}
 function write(rows){if(!storage.isEncryptionAvailable())throw Error("Encryption unavailable");const tmp=file+".tmp";try{fs.writeFileSync(tmp,storage.encryptString(JSON.stringify(rows)),{mode:0o600});fs.renameSync(tmp,file);}finally{fs.rmSync(tmp,{force:true});}}
 function get(id){return read().find(x=>x.id===id);}
 function put(peer,secret,c){const old=read(),prior=old.find(x=>x.id===peer.id),p=normalize({id:peer.id,name:peer.name,secret,...c,...(prior?{autoBookmarks:prior.bookmarks?prior.autoBookmarks:undefined,autoHistory:prior.history?prior.autoHistory:undefined}:{})}),rows=old.filter(x=>x.id!==p.id);if(rows.length>=30)throw Error("Too many devices");write([...rows,p]);}
 function setAuto(id,secret,c){const rows=read(),i=rows.findIndex(x=>x.id===id&&x.secret===secret);if(i<0)throw Error("Pair changed");rows[i]=autoScope(rows[i],c);write(rows);}
 function remove(id){write(read().filter(x=>x.id!==id));}
 return {read,get,put,remove,setAuto};
}
module.exports={PAIR,TRUSTED,DEVICE,deviceScope,derive,proof,liveProof,verify,allows,autoAllows,autoScope,create,validId,validSecret};
