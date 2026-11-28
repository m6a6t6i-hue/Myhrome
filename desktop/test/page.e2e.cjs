'use strict';
// Real-browser check of the page pipeline (filters, collapse, cookies, overlays, pop-ups, video menu).
// Needs Playwright with Chromium: PLAYWRIGHT_MODULE=/path/to/playwright node --test test/page.e2e.cjs
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { execFileSync } = require('node:child_process');
let playwright;
try {
  playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
} catch {}
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { parse } = require('tldts-experimental');
const { filterCompactRules } = require('@duckduckgo/autoconsent');
const esbuild = require('esbuild');
const { createShield, scriptletBundle } = require('../../shared/shield-core.cjs');
const { pageGuardSource } = require('../../shared/main-world.cjs');
const { initResponse } = require('../../shared/consent.cjs');
const { ffmpegPath } = require('../src/media.cjs');

const bin = (k) => fs.readFileSync(path.join(__dirname, '../assets/engine-' + k + '.bin'));
const adsEngine = FiltersEngine.deserialize(bin('ads'));
const defaultShield = createShield({ Request, parse, ads: adsEngine, annoyances: FiltersEngine.deserialize(bin('annoyances')) });
const adsOnly = createShield({ Request, parse, ads: adsEngine, annoyances: null });
const rules = require('@duckduckgo/autoconsent/rules/compact-rules.json');
const bundle = esbuild.buildSync({ entryPoints: [path.join(__dirname, 'fixtures/page-entry.js')], bundle: true, write: false, format: 'iife', nodePaths: [path.join(__dirname, '../node_modules')] }).outputFiles[0].text;

const SITE = 'https://www.wiadomosci-test.pl/';
const pages = {};
pages['/'] = `<!doctype html><html><head><title>Wiadomości</title></head><body style="margin:0">
<header><h1>Portal</h1></header>
<div id="top" style="min-height:250px;background:#eee"><div class="frame-box"><iframe src="https://securepubads.g.doubleclick.net/gampad/ads?iu=/1/top" width="728" height="90"></iframe></div></div>
<div id="div-gpt-ad-1234-0" style="min-height:300px"></div>
<div id="labelled" style="padding:20px"><span>REKLAMA</span><div style="height:200px"></div></div>
<article id="news"><h2>Tytuł artykułu</h2><p>Treść artykułu o rynku reklamy w Polsce.</p></article>
<a id="link" href="https://inny-serwis-test.pl/" target="_blank">Link do innego serwisu</a>
<div id="filler" style="height:2000px"></div>
<script>
document.addEventListener('click', function (e) { if (e.target.id !== 'link') window.__popup = window.open('https://ads-popunder-test.com/x'); });
window.__onload = window.open('https://ads-popunder-test.com/onload');
</script></body></html>`;
pages['/cookies'] = `<!doctype html><html><head><title>Sklep</title><style>html.lock,html.lock body{overflow:hidden}</style></head><body>
<p>Sklep</p><div style="height:3000px"></div>
<div id="zgody-x91" style="position:fixed;left:0;right:0;bottom:0;background:#fff;padding:20px;z-index:9999">
 Ta strona korzysta z plików cookies. Przetwarzamy dane zgodnie z RODO wraz z naszymi partnerami.
 <button id="ust">Ustawienia</button> <button id="ok">Akceptuję</button></div>
<script>document.documentElement.classList.add('lock');document.getElementById('ok').onclick=function(){document.cookie='zgoda=1';document.getElementById('zgody-x91').remove();window.__accepted=true};</script>
</body></html>`;
pages['/onetrust'] = `<!doctype html><html><head><title>CMP</title></head><body><p>Strona</p>
<div id="onetrust-consent-sdk"><div id="onetrust-banner-sdk" class="otFlat" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99">
<div id="onetrust-policy-text">Używamy plików cookie.</div><div id="onetrust-button-group"><button id="onetrust-pc-btn-handler">Ustawienia</button>
<button id="onetrust-reject-all-handler">Odrzuć</button><button id="onetrust-accept-btn-handler">Akceptuję</button></div></div></div>
<script>window.OneTrust={IsAlertBoxClosed:function(){return !!window.__ot}};document.getElementById('onetrust-accept-btn-handler').onclick=function(){window.__ot='accept';document.getElementById('onetrust-banner-sdk').style.display='none'};document.getElementById('onetrust-reject-all-handler').onclick=function(){window.__ot='reject';document.getElementById('onetrust-banner-sdk').style.display='none'};</script>
</body></html>`;
pages['/nag'] = `<!doctype html><html><head><title>Blog</title></head><body style="overflow:hidden">
<p>Artykuł</p><div style="height:3000px"></div>
<div id="backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:1000"></div>
<div id="modal" style="position:fixed;inset:10% 10%;background:#fff;z-index:1001;padding:30px"><h3>Nie przegap nowości!</h3><p>Zapisz się do naszego newslettera i odbierz rabat.</p><input placeholder="e-mail"><button>Zapisz się</button></div>
</body></html>`;
pages['/video'] = `<!doctype html><html><body style="margin:0">
<div style="position:relative;width:640px;height:360px"><video id="v" src="/clip.mp4" width="640" height="360" muted></video>
<div id="overlay" style="position:absolute;inset:0;background:transparent"></div></div>
<video id="blob" width="320" height="180" muted></video>
<script>var ms=new MediaSource();document.getElementById('blob').src=URL.createObjectURL(ms);</script>
</body></html>`;

