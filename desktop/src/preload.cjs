const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('myhrome',{
  command:(command,arg)=>ipcRenderer.invoke('browser:command',command,arg),
  capture:fn=>ipcRenderer.on('capture-tab',(_e,m)=>fn(m)),stopRecord:fn=>{const f=()=>fn();ipcRenderer.on('record-stop',f);return ()=>ipcRenderer.removeListener('record-stop',f);},
  subscribe:listener=>{const handler=(_event,state)=>listener(state);ipcRenderer.on('state',handler);return ()=>ipcRenderer.removeListener('state',handler);},
  blend:(start,end)=>{ipcRenderer.on('blend',(_e,m)=>start(m));ipcRenderer.on('blend-end',()=>end());},
  status:fn=>ipcRenderer.on('status',(_e,text)=>fn(String(text||''))),
  suggestionsClosed:listener=>{ipcRenderer.on("address-suggestions-closed",()=>listener());},
  focus:listener=>{const handler=()=>listener();ipcRenderer.on('focus-address',handler);return ()=>ipcRenderer.removeListener('focus-address',handler);}
});
