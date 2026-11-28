"use strict";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};

// shared/shield-core.cjs
var require_shield_core = __commonJS({
  "shared/shield-core.cjs"(exports2, module2) {
    "use strict";
    function hostOf2(url) {
      try {
        return new URL(url).hostname;
      } catch {
        return "";
      }
    }
    function createShield2({ Request, parse, ads, annoyances }) {
      const allow = /* @__PURE__ */ new Set(), manual = /* @__PURE__ */ new Set();
      let consentMode = "accept";
      function engines(pageUrl) {
        const h = hostOf2(pageUrl);
        if (!h || allow.has(h)) return [];
        const list = [];
        if (ads) list.push(ads);
        if (annoyances && !manual.has(h)) list.push(annoyances);
        return list;
      }
      function request(details, pageUrl) {
        const list = engines(pageUrl || details.sourceUrl || details.url);
        if (!list.length) return {};
        const req = Request.fromRawDetails({
          url: details.url,
          type: details.type || "other",
          sourceUrl: details.sourceUrl || "",
          tabId: details.tabId,
          requestId: details.requestId
        });
        for (const engine of list) {
          const r = engine.match(req);
          if (r.redirect) return { redirect: r.redirect.dataUrl, filter: String(r.filter || "") };
          if (r.match) return { cancel: true, filter: String(r.filter || "") };
        }
        return {};
      }
      function csp(details, pageUrl) {
        const list = engines(pageUrl || details.url);
        const parts = [];
        for (const engine of list) {
          const d = engine.getCSPDirectives(
            Request.fromRawDetails({ url: details.url, type: details.type, sourceUrl: details.sourceUrl || details.url })
          );
          if (d) parts.push(d);
        }
        return parts.join(";");
      }
      const bounded = (x) => Array.isArray(x) ? x.filter((s) => typeof s === "string" && s.length < 256).slice(0, 1024) : [];
      function cosmetics({ url, pageUrl, initial, classes, ids, hrefs }) {
        const list = engines(pageUrl || url);
        const out = { styles: "", extended: [] };
        if (!list.length) return out;
        const p = parse(url);
        const styles = [];
        for (const engine of list) {
          const r = engine.getCosmeticsFilters({
            url,
            hostname: p.hostname || "",
            domain: p.domain || "",
            classes: bounded(classes),
            ids: bounded(ids),
            hrefs: bounded(hrefs),
            getBaseRules: !!initial,
            getRulesFromHostname: !!initial,
            getRulesFromDOM: true,
            getInjectionRules: false,
            getExtendedRules: !!initial
          });
          if (r.active === false) continue;
          if (r.styles) styles.push(r.styles);
          if (Array.isArray(r.extended)) out.extended.push(...r.extended);
        }
        out.styles = styles.join("\n");
        return out;
      }
      function scripts(url, pageUrl) {
        const list = engines(pageUrl || url);
        if (!list.length) return [];
        const p = parse(url);
        const out = [];
        for (const engine of list) {
          const r = engine.getCosmeticsFilters({
            url,
            hostname: p.hostname || "",
            domain: p.domain || "",
            getBaseRules: false,
            getRulesFromHostname: true,
            getRulesFromDOM: false,
            getInjectionRules: true,
            getExtendedRules: false
          });
          if (r.active !== false) out.push(...r.scripts);
        }
        return out;
      }
      function status(pageUrl) {
        const h = hostOf2(pageUrl);
        return {
          ads: !!h && !allow.has(h),
          cookies: !!h && !allow.has(h) && !manual.has(h),
          consentMode
        };
      }
      return {
        allow,
        manual,
        request,
        csp,
        cosmetics,
        scripts,
        status,
        setEngines(next) {
          if (next.ads) ads = next.ads;
          if (next.annoyances) annoyances = next.annoyances;
        },
        get consentMode() {
          return consentMode;
        },
        set consentMode(v) {
          consentMode = v === "reject" ? "reject" : "accept";
        }
      };
    }
    function scriptletBundle2(list) {
      if (!list.length) return "";
      return list.map((s) => "try{(function(){\n" + s + "\n})()}catch(e){}").join("\n");
    }
    module2.exports = { createShield: createShield2, scriptletBundle: scriptletBundle2, hostOf: hostOf2 };
  }
});

