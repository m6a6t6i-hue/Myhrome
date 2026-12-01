'use strict';
const { tr } = require('./i18n.cjs');
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
function capture(win,dialog,downloads,changed,route=()=>null){
 let job,choosing=false;
 async function begin(wc,frame,mime){if(job||choosing)throw Error(tr('Trwa już nagrywanie.'));choosing=true;
 try{const name='Nagranie Myhrome.webm',routed=route(name,mime||'video/webm');const choice=routed?{filePath:routed}:await dialog.showSaveDialog(win,{title:frame?tr('Nagraj wskazany materiał'):tr('Nagraj odtwarzanie karty'),defaultPath:'Nagranie Myhrome.webm'});if(choice.canceled||wc.isDestroyed()||frame?.detached)return null;
 const id=randomUUID(),file=choice.filePath,temp=path.join(path.dirname(file),'.myhrome-'+id+'.part');job={id,automatic:!!routed,name:path.basename(file),file,temp,fd:fs.openSync(temp,'wx'),wc,frame,status:'recording',received:0,total:0};downloads.set(id,job);changed();return id;}finally{choosing=false;}}
 function finish(id,ok){if(!job||job.id!==id)return;const j=job;job=null;try{fs.closeSync(j.fd);if(!ok||!j.received)throw Error(tr('Nagranie przerwane.'));if(j.automatic){fs.copyFileSync(j.temp,j.file,fs.constants.COPYFILE_EXCL);fs.rmSync(j.temp,{force:true});}else fs.renameSync(j.temp,j.file);j.status='completed';j.total=j.received;}catch(e){j.status='interrupted';j.error=e.message;fs.rmSync(j.temp,{force:true});}changed();}
 function write(id,b,frame){if(!job||job.id!==id||job.frame!==frame||!(b instanceof Uint8Array)||b.length>131072)throw Error(tr('Nieprawidłowa część nagrania.'));let n=0;while(n<b.length)n+=fs.writeSync(job.fd,b,n,b.length-n);job.received+=n;changed();}
 function stop(wc){if(!job||(wc&&wc!==job.wc))return;try{(job.frame||win.webContents).send('record-stop',job.id);}catch{finish(job.id,false);}}
 return {begin,write,finish,stop,owns:(id,f)=>job?.id===id&&job.frame===f,abort:()=>{if(job)finish(job.id,false);}};
}
module.exports={capture};
