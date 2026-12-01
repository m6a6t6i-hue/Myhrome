'use strict';
const {execFile}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
function probePath(ffmpeg){if(!ffmpeg)return null;const p=path.join(path.dirname(ffmpeg),process.platform==='win32'?'ffprobe.exe':'ffprobe');return fs.existsSync(p)?p:null;}
function run(exe,args){return new Promise((resolve,reject)=>execFile(exe,args,{windowsHide:true,timeout:30000,maxBuffer:2*1024*1024},(e,out)=>e?reject(e):resolve(out)));}
function validate(info,seconds,expectAudio=false){const streams=info?.streams||[],video=streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic),audio=streams.find(s=>s.codec_type==='audio');if(!video||expectAudio&&!audio)return false;
 const d=Number(video.duration),duration=Number.isFinite(d)&&d>0?d:Number(info?.format?.duration),[a,b]=String(video.avg_frame_rate||'').split('/').map(Number),fps=a/b;
 const tolerance=Math.max(.12,Number.isFinite(fps)&&fps>0?Math.min(.5,1.1/fps):.25);
 return Number.isFinite(duration)&&duration>0&&Math.abs(duration-seconds)<=tolerance&&(!video.nb_frames||video.nb_frames==='N/A'||Number(video.nb_frames)>0);
}
async function inspectOutput(probe,file,seconds,expectAudio=false){const text=await run(probe,['-v','error','-show_format','-show_streams','-of','json',file]);return validate(JSON.parse(text),seconds,expectAudio);}
const encoders=new Map();
async function videoEncoder(ffmpeg){if(!encoders.has(ffmpeg))encoders.set(ffmpeg,run(ffmpeg,['-hide_banner','-encoders']).then(s=>/\blibx264\b/.test(s)?['-c:v','libx264','-preset','fast','-crf','20']:/\blibopenh264\b/.test(s)?['-c:v','libopenh264','-b:v','6M']:['-c:v','mpeg4','-q:v','3']).catch(()=>['-c:v','mpeg4','-q:v','3']));return encoders.get(ffmpeg);}
module.exports={probePath,validate,inspectOutput,videoEncoder};