// shared/main-world.cjs
var require_main_world = __commonJS({
  "shared/main-world.cjs"(exports2, module2) {
    "use strict";
    function pageGuard() {
      if (window.__myhromeGuard) return;
      Object.defineProperty(window, "__myhromeGuard", { value: true });
      const clickable = "a[href],button,[role=button],[role=link],[role=menuitem],[role=tab],input,select,label,summary,area";
      let last = null, lastTime = 0;
      addEventListener(
        "pointerdown",
        (e) => {
          if (!e.isTrusted) return;
          last = e.composedPath()[0];
          lastTime = Date.now();
        },
        true
      );
      addEventListener(
        "keydown",
        (e) => {
          if (!e.isTrusted || e.key !== "Enter" && e.key !== " ") return;
          last = document.activeElement;
          lastTime = Date.now();
        },
        true
      );
      function sameSite(url) {
        try {
          const a = new URL(url, location.href).hostname.split(".").slice(-2).join(".");
          const b = location.hostname.split(".").slice(-2).join(".");
          return a === b;
        } catch {
          return false;
        }
      }
      function realTarget() {
        if (!last || Date.now() - lastTime > 5e3) return false;
        const el = last.nodeType === 1 ? last : last.parentElement;
        if (!el || !el.closest) return false;
        const hit = el.closest(clickable);
        if (!hit) return false;
        const s = getComputedStyle(hit);
        return s.visibility !== "hidden" && Number(s.opacity) > 0.05;
      }
      const open = window.open;
      window.open = new Proxy(open, {
        apply(target, self, args) {
          const active = navigator.userActivation ? navigator.userActivation.isActive : true;
          const url = args[0] == null ? "" : String(args[0]);
          if (!active) return null;
          if (url && !sameSite(url) && !realTarget()) return null;
          return Reflect.apply(target, self, args);
        }
      });
      try {
        if (window.Notification) {
          Object.defineProperty(Notification, "permission", { get: () => "denied", configurable: true });
          Notification.requestPermission = new Proxy(Notification.requestPermission, {
            apply(_t, _s, args) {
              if (typeof args[0] === "function") setTimeout(() => args[0]("denied"));
              return Promise.resolve("denied");
            }
          });
        }
      } catch {
      }
      try {
        const perms = navigator.permissions;
        if (perms && perms.query) {
          const query = perms.query;
          perms.query = new Proxy(query, {
            apply(t, self, args) {
              const name = args[0] && args[0].name;
              if (name === "notifications" || name === "push") {
                const status = Object.assign(new EventTarget(), { state: "denied", status: "denied", name, onchange: null });
                return Promise.resolve(status);
              }
              return Reflect.apply(t, self, args);
            }
          });
        }
      } catch {
      }
      try {
        if (window.PushManager && PushManager.prototype.permissionState)
          PushManager.prototype.permissionState = new Proxy(PushManager.prototype.permissionState, {
            apply: () => Promise.resolve("denied")
          });
      } catch {
      }
    }
    var pageGuardSource2 = "(" + pageGuard.toString() + ")();";
    module2.exports = { pageGuard, pageGuardSource: pageGuardSource2 };
  }
});

// shared/consent.cjs
var require_consent = __commonJS({
  "shared/consent.cjs"(exports2, module2) {
    "use strict";
    function consentConfig2(mode) {
      const accept = mode !== "reject";
      return {
        enabled: true,
        autoAction: accept ? "optIn" : "optOut",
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
        heuristicMode: accept ? "off" : "tier2"
      };
    }
    function initResponse2(filter, compact, { url, mainFrame, mode }) {
      return {
        type: "initResp",
        config: consentConfig2(mode),
        rules: { autoconsent: [], compact: filter(compact, { url, mainFrame }) }
      };
    }
    function startConsent(AutoConsent, host) {
      let instance = null;
      const send = async (msg) => {
        try {
          if (msg.type === "init") {
            const resp = await host.init(msg.url, window.top === window);
            if (resp && instance) instance.receiveMessageCallback(resp);
          } else if (msg.type === "eval") {
            let result = false;
            try {
              result = await host.evaluate(msg.code, msg.snippetId);
            } catch {
            }
            instance?.receiveMessageCallback({ type: "evalResp", id: msg.id, result });
          } else if (msg.type === "optInResult" || msg.type === "optOutResult" || msg.type === "autoconsentDone") {
            host.done?.(msg);
          }
        } catch {
        }
      };
      try {
        instance = new AutoConsent(send);
      } catch {
        return null;
      }
      return instance;
    }
    module2.exports = { consentConfig: consentConfig2, initResponse: initResponse2, startConsent };
  }
});

