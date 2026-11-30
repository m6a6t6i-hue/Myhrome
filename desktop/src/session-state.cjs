"use strict";
const {httpURL}=require("./core.cjs"),LIMIT=32,groups=require("./tab-groups.cjs");
const noteId=u=>typeof u==="string"?(/^myhrome:\/\/note\/#([\w-]{1,64})$/.exec(u)?.[1]||null):null;
function accepted(url,notes){const id=noteId(url);return !!httpURL(url)||!!(id&&notes&&Object.hasOwn(notes,id)&&typeof notes[id]==="string");}
function snapshot(tabs,active,notes){const saved=Array.from(tabs).filter(t=>!t.priv&&accepted(t.url,notes)).slice(0,LIMIT);return {session:saved.map(t=>t.url),active:Math.max(0,saved.findIndex(t=>t.id===active)),pinned:saved.map(t=>t.pinned===true?t.url:null),groups:saved.map(t=>groups.encode(t))};}
function restore(urls,active,notes,pinned,metadata){if(!Array.isArray(urls))return {session:[],active:0,pinned:[],groups:[]};const entries=urls.map((url,i)=>({url,i})).filter(x=>accepted(x.url,notes)).slice(0,LIMIT);let selected=entries.findIndex(x=>x.i===active);if(selected<0)selected=0;const pins=entries.map(x=>Array.isArray(pinned)&&pinned[x.i]===x.url?x.url:null);return {session:entries.map(x=>x.url),active:selected,pinned:pins,groups:entries.map((x,i)=>pins[i]?null:groups.decode(x.url,Array.isArray(metadata)?metadata[x.i]:null))};}
module.exports={LIMIT,snapshot,restore};
