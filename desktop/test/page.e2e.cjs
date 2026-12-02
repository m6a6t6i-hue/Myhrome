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
pages['/slow-reveal']='<!doctype html><title>Slow resource</title><main><h1 id="ready">Ready to read</h1><p>Visible content without waiting for images.</p><img src="/slow-resource.png" width="1" height="1"></main>';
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

pages['/hijack'] = `<!doctype html><html><body style="margin:0">
<div id="player" style="position:relative;width:640px;height:360px;background:#000">
 <video id="hv" src="/clip.mp4" width="640" height="360" muted playsinline></video>
 <div id="inner" style="position:absolute;inset:0;background:transparent"></div>
 <a id="yt" href="https://www.youtube-test.com/watch" target="_blank" style="position:absolute;right:8px;bottom:8px;background:#c00;color:#fff;padding:4px 8px;font:14px sans-serif">Obejrzyj na YouTube</a>
</div>
<a id="cover" href="https://ads-popunder-test.com/cover" target="_blank" style="position:absolute;left:0;top:0;width:640px;height:360px;z-index:50"></a>
<div id="fixedlayer" style="position:fixed;left:0;top:400px;width:640px;height:360px;z-index:60;opacity:0"></div>
<div style="position:relative;width:640px;height:360px;margin-top:40px"><video id="hv2" src="/clip.mp4" width="640" height="360" muted playsinline></video></div>
<p><a id="plain" href="https://inny-serwis-test.pl/" target="_blank">Zwykły link</a></p>
<script>
window.__pops = 0; window.__layer = 0;
document.getElementById('inner').addEventListener('click', function () { var w = window.open('https://ads-popunder-test.com/inner'); if (w) window.__pops++; var a = document.createElement('a'); a.href = 'https://ads-popunder-test.com/synthetic'; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove(); });
document.getElementById('fixedlayer').addEventListener('click', function () { window.__layer++; var w = window.open('https://ads-popunder-test.com/layer'); if (w) window.__pops++; });
</script></body></html>`;

// wp.pl-like portal: random class names, labels around the creative, ad-server metadata, sponsored teaser
pages['/portal'] = `<!doctype html><html><head><style>.t9x::before{content:"REKLAMA";font-size:10px}body{margin:0;width:412px}</style></head><body><main>
<div id="panel-premium" style="position:sticky;top:0;z-index:5"><div class="z9w"><span data-dv-view="" style="display:block"><div class="j0o" style="position:fixed;left:0;top:0;width:0;height:0"><a href="https://www.wiadomosci-test.pl/c/p"><img src="/panel.png" style="position:fixed;left:0;top:0;width:412px;height:120px"></a></div></span><script data-advertiser-id="SKLEP" data-creative-id="1888932" data-custom3="panelPremiumMobile"></script></div></div>
<script>var __INIT_CONFIG__ = {"randvar":"QwErTyUiOp","randomClasses":{"250":"ftfQk","transparent":"YUMHO","screeningWallpaper":"uxvqx"},"productId":"5927206335214209","isMobile":true,"cookieDomain":".wiadomosci-test.pl"};</script>
<div class="wp-inner-content"><div id="isl" class="QwErTyUiOp ftfQk YUMHO" style="position:relative;height:300px"><div style="position:relative;height:300px"><a href="https://www.wiadomosci-test.pl/c/i" style="position:absolute;inset:0"><div style="position:fixed;left:0;top:60px;width:412px;height:300px;background:#c00 url(/bg.png)"></div></a></div></div></div>
<div class="tiles"><h2>Najnowsze</h2><a href="/a1">Pierwsza wiadomość</a></div>
<div class="wp-inner-content" style="margin:20px 0"><div id="ad1" class="Qx1 Rr2 Ty3 k9z" style="position:relative;height:280px">
 <img role="presentation" src="/logo.png" width="100" height="30" style="position:absolute;left:150px;top:120px">
 <div class="a7f" style="position:relative;height:250px;top:15px"><span data-dv-view="" style="display:block"><a href="https://www.wiadomosci-test.pl/c/eyJ4"><img src="/creative.png" width="375" height="250"></a></span>
  <script data-advertiser-id="SKLEP S.A." data-creative-id="1895780"></script>
  <div class="m2q" style="position:absolute;inset:0;pointer-events:none"><span class="u1" style="position:absolute;top:-15px"><span class="u2">REKLAMA</span></span><span class="u3" style="position:absolute;bottom:-15px"><span class="u4">KONIEC REKLAMY</span></span></div>
 </div></div></div>
<div class="w-full"><div class="teaser-native-21 wp-native-inline-teaser" id="native"><a class="t9x" href="https://sponsor-test.pl/oferta"><img src="/thumb.png" width="120" height="80"><span>Najlepsza oferta tygodnia</span></a></div></div>
<article id="news"><h2>Artykuł dnia</h2><img src="/news.png" width="375" height="200"><p>Treść artykułu o rynku reklamy w Polsce.</p></article>
<div id="late-wrap" class="wp-inner-content" style="margin:20px 0"></div>
<div class="wp-inner-content"><a id="promo" class="wp-teaser-tile" href="/promo-1"><img src="/promo.png" width="375" height="210"><h3 class="wp-title">Cenowe szaleństwo na elektronikę</h3><span class="lbl">MAT. PROMOCYJNY</span></a></div>
<div class="wp-teasers-grid"><div><a id="sponsored" class="wp-tile-small" href="/s-1"><img src="/s.png" width="120" height="80"><div class="wp-tile-small-text"><span>Mat. Sponsorowany</span>Kredyt bez tajemnic</div></a></div><div><a id="regular" class="wp-tile-small" href="/n-1"><img src="/n.png" width="120" height="80"><div class="wp-tile-small-text"><span>Wiadomości</span>Zwykła wiadomość</div></a></div></div>
<style>.bk::before{content:"\\2060REKLAMA\\2060";display:block;font-size:10px}</style><div class="bookmaker-ranking-widget bk" id="bk"><a href="https://bukmacher-test.pl/1">Bukmacher 1</a><a href="https://bukmacher-test.pl/2">Bukmacher 2</a><a href="https://bukmacher-test.pl/3">Bukmacher 3</a><a href="https://bukmacher-test.pl/4">Bukmacher 4</a><a href="https://bukmacher-test.pl/5">Bukmacher 5</a></div>
<div class="list"><article class="tile" id="gz-ad"><a href="https://geely-test.pl/"><div class="tile__img"><img src="/g.png" width="140" height="90"></div><div class="tile__content"><h2 class="tile__title">Nowy SUV w salonach</h2><div class="tile__extra-info"><span class="tile__signature">REKLAMA GEELY</span></div></div></a></article>
<article class="tile" id="gz-news"><a href="/n-2"><div class="tile__img"><img src="/n2.png" width="140" height="90"></div><div class="tile__content"><h2 class="tile__title">Wiadomość z kraju</h2><div class="tile__extra-info"><span class="tile__signature">Wiadomości</span></div></div></a></article></div>
<footer><a id="foot" href="/biuro-ogloszen">Reklama</a></footer>
</main>
<script>
setTimeout(function () {
  var w = document.getElementById('late-wrap');
  w.innerHTML = '<div id="ad2" class="Zz9 Yy8" style="position:relative;height:280px"><div class="q1" style="position:relative;height:250px;top:15px"><div class="m3" style="position:absolute;inset:0"><span><span>REKLAMA</span></span><span style="position:absolute;bottom:-15px"><span>KONIEC REKLAMY</span></span></div></div></div>';
  setTimeout(function () { document.querySelector('#ad2 .q1').insertAdjacentHTML('afterbegin', '<a href="https://www.wiadomosci-test.pl/c/zz"><img src="/creative2.png" width="375" height="250"></a>'); }, 900);
}, 500);
</script></body></html>`;

