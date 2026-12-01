const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('appDialog',{data:fn=>ipcRenderer.on('app-dialog:data',(_,m)=>fn(m)),theme:fn=>ipcRenderer.on('app-dialog:theme',(_,m)=>fn(m)),reply:i=>ipcRenderer.send('app-dialog:reply',i)});
