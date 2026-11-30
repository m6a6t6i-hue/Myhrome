'use strict';
// A site can fullscreen a player container while its video and nested wrappers still
// have stale inline geometry. Normalize only the selected video's ancestor chain,
// never reparent or modify a video in ordinary page mode.
const BOX={position:'absolute',top:'0',right:'0',bottom:'0',left:'0',width:'100%',height:'100%','min-width':'0','min-height':'0','max-width':'none','max-height':'none','margin-top':'0','margin-right':'0','margin-bottom':'0','margin-left':'0','padding-top':'0','padding-right':'0','padding-bottom':'0','padding-left':'0','border-top-width':'0','border-right-width':'0','border-bottom-width':'0','border-left-width':'0','box-sizing':'border-box',transform:'none',translate:'none',rotate:'none',scale:'none','aspect-ratio':'auto'};
const WRAPPER={...BOX,'overflow-x':'visible','overflow-y':'visible','clip-path':'none'};
const VIDEO={...BOX,display:'block','object-fit':'contain','object-position':'center',float:'none'};
function fitFullscreenVideo(video, parent){
  const doc=video.ownerDocument,win=doc.defaultView;
  const nodes=[];
  for(let n=video;n&&n!==parent;n=n.parentElement)nodes.push(n);
  if(!nodes.length||!parent.contains(video)||doc.fullscreenElement!==parent)return null;
  const records=nodes.map((node,i)=>({node,original:new Map(),applied:new Map(),rules:i===0?VIDEO:WRAPPER}));
  let stopped=false,scheduled=0,angle=0,flipped=false;
  function videoRules(){
    if(!angle&&!flipped)return {...VIDEO,'transform-origin':'50% 50%'};
    const w=parent.clientWidth,h=parent.clientHeight;
    if(!w||!h)return VIDEO;
    const quarter=angle===90||angle===270;
    return {...VIDEO,top:'50%',left:'50%',right:'auto',bottom:'auto',width:(quarter?h:w)+'px',height:(quarter?w:h)+'px',transform:'translate(-50%, -50%) '+(flipped?'scaleX(-1) ':'')+'rotate('+angle+'deg)','transform-origin':'50% 50%'};
  }
  function refresh(){
    if(stopped||doc.fullscreenElement!==parent||!parent.contains(video))return;
    for(const {node,original,applied,rules} of records){
      const desired=node===video?videoRules():rules;
      for(const [key,value] of Object.entries(desired)){
        const style=node.style,current=[style.getPropertyValue(key),style.getPropertyPriority(key)];
        const last=applied.get(key);
        const unchanged=last&&current[0]===last[0]&&current[1]===last[1];
        if(unchanged&&last[2]===value)continue;
        if(!unchanged)original.set(key,current);
        style.setProperty(key,value,'important');
        applied.set(key,[style.getPropertyValue(key),style.getPropertyPriority(key),value]);
      }
    }
  }
  const observer=new win.MutationObserver(()=>{if(!scheduled&&!stopped)scheduled=win.requestAnimationFrame(()=>{scheduled=0;refresh();});});
  refresh();
  for(const {node} of records)observer.observe(node,{attributes:true,attributeFilter:['style']});
  return {refresh,setRotation(value,mirror=flipped){angle=((value%360)+360)%360;flipped=!!mirror;refresh();},restore(){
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
