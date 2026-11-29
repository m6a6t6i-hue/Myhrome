'use strict';
const { tr } = require('./i18n.cjs');
// Both hosts acknowledge each block after writing it, keeping long sessions off the JS heap.
async function storeRecording(stream,bridge){
 const mime=stream.getVideoTracks().length?'video/webm':'audio/webm';
 const rec=new MediaRecorder(stream,{mimeType:mime});const id=await bridge.begin(mime);if(!id)return;
 let writes=Promise.resolve(),pending=0,error='';
 const stop=()=>{if(rec.state!=='inactive')rec.stop();};
 const release=bridge.listen(id,stop);for(const t of stream.getTracks())t.addEventListener('ended',stop,{once:true});
 rec.ondataavailable=e=>{if(!e.data.size)return;pending+=e.data.size;if(pending>32*1024*1024){error=tr('Zapis na dysk jest zbyt wolny.');stop();return;}
  writes=writes.then(async()=>{if(error)return;const bytes=new Uint8Array(await e.data.arrayBuffer());for(let i=0;i<bytes.length;i+=131072)await bridge.write(id,bytes.subarray(i,i+131072));}).catch(e=>{error=e.message;stop();}).finally(()=>pending-=e.data.size);};
 rec.onerror=()=>{error=tr('Odtwarzacz przerwał nagrywanie.');stop();};
 rec.onstop=async()=>{release();await writes;await bridge.end(id,!error);if(error)bridge.notice(error);};
 try{rec.start(500);}catch(e){release();await bridge.end(id,false);throw e;}
}
async function recordElement(v,audio,bridge){
 if(v.mediaKeys)throw Error(tr('Odtwarzacz chroni ten materiał.'));
 if(v.paused)await v.play();let stream;
 try{const source=(v.captureStream||v.mozCaptureStream).call(v);const tracks=audio?source.getAudioTracks():source.getTracks();
 if(!tracks.length||tracks.every(t=>t.muted)||(!audio&&v.matches('video')&&!source.getVideoTracks().length))throw Error();
 stream=new MediaStream(tracks);}catch{return bridge.fallback(audio);}
 return storeRecording(stream,bridge);
}
module.exports={recordElement,storeRecording};
