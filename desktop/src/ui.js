"use strict";
const $ = (id) => document.getElementById(id),
  api = window.myhrome;
let state,
  rows = [],
  scanId = 0,
  toastTimer,
  scanTimer;
const selections = new Map();
let lastShown = "";
translateDom(document.body);
if (navigator.language && !/^pl/i.test(navigator.language)) document.documentElement.lang = "en";
const paths = {
  folderSettings: "M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11H3V7ZM7 12h3m4 0h3m-7-2v4M7 16h6m4 0h1m-5-2v4",
  plus: "M12 5v14M5 12h14",
  back: "m15 18-6-6 6-6",
  forward: "m9 18 6-6-6-6",
  reload: "M20 11a8 8 0 1 0-2 6M20 4v7h-7",
  home: "m3 10 9-7 9 7v10H3zM9 20v-7h6v7",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  history: "M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v6l4 2",
  sync: "M4 4h10a1.5 1.5 0 0 1 1.5 1.5V12a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 12V5.5A1.5 1.5 0 0 1 4 4ZM6 16h5m-2.5-2.5V16M18 9h2.5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H18a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1Zm.5 9.5h1.5M11 20h3l-1-1m1 1-1 1",
  leaf: "M20 3C9 2 3 8 5 15c3 8 14 7 15-12ZM5 21l10-12",
  shield: "m12 3 8 3v7c0 4-8 8-8 8s-8-4-8-8V6zM8 12l3 3 5-6",
  close: "m6 6 12 12M6 18 18 6",
  search: "M21 21l-6-6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  globe: "M21 12H3M12 3c5 5 5 13 0 18-5-5-5-13 0-18ZM21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  lock: "M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3",
  film: "M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4",
  audio: "M4 15v-3a8 8 0 0 1 16 0v3M4 13h3v7H4zM17 13h3v7h-3z",
  stop: "M6 6h12v12H6z",
  more: "M12 5.5h.01M12 12h.01M12 18.5h.01",
  priv: "M3.5 11h17M6.5 11l1.8-6.2h7.4l1.8 6.2M7.8 16.3m-2.7 0a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0M16.2 16.3m-2.7 0a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0M10.5 16h3",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", name === "more" ? "3" : "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(svg.namespaceURI, "path");
  p.setAttribute("d", paths[name] || paths.globe);
  svg.append(p);
  return svg;
}
document.querySelectorAll("[data-icon]").forEach((e) => e.append(icon(e.dataset.icon)));
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text, fn, cls = "secondary") {
  const n = node("button", text, cls);
  n.type = "button";
  n.onclick = fn;
  return n;
}
function entry(title, sub, open) {
  const n = node("div", null, "entry");
  n.append(open ? button(title, open, "file-name") : node("strong", title), node("small", sub));
  return n;
}
function error(message) {
  $("status").textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $("status").textContent = "";
  }, 7000);
}
const libraryQuery = {};let bookmarkFolder="";
async function cmd(c, a) {
  try {
    return await api.command(c, a);
  } catch (e) {
    error(e.message.replace(/^Error invoking remote method '[^']+': Error: /, ""));
    return null;
  }
}
function active() {
  return state?.tabs.find((t) => t.id === state.active);
}
function formatBytes(bytes) {
  return bytes >= 1073741824
    ? (bytes / 1073741824).toFixed(1) + " GB"
    : bytes >= 1048576
      ? (bytes / 1048576).toFixed(1) + " MB"
      : bytes >= 1024
        ? Math.round(bytes / 1024) + " KB"
        : bytes + " B";
}
function formatETA(seconds){const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;return h?h+" h "+m+" min":m?m+" min "+s+" s":s+" s";}
// tabs are kept as elements between updates, so they can grow in, shrink out and keep hover state
const tabEls = new Map(),groupEls=new Map();
// Use pointer capture rather than HTML DnD: Chromium's native drag loop can
// conflict with Electron's draggable title bar and can be cancelled by DOM updates.
let tabGesture=null,dropMark=null,suppressTabClick=false;
function clearTabDrop(){if(dropMark)dropMark.classList.remove("drop-center","drop-before","drop-after","drop-end");dropMark=null;}
function eligibleTab(id){const t=state?.tabs.find(a=>a.id===id);return !!t&&!t.priv&&!t.pinned&&!!t.url;}
function tabDropZone(x,y,source){
 const strip=$("tabs"),hit=document.elementFromPoint(x,y),el=hit?.closest(".tab,.tab-group-chip");
 if(el&&strip.contains(el)){
   if(el.classList.contains("tab-group-chip")){
     const t=state?.tabs.find(t=>t.groupName===el.dataset.group&&t.id!==source&&eligibleTab(t.id));
     return t?{el,target:t.id,zone:"center"}:null;
   }
   const target=Number(el.dataset.tabId);if(target===source||!eligibleTab(target)||el.classList.contains("leave"))return null;
   const r=el.getBoundingClientRect(),fraction=(x-r.left)/Math.max(1,r.width);
   return {el,target,zone:fraction<.24?"before":fraction>.76?"after":"center"};
 }
 if(hit&&(strip.contains(hit)||hit.closest("#new")))return {el:strip,target:null,zone:"end"};
 return null;
}
function finishTabDrag(commit=false,e=null){
 const g=tabGesture;if(!g)return;
 const drop=commit&&g.dragging&&eligibleTab(g.id)?tabDropZone(e.clientX,e.clientY,g.id):null;
 tabGesture=null;clearTabDrop();$("tabs").classList.remove("dragging-tabs");tabEls.get(g.id)?.classList.remove("drag-source");
 if(g.dragging){suppressTabClick=true;try{if(g.handle.hasPointerCapture(g.pointer))g.handle.releasePointerCapture(g.pointer);}catch{}}
 if(drop)cmd("tab-drop",{source:g.id,target:drop.target,zone:drop.zone});
}
function beginTabDrag(e,id,handle){
 if(e.button!==0||!e.isPrimary||!eligibleTab(id))return;
 tabGesture={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,handle,dragging:false};
}
window.addEventListener("pointerdown",()=>{finishTabDrag();suppressTabClick=false;},true);
window.addEventListener("pointermove",e=>{
 const g=tabGesture;if(!g||e.pointerId!==g.pointer)return;
 if(!(e.buttons&1)){finishTabDrag();return;}
 if(!g.dragging){
   if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<6)return;
   if(!eligibleTab(g.id)){finishTabDrag();return;}
   g.dragging=true;
   try{g.handle.setPointerCapture(g.pointer);}catch{}
   $("tabs").classList.add("dragging-tabs");tabEls.get(g.id)?.classList.add("drag-source");
 }
 e.preventDefault();const d=tabDropZone(e.clientX,e.clientY,g.id);
 if(d?.el===dropMark&&dropMark?.classList.contains("drop-"+d.zone))return;
 clearTabDrop();if(d){dropMark=d.el;d.el.classList.add("drop-"+d.zone);}
},true);
window.addEventListener("pointerup",e=>{if(tabGesture?.pointer===e.pointerId)finishTabDrag(true,e);},true);
window.addEventListener("pointercancel",e=>{if(tabGesture?.pointer===e.pointerId)finishTabDrag();},true);
window.addEventListener("lostpointercapture",e=>{if(tabGesture?.pointer===e.pointerId)finishTabDrag();},true);
window.addEventListener("blur",()=>finishTabDrag());
window.addEventListener("keydown",e=>{if(e.key==="Escape"&&tabGesture){finishTabDrag();e.preventDefault();}},true);
window.addEventListener("click",e=>{if(suppressTabClick&&e.detail!==0){suppressTabClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
function makeTab(id) {
  const el = node("div", null, "tab");
  el.dataset.tabId=String(id);
  const main = button("", () => cmd("select", id), "tab-main");
  main.addEventListener("pointerdown",e=>beginTabDrag(e,id,main));
  main.addEventListener("dragstart",e=>e.preventDefault());
  main.setAttribute("role", "tab");
  const close = button("", (e) => {
    e.stopPropagation();
    cmd("close", id);
  }, "tab-close");
  close.append(icon("close"));
  el.append(main, close);
  el.addEventListener("contextmenu",e=>{e.preventDefault();cmd("tab-menu",id);});
  el.addEventListener("auxclick", (e) => {
    if (e.button === 1) cmd("close", id);
  });
  el.addEventListener("mousedown", (e) => {
    if (e.button === 1) e.preventDefault();
  });
  return el;
}
function faviconOf(a) {
  if (a.loading) return node("span", null, "spin");
  if (a.priv) {
    const f = node("span", null, "fav");
    f.append(icon("priv"));
    return f;
  }
  if (a.favicon) {
    const img = node("img", null, "fav");
    img.src = a.favicon;
    img.alt = "";img.draggable=false;
    img.referrerPolicy = "no-referrer";
    img.onerror = () => img.replaceWith(letterOf(a));
    return img;
  }
  if (!a.url) {
    const f = node("span", null, "fav");
    f.append(icon("plus"));
    return f;
  }
  return letterOf(a);
}
function letterOf(a) {
  let host = "";
  try {
    host = new URL(a.url).hostname.replace(/^www\./, "");
  } catch {}
  return node("span", (host[0] || "•").toUpperCase(), "fav letter");
}
function renderTabs(s) {
  const strip = $("tabs"),
    seen = new Set(),seenGroups=new Set();
  let position=0;
  function place(el){const live=[...strip.children].filter(c=>!c.classList.contains("leave"));if(live[position]!==el)strip.insertBefore(el,live[position]||null);position++;}
  s.tabs.forEach((a, index) => {
    if(a.groupName&&!seenGroups.has(a.groupName)){
      const name=a.groupName,members=s.tabs.filter(t=>t.groupName===name);
      let header=groupEls.get(name);
      if(!header){header=button("",()=>cmd("tab-group-toggle",name),"tab-group-chip");header.addEventListener("contextmenu",e=>{e.preventDefault();e.stopPropagation();cmd("tab-group-menu",header.dataset.group);});header.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10"){e.preventDefault();cmd("tab-group-menu",header.dataset.group);}});groupEls.set(name,header);}
      header.textContent=(a.groupCollapsed?"▸ ":"▾ ")+name+" · "+members.length;
      header.dataset.group=name;header.title=name;header.setAttribute("aria-expanded",String(!a.groupCollapsed));seenGroups.add(name);place(header);
    }
    let el = tabEls.get(a.id);
    if (!el) {
      el = makeTab(a.id);
      tabEls.set(a.id, el);
      if (!s.reducedEffects) {
        el.classList.add("enter");
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("enter")));
      }
    }
    seen.add(a.id);
    el.classList.toggle("active", a.id === s.active);
    el.classList.toggle("priv", !!a.priv);
    el.classList.toggle("split-member", !!s.split?.includes(a.id));
    const main = el.firstChild,
      key = [a.loading, a.favicon, a.priv, !!a.url].join("|");
    main.draggable=false;
    main.classList.toggle('can-drag',eligibleTab(a.id));
    const title = (a.pinned?"📌 ":"")+(a.title || (a.url ? a.url : tr("Nowa karta")));
    if (main.dataset.key !== key) {
      main.dataset.key = key;
      main.replaceChildren(faviconOf(a), node("span", title, "ttl"));
    } else if (main.lastChild.textContent !== title) main.lastChild.textContent = title;
    main.title = title;
    main.setAttribute("aria-label", title);
    main.setAttribute("aria-selected", String(a.id === s.active));
    el.lastChild.setAttribute("aria-label", tr("Zamknij kartę ") + title);
    el.hidden=!!a.groupName&&a.groupCollapsed&&a.id!==s.active;
    el.classList.toggle("grouped",!!a.groupName);
    el.classList.toggle("group-end",!!a.groupName&&(a.groupCollapsed||s.tabs[index+1]?.groupName!==a.groupName));
    place(el);
  });
  for(const [name,el] of groupEls)if(!seenGroups.has(name)){el.remove();groupEls.delete(name);}
  for (const [id, el] of tabEls)
    if (!seen.has(id)) {
      tabEls.delete(id);
      if (s.reducedEffects) {
        el.remove();
        continue;
      }
      el.classList.add("leave");
      setTimeout(() => el.remove(), 220);
    }
}
function render(s) {
  const previous = state;
  state = s;
  $("recstop").hidden = !s.downloads.some((d) => d.status === "recording");
  const t = active();
  document.body.classList.toggle("low-motion", s.reducedEffects);
  document.documentElement.dataset.browserTheme=s.browserTheme||"classic";
  $("motion").setAttribute("aria-pressed", String(s.lowMotion));
  renderTabs(s);
  if(tabGesture&&(!eligibleTab(tabGesture.id)||!tabGesture.handle.isConnected||tabEls.get(tabGesture.id)?.hidden))finishTabDrag();
  // the address follows the page unless the user is typing something else into it
  const shown = t?.note ? "" : t?.url || "";
  if (document.activeElement !== $("address") || previous?.active !== s.active || $("address").value === lastShown) $("address").value = shown;
  lastShown = shown;
  $("address").placeholder = t?.note ? tr("Notatka") : tr("Wyszukaj lub wpisz adres");
  $("secure").replaceChildren(icon(t?.url.startsWith("https:") ? "lock" : "globe"));
  $("back").disabled = !s.canBack;
  $("forward").disabled = !s.canForward;
  $("reload").replaceChildren(icon(t?.loading ? "stop" : "reload"));
  $("count").textContent = t?.count || "";
  $("mcount").textContent = t?.media || "";
  $("shield").style.opacity = t?.allowed ? ".45" : "1";
  $("star").classList.toggle("on", s.bookmarks.some((x) => x.url === t?.url));
  $("star").hidden = !t?.url || !!t?.note;
  $("syncbtn").hidden = !t?.url || !!t?.priv;
  $("syncbtn").classList.toggle("on", !!t?.sync);
  $("syncbtn").title = t?.sync ? tr("Zsynchronizowano z ") + t.sync : tr("Synchronizuj kartę");
  document.body.classList.toggle("loading", !!t?.loading);
  // always there; a ring shows the progress of everything being downloaded
  const running = s.downloads.filter((d) => ["progress", "progressing", "queued", "paused"].includes(d.status));
  const dl = $("downloads");
  const known = running.filter((d) => d.total > 0);
  const share = known.length ? known.reduce((a, d) => a + d.received, 0) / known.reduce((a, d) => a + d.total, 0) : 0;
  const wasBusy = dl.classList.contains("busy");
  dl.classList.toggle("busy", running.length > 0);
  dl.classList.toggle("unknown", running.length > 0 && !known.length);
  dl.querySelector(".ring-arc").style.strokeDashoffset = String(100 - Math.round(Math.min(1, share) * 100));
  dl.title = running.length ? tr("Pobieranie: ") + (known.length ? Math.round(share * 100) + "%" : running.length + tr(" w toku")) : tr("Pobrane");
  if (wasBusy && !running.length) {
    dl.classList.remove("done");
    void dl.offsetWidth;
    dl.classList.add("done");
  }
  const panelVisible=!!s.panel||!!s.panelClosing;
  $("blend").style.right = panelVisible ? "340px" : "0";
  $("dcount").textContent = s.downloads.filter((d) => ["progress", "progressing", "queued", "paused"].includes(d.status)).length || "";
  $("side").hidden = !panelVisible;
  $("side").classList.toggle("closing",!!s.panelClosing);
  $("side").inert=!!s.panelClosing;
  $("homeview").style.right = panelVisible ? "340px" : "0";
  $("homeview").classList.toggle("error", !!t?.error);
  $("homeview").hidden = !!t?.url && !t?.error;
  $("home-message").textContent = t?.error || "";
  $("home-message").style.display = t?.error ? "block" : "none";
  $("insecure").hidden = !s.insecure;
  $("protection").textContent =
    s.shield === "lists"
      ? tr("Bez reklam, wyskakujących okien i pytań o cookies")
      : s.shield === "starter"
        ? tr("Podstawowe blokowanie aktywne")
        : tr("Przygotowuję filtry…");
  if (s.panel === "media" && (previous?.active !== s.active || previous?.panel !== "media")) {
    rows = [];
    clearTimeout(scanTimer);
    scanTimer = setTimeout(refreshMedia, 50);
  }
  if(!s.panelClosing)renderPanel();
  if(s.panel&&previous?.panel!==s.panel&&!s.reducedEffects){const b=$('sidebody');b.classList.remove('panel-change');void b.offsetWidth;b.classList.add('panel-change');}
}
async function refreshMedia() {
  const id = ++scanId;
  const result = await cmd("scan");
  if (id === scanId && Array.isArray(result)) {
    rows = result;
    if (state?.panel === "media") renderPanel();
  }
}
function renderTabSearch(body){
 const root=node("div",null,"tab-search-panel"),input=node("input",null,"find-input"),results=node("div");
 input.type="search";input.placeholder=tr("Tytuł lub adres");input.setAttribute("aria-label",tr("Szukaj kart"));input.maxLength=256;input.autocomplete="off";root.append(input,results);body.append(root);
 let serial=0,signature="",matches=[];
 async function refresh(force=false){
  if(!root.isConnected||state?.panel!=="tab-search")return;
  const key=JSON.stringify([input.value,state.active,state.tabs.map(t=>[t.id,t.title,t.url,t.priv])]);
  if(!force&&key===signature)return;signature=key;const n=++serial;
  matches=[];results.replaceChildren();
  const data=await cmd("tab-search",input.value);
  if(n!==serial||!root.isConnected||state?.panel!=="tab-search")return;
  matches=Array.isArray(data)?data:[];
  if(!matches.length){results.append(node("p",tr("Nic nie pasuje."),"muted"));return;}
  for(const item of matches)row(results,item.title||item.url||tr("Nowa karta"),item.url||null,item.active?"✓":"›",()=>cmd("tab-search-open",item.id));
 }
 root.refresh=()=>refresh();input.addEventListener("input",()=>refresh(true));
 input.addEventListener("keydown",e=>{if(e.key==="Enter"&&matches.length){e.preventDefault();cmd("tab-search-open",matches[0].id);}else if(e.key==="Escape"){e.preventDefault();cmd("panel","");}});
 input.focus();refresh(true);
}
function renderGroupEditor(body){
 const id=state.groupTarget,root=node("div",null,"tab-group-editor"),input=node("input",null,"find-input");
 if(id===null){body.append(node("p",tr("Karta nie jest już dostępna."),"muted"));return;}
 input.maxLength=40;input.value=state.groupRename||"";input.placeholder=tr("Nazwa grupy");input.setAttribute("aria-label",tr("Nazwa grupy"));input.autocomplete="off";
 root.dataset.target=String(id);root.dataset.rename=state.groupRename||"";root.append(input);
 const save=async()=>{if(!input.value.trim())return;const ok=await cmd("tab-group-save",{id,name:input.value});if(ok===false)error(tr("Nie można zapisać grupy."));};
 root.append(button(tr("Zapisz"),save));body.append(root);
 input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();save();}else if(e.key==="Escape")cmd("panel","");});input.focus();if(state.groupRename)input.select();
}
function downloadDetail(d){
  const labels={progress:tr("Zapisywanie"),progressing:tr("Pobieranie"),paused:tr("Wstrzymano"),queued:tr("W kolejce"),completed:tr("Gotowe"),cancelled:tr("Anulowano"),interrupted:tr("Przerwano")};
  const status=labels[d.status]||d.status;
  let detail=d.detail&&!["completed","cancelled","interrupted"].includes(d.status)?d.detail:status+" · "+formatBytes(d.received)+(d.total>0?" / "+formatBytes(d.total):"");
  if(Number.isFinite(d.speed)&&["progress","progressing"].includes(d.status))detail+=" · "+(d.speed/1000000).toLocaleString(document.documentElement.lang||undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+" MB/s";
  if(Number.isFinite(d.eta)&&d.eta>0)detail+=" · "+tr(d.etaStage?"Etap: ok.":"Pozostało ok.")+" "+formatETA(d.eta);
  return detail;
}
// What decides the layout of the download list; progress, speed and time left only change text and bars.
function downloadSig(list){return JSON.stringify(list.map(d=>[d.id,d.name,d.status,d.error||"",!!d.retryable,!!d.pausable,d.total>0]));}
// Progress ticks update the existing rows: rebuilding them under the cursor dropped :hover and made the row
// and its buttons flash on every tick.
function updateDownloads(body){
  const rows=new Map([...body.querySelectorAll("[data-dl]")].map(e=>[e.dataset.dl,e]));
  if(rows.size!==state.downloads.length)return false;
  for(const d of state.downloads){
    const e=rows.get(String(d.id));if(!e)return false;
    const small=e.querySelector(":scope>small"),text=downloadDetail(d);if(small&&small.textContent!==text)small.textContent=text;
    const bar=e.querySelector(":scope>progress");if(bar&&d.total>0){if(bar.max!==d.total)bar.max=d.total;if(bar.value!==d.received)bar.value=d.received;}
  }
  return true;
}
function renderPanel() {
  $("downloadFoldersShortcut").hidden=state?.panel!=="downloads";
  if (!state?.panel) {const b=$("sidebody");if(b.querySelector(".form-profile,.backup-panel,.tab-search-panel,.tab-group-editor"))b.replaceChildren();return;}
  const body = $("sidebody"),
    p = state.panel,
    t = active();
  $("side").classList.toggle("library-panel", p === "downloads" || p === "bookmarks");
  if(p==="tab-group"&&body.querySelector(".tab-group-editor")?.dataset.target===String(state.groupTarget)&&body.querySelector(".tab-group-editor")?.dataset.rename===(state.groupRename||""))return;
  if(p==="tab-search"&&body.querySelector(".tab-search-panel")){body.querySelector(".tab-search-panel").refresh?.();return;}
  if (p === "find" && body.querySelector(".find-input")) return;
  if(p==="form-profile"&&body.querySelector(".form-profile"))return;
  if(p==="backup"&&body.querySelector(".backup-panel"))return;
  if(p==="download-rules"&&body.querySelector(".download-rules-panel"))return;
  if(p==="sync-qr"&&body.querySelector(".sync-qr-panel"))return;
  // the about panel refreshes itself; state updates must not rebuild it
  if (p === "about" && body.querySelector(".about-head")) return;
  if (p === "sync" && body.dataset.tab === String(t?.id) && body.dataset.sync === String(t?.sync || "")) return;
  if (p === "settings" && document.activeElement?.tagName === "SELECT" && body.contains(document.activeElement)) return;
  // keep typing in the library search while state updates arrive
  if ((p === "bookmarks" || p === "history") && (document.activeElement?.classList?.contains("find-input")||body.querySelector(".bookmark-edit")) && body.contains(document.activeElement)) return;
  if(p==="downloads"&&body.dataset.dlSig===downloadSig(state.downloads)&&body.querySelector("[data-dl]")&&updateDownloads(body))return;
  delete body.dataset.dlSig;
  body.replaceChildren();
  $("sideTitle").textContent = {
    media: tr("Zapisz na później."),
    downloads: tr("Pobieranie"),
    bookmarks: tr("Zakładki"),
    history: tr("Historia"),
    shield: tr("Ochrona witryny"),
    find: tr("Znajdź na stronie"),
    "tab-search":tr("Szukaj kart"),
    "tab-group":tr(state.groupRename?"Zmień nazwę grupy":"Nowa grupa"),
    passwords: tr("Hasła"),
    settings: tr("Ustawienia"),
    "download-rules":tr("Katalogi pobierania"),
    about: tr("O Myhrome"),
    sync: tr("Synchronizuj kartę"),
    "sync-center":tr("Myhrome Sync"),
    "remote-tabs":tr("Karty z innych urządzeń"),
    "sync-qr":tr("Kod QR"),
    "form-profile":tr("Dane formularzy"),
    backup:tr("Kopia zapasowa"),
  }[p];
  if(p==="tab-search")renderTabSearch(body);
  if(p==="tab-group")renderGroupEditor(body);
  if (p === "settings") renderSettings(body);
  if(p==="download-rules")renderDownloadRules(body);
  if(p==="sync-center")renderSyncCenter(body);
  if(p==="remote-tabs")renderRemoteTabs(body);
  if(p==="sync-qr")renderPairQR(body);
  if(p==="form-profile")renderFormProfile(body);
  if(p==="backup")renderBackup(body);
  if (p === "about") renderAbout(body);
  if (p === "sync") renderSync(body, t);
  if (p === "passwords") {
    body.append(button(tr("Importuj hasła"),()=>cmd("import-passwords")));
    if (!state.passwords?.length) body.append(node("p", tr("Nie masz zapisanych haseł. Myhrome zapyta o zapis po zalogowaniu na stronie. Hasła są szyfrowane kontem Windows."), "muted"));
    for (const l of state.passwords || []) {
      const e = entry(new URL(l.origin).hostname, l.username || tr("(bez nazwy użytkownika)"));
      const actions = node("div", null, "actions");
      actions.append(
        button(tr("Kopiuj hasło"), () => cmd("copy-password", l.id)),
        button(tr("Usuń"), async () => await cmd("app-confirm",tr("Usunąć zapisane hasło dla ") + new URL(l.origin).hostname + "?") && cmd("delete-password", l.id)),
      );
      e.append(actions);
      body.append(e);
    }
  }
  if (p === "media") {
    const grab = node("div", null, "actions");
    grab.append(
      button(tr("Pobierz wideo z tej strony"), () => cmd("grab-page", "video"), "primary small"),
      button(tr("Pobierz dźwięk (MP3)"), () => cmd("grab-page", "audio")),
    );
    body.append(grab);
    body.append(node("p", tr("Najprościej: kliknij film prawym przyciskiem i wybierz Pobierz, Pełny ekran lub Nagraj."), "muted"));
    body.append(button(tr("Wyszukaj pliki i strumienie na stronie"), refreshMedia));
    if (!rows.length)
      body.append(node("p", tr("Uruchom odtwarzanie i ponów wyszukiwanie. Strona może udostępniać materiał jako plik lub strumień."), "muted"));
    for (const r of rows) {
      const e = entry(
        r.label ? `${r.name} · ${r.label}` : r.name,
        r.kind === "stream" ? tr("Strumień HLS / DASH") : r.kind === "audio" ? tr("Plik audio") : tr("Plik wideo"),
      );
      if (r.bytes > 0) e.append(node("small", formatBytes(r.bytes)));
      const field = node("label", null, "field");
      field.append(node("span", tr("Zapisz jako")));
      const select = node("select");
      select.setAttribute("aria-label", tr("Format dla ") + r.name);
      const options = [
        ["original", r.kind === "stream" ? tr("Wideo MP4 · bez kompresji") : tr("Plik oryginalny")],
        ...(state.ffmpeg
          ? [
              ["audio", tr("Tylko audio · AAC 192 kb/s")],
              ["mp3", tr("Tylko audio · MP3 320 kb/s")],
            ]
          : []),
      ];
      for (const [value, label] of options) {
        const option = node("option", label);
        option.value = value;
        select.append(option);
      }
      select.value = selections.get(r.url) || "original";
      select.onchange = () => selections.set(r.url, select.value);
      field.append(select);
      e.append(field);
      const actions = node("div", null, "actions");
      actions.append(
        button(
          tr("Zapisz"),
          () => {
            const mode = select.value;
            if (mode === "original" && r.kind !== "stream") cmd("download", r.url);
            else cmd("convert", { url: r.url, mode });
          },
          "primary small",
        ),
      );
      if (r.kind === "stream")
        actions.append(
          button(tr("Warianty jakości"), async () => {
            const result = await cmd("variants", r.url);
            if (Array.isArray(result)) {
              rows = result;
              renderPanel();
            }
          }),
        );
      e.append(actions);
      body.append(e);
    }
    body.append(
      node(
        "small",
        tr("Konwersja bitrate nie poprawia jakości źródła. Materiały DRM i transmisje na żywo są poza zakresem tej wersji."),
        "muted",
      ),
    );
  }
  if (p === "downloads") {
    if (!state.downloads.length) body.append(node("p", tr("Zapisane materiały pojawią się tutaj."), "muted"));
    else if (state.downloads.some((d) => ["completed", "cancelled", "interrupted"].includes(d.status))) body.append(button(tr("Wyczyść listę zakończonych"), () => cmd("forget-finished")));
    body.dataset.dlSig=downloadSig(state.downloads);
    for (const d of [...state.downloads].reverse()) {
      const open = d.status === "completed" ? () => cmd("open-download", d.id) : null;
      const e = entry(d.name, downloadDetail(d), open);
      e.dataset.dl=String(d.id);
      const finished = ["completed", "cancelled", "interrupted"].includes(d.status);
      if (finished) {
        const remove = button("", () => cmd("forget", d.id), "remove-entry");
        remove.title = tr("Usuń z listy");
        remove.setAttribute("aria-label", remove.title + " — " + d.name);
        remove.append(icon("close"));
        e.append(remove);
      } else {
        const bar = node("progress");
        bar.setAttribute("aria-label", tr("Postęp pobierania"));
        if (d.total > 0) {
          bar.max = d.total;
          bar.value = d.received;
        }
        e.append(bar);
      }
      if (d.error) e.append(node("p", d.error, "error"));
      const actions = node("div", null, "actions");
      if (d.status === "completed") {
        actions.append(button(tr("Pokaż w folderze"), () => cmd("reveal", d.id)));
        actions.append(button(tr("Usuń plik"), async () => await cmd("app-confirm",tr("Przenieść „") + d.name + tr("” do kosza?")) && cmd("delete-file", d.id)));
      } else if (["cancelled", "interrupted"].includes(d.status)) {if(d.retryable)actions.append(button(tr("Ponów"), () => cmd("retry-download", d.id)));}
      else {
        if (d.pausable) actions.append(button(d.status === "paused" ? tr("Wznów") : tr("Wstrzymaj"), () => cmd("pause", d.id)));
        actions.append(button(tr("Anuluj"), () => cmd("cancel", d.id)));
      }
      e.append(actions);
      body.append(e);
    }
  }
  if (p === "bookmarks" || p === "history") {
    if (p === "history") {const tools=node("div",null,"actions");tools.append(button(tr("Importuj historię"),()=>cmd("import-history")),button(tr("Eksportuj historię"),()=>cmd("export-history")));body.append(tools,button(tr("Przywróć zamkniętą kartę"), () => cmd("reopen-closed")),button(tr("Wyczyść historię"), () => cmd("clear-history")));}
    else {const tools=node("div",null,"actions");tools.append(button(tr("Importuj zakładki"),()=>cmd("import-bookmarks")),button(tr("Eksportuj zakładki"),()=>cmd("export-bookmarks")));body.append(tools);}
    const search = node("input");
    search.className = "find-input";
    search.placeholder = p === "history" ? tr("Szukaj w historii") : tr("Szukaj w zakładkach");
    search.value = libraryQuery[p] || "";
    const folders=node("select");if(p==="bookmarks"){for(const f of ["",...new Set(state.bookmarks.flatMap(x=>{const parts=(x.folder||"").split("/").filter(Boolean);return parts.map((_,i)=>parts.slice(0,i+1).join("/"));}).sort())].filter((x,i,a)=>a.indexOf(x)===i)){const o=node("option",f||tr("Wszystkie foldery"));o.value=f;folders.append(o);}folders.value=bookmarkFolder;if(folders.selectedIndex<0){bookmarkFolder="";folders.value="";}body.append(folders);}
    const list = node("div");
    list.style.cssText = "display:grid;gap:13px";
    const fill = () => {
      libraryQuery[p] = search.value;
      const q = search.value.trim().toLowerCase();
      list.replaceChildren();
      let n = 0;
      for (const r of state[p]) {
        if(p==="bookmarks"&&bookmarkFolder&&(r.folder||"")!==bookmarkFolder&&!(r.folder||"").startsWith(bookmarkFolder+"/"))continue;
        if (q && !(r.title || "").toLowerCase().includes(q) && !r.url.toLowerCase().includes(q)) continue;
        if (++n > (p === "bookmarks" ? Number.MAX_SAFE_INTEGER : 300)) break;
        const e = entry(r.title || r.url, r.url+(p==="bookmarks"&&r.folder?" · "+r.folder:""), p==="bookmarks" ? () => cmd("open", r.url) : null);
        const actions = node("div", null, "actions");
        actions.append(button(tr("Otwórz"), () => cmd("open", r.url)), button(tr("Usuń"), () => cmd(p === "history" ? "forget-history" : "forget-bookmark", r.url)));
        if(p==="bookmarks")actions.append(button(tr("Edytuj"),()=>{if(e.querySelector(".bookmark-edit"))return;const edit=node("div",null,"bookmark-edit");const title=node("input"),folder=node("input");title.value=r.title||r.url;folder.value=r.folder||"";title.placeholder=tr("Nazwa zakładki");folder.placeholder=tr("Folder / Podfolder");title.setAttribute("aria-label",tr("Nazwa zakładki"));folder.setAttribute("aria-label",tr("Folder"));title.className=folder.className="find-input";edit.append(title,folder,button(tr("Zapisz"),()=>{edit.remove();cmd("edit-bookmark",{url:r.url,title:title.value,folder:folder.value});}),button(tr("Anuluj"),()=>edit.remove()));e.append(edit);title.focus();}));
        e.append(actions);
        list.append(e);
      }
      if (!n) list.append(node("p", q ? tr("Nic nie pasuje.") : tr("Brak zapisanych pozycji."), "muted"));
    };
    search.oninput = fill;
    folders.onchange=()=>{bookmarkFolder=folders.value;fill();};
    body.append(search, list);
    fill();
  }
  if (p === "shield") {
    const badge = node("div", null, "media-label");
    badge.append(
      icon("shield"),
      node("span", state.shield === "lists" ? tr("Reklamy, trackery, cookies, powiadomienia i nakładki") : tr("Filtry podstawowe")),
    );
    body.append(badge);
    const card = entry(t?.url ? new URL(t.url).hostname : tr("Nowa karta"), tr("Zablokowane żądania na bieżącej stronie"));
    card.prepend(node("span", String(t?.count || 0), "stat"));
    body.append(card);
    if (t?.url)
      body.append(button(t.allowed ? tr("Włącz ochronę tej strony") : tr("Wyłącz ochronę tej strony"), () => cmd("toggle-site"), "primary"));
    body.append(
      button(
        state.consentMode === "reject" ? tr("Zgody cookies: odrzucaj (tylko niezbędne)") : tr("Zgody cookies: akceptuj w tle"),
        () => cmd("consent-mode"),
      ),
    );
    if (t?.url)
      body.append(button(state.manual ? tr("Na tej stronie: obsługuj cookies automatycznie") : tr("Na tej stronie: pokaż okno cookies"), () => cmd("cookies")));
    body.append(
      button(tr("Aktualizuj listy filtrów"), async () => {
        const b = body.lastElementChild;
        b.disabled = true;
        await cmd("refresh-lists");
        b.disabled = false;
      }),
    );
    body.append(
      node(
        "p",
        tr("Blokowanie sieciowe, filtry wyglądu, reguły skryptów, automatyczne zgody cookies i zwijanie pustych miejsc po reklamach. Gdy strona działa źle, wyłącz ochronę tylko dla niej."),
        "muted",
      ),
    );
  }
  if (p === "find") {
    const input = node("input", null, "find-input");
    input.placeholder = tr("Wpisz szukany tekst");
    input.setAttribute("aria-label", tr("Znajdź na stronie"));
    input.oninput = () => cmd("find", input.value);
    body.append(input);
    setTimeout(() => input.focus(), 50);
  }
}
// --- settings and about ---------------------------------------------------------------
function group(body, title) {
  body.append(node("div", title, "group"));
  const card = node("div", null, "card");
  body.append(card);
  return card;
}
function row(card, title, hint, right, onclick) {
  const r = node(onclick ? "button" : "div", null, "row");
  if (onclick) {
    r.type = "button";
    r.onclick = onclick;
  }
  const t = node("span", null, "t");
  t.append(node("b", title));
  if (hint) t.append(node("small", hint));
  r.append(t);
  if (right != null) r.append(typeof right === "string" ? node("span", right, "v") : right);
  card.append(r);
  return r;
}
function choice(card, title, options, value, set) {
  const sel = node("select");
  sel.setAttribute("aria-label", title);
  options.forEach(([v, label]) => {
    const o = node("option", label);
    o.value = String(v);
    sel.append(o);
  });
  sel.value = String(value);
  sel.onchange = () => set(sel.value);
  return row(card, title, null, sel);
}
function toggle(card, title, hint, on, set) {
  const r = row(card, title, hint, node("span", null, "switch"), () => {
    const next = !r.classList.contains("on");
    r.classList.toggle("on", next);
    r.setAttribute("aria-checked", String(next));
    set(next);
  });
  r.setAttribute("role", "switch");
  r.setAttribute("aria-checked", String(on));
  r.classList.toggle("on", on);
  return r;
}
function when(iso) {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d) ? d.toLocaleDateString(navigator.language || "pl-PL", { day: "numeric", month: "short", year: "numeric" }) : "wbudowane";
}
function renderBackup(body){
 const root=node("div",null,"backup-panel");body.append(root);
 const choose=()=>{root.replaceChildren();root.append(button(tr("Utwórz kopię zapasową"),()=>form(true)),button(tr("Przywróć kopię zapasową"),()=>form(false)));};
 function form(exp){root.replaceChildren();const p=node("input"),confirmPass=node("input");for(const i of [p,confirmPass]){i.type="password";i.autocomplete="new-password";i.maxLength=128;i.className="find-input";}
 p.placeholder=tr("Hasło kopii (min. 12 znaków)");root.append(p);confirmPass.placeholder=tr("Powtórz hasło");const hist=node("input");hist.type="checkbox";
 if(exp){root.append(confirmPass);const l=node("label",null,"row");l.append(hist,node("span",tr("Dołącz historię")));root.append(l,node("div",tr("Bez hasła nie odzyskasz kopii. Hasła stron nie są zapisywane."),"row muted"));}
 const action=button(tr(exp?"Zapisz kopię":"Przywróć"),async()=>{if(p.value.length<12||exp&&p.value!==confirmPass.value){await cmd("app-alert",tr("Hasło musi mieć co najmniej 12 znaków i oba pola muszą być zgodne."));return;}action.disabled=true;const args={password:p.value,confirmation:confirmPass.value,history:hist.checked};p.value="";confirmPass.value="";await cmd(exp?"backup-export":"backup-import",args);args.password="";args.confirmation="";if(root.isConnected)choose();});root.append(action,button(tr("Anuluj"),choose));p.focus();}
 choose();
}
function renderFormProfile(body){
  const root=node("div",null,"form-profile");body.append(root);
  const fields=[["given-name","Imię"],["family-name","Nazwisko"],["email","E-mail"],["tel","Telefon"],["organization","Firma"],["address-line1","Ulica i numer"],["address-line2","Lokal"],["address-level2","Miasto"],["address-level1","Region"],["postal-code","Kod pocztowy"],["country-name","Kraj"]];
  const open=button(tr("Edytuj"),async()=>{open.disabled=true;const data=await cmd("form-profile-read");if(!root.isConnected)return;if(data===null){open.disabled=false;return;}root.replaceChildren();const values={};for(const [k,name] of fields){const field=node("label",null,"field"),input=node("input");input.className="find-input";input.maxLength=512;input.value=data[k]||"";input.autocomplete="off";field.append(node("span",tr(name)),input);values[k]=input;root.append(field);}
    const actions=node("div",null,"actions");const save=button(tr("Zapisz"),async()=>{save.disabled=true;const result=await cmd("form-profile-save",Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.value])));if(!root.isConnected)return;if(result){root.replaceChildren();root.append(open);open.disabled=false;}else save.disabled=false;});
    const clear=button(tr("Usuń"),async()=>{if(!await cmd("app-confirm",tr("Usunąć zapisane dane formularzy?")))return;const result=await cmd("form-profile-save",{});if(result&&root.isConnected){root.replaceChildren();root.append(open);open.disabled=false;}});
    actions.append(save,clear);root.append(actions);
  });root.append(open);
}
function renderDownloadRules(body){
 const root=node("div",null,"download-rules-panel");body.append(root);
 const names={image:"Obrazy",video:"Wideo",audio:"Dźwięk",document:"Dokumenty",archive:"Archiwa",pattern:"Wzorzec nazwy pliku",all:"Wszystkie pliki"};
 let rows=(state.localDownloadRules||[]).map(r=>({...r}));
 async function persist(next){if(await cmd("download-rules-save",next)){rows=next;render();return true;}return false;}
 function render(){root.replaceChildren();root.append(button("‹ "+tr(state.downloadRulesFrom==="downloads"?"Pobieranie":"Ustawienia"),()=>cmd("panel",state.downloadRulesFrom==="downloads"?"downloads":"settings")),node("p",tr("Pierwsza pasująca reguła wygrywa. Tylko na tym urządzeniu."),"muted"));
 const card=group(root,tr("Reguły zapisu plików"));if(!rows.length)card.append(node("p",tr("Brak reguł. Pobieranie działa jak dotychczas."),"muted"));
 rows.forEach((r,i)=>{const e=entry(tr(names[r.type])+(r.type==="pattern"?" · "+r.pattern:""),r.folder);const a=node("div",null,"actions");
 const up=button("↑",()=>move(i,-1)),down=button("↓",()=>move(i,1));up.title=tr("Przenieś wyżej");down.title=tr("Przenieś niżej");up.disabled=i===0;down.disabled=i===rows.length-1;a.append(up,down,button(tr("Edytuj"),()=>form(i)),button(tr("Usuń"),()=>persist(rows.filter((_,k)=>k!==i))));e.append(a);card.append(e);});
 const add=button("+ "+tr("Dodaj regułę"),()=>form(-1),"primary");add.disabled=rows.length>=64;root.append(add);}
 function move(i,d){const next=rows.slice();[next[i],next[i+d]]=[next[i+d],next[i]];void persist(next);}
 function form(i){root.replaceChildren();const r=rows[i]||{type:"image",pattern:"",folder:""};let folder=r.folder;
 const card=group(root,tr(i<0?"Dodaj regułę":"Edytuj regułę"));const sel=node("select");for(const [v,l] of Object.entries(names)){const o=node("option",tr(l));o.value=v;sel.append(o);}sel.value=r.type;row(card,tr("Typ pliku"),null,sel);
 const input=node("input");input.className="find-input";input.maxLength=160;input.placeholder="mato*.txt";input.value=r.pattern;const pattern=node("label",null,"field");pattern.append(node("span",tr("Wzorzec nazwy pliku")),input,node("small",tr("* = dowolny ciąg znaków, ? = jeden znak.")));card.append(pattern);pattern.hidden=sel.value!=="pattern";sel.onchange=()=>{pattern.hidden=sel.value!=="pattern";};
 const place=node("p",folder||tr("Nie wybrano katalogu"),"muted");card.append(place,button(tr("Wybierz katalog"),async()=>{const p=await cmd("download-rule-folder");if(p&&place.isConnected){folder=p;place.textContent=p;}}));
 const a=node("div",null,"actions"),save=button(tr("Zapisz"),async()=>{if(!folder||sel.value==="pattern"&&!input.value.trim()){error(tr("Nieprawidłowa reguła pobierania."));return;}const next=rows.slice(),rule={type:sel.value,pattern:sel.value==="pattern"?input.value.trim():"",folder};if(i<0)next.push(rule);else next[i]=rule;save.disabled=true;if(!await persist(next))save.disabled=false;},"primary");a.append(save,button(tr("Anuluj"),render));root.append(a);}
 render();
}
function renderSettings(body) {
  const t = active();
  // "this site" only for web pages, not for notes
  if (t?.url && /^https?:/.test(t.url)) {
    let host = "";
    try {
      host = new URL(t.url).hostname;
    } catch {}
    const site = group(body, tr("Ta strona"));
    const head = node("div", null, "site");
    const label = node("span", null, "t");
    label.append(node("b", host), node("small", state.shield === "lists" ? tr("zablokowane: reklamy, trackery, nakładki") : tr("zablokowane (filtry podstawowe)")));
    head.append(node("span", String(t.count || 0), "stat"), label);
    site.append(head);
    toggle(site, tr("Ochrona"), tr("Blokowanie reklam i trackerów na tej stronie"), !t.allowed, () => cmd("toggle-site"));
    toggle(site, tr("Okno cookies"), tr("Pokazuj okno zgód zamiast obsługi w tle"), !!state.manual, () => cmd("cookies"));
  }
  const look = group(body, tr("Wygląd"));
  choice(look, tr("Tryb kolorów"), [["system", tr("Jak w systemie")], ["light", tr("Jasny")], ["dark", tr("Ciemny")]], state.theme, (v) => cmd("set", { key: "theme", value: v }));
  const themes=node("div",null,"theme-gallery");themes.setAttribute("role","group");themes.setAttribute("aria-label",tr("Motyw kolorystyczny"));
  for(const [id,name] of [["classic","Klasyczny"],["aurora","Aurora"],["neon","Neon"],["ocean","Ocean"],["sunset","Sunset"],["forest","Forest"]]){
    const b=button("",()=>cmd("set",{key:"browserTheme",value:id}),"theme-option");b.dataset.preview=id;b.setAttribute("aria-pressed",String((state.browserTheme||"classic")===id));b.append(node("span",null,"theme-swatch"),node("span",tr(name),"theme-name"));themes.append(b);
  }row(look,tr("Motyw kolorystyczny"),null,null);look.append(themes);
  choice(look, tr("Język"), [["system", tr("Jak w systemie")], ["pl", "Polski"], ["en", "English"]], state.lang || "system", (v) => cmd("set", { key: "lang", value: v }));
  toggle(look, tr("Animacje"), tr("Przejścia między kartami i panelami"), !state.lowMotion, (on) => cmd("set", { key: "lowMotion", value: !on }));
  const perf=group(body,tr("Wydajność"));
  toggle(perf,tr("Oszczędzanie pamięci"),tr("Usuwa nieużywane podglądy, nie zamyka stron"),state.memorySaver!==false,on=>cmd("set",{key:"memorySaver",value:on}));
  toggle(perf,tr("Oszczędzanie energii"),tr("Ogranicza efekty interfejsu, nie odtwarzanie stron"),!!state.batterySaver,on=>cmd("set",{key:"batterySaver",value:on}));
  const download=group(body,tr("Pobieranie"));row(download,tr("Katalogi pobierania"),tr("Reguły zapisu plików"),"›",()=>cmd("panel","download-rules"));
  const search = group(body, tr("Wyszukiwanie"));
  choice(search, tr("Wyszukiwarka"), state.engines.map((n, i) => [i, n]), state.engine, (v) => cmd("set", { key: "engine", value: Number(v) }));
  const safe = group(body, tr("Prywatność i ochrona"));
  toggle(safe, tr("Tylko HTTPS"), tr("Strony bez szyfrowania otwierają się dopiero po ostrzeżeniu"), state.httpsOnly, (on) => cmd("set", { key: "httpsOnly", value: on }));
  choice(
    safe,
    "Windows Hello",
    [["off", tr("Wyłączone")], ["passwords", tr("Hasła")], ["start", tr("Hasła i start")]],
    state.lock,
    async (v) => {
      await cmd("set", { key: "lock", value: v });
      renderPanel();
    },
  );
  if (state.helloMissing) safe.append(node("div", tr("Windows Hello nie jest skonfigurowane (PIN, odcisk palca lub twarz), więc blokada nie działa. Ustaw je w ustawieniach Windows: Konta, Opcje logowania."), "row muted"));
  choice(safe, tr("Banery cookies"), [["reject", tr("Odrzucaj")], ["accept", tr("Akceptuj")]], state.consentMode, (v) => cmd("set", { key: "consentMode", value: v }));
  const lists = row(safe, tr("Filtry reklam"), tr("Aktualizują się same co tydzień. Kliknij, żeby teraz."), when(state.listsDate), async () => {
    lists.disabled = true;
    lists.querySelector(".v").textContent = tr("pobieram…");
    await cmd("refresh-lists");
    lists.disabled = false;
    lists.querySelector(".v").textContent = when(state.listsDate);
  });
  row(safe, tr("Hasła"), null, String(state.passwords.length) + "  ›", () => cmd("panel", "passwords"));
  row(safe,tr("Dane formularzy"),null,"›",()=>cmd("panel","form-profile"));
  row(safe,tr("Myhrome Sync"),null,"›",()=>cmd("panel","sync-center"));
  row(safe,tr("Kopia zapasowa"),null,"›",()=>cmd("panel","backup"));
  row(safe,tr("Ochrona przed phishingiem"),null,"›",async()=>{const info=await cmd("threat-info");if(!info)return;const stateText=info.count?tr("Adresy na liście: ")+info.count+" · "+new Date(info.updated).toLocaleDateString():info.running?tr("Aktualizuję listę zagrożeń…"):tr("Lista zagrożeń niedostępna");if(await cmd("app-confirm",stateText+"\n"+tr("Sprawdź listę zagrożeń")))await cmd("threat-refresh");});
  const wipe = group(body, tr("Czyszczenie"));
  row(wipe, tr("Historia"), null, String(state.history.length) + "  ›", async () => await cmd("app-confirm",tr("Wyczyścić historię?")) && cmd("clear-history"));
  row(wipe, tr("Uprawnienia stron"), tr("Kamera, mikrofon i lokalizacja zapytają ponownie"), "›", async () => await cmd("app-confirm",tr("Wyczyścić uprawnienia stron?")) && cmd("clear-permissions"));
  row(wipe, tr("Cookies i dane stron"), tr("Wylogujesz się ze wszystkich stron"), "›", async () => {
    if (!await cmd("app-confirm",tr("Wyczyścić cookies i dane stron? Zostaniesz wylogowany ze wszystkich stron."))) return;
    await cmd("clear-data");
    error(tr("Dane stron wyczyszczone."));
  });
  const app = group(body, "Myhrome");
  row(app, tr("Domyślna przeglądarka"), tr("Otwiera ustawienia aplikacji domyślnych Windows"), "›", () => cmd("make-default"));
  row(app, "O aplikacji", null, "›", () => cmd("panel", "about"));
}
function mb(bytes) {
  const m = bytes / 1048576;
  return m >= 1024 ? (m / 1024).toFixed(1) + " GB" : Math.round(m) + " MB";
}
function duration(s) {
  return s >= 3600 ? Math.floor(s / 3600) + " h " + Math.floor((s % 3600) / 60) + " min" : s >= 60 ? Math.floor(s / 60) + " min " + (s % 60) + " s" : s + " s";
}
let aboutTimer;
async function renderAbout(body) {
  clearTimeout(aboutTimer);
  const head = node("div", null, "about-head");
  const logo = node("img");
  logo.src = "icon.png";
  logo.alt = "";
  const name = node("div");
  name.append(node("b", "Myhrome"), node("small", tr("Twój internet. Bez zbędnych reklam, z większą kontrolą.")));
  head.append(logo, name);
  body.append(head);
  const prog = group(body, tr("Program")),
    live = group(body, tr("Diagnostyka")),
    mine = group(body, tr("Twoje dane"));
  const foot = node("div", "© " + new Date().getFullYear() + " Mateusz Kanik · kanik.dev", "foot");
  body.append(foot);
  const cells = {};
  const tick = async () => {
    if (state?.panel !== "about" || !body.contains(head)) return;
    const a = await cmd("about");
    if (!a || state?.panel !== "about" || !body.contains(head)) return;
    if (!prog.childElementCount) {
      row(prog, tr("Wersja"), null, a.version);
      row(prog, tr("Sprawdź aktualizacje"), null, "›", () => cmd("check-update"));
      row(prog, tr("Autor"), null, "Mateusz Kanik");
      row(prog, tr("Strona"), null, "kanik.dev  ›", () => cmd("open-new", "https://kanik.dev"));
      row(prog, tr("Kod źródłowy"), tr("Licencja GPLv3"), "GitHub  ›", () => cmd("open-new", "https://github.com/m6a6t6i-hue/Myhrome"));
      row(prog, tr("Silnik"), null, "Chromium " + a.chrome.split(".")[0] + " · Electron " + a.electron.split(".")[0]);
      row(prog, tr("Ochrona"), null, tr("filtry z ") + when(a.filters));
      row(prog, "System", null, a.os);
      for (const k of [tr("Otwarte karty"), tr("Pamięć przeglądarki"), tr("Pamięć podglądów"), tr("Pamięć komputera"), tr("Dane na dysku"), tr("Działa od"),tr("Karty oczekujące na wczytanie"),tr("CPU przeglądarki"),tr("Start interfejsu"),tr("Gotowość ochrony"),tr("Pierwsze załadowanie strony")]) cells[k] = row(live, k, null, "").querySelector(".v");
      row(live,tr("Kopiuj diagnostykę"),null,"›",()=>cmd("performance-copy"));
      for (const k of [tr("Zakładki"), tr("Historia"), tr("Pobrane"), tr("Hasła")]) cells[k] = row(mine, k, null, "").querySelector(".v");
    }
    cells[tr("Otwarte karty")].textContent = a.tabs + (a.privateTabs ? tr(" (prywatne: ") + a.privateTabs + ")" : "");
    cells[tr("Pamięć przeglądarki")].textContent = mb(a.memory) + tr(" · procesy: ") + a.processes;
    cells[tr("Pamięć komputera")].textContent = tr("wolne ") + mb(a.freeMem) + tr(" z ") + mb(a.totalMem);
    cells[tr("Dane na dysku")].textContent = mb(a.disk);
    cells[tr("Działa od")].textContent = duration(a.uptime);
    const p=a.performance||{},ph=p.startup||{},ms=v=>Number.isFinite(v)?(v/1000).toFixed(2)+" s":"—";
    cells[tr("Karty oczekujące na wczytanie")].textContent=p.deferredTabs??"—";
    cells[tr("Pamięć podglądów")].textContent=mb(p.previewBytesEstimate||0);
    cells[tr("CPU przeglądarki")].textContent=p.cpuPercent==null?"—":p.cpuPercent.toFixed(1)+"%";
    cells[tr("Start interfejsu")].textContent=ms(ph.uiReady);
    cells[tr("Gotowość ochrony")].textContent=ms(ph.protectionReady);
    cells[tr("Pierwsze załadowanie strony")].textContent=ms(ph.firstPageLoad);
    cells[tr("Zakładki")].textContent = a.bookmarks;
    cells[tr("Historia")].textContent = a.history;
    cells[tr("Pobrane")].textContent = a.downloads;
    cells[tr("Hasła")].textContent = a.passwords;
    aboutTimer = setTimeout(tick, 2000);
  };
  tick();
}
for (const c of ["new", "back", "forward", "reload", "home", "bookmark", "motion"]) $(c === "bookmark" ? "star" : c).onclick = () => cmd(c);
for (const panel of ["shield", "media", "downloads", "bookmarks", "history"]) $(panel).onclick = () => cmd("panel", panel);
$("downloadFoldersShortcut").onclick=()=>cmd("panel","download-rules");
$("dismiss").onclick = () => {
  if (state?.panel === "find") cmd("find", "");
  cmd("panel", "");
};
$("nav").onsubmit = (e) => {
  e.preventDefault();
  clearTimeout(suggestBlur);cmd("address-suggest-accept", $("address").value);
  $("address").blur();
};
$("search").onsubmit = (e) => {
  e.preventDefault();
  cmd("go", $("query").value);
};
for (const [name, url, letter] of [
  ["YouTube", "https://www.youtube.com", "Y"],
  ["Wikipedia", "https://pl.wikipedia.org", "W"],
  ["DuckDuckGo", "https://duckduckgo.com", "D"],
  ["GitHub", "https://github.com", "G"],
]) {
  const b = button("", () => cmd("open", url), "shortcut");
  b.append(node("b", letter), node("span", name));
  $("shortcuts").append(b);
}
api.subscribe(render);
// Decode snapshots first, then let the main process hide the native page views.
let blendGeneration=0,blendCurrent=null,blendTimer=0;
api.blend(
  async (m) => {
    const b=$("blend"),from=b.querySelector(".from"),to=b.querySelector(".to");
    if(m.phase==="reveal"){
      if(blendCurrent!==m.n)return;
      const generation=blendGeneration;clearTimeout(blendTimer);
      try{to.src=m.to;await to.decode();}catch{cmd("blend-abort",m.n);return;}
      if(generation!==blendGeneration)return;
      b.classList.remove("cold");blendTimer=setTimeout(()=>{if(blendCurrent===m.n)cmd("blend-revealed",m.n);},190);return;
    }
    if(m.phase==="go"){
      if(blendCurrent!==m.n)return;
      b.classList.add("go");
      clearTimeout(blendTimer);blendTimer=setTimeout(()=>{if(blendCurrent===m.n)cmd("blend-done",m.n);},225);
      return;
    }
    const generation=++blendGeneration;blendCurrent=m.n;clearTimeout(blendTimer);
    b.classList.remove("go","on");b.classList.toggle("page",!!m.page);b.classList.toggle("cold",!!m.cold);
    const load=async(img,src)=>{img.hidden=!src;if(!src){img.removeAttribute("src");return;}img.src=src;await img.decode();};
    try{await Promise.all([load(from,m.from),load(to,m.to)]);}catch{if(generation===blendGeneration)cmd("blend-abort",m.n);return;}
    if(generation!==blendGeneration)return;
    b.classList.add("on");void b.offsetWidth;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(generation===blendGeneration)cmd("blend-ready",m.n);}));
  },
  () => {
    ++blendGeneration;blendCurrent=null;clearTimeout(blendTimer);
    const b=$("blend");b.classList.remove("on","go","cold");
    b.querySelector(".from").removeAttribute("src");b.querySelector(".to").removeAttribute("src");
  },
);
api.focus(() => {
  // already typing there: leave the text and the caret alone
  if (document.activeElement === $("address") && document.hasFocus()) return;
  $("address").focus();
  $("address").select();
});
cmd("state");

