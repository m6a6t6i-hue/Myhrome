// Android (GeckoView) protection add-on, background part. Bundled to android/app/src/main/assets/shield/background.js.
// Native protocol with MainActivity is unchanged: status / toggle / consent in, ready / settings / count / error out.
import { Request } from '@ghostery/adblocker';
import { FiltersEngine } from '@ghostery/adblocker';
import { parse } from 'tldts-experimental';
import { tr } from './i18n.cjs';
import { filterCompactRules } from '@duckduckgo/autoconsent';
import { createShield, scriptletBundle, hostOf } from './shield-core.cjs';
import { initResponse } from './consent.cjs';
import { fetchAll, spec } from './lists.cjs';

const filters = createShield({ Request, parse, ads: null, annoyances: null });
let ready = false,
  total = 0,
  port = null,
  consentRules = null;
let markReady;
const whenReady = new Promise((r) => (markReady = r));
const pages = new Map();
const COLLAPSIBLE = new Set(['sub_frame', 'image', 'media', 'object', 'imageset']);
const pendingBlocked = new Map();

const send = (message) => {
  try {
    port?.postMessage(message);
  } catch {}
};
let listsDate = 0,
  listsState = 'idle',
  listsError = '';
const settings = (type) => ({ type, total, allow: [...filters.allow], manual: [...filters.manual], consentMode: filters.consentMode, listsDate, listsState, listsError });

// --- filter lists stay fresh: downloaded weekly (or on request), compiled in a worker, kept in storage ---------
const WEEK = 7 * 24 * 3600 * 1000;
let updating = false;
function compileInWorker(texts, resources) {
  return new Promise((resolve, reject) => {
    const w = new Worker(browser.runtime.getURL('lists-worker.js'));
    const stop = setTimeout(() => (w.terminate(), reject(Error(tr('Kompilacja list trwała zbyt długo')))), 180000);
    w.onmessage = (e) => {
      clearTimeout(stop);
      w.terminate();
      e.data && e.data.ok ? resolve(e.data.bins) : reject(Error((e.data && e.data.error) || tr('Kompilacja list nie powiodła się')));
    };
    w.onerror = (e) => {
      clearTimeout(stop);
      w.terminate();
      reject(Error(e.message || tr('Kompilacja list nie powiodła się')));
    };
    w.postMessage({ texts, resources });
  });
}
async function updateLists() {
  if (updating) return;
  updating = true;
  listsState = 'updating';
  listsError = '';
  send({ type: 'lists', listsDate, listsState, listsError });
  try {
    const data = await fetchAll((u, o) => fetch(u, { ...o, cache: 'no-store', credentials: 'omit' }));
    const texts = Object.fromEntries(Object.entries(data.engines).map(([k, v]) => [k, v.map((l) => l.text)]));
    const bins = await compileInWorker(texts, data.resources);
    const engines = { ads: FiltersEngine.deserialize(bins.ads), annoyances: FiltersEngine.deserialize(bins.annoyances) };
    filters.setEngines(engines);
    listsDate = Date.now();
    await browser.storage.local.set({ lists: { ads: bins.ads, annoyances: bins.annoyances, date: listsDate, version: spec.version } });
    listsState = 'done';
  } catch (e) {
    listsState = 'error';
    listsError = String(e && e.message ? e.message : e).slice(0, 200);
  } finally {
    updating = false;
    send({ type: 'lists', listsDate, listsState, listsError });
  }
}
function scheduleLists() {
  const check = () => {
    if (Date.now() - listsDate > WEEK) updateLists();
  };
  setTimeout(check, 90000);
  setInterval(check, 6 * 3600 * 1000);
}
async function persist() {
  await browser.storage.local.set({ allow: [...filters.allow], manual: [...filters.manual], consentMode: filters.consentMode });
}

const CONSENT_COOKIES =
  /^(OptanonConsent|OptanonAlertBoxClosed|CookieConsent|didomi_token|euconsent-v2|cmplz_.*|cookieyes-consent|__cmpcc|__cmpconsent.*|addtl_consent|FCCDCF|FCNEC|uc_settings|CookieScriptConsent|cookielawinfo-.*|borlabs-cookie|axeptio_.*|klaro|_iub_cs-.*|consentUUID|consentDate|cookie_consent|cookies_accepted|cookieconsent_status)$/i;

