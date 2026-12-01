"use strict";
const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("suggestions",{on:fn=>ipcRenderer.on("address-suggestions",(_e,m)=>fn(m)),pick:i=>ipcRenderer.send("address-suggestion-pick",i)});
