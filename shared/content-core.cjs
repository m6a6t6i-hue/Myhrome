'use strict';
// Everything that runs inside each page frame, shared by the Windows preload and the Android content script.
const { startCleanup } = require('./page-cleanup.cjs');
const { createExtended } = require('./extended.cjs');
const { startConsent } = require('./consent.cjs');
const { startVideoGuard } = require('./video-guard.cjs');
const { startVeil, softLeave } = require('./page-veil.cjs');
const { later } = require('./calm.cjs');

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
function isComplexVideoSite(host) {
  return /(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$/i.test(host);
}
function startContent(host) {
  if (!/^https?:$/.test(location.protocol)) return;
  let stopped = false,
    cleanup = null,
    extended = null,
    timer = null,
    initial = true,
    observer = null,
    scanning = false,
    rescan = false;
  const early = [];
  // Desktop: inspect changed subtrees in bounded slices, not the entire page on every mutation.
  const incremental = host.incrementalCosmetics === true || isComplexVideoSite(location.hostname);
  const pending = new Map(), jobs = [];
  function enqueue(node, deep) {
    if (node?.nodeType !== 1) return;
    pending.set(node, !!deep || pending.get(node) === true);
  }
  function* changedNodes() {
    for (const [node, deep] of pending) jobs.push({ node, deep, first: true, walker: null });
    pending.clear();
    const deadline = performance.now() + 8;
    let visited = 0;
    while (jobs.length && visited < 500 && performance.now() < deadline) {
      const job = jobs[0];
      if (!job.node.isConnected) { jobs.shift(); continue; }
      let node;
      if (job.first) { job.first = false; node = job.node; }
      else if (job.deep) { job.walker ||= document.createTreeWalker(job.node, 1); node = job.walker.nextNode(); }
      if (!node) { jobs.shift(); continue; }
      visited++;
      yield node;
    }
  }
  const seen = { classes: new Set(), ids: new Set(), hrefs: new Set() };

  // Video tap protection starts at once (before page scripts add their listeners) and stops if the site is excepted.
  const conservative = host.conservativePage === true || isComplexVideoSite(location.hostname);
  let videoGuard = conservative ? () => {} : startVideoGuard(document, { armTap: host.armTap });
  // blurred page + favicon spinner until ads, banners and cookie prompts are gone
  const veil = conservative || host.veil === false ? Object.assign(() => {}, { poke() {} }) : startVeil(document);
  if (!conservative && host.veil !== false) softLeave(document);

  host.onBlocked?.((urls) => {
    if(stopped || conservative)return;
    if (cleanup) cleanup.collapse(urls);
    else early.push(...urls);
  });

  function apply(result) {
    if (!result) return;
    if (result.styles && host.insertCSS) host.insertCSS(result.styles);
    if (result.extended?.length) (extended ||= createExtended(document)).add(result.extended);
  }

  async function scanDom() {
    timer = null;
    if (stopped) return;
    if(scanning){rescan=true;return;}
    scanning=true;
    try {
    const lists = { classes: [], ids: [], hrefs: [] };
    let budget = 900;
    for (const e of incremental ? changedNodes() : document.querySelectorAll('[class],[id],a[href]')) {
      if (budget <= 0) { if (incremental) enqueue(e, false); break; }
      const pairs = [
        ['classes', e.classList ? [...e.classList] : []],
        ['ids', [e.id]],
        ['hrefs', [e.getAttribute('href')]],
      ];
      for (const [key, values] of pairs)
        for (const value of values)
          if (value && value.length < 256 && !seen[key].has(value)) {
            seen[key].add(value);
            lists[key].push(value);
            budget--;
          }
    }
    if (!initial && !lists.classes.length && !lists.ids.length && !lists.hrefs.length) return;
    try {
      const result=await host.cosmetics({initial,...lists});
      if(!stopped)apply(result);
    } catch {}
    initial = false;
    }finally{scanning=false;if((rescan || (incremental && (jobs.length || pending.size)))&&!stopped){rescan=false;schedule();}}
  }
  const schedule = () => {
    if(stopped)return;
    if(scanning){rescan=true;return;}
    if(!timer)timer=later(window,scanDom,200);
  };

  (async () => {
    const status = await host.status().catch(() => null);
    if (!status || stopped || !status.ads) {
      veil();
      videoGuard();
      videoGuard = () => {};
    }
    if (!status || stopped) return;
    if (status.cookies && host.AutoConsent) startConsent(host.AutoConsent, { init: host.consentInit, evaluate: (code, id) => (veil.poke(), host.evaluate(code, id)) });
    if (!status.ads && !status.cookies) return;
    if (status.ads || !incremental) {
      if (incremental) enqueue(document.documentElement, true);
      scanDom();
      observer = new MutationObserver((records) => {
        if (incremental) {
          for (const record of records) {
            if (record.type === 'attributes') enqueue(record.target, false);
            else for (const node of record.addedNodes) enqueue(node, true);
          }
          if (!pending.size) return;
        }
        schedule();
      });
      observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: incremental ? ['class','id','href'] : ['class', 'id'] });
    }
    const begin = () => {
      if (stopped) return;
      // Network blocking, maintained cosmetic rules, scriptlets and AutoConsent remain active.
      // Do not guess which player/feed ancestors to hide on these pages.
      if (conservative) { if (status.ads && !document.documentElement?.isConnected) return; if (status.ads) schedule(); return; }
      cleanup = startCleanup(document, { ...status, incremental, onActivity: veil.poke });
      if (early.length) cleanup.collapse(early.splice(0));
      schedule();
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
      early.length=0;pending.clear();jobs.length=0;for(const values of Object.values(seen))values.clear();
      extended?.stop();
      videoGuard();
      veil();
    },
  );
}

module.exports = { startContent, isComplexVideoSite };
