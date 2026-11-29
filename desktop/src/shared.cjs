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

// shared/i18n-en.json
var require_i18n_en = __commonJS({
  "shared/i18n-en.json"(exports2, module2) {
    module2.exports = {
      "\nReklamy, trackery, cookies, powiadomienia i nak\u0142adki\nZablokowane \u017C\u0105dania w tej sesji: ": "\nAds, trackers, cookies, notifications and overlays\nBlocked requests this session: ",
      "\nZapis HLS / DASH do MP4.": "\nSaves HLS / DASH to MP4.",
      " (prywatne: ": " (private: ",
      " chce zsynchronizowa\u0107 kart\u0119": " wants to sync a tab",
      " kart": " tabs",
      " karty": " tabs",
      " min czytania": " min read",
      " odrzuci\u0142 synchronizacj\u0119.": " declined the sync.",
      " w toku": " in progress",
      " z ": " of ",
      " \xB7 procesy: ": " \xB7 processes: ",
      '">Spr\xF3buj ponownie</a><small>': '">Try again</a><small>',
      "(bez nazwy u\u017Cytkownika)": "(no username)",
      "). Od\u015Bwie\u017C stron\u0119 i spr\xF3buj ponownie.": "). Reload the page and try again.",
      ". Zmiany adresu, przewijania, wideo i tre\u015Bci notatki przechodz\u0105 w obie strony.": ". Changes to the address, scrolling, video and note content go both ways.",
      "1 karta": "1 tab",
      Adres: "Address",
      "Adres lub wyszukiwanie": "Address or search",
      "Adres mo\u017Ce zawiera\u0107 liter\xF3wk\u0119 albo strona przesta\u0142a istnie\u0107.": "The address may contain a typo or the site no longer exists.",
      Akceptuj: "Accept",
      "Aktualizuj listy filtr\xF3w": "Update filter lists",
      "Aktualizuj\u0105 si\u0119 same co tydzie\u0144. Dotknij, \u017Ceby teraz.": "They update themselves weekly. Tap to update now.",
      "Aktualizuj\u0105 si\u0119 same co tydzie\u0144. Kliknij, \u017Ceby teraz.": "They update themselves weekly. Click to update now.",
      "Analiza strony": "Analysing the page",
      Animacje: "Animations",
      "Animacje w\u0142\u0105czone": "Animations on",
      Anulowano: "Cancelled",
      Anuluj: "Cancel",
      Autor: "Author",
      "Banery cookies": "Cookie banners",
      "Bez reklam, wyskakuj\u0105cych okien i pyta\u0144 o cookies": "No ads, pop-ups or cookie questions",
      "Bie\u017C\u0105ca karta: ": "Current tab: ",
      "Blokada nie dzia\u0142a": "The lock does not work",
      "Blokada niedost\u0119pna: ": "Lock unavailable: ",
      "Blokada odciskiem palca": "Fingerprint lock",
      "Blokowanie reklam i tracker\xF3w na tej stronie": "Blocking ads and trackers on this site",
      "Blokowanie sieciowe, filtry wygl\u0105du, regu\u0142y skrypt\xF3w, automatyczne zgody cookies i zwijanie pustych miejsc po reklamach. Gdy strona dzia\u0142a \u017Ale, wy\u0142\u0105cz ochron\u0119 tylko dla niej.": "Network blocking, cosmetic filters, script rules, automatic cookie consent and collapsing empty ad slots. If a site misbehaves, turn protection off just for that site.",
      "Brak adresu pliku.": "No file address.",
      "Brak aplikacji do udost\u0119pniania": "No app to share with",
      "Brak dost\u0119pu do pliku.": "No access to the file.",
      "Brak karty.": "No tab.",
      "Brak miejsca na plik.": "Not enough space for the file.",
      "Brak modu\u0142u FFmpeg w tej paczce.": "This package has no FFmpeg module.",
      "Brak podpowiedzi": "No suggestions",
      "Brak pozycji.": "No items.",
      "Brak po\u0142\u0105czenia z internetem": "No internet connection",
      "Brak po\u0142\u0105czenia z serwisem. Sprawd\u017A internet i spr\xF3buj ponownie.": "No connection to the service. Check your internet and try again.",
      "Brak segment\xF3w materia\u0142u.": "No content segments.",
      "Brak sumy kontrolnej modu\u0142u pobierania.": "The download module has no checksum.",
      "Brak uko\u0144czonych pobra\u0144. Post\u0119p znajdziesz w powiadomieniach.": "No finished downloads. Progress is shown in notifications.",
      "Brak uprawnienia do nagrania d\u017Awi\u0119ku.": "No permission to record audio.",
      "Brak zapisanych pozycji.": "No saved items.",
      "Brak \u015Bcie\u017Cki AAC. Inne konwersje audio s\u0105 dost\u0119pne w kliencie Windows.": "No AAC track. Other audio conversions are available in the Windows version.",
      "Brak \u015Bcie\u017Cki odtwarzacza.": "No player track.",
      "B\u0142\u0105d serwera ": "Server error ",
      "Certyfikat strony jest nieprawid\u0142owy albo kto\u015B przechwytuje po\u0142\u0105czenie. Myhrome nie otworzy\u0142 tej strony, \u017Ceby chroni\u0107 Twoje dane.": "The site's certificate is invalid or someone is intercepting the connection. Myhrome did not open this page to protect your data.",
      Ciemny: "Dark",
      "Cookies i dane stron": "Cookies and site data",
      "Cookies: r\u0119cznie": "Cookies: manual",
      "Czekam na akceptacj\u0119 na ": "Waiting for approval on ",
      Czyszczenie: "Clearing",
      Dalej: "Forward",
      "Dalej (Alt+\u2192)": "Forward (Alt+\u2192)",
      "Dane na dysku": "Data on disk",
      "Dane stron wyczyszczone": "Site data cleared",
      "Dane stron wyczyszczone.": "Site data cleared.",
      "Do przodu 10 sekund": "Forward 10 seconds",
      "Dodaj do zak\u0142adek": "Add bookmark",
      "Dodaj lub usu\u0144 zak\u0142adk\u0119": "Add or remove bookmark",
      "Dodaj \u201E": "Add \u201C",
      "Dodano do pobierania": "Added to downloads",
      "Dodano do pobierania. Post\u0119p w powiadomieniach.": "Added to downloads. Progress in notifications.",
      "Dodano do zak\u0142adek": "Bookmark added",
      "Dokument Myhrome": "Myhrome document",
      "Dok\u0105d chcesz si\u0119 uda\u0107?": "Where do you want to go?",
      "Domy\u015Blna przegl\u0105darka": "Default browser",
      "Drukowanie nie jest dost\u0119pne": "Printing is not available",
      "Drukuj lub zapisz PDF": "Print or save PDF",
      "Drukuj\u2026": "Print\u2026",
      "Dzia\u0142a od": "Running for",
      "D\u017Awi\u0119k MP3": "MP3 audio",
      "Efekty ograniczone": "Effects reduced",
      "Filtry podstawowe": "Basic filters",
      "Filtry reklam": "Ad filters",
      "Format dla ": "Format for ",
      Gotowe: "Done",
      Has\u0142a: "Passwords",
      "Has\u0142a i start": "Passwords and start",
      "Has\u0142a i uruchomienie": "Passwords and app start",
      Has\u0142o: "Password",
      Historia: "History",
      "Historia wyczyszczona": "History cleared",
      "Instaluj\u0119 modu\u0142 pobierania (jednorazowo)": "Installing the download module (one time)",
      "Instaluj\u0119 silnik JavaScript dla YouTube (jednorazowo)": "Installing the JavaScript engine for YouTube (one time)",
      "Jak w systemie": "System default",
      Jasny: "Light",
      J\u0119zyk: "Language",
      "Kamera, mikrofon i lokalizacja zapytaj\u0105 ponownie": "Camera, microphone and location will ask again",
      "Karta prywatna": "Private tab",
      "Karta prywatna: bez historii i bez zapisanych danych po zamkni\u0119ciu": "Private tab: no history and no saved data after closing",
      "Karta prywatna: wyszukaj lub wpisz adres": "Private tab: search or type an address",
      "Karta zsynchronizowana z ": "Tab synced with ",
      "Karta: ": "Tab: ",
      "Karty: ": "Tabs: ",
      "Kod \u017Ar\xF3d\u0142owy": "Source code",
      "Kolejka jest pe\u0142na. Poczekaj na zako\u0144czenie bie\u017C\u0105cych pobra\u0144.": "The queue is full. Wait for the current downloads to finish.",
      "Kolejka jest pe\u0142na. Poczekaj na zako\u0144czenie bie\u017C\u0105cych zada\u0144.": "The queue is full. Wait for the current tasks to finish.",
      "Kolejka pobierania jest pe\u0142na": "The download queue is full",
      Kolor: "Color",
      "Kompilacja filtr\xF3w nie powiod\u0142a si\u0119": "Compiling the filters failed",
      "Kompilacja list nie powiod\u0142a si\u0119": "Compiling the lists failed",
      "Kompilacja list trwa\u0142a zbyt d\u0142ugo": "Compiling the lists took too long",
      "Konwersja bitrate nie poprawia jako\u015Bci \u017Ar\xF3d\u0142a. Materia\u0142y DRM i transmisje na \u017Cywo s\u0105 poza zakresem tej wersji.": "Converting the bitrate does not improve the source quality. DRM content and live streams are outside the scope of this version.",
      "Konwersja do MP3": "Converting to MP3",
      Kopiuj: "Copy",
      "Kopiuj adres": "Copy address",
      "Kopiuj adres ": "Copy address of ",
      "Kopiuj adres linku": "Copy link address",
      "Kopiuj adres obrazu": "Copy image address",
      "Kopiuj has\u0142o": "Copy password",
      "Kopiuj obraz": "Copy image",
      "Licencja GPLv3": "GPLv3 license",
      "Lista jest zbyt du\u017Ca: ": "The list is too large: ",
      "Lista wyczyszczona. Pliki zosta\u0142y w Pobrane / Myhrome.": "List cleared. The files stay in Downloads / Myhrome.",
      Logowanie: "Sign in",
      "Manifest jest zbyt du\u017Cy": "The manifest is too large",
      "Manifest jest zbyt du\u017Cy.": "The manifest is too large.",
      "Materia\u0142 chroniony DRM. Zapis jest niedost\u0119pny.": "Content is protected by DRM. Saving is not available.",
      "Materia\u0142 chroniony.": "Content is protected.",
      "Materia\u0142 jest chroniony DRM": "Content is protected by DRM",
      "Materia\u0142 jest chroniony DRM. Pobranie nie jest mo\u017Cliwe, nagrywanie te\u017C zostanie zablokowane.": "This content is protected by DRM. It cannot be downloaded, and recording will be blocked too.",
      "Mniej szumu.": "Less noise.",
      "Mniejszy tekst": "Smaller text",
      "Modu\u0142 pobierania ma nieprawid\u0142ow\u0105 sum\u0119 kontroln\u0105.": "The download module has an invalid checksum.",
      Motyw: "Theme",
      "Mo\u017Cesz otworzy\u0107 do 24 kart": "You can open up to 24 tabs",
      "Mo\u017Cesz otworzy\u0107 do 32 kart.": "You can open up to 32 tabs.",
      "Myhrome Shield, filtry z ": "Myhrome Shield, filters from ",
      "Myhrome jest zablokowany": "Myhrome is locked",
      "Myhrome si\u0119 wcze\u015Bniej zamkn\u0105\u0142": "Myhrome closed unexpectedly last time",
      "NA \u017BYWO": "LIVE",
      "Na tej stronie nie znalaz\u0142em artyku\u0142u do czytania.": "I found no article to read on this page.",
      "Na tej stronie: obs\u0142uguj cookies automatycznie": "On this site: handle cookies automatically",
      "Na tej stronie: poka\u017C okno cookies": "On this site: show the cookie window",
      Nagraj: "Record",
      "Nagraj od pocz\u0105tku": "Record from the start",
      "Nagraj od tego miejsca": "Record from here",
      "Nagraj odtwarzanie karty": "Record tab playback",
      "Nagraj wskazany materia\u0142": "Record the selected media",
      "Nagranie przerwane.": "Recording interrupted.",
      "Nagra\u0107 d\u017Awi\u0119k Myhrome?": "Record Myhrome audio?",
      Nagrywanie: "Recording",
      "Nagrywanie Myhrome": "Myhrome recording",
      "Najpierw otw\xF3rz stron\u0119": "Open a page first",
      "Najpierw otw\xF3rz stron\u0119 z wideo.": "Open a page with a video first.",
      "Najpro\u015Bciej: kliknij film prawym przyciskiem i wybierz Pobierz, Pe\u0142ny ekran lub Nagraj.": "Easiest: right-click the video and choose Download, Full screen or Record.",
      Nast\u0119pne: "Next",
      "Nic nie pasuje.": "Nothing matches.",
      "Nie masz jeszcze zapisanych hase\u0142. Myhrome zapyta o zapis po zalogowaniu na stronie.": "You have no saved passwords yet. Myhrome offers to save one after you sign in on a site.",
      "Nie masz zapisanych hase\u0142. Myhrome zapyta o zapis po zalogowaniu na stronie. Has\u0142a s\u0105 szyfrowane kontem Windows.": "You have no saved passwords. Myhrome offers to save one after you sign in on a site. Passwords are encrypted with your Windows account.",
      "Nie mo\u017Cna otworzy\u0107 pliku": "Could not open the file",
      "Nie mo\u017Cna otworzy\u0107 pliku audio": "Could not open the audio file",
      "Nie mo\u017Cna potwierdzi\u0107 certyfikatu tej strony.": "The certificate of this site cannot be verified.",
      "Nie mo\u017Cna uruchomi\u0107 pobierania": "Could not start the download",
      "Nie mo\u017Cna utworzy\u0107 pliku": "Could not create the file",
      "Nie mo\u017Cna zako\u0144czy\u0107 pliku.": "Could not finish the file.",
      "Nie mo\u017Cna zapisa\u0107 pliku.": "Could not save the file.",
      "Nie odnaleziono \u017Ar\xF3d\u0142a w bie\u017C\u0105cej karcie.": "Source not found in the current tab.",
      "Nie potwierdzono to\u017Csamo\u015Bci.": "Identity not confirmed.",
      "Nie rozpoznano manifestu strumienia.": "Stream manifest not recognized.",
      "Nie rozpoznano manifestu.": "Manifest not recognized.",
      "Nie teraz": "Not now",
      "Nie uda\u0142o si\u0119 otworzy\u0107 strony": "Could not open the page",
      "Nie uda\u0142o si\u0119 otworzy\u0107 strony (": "Could not open the page (",
      "Nie uda\u0142o si\u0119 pobra\u0107 ": "Could not download ",
      "Nie uda\u0142o si\u0119 pobra\u0107 materia\u0142u.": "Could not download the content.",
      "Nie uda\u0142o si\u0119 pobra\u0107 modu\u0142u (": "Could not download the module (",
      "Nie uda\u0142o si\u0119 pobra\u0107 pliku": "Could not download the file",
      "Nie uda\u0142o si\u0119 pobra\u0107: ": "Download failed: ",
      "Nie uda\u0142o si\u0119 po\u0142\u0105czy\u0107 z ": "Could not connect to ",
      "Nie uda\u0142o si\u0119 po\u0142\u0105czy\u0107 ze \u017Ar\xF3d\u0142em": "Could not connect to the source",
      "Nie uda\u0142o si\u0119 przygotowa\u0107 wydruku": "Could not prepare printing",
      "Nie uda\u0142o si\u0119 rozpakowa\u0107 Deno.": "Could not unpack Deno.",
      "Nie uda\u0142o si\u0119 skopiowa\u0107 obrazu.": "Could not copy the image.",
      "Nie uda\u0142o si\u0119 uruchomi\u0107 ochrony: ": "Could not start protection: ",
      "Nie uda\u0142o si\u0119 uruchomi\u0107 wykrywania medi\xF3w": "Could not start media detection",
      "Nie uda\u0142o si\u0119 usun\u0105\u0107 pliku": "Could not delete the file",
      "Nie uda\u0142o si\u0119 usun\u0105\u0107 pliku: ": "Could not delete the file: ",
      "Nie uda\u0142o si\u0119 zainstalowa\u0107 Deno.": "Could not install Deno.",
      "Nie uda\u0142o si\u0119 zapisa\u0107 materia\u0142u. \u0179r\xF3d\u0142o mog\u0142o wygasn\u0105\u0107 lub wymaga\u0107 innego sposobu odtwarzania.": "Could not save the content. The source may have expired or need a different way of playback.",
      "Nie uda\u0142o si\u0119 zapisa\u0107 strumienia (": "Could not save the stream (",
      "Nie wykryto plik\xF3w. Uruchom odtwarzanie i pon\xF3w wyszukiwanie. Materia\u0142 mo\u017Ce korzysta\u0107 z chronionego lub nieobs\u0142ugiwanego odtwarzacza.": "No files detected. Start playback and search again. The content may use a protected or unsupported player.",
      "Nie znaleziono d\u017Awi\u0119ku w formacie AAC.": "No AAC audio found.",
      "Nie znaleziono obrazu ani d\u017Awi\u0119ku": "No picture or sound found",
      "Nie znaleziono serwera": "Server not found",
      "Nie znaleziono tej strony. Sprawd\u017A adres i po\u0142\u0105czenie.": "This page was not found. Check the address and your connection.",
      "Nie znaleziono wideo na tej stronie. U\u017Cyj opcji \u201ENagraj\u201D.": "No video found on this page. Use the \u201CRecord\u201D option.",
      "Nie znaleziono. Otw\xF3rz Myhrome na drugim urz\u0105dzeniu w tej samej sieci Wi-Fi.": "Nothing found. Open Myhrome on the other device on the same Wi-Fi network.",
      "Nieaktywna karta.": "Inactive tab.",
      "Nieobs\u0142ugiwany adres materia\u0142u.": "Unsupported media address.",
      "Nieobs\u0142ugiwany adres medi\xF3w.": "Unsupported media address.",
      "Nieobs\u0142ugiwany adres pliku": "Unsupported file address",
      "Nieobs\u0142ugiwany adres strony.": "Unsupported page address.",
      "Nieobs\u0142ugiwany adres wariantu.": "Unsupported variant address.",
      "Nieprawid\u0142owa cz\u0119\u015B\u0107 nagrania.": "Invalid recording part.",
      "Nieprawid\u0142owe \u017Ar\xF3d\u0142o lub format.": "Invalid source or format.",
      "Nieprawid\u0142owy adres segmentu.": "Invalid segment address.",
      "Nieprawid\u0142owy lub nieobs\u0142ugiwany adres": "Invalid or unsupported address",
      "Nieprawid\u0142owy lub nieobs\u0142ugiwany adres.": "Invalid or unsupported address.",
      "Nieprawid\u0142owy manifest HLS.": "Invalid HLS manifest.",
      "Nietypowo du\u017Ca pr\xF3bka audio": "Unusually large audio sample",
      "Nieznane ustawienie": "Unknown setting",
      "Nigdy dla tej strony": "Never for this site",
      "Nigdy tutaj": "Never here",
      Notatka: "Note",
      "Nowa karta": "New tab",
      "Nowa karta Start": "New Start tab",
      "Nowa karta prywatna": "New private tab",
      "Nowa karta, Ctrl+T": "New tab, Ctrl+T",
      "Nowa notatka": "New note",
      "O Myhrome": "About Myhrome",
      "Obraz jest zbyt du\u017Cy.": "The image is too large.",
      "Obr\xF3t: ": "Rotation: ",
      Ochrona: "Protection",
      "Ochrona ": "Protection ",
      "Ochrona jeszcze si\u0119 uruchamia": "Protection is still starting",
      "Ochrona ponownie nawi\u0105zuje po\u0142\u0105czenie": "Protection is reconnecting",
      "Ochrona reklam nie jest aktywna \u2014 szczeg\xF3\u0142y pod ikon\u0105 tarczy": "Ad protection is not active, details under the shield icon",
      "Ochrona witryny": "Site protection",
      Odblokuj: "Unlock",
      "Odblokuj Myhrome": "Unlock Myhrome",
      Odm\u00F3w: "Deny",
      Odrzucaj: "Reject",
      "Odrzucono do\u0142\u0105czenie spoza \u017Ar\xF3d\u0142a listy: ": "Rejected an include from outside the list source: ",
      "Odrzucono nieprawid\u0142ow\u0105 list\u0119 filtr\xF3w: ": "Rejected an invalid filter list: ",
      Odrzu\u0107: "Reject",
      "Odtwarzacz chroni ten materia\u0142.": "The player protects this content.",
      "Odtwarzacz nie pozwala na pe\u0142ny ekran.": "The player does not allow full screen.",
      "Odtwarzacz nie przekaza\u0142 obrazu lub d\u017Awi\u0119ku.": "The player did not provide picture or sound.",
      "Odtwarzacz przerwa\u0142 nagrywanie.": "The player stopped the recording.",
      Odtwarzanie: "Playback",
      "Odtwarzanie w Myhrome": "Playing in Myhrome",
      Odtw\u00F3rz: "Play",
      "Odtw\xF3rz lub wstrzymaj": "Play or pause",
      "Odtw\xF3rz na pe\u0142nym ekranie": "Play full screen",
      Od\u015Bwie\u017C: "Reload",
      "Od\u015Bwie\u017C (Ctrl+R)": "Reload (Ctrl+R)",
      "Okno cookies": "Cookie window",
      "Opu\u015Bci\u0107 stron\u0119?": "Leave the page?",
      Opu\u015B\u0107: "Leave",
      "Ostrzegaj przed stronami bez szyfrowania": "Warn about sites without encryption",
      "Otwarte karty": "Open tabs",
      "Otwarto w nowej karcie": "Opened in a new tab",
      "Otwiera ustawienia aplikacji domy\u015Blnych Windows": "Opens the Windows default apps settings",
      Otw\u00F3rz: "Open",
      "Otw\xF3rz folder Pobrane / Myhrome w mened\u017Cerze plik\xF3w": "Open the Downloads / Myhrome folder in the file manager",
      "Otw\xF3rz link w nowej karcie": "Open link in new tab",
      "Otw\xF3rz mimo to, bez szyfrowania": "Open anyway, without encryption",
      "Otw\xF3rz obraz w nowej karcie": "Open image in new tab",
      "Otw\xF3rz w nowej karcie": "Open in new tab",
      "Pami\u0119\u0107 aplikacji": "App memory",
      "Pami\u0119\u0107 interfejsu": "Interface memory",
      "Pami\u0119\u0107 komputera": "Computer memory",
      "Pami\u0119\u0107 przegl\u0105darki": "Browser memory",
      "Pami\u0119\u0107 urz\u0105dzenia": "Device memory",
      Pauza: "Pause",
      "Plik audio": "Audio file",
      "Plik ju\u017C nie istnieje, usuni\u0119to z listy": "The file no longer exists, removed from the list",
      "Plik oryginalny": "Original file",
      "Plik wideo": "Video file",
      "Pobieram d\u017Awi\u0119k. Post\u0119p w panelu Pobieranie.": "Downloading audio. Progress in the Downloads panel.",
      "Pobieram wideo. Post\u0119p w panelu Pobieranie.": "Downloading video. Progress in the Downloads panel.",
      Pobieranie: "Downloads",
      "Pobieranie Myhrome": "Myhrome downloads",
      "Pobieranie d\u017Awi\u0119ku": "Downloading audio",
      "Pobieranie wideo": "Downloading video",
      "Pobieranie \u015Bcie\u017Cki d\u017Awi\u0119ku": "Downloading the audio track",
      "Pobieranie: ": "Downloading: ",
      "Pobierz d\u017Awi\u0119k": "Download audio",
      "Pobierz d\u017Awi\u0119k (MP3)": "Download audio (MP3)",
      "Pobierz sam d\u017Awi\u0119k": "Download audio only",
      "Pobierz wideo": "Download video",
      "Pobierz wideo i audio": "Download video and audio",
      "Pobierz wideo z tej strony": "Download video from this page",
      Pobrane: "Downloads",
      "Podstawowe blokowanie aktywne": "Basic blocking active",
      "Pokazuj okno zg\xF3d zamiast obs\u0142ugi w tle": "Show the consent window instead of handling it in the background",
      Poka\u017C: "Show",
      "Poka\u017C w folderze": "Show in folder",
      "Poka\u017C zapisane has\u0142a": "Show saved passwords",
      Poprzednie: "Previous",
      "Post\u0119p pobierania": "Download progress",
      "Po\u0142\u0105czenie nie jest bezpieczne": "The connection is not secure",
      "Po\u0142\u0105czenie przerwane": "Connection interrupted",
      "Po\u0142\u0105czenie zrywa\u0142o si\u0119 zbyt wiele razy": "The connection dropped too many times",
      Program: "App",
      "Prywatno\u015B\u0107 i ochrona": "Privacy and protection",
      "Przegl\u0105darka bez reklam": "A browser without ads",
      "Przegl\u0105darka bez reklam i wyskakuj\u0105cych okien": "A browser without ads or pop-ups",
      "Przej\u015Bcia mi\u0119dzy kartami i panelami": "Transitions between tabs and panels",
      "Przekroczono czas przygotowania filtr\xF3w": "Preparing the filters timed out",
      "Przenie\u015B\u0107 \u201E": "Move \u201C",
      Przerwano: "Stopped",
      "Przesu\u0144 kart\u0119 w g\xF3r\u0119, aby j\u0105 zamkn\u0105\u0107": "Swipe a card up to close it",
      "Przet\u0142umacz na polski": "Translate to English",
      Przygotowanie: "Preparing",
      "Przygotowuj\u0119 filtry\u2026": "Preparing filters\u2026",
      "Przygotowuj\u0119 wydruk\u2026": "Preparing to print\u2026",
      "Pusta lista segment\xF3w": "Empty segment list",
      "Pusty manifest": "Empty manifest",
      "Reklamy, trackery, cookies, powiadomienia i nak\u0142adki": "Ads, trackers, cookies, notifications and overlays",
      "Rozmiar tekstu": "Text size",
      "Segment nie da\u0142 si\u0119 pobra\u0107 po 5 pr\xF3bach": "A segment failed to download after 5 attempts",
      "Serwer nie obs\u0142uguje wznawiania.": "The server does not support resuming.",
      "Serwer nie odpowiada": "The server is not responding",
      "Serwer nie pozwala wznowi\u0107 pobierania (": "The server does not allow resuming the download (",
      "Serwer odm\xF3wi\u0142": "Server refused",
      "Serwer odm\xF3wi\u0142 pliku (": "Server refused the file (",
      "Serwer odm\xF3wi\u0142 pobrania (403). Od\u015Bwie\u017C stron\u0119 i spr\xF3buj ponownie lub u\u017Cyj \u201ENagraj\u201D.": "The server refused the download (403). Reload the page and try again, or use \u201CRecord\u201D.",
      "Serwer odrzuci\u0142 po\u0142\u0105czenie": "The server refused the connection",
      "Serwis chwilowo ogranicza pobieranie. Spr\xF3buj za kilka minut.": "The service is temporarily limiting downloads. Try again in a few minutes.",
      "Serwis wymaga zalogowania. Zaloguj si\u0119 na tej stronie w Myhrome i spr\xF3buj ponownie.": "The service requires signing in. Sign in on this site in Myhrome and try again.",
      Silnik: "Engine",
      "Skopiowano adres": "Address copied",
      "Skopiowano adres linku.": "Link address copied.",
      "Skopiowano adres obrazu.": "Image address copied.",
      "Skopiowano adres.": "Address copied.",
      "Skopiowano has\u0142o": "Password copied",
      "Skopiowano obraz.": "Image copied.",
      "Skopiuj zapisane has\u0142o": "Copy saved password",
      "Sprawdzam aktualizacj\u0119 modu\u0142u": "Checking for a module update",
      "Sprawd\u017A adres i po\u0142\u0105czenie z internetem.": "Check the address and your internet connection.",
      Strona: "Website",
      "Strona chce u\u017Cy\u0107 ": "The site wants to use ",
      "Strona chce zna\u0107 Twoj\u0105 lokalizacj\u0119.": "The site wants to know your location.",
      "Strona jest przeci\u0105\u017Cona albo po\u0142\u0105czenie jest bardzo wolne.": "The site is overloaded or the connection is very slow.",
      "Strona mo\u017Ce by\u0107 chwilowo wy\u0142\u0105czona.": "The site may be temporarily down.",
      "Strona mo\u017Ce powt\xF3rzy\u0107 wcze\u015Bniejsz\u0105 operacj\u0119, na przyk\u0142ad p\u0142atno\u015B\u0107.": "The site may repeat an earlier action, for example a payment.",
      "Strona nieobs\u0142ugiwana przez modu\u0142. Zapisuj\u0119 wykryty strumie\u0144.": "The module does not support this site. Saving the detected stream.",
      "Strona prosi o ": "The site asks for ",
      "Strona przesta\u0142a dzia\u0142a\u0107. Wczytuj\u0119 j\u0105 ponownie.": "The page stopped working. Reloading it.",
      "Strona znowu przesta\u0142a dzia\u0142a\u0107. Od\u015Bwie\u017C j\u0105, kiedy zechcesz.": "The page stopped working again. Reload it when you like.",
      "Strona zosta\u0142a zamkni\u0119ta. Od\u015Bwie\u017C kart\u0119, aby j\u0105 przywr\xF3ci\u0107.": "The page was closed. Reload the tab to restore it.",
      "Strony bez szyfrowania otwieraj\u0105 si\u0119 dopiero po ostrze\u017Ceniu": "Sites without encryption open only after a warning",
      "Strumie\u0144 HLS / DASH": "HLS / DASH stream",
      "Strumie\u0144 \xB7 ": "Stream \xB7 ",
      "Synchronizacja karty": "Tab sync",
      "Synchronizuj kart\u0119": "Sync tab",
      "Synchronizuj kart\u0119 z innym urz\u0105dzeniem": "Sync the tab with another device",
      "System nie przekaza\u0142 d\u017Awi\u0119ku.": "The system did not provide sound.",
      "System przerwa\u0142 przechwytywanie d\u017Awi\u0119ku.": "The system stopped audio capture.",
      Szukaj: "Search",
      "Szukaj ponownie": "Search again",
      "Szukaj w ": "Search in ",
      "Szukaj w historii": "Search history",
      "Szukaj w zak\u0142adkach": "Search bookmarks",
      "Szukam Myhrome w tej sieci\u2026": "Looking for Myhrome on this network\u2026",
      "Szukam pliku wideo. Post\u0119p w powiadomieniach.": "Looking for the video file. Progress in notifications.",
      "Szukam pliku wideo\u2026": "Looking for the video file\u2026",
      "Szybko\u015B\u0107 ": "Speed ",
      "Szybko\u015B\u0107 odtwarzania": "Playback speed",
      "Ta karta jest zsynchronizowana z ": "This tab is synced with ",
      "Ta strona": "This site",
      "Ta strona nie ma bezpiecznego po\u0142\u0105czenia (HTTPS). Dane, kt\xF3re tu wpiszesz lub zobaczysz, mog\u0105 zosta\u0107 podejrzane.": "This site has no secure connection (HTTPS). Data you type or see here may be observed.",
      "Ta strona nie udost\u0119pnia pliku z tym materia\u0142em. Mo\u017Cesz go nagra\u0107 podczas odtwarzania.": "This page does not offer a file with this content. You can record it while it plays.",
      "Ta strona nie udost\u0119pnia pliku. Mo\u017Cesz go nagra\u0107 podczas odtwarzania.": "This page does not offer a file. You can record it while it plays.",
      "Tego obrazu nie da si\u0119 skopiowa\u0107.": "This image cannot be copied.",
      "Tego obrazu nie da si\u0119 zapisa\u0107 jako pliku.": "This image cannot be saved as a file.",
      "Tego obrazu nie da si\u0119 zapisa\u0107.": "This image cannot be saved.",
      "Ten materia\u0142 jest chroniony DRM. Nagrywanie nie jest mo\u017Cliwe.": "This content is protected by DRM. Recording is not possible.",
      "Ten materia\u0142 jest chroniony DRM. Pobieranie ani nagrywanie nie s\u0105 mo\u017Cliwe.": "This content is protected by DRM. Downloading and recording are not possible.",
      "Ten materia\u0142 ma zbyt wiele segment\xF3w.": "This content has too many segments.",
      "Ten materia\u0142 nie ma pliku do pobrania. Mo\u017Cesz go nagra\u0107 podczas odtwarzania.": "This content has no downloadable file. You can record it while it plays.",
      "Ten rodzaj pobierania nie jest obs\u0142ugiwany": "This kind of download is not supported",
      "Ten strumie\u0144 jest szyfrowany. Zapis jest niedost\u0119pny.": "This stream is encrypted. Saving is not available.",
      "Ten strumie\u0144 jest szyfrowany. Zapis niedost\u0119pny.": "This stream is encrypted. Saving is not available.",
      "Ten telefon nie przyjmuje obraz\xF3w w schowku z przegl\u0105darki. Skopiowa\u0142em adres obrazu.": "This phone does not accept images on the clipboard from a browser. I copied the image address.",
      "Ten typ strumienia wymaga klienta Windows.": "This stream type needs the Windows version.",
      Teraz: "Now",
      "To nie jest obs\u0142ugiwany strumie\u0144 HLS.": "This is not a supported HLS stream.",
      "To transmisja na \u017Cywo lub premiera. U\u017Cyj \u201ENagraj\u201D, aby zapisa\u0107 j\u0105 podczas ogl\u0105dania.": "This is a live stream or a premiere. Use \u201CRecord\u201D to save it while watching.",
      "Transmisj\u0119 na \u017Cywo mo\u017Cna nagra\u0107.": "A live stream can be recorded.",
      "Trwa ju\u017C nagrywanie.": "Already recording.",
      "Trwa nagrywanie.": "Recording in progress.",
      "Trwa pobieranie": "Download in progress",
      "Tryb czytania": "Reader mode",
      "Tryb oszcz\u0119dny": "Saver mode",
      "Twoje dane": "Your data",
      "Twoje strony. Twoje media. Tw\xF3j rytm.": "Your sites. Your media. Your pace.",
      "Tylko HTTPS": "HTTPS only",
      "Tylko audio": "Audio only",
      "Tylko audio \xB7 AAC 192 kb/s": "Audio only \xB7 AAC 192 kb/s",
      "Tylko audio \xB7 MP3 320 kb/s": "Audio only \xB7 MP3 320 kb/s",
      Udost\u0119pnij: "Share",
      "Uprawnienia stron": "Site permissions",
      "Uprawnienia wyczyszczone": "Permissions cleared",
      "Uprawnienie witryny": "Site permission",
      "Uruchom odtwarzanie i pon\xF3w wyszukiwanie. Strona mo\u017Ce udost\u0119pnia\u0107 materia\u0142 jako plik lub strumie\u0144.": "Start playback and search again. The page may offer the content as a file or a stream.",
      Urz\u0105dzenie: "Device",
      "Urz\u0105dzenie znikn\u0119\u0142o z sieci. Wyszukaj ponownie.": "The device left the network. Search again.",
      "Ustaw blokad\u0119 ekranu telefonu (PIN, odcisk palca)": "Set a phone screen lock (PIN, fingerprint)",
      "Ustaw w ustawieniach systemu: Aplikacje domy\u015Blne": "Set it in system settings: Default apps",
      Ustawienia: "Settings",
      "Usuni\u0119to has\u0142o": "Password deleted",
      "Usuni\u0119to plik": "File deleted",
      "Usuni\u0119to z zak\u0142adek": "Bookmark removed",
      "Usun\u0105\u0107 zapisane has\u0142o dla ": "Delete the saved password for ",
      Usu\u0144: "Delete",
      "Usu\u0144 ": "Delete ",
      "Usu\u0144 plik": "Delete file",
      "Usu\u0144 plik z telefonu": "Delete the file from the phone",
      "Usu\u0144 tylko z listy": "Remove from the list only",
      "Usu\u0144 z listy": "Remove from list",
      "Usu\u0144 z zak\u0142adek": "Remove bookmark",
      U\u017Cytkownik: "Username",
      "W kolejce": "Queued",
      "W oknie systemowym wybierz Myhrome, je\u015Bli dost\u0119pny jest wyb\xF3r aplikacji. Zatrzymasz zapis w powiadomieniu lub menu.": "In the system window pick Myhrome if an app choice is offered. Stop the recording from the notification or the menu.",
      "Wariant ": "Variant ",
      "Warianty jako\u015Bci": "Quality variants",
      Wersja: "Version",
      "Wersja na komputer": "Desktop site",
      "Wideo MP4": "MP4 video",
      "Wideo MP4 \xB7 bez kompresji": "MP4 video \xB7 no recompression",
      "Wideo \xB7 ": "Video \xB7 ",
      "Windows Hello nie jest skonfigurowane (PIN, odcisk palca lub twarz), wi\u0119c blokada nie dzia\u0142a. Ustaw je w ustawieniach Windows: Konta, Opcje logowania.": "Windows Hello is not set up (PIN, fingerprint or face), so the lock does not work. Set it up in Windows settings: Accounts, Sign-in options.",
      "Wi\u0119cej internetu.": "More internet.",
      "Wi\u0119kszy tekst": "Larger text",
      Wklej: "Paste",
      "Wpisz szukany tekst": "Type the text to find",
      "Wprowadzone zmiany mog\u0105 nie zosta\u0107 zapisane.": "Changes you made may not be saved.",
      "Wr\xF3\u0107 do strony": "Back to the page",
      Wstecz: "Back",
      "Wstecz (Alt+\u2190)": "Back (Alt+\u2190)",
      Wstrzymaj: "Pause",
      Wstrzymano: "Paused",
      "Wybierz strumie\u0144:": "Choose a stream:",
      "Wybierz urz\u0105dzenie. Na nim pojawi si\u0119 pytanie o zgod\u0119.": "Pick a device. It will ask for approval.",
      "Wyczy\u015Bci\u0107 cookies i dane stron?": "Clear cookies and site data?",
      "Wyczy\u015Bci\u0107 cookies i dane stron? Zostaniesz wylogowany ze wszystkich stron.": "Clear cookies and site data? You will be signed out of all sites.",
      "Wyczy\u015Bci\u0107 histori\u0119?": "Clear history?",
      "Wyczy\u015Bci\u0107 uprawnienia stron?": "Clear site permissions?",
      Wyczy\u015B\u0107: "Clear",
      "Wyczy\u015B\u0107 adres": "Clear address",
      "Wyczy\u015B\u0107 histori\u0119": "Clear history",
      "Wyczy\u015B\u0107 list\u0119": "Clear list",
      "Wyczy\u015B\u0107 list\u0119 pobranych": "Clear the downloads list",
      "Wyczy\u015B\u0107 list\u0119 zako\u0144czonych": "Clear finished",
      Wygl\u0105d: "Appearance",
      "Wykryte media": "Detected media",
      "Wylogujesz si\u0119 ze wszystkich stron": "You will be signed out of all sites",
      "Wyodr\u0119bnianie audio": "Extracting audio",
      Wyszukaj: "Search",
      "Wyszukaj lub wpisz adres": "Search or type an address",
      "Wyszukaj pliki i strumienie na stronie": "Find files and streams on the page",
      Wyszukiwanie: "Search",
      Wyszukiwarka: "Search engine",
      "Wys\u0142a\u0107 formularz ponownie?": "Resend the form?",
      "Wy\u0142\u0105cz dla strony": "Turn off for this site",
      "Wy\u0142\u0105cz ochron\u0119 tej strony": "Turn off protection for this site",
      Wy\u0142\u0105czona: "Off",
      Wy\u0142\u0105czone: "Off",
      Wy\u015Blij: "Send",
      "Wznawianie pobierania\u2026": "Resuming download\u2026",
      Wzn\u00F3w: "Resume",
      "W\u0142\u0105cz Wi-Fi lub dane kom\xF3rkowe i spr\xF3buj ponownie.": "Turn on Wi-Fi or mobile data and try again.",
      "W\u0142\u0105cz dla strony": "Turn on for this site",
      "W\u0142\u0105cz ochron\u0119 tej strony": "Turn on protection for this site",
      "YouTube poprosi\u0142 o potwierdzenie, \u017Ce nie jeste\u015B robotem. Spr\xF3buj p\xF3\u017Aniej.": "YouTube asked to confirm you are not a robot. Try again later.",
      "Zablokowane \u017C\u0105dania na bie\u017C\u0105cej stronie": "Blocked requests on the current page",
      "Zablokowano przej\u015Bcie z filmu na inn\u0105 stron\u0119": "Blocked a jump from the video to another page",
      "Zainstaluj Deno (https://deno.com), aby pobiera\u0107 z YouTube.": "Install Deno (https://deno.com) to download from YouTube.",
      Zako\u0144cz: "Stop",
      "Zako\u0144cz nagrywanie": "Stop recording",
      "Zako\u0144cz synchronizacj\u0119": "Stop syncing",
      "Zako\u0144czono synchronizacj\u0119 z ": "Sync ended with ",
      "Zaktualizowa\u0107 has\u0142o dla ": "Update the password for ",
      "Zaktualizowa\u0107 has\u0142o?": "Update password?",
      Zaktualizuj: "Update",
      "Zak\u0142adka (Ctrl+D)": "Bookmark (Ctrl+D)",
      Zak\u0142adki: "Bookmarks",
      Zaloguj: "Sign in",
      "Zaloguj jako": "Sign in as",
      Zamknij: "Close",
      "Zamknij kart\u0119 ": "Close tab ",
      "Zamknij panel": "Close panel",
      "Zamknij pe\u0142ny ekran": "Exit full screen",
      "Zamknij szukanie": "Close search",
      "Zamknij tryb czytania": "Close reader mode",
      "Zamknij wszystkie": "Close all",
      "Zamknij wszystkie karty": "Close all tabs",
      "Zamkni\u0119to wszystkie karty": "All tabs closed",
      "Zamkn\u0105\u0107 Myhrome i przerwa\u0107 bie\u017C\u0105ce pobieranie?": "Close Myhrome and stop the current download?",
      "Zamkn\u0105\u0107 kart\u0119?": "Close tab?",
      "Zamkn\u0105\u0107 wszystkie karty (": "Close all tabs (",
      "Zapis PDF": "PDF export",
      "Zapis na dysk jest zbyt wolny.": "Writing to disk is too slow.",
      "Zapis strumienia utkn\u0105\u0142. Spr\xF3buj ponownie albo nagraj materia\u0142.": "Saving the stream got stuck. Try again or record the content.",
      "Zapis strumienia \xB7 ": "Saving stream \xB7 ",
      "Zapis transmisji na \u017Cywo jest niedost\u0119pny w tej wersji.": "Saving live streams is not available in this version.",
      "Zapis transmisji na \u017Cywo nie jest dost\u0119pny w tej wersji.": "Saving live streams is not available in this version.",
      "Zapisane materia\u0142y pojawi\u0105 si\u0119 tutaj.": "Saved media will appear here.",
      "Zapisano obraz. Odtwarzacz nie przekaza\u0142 s\u0142yszalnego d\u017Awi\u0119ku.": "Picture saved. The player did not provide audible sound.",
      "Zapisano w Pobrane / Myhrome": "Saved to Downloads / Myhrome",
      "Zapisano w Pobrane/Myhrome.": "Saved to Downloads/Myhrome.",
      "Zapisa\u0107 has\u0142o dla ": "Save the password for ",
      "Zapisa\u0107 has\u0142o?": "Save password?",
      "Zapisuj\u0119 obraz w Pobrane / Myhrome.": "Saving the image to Downloads / Myhrome.",
      "Zapisuj\u0119. Post\u0119p w panelu Pobieranie.": "Saving. Progress in the Downloads panel.",
      Zapisywanie: "Saving",
      Zapisz: "Save",
      "Zapisz ": "Save ",
      "Zapisz d\u017Awi\u0119k": "Save audio",
      "Zapisz jako": "Save as",
      "Zapisz jako PDF": "Save as PDF",
      "Zapisz jako PDF\u2026": "Save as PDF\u2026",
      "Zapisz link jako\u2026": "Save link as\u2026",
      "Zapisz na p\xF3\u017Aniej": "Save for later",
      "Zapisz na p\xF3\u017Aniej.": "Save for later.",
      "Zapisz obraz": "Save image",
      "Zapisz obraz\u2026": "Save image\u2026",
      "Zapisz plik": "Save file",
      "Zapisz plik\u2026": "Save file\u2026",
      "Zapisz wideo": "Save video",
      "Zapisz wideo lub audio": "Save video or audio",
      Zatrzymaj: "Stop",
      "Zbyt rozbudowany manifest strumienia.": "The stream manifest is too complex.",
      "Zbyt rozbudowany strumie\u0144": "The stream is too complex",
      Zezw\u00F3l: "Allow",
      "Zezw\xF3l teraz": "Allow now",
      "Zgody cookies: akceptuj w tle": "Cookie consent: accept in the background",
      "Zgody cookies: odrzucaj (tylko niezb\u0119dne)": "Cookie consent: reject (essential only)",
      "Zmiany adresu, przewijania, wideo i tre\u015Bci notatki przechodz\u0105 w obie strony.": "Changes to the address, scrolling, video and note content go both ways.",
      "Zmie\u0144 blokad\u0119": "Change lock",
      "Zmie\u0144 blokad\u0119 Myhrome": "Change the Myhrome lock",
      "Znajd\u017A na stronie": "Find on page",
      "Zostaniesz wylogowany ze wszystkich stron.": "You will be signed out of all sites.",
      Zosta\u0144: "Stay",
      "Zsynchronizowano z ": "Synced with ",
      adres: "address",
      brak: "none",
      b\u0142\u0105d: "error",
      chroniony: "protected",
      d\u017Awi\u0119ku: "audio",
      "filtry z ": "filters from ",
      "kamery i mikrofonu": "camera and microphone",
      "kamer\u0119 lub mikrofon": "the camera or microphone",
      "licz\u0119\u2026": "counting\u2026",
      lokalizacj\u0119: "your location",
      nie: "no",
      niedost\u0119pne: "unavailable",
      notatk\u0119: "a note",
      "pobieram\u2026": "downloading\u2026",
      strona: "page",
      strumie\u0144: "stream",
      tak: "yes",
      "uruchamia si\u0119": "starting",
      wideo: "video",
      "wolne ": "free ",
      wy\u0142\u0105czona: "off",
      "wy\u0142\u0105czona dla tej strony": "off for this site",
      w\u0142\u0105czona: "on",
      "zablokowane (filtry podstawowe)": "blocked (basic filters)",
      "zablokowane: reklamy, trackery, nak\u0142adki": "blocked: ads, trackers, overlays",
      zak\u0142adkach: "bookmarks",
      "\u0141\u0105czenie obrazu i d\u017Awi\u0119ku": "Joining picture and sound",
      "\u015Acie\u017Cka audio jest szyfrowana": "The audio track is encrypted",
      "\u0179r\xF3d\u0142o nie odpowiedzia\u0142o": "The source did not respond",
      "\u0179r\xF3d\u0142o nie udost\u0119pnia wybranej \u015Bcie\u017Cki.": "The source does not offer the selected track.",
      "\u0179r\xF3d\u0142o nie udost\u0119pni\u0142o pliku": "The source did not provide the file",
      "\u0179r\xF3d\u0142o odrzuci\u0142o pobieranie (": "The source refused the download (",
      "\u0179r\xF3d\u0142o odrzuci\u0142o pobranie obrazu (": "The source refused the image download (",
      "\u0179r\xF3d\u0142o odrzuci\u0142o \u017C\u0105danie (": "The source refused the request (",
      \u017Cywo: "live",
      "\u201D do kosza?": "\u201D to the Recycle Bin?",
      "\u201D do s\u0142ownika": "\u201D to the dictionary"
    };
  }
});

