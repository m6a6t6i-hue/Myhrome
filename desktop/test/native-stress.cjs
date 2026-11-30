'use strict';
// Real Electron process, disposable profile, local fixture. No user data or remote browsing.
const {app,BrowserWindow,webContents,safeStorage}=require('electron');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {performance}=require('node:perf_hooks');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'myhrome-native-stress-'));
app.setPath('userData',path.join(root,'profile'));
app.disableHardwareAcceleration();
const started=performance.now();
const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><title>Local fixture</title><h1>Local fixture</h1><input id="draft"><p>Keep this page</p>');});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,description,timeout=20000){const t=Date.now();while(Date.now()-t<timeout){const result=await fn();if(result)return result;await delay(100);}throw Error('Timed out: '+description);}
const report={platform:process.platform,rounds:[],startupMs:null};
let watchdog=setTimeout(()=>{console.error('Native stress watchdog');app.exit(1);},240000);
require('../src/main.cjs');
app.whenReady().then(async()=>{
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const win=await until(()=>BrowserWindow.getAllWindows()[0],'main window');
  const ui=win.webContents;
  await until(()=>ui.executeJavaScript('!!window.myhrome&&!document.readyState.startsWith("load")'),'preload ready');
  await ui.executeJavaScript('window.myhrome.subscribe(state=>window.__qaState=state);window.myhrome.command("state")');
  const state=()=>ui.executeJavaScript('window.__qaState');
  const cmd=(name,arg)=>ui.executeJavaScript('window.myhrome.command('+JSON.stringify(name)+','+JSON.stringify(arg??null)+')');
  await until(async()=>{const s=await state();return s?.shield==='lists'&&s.tabs.length===1;},'initial shield and tab');
  report.startupMs=Math.round(performance.now()-started);
  assert.equal(safeStorage.isEncryptionAvailable(),true,'OS encryption available on Windows test runner');
  await cmd('set',{key:'lowMotion',value:true});
  const base='http://127.0.0.1:'+server.address().port+'/';
  await cmd('go',base+'original');
  const original=await until(()=>webContents.getAllWebContents().find(w=>w.getURL()===base+'original'&&!w.isLoading()),'original document');
  await original.executeJavaScript('document.querySelector("#draft").value="unsaved draft";window.qaMarker=42');
  const originalId=(await state()).active;
  const baseline=new Set(webContents.getAllWebContents().map(w=>w.id));
  const sample=()=>{const p=app.getAppMetrics();return {processes:p.length,workingSetKiB:p.reduce((n,x)=>n+(x.memory?.workingSetSize||0),0),webContents:webContents.getAllWebContents().length};};
  report.baseline=sample();
  for(let round=0;round<2;round++){
   const tick=performance.now();
   for(let n=1;n<20;n++){
    if(n<=4)await cmd('open-new',base+'r'+round+'-'+n);else await cmd('new');
    await until(async()=>(await state()).tabs.length===n+1,'tab count '+(n+1));
   }
   await until(()=>webContents.getAllWebContents().filter(w=>w.getURL().startsWith(base)&&!w.isLoading()).length===5,'five loaded documents');
   const full=await state();assert.equal(full.tabs.length,20);
   await cmd('select',originalId);
   await until(async()=>(await state()).active===originalId,'original selected');
   assert.equal(await original.executeJavaScript('document.querySelector("#draft").value'),'unsaved draft');
   assert.equal(await original.executeJavaScript('window.qaMarker'),42);
   const expanded=sample();
   for(const t of full.tabs.filter(t=>t.id!==originalId))await cmd('close',t.id);
   await until(async()=>(await state()).tabs.length===1,'all extra tabs closed');
   await until(()=>webContents.getAllWebContents().every(w=>baseline.has(w.id)),'extra WebContents destroyed');
   assert.equal(await original.executeJavaScript('document.querySelector("#draft").value'),'unsaved draft');
   report.rounds.push({round:round+1,elapsedMs:Math.round(performance.now()-tick),expanded,afterClose:sample()});
  }
  await delay(800);assert.ok(fs.existsSync(path.join(root,'profile','myhrome.json')),'profile saved');
  console.log('NATIVE STRESS PASSED',JSON.stringify(report));
  app.removeAllListeners('window-all-closed');win.close();await delay(300);server.close();clearTimeout(watchdog);app.exit(0);
 }catch(e){console.error(e.stack);server.close();clearTimeout(watchdog);app.exit(1);}
});