let suggestBlur=0,suggestSeq=0,suggestOpen=false;
function hideAddressSuggestions(){++suggestSeq;suggestOpen=false;$("address").setAttribute("aria-expanded","false");void cmd("address-suggest-hide");}
async function updateAddressSuggestions(){
  clearTimeout(suggestBlur);const n=++suggestSeq,query=$("address").value,rect=$("nav").getBoundingClientRect();
  const count=await cmd("address-suggestions",{query,x:rect.left,width:rect.width});
  if(n!==suggestSeq)return;
  suggestOpen=count>0;$("address").setAttribute("aria-expanded",String(suggestOpen));
}
api.suggestionsClosed(()=>{suggestOpen=false;$("address").setAttribute("aria-expanded","false");});
$("address").addEventListener("focus", () => {clearTimeout(suggestBlur);$("address").select();});
$("address").addEventListener("input", updateAddressSuggestions);
$("address").addEventListener("blur",()=>{clearTimeout(suggestBlur);suggestBlur=setTimeout(hideAddressSuggestions,180);});
$("address").addEventListener("keydown", (e) => {
  if(e.isComposing)return;
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
    if(suggestOpen){e.preventDefault();void cmd("address-suggest-key",e.key==="ArrowDown"?"down":"up");}
    else if(e.key==="ArrowDown"&&$("address").value.trim()){e.preventDefault();void updateAddressSuggestions();}
  }else if (e.key === "Escape") {
    e.preventDefault();hideAddressSuggestions();
    $("address").value = active()?.url || "";
    $("address").select();
  }
});
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#nav")&&suggestOpen)hideAddressSuggestions();},true);