pages['/plansza'] = `<!doctype html><html><body style="margin:0;background:#111;color:#fff;font:14px sans-serif">
<header style="display:flex;justify-content:space-between;align-items:center;padding:12px"><b>WP</b><span>REKLAMA: Przekierowanie za <span id="n">12</span> sekund</span><a id="skip" href="/artykul" style="border:1px solid #fff;padding:8px 14px;color:#fff">Przejdź teraz <svg width="10" height="10"></svg></a></header>
<a href="https://sklep-test.pl/"><img src="/creative.png" width="360" height="600"></a>
<script>var n=12;setInterval(function(){document.getElementById('n').textContent=--n},1000);</script></body></html>`;
pages['/artykul'] = '<!doctype html><html><body><h1 id="ok">Artykuł</h1><p>Treść.</p></body></html>';

pages['/czytaj'] = `<!doctype html><html><head><title>Długi artykuł</title></head><body><nav><a href="/">Start</a> <a href="/a">Sport</a></nav><div class="ad">REKLAMA</div>
<article><h1>Jak działa przeglądarka bez reklam</h1><p class="by">Jan Kowalski</p>${'<p>Przeglądarka pobiera stronę, a filtry wycinają z niej elementy reklamowe zanim pojawią się na ekranie. Dzięki temu tekst czyta się spokojnie, bez skaczących bloków i wyskakujących okien, a strona ładuje się szybciej i zużywa mniej danych.</p>'.repeat(8)}</article><footer>Stopka</footer></body></html>`;
pages['/login'] = `<!doctype html><html><body><form id="f" action="/login" onsubmit="event.preventDefault()"><input id="u" type="email" name="email"><input id="p" type="password" name="pass"><button id="go">Zaloguj</button></form>
<form id="f2" onsubmit="event.preventDefault()"><input id="u2" type="text"><input id="p2" type="password"><button id="go2">Zaloguj</button></form></body></html>`;

pages['/obraz'] = `<!doctype html><html><body style="margin:0">
<div style="position:relative;width:400px;height:300px"><img id="pic" src="/pic.png" width="400" height="300"><div id="shield" style="position:absolute;inset:0"></div></div>
<a href="https://sklep-test.pl/p"><div id="bg" style="width:300px;height:200px;background:url(/bg2.png) center/cover"></div></a>
<script>document.addEventListener('contextmenu',function(e){e.preventDefault()});</script></body></html>`;

