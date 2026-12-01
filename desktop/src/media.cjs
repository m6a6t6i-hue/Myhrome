'use strict';
const { tr } = require('./i18n.cjs');
const {spawn} = require('node:child_process'); const {randomUUID} = require('node:crypto');
const fs = require('node:fs'); const path = require('node:path');
const clipCheck=require('./clip-validation.cjs');
const {httpURL,nameFor,hlsManifest,cookieLines} = require('./core.cjs');
function validClip(startMs,endMs){return Number.isSafeInteger(startMs)&&Number.isSafeInteger(endMs)&&startMs>=0&&endMs-startMs>=250&&endMs<=86400000;}
function ffmpegPath() {
  for (const root of [path.join(process.resourcesPath||'', 'bin'),path.join(__dirname,'..','bin')]) {
    const file=path.join(root,process.platform==='win32'?'ffmpeg.exe':'ffmpeg');if(fs.existsSync(file))return file;
  } return null;
}
async function textResponse(response, limit=2*1024*1024) {
  if(!response.ok)throw Error(tr('Źródło odrzuciło żądanie (')+response.status+').');
  const reader=response.body.getReader();let length=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit)throw Error(tr('Manifest jest zbyt duży.'));chunks.push(Buffer.from(value));}}
  finally{await reader.cancel().catch(()=>{});}return Buffer.concat(chunks).toString('utf8');
}
async function inspect(session,source,referer,seen=new Set()) {
  if(!httpURL(source))throw Error(tr('Nieobsługiwany adres mediów.'));if(seen.has(source))return {variants:[]};if(seen.size>=96)throw Error(tr('Zbyt rozbudowany manifest strumienia.'));seen.add(source);
  const response=await session.fetch(source,{headers:referer?{Referer:referer}:{},signal:AbortSignal.timeout(20000)});const text=await textResponse(response);
  if(text.trimStart().startsWith('#EXTM3U')){const finalUrl=httpURL(response.url)||source;seen.add(finalUrl);const result=hlsManifest(text,finalUrl);if(result.live)throw Error(tr('Zapis transmisji na żywo nie jest dostępny w tej wersji.'));for(const url of result.nested)await inspect(session,url,referer,seen);return result;}
  if(/<(?:\w+:)?MPD\b/i.test(text)){if(/<(?:\w+:)?ContentProtection\b/i.test(text))throw Error(tr('Materiał chroniony DRM. Zapis jest niedostępny.'));if(/\btype\s*=\s*["']dynamic["']/i.test(text))throw Error(tr('Zapis transmisji na żywo nie jest dostępny w tej wersji.'));return {variants:[],duration:0};}
  throw Error(tr('Nie rozpoznano manifestu strumienia.'));
}
function createConverter({session,retainSession=()=>()=>{},dialog,window,downloads,changed,route=()=>null}) {
  const queue=[];let running=0;
  function runNext(){while(running<3&&queue.length){const job=queue.shift();if(job.status==='cancelled'){job.releaseSession?.();delete job.releaseSession;delete job.sourceSession;continue;}running++;void run(job);}}
  async function run(job){const session=job.sourceSession;job.status='progress';changed();try{
    if(job.kind==='stream')await inspect(session,job.url,job.referer);if(job.status==='cancelled')return;
    const ffmpeg=ffmpegPath(),probe=job.clip?clipCheck.probePath(ffmpeg):null;if(job.clip&&!probe)throw Error(tr('Brak modułu FFprobe w tej paczce.'));const encoder=job.clip?await clipCheck.videoEncoder(ffmpeg):[];if(job.status==='cancelled')return;
    const args=['-hide_banner','-loglevel','warning','-nostdin','-y','-rw_timeout','20000000','-protocol_whitelist','http,https,tcp,tls','-user_agent',session.getUserAgent()];
    const cookies=cookieLines(await session.cookies.get({url:job.url}));if(cookies)args.push('-cookies',cookies);if(httpURL(job.referer))args.push('-referer',job.referer);if(job.clip)args.push('-ss',String(job.clip.startMs/1000));args.push('-i',job.url);
    if(job.clip)args.push('-t',String((job.clip.endMs-job.clip.startMs)/1000),'-map','0:v:0','-map','0:a:0?',...encoder,'-c:a','aac','-b:a','192k','-sn','-dn','-movflags','+faststart');else if(job.mode==='mp3')args.push('-vn','-map','0:a:0','-c:a','libmp3lame','-b:a','320k');else if(job.mode==='audio')args.push('-vn','-map','0:a:0','-c:a','aac','-b:a','192k');else args.push('-c','copy','-sn','-dn');args.push('-progress','pipe:1',job.temp);
    await new Promise((resolve,reject)=>{const child=spawn(ffmpeg,args,{windowsHide:true,stdio:['ignore','pipe','pipe'],shell:false});job.child=child;let diagnostics='',progressBuffer='';
      child.stdout.setEncoding('utf8');child.stdout.on('data',data=>{progressBuffer+=data;const lines=progressBuffer.split(/\r?\n/);progressBuffer=lines.pop().slice(-1024);for(const line of lines){const m=/^out_time_us=(\d+)$/.exec(line);if(m)job.seconds=Number(m[1])/1000000;}try{job.received=fs.statSync(job.temp).size;}catch{}changed();});
      child.stderr.setEncoding('utf8');child.stderr.on('data',data=>diagnostics=(diagnostics+data).slice(-4000));child.on('error',reject);child.on('close',code=>{delete job.child;if(job.status==='cancelled'||code===0)resolve();else reject(Error(/matches no streams|does not contain any stream/i.test(diagnostics)?tr('Źródło nie udostępnia wybranej ścieżki.'):tr('Nie udało się zapisać materiału. Źródło mogło wygasnąć lub wymagać innego sposobu odtwarzania.')));});});
    if(job.status==='cancelled')return;if(job.clip&&!await clipCheck.inspectOutput(probe,job.temp,(job.clip.endMs-job.clip.startMs)/1000))throw Error(tr('Nieprawidłowa długość lub liczba klatek w pliku.'));if(job.status==='cancelled')return;if(job.automatic){fs.copyFileSync(job.temp,job.file,fs.constants.COPYFILE_EXCL);fs.rmSync(job.temp,{force:true});}else fs.renameSync(job.temp,job.file);job.received=fs.statSync(job.file).size;job.total=job.received;job.status='completed';
  }catch(error){if(job.status!=='cancelled'){job.status='interrupted';job.error=error.message;}}finally{job.releaseSession?.();delete job.releaseSession;delete job.sourceSession;if(job.status!=='interrupted'||!job.retryable){delete job.url;delete job.referer;job.retryable=false;}if(job.status!=='completed')try{fs.rmSync(job.temp,{force:true});}catch{}running--;changed();runNext();}}
  async function add(media,mode,referer,target,sourceSession=session){
    const clip=media.clip;if(clip&&(!validClip(clip.startMs,clip.endMs)||mode!=='original'))throw Error(tr('Nieprawidłowy fragment A–B.'));
    if(!ffmpegPath())throw Error(tr('Brak modułu FFmpeg w tej paczce.'));if(!httpURL(media.url)||!['original','audio','mp3'].includes(mode))throw Error(tr('Nieprawidłowe źródło lub format.'));if(queue.length>=12)throw Error(tr('Kolejka jest pełna. Poczekaj na zakończenie bieżących zadań.'));
    const extension=mode==='mp3'?'.mp3':mode==='audio'?'.m4a':'.mp4',base=nameFor(media.url).replace(/\.[a-z0-9]{2,6}$/i,'')||'media';
    const releaseSession=retainSession(sourceSession);let queued=false;try{let file=target,automatic=false;if(!file){file=route(base+(clip?' - A-B':'')+extension,mode==='original'?'video/mp4':mode==='mp3'?'audio/mpeg':'audio/mp4');automatic=!!file;}if(!file){const choice=await dialog.showSaveDialog(window(),{title:tr('Zapisz ')+(mode==='original'?tr('wideo'):'audio'),defaultPath:base+(clip?' - A-B':'')+extension,filters:[{name:mode==='mp3'?'MP3':mode==='audio'?'Audio M4A':tr('Wideo MP4'),extensions:[extension.slice(1)]}]});if(choice.canceled||!choice.filePath)return;file=choice.filePath;}
    const key=p=>path.resolve(p).toLowerCase(),selected=file;
    const occupied=new Set([...downloads.values()].filter(j=>['queued','progress','progressing','paused'].includes(j.status)).flatMap(j=>[j.file,j.base&&j.base+extension]).filter(Boolean).map(key));
    let n=1;while(occupied.has(key(file))){const ext=path.extname(selected);file=selected.slice(0,selected.length-ext.length)+' ('+(n++)+')'+ext;}
    const id=randomUUID(),temp=path.join(path.dirname(file),'.myhrome-'+id+extension);
    const job={id,type:'convert',automatic,clip:clip?{startMs:clip.startMs,endMs:clip.endMs}:null,retryable:sourceSession===session,sourceSession,releaseSession,name:path.basename(file),url:media.url,referer,mode,kind:media.kind,file,temp,received:0,total:0,seconds:0,status:'queued',pausable:false};downloads.set(id,job);queue.push(job);queued=true;changed();runNext();return job;}finally{if(!queued)releaseSession();}
  }
  async function retry(id){const j=downloads.get(id);if(j?.type!=='convert'||j.status!=='interrupted'||!j.retryable||j.retrying)return false;j.retrying=true;try{const next=await add({url:j.url,kind:j.kind,clip:j.clip},j.mode,j.referer,undefined,session);if(next){downloads.delete(id);changed();return true;}return false;}finally{j.retrying=false;}}
  function cancel(id){const job=downloads.get(id);if(job?.type==='convert'&&!['completed','interrupted'].includes(job.status)){job.status='cancelled';job.child?.kill();changed();}}
  function stop(){for(const [id,job]of downloads)if(job.type==='convert')cancel(id);}
  return {add,retry,cancel,stop,inspect:async(url,referer,sourceSession=session)=>{const done=retainSession(sourceSession);try{return await inspect(sourceSession,url,referer);}finally{done();}}};
}
module.exports={ffmpegPath,textResponse,inspect,createConverter};
