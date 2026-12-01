'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{validate}=require('../src/clip-validation.cjs');
const clip={streams:[{codec_type:'video',duration:'3.0',avg_frame_rate:'5/1',nb_frames:'15'}],format:{duration:'3.0'}};
test('15 frames at 5fps is a valid 3 second clip regardless of progress timestamp',()=>{assert.equal(validate(clip,3),true);assert.equal(validate(clip,4),false);assert.equal(validate(clip,3,true),false);assert.equal(validate({...clip,streams:[...clip.streams,{codec_type:'audio'}]},3,true),true);});
test('audio-only and cover art cannot pass video validation',()=>{assert.equal(validate({streams:[{codec_type:'audio'}],format:{duration:3}},3),false);assert.equal(validate({streams:[{codec_type:'video',disposition:{attached_pic:1}}],format:{duration:3}},3),false);});

const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{execFileSync}=require('node:child_process'),{ffmpegPath,createConverter}=require('../src/media.cjs'),{probePath}=require('../src/clip-validation.cjs');
const ff=ffmpegPath(),probe=probePath(ff);
test('real converter: clip 1–4s at 5 FPS produces 15 frames and retains audio', {skip:!ff||!probe,timeout:30000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'myhrome-clip-')),source=path.join(dir,'source.mp4'),out=path.join(dir,'out.mp4');
 const server=http.createServer((req,res)=>{const total=fs.statSync(source).size,m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');const start=m?Number(m[1]):0,end=m&&m[2]?Math.min(total-1,Number(m[2])):total-1;if(start>=total){res.writeHead(416);res.end();return;}const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1};if(m)headers['Content-Range']='bytes '+start+'-'+end+'/'+total;res.writeHead(m?206:200,headers);fs.createReadStream(source,{start,end}).pipe(res);});
 try{execFileSync(ff,['-v','error','-f','lavfi','-i','testsrc2=size=160x120:rate=5','-f','lavfi','-i','sine=frequency=440','-t','6','-c:v','mpeg4','-q:v','3','-c:a','aac','-movflags','+faststart',source]);await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port+'/source.mp4',downloads=new Map(),session={fetch,getUserAgent:()=> 'Myhrome-QA',cookies:{get:async()=>[]}};
  const converter=createConverter({session,dialog:{showSaveDialog:async()=>({filePath:out})},window:()=>null,downloads,changed:()=>{}});
  const j=await converter.add({url,kind:'video',clip:{startMs:1000,endMs:4000}},'original',url);
  const end=Date.now()+20000;while(!['completed','interrupted','cancelled'].includes(j.status)&&Date.now()<end)await new Promise(r=>setTimeout(r,50));
  assert.equal(j.status,'completed',j.error);const data=JSON.parse(execFileSync(probe,['-v','error','-show_format','-show_streams','-of','json',out],{encoding:'utf8'}));
  const video=data.streams.find(x=>x.codec_type==='video');assert.equal(Number(video.nb_frames),15);assert.ok(data.streams.some(x=>x.codec_type==='audio'));assert.equal(validate(data,3,true),true);
 }finally{server.close();fs.rmSync(dir,{recursive:true,force:true});}
});
