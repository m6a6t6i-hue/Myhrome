"use strict";
const lib=require("./library-sync.cjs");
function pack(store,includeHistory){const data={t:"library-data",bookmarks:lib.entries(store.bookmarks,false,true)};if(includeHistory===true)data.history=lib.entries(store.history.slice(0,300),true);const text=JSON.stringify({format:"myhrome-backup-v1",data});if(Buffer.byteLength(text)>4*1024*1024)throw Error("Backup too large");return text;}
function unpack(text){const obj=JSON.parse(text);if(obj?.format!=="myhrome-backup-v1"||!obj.data||obj.data.t!=="library-data"||!Array.isArray(obj.data.bookmarks)||Object.keys(obj).length!==2||Object.keys(obj.data).some(k=>!["t","bookmarks","history"].includes(k)))throw Error("Invalid backup");const data={t:"library-data",bookmarks:lib.entries(obj.data.bookmarks,false,true)};if(Object.hasOwn(obj.data,"history"))data.history=lib.entries(obj.data.history,true);return data;}
function merge(store,data){const bookmarks=require("./bookmark-io.cjs").merge(store.bookmarks,lib.entries(data.bookmarks,false,true)),history=Object.hasOwn(data,"history")?require("./history-io.cjs").merge(store.history,lib.entries(data.history,true)):store.history;return {bookmarks,history,added:bookmarks.length-store.bookmarks.length+history.length-store.history.length};}
function counts(existing,incoming,limit){
 const {httpURL}=require("./core.cjs"),seen=new Set(existing.map(x=>httpURL(x.url)).filter(Boolean));
 let added=0,duplicates=0,limited=0;
 for(const x of incoming){if(seen.has(x.url)){duplicates++;continue;}seen.add(x.url);if(existing.length+added<limit)added++;else limited++;}
 return {added,duplicates,limited};
}
function preview(store,data){return {bookmarks:counts(store.bookmarks,data.bookmarks,Number.MAX_SAFE_INTEGER),history:counts(store.history,data.history||[],300)};}
module.exports={pack,unpack,merge,preview};