let clip;
function makeClip() {
  if (clip || !ffmpegPath()) return clip;
  const f = path.join(require('node:os').tmpdir(), 'myhrome-e2e-clip.mp4');
  execFileSync(ffmpegPath(), ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25', '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f]);
  return (clip = fs.readFileSync(f));
}

async function open(browser, url, extra = '', shield = defaultShield) {
  const context = await browser.newContext();
  const scripts = scriptletBundle(shield.scripts(url, url));
  await context.addInitScript({ content: pageGuardSource + '\n' + scripts + '\n' + extra + '\n' + bundle });
  await context.exposeFunction('__myh_status', (u) => shield.status(u));
  await context.exposeFunction('__myh_cosmetics', (u, m) => shield.cosmetics({ url: u, pageUrl: u, ...m }));
  await context.exposeFunction('__myh_consent', (u, top) => initResponse(filterCompactRules, rules, { url: u, mainFrame: top, mode: 'accept' }));
  const opened = [];
  context.on('page', (p) => opened.push(p));
  await context.route('**/*', async (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (u.hostname === new URL(SITE).hostname) {
      if (u.pathname === '/clip.mp4') return route.fulfill({ status: 200, contentType: 'video/mp4', body: makeClip() || Buffer.alloc(0) });
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: pages[u.pathname] || '' });
    }
    const type = { document: 'sub_frame', script: 'script', image: 'image', stylesheet: 'stylesheet', media: 'media', xhr: 'xhr', fetch: 'xhr' }[r.resourceType()] || 'other';
    const v = shield.request({ url: r.url(), type, sourceUrl: SITE }, SITE);
    if (v.cancel || v.redirect) {
      if (type === 'sub_frame' || type === 'image') page.evaluate((x) => window.__myhromeBlocked?.([x]), r.url()).catch(() => {});
      return route.abort('blockedbyclient');
    }
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<p>zewnętrzna</p>' });
  });
  const page = await context.newPage();
  await page.goto(url);
  return { page, context, opened };
}

