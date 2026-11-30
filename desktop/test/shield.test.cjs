'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { parse } = require('tldts-experimental');
const { filterCompactRules } = require('@duckduckgo/autoconsent');
const { startCleanup, ACCEPT_BUTTON, REJECT_BUTTON } = require('../../shared/page-cleanup.cjs');
const { createShield, scriptletBundle } = require('../../shared/shield-core.cjs');
const { initResponse } = require('../../shared/consent.cjs');

const assets = path.join(__dirname, '../assets');
const bin = (k) => fs.readFileSync(path.join(assets, 'engine-' + k + '.bin'));
const ads = FiltersEngine.deserialize(bin('ads')),
  annoyances = FiltersEngine.deserialize(bin('annoyances'));
const shield = createShield({ Request, parse, ads, annoyances });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('ad engine blocks ad networks on Polish portals and carries scriptlets', () => {
  for (const url of [
    'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
    'https://securepubads.g.doubleclick.net/tag/js/gpt.js',
    'https://csr.onet.pl/adtracking.js',
    'https://www.googletagservices.com/tag/js/gpt.js',
  ]) {
    // known ad scripts are replaced by harmless surrogates (redirect), others cancelled
    const v = shield.request({ url, type: 'script', sourceUrl: 'https://www.onet.pl/' }, 'https://www.onet.pl/');
    assert.ok(v.cancel || v.redirect, url);
  }
  assert.ok(ads.resources.scriptlets.length > 50, 'uBO scriptlets loaded');
  assert.ok(shield.scripts('https://www.youtube.com/watch?v=1', 'https://www.youtube.com/watch?v=1').length > 0, 'YouTube scriptlets');
  const css = shield.cosmetics({ url: 'https://www.onet.pl/', pageUrl: 'https://www.onet.pl/', initial: true, classes: ['adPlaceholder'] }).styles;
  assert.match(css, /adPlaceholder/);
});

test('annoyance engine hides consent platforms, push prompts and newsletter boxes', () => {
  const r = shield.cosmetics({
    url: 'https://example.pl/',
    pageUrl: 'https://example.pl/',
    initial: true,
    ids: ['onetrust-banner-sdk'],
    classes: ['onesignal-slidedown-container'],
  });
  for (const s of ['onetrust-banner-sdk', 'onesignal-slidedown-container']) assert.match(r.styles, new RegExp(s), s);
});

test('site exceptions: "allow" turns everything off, "manual" keeps ads blocked but leaves the cookie banner', () => {
  const ad = { url: 'https://csr.onet.pl/adtracking.js', type: 'script', sourceUrl: 'https://www.wp.pl/' };
  const page = 'https://www.wp.pl/';
  const stopped = (v) => !!(v.cancel || v.redirect);
  shield.manual.add('www.wp.pl');
  assert.ok(stopped(shield.request(ad, page)));
  assert.doesNotMatch(shield.cosmetics({ url: page, pageUrl: page, initial: true, ids: ['onetrust-banner-sdk'] }).styles, /onetrust-banner-sdk/);
  assert.deepEqual(shield.status(page), { ads: true, cookies: false, consentMode: 'accept' });
  shield.manual.delete('www.wp.pl');
  shield.allow.add('www.wp.pl');
  assert.equal(stopped(shield.request(ad, page)), false);
  assert.equal(shield.scripts(page, page).length, 0);
  shield.allow.delete('www.wp.pl');
});

test('scriptlet bundle isolates rules from each other', () => {
  const code = scriptletBundle(['window.a=1', 'throw new Error("x")', 'window.b=2']);
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx);
  assert.deepEqual(ctx.window, { a: 1, b: 2 });
});

test('consent init response: accept mode opts in, reject mode opts out, rules are filtered per site', () => {
  const rules = require('@duckduckgo/autoconsent/rules/compact-rules.json');
  const a = initResponse(filterCompactRules, rules, { url: 'https://www.onet.pl/', mainFrame: true, mode: 'accept' });
  assert.equal(a.config.autoAction, 'optIn');
  assert.equal(a.config.heuristicMode, 'off');
  assert.ok(a.rules.compact.r.length > 100);
  const b = initResponse(filterCompactRules, rules, { url: 'https://www.onet.pl/', mainFrame: true, mode: 'reject' });
  assert.equal(b.config.autoAction, 'optOut');
  const f = initResponse(filterCompactRules, rules, { url: 'https://cdn.example/frame.html', mainFrame: false, mode: 'accept' });
  assert.ok(f.rules.compact.r.length < a.rules.compact.r.length);
});

