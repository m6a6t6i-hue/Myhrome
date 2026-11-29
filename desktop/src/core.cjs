'use strict';
const { tr } = require('./i18n.cjs');
const hosts = ['doubleclick.net','googlesyndication.com','googleadservices.com','adnxs.com','taboola.com','outbrain.com','criteo.com','adsrvr.org','scorecardresearch.com','adform.net','smartadserver.com','rubiconproject.com','pubmatic.com','openx.net','casalemedia.com','gemius.pl','adservice.google.com'];
function httpURL(value) {
  if (typeof value !== 'string' || value.length > 32768 || /[\r\n\x00]/.test(value)) return null;
  try { const u = new URL(value); return ['http:','https:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
}
function address(value, engine = 'https://www.google.com/search?q=') {
  const s = String(value ?? '').trim(); if (!s || s.length > 16000) return null;
  if (/^https?:\/\//i.test(s)) return httpURL(s);
  const local = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?(?:\/|$)/i.test(s);
  if (/^[a-z][a-z\d+.-]*:/i.test(s) && !local) return null;
  if (!/\s/.test(s) && (local || /^(?:[^\s/]+\.)+[^\s/]+/.test(s))) return httpURL((local ? 'http://' : 'https://') + s);
  return engine + encodeURIComponent(s);
}
function mediaKind(url, mime = '') {
  const u = httpURL(url); if (!u) return null;
  const p = new URL(u).pathname.toLowerCase(); mime = String(mime).toLowerCase().split(';')[0];
  if (/\.(m3u8|mpd)$/.test(p) || /mpegurl|dash\+xml/.test(mime)) return 'stream';
  if (/\.(m4s|ts|m4v\.seg)$/.test(p) || /mp2t/.test(mime)) return null;
  if (/\.(mp3|m4a|aac|flac|wav|ogg|opus)$/.test(p) || mime.startsWith('audio/')) return 'audio';
  if (/\.(mp4|webm|mov|mkv|m4v)$/.test(p) || mime.startsWith('video/')) return 'video';
  return null;
}
function blocked(url) { try { const h = new URL(url).hostname.toLowerCase(); return hosts.some(x => h === x || h.endsWith('.'+x)); } catch { return false; } }
function nameFor(url) {
  try {
    let s = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'media');
    s = s.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120) || 'media';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)) s = '_' + s;
    return s;
  } catch { return 'media'; }
}
function hlsManifest(text, base) {
  if (!String(text).trimStart().startsWith('#EXTM3U')) throw Error(tr('Nieprawidłowy manifest HLS.'));
  for(const line of text.split(/\r?\n/))if(/^#EXT-X-(?:SESSION-)?KEY\s*:/i.test(line)&&!/METHOD\s*=\s*NONE(?:,|\s|$)/i.test(line))throw Error(tr('Ten strumień jest szyfrowany. Zapis jest niedostępny.'));
  const lines = text.split(/\r?\n/).map(x => x.trim()); const variants = []; const nested = []; let duration = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]; if (line.startsWith('#EXTINF:')) duration += Number.parseFloat(line.slice(8)) || 0;
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const target = lines.slice(i+1).find(x => x && !x.startsWith('#')); if (!target) continue;
      const url = httpURL(new URL(target, base).href); if (!url) throw Error(tr('Nieobsługiwany adres wariantu.'));
      const resolution = /RESOLUTION=(\d+)x(\d+)/i.exec(line);
      variants.push({url, label: resolution ? resolution[2]+'p' : tr('Wariant ')+(variants.length+1), bandwidth:Number(/BANDWIDTH=(\d+)/i.exec(line)?.[1]||0)}); nested.push(url);
    }
    if (/^#EXT-X-MEDIA:/i.test(line)) { const u = /URI="([^"]+)"/.exec(line); if (u) { const url = httpURL(new URL(u[1], base).href); if (url) nested.push(url); } }
  }
  return {variants:variants.sort((a,b)=>b.bandwidth-a.bandwidth), nested, duration, live:!variants.length && !lines.includes('#EXT-X-ENDLIST')};
}
function cookieLines(cookies) {
  return cookies.filter(c=>/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(c.name)&&!/[\r\n;]/.test(c.value||'')&&!/[\r\n;]/.test(c.domain||'')&&!/[\r\n;]/.test(c.path||''))
    .map(c=>`${c.name}=${c.value}; domain=${c.domain}; path=${c.path||'/'};${c.secure?' secure;':''}`).join('\n');
}
// Tracking parameters removed from addresses before they load (campaign tags, click ids, mail and share trackers).
const TRACKING = new Set(['utm_source','utm_medium','utm_campaign','utm_term','utm_content','utm_id','utm_name','utm_brand','utm_social','utm_social-type','utm_reader','utm_place','utm_pubreferrer','utm_swu','utm_viz_id','fbclid','gclid','gclsrc','dclid','gbraid','wbraid','msclkid','mc_eid','mc_cid','yclid','ysclid','twclid','ttclid','li_fat_id','igshid','igsh','_hsenc','_hsmi','__hssc','__hstc','__hsfp','hsctatracking','mkt_tok','oly_anon_id','oly_enc_id','rb_clickid','s_cid','vero_id','vero_conv','wickedid','_openstat','epik','srsltid','_ga','_gl','cmpid','sc_cid','at_medium','at_campaign','ref_src','ref_url','trk','trkcampaign','spm_id_from','vgo_ee']);
const SITE_TRACKING = [[/(^|\.)(youtube\.com|youtu\.be|spotify\.com)$/, ['si','pp','feature']],[/(^|\.)(x\.com|twitter\.com)$/, ['s','t']],[/(^|\.)instagram\.com$/, ['ig_rid','ig_mid']],[/(^|\.)facebook\.com$/, ['__tn__','__cft__[0]','mibextid','rdid','share_url']],[/(^|\.)linkedin\.com$/, ['trackingId','refId','lipi']],[/(^|\.)tiktok\.com$/, ['_r','_t','is_from_webapp','sender_device']]];
function stripTracking(value) {
  const href = httpURL(value);
  if (!href) return value;
  const u = new URL(href);
  if (!u.search) return href;
  const extra = SITE_TRACKING.filter(([re]) => re.test(u.hostname)).flatMap(([, list]) => list);
  // filter the raw pairs so the rest of the query keeps its exact encoding
  const parts = u.search.slice(1).split('&');
  const keep = parts.filter((part) => {
    let key = part.split('=')[0];
    try {
      key = decodeURIComponent(key.replace(/\+/g, ' '));
    } catch {}
    return !(TRACKING.has(key.toLowerCase()) || /^utm_/i.test(key) || extra.includes(key));
  });
  if (keep.length === parts.length) return href;
  u.search = keep.length ? '?' + keep.join('&') : '';
  return u.href;
}
module.exports = { stripTracking,httpURL,address,mediaKind,blocked,nameFor,hosts,hlsManifest,cookieLines};
