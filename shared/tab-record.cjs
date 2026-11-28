const {storeRecording}=require('./record.cjs');
window.myhrome.capture(async({source,audio,id})=>{let stream;try{
 const c={mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:source}};stream=await navigator.mediaDevices.getUserMedia({video:audio?false:c,audio:c});
 await storeRecording(stream,{begin:()=>id,write:(id,b)=>window.myhrome.command('record-write',{id,b}),end:async(id,ok)=>{stream.getTracks().forEach(t=>t.stop());await window.myhrome.command('record-end',{id,ok});},listen:(_id,cb)=>window.myhrome.stopRecord(cb),notice:msg=>window.alert(msg)});
 }catch(e){stream?.getTracks().forEach(t=>t.stop());await window.myhrome.command('record-end',{id,ok:false});window.alert(e.message);}});
