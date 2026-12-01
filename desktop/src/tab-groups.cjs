"use strict";
function clean(value){if(typeof value!=="string")return "";const name=value.trim();return name.length<=40&&!/[\p{Cc}\p{Cf}]/u.test(name)?name:"";}
function nameOf(t){return t&&!t.priv&&!t.pinned?clean(t.groupName):"";}
function encode(t){const name=nameOf(t);return name?{url:t.url,name,collapsed:t.groupCollapsed===true}:null;}
function decode(url,value){if(!value||value.url!==url)return null;const name=clean(value.name);return name?{url,name,collapsed:value.collapsed===true}:null;}
function order(iterable){const all=Array.from(iterable),out=all.filter(t=>t.pinned),seen=new Set();for(const t of all){if(t.pinned)continue;const name=nameOf(t);if(!name){out.push(t);continue;}if(seen.has(name))continue;seen.add(name);for(const member of all)if(nameOf(member)===name){member.groupCollapsed=t.groupCollapsed===true;out.push(member);}}return out;}
// A center drop groups; an edge drop moves outside a group, unless between its own members.
function nextName(tabs,prefix){const names=new Set(tabs.map(nameOf));let n=1;while(names.has(prefix+" "+n))n++;return prefix+" "+n;}
function drop(tabs,source,target,zone,prefix){
 if(!tabs.includes(source)||source.priv||source.pinned||source===target||target&&(target.priv||target.pinned||!tabs.includes(target)))return null;
 if(!["center","before","after","end"].includes(zone)||zone!=="end"&&!target)return null;
 const all=tabs.filter(t=>t!==source),old=nameOf(source),name=nameOf(target);
 if(zone==="center"){
   const group=name||nextName(tabs,prefix);
   target.groupName=group;source.groupName=group;
   for(const t of tabs)if(nameOf(t)===group)t.groupCollapsed=false;
   const last=all.findLastIndex(t=>nameOf(t)===group);all.splice(last+1,0,source);
 }else{
   const same=!!old&&old===name;
   source.groupName=same?old:"";source.groupCollapsed=same&&target.groupCollapsed===true;
   let at=all.length;
   if(target){
     at=all.indexOf(target);
     if(!same&&name){const members=all.map((t,i)=>nameOf(t)===name?i:-1).filter(i=>i>=0);at=zone==="before"?members[0]:members.at(-1);}
     if(zone==="after")at++;
   }
   all.splice(at,0,source);
 }
 return order(all);
}
function rename(tabs,from,value){
 const to=clean(value),members=tabs.filter(t=>nameOf(t)===from);
 if(!clean(from)||!to||!members.length||to!==from&&tabs.some(t=>nameOf(t)===to))return false;
 for(const t of members)t.groupName=to;return true;
}
function ungroup(tabs,name){const members=tabs.filter(t=>nameOf(t)===name);if(!clean(name)||!members.length)return false;for(const t of members){t.groupName="";t.groupCollapsed=false;}return true;}
module.exports={clean,encode,decode,order,drop,nextName,rename,ungroup};