// shared/i18n.cjs
var require_i18n = __commonJS({
  "shared/i18n.cjs"(exports2, module2) {
    "use strict";
    var EN = require_i18n_en();
    var lang;
    function current() {
      if (lang) return lang;
      let l = "";
      try {
        const node = typeof process !== "undefined" && process.versions?.node && !process.versions.electron && typeof window === "undefined";
        l = String(globalThis.__myhromeLang || (node ? "pl" : typeof navigator !== "undefined" && navigator.language) || "").toLowerCase();
      } catch {
      }
      return lang = !l || l.startsWith("pl") ? "pl" : "en";
    }
    function tr(s) {
      if (typeof s !== "string" || current() === "pl") return s;
      const v = EN[s];
      return typeof v === "string" ? v : s;
    }
    function setLang(l) {
      lang = l === "en" ? "en" : "pl";
    }
    function translateDom(root) {
      if (current() === "pl" || !root) return;
      const walk = root.ownerDocument.createTreeWalker(root, 4);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const s = n.nodeValue.trim();
        if (s && EN[s]) n.nodeValue = n.nodeValue.replace(s, EN[s]);
      }
      for (const el of root.querySelectorAll("[aria-label],[title],[placeholder]"))
        for (const a of ["aria-label", "title", "placeholder"]) {
          const v = el.getAttribute(a);
          if (v && EN[v]) el.setAttribute(a, EN[v]);
        }
    }
    module2.exports = { tr, setLang, lang: current, translateDom };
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
    var { tr } = require_i18n();
    var spec2 = require_lists();
    var MAX_LIST = 16 * 1024 * 1024;
    function sameFolder(base, name) {
      const u = new URL(name, base);
      const b = new URL(base);
      if (u.origin !== b.origin) throw Error(tr("Odrzucono do\u0142\u0105czenie spoza \u017Ar\xF3d\u0142a listy: ") + name);
      return u.href;
    }
    async function download(fetch, url, timeout = 3e4) {
      const r = await fetch(url, { signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw Error(tr("Nie uda\u0142o si\u0119 pobra\u0107 ") + url + " (" + r.status + ")");
      const text = await r.text();
      if (text.length > MAX_LIST) throw Error(tr("Lista jest zbyt du\u017Ca: ") + url);
      return text;
    }
    async function fetchList(fetch, url, depth = 0, seen = /* @__PURE__ */ new Set()) {
      if (seen.has(url) || depth > 3) return "";
      seen.add(url);
      const text = await download(fetch, url);
      if (depth === 0 && !/^\s*(\[Adblock|!)/.test(text)) throw Error(tr("Odrzucono nieprawid\u0142ow\u0105 list\u0119 filtr\xF3w: ") + url);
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
