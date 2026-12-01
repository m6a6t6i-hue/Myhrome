'use strict';
const {BrowserWindow,ipcMain,dialog:native,screen}=require('electron');
const path=require('node:path');
function createDialogs(theme,translate){
 let tail=Promise.resolve(),active=null;
 function showMessageBox(parent,options={}){
   const buttons=(options.buttons?.length?options.buttons:[translate('OK')]).map(String);
   const cancel=Number.isInteger(options.cancelId)&&buttons[options.cancelId]!==undefined?options.cancelId:0;
   const defaultId=Number.isInteger(options.defaultId)&&buttons[options.defaultId]!==undefined?options.defaultId:cancel;
   const result=response=>({response,checkboxChecked:false});
   const run=()=>new Promise(resolve=>{
     if(!parent||parent.isDestroyed()){resolve(result(cancel));return;}
     const area=screen.getDisplayMatching(parent.getBounds()).workAreaSize;
     const width=Math.min(520,area.width-32),height=Math.min(area.height-32,Math.max(230,220+(buttons.length>3?buttons.length*39:0)+Math.min(200,Math.ceil(String(options.detail||'').length/65)*18)));
     let child,answer=cancel,finished=false;
     const cleanup=()=>{if(finished)return;finished=true;ipcMain.removeListener('app-dialog:reply',reply);if(active===child)active=null;resolve(result(answer));};
     const reply=(e,value)=>{if(!child||child.isDestroyed()||e.sender!==child.webContents||e.senderFrame!==child.webContents.mainFrame||!Number.isInteger(value)||value<0||value>=buttons.length)return;answer=value;child.close();};
     try{
       child=new BrowserWindow({parent,modal:true,show:false,frame:false,resizable:false,skipTaskbar:true,width,height,backgroundColor:theme().bg,webPreferences:{preload:path.join(__dirname,'app-dialog-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
       active=child;ipcMain.on('app-dialog:reply',reply);child.once('closed',cleanup);
       child.webContents.setWindowOpenHandler(()=>({action:'deny'}));child.webContents.on('will-navigate',e=>e.preventDefault());
       child.webContents.on('render-process-gone',()=>{if(!child.isDestroyed())child.destroy();});
       child.webContents.on('before-input-event',(e,i)=>{if(i.type==='keyDown'&&i.key==='Escape'){e.preventDefault();child.close();}});
       child.webContents.once('did-finish-load',()=>{if(child.isDestroyed())return;child.webContents.send('app-dialog:data',{title:String(options.title||'Myhrome'),message:String(options.message||''),detail:String(options.detail||''),type:options.type||'none',buttons,defaultId,cancel,theme:theme()});child.show();child.focus();});
       child.loadFile(path.join(__dirname,'app-dialog.html')).catch(()=>{if(!child.isDestroyed())child.destroy();});
     }catch{if(child&&!child.isDestroyed())child.destroy();cleanup();}
   });
   const task=tail.then(run,run);tail=task.catch(()=>{});return task;
 }
 return {showMessageBox,showOpenDialog:(...a)=>native.showOpenDialog(...a),showSaveDialog:(...a)=>native.showSaveDialog(...a),showErrorBox:(parent,title,detail)=>showMessageBox(parent,{type:'error',title,message:detail,buttons:[translate('OK')]}),refresh(){if(active&&!active.isDestroyed())active.webContents.send('app-dialog:theme',theme());}};
}
module.exports={createDialogs};
