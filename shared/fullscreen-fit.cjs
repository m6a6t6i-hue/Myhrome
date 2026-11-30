'use strict';
// A site can fullscreen a player container while its video and nested wrappers still
// have stale inline geometry. Normalize only the selected video's ancestor chain,
// never reparent or modify a video in ordinary page mode.
const BOX={position:'absolute',inset:'0',width:'100%',height:'100%','min-width':'0','min-height':'0','max-width':'none','max-height':'none',margin:'0',padding:'0',border:'0','box-sizing':'border-box',transform:'none',translate:'none',rotate:'none',scale:'none','aspect-ratio':'auto'};
const WRAPPER={...BOX,overflow:'visible','clip-path':'none'};
const VIDEO={...BOX,display:'block','object-fit':'contain','object-position':'center',float:'none'};
function fitFullscreenVideo(video, parent){
  const doc=video.ownerDocument,win=doc.defaultView;
  const nodes=[];
  for(let n=video;n&&n!==parent;n=n.parentElement)nodes.push(n);
  if(!nodes.length||!parent.contains(video)||doc.fullscreenElement!==parent)return null;
  const records=nodes.map((node,i)=>({node,original:new Map(),applied:new Map(),rules:i===0?VIDEO:WRAPPER}));
  let stopped=false,scheduled=0;
  function refresh(){
    if(stopped||doc.fullscreenElement!==parent||!parent.contains(video))return;
    for(const {node,original,applied,rules} of records){
      for(const [key,value] of Object.entries(rules)){
        const style=node.style,current=[style.getPropertyValue(key),style.getPropertyPriority(key)];
        const last=applied.get(key);
        if(last&&current[0]===last[0]&&current[1]===last[1])continue;
        original.set(key,current);
        style.setProperty(key,value,'important');
        applied.set(key,[style.getPropertyValue(key),style.getPropertyPriority(key)]);
      }
    }
  }
  const observer=new win.MutationObserver(()=>{if(!scheduled&&!stopped)scheduled=win.requestAnimationFrame(()=>{scheduled=0;refresh();});});
  refresh();
  for(const {node} of records)observer.observe(node,{attributes:true,attributeFilter:['style']});
  return {refresh,restore(){
    if(stopped)return;stopped=true;observer.disconnect();win.cancelAnimationFrame(scheduled);
    for(const {node,original,applied} of records){
      for(const [key,previous] of original){
        const style=node.style,last=applied.get(key);
        if(style.getPropertyValue(key)!==last[0]||style.getPropertyPriority(key)!==last[1])continue;
        if(previous[0])style.setProperty(key,previous[0],previous[1]);else style.removeProperty(key);
      }
    }
  }};
}
module.exports={fitFullscreenVideo};
