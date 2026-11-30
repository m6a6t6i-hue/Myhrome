"use strict";
function clean(value){if(typeof value!=="string")return "";const name=value.trim();return name.length<=40&&!/[\p{Cc}\p{Cf}]/u.test(name)?name:"";}
function nameOf(t){return t&&!t.priv&&!t.pinned?clean(t.groupName):"";}
function encode(t){const name=nameOf(t);return name?{url:t.url,name,collapsed:t.groupCollapsed===true}:null;}
function decode(url,value){if(!value||value.url!==url)return null;const name=clean(value.name);return name?{url,name,collapsed:value.collapsed===true}:null;}
function order(iterable){const all=Array.from(iterable),out=all.filter(t=>t.pinned),seen=new Set();for(const t of all){if(t.pinned)continue;const name=nameOf(t);if(!name){out.push(t);continue;}if(seen.has(name))continue;seen.add(name);for(const member of all)if(nameOf(member)===name){member.groupCollapsed=t.groupCollapsed===true;out.push(member);}}return out;}
module.exports={clean,encode,decode,order};
