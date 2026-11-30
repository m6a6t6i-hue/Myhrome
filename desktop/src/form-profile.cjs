"use strict";
const fs=require("node:fs"),path=require("node:path");
const keys=["given-name","family-name","email","tel","organization","address-line1","address-line2","address-level1","address-level2","postal-code","country-name"];
function normalize(input){const p={};for(const k of keys){if(typeof input?.[k]==="string"){const v=input[k].trim().slice(0,512);if(v&&!v.includes("\0"))p[k]=v;}}return p;}
function expanded(input){const p=normalize(input);p.name=[p["given-name"],p["family-name"]].filter(Boolean).join(" ");p["street-address"]=[p["address-line1"],p["address-line2"]].filter(Boolean).join(", ");return p;}
function read(file,storage){if(!storage.isEncryptionAvailable())throw Error("Encryption unavailable");if(!fs.existsSync(file))return {};if(fs.statSync(file).size>65536)throw Error("Invalid profile");return normalize(JSON.parse(storage.decryptString(fs.readFileSync(file))));}
function write(file,storage,input){if(!storage.isEncryptionAvailable())throw Error("Encryption unavailable");const p=normalize(input);if(!Object.keys(p).length){fs.rmSync(file,{force:true});return;}const tmp=file+".tmp";try{fs.writeFileSync(tmp,storage.encryptString(JSON.stringify(p)),{mode:0o600});fs.renameSync(tmp,file);}finally{fs.rmSync(tmp,{force:true});}}
module.exports={keys,normalize,expanded,read,write};
