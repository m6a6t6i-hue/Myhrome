"use strict";
const crypto=require("node:crypto"),pairing=require("./pairing.cjs");
const TTL=120000;
function parse(value){if(typeof value!=="string"||value.length>170)return null;const m=/^myhrome-pair-v1:([A-Za-z0-9_-]{1,100}):([a-f0-9]{32})$/.exec(value);return m&&m[0]===value?{id:m[1],token:m[2]}:null;}
function invitation(id,now=Date.now()){if(!pairing.validId(id))throw Error("Invalid device");const token=crypto.randomBytes(16).toString("hex");return {token,text:"myhrome-pair-v1:"+id+":"+token,expires:now+TTL};}
function valid(inv,token,now=Date.now()){return !!inv&&typeof token==="string"&&token.length===32&&/^[a-f0-9]{32}$/.test(token)&&now<inv.expires&&crypto.timingSafeEqual(Buffer.from(token,"hex"),Buffer.from(inv.token,"hex"));}
function image(text){if(!parse(text))throw Error("Invalid invitation");const q=require("qrcode-generator")(0,"M");q.addData(text,"Byte");q.make();return q.createDataURL(6,24);}
module.exports={TTL,parse,invitation,valid,image};
