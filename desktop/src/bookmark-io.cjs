"use strict";
const {httpURL}=require("./core.cjs");
const LIMIT=1000,MAX=4*1024*1024;
function decode(s){return s.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/gi,(m,k)=>{if(k[0]==="#"){let n=k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):m;}return {amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "}[k.toLowerCase()]??m;});}
function parse(html){
 if(typeof html!=="string"||Buffer.byteLength(html,"utf8")>MAX)throw Error("Bookmark file too large");
 const out=[],seen=new Set();
 const cleaned=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"");
 for(const m of cleaned.matchAll(/<a\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/a\s*>/gi)){
  const h=/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/i.exec(m[1]);
  if(!h)continue;
  const url=httpURL(decode(h[1]??h[2]??h[3]).trim());
  if(!url||seen.has(url))continue;
  seen.add(url);out.push({url,title:decode(m[2].replace(/<[^>]*>/g,"")).trim().slice(0,512)||url});
  if(out.length>=LIMIT)break;
 }return out;
}
function merge(existing,incoming){const result=existing.slice(),seen=new Set(result.map(x=>httpURL(x.url)).filter(Boolean));for(const b of incoming){if(result.length>=LIMIT)break;if(!seen.has(b.url)){result.push(b);seen.add(b.url);}}return result;}
function escape(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function serialize(bookmarks){return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n'+bookmarks.filter(b=>httpURL(b.url)).map(b=>'    <DT><A HREF="'+escape(b.url)+'">'+escape(b.title||b.url)+'</A>').join("\n")+'\n</DL><p>\n';}
module.exports={parse,merge,serialize,LIMIT,MAX};
