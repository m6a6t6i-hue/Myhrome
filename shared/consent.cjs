'use strict';
// Cookie consent automation. Content side wraps DuckDuckGo autoconsent (rules for several hundred consent
// platforms, including the IAB TCF ones used by Polish portals). Host side builds the per-frame init response.

function consentConfig(mode) {
  const accept = mode !== 'reject';
  return {
    enabled: true,
    autoAction: accept ? 'optIn' : 'optOut',
    disabledCmps: [],
    enablePrehide: true,
    enableCosmeticRules: true,
    enableGeneratedRules: true,
    // Only feeds autoconsent's own telemetry report (heuristicPatterns), which Myhrome never reads, and costs a
    // full-document innerText (forced layout) on every detection retry while the page is being scrolled.
    enableHeuristicDetection: false,
    enablePopupMutationObserver: true,
    detectRetries: 20,
    isMainWorld: false,
    prehideTimeout: 2500,
    visualTest: false,
    logs: { lifecycle: false, rulesteps: false, detectionsteps: false, evals: false, errors: false, messages: false, waits: false },
    performanceLoggingEnabled: false,
    heuristicPopupSearchTimeout: 100,
    enableHeuristicHitTest: true,
    // the heuristic mode of autoconsent can only reject; accepting unknown banners is done by page-cleanup.cjs
    heuristicMode: accept ? 'off' : 'tier2',
  };
}

// Host side. compact: parsed compact-rules.json, filter: filterCompactRules from the library.
function initResponse(filter, compact, { url, mainFrame, mode }) {
  return {
    type: 'initResp',
    config: consentConfig(mode),
    rules: { autoconsent: [], compact: filter(compact, { url, mainFrame }) },
  };
}

// Content side. host: { init(url, mainFrame) -> Promise<initResp|null>, evaluate(code, snippetId) -> Promise<any>, done?(msg) }
function startConsent(AutoConsent, host) {
  let instance = null;
  const send = async (msg) => {
    try {
      if (msg.type === 'init') {
        const resp = await host.init(msg.url, window.top === window);
        if (resp && instance) instance.receiveMessageCallback(resp);
      } else if (msg.type === 'eval') {
        let result = false;
        try {
          result = await host.evaluate(msg.code, msg.snippetId);
        } catch {}
        instance?.receiveMessageCallback({ type: 'evalResp', id: msg.id, result });
      } else if (msg.type === 'optInResult' || msg.type === 'optOutResult' || msg.type === 'autoconsentDone') {
        host.done?.(msg);
      }
    } catch {}
  };
  try {
    instance = new AutoConsent(send);
  } catch {
    return null;
  }
  calmDetection(instance, host.busy, host.handled);
  return instance;
}

// CMP detection keeps all its attempts, but they never start in the middle of a fling (wait until the page is
// still, at most 2 s), and after the first six they are spaced 1 s further apart: the same 21 tries cover ~25 s
// instead of ~10 s, so late banners are still found while the first scrolls of a page meet far fewer bursts.
// Rule steps (clicks, waits inside a CMP's own flow) are not touched.
// Once the banner has been answered (our own heuristic clicked it), further attempts would search for a popup
// that is already gone: they end there.
function calmDetection(instance, busy, handled = () => false) {
  if (!busy || typeof instance?.findCmp !== 'function') return;
  const find = instance.findCmp.bind(instance);
  let attempt = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  instance.findCmp = async (retries) => {
    if (++attempt > 6) await sleep(1000);
    const until = Date.now() + 2000;
    for (let d = busy(); d > 0 && Date.now() < until; d = busy()) await sleep(Math.min(d + 40, until - Date.now()));
    if (handled()) return [];
    return find(retries);
  };
}

module.exports = { consentConfig, initResponse, startConsent, calmDetection };
