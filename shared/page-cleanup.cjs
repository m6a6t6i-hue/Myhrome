'use strict';
// In-page cleanup that filter lists cannot express:
//  - collapses empty ad slots and their reserved space ("REKLAMA" boxes, GPT slots, min-height wrappers),
//  - removes creatives marked by a "REKLAMA" / "KONIEC REKLAMY" label or by ad-server metadata, with their box,
//  - collapses elements whose request was blocked (iframes, images, players of ads) and the empty wrappers around them,
//  - closes cookie banners nobody wrote a rule for (accept or reject, per user setting),
//  - removes full-screen nag overlays (newsletter, notifications, "turn off adblock") and unlocks page scrolling.
// Runs in an isolated world (content script / Electron preload). No page globals are touched.
const { later, watch } = require('./calm.cjs');

const SLOT_SELECTORS = [
  '.ods-ads__ad-space',
  '.ods-c-backend_ad_slot',
  '.onet-ad',
  '.ad-slot',
  '.ad-container',
  '.adsbygoogle',
  'ins.adsbygoogle',
  '[data-ad-slot]',
  '[data-ad-unit]',
  '[data-google-query-id]',
  '[id^="div-gpt-ad"]',
  '[id^="google_ads_iframe"]',
  '[id^="adocean"]',
  '[id^="ado-"]',
  '[class*="AdSlotPlaceholder"]',
  '[class*="adPlaceholder"]',
  '[class^="advert"]',
  '[class*=" advert"]',
  '[id^="advert"]',
  '[id^="reklama"]',
  '[class^="reklama"]',
  '[class*=" reklama"]',
  '[data-placement*="ad"]',
].join(',');
const LABEL = /^(reklama|koniec reklamy|advertisement|advertising|ad|ads|anzeige|werbung|publicité|publicidad|sponsorowane|sponsored|materiał sponsorowany|artykuł sponsorowany)$/i;
const CONTAINERS = 'div,aside,section,figure,ins,span,p,small,label,center,li';
// Labels that mark a creative next to them. Portals with randomized class names (wp.pl, money.pl, o2.pl) are
// recognized by these and by the metadata scripts their ad server puts inside the creative.
const AD_LABEL = /^(?:reklama|koniec reklamy|advertisement|anzeige|werbung|sponsored|sponsorowane|sponsorowany|(?:mat\.?|materiał) ?(?:sponsorowany|promocyjny|partnera|reklamowy)|artykuł (?:sponsorowany|partnera|promocyjny)|treść sponsorowana|wpis sponsorowany)$/i;
// "REKLAMA GEELY", "reklama audi": a signature naming the advertiser (gazeta.pl tiles)
const AD_SIGNATURE = /^reklama(?:\s*[:|·–-]\s*|\s+)[\p{L}\d][\p{L}\d&.' -]{1,24}$/iu;
const CREATIVE_META = 'script[data-advertiser-id],script[data-creative-id],[data-dv-view],[data-ad-position][data-creative-id]';
const CREATIVE = 'img,iframe,video,canvas,picture,object,embed';
const CONTENT =
  'article,main,h1,h2,h3,h4,h5,h6,nav,header,footer,video,audio,img,picture,a[href],form,button,svg,canvas,input,textarea,select,[data-src],[data-srcset]';
// never hide these themselves, and never touch anything inside the second group
const NOT_SELF = 'html,body,article,main,header,footer,nav,h1,h2,h3,h4,h5,h6,a,button,form';
const NO_ANCESTOR = 'h1,h2,h3,h4,h5,h6,a,button,form,nav';
const HIDDEN_ATTR = 'data-myhrome-hidden';

const CONSENT_TEXT = /cookie|ciastecz|ciasteczk|rodo|prywatno|zgod[ay]|consent|privacy|partner(?:zy|ów)|przetwarzani|datenschutz|tracking|personaliz/i;
const ACCEPT_BUTTON =
  /^(?:(?:tak,? )?akceptuj(?:ę)?(?: (?:wszystk(?:ie|o)|i (?:przejdź|przechodzę|zamknij|kontynuuj)(?: do (?:serwisu|strony))?|cookies|ciasteczka|zgody))?|zaakceptuj(?: wszystk(?:ie|o)| i zamknij)?|przejdź do (?:serwisu|strony)|przechodzę do (?:serwisu|strony)|(?:zgadzam|zgadzam się)(?: na wszystk(?:ie|o))?(?: i przechodzę(?: do serwisu)?)?|zgoda|wyrażam zgodę|zgoda na wszystk(?:ie|o)|ok|okej|ok,? rozumiem|rozumiem|zamknij i akceptuj|akceptuj i zamknij|accept(?: all)?(?: cookies)?(?: (?:&|and) (?:close|continue))?|accept and continue|i accept|i agree|agree(?: (?:and|&) (?:proceed|continue|close))?|allow(?: all)?(?: cookies)?|got it|continue|yes,? i agree|alle akzeptieren|akzeptieren|zustimmen|einverstanden|tout accepter|accepter|j'accepte|aceptar(?: todo)?|accetta(?: tutto)?)$/i;
const REJECT_BUTTON =
  /^(?:odrzuć(?: wszystk(?:ie|o)| opcjonalne)?|nie akceptuję|nie zgadzam się|tylko (?:niezbędne|wymagane|konieczne)(?: (?:pliki )?cookies)?|(?:akceptuj|zaakceptuj|zezwól na) tylko (?:niezbędne|wymagane|konieczne)(?: (?:pliki )?cookies)?|kontynuuj bez (?:akceptacji|zgody)|reject(?: all)?(?: cookies)?|decline(?: all)?|deny|necessary only|only necessary(?: cookies)?|use (?:only )?necessary cookies(?: only)?|continue without accepting|ablehnen|alle ablehnen|nur notwendige(?: cookies)?|tout refuser|refuser|rechazar(?: todo)?|rifiuta(?: tutto)?)$/i;
const NAG_TEXT =
  /newsletter|subskryb|zapisz się|zasubskrybuj|powiadomie|notification|adblock|ad block|blokad\w* reklam|bloker\w* reklam|wyłącz (?:adblock|bloker|blokowanie)|disable (?:your )?ad ?block|whitelist|biał(?:ej|a) list|wesprzyj nas|support us|zostań z nami|nie przegap|don't miss|pobierz (?:naszą )?aplikac|download (?:our )?app/i;
// Full-page ad interstitials before the site ("REKLAMA: Przekierowanie za 12 sekund · Przejdź teraz", wp.pl ?wga_sa=):
// the countdown gives them away, the skip button takes us straight to the site.
const INTERSTITIAL = /przekierowanie za|zostaniesz przekierowan|przejdziesz do serwisu za|redirect(?:ing)? in \d|weiterleitung in \d|reklama[^\n]{0,60}?\d+\s*(?:s\b|sek)/i;
const SKIP_BUTTON = /^(?:przejdź teraz|przejdź dalej|przejdź do (?:serwisu|strony|portalu|artykułu|treści)|pomiń(?: reklamę)?|zamknij reklamę|skip(?: ad)?|continue(?: to (?:site|page|content))?|weiter(?: zur seite)?)$/i;
const KNOWN_BANNERS =
  '#onetrust-banner-sdk,#onetrust-pc-sdk,#CybotCookiebotDialog,#didomi-host,#didomi-popup,.cmplz-cookiebanner,.cky-consent-container,#cookiescript_injected,#usercentrics-root,#qc-cmp2-container,.qc-cmp2-container,#cmpbox,#cmpwrapper,.fc-consent-root,#sp_message_container,[id^="sp_message_container"],#cookie-law-info-bar,#moove_gdpr_cookie_info_bar,#cookie-notice,.cookie-notice,#cookieConsent,.cookie-consent,.cookie-banner,#cookie-banner,.cookies-banner,#rodo-popup,.rodo-popup,[class*="cookie"][class*="banner"],[id*="cookie"][id*="banner"],[class*="consent"][class*="banner"],[aria-label*="cookie" i],[aria-label*="zgod" i],[role=dialog],[role=alertdialog],dialog[open]';

function startCleanup(doc = document, options = {}) {
  if (typeof options !== 'object' || !options) options = {};
  const ads = options.ads !== false,
    cookies = options.cookies !== false,
    mode = options.consentMode === 'reject' ? 'reject' : 'accept',scrollFriendly=options.scrollFriendly===true;
  const w = doc.defaultView;
  if(scrollFriendly)watch(w);
  const jsdom = /jsdom/.test(w.navigator.userAgent);
  // Weak ownership lets discarded DOM nodes be collected, even after long infinite-scroll sessions.
  const hidden = new WeakMap(),
    slots = new Set(),
    pending = new Set(),dirty=new Set(),
    blockedUrls = new Map(),
    labels = new Map();
  let timer,
    walkers = [],
    stopped = false,
    clicks = 0,
    consentTimer,
    nagTimer,
    started = Date.now(),
    adTimer = null,
    lastRecheck = 0,blockedTimer=null,lastConsent=0,lastSlotSearch=0,lastInterstitial=0;
  const nextRootScan=new WeakMap();
  const timers = [];

  function textOf(n) {
    return (n.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function label(s) {
    return LABEL.test(String(s || '').trim().replace(/^["'„”]+|["'„”:]+$/g, ''));
  }
  function pseudo(n) {
    if (jsdom || n.childElementCount > 3 || (n.firstChild && n.firstChild.nodeType === 3 && n.firstChild.data.trim())) return false;
    return ['::before', '::after'].some((p) => label(w.getComputedStyle(n, p).content));
  }
  // Is c invisible, looking only at c and its ancestors below root? `ignore` counts as hidden (what-if check).
  function isHidden(c, root, ignore) {
    for (let x = c; x && x !== root; x = x.parentElement) {
      if (x === ignore || hidden.has(x) || x.hidden || x.style.display === 'none') return true;
      if (!jsdom && w.getComputedStyle(x).display === 'none') return true;
    }
    return false;
  }
  function hide(n, why) {
    if (hidden.has(n) || n === doc.body || n === doc.documentElement) return;
    hidden.set(n, [n.style.getPropertyValue('display'), n.style.getPropertyPriority('display'), why]);
    if(why==='slot')slots.add(n);
    try {
      options.onActivity?.();
    } catch {}
    n.style.setProperty('display', 'none', 'important');
    n.setAttribute(HIDDEN_ATTR, why);
  }
  function unhide(n) {
    const old = hidden.get(n);
    if (!old) return;
    hidden.delete(n);slots.delete(n);
    n.removeAttribute(HIDDEN_ATTR);
    if (n.style.getPropertyValue('display') === 'none') {
      if (old[0]) n.style.setProperty('display', old[0], old[1]);
      else n.style.removeProperty('display');
    }
  }

  // A container is "vacant" when nothing a reader would miss remains visible inside it.
  // loose: around a blocked element, links and pictures that only wrapped it may go too
  function vacant(n, ignore, loose) {
    if (loose ? !n.matches(CONTAINERS + ',a,picture') || n.matches(NOT_SELF.replace(',a,', ',')) : !n.matches(CONTAINERS) || n.matches(NOT_SELF)) return false;
    if (n.querySelectorAll('*').length > 80) return false;
    const text = textOf(n);
    if (text && !label(text)) {
      // text inside elements already hidden does not count
      let visibleText = '';
      const walk = doc.createTreeWalker(n, 4);
      for (let t = walk.nextNode(); t; t = walk.nextNode()) if (t.parentElement && !isHidden(t.parentElement, n, ignore)) visibleText += t.data;
      visibleText = visibleText.replace(/\s+/g, ' ').trim();
      if (visibleText && !label(visibleText)) return false;
    }
    for (const c of n.querySelectorAll(CONTENT + ',iframe,embed,object')) {
      if (isHidden(c, n, ignore)) continue;
      if (c.matches('iframe') && !c.src && !c.hasAttribute('srcdoc')) continue;
      if (c.matches('iframe') && blockedUrls.has(c.src)) continue;
      return false;
    }
    if (!jsdom && w.getComputedStyle(n).backgroundImage.includes('url(')) return false;
    return true;
  }
  // Hide n and climb while the parent would be left empty, so the reserved space disappears too.
  function collapseUp(n, why) {
    const loose = why === 'blocked';
    let top = n;
    for (let i = 0; i < 6 && top.parentElement && top.parentElement !== doc.body; i++) {
      const p = top.parentElement;
      if (loose ? p.matches('html,body,article,main,header,footer,nav,form,h1,h2,h3,h4,h5,h6') : p.matches(NOT_SELF) || p.closest(NO_ANCESTOR)) break;
      if (!vacant(p, top, loose)) break;
      top = p;
    }
    hide(top, why);
    return top;
  }

  // --- labelled creatives ---------------------------------------------------------------------
  function strip(s) {
    return String(s || '')
      .replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '')
      .replace(/^["'„”]+|["'„”:]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function ownText(n) {
    let t = '';
    for (const c of n.childNodes) if (c.nodeType === 3) t += c.data;
    return strip(t);
  }
  // 'text' | 'pseudo' | 'meta' | null
  function adLabel(n) {
    if (n.matches(CREATIVE_META)) return 'meta';
    const own = n.childElementCount <= 2 ? ownText(n) : '';
    if (own && (AD_LABEL.test(own) || AD_SIGNATURE.test(own))) {
      // "Reklama" as a footer link is navigation; a label inside a teaser tile (picture + title) marks the tile
      const a = n.closest('a[href],button');
      if (a && (a === n || a.matches('button') || !a.querySelector('img,picture,video'))) return null;
      return 'text';
    }
    if (jsdom) return null;
    if (n.matches('a[href],div,span,section,aside,li,figure,p')) {
      if ((n.matches('a[href]') || n.childElementCount <= 8) && AD_LABEL.test(strip(w.getComputedStyle(n, '::before').content))) return 'pseudo';
      if ((n.matches('a[href]') || n.childElementCount <= 3) && AD_LABEL.test(strip(w.getComputedStyle(n, '::after').content))) return 'pseudo';
    }
    return null;
  }
  function creativeIn(x) {
    for (const m of x.querySelectorAll(CREATIVE)) {
      if (m.closest('[' + HIDDEN_ATTR + ']')) continue;
      const r = m.getBoundingClientRect();
      if (r.width >= 50 && r.height >= 30) return true;
      // still loading (lazy creatives have no size yet); tracking pixels do not count
      if (m.matches('img') && m.getAttribute('src') && !(m.complete && m.naturalWidth <= 2)) return true;
      if (m.matches('iframe') && (m.getAttribute('src') || m.hasAttribute('srcdoc')) && !blockedUrls.has(m.src)) return true;
    }
    return !jsdom && w.getComputedStyle(x).backgroundImage.includes('url(');
  }
  function links(x) {
    const set = new Set();
    for (const a of x.querySelectorAll('a[href]')) set.add(a.getAttribute('href'));
    return set.size;
  }
  // The box of the creative a label belongs to: the first ancestor holding a picture/frame/player, grown while
  // the parent only adds the labels and some padding. Never a part of the page that carries real content.
  function adRoot(start, kind) {
    let root = null;
    // a block the site itself labels as an ad (::before "REKLAMA"): the block is the ad, whatever it holds
    if (kind === 'pseudo' && !start.matches('a') && !start.matches('main,article,body,html,header,footer,nav')) {
      const r = start.getBoundingClientRect();
      if (r.height > 0 && r.height <= 1500 && !start.querySelector('h1,article,main')) return start;
    }
    for (let x = start.matches('script') ? start.parentElement : start, i = 0; x && x !== doc.body && x !== doc.documentElement && i < 10; x = x.parentElement, i++) {
      if (x.matches('main,header,footer,nav,form,h1,h2,h3,h4,h5,h6')) break;
      if (hidden.has(x)) {
        if (hidden.get(x)[2] !== 'slot' || root) break;
        continue;
      }
      const r = x.getBoundingClientRect();
      // a teaser tile may be an <article>; a whole story never is
      if (x.matches('article') && (r.height > 700 || x.querySelector('h1'))) break;
      if (!root) {
        if (r.height >= 40 && r.width >= 100 && creativeIn(x)) root = x;
        continue;
      }
      const rr = root.getBoundingClientRect();
      if (r.height > rr.height + 90 || links(x) > 3 || textOf(x).length > 400 || outside(x, root)) break;
      root = x;
    }
    if (!root || root.querySelector('h1,main,article') || root.querySelectorAll('h2,h3,h4').length > 1 || links(root) > 3 || textOf(root).length > 400) return null;
    return root.getBoundingClientRect().height <= 1200 ? root : null;
  }
  // x carries content of its own beyond root: other headings, stories or real pictures (not logos or icons)
  function outside(x, root) {
    for (const e of x.querySelectorAll('h1,h2,h3,h4,article,img,picture,video,iframe')) {
      if (root.contains(e) || e === root) continue;
      if (e.matches('img,picture')) {
        const r = e.getBoundingClientRect();
        if (e.getAttribute('role') === 'presentation' || (r.width < 130 && r.height < 70)) continue;
      }
      return true;
    }
    return false;
  }
  // Ad-server metadata sits inside the creative's own container. When geometry says nothing (fixed or sticky
  // formats such as top panels and interscrollers), take the outermost wrapper that holds nothing else.
  function soloRoot(meta) {
    let x = meta.parentElement;
    if (!x || x === doc.body || !creativeIn(x)) return null;
    const own = (p) => [...p.children].filter((c) => !c.matches('script,style,link,noscript,template') && (c.childElementCount || textOf(c) || c.matches(CREATIVE)));
    for (let i = 0; i < 6; i++) {
      const p = x.parentElement;
      if (!p || p === doc.body || p.matches('main,article,header,footer,nav,form,section,html') || own(p).length !== 1) break;
      x = p;
    }
    if (x.querySelector('h1,h2,h3,article,main') || links(x) > 4 || textOf(x).length > 400) return null;
    return x;
  }
  // a picture or frame (maybe still loading) close to the label: wait for it before calling the slot empty
  function nearCreative(n) {
    for (let x = n, i = 0; x && x !== doc.body && i < 5; x = x.parentElement, i++)
      for (const m of x.querySelectorAll(CREATIVE)) {
        if (m.closest('[' + HIDDEN_ATTR + ']')) continue;
        if (m.matches('iframe,img') && !m.getAttribute('src') && !m.hasAttribute('srcdoc') && !m.hasAttribute('srcset')) continue;
        if (m.matches('iframe') && blockedUrls.has(m.src)) continue;
        return true;
      }
    return false;
  }
  function removed(n) {
    for (let x = n.closest('[' + HIDDEN_ATTR + ']'); x; x = x.parentElement && x.parentElement.closest('[' + HIDDEN_ATTR + ']'))
      if (x.getAttribute(HIDDEN_ATTR) !== 'slot') return true;
    return false;
  }
  function adPass() {
    adTimer = null;
    if (stopped || !ads) return;
    const now = Date.now();
    for (const [n, since] of labels) {
      if (!n.isConnected) {
        labels.delete(n);
        continue;
      }
      // already gone with an ad, a blocked request or a nag; a collapsed empty label box may still grow a creative
      if (removed(n)) {labels.delete(n);continue;}
      const kind = n.matches(CREATIVE_META) ? 'meta' : null;
      const root = adRoot(n, kind || adLabel(n)) || (kind ? soloRoot(n) : null);
      if (root) {
        hide(root, 'ad');
        labels.delete(n);
      } else if (!n.closest('[' + HIDDEN_ATTR + ']') && now - since >= (nearCreative(n) ? 2500 : 0) && n.matches(CONTAINERS) && !n.closest(NO_ANCESTOR) && vacant(n)) {
        // the label stands alone: an empty slot (blocked creative), collapse it the usual way
        collapseUp(n, 'slot');
      }
    }
    if (slots.size && now - lastRecheck > 1500) {
      lastRecheck = now;
      recheck();
    }
    if (labels.size && now - started < 600000) scheduleAd([...labels.values()].some((t) => now - t < 10000) ? 400 : 1200);
  }
  function scheduleAd(delay = 250) {
    if (!adTimer && !stopped && ads) adTimer = later(w, adPass, delay);
  }

  // WP group portals (wp.pl, money.pl, o2.pl, pudelek.pl, sportowefakty...) give every ad slot one class name,
  // random per page load, published in window.__INIT_CONFIG__.randvar. Read it from the inline config script.
  let slotClass = null,
    slotTries = 0;
  const readScripts = new WeakSet();
  function findSlotClass() {
    if (slotClass || slotTries > 60) return;
    if(scrollFriendly&&Date.now()-lastSlotSearch<1500)return;lastSlotSearch=Date.now();
    slotTries++;
    for (const sc of doc.querySelectorAll('script:not([src])')) {
      // an inline script's text does not change once parsed: read each one once, not every 1.5 s for 90 s
      if (readScripts.has(sc)) continue;
      const t = sc.textContent;
      if (t.length < 100) continue;
      readScripts.add(sc);
      if (!t.includes('randvar')) continue;
      const m = /"randvar"\s*:\s*"([A-Za-z][\w-]{5,40})"/.exec(t);
      if (!m) continue;
      slotClass = m[1];
      for (const el of [...doc.getElementsByClassName(slotClass)]) hide(el, 'ad');
      return;
    }
  }

  function inspect(n) {
    if (!n.matches) return;
    if(hidden.has(n)){if(hidden.get(n)[2]==='slot'&&n.isConnected)slots.add(n);return;}
    if (slotClass && n.classList && n.classList.contains(slotClass) && !n.matches('html,body,main')) return hide(n, 'ad');
    const kind = !labels.has(n) && adLabel(n);
    if (kind) {
      const root = adRoot(n, kind) || (kind === 'meta' ? soloRoot(n) : null);
      if (root) return hide(root, 'ad');
      // a lone label in an empty box collapses right away below; next to a loading creative it waits
      if (kind === 'meta' || kind === 'pseudo' || nearCreative(n)) {
        labels.set(n, Date.now());
        scheduleAd();
        return;
      }
      labels.set(n, Date.now());
    }
    if (!n.matches(CONTAINERS) || n.closest(NO_ANCESTOR)) return;
    if (!n.matches(SLOT_SELECTORS) && !(n.childElementCount === 0 && label(textOf(n))) && !pseudo(n)) return;
    if (!vacant(n)) return;
    collapseUp(n, 'slot');
  }

  function recheck() {
    if(stopped)return;
    for(const n of slots){
      if(!n.isConnected){slots.delete(n);continue;}
      const empty=vacant(n);
      if(!empty)for(const l of labels.keys())if(n.contains(l))labels.set(l,Date.now());
      const still = empty && (n.matches(SLOT_SELECTORS) || n.querySelector(SLOT_SELECTORS) || label(textOf(n)) || [n, ...n.querySelectorAll(CONTAINERS)].some(pseudo) || n.querySelector('[' + HIDDEN_ATTR + ']'));
      if (!still) unhide(n);
    }
  }

  function scan() {
    timer = null;
    if (stopped) return;
    if (ads) findSlotClass();
    for(const n of slots)if(!n.isConnected)slots.delete(n);
    for(const n of labels.keys())if(!n.isConnected)labels.delete(n);
    // Include pending roots in the time budget, not only their descendants.
    // The classification/collapse logic remains unchanged.
    const clock=()=>w.performance?.now?.()??Date.now(),limit=clock()+(scrollFriendly?4:12);
    let work=0;
    while(pending.size||dirty.size||walkers.length){
      if(work++>0&&clock()>=limit)break;
      if(dirty.size&&(work%3===1||!pending.size&&!walkers.length)){const n=dirty.values().next().value;dirty.delete(n);if(n.isConnected)inspect(n);}
      else if(pending.size&&(work%2===1||!walkers.length)){
        const n=pending.values().next().value;pending.delete(n);
        if(n.isConnected){
          const wait=(nextRootScan.get(n)||0)-Date.now();
          if(scrollFriendly&&(wait>0||walkers.some(entry=>entry.root===n))){pending.add(n);if(!walkers.length&&!dirty.size)break;}
          else {inspect(n);walkers.push({root:n,walker:doc.createTreeWalker(n,1)});if(scrollFriendly)nextRootScan.set(n,Date.now()+750);}
        }
      }else{
        const entry=walkers[0];if(!entry.root.isConnected){walkers.shift();continue;}
        const n=entry.walker.nextNode();if(n)inspect(n);else walkers.shift();
      }
    }
    if(scrollFriendly)scheduleBlocked();else retryBlocked();
    if (labels.size) scheduleAd();
    if (walkers.length||pending.size||dirty.size) timer = later(w, scan, scrollFriendly?(walkers.length||dirty.size?32:150):16);
  }
  function enqueue(n,subtree=true) {
    if (!ads || stopped || !n?.matches) return;
    if(!scrollFriendly||subtree){
      // Coalesce overlapping queued roots; active traversals are not restarted.
      if(scrollFriendly){for(let p=n.parentElement;p;p=p.parentElement)if(pending.has(p)){dirty.add(n);if(!timer)timer=later(w,scan,90);return;}
        for(const root of pending)if(root!==n&&n.contains(root))pending.delete(root);}
      pending.add(n);
    }else dirty.add(n);
    if (!timer) timer = later(w, scan, 90);
  }

  // --- blocked request collapse -------------------------------------------------------------
  function absolute(u) {
    try {
      return new URL(u, doc.baseURI).href;
    } catch {
      return '';
    }
  }
  // Match a whole batch using one DOM query, preserving the original per-URL processing order.
  function collapseBatch(urls){
    const matches=new Map(),done=new Set();
    if(!urls.length)return done;
    const wanted=new Set(urls);
    for(const el of doc.querySelectorAll('iframe[src],frame[src],img,embed[src],object[data],video,audio,source[src],input[type=image]')){
      const src=el.currentSrc||el.getAttribute('src')||el.getAttribute('data')||'';
      if(!src)continue;
      const url=absolute(src);
      if(!wanted.has(url))continue;
      const node=el.matches('source')?el.parentElement:el;
      if(!node)continue;
      if(!matches.has(url))matches.set(url,[]);
      matches.get(url).push(node);
    }
    for(const url of urls)for(const el of matches.get(url)||[]){
      if(hidden.has(el))continue;
      if(el.matches('video,audio'))hide(el,'blocked');
      else collapseUp(el,'blocked');
      done.add(url);
    }
    return done;
  }
  function retryBlocked(){
    const now=Date.now(),urls=[];
    for(const [url,time] of blockedUrls)if(now-time>15000)blockedUrls.delete(url);else urls.push(url);
    for(const url of collapseBatch(urls))blockedUrls.delete(url);
  }
  function scheduleBlocked(delay=160){
    if(stopped||!blockedUrls.size||blockedTimer!==null)return;
    blockedTimer=later(w,()=>{blockedTimer=null;if(!stopped)retryBlocked();},delay);
  }
  function collapse(urls){
    if(!ads||stopped)return;
    const batch=[...new Set([].concat(urls).filter(u=>typeof u==='string'&&/^https?:/.test(u)))];
    if(scrollFriendly){const now=Date.now();for(const u of batch)blockedUrls.set(u,now);scheduleBlocked(60);return;}
    const done=collapseBatch(batch),now=Date.now();
    for(const u of batch)if(!done.has(u))blockedUrls.set(u,now);
  }

  // --- cookie banners nobody wrote a rule for -----------------------------------------------
  function visible(el) {
    if (jsdom) return el.style.display !== 'none' && !el.hidden;
    if (!el.getClientRects().length) return false;
    const s = w.getComputedStyle(el);
    return s.visibility !== 'hidden' && Number(s.opacity) > 0.05;
  }
  function buttonText(b) {
    return (b.innerText || b.textContent || b.value || b.getAttribute('aria-label') || '')
      .replace(/[✀-➿\u{1f300}-\u{1faff}✓✔×→›»!.]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }
  function fixedRoot(el) {
    if (jsdom) return el;
    let best = null;
    for (let n = el; n && n !== doc.body && n !== doc.documentElement; n = n.parentElement) {
      const s = w.getComputedStyle(n);
      if (s.position === 'fixed' || s.position === 'sticky' || n.matches('dialog,[role=dialog],[role=alertdialog]')) best = n;
    }
    return best;
  }
  function candidates() {
    const set = new Set(doc.querySelectorAll(KNOWN_BANNERS));
    if (!jsdom && doc.body) {
      const W = w.innerWidth,
        H = w.innerHeight;
      for (const [x, y] of [
        [0.5, 0.92],
        [0.5, 0.5],
        [0.5, 0.08],
        [0.15, 0.9],
        [0.85, 0.9],
      ]) {
        const top = doc.elementFromPoint(W * x, H * y);
        const root = top && fixedRoot(top);
        if (root) set.add(root);
      }
    }
    return [...set];
  }
  function consentPass() {
    consentTimer = null;
    if (!cookies || stopped || clicks >= 4 || Date.now() - started > 60000) return;
    lastConsent=Date.now();
    const want = mode === 'reject' ? REJECT_BUTTON : ACCEPT_BUTTON;
    for (const box of candidates()) {
      if (!visible(box)) continue;
      const text = textOf(box);
      if (text.length > 6000 || !CONSENT_TEXT.test(text)) continue;
      const buttons = [...box.querySelectorAll('button,[role=button],a[href="#"],a[role=button],a:not([href]),input[type=button],input[type=submit]')].filter(
        (b) => visible(b) && !b.disabled,
      );
      let target = buttons.find((b) => want.test(buttonText(b)));
      // "reject" mode falls back to accept when the banner has no reject option, so the page is usable
      if (!target && mode === 'reject') target = buttons.find((b) => ACCEPT_BUTTON.test(buttonText(b)));
      if (target && !target.__myhromeClicked) {
        target.__myhromeClicked = true;
        clicks++;
        target.click();
        try {
          options.onActivity?.();
        } catch {}
        try {
          options.onConsent?.();
        } catch {}
        w.setTimeout(unlockScroll, 600);
        w.setTimeout(unlockScroll, 2000);
      }
    }
  }
  function scheduleConsent(delay = 400) {
    if (!cookies || stopped || consentTimer || clicks>=4 || Date.now()-started>60000) return;
    // Mutations on a feed must not run a full banner search every 400 ms.
    if(scrollFriendly)delay=Math.max(delay,1800-(Date.now()-lastConsent));
    consentTimer = scrollFriendly?later(w,consentPass,delay):w.setTimeout(consentPass, delay);
  }

  // --- ad interstitials ---------------------------------------------------------------------
  let skipped = false,
    interstitialTimer = null;
  function skipInterstitial() {
    if (skipped || !ads || stopped || jsdom || w.top !== w || !doc.body || Date.now() - started > 30000) return;
    if(scrollFriendly&&Date.now()-lastInterstitial<1800)return;lastInterstitial=Date.now();
    // An interstitial is a one-screen page (countdown, creative, skip link). On a long page the innerText below
    // would lay out and serialize the whole document every 1.8 s for 30 s while the user scrolls it.
    if (doc.documentElement.scrollHeight > w.innerHeight * 4) return;
    const text = (doc.body.innerText || '').slice(0, 5000);
    if (!INTERSTITIAL.test(text) || !/reklam|advert|anzeige|werbung|sponsor/i.test(text)) return;
    for (const b of doc.querySelectorAll('a[href],button,[role=button],[role=link]')) {
      if (!visible(b) || !SKIP_BUTTON.test(buttonText(b))) continue;
      skipped = true;
      try {
        options.onActivity?.();
      } catch {}
      b.click();
      return;
    }
  }

  // --- nag overlays and scroll locks ----------------------------------------------------------
  function bigOverlay() {
    if (jsdom || !doc.body) return null;
    const W = w.innerWidth,
      H = w.innerHeight;
    const top = doc.elementFromPoint(W / 2, H / 2);
    const root = top && fixedRoot(top);
    if (!root) return null;
    const r = root.getBoundingClientRect();
    if (r.width * r.height < W * H * 0.35) return null;
    return root;
  }
  function unlockScroll() {
    if (stopped || jsdom || !doc.body) return;
    if (bigOverlay()) return;
    for (const n of [doc.documentElement, doc.body]) {
      const s = w.getComputedStyle(n);
      if (/hidden|clip/.test(s.overflowY) && doc.documentElement.scrollHeight > w.innerHeight + 40) {
        n.style.setProperty('overflow-y', 'auto', 'important');
        n.style.setProperty('overflow-x', 'hidden', 'important');
      }
      if (n === doc.body && s.position === 'fixed' && doc.body.scrollHeight > w.innerHeight + 40) n.style.setProperty('position', 'static', 'important');
    }
  }
  function nagPass() {
    nagTimer = null;
    // a video in fullscreen (and our own player frame) is never a nag
    if (!ads || stopped || jsdom || doc.fullscreenElement) return;
    const root = bigOverlay();
    if (!root || root.querySelector('video,canvas') || root.matches('[' + HIDDEN_ATTR + ']')) return unlockScroll();
    const text = textOf(root);
    if (text.length > 3000) return;
    const isConsent = CONSENT_TEXT.test(text) && /cookie|ciastecz|rodo|consent|zgod/i.test(text);
    if (!NAG_TEXT.test(text) && !isConsent) return;
    if (isConsent && cookies) {
      scheduleConsent(0);
      return;
    }
    hide(root, 'nag');
    // dimmed backdrops left behind
    for (const el of doc.body.children) {
      if (el === root || hidden.has(el)) continue;
      const s = w.getComputedStyle(el);
      if (s.position !== 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width >= w.innerWidth * 0.9 && r.height >= w.innerHeight * 0.9 && textOf(el).length < 40) hide(el, 'nag');
    }
    unlockScroll();
  }
  function scheduleNag(delay = 700) {
    if (!ads || stopped || nagTimer || jsdom) return;
    nagTimer = later(w, nagPass, delay);
  }

  let observer;
  const STATE_ATTRS = ['class', 'id', 'style', 'hidden', 'open'];
  let states = new WeakMap();
  function seenState(n) {
    if (n.nodeType !== 1) return false;
    const sig = STATE_ATTRS.map((a) => n.getAttribute(a)).join('\u0001');
    let set = states.get(n);
    if (!set) states.set(n, (set = new Set()));
    if (set.has(sig)) return true;
    if (set.size < 16) set.add(sig);
    return false;
  }
  const delayedRecheck=()=>{if(scrollFriendly)later(w,recheck,0);else recheck();};
  // stylesheets that arrived late can change how known states look: inspect them again after load
  const onLoad=()=>{states=new WeakMap();if(!scrollFriendly)enqueue(doc.body);delayedRecheck();},onShow=()=>enqueue(doc.body),onResourceLoad=e=>e.target?.matches?.('img,iframe')&&labels.size&&scheduleAd();
  function start() {
    if (stopped) return;
    if (ads) {
      pending.add(doc.body);
      scan();
    }
    scheduleConsent(cookies ? 1500 : 0);
    observer = new w.MutationObserver((rs) => {
      for (const r of rs) {
        if (r.type === 'attributes' && (r.attributeName === HIDDEN_ATTR || (r.attributeName === 'style' && hidden.has(r.target)))) {
          // the page rewrote the style or our mark of something we removed: put it back
          const old = hidden.get(r.target);
          if (old && old[2] !== 'slot') {
            if (r.target.style.getPropertyValue('display') !== 'none' || r.target.style.getPropertyPriority('display') !== 'important') r.target.style.setProperty('display', 'none', 'important');
            if (r.target.getAttribute(HIDDEN_ATTR) !== old[2]) r.target.setAttribute(HIDDEN_ATTR, old[2]);
          }
          continue;
        }
        // An element flipping between attribute states it already had (sticky header "scrolled", carousel
        // "active", tickers) needs no new subtree walk: each state was inspected the first time it appeared.
        if (r.type === 'attributes' && STATE_ATTRS.includes(r.attributeName) && seenState(r.target)) continue;
        if (r.addedNodes.length) {for (const n of r.addedNodes) enqueue(n.nodeType === 1 ? n : n.parentElement,n.nodeType===1);if(scrollFriendly)enqueue(r.target,false);}
        else {const n=r.target.nodeType===1?r.target:r.target.parentElement;enqueue(n,!scrollFriendly||r.type==='attributes'&&['class','id','style','hidden','open'].includes(r.attributeName));if(scrollFriendly&&r.type==='attributes')enqueue(n,false);}
      }
      if (Date.now() - started > 1200) scheduleConsent();
      scheduleNag();
      if (!skipped && Date.now() - started < 30000 && !interstitialTimer) interstitialTimer = later(w, () => ((interstitialTimer = null), skipInterstitial()), 0);
    });
    observer.observe(doc.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
      attributeFilter: ['class', 'id', 'style', 'src', 'hidden', 'open', HIDDEN_ATTR],
    });
    w.addEventListener('load', onLoad);
    w.addEventListener('pageshow', onShow);
    doc.addEventListener('load', onResourceLoad,true);
    for (const t of [1500, 4000, 8000, 15000]) timers.push(w.setTimeout(() => (scheduleNag(0), delayedRecheck()), t));
    for (const t of [0, 300, 900, 2000]) timers.push(scrollFriendly?later(w,skipInterstitial,t):w.setTimeout(skipInterstitial,t));
  }
  if (doc.body) start();
  else doc.addEventListener('DOMContentLoaded', start, { once: true });

  const stop = () => {
    stopped = true;
    observer?.disconnect();
    w.clearTimeout(timer);
    w.clearTimeout(consentTimer);
    w.clearTimeout(nagTimer);
    w.clearTimeout(adTimer);
    w.clearTimeout(blockedTimer);
    w.clearTimeout(interstitialTimer);
    timers.forEach((t) => w.clearTimeout(t));
    w.removeEventListener('load',onLoad);w.removeEventListener('pageshow',onShow);doc.removeEventListener('load',onResourceLoad,true);doc.removeEventListener('DOMContentLoaded',start);
    slots.clear();pending.clear();dirty.clear();labels.clear();blockedUrls.clear();walkers=[];
  };
  stop.collapse = collapse;
  stop.consent = () => scheduleConsent(0);
  stop.unlock = unlockScroll;
  return stop;
}

module.exports = { startCleanup, ACCEPT_BUTTON, REJECT_BUTTON, CONSENT_TEXT };