$("more").onclick = () => cmd("menu");
$("syncbtn").onclick = () => cmd("panel", "sync");
api.status?.((text) => error(text));

$("recstop").onclick = () => cmd("record-stop");
$("insecure").onclick = () => cmd("insecure");

// Sync panel: find Myhrome on other devices in this network and link the current tab with one of them.
async function renderPairQR(body){const root=node("div",null,"sync-qr-panel");body.append(root);
 async function refresh(){root.replaceChildren();const info=node("p",tr("Zeskanuj kod w Myhrome na telefonie. Następnie potwierdź kod bezpieczeństwa na obu urządzeniach."));root.append(info);const qr=await cmd("device-qr");if(!root.isConnected||state.panel!=="sync-qr")return;
 if(qr&&typeof qr.image==="string"&&qr.image.startsWith("data:image/gif;base64,")){const img=node("img");img.src=qr.image;img.alt=tr("Kod QR");img.style.cssText="display:block;width:100%;max-width:260px;margin:12px auto;image-rendering:pixelated;background:white";root.append(img);const label=node("p",tr("Ważny przez 2 minuty"),"muted");root.append(label);setTimeout(()=>{if(img.isConnected){img.remove();label.textContent=tr("Kod wygasł. Wygeneruj nowy.");}},Math.max(0,qr.expires-Date.now()));}
 root.append(button(tr("Wygeneruj nowy kod"),refresh),button(tr("Wróć"),()=>cmd("panel","sync-center")));}
 await refresh();}
