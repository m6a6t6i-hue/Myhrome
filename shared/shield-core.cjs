'use strict';
// Network, cosmetic and scriptlet decisions shared by the Windows main process and the Android background script.
// Two engines: "ads" (ads, trackers, malware) and "annoyances" (cookie banners, newsletters, push prompts, widgets).
// A site in "allow" gets no filtering at all. A site in "manual" keeps its cookie banner: annoyances and the
// consent automation are skipped there, ad blocking stays on.

const { isComplexVideoSite } = require('./site-compatibility.cjs');

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function createShield({ Request, parse, ads, annoyances }) {
  const allow = new Set(),
    manual = new Set();
  let consentMode = 'accept';
  // One-entry memo only; no accumulated browsing URL history. Exceptions are checked on every call.
  let lastPage=null,lastHost='';
  function pageHost(url){if(url!==lastPage){lastPage=url;lastHost=hostOf(url);}return lastHost;}

  function engines(pageUrl) {
    const h = pageHost(pageUrl);
    if (!h || allow.has(h)) return [];
    const list = [];
    if (ads) list.push(ads);
    // On complex video applications the independent annoyance engine can break essential
    // first-party APIs or override an exception from the ad engine. Keep ads/privacy
    // filtering and dedicated consent automation; skip only the optional annoyance list.
    if (annoyances && !manual.has(h) && !isComplexVideoSite(h)) list.push(annoyances);
    return list;
  }

  // details: { url, type, sourceUrl, tabId?, requestId? } in either Electron or WebExtension vocabulary.
  // pageUrl: the tab's top document, which decides site exceptions. sourceUrl: the requesting frame.
  function request(details, pageUrl) {
    const list = engines(pageUrl || details.sourceUrl || details.url);
    if (!list.length) return {};
    const req = Request.fromRawDetails({
      url: details.url,
      type: details.type || 'other',
      sourceUrl: details.sourceUrl || '',
      tabId: details.tabId,
      requestId: details.requestId,
    });
    for (const engine of list) {
      const r = engine.match(req);
      if (r.redirect) return { redirect: r.redirect.dataUrl, filter: String(r.filter || '') };
      if (r.match) return { cancel: true, filter: String(r.filter || '') };
    }
    return {};
  }

  function csp(details, pageUrl) {
    const list = engines(pageUrl || details.url);
    const parts = [];
    if(!list.length)return '';
    const req=Request.fromRawDetails({url:details.url,type:details.type,sourceUrl:details.sourceUrl||details.url});
    for (const engine of list) {
      const d = engine.getCSPDirectives(req);
      if (d) parts.push(d);
    }
    return parts.join(';');
  }

  const bounded = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string' && s.length < 256).slice(0, 1024) : []);

  // Styles and extended (procedural) selectors. Scripts are delivered separately and earlier, see scripts().
  function cosmetics({ url, pageUrl, initial, classes, ids, hrefs }) {
    const list = engines(pageUrl || url);
    const out = { styles: '', extended: [] };
    if (!list.length) return out;
    const p = parse(url);
    const dom={classes:bounded(classes),ids:bounded(ids),hrefs:bounded(hrefs)};
    const styles = [];
    for (const engine of list) {
      const r = engine.getCosmeticsFilters({
        url,
        hostname: p.hostname || '',
        domain: p.domain || '',
        ...dom,
        getBaseRules: !!initial,
        getRulesFromHostname: !!initial,
        getRulesFromDOM: true,
        getInjectionRules: false,
        getExtendedRules: !!initial,
      });
      if (r.active === false) continue;
      if (r.styles) styles.push(r.styles);
      if (Array.isArray(r.extended)) out.extended.push(...r.extended);
    }
    // elements removed by page-cleanup stay removed even if the page rewrites their style (user origin wins)
    if (initial) styles.push('[data-myhrome-hidden]:not([data-myhrome-hidden="slot"]){display:none!important}');
    out.styles = styles.join('\n');
    return out;
  }

  // Scriptlets (+js(...) rules). Must run in the page's main world before page scripts.
  function scripts(url, pageUrl) {
    const list = engines(pageUrl || url);
    if (!list.length) return [];
    const p = parse(url);
    const out = [];
    for (const engine of list) {
      const r = engine.getCosmeticsFilters({
        url,
        hostname: p.hostname || '',
        domain: p.domain || '',
        getBaseRules: false,
        getRulesFromHostname: true,
        getRulesFromDOM: false,
        getInjectionRules: true,
        getExtendedRules: false,
      });
      if (r.active !== false) out.push(...r.scripts);
    }
    return out;
  }

  function status(pageUrl) {
    const h = pageHost(pageUrl);
    return {
      ads: !!h && !allow.has(h),
      cookies: !!h && !allow.has(h) && !manual.has(h),
      consentMode,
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
      consentMode = v === 'reject' ? 'reject' : 'accept';
    },
  };
}

// Script string run in the page's main world: wraps scriptlets so one failing rule cannot stop the others.
function scriptletBundle(list) {
  if (!list.length) return '';
  return list.map((s) => 'try{(function(){\n' + s + '\n})()}catch(e){}').join('\n');
}

module.exports = { createShield, scriptletBundle, hostOf };