let clip;
function makeClip() {
  if (clip || !ffmpegPath()) return clip;
  const f = path.join(require('node:os').tmpdir(), 'myhrome-e2e-clip.mp4');
  execFileSync(ffmpegPath(), ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25', '-t', '30', '-g', '25', '-preset', 'ultrafast', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f]);
  return (clip = fs.readFileSync(f));
}

async function open(browser, url, extra = '', shield = defaultShield, beforeGuard = '') {
  const context = await browser.newContext({ locale: process.env.E2E_LOCALE || 'pl-PL' });
  const scripts = scriptletBundle(shield.scripts(url, url));
  await context.addInitScript({ content: beforeGuard + ';\n' + pageGuardSource + '\n' + scripts + '\n' + extra + '\n' + bundle });
  await context.exposeFunction('__myh_status', (u) => shield.status(u));
  await context.exposeFunction('__myh_cosmetics', (u, m) => shield.cosmetics({ url: u, pageUrl: u, ...m }));
  await context.exposeFunction('__myh_consent', (u, top) => initResponse(filterCompactRules, rules, { url: u, mainFrame: top, mode: 'accept' }));
  const opened = [];
  context.on('page', (p) => opened.push(p));
  await context.route('**/*', async (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (u.hostname === new URL(SITE).hostname) {
      if (u.pathname==='/slow-resource.png') await new Promise(resolve=>setTimeout(resolve,3000));
      if (u.pathname.endsWith('.png')) return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64') });
      if (u.pathname === '/clip.mp4') {
        // byte ranges, so the video is seekable like on a real server
        const body = makeClip() || Buffer.alloc(0);
        const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] || '');
        if (!m) return route.fulfill({ status: 200, contentType: 'video/mp4', headers: { 'Accept-Ranges': 'bytes' }, body });
        const start = Number(m[1]),
          end = m[2] ? Math.min(Number(m[2]), body.length - 1) : body.length - 1;
        return route.fulfill({ status: 206, contentType: 'video/mp4', headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${body.length}` }, body: body.subarray(start, end + 1) });
      }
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
  await page.goto(url,{waitUntil:open.waitUntil||'load'});
  // like a person, interact once the loading veil is gone (tests of the veil itself pass keepVeil)
  if (!open.keepVeil) await page.waitForFunction(() => !document.querySelector('myhrome-veil'), null, { timeout: 7000 }).catch(() => {});
  return { page, context, opened };
}

test('page pipeline in ' + (process.env.E2E_BROWSER || 'chromium'), { skip: !playwright }, async (t) => {
  const browser = await playwright[process.env.E2E_BROWSER || 'chromium'].launch();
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
      await page.mouse.click(400, 650);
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

    await t.test('portal ads with random classes: labelled creatives and sponsored teasers go with their box, news stays', async () => {
      const { page, context } = await open(browser, SITE + 'portal');
      await page.waitForTimeout(4500);
      const h = (sel) => page.$eval(sel, (e) => e.getBoundingClientRect().height);
      assert.equal(await h('#ad1'), 0, 'creative with REKLAMA / KONIEC REKLAMY labels removed with its box');
      assert.equal(await h('#native'), 0, 'sponsored teaser removed');
      assert.equal(await h('#ad2'), 0, 'late creative removed after its labels appeared first');
      assert.ok((await h('#news')) > 150, 'article stays');
      assert.ok((await h('.tiles')) > 20, 'news tiles stay');
      assert.ok((await h('#foot')) > 5, 'footer link "Reklama" stays');
      assert.equal(await page.$eval('#panel-premium', (e) => getComputedStyle(e).display), 'none', 'sticky top panel creative removed');
      await page.evaluate(() => {
        const p = document.getElementById('panel-premium');
        p.style.cssText = 'position:sticky;top:0;display:block';
        p.removeAttribute('data-myhrome-hidden');
      });
      await page.waitForTimeout(300);
      assert.equal(await page.$eval('#panel-premium', (e) => getComputedStyle(e).display), 'none', 'stays removed when the page rewrites its style');
      assert.equal(await page.$eval('#isl', (e) => getComputedStyle(e).display), 'none', 'interscroller slot (WP randvar class, fixed background, no labels) removed');
      assert.equal(await h('#promo'), 0, '"MAT. PROMOCYJNY" tile removed');
      assert.equal(await h('#gz-ad'), 0, '"REKLAMA GEELY" tile (article) removed');
      assert.ok((await h('#gz-news')) > 80, 'news tile (article) next to it stays');
      assert.equal(await h('#bk'), 0, 'block labelled by the site itself (::before REKLAMA with invisible joiners) removed');
      assert.equal(await h('#sponsored'), 0, '"Mat. Sponsorowany" tile removed');
      assert.ok((await h('#regular img')) > 50, 'regular tile next to it stays');
      await context.close();
    });

    await t.test('loading veil: page blurred under the favicon spinner while ads go, then sharp and clickable', async () => {
      open.keepVeil = true;
      const { page, context } = await open(browser, SITE + 'portal');
      open.keepVeil = false;
      const early = await page.evaluate(() => ({
        veil: document.documentElement.getAttribute('data-myhrome-veil'),
        host: !!document.querySelector('myhrome-veil'),
        blur: document.body ? getComputedStyle(document.body).filter : '',
        transition:document.body?getComputedStyle(document.body).transitionDuration:'',
      }));
      // Fast pages may already have revealed by the time navigation resolves.
      if(early.veil==='in'){assert.ok(early.host);assert.match(early.blur,/blur/);assert.equal(early.transition,'0s','no sharp-to-blurred flash');}
      await page.waitForFunction(() => !document.documentElement.hasAttribute('data-myhrome-veil') && !document.querySelector('myhrome-veil'), null, { timeout: 6000 });
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).filter), 'none', 'no filter left behind');
      assert.equal(await page.$eval('#ad1', (e) => e.getBoundingClientRect().height), 0, 'ads were gone by the reveal');
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
      await page.waitForTimeout(350);
      assert.equal(await page.evaluate(()=>getComputedStyle(document.body).filter),'none','returning to ready page never starts another blur');
      await context.close();
    });

    await t.test('first content reveals before a slow image finishes loading',async()=>{
      open.keepVeil=true;open.waitUntil='domcontentloaded';
      let page,context;
      try{
        ({page,context}=await open(browser,SITE+'slow-reveal'));
        await page.waitForFunction(()=>!document.querySelector('myhrome-veil'),null,{timeout:1500});
        const info=await page.evaluate(()=>({state:document.readyState,filter:getComputedStyle(document.body).filter,visible:document.querySelector('#ready').getClientRects().length}));
        assert.notEqual(info.state,'complete','reveal must not wait for all resources');
        assert.equal(info.filter,'none');assert.ok(info.visible);
        await page.waitForLoadState('load');
      }finally{open.keepVeil=false;open.waitUntil=null;await context?.close();}
    });
    await t.test('ad interstitial with a countdown is skipped at once', async () => {
      const { page, context } = await open(browser, SITE + 'plansza');
      await page.waitForURL(SITE + 'artykul', { timeout: 4000 });
      assert.ok(await page.$('#ok'));
      await context.close();
    });

    await t.test('reader view shows the article alone and closes again', async () => {
      const { page, context } = await open(browser, SITE + 'czytaj');
      assert.equal(await page.evaluate(() => window.__reader.toggle()), '');
      assert.ok(await page.$('myhrome-reader'));
      assert.equal(await page.evaluate(() => window.__reader.toggle()), '');
      assert.equal(await page.$('myhrome-reader'), null);
      await context.close();
    });

    await t.test('saved login fills the form; a typed login is offered for saving', async () => {
      const { page, context } = await open(browser, SITE + 'login');
      await page.waitForFunction(() => document.getElementById('p').value === 'tajne123', null, { timeout: 4000 });
      assert.equal(await page.$eval('#u', (e) => e.value), 'jan@example.pl');
      await page.fill('#u2', 'ola');
      await page.fill('#p2', 'nowe-haslo');
      await page.click('#go2');
      const saved = await page.evaluate(() => window.__savedLogins);
      assert.deepEqual(saved.at(-1), { username: 'ola', password: 'nowe-haslo' });
      await context.close();
    });

    await t.test('pictures: our menu opens over a covering layer and a blocked right click, also for CSS backgrounds in links', async () => {
      const { page, context } = await open(browser, SITE + 'obraz');
      const items = () =>
        page.evaluate(() => {
          const host = [...document.querySelectorAll('div[popover]')].pop();
          return host ? [...host.shadowRoot.querySelectorAll('button')].map((b) => b.lastChild.textContent.trim()) : [];
        });
      await page.mouse.click(200, 150, { button: 'right' });
      const a = await items();
      assert.ok(a.includes('Zapisz obraz') && a.includes('Kopiuj adres obrazu'), 'image menu over a transparent layer: ' + a.join(' | '));
      await page.mouse.click(5, 5);
      await page.mouse.click(150, 400, { button: 'right' });
      const b = await items();
      assert.ok(b.includes('Zapisz obraz') && b.includes('Kopiuj adres linku'), 'background image inside a link: ' + b.join(' | '));
      await context.close();
    });

    await t.test('video taps never open another page; the video plays; real links keep working', { skip: !ffmpegPath() }, async () => {
      const { page, context, opened } = await open(browser, SITE + 'hijack');
      await page.waitForFunction(() => document.getElementById('hv').readyState >= 1 && document.getElementById('hv2').readyState >= 1);
      await page.waitForTimeout(1800);
      // the off-site link covering the first video and the invisible fixed layer on the second stop catching taps
      assert.equal(await page.$eval('#cover', (e) => getComputedStyle(e).pointerEvents), 'none', 'covering link neutralized');
      assert.equal(await page.$eval('#fixedlayer', (e) => getComputedStyle(e).pointerEvents), 'none', 'invisible layer neutralized');
      // the player's own transparent layer stays (players use it for their controls)
      assert.notEqual(await page.$eval('#inner', (e) => getComputedStyle(e).pointerEvents), 'none');
      const before = opened.length;
      await page.mouse.click(200, 150);
      await page.waitForTimeout(900);
      assert.equal(await page.evaluate(() => window.__pops), 0, 'window.open from the player layer refused');
      assert.equal(opened.length, before, 'no page opened from a tap on the video');
      assert.equal(await page.evaluate(() => document.getElementById('hv').paused), false, 'the video plays instead');
      await page.mouse.click(200, 560);
      await page.waitForTimeout(500);
      assert.equal(opened.length, before, 'second video: nothing opened');
      assert.equal(await page.evaluate(() => window.__layer), 0, 'invisible layer never got the tap');
      // a visible link of the player and an ordinary link still open
      await page.waitForTimeout(1700);
      await page.click('#yt');
      await page.waitForTimeout(400);
      assert.equal(opened.length, before + 1, 'visible "watch on" link opens');
      await page.click('#plain');
      await page.waitForTimeout(400);
      assert.equal(opened.length, before + 2, 'ordinary link opens');
      await context.close();
    });

    await t.test('ordinary inline playback and denied fullscreen do not leave a floating player', { skip: !ffmpegPath() }, async () => {
      const {page,context}=await open(browser,SITE+'video');
      await page.waitForFunction(()=>document.getElementById('v').readyState>=1);
      const inline=()=>page.evaluate(()=>{const v=document.getElementById('v');return !document.fullscreenElement&&!document.pictureInPictureElement&&!document.querySelector('myhrome-fs,myhrome-controls')&&v.parentElement.style.width==='640px'&&getComputedStyle(v).position!=='fixed';});
      await page.evaluate(()=>document.getElementById('v').play());
      await page.waitForTimeout(500);
      assert.equal(await inline(),true,'playing remains embedded');
      const pip=await page.evaluate(async()=>{const v=document.getElementById('v');if(!v.requestPictureInPicture)return 'unsupported';try{await v.requestPictureInPicture();return 'entered';}catch(e){return e.name;}});
      assert.ok(pip==='unsupported'||pip==='NotAllowedError','page cannot enter disabled PiP');
      // Playwright evaluate can itself grant transient user activation. Do not treat
      // an actual successful fullscreen as a rejected request.
      await page.evaluate(()=>window.scrollTo(0,200));
      assert.equal(await inline(),true,'scroll remains embedded');
      await context.close();
      for(const mode of ['reject','throw']){
        const pre='Element.prototype.requestFullscreen=function(){window.__fsAttempts=(window.__fsAttempts||0)+1;'+
          (mode==='reject'?'return Promise.reject(new Error("fixture denied"));':'throw new Error("fixture denied");')+'};';
        const {page:p,context:c}=await open(browser,SITE+'video','',defaultShield,pre);
        try{
          await p.waitForFunction(()=>document.getElementById('v').readyState>=1);
          await p.evaluate(()=>{const v=document.getElementById('v');v.setAttribute('style','object-fit:cover;opacity:0.9');window.__originalParent=v.parentNode;window.__originalNext=v.nextSibling;const b=document.createElement('button');b.id='rejectfs';b.textContent='Fullscreen';b.onclick=async()=>{try{await v.requestFullscreen();window.__fsResult='unexpected success';}catch(e){window.__fsResult=e.message;}};document.body.prepend(b);});
          await p.click('#rejectfs');
          await p.waitForFunction(()=>window.__fsResult!==undefined);
          assert.equal(await p.evaluate(()=>window.__fsAttempts),1,'engine actually received the request');
          assert.equal(await p.evaluate(()=>window.__fsResult),'fixture denied');
          await p.waitForFunction(()=>!document.querySelector('myhrome-fs,myhrome-controls'));
          assert.equal(await p.evaluate(()=>{const v=document.getElementById('v');return v.parentNode===window.__originalParent&&v.nextSibling===window.__originalNext&&v.getAttribute('style')==='object-fit:cover;opacity:0.9'&&!document.fullscreenElement;}),true,'original DOM restored after '+mode);
          // Exercise the trusted Myhrome context menu, not just page-world API.
          await p.mouse.click(300,180,{button:'right'});
          const xy=await p.evaluate(()=>{const h=[...document.querySelectorAll('div[popover]')].pop();const b=[...h.shadowRoot.querySelectorAll('button')].find(x=>x.textContent.includes('pełnym ekranie'));const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];});
          await p.mouse.click(...xy);
          await p.waitForFunction(()=>window.__fsAttempts===2&&!document.querySelector('myhrome-fs,myhrome-controls'));
          assert.equal(await p.evaluate(()=>document.getElementById('v').parentNode===window.__originalParent),true,'menu rollback after '+mode);
        }finally{await c.close();}
      }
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
      await page.waitForFunction(() => document.fullscreenElement?.id === 'v' || document.fullscreenElement?.querySelector('#v'), null, { timeout: 3000 });
      await page.evaluate(() => document.exitFullscreen());
      await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 3000 });
      await page.waitForTimeout(400);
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

    await t.test('mobile fullscreen fits a nested site video immediately, without rotation, and restores inline layout', { skip: !ffmpegPath() }, async () => {
      const {page,context}=await open(browser,SITE+'video','window.__fitFullscreenVideo=true;');
      try{
        await page.setViewportSize({width:390,height:780});
        await page.waitForFunction(()=>document.getElementById('v').readyState>=1);
        await page.evaluate(()=>{
          const v=document.getElementById('v'),fs=v.parentElement;
          fs.id='site-fullscreen';fs.style.cssText='position:relative;width:320px;height:180px';
          const nested=document.createElement('div');nested.id='site-inner';nested.style.cssText='position:relative;width:280px;height:140px;transform:translate(20px,12px);overflow:hidden';
          v.before(nested);nested.append(v);
          v.style.cssText='position:absolute;width:260px!important;height:130px!important;top:5px;left:8px;object-fit:cover';
          window.__originalStyles=[nested.getAttribute('style'),v.getAttribute('style')];
          const button=document.createElement('button');button.id='site-fs';button.textContent='Fullscreen';button.onclick=()=>fs.requestFullscreen();document.body.prepend(button);
        });
        await page.click('#site-fs');
        await page.waitForFunction(()=>{const fs=document.fullscreenElement,v=document.getElementById('v');if(!fs||fs.id!=='site-fullscreen'||!document.querySelector('myhrome-controls'))return false;const a=fs.getBoundingClientRect(),b=v.getBoundingClientRect();return Math.abs(a.width-b.width)<2&&Math.abs(a.height-b.height)<2&&Math.abs(a.x-b.x)<2&&Math.abs(a.y-b.y)<2&&getComputedStyle(v).objectFit==='contain';});
        // Original and Myhrome controls are exclusive, with site chrome restored in place.
        await page.evaluate(()=>{const fs=document.fullscreenElement,b=document.createElement('div');b.className='ytp-chrome-bottom';b.id='site-bar';b.style.cssText='position:absolute;bottom:0;left:0;width:100%;height:30px;opacity:.7';fs.append(b);});
        await page.waitForFunction(()=>getComputedStyle(document.getElementById('site-bar')).opacity==='0');
        const switcher=page.locator('myhrome-controls').locator('button.mode-switch');await page.mouse.move(8,8);await switcher.click();
        await page.waitForFunction(()=>{const c=document.querySelector('myhrome-controls');return c.hasAttribute('data-myhrome-original')&&c.shadowRoot.querySelector('.root').hidden&&c.style.pointerEvents==='none'&&getComputedStyle(document.getElementById('site-bar')).opacity==='0.7';});
        await switcher.click();await page.waitForFunction(()=>!document.querySelector('myhrome-controls').hasAttribute('data-myhrome-original')&&getComputedStyle(document.getElementById('site-bar')).opacity==='0');
        // Rotation changes the video only, not the controls or the device orientation.
        const rotate=page.locator('myhrome-controls').locator('button.rotate');
        const geometry=()=>page.evaluate(()=>{const fs=document.fullscreenElement,v=document.getElementById('v'),c=document.querySelector('myhrome-controls').shadowRoot;const a=fs.getBoundingClientRect(),b=v.getBoundingClientRect(),bar=c.querySelector('.row').getBoundingClientRect(),exit=c.querySelector('.row button:last-child').getBoundingClientRect();return {w:a.width,h:a.height,bw:b.width,bh:b.height,x:b.x-a.x,y:b.y-a.y,transform:v.style.transform,fit:getComputedStyle(v).objectFit,controlsFit:exit.right<=bar.right+1};});
        const initial=await geometry();
        for(const deg of [90,180,270,0]){
          await rotate.click();
          const g=await geometry();
          assert.equal(g.transform,deg?'translate(-50%, -50%) rotate('+deg+'deg)':'none');
          assert.ok(Math.abs(g.w-g.bw)<2&&Math.abs(g.h-g.bh)<2&&Math.abs(g.x)<2&&Math.abs(g.y)<2,'rotated box fits viewport');
          assert.equal(g.fit,'contain');assert.equal(g.controlsFit,true);assert.equal(g.w,initial.w);assert.equal(g.h,initial.h);
        }
        // Leave fullscreen while rotated; site styles still restore.
        await rotate.click();
        // Site scripts can still update old player dimensions after entering fullscreen.
        await page.evaluate(()=>document.getElementById('v').style.setProperty('width','200px','important'));
        await page.waitForFunction(()=>Math.abs(document.getElementById('v').getBoundingClientRect().width-document.fullscreenElement.getBoundingClientRect().width)<2);
        await page.evaluate(()=>document.exitFullscreen());
        await page.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('myhrome-controls'));
        assert.equal(await page.evaluate(()=>{const v=document.getElementById('v'),n=document.getElementById('site-inner');return v.parentNode===n&&n.style.width==='280px'&&n.style.transform==='translate(20px, 12px)'&&v.style.width==='200px'&&v.style.height==='130px'&&v.style.objectFit==='cover'&&v.style.left==='8px';}),true,'inline geometry and site update restored');
      }finally{await context.close();}
    });
    await t.test('fullscreen video gets our controls: speed, seek bar, keys, exit', { skip: !ffmpegPath() }, async () => {
      const { page, context } = await open(browser, SITE + 'video');
      await page.waitForFunction(() => document.getElementById('v').readyState >= 1 && document.getElementById('v').duration > 20);
      await page.mouse.click(320, 180, { button: 'right' });
      const at = (sel, text) =>
        page.evaluate(
          ([s, tx]) => {
            const host = s.startsWith('.') || s.startsWith('button[') ? document.querySelector('myhrome-controls') : [...document.querySelectorAll('div[popover]')].pop();
            const b = [...host.shadowRoot.querySelectorAll(s)].find((x) => !tx || x.textContent.includes(tx));
            const r = b.getBoundingClientRect();
            return [r.left + r.width / 2, r.top + r.height / 2, r.width];
          },
          [sel, text],
        );
      let [x, y] = await at('button', 'pełnym ekranie');
      await page.mouse.click(x, y);
      // the bare video: controls above it in the top layer, or the video moved into our frame (Chromium)
      const state = () =>
        page.evaluate(() => {
          const fs = document.fullscreenElement,
            c = document.querySelector('myhrome-controls'),
            hit = document.elementFromPoint(innerWidth / 2, innerHeight - 12);
          return JSON.stringify({ fs: fs && fs.tagName + '#' + fs.id, controls: !!c, popover: c?.matches(':popover-open'), parent: c?.parentNode?.tagName, hit: hit && hit.tagName + '#' + hit.id, frame: !!document.querySelector('myhrome-fs'), vControls: document.getElementById('v').controls });
        });
      const ready = () =>
        page
          .waitForFunction(
            () => {
              const fs = document.fullscreenElement;
              const c = document.querySelector('myhrome-controls');
              return c && fs?.tagName === 'MYHROME-FS' && fs.querySelector('#v') && fs.contains(c) && document.elementFromPoint(innerWidth / 2, innerHeight - 12) === c;
            },
            null,
            { timeout: 3000 },
          )
          .catch(async (e) => {
            throw Error(e.message + ' ' + (await state()));
          });
      await ready();
      // speed
      [x, y] = await at('.speed');
      await page.mouse.click(x, y);
      await page.waitForTimeout(250);
      [x, y] = await at('.speeds button', '1.5');
      await page.mouse.click(x, y);
      assert.equal(await page.evaluate(() => document.getElementById('v').playbackRate), 1.5);
      [x,y]=await at('.rotate');await page.mouse.click(x,y);
      assert.equal(await page.evaluate(()=>document.getElementById('v').style.transform),'translate(-50%, -50%) rotate(90deg)');
      assert.equal(await page.evaluate(()=>document.getElementById('v').playbackRate),1.5);
      for(let i=0;i<3;i++)await page.mouse.click(x,y);
      assert.equal(await page.evaluate(()=>document.getElementById('v').style.transform),'none');
      // Advanced playback and image controls, including reset and independent loop.
      const panel=page.locator('myhrome-controls');
      await panel.locator('.adjust').click();
      const noHorizontalOverflow=async()=>{const measure=await panel.locator('.tool-scroll').evaluate(e=>({scroll:e.scrollWidth,client:e.clientWidth,overflow:getComputedStyle(e).overflowX,children:[...e.querySelectorAll('button,input,output')].filter(n=>n.getClientRects().length).every(n=>{const a=n.getBoundingClientRect(),b=e.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.left+e.clientWidth+1;})}));assert.ok(measure.scroll<=measure.client+1&&measure.overflow==='hidden'&&measure.children,JSON.stringify(measure));};
      await noHorizontalOverflow();
      const toolStyle=await panel.locator('.tools').evaluate(e=>({bg:getComputedStyle(e).backgroundColor,color:getComputedStyle(e).color,active:getComputedStyle(e.querySelector('.loop-tab')).color}));
      assert.match(toolStyle.bg,/^rgba\(15, 17, 20, 0\.82\)$/);assert.equal(toolStyle.color,'rgb(255, 255, 255)');assert.equal(toolStyle.active,'rgb(157, 193, 212)');
      assert.equal(await panel.locator('.clip-download').isDisabled(),true);
      assert.equal(await panel.locator('.full-download').isEnabled(),true);
      assert.equal(await panel.locator('.full-download svg').count(),1);
      assert.equal(await panel.locator('.clip-download svg').count(),1);
      const fullBefore=await page.evaluate(()=>window.__saved.length);
      await panel.locator('.full-download').click();
      await page.waitForFunction(n=>window.__saved.length===n+1,fullBefore);
      const full=await page.evaluate(()=>window.__saved.at(-1));assert.ok(full.url&&!full.only&&!full.audio&&!('startMs' in full)&&!('endMs' in full));
      assert.equal(await page.evaluate(()=>window.__savedClips.length),0);
      await panel.locator('.loop-all').click();
      assert.equal(await page.evaluate(()=>document.getElementById('v').loop),true);
      await panel.locator('.loop-off').click();
      await page.evaluate(()=>document.getElementById('v').currentTime=4);
      await panel.locator('.mark-a').click();
      await page.evaluate(()=>document.getElementById('v').currentTime=7);
      await panel.locator('.mark-b').click();
      assert.equal(await panel.locator('.segment').isVisible(),true);
      await panel.locator('.clip-download').click();
      const clip=await page.evaluate(()=>window.__savedClips[0]);assert.ok(clip&&Math.abs(clip.a-4)<.25&&Math.abs(clip.b-7)<.25&&clip.src);
      await panel.locator('.full-download').click();await page.waitForFunction(n=>window.__saved.length===n+2,fullBefore);
      assert.equal(await page.evaluate(()=>window.__savedClips.length),1);assert.equal(await panel.locator('.segment').isVisible(),true);
      await page.evaluate(async()=>{const v=document.getElementById('v');v.currentTime=8;await v.play();});
      await page.waitForFunction(()=>{const v=document.getElementById('v');return v.currentTime>=4&&v.currentTime<7;});
      await panel.locator('.loop-off').click();await page.evaluate(()=>document.getElementById('v').pause());
      await panel.locator('.picture-tab').click();
      await noHorizontalOverflow();
      await panel.locator('.flip').click();
      assert.match(await page.evaluate(()=>document.getElementById('v').style.transform),/scaleX\(-1\)/);
      await panel.locator('[data-color="contrast"]').evaluate(e=>{e.value=150;e.dispatchEvent(new Event('input',{bubbles:true}));});
      await panel.locator('[data-color="hue"]').evaluate(e=>{e.value=45;e.dispatchEvent(new Event('input',{bubbles:true}));});
      assert.match(await page.evaluate(()=>document.getElementById('v').style.filter),/contrast\(1.5\).*hue-rotate\(45deg\)/);
      await panel.locator('.reset').click();
      assert.equal(await page.evaluate(()=>document.getElementById('v').style.filter),'');
      assert.doesNotMatch(await page.evaluate(()=>document.getElementById('v').style.transform),/scaleX/);
      // Fullscreen OS windows cannot be resized through Playwright on all engines.
      // Emulate constrained overlay bounds in the active fullscreen document instead.
      for(const size of [{width:360,height:740},{width:780,height:340},{width:640,height:300}]){
        await page.evaluate(({width,height})=>{const r=document.querySelector('myhrome-controls').shadowRoot.querySelector('.root');r.style.right='auto';r.style.bottom='auto';r.style.width=Math.min(width,innerWidth)+'px';r.style.height=Math.min(height,innerHeight)+'px';},size);
        await page.waitForFunction(()=>{const s=document.querySelector('myhrome-controls')?.shadowRoot;if(!s)return false;const a=s.querySelector('.tools').getBoundingClientRect(),b=s.querySelector('.bar').getBoundingClientRect(),r=s.querySelector('.root').getBoundingClientRect();return a.height>0&&a.bottom<=b.top-4&&a.top>=r.top&&a.right<=r.right+1&&a.left>=r.left;});
        await panel.locator('.loop-tab').click();
        assert.equal(await panel.locator('.mark-a').isVisible(),true);
        await noHorizontalOverflow();
        await panel.locator('.picture-tab').click();
        await noHorizontalOverflow();
        await panel.locator('.reset').scrollIntoViewIfNeeded();
        await panel.locator('.reset').click();
        assert.equal(await page.evaluate(()=>{const s=document.querySelector('myhrome-controls').shadowRoot;const p=s.querySelector('.tools').getBoundingClientRect(),b=s.querySelector('.seek').getBoundingClientRect();return p.bottom<b.top;}),true);
      }
      await page.evaluate(()=>{const r=document.querySelector('myhrome-controls').shadowRoot.querySelector('.root');for(const key of ['right','bottom','width','height'])r.style.removeProperty(key);});
      await panel.locator('.adjust').click();
      // seek bar: drag to the middle
      const [tx, ty, tw] = await at('.track');
      await page.mouse.move(tx - tw / 2 + 4, ty);
      await page.mouse.down();
      await page.mouse.move(tx, ty, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(300);
      const mid = await page.evaluate(() => document.getElementById('v').currentTime);
      assert.ok(mid > 12 && mid < 18, 'seek to the middle, got ' + mid);
      // touch swipes: sideways seeks, up on the right half raises the volume
      const swipeBy = (x0, y0, dx, dy) =>
        page.evaluate(
          async ([x, y, mx, my]) => {
            const root = document.querySelector('myhrome-controls').shadowRoot.querySelector('.root');
            const fire = (type, cx, cy) => root.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy, bubbles: true, composed: true }));
            fire('pointerdown', x, y);
            for (let i = 1; i <= 8; i++) {
              fire('pointermove', x + (mx * i) / 8, y + (my * i) / 8);
              await new Promise((r) => setTimeout(r, 20));
            }
            fire('pointerup', x + mx, y + my);
          },
          [x0, y0, dx, dy],
        );
      const before = await page.evaluate(() => document.getElementById('v').currentTime);
      const W = await page.evaluate(() => innerWidth),
        H = await page.evaluate(() => innerHeight);
      await swipeBy(W * 0.3, H * 0.4, W * 0.25, 0);
      await page.waitForTimeout(300);
      const swiped = await page.evaluate(() => document.getElementById('v').currentTime);
      assert.ok(swiped > before + 5, 'sideways swipe seeks forward, got ' + (swiped - before));
      await swipeBy(W * 0.8, H * 0.7, 0, -H * 0.85 * 0.4);
      await page.waitForTimeout(200);
      const vol = await page.evaluate(() => [document.getElementById('v').volume, document.getElementById('v').muted]);
      assert.ok(vol[0] > 0.3 && vol[0] < 0.5 && !vol[1], 'swipe up on the right raises the volume, got ' + vol);
      await page.evaluate(() => document.getElementById('v').currentTime = 15);
      await page.waitForTimeout(200);
      const mid2 = await page.evaluate(() => document.getElementById('v').currentTime);
      // keys: 5 s forward
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(200);
      const after = await page.evaluate(() => document.getElementById('v').currentTime);
      assert.ok(after > mid2 + 4 && after < mid2 + 6, 'arrow jumps 5 s, got ' + (after - mid2));
      // exit
      [x, y] = await at('button[aria-label="Zamknij pełny ekran"]');
      await page.mouse.click(x, y);
      await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 3000 });
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => !!document.querySelector('myhrome-controls,myhrome-fs')), false);
      // the video is back in its place
      assert.equal(await page.evaluate(() => document.getElementById('v').parentElement.style.width), '640px');
      // the page's own script asking for the bare video in fullscreen gets the same frame and controls
      await page.evaluate(() => {
        const b = document.createElement('button');
        b.id = 'fsbtn';
        b.textContent = 'fs';
        b.onclick = () => document.getElementById('v').requestFullscreen();
        document.body.prepend(b);
      });
      await page.click('#fsbtn');
      await ready();
      assert.equal(await page.evaluate(() => document.getElementById('v').playbackRate), 1.5, 'speed carries over to the next fullscreen');
      await page.evaluate(() => document.exitFullscreen());
      await page.waitForFunction(() => !document.fullscreenElement && !document.querySelector('myhrome-fs'), null, { timeout: 3000 });
      await context.close();
    });
  } finally {
    await browser.close();
  }
});

test('form fill: explicit visible empty fields, same origin and no submission', {skip:!playwright},async()=>{
 const browser=await playwright[process.env.E2E_BROWSER||'chromium'].launch();
 try{const page=await browser.newPage();await page.route('https://form-test.example/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><form action="/save"><input id="name" autocomplete="given-name"><input id="old" autocomplete="family-name" value="Keep"><input id="hidden" style="display:none" autocomplete="email"><input id="password" type="password" autocomplete="given-name"><input id="card" autocomplete="cc-number"><button>Submit</button></form><form action="https://other.example/"><input id="cross" autocomplete="email"></form>'}));await page.goto('https://form-test.example/');
 const {fillForm}=require('../src/form-fill.cjs');const data={'given-name':'Example','family-name':'Changed',email:'x@example.test','cc-number':'111'};
 assert.equal(await page.evaluate(({source,data})=>(new Function('return ('+source+')')())(location.href+'other',data),{source:fillForm.toString(),data}),0);
 assert.equal(await page.evaluate(({source,data})=>(new Function('return ('+source+')')())(location.href,data),{source:fillForm.toString(),data}),1);
 assert.deepEqual(await page.locator('input').evaluateAll(nodes=>nodes.map(x=>x.value)),['Example','Keep','','','','']);
 assert.equal(page.url(),'https://form-test.example/');
 }finally{await browser.close();}
});

test('dynamic browsing churn: repeated empty slots, blocked resources and real article survival', {skip:!playwright,timeout:90000},async()=>{
 const browser=await playwright[process.env.E2E_BROWSER||'chromium'].launch();
 try{
  const {page,context}=await open(browser,SITE);
  try{
   for(let round=0;round<6;round++){
    await page.evaluate(round=>{
      document.querySelector('#churn')?.remove();
      const container=document.createElement('section');container.id='churn';
      const urls=[];
      for(let i=0;i<12;i++){
        const slot=document.createElement('div');slot.id='div-gpt-ad-churn-'+round+'-'+i;slot.style.minHeight='150px';
        container.append(slot);
        const box=document.createElement('div');box.className='blocked-churn';box.style.minHeight='120px';
        const img=document.createElement('img');const url='https://securepubads.g.doubleclick.net/churn-'+round+'-'+i+'.png';img.src=url;box.append(img);container.append(box);urls.push(url);
      }
      document.querySelector('main')?.append(container);
      if(!container.isConnected)document.body.append(container);
      window.__myhromeBlocked(urls);
    },round);
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('#churn > div')).length===24&&Array.from(document.querySelectorAll('#churn > div')).every(el=>el.getBoundingClientRect().height===0),null,{timeout:10000});
    assert.ok(await page.locator('#news').isVisible());
    assert.match(await page.locator('#news').innerText(),/Treść artykułu/);
   }
   await page.evaluate(()=>document.querySelector('#churn').remove());
   assert.equal(await page.locator('#churn').count(),0);
   assert.ok(await page.locator('#news').isVisible());
  }finally{await context.close();}
 }finally{await browser.close();}
});

test('note: delayed load, durable acknowledgement, failed save and remote conflict', {skip:!playwright,timeout:30000},async()=>{
 const browser=await playwright[process.env.E2E_BROWSER||'chromium'].launch();
 try{const p=await browser.newPage({locale:'en-US'});
  await p.setContent('<main id="ed" contenteditable="false"></main><div id="hint"></div><button id="pick"></button><input id="file" type="file" multiple>');
  await p.evaluate(()=>{window.requests=[];window.noteHost={load:()=>new Promise(r=>window.finishLoad=r),save:(html,title,expected)=>new Promise(resolve=>window.requests.push({html,title,expected,resolve})),onRemote:cb=>window.remoteNote=cb};});
  await p.addScriptTag({path:path.join(__dirname,'../../shared/note/note.js')});
  assert.equal(await p.locator('#ed').getAttribute('contenteditable'),'false');
  await p.evaluate(()=>window.finishLoad('Original'));
  await p.waitForFunction(()=>document.getElementById('ed').isContentEditable);
  assert.equal(await p.locator('#ed').innerText(),'Original');
  await p.locator('#ed').fill('Edited');
  await p.waitForFunction(()=>window.requests.length===1);
  assert.equal(await p.evaluate(()=>window.requests[0].expected),'Original');
  assert.equal(await p.locator('#hint').innerText(),'Saving…');
  await p.evaluate(()=>window.requests[0].resolve({ok:false}));
  await p.waitForFunction(()=>document.querySelector('#hint').textContent.startsWith('Not saved'));
  assert.equal(await p.locator('#ed').innerText(),'Edited');
  await p.locator('#hint').click();await p.waitForFunction(()=>window.requests.length===2);
  await p.evaluate(()=>window.requests[1].resolve({ok:true}));
  await p.waitForFunction(()=>document.querySelector('#hint').textContent==='Saved');
  await p.locator('#ed').fill('Local draft');
  await p.evaluate(()=>window.remoteNote('Remote edit'));
  assert.equal(await p.locator('#ed').innerText(),'Local draft');
  assert.match(await p.locator('#hint').innerText(),/another device/);
 }finally{await browser.close();}
});
test('real DOM queue: 10,000 links, 30 class mutations, no full rescan', {skip:!playwright,timeout:30000},async()=>{
 const browser=await playwright[process.env.E2E_BROWSER||'chromium'].launch();
 try{const p=await browser.newPage();await p.setContent('<main></main>');
 const createQueue=require('../../shared/cosmetic-queue.cjs').createQueue;
 const result=await p.evaluate(source=>{const make=new Function('return ('+source+')')(),main=document.querySelector('main'),f=document.createDocumentFragment();
 for(let i=0;i<10000;i++){const a=document.createElement('a');a.href='/link/'+i;a.className='same';f.append(a);}main.append(f);
 const q=make(document),observer=new MutationObserver(()=>{});observer.observe(main,{subtree:true,attributes:true,childList:true});
 q.seed(main);while(q.pending())q.take(400,()=>0);const initial=q.visits(),first=main.firstElementChild;
 for(let i=0;i<30;i++){first.className='new'+i;q.mutate(observer.takeRecords());while(q.pending())q.take(400,()=>0);}
 observer.disconnect();return {initial,changed:q.visits()-initial};},createQueue.toString());
 assert.deepEqual(result,{initial:10001,changed:30});
 }finally{await browser.close();}
});

test('mobile cleanup defers blocked-resource collapse during scroll, then catches up', {skip:!playwright,timeout:30000},async()=>{
 const browser=await playwright[process.env.E2E_BROWSER||'chromium'].launch();
 try{const p=await browser.newPage();
 const source=esbuild.buildSync({stdin:{contents:"window.startCleanup=require('./shared/page-cleanup.cjs').startCleanup",resolveDir:path.join(__dirname,'../..')},bundle:true,write:false,format:'iife'}).outputFiles[0].text;
 await p.setContent('<main><article id="keep"><h1>News</h1><p>Real article.</p></article><div style="height:3000px"></div></main>');
 await p.addScriptTag({content:source});
 await p.evaluate(()=>{window.cleanup=startCleanup(document,{ads:true,cookies:false,scrollFriendly:true});});
 // Prevent DNS/navigation latency from delaying the Firefox protocol response.
 await p.route('https://blocked.test/**',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html>'}));
 // Measure during an active scroll gesture inside the page, not after a
 // round trip through the browser driver (which may outlast the idle gate).
 const visibleDuringScroll=await p.evaluate(async()=>{
  const box=document.createElement('div');box.id='blocked-test';box.style.minHeight='130px';
  const frame=document.createElement('iframe');frame.setAttribute('src','https://blocked.test/frame');box.append(frame);document.body.append(box);
  const mark=()=>window.dispatchEvent(new Event('scroll'));
  mark();const scrolling=setInterval(mark,40);
  try{
   window.cleanup.collapse(['https://blocked.test/frame']);
   await new Promise(resolve=>setTimeout(resolve,150));
   return box.getBoundingClientRect().height>0;
  }finally{clearInterval(scrolling);}
 });
 assert.equal(visibleDuringScroll,true);
 await p.waitForFunction(()=>document.querySelector('#blocked-test').getBoundingClientRect().height===0,null,{timeout:5000});
 assert.ok(await p.locator('#keep').isVisible());
 await p.evaluate(()=>window.cleanup());
 }finally{await browser.close();}
});

test('mobile cleanup finds late cookie banners and ancestor CSS ad labels after coalescing', {skip:!playwright,timeout:30000},async()=>{
 const browser=await playwright[process.env.E2E_BROWSER||'chromium'].launch();
 try{const p=await browser.newPage();await p.setContent('<style>.active-ad .late-label:before{content:"Reklama"}</style><main><article id="keep"><h1>News</h1><p>Real article.</p></article><div id="ad"><div class="late-label"></div></div></main>');
 const source=esbuild.buildSync({stdin:{contents:"window.startCleanup=require('./shared/page-cleanup.cjs').startCleanup",resolveDir:path.join(__dirname,'../..')},bundle:true,write:false,format:'iife'}).outputFiles[0].text;await p.addScriptTag({content:source});
 await p.evaluate(()=>{window.cleanup=startCleanup(document,{ads:true,cookies:true,scrollFriendly:true});});
 await p.waitForTimeout(1700);
 await p.evaluate(()=>{const box=document.createElement('div');box.id='cookie-banner';box.style='position:fixed;bottom:0;background:white;z-index:100';box.innerHTML='We use cookies <button>Accept all</button>';box.querySelector('button').onclick=()=>{window.accepted=true;box.remove();};document.body.append(box);document.getElementById('ad').className='active-ad';});
 await p.waitForFunction(()=>window.accepted===true,null,{timeout:10000});assert.ok(await p.locator('#keep').isVisible());
 await p.evaluate(()=>window.cleanup());
 }finally{await browser.close();}
});
