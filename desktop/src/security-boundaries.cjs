"use strict";
const {httpURL}=require("./core.cjs");
function originOf(url){const u=httpURL(url);return u?new URL(u).origin:null;}
function sameOrigin(a,b){const x=originOf(a);return x!==null&&x===originOf(b);}
function permissionKey(priv,id,permission,url){const origin=originOf(url);if(!origin||typeof permission!=="string"||!permission)return null;return JSON.stringify([priv?"private":"normal",priv?id:0,permission,origin]);}
function isNoteFrame(note,url,top){return !!top&&typeof note==="string"&&/^[\w-]{1,64}$/.test(note)&&url==="myhrome://note/#"+note;}
function securePermissionOrigin(page,request){const o=originOf(request);return !!o&&o.startsWith("https://")&&sameOrigin(page,o);}
function permissionTypes(permission,types){if(permission==="geolocation")return ["location"];if(permission!=="media"||!Array.isArray(types)||!types.length||types.some(t=>t!=="audio"&&t!=="video"))return null;return [...new Set(types)].sort();}
function documentPermissionKey(id,epoch,type,url){const o=originOf(url);return o?JSON.stringify([id,epoch,type,o]):null;}
module.exports={originOf,sameOrigin,permissionKey,isNoteFrame,securePermissionOrigin,permissionTypes,documentPermissionKey};
