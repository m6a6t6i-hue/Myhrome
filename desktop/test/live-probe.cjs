'use strict';
// Live-site probe (runs on CI, needs network): opens real pages in Playwright with the Myhrome page pipeline,
// scrolls through them and records what ad markers survive, plus screenshots and the rendered DOM.
// PLAYWRIGHT_MODULE=... PROBE_URLS="https://www.wp.pl/" PROBE_BROWSER=firefox PROBE_OUT=dir node test/live-probe.cjs
const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { parse } = require('tldts-experimental');
const { filterCompactRules } = require('@duckduckgo/autoconsent');
const esbuild = require('esbuild');
const { createShield, scriptletBundle } = require('../../shared/shield-core.cjs');
const { pageGuardSource } = require('../../shared/main-world.cjs');
const { initResponse } = require('../../shared/consent.cjs');

const bin = (k) => fs.readFileSync(path.join(__dirname, '../assets/engine-' + k + '.bin'));
const shield = createShield({ Request, parse, ads: FiltersEngine.deserialize(bin('ads')), annoyances: FiltersEngine.deserialize(bin('annoyances')) });
const rules = require('@duckduckgo/autoconsent/rules/compact-rules.json');
const bundle = esbuild.buildSync({ entryPoints: [path.join(__dirname, 'fixtures/page-entry.js')], bundle: true, write: false, format: 'iife', nodePaths: [path.join(__dirname, '../node_modules')] }).outputFiles[0].text;

const UA = 'Mozilla/5.0 (Android 14; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0';
const out = process.env.PROBE_OUT || path.join(process.cwd(), 'probe-out');
const urls = (process.env.PROBE_URLS || 'https://www.wp.pl/').split(/\s+/).filter(Boolean);
const modes = (process.env.PROBE_MODES || 'shield,raw').split(',');
const steps = Number(process.env.PROBE_STEPS || 14);
fs.mkdirSync(out, { recursive: true });

// Runs in the page: every visible element whose own text or ::before/::after says it is an ad.
function collect() {
  const re = /REKLAM|KONIEC REKLAMY|SPONSOR|ADVERTIS/i;
  const found = [];
  const vis = (e) => {
    if (e.closest('[data-myhrome-hidden]')) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(e);
    return s.visibility !== 'hidden' && s.display !== 'none';
  };
  const desc = (e) => {
    const r = e.getBoundingClientRect();
    const attrs = [...e.attributes].filter((a) => a.name !== 'class' && a.name !== 'id').map((a) => a.name + '=' + a.value.slice(0, 80));
    return { tag: e.tagName.toLowerCase(), id: e.id || undefined, cls: (e.getAttribute('class') || '').slice(0, 160) || undefined, y: Math.round(r.top + scrollY), h: Math.round(r.height), w: Math.round(r.width), attrs: attrs.length ? attrs : undefined };
  };
  for (const e of document.body.querySelectorAll('*')) {
    if (e.dataset.probeSeen) continue;
    let own = '';
    for (const n of e.childNodes) if (n.nodeType === 3) own += n.data;
    own = own.trim();
    const pb = getComputedStyle(e, '::before').content,
      pa = getComputedStyle(e, '::after').content;
    const hit = (own.length < 40 && re.test(own) && own) || (re.test(pb) && 'before:' + pb) || (re.test(pa) && 'after:' + pa);
    if (!hit || !vis(e)) continue;
    e.dataset.probeSeen = '1';
    const chain = [];
    for (let x = e, i = 0; x && x !== document.body && i < 9; x = x.parentElement, i++) chain.push(desc(x));
    let anc = e;
    for (let i = 0; i < 4 && anc.parentElement && anc.parentElement !== document.body; i++) anc = anc.parentElement;
    found.push({ marker: hit, chain, html: anc.outerHTML.slice(0, 7000) });
  }
  const big = [];
  for (const e of document.querySelectorAll('img,iframe,video,picture,canvas')) {
    const r = e.getBoundingClientRect();
    if (r.width < 240 || r.height < 90 || r.bottom < 0 || r.top > innerHeight || !vis(e)) continue;
    const chain = [];
    for (let x = e.parentElement, i = 0; x && x !== document.body && i < 6; x = x.parentElement, i++) chain.push(x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + (x.getAttribute('class') ? '.' + x.getAttribute('class').trim().split(/\s+/).join('.') : ''));
    big.push({ tag: e.tagName.toLowerCase(), src: (e.currentSrc || e.src || '').slice(0, 200), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height), chain, link: e.closest('a')?.href?.slice(0, 200) });
  }
  // what really lies at a few points of the screen (fixed / sticky creatives, backgrounds)
  const points = [];
  for (const [x, y] of [[200, 130], [200, 200], [200, 330], [200, 520]]) {
    const chain = [];
    for (let e = document.elementFromPoint(x, y), i = 0; e && e !== document.documentElement && i < 10; e = e.parentElement, i++) {
      const s = getComputedStyle(e);
      chain.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.getAttribute('class') ? '.' + e.getAttribute('class').trim().split(/\s+/).slice(0, 3).join('.') : '') + ` [${s.position} z${s.zIndex}${s.backgroundImage !== 'none' ? ' bg:' + s.backgroundImage.slice(0, 50) : ''}${e.getAttribute('data-myhrome-hidden') ? ' HIDDEN:' + e.getAttribute('data-myhrome-hidden') : ''}${e.tagName === 'IMG' ? ' src:' + (e.currentSrc || '').slice(0, 50) : ''}]`);
    }
    points.push({ x, y, chain });
  }
  return { found, big, points };
}

