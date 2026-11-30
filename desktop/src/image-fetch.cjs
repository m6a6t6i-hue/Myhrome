"use strict";
const {httpURL}=require("./core.cjs");
const IMAGE=/^image\/[a-z0-9][a-z0-9.+-]{0,80}$/i;
async function readImage(fetch,url,{limit,timeout=20000,headers}={}){
 if(!httpURL(url)||!Number.isSafeInteger(limit)||limit<=0)throw Error("Invalid image request");
 const signal=AbortSignal.timeout(timeout);
 const r=await fetch(url,{headers,signal});
 const type=(r.headers.get("content-type")||"").split(";")[0].trim();
 const size=r.headers.get("content-length");
 if(!r.ok||!IMAGE.test(type)||(size!==null&&(!/^\d+$/.test(size)||Number(size)>limit))||!r.body){try{await r.body?.cancel();}catch{}throw Error("Invalid image response");}
 const reader=r.body.getReader(),chunks=[];let total=0;
 try{while(true){signal.throwIfAborted();const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit)throw Error("Image too large");chunks.push(Buffer.from(value));}signal.throwIfAborted();return {type,bytes:Buffer.concat(chunks,total)};}
 catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
}
module.exports={readImage};
