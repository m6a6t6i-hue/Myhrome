'use strict';
const {app,BrowserWindow,session,webContents,ipcMain}=require('electron');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),crypto=require('node:crypto');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'myhrome-smoke-'));app.setPath('userData',path.join(directory,'profile'));app.disableHardwareAcceleration();
if(process.env.MYHROME_QA_DEBUG){const handle=ipcMain.handle.bind(ipcMain);ipcMain.handle=(channel,listener)=>handle(channel,(event,...args)=>{if(channel.includes('ghostery'))console.log('IPC',channel,event.senderFrame?.url,JSON.stringify(args).slice(0,350));return listener(event,...args);});app.on('web-contents-created',(_event,wc)=>{wc.on('preload-error',(_e,file,error)=>console.log('PRELOAD ERROR',file,error.message));wc.on('console-message',(_e,level,message)=>console.log('RENDERER',level,message));});}
if(process.env.MYHROME_QA_DEBUG){const {FiltersEngine}=require('@ghostery/adblocker');const get=FiltersEngine.prototype.getCosmeticsFilters;FiltersEngine.prototype.getCosmeticsFilters=function(options){const result=get.call(this,options);console.log('COSMETICS',options.hostname,options.classes,result.active,result.styles.slice(0,180));return result;};}
const payload=Buffer.from('RIFF-my hrome local fixture payload 0123456789'.repeat(500));
const server=http.createServer((request,response)=>{if(request.url==='/tone.wav'){response.writeHead(200,{'Content-Type':'audio/wav','Content-Length':payload.length});response.end(payload);return;}response.writeHead(200,{'Content-Type':'text/html'});response.end('<!doctype html><title>Myhrome fixture</title><div class="adsbygoogle-box">advertisement</div><h1>Local test page</h1><a href="/tone.wav">Audio</a><script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"></script>');});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,timeout=18000){const start=Date.now();while(Date.now()-start<timeout){const result=await fn();if(result)return result;await delay(100);}throw Error('Timed out waiting for app state');}
if(process.env.MYHROME_QA_APP_ASAR){Object.defineProperty(app,'isPackaged',{value:true});Object.defineProperty(process,'resourcesPath',{value:path.dirname(process.env.MYHROME_QA_APP_ASAR)});require(path.join(process.env.MYHROME_QA_APP_ASAR,'src/main.cjs'));}else require('../src/main.cjs');
app.whenReady().then(async()=>{try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const win=await until(()=>BrowserWindow.getAllWindows()[0]);await until(()=>!win.webContents.isLoading());
  const ui=win.webContents;
  await until(()=>ui.executeJavaScript('!!document.getElementById("tabs")&&!!window.myhrome'));
  await ui.executeJavaScript('window.myhrome.subscribe(state=>window.__qaState=state);window.myhrome.command("state")');
  await until(()=>ui.executeJavaScript('window.__qaState?.shield==="lists"'));
  const initial=await ui.executeJavaScript('({logo:!!document.querySelector(".brand img"),tabs:window.__qaState.tabs.length,node:typeof require})');assert.equal(initial.logo,true);assert.equal(initial.tabs,1);assert.equal(initial.node,'undefined');const geometry=await ui.executeJavaScript('({sidebar:!!document.getElementById("sidebar"),tabs:document.getElementById("tabs").getBoundingClientRect().top,address:document.getElementById("address").getBoundingClientRect().top})');assert.equal(geometry.sidebar,false);assert.ok(geometry.tabs<geometry.address);console.log('PASS startup, offline filters, top tabs and isolated UI');
  const url='http://127.0.0.1:'+server.address().port+'/';
  await ui.executeJavaScript('window.myhrome.command("go",'+JSON.stringify(url)+')');
  const remote=await until(()=>webContents.getAllWebContents().find(w=>w.getURL()===url&&!w.isLoading()));
  assert.equal(remote.getLastWebPreferences().sandbox,true);assert.equal(remote.getLastWebPreferences().nodeIntegration,false);assert.equal(await remote.executeJavaScript('typeof require'),'undefined');
  await until(()=>ui.executeJavaScript('window.__qaState.tabs[0].count>0'));
  console.log('PASS real HTTP navigation, sandbox and network ad blocking');
  // The upstream lists deliberately whitelist cosmetic filtering on localhost.
  assert.equal(await remote.executeJavaScript('document.querySelector("h1").textContent'),'Local test page');
  const media=await ui.executeJavaScript('window.myhrome.command("scan")');assert.ok(media.some(m=>m.kind==='audio'&&m.url.endsWith('tone.wav')));console.log('PASS real media discovery');
  const destination=path.join(directory,'download.wav'),webSession=session.fromPartition('persist:myhrome-web');
  const finished=new Promise((resolve,reject)=>{webSession.once('will-download',(_event,item)=>{item.setSavePath(destination);item.once('done',(_event,status)=>status==='completed'?resolve():reject(Error(status)));});});
  await ui.executeJavaScript('window.myhrome.command("download",'+JSON.stringify(url+'tone.wav')+')');await finished;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(destination)).digest('hex'),crypto.createHash('sha256').update(payload).digest('hex'));console.log('PASS download bytes and completion');
  // Serve a reserved test origin entirely from memory, without DNS, sockets or
  // external requests. This checks the real cosmetic preload/injection path.
  webSession.protocol.handle('https',request=>new Response('<!doctype html><title>Cosmetic fixture</title><div class="adsbygoogle-box">advertisement</div><h1>Clean content</h1>',{headers:{'Content-Type':'text/html'}}));
  await ui.executeJavaScript('window.myhrome.command("go","https://myhrome.test/")');
  await until(()=>remote.getURL()==='https://myhrome.test/'&&!remote.isLoading());
  await until(()=>remote.executeJavaScript('getComputedStyle(document.querySelector(".adsbygoogle-box")).display==="none"'));
  console.log('PASS cosmetic filtering through native preload and CSS injection');
  // Synthetic Onet origin exercises the same native preload as the actual site.
  webSession.protocol.unhandle('https');
  webSession.protocol.handle('https',()=>new Response('<!doctype html><title>Onet shell fixture</title><main><div id="blank" style="min-height:300px"><span>REKLAMA</span><iframe></iframe></div><article id="news"><h2>Wiadomości</h2><p>Treść artykułu.</p></article></main>',{headers:{'Content-Type':'text/html'}}));
  await ui.executeJavaScript('window.myhrome.command("go","https://www.onet.pl/")');
  await until(()=>remote.getURL()==='https://www.onet.pl/'&&!remote.isLoading());
  await until(()=>remote.executeJavaScript('getComputedStyle(document.getElementById("blank")).display==="none"'));
  assert.notEqual(await remote.executeJavaScript('getComputedStyle(document.getElementById("news")).display'),'none');
  await ui.executeJavaScript('window.myhrome.command("toggle-site")');
  await until(()=>!remote.isLoading()&&remote.executeJavaScript('getComputedStyle(document.getElementById("blank")).display!=="none"'));
  console.log('PASS Onet empty shell removal and site exception through guest preload');
  if(process.env.MYHROME_QA_ONET_HTML){
    await ui.executeJavaScript('window.myhrome.command("toggle-site")');
    webSession.protocol.unhandle('https');
    const snapshot=fs.readFileSync(process.env.MYHROME_QA_ONET_HTML,'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
    webSession.protocol.handle('https',()=>new Response(snapshot,{headers:{'Content-Type':'text/html'}}));
    await ui.executeJavaScript('window.myhrome.command("go","https://www.onet.pl/?snapshot=1")');
    await until(()=>remote.getURL().includes('snapshot=1')&&!remote.isLoading());
    await until(()=>remote.executeJavaScript('(()=>{const slots=[...document.querySelectorAll("[class^=AdSlotPlaceholder_]")];return slots.length>0&&slots.every(e=>getComputedStyle(e).display==="none")})()'));
    console.log('PASS actual Onet HTML snapshot: every AdSlotPlaceholder collapsed by Polish rules');
  }

  await ui.executeJavaScript('window.myhrome.command("bookmark")');await delay(200);assert.equal(await ui.executeJavaScript('window.__qaState.bookmarks.length'),1);
  await ui.executeJavaScript('window.myhrome.command("new")');await delay(150);assert.equal(await ui.executeJavaScript('window.__qaState.tabs.length'),2);console.log('PASS bookmarks and tabs');
  await ui.executeJavaScript('window.myhrome.command("motion")');await delay(150);assert.equal(await ui.executeJavaScript('document.body.classList.contains("low-motion")'),true);console.log('PASS reduced effects');
  await ui.executeJavaScript('window.myhrome.command("panel","")');await delay(150);
  const picture=await win.capturePage();fs.writeFileSync(path.join(directory,'smoke.png'),picture.toPNG());console.log('SCREENSHOT',path.join(directory,'smoke.png'));
  const stateFile=path.join(directory,'profile/myhrome.json');app.removeAllListeners('window-all-closed');win.close();await delay(500);assert.ok(fs.existsSync(stateFile));server.close();console.log('NATIVE SMOKE PASSED');app.exit(0);
}catch(error){console.error(error.stack);server.close();app.exit(1);}});
