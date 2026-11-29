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
        if (initial) styles.push('[data-myhrome-hidden]:not([data-myhrome-hidden="slot"]){display:none!important}');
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
      let tapUntil = 0;
      const dispatch = EventTarget.prototype.dispatchEvent;
      addEventListener("myhrome:videotap", () => tapUntil = Date.now() + 1600);
      addEventListener("myhrome:videotap-off", () => tapUntil = 0);
      const tapping = () => Date.now() < tapUntil;
      const refused = () => {
        try {
          dispatch.call(window, new CustomEvent("myhrome:popup-blocked"));
        } catch {
        }
      };
      function wrongLink(el) {
        const a = el && el.nodeType === 1 && el.closest ? el.closest("a[href],area[href]") : null;
        return !!a && (a.target === "_blank" || !sameSite(a.href));
      }
      try {
        const click = HTMLElement.prototype.click;
        HTMLElement.prototype.click = new Proxy(click, {
          apply(t, self, args) {
            if (tapping() && wrongLink(self)) return refused();
            return Reflect.apply(t, self, args);
          }
        });
        EventTarget.prototype.dispatchEvent = new Proxy(dispatch, {
          apply(t, self, args) {
            const ev = args[0];
            if (tapping() && ev && ev.type === "click" && wrongLink(self)) {
              refused();
              return false;
            }
            return Reflect.apply(t, self, args);
          }
        });
      } catch {
      }
      const open = window.open;
      window.open = new Proxy(open, {
        apply(target, self, args) {
          if (tapping()) {
            refused();
            return null;
          }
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
        let framed = null;
        const restore = () => {
          if (!framed || document.fullscreenElement) return;
          const { frame, video, marker, style } = framed;
          framed = null;
          const playing = !video.paused;
          if (marker.isConnected) marker.replaceWith(video);
          if (style == null) video.removeAttribute("style");
          else video.setAttribute("style", style);
          frame.remove();
          if (playing && video.paused) video.play().catch(() => {
          });
        };
        document.addEventListener("fullscreenchange", restore);
        const tapped = () => !navigator.userActivation || navigator.userActivation.isActive;
        const frameFor = (video) => {
          const frame = document.createElement("myhrome-fs");
          Object.assign(frame.style, { position: "fixed", inset: "0", margin: "0", padding: "0", background: "#000", display: "flex", alignItems: "center", justifyContent: "center", zIndex: "2147483647" });
          const marker = document.createComment("myhrome-fs");
          const playing = !video.paused;
          video.before(marker);
          framed = { frame, video, marker, style: video.getAttribute("style") };
          (document.body || document.documentElement).append(frame);
          frame.append(video);
          Object.assign(video.style, { width: "100%", height: "100%", maxWidth: "none", maxHeight: "none", margin: "0", objectFit: "contain", position: "static", transform: "none", inset: "auto" });
          if (playing && video.paused) video.play().catch(() => {
          });
          return frame;
        };
        const request = Element.prototype.requestFullscreen;
        const enter = (el, args, fallback) => {
          if (!tapped()) return Promise.reject(new TypeError("Fullscreen requires a user gesture"));
          if (el instanceof HTMLVideoElement && el.isConnected && !document.fullscreenElement && request) {
            const frame = frameFor(el);
            return Reflect.apply(request, frame, args).catch((e) => {
              framed && (document.fullscreenElement || restore());
              throw e;
            });
          }
          return Reflect.apply(fallback, el, args);
        };
        for (const name of ["requestFullscreen", "webkitRequestFullscreen", "webkitRequestFullScreen", "mozRequestFullScreen"])
          if (typeof Element.prototype[name] === "function") Element.prototype[name] = new Proxy(Element.prototype[name], { apply: (target, el, args) => enter(el, args, target) });
        if (typeof HTMLVideoElement.prototype.webkitEnterFullscreen === "function")
          HTMLVideoElement.prototype.webkitEnterFullscreen = new Proxy(HTMLVideoElement.prototype.webkitEnterFullscreen, { apply: (target, el, args) => enter(el, [], target) });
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

// shared/privacy-world.cjs
var require_privacy_world = __commonJS({
  "shared/privacy-world.cjs"(exports2, module2) {
    "use strict";
    function privacy(o) {
      const def = (obj, key, get, set) => {
        try {
          Object.defineProperty(obj, key, { get, set, configurable: true, enumerable: true });
        } catch {
        }
      };
      const wrap = (obj, key, apply) => {
        try {
          const orig = obj[key];
          if (typeof orig !== "function") return;
          obj[key] = new Proxy(orig, { apply: (target, self, args) => apply(target, self, args) });
        } catch {
        }
      };
      const N = Navigator.prototype;
      if (!("globalPrivacyControl" in navigator)) def(N, "globalPrivacyControl", () => true);
      const cores = navigator.hardwareConcurrency || 4;
      def(N, "hardwareConcurrency", () => cores >= 8 ? 8 : 4);
      if ("deviceMemory" in navigator) def(N, "deviceMemory", () => 8);
      const seed = o.seed >>> 0;
      const noise = (data) => {
        for (let i = 0, p = 0; i < data.length; i += 4, p++) if ((Math.imul(p ^ seed, 2654435761) >>> 0) % 53 === 0) data[i] ^= 1;
      };
      const C2D = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
      const getImageData = C2D && C2D.getImageData;
      if (C2D)
        wrap(C2D, "getImageData", (target, self, args) => {
          const r = Reflect.apply(target, self, args);
          try {
            noise(r.data);
          } catch {
          }
          return r;
        });
      const noisyCopy = (canvas) => {
        const w = canvas.width, h = canvas.height;
        if (!w || !h || w * h > 16e6) return null;
        const copy = document.createElement("canvas");
        copy.width = w;
        copy.height = h;
        const ctx = copy.getContext("2d");
        ctx.drawImage(canvas, 0, 0);
        const img = Reflect.apply(getImageData, ctx, [0, 0, w, h]);
        noise(img.data);
        ctx.putImageData(img, 0, 0);
        return copy;
      };
      const HC = HTMLCanvasElement.prototype;
      for (const key of ["toDataURL", "toBlob"])
        wrap(HC, key, (target, self, args) => {
          let c = null;
          try {
            c = noisyCopy(self);
          } catch {
          }
          return Reflect.apply(target, c || self, args);
        });
      const GL_VENDOR = 37445, GL_RENDERER = 37446;
      for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext])
        if (G)
          wrap(G.prototype, "getParameter", (target, self, args) => {
            if (args[0] === GL_VENDOR) return "Google Inc. (Intel)";
            if (args[0] === GL_RENDERER) return "ANGLE (Intel, Intel(R) UHD Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)";
            return Reflect.apply(target, self, args);
          });
      const touched = /* @__PURE__ */ new WeakSet();
      const shake = (arr) => {
        if (!arr || touched.has(arr)) return arr;
        touched.add(arr);
        for (let i = seed % 97; i < arr.length; i += 97) arr[i] += (seed >>> i % 24 & 1 ? 1 : -1) * 1e-7;
        return arr;
      };
      if (window.AudioBuffer) wrap(AudioBuffer.prototype, "getChannelData", (target, self, args) => shake(Reflect.apply(target, self, args)));
      if (window.AnalyserNode)
        wrap(AnalyserNode.prototype, "getFloatFrequencyData", (target, self, args) => {
          const r = Reflect.apply(target, self, args);
          const a = args[0];
          if (a && a.length) for (let i = seed % 31; i < a.length; i += 31) a[i] += 1e-4;
          return r;
        });
      if (o.thirdParty) def(Document.prototype, "cookie", () => "", () => {
      });
    }
    var privacySource2 = (options) => "(" + privacy.toString() + ")(" + JSON.stringify(options) + ");";
    module2.exports = { privacy, privacySource: privacySource2 };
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

// shared/calm.cjs
var require_calm = __commonJS({
  "shared/calm.cjs"(exports2, module2) {
    "use strict";
    var states = /* @__PURE__ */ new WeakMap();
    function watch(w) {
      let s = states.get(w);
      if (!s) {
        s = { until: 0 };
        const mark = () => s.until = Date.now() + 260;
        for (const t of ["scroll", "touchmove", "wheel"]) w.addEventListener(t, mark, { capture: true, passive: true });
        states.set(w, s);
      }
      return s;
    }
    function later(w, fn, delay = 0) {
      const s = watch(w);
      const run = () => {
        const wait = s.until - Date.now();
        if (wait > 0) return w.setTimeout(run, wait + 40);
        if (w.requestIdleCallback) w.requestIdleCallback(() => fn(), { timeout: 500 });
        else fn();
      };
      return w.setTimeout(run, delay);
    }
    module2.exports = { later, watch };
  }
});

// shared/video-guard.cjs
var require_video_guard = __commonJS({
  "shared/video-guard.cjs"(exports2, module2) {
    "use strict";
    var { later } = require_calm();
    var MARK = "data-myhrome-overlay";
    var ARM_MS = 1600;
    var MEDIA = "img,svg,canvas,video,picture,iframe,object,embed,input,button,select,textarea";
    function siteOf2(host) {
      const parts = String(host || "").toLowerCase().replace(/\.$/, "").split(".");
      if (parts.length <= 2) return parts.join(".");
      const second = parts[parts.length - 2];
      const short = /^(com|net|org|gov|edu|ac|co|or|ne|go|mil|biz|info|waw|wroc|krakow|gda|poznan|lodz|art|med|pc|sklep)$/.test(second);
      return parts.slice(short ? -3 : -2).join(".");
    }
    function startVideoGuard(doc = document, host = {}) {
      const w = doc.defaultView;
      if (!w || /jsdom/.test(w.navigator.userAgent) || !doc.elementsFromPoint) return () => {
      };
      const neutralized = /* @__PURE__ */ new Set();
      let armedUntil = 0, hostArmed = false, stopped = false, tap = null, scanTimer = null;
      const style = (el) => w.getComputedStyle(el);
      function offsite(href) {
        try {
          const u = new URL(href, doc.baseURI);
          if (!/^https?:$/.test(u.protocol)) return false;
          return siteOf2(u.hostname) !== siteOf2(w.location.hostname);
        } catch {
          return false;
        }
      }
      function alpha(color) {
        if (!color || color === "transparent") return 0;
        const m = /rgba?\(([^)]+)\)/.exec(color);
        if (!m) return 1;
        const p = m[1].split(/[\s,/]+/).filter(Boolean);
        return p.length > 3 ? parseFloat(p[3]) * (p[3].endsWith("%") ? 0.01 : 1) : 1;
      }
      function opacity(el) {
        let o = 1;
        for (let x = el; x && x.nodeType === 1; x = x.parentElement) {
          const s = style(x);
          if (s.visibility === "hidden" && x === el) return 0;
          o *= parseFloat(s.opacity);
          if (!(o >= 0.08)) return 0;
        }
        return o;
      }
      function area(r) {
        return Math.max(0, r.width) * Math.max(0, r.height);
      }
      function overlap(a, b) {
        return area({ width: Math.min(a.right, b.right) - Math.max(a.left, b.left), height: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) });
      }
      function empty(el) {
        if (el.shadowRoot || el.hasAttribute("popover") || el.tagName.includes("-")) return false;
        if (el.matches(MEDIA) && !el.matches("img")) return false;
        const s = style(el);
        if (s.visibility !== "hidden" && (alpha(s.backgroundColor) > 0.08 || s.backgroundImage !== "none")) return false;
        if ((el.innerText || "").trim()) return false;
        const all = el.querySelectorAll("*");
        if (all.length > 60) return false;
        for (const c of [el, ...all]) {
          if (c.shadowRoot || c.tagName.includes("-")) return false;
          const r = c.getBoundingClientRect();
          if (r.width < 5 || r.height < 5) continue;
          if (c.matches(MEDIA)) {
            if (c.matches("img") && (c.naturalWidth <= 2 || c.naturalHeight <= 2)) continue;
            if (opacity(c) > 0.08) return false;
            continue;
          }
          if (c === el) continue;
          const cs = style(c);
          if (cs.visibility !== "hidden" && (alpha(cs.backgroundColor) > 0.08 || cs.backgroundImage !== "none") && opacity(c) > 0.08) return false;
        }
        return true;
      }
      function isPlayer(el) {
        if (!el || el.nodeType !== 1) return false;
        const r = el.getBoundingClientRect();
        if (el.matches("video")) return r.width >= 120 && r.height >= 68;
        if (el.matches("iframe,embed,object")) {
          if (r.width < 200 || r.height < 112) return false;
          const allow = (el.getAttribute("allow") || "") + " " + (el.hasAttribute("allowfullscreen") ? "fullscreen" : "");
          const src = el.getAttribute("src") || el.getAttribute("data") || "";
          return /fullscreen|autoplay|encrypted-media/.test(allow) || /player|embed|video|vid|stream|play|watch|movie|film|tv/i.test(src);
        }
        return false;
      }
      function playerAt(x, y) {
        let list;
        try {
          list = doc.elementsFromPoint(x, y);
        } catch {
          return null;
        }
        for (let i = 0; i < list.length; i++) if (isPlayer(list[i])) return { target: list[i], top: list[0], list };
        return null;
      }
      function common(a, b) {
        for (let x = a; x; x = x.parentElement) if (x.contains(b)) return x;
        return doc.documentElement;
      }
      function intended(a, tr) {
        const r = a.getBoundingClientRect();
        return opacity(a) > 0.5 && !empty(a) && area(r) < area(tr) * 0.3;
      }
      function wrongLink(el, target, tr) {
        const a = el.closest && el.closest("a[href],area[href]");
        if (!a || a.contains(target)) return null;
        if (!offsite(a.href) && a.target !== "_blank") return null;
        return intended(a, tr) ? null : a;
      }
      function offender(el, target) {
        if (!el || el === target || target.contains(el) || el.contains(target)) return null;
        const tr = target.getBoundingClientRect();
        const link = wrongLink(el, target, tr);
        if (link) return link;
        if (el.matches("iframe,embed,object")) return opacity(el) < 0.1 ? el : null;
        const lca = common(el, target);
        const lr = lca.getBoundingClientRect();
        const inPlayer = lca !== doc.body && lca !== doc.documentElement && area(lr) <= area(tr) * 1.6;
        if (inPlayer) return null;
        let top = null;
        for (let x = el; x && x !== lca; x = x.parentElement) {
          if (opacity(x) < 0.08 || empty(x)) top = x;
          else break;
        }
        if (!top || overlap(top.getBoundingClientRect(), tr) < area(tr) * 0.15) return null;
        return top;
      }
      function neutralize(el) {
        if (!el || el === doc.body || el === doc.documentElement) return;
        el.style.setProperty("pointer-events", "none", "important");
        el.setAttribute(MARK, "");
        neutralized.add(el);
      }
      function scan() {
        scanTimer = null;
        if (stopped || doc.hidden) return;
        const vw = w.innerWidth, vh = w.innerHeight;
        let checked = 0;
        for (const v of doc.querySelectorAll("video,iframe,embed,object")) {
          if (checked > 12) break;
          if (!isPlayer(v)) continue;
          const r = v.getBoundingClientRect();
          if (r.bottom < 0 || r.right < 0 || r.top > vh || r.left > vw) continue;
          checked++;
          for (const [fx, fy] of [
            [0.5, 0.5],
            [0.25, 0.3],
            [0.75, 0.3],
            [0.25, 0.75],
            [0.75, 0.75]
          ]) {
            const x = r.left + r.width * fx, y = r.top + r.height * fy;
            if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
            let top;
            try {
              top = doc.elementFromPoint(x, y);
            } catch {
              continue;
            }
            for (let guard = 0; guard < 6 && top && top !== v; guard++) {
              const bad = offender(top, v);
              if (!bad) break;
              neutralize(bad);
              top = doc.elementFromPoint(x, y);
            }
          }
        }
        for (const el of neutralized) if (!el.isConnected) neutralized.delete(el);
      }
      const schedule = (delay = 250) => {
        if (!scanTimer && !stopped) scanTimer = later(w, scan, delay);
      };
      function arm(on) {
        if (on) {
          armedUntil = Date.now() + ARM_MS;
          w.dispatchEvent(new w.CustomEvent("myhrome:videotap"));
          hostArmed = true;
          try {
            host.armTap?.(true);
          } catch {
          }
        } else if (hostArmed || armedUntil > Date.now()) {
          armedUntil = 0;
          hostArmed = false;
          w.dispatchEvent(new w.CustomEvent("myhrome:videotap-off"));
          try {
            host.armTap?.(false);
          } catch {
          }
        }
      }
      function toggle(v) {
        if (!v || !v.matches("video")) return;
        try {
          if (v.paused) v.play()?.catch?.(() => {
          });
          else v.pause();
        } catch {
        }
      }
      function onDown(e) {
        if (!e.isTrusted || e.button > 0) return;
        const hit = playerAt(e.clientX, e.clientY);
        if (!hit) return arm(false);
        const el = e.composedPath()[0]?.nodeType === 1 ? e.composedPath()[0] : hit.top;
        const a = el.closest && el.closest("a[href]");
        if (a && !a.contains(hit.target) && intended(a, hit.target.getBoundingClientRect())) return arm(false);
        tap = { target: hit.target, paused: hit.target.matches("video") ? hit.target.paused : null, time: Date.now(), blocked: false };
        arm(true);
        const bad = offender(hit.top, hit.target);
        if (bad) neutralize(bad);
        schedule(0);
      }
      function onClick(e) {
        if (!e.isTrusted || e.button > 0) return;
        const hit = playerAt(e.clientX, e.clientY);
        const el = e.composedPath()[0]?.nodeType === 1 ? e.composedPath()[0] : null;
        if (!hit || !el) return;
        const tr = hit.target.getBoundingClientRect();
        const link = wrongLink(el, hit.target, tr);
        const layer = !link && !hit.target.contains(el) && el !== hit.target ? offender(el, hit.target) : null;
        if (!link && !layer) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        neutralize(link || layer);
        toggle(hit.target);
        if (tap) tap.handled = true;
      }
      function onPopupBlocked() {
        const t = tap;
        if (!t || t.handled || Date.now() - t.time > ARM_MS || !t.target.matches("video")) return;
        t.handled = true;
        w.setTimeout(() => {
          if (t.target.isConnected && t.target.paused === t.paused) toggle(t.target);
        }, 350);
      }
      w.addEventListener("pointerdown", onDown, true);
      w.addEventListener("click", onClick, true);
      w.addEventListener("myhrome:popup-blocked", onPopupBlocked);
      const interval = w.setInterval(() => doc.querySelector("video,iframe,embed,object") && schedule(0), 2e3);
      const observer = new w.MutationObserver(() => schedule());
      const begin = () => {
        if (stopped) return;
        observer.observe(doc.documentElement, { childList: true, subtree: true });
        schedule(0);
      };
      if (doc.body) begin();
      else doc.addEventListener("DOMContentLoaded", begin, { once: true });
      w.addEventListener("play", () => schedule(0), true);
      return function stop() {
        stopped = true;
        observer.disconnect();
        w.clearInterval(interval);
        w.clearTimeout(scanTimer);
        w.removeEventListener("pointerdown", onDown, true);
        w.removeEventListener("click", onClick, true);
      };
    }
    module2.exports = { startVideoGuard, siteOf: siteOf2, MARK };
  }
});

// shared/main-entry.cjs
var { createShield, scriptletBundle, hostOf } = require_shield_core();
var { pageGuardSource } = require_main_world();
var { privacySource } = require_privacy_world();
var { initResponse, consentConfig } = require_consent();
var { spec, fetchAll, compile, config } = require_lists2();
var { siteOf } = require_video_guard();
module.exports = { privacySource, createShield, scriptletBundle, hostOf, pageGuardSource, initResponse, consentConfig, spec, fetchAll, compile, config, siteOf };
