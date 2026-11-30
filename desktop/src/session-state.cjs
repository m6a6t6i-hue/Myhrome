"use strict";
const {httpURL}=require("./core.cjs"),LIMIT=32;
const noteId=u=>typeof u==="string"?(/^myhrome:\/\/note\/#([\w-]{1,64})$/.exec(u)?.[1]||null):null;
function accepted(url,notes){const id=noteId(url);return !!httpURL(url)||!!(id&&notes&&Object.hasOwn(notes,id)&&typeof notes[id]==="string");}
function snapshot(tabs,active,notes){const saved=Array.from(tabs).filter(t=>!t.priv&&accepted(t.url,notes)).slice(0,LIMIT);return {session:saved.map(t=>t.url),active:Math.max(0,saved.findIndex(t=>t.id===active)),pinned:saved.map(t=>t.pinned===true?t.url:null)};}
function restore(urls,active,notes,pinned){if(!Array.isArray(urls))return {session:[],active:0,pinned:[]};const entries=urls.map((url,i)=>({url,i})).filter(x=>accepted(x.url,notes)).slice(0,LIMIT);let selected=entries.findIndex(x=>x.i===active);if(selected<0)selected=0;return {session:entries.map(x=>x.url),active:selected,pinned:entries.map(x=>Array.isArray(pinned)&&pinned[x.i]===x.url?x.url:null)};}
module.exports={LIMIT,snapshot,restore};
