"use strict";
const {httpURL}=require("./core.cjs");
const LIMIT=1000,MAX=4*1024*1024;
function decode(s){return s.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/gi,(m,k)=>{if(k[0]==="#"){let n=k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):m;}return {amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "}[k.toLowerCase()]??m;});}
function parse(html){
 if(typeof html!=="string"||Buffer.byteLength(html,"utf8")>MAX)throw Error("Bookmark file too large");
 const out=[],seen=new Set();
 const cleaned=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"");
 const stack=[];let pending="";
 const token=/<h3\b[^>]*>([\s\S]*?)<\/h3\s*>|<a\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/a\s*>|<(\/?)dl\b[^>]*>/gi;
 for(const m of cleaned.matchAll(token)){
  if(m[1]!==undefined){pending=decode(m[1].replace(/<[^>]*>/g,"")).trim().replace(/\//g,"／").slice(0,100);continue;}
  if(m[4]!==undefined){if(m[4])stack.pop();else{stack.push(pending);pending="";}continue;}
  const h=/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/i.exec(m[2]);pending="";
  if(!h)continue;
  const url=httpURL(decode(h[1]??h[2]??h[3]).trim());
  if(!url||seen.has(url))continue;
  seen.add(url);const b={url,title:decode(m[3].replace(/<[^>]*>/g,"")).trim().slice(0,512)||url};
  const folder=stack.filter(Boolean).slice(0,16).join("/").slice(0,512);if(folder)b.folder=folder;out.push(b);
  if(out.length>=LIMIT)break;
 }return out;
}
function merge(existing,incoming){const result=existing.slice(),seen=new Set(result.map(x=>httpURL(x.url)).filter(Boolean));for(const b of incoming){if(result.length>=LIMIT)break;if(!seen.has(b.url)){result.push(b);seen.add(b.url);}}return result;}
function escape(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function serialize(bookmarks){
 const tree=()=>({links:[],children:new Map()}),root=tree();
 for(const b of bookmarks){if(!httpURL(b.url))continue;let n=root;for(const f of String(b.folder||"").split("/").map(x=>x.trim()).filter(Boolean).slice(0,16)){if(!n.children.has(f))n.children.set(f,tree());n=n.children.get(f);}n.links.push(b);}
 function emit(n,depth){const pad="    ".repeat(depth),out=[];for(const b of n.links)out.push(pad+'<DT><A HREF="'+escape(b.url)+'">'+escape(b.title||b.url)+'</A>');for(const [f,c] of n.children){out.push(pad+'<DT><H3>'+escape(f)+'</H3>',pad+'<DL><p>',...emit(c,depth+1),pad+'</DL><p>');}return out;}
 return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n'+emit(root,1).join("\n")+'\n</DL><p>\n';
}
module.exports={parse,merge,serialize,LIMIT,MAX};
