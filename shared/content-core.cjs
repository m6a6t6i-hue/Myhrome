'use strict';
// Everything that runs inside each page frame, shared by the Windows preload and the Android content script.
const { startCleanup } = require('./page-cleanup.cjs');
const { createExtended } = require('./extended.cjs');
const { startConsent } = require('./consent.cjs');
const { startVideoGuard } = require('./video-guard.cjs');
const { startVeil } = require('./page-veil.cjs');
const { later } = require('./calm.cjs');
const {collectBatch,commitBatch}=require('./cosmetic-batch.cjs');
const {createQueue}=require('./cosmetic-queue.cjs');

// host: {
//   status() -> Promise<{ads, cookies, consentMode} | null>
//   cosmetics({initial, classes, ids, hrefs}) -> Promise<{styles?, extended?}>
//   insertCSS?(css)                       (omit when the host injects styles itself)
//   consentInit(url, mainFrame) -> Promise<initResp | null>
//   evaluate(code, snippetId) -> Promise<any>
//   onBlocked(listener(urls[]))
//   AutoConsent                            (the library class)
//   armTap?(on)                            (host refuses new windows / cross-site navigation while on)
// }
function startContent(host) {
  if (!/^https?:$/.test(location.protocol)) return;
  let stopped = false,
    cleanup = null,
    extended = null,
    timer = null,
    initial = true,
    observer = null,
    scanning = false,
    rescan = false,failures=0;
  const early = [],queue=createQueue(document);let chunk=[];
  const seen = { classes: new Set(), ids: new Set(), hrefs: new Set() };

  // Video tap protection starts at once (before page scripts add their listeners) and stops if the site is excepted.
  let videoGuard = startVideoGuard(document, { armTap: host.armTap });
  // blurred page + favicon spinner until ads, banners and cookie prompts are gone
  const ready=()=>{if(window.top===window)host.onVeilReady?.();};
  const reveal=()=>{if(window.top===window)host.onVeilReveal?.();};
  const veil = host.veil === false ? (reveal(),ready(),Object.assign(() => {}, { poke() {},prepared() {} })) : startVeil(document,{onReady:ready,onReveal:reveal,spinner:host.veilSpinner!==false});
  let firstCleanup=false,firstCosmetics=false;
  const prepared=()=>{if(firstCleanup&&firstCosmetics)veil.prepared?.();};
  // No outgoing-document filter: it can survive bfcache and cause a second blur on return.

  host.onBlocked?.((urls) => {
    if(stopped)return;
    if (cleanup) cleanup.collapse(urls);
    else {for(const u of urls){if(early.length>=2000)break;early.push(u);}}
  });

  async function apply(result) {
    if (!result) return;
    if (result.styles && host.insertCSS) await host.insertCSS(result.styles);
    if (result.extended?.length) (extended ||= createExtended(document,host.scrollFriendly===true)).add(result.extended);
  }

  async function scanDom() {
    timer = null;
    if (stopped) return;
    if(scanning){rescan=true;return;}
    scanning=true;
    try {
    if(!chunk.length)chunk=host.scrollFriendly===true?queue.take(80,()=>performance.now(),2):queue.take();
    const {lists,more}=collectBatch(chunk.filter(e=>e.isConnected),seen,host.scrollFriendly===true?180:900);
    if (!initial && !lists.classes.length && !lists.ids.length && !lists.hrefs.length) {chunk=[];if(queue.pending())rescan=true;if(document.body){firstCosmetics=true;prepared();}return;}
    try {
      const result=await host.cosmetics({initial,...lists});
      if(!result)throw Error('No cosmetic response');
      if(!stopped){await apply(result);commitBatch(seen,lists);initial=false;failures=0;if(!more)chunk=[];if(more||queue.pending())rescan=true;}
      if(document.body){firstCosmetics=true;prepared();}
    } catch {if(++failures<3&&!stopped)rescan=true;}
    }finally{scanning=false;if(rescan&&!stopped){rescan=false;schedule();}}
  }
  const schedule = () => {
    if(stopped)return;
    if(scanning){rescan=true;return;}
    if(!timer)timer=later(window,scanDom,queue.pending()||chunk.length?40:200);
  };

  (async () => {
    const status = await host.status().catch(() => null);
    if (!status || stopped || !status.ads) {
      veil();
      videoGuard();
      videoGuard = () => {};
    }
    if (!status || stopped) return;
    if (status.cookies && host.AutoConsent) startConsent(host.AutoConsent, { init: async (url,mainFrame)=>{const response=await host.consentInit(url,mainFrame);if(response&&host.scrollFriendly===true)response.config={...response.config,enablePopupMutationObserver:false,detectRetries:5};return response;}, evaluate: (code, id) => (veil.poke(), host.evaluate(code, id)) });
    if (!status.ads && !status.cookies) return;
    observer=new MutationObserver(records=>{queue.mutate(records);if(queue.pending())schedule();});
    observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['class','id','href']});
    queue.seed(document.documentElement);if(host.scrollFriendly===true)schedule();else scanDom();
    const begin = () => {
      if (stopped) return;
      cleanup = startCleanup(document, { ...status, scrollFriendly:host.scrollFriendly===true, onActivity: veil.poke });
      if (early.length) cleanup.collapse(early.splice(0));
      firstCleanup=true;prepared();schedule();
    };
    if (document.body) begin();
    else document.addEventListener('DOMContentLoaded', begin, { once: true });
  })();

  addEventListener(
    'pagehide',
    (e) => {
      if (e.persisted||stopped) return;
      stopped = true;
      observer?.disconnect();
      clearTimeout(timer);
      cleanup?.();
      queue.clear();chunk=[];early.length=0;for(const values of Object.values(seen))values.clear();
      extended?.stop();
      videoGuard();
      veil();
    },
  );
}

module.exports = { startContent };
