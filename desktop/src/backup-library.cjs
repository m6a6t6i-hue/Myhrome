"use strict";
const lib=require("./library-sync.cjs");
function pack(store,includeHistory){return JSON.stringify({format:"myhrome-backup-v1",data:lib.payload(store,{bookmarks:true,history:includeHistory===true})});}
function unpack(text){const obj=JSON.parse(text);if(obj?.format!=="myhrome-backup-v1"||!obj.data||obj.data.t!=="library-data"||!Array.isArray(obj.data.bookmarks)||Object.keys(obj).length!==2||Object.keys(obj.data).some(k=>!["t","bookmarks","history"].includes(k)))throw Error("Invalid backup");const c={bookmarks:true,history:Object.hasOwn(obj.data,"history")};const cleaned=lib.merge({bookmarks:[],history:[]},obj.data,c);return lib.payload(cleaned,c);}
function merge(store,data){return lib.merge(store,data,{bookmarks:true,history:Object.hasOwn(data,"history")});}
module.exports={pack,unpack,merge};
