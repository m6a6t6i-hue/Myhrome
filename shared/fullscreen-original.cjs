'use strict';
// A known site player should remain in its own fullscreen container, so its original UI can be restored.
const PLAYER_ROOTS='#movie_player,.html5-video-player,.video-js,.jwplayer,.plyr,.shaka-video-container,.dplayer,.art-video-player,.fp-player,.mejs__container';
const CONTROL_SELECTORS=[
 '.ytp-chrome-top','.ytp-chrome-bottom','.ytp-gradient-top','.ytp-gradient-bottom','.ytp-bezel','.ytp-large-play-button','.ytp-settings-menu','.ytp-popup.ytp-panel-menu','.ytp-doubletap-ui-legacy',
 '.vjs-control-bar','.vjs-big-play-button','.vjs-menu','.vjs-modal-dialog.vjs-text-track-settings',
 '.jw-controlbar','.jw-display','.jw-settings-menu','.jw-title',
 '.plyr__controls','.plyr__control--overlaid','.plyr__menu__container',
 '.shaka-bottom-controls','.shaka-play-button-container','.shaka-overflow-menu','.shaka-scrim-container',
 '.dplayer-controller','.dplayer-bezel','.art-controls','.art-control-bar','.art-bottom','.art-state',
 '.fp-controls','.fp-ui .fp-play','.mejs__controls','.mejs__overlay-play',
 '.video-controls','.player-controls','.media-controls','.control-bar','.controlbar'
].join(',');
const CONTENT='video,audio,canvas,iframe,[class*="caption" i]:not(button),[class*="subtitle" i]:not(button),[role="alert"],[aria-live="assertive"],myhrome-controls';
const PROPS={opacity:'0','pointer-events':'none',visibility:'hidden'};
function preferredPlayer(video){
 const root=video.closest?.(PLAYER_ROOTS);
 return root&&root!==video&&root.querySelectorAll('video').length===1?root:null;
}
function originalControls(video,parent){
 const hidden=new Map(),swept=new Set();
 let active=false,observer=null,priorNative=video.controls,forcedNative=false;
 const framed=parent.tagName==='MYHROME-FS';
 const safe=n=>n!==parent&&n.matches?.(CONTROL_SELECTORS)&&!n.matches(CONTENT)&&!n.querySelector(CONTENT);
 function restoreNode(n){
  const before=hidden.get(n);if(!before)return;hidden.delete(n);
  for(const [key,[value,priority]] of Object.entries(before)){
   if(n.style.getPropertyValue(key)!==PROPS[key]||n.style.getPropertyPriority(key)!=='important')continue;
   if(value)n.style.setProperty(key,value,priority);else n.style.removeProperty(key);
  }
  if(!n.getAttribute('style'))n.removeAttribute('style');
 }
 function hideNode(n){
  if(swept.has(n)){hideForced(n);return;}
  if(!safe(n)){restoreNode(n);return;}
  // Already ours: put the properties back if the player rewrote the element's style attribute
  // (YouTube mobile does when it shows its controls), otherwise its UI came back over ours.
  if(hidden.has(n)){reapply(n);return;}
  const before={};
  for(const [key,value] of Object.entries(PROPS)){before[key]=[n.style.getPropertyValue(key),n.style.getPropertyPriority(key)];n.style.setProperty(key,value,'important');}
  hidden.set(n,before);
 }
 // Everything the player draws next to the picture, found by structure rather than by class names (YouTube
 // mobile's controls match none of the known ones): along the video's ancestors up to the fullscreen element,
 // every sibling is hidden unless it is or holds picture, captions, alerts or our own controls; a sibling that
 // holds some of those is opened and its other children are hidden instead.
 const SKIP=/^(SCRIPT|STYLE|LINK|TEMPLATE|SOURCE|TRACK|META|NOSCRIPT)$/;
 // What must stay visible: the picture, our controls, and caption text. A caption is a text box named
 // caption/subtitle with no controls in it; the player's CC button and the bar holding it are not captions.
 const PICTURE='video,audio,canvas,myhrome-controls',CAPTION='[class*="caption" i],[class*="subtitle" i]',CONTROL='button,[role="button"],[role="switch"],[role="checkbox"],input,select,a[href]';
 const captionText=(n)=>n.matches(CAPTION)&&!n.matches(CONTROL)&&!n.querySelector(CONTROL);
 function keep(n){
  if(n.matches(PICTURE)||captionText(n))return 'keep';
  if(n.querySelector(PICTURE))return 'open';
  for(const c of n.querySelectorAll(CAPTION))if(captionText(c))return 'open';
  return 'hide';
 }
 function sweepIn(el,depth){
  for(const c of el.children){
   if(SKIP.test(c.tagName))continue;
   const k=keep(c);
   if(k==='keep')continue;
   if(k==='open'){if(depth<8)sweepIn(c,depth+1);continue;}
   swept.add(c);hideForced(c);
  }
 }
 function sweep(){
  if(!active||!parent.contains(video))return;
  for(const n of swept)if(!n.isConnected||keep(n)!=='hide'){swept.delete(n);restoreNode(n);}
  for(let node=video;node&&node!==parent;){
   const p=node.parentElement;if(!p)break;
   for(const sib of p.children){
    if(sib===node||SKIP.test(sib.tagName))continue;
    const k=keep(sib);
    if(k==='keep')continue;
    if(k==='open'){sweepIn(sib,0);continue;}
    swept.add(sib);hideForced(sib);
   }
   node=p;
  }
 }
 // Writes only what differs, so our own style mutations settle at once (an engine that drops the priority
 // must not turn this into an endless observer loop: then only the value is compared).
 const lenient=new WeakSet();
 function reapply(n){
  const off=([key,value])=>n.style.getPropertyValue(key)!==value||(!lenient.has(n)&&n.style.getPropertyPriority(key)!=='important');
  const wrong=Object.entries(PROPS).filter(off);
  if(!wrong.length)return;
  for(const [key,value] of wrong)n.style.setProperty(key,value,'important');
  if(Object.entries(PROPS).some(off))lenient.add(n);
 }
 function hideForced(n){
  if(hidden.has(n)){reapply(n);return;}
  const before={};
  for(const [key,value] of Object.entries(PROPS)){before[key]=[n.style.getPropertyValue(key),n.style.getPropertyPriority(key)];n.style.setProperty(key,value,'important');}
  hidden.set(n,before);
 }
 function scan(n){
  if(n.nodeType!==1)return;
  hideNode(n);
  for(const x of n.querySelectorAll(CONTROL_SELECTORS))hideNode(x);
 }
 function useMyhrome(){
  if(active)return;
  if(!forcedNative)priorNative=video.controls;
  forcedNative=false;active=true;video.controls=false;
  for(const n of parent.querySelectorAll(CONTROL_SELECTORS))hideNode(n);
  const Observer=parent.ownerDocument.defaultView.MutationObserver;
  observer=new Observer(records=>{
   for(const r of records){
    if(r.type==='attributes'){
     if(r.target===video&&r.attributeName==='controls'){if(video.controls)video.controls=false;continue;}
     hideNode(r.target);
    }else{
     for(const n of r.addedNodes)scan(n);
     const ancestor=r.target.closest?.(CONTROL_SELECTORS);if(ancestor)hideNode(ancestor);
    }
   }
   for(const n of hidden.keys())if(!parent.contains(n)){swept.delete(n);restoreNode(n);}
   sweep();
  });
  observer.observe(parent,{subtree:true,childList:true,attributes:true,attributeFilter:['class','id','controls','style','hidden']});
  sweep();
 }
 function useOriginal(){
  if(active){observer?.disconnect();observer=null;active=false;for(const n of hidden.keys())restoreNode(n);swept.clear();}
  video.controls=priorNative||framed;forcedNative=framed&&!priorNative;
 }
 function destroy(){
  observer?.disconnect();observer=null;
  for(const n of hidden.keys())restoreNode(n);swept.clear();
  if(active||forcedNative)video.controls=priorNative;
  active=false;forcedNative=false;
 }
 return {useMyhrome,useOriginal,destroy};
}
module.exports={originalControls,preferredPlayer,PLAYER_ROOTS};
