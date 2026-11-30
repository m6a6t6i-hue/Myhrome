"use strict";
const RELEASE = "https://api.github.com/repos/m6a6t6i-hue/Myhrome/releases/tags/build-latest";
const PAGE = "https://myappz.kanik.dev/#pobierz";
const DOWNLOAD = "https://github.com/m6a6t6i-hue/Myhrome/releases/download/build-latest/";
const validAsset = a => a && a.state === "uploaded" && Number.isSafeInteger(a.size) && a.size > 0 && typeof a.digest === "string" && /^sha256:[a-f0-9]{64}$/i.test(a.digest);
function parts(v) {
  if (typeof v !== "string" || !/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(v)) throw Error("Invalid version");
  return v.split(".").map(Number);
}
function newer(remote, local) {
  const a = parts(remote), b = parts(local);
  for (let i=0;i<3;i++) if (a[i]!==b[i]) return a[i]>b[i];
  return false;
}
function releaseAsset(r) {
  if (!r || r.draft || r.tag_name !== "build-latest" || !Array.isArray(r.assets)) return null;
  const names=new Map();
  for(const a of r.assets){if(!a||typeof a.name!=="string")continue;names.set(a.name,names.has(a.name)?null:a);}
  let best=null;
  for(const [name,a] of names){
    const v=/^Myhrome-(\d{1,8}\.\d{1,8}\.\d{1,8})-Setup\.exe$/.exec(name)?.[1];
    if(!v||!validAsset(a)||!validAsset(names.get(name+".sha256")))continue;
    if(!best||newer(v,best.version))best={version:v,url:DOWNLOAD+name,digest:a.digest.toLowerCase()};
  }
  return best;
}
function releaseVersion(r){return releaseAsset(r)?.version??null;}
const MAX_RESPONSE=1024*1024;
async function readRelease(response){
 const size=response.headers.get("content-length");
 if(size!==null&&(!/^\d+$/.test(size)||Number(size)>MAX_RESPONSE)){await response.body?.cancel();throw Error("Response too large");}
 if(!response.body)throw Error("Missing response");
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_RESPONSE)throw Error("Response too large");chunks.push(Buffer.from(value));}return JSON.parse(Buffer.concat(chunks,total).toString("utf8"));}
 catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
}
async function check(local, request=fetch) {
  const r=await request(RELEASE,{headers:{"Accept":"application/vnd.github+json","User-Agent":"Myhrome-update-check"},signal:AbortSignal.timeout(8000),redirect:"error",cache:"no-store"});
  if(!r.ok) throw Error("HTTP "+r.status);
  const asset=releaseAsset(await readRelease(r));
  return !asset ? {status:"building"} : {status:newer(asset.version,local)?"available":"current",...asset};
}
module.exports={check,newer,releaseVersion,releaseAsset,PAGE};