function connect() {
  try {
    port = browser.runtime.connectNative('myhrome_shield');
    port.onMessage.addListener(async (m) => {
      if (m.type === 'status') send(settings(ready ? 'ready' : 'starting'));
      if (m.type === 'consent' && typeof m.host === 'string') {
        const add = !filters.manual.has(m.host);
        if (add) filters.manual.add(m.host);
        else filters.manual.delete(m.host);
        await persist();
        if (add)
          for (const c of await browser.cookies.getAll({ url: 'https://' + m.host + '/' }))
            if (CONSENT_COOKIES.test(c.name)) await browser.cookies.remove({ name: c.name, url: 'https://' + m.host + c.path }).catch(() => {});
        send(settings('settings'));
      }
      if (m.type === 'update-lists') updateLists();
      if (m.type === 'consent-mode') {
        filters.consentMode = m.mode === 'reject' ? 'reject' : 'accept';
        await persist();
        send(settings('settings'));
      }
      if (m.type === 'toggle' && typeof m.host === 'string' && m.host.length < 254) {
        filters.allow.has(m.host) ? filters.allow.delete(m.host) : filters.allow.add(m.host);
        await persist();
        send(settings('settings'));
      }
    });
    port.onDisconnect.addListener(() => {
      port = null;
      setTimeout(connect, 1000);
    });
    if (ready) send(settings('ready'));
  } catch {
    setTimeout(connect, 1000);
  }
}
connect();

function pageOf(d) {
  return pages.get(d.tabId) || d.documentUrl || d.originUrl || '';
}

// Blocked iframes, images and players: tell the frame that contained them, so it collapses the empty box.
function noteBlocked(d) {
  const frameId = d.type === 'sub_frame' ? d.parentFrameId : d.frameId;
  if (frameId == null || frameId < 0 || d.tabId < 0) return;
  const key = d.tabId + '/' + frameId;
  let entry = pendingBlocked.get(key);
  if (!entry) {
    entry = { urls: new Set(), timer: null };
    pendingBlocked.set(key, entry);
  }
  entry.urls.add(d.url);
  if (entry.timer) return;
  entry.timer = setTimeout(() => {
    pendingBlocked.delete(key);
    browser.tabs.sendMessage(d.tabId, { type: 'blocked', urls: [...entry.urls].slice(0, 200) }, { frameId }).catch(() => {});
  }, 120);
}

