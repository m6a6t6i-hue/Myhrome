"use strict";
const fs=require("node:fs"),crypto=require("node:crypto");
const PAIR="library-pair-v1",TRUSTED="library-paired-v1",DEVICE="device-pair-v1";
function deviceScope(o){return o?.kind===DEVICE&&typeof o.bookmarks==="boolean"&&typeof o.history==="boolean"?{bookmarks:o.bookmarks,history:o.history}:null;}
const validId=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
const validSecret=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const hmac=(key,message)=>crypto.createHmac("sha256",key).update(message).digest("hex");
function derive(key,id){return hmac(key,"myhrome-pair-v1:"+id);}
function proof(secret,key,id,role,c){if(!validSecret(secret)||!["sender","receiver"].includes(role))throw Error("Invalid pair");return hmac(Buffer.from(secret,"hex"),(c.kind==="library-auto-history-v1"?"myhrome-auto-history-v1:":c.kind==="library-auto-v1"?"myhrome-auto-v1:":"myhrome-paired-v1:")+key.toString("hex")+":"+id+":"+role+":"+(c.bookmarks?"1":"0")+(c.history?"1":"0"));}
function liveProof(secret,key,id,role){if(!validSecret(secret)||!["sender","receiver"].includes(role))throw Error("Invalid live pair");return hmac(Buffer.from(secret,"hex"),"myhrome-live-paired-v1:"+key.toString("hex")+":"+id+":"+role);}
function verify(value,expected){return validSecret(value)&&validSecret(expected)&&crypto.timingSafeEqual(Buffer.from(value,"hex"),Buffer.from(expected,"hex"));}
function allows(p,c){return !!p&&validSecret(p.secret)&&(!c.bookmarks||p.bookmarks===true)&&(!c.history||p.history===true);}
function normalize(p){if(!p||!validId(p.id)||!validSecret(p.secret)||typeof p.bookmarks!=="boolean"||typeof p.history!=="boolean")throw Error("Invalid pair");return {id:p.id,name:String(p.name||"Myhrome").slice(0,60),secret:p.secret,bookmarks:p.bookmarks===true,history:p.history===true};}
function create(file,storage){
 function read(){if(!storage.isEncryptionAvailable())throw Error("Encryption unavailable");if(!fs.existsSync(file))return [];if(fs.statSync(file).size>131072)throw Error("Invalid pairs");const rows=JSON.parse(storage.decryptString(fs.readFileSync(file)));if(!Array.isArray(rows)||rows.length>30)throw Error("Invalid pairs");return rows.map(normalize);}
 function write(rows){if(!storage.isEncryptionAvailable())throw Error("Encryption unavailable");const tmp=file+".tmp";try{fs.writeFileSync(tmp,storage.encryptString(JSON.stringify(rows)),{mode:0o600});fs.renameSync(tmp,file);}finally{fs.rmSync(tmp,{force:true});}}
 function get(id){return read().find(x=>x.id===id);}
 function put(peer,secret,c){const p=normalize({id:peer.id,name:peer.name,secret,...c}),rows=read().filter(x=>x.id!==p.id);if(rows.length>=30)throw Error("Too many devices");write([...rows,p]);}
 function remove(id){write(read().filter(x=>x.id!==id));}
 return {read,get,put,remove};
}
module.exports={PAIR,TRUSTED,DEVICE,deviceScope,derive,proof,liveProof,verify,allows,create,validId,validSecret};