test('Polish and English consent buttons are recognised', () => {
  for (const t of ['akceptuję', 'akceptuj wszystkie', 'zaakceptuj', 'przejdź do serwisu', 'zgadzam się', 'akceptuję i przechodzę do serwisu', 'accept all', 'i agree', 'alle akzeptieren', 'ok, rozumiem'])
    assert.match(t, ACCEPT_BUTTON, t);
  for (const t of ['odrzuć wszystkie', 'tylko niezbędne', 'reject all', 'nie zgadzam się', 'akceptuj tylko niezbędne']) assert.match(t, REJECT_BUTTON, t);
  for (const t of ['ustawienia', 'więcej informacji', 'zarządzaj', 'polityka prywatności']) {
    assert.doesNotMatch(t, ACCEPT_BUTTON, t);
    assert.doesNotMatch(t, REJECT_BUTTON, t);
  }
});

test('empty "REKLAMA" slot and its reserved wrapper collapse, news stays', async () => {
  const dom = new JSDOM(
    '<main><div id="slot" style="min-height:300px"><div><span> REKLAMA </span></div><iframe></iframe></div><article id="news"><h2>Reklama</h2><p>Wiadomość o rynku reklamy.</p></article><section id="mixed"><div>REKLAMA</div><a href="/news">Wiadomości</a></section></main>',
    { url: 'https://www.onet.pl/' },
  );
  const d = dom.window.document;
  const stop = startCleanup(d, { ads: true, cookies: false });
  assert.equal(d.querySelector('#slot').style.display, 'none');
  assert.notEqual(d.querySelector('main').style.display, 'none');
  assert.notEqual(d.querySelector('#news').style.display, 'none');
  assert.notEqual(d.querySelector('#mixed').style.display, 'none');
  const slot = d.createElement('div');
  slot.innerHTML = '<div><span>Reklama</span></div>';
  d.querySelector('main').append(slot);
  await wait(250);
  assert.equal(slot.style.display, 'none');
  stop();
  dom.window.close();
});

test('blocked ad iframe collapses together with the space reserved for it, also when it appears later', async () => {
  const dom = new JSDOM(
    '<main><div id="wrap" style="min-height:250px"><div class="inner"><iframe src="https://ads.example/frame?1" width="728" height="90"></iframe></div></div><p id="text">Treść artykułu</p><div id="late" style="height:300px"></div></main>',
    { url: 'https://news.example/' },
  );
  const d = dom.window.document;
  const stop = startCleanup(d, { ads: true, cookies: false });
  stop.collapse(['https://ads.example/frame?1', 'https://ads.example/late.png']);
  assert.equal(d.querySelector('#wrap').style.display, 'none');
  assert.notEqual(d.querySelector('#text').style.display, 'none');
  d.querySelector('#late').innerHTML = '<a><img src="https://ads.example/late.png"></a>';
  await wait(250);
  assert.equal(d.querySelector('#late').style.display, 'none');
  stop();
  dom.window.close();
});

test('unknown cookie banner: accept mode clicks accept, reject mode clicks reject', async () => {
  for (const [mode, expected] of [
    ['accept', 'yes'],
    ['reject', 'no'],
  ]) {
    const dom = new JSDOM(
      '<div class="cookie-banner" id="zgody"><p>Używamy plików cookies i przetwarzamy dane zgodnie z RODO.</p><button id="set">Ustawienia</button><button id="no">Odrzuć wszystkie</button><button id="yes">Akceptuję i przechodzę do serwisu</button></div><p>Treść</p>',
      { url: 'https://sklep.example/' },
    );
    const d = dom.window.document;
    let clicked = '';
    for (const b of d.querySelectorAll('button')) b.addEventListener('click', () => (clicked = b.id));
    const stop = startCleanup(d, { ads: true, cookies: true, consentMode: mode });
    await wait(1700);
    assert.equal(clicked, expected, mode);
    stop();
    dom.window.close();
  }
});

