"use strict";
function collect(metrics,startup,tabs,cores){const rows=Array.isArray(metrics)?metrics:[],number=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:0;
 const known=rows.filter(m=>Number.isFinite(m.cpu?.percentCPUUsage)&&m.cpu.percentCPUUsage>=0);
 const phases={};for(const k of ["appReady","uiReady","protectionReady","firstPageLoad"])if(Number.isFinite(startup[k])&&startup[k]>=0)phases[k]=Math.round(startup[k]);
 return {memoryBytes:rows.reduce((n,m)=>n+number(m.memory?.workingSetSize)*1024,0),processes:rows.length,cpuPercent:known.length?Math.round(known.reduce((n,m)=>n+m.cpu.percentCPUUsage,0)*10)/10:null,cpuProcesses:known.length,logicalCores:cores,tabs:tabs.length,privateTabs:tabs.filter(t=>t.priv).length,deferredTabs:tabs.filter(t=>t.deferred).length,playingTabs:tabs.filter(t=>t.audible).length,syncTabs:tabs.filter(t=>t.sync).length,startup:phases};}
module.exports={collect};