function renderRemoteTabs(body){const s=state.remoteTabs;body.append(button(tr("Wróć"),()=>cmd("panel","sync-center")));if(!s){body.append(node("p",tr("Lista wygasła. Pobierz ją ponownie."),"muted"));return;}const g=group(body,s.name);if(!s.rows.length){g.append(node("p",tr("Brak otwartych stron do udostępnienia."),"muted"));return;}for(let i=0;i<s.rows.length;i++){const t=s.rows[i];row(g,t.title,t.url,"›",()=>cmd("remote-tab-open",i));}}
let selectedSyncDevice=null;
function renderSyncCenter(body){
 const data=state.syncDevices||{ready:false,rows:[]},device=data.rows.find(p=>p.id===selectedSyncDevice);
 const action=(p,action,extra={})=>cmd("sync-device-action",{id:p.id,token:p.token,action,...extra});
 if(device){
  body.append(button(tr("Wróć"),()=>{selectedSyncDevice=null;renderPanel();}));
  const head=group(body,device.name);
  row(head,tr("Karty z innych urządzeń"),null,"›",()=>action(device,"tabs"));
  if(device.conflicts)row(head,tr("Konflikty zakładek"),null,String(device.conflicts)+"  ›",()=>action(device,"conflicts"));
  const g=group(body,tr("Synchronizacja z tym urządzeniem"));
  for(const s of device.scopes){
   const name=tr(s.kind==="library-auto-v1"?"Zakładki":"Historia");
   if(!s.granted){row(g,name,null,tr("Brak uprawnienia"));continue;}
   const hint=tr("Ostatnio odebrano dane")+": "+(s.last?new Date(s.last).toLocaleString():tr("Brak udanej synchronizacji"));
   toggle(g,name,hint,s.local,on=>action(device,"toggle",{kind:s.kind,on}).then(()=>cmd("state")));
   if(s.local&&s.global)row(g,tr("Synchronizuj teraz")+" · "+name,null,"›",()=>action(device,"sync",{kind:s.kind}));
   else if(s.local&&!s.global)row(g,tr("Synchronizacja wyłączona globalnie"),null,null);
  }
  const manage=group(body,tr("Urządzenie"));
  row(manage,tr("Usuń parowanie"),null,"›",()=>action(device,"unpair"));
  if(state.syncBusy)body.append(node("p",tr("Synchronizacja w toku"),"muted"));
  for(const b of body.querySelectorAll("button"))if(state.syncBusy&&b!==body.firstElementChild)b.disabled=true;
  return;
 }
 selectedSyncDevice=null;
 const devices=group(body,tr("Sparowane urządzenia"));
 if(!data.ready)row(devices,tr("Synchronizacja niedostępna"),null,null);
 else if(!data.rows.length)row(devices,tr("Brak sparowanych urządzeń"),null,null);
 else for(const p of data.rows){
  const enabled=p.scopes.filter(s=>s.granted&&s.local&&s.global).map(s=>tr(s.kind==="library-auto-v1"?"Zakładki":"Historia"));
  const latest=Math.max(0,...p.scopes.map(s=>s.last));
  const subtitle=[enabled.length?enabled.join(" · "):tr("Brak aktywnej wymiany danych"),latest?tr("Ostatnio odebrano dane")+": "+new Date(latest).toLocaleString():null].filter(Boolean).join(" — ");
  row(devices,p.name,subtitle,p.conflicts?String(p.conflicts)+"  ›":"›",()=>{selectedSyncDevice=p.id;renderPanel();});
 }
 row(devices,tr("Sparuj urządzenie"),null,"›",async()=>{await cmd("device-pair");if(state.panel==="sync-center")cmd("state");});
 row(devices,tr("Pokaż kod QR"),null,"›",()=>cmd("panel","sync-qr"));
 const transfers=group(body,tr("Transfer jednorazowy"));
 if(active()&&!active().priv)row(transfers,tr("Synchronizuj kartę"),null,"›",()=>cmd("panel","sync"));
 row(transfers,tr("Wyślij zakładki lub historię"),null,"›",()=>cmd("library-sync"));
 row(transfers,tr("Przenieś ustawienia"),null,"›",()=>cmd("settings-transfer"));
 const local=group(body,tr("Na tym urządzeniu"));
 toggle(local,tr("Automatyczna synchronizacja zakładek"),null,!!state.autoSync,on=>cmd("library-auto",on));
 toggle(local,tr("Automatyczna synchronizacja historii"),null,!!state.autoHistory,on=>cmd("library-auto-history",on));
 if(state.syncBusy)body.append(node("p",tr("Synchronizacja w toku"),"muted"));
}
async function renderSync(body, t) {
  body.dataset.tab = String(t?.id);
  body.dataset.sync = String(t?.sync || "");
  if (t?.sync) {
    body.append(node("p", tr("Ta karta jest zsynchronizowana z ") + t.sync + tr(". Zmiany adresu, przewijania, wideo i treści notatki przechodzą w obie strony.")));
    body.append(button(tr("Zakończ synchronizację"), () => cmd("sync-stop"), "primary"));
    return;
  }
  const list = node("div", null, "sync-list");
  const note = node("p", tr("Szukam Myhrome w tej sieci…"), "muted");
  body.append(note, list);
  const found = (await cmd("sync-scan")) || [];
  if (!body.isConnected || body.dataset.tab !== String(t?.id)) return;
  note.textContent = found.length ? tr("Wybierz urządzenie. Na nim pojawi się pytanie o zgodę.") : tr("Nie znaleziono. Otwórz Myhrome na drugim urządzeniu w tej samej sieci Wi-Fi.");
  for (const d of found) {
    const b = button("", async () => {
      b.disabled = true;
      await cmd("sync-offer", d.id);
      renderPanel();
    }, "sync-dev");
    b.append(icon(d.platform === "android" ? "film" : "globe"), node("span", d.name), node("small", (d.platform === "android" ? "Android" : "Windows")+(d.paired?" · "+tr("Sparowane"):"")));
    list.append(b);
  }
  body.append(button(tr("Szukaj ponownie"), () => {
    body.replaceChildren();
    renderSync(body, t);
  }));
}
