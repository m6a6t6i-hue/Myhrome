"use strict";
const {httpURL}=require("./core.cjs"),LIMIT=32;
const noteId=u=>typeof u==="string"?(/^myhrome:\/\/note\/#([\w-]{1,64})$/.exec(u)?.[1]||null):null;
function accepted(url,notes){const id=noteId(url);return !!httpURL(url)||!!(id&&notes&&Object.hasOwn(notes,id)&&typeof notes[id]==="string");}
function snapshot(tabs,active,notes){const saved=Array.from(tabs).filter(t=>!t.priv&&accepted(t.url,notes)).slice(0,LIMIT);return {session:saved.map(t=>t.url),active:Math.max(0,saved.findIndex(t=>t.id===active))};}
function restore(urls,active,notes){if(!Array.isArray(urls))return {session:[],active:0};const entries=urls.map((url,i)=>({url,i})).filter(x=>accepted(x.url,notes)).slice(0,LIMIT);let selected=entries.findIndex(x=>x.i===active);if(selected<0)selected=0;return {session:entries.map(x=>x.url),active:selected};}
module.exports={LIMIT,snapshot,restore};