browser.webRequest.onBeforeRequest.addListener(
  (d) => {
    if (d.type === 'main_frame') {
      pages.set(d.tabId, d.url);
      return {};
    }
    const page = pageOf(d);
    let verdict;
    if (ready) verdict = filters.request({ url: d.url, type: d.type, sourceUrl: d.documentUrl || d.originUrl || page, tabId: d.tabId, requestId: d.requestId }, page);
    else if (filters.allow.has(hostOf(page))) verdict = {};
    else verdict = { cancel: /^https?:\/\/(?:[^/]+\.)?(?:doubleclick\.net|googlesyndication\.com|adnxs\.com|taboola\.com|outbrain\.com|criteo\.com|gemius\.pl)\//i.test(d.url) };
    if (verdict.cancel || verdict.redirect) {
      total++;
      if (total === 1 || total % 5 === 0) send({ type: 'count', total });
      if (COLLAPSIBLE.has(d.type)) noteBlocked(d);
      return verdict.redirect ? { redirectUrl: verdict.redirect } : { cancel: true };
    }
    return {};
  },
  { urls: ['<all_urls>'] },
  ['blocking'],
);

browser.webRequest.onHeadersReceived.addListener(
  (d) => {
    if (!ready || (d.type !== 'main_frame' && d.type !== 'sub_frame')) return {};
    const page = d.type === 'main_frame' ? d.url : pageOf(d);
    const directives = filters.csp({ url: d.url, type: d.type, sourceUrl: d.url }, page);
    if (!directives) return {};
    return { responseHeaders: [...(d.responseHeaders || []), { name: 'Content-Security-Policy', value: directives }] };
  },
  { urls: ['<all_urls>'], types: ['main_frame', 'sub_frame'] },
  ['blocking', 'responseHeaders'],
);

// Scriptlets go into the page world as soon as the document is committed (same approach as Ghostery's add-on).
function injectScriptlets(tabId, frameId, url, page) {
  const code = scriptletBundle(filters.scripts(url, page));
  if (!code) return;
  const wrapper = `(function(c){try{var s=document.createElement('script');s.textContent=decodeURIComponent(c);(document.head||document.documentElement).appendChild(s);s.remove();}catch(e){}})(${JSON.stringify(encodeURIComponent(code))});`;
  browser.tabs.executeScript(tabId, { code: wrapper, frameId, runAt: 'document_start', matchAboutBlank: true }).catch(() => {});
}
if (browser.webNavigation?.onCommitted)
  browser.webNavigation.onCommitted.addListener((d) => {
    if (!ready || !/^https?:/.test(d.url)) return;
    if (d.frameId === 0) pages.set(d.tabId, d.url);
    injectScriptlets(d.tabId, d.frameId, d.url, d.frameId === 0 ? d.url : pages.get(d.tabId) || d.url);
  });

browser.tabs.onRemoved.addListener((id)=>{
  pages.delete(id);
  for(const [key,entry] of pendingBlocked)if(key.startsWith(id+'/')){
    clearTimeout(entry.timer);entry.urls.clear();pendingBlocked.delete(key);
  }
});

browser.runtime.onMessage.addListener(async (m, sender) => {
  if (!m || !sender.tab || !/^https?:/.test(sender.url || '')) return;
  // a tap on a video: MainActivity refuses new windows and cross-site navigation for a moment
  if (m.type === 'tap-guard') return send({ type: 'tap-guard', on: !!m.on, url: sender.url });
  await whenReady;
  const tabId = sender.tab.id,
    frameId = sender.frameId || 0;
  const page = frameId === 0 ? sender.url : pages.get(tabId) || sender.url;
  if (m.type === 'status') return filters.status(page);
  if (m.type === 'cosmetics') {
    const st = filters.status(page);
    if (!st.ads) return { enabled: false, consent: st.cookies };
    const r = filters.cosmetics({ url: sender.url, pageUrl: page, initial: !!m.initial, classes: m.classes, ids: m.ids, hrefs: m.hrefs });
    if (r.styles) await browser.tabs.insertCSS(tabId, { frameId, code: r.styles, cssOrigin: 'user', runAt: 'document_start' }).catch(() => {});
    return { enabled: true, consent: st.cookies, extended: r.extended };
  }
  if (m.type === 'consent-init') {
    if (!filters.status(page).cookies || !consentRules) return null;
    return initResponse(filterCompactRules, consentRules, { url: sender.url, mainFrame: frameId === 0, mode: filters.consentMode });
  }
});

(async () => {
  try {
    const state = await browser.storage.local.get(['allow', 'manual', 'consentMode']);
    for (const h of Array.isArray(state.manual) ? state.manual : []) filters.manual.add(h);
    for (const h of Array.isArray(state.allow) ? state.allow : []) filters.allow.add(h);
    filters.consentMode = state.consentMode || 'accept';
    const load = async (name) => {
      const r = await fetch(browser.runtime.getURL(name));
      if (!r.ok) throw Error('Bundled filters unavailable: ' + name);
      return FiltersEngine.deserialize(new Uint8Array(await r.arrayBuffer()));
    };
    // newer lists downloaded on the phone win over the ones in the APK
    let fresh = null;
    try {
      const info = await (await fetch(browser.runtime.getURL('engine.json'))).json();
      listsDate = Date.parse(info.built) || 0;
      const stored = (await browser.storage.local.get('lists')).lists;
      if (stored && stored.version === spec.version && stored.date > listsDate) {
        fresh = { ads: FiltersEngine.deserialize(new Uint8Array(stored.ads)), annoyances: FiltersEngine.deserialize(new Uint8Array(stored.annoyances)) };
        listsDate = stored.date;
      }
    } catch {
      fresh = null;
    }
    if(!fresh){const [ads,annoyances]=await Promise.all([load('engine-ads.bin'),load('engine-annoyances.bin')]);fresh={ads,annoyances};}
    filters.setEngines(fresh);
    scheduleLists();
    try {
      const r = await fetch(browser.runtime.getURL('consent-rules.json'));
      if (r.ok) consentRules = await r.json();
    } catch {}
    ready = true;
    markReady();
    send(settings('ready'));
    console.info('Myhrome Shield READY');
  } catch (e) {
    markReady();
    send({ type: 'error', message: String(e) });
    console.error('Myhrome Shield failed', e);
  }
})();
