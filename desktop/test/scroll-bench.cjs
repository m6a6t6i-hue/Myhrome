'use strict';
// Scroll benchmark for the page pipeline. Not a test: prints and writes a JSON report.
//   PLAYWRIGHT_MODULE=/path/to/playwright BENCH_TREES="base=/path/to/old/repo,new=/path/to/this/repo" node test/scroll-bench.cjs
// Each tree is bundled from its own shared/ with fixtures/bench-entry.js. "none" runs the same page without any pipeline.
// A synthetic news portal with infinite scroll, ad slots, a cookie banner, scroll-linked header, ticker, carousel
// and video embeds is scrolled in bursts (fling, read, fling). Measured on the page main thread:
// frame intervals (requestAnimationFrame), and on Chromium the CPU self time of the pipeline (CDP profiler)
// with 4x CPU throttling to approximate a phone. Functional counters at the end show nothing was lost.
const fs = require('node:fs'),
  path = require('node:path');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { parse } = require('tldts-experimental');
const { filterCompactRules } = require('@duckduckgo/autoconsent');
const esbuild = require('esbuild');

const here = path.join(__dirname, '..');
const SITE = 'https://www.portal-bench.pl/';
const BROWSERS = (process.env.BENCH_BROWSERS || 'chromium,firefox').split(',');
const RUNS = Number(process.env.BENCH_RUNS || 3);
const CYCLES = Number(process.env.BENCH_CYCLES || 8);
const trees = (process.env.BENCH_TREES || 'new=' + path.join(here, '..')).split(',').map((s) => s.split('='));

