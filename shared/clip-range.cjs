'use strict';
function validClip(startMs,endMs){return Number.isSafeInteger(startMs)&&Number.isSafeInteger(endMs)&&startMs>=0&&endMs-startMs>=250&&endMs<=86400000;}
async function clipRequest(v,a,b,manifests){
 const startMs=Math.round(a*1000),endMs=Math.round(b*1000);
 if(!validClip(startMs,endMs)||v.mediaKeys)throw Error('invalid clip');
 const src=v.currentSrc||v.src||'',duration=v.duration;
 if(/^https?:\/\//i.test(src))return {url:src,startMs,endMs};
 const urls=[...new Set((await manifests()).filter(u=>typeof u==='string'&&/^https?:\/\//i.test(u)))].slice(0,8);
 if((v.currentSrc||v.src||'')!==src||v.duration!==duration||!v.isConnected||v.mediaKeys||!urls.length)throw Error('no source');
 return {urls,startMs,endMs};
}
module.exports={validClip,clipRequest};