// shared/lists.json
var require_lists = __commonJS({
  "shared/lists.json"(exports2, module2) {
    module2.exports = {
      version: 4,
      resources: "https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/ublock-origin/resources.json",
      engines: {
        ads: [
          { file: "easylist.txt", url: "https://raw.githubusercontent.com/easylist/easylist/gh-pages/easylist.txt" },
          { file: "easyprivacy.txt", url: "https://raw.githubusercontent.com/easylist/easylist/gh-pages/easyprivacy.txt" },
          { file: "ublock-filters.txt", url: "https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt" },
          { file: "ublock-badware.txt", url: "https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/badware.txt" },
          { file: "ublock-privacy.txt", url: "https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/privacy.txt" },
          { file: "ublock-quick-fixes.txt", url: "https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/quick-fixes.txt" },
          { file: "ublock-unbreak.txt", url: "https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/unbreak.txt" },
          { file: "ublock-resource-abuse.txt", url: "https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/resource-abuse.txt" },
          { file: "peter-lowe.txt", url: "https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/peter-lowe/serverlist.txt" },
          { file: "polish-adblock.txt", url: "https://raw.githubusercontent.com/MajkiIT/polish-ads-filter/master/polish-adblock-filters/adblock.txt" }
        ],
        annoyances: [
          { file: "ublock-cookies.txt", url: "https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/annoyances-cookies.txt" },
          { file: "ublock-annoyances.txt", url: "https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/annoyances-others.txt" },
          { file: "fanboy-annoyance.txt", url: "https://raw.githubusercontent.com/easylist/easylist/gh-pages/fanboy-annoyance.txt" },
          { file: "polish-cookies.txt", url: "https://raw.githubusercontent.com/MajkiIT/polish-ads-filter/master/cookies_filters/adblock_cookies.txt" },
          { file: "polish-annoyances.txt", url: "https://raw.githubusercontent.com/PolishFiltersTeam/PolishAnnoyanceFilters/master/PPB.txt" }
        ]
      }
    };
  }
});

// shared/lists.cjs
var require_lists2 = __commonJS({
  "shared/lists.cjs"(exports2, module2) {
    "use strict";
    var spec2 = require_lists();
    var MAX_LIST = 16 * 1024 * 1024;
    function sameFolder(base, name) {
      const u = new URL(name, base);
      const b = new URL(base);
      if (u.origin !== b.origin) throw Error("Odrzucono do\u0142\u0105czenie spoza \u017Ar\xF3d\u0142a listy: " + name);
      return u.href;
    }
    async function download(fetch, url, timeout = 3e4) {
      const r = await fetch(url, { signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw Error("Nie uda\u0142o si\u0119 pobra\u0107 " + url + " (" + r.status + ")");
      const text = await r.text();
      if (text.length > MAX_LIST) throw Error("Lista jest zbyt du\u017Ca: " + url);
      return text;
    }
    async function fetchList(fetch, url, depth = 0, seen = /* @__PURE__ */ new Set()) {
      if (seen.has(url) || depth > 3) return "";
      seen.add(url);
      const text = await download(fetch, url);
      if (depth === 0 && !/^\s*(\[Adblock|!)/.test(text)) throw Error("Odrzucono nieprawid\u0142ow\u0105 list\u0119 filtr\xF3w: " + url);
      const out = [];
      for (const line of text.split(/\r?\n/)) {
        const m = /^!#include\s+(\S+)/.exec(line);
        if (m) out.push(await fetchList(fetch, sameFolder(url, m[1]), depth + 1, seen));
        else out.push(line);
      }
      return out.join("\n");
    }
    async function fetchAll2(fetch, onProgress = () => {
    }) {
      const result = { engines: {}, resources: "" };
      for (const [engine, lists] of Object.entries(spec2.engines)) {
        result.engines[engine] = [];
        for (const list of lists) {
          onProgress(list.file);
          result.engines[engine].push({ file: list.file, text: await fetchList(fetch, list.url) });
        }
      }
      result.resources = await download(fetch, spec2.resources);
      JSON.parse(result.resources);
      return result;
    }
    var config2 = {
      enableCompression: true,
      enableMutationObserver: true,
      loadExtendedSelectors: true,
      loadCosmeticFilters: true,
      loadNetworkFilters: true,
      enableHtmlFiltering: false
    };
    function compile2(FiltersEngine, texts, resources) {
      const engine = FiltersEngine.parse(texts.join("\n"), config2);
      if (resources) engine.updateResources(resources, "r" + resources.length);
      return engine.serialize();
    }
    module2.exports = { spec: spec2, fetchList, fetchAll: fetchAll2, compile: compile2, config: config2 };
  }
});

// shared/main-entry.cjs
var { createShield, scriptletBundle, hostOf } = require_shield_core();
var { pageGuardSource } = require_main_world();
var { initResponse, consentConfig } = require_consent();
var { spec, fetchAll, compile, config } = require_lists2();
module.exports = { createShield, scriptletBundle, hostOf, pageGuardSource, initResponse, consentConfig, spec, fetchAll, compile, config };
