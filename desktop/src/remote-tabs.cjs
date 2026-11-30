"use strict";
const {httpURL}=require("./core.cjs"),pairing=require("./pairing.cjs");
const KIND="remote-tab-list-v1",scope={kind:KIND,bookmarks:false,history:false},LIMIT=32,MAX=256*1024;
function valid(c){return c?.kind===KIND&&c.bookmarks===false&&c.history===false;}
function allowed(p,c){return valid(c)&&pairing.validId(p?.id)&&pairing.validSecret(p?.secret);}
function item(t){if(!t||typeof t.url!=="string"||t.url.length>4096)return null;const url=httpURL(t.url);if(!url||url.length>4096)return null;const title=typeof t.title==="string"?t.title.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,160):"";return {url,title:title||url.slice(0,160)};}
function snapshot(tabs){const rows=[];for(const t of tabs){if(!t||t.priv||t.note)continue;const x=item(t);if(x)rows.push(x);if(rows.length>=LIMIT)break;}return rows;}
function validate(rows){if(!Array.isArray(rows)||rows.length>LIMIT||Buffer.byteLength(JSON.stringify(rows))>MAX)throw Error("Invalid tab list");return rows.map(r=>{const x=item(r);if(!x||Object.keys(r).some(k=>k!=="url"&&k!=="title")||typeof r.title!=="string")throw Error("Invalid tab");return x;});}
module.exports={KIND,scope,valid,allowed,snapshot,validate};
