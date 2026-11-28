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
    enableHeuristicDetection: true,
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
  return instance;
}

module.exports = { consentConfig, initResponse, startConsent };
