'use strict';
const {createQueue}=require('./cosmetic-queue.cjs');
const SELECTOR='video,audio,video source,audio source,a[href]';
const LINK=/\.(?:mp4|webm|mp3|m4a|aac|flac|ogg|opus|wav|m3u8|mpd)(?:[?#]|$)/i;
function createMediaIndex(doc){
 const elements=new Set(),queue=createQueue(doc,n=>elements.has(n)||n.matches(SELECTOR));
 function update(n){if(n.isConnected&&n.matches(SELECTOR)&&(n.tagName!=='A'||LINK.test(n.href)))elements.add(n);else elements.delete(n);}
 function mutate(records){
   // A changing base URL can change every relative link.
   for(const r of records){if(r.target?.tagName==='BASE'||[...(r.addedNodes||[]),...(r.removedNodes||[])].some(n=>n.tagName==='BASE')){queue.seed(doc.documentElement);break;}}
   queue.mutate(records);
 }
 function take(){for(const n of queue.take(240,()=>doc.defaultView.performance.now(),3))update(n);}
 function full(){queue.clear();elements.clear();for(const n of doc.querySelectorAll(SELECTOR))update(n);}
 function rows(add){
   const live=[];
   for(const n of elements){if(!n.isConnected||!n.matches(SELECTOR)||n.tagName==='A'&&!LINK.test(n.href)){elements.delete(n);continue;}live.push(n);}
   // Preserve the original document-order preference even after incremental updates.
   live.sort((a,b)=>a===b?0:a.compareDocumentPosition(b)&4?-1:1);
   for(const n of live){const url=n.currentSrc||n.src||n.href||'';add(url,n.type||'',n.tagName);}
 }
 return {seed:()=>queue.seed(doc.documentElement),mark:queue.mark,mutate,take,full,rows,pending:queue.pending,clear(){queue.clear();elements.clear();}};
}
module.exports={createMediaIndex};