test('Android shield: native handshake, two engines, collapse notice, cosmetics and site exception', async (t) => {
  // The extension schedules a weekly list refresh with an initial 90s timer.
  // Dispose of its timers after this test, just like shutting down the extension.
  const timers = new Set();
  const trackTimer = (timer) => { timers.add(timer); return timer; };
  t.after(() => { for (const timer of timers) { clearTimeout(timer); clearInterval(timer); } timers.clear(); });
  const listeners = {},
    sent = [],
    stored = {},
    tabMessages = [],
    injected = [];
  let nativeListener;
  const event = (name) => ({ addListener: (fn) => (listeners[name] = fn) });
  const files = {
    'engine-ads.bin': bin('ads'),
    'engine-annoyances.bin': bin('annoyances'),
    'consent-rules.json': fs.readFileSync(require.resolve('@duckduckgo/autoconsent/rules/compact-rules.json')),
  };
  const browser = {
    runtime: {
      connectNative: (name) => {
        assert.equal(name, 'myhrome_shield');
        return { postMessage: (m) => sent.push(m), onMessage: { addListener: (fn) => (nativeListener = fn) }, onDisconnect: event('disconnect') };
      },
      getURL: (p) => 'moz-extension://fixture/' + p,
      onMessage: event('message'),
    },
    webRequest: { onBeforeRequest: event('request'), onHeadersReceived: event('headers') },
    webNavigation: { onCommitted: event('committed') },
    tabs: {
      onRemoved: event('removed'),
      insertCSS: async (_id, o) => {
        stored.css = o.code;
      },
      sendMessage: async (tab, m, o) => tabMessages.push({ tab, m, o }),
      executeScript: async (tab, o) => injected.push(o),
    },
    cookies: { getAll: async () => [], remove: async () => {} },
    storage: { local: { get: async () => ({}), set: async (x) => Object.assign(stored, x) } },
  };
  const sandbox = {
    browser,
    console,
    Uint8Array,
    URL,
    TextEncoder,
    TextDecoder,
    setTimeout: (fn, ms, ...args) => trackTimer(setTimeout(fn, ms, ...args)),
    clearTimeout: (timer) => { timers.delete(timer); clearTimeout(timer); },
    setInterval: (fn, ms, ...args) => trackTimer(setInterval(fn, ms, ...args)),
    clearInterval: (timer) => { timers.delete(timer); clearInterval(timer); },
    AbortSignal,
    fetch: async (u) => {
      const b = files[u.split('/').pop()];
      return { ok: !!b, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), json: async () => JSON.parse(b.toString()) };
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../android/app/src/main/assets/shield/background.js'), 'utf8'), sandbox);
  for (let i = 0; i < 200 && !sent.some((m) => m.type === 'ready'); i++) await wait(10);
  assert.ok(sent.some((m) => m.type === 'ready'));
  listeners.request({ type: 'main_frame', tabId: 1, url: 'https://www.onet.pl/' });
  listeners.committed({ tabId: 1, frameId: 0, url: 'https://www.youtube.com/watch?v=x' });
  assert.ok(injected.length && /createElement\('script'\)/.test(injected[0].code), 'scriptlets injected at commit');
  listeners.request({ type: 'main_frame', tabId: 1, url: 'https://www.onet.pl/' });
  const ad = { type: 'sub_frame', tabId: 1, frameId: 4, parentFrameId: 0, url: 'https://securepubads.g.doubleclick.net/gampad/ads?iu=x' };
  assert.equal(listeners.request(ad).cancel, true);
  await wait(200);
  assert.deepEqual(JSON.parse(JSON.stringify(tabMessages[0])), { tab: 1, m: { type: 'blocked', urls: [ad.url] }, o: { frameId: 0 } });
  const r = await listeners.message({ type: 'cosmetics', initial: true, classes: ['adPlaceholder'] }, { tab: { id: 1 }, frameId: 0, url: 'https://www.onet.pl/' });
  assert.equal(r.enabled, true);
  assert.match(stored.css, /adPlaceholder/);
  const init = await listeners.message({ type: 'consent-init' }, { tab: { id: 1 }, frameId: 0, url: 'https://www.onet.pl/' });
  assert.equal(init.config.autoAction, 'optIn');
  await nativeListener({ type: 'toggle', host: 'www.onet.pl' });
  assert.equal(listeners.request(ad).cancel, undefined);
  assert.ok(sent.some((m) => m.type === 'settings'));
  assert.equal(await listeners.message({ type: 'consent-init' }, { tab: { id: 1 }, frameId: 0, url: 'https://www.onet.pl/' }), null);
  listeners.request({type:'main_frame',tabId:2,url:'https://example.pl/'});
  assert.equal(listeners.request({...ad,tabId:2}).cancel,true);
  const before=tabMessages.length;listeners.removed(2);await wait(180);assert.equal(tabMessages.length,before,'closed tab receives no delayed collapse message');
});

 test('shared shield reuses CSP request but always observes live site exceptions and engine swaps',()=>{let calls=0;const Req={fromRawDetails(x){calls++;return x;}},engine=v=>({match(){return {match:v}},getCSPDirectives(){return v?'a':'b'},getCosmeticsFilters(x){return {styles:x.classes?.join(',')||'',extended:[]}}});const s=createShield({Request:Req,parse:()=>({hostname:'a.test',domain:'a.test'}),ads:engine(false),annoyances:engine(true)}),page='https://a.test/p',details={url:'https://a.test/f',type:'main_frame',sourceUrl:page};assert.equal(s.csp(details,page),'b;a');assert.equal(calls,1);s.manual.add('a.test');assert.equal(s.csp(details,page),'b');s.allow.add('a.test');assert.equal(s.csp(details,page),'');assert.equal(calls,2);s.allow.delete('a.test');s.setEngines({ads:engine(true)});assert.equal(s.request(details,page).cancel,true);assert.equal(s.cosmetics({url:page,classes:['ok',null,'x'.repeat(256)]}).styles,'ok');});

 test('blocked URL batch performs one resource query, keeps article content and catches late nodes',async()=>{const dom=new JSDOM('<main><div id="a"><iframe src="https://ads.example/a"></iframe></div><div id="b"><img src="https://ads.example/b"></div><p id="news">Content</p><div id="late"></div></main>',{url:'https://news.example/'});const d=dom.window.document;const stop=startCleanup(d,{ads:true,cookies:false});try{const orig=d.querySelectorAll.bind(d);let scans=0;d.querySelectorAll=(q)=>{if(q.startsWith('iframe[src],frame[src]'))scans++;return orig(q);};stop.collapse(['https://ads.example/a','https://ads.example/b','https://ads.example/late']);assert.equal(scans,1);assert.equal(d.querySelector('#a').style.display,'none');assert.equal(d.querySelector('#b').style.display,'none');assert.notEqual(d.querySelector('#news').style.display,'none');d.querySelector('#late').innerHTML='<iframe src="https://ads.example/late"></iframe>';await wait(300);assert.equal(d.querySelector('#late').style.display,'none');}finally{stop();dom.window.close();}});
 test('disposed cleanup does not hide newly inserted blocked resources',async()=>{const dom=new JSDOM('<main></main>',{url:'https://news.example/'});const d=dom.window.document,stop=startCleanup(d,{ads:true,cookies:false});stop();try{d.querySelector('main').innerHTML='<div id="later"><iframe src="https://ads.example/later"></iframe></div>';stop.collapse(['https://ads.example/later']);await wait(250);assert.notEqual(d.querySelector('#later').style.display,'none');}finally{dom.window.close();}});

test('YouTube compatibility profile is shared across Android and Windows and restricted to actual domains', () => {
  const {isComplexVideoSite}=require('../../shared/site-compatibility.cjs');
  for(const h of ['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'])assert.equal(isComplexVideoSite(h),true,h);
  for(const h of ['notyoutube.com','youtube.com.example.org','wp.pl'])assert.equal(isComplexVideoSite(h),false,h);
});
test('Essential YouTube thumbnail requests are not blocked by bundled filters',()=>{
  const page='https://www.youtube.com/results?search_query=big+buck+bunny';
  for(const url of ['https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg','https://i.ytimg.com/vi_webp/aqz-KE-bpKQ/mqdefault.webp']){
    const v=shield.request({url,type:'image',sourceUrl:page},page);
    assert.ok(!v.cancel&&!v.redirect,JSON.stringify({url,v}));
  }
});

test('YouTube keeps ad filtering and consent but isolates the independent annoyance engine',()=>{
  const a=FiltersEngine.parse('||ads.example^');
  const n=FiltersEngine.parse('||api.example^');
  const filter=createShield({Request,parse,ads:a,annoyances:n});
  const youtube='https://www.youtube.com/watch?v=test';
  const ordinary='https://example.org/';
  const request=(url,page)=>filter.request({url,type:'xmlhttprequest',sourceUrl:page},page);
  assert.equal(request('https://ads.example/script',youtube).cancel,true);
  assert.equal(request('https://api.example/data',youtube).cancel,undefined);
  assert.equal(request('https://api.example/data',ordinary).cancel,true);
  assert.equal(filter.status(youtube).cookies,true);
  assert.equal(filter.status(youtube).ads,true);
});
test('Bundled filters preserve first-party YouTube API requests and media segments',()=>{
  const page='https://www.youtube.com/watch?v=aqz-KE-bpKQ';
  for(const [url,type] of [
    ['https://www.youtube.com/youtubei/v1/player?prettyPrint=false','xmlhttprequest'],
    ['https://www.youtube.com/youtubei/v1/next?prettyPrint=false','xmlhttprequest'],
    ['https://www.youtube.com/youtubei/v1/browse?prettyPrint=false','xmlhttprequest'],
    ['https://rr1---sn-example.googlevideo.com/videoplayback?mime=video%2Fmp4','media'],
  ]){
    const v=shield.request({url,type,sourceUrl:page},page);
    assert.ok(!v.cancel&&!v.redirect,JSON.stringify({url,v}));
  }
});
