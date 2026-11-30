"use strict";
// Search only the current privacy context. Never persist search terms.
function fold(value){return String(value??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/ł/g,"l");}
function search(tabs,current,query){
 if(!current||typeof query!=="string"||query.length>256)return [];
 const words=fold(query).trim().split(/\s+/).filter(Boolean);
 return Array.from(tabs).filter(t=>!!t.priv===!!current.priv&&words.every(w=>fold((t.title||"")+" "+(t.note?"":t.url||"")).includes(w))).map(t=>({id:t.id,title:String(t.title||""),url:t.note?"":String(t.url||""),active:t.id===current.id}));
}
function canOpen(current,target){return !!current&&!!target&&!!current.priv===!!target.priv;}
module.exports={search,canOpen};
