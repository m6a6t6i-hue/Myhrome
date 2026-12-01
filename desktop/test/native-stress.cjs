'use strict';
// Real Electron process, disposable profile, local fixture. No user data or remote browsing.
const {app,BrowserWindow,webContents,safeStorage,Menu}=require('electron');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {performance}=require('node:perf_hooks');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'myhrome-native-stress-'));
fs.mkdirSync(path.join(root,'profile'),{recursive:true});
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
  await until(async()=>{try{return await ui.executeJavaScript('!!window.myhrome&&document.readyState!=="loading"');}catch{return false;}},'preload ready');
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
  const originalId=await until(async()=>{const s=await state();return s.tabs.find(t=>t.id===s.active&&t.url===base+'original')?.id;},'original state');
  const baseline=new Set(webContents.getAllWebContents().map(w=>w.id));
  const openMenu=async id=>{let captured=null;const popup=Menu.prototype.popup;Menu.prototype.popup=function(){captured=this;};try{await cmd('tab-menu',id);}finally{Menu.prototype.popup=popup;}assert.ok(captured,'native tab context menu');return captured;};
  const item=(m,re)=>{const entry=m.items.find(x=>re.test(x.label||''));assert.ok(entry,'menu entry '+re);return entry;};
  const click=(m,re)=>{const entry=item(m,re);assert.ok(entry.enabled,'enabled '+re);entry.click(entry,win,{});};
  await cmd('open-new',base+'group');
  const second=await until(async()=>{const s=await state();return s.tabs.find(t=>t.url===base+'group'&&!t.loading);},'second tab');
  const secondWc=await until(()=>webContents.getAllWebContents().find(w=>w.getURL()===base+'group'&&!w.isLoading()),'second page');
  await cmd('select',originalId);await until(async()=>(await state()).active===originalId,'original active');
  // Exercise the real snapshot handshake, including repeated quick switches.
  await cmd('set',{key:'lowMotion',value:false});await cmd('set',{key:'batterySaver',value:false});
  await ui.executeJavaScript(`window.__qaBlendCount=0;window.__qaBlendObserver=new MutationObserver(()=>{if(document.querySelector('#blend.on.go'))window.__qaBlendCount++;});window.__qaBlendObserver.observe(document.getElementById('blend'),{attributes:true,attributeFilter:['class']});`);
  const selectVisible=async(id,wc)=>{
    await cmd('select',id);
    await until(async()=>{const s=await state(),view=win.contentView.children.find(v=>v.webContents===wc);return s.active===id&&view?.getVisible()&&await ui.executeJavaScript('!document.querySelector("#blend.on")');},'tab and live view restored '+id,5000);
    await delay(350);
  };
  await selectVisible(second.id,secondWc);await selectVisible(originalId,original);await selectVisible(second.id,secondWc);await selectVisible(originalId,original);
  assert.ok(await ui.executeJavaScript('window.__qaBlendCount')>0,'real snapshot fade ran');
  await cmd('select',second.id);await cmd('select',originalId);
  await until(async()=>{const v=win.contentView.children.find(x=>x.webContents===original);return (await state()).active===originalId&&v?.getVisible()&&await ui.executeJavaScript('!document.querySelector("#blend.on")');},'rapid switch recovers',5000);
  await ui.executeJavaScript('window.__qaBlendObserver.disconnect()');report.tabAnimation=true;
  await cmd('set',{key:'lowMotion',value:true});
  click(await openMenu(second.id),/^(Przypnij kartę|Pin tab)$/i);
  await until(async()=>{const s=await state();return s.tabs[0].id===second.id&&s.tabs[0].pinned;},'pin sorted first');
  click(await openMenu(second.id),/^(Odepnij kartę|Unpin tab)$/i);
  await until(async()=>!(await state()).tabs.find(t=>t.id===second.id).pinned,'unpinned');
  // Exercise renderer drag/drop routing as well as native group persistence.
  await ui.executeJavaScript(`(()=>{const a=document.querySelector('[data-tab-id="${originalId}"] .tab-main'),b=document.querySelector('[data-tab-id="${second.id}"]'),r=b.getBoundingClientRect(),dataTransfer=new DataTransfer();a.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer}));b.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer,clientX:r.left+r.width/2}));if(!b.classList.contains('drop-center'))throw Error('missing drag highlight');b.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer,clientX:r.left+r.width/2}));a.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer}));})()`);
  await until(async()=>{const s=await state(),a=s.tabs.find(t=>t.id===originalId),b=s.tabs.find(t=>t.id===second.id);return a.groupName&&a.groupName===b.groupName;},'drag onto tab creates group');
  assert.equal(await cmd('tab-drop',{source:originalId,zone:'end'}),true);
  assert.equal(await cmd('tab-drop',{source:second.id,zone:'end'}),true);
  await until(async()=>(await state()).tabs.every(t=>!t.groupName),'drag out removes membership');
  report.dragGrouping=true;
  // Real DOM fullscreen in a native WebContentsView must cover the entire
  // BrowserWindow, not merely the former page rectangle below the address bar.
  const viewOf=w=>win.contentView.children.find(v=>v.webContents===w);
  await cmd('panel','settings');await until(async()=>(await state()).panel==='settings','settings panel open');
  const normalBounds=viewOf(original).getBounds();assert.equal(normalBounds.y,80);
  original.focus();
  await original.executeJavaScript('document.documentElement.requestFullscreen().then(()=>true)',true);
  await until(()=>{const b=viewOf(original).getBounds(),[w,h]=win.getContentSize();return win.isFullScreen()&&b.x===0&&b.y===0&&b.width===w&&b.height===h&&!viewOf(secondWc).getVisible();},'native fullscreen covers entire window');
  await original.executeJavaScript('document.exitFullscreen().then(()=>true)');
  await until(()=>!win.isFullScreen()&&viewOf(original).getBounds().y===80,'native fullscreen restored');
  await until(async()=>(await state()).panel==='settings','previous panel restored');
  await cmd('panel','settings');
  await until(async()=>!(await state()).panel,'settings closed');
  original.focus();await original.executeJavaScript('document.documentElement.requestFullscreen().then(()=>true)',true);
  await until(()=>win.isFullScreen()&&viewOf(original).getBounds().y===0,'second fullscreen');
  original.sendInputEvent({type:'keyDown',keyCode:'A',modifiers:['control']});original.sendInputEvent({type:'keyUp',keyCode:'A',modifiers:['control']});
  await delay(250);assert.ok(win.isFullScreen()&&await original.executeJavaScript('!!document.fullscreenElement'),'Ctrl+A must not exit fullscreen');
  original.sendInputEvent({type:'keyDown',keyCode:'Escape'});original.sendInputEvent({type:'keyUp',keyCode:'Escape'});
  await until(async()=>!win.isFullScreen()&&viewOf(original).getBounds().y===80&&!(await original.executeJavaScript('!!document.fullscreenElement')),'Escape exits both fullscreen states');
  report.nativeFullscreen=true;
  const groupMenu=item(await openMenu(second.id),/^(Dodaj do grupy|Add to group)$/i).submenu;
  click(groupMenu,/^(Nowa grupa|New group)$/i);
  await until(async()=>(await state()).groupTarget===second.id,'group editor');
  assert.equal(await cmd('tab-group-save',{id:second.id,name:'QA group'}),true);
  await until(async()=>(await state()).tabs.find(t=>t.id===second.id).groupName==='QA group','group persisted in state');
  const join=item(await openMenu(originalId),/^(Dodaj do grupy|Add to group)$/i).submenu;
  click(join,/^QA group$/);
  await until(async()=>(await state()).tabs.find(t=>t.id===originalId).groupName==='QA group','joined group');
  assert.equal(await cmd('tab-group-toggle','QA group'),true);
  await until(async()=>{const s=await state();return s.tabs.every(t=>t.groupCollapsed);},'group collapsed');
  await until(()=>ui.executeJavaScript('document.querySelectorAll("#tabs .tab:not([hidden])").length===1'),'active tab stays visible');
  assert.equal(await cmd('tab-group-toggle','QA group'),true);
  await until(async()=>(await state()).tabs.every(t=>!t.groupCollapsed),'group expanded');
  click(await openMenu(second.id),/^(Pokaż obok bieżącej karty|Show beside current tab)$/i);
  await until(async()=>(await state()).split?.length===2,'split enabled');
  const views=()=>win.contentView.children.filter(v=>v.webContents===original||v.webContents===secondWc);
  await until(()=>views().length===2&&views().every(v=>v.getVisible()),'both native views visible');
  const rects=views().map(v=>v.getBounds()).sort((a,b)=>a.x-b.x);assert.ok(rects[0].x+rects[0].width<=rects[1].x,'split views do not overlap');
  await cmd('select',second.id);await until(async()=>(await state()).active===second.id,'right pane active');
  assert.equal(await secondWc.executeJavaScript('document.querySelector("h1").textContent'),'Local fixture');
  await cmd('select',originalId);await until(async()=>(await state()).active===originalId,'left pane active');
  click(await openMenu(second.id),/^(Zamknij widok dzielony|Close split view)$/i);
  await until(async()=>!(await state()).split,'split disabled');
  await until(()=>views().filter(v=>v.getVisible()).length===1,'single visible view restored');
  await delay(700);
  const persisted=JSON.parse(fs.readFileSync(path.join(root,'profile','myhrome.json'),'utf8'));
  assert.ok(persisted.vault&&!Object.hasOwn(persisted,'groups'),'group metadata is encrypted');
  const vault=JSON.parse(safeStorage.decryptString(Buffer.from(persisted.vault,'base64')));
  assert.equal(vault.groups.filter(g=>g?.name==='QA group').length,2,'both groups in encrypted session');
  click(await openMenu(originalId),/^(Usuń z grupy|Remove from group)$/i);
  await cmd('close',second.id);
  await until(async()=>(await state()).tabs.length===1,'regression fixture cleanup');
  await until(()=>webContents.getAllWebContents().every(w=>baseline.has(w.id)),'regression content released');
  // Actual note renderer -> IPC -> encrypted on-disk acknowledgement -> reload.
  await cmd('note');
  const note=await until(()=>webContents.getAllWebContents().find(w=>w.getURL().startsWith('myhrome://note/#')&&!w.isLoading()),'note tab');
  await until(()=>note.executeJavaScript('document.querySelector("#ed")?.isContentEditable'),'note loaded before edits');
  await note.executeJavaScript('document.querySelector("#ed").innerText="QA durable note";document.querySelector("#ed").dispatchEvent(new Event("input",{bubbles:true}))');
  const noteId=note.getURL().split('#')[1];
  await until(()=>{try{const p=JSON.parse(fs.readFileSync(path.join(root,'profile','myhrome.json'),'utf8'));return JSON.parse(safeStorage.decryptString(Buffer.from(p.vault,'base64'))).notes[noteId]==='QA durable note';}catch{return false;}},'note persisted in encrypted vault');
  note.reload();await until(async()=>{try{return await note.executeJavaScript('document.querySelector("#ed")?.isContentEditable&&document.querySelector("#ed").innerText==="QA durable note"');}catch{return false;}},'note survives reload');
  const noteTab=await until(async()=>(await state()).tabs.find(t=>t.url===note.getURL()),'note tab state');
  await cmd('close',noteTab.id);await until(async()=>(await state()).tabs.length===1,'note cleanup');
  await until(()=>webContents.getAllWebContents().every(w=>baseline.has(w.id)),'note renderer released');
  report.features={pin:true,groups:true,encryptedSession:true,split:true,noteDurability:true};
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
