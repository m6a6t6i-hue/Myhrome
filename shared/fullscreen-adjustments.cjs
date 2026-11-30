'use strict';
function validSegment(a,b,d){return Number.isFinite(a)&&Number.isFinite(b)&&Number.isFinite(d)&&a>=0&&b-a>=0.25&&b<=d;}
function createColorControls(video){
 const defaults={brightness:100,contrast:100,saturate:100,hue:0};let values={...defaults},dim=1,prior=null,applied=null,base='';
 const changed=()=>Object.keys(defaults).some(k=>values[k]!==defaults[k]);
 function restore(){if(prior&&video.style.getPropertyValue('filter')===applied&&video.style.getPropertyPriority('filter')==='important'){if(prior[0])video.style.setProperty('filter',prior[0],prior[1]);else video.style.removeProperty('filter');}prior=null;applied=null;base='';}
 function refresh(){
  if(!changed()&&dim===1){restore();return;}
  if(!prior||video.style.getPropertyValue('filter')!==applied||video.style.getPropertyPriority('filter')!=='important'){prior=[video.style.getPropertyValue('filter'),video.style.getPropertyPriority('filter')];base=video.ownerDocument.defaultView.getComputedStyle(video).filter; if(base==='none')base='';}
  const filters=[base,'brightness('+values.brightness/100*Math.max(.15,dim)+')','contrast('+values.contrast/100+')','saturate('+values.saturate/100+')','hue-rotate('+values.hue+'deg)'].filter(Boolean).join(' ');
  video.style.setProperty('filter',filters,'important');applied=video.style.getPropertyValue('filter');
 }
 return {changed,dim:()=>dim,set(k,v){if(!(k in defaults)||!Number.isFinite(v))return;values[k]=k==='hue'?Math.max(-180,Math.min(180,v)):Math.max(0,Math.min(200,v));refresh();},setDim(v){dim=Math.max(0,Math.min(1,v));refresh();},reset(){values={...defaults};dim=1;refresh();},restore};
}
module.exports={validSegment,createColorControls};