test('page pipeline in Chromium', { skip: !playwright }, async (t) => {
  const browser = await playwright.chromium.launch();
  try {
    await t.test('ads: blocked iframe, GPT slot and labelled slot collapse, article stays, page guard refuses pop-ups', async () => {
      const { page, context, opened } = await open(browser, SITE);
      await page.waitForTimeout(1200);
      const box = (sel) => page.$eval(sel, (e) => e.getBoundingClientRect().height);
      assert.equal(await box('#top'), 0, 'top slot with blocked iframe collapsed');
      assert.equal(await box('#div-gpt-ad-1234-0'), 0, 'empty GPT slot collapsed');
      assert.equal(await box('#labelled'), 0, 'REKLAMA slot collapsed');
      assert.ok((await box('#news')) > 20, 'article visible');
      assert.equal(await page.evaluate(() => window.__onload), null, 'window.open without a click refused');
      await page.mouse.click(400, 900);
      assert.equal(await page.evaluate(() => window.__popup), null, 'pop-under on a click anywhere refused');
      assert.equal(await page.evaluate(() => Notification.permission), 'denied');
      const before = opened.length;
      await page.click('#link');
      await page.waitForTimeout(300);
      assert.equal(opened.length, before + 1, 'real link with target=_blank still opens');
      await context.close();
    });

    await t.test('cookies: unknown banner gets accepted in the background, scrolling comes back', async () => {
      const { page, context } = await open(browser, SITE + 'cookies');
      await page.waitForFunction(() => window.__accepted === true, null, { timeout: 6000 });
      await page.waitForTimeout(900);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'auto');
      await context.close();
    });

    await t.test('cookies: known consent platform (OneTrust) is accepted by the rule engine, banner gone with full filters', async () => {
      let { page, context } = await open(browser, SITE + 'onetrust', '', adsOnly);
      await page.waitForFunction(() => window.__ot, null, { timeout: 8000 });
      assert.equal(await page.evaluate(() => window.__ot), 'accept');
      await context.close();
      ({ page, context } = await open(browser, SITE + 'onetrust'));
      await page.waitForTimeout(2500);
      assert.equal(await page.evaluate(() => document.getElementById('onetrust-banner-sdk').getClientRects().length), 0);
      await context.close();
    });

    await t.test('overlays: newsletter modal and its backdrop disappear, page scrolls again', async () => {
      const { page, context } = await open(browser, SITE + 'nag');
      await page.waitForFunction(() => !document.getElementById('modal').getClientRects().length, null, { timeout: 6000 });
      assert.equal(await page.evaluate(() => document.getElementById('backdrop').getClientRects().length), 0);
      assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).overflowY), 'hidden');
      await context.close();
    });

    await t.test('video: right click through an overlay opens the classic menu; download, full screen, record', { skip: !ffmpegPath() }, async () => {
      const { page, context } = await open(browser, SITE + 'video');
      await page.waitForFunction(() => document.getElementById('v').readyState >= 1);
      const menuItems = () =>
        page.evaluate(() => {
          const host = [...document.querySelectorAll('div[popover]')].pop();
          return host ? [...host.shadowRoot.querySelectorAll('button')].map((b) => b.textContent.slice(1).trim()) : [];
        });
      const choose = (label) =>
        page.evaluate((l) => {
          const host = [...document.querySelectorAll('div[popover]')].pop();
          const b = [...host.shadowRoot.querySelectorAll('button')].find((x) => x.textContent.includes(l));
          const r = b.getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        }, label);
      await page.mouse.click(320, 180, { button: 'right' });
      const items = await menuItems();
      assert.deepEqual(items, ['Odtwórz na pełnym ekranie', 'Odtwórz', 'Pobierz wideo', 'Pobierz sam dźwięk (MP3)', 'Nagraj od tego miejsca', 'Nagraj od początku', 'Kopiuj adres wideo']);
      let [x, y] = await choose('Pobierz wideo');
      await page.mouse.click(x, y);
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(() => window.__saved.pop()), { url: SITE + 'clip.mp4', audio: false, only: false, page: SITE + 'video' });
      await page.mouse.click(320, 180, { button: 'right' });
      [x, y] = await choose('Nagraj od tego miejsca');
      await page.mouse.click(x, y);
      await page.waitForTimeout(150);
      assert.equal((await page.evaluate(() => window.__recorded)).length, 1);
      await page.mouse.click(320, 180, { button: 'right' });
      [x, y] = await choose('pełnym ekranie');
      await page.mouse.click(x, y);
      await page.waitForFunction(() => document.fullscreenElement?.id === 'v', null, { timeout: 3000 });
      await page.evaluate(() => document.exitFullscreen());
      // streaming player without a file: hand the page to the extractor (yt-dlp on Windows)
      const b = await page.$eval('#blob', (e) => {
        const r = e.getBoundingClientRect();
        return [r.left + 50, r.top + 50];
      });
      await page.mouse.click(b[0], b[1], { button: 'right' });
      [x, y] = await choose('Pobierz wideo');
      await page.mouse.click(x, y);
      await page.waitForTimeout(150);
      const saved = await page.evaluate(() => window.__saved.pop());
      assert.equal(saved.resolve, true);
      assert.equal(saved.page, SITE + 'video');
      await context.close();
    });
  } finally {
    await browser.close();
  }
});
