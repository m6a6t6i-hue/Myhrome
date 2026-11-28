'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {createConverter,ffmpegPath}=require('../src/media.cjs');
test('real MP3 conversion writes a playable audio file and reports completion',{skip:!ffmpegPath()},async()=>{
  const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'myhrome-audio-')),output=path.join(temporary,'tone.mp3');
  const samples=16000,wave=Buffer.alloc(44+samples*2);wave.write('RIFF');wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(16000,24);wave.writeUInt32LE(32000,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(samples*2,40);for(let i=0;i<samples;i++)wave.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*440*i/16000)),44+i*2);
  const server=http.createServer((_req,res)=>{res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':wave.length});res.end(wave);});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const jobs=new Map();let complete;const done=new Promise(r=>complete=r);
  const converter=createConverter({session:{fetch, cookies:{get:async()=>[]},getUserAgent:()=> 'Myhrome-Test'},dialog:{showSaveDialog:async()=>({canceled:false,filePath:output})},window:()=>null,downloads:jobs,changed:()=>{const job=[...jobs.values()][0];if(job&&['completed','interrupted'].includes(job.status))complete(job);}});
  const timer=setTimeout(()=>complete({status:'timeout'}),20000);
  try{await converter.add({url:'http://127.0.0.1:'+server.address().port+'/tone.wav',kind:'audio'},'mp3','');const job=await done;assert.equal(job.status,'completed',job.error);assert.ok(fs.statSync(output).size>1000);const bytes=fs.readFileSync(output);assert.ok(bytes.slice(0,3).toString()==='ID3'||(bytes[0]===255&&(bytes[1]&224)===224));assert.equal(fs.existsSync(job.temp),false);}
  finally{clearTimeout(timer);converter.stop();server.close();fs.rmSync(temporary,{recursive:true,force:true});}
});