function bundleFor(root) {
  const entry = path.join(root, 'desktop/test/fixtures/bench-entry.js');
  fs.copyFileSync(path.join(__dirname, 'fixtures/bench-entry.js'), entry);
  const code = esbuild.buildSync({ entryPoints: [entry], bundle: true, write: false, format: 'iife', nodePaths: [path.join(here, 'node_modules')], logLevel: 'error' }).outputFiles[0].text;
  const req = (m) => require(path.join(root, m));
  const { createShield, scriptletBundle } = req('shared/shield-core.cjs');
  const { pageGuardSource } = req('shared/main-world.cjs');
  const { initResponse } = req('shared/consent.cjs');
  const bin = (k) => FiltersEngine.deserialize(fs.readFileSync(path.join(here, 'assets/engine-' + k + '.bin')));
  const shield = createShield({ Request, parse, ads: bin('ads'), annoyances: bin('annoyances') });
  // bundle line -> source module, from esbuild's "// path" markers
  const marks = [];
  code.split('\n').forEach((line, i) => {
    const m = /^  \/\/ (\S+\.(?:c?js|json))$/.exec(line);
    if (m) marks.push([i, m[1].replace(/^.*?(shared|node_modules)\//, '$1/')]);
  });
  const moduleAt = (line) => {
    let r = 'entry';
    for (const [i, name] of marks) if (i <= line) r = name;
    return r;
  };
  return { moduleAt, code: code + '\n//# sourceURL=myhrome-pipeline.js', shield, scriptletBundle, pageGuardSource, initResponse };
}

// deterministic "random" class names, like portals with generated CSS
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed);
const cls = () => 'c' + (rnd() % 1e6).toString(36);
function chunk(i) {
  let h = '';
  for (let a = 0; a < 8; a++) {
    const n = i * 8 + a;
    const deep = (k) => (k ? `<div class="${cls()}">${deep(k - 1)}</div>` : `<span class="${cls()}">meta</span><span class="${cls()}">12:3${a}</span><time>dziś</time>`);
    h += `<article class="${cls()} post" data-track="a${n}">${deep(6)}${deep(4)}<h2><a href="/art/${n}">Artykuł ${n}: wydarzenia dnia</a></h2><img loading="lazy" src="/img/${n}.png" width="640" height="360" style="width:100%;height:auto;background:#ddd"><p class="${cls()}">${'Treść akapitu numer ' + n + '. '.repeat(1)}${'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(6)}</p><ul class="${cls()}"><li><a href="/tag/${n}">tag</a></li><li><a href="/tag/${n + 1}">tag2</a></li></ul></article>`;
    if (a === 2) h += `<div id="div-gpt-ad-${n}-0" class="${cls()}" style="min-height:250px"><iframe src="https://securepubads.g.doubleclick.net/gampad/ads?iu=/1/${n}" width="300" height="250"></iframe></div>`;
    if (a === 4) h += `<div class="${cls()}"><span class="${cls()}">REKLAMA</span><div style="height:250px"><img src="https://ads.adocean.pl/files/${n}.gif" width="300" height="250"></div></div>`;
    if (a === 6) h += `<div class="advert-box ${cls()}"><a href="https://ad.doubleclick.net/ddm/clk/${n}"><img src="https://tpc.googlesyndication.com/simgad/${n}" width="728" height="90"></a></div>`;
  }
  if (i % 3 === 1) h += `<div class="${cls()} embed"><iframe src="https://www.youtube.com/embed/v${i}" width="560" height="315" allowfullscreen></iframe></div>`;
  return h;
}
const chunks = Array.from({ length: 60 }, (_, i) => chunk(i));
const PAGE = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Portal</title>
<style>${Array.from({ length: 1500 }, (_, i) => `.r${i} .q${i % 37} > span{color:#${(i * 2654435761 >>> 8).toString(16).slice(0, 6).padStart(6, '0')}}`).join('')}body{margin:0;font:16px/1.5 sans-serif}header{position:sticky;top:0;background:#fff;height:56px;z-index:5;border-bottom:1px solid #ccc;transition:box-shadow .2s}header.scrolled{box-shadow:0 2px 8px #0003}
#progress{position:fixed;top:0;left:0;height:3px;background:#c00;z-index:6}main{max-width:720px;margin:auto;padding:8px}.slide{display:none;height:120px;background:#9ab}.slide.active{display:block}
#cmp{position:fixed;left:0;right:0;bottom:0;background:#fff;padding:20px;z-index:99;box-shadow:0 -2px 10px #0004}</style></head>
<body><header id="hdr"><b>Portal</b> <span id="ticker" class="t0">Kursy: 0</span></header><div id="progress"></div>
<div id="carousel"><div class="slide active">1</div><div class="slide">2</div><div class="slide">3</div><div class="slide">4</div></div>
<main id="feed"></main>
<div id="cmp">Ta strona korzysta z plików cookies. Przetwarzamy dane zgodnie z RODO wraz z naszymi partnerami. <button id="cmp-more">Ustawienia</button> <button id="cmp-ok">Akceptuję</button></div>
<script>
const chunks=${JSON.stringify(chunks)};let next=0;const feed=document.getElementById('feed');
function more(){if(next<chunks.length)feed.insertAdjacentHTML('beforeend',chunks[next++]);}
more();more();more();
document.getElementById('cmp-ok').onclick=()=>{document.cookie='zgoda=1';document.getElementById('cmp').remove();window.__consented=true;};
let ticking=false;
addEventListener('scroll',()=>{const h=document.getElementById('hdr');h.classList.toggle('scrolled',scrollY>40);
 document.getElementById('progress').style.width=(100*scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight))+'%';
 if(!ticking){ticking=true;requestAnimationFrame(()=>{ticking=false;if(scrollY+innerHeight*3>document.documentElement.scrollHeight)more();});}},{passive:true});
// viewability tracking like real portals: layout reads of every tracked element on scroll (throttled)
let lastTrack=0;addEventListener('scroll',()=>{const now=performance.now();if(now-lastTrack<100)return;lastTrack=now;let seen=0;for(const el of document.querySelectorAll('[data-track]')){const r=el.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)seen++;}window.__seen=seen;},{passive:true});
let t=0;setInterval(()=>{const e=document.getElementById('ticker');e.textContent='Kursy: '+(++t);e.className='t'+(t%7);},250);
let s=0;setInterval(()=>{const l=document.querySelectorAll('.slide');l[s].classList.remove('active');s=(s+1)%l.length;l[s].classList.add('active');},600);
</script></body></html>`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

const STUB = `window.__bench={css:0,cosmetics:0,media:0,blocked:[],frames:[],recording:false};
window.browser={runtime:{connectNative(){return {postMessage(m){if(m&&m.type==='media')window.__bench.media=Math.max(window.__bench.media,(m.items||[]).length);},onMessage:{addListener(){}},onDisconnect:{addListener(){}}};},onMessage:{addListener(){}},sendMessage:async()=>[]}};
window.__myhromeBlocked=(u)=>window.__bench.blocked.forEach(f=>f(u));
(function loop(t){if(window.__bench.recording)window.__bench.frames.push(t);requestAnimationFrame(loop);})(0);
window.__bench.loaf=[];window.__bench.flings=[];
try{new PerformanceObserver(l=>{if(!window.__bench.recording)return;for(const e of l.getEntries()){const ours=(e.scripts||[]).filter(s=>/myhrome-pipeline/.test(s.sourceURL||'')).reduce((a,s)=>a+s.duration,0);window.__bench.loaf.push({start:e.startTime,duration:e.duration,blocking:e.blockingDuration,ours,scripts:(e.scripts||[]).map(s=>({u:(s.sourceURL||'').split('/').pop(),f:s.sourceFunctionName,i:s.invoker,d:Math.round(s.duration)}))});}}).observe({type:'long-animation-frame',buffered:false});}catch(e){}`;

async function run(browserType, browser, name, b) {
  const context = await browser.newContext({ locale: 'pl-PL', viewport: { width: 412, height: 860 }, deviceScaleFactor: 1 });
  let page;
  if (b) {
    await context.addInitScript({ content: STUB + '\n' + b.pageGuardSource + '\n' + b.scriptletBundle(b.shield.scripts(SITE, SITE)) });
    await context.addInitScript({ content: b.code });
    await context.exposeFunction('__myh_status', (u) => b.shield.status(u));
    await context.exposeFunction('__myh_cosmetics', (u, m) => b.shield.cosmetics({ url: u, pageUrl: u, ...m }));
    await context.exposeFunction('__myh_consent', (u, top) => b.initResponse(filterCompactRules, require('@duckduckgo/autoconsent/rules/compact-rules.json'), { url: u, mainFrame: top, mode: 'accept' }));
  } else await context.addInitScript({ content: STUB });
  await context.route('**/*', async (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (u.hostname === 'www.portal-bench.pl') {
      if (u.pathname.endsWith('.png')) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: u.pathname === '/' ? PAGE : '<p>x</p>' });
    }
    const type = { document: 'sub_frame', script: 'script', image: 'image', stylesheet: 'stylesheet', media: 'media', xhr: 'xhr', fetch: 'xhr' }[r.resourceType()] || 'other';
    if (b) {
      const v = b.shield.request({ url: r.url(), type, sourceUrl: SITE }, SITE);
      if (v.cancel || v.redirect) {
        if (type === 'sub_frame' || type === 'image') page?.evaluate((x) => window.__myhromeBlocked?.([x]), r.url()).catch(() => {});
        return route.abort('blockedbyclient');
      }
    }
    if (type === 'image') return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><body style="margin:0;background:#333"><video width="560" height="315"></video></body>' });
  });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  let cdp = null;
  if (browserType === 'chromium') {
    cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.goto(SITE, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  await page.mouse.move(200, 400);
  if (cdp) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
  }
  await page.evaluate(() => {
    window.__bench.frames.length = 0;
    window.__bench.recording = true;
  });
  const started = Date.now();
  for (let c = 0; c < CYCLES; c++) {
    // fling: ~1.2 s of wheel input, then reading pause
    const t0 = await page.evaluate(() => performance.now());
    for (let i = 0; i < 40; i++) {
      await page.mouse.wheel(0, 140);
      await page.waitForTimeout(16);
    }
    await page.evaluate((t0) => window.__bench.flings.push([t0, performance.now() + 150]), t0);
    await page.waitForTimeout(900);
  }
  const elapsed = Date.now() - started;
  const { frames, flings, loaf } = await page.evaluate(() => {
    window.__bench.recording = false;
    return { frames: window.__bench.frames.slice(), flings: window.__bench.flings.slice(), loaf: window.__bench.loaf.slice() };
  });
  const inFling = (t) => flings.some(([a, b]) => t >= a && t <= b);
  const fl = [];
  for (let i = 1; i < frames.length; i++) if (inFling(frames[i])) fl.push(frames[i] - frames[i - 1]);
  const loaf50 = loaf.filter((e) => e.duration >= 50);
  let pipelineMs = null,
    busyMs = null,
    modules = null,
    top = null;
  if (cdp) {
    const { profile } = await cdp.send('Profiler.stop');
    const dt = new Map();
    profile.samples.forEach((id, i) => dt.set(id, (dt.get(id) || 0) + (profile.timeDeltas[i] || 0)));
    const fn = new Map(),
      mods = new Map();
    let total = 0;
    for (const n of profile.nodes) {
      if (n.callFrame.url !== 'myhrome-pipeline.js') continue;
      const us = dt.get(n.id) || 0;
      total += us;
      const mod = b.moduleAt(n.callFrame.lineNumber);
      mods.set(mod, (mods.get(mod) || 0) + us);
      const k = mod + ' ' + (n.callFrame.functionName || '(anonymous)') + ':' + n.callFrame.lineNumber;
      fn.set(k, (fn.get(k) || 0) + us);
    }
    pipelineMs = total / 1000;
    let busy = 0;
    for (const n of profile.nodes) if (!['(idle)', '(program)', '(garbage collector)'].includes(n.callFrame.functionName)) busy += dt.get(n.id) || 0;
    busyMs = busy / 1000;
    top = [...fn].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, Math.round(v / 100) / 10]);
    modules = Object.fromEntries([...mods].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v / 100) / 10]));
  }
  const state = await page.evaluate(() => {
    const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const slots = [...document.querySelectorAll('[id^="div-gpt-ad"],.advert-box')];
    const labels = [...document.querySelectorAll('span')].filter((s) => s.textContent === 'REKLAMA').map((s) => s.parentElement);
    return {
      chunks: document.querySelectorAll('article').length / 8,
      adsVisible: slots.filter(vis).length + labels.filter(vis).length,
      adsTotal: slots.length + labels.length,
      cookieBanner: !!document.getElementById('cmp') && vis(document.getElementById('cmp')),
      articlesHidden: [...document.querySelectorAll('article')].filter((a) => !vis(a)).length,
      css: window.__bench.css,
      cosmetics: window.__bench.cosmetics,
      media: window.__bench.media,
    };
  });
  await context.close();
  if (errors.length) console.log('ERRORS ' + browserType + ' ' + name + ': ' + JSON.stringify([...new Set(errors)].slice(0, 5)));
  const d = [];
  for (let i = 1; i < frames.length; i++) d.push(frames[i] - frames[i - 1]);
  d.sort((a, b) => a - b);
  const q = (p) => (d.length ? Math.round(d[Math.min(d.length - 1, Math.floor(p * d.length))] * 10) / 10 : null);
  return {
    browser: browserType,
    config: name,
    frames: d.length,
    fps: Math.round((d.length / elapsed) * 10000) / 10,
    p50: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    max: d.length ? Math.round(d[d.length - 1]) : null,
    over33: d.filter((x) => x > 33.4).length,
    over50: d.filter((x) => x > 50).length,
    flingFrames: fl.length,
    flingOver33: fl.filter((x) => x > 33.4).length,
    flingMax: fl.length ? Math.round(Math.max(...fl)) : null,
    loaf50: loaf50.length,
    loaf50Ours: loaf50.filter((e) => e.ours > e.duration / 2).length,
    loafOursMs: Math.round(loaf.reduce((a, e) => a + e.ours, 0)),
    loafWorst: loaf50.sort((a, b) => b.duration - a.duration).slice(0, 3).map((e) => ({ d: Math.round(e.duration), ours: Math.round(e.ours), fling: inFling(e.start), s: e.scripts.slice(0, 4) })),
    pipelineMs,
    busyMs,
    modules,
    top,
    ...state,
  };
}

(async () => {
  const bundles = [['none', null], ...trees.map(([n, root]) => [n, bundleFor(root)])];
  const results = [];
  for (const browserType of BROWSERS) {
    const browser = await playwright[browserType].launch();
    try {
      for (let r = 0; r < RUNS; r++)
        for (const [name, b] of bundles) {
          seed = 7;
          const res = await run(browserType, browser, name, b);
          res.run = r;
          results.push(res);
          console.log(JSON.stringify({ ...res, top: undefined, modules: undefined, loafWorst: undefined }));
        }
    } finally {
      await browser.close();
    }
  }
  const med = (a) => {
    const s = a.filter((x) => x != null).sort((x, y) => x - y);
    return s.length ? s[Math.floor(s.length / 2)] : null;
  };
  const summary = [];
  for (const browserType of BROWSERS)
    for (const [name] of bundles) {
      const rs = results.filter((x) => x.browser === browserType && x.config === name);
      const row = { browser: browserType, config: name };
      for (const k of ['fps', 'p50', 'p95', 'p99', 'max', 'over33', 'over50', 'flingFrames', 'flingOver33', 'flingMax', 'loaf50', 'loaf50Ours', 'loafOursMs', 'pipelineMs', 'busyMs', 'adsVisible', 'adsTotal', 'articlesHidden', 'css', 'cosmetics', 'media', 'chunks']) row[k] = med(rs.map((x) => x[k]));
      row.cookieBanner = rs.map((x) => x.cookieBanner);
      row.top = rs.find((x) => x.top)?.top;
      row.loafWorst = rs.flatMap((x) => x.loafWorst || []).sort((a, b) => b.d - a.d).slice(0, 4);
      const ms = rs.filter((x) => x.modules);
      if (ms.length) {
        row.modules = {};
        for (const k of new Set(ms.flatMap((x) => Object.keys(x.modules)))) row.modules[k] = med(ms.map((x) => x.modules[k] || 0));
      }
      summary.push(row);
    }
  console.log('\nSUMMARY');
  for (const r of summary) console.log(JSON.stringify({ ...r, top: undefined, modules: undefined, loafWorst: undefined }));
  for (const r of summary) if (r.top) console.log('TOP ' + r.browser + ' ' + r.config + ': ' + JSON.stringify(r.top));
  for (const r of summary) if (r.loafWorst?.length) console.log('LOAF ' + r.browser + ' ' + r.config + ': ' + JSON.stringify(r.loafWorst));
  for (const r of summary) if (r.modules) console.log('MODULES ' + r.browser + ' ' + r.config + ': ' + JSON.stringify(r.modules));
  fs.writeFileSync(process.env.BENCH_OUT || 'scroll-bench.json', JSON.stringify({ summary, results }, null, 1));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
