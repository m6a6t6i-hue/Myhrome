'use strict';
// Visual polish for the initial paint only. Network and cosmetic protection keep running after reveal.
const ATTR='data-myhrome-veil';
const FIRST_CONTENT_BUDGET=360, QUIET_MS=70, MIN_CONTENT_MS=90, FADE_MS=200, EMPTY_LIMIT=2500, SPINNER_DELAY=950;
function startVeil(doc=document,opts={}){
  try{return createVeil(doc,opts);}catch{try{opts.onReveal?.();opts.onReady?.();}catch{}return Object.assign(()=>{},{poke(){},prepared(){},reveal(){}});}
}
function createVeil(doc,opts){
  const w=doc.defaultView;
  let announced=false,finished=false;
  const announce=()=>{if(!announced){announced=true;try{opts.onReveal?.();}catch{}}};
  const notify=()=>{if(!finished){finished=true;announce();try{opts.onReady?.();}catch{}}};
  const skip=()=>{notify();return Object.assign(()=>{},{poke(){},prepared(){},reveal(){}});};
  if(!w||w.top!==w||!/^https?:$/.test(w.location.protocol)||/jsdom/.test(w.navigator.userAgent)||doc.contentType&&!/html/.test(doc.contentType)||w.matchMedia?.('(prefers-reduced-motion: reduce)').matches||w.performance?.getEntriesByType?.('navigation')?.[0]?.type==='back_forward')return skip();
  const clock=()=>w.performance.now(),started=clock();
  let first=null,last=started,prepared=false,done=false,timer,root,mo,observer;
  const style=doc.createElement('style');
  style.textContent=
    'html['+ATTR+'="in"] body{filter:blur(5px)!important;opacity:.92!important;transition:none!important}'+
    'html['+ATTR+'="out"] body{filter:blur(0)!important;opacity:1!important;transition:filter .2s ease-out,opacity .2s ease-out!important}';
  const host=doc.createElement('myhrome-veil');
  // Never cover hit-testing: the consent and cleanup code needs elementFromPoint on the real page.
  host.style.cssText='all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;display:block';
  const shadow=host.attachShadow({mode:'closed'});
  shadow.innerHTML='<style>.ring{display:none;position:absolute;top:50%;left:50%;width:30px;height:30px;margin:-15px;border:2px solid #8da6b755;border-top-color:#8da6b7;border-radius:50%;animation:spin .85s linear infinite}.show .ring{display:block}@keyframes spin{to{transform:rotate(360deg)}}</style><div class="state"><div class="ring"></div></div>';
  const indicator=shadow.querySelector('.state');
  function mount(){root=doc.documentElement;if(!root||done)return;root.setAttribute(ATTR,'in');root.append(style,host);}
  if(doc.documentElement)mount();else{mo=new w.MutationObserver(()=>{if(doc.documentElement){mo.disconnect();mount();}});mo.observe(doc,{childList:true});}
  function content(){
    const body=doc.body;if(!body)return false;
    // Prefer a real paint entry. Fallback for Gecko and canvas/image-only pages: a visible content element or text.
    if(w.performance?.getEntriesByName?.('first-contentful-paint')?.length)return true;
    const candidate=body.querySelector('main,article,h1,h2,p,a,button,input,img,video,canvas,svg,[role=main]');
    if(candidate&&candidate.getClientRects().length)return true;
    return Array.from(body.childNodes).slice(0,20).some(n=>n.nodeType===3&&n.textContent.trim().length>0||n.nodeType===1&&!/^(SCRIPT|STYLE|LINK|NOSCRIPT|TEMPLATE)$/.test(n.tagName)&&n.getClientRects().length>0);
  }
  function markContent(){if(first===null)first=clock();indicator.classList.remove('show');}
  try{observer=new w.PerformanceObserver(list=>{if(list.getEntries().some(x=>x.name==='first-contentful-paint'))markContent();});observer.observe({type:'paint',buffered:true});}catch{}
  function dispose(){w.clearTimeout(timer);mo?.disconnect();observer?.disconnect();root?.removeAttribute(ATTR);style.remove();host.remove();}
  function reveal(){
    if(done)return;done=true;w.clearTimeout(timer);observer?.disconnect();mo?.disconnect();indicator.classList.remove('show');
    if(!root){dispose();notify();return;}
    root.setAttribute(ATTR,'out');announce();w.setTimeout(()=>{dispose();notify();},FADE_MS+30);
  }
  function check(){
    if(done)return;const now=clock();
    if(first===null&&content())markContent();
    if(first!==null){
      if(now-first>=FIRST_CONTENT_BUDGET||prepared&&now-first>=MIN_CONTENT_MS&&now-last>=QUIET_MS){reveal();return;}
    }else{
      if(opts.spinner!==false&&now-started>=SPINNER_DELAY)indicator.classList.add('show');
      if(now-started>=EMPTY_LIMIT){reveal();return;}
    }
    timer=w.setTimeout(check,40);
  }
  w.addEventListener('pagehide',()=>{done=true;dispose();},{once:true});
  timer=w.setTimeout(check,40);
  return Object.assign(reveal,{reveal,poke(){if(!done)last=clock();},prepared(){prepared=true;}});
}
function softLeave(){} // never blur an outgoing or cached document
module.exports={startVeil,softLeave,FIRST_CONTENT_BUDGET,FADE_MS};