async function probe(browser, url, mode) {
  const context = await browser.newContext({ userAgent: UA, viewport: { width: 412, height: 860 }, locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
  const log = { url, mode, blocked: [], requests: [], markers: [], big: [], errors: [] };
  if (mode === 'shield') {
    await context.addInitScript({ content: pageGuardSource + '\n' + scriptletBundle(shield.scripts(url, url)) + '\n' + bundle });
    await context.exposeFunction('__myh_status', (u) => shield.status(url));
    await context.exposeFunction('__myh_cosmetics', (u, m) => shield.cosmetics({ url: u, pageUrl: url, ...m }));
    await context.exposeFunction('__myh_consent', (u, top) => initResponse(filterCompactRules, rules, { url: u, mainFrame: top, mode: 'accept' }));
  }
  let page;
  await context.route('**/*', async (route) => {
    const r = route.request();
    const type = r.isNavigationRequest() ? (r.frame() === page?.mainFrame() ? 'main_frame' : 'sub_frame') : { script: 'script', image: 'image', stylesheet: 'stylesheet', media: 'media', xhr: 'xhr', fetch: 'xhr', font: 'font' }[r.resourceType()] || 'other';
    if (mode === 'shield' && type !== 'main_frame') {
      const v = shield.request({ url: r.url(), type, sourceUrl: url }, url);
      if (v.cancel || v.redirect) {
        log.blocked.push(type + ' ' + r.url().slice(0, 160) + ' <= ' + (v.filter || '').slice(0, 120));
        if (['sub_frame', 'image', 'media'].includes(type)) page?.evaluate((x) => window.__myhromeBlocked?.([x]), r.url()).catch(() => {});
        return route.abort('blockedbyclient');
      }
    }
    if (['image', 'sub_frame', 'media'].includes(type)) log.requests.push(type + ' ' + r.url().slice(0, 200));
    return route.continue().catch(() => {});
  });
  page = await context.newPage();
  page.on('pageerror', (e) => log.errors.push(String(e).slice(0, 200)));
  const tag = new URL(url).hostname.replace(/\W/g, '_') + '_' + mode;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(6000);
    if (mode === 'raw')
      for (const f of page.frames())
        await f
          .getByRole('button', { name: /akceptuj|przejdź do serwisu|zgadzam/i })
          .first()
          .click({ timeout: 1500 })
          .catch(() => {});
    await page.waitForTimeout(2000);
    for (let i = 0; i < steps; i++) {
      const r = await page.evaluate(collect).catch((e) => ({ found: [], big: [], err: String(e) }));
      log.markers.push(...r.found.map((f) => ({ step: i, ...f })));
      log.big.push(...r.big.map((b) => ({ step: i, ...b })));
      (log.points ||= []).push({ step: i, points: r.points });
      if (i % 2 === 0) await page.screenshot({ path: path.join(out, `${tag}_${String(i).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 55 }).catch(() => {});
      await page.evaluate(() => scrollBy(0, Math.round(innerHeight * 0.85)));
      await page.waitForTimeout(1300);
    }
    const html = await page.content();
    fs.writeFileSync(path.join(out, tag + '.html.gz'), zlib.gzipSync(html));
  } catch (e) {
    log.errors.push('probe: ' + String(e).slice(0, 300));
  }
  fs.writeFileSync(path.join(out, tag + '.json'), JSON.stringify(log, null, 1));
  console.log(tag, 'markers', log.markers.length, 'blocked', log.blocked.length, 'errors', log.errors.length);
  await context.close();
}

(async () => {
  const browser = await playwright[process.env.PROBE_BROWSER || 'firefox'].launch();
  for (const url of urls) for (const mode of modes) await probe(browser, url, mode);
  await browser.close();
})();
