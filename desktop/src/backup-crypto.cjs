"use strict";
const crypto=require("node:crypto"),{promisify}=require("node:util"),derive=promisify(crypto.pbkdf2);
const MAGIC=Buffer.from("MYHBK001"),MAX=4*1024*1024,HEADER=36,ROUNDS=600000;
function password(p){if(typeof p!=="string"||p.length<12||p.length>128||p.includes("\0")||Buffer.from(p,"utf8").toString("utf8")!==p)throw Error("Invalid password");return Buffer.from(p,"utf8");}
async function key(p,salt){const bytes=password(p);try{return await derive(bytes,salt,ROUNDS,32,"sha256");}finally{bytes.fill(0);}}
async function encrypt(text,p){if(typeof text!=="string"||Buffer.byteLength(text)>MAX)throw Error("Backup too large");const salt=crypto.randomBytes(16),iv=crypto.randomBytes(12),header=Buffer.concat([MAGIC,salt,iv]),k=await key(p,salt);try{const cipher=crypto.createCipheriv("aes-256-gcm",k,iv);cipher.setAAD(header);return Buffer.concat([header,cipher.update(text,"utf8"),cipher.final(),cipher.getAuthTag()]);}finally{k.fill(0);}}
async function decrypt(data,p){if(!Buffer.isBuffer(data)||data.length<HEADER+16||data.length>MAX+HEADER+16||!data.subarray(0,8).equals(MAGIC))throw Error("Invalid backup");const header=data.subarray(0,HEADER),k=await key(p,header.subarray(8,24));try{const d=crypto.createDecipheriv("aes-256-gcm",k,header.subarray(24));d.setAAD(header);d.setAuthTag(data.subarray(-16));return Buffer.concat([d.update(data.subarray(HEADER,-16)),d.final()]).toString("utf8");}finally{k.fill(0);}}
module.exports={encrypt,decrypt,password,MAX_FILE:MAX+HEADER+16};
