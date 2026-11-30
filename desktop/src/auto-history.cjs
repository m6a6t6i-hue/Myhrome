"use strict";
const auto=require("./auto-sync.cjs"),library=require("./library-sync.cjs"),history=require("./history-io.cjs");
const KIND="library-auto-history-v1",scope={kind:KIND,bookmarks:false,history:true};
function valid(c){return c?.kind===KIND&&c.bookmarks===false&&c.history===true;}
function eligible(entries,since,deleted,now=Date.now()){
 if(!Number.isSafeInteger(since)||since<=0||since>now||!Array.isArray(deleted)||deleted.length>5000||deleted.some(x=>typeof x!=="string"||!/^[a-f0-9]{64}$/.test(x)))throw Error("Invalid history sync state");
 const blocked=new Set(deleted);return entries.filter(x=>x&&Number.isSafeInteger(x.time)&&x.time>=since&&x.time<=now&&!blocked.has(auto.hash(x.url)));
}
function payload(store){return library.payload({bookmarks:[],history:eligible(store.history,store.autoHistorySince,store.autoHistoryDeleted||[])},scope);}
function merge(store,data){if(data?.t!=="library-data"||Object.hasOwn(data,"bookmarks")||!Array.isArray(data.history)||data.history.length>300||Buffer.byteLength(JSON.stringify(data))>4*1024*1024)throw Error("Invalid history payload");const filtered=eligible(data.history,store.autoHistorySince,store.autoHistoryDeleted||[]);return library.merge(store,{t:"library-data",history:filtered},scope);}
module.exports={KIND,scope,valid,eligible,payload,merge};
