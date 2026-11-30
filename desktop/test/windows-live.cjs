'use strict';
// A release gate, not a local fixture. Runs actual Myhrome and unmodified Electron with fresh profiles.
const {app,BrowserWindow,webContents}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'myhrome-live-'));
app.setPath('userData',root);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,timeout=45000){
 const end=Date.now()+timeout;
 while(Date.now()<end){try{const result=await fn();if(result)return result;}catch{}await delay(250);}
 throw Error('Timed out: '+label);
}
const report={platform:process.platform,sites:[],gpu:null,failures:[]};
const out=process.env.RUNNER_TEMP||root;
async function snapshot(wc,label){
 if(!wc||wc.isDestroyed())return;
 try { const data=await wc.executeJavaScript(`(()=>({url:location.href,title:document.title,state:document.readyState,text:(document.body?.innerText||'').slice(0,2000),links:document.querySelectorAll('a[href*="watch?v="]').length,images:[...document.images].filter(x=>x.complete&&x.naturalWidth>0).length,hidden:document.querySelectorAll('[data-myhrome-hidden]').length,veil:document.documentElement.hasAttribute('data-myhrome-veil'),videos:[...document.querySelectorAll('video')].map(v=>({ready:v.readyState,time:v.currentTime,paused:v.paused,error:v.error?.message}))}))()`); console.log('DIAGNOSTIC',label,JSON.stringify(data)); }catch(e){console.log('DIAGNOSTIC ERROR',label,String(e));}
 try {fs.writeFileSync(path.join(out,'windows-live-'+label+'.png'),(await wc.capturePage()).toPNG());}catch{}
}
const ua='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+process.versions.chrome.split('.')[0]+'.0.0.0 Safari/537.36';
const watchdog=setTimeout(()=>{console.error('LIVE TEST WATCHDOG',JSON.stringify(report));app.exit(1);},600000);
require('../src/main.cjs');
const sites=[
 {url:'https://en.wikipedia.org/wiki/World_Wide_Web',selector:'#firstHeading',text:true},
 {url:'https://www.onet.pl/',selector:'a[href*="onet.pl"]',minimum:8},
 {url:'https://www.wp.pl/',selector:'a[href*="wp.pl"]',minimum:8},
 {url:'https://www.youtube.com/results?search_query=big+buck+bunny',selector:'a#video-title,a#video-title-link,a[href^="/watch?v="]',minimum:3,youtube:true}
];
const watch='https://www.youtube.com/watch?v=aqz-KE-bpKQ';
async function dismissConsent(wc){
 await wc.executeJavaScript("(()=>{const re=/^(reject all|accept all|odrzuć wszystko|zaakceptuj wszystko|akceptuj wszystkie|odrzuć wszystkie|zgadzam się)$/i;const b=[...document.querySelectorAll('button,[role=button]')].find(x=>re.test((x.innerText||x.getAttribute('aria-label')||'').trim())&&x.getBoundingClientRect().width>0);if(b)b.click();})()",true).catch(()=>{});
}
function probeCode(s){return "(()=>{const es=[...document.querySelectorAll("+JSON.stringify(s.selector)+")];return es.filter(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&c.display!=='none'"+(s.text?"&&!!e.textContent.trim()":"")+"}).length>="+(s.minimum||1)+"})()";}
async function ready(wc,s,raw){
 return until(async()=>{if(raw||/consent\.youtube\.com/.test(wc.getURL()))await dismissConsent(wc);return await wc.executeJavaScript(probeCode(s));},s.url+' visible content');
}
async function playback(wc,raw){
 const selector='video.html5-main-video';
 await until(async()=>{if(raw||/consent\.youtube\.com/.test(wc.getURL()))await dismissConsent(wc);return await wc.executeJavaScript("!!document.querySelector("+JSON.stringify(selector)+")");},'YouTube player');
 await wc.executeJavaScript("(()=>{const v=document.querySelector('video.html5-main-video');v.muted=true;const b=document.querySelector('.ytp-large-play-button');if(b&&v.paused)b.click();v.play().catch(()=>{});})()",true);
 const get=()=>wc.executeJavaScript("(()=>{const v=document.querySelector('video.html5-main-video'),p=document.querySelector('#movie_player');if(!v)return null;return {time:v.currentTime,ready:v.readyState,paused:v.paused,frames:v.getVideoPlaybackQuality?.().totalVideoFrames||0,width:v.videoWidth,error:v.error?.message||'',ad:!!p?.classList.contains('ad-showing'),duration:v.duration}})()");
 const a=await until(async()=>{const v=await get();return v&&!v.ad&&!v.paused&&v.ready>=2&&v.width>0&&v.frames>0?v:null;},'YouTube real video frames',90000);
 await delay(5000);
 const b=await get();
 assert.ok(b&&!b.ad&&!b.error&&b.time-a.time>=3&&b.frames>a.frames,'YouTube media clock and decoded frames must advance: '+JSON.stringify({a,b}));
 return {a,b};
}
app.whenReady().then(async()=>{
 let rawWin;
 try{
  report.gpu=app.getGPUFeatureStatus();
  const win=await until(()=>BrowserWindow.getAllWindows()[0],'Myhrome window');
  const ui=win.webContents;
  await until(()=>ui.executeJavaScript('!!window.myhrome'),'Myhrome preload');
  await ui.executeJavaScript('window.myhrome.subscribe(state=>window.__qaState=state);window.myhrome.command("state")');
  const state=()=>ui.executeJavaScript('window.__qaState');
  const cmd=(name,arg)=>ui.executeJavaScript('window.myhrome.command('+JSON.stringify(name)+','+JSON.stringify(arg??null)+')');
  await until(async()=>{const s=await state();return s?.shield==='lists'&&s.tabs.length===1;},'real filters ready');
  rawWin=new BrowserWindow({width:1280,height:800,show:true,webPreferences:{partition:'qa-raw',sandbox:true,backgroundThrottling:false}});
  const raw=rawWin.webContents;raw.setUserAgent(ua);
  const target=async(url)=>{
   await cmd('go',url);
   return until(()=>webContents.getAllWebContents().find(w=>w!==ui&&w!==raw&&w.getURL().startsWith(url.split('?')[0])),'Myhrome navigation '+url);
  };
  for(const s of sites){
   let rawMs=null,myMs=null,wc;const label=new URL(s.url).hostname.replace(/[^a-z0-9]/g,'-');
   rawWin.show();
   let t=performance.now();raw.loadURL(s.url).catch(()=>{});
   try{await ready(raw,s,true);rawMs=Math.round(performance.now()-t);}catch(e){report.failures.push('reference '+s.url+': '+e.message);await snapshot(raw,'raw-'+label);}
   rawWin.hide();win.show();win.focus();
   t=performance.now();
   try{wc=await target(s.url);await ready(wc,s,false);myMs=Math.round(performance.now()-t);
     const st=await state();assert.equal(st.tabs.find(x=>x.id===st.active)?.allowed,false,'protection must stay enabled');
     if(s.youtube)await until(()=>wc.executeJavaScript("[...document.querySelectorAll('ytd-thumbnail img,yt-image img')].filter(i=>i.complete&&i.naturalWidth>0).length>=3"),'YouTube thumbnails');
   }catch(e){report.failures.push('Myhrome '+s.url+': '+e.message);await snapshot(wc,'myhrome-'+label);}
   report.sites.push({url:s.url,rawMs,myMs});
   console.log('SITE',JSON.stringify(report.sites.at(-1)));
   if(myMs!==null&&rawMs!==null&&myMs>rawMs*2+3000)report.failures.push('Myhrome too slow on '+s.url);
  }
  rawWin.show();raw.loadURL(watch).catch(()=>{});
  try{report.rawPlayback=await playback(raw,true);}catch(e){report.failures.push('reference playback: '+e.message);await snapshot(raw,'raw-playback');}
  rawWin.hide();win.show();win.focus();let yt;
  try{yt=await target(watch);report.myhromePlayback=await playback(yt,false);
    const st=await state();assert.equal(st.tabs.find(x=>x.id===st.active)?.allowed,false);
  }catch(e){report.failures.push('Myhrome playback: '+e.message);await snapshot(yt,'myhrome-playback');}
  assert.deepEqual(report.failures,[],'All live site and playback checks must pass');
  console.log('WINDOWS LIVE PASSED',JSON.stringify(report));clearTimeout(watchdog);app.exit(0);
 }catch(e){console.error('WINDOWS LIVE FAILED',e.stack,JSON.stringify(report));clearTimeout(watchdog);app.exit(1);}
});