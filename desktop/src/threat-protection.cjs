"use strict";
const fs=require("node:fs/promises"),path=require("node:path"),{httpURL}=require("./core.cjs");
const SOURCE="https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-links-ACTIVE-NOW.txt";
const MAX=24*1024*1024,DAY=86400000,STALE=7*DAY;
function key(raw){const valid=httpURL(raw);if(!valid)return null;const u=new URL(valid);u.hash="";return u.href;}
function parse(text){const items=new Set();for(const line of text.split(/\r?\n/)){const v=line.trim();if(!/^https?:\/\//i.test(v))continue;const u=key(v);if(u)items.add(u);if(items.size>250000)throw Error("Threat list too large");}if(items.size<100)throw Error("Threat list incomplete");return items;}
const risky=new Set("exe msi msp msix appx appxbundle apk apks xapk aab bat cmd com scr pif cpl reg ps1 psm1 vbs vbe js jse wsf wsh hta jar lnk sh dmg pkg deb rpm iso img dll sys ocx chm url scf sct msc msi mst mht".split(" "));
function riskyFile(name,mime=""){if(/[\u202a-\u202e\u2066-\u2069]/.test(String(name||"")))return true;const n=String(name||"").normalize("NFKC").replace(/[\u202a-\u202e\u2066-\u2069]/g,"").trim().replace(/[. ]+$/g,"");const ext=n.toLowerCase().split(".").pop();return risky.has(ext)||/^(application\/(?:vnd\.android\.package-archive|x-msdownload|x-msi|x-dosexec|x-executable|x-sh|java-archive))(?:;|$)/i.test(String(mime).trim());}
function create(dir,changed=()=>{}){
 let entries=new Set(),updated=0,running=false,failed=false;
 const file=path.join(dir,"threat-list.txt");
 function info(){return {count:Date.now()-updated<=STALE?entries.size:0,updated,failed,running};}
 function matches(url){return !!updated&&Date.now()-updated<=STALE&&entries.has(key(url));}
 async function refresh(){
  if(running)return;running=true;failed=false;changed();
  try{
   if(!updated){try{const st=await fs.stat(file);if(st.size<=MAX&&Date.now()-st.mtimeMs<=STALE){entries=parse(await fs.readFile(file,"utf8"));updated=st.mtimeMs;changed();}}catch{}}
   if(updated&&Date.now()-updated<DAY)return;
   const r=await fetch(SOURCE,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000),headers:{"User-Agent":"Myhrome-threat-list"}});
   if(!r.ok||!r.body)throw Error("Threat list unavailable");
   const parts=[];let size=0;for await(const chunk of r.body){size+=chunk.length;if(size>MAX)throw Error("Threat list too large");parts.push(Buffer.from(chunk));}
   const body=Buffer.concat(parts).toString("utf8"),next=parse(body);
   const tmp=file+".tmp";try{await fs.writeFile(tmp,body,{mode:0o600});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
   entries=next;updated=Date.now();
  }catch{failed=true;}finally{running=false;changed();}
 }
 return {info,matches,refresh};
}
module.exports={key,parse,riskyFile,create};
