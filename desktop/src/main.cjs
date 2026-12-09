"use strict";
const { app, BrowserWindow, WebContentsView, session, ipcMain, Menu, shell, nativeTheme, safeStorage, clipboard, screen } = require("electron");
const browserThemes=require("./browser-themes.cjs");
// day / night follows the system; pages see the same through prefers-color-scheme
nativeTheme.themeSource = "system";
function currentPalette(){return browserThemes.palette(typeof store==="undefined"?"classic":store?.browserTheme,nativeTheme.shouldUseDarkColors);}
function dialogPalette(){return currentPalette()||(nativeTheme.shouldUseDarkColors?{bg:"#1f2023",toolbar:"#35363a",raised:"#3c3d41",text:"#e8eaed",muted:"#9aa0a6",accent:"#9dc1d4",onAccent:"#10212a",line:"#47484c"}:{bg:"#ffffff",toolbar:"#ffffff",raised:"#e8eaed",text:"#202124",muted:"#5f6368",accent:"#426d81",onAccent:"#ffffff",line:"#dadce0"});}
function playerAccent(){return browserThemes.palette(store?.browserTheme,true)?.accent||"#9dc1d4";}
function refreshPlayerTheme(){for(const t of tabs.values())if(!t.wc.isDestroyed())for(const f of t.wc.mainFrame.framesInSubtree)try{f.send("myhrome:player-theme",playerAccent());}catch{}}
const dialog=require("./app-dialog.cjs").createDialogs(dialogPalette,key=>tr(key));
function titleBar() {
  const p=currentPalette();if(p)return {color:p.chrome,symbolColor:p.text,height:38};
  return nativeTheme.shouldUseDarkColors ? { color: "#2a2b2e", symbolColor: "#e8eaed", height: 38 } : { color: "#ededf0", symbolColor: "#35383c", height: 38 };
}
nativeTheme.on("updated", () => {
  try {
    win?.setTitleBarOverlay(titleBar());dialog.refresh();refreshPlayerTheme();
    win?.setBackgroundColor(currentPalette()?.bg||(nativeTheme.shouldUseDarkColors ? "#1f2023" : "#ffffff"));
  } catch {}
});
const fs = require("node:fs"),
  path = require("node:path");
const { pathToFileURL, fileURLToPath } = require("node:url");
const { showPrintPreview } = require("./print-preview.cjs");
const { Worker } = require("node:worker_threads");
const started = performance.now(),
  startup = {};
function mark(name) {
  if(Object.hasOwn(startup,name))return;
  startup[name] = Math.round(performance.now() - started);
  try {
    fs.writeFileSync(path.join(app.getPath("userData"), "startup.json"), JSON.stringify(startup));
  } catch {}
}
// interface language, read before anything builds a label; pages see the same language
const LANG_PICK = (() => {
  for (const dir of [app.getPath("userData"), path.join(app.getPath("appData"), "Myhrome")])
    try {
      const v = JSON.parse(fs.readFileSync(path.join(dir, "myhrome.json"), "utf8")).lang;
      if (v === "pl" || v === "en") return v;
    } catch {}
  return "system";
})();
const LANG = LANG_PICK !== "system" ? LANG_PICK : /^pl/i.test((app.getPreferredSystemLanguages?.() || [])[0] || Intl.DateTimeFormat().resolvedOptions().locale || "") ? "pl" : "en";
globalThis.__myhromeLang = LANG;
app.commandLine.appendSwitch("lang", LANG === "en" ? "en-US" : "pl");
const { tr } = require("./i18n.cjs");
const bookmarkIO = require("./bookmark-io.cjs");
const historyIO = require("./history-io.cjs");
const boundaries=require("./security-boundaries.cjs");
const webAuthnPolicy=require("./webauthn-policy.cjs");
const {lifecycle:privateLifecycle}=require("./private-context.cjs");
const librarySync=require("./library-sync.cjs");
const pairing=require("./pairing.cjs");
const pairQR=require("./pair-qr.cjs");
const autoSync=require("./auto-sync.cjs");
const conflictPolicy=require("./bookmark-conflicts.cjs"),bookmarkConflicts=conflictPolicy.create();
const autoHistory=require("./auto-history.cjs");
const syncStatus=require("./sync-status.cjs");
const settingsTransfer=require("./settings-transfer.cjs");
const downloadRules=require("./download-rules.cjs");
function routedDownload(name,mime,anyExtension=false){return downloadRules.route(store.localDownloadRules,name,mime,downloads,anyExtension);}
const remoteTabs=require("./remote-tabs.cjs");
const deviceCenter=require("./device-center.cjs");
const sessionState=require("./session-state.cjs"),{readImage}=require("./image-fetch.cjs");
const performanceReport=require("./performance-report.cjs");
const lazyRestore=require("./lazy-restore.cjs");
const {DownloadRate,remainingSeconds}=require("./download-rate.cjs");
const {performance:monotonicClock}=require("node:perf_hooks");
const previewPolicy=require("./preview-cache.cjs");let previewReleased=0;
const backupCrypto=require("./backup-crypto.cjs"),backupLibrary=require("./backup-library.cjs");
const threatProtection=require("./threat-protection.cjs");let threats;
const formProfile=require("./form-profile.cjs"),{fillForm}=require("./form-fill.cjs");
const passwordImport = require("./password-import.cjs");
const updateCheck = require("./update-check.cjs");
const { httpURL, address, mediaKind, blocked, nameFor, stripTracking } = require("./core.cjs");
const { createConverter, ffmpegPath } = require("./media.cjs");
const { createGrabber } = require("./grab.cjs");
const shared = require("./shared.cjs");
const { FiltersEngine, Request } = require("@ghostery/adblocker");
const { parse: parseDomain } = require("tldts-experimental");
const { filterCompactRules } = require("@duckduckgo/autoconsent");
app.setName("Myhrome");
// myhrome://note/ serves the notepad tab
require("electron").protocol.registerSchemesAsPrivileged([{ scheme: "myhrome", privileges: { standard: true, secure: true } }]);
const { createSync } = require("./sync.cjs");
const NOTE = /^myhrome:\/\/note\/#([\w-]{1,64})$/;
const noteId = (u) => (typeof u === "string" && NOTE.exec(u)?.[1]) || null;
const tabURL = (u) => httpURL(u) || (noteId(u) ? u : null);
let recorder,
  win,
  webSession,
  privateContexts,
  active = null,
  seq = 0,
  panel = "",
  panelExitTimer = null,
  tabs = new Map(),
  tabsByContents=new Map(),
  downloads = new Map(),
  store,
  shield = "starting",
  converter,
  grabber,
  initializing = false,
  pushTimer = null,
  saveTimer = null,
  consentRules = null,
  permissionsRef = null,
  filtersBuilt = "",
  blending = false,
  blendHold = null,
  blendWaiting = null,
  blendCold = null,
  blendSeq = 0;
// hosts the user chose to open without encryption this session; favicons fetched through the page session
const insecureOk = new Set(),
  faviconCache = new (require("./view-budget.cjs").IconCache)(),
  siteCache = new Map();
function siteOfHost(host) {
  let v = siteCache.get(host);
  if (v === undefined) {
    v = shared.siteOf(host) || host;
    if (siteCache.size > 4000) siteCache.clear();
    siteCache.set(host, v);
  }
  return v;
}
// fingerprint noise seed: the same for every page of one site during one launch, different everywhere else
const seedSecret = require("node:crypto").randomBytes(16);
function siteSeed(host) {
  return require("node:crypto").createHmac("sha256", seedSecret).update(siteOfHost(host)).digest().readUInt32LE(0);
}
function localHost(host) {
  return /^(localhost|127(?:\.\d{1,3}){3}|\[::1\]|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/.test(host) || host.endsWith(".local");
}
const ENGINES = [
  ["Google", "https://www.google.com/search?q="],
  ["DuckDuckGo", "https://duckduckgo.com/?q="],
  ["Bing", "https://www.bing.com/search?q="],
  ["Startpage", "https://www.startpage.com/do/search?query="],
  ["Brave Search", "https://search.brave.com/search?q="],
  ["Ecosia", "https://www.ecosia.org/search?q="],
];
// Filtering decisions shared with Android. Engines are attached once deserialized.
const filters = shared.createShield({ Request, parse: parseDomain, ads: null, annoyances: null });
let filtersReady = false;
const closedTabs = [];
const prefs = { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, allowRunningInsecureContent: false };
const file = () => path.join(app.getPath("userData"), "myhrome.json");
let vaultReadFailed=false,vaultWasEncrypted=false,restoringSession=true,restoreProtectionSettled=false;
function load() {
  try {
    const s = JSON.parse(fs.readFileSync(file(), "utf8"));
    // history, bookmarks, open tabs, site lists and logins are kept encrypted with the Windows account (DPAPI)
    if (typeof s.vault === "string")
      try {
        vaultWasEncrypted=true;
        Object.assign(s, JSON.parse(safeStorage.decryptString(Buffer.from(s.vault, "base64"))));
      } catch {vaultReadFailed=true;}
    return {
      lock: ["off", "passwords", "start"].includes(s.lock) ? s.lock : "passwords",
      window: s.window && [s.window.x, s.window.y, s.window.width, s.window.height].every(Number.isFinite) ? s.window : null,
      bookmarks: Array.isArray(s.bookmarks) ? s.bookmarks : [],
      bookmarkConflictDecisions:conflictPolicy.decisions(s.bookmarkConflictDecisions),
      syncReceived:syncStatus.clean(s.syncReceived),
      autoSync: s.autoSync===true,autoSyncUnsafe:s.autoSyncUnsafe===true||(s.autoSyncDeleted!==undefined&&(!Array.isArray(s.autoSyncDeleted)||s.autoSyncDeleted.length>5000||s.autoSyncDeleted.some(x=>typeof x!=="string"||!/^[a-f0-9]{64}$/.test(x)))),autoSyncDeleted:Array.isArray(s.autoSyncDeleted)?s.autoSyncDeleted.slice(0,5000):[],
      history: Array.isArray(s.history) ? s.history.slice(0, 300) : [],
      autoHistory:s.autoHistory===true&&Number.isSafeInteger(s.autoHistorySince)&&s.autoHistorySince>0,autoHistorySince:Number.isSafeInteger(s.autoHistorySince)?s.autoHistorySince:0,autoHistoryDeleted:Array.isArray(s.autoHistoryDeleted)?s.autoHistoryDeleted.slice(0,5000):[],autoHistoryUnsafe:s.autoHistoryUnsafe===true||(s.autoHistoryDeleted!==undefined&&(!Array.isArray(s.autoHistoryDeleted)||s.autoHistoryDeleted.length>5000||s.autoHistoryDeleted.some(x=>typeof x!=="string"||!/^[a-f0-9]{64}$/.test(x)))),
      allow: Array.isArray(s.allow) ? s.allow.filter((x) => typeof x === "string").slice(0, 1000) : [],
      ...sessionState.restore(s.session,Number(s.active)||0,s.notes,s.pinned,s.groups),
      manual: Array.isArray(s.manual) ? s.manual : [],
      localDownloadRules:downloadRules.clean(s.localDownloadRules),
      lowMotion: !!s.lowMotion,
      memorySaver:s.memorySaver!==false,
      batterySaver:s.batterySaver===true,
      consentMode: s.consentMode === "reject" ? "reject" : "accept",
      logins: Array.isArray(s.logins) ? s.logins.filter((l) => l && typeof l.origin === "string" && typeof l.secret === "string").slice(0, 2000) : [],
      neverSave: Array.isArray(s.neverSave) ? s.neverSave.filter((x) => typeof x === "string") : [],
      browserTheme:browserThemes.clean(s.browserTheme),
      theme: ["light", "dark"].includes(s.theme) ? s.theme : "system",
      engine: Number.isInteger(s.engine) && s.engine >= 0 && s.engine < ENGINES.length ? s.engine : 0,
      httpsOnly: s.httpsOnly !== false,
      lang: ["pl", "en"].includes(s.lang) ? s.lang : "system",
      notes: s.notes && typeof s.notes === "object" ? s.notes : {},
      deviceId: typeof s.deviceId === "string" && s.deviceId ? s.deviceId : require("node:crypto").randomUUID(),
    };
  } catch {
    if(fs.existsSync(file()))vaultReadFailed=true;
    return { localDownloadRules:[], bookmarks: [], history: [], allow: [], manual: [], session: [], active: 0, lowMotion: false, consentMode: "accept", logins: [], neverSave: [], theme: "system", engine: 0, httpsOnly: true, lock: "passwords", lang: "system", notes: {}, deviceId: require("node:crypto").randomUUID() };
  }
}
function syncFilters() {
  filters.allow.clear();
  for (const h of store.allow) filters.allow.add(h);
  filters.manual.clear();
  for (const h of store.manual) filters.manual.add(h);
  filters.consentMode = store.consentMode;
}
const VAULT = ["history", "bookmarks", "autoSyncDeleted","autoHistoryDeleted","bookmarkConflictDecisions","syncReceived", "session", "active", "pinned", "groups", "allow", "manual", "logins", "neverSave", "notes"];
// --- Windows Hello: passwords (and optionally the browser itself) open only after PIN, fingerprint or face
let unlockedUntil = 0,
  helloState = "";
function hello(reason) {
  if (process.platform !== "win32") return Promise.resolve("unavailable");
  const script = [
    "Add-Type -AssemblyName System.Runtime.WindowsRuntime",
    "$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]",
    "function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }",
    "[Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime] | Out-Null",
    "$a = Await ([Windows.Security.Credentials.UI.UserConsentVerifier]::CheckAvailabilityAsync()) ([Windows.Security.Credentials.UI.UserConsentVerifierAvailability])",
    "if ($a -ne 'Available') { Write-Output ('unavailable:' + $a); exit }",
    "$r = Await ([Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync($env:MYHROME_REASON)) ([Windows.Security.Credentials.UI.UserConsentVerificationResult])",
    "Write-Output $r",
  ].join("\n");
  return new Promise((resolve) => {
    require("node:child_process").execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { windowsHide: true, timeout: 180000, env: { ...process.env, MYHROME_REASON: reason } },
      (error, stdout) => {
        const out = String(stdout || "").trim();
        helloState = out.startsWith("unavailable") || (error && !out) ? "unavailable" : "ok";
        resolve(out === "Verified" ? "ok" : helloState === "unavailable" ? "unavailable" : "denied");
      },
    );
  });
}
async function unlock(reason) {
  if (store.lock === "off" || Date.now() < unlockedUntil) return true;
  const r = await hello(reason);
  if (r === "ok") unlockedUntil = Date.now() + 5 * 60 * 1000;
  // without Windows Hello set up there is nothing to check against: the lock cannot apply
  return r !== "denied";
}
let storageWarningShown=false;
function storageWarning(){if(!storageWarningShown&&win&&!win.isDestroyed()){storageWarningShown=true;status(tr("Nie można bezpiecznie zapisać danych. Poprzedni zapis pozostaje bez zmian."));}}
function saveNow() {
  if (!store)return false;
  if(vaultReadFailed||!safeStorage.isEncryptionAvailable()){storageWarning();return false;}
  clearTimeout(saveTimer);
  // Do not replace the previous session with the temporary startup tab while filters load.
  if(!restoringSession){
    Object.assign(store,sessionState.snapshot(tabs.values(),active,store.notes));
    const open=new Set([...tabs.values()].map(t=>t.note).filter(Boolean));
    for(const k of Object.keys(store.notes||{}))if(!open.has(k))delete store.notes[k];
  }
  try {
    const tmp = file() + ".tmp";
    const vault={},rest={...store};
    for(const k of VAULT){vault[k]=store[k];delete rest[k];}
    const data={...rest,vault:safeStorage.encryptString(JSON.stringify(vault)).toString("base64")};
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file());
    vaultWasEncrypted=true;
    storageWarningShown=false;
    return true;
  } catch {storageWarning();return false;}
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}
function tab() {
  return tabs.get(active);
}
function sameSite(a, b) {
  try {
    return siteOfHost(new URL(a).hostname) === siteOfHost(new URL(b).hostname);
  } catch {
    return false;
  }
}
function wcTab(id){return tabsByContents.get(id);}
function downloadRate(d){
  if(!["progress","progressing"].includes(d.status)||(!d.item&&d.type!=="grab")){d.rateMeter?.reset();return null;}
  if(d.type==="grab")return Number.isFinite(d.networkSpeed)&&Date.now()-(d.networkSpeedAt||0)<2500?d.networkSpeed:null;
  d.rateMeter??=new DownloadRate();return d.rateMeter.sample(d.received||0,monotonicClock.now());
}
function emit() {
  pushTimer = null;
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return;
  const t = tab();
  const history = t && !t.wc.isDestroyed() ? t.wc.navigationHistory : null;
  win.webContents.send("state", {
    active,
    panel,
    panelClosing:!panel&&!!panelExitTimer,
    split:splitPair?splitPair.slice():null,
    groupTarget:panel==="tab-group"&&canGroup(tabs.get(groupTarget))?groupTarget:null,
    groupRename:panel==="tab-group"?groupRename:"",downloadRulesFrom,
    remoteTabs:panel==="remote-tabs"?remoteTabView():null,
    syncDevices:panel==="sync-center"?syncDeviceViews():null,
    syncBusy:libraryBusy,
    shield,
    manual: !!t?.url && store.manual.includes(new URL(t.url).hostname),
    consentMode: store.consentMode,
    lowMotion: store.lowMotion,
    batterySaver:store.batterySaver===true,
    reducedEffects:store.lowMotion||store.batterySaver===true,
    memorySaver:store.memorySaver!==false,
    ffmpeg: !!ffmpegPath(),
    passwords: store.logins.map((l) => ({ id: l.id, origin: l.origin, username: l.username })),
    localDownloadRules:downloadRules.clean(store.localDownloadRules),
    browserTheme:browserThemes.clean(store.browserTheme),
    theme: store.theme,
    engine: store.engine,
    engines: ENGINES.map((e) => e[0]),
    listsDate: filtersBuilt,
    httpsOnly: store.httpsOnly,
    lock: store.lock,
    lang: store.lang,
    helloMissing: helloState === "unavailable",
    insecure: !!t?.insecure,
    tabs: [...tabs.values()].map(({ id, title, url, loading, media, allowed, count, error, priv, favicon, sync, note, pinned, groupName, groupCollapsed }) => ({
      sync: sync?.peer.name || "",
      note: !!note,
      pinned: !priv&&pinned===true,
      groupName: !priv&&!pinned?tabGroups.clean(groupName):"",
      groupCollapsed: !priv&&!pinned&&groupCollapsed===true,
      id,
      title,
      priv,
      favicon: favicon || "",
      url,
      loading,
      media: media.size,
      allowed,
      count,
      error,
    })),
    bookmarks: store.bookmarks,
    history: store.history,
    autoSync:store.autoSync===true&&!store.autoSyncUnsafe,
    bookmarkConflicts:settingsReady()?bookmarkConflicts.list(store.bookmarks,conflictAllowed).length:0,
    autoHistory:store.autoHistory===true&&!store.autoHistoryUnsafe,
    downloads: [...downloads.values()].map((d) => {const speed=downloadRate(d);return {
      id: d.id,
      name: d.name,
      received: d.received,
      total: d.total,
      status: d.status,
      pausable: d.pausable,
      retryable: d.status==='interrupted'&&d.retryable===true&&!d.sourceSession,
      error: d.error || "",
      detail: d.detail || "",
      seconds: d.seconds || 0,
      speed,
      eta:remainingSeconds(d.received,d.total,speed),
      etaStage:d.type==="grab",
    };}),
    canBack: history?.canGoBack() || false,
    canForward: history?.canGoForward() || false,
  });
}
function push() {
  if (!pushTimer) pushTimer = setTimeout(emit, 75);
}
function trimPreviews(){if(!store||store.memorySaver===false)return;for(const t of previewPolicy.plan(tabs.values(),active)){previewReleased+=previewPolicy.bytes(t);t.shot=null;}}
const {updateView}=require("./view-budget.cjs"),splitPolicy=require("./split-view.cjs");
let splitPair=null,splitVisible=false;
// A WebContentsView does not own the BrowserWindow: DOM fullscreen alone fills only
// the tab's old bounds. Track the requesting tab and preserve prior F11 state.
let htmlFullscreen=null;
function exitDocumentFullscreen(t){if(t&&!t.wc.isDestroyed())void t.wc.executeJavaScript("if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})").catch(()=>{});}
function enterHtmlFullscreen(t){
  if(!win||win.isDestroyed()||tabs.get(t.id)!==t||active!==t.id||!t.url||t.error){exitDocumentFullscreen(t);return;}
  if(htmlFullscreen?.tab===t)return;
  if(htmlFullscreen)leaveHtmlFullscreen(htmlFullscreen.tab,true);
  const wasNative=win.isFullScreen();
  htmlFullscreen={tab:t,wasNative};
  // Keep the side panel preference but hide all chrome and other tab views.
  splitPair=null;splitVisible=false;++blendSeq;releaseColdBlend();blending=false;blendHold=null;blendWaiting=null;
  win.webContents.send("blend-end");
  if(!wasNative)win.setFullScreen(true);
  layout();push();t.wc.focus();
}
function leaveHtmlFullscreen(t,exitDocument=false,nativeAlreadyLeft=false){
  const saved=htmlFullscreen;if(!saved||saved.tab!==t)return;
  htmlFullscreen=null;
  if(exitDocument)exitDocumentFullscreen(t);
  if(win&&!win.isDestroyed()){
    if(!nativeAlreadyLeft&&!saved.wasNative&&win.isFullScreen())win.setFullScreen(false);
    layout();push();
  }
}
function splitEligible(t){return !!t&&tabs.get(t.id)===t&&splitPolicy.eligible(t)&&!t.wc.isDestroyed()&&!!httpURL(t.wc.getURL());}
function stopSplit(){if(!splitPair)return;splitPair=null;splitVisible=false;++blendSeq;releaseColdBlend();blending=false;blendHold=null;blendWaiting=null;win?.webContents.send("blend-end");layout();push();}
function startSplit(t){const a=tab();if(!splitEligible(a)||!splitEligible(t)||a===t||!win||win.isDestroyed())return;const [w]=win.getContentSize();if(w<splitPolicy.MIN_WIDTH)return status(tr("Powiększ okno, aby użyć widoku dzielonego."));panel="";splitPair=[a.id,t.id];++blendSeq;releaseColdBlend();blending=false;blendHold=null;blendWaiting=null;win.webContents.send("blend-end");layout();push();}
function focusSplit(t){if(!splitVisible||!splitPair?.includes(t.id)||!splitEligible(t)||active===t.id)return;const from=tab();if(from)from.permissionSelection=(from.permissionSelection||0)+1;t.permissionSelection=(t.permissionSelection||0)+1;active=t.id;push();save();}
const addressSuggest=require("./address-suggest.cjs");
let suggestionView=null,suggestionState=null,suggestionLoaded=false;
function closeSuggestions(){
  suggestionState=null;
  if(suggestionView&&!suggestionView.webContents.isDestroyed())suggestionView.setVisible(false);
  if(win&&!win.isDestroyed())win.webContents.send("address-suggestions-closed");
}
function paintSuggestions(){
  const m=suggestionState;
  if(!m||!suggestionView||!suggestionLoaded||!win||win.isDestroyed()||htmlFullscreen)return;
  if(tab()?.id!==m.tab){closeSuggestions();return;}
  const [w,h]=win.getContentSize(),x=Math.max(0,Math.min(w-1,m.x)),width=Math.max(1,Math.min(w-x,m.width)),height=Math.min(h-80,m.rows.length*48+8);
  if(height<48||width<140){closeSuggestions();return;}
  suggestionView.setBounds({x,y:80,width,height});
  win.contentView.addChildView(suggestionView);
  suggestionView.webContents.send("address-suggestions", {rows:m.rows,index:m.index,theme:store.browserTheme||"classic",labels:{search:tr("Szukaj"),history:tr("Historia"),bookmark:tr("Zakładki"),url:tr("Otwórz")}});
  suggestionView.setVisible(true);
  if(suggestionView.webContents.isFocused())win.webContents.focus();
}
function showSuggestions(arg){
  const t=tab();
  if(!t||htmlFullscreen||!arg||typeof arg.query!=="string"||!Number.isFinite(arg.x)||!Number.isFinite(arg.width)){closeSuggestions();return 0;}
  const query=arg.query.trim();
  const rows=addressSuggest.suggestions(query,t.priv?[]:store.bookmarks,t.priv?[]:store.history,ENGINES[store.engine]?.[1]);
  if(!rows.length){closeSuggestions();return 0;}
  suggestionState={tab:t.id,query,rows,index:-1,x:Math.round(arg.x),width:Math.round(arg.width)};
  if(!suggestionView){
    suggestionView=new WebContentsView({webPreferences:{...prefs,preload:path.join(__dirname,"address-suggest-preload.cjs")}});
    suggestionView.setVisible(false);win.contentView.addChildView(suggestionView);
    const wc=suggestionView.webContents;
    wc.setWindowOpenHandler(()=>({action:"deny"}));wc.on("will-navigate",e=>e.preventDefault());
    // The list never needs the keyboard (rows are picked on pointerdown, arrows come from the address bar).
    // A freshly loaded view takes focus, which cut typing after the first letter: give it back while the list is open.
    wc.on("focus",()=>{if(suggestionState&&win&&!win.isDestroyed())win.webContents.focus();});
    wc.once("did-finish-load",()=>{suggestionLoaded=true;paintSuggestions();});
    wc.loadFile(path.join(__dirname,"address-suggest.html")).catch(()=>closeSuggestions());
  }
  paintSuggestions();return rows.length;
}
function chooseSuggestion(index){
  const m=suggestionState,t=tab();
  if(!m||!t||m.tab!==t.id||!Number.isInteger(index)||!m.rows[index])return false;
  const url=m.rows[index].url;closeSuggestions();navigate(t,url);t.wc.focus();return true;
}
function layout() {
  if (!win || win.isDestroyed()) return;
  const [w, h] = win.getContentSize();
  if(htmlFullscreen){
    if(suggestionState)closeSuggestions();
    const owner=htmlFullscreen.tab;splitVisible=false;
    for(const t of tabs.values())updateView(t,t===owner,{x:0,y:0,width:Math.max(1,w),height:Math.max(1,h)});
    return;
  }
  if(splitPair&&(!splitPair.includes(active)||!splitPair.every(id=>splitEligible(tabs.get(id))))){splitPair=null;push();}
  const hasPanel=!!panel||!!panelExitTimer;
  const width=Math.max(1,w-(hasPanel?340:0)),height=Math.max(1,h-80),pair=splitPair&&!hasPanel&&!blending?splitPolicy.bounds(width,height,80):null;
  splitVisible=!!pair;
  for (const t of tabs.values()) {
    const index=pair?splitPair.indexOf(t.id):-1;
    updateView(t,index>=0||((blendHold!==null?t.id===blendHold:t.id===active)&&!!t.url&&!t.error&&!blending),index>=0?pair[index]:{x:0,y:80,width,height});
  }
  if(suggestionState)paintSuggestions();
}
// Switching tabs blends: the outgoing page (a fresh snapshot) fades into the incoming one (its last snapshot) in the
// window's own layer, then the live page takes over. Native page views cannot fade themselves.
// Keep the outgoing view visible while both snapshots are prepared and decoded.
function pageReady(t){return !!t&&(!!t.error||(!t.pendingRestore&&(httpURL(t.url)?t.veilReady===true&&t.domReady===true:!t.loading)));}
function captureTabShot(t){
  if(!t||t.priv||!t.url||t.error||t.wc.isDestroyed()||!pageReady(t))return Promise.resolve(null);
  const url=t.url,epoch=t.permissionEpoch||0;
  return Promise.resolve().then(()=>t.wc.capturePage(undefined,{stayHidden:!t.lastViewVisible})).then(img=>{
    if(img.isEmpty()||t.priv||tabs.get(t.id)!==t||t.url!==url||(t.permissionEpoch||0)!==epoch||!pageReady(t))return null;
    const {width,height}=img.getSize(),k=Math.min(1,1280/Math.max(width,height));
    const data="data:image/jpeg;base64,"+(k<1?img.resize({width:Math.max(1,Math.round(width*k)),height:Math.max(1,Math.round(height*k))}):img).toJPEG(78).toString("base64");
    t.shot=data;t.shotUrl=url;t.shotEpoch=epoch;t.previewAt=Date.now();return data;
  }).catch(()=>null);
}
function shotWithin(p,ms){return new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),ms);p.then(v=>{clearTimeout(timer);resolve(v);},()=>{clearTimeout(timer);resolve(null);});});}
function releaseColdBlend(){const c=blendCold;blendCold=null;if(c&&c.throttle!==undefined&&!c.tab.wc.isDestroyed())try{c.tab.wc.setBackgroundThrottling(c.throttle);}catch{}}
function endBlend(n,focus=true){
  if(n!==blendSeq||!win||win.isDestroyed())return;
  releaseColdBlend();blending=false;blendHold=null;blendWaiting=null;layout();
  win.webContents.send("blend-end",n);
  if(focus){const t=tab();if(t?.url&&!t.error&&!t.wc.isDestroyed())t.wc.focus();else focusAddress();}
}
async function select(id, opts = {}) {
  if(!tabs.has(id))return;
  if(suggestionState)closeSuggestions();
  if(htmlFullscreen&&htmlFullscreen.tab.id!==id)leaveHtmlFullscreen(htmlFullscreen.tab,true);
  const from=tab(),to=tabs.get(id),n=++blendSeq;
  const shown=[...tabs.values()].find(t=>t.lastViewVisible&&!t.priv);
  // A fast second switch cancels the previous transition, without leaving a hidden view.
  releaseColdBlend();
  if(blending){blending=false;blendHold=null;win?.webContents.send("blend-end");}
  blendHold=null;blendWaiting=null;active=id;
  if(splitPair){if(!splitPair.includes(id)){splitPair=null;splitVisible=false;}opts={...opts,instant:true};}
  if(from!==to&&(panel==="tab-search"||panel==="tab-group")){panel="";groupTarget=null;}
  if(from!==to){if(from)from.permissionSelection=(from.permissionSelection||0)+1;to.permissionSelection=(to.permissionSelection||0)+1;}
  if(to.shot&&to.shotUrl===to.url)to.previewAt=Date.now();
  const pending=lazyRestore.take(to,!restoringSession||restoreProtectionSettled);
  const cold=!!(pending||to.url&&!pageReady(to));
  const instant=from===to||store.lowMotion||store.batterySaver===true||opts.instant||!win||win.isDestroyed()||from?.priv||to.priv;
  if(!instant&&(shown||from)&&(shown||from)!==to)blendHold=(shown||from).id;
  if(pending)navigate(to,pending);
  try{win?.setContentProtection(!!to.priv);}catch{}
  push();save();
  if(instant){endBlend(n,from!==to&&(!opts.instant||splitVisible));return;}
  layout();
  const page=!!to.url&&!to.error;
  const cached=t=>t&&t.shotUrl===t.url&&t.shotEpoch===(t.permissionEpoch||0)&&pageReady(t)?t.shot:null;
  const [freshFrom,freshTo]=await Promise.all([
    cached(shown||from)?Promise.resolve(cached(shown||from)):shotWithin(captureTabShot(shown||from),90),
    page&&!cold&&!cached(to)?shotWithin(captureTabShot(to),90):Promise.resolve(cached(to))
  ]);
  if(n!==blendSeq||!win||win.isDestroyed()||active!==id||!tabs.has(id))return;
  const fromShot=freshFrom||cached(shown||from),toShot=cold?fromShot:freshTo||cached(to);
  trimPreviews();
  // Never fade to an empty black image when the hidden renderer has no preview.
  if(page&&!toShot||!fromShot&&!toShot){endBlend(n);return;}
  blendWaiting=n;
  if(cold&&page){blendCold={n,tab:to,done:false,finishing:false};try{blendCold.throttle=to.wc.getBackgroundThrottling();to.wc.setBackgroundThrottling(false);}catch{}}
  win.webContents.send("blend",{n,from:fromShot||null,to:page?toShot:null,page,cold:!!blendCold});
  setTimeout(()=>{if(n===blendSeq&&blendWaiting===n)endBlend(n);},400);
}
function blendHide(n) {
  if(n!==blendSeq||blendWaiting!==n||!win||win.isDestroyed())return;
  blendWaiting=null;blending=n;blendHold=null;layout();
  win.webContents.send("blend",{n,phase:"go"});
  setTimeout(()=>{if(n===blendSeq&&blending===n)finishBlendAnimation(n);},300);
  // Hand off to the real page's own short reveal rather than holding a screenshot for seconds.
  if(blendCold?.n===n)setTimeout(()=>{if(blendCold?.n===n)endBlend(n);},500);
}
function finishBlendAnimation(n){
  if(blending!==n||n!==blendSeq)return;
  if(blendCold?.n!==n){endBlend(n);return;}
  if(blendCold.finishing){return;}
  blendCold.done=true;tryColdReveal();
}
async function tryColdReveal(){
  const c=blendCold;if(!c||!c.done||c.finishing||c.n!==blendSeq||blending!==c.n||!pageReady(c.tab))return;
  c.finishing=true;
  const shot=await shotWithin(captureTabShot(c.tab),90);
  if(blendCold!==c||c.n!==blendSeq||blending!==c.n)return;
  if(!pageReady(c.tab)){c.finishing=false;return;}
  if(!shot){endBlend(c.n);return;}
  win.webContents.send("blend",{n:c.n,phase:"reveal",to:shot});
  setTimeout(()=>{if(blendCold===c)endBlend(c.n);},400);
}
// a new tab starts in the address bar: typing goes there, not to the page or a button
function focusAddress() {
  if (!win || win.isDestroyed()) return;
  win.webContents.focus();
  win.webContents.send("focus-address");
}
function allowed(t) {
  try {
    return store.allow.includes(new URL(t.url).hostname);
  } catch {
    return false;
  }
}
function remember(t) {
  if (!httpURL(t.url) || t.priv) return;
  store.history = [
    { url: t.url, title: t.title || new URL(t.url).hostname, time: Date.now() },
    ...store.history.filter((x) => x && x.url !== t.url),
  ].slice(0, 300);
  save();
}
function setLocation(t, url) {
  if (!tabURL(url) && url !== t.localFileURL) return;
  t.url = url;
  t.allowed = allowed(t);
}
const tabSearch=require("./tab-search.cjs");
const tabGroups=require("./tab-groups.cjs");
let groupTarget=null,groupRename="",downloadRulesFrom="settings";
function sortPinnedTabs(){const ordered=tabGroups.order(tabs.values());tabs.clear();for(const t of ordered)tabs.set(t.id,t);}
function canGroup(t){return !!t&&tabs.get(t.id)===t&&!t.priv&&!t.pinned&&!!tabURL(t.url);}
function setTabGroup(t,name){if(!canGroup(t)||typeof name!=="string")return false;const clean=tabGroups.clean(name);if(name!==""&&!clean)return false;const existing=[...tabs.values()].find(x=>x!==t&&!x.priv&&!x.pinned&&x.groupName===clean);const same=t.groupName===clean;t.groupName=clean;t.groupCollapsed=!!clean&&(same?t.groupCollapsed===true:existing?.groupCollapsed===true);sortPinnedTabs();save();push();return true;}
function toggleGroup(name){const members=[...tabs.values()].filter(t=>!t.priv&&!t.pinned&&t.groupName===name);if(!tabGroups.clean(name)||!members.length)return false;const next=!members[0].groupCollapsed;for(const t of members)t.groupCollapsed=next;save();push();return true;}
function openGroupEditor(t,rename=""){if(!canGroup(t))return;groupRename=rename;groupTarget=t.id;panel="tab-group";layout();push();win?.webContents.focus();}
function togglePinned(t){if(!t||tabs.get(t.id)!==t||t.priv||!tabURL(t.url)||t.groupName)return;t.pinned=!t.pinned;sortPinnedTabs();save();push();}
function showTabSearch(){if(!tab())return;panel="tab-search";layout();push();win?.webContents.focus();}
function zoomPage(wc, direction) {
  if (!wc || wc.isDestroyed()) return;
  wc.setZoomLevel(direction === "reset" ? 0 : Math.max(-4, Math.min(5, wc.getZoomLevel() + (direction === "out" ? -0.5 : 0.5))));
}
function viewPageSource(t) {
  if (!t || t.wc.isDestroyed() || !httpURL(t.wc.getURL())) return;
  const source = new BrowserWindow({parent:win,width:1000,height:760,autoHideMenuBar:true,webPreferences:{...prefs,session:t.wc.session,javascript:false}});
  if(t.priv)source.setContentProtection(true);
  source.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  source.webContents.on("will-navigate",e=>e.preventDefault());
  source.webContents.on("will-redirect",(e,url)=>{if(!httpURL(url))e.preventDefault();});
  t.wc.once("destroyed",()=>{if(!source.isDestroyed())source.destroy();});
  source.loadURL("view-source:"+t.wc.getURL()).catch(()=>{if(!source.isDestroyed())source.destroy();status(tr("Nie udało się otworzyć źródła strony."));});
}
function openPageDevTools(t) {
  if(t && !t.wc.isDestroyed() && httpURL(t.wc.getURL()))t.wc.openDevTools({mode:"detach"});
}
function shortcut(wc, event, input) {
  if (input.type !== "keyDown") return;
  const key = input.key.toLowerCase(),
    ctrl = input.control || input.meta;
  if(htmlFullscreen&&(key==="escape"||key==="f11")){event.preventDefault();leaveHtmlFullscreen(htmlFullscreen.tab,true);return;}
  // Any browser-level navigation or chrome shortcut must first reveal the chrome.
  if(htmlFullscreen&&((ctrl&&(["l","t","p","w","tab","r","d",",","f"].includes(key)||input.shift&&["a","n","m"].includes(key)))||input.alt&&["arrowleft","arrowright"].includes(key)))leaveHtmlFullscreen(htmlFullscreen.tab,true);
  if (ctrl && !input.shift && key === "u") {event.preventDefault();viewPageSource(wcTab(wc.id)||tab());}
  else if (key === "f12" || (ctrl && input.shift && key === "i")) {event.preventDefault();const t=wcTab(wc.id)||tab();if(t?.wc.isDevToolsOpened())t.wc.closeDevTools();else openPageDevTools(t);}
  else if (ctrl && input.shift && key === "a") {event.preventDefault();showTabSearch();}
  else if (ctrl && key === "l") {
    event.preventDefault();
    win.webContents.send("focus-address");
    win.webContents.focus();
  } else if (ctrl && key === "t") {
    event.preventDefault();
    if (input.shift) {
      reopenClosedTab();
    } else newTab();
    if (!input.shift) focusAddress();
  } else if (ctrl && key === "p") {
    event.preventDefault();
    void printPreview(tab());
  } else if (ctrl && input.shift && key === "n") {
    event.preventDefault();
    newTab(undefined, { priv: true });
    focusAddress();
  } else if (ctrl && input.shift && key === "m") {
    event.preventDefault();
    newNote();
  } else if (ctrl && key === "w") {
    event.preventDefault();
    closeTab(active);
  } else if (ctrl && key === "tab") {
    event.preventDefault();
    const ids = [...tabs.keys()],
      i = ids.indexOf(active);
    select(ids[(i + (input.shift ? -1 : 1) + ids.length) % ids.length]);
  } else if (key === "f5" || (ctrl && key === "r")) {
    event.preventDefault();
    const t=wcTab(wc.id)||tab();
    if(!t?.url||t.wc.isDestroyed())return;
    if(htmlFullscreen)leaveHtmlFullscreen(htmlFullscreen.tab,true);
    if(t.pendingRestore){const url=lazyRestore.take(t,restoreProtectionSettled);if(url)navigate(t,url);return;}
    if(t.rendererCrashed){navigate(t,t.url);return;}
    t.error="";layout();
    if((key==="f5"&&ctrl)||input.shift)t.wc.reloadIgnoringCache();
    else t.wc.reload();
  } else if (ctrl && key === "d") {
    event.preventDefault();
    bookmark();
  } else if (ctrl && key === ",") {
    event.preventDefault();
    panel = panel === "settings" ? "" : "settings";
    layout();
    push();
  } else if (ctrl && key === "f") {
    event.preventDefault();
    panel = panel === "find" ? "" : "find";
    layout();
    push();
  } else if (ctrl && ["+", "=", "-", "0"].includes(key)) {
    event.preventDefault();
    zoomPage((wcTab(wc.id)||tab())?.wc, key === "0" ? "reset" : key === "-" ? "out" : "in");
  } else if (key === "f11") {
    event.preventDefault();
    win.setFullScreen(!win.isFullScreen());
  } else if (input.alt && ["arrowleft", "arrowright"].includes(key)) {
    event.preventDefault();
    const history = tab()?.wc.navigationHistory;
    if (key === "arrowleft" && history?.canGoBack()) history.goBack();
    if (key === "arrowright" && history?.canGoForward()) history.goForward();
  }
}
function isClaudeLoginPopup(opener, target) {
  try {
    const sites = ["https://claude.ai", "https://claude.com", "https://platform.claude.com", "https://accounts.google.com"];
    return sites.includes(new URL(opener).origin) && (target === "about:blank" || sites.includes(new URL(target).origin));
  } catch { return false; }
}
function isScriptPopup(url, frameName, disposition) {
  if (url !== "about:blank" && !httpURL(url)) return false;
  return url === "about:blank" || disposition === "new-window" || (!!frameName && frameName !== "_blank");
}
// Links to other programs (mail, phone, meetings, chat) go to Windows after a question. Only these schemes:
// handing arbitrary protocols to the shell can start dangerous system handlers.
const EXTERNAL_SCHEMES = new Set(["mailto", "tel", "sms", "callto", "sip", "webcal", "zoommtg", "zoomus", "msteams", "slack", "spotify", "discord", "steam", "tg", "whatsapp", "viber", "skype", "magnet"]);
let externalAsked = 0;
async function offerExternalApp(url) {
  let scheme;
  try { scheme = new URL(url).protocol.slice(0, -1).toLowerCase(); } catch { return; }
  if (!EXTERNAL_SCHEMES.has(scheme) || !win || win.isDestroyed() || Date.now() - externalAsked < 1500) return;
  externalAsked = Date.now();
  const r = await dialog.showMessageBox(win, { type: "question", title: tr("Otworzyć w aplikacji?"), message: tr("Strona chce otworzyć zewnętrzną aplikację") + " (" + scheme + ":).", detail: String(url).slice(0, 300), buttons: [tr("Anuluj"), tr("Otwórz")], defaultId: 1, cancelId: 0 });
  if (r.response === 1) shell.openExternal(url).catch(() => status(tr("Brak aplikacji, która to otworzy.")));
}
function newTab(url, opts = {}) {
  if (tabs.size >= 32) throw Error(tr("Możesz otworzyć do 32 kart."));
  const id = ++seq;
  const webPreferences = {
    ...prefs, session: opts.priv ? privateContexts.get() : webSession,
    plugins: true, spellcheck: true, nodeIntegrationInSubFrames: true,
    preload: path.join(__dirname, "guest-preload.cjs")
  };
  const view = new WebContentsView(opts.popupContents
    ? { webContents: opts.popupContents } : { webPreferences });
  const wc = view.webContents;
  const t = { id, view, wc, url: "", title: opts.priv ? tr("Karta prywatna") : tr("Nowa karta"), loading: false, media: new Map(), allowed: false, count: 0, error: "", priv: !!opts.priv };
  tabs.set(id,t);tabsByContents.set(wc.id,t);
  wc.setZoomMode("manual");
  wc.on("zoom-changed",(_e,direction)=>{if(direction==="in"||direction==="out")zoomPage(wc,direction);});
  const contentId = wc.id;
  wc.once("destroyed", () => {
    tabsByContents.delete(contentId);
    if (tabs.has(id) && win && !win.isDestroyed() && !win.webContents.isDestroyed()) closeTab(id);
  });
  // WebRTC only uses the default route: no local addresses, no address behind a VPN
  try {
    wc.setWebRTCIPHandlingPolicy("default_public_interface_only");
  } catch {}
  win.contentView.addChildView(view);
  view.setVisible(false);t.lastViewVisible=false;
  wc.setWindowOpenHandler(({ url, referrer, frameName, disposition }) => {
    // a tap on a video never opens a window (click-jacking layers on players)
    if (Date.now() < (t.tapUntil || 0)) {
      t.count++;
      push();
      return { action: "deny" };
    }
    // pop-ups and pop-unders pointing at ad networks never open
    const verdict = filtersReady && httpURL(url) ? filters.request({ url, type: "other", sourceUrl: referrer?.url || t.url }, t.url) : {};
    if (verdict.cancel || verdict.redirect) {
      t.count++;
      push();
    } else if (tabs.size < 32 && (isClaudeLoginPopup(t.url, url) || isScriptPopup(url, frameName, disposition))) {
      // A real popup (window.open with a size or a name, or an empty window the page writes into) keeps
      // window.opener: Google Pay, PayPal and sign-in windows report back to the opener and close themselves.
      // It opens as a tab and closing it returns to the page that opened it.
      return { action: "allow", overrideBrowserWindowOptions: { webPreferences }, createWindow: options => {
        const child = newTab(undefined, { priv: t.priv, instant: true, popupContents: options.webContents });
        child.openerId = t.id;
        return child.wc;
      }};
    } else if (httpURL(url) && tabs.size < 32) newTab(url,{priv:t.priv});
    else if (!httpURL(url)) offerExternalApp(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (event, url, _inPlace, isMainFrame) => {
    if (!httpURL(url)) {
      event.preventDefault();
      if (isMainFrame !== false) offerExternalApp(url);
      return;
    }
    if (Date.now() < (t.tapUntil || 0) && !sameSite(url, t.url)) {
      event.preventDefault();
      t.count++;
      push();
    }
  });
  wc.on("will-redirect", (event, url) => {
    if (!httpURL(url)) event.preventDefault();
  });
  wc.on("did-start-navigation", (_e, url, inPlace, main) => {
    if (main && !inPlace) {
      leaveHtmlFullscreen(t,true);
      t.permissionEpoch=(t.permissionEpoch||0)+1;t.veilReady=false;t.domReady=false;t.shot=null;clearTabPermissions(t.id);clearBlockedBatch(t);
      t.iconRequest=null;t.favicon="";
      recorder.stop(t.wc);
      t.media.clear();
      t.count = 0;
      t.error = "";t.threatBlocked=null;
      setLocation(t, url);
      layout();
      push();
    }
  });
  wc.on("did-navigate", (_e, url) => {
    t.upgraded = null;
    t.insecure = "";
    setLocation(t, url);
    syncLocation(t, url);
    remember(t);
    push();
  });
  wc.on("did-navigate-in-page", (_e, url, main) => {
    if (main) {
      setLocation(t, url);
      syncLocation(t, url);
      save();
      push();
    }
  });
  wc.on("page-favicon-updated",async(_e,icons)=>{
    const u=(icons||[]).find(x=>typeof x==="string"&&x.length<2000&&/^https:\/\//.test(x)&&httpURL(x));
    if(!u||!httpURL(t.url)||wc.isDestroyed())return;
    const epoch=t.permissionEpoch||0,page=t.url;
    // Partition cache by page origin; private contexts never share it.
    const key=JSON.stringify([new URL(page).origin,u]);
    if(t.iconRequest?.key===key)return;
    const request={key};t.iconRequest=request;
    const current=()=>tabs.get(t.id)===t&&!wc.isDestroyed()&&t.iconRequest===request&&(t.permissionEpoch||0)===epoch&&t.url===page;
    try{
      let data=t.priv?undefined:faviconCache.get(key);
      if(data===undefined){
        const {type,bytes}=await readImage((url,options)=>wc.session.fetch(url,options),u,{limit:200000,timeout:8000,headers:{Referer:page}});
        data="data:"+type+";base64,"+bytes.toString("base64");
        if(current()&&!t.priv)faviconCache.set(key,data);
      }
      if(current()&&t.favicon!==data){t.favicon=data;push();}
    }catch{}finally{if(t.iconRequest===request)t.iconRequest=null;}
  });
  wc.on("page-title-updated", (_e, title) => {
    t.title = String(title).slice(0, 180);
    if (t.note && !t.title) t.title = tr("Notatka");
    if (t.url) remember(t);
    push();
  });
  wc.on("did-start-loading", () => {
    t.loading = true;
    push();
  });
  wc.on("dom-ready",()=>{t.domReady=true;if(blendCold?.tab===t)tryColdReveal();});
  wc.on("did-stop-loading", () => {
    t.loading = false;
    if(blendCold?.tab===t)tryColdReveal();
    if(splitPair?.includes(t.id))layout();
    push();
  });
  wc.on("did-fail-load", (_e, code, desc, url, main) => {
    if(main&&t.threatBlocked===url){t.error=tr("Zablokowano zgłoszony adres phishingowy.");layout();push();return;}
    if(main&&webAuthnPolicy.tlsFailure(code)){t.upgraded=null;t.insecure="";t.error=tr("Nie można potwierdzić bezpieczeństwa połączenia TLS. Myhrome nie otworzył tej strony.");layout();push();return;}
    if (main && code !== -3 && t.upgraded) {
      let host = "";
      try {
        host = new URL(url).hostname;
      } catch {}
      if (host === t.upgraded.host) {
        t.error = tr("Ta strona nie ma bezpiecznego połączenia (HTTPS). Dane, które tu wpiszesz lub zobaczysz, mogą zostać podejrzane.");
        t.insecure = t.upgraded.http;
        t.upgraded = null;
        layout();
        push();
        return;
      }
    }
    if (main && code !== -3) {
      t.error =
        code === -202
          ? tr("Nie można potwierdzić certyfikatu tej strony.")
          : code === -105
            ? tr("Nie znaleziono tej strony. Sprawdź adres i połączenie.")
            : tr("Nie udało się otworzyć strony (") + code + ").";
      layout();
      push();
    }
  });
  wc.on("did-finish-load",()=>{if(t.id===active&&!t.pendingRestore&&!t.priv&&httpURL(t.wc.getURL()))mark("firstPageLoad");});
  wc.on("render-process-gone", () => {
    if(tabs.get(t.id)!==t||t.wc!==wc)return;
    leaveHtmlFullscreen(t);
    t.loading=false;t.rendererCrashed=true;
    t.error = tr("Strona została zamknięta. Odśwież kartę, aby ją przywrócić.");
    layout();
    push();
  });
  wc.on("context-menu", (_e, p) => {
    const items = [];
    if (p.misspelledWord) {
      for (const word of (p.dictionarySuggestions || []).slice(0, 5)) items.push({ label: word, click: () => wc.replaceMisspelling(word) });
      if (!p.dictionarySuggestions?.length) items.push({ label: tr("Brak podpowiedzi"), enabled: false });
      items.push({ label: tr("Dodaj „") + p.misspelledWord + tr("” do słownika"), click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: "separator" });
    }
    if (httpURL(p.linkURL))
      items.push({
        label: tr("Otwórz w nowej karcie"),
        click: () => {
          if (tabs.size < 32) newTab(p.linkURL, { background: true, priv: t.priv });
        },
      });
    if (httpURL(p.srcURL) && p.mediaType === "image") items.push({ label: tr("Zapisz obraz…"), click: () => wc.downloadURL(p.srcURL) });
    else if (httpURL(p.srcURL)) items.push({ label: tr("Zapisz plik…"), click: () => wc.downloadURL(p.srcURL) });
    if (httpURL(p.linkURL)) items.push({ label: tr("Zapisz link jako…"), click: () => wc.downloadURL(p.linkURL) });
    items.push({ label: tr("Kopiuj"), role: "copy" }, { label: tr("Wklej"), role: "paste" }, { label: tr("Odśwież"), click: () => wc.reload() });
    if(httpURL(wc.getURL()))items.push({type:"separator"},
      {label:tr("Wyświetl źródło strony"),accelerator:"CmdOrCtrl+U",click:()=>viewPageSource(t)},
      {label:tr("Zbadaj element"),click:()=>{openPageDevTools(t);wc.inspectElement(p.x,p.y);}});
    Menu.buildFromTemplate(items).popup({ window: win });
  });
  wc.on("focus",()=>{if(suggestionState)closeSuggestions();focusSplit(t);});
  wc.on("enter-html-full-screen",()=>enterHtmlFullscreen(t));
  wc.on("leave-html-full-screen",()=>leaveHtmlFullscreen(t));
  wc.on("before-input-event", (e, i) => {focusSplit(t);shortcut(wc,e,i);});
  if (opts.background) {
    layout();
    push();
  } else select(id, { instant: opts.instant });
  if (tabURL(url)){if(opts.deferRestore)prepareRestoredTab(t,url);else navigate(t,url);}
  return t;
}
function newNote(html = "", opts = {}) {
  const id = require("node:crypto").randomUUID().replace(/-/g, "").slice(0, 16);
  store.notes[id] = String(html || "");
  return newTab("myhrome://note/#" + id, opts);
}
function reopenClosedTab(){if(!closedTabs.length){status(tr("Brak zamkniętych kart"));return;}if(tabs.size>=32){status(tr("Możesz otworzyć do 32 kart."));return;}newTab(closedTabs.pop());}
function clearTabPermissions(id){if(permissionsRef)for(const key of permissionsRef){try{if(JSON.parse(key)[0]===id)permissionsRef.delete(key);}catch{}}}
function clearBlockedBatch(t){if(t.blockedTimer)clearTimeout(t.blockedTimer);t.blockedTimer=null;t.blockedBatch?.clear();}
function closeTab(id) {
  const t = tabs.get(id);
  if (!t) return;
  leaveHtmlFullscreen(t,true);
  if(splitPair?.includes(id)){splitPair=null;splitVisible=false;}
  clearBlockedBatch(t);t.iconRequest=null;
  t.sync?.link.close();
  if (t.note) delete store.notes[t.note];
  if (!t.priv && httpURL(t.url)) {
    closedTabs.push(t.url);
    if (closedTabs.length > 20) closedTabs.shift();
  }
  clearTabPermissions(t.id);
  recorder.stop(t.wc);
  win.contentView.removeChildView(t.view);
  tabs.delete(id);
  if (!t.wc.isDestroyed()) t.wc.close();
  for(const [contentId,owner] of tabsByContents)if(owner===t)tabsByContents.delete(contentId);
  if(t.priv&&![...tabs.values()].some(x=>x.priv))privateContexts.retire();
  // closing the last tab closes the browser, like Chrome
  if (!tabs.size) {
    saveNow();
    setImmediate(() => win?.close());
    return;
  }
  if (active === id) select(tabs.has(t.openerId) ? t.openerId : [...tabs.keys()].at(-1), { instant: !!t.openerId });
  layout();
  push();
  save();
}
function prepareRestoredTab(t,url){lazyRestore.defer(t,url);t.note=noteId(url);t.title=t.note?tr("Notatka"):new URL(url).hostname;t.allowed=allowed(t);push();}
function navigate(t, url) {
  if(suggestionState)closeSuggestions();
  if(t&&tabURL(url)){lazyRestore.cancel(t);t.rendererCrashed=false;}
  const note = noteId(url);
  if (t && note) {
    t.note = note;
    t.url = url;
    t.title = tr("Notatka");
    t.error = "";
    t.media.clear();
    if (!(note in store.notes)) store.notes[note] = "";
    layout();
    push();
    t.wc.loadURL(url).catch(() => {});
    save();
    return;
  }
  if (!t || !httpURL(url)) return;
  t.veilReady=false;t.domReady=false;t.shot=null;
  t.url = url;
  t.title = new URL(url).hostname;
  t.error = "";
  t.media.clear();
  t.allowed = allowed(t);
  layout();
  push();
  t.wc.loadURL(url).catch(() => {});
  save();
}
function addMedia(t, url, kind, extra = {}) {
  url = httpURL(url);
  if (!t || !url || !kind || (t.media.size >= 150 && !t.media.has(url))) return;
  const prior = t.media.get(url) || {};
  t.media.set(url, { ...prior, url, kind, name: nameFor(url), ...extra });
}
function streamsOf(t, frameId) {
  return [...t.media.values()].filter((r) => r.kind === "stream" && (frameId == null || r.frame === frameId)).map((r) => r.url);
}
// --- protection ------------------------------------------------------------------------------
// Electron allows one webRequest listener per event, so all decisions go through these handlers.
const COLLAPSIBLE = new Set(["subFrame", "image", "media", "object"]);
function frameUrlOf(d, t) {
  try {
    if (d.frame && !d.frame.detached && httpURL(d.frame.url)) return d.frame.url;
  } catch {}
  return httpURL(d.referrer) || t?.url || "";
}
// Tell the frames of a tab which elements lost their request, so the empty boxes can be collapsed.
function noteBlocked(t, url) {
  t.blockedBatch ||= new Set();
  t.blockedBatch.add(url);
  if (t.blockedTimer) return;
  t.blockedTimer = setTimeout(() => {
    t.blockedTimer = null;
    const urls = [...t.blockedBatch].slice(0, 200);
    t.blockedBatch.clear();
    if (t.wc.isDestroyed()) return;
    try {
      for (const f of t.wc.mainFrame.framesInSubtree) if (!f.detached) f.send("myhrome:blocked", urls);
    } catch {}
  }, 120);
}
function installRequestFilters(s = webSession) {
  s.webRequest.onBeforeRequest((d, callback) => {
    const t = wcTab(d.webContentsId);
    if(t&&d.resourceType==="mainFrame"&&threats?.matches(d.url)){t.error=tr("Zablokowano zgłoszony adres phishingowy.");t.insecure="";t.upgraded=null;t.threatBlocked=d.url;layout();push();return callback({cancel:true});}
    if (t && (d.resourceType === "mainFrame" || d.resourceType === "subFrame")) {
      // tracking parameters never reach the server
      const clean = stripTracking(d.url);
      if (clean !== d.url) return callback({ redirectURL: clean });
      // plain http is upgraded to https; a site without https gets a warning page instead of a silent downgrade
      if (d.resourceType === "mainFrame" && store.httpsOnly && d.url.startsWith("http://")) {
        const host = new URL(d.url).hostname;
        if (!localHost(host) && !(t.priv?t.privateInsecure?.has(host):insecureOk.has(host))) {
          const n = t.upgraded?.host === host && Date.now() - t.upgraded.at < 8000 ? t.upgraded.n + 1 : 1;
          // the https address sends us back to http: the site has no working https
          if (n > 2) {
            t.error = tr("Ta strona nie ma bezpiecznego połączenia (HTTPS). Dane, które tu wpiszesz lub zobaczysz, mogą zostać podejrzane.");
            t.insecure = d.url;
            t.upgraded = null;
            layout();
            push();
            return callback({ cancel: true });
          }
          t.upgraded = { host, http: d.url, at: Date.now(), n };
          return callback({ redirectURL: "https://" + d.url.slice(7) });
        }
      }
    }
    if (!t || d.resourceType === "mainFrame" || t.allowed) return callback({});
    let verdict;
    if (filtersReady) verdict = filters.request({ url: d.url, type: d.resourceType, sourceUrl: frameUrlOf(d, t), requestId: String(d.id) }, t.url);
    else verdict = { cancel: blocked(d.url) };
    if (verdict.cancel || verdict.redirect) {
      t.count++;
      push();
      if (COLLAPSIBLE.has(d.resourceType)) noteBlocked(t, d.url);
    }
    if (verdict.redirect) callback({ redirectURL: verdict.redirect });
    else callback({ cancel: !!verdict.cancel });
  });
  // every request: Global Privacy Control, referer cut to the origin across sites, no cookies to third parties
  s.webRequest.onBeforeSendHeaders((d, callback) => {
    const headers = d.requestHeaders || {};
    headers["Sec-GPC"] = "1";
    for (const name of Object.keys(headers)) {
      const lower = name.toLowerCase();
      if (lower === "referer") {
        try {
          if (!sameSite(headers[name], d.url)) headers[name] = new URL(headers[name]).origin + "/";
        } catch {
          delete headers[name];
        }
      } else if (lower === "cookie" && thirdParty(d)) delete headers[name];
    }
    callback({ requestHeaders: headers });
  });
  s.webRequest.onHeadersReceived((d, callback) => {
    const t = wcTab(d.webContentsId);
    let headers = null;
    if (thirdParty(d))
      for (const name of Object.keys(d.responseHeaders || {}))
        if (name.toLowerCase() === "set-cookie") {
          headers = headers || { ...d.responseHeaders };
          delete headers[name];
        }
    if (!filtersReady || !t || t.allowed || (d.resourceType !== "mainFrame" && d.resourceType !== "subFrame")) return callback(headers ? { responseHeaders: headers } : {});
    const directives = filters.csp({ url: d.url, type: d.resourceType === "mainFrame" ? "main_frame" : "sub_frame", sourceUrl: d.url }, d.resourceType === "mainFrame" ? d.url : t.url);
    if (!directives) return callback(headers ? { responseHeaders: headers } : {});
    headers = headers || { ...(d.responseHeaders || {}) };
    const existing = [];
    for (const name of Object.keys(headers))
      if (name.toLowerCase() === "content-security-policy") {
        existing.push(...headers[name]);
        delete headers[name];
      }
    headers["Content-Security-Policy"] = [...existing, directives];
    callback({ responseHeaders: headers });
  });
}
// a request to another site than the page in the tab (its own page load is always first party)
function thirdParty(d) {
  if (d.resourceType === "mainFrame") return false;
  const t = wcTab(d.webContentsId);
  if (!t || !t.url) return false;
  return !sameSite(d.url, t.url);
}
function compileFilters(texts, resources) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      app.isPackaged ? path.join(process.resourcesPath, "filter-worker.cjs") : path.join(__dirname, "filter-worker.cjs"),
      { workerData: { texts, resources } },
    );
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", (code) => {
      if (code) reject(Error(tr("Kompilacja filtrów nie powiodła się")));
    });
  });
}
const ENGINE = { ads: "engine-ads.bin", annoyances: "engine-annoyances.bin", info: "engine.json" };
function readInfo(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, ENGINE.info), "utf8"));
  } catch {
    return null;
  }
}
async function initShield(refresh = false) {
  if (initializing) return;
  initializing = true;
  const cache = path.join(app.getPath("userData"), "shield-v" + shared.spec.version),
    bundled = path.join(__dirname, "..", "assets");
  try {
    let dir = bundled;
    if (refresh) {
      const data = await shared.fetchAll((url, o) => webSession.fetch(url, o));
      const texts = Object.fromEntries(Object.entries(data.engines).map(([k, v]) => [k, v.map((l) => l.text)]));
      const bins = await compileFilters(texts, data.resources);
      await fs.promises.mkdir(cache, { recursive: true });
      for (const k of ["ads", "annoyances"]) await fs.promises.writeFile(path.join(cache, ENGINE[k]), bins[k]);
      await fs.promises.writeFile(path.join(cache, ENGINE.info), JSON.stringify({ version: shared.spec.version, built: new Date().toISOString() }));
      dir = cache;
    } else {
      const a = readInfo(bundled),
        b = readInfo(cache);
      if (b && a && b.version === a.version && b.built > a.built) dir = cache;
    }
    const loadEngines=async directory=>{const [ads,annoyances]=await Promise.all(["ads","annoyances"].map(k=>fs.promises.readFile(path.join(directory,ENGINE[k]))));return {ads:FiltersEngine.deserialize(ads),annoyances:FiltersEngine.deserialize(annoyances)};};
    let engines;
    try{engines=await loadEngines(dir);}catch(e){if(dir===bundled)throw e;dir=bundled;engines=await loadEngines(dir);}
    if (!win || win.isDestroyed()) return;
    filters.setEngines(engines);
    filtersReady = true;
    filtersBuilt = readInfo(dir)?.built || filtersBuilt;
    shield = "lists";
    mark("protectionReady");
    push();
    if (refresh && refresh !== "auto") for (const t of tabs.values()) if (t.url&&!t.pendingRestore) t.wc.reload();
    if (!refresh) {
      // filter lists older than a week are refreshed quietly in the background
      const info = readInfo(dir);
      if (!info || Date.now() - Date.parse(info.built) > 7 * 24 * 3600 * 1000) setTimeout(() => initShield("auto").catch(() => {}), 90000);
    }
  } catch (error) {
    if (!filtersReady) shield = "starter";
    push();
    if (refresh) throw error;
  } finally {
    initializing = false;
  }
}
function loadConsentRules() {
  if (consentRules) return consentRules;
  try {
    consentRules = require("@duckduckgo/autoconsent/rules/compact-rules.json");
  } catch {
    consentRules = false;
  }
  return consentRules;
}

async function scan() {
  const t = tab();
  if (!t?.url) return [];
  const initial = t.url;
  try {
    const rows = await t.wc.executeJavaScript(
      `Array.from(document.querySelectorAll('video,audio,video source,audio source,a[href]')).slice(0,600).map(e=>({url:e.currentSrc||e.src||e.href||'',mime:e.type||'',tag:e.tagName,duration:Number.isFinite(e.duration)?e.duration:0})).filter(x=>x.url)`,
    );
    if (tab() !== t || t.url !== initial) return [];
    if (Array.isArray(rows))
      for (const r of rows)
        if (typeof r.url === "string")
          addMedia(
            t,
            r.url,
            mediaKind(r.url, r.mime) || (["VIDEO", "AUDIO"].includes(r.tag) && httpURL(r.url) ? r.tag.toLowerCase() : null),
            { duration: Number(r.duration) || 0 },
          );
  } catch {}
  push();
  return [...t.media.values()];
}
function bookmark() {
  const t = tab();
  if (!httpURL(t?.url)) return;
  const index = store.bookmarks.findIndex((b) => b.url === t.url);
  if(index>=0){rememberAutoDeletion(t.url);store.bookmarks.splice(index,1);}
  else{store.autoSyncDeleted=autoSync.restore(store.autoSyncDeleted||[],t.url);store.bookmarks.unshift({url:t.url,title:t.title});}
  save();
  push();
}
async function command(event, cmd, arg) {
  if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw Error("Unauthorized");
  if (typeof cmd !== "string" || cmd.length > 40) throw Error("Invalid command");
  const t = tab();
  switch (cmd) {
    case "app-confirm": {const r=await dialog.showMessageBox(win,{message:String(arg||"").slice(0,4000),buttons:[tr("Anuluj"),tr("OK")],defaultId:0,cancelId:0});return r.response===1;}
    case "app-alert": await dialog.showMessageBox(win,{message:String(arg||"").slice(0,4000),buttons:[tr("OK")]});return true;
    case "state":
      emit();
      break;
    case "cookies":
      if (t?.url) {
        const h = new URL(t.url).hostname;
        if (store.manual.includes(h)) store.manual = store.manual.filter((x) => x !== h);
        else {
          store.manual.push(h);
          for (const c of await t.wc.session.cookies.get({ url: t.url }))
            if (/^(OptanonConsent|OptanonAlertBoxClosed|CookieConsent|didomi_token|euconsent-v2|cmplz_.*|cookieyes-consent|__cmpcc|__cmpconsent.*|addtl_consent|FCCDCF|FCNEC|uc_settings|CookieScriptConsent|cookielawinfo-.*|borlabs-cookie|axeptio_.*|klaro|tarteaucitron|_iub_cs-.*|consentUUID|consentDate|OTAdditionalConsentString|wp-consent|cookie_consent|cookies_accepted|cookieconsent_status)$/i.test(c.name))
              await t.wc.session.cookies.remove(new URL(t.url).origin + c.path, c.name);
        }
        syncFilters();
        save();
        t.wc.reload();
        push();
      }
      break;
    case "record-stop":
      recorder.stop();
      break;
    case "record-write":
      return recorder.write(arg.id, arg.b, null);
    case "record-end":
      if (recorder.owns(arg.id, null)) recorder.finish(arg.id, arg.ok);
      break;
    case "menu": {
      const open = (key) => () => {
        panel = key;
        layout();
        push();
      };
      const page = !!httpURL(t?.url);
      const splitChoices=[...tabs.values()].filter(x=>x!==t&&splitEligible(x));
      Menu.buildFromTemplate([
        { label: tr("Nowa karta"), accelerator: "CmdOrCtrl+T", click: () => (newTab(), focusAddress()) },
        { label: tr("Przywróć zamkniętą kartę"), enabled: closedTabs.length>0, click: reopenClosedTab },
        { label: tr("Nowa karta prywatna"), accelerator: "CmdOrCtrl+Shift+N", click: () => (newTab(undefined, { priv: true }), focusAddress()) },
        { label: tr("Nowa notatka"), accelerator: "CmdOrCtrl+Shift+M", click: () => newNote() },
        { label: tr("Szukaj kart"), accelerator: "CmdOrCtrl+Shift+A", click: showTabSearch },
        ...(splitPair?[{label:tr("Zamknij widok dzielony"),click:stopSplit}]:[{label:tr("Widok dzielony"),enabled:splitEligible(t)&&splitChoices.length>0,submenu:splitChoices.map(x=>({label:(x.title||x.url).slice(0,80).replace(/&/g,"&&"),click:()=>startSplit(x)}))}]),
        { type: "separator" },
        { label: tr("Zakładki"), click: open("bookmarks") },
        { label: tr("Historia"), click: open("history") },
        { label: tr("Pobrane"), click: open("downloads") },
        { type: "separator" },
        { label: tr("Narzędzia strony"), enabled: page || !!t?.localFileURL, submenu:[
        { label: tr("Tryb czytania"), enabled: page, click: () => tab()?.wc.send("myhrome:reader") },
        { label: tr("Przetłumacz stronę"), enabled: page, submenu: translationPolicy.languages.map(([code,label])=>({label:tr(label),click:()=>void translate(t,code).catch(()=>status(tr("Nie udało się otworzyć tłumaczenia.")))})) },
        { label: tr("Pobierz wideo i audio"), enabled: page, click: open("media") },
        { label: tr("Uzupełnij formularz"), enabled: page&&!t?.priv&&t?.url?.startsWith("https:"), click: ()=>void fillCurrentForm().catch(()=>status(tr("Nie udało się uzupełnić formularza."))) },
        { label: tr("Znajdź na stronie"), accelerator: "CmdOrCtrl+F", enabled: page, click: open("find") },
        { label: tr("Drukuj…"), accelerator: "CmdOrCtrl+P", enabled: page || !!t?.localFileURL, click: () => void printPreview(t) },
        { label: tr("Zapisz jako PDF…"), enabled: page, click: () => savePdf(tab()) },
        ]},
        { type: "separator" },
        { label: tr("Ustawienia"), accelerator: "CmdOrCtrl+,", click: open("settings") },
      ]).popup({ window: win });
      break;
    }
    case "tab-search":
      return panel==="tab-search"?tabSearch.search(tabs.values(),tab(),arg):[];
    case "tab-search-open": {
      const target=Number.isInteger(arg)?tabs.get(arg):null;
      if(panel!=="tab-search"||!tabSearch.canOpen(tab(),target))return false;
      panel="";select(target.id);layout();push();return true;
    }
    case "tab-drop": {
      const source=tabs.get(arg?.source);
      const target=arg?.zone==="end"?null:tabs.get(arg?.target);
      if(!canGroup(source)||arg?.zone!=="end"&&!canGroup(target))return false;
      const ordered=tabGroups.drop([...tabs.values()],source,target,arg?.zone,tr("Grupa"));
      if(!ordered)return false;
      tabs.clear();for(const t of ordered)tabs.set(t.id,t);save();push();return true;
    }
    case "tab-group-save": {
      if(panel!=="tab-group"||!Number.isInteger(arg?.id)||arg.id!==groupTarget||!tabGroups.clean(arg?.name))return false;
      const target=tabs.get(groupTarget);if(groupRename){if(!canGroup(target)||target.groupName!==groupRename||!tabGroups.rename([...tabs.values()],groupRename,arg.name))return false;sortPinnedTabs();save();}else if(!setTabGroup(target,arg.name))return false;groupTarget=null;groupRename="";panel="";layout();push();return true;
    }
    case "tab-group-menu": {
      const name=tabGroups.clean(arg);if(!name||name!==arg)return false;
      const members=()=>[...tabs.values()].filter(x=>canGroup(x)&&x.groupName===name);
      if(!members().length)return false;
      Menu.buildFromTemplate([{label:tr("Zmień nazwę grupy"),click:()=>{const t=members()[0];if(t)openGroupEditor(t,name);}},{label:tr("Rozwiąż grupę"),click:()=>{if(tabGroups.ungroup([...tabs.values()],name)){sortPinnedTabs();save();push();}}}]).popup({window:win});return true;
    }
    case "tab-group-toggle":
      return typeof arg==="string"&&toggleGroup(arg);
    case "tab-menu": {
      const target=Number.isInteger(arg)?tabs.get(arg):null;if(!target)return;
      const names=[...new Set([...tabs.values()].filter(x=>!x.priv&&!x.pinned).map(x=>tabGroups.clean(x.groupName)).filter(Boolean))];
      const items=[{label:tr(target.pinned?"Odepnij kartę":"Przypnij kartę"),enabled:!target.priv&&!target.groupName&&!!tabURL(target.url),click:()=>togglePinned(target)}];
      if(canGroup(target)){items.push({label:tr("Dodaj do grupy"),submenu:[{label:tr("Nowa grupa"),click:()=>openGroupEditor(target)},...names.map(name=>({label:name.replace(/&/g,"&&"),type:"radio",checked:target.groupName===name,click:()=>setTabGroup(target,name)}))]});if(target.groupName)items.push({label:tr("Usuń z grupy"),click:()=>setTabGroup(target,"")});}
      if(splitPair)items.push({label:tr("Zamknij widok dzielony"),click:stopSplit});else if(target!==t&&splitEligible(target)&&splitEligible(t))items.push({label:tr("Pokaż obok bieżącej karty"),click:()=>startSplit(target)});
      items.push({label:tr("Szukaj kart"),accelerator:"CmdOrCtrl+Shift+A",click:showTabSearch});Menu.buildFromTemplate(items).popup({window:win});break;
    }
    case "new":
      newTab();
      focusAddress();
      break;
    case "new-private":
      newTab(undefined, { priv: true });
      focusAddress();
      break;
    case "open-new":
      if (httpURL(arg)) newTab(arg);
      break;
    case "download-rule-folder": {
      if(panel!=="download-rules")return null;
      const r=await dialog.showOpenDialog(win,{title:tr("Wybierz katalog"),properties:["openDirectory","createDirectory"],defaultPath:app.getPath("downloads")});
      return !r.canceled&&panel==="download-rules"?r.filePaths[0]:null;
    }
    case "download-rules-save": {
      if(panel!=="download-rules"||!Array.isArray(arg)||arg.length>64)return false;
      const next=downloadRules.clean(arg);if(next.length!==arg.length)throw Error(tr("Nieprawidłowa reguła pobierania."));
      const old=store.localDownloadRules;store.localDownloadRules=next;
      if(!saveNow()){store.localDownloadRules=old;return false;}push();return true;
    }
    case "set": {
      const { key, value } = arg || {};
      if (key === "theme" && ["system", "light", "dark"].includes(value)) {
        store.theme = value;
        nativeTheme.themeSource = value;
      } else if(key==="browserTheme"&&browserThemes.ids.includes(value)){store.browserTheme=value;dialog.refresh();refreshPlayerTheme();win?.setTitleBarOverlay(titleBar());win?.setBackgroundColor(currentPalette()?.bg||(nativeTheme.shouldUseDarkColors?"#1f2023":"#ffffff"));}
      else if (key === "engine" && Number.isInteger(value) && value >= 0 && value < ENGINES.length) store.engine = value;
      else if (key === "lowMotion") store.lowMotion = !!value;
      else if (key === "memorySaver" && typeof value==="boolean") {store.memorySaver=value;trimPreviews();}
      else if (key === "batterySaver" && typeof value==="boolean") store.batterySaver=value;
      else if (key === "httpsOnly") store.httpsOnly = !!value;
      else if (key === "lang" && ["system", "pl", "en"].includes(value)) {
        store.lang = value;
        saveNow();
        app.relaunch();
        app.quit();
        break;
      }
      else if (key === "lock" && ["off", "passwords", "start"].includes(value)) {
        // changing or removing the lock needs the lock itself
        if (store.lock !== "off" && !(await unlock(tr("Zmień blokadę Myhrome")))) throw Error(tr("Nie potwierdzono tożsamości."));
        store.lock = value;
      }
      else if (key === "consentMode" && ["accept", "reject"].includes(value)) {
        store.consentMode = value;
        syncFilters();
      } else throw Error(tr("Nieznane ustawienie"));
      save();
      push();
      break;
    }
    case "clear-data":
      await webSession.clearStorageData();
      await webSession.clearCache();
      break;
    case "clear-permissions":
      permissionsRef?.clear();
      break;
    case "make-default":
      makeDefault();
      break;
    case "about":
      return about();
    case "performance-copy":
      if(panel==="about"){clipboard.writeText(JSON.stringify(performanceSnapshot(),null,2));status(tr("Skopiowano diagnostykę"));return true;}return false;
    case "check-update":
      return checkForUpdate(true);
    case "threat-info":
      return threats?.info()||{count:0,updated:0,running:false,failed:true};
    case "threat-refresh":
      await threats?.refresh();return threats?.info();
    case "form-profile-read":
      if(panel!=="form-profile"||await hello(tr("Dane formularzy"))!=="ok")throw Error(tr("Nie potwierdzono tożsamości."));
      if(panel!=="form-profile")return null;
      return formProfile.read(formProfilePath(),safeStorage);
    case "form-profile-save":
      if(panel!=="form-profile"||await hello(tr("Dane formularzy"))!=="ok")throw Error(tr("Nie potwierdzono tożsamości."));
      if(panel!=="form-profile")return false;
      formProfile.write(formProfilePath(),safeStorage,arg);status(tr("Dane formularzy zapisane."));return true;
    case "fill-form":
      return fillCurrentForm();
    case "insecure":
      if (t?.insecure) {
        const u = t.insecure;
        if(t.priv){t.privateInsecure??=new Set();t.privateInsecure.add(new URL(u).hostname);}else insecureOk.add(new URL(u).hostname);
        t.insecure = "";
        navigate(t, u);
      }
      break;
    case "blend-ready":
      blendHide(Number(arg));
      break;
    case "blend-done":
      if(blending===Number(arg))finishBlendAnimation(Number(arg));
      break;
    case "blend-revealed":
      if(blendCold?.n===Number(arg)&&blendCold.finishing)endBlend(Number(arg));
      break;
    case "blend-abort":
      if(Number(arg)===blendSeq)endBlend(Number(arg));
      break;
    case "select":
      select(Number(arg));
      break;
    case "close":
      closeTab(Number(arg));
      break;
    case "note":
      newNote();
      break;
    case "library-sync":
      return sendLibrary();
    case "sync-device-action":
      return syncDeviceAction(arg);
    case "remote-tabs":
      return requestRemoteTabs();
    case "remote-tab-open":
      return openRemoteTab(arg);
    case "sync-now":
      return chooseSyncNow();
    case "sync-status":
      return showSyncStatus();
    case "bookmark-conflicts":
      return reviewBookmarkConflicts();
    case "library-pairs":
      return managePairs();
    case "device-pair":
      return pairDevice();
    case "device-qr":
      if(panel!=="sync-qr"||!settingsReady()||libraryBusy)return null;
      qrInvitation=pairQR.invitation(store.deviceId);return {image:pairQR.image(qrInvitation.text),expires:qrInvitation.expires};
    case "settings-transfer":
      return sendSettings();
    case "backup-export":
      return backupFile(true,arg);
    case "backup-import":
      return backupFile(false,arg);
    case "library-auto-history": {
      if(arg!==true){store.autoHistory=false;saveNow();push();break;}
      if(vaultReadFailed||store.autoHistoryUnsafe||!safeStorage.isEncryptionAvailable())throw Error(tr("Automatyczna synchronizacja niedostępna."));
      const r=await dialog.showMessageBox(win,{type:"question",title:tr("Automatyczna synchronizacja historii"),message:tr("Udostępniaj nowe wizyty zaufanym urządzeniom. Włącz na obu urządzeniach."),detail:tr("Tylko wizyty od momentu włączenia. Wyczyszczenie historii wyłącza synchronizację. Hasła nie są wysyłane."),buttons:[tr("Anuluj"),tr("Włącz")],defaultId:0,cancelId:0});
      if(r.response===1&&!store.autoHistory){store.autoHistorySince=Date.now();store.autoHistory=true;if(!saveNow()){store.autoHistory=false;throw Error(tr("Automatyczna synchronizacja niedostępna."));}push();}break;
    }
    case "library-auto": {
      if(arg!==true){store.autoSync=false;saveNow();push();break;}
      if(vaultReadFailed||store.autoSyncUnsafe||!safeStorage.isEncryptionAvailable())throw Error(tr("Automatyczna synchronizacja niedostępna."));
      const r=await dialog.showMessageBox(win,{type:"question",title:tr("Automatyczna synchronizacja zakładek"),message:tr("Wymieniaj zakładki z zaufanymi urządzeniami, gdy Myhrome jest aktywne. Włącz na obu urządzeniach."),detail:tr("Historia i hasła nie są wysyłane. Usunięcia pozostają lokalne. Różnice nazw i folderów możesz rozwiązać w Myhrome Sync."),buttons:[tr("Anuluj"),tr("Włącz")],defaultId:0,cancelId:0});
      if(r.response===1){store.autoSync=true;if(!saveNow()){store.autoSync=false;throw Error(tr("Automatyczna synchronizacja niedostępna."));}push();}break;
    }
    case "sync-scan": {
      lastScan=await syncHub().scan();return lastScan.map(({id,name,platform})=>({id,name,platform,paired:!!livePair({id})}));
    }
    case "sync-offer": {
      if (!t || !tabURL(t.url) || t.priv) throw Error(tr("Najpierw otwórz stronę"));
      const device = lastScan.find((d) => d.id === arg);
      if (!device) throw Error(tr("Urządzenie zniknęło z sieci. Wyszukaj ponownie."));
      const paired=fs.existsSync(path.join(app.getPath("userData"),"sync-pairs.bin"))?pairStore().get(device.id):null;
      status(tr("Czekam na akceptację na ") + device.name + "…");
      let link;
      try {
        link = await syncHub().offer(device, { kind: t.note ? "note" : "web", url: t.note ? "" : t.url, title: t.title, note: t.note ? store.notes[t.note] || "" : undefined },paired?undefined:l=>{status(tr("Kod połączenia: ")+l.verificationCode()+" "+tr("Porównaj go na ")+device.name+".");return true;},paired?.secret);
      } catch (e) {
        throw Error(e.message === "rejected" ? device.name + tr(" odrzucił synchronizację.") : tr("Nie udało się połączyć z ") + device.name + ".");
      }
      if (!tabs.has(t.id)||t.priv||link.closed||paired&&livePair(device)?.secret!==paired.secret) return link.close();
      t.sync?.link.close();attachSync(t, link);
      status(tr("Karta zsynchronizowana z ") + device.name);
      break;
    }
    case "sync-stop":
      if (t?.sync) {
        const name = t.sync.peer.name;
        t.sync.link.close();
        status(tr("Zakończono synchronizację z ") + name);
      }
      break;
    case "address-suggestions": return showSuggestions(arg);
    case "address-suggest-hide": closeSuggestions();return true;
    case "address-suggest-key": {
      const m=suggestionState;if(!m||m.tab!==t?.id)return false;
      if(arg!=="up"&&arg!=="down")return false;
      m.index=arg==="down"?Math.min(m.rows.length-1,m.index+1):Math.max(-1,m.index-1);paintSuggestions();return true;
    }
    case "address-suggest-accept": {
      const m=suggestionState;
      if(m&&m.tab===t?.id&&m.query===String(arg||"").trim()&&m.index>=0&&chooseSuggestion(m.index))return true;
      closeSuggestions();const url=address(arg,ENGINES[store.engine]?.[1]);if(!url)throw Error(tr("Nieprawidłowy lub nieobsługiwany adres."));navigate(t,url);t?.wc.focus();return true;
    }
    case "go": {
      const url = address(arg, ENGINES[store.engine]?.[1]);
      if (!url) throw Error(tr("Nieprawidłowy lub nieobsługiwany adres."));
      navigate(t, url);
      t?.wc.focus();
      break;
    }
    case "open":
      if (httpURL(arg)) navigate(t, arg);
      break;
    case "back":
      if (t?.wc.navigationHistory.canGoBack()) t.wc.navigationHistory.goBack();
      break;
    case "forward":
      if (t?.wc.navigationHistory.canGoForward()) t.wc.navigationHistory.goForward();
      break;
    case "reload":
      if(t?.pendingRestore){const url=lazyRestore.take(t,restoreProtectionSettled);if(url)navigate(t,url);break;}
      if (t?.url) {
        if(t.rendererCrashed){navigate(t,t.url);break;}
        t.error = "";
        layout();
        t.loading ? t.wc.stop() : t.wc.reload();
      }
      break;
    case "home":
      newTab();
      focusAddress();
      break;
    case "panel": {
      const previousPanel=panel;
      if(arg==="download-rules"&&panel!=="download-rules")downloadRulesFrom=previousPanel==="downloads"?"downloads":"settings";
      if (arg === "passwords" && panel !== "passwords" && !(await unlock(tr("Pokaż zapisane hasła")))) throw Error(tr("Nie potwierdzono tożsamości."));
      panel = panel === arg ? "" : ["media", "downloads", "bookmarks", "history", "shield", "find", "passwords", "settings", "download-rules", "about", "sync", "form-profile","backup","sync-center","sync-qr"].includes(arg) ? arg : "";
      if(panel!=="sync-qr")qrInvitation=null;
      if(panel!=="remote-tabs")remoteTabSnapshot=null;
      if(panelExitTimer){clearTimeout(panelExitTimer);panelExitTimer=null;}
      if(previousPanel&&!panel&&!store.lowMotion&&!store.batterySaver){
        panelExitTimer=setTimeout(()=>{panelExitTimer=null;layout();push();},165);
        if(pushTimer)clearTimeout(pushTimer);emit();layout();
      }else{layout();push();}
      break;
    }
    case "scan":
      return scan();
    case "variants": {
      if (!t?.media.has(arg) || t.media.get(arg).kind !== "stream") return [];
      const result = await converter.inspect(arg,t.url,t.wc.session);
      if (tab() !== t) return [];
      for (const v of result.variants || []) addMedia(t, v.url, "stream", { label: v.label });
      push();
      return [...t.media.values()];
    }
    case "download":
      if (t?.media.has(arg) && t.media.get(arg).kind !== "stream"&&httpURL(arg)){if(t.priv)t.wc.downloadURL(arg);else t.wc.session.downloadURL(arg,{headers:{Referer:t.url}});}
      break;
    case "convert": {
      if (!arg || typeof arg !== "object" || !t?.media.has(arg.url)) throw Error(tr("Nie odnaleziono źródła w bieżącej karcie."));
      await converter.add(t.media.get(arg.url),arg.mode,t.url,undefined,t.wc.session);
      push();
      break;
    }
    case "bookmark":
      bookmark();
      break;
    case "reopen-closed":
      reopenClosedTab();
      break;
    case "import-bookmarks": {
      const picked=await dialog.showOpenDialog(win,{title:tr("Importuj zakładki"),properties:["openFile"],filters:[{name:"HTML",extensions:["html","htm"]}]});
      if(picked.canceled||!picked.filePaths[0])break;
      const file=picked.filePaths[0];
      if((await fs.promises.stat(file)).size>bookmarkIO.MAX)throw Error(tr("Plik zakładek jest za duży."));
      const imported=bookmarkIO.parse(await fs.promises.readFile(file,"utf8"));
      const next=bookmarkIO.merge(store.bookmarks,imported),count=next.length-store.bookmarks.length;
      store.bookmarks=next;save();push();status(tr("Dodano zakładki: ")+count);
      break;
    }
    case "export-bookmarks": {
      const picked=await dialog.showSaveDialog(win,{title:tr("Eksportuj zakładki"),defaultPath:"Myhrome-bookmarks.html",filters:[{name:"HTML",extensions:["html"]}]});
      if(!picked.canceled&&picked.filePath){await fs.promises.writeFile(picked.filePath,bookmarkIO.serialize(store.bookmarks),"utf8");status(tr("Zakładki zapisane"));}
      break;
    }
    case "import-history": {
      const picked=await dialog.showOpenDialog(win,{title:tr("Importuj historię"),properties:["openFile"],filters:[{name:"JSON",extensions:["json"]}]});
      if(picked.canceled||!picked.filePaths[0])break;
      try{const file=picked.filePaths[0];if((await fs.promises.stat(file)).size>historyIO.MAX)throw Error();const next=historyIO.merge(store.history,historyIO.parse(await fs.promises.readFile(file,"utf8")));const count=next.length-store.history.length;store.history=next;save();push();status(tr("Dodano wpisy historii: ")+count);}catch{throw Error(tr("Nie udało się odczytać lub zapisać historii."));}break;
    }
    case "export-history": {
      const picked=await dialog.showSaveDialog(win,{title:tr("Eksportuj historię"),defaultPath:"Myhrome-history.json",filters:[{name:"JSON",extensions:["json"]}]});
      if(!picked.canceled&&picked.filePath){try{await fs.promises.writeFile(picked.filePath,historyIO.serialize(store.history),"utf8");status(tr("Historia zapisana"));}catch{throw Error(tr("Nie udało się odczytać lub zapisać historii."));}}break;
    }
    case "clear-history":
      store.autoHistory=false;store.autoHistorySince=Date.now();store.autoHistoryDeleted=[];
      store.history = [];closedTabs.length=0;
      saveNow();
      push();
      break;
    case "toggle-site":
      if (t?.url) {
        const h = new URL(t.url).hostname;
        store.allow = t.allowed ? store.allow.filter((x) => x !== h) : [...store.allow, h];
        syncFilters();
        save();
        for (const x of tabs.values()) x.allowed = allowed(x);
        t.wc.reload();
        push();
      }
      break;
    case "consent-mode":
      store.consentMode = store.consentMode === "reject" ? "accept" : "reject";
      syncFilters();
      save();
      push();
      break;
    case "grab-page":
      if (!httpURL(t?.url)) throw Error(tr("Najpierw otwórz stronę z wideo."));
      await grabber.add({ page: t.url, referer: t.url, audio: arg === "audio", title: t.title, manifests: streamsOf(t),sourceSession:t.wc.session });
      push();
      break;
    case "motion":
      store.lowMotion = !store.lowMotion;
      save();
      push();
      break;
    case "pause": {
      const d = downloads.get(arg);
      if (d?.item && d.pausable) {
        d.rateMeter?.reset();
        d.item.isPaused() ? d.item.resume() : d.item.pause();
        d.status=d.item.isPaused()?"paused":"progressing";push();
      }
      break;
    }
    case "retry-download": {
      const d=downloads.get(arg);if(d?.status==="interrupted"&&d.retryable){if(d.type==="grab")await grabber.retry(arg);else if(d.type==="convert")await converter.retry(arg);}break;
    }
    case "cancel": {
      const d = downloads.get(arg);
      if (d?.item) d.item.cancel();
      else if (!grabber.cancel(arg)) converter.cancel(arg);
      break;
    }
    case "forget-history":
      if(store.history.some(x=>x.url===arg)){try{store.autoHistoryDeleted=autoSync.suppress(store.autoHistoryDeleted||[],arg);}catch{store.autoHistory=false;store.autoHistoryUnsafe=true;}}
      store.history = store.history.filter((x) => x.url !== arg);
      saveNow();
      push();
      break;
    case "forget-bookmark":
      if(store.bookmarks.some(x=>x.url===arg))rememberAutoDeletion(arg);
      store.bookmarks = store.bookmarks.filter((x) => x.url !== arg);
      save();
      push();
      break;
    case "edit-bookmark": {
      const b=store.bookmarks.find(x=>x.url===arg?.url);if(!b)break;
      if(typeof arg.title!=="string"||typeof arg.folder!=="string")throw Error("Invalid bookmark");
      b.title=arg.title.trim().slice(0,512)||b.url;b.folder=arg.folder.split("/").map(x=>x.trim()).filter(Boolean).slice(0,16).join("/").slice(0,512);
      save();push();break;
    }
    case "import-passwords": {
      if(vaultReadFailed||!safeStorage.isEncryptionAvailable()||await hello(tr("Importuj hasła"))!=="ok")throw Error(tr("Import wymaga potwierdzenia tożsamości i szyfrowania."));
      const confirm=await dialog.showMessageBox(win,{type:"warning",message:tr("Importuj hasła"),detail:tr("Plik CSV zawiera jawne hasła. Po imporcie usuń go ręcznie. Istniejące hasła nie zostaną nadpisane."),buttons:[tr("Anuluj"),tr("Importuj")],defaultId:0,cancelId:0});
      if(confirm.response!==1)break;
      const picked=await dialog.showOpenDialog(win,{title:tr("Importuj hasła"),properties:["openFile"],filters:[{name:"CSV",extensions:["csv"]}]});
      if(picked.canceled||!picked.filePaths[0])break;
      try{
        const file=picked.filePaths[0];if((await fs.promises.stat(file)).size>passwordImport.MAX)throw Error();
        const parsed=passwordImport.parse(await fs.promises.readFile(file,"utf8"));
        const previous=store.logins, next=previous.slice();let skipped=parsed.skipped;
        const seen=new Set(next.map(l=>siteKey(l.origin)+"\0"+l.username));
        for(const x of parsed.items){
          const host=siteKey(x.origin),key=host+"\0"+x.username;
          if(seen.has(key)||store.neverSave.includes(host)||next.length>=passwordImport.LIMIT){skipped++;continue;}
          const secret=safeStorage.encryptString(x.password).toString("base64");
          next.push({id:require("node:crypto").randomUUID(),origin:x.origin,username:x.username,secret,used:Date.now(),imported:true});seen.add(key);
        }
        if(!safeStorage.isEncryptionAvailable())throw Error();
        store.logins=next;if(!saveNow()){store.logins=previous;throw Error();}
        push();status(tr("Dodano hasła: ")+(next.length-previous.length)+tr(" · Pominięto: ")+skipped);
      }catch{throw Error(tr("Nie udało się zaimportować haseł."));}
      break;
    }
    case "copy-password": {
      if (!(await unlock(tr("Skopiuj zapisane hasło")))) throw Error(tr("Nie potwierdzono tożsamości."));
      const l = store.logins.find((x) => x.id === arg);
      if (l && safeStorage.isEncryptionAvailable()) clipboard.writeText(safeStorage.decryptString(Buffer.from(l.secret, "base64")));
      break;
    }
    case "delete-password":
      store.logins = store.logins.filter((x) => x.id !== arg);
      save();
      push();
      break;
    case "forget": {
      const d = downloads.get(arg);
      if (d && !d.item?.getState?.().includes?.("progress")) downloads.delete(arg);
      push();
      break;
    }
    case "forget-finished":
      for (const [id, d] of downloads) if (["completed", "cancelled", "interrupted"].includes(d.status)) downloads.delete(id);
      push();
      break;
    case "delete-file": {
      const d = downloads.get(arg);
      if (d?.status === "completed" && d.file) {
        try {
          await shell.trashItem(d.file);
          downloads.delete(arg);
        } catch (e) {
          d.error = tr("Nie udało się usunąć pliku: ") + String(e?.message || e);
        }
      }
      push();
      break;
    }
    case "open-download": {
      const d = downloads.get(arg);
      if (panel !== "downloads" || d?.status !== "completed" || !d.file || d.opening) return;
      d.opening = true;
      try {
        const failure = await shell.openPath(d.file);
        if (failure) throw Error(failure);
      } catch {
        throw Error(tr("Nie udało się otworzyć pliku."));
      } finally {
        d.opening = false;
      }
      if (panel === "downloads" && win && !win.isDestroyed()) await command(event, "panel", "");
      break;
    }
    case "reveal": {
      const d = downloads.get(arg);
      if (d?.status === "completed" && d.file) shell.showItemInFolder(d.file);
      break;
    }
    case "refresh-lists":
      await initShield(true);
      break;
    case "find":
      if (typeof arg === "string" && arg.length <= 500) {
        if (arg) t?.wc.findInPage(arg);
        else t?.wc.stopFindInPage("clearSelection");
      }
      break;
    default:
      throw Error("Unknown command");
  }
  return null;
}
const formProfilePath=()=>path.join(app.getPath("userData"),"form-profile.bin");
async function fillCurrentForm(){
  const t=tab();if(!t||t.priv||t.wc.isDestroyed()||t.wc.isLoadingMainFrame())return;
  const url=t.wc.getURL();if(!httpURL(url)||!url.startsWith("https:"))return;
  const check=()=>tab()===t&&!t.priv&&!t.wc.isDestroyed()&&!t.wc.isLoadingMainFrame()&&t.wc.getURL()===url;
  if(await hello(tr("Uzupełnij formularz"))!=="ok")throw Error(tr("Nie potwierdzono tożsamości."));
  if(!check())return;
  const p=formProfile.read(formProfilePath(),safeStorage);
  if(!Object.keys(p).length){status(tr("Najpierw zapisz dane formularzy w ustawieniach."));return;}
  const origin=new URL(url).origin;
  const answer=await dialog.showMessageBox(win,{type:"question",title:tr("Uzupełnij formularz"),message:origin,detail:tr("Uzupełnić puste pola formularza zapisanymi danymi? Strona będzie mogła je odczytać."),buttons:[tr("Anuluj"),tr("Uzupełnij")],defaultId:0,cancelId:0});
  if(answer.response!==1||!check())return;
  const code="("+fillForm.toString()+")("+JSON.stringify(url)+","+JSON.stringify(formProfile.expanded(p))+")";
  const count=await t.wc.executeJavaScriptInIsolatedWorld(997,[{code}],false);
  status(count>0?tr("Uzupełniono pola: ")+count:tr("Nie znaleziono odpowiednich pustych pól formularza."));
}
// Version check is independent of page filters, cookies and downloads.
let checkingUpdate=false;
async function checkForUpdate(manual=false){
  if(checkingUpdate||!win||win.isDestroyed())return;
  checkingUpdate=true;
  const current=require("../package.json").version;
  try {
    let result;
    try{result=await updateCheck.check(current);}catch{result={status:"error"};}
    if(!win||win.isDestroyed())return;
    if(result.status==="available"){
      const answer=await dialog.showMessageBox(win,{type:"info",title:tr("Aktualizacja Myhrome"),message:tr("Dostępna jest nowa wersja"),detail:current+" → "+result.version,buttons:[tr("Później"),tr("Przejdź do pobrania")],defaultId:1,cancelId:0});
      if(answer.response===1&&win&&!win.isDestroyed()&&result.url){try{await shell.openExternal(result.url);}catch{status(tr("Nie udało się otworzyć pobierania."));}}
    }else if(manual){
      const message=tr(result.status==="current"?"Masz aktualną wersję.":result.status==="building"?"Nowe wydanie jest jeszcze przygotowywane. Spróbuj później.":"Nie udało się sprawdzić aktualizacji. Spróbuj ponownie.");
      await dialog.showMessageBox(win,{type:"info",title:tr("Aktualizacja Myhrome"),message,buttons:[tr("OK")]});
    }
  }finally{checkingUpdate=false;}
}
// --- about: what the browser is and what it uses right now
let diskCache = { at: 0, bytes: 0 },diskScan=null;
async function dirSize(dir) {
  let sum = 0;
  let entries = [];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sum += await dirSize(p);
    else if (e.isFile()) sum += (await fs.promises.stat(p).catch(() => ({ size: 0 }))).size;
  }
  return sum;
}
function performanceSnapshot(metrics=app.getAppMetrics()){const all=[...tabs.values()].map(t=>({priv:t.priv,sync:!!t.sync,deferred:!!t.pendingRestore,audible:!t.wc.isDestroyed()&&t.wc.isCurrentlyAudible()}));return {...performanceReport.collect(metrics,startup,all,require("node:os").availableParallelism()),previewBytesEstimate:[...tabs.values()].reduce((n,t)=>n+previewPolicy.bytes(t),0),previewReleasedBytesEstimate:previewReleased,memorySaver:store.memorySaver!==false,batterySaver:store.batterySaver===true,version:require("../package.json").version,platform:process.platform};}
async function about() {
  const os = require("node:os");
  const metrics = app.getAppMetrics();
  const memory = metrics.reduce((a, m) => a + (m.memory?.workingSetSize || 0), 0) * 1024;
  if(Date.now()-diskCache.at>30000){if(!diskScan)diskScan=dirSize(app.getPath("userData")).then(bytes=>{diskCache={at:Date.now(),bytes};}).catch(()=>{}).finally(()=>{diskScan=null;});await diskScan;}
  const all = [...tabs.values()];
  return {
    version: (() => {
      try {
        return require("../package.json").version;
      } catch {
        return app.getVersion();
      }
    })(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    os: (process.platform === "win32" ? "Windows " : process.platform + " ") + os.release() + " " + process.arch,
    tabs: all.length,
    privateTabs: all.filter((x) => x.priv).length,
    memory,
    performance:performanceSnapshot(metrics),
    processes: metrics.length,
    freeMem: os.freemem(),
    totalMem: os.totalmem(),
    disk: diskCache.bytes,
    uptime: Math.round(process.uptime()),
    bookmarks: store.bookmarks.length,
    history: store.history.length,
    passwords: store.logins.length,
    downloads: downloads.size,
    filters: filtersBuilt,
  };
}
// --- translate, PDF, default browser, saved logins -----------------------------------------
const translationPolicy=require("./translation-policy.cjs");
async function translate(t,language) {
  if(!t||tabs.get(t.id)!==t||t!==tab())return;
  const source=t.url,target=translationPolicy.url(source,language);if(!target)return status(tr("Nie można przetłumaczyć tego adresu."));
  if(tabs.size>=32)return status(tr("Możesz otworzyć do 32 kart."));
  const result=await dialog.showMessageBox(win,{type:"question",title:tr("Przetłumacz stronę"),message:tr("Otworzyć tłumaczenie w nowej karcie?"),detail:tr("Adres strony wraz z parametrami zapytania zostanie przekazany do Google Translate. Nie tłumacz w ten sposób poufnych stron."),buttons:[tr("Anuluj"),tr("Przetłumacz")],defaultId:0,cancelId:0,noLink:true});
  if(result.response!==1||tabs.get(t.id)!==t||t!==tab()||t.url!==source)return;
  if(tabs.size>=32)return status(tr("Możesz otworzyć do 32 kart."));
  newTab(target,{priv:t.priv});
}
async function printPreview(t) {
  if (!t?.url || t.printPending || t.wc.isDestroyed()) return;
  const source = t.url;
  t.printPending = true;
  try {
    const pdf = source === t.localFileURL && new URL(source).pathname.toLowerCase().endsWith(".pdf")
      ? await fs.promises.readFile(fileURLToPath(source))
      : await t.wc.printToPDF({ printBackground: true, preferCSSPageSize: true, pageSize: "A4" });
    if (t !== tab() || t.wc.isDestroyed() || source !== t.url || !win || win.isDestroyed()) return;
    await showPrintPreview(win, pdf, (LANG === "pl" ? "Podgląd wydruku" : "Print preview") + " — " + t.title, prefs);
  } catch {
    if (t === tab() && win && !win.isDestroyed()) status(tr("Nie udało się przygotować wydruku"));
  } finally { t.printPending = false; }
}
async function savePdf(t) {
  if (!t || !httpURL(t.url)) return;
  const source=t.url,contents=t.wc;
  const r = await dialog.showSaveDialog(win, { title: tr("Zapisz jako PDF"), defaultPath: path.join(app.getPath("downloads"), (t.title || tr("strona")).replace(/[\\/:*?"<>|]+/g, " ").slice(0, 80) + ".pdf"), filters: [{ name: "PDF", extensions: ["pdf"] }] });
  if (r.canceled || !r.filePath) return;
  try {
    if(tabs.get(t.id)!==t||t.url!==source||contents.isDestroyed())throw Error(tr("Strona zmieniła się podczas zapisu PDF."));
    const pdf=await contents.printToPDF({ printBackground: true, preferCSSPageSize: true });
    if(tabs.get(t.id)!==t||t.url!==source||contents.isDestroyed())throw Error(tr("Strona zmieniła się podczas zapisu PDF."));
    fs.writeFileSync(r.filePath,pdf);
    shell.showItemInFolder(r.filePath);
  } catch (e) {
    dialog.showErrorBox(win,tr("Zapis PDF"), String(e?.message || e));
  }
}
// Registers Myhrome as a browser for the current user (Windows shows it in Default apps), then opens that page.
function makeDefault() {
  if (process.platform !== "win32") return;
  const exe = process.execPath,
    open = '"' + exe + '" "%1"',
    base = "HKCU\\Software\\Clients\\StartMenuInternet\\Myhrome";
  const keys = [
    ["HKCU\\Software\\Classes\\MyhromeHTML", "", tr("Dokument Myhrome")],
    ["HKCU\\Software\\Classes\\MyhromeHTML\\DefaultIcon", "", exe + ",0"],
    ["HKCU\\Software\\Classes\\MyhromeHTML\\shell\\open\\command", "", open],
    [base, "", "Myhrome"],
    [base + "\\DefaultIcon", "", exe + ",0"],
    [base + "\\shell\\open\\command", "", '"' + exe + '"'],
    [base + "\\Capabilities", "ApplicationName", "Myhrome"],
    [base + "\\Capabilities", "ApplicationDescription", tr("Przeglądarka bez reklam i wyskakujących okien")],
    [base + "\\Capabilities", "ApplicationIcon", exe + ",0"],
    [base + "\\Capabilities\\URLAssociations", "http", "MyhromeHTML"],
    [base + "\\Capabilities\\URLAssociations", "https", "MyhromeHTML"],
    [base + "\\Capabilities\\FileAssociations", ".htm", "MyhromeHTML"],
    [base + "\\Capabilities\\FileAssociations", ".html", "MyhromeHTML"],
    ["HKCU\\Software\\RegisteredApplications", "Myhrome", "Software\\Clients\\StartMenuInternet\\Myhrome\\Capabilities"],
  ];
  const { execFileSync } = require("node:child_process");
  try {
    for (const [key, name, value] of keys) execFileSync("reg", ["add", key, ...(name ? ["/v", name] : ["/ve"]), "/t", "REG_SZ", "/d", value, "/f"], { windowsHide: true });
    shell.openExternal("ms-settings:defaultapps?registeredAppUser=Myhrome");
  } catch (e) {
    dialog.showErrorBox(win,tr("Domyślna przeglądarka"), String(e?.message || e));
  }
}
function siteKey(origin) {
  try {
    return new URL(origin).hostname;
  } catch {
    return "";
  }
}
function loginsFor(origin) {
  const host = siteKey(origin);
  if (!host || !safeStorage.isEncryptionAvailable()) return [];
  return store.logins
    .filter((l) => boundaries.sameOrigin(origin,l.origin))
    .sort((a, b) => (b.used || 0) - (a.used || 0))
    .map((l) => {
      try {
        return { username: l.username, password: safeStorage.decryptString(Buffer.from(l.secret, "base64")) };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}
async function offerSave(t, origin, m) {
  const host = siteKey(origin);
  if (!host || !boundaries.originOf(origin)||t.priv || vaultReadFailed||store.neverSave.includes(host) || !m.password || !safeStorage.isEncryptionAvailable()) return;
  const same = store.logins.find((l) => boundaries.sameOrigin(origin,l.origin) && l.username === m.username);
  if (same) {
    try {
      if (safeStorage.decryptString(Buffer.from(same.secret, "base64")) === m.password) return;
    } catch {}
  }
  const r = await dialog.showMessageBox(win, { type: "question", title: tr("Hasło"), message: (same ? tr("Zaktualizować hasło dla ") : tr("Zapisać hasło dla ")) + host + "?", detail: m.username || "", buttons: [same ? tr("Zaktualizuj") : tr("Zapisz"), tr("Nie teraz"), tr("Nigdy dla tej strony")], defaultId: 0, cancelId: 1 });
  if (r.response === 2) store.neverSave.push(host);
  if (r.response === 0) {
    const secret = safeStorage.encryptString(m.password).toString("base64");
    if (same) Object.assign(same, { secret, used: Date.now() });
    else store.logins.unshift({ id: require("node:crypto").randomUUID(), origin, username: String(m.username || "").slice(0, 300), secret, used: Date.now() });
  }
  save();
  push();
}
// links opened from other programs (Myhrome as the default browser) and a second launch
function urlFromArgs(argv) {
  return argv.slice(1).map((a) => httpURL(a)).find(Boolean) || null;
}
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", (_e, argv) => {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.focus();
  const u = urlFromArgs(argv);
  if (u) newTab(u);
});
app.whenReady().then(async () => {
  mark("appReady");
  store = load();
  if (store.lock === "start" && !(await unlock(tr("Odblokuj Myhrome")))) {
    app.quit();
    return;
  }
  threats=threatProtection.create(app.getPath("userData"),()=>{if(win&&!win.isDestroyed())push();});void threats.refresh();
  nativeTheme.themeSource = store.theme;
  webSession = session.fromPartition("persist:myhrome-web");
  syncFilters();
  installRequestFilters();
  const permissions = new Set();
  permissionsRef = permissions;
  // permissions, media discovery and downloads, the same for the normal and the private session
  const registerFileDrop = s => s.registerPreloadScript({ type: "frame", filePath: path.join(__dirname, "file-drop-preload.cjs") });
  registerFileDrop(session.defaultSession);
  const setupSession = (s) => {
  registerFileDrop(s);
  let choosingPasskey=false;
  s.on("select-webauthn-account",async (_event,details,callback)=>{
    let selected,owns=false;
    try{
      const t=tab(),frame=details?.frame;
      if(choosingPasskey||!t||!win||win.isDestroyed()||t.wc.isDestroyed()||t.wc.session!==s||!frame||frame.detached||frame!==t.wc.mainFrame)return;
      const url=frame.url,origin=boundaries.originOf(url),accounts=webAuthnPolicy.accountsFor(details,url);
      if(!origin||!accounts.length)return;
      choosingPasskey=true;owns=true;
      const buttons=[tr("Anuluj"),...accounts.map((a,i)=>`${i+1}. ${a.label||tr("Klucz dostępu")}`)];
      const rp=webAuthnPolicy.plainLabel(details.relyingPartyId);
      const answer=await dialog.showMessageBox(win,{type:"question",title:tr("Wybierz klucz dostępu"),message:origin,detail:rp?tr("Domena klucza: ")+rp:"",buttons,defaultId:0,cancelId:0,noLink:true});
      if(answer.response>0&&tab()===t&&!t.wc.isDestroyed()&&!frame.detached&&frame===t.wc.mainFrame&&frame.url===url)selected=accounts[answer.response-1]?.id;
    }catch{}finally{if(owns)choosingPasskey=false;try{callback(selected);}catch{}}
  });
  s.setSpellCheckerLanguages(["pl", "en-US"]);
  s.setPermissionCheckHandler((wc,permission,origin,details={})=>{
    const t=wcTab(wc?.id);if(!t||wc.session!==s||t!==tab())return false;
    if(permission==="fullscreen")return true;
    if(permission==="clipboard-sanitized-write")return boundaries.sameOrigin(t.url,origin);
    const types=boundaries.permissionTypes(permission,permission==="media"?[details.mediaType]:[]);
    if(!types||!boundaries.securePermissionOrigin(t.url,origin))return false;
    return types.every(type=>permissions.has(boundaries.documentPermissionKey(t.id,t.permissionEpoch||0,type,origin)));
  });
  s.setPermissionRequestHandler(async(wc,permission,callback,details={})=>{
    const t=wcTab(wc?.id);if(!t||wc.session!==s||t!==tab()){callback(false);return;}
    if(permission==="fullscreen"){callback(true);return;}
    const origin=boundaries.originOf(details.requestingUrl);
    if(permission==="clipboard-sanitized-write"){callback(!!origin&&boundaries.sameOrigin(t.url,origin));return;}
    const types=boundaries.permissionTypes(permission,details.mediaTypes);
    if(!types||!boundaries.securePermissionOrigin(t.url,origin)){callback(false);return;}
    const epoch=t.permissionEpoch||0,selection=t.permissionSelection||0,page=t.url;
    const valid=()=>!wc.isDestroyed()&&tab()===t&&tabs.get(t.id)===t&&t.url===page&&(t.permissionEpoch||0)===epoch&&(t.permissionSelection||0)===selection&&boundaries.securePermissionOrigin(wc.getURL(),origin);
    const keys=types.map(type=>boundaries.documentPermissionKey(t.id,epoch,type,origin));
    if(!valid()){callback(false);return;}
    if(keys.every(key=>permissions.has(key))){callback(true);return;}
    const label=permission==="geolocation"?tr("lokalizację"):types.length===2?tr("kamerę i mikrofon"):types[0]==="video"?tr("kamerę"):tr("mikrofon");
    try{
      const result=await dialog.showMessageBox(win,{type:"question",buttons:[tr("Odmów"),tr("Zezwól teraz")],defaultId:0,cancelId:0,title:tr("Uprawnienie witryny"),message:origin,detail:tr("Strona prosi o ")+label+"."});
      const ok=result.response===1&&valid();
      if(ok)for(const key of keys)permissions.add(key);
      callback(ok);
    }catch{callback(false);}
  });
  s.webRequest.onCompleted((d) => {
    const t = wcTab(d.webContentsId);
    if (!t || d.statusCode >= 400) return;
    const header = (name) => Object.entries(d.responseHeaders || {}).find(([k]) => k.toLowerCase() === name)?.[1]?.[0] || "";
    const before = t.media.size;
    addMedia(t, d.url, mediaKind(d.url, header("content-type")), {
      frame: d.frame?.frameTreeNodeId,
      bytes: Number(header("content-length")) || 0,
    });
    if (t.media.size !== before) push();
  });
  s.on("will-download", (_e, item) => {
    const id = require("node:crypto").randomUUID(),
      d = { id, item, name: item.getFilename(), received: 0, total: item.getTotalBytes(), status: "progress", file: "", pausable: true };
    const release=privateContexts?.retain(s)||(()=>{});
    downloads.set(id,d);
    const risky=threatProtection.riskyFile(item.getFilename(),item.getMimeType()),name=nameFor("https://download.invalid/"+encodeURIComponent(item.getFilename()));
    let staging=null,target=null,choice=null,terminal=null,finalizing=false;
    const discard=async()=>{if(staging)await fs.promises.rm(staging,{recursive:true,force:true}).catch(()=>{});};
    async function finish(){
      if(finalizing||!terminal||choice===null)return;
      finalizing=true;d.item=null;d.pausable=false;
      try{
        if(choice===false||terminal!=="completed"){d.status=choice===false?"cancelled":terminal;await discard();return;}
        if(!staging){d.status="completed";d.file=target;return;}
        // DownloadItem's path is fixed in will-download. Publish only after consent,
        // never overwrite an existing destination, including a race during download.
        d.status="queued";push();
        const staged=path.join(staging,name);
        const destination=downloadRules.unique(path.dirname(target),path.basename(target),new Map([...downloads].filter(([key])=>key!==id)));
        await fs.promises.copyFile(staged,destination,fs.constants.COPYFILE_EXCL);
        // Keep Chromium's Windows origin marker if the target filesystem supports it.
        if(process.platform==="win32")try{const zone=await fs.promises.readFile(staged+":Zone.Identifier");await fs.promises.writeFile(destination+":Zone.Identifier",zone);}catch{}
        d.file=destination;d.name=path.basename(destination);d.status="completed";await discard();
      }catch(err){
        d.status="interrupted";d.error=tr("Nie można zapisać w wybranym katalogu.");
        // Preserve the approved downloaded bytes if publication failed; never open them automatically.
        if(staging)d.error+=" "+staging;
      }finally{push();}
    }
    item.on("updated",(_ev,state)=>{
      d.received=item.getReceivedBytes();d.total=item.getTotalBytes();
      if(choice===null){d.status="queued";push();return;}
      d.status=item.isPaused()?"paused":state;
      if(d.status==="paused")d.rateMeter?.reset();else downloadRate(d);push();
    });
    item.once("done",(_ev,state)=>{release();terminal=state;d.item=null;void finish();});
    try{
      const routed=routedDownload(name,item.getMimeType());
      if(routed&&!risky){target=routed;choice=true;d.name=path.basename(target);item.setSavePath(target);}
      else{
        const suggested=routed||downloadRules.unique(app.getPath("downloads"),name,downloads);
        staging=fs.mkdtempSync(path.join(app.getPath("temp"),"myhrome-download-"));
        item.setSavePath(path.join(staging,name));item.pause();
        d.status="queued";d.pausable=false;d.detail=tr("Oczekuje na potwierdzenie");
        const source=(()=>{try{return new URL(item.getURL()).origin;}catch{return "";}})();
        void (async()=>{
          try{
            const r=await dialog.showMessageBox(win,{type:risky?"warning":"question",title:tr("Pobierz plik"),message:name,detail:(risky?tr("Uwaga: plik wykonywalny. Zapisz tylko z zaufanego źródła.")+"\n\n":"")+source+"\n"+suggested,buttons:[tr("Anuluj"),tr("Wybierz miejsce zapisu"),tr("Pobierz")],defaultId:0,cancelId:0});
            if(r.response===2){target=suggested;choice=true;}
            else if(r.response===1){const picked=await dialog.showSaveDialog(win,{title:tr("Zapisz plik"),defaultPath:suggested});if(!picked.canceled&&picked.filePath){target=picked.filePath;choice=true;}}
          }catch{}
          if(choice!==true){choice=false;if(d.item)try{d.item.cancel();}catch{};}
          else{d.detail="";d.pausable=!!d.item;d.name=path.basename(target);if(d.item)try{d.status="progressing";d.item.resume();}catch{choice=false;try{d.item.cancel();}catch{}}}
          d.detail="";void finish();push();
        })();
      }
    }catch{choice=false;d.error=tr("Nie można zapisać w wybranym katalogu.");try{item.cancel();}catch{};}
    push();
  });
  };
  setupSession(webSession);
  const registerNoteProtocol=s=>s.protocol.handle("myhrome", (req) => {
      const u = new URL(req.url),
        file = u.pathname === "/" ? "note.html" : u.pathname.slice(1);
      if (u.hostname !== "note" || !/^note\.(html|css|js)$/.test(file)) return new Response("", { status: 404 });
      const type = { html: "text/html", css: "text/css", js: "text/javascript" }[file.split(".").pop()];
      return new Response(fs.readFileSync(path.join(__dirname, "note", file)), { headers: { "content-type": type + "; charset=utf-8" } });
    });
  setTimeout(() => {
    try {
      syncHub().start();
    } catch {}
  }, 1500);
  const autoTimer=setInterval(()=>void autoExchange(),120000);autoTimer.unref?.();
  const previewTimer=setInterval(trimPreviews,60000);previewTimer.unref?.();
  const rateTimer=setInterval(()=>{if(panel==="downloads"&&[...downloads.values()].some(d=>["progress","progressing"].includes(d.status)&&(d.item||d.type==="grab")))push();},750);rateTimer.unref?.();
  // Keep the genuine runtime identity, including Electron. Do not impersonate Chrome on authentication endpoints.
  const agent = app.userAgentFallback;
  webSession.setUserAgent(agent, LANG === "en" ? "en-US,en" : "pl-PL,pl,en-US,en");
  registerNoteProtocol(webSession);
  privateContexts=privateLifecycle({
    create:()=>{const s=session.fromPartition("myhrome-private-"+require("node:crypto").randomUUID());installRequestFilters(s);setupSession(s);registerNoteProtocol(s);s.setUserAgent(agent,LANG==="en"?"en-US,en":"pl-PL,pl,en-US,en");return s;},
    cleanup:async s=>{await s.closeAllConnections().catch(()=>{});await s.clearData().catch(()=>{});await s.clearCache().catch(()=>{});await s.clearAuthCache().catch(()=>{});}
  });
  // the window opens where and how it was closed: same place and size, maximized if it was
  const saved = store.window;
  const onScreen = saved && screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return saved.x < a.x + a.width - 80 && saved.x + saved.width > a.x + 80 && saved.y >= a.y - 10 && saved.y < a.y + a.height - 80;
  });
  win = new BrowserWindow({
    title: "Myhrome",
    ...(onScreen ? { x: saved.x, y: saved.y, width: Math.max(980, saved.width), height: Math.max(620, saved.height) } : { width: 1340, height: 870 }),
    show: false,
    minWidth: 980,
    minHeight: 620,
    backgroundColor: currentPalette()?.bg||(nativeTheme.shouldUseDarkColors ? "#1f2023" : "#ffffff"),
    titleBarStyle: "hidden",
    titleBarOverlay: titleBar(),
    autoHideMenuBar: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { ...prefs, preload: path.join(__dirname, "preload.cjs") },
  });
  recorder = require("./capture.cjs").capture(win, dialog, downloads, push,routedDownload);
  converter = createConverter({ session: webSession, retainSession:s=>privateContexts.retain(s), dialog, window: () => win, downloads, changed: push,route:routedDownload });
  grabber = createGrabber({
    app,
    session: webSession,
    retainSession:s=>privateContexts.retain(s),
    dialog,
    window: () => win,
    downloads,
    changed: push,
    ffmpegPath,route:routedDownload,
    // a page yt-dlp does not know, but whose player exposed an HLS/DASH manifest
    fallback: (job) => converter.add({ url: job.manifests[0], kind: "stream" }, job.audio ? "mp3" : "original", job.referer, job.base + (job.audio ? ".mp3" : ".mp4"),job.sourceSession),
  });
  grabber.warm();
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("before-input-event", (e, i) => shortcut(win.webContents, e, i));
  win.on("resize",()=>{if(suggestionState)closeSuggestions();layout();});
  win.on("blur",()=>{if(suggestionState)closeSuggestions();});
  win.on("enter-full-screen",layout);
  win.on("leave-full-screen",()=>{if(htmlFullscreen)leaveHtmlFullscreen(htmlFullscreen.tab,true,true);else layout();});
  // Windows: show() on a window maximized while hidden restores it, so a maximized window is shown by maximize()
  const reveal = () => {
    if (!win || win.isDestroyed() || win.isVisible()) return;
    if (onScreen && saved.maximized) win.maximize();
    else win.show();
  };
  win.once("ready-to-show", reveal);
  setTimeout(reveal, 3000);
  const keepPlace = () => {
    if (!win || win.isDestroyed() || win.isMinimized() || win.isFullScreen()||htmlFullscreen) return;
    store.window = { ...win.getNormalBounds(), maximized: win.isMaximized() };
    save();
  };
  for (const ev of ["maximize", "unmaximize", "resized", "moved"]) win.on(ev, keepPlace);
  let closingApproved=false,closeQuestion=false;
  win.on("close", (e) => {
    keepPlace();
    const pending = [...downloads.values()].some(d=>["progress","progressing","paused","queued","recording"].includes(d.status));
    if(pending&&!closingApproved){
      e.preventDefault();if(closeQuestion)return;closeQuestion=true;
      dialog.showMessageBox(win,{type:"question",title:tr("Trwa pobieranie"),message:tr("Zamknąć Myhrome i przerwać bieżące pobieranie?"),buttons:[tr("Zostań"),tr("Zamknij")],defaultId:0,cancelId:0}).then(r=>{closeQuestion=false;if(r.response===1&&win&&!win.isDestroyed()){closingApproved=true;win.close();}});return;
    }
    saveNow();
    clearInterval(autoTimer);clearInterval(previewTimer);hub?.stop();
    recorder.abort();
    converter.stop();
    grabber.stop();
  });
  win.on("closed", () => {
    clearTimeout(pushTimer);clearTimeout(saveTimer);
    if(suggestionView&&!suggestionView.webContents.isDestroyed())suggestionView.webContents.close();suggestionView=null;suggestionState=null;suggestionLoaded=false;
    for (const t of tabs.values()) {clearBlockedBatch(t);t.iconRequest=null;t.shot=null;t.sync?.link.close(false);if(!t.wc.isDestroyed())t.wc.close();}
    tabs.clear();tabsByContents.clear();
    privateContexts?.retire();
    win = null;
  });
  ipcMain.on("myhrome:dropped-files", async (event, files) => {
    const origin = tab();
    if (!origin || !win || win.isDestroyed() ||
        (event.sender !== win.webContents && event.sender !== origin.wc) || !Array.isArray(files)) return;
    const supported = /\.(pdf|txt|png|jpe?g|gif|webp|avif|bmp|mp[34]|wav|ogg|webm)$/i;
    for (const file of files.slice(0, 32)) {
      if (typeof file !== "string" || !path.isAbsolute(file) || !supported.test(file)) {
        status(LANG === "pl" ? "Nieobsługiwany typ pliku." : "Unsupported file type.");
        continue;
      }
      const stat = await fs.promises.stat(file).catch(() => null);
      if (!win || win.isDestroyed() || !tabs.has(origin.id)) return;
      if (!stat?.isFile()) continue;
      if (tabs.size >= 32) return status(tr("Możesz otworzyć do 32 kart."));
      const t = newTab(undefined, { priv: origin.priv, instant: true });
      t.localFileURL = pathToFileURL(file).href;
      t.url = t.localFileURL;
      t.title = path.basename(file);
      layout(); push();
      await t.wc.loadURL(t.url).catch(() => {});
    }
  });
  ipcMain.handle("browser:command", command);
  ipcMain.on("address-suggestion-pick",(e,index)=>{if(suggestionView&&e.sender===suggestionView.webContents&&e.senderFrame===e.sender.mainFrame)chooseSuggestion(index);});
  function guest(e) {
    const t = wcTab(e.sender.id);
    if (!t || t !== tab() || !httpURL(e.senderFrame?.url)) throw Error(tr("Nieaktywna karta."));
    return t;
  }
  ipcMain.handle("record-begin", (e, m) => recorder.begin(guest(e).wc, e.senderFrame, m));
  ipcMain.handle("record-write", (e, id, b) => recorder.write(id, b, e.senderFrame));
  ipcMain.handle("record-end", (e, id, ok) => {
    if (recorder.owns(id, e.senderFrame)) recorder.finish(id, ok);
  });
  ipcMain.handle("record-tab", async (e, audio) => {
    const t = guest(e),
      id = await recorder.begin(t.wc, null);
    if (id)
      try {
        win.webContents.send("capture-tab", { source: t.wc.getMediaSourceId(win.webContents), id, audio });
      } catch (err) {
        recorder.finish(id, false);
        throw err;
      }
  });
  // Page frames: identify the tab and the top page whose exceptions apply.
  function frameContext(e) {
    const t = wcTab(e.sender.id),
      url = httpURL(e.senderFrame?.url);
    if (!t || !url) return null;
    return { t, url, page: httpURL(t.url) || url, top: e.senderFrame === e.sender.mainFrame };
  }
  // Synchronous: the preload runs this before the page's own scripts.
  // saved logins: answers only for the asking frame's own origin, never for private tabs
  ipcMain.handle("myhrome:logins-for", (e) => {
    const t = wcTab(e.sender.id);
    const origin=e.senderFrame?.origin,url=e.senderFrame?.url;
    return !t||t.priv||!boundaries.sameOrigin(origin,url)?[]:loginsFor(origin);
  });
  ipcMain.on("myhrome:login-submit", (e, m) => {
    const t = wcTab(e.sender.id);
    const origin=e.senderFrame?.origin,url=e.senderFrame?.url;
    if(t&&t===tab()&&!t.priv&&boundaries.sameOrigin(origin,url)&&m&&typeof m.password==="string"&&typeof m.username==="string")void offerSave(t,origin,{username:m.username.slice(0,300),password:m.password.slice(0,1000)}).catch(()=>{});
  });
  // pictures: save, copy (fetched with the page's cookies and referrer), open in a new tab
  ipcMain.handle("myhrome:save-image", (e, m) => {
    const t = wcTab(e.sender.id);
    const url = String(m?.url || "");
    if (!t || !(httpURL(url) || /^data:image\//i.test(url))) throw Error(tr("Tego obrazu nie da się zapisać."));
    t.wc.downloadURL(url);
  });
  ipcMain.handle("myhrome:fetch-image", async (e, url) => {
    const t=guest(e);
    if(typeof url!=="string")throw Error(tr("Tego obrazu nie da się skopiować."));
    if(/^data:image\//i.test(url)){if(url.length>56*1024*1024)throw Error(tr("Obraz jest zbyt duży."));return url;}
    const {type,bytes}=await readImage((u,o)=>t.wc.session.fetch(u,o),url,{limit:40*1024*1024,headers:{Referer:e.senderFrame?.url||t.url}});
    return "data:"+type+";base64,"+bytes.toString("base64");
  });
  ipcMain.handle("myhrome:clip-image", (e, png) => {
    guest(e);
    if(typeof png!=="string"||!png.startsWith("data:image/png;base64,")||png.length>60*1024*1024)throw Error(tr("Obraz jest zbyt duży."));
    const { nativeImage } = require("electron");
    const img = nativeImage.createFromDataURL(png);
    if (img.isEmpty()) throw Error(tr("Nie udało się skopiować obrazu."));
    clipboard.writeImage(img);
  });
  ipcMain.on("myhrome:open-tab", (e, url) => {
    const t = wcTab(e.sender.id);
    if(t&&t===tab()&&httpURL(e.senderFrame?.url)&&httpURL(url)&&tabs.size<32)newTab(url,{priv:t.priv});
  });
  ipcMain.on("myhrome:tap-guard", (e, on) => {
    const t = wcTab(e.sender.id);
    if (t) t.tapUntil = on ? Date.now() + 1600 : 0;
  });
  ipcMain.on("myhrome:veil-ready",(e,message)=>{
    const c=frameContext(e);if(!c?.top||!message||httpURL(message.url)!==c.url||httpURL(c.t.url)!==c.url)return;
    const t=c.t;t.veilReady=true;if(message.domReady===true)t.domReady=true;if(blendCold?.tab===t)tryColdReveal();
    if(t.id===active&&!t.priv&&!blending&&!blendWaiting)setTimeout(()=>{if(t.id===active&&!t.wc.isDestroyed()&&pageReady(t)&&!blending&&!blendWaiting)void captureTabShot(t).then(trimPreviews);},250);
  });
  ipcMain.on("myhrome:frame-start", (e, href) => {
    let code = "";
    try {
      const t = wcTab(e.sender.id),
        url = httpURL(href);
      const page = t && (e.senderFrame === e.sender.mainFrame ? url : httpURL(t.url) || url);
      // privacy layer first, on every site (also where ad blocking is switched off)
      if (t && url && page && !webAuthnPolicy.isGoogleSignIn(url)) code = shared.privacySource({ seed: siteSeed(new URL(page).hostname), thirdParty: e.senderFrame !== e.sender.mainFrame && !sameSite(url, page) }) + "\n";
      if (t && url && !webAuthnPolicy.isGoogleSignIn(url) && !store.allow.includes(new URL(page).hostname)) {
        code += shared.pageGuardSource;
        if (filtersReady) code += "\n" + shared.scriptletBundle(filters.scripts(url, page));
      }
    } catch {}
    e.returnValue = { code, lang: LANG, accent:playerAccent() };
  });
  ipcMain.handle("myhrome:site-protection", (e) => {
    const c = frameContext(e);
    return c && !webAuthnPolicy.isGoogleSignIn(c.url) ? filters.status(c.page) : null;
  });
  ipcMain.handle("myhrome:cosmetics", (e, m) => {
    const c = frameContext(e);
    if (!c || webAuthnPolicy.isGoogleSignIn(c.url) || !filtersReady || !m || typeof m !== "object") return {};
    return filters.cosmetics({ url: c.url, pageUrl: c.page, initial: !!m.initial, classes: m.classes, ids: m.ids, hrefs: m.hrefs });
  });
  ipcMain.handle("myhrome:consent-init", (e) => {
    const c = frameContext(e);
    if (!c || webAuthnPolicy.isGoogleSignIn(c.url) || !filters.status(c.page).cookies || !loadConsentRules()) return null;
    return shared.initResponse(filterCompactRules, consentRules, { url: c.url, mainFrame: c.top, mode: store.consentMode });
  });
  ipcMain.handle("myhrome:manifests", (e) => streamsOf(guest(e), e.senderFrame.frameTreeNodeId));
  ipcMain.handle("myhrome:save-clip",async(e,m)=>{
    const t=guest(e);if(!t||!m||!Number.isSafeInteger(m.startMs)||!Number.isSafeInteger(m.endMs)||m.startMs<0||m.endMs-m.startMs<250||m.endMs>86400000)throw Error(tr("Nieprawidłowy fragment A–B."));
    const frameUrl=e.senderFrame.url,sourceSession=t.wc.session;
    let url=httpURL(m.url),stream=false;
    if(!url){const candidates=[...new Set((Array.isArray(m.urls)?m.urls:[]).slice(0,8).map(httpURL).filter(Boolean))];if(!candidates.length)throw Error(tr("Nie udało się przygotować fragmentu A–B."));
      const choices=candidates.map((u,i)=>{const x=new URL(u);return (i+1)+". "+x.hostname+" / "+nameFor(u);});
      const pick=await dialog.showMessageBox(win,{type:"question",message:tr("Wybierz materiał"),detail:tr("Wybierz strumień odpowiadający odtwarzanemu filmowi."),buttons:[...choices,tr("Anuluj")],defaultId:0,cancelId:choices.length});
      if(pick.response>=choices.length)return;url=candidates[pick.response];stream=true;
      if(t.wc.isDestroyed()||e.senderFrame.url!==frameUrl)return;
    }
    const job=await converter.add({url,kind:stream?"stream":mediaKind(url)||"video",clip:{startMs:m.startMs,endMs:m.endMs}},"original",frameUrl,undefined,sourceSession);
    if(!job)return;push();return tr("Zapisuję. Postęp w panelu Pobieranie.");
  });
  // The video context menu: "Pobierz wideo" / "Pobierz sam dźwięk".
  ipcMain.handle("myhrome:save-player", async (e, m) => {
    const t = guest(e);
    if (!m || typeof m !== "object") return;
    const frameUrl = e.senderFrame.url;
    const audio = !!(m.only || (m.audio && !m.url));
    if (m.resolve) {
      // No plain file: let the extractor read the player's page (the iframe URL for embedded players).
      const manifests = [...new Set([...(Array.isArray(m.manifests) ? m.manifests : []), ...streamsOf(t, e.senderFrame.frameTreeNodeId)])].filter(httpURL);
      const job = await grabber.add({ page: frameUrl, referer: t.url, audio, title: t.title, manifests,sourceSession:t.wc.session });
      if (!job) return;
      push();
      return audio ? tr("Pobieram dźwięk. Postęp w panelu Pobieranie.") : tr("Pobieram wideo. Postęp w panelu Pobieranie.");
    }
    const url = httpURL(m.url);
    if (!url) throw Error(tr("Nieobsługiwany adres materiału."));
    const kind = m.stream ? "stream" : mediaKind(url) || (m.audio ? "audio" : "video");
    if (m.only || kind === "stream") {
      await converter.add({url,kind},m.only?"mp3":"original",frameUrl,undefined,t.wc.session);
      return tr("Zapisuję. Postęp w panelu Pobieranie.");
    }
    if(t.priv)t.wc.downloadURL(url,{headers:{Referer:frameUrl}});
    else t.wc.session.downloadURL(url,{headers:{Referer:frameUrl}});
  });
  win.loadFile(path.join(__dirname, "index.html"));
  win.webContents.once("did-finish-load", () => {
    mark("uiReady");
    setTimeout(()=>{if(win&&!win.isDestroyed())void checkForUpdate(false).catch(()=>{});},2500);
    const urls=[...store.session],selected=store.active,pins=Array.isArray(store.pinned)?[...store.pinned]:[],savedGroups=Array.isArray(store.groups)?[...store.groups]:[];
    const placeholder=newTab(undefined,{instant:true});
    focusAddress();
    void initShield().finally(()=>{
      if(!win||win.isDestroyed())return;
      try{
        restoreProtectionSettled=true;
        const launch=urlFromArgs(process.argv),restored=[],untouched=tabs.get(placeholder.id)===placeholder&&!placeholder.url&&!placeholder.note&&!placeholder.priv;
        const priorActive=active;
        for(const url of urls){
          if(restored.length===0&&untouched){prepareRestoredTab(placeholder,url);restored.push(placeholder.id);}
          else if(tabs.size<sessionState.LIMIT){const t=newTab(url,{instant:true,background:true,deferRestore:true});restored.push(t.id);}
          else break;
          const restoredTab=tabs.get(restored.at(-1));if(restoredTab){const i=restored.length-1;restoredTab.pinned=pins[i]===url;const g=restoredTab.pinned?null:tabGroups.decode(url,savedGroups[i]);restoredTab.groupName=g?.name||"";restoredTab.groupCollapsed=g?.collapsed===true;}
        }
        sortPinnedTabs();
        if(launch&&tabs.size<sessionState.LIMIT)newTab(launch,{instant:true});
        else if(untouched&&priorActive===placeholder.id&&restored.length)select(restored[Math.min(Math.max(0,selected),restored.length-1)],{instant:true});
        else if(tabs.has(priorActive))select(priorActive,{instant:true});
        if(tab()?.pendingRestore){const pending=lazyRestore.take(tab(),true);if(pending)navigate(tab(),pending);}
        layout();
      }finally{restoringSession=false;save();push();}
    });
  });
});
app.on("window-all-closed", () => app.quit());

// ---- notepad tabs and tab sync over the local network ----
let hub = null,
  lastScan = [];
function status(text) {
  try {
    win?.webContents.send("status", text);
  } catch {}
}
let libraryBusy=false,autoOffset=0;
function rememberAutoDeletion(url){try{store.autoSyncDeleted=autoSync.suppress(store.autoSyncDeleted||[],url);}catch{store.autoSync=false;store.autoSyncUnsafe=true;}}
function autoReady(){return !!win&&!win.isDestroyed()&&win.isVisible()&&!win.isMinimized()&&win.isFocused()&&!tab()?.priv&&!vaultReadFailed&&safeStorage.isEncryptionAvailable();}
function autoEnabled(c){return autoHistory.valid(c)?store.autoHistory===true&&!store.autoHistoryUnsafe&&store.autoHistorySince>0&&store.autoHistorySince<=Date.now():autoSync.valid(c)&&store.autoSync===true&&!store.autoSyncUnsafe;}
function autoAllowed(peer,offer){try{return autoEnabled(offer)&&autoReady()&&pairing.autoAllows(pairStore().get(peer.id),offer);}catch{return false;}}
function autoPayload(c){return autoHistory.valid(c)?autoHistory.payload(store):librarySync.payload(store,c);}
function recordSyncReceived(peer,c){try{const old=store.syncReceived;store.syncReceived=syncStatus.received(old,pairStore().get(peer.id),c);if(!saveNow())store.syncReceived=old;}catch{}}
function applyAuto(payload,c,peer){const oldB=store.bookmarks,oldH=store.history,merged=autoHistory.valid(c)?autoHistory.merge(store,payload):autoSync.merge(store,payload,store.autoSyncDeleted||[]);if(merged.added){store.bookmarks=merged.bookmarks;store.history=merged.history;if(!saveNow()){store.bookmarks=oldB;store.history=oldH;throw Error("Save failed");}push();}if(autoSync.valid(c)&&peer){bookmarkConflicts.observe(store.bookmarks,payload,store.autoSyncDeleted||[],peer,store.bookmarkConflictDecisions);push();}if(peer)recordSyncReceived(peer,c);return merged.added;}
async function autoExchange(request=null){if(libraryBusy||!autoReady()||(!request&&["sync","sync-center","sync-qr","remote-tabs"].includes(panel))){if(request)status(tr("Synchronizacja niedostępna lub trwa już wymiana."));return;}libraryBusy=true;push();let link;try{
 const eligible=syncStatus.candidates(pairStore().read(),[autoSync.scope,autoHistory.scope],autoEnabled,request,store.deviceId);if(!eligible.length){if(request)status(tr("Synchronizacja niedostępna lub trwa już wymiana."));return;}
 const devices=await syncHub().scan(),candidates=devices.flatMap(device=>eligible.filter(x=>x.pair.id===device.id&&autoAllowed(device,x.scope)).map(x=>({device,scope:x.scope}))).sort((a,b)=>(a.device.id+a.scope.kind).localeCompare(b.device.id+b.scope.kind));if(!candidates.length){if(request)status(tr("Nie znaleziono dostępnego urządzenia."));return;}
 const {device,scope}=candidates[(autoOffset++>>>0)%candidates.length],saved=pairStore().get(device.id);
 link=await syncHub().offer(device,scope,l=>l.peer.id===device.id&&autoAllowed(l.peer,scope));
 await new Promise((resolve,reject)=>{let done=false,authorized=false;const finish=e=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve();};const timer=setTimeout(()=>finish(Error("timeout")),30000);
 link.on("message",msg=>{if(done||msg.link!==link.id)return;try{if(!autoAllowed(link.peer,scope))throw Error();if(!authorized){if(msg.t!=="library-auth-ok"||!pairing.verify(msg.proof,link.pairProof(saved.secret,"receiver",scope)))throw Error();authorized=true;link.send(autoPayload(scope));return;}if(msg.t!=="library-auto-return")throw Error();applyAuto(msg.data,scope,link.peer);finish();}catch(e){finish(e);}});
 link.once("close",()=>finish(Error("closed")));if(link.closed||!autoAllowed(link.peer,scope))finish(Error("closed"));else link.send({t:"library-auth",proof:link.pairProof(saved.secret,"sender",scope)});
 });
 if(request)status(tr("Synchronizacja zakończona na tym urządzeniu."));
 }catch{if(request)status(tr("Nie udało się zsynchronizować. Sprawdź ustawienia na obu urządzeniach."));}finally{link?.close();libraryBusy=false;push();}}
function receiveAuto(link,offer){if(!autoAllowed(link.peer,offer)||link.closed){link.close();libraryBusy=false;return;}let authorized=false,done=false;const timer=setTimeout(()=>link.close(),30000);link.once("close",()=>{clearTimeout(timer);libraryBusy=false;});link.on("message",msg=>{if(done||msg.link!==link.id)return;try{if(!autoAllowed(link.peer,offer))throw Error();const saved=pairStore().get(link.peer.id);if(!authorized){if(msg.t!=="library-auth"||!pairing.verify(msg.proof,link.pairProof(saved.secret,"sender",offer)))throw Error();authorized=true;link.send({t:"library-auth-ok",proof:link.pairProof(saved.secret,"receiver",offer)});return;}if(msg.t!=="library-data")throw Error();done=true;applyAuto(msg,offer,link.peer);link.send({t:"library-auto-return",data:autoPayload(offer)});link.close();}catch{done=true;link.close();}});}

function syncDeviceViews(){if(!settingsReady())return {ready:false,rows:[]};try{const conflicts=bookmarkConflicts.list(store.bookmarks,conflictAllowed);return {ready:true,rows:pairStore().read().map(p=>deviceCenter.view(p,autoEnabled,store.syncReceived,conflicts))};}catch{return {ready:false,rows:[]};}}
async function syncDeviceAction(arg){if(panel!=="sync-center"||!settingsReady()||libraryBusy){status(tr("Synchronizacja niedostępna lub trwa już wymiana."));return false;}try{
 const p=pairStore().get(arg?.id);if(!deviceCenter.match(p,arg))throw Error("Pair changed");
 if(arg.action==="tabs"){await requestRemoteTabs(p.id);return true;}
 if(arg.action==="conflicts"){await reviewBookmarkConflicts(p.id);return true;}
 if(arg.action==="unpair"){const r=await dialog.showMessageBox(win,{type:"warning",message:tr("Usunąć parowanie?"),detail:p.name,buttons:[tr("Anuluj"),tr("Usuń")],defaultId:0,cancelId:0});if(r.response===1&&!libraryBusy&&settingsReady()&&deviceCenter.match(pairStore().get(p.id),arg)){pairStore().remove(p.id);revokeLive(p.id);push();status(tr("Usunięto parowanie"));}return true;}
 const scope=deviceCenter.scope(arg.kind);if(!scope||!pairing.allows(p,scope))return false;
 if(arg.action==="sync"){if(!autoEnabled(scope)||!pairing.autoAllows(p,scope))return false;status(tr("Synchronizuję…"));await autoExchange({id:p.id,kind:scope.kind});return true;}
 if(arg.action==="toggle"&&typeof arg.on==="boolean"){pairStore().setAuto(p.id,p.secret,{bookmarks:scope.bookmarks?arg.on:p.autoBookmarks,history:scope.history?arg.on:p.autoHistory});push();return true;}
 return false;
 }catch{status(tr("Nie udało się odczytać parowania."));push();return false;}}
function syncRows(){return pairStore().read().flatMap(pair=>[autoSync.scope,autoHistory.scope].filter(c=>pairing.allows(pair,c)).map(scope=>({pair,scope,enabled:autoEnabled(scope)&&pairing.autoAllows(pair,scope),last:syncStatus.last(store.syncReceived,pair,scope)})));}
function syncLabel(r){return r.pair.name+" · "+libraryDescription(r.scope)+" · "+(r.enabled?tr("Włączone"):tr("Wyłączone"));}
function syncDate(r){return r.last?new Date(r.last).toLocaleString():tr("Brak udanej synchronizacji");}
async function showSyncStatus(){if(!settingsReady())return;try{const rows=syncRows();await dialog.showMessageBox(win,{type:"info",title:tr("Status urządzeń"),message:tr("Ostatnio odebrano dane"),detail:rows.length?rows.map(r=>syncLabel(r)+"\n"+syncDate(r)).join("\n\n"):tr("Brak urządzeń z uprawnieniami do synchronizacji."),buttons:[tr("Zamknij")]});}catch{status(tr("Synchronizacja niedostępna lub trwa już wymiana."));}}
async function chooseSyncNow(){if(!settingsReady()||libraryBusy){status(tr("Synchronizacja niedostępna lub trwa już wymiana."));return;}try{const rows=syncRows().filter(r=>r.enabled);if(!rows.length){status(tr("Włącz synchronizację na obu urządzeniach."));return;}const r=await dialog.showMessageBox(win,{type:"question",title:tr("Synchronizuj teraz"),message:tr("Wybierz urządzenie i dane"),buttons:[tr("Anuluj"),...rows.map(syncLabel)],defaultId:0,cancelId:0,noLink:true});const chosen=rows[r.response-1];if(!chosen)return;await new Promise(r=>setTimeout(r,150));status(tr("Synchronizuję…"));await autoExchange({id:chosen.pair.id,kind:chosen.scope.kind});}catch{status(tr("Nie udało się zsynchronizować. Sprawdź ustawienia na obu urządzeniach."));}}
function conflictAllowed(id){try{return autoEnabled(autoSync.scope)&&pairing.autoAllows(pairStore().get(id),autoSync.scope);}catch{return false;}}
async function reviewBookmarkConflicts(peerId=null){
 if(!settingsReady()||libraryBusy)return;
 const rows=bookmarkConflicts.list(store.bookmarks,conflictAllowed).filter(c=>!peerId||c.peer===peerId);
 if(!rows.length){status(tr("Brak konfliktów zakładek"));return;}
 const pick=await dialog.showMessageBox(win,{type:"question",title:tr("Konflikty zakładek"),message:tr("Wybierz zakładkę do porównania"),buttons:[tr("Anuluj"),...rows.slice(0,20).map(c=>c.before.title.slice(0,100)+" · "+c.name.slice(0,40))],cancelId:0,defaultId:0,noLink:true});
 const c=rows[pick.response-1];if(!c||!settingsReady()||!conflictAllowed(c.peer))return;
 const describe=v=>v.title+"\n"+tr("Folder")+": "+(v.folder||tr("Bez folderu"));
 const choice=await dialog.showMessageBox(win,{type:"question",title:tr("Konflikty zakładek"),message:c.url.slice(0,500),detail:tr("Na tym urządzeniu")+"\n"+describe(c.before)+"\n\n"+c.name+"\n"+describe(c.after),buttons:[tr("Anuluj"),tr("Zachowaj lokalną"),tr("Użyj wersji z urządzenia")],defaultId:0,cancelId:0,noLink:true});
 if(!choice.response||!settingsReady()||!conflictAllowed(c.peer))return;
 if(choice.response===1){if(!bookmarkConflicts.current(c,store.bookmarks)){status(tr("Zakładka zmieniła się. Porównaj ponownie."));return;}const old=store.bookmarkConflictDecisions;store.bookmarkConflictDecisions=conflictPolicy.remember(old,c);if(!saveNow()){store.bookmarkConflictDecisions=old;return;}}
 if(choice.response===2){const next=bookmarkConflicts.resolve(c,store.bookmarks,conflictAllowed);if(!next){status(tr("Zakładka zmieniła się. Porównaj ponownie."));return;}const old=store.bookmarks;store.bookmarks=next;if(!saveNow()){store.bookmarks=old;return;}}
 bookmarkConflicts.dismiss(c);push();
}
const pairStore=()=>pairing.create(path.join(app.getPath("userData"),"sync-pairs.bin"),safeStorage);
function livePair(peer){try{return pairStore().get(peer.id)||null;}catch{return null;}}
function revokeLive(id){for(const t of tabs.values())if(t.sync?.link.authenticatedLive&&t.sync.peer.id===id)t.sync.link.close();}
async function managePairs(){if(libraryBusy||!settingsReady())return;try{
 const rows=pairStore().read();if(!rows.length){status(tr("Brak sparowanych urządzeń"));return;}
 const r=await dialog.showMessageBox(win,{type:"question",title:tr("Sparowane urządzenia"),message:tr("Wybierz urządzenie"),buttons:[tr("Anuluj"),...rows.map(p=>p.name+" · "+deviceDescription(p))],defaultId:0,cancelId:0,noLink:true});
 const picked=rows[r.response-1];if(!picked||libraryBusy||!settingsReady())return;
 while(!libraryBusy&&settingsReady()){
  const p=pairStore().get(picked.id);if(!p||p.secret!==picked.secret)return;
  const actions=[];if(p.bookmarks)actions.push({label:tr("Zakładki")+" · "+tr(p.autoBookmarks?"Włączone":"Wyłączone"),scope:{bookmarks:!p.autoBookmarks,history:p.autoHistory}});
  if(p.history)actions.push({label:tr("Historia")+" · "+tr(p.autoHistory?"Włączone":"Wyłączone"),scope:{bookmarks:p.autoBookmarks,history:!p.autoHistory}});
  const q=await dialog.showMessageBox(win,{type:"question",title:p.name,message:tr("Synchronizacja z tym urządzeniem"),detail:tr("Kliknij kategorię, aby włączyć lub wstrzymać wymianę automatyczną i na żądanie. Karty i notatki oraz ręczny transfer pozostają bez zmian."),buttons:[tr("Zamknij"),...actions.map(x=>x.label),tr("Usuń parowanie")],defaultId:0,cancelId:0,noLink:true});
  if(!q.response||libraryBusy||!settingsReady())return;const current=pairStore().get(p.id);if(!current||current.secret!==p.secret||current.autoBookmarks!==p.autoBookmarks||current.autoHistory!==p.autoHistory)return;
  if(q.response===actions.length+1){const confirm=await dialog.showMessageBox(win,{type:"warning",message:tr("Usunąć parowanie?"),detail:p.name,buttons:[tr("Anuluj"),tr("Usuń")],defaultId:0,cancelId:0});if(confirm.response===1&&!libraryBusy&&settingsReady()&&pairStore().get(p.id)?.secret===p.secret){pairStore().remove(p.id);revokeLive(p.id);push();status(tr("Usunięto parowanie"));}return;}
  const action=actions[q.response-1];if(action){pairStore().setAuto(p.id,p.secret,action.scope);push();}
 }
 }catch{status(tr("Nie udało się odczytać parowania."));}}
function libraryDescription(c){return [c.bookmarks?tr("Zakładki"):"",c.history?tr("Historia"):""].filter(Boolean).join(" + ");}
function deviceDescription(c){return [tr("Karty i notatki"),libraryDescription(c)].filter(Boolean).join(" + ");}
async function verifyLibrary(peer,code,c,receive){
 if(!win||win.isDestroyed())return false;
 const r=await dialog.showMessageBox(win,{type:"question",title:tr("Myhrome Sync"),message:code,detail:(receive?tr("Odbierz dane od "):tr("Wyślij dane do "))+String(peer.name||"Myhrome").slice(0,60)+"\n"+libraryDescription(c)+(c.kind===pairing.PAIR?"\n"+tr("Zapamiętaj urządzenie i zezwól na kolejne transfery tych danych."):"")+"\n"+tr("Porównaj kod na obu urządzeniach. Potwierdź tylko, jeśli jest identyczny."),buttons:[tr("Anuluj"),tr("Kod jest zgodny")],defaultId:0,cancelId:0,noLink:true});
 return r.response===1;
}
async function sendLibrary(){
 if(libraryBusy||vaultReadFailed||!safeStorage.isEncryptionAvailable())return;
 libraryBusy=true;let link;
 try{
  const c=await dialog.showMessageBox(win,{type:"question",title:tr("Myhrome Sync"),message:tr("Co chcesz wysłać?"),buttons:[tr("Anuluj"),tr("Zakładki"),tr("Historia"),tr("Zakładki i historia")],defaultId:0,cancelId:0});
  if(!c.response)return;
  const cat={bookmarks:c.response!==2,history:c.response!==1};
  const devices=(await syncHub().scan()).slice(0,30);
  if(!devices.length){status(tr("Nie znaleziono. Otwórz Myhrome na drugim urządzeniu w tej samej sieci Wi-Fi."));return;}
  const choice=await dialog.showMessageBox(win,{type:"question",title:tr("Myhrome Sync"),message:tr("Wybierz urządzenie"),buttons:[tr("Anuluj"),...devices.map(d=>String(d.name).slice(0,60)+" · "+d.platform)],defaultId:0,cancelId:0,noLink:true});
  if(!choice.response)return;
  const device=devices[choice.response-1],saved=pairStore().get(device.id);let kind=librarySync.KIND;
  if(pairing.allows(saved,cat))kind=pairing.TRUSTED;else{const r=await dialog.showMessageBox(win,{type:"question",title:tr("Myhrome Sync"),message:tr("Zapamiętać urządzenie?"),detail:tr("Zapamiętaj urządzenie i zezwól na kolejne transfery tych danych."),buttons:[tr("Anuluj"),tr("Tylko raz"),tr("Sparuj")],defaultId:0,cancelId:0});if(!r.response)return;if(r.response===2)kind=pairing.PAIR;}
  const offer={kind,...cat};
  link=await syncHub().offer(device,offer,l=>l.peer.id===device.id&&(kind===pairing.TRUSTED||verifyLibrary(l.peer,l.verificationCode(),offer,false)));
  const data=librarySync.payload(store,cat);
  const added=await new Promise((resolve,reject)=>{let done=false,authorized=kind!==pairing.TRUSTED;const finish=(error,count)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(count);};const timer=setTimeout(()=>finish(Error("timeout")),30000);link.on("message",msg=>{if(done||msg.link!==link.id)return;
    try{if(msg.t==="library-auth-ok"&&!authorized&&kind===pairing.TRUSTED){if(!pairing.verify(msg.proof,link.pairProof(saved.secret,"receiver",cat)))return finish(Error("authentication"));authorized=true;link.send(data);}
    else if(msg.t==="library-ack"&&authorized&&Number.isInteger(msg.added)&&msg.added>=0&&msg.added<=1300){if(kind===pairing.PAIR){if(msg.paired!==true)throw Error("pairing");pairStore().put(link.peer,link.pairSecret(),cat);}finish(null,msg.added);}
    else if(msg.t==="library-error")finish(Error("rejected"));}catch(e){finish(e);}});
    link.once("close",()=>finish(Error("closed")));if(link.closed)finish(Error("closed"));else if(authorized)link.send(data);else link.send({t:"library-auth",proof:link.pairProof(saved.secret,"sender",cat)});});
  status(tr("Synchronizacja zakończona. Dodano: ")+added);
 }catch{status(tr("Nie udało się zsynchronizować danych."));}
 finally{link?.close();libraryBusy=false;}
}
function receiveLibrary(link,offer){
 const c=librarySync.categories(offer);if(!c||vaultReadFailed||!safeStorage.isEncryptionAvailable()||link.closed){link.close();libraryBusy=false;return;}
 let done=false,authorized=offer.kind!==pairing.TRUSTED;const timer=setTimeout(()=>link.close(),30000);
 link.once("close",()=>{clearTimeout(timer);libraryBusy=false;});
 link.on("message",msg=>{
  if(done||msg.link!==link.id)return;
  if(!authorized){try{const p=pairStore().get(link.peer.id);if(msg.t!=="library-auth"||!pairing.allows(p,c)||!pairing.verify(msg.proof,link.pairProof(p.secret,"sender",c)))throw Error();authorized=true;link.send({t:"library-auth-ok",proof:link.pairProof(p.secret,"receiver",c)});}catch{done=true;link.send({t:"library-error"});link.close();}return;}
  if(msg.t!=="library-data")return;done=true;
  const oldB=store.bookmarks,oldH=store.history;
  try{const merged=librarySync.merge(store,msg,c);if(!safeStorage.isEncryptionAvailable())throw Error();store.bookmarks=merged.bookmarks;store.history=merged.history;if(!saveNow()){store.bookmarks=oldB;store.history=oldH;throw Error();}push();if(offer.kind===pairing.PAIR)pairStore().put(link.peer,link.pairSecret(),c);link.send({t:"library-ack",added:merged.added,paired:offer.kind===pairing.PAIR});status(tr("Synchronizacja zakończona. Dodano: ")+merged.added);}catch{link.send({t:"library-error"});}finally{clearTimeout(timer);link.close();}
 });
}
let backupBusy=false;
async function backupFile(exporting,arg){if(backupBusy||panel!=="backup"||!settingsReady())return false;backupBusy=true;
 try{const pass=arg?.password;backupCrypto.password(pass).fill(0);if(exporting&&pass!==arg?.confirmation)throw Error();
  if(await hello(tr("Kopia zapasowa"))!=="ok"||panel!=="backup"||!settingsReady())return false;
  if(exporting){const data=await backupCrypto.encrypt(backupLibrary.pack(store,arg.history===true),pass);if(panel!=="backup"||!settingsReady())return false;
   const picked=await dialog.showSaveDialog(win,{title:tr("Utwórz kopię zapasową"),defaultPath:"Myhrome-backup.myhb",filters:[{name:"Myhrome Backup",extensions:["myhb"]}]});if(picked.canceled||!picked.filePath||panel!=="backup"||!settingsReady())return false;
   const tmp=picked.filePath+"."+require("node:crypto").randomUUID()+".tmp";try{await fs.promises.writeFile(tmp,data,{flag:"wx",mode:0o600});await fs.promises.rename(tmp,picked.filePath);}finally{await fs.promises.rm(tmp,{force:true}).catch(()=>{});}
   status(tr("Kopia zapisana"));return true;
  }
  const picked=await dialog.showOpenDialog(win,{title:tr("Przywróć kopię zapasową"),properties:["openFile"],filters:[{name:"Myhrome Backup",extensions:["myhb"]}]});if(picked.canceled||!picked.filePaths[0]||panel!=="backup"||!settingsReady())return false;
  const fd=await fs.promises.open(picked.filePaths[0],"r");let raw;try{const buffer=Buffer.alloc(backupCrypto.MAX_FILE+1);let n=0;while(n<buffer.length){const r=await fd.read(buffer,n,buffer.length-n,null);if(!r.bytesRead)break;n+=r.bytesRead;}raw=buffer.subarray(0,n);}finally{await fd.close();}
  const data=backupLibrary.unpack(await backupCrypto.decrypt(raw,pass));if(panel!=="backup"||!settingsReady())return false;
  const preview=backupLibrary.preview(store,data);
  const summary=(name,c)=>tr(name)+"\n"+tr("Do dodania")+": "+c.added+" · "+tr("Już istnieją")+": "+c.duplicates+(c.limited?" · "+tr("Poza limitem")+": "+c.limited:"");
  const r=await dialog.showMessageBox(win,{type:"question",title:tr("Przywróć kopię zapasową"),message:summary("Zakładki",preview.bookmarks)+(data.history?"\n\n"+summary("Historia",preview.history):""),detail:tr("Istniejące dane pozostaną bez zmian. Dodane zostaną brakujące wpisy w ramach limitów."),buttons:[tr("Anuluj"),tr("Przywróć")],defaultId:0,cancelId:0});if(r.response!==1||panel!=="backup"||!settingsReady())return false;
  if(JSON.stringify(backupLibrary.preview(store,data))!==JSON.stringify(preview)){status(tr("Dane zmieniły się podczas podglądu. Otwórz kopię ponownie."));return false;}
  const oldB=store.bookmarks,oldH=store.history,next=backupLibrary.merge(store,data);store.bookmarks=next.bookmarks;store.history=next.history;if(!saveNow()){store.bookmarks=oldB;store.history=oldH;throw Error();}push();status(tr("Przywrócono wpisy: ")+next.added);return true;
 }catch{status(tr("Nie udało się wykonać kopii. Sprawdź hasło i plik."));return false;}finally{backupBusy=false;}}
function settingsReady(){return !!win&&!win.isDestroyed()&&win.isVisible()&&!win.isMinimized()&&!tab()?.priv&&!vaultReadFailed&&safeStorage.isEncryptionAvailable();}
function settingsDescription(p){return tr("Motyw")+": "+tr({system:"Jak w systemie",light:"Jasny",dark:"Ciemny"}[p.theme])+"\n"+tr("Wyszukiwarka")+": "+p.engine+"\n"+tr("Animacje")+": "+tr(p.lowMotion?"Wyłączone":"Włączone");}
async function verifySettings(peer,code,receive){if(!settingsReady())return false;const r=await dialog.showMessageBox(win,{type:"question",title:tr("Przenieś ustawienia"),message:code,detail:(receive?tr("Odbierz dane od "):tr("Wyślij dane do "))+String(peer.name||"Myhrome").slice(0,60)+"\n"+tr("Porównaj kod na obu urządzeniach. Potwierdź tylko, jeśli jest identyczny."),buttons:[tr("Anuluj"),tr("Kod jest zgodny")],defaultId:0,cancelId:0,noLink:true});return r.response===1&&settingsReady();}
async function sendSettings(){if(libraryBusy||!settingsReady())return;libraryBusy=true;let link;try{
 const data=settingsTransfer.payload(store,ENGINES);
 const devices=(await syncHub().scan()).slice(0,30);if(!settingsReady())return;
 if(!devices.length){status(tr("Nie znaleziono. Otwórz Myhrome na drugim urządzeniu w tej samej sieci Wi-Fi."));return;}
 const r=await dialog.showMessageBox(win,{type:"question",title:tr("Przenieś ustawienia"),message:tr("Wybierz urządzenie"),detail:settingsDescription(data),buttons:[tr("Anuluj"),...devices.map(d=>String(d.name).slice(0,60)+" · "+d.platform)],defaultId:0,cancelId:0,noLink:true});if(!r.response||!settingsReady())return;
 const d=devices[r.response-1];link=await syncHub().offer(d,{kind:settingsTransfer.KIND},l=>l.peer.id===d.id&&verifySettings(l.peer,l.verificationCode(),false));if(!settingsReady()||link.closed)return;
 await new Promise((resolve,reject)=>{let done=false;const finish=e=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve();};const timer=setTimeout(()=>finish(Error("timeout")),60000);link.on("message",msg=>{if(msg.link!==link.id)return;if(msg.t==="settings-ack")finish();else if(msg.t==="settings-reject")finish(Error("rejected"));});link.once("close",()=>finish(Error("closed")));if(link.closed)finish(Error("closed"));else link.send({t:"settings-data",data});});
 status(tr("Ustawienia przeniesione"));
 }catch{status(tr("Nie udało się przenieść ustawień."));}finally{link?.close();libraryBusy=false;}}
function receiveSettings(link){if(!settingsReady()||link.closed){link.close();libraryBusy=false;return;}let received=false;const timer=setTimeout(()=>link.close(),60000);link.once("close",()=>{clearTimeout(timer);libraryBusy=false;});
 link.on("message",async msg=>{if(received||msg.link!==link.id)return;received=true;try{if(msg.t!=="settings-data"||!settingsReady()||JSON.stringify(msg.data).length>1024)throw Error();const p=settingsTransfer.validate(msg.data);const r=await dialog.showMessageBox(win,{type:"question",title:tr("Zastosować ustawienia?"),message:settingsDescription(p),detail:tr("Pozostałe ustawienia pozostaną bez zmian."),buttons:[tr("Anuluj"),tr("Wszystkie ustawienia"),tr("Tylko motyw"),tr("Tylko wyszukiwarka"),tr("Tylko animacje")],defaultId:0,cancelId:0,noLink:true});
 if(!r.response||link.closed||!settingsReady())throw Error();const next=settingsTransfer.select(p,ENGINES,r.response);const old={theme:store.theme,engine:store.engine,lowMotion:store.lowMotion};Object.assign(store,next);if(!saveNow()){Object.assign(store,old);throw Error();}nativeTheme.themeSource=store.theme;push();link.send({t:"settings-ack"});status(tr("Ustawienia przeniesione"));
 }catch{link.send({t:"settings-reject"});}finally{link.close();}});}
async function verifyDevice(peer,code,c){if(!settingsReady())return false;const r=await dialog.showMessageBox(win,{type:"question",title:tr("Sparuj urządzenie"),message:code,detail:String(peer.name||"Myhrome").slice(0,60)+"\n"+deviceDescription(c)+"\n"+tr("Porównaj kod na obu urządzeniach. Potwierdź tylko, jeśli jest identyczny.")+"\n"+tr("Karty i notatki nadal wymagają osobnej akceptacji."),buttons:[tr("Anuluj"),tr("Kod jest zgodny")],defaultId:0,cancelId:0,noLink:true});return r.response===1&&settingsReady();}
let qrInvitation=null;
async function pairDevice(){if(libraryBusy||!settingsReady())return false;libraryBusy=true;let link;try{
 const r=await dialog.showMessageBox(win,{type:"question",title:tr("Sparuj urządzenie"),message:tr("Wybierz zakres parowania"),buttons:[tr("Anuluj"),tr("Tylko karty i notatki"),tr("Karty, notatki i zakładki"),tr("Karty, notatki i historia"),tr("Wszystkie powyższe")],defaultId:0,cancelId:0,noLink:true});if(!r.response||!settingsReady())return false;
 const c={kind:pairing.DEVICE,bookmarks:r.response===2||r.response===4,history:r.response===3||r.response===4};
 const known=pairStore().read();const devices=(await syncHub().scan()).filter(d=>pairing.validId(d.id)&&!known.some(p=>p.id===d.id)).slice(0,30);
 if(!settingsReady())return false;if(!devices.length){status(tr("Nie znaleziono nowych urządzeń."));return false;}
 const pick=await dialog.showMessageBox(win,{type:"question",title:tr("Sparuj urządzenie"),message:tr("Wybierz urządzenie"),buttons:[tr("Anuluj"),...devices.map(d=>String(d.name).slice(0,60)+" · "+d.platform)],defaultId:0,cancelId:0,noLink:true});if(!pick.response||!settingsReady())return false;const d=devices[pick.response-1];
 link=await syncHub().offer(d,c,l=>l.peer.id===d.id&&verifyDevice(l.peer,l.verificationCode(),c));if(!settingsReady()||link.closed)return false;
 await new Promise((resolve,reject)=>{let done=false;const finish=e=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve();};const timer=setTimeout(()=>finish(Error("timeout")),30000);link.on("message",msg=>{if(done||msg.link!==link.id)return;try{if(msg.t!=="device-pair-ack"||!settingsReady()||pairStore().get(d.id))throw Error();pairStore().put(link.peer,link.pairSecret(),c);finish();}catch(e){finish(e);}});link.once("close",()=>finish(Error("closed")));if(link.closed)finish(Error("closed"));else link.send({t:"device-pair-save"});});status(tr("Urządzenie sparowane"));return true;
 }catch{status(tr("Nie udało się sparować urządzenia. Jeśli widnieje na drugim urządzeniu, usuń tam parowanie i spróbuj ponownie."));return false;}finally{link?.close();libraryBusy=false;}}
function receiveDevicePair(link,offer){const c=pairing.deviceScope(offer);if(!c||!settingsReady()||link.closed){link.close();libraryBusy=false;return;}let done=false;const timer=setTimeout(()=>link.close(),30000);link.once("close",()=>{clearTimeout(timer);libraryBusy=false;});link.on("message",msg=>{if(done||msg.link!==link.id)return;done=true;try{if(msg.t!=="device-pair-save"||!settingsReady()||pairStore().get(link.peer.id))throw Error();pairStore().put(link.peer,link.pairSecret(),c);link.send({t:"device-pair-ack"});status(tr("Urządzenie sparowane"));}catch{link.send({t:"device-pair-error"});}finally{link.close();}});}
let remoteTabSnapshot=null;
function remotePair(peer){try{const p=pairStore().get(peer.id);return remoteTabs.allowed(p,remoteTabs.scope)?p:null;}catch{return null;}}
function remoteTabView(){const s=remoteTabSnapshot;if(!s||!settingsReady()||Date.now()>s.expires||remotePair({id:s.peer})?.secret!==s.secret){remoteTabSnapshot=null;return null;}return {name:s.name,rows:s.rows};}
function openRemoteTab(index){const s=remoteTabView();if(panel!=="remote-tabs"||!s||!Number.isInteger(index)||index<0||index>=s.rows.length)return;newTab(s.rows[index].url);}
async function requestRemoteTabs(peerId=null){if(libraryBusy||!settingsReady()){status(tr("Synchronizacja niedostępna lub trwa już wymiana."));return;}libraryBusy=true;push();let link;try{
 const devices=(await syncHub().scan()).filter(d=>remotePair(d)&&(!peerId||d.id===peerId)).slice(0,30);
 if(!settingsReady())return;if(!devices.length){status(tr("Nie znaleziono dostępnego sparowanego urządzenia."));return;}
 const r=peerId?{response:1}:await dialog.showMessageBox(win,{type:"question",title:tr("Karty z innych urządzeń"),message:tr("Wybierz urządzenie. Na nim pojawi się pytanie o zgodę."),buttons:[tr("Anuluj"),...devices.map(d=>remotePair(d)?.name||d.name)],defaultId:0,cancelId:0,noLink:true});
 const d=devices[r.response-1];if(!d||!settingsReady())return;const saved=remotePair(d);if(!saved)throw Error();
 link=await syncHub().offer(d,remoteTabs.scope,l=>settingsReady()&&l.peer.id===d.id&&remotePair(l.peer)?.secret===saved.secret);
 status(tr("Czekam na zgodę na drugim urządzeniu…"));
 const rows=await new Promise((resolve,reject)=>{let done=false;const finish=(e,v)=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(v);};const timer=setTimeout(()=>finish(Error("timeout")),50000);
 link.on("message",msg=>{if(done||msg.link!==link.id)return;try{if(!settingsReady()||remotePair(link.peer)?.secret!==saved.secret||msg.t!=="remote-tabs-data"||!pairing.verify(msg.proof,link.pairProof(saved.secret,"receiver",remoteTabs.scope)))throw Error();finish(null,remoteTabs.validate(msg.rows));}catch(e){finish(e);}});
 link.once("close",()=>finish(Error("closed")));if(link.closed)finish(Error("closed"));else link.send({t:"remote-tabs-auth",proof:link.pairProof(saved.secret,"sender",remoteTabs.scope)});
 });
 if(!settingsReady()||remotePair(d)?.secret!==saved.secret)return;
 const s={peer:d.id,secret:saved.secret,name:saved.name,rows,expires:Date.now()+120000};remoteTabSnapshot=s;panel="remote-tabs";layout();push();const timer=setTimeout(()=>{if(remoteTabSnapshot===s){remoteTabSnapshot=null;push();}},120000);timer.unref?.();
 }catch{status(tr("Nie udało się pobrać kart lub odmówiono dostępu."));}finally{link?.close();libraryBusy=false;push();}}
function receiveRemoteTabs(link){if(!settingsReady()||!remotePair(link.peer)||link.closed){link.close();libraryBusy=false;return;}let started=false;const timer=setTimeout(()=>link.close(),50000);link.once("close",()=>{clearTimeout(timer);libraryBusy=false;});
 link.on("message",async msg=>{if(started||msg.link!==link.id)return;started=true;try{const p=remotePair(link.peer);if(!p||!settingsReady()||msg.t!=="remote-tabs-auth"||!pairing.verify(msg.proof,link.pairProof(p.secret,"sender",remoteTabs.scope)))throw Error();
 const r=await dialog.showMessageBox(win,{type:"question",title:tr("Udostępnić otwarte karty?"),message:p.name,detail:tr("Udostępnij jednorazowo adresy i tytuły zwykłych kart. Karty prywatne i notatki nie są wysyłane."),buttons:[tr("Odrzuć"),tr("Udostępnij")],defaultId:0,cancelId:0,noLink:true});
 if(r.response!==1||link.closed||!settingsReady()||remotePair(link.peer)?.secret!==p.secret)throw Error();
 link.send({t:"remote-tabs-data",proof:link.pairProof(p.secret,"receiver",remoteTabs.scope),rows:remoteTabs.snapshot(tabs.values())});
 }catch{}finally{link.close();}});}
function syncHub() {
  if (hub) return hub;
  let tabOfferOpen = false, tabOfferQuietUntil = 0;
  hub = createSync({
    id: store.deviceId,
    name: require("node:os").hostname().slice(0, 40) || "Windows",
    platform: "windows",
    liveSecret:peer=>livePair(peer)?.secret,
    log: (...a) => console.warn(...a),
    onOffer: async (offer, peer, link) => {
      if (!win || win.isDestroyed()) return false;
      if(offer.kind===pairing.DEVICE){const c=pairing.deviceScope(offer);if(!c||libraryBusy||!settingsReady()||!pairing.validId(peer.id)||pairStore().get(peer.id))return false;if(Object.hasOwn(offer,"qrToken")){if(panel!=="sync-qr"||!pairQR.valid(qrInvitation,offer.qrToken))return false;qrInvitation=null;}libraryBusy=true;let ok=false;try{ok=await verifyDevice(peer,link.verificationCode(),c);return ok&&!link.closed;}finally{if(!ok||link.closed)libraryBusy=false;}}
      if(remoteTabs.valid(offer)){if(libraryBusy||!settingsReady()||!remotePair(peer))return false;libraryBusy=true;return true;}
      if(offer.kind===settingsTransfer.KIND){if(libraryBusy||!settingsReady())return false;libraryBusy=true;let ok=false;try{ok=await verifySettings(peer,link.verificationCode(),true);return ok&&!link.closed;}finally{if(!ok||link.closed)libraryBusy=false;}}
      if(autoSync.valid(offer)||autoHistory.valid(offer)){if(libraryBusy||!autoAllowed(peer,offer))return false;libraryBusy=true;return true;}
      if(librarySync.isLibrary(offer.kind)){const c=librarySync.categories(offer);if(!c||!pairing.validId(peer.id)||libraryBusy||vaultReadFailed||!safeStorage.isEncryptionAvailable())return false;libraryBusy=true;let ok=false;try{ok=offer.kind===pairing.TRUSTED?pairing.allows(pairStore().get(peer.id),c):await verifyLibrary(peer,link.verificationCode(),{...c,kind:offer.kind},true);return ok&&!link.closed;}finally{if(!ok||link.closed)libraryBusy=false;}}
      if(offer.kind!=="web"&&offer.kind!=="note")return false;
      if (tabs.size >= 32) return false;
      // One question at a time, and a short pause after each, so a device on the network cannot flood the screen.
      if (tabOfferOpen || Date.now() < tabOfferQuietUntil) return false;
      tabOfferOpen = true;
      try {
      const what = offer.kind === "note" ? tr("notatkę") : String(offer.url || "").slice(0, 200);
      win.show();
      win.focus();
      const r = await dialog.showMessageBox(win, {
        type: "question",
        title: tr("Synchronizacja karty"),
        message: peer.name + tr(" chce zsynchronizować kartę"),
        detail: (link.authenticatedLive?tr("Urządzenie uwierzytelnione"):tr("Połączenie jednorazowe (bez weryfikacji urządzenia)")+"\n"+tr("Kod połączenia: ")+link.verificationCode()+"\n"+tr("Akceptuj tylko, jeśli ten sam kod widać na urządzeniu wysyłającym."))+"\n\n"+String(offer.title || "").slice(0,120)+"\n"+what,
        buttons: [tr("Akceptuj"), tr("Odrzuć")],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      });
      return r.response === 0&&tabs.size<32&&!link.closed;
      } finally { tabOfferOpen = false; tabOfferQuietUntil = Date.now() + 3000; }
    },
    onLink: (link, offer) => {
      if(offer.kind===pairing.DEVICE){receiveDevicePair(link,offer);return;}
      if(remoteTabs.valid(offer)){receiveRemoteTabs(link);return;}
      if(offer.kind===settingsTransfer.KIND){receiveSettings(link);return;}
      if(autoSync.valid(offer)||autoHistory.valid(offer)){receiveAuto(link,offer);return;}
      if(librarySync.isLibrary(offer.kind)){receiveLibrary(link,offer);return;}
      if(tabs.size>=32||link.closed)return link.close();
      let t;
      if (offer.kind === "note") t = newNote(String(offer.note || ""));
      else {
        const url = httpURL(offer.url);
        if (!url) return link.close();
        t = newTab(url);
        t.syncQuiet = Date.now() + 2500;
        t.syncRemote = url;
      }
      if(!t)return link.close();
      attachSync(t, link);
      t.wc.focus();
      status(tr("Karta zsynchronizowana z ") + link.peer.name);
    },
  });
  return hub;
}
const sameAddress = (a, b) => {
  const n = (u) => {
    try {
      const x = new URL(u);
      return x.hostname.replace(/^(www|m|mobile)\./, "") + x.pathname.replace(/\/$/, "") + x.search;
    } catch {
      return u;
    }
  };
  return n(a) === n(b);
};
function attachSync(t, link) {
  if(link.closed)return;
  t.syncApply=null;t.syncRemote=null;t.syncQuiet=0;
  t.sync = { link, peer: link.peer };
  link.on("message", (m) => {
    if (!tabs.has(t.id)||t.sync?.link!==link||link.closed||m.t!=="update")return;
    if (typeof m.note === "string" && t.note) {
      if(m.note.length>40*1024*1024)return;
      const previous=store.notes[t.note]||"";store.notes[t.note]=m.note;
      if(!saveNow()){store.notes[t.note]=previous;return;}
      if(!t.wc.isDestroyed())t.wc.send("myhrome:note-remote",m.note);
    }
    if (typeof m.url === "string" && !t.note) {
      const url = httpURL(m.url);
      if (url && !sameAddress(url, t.url)) {
        t.syncQuiet = Date.now() + 1500;
        t.syncRemote = url;
        navigate(t, url);
        if (t.id === active) t.wc.focus();
      }
    }
    if (typeof m.scroll === "number" || m.video) {
      t.syncApply = { ...(t.syncApply || {}), ...(typeof m.scroll === "number" ? { scroll: m.scroll } : {}), ...(m.video ? { video: m.video } : {}) };
      t.wc.send("myhrome:sync", { type: "sync-apply", scroll: m.scroll, video: m.video });
    }
  });
  link.on("close", () => {
    if (t.sync?.link !== link) return;
    t.sync = null;t.syncApply=null;t.syncRemote=null;t.syncQuiet=0;
    if (tabs.has(t.id)) {
      try {
        t.wc.send("myhrome:sync", { type: "sync", on: false });
      } catch {}
      status(tr("Zakończono synchronizację z ") + link.peer.name);
      push();
    }
  });
  try {
    t.wc.send("myhrome:sync", { type: "sync", on: true, report: true });
  } catch {}
  push();
}
function syncLocation(t, url) {
  if (!t.sync || t.note || !httpURL(url)) return;
  if (Date.now() < (t.syncQuiet || 0) || (t.syncRemote && sameAddress(url, t.syncRemote))) return;
  t.syncRemote = url;
  t.syncApply = null;
  t.sync.link.send({ t: "update", url, title: t.title });
}
ipcMain.on("myhrome:sync-hello", (e) => {
  const t = wcTab(e.sender.id);
  if (!t?.sync || e.senderFrame !== e.sender.mainFrame) return;
  e.sender.send("myhrome:sync", { type: "sync", on: true });
  if (t.syncApply) e.sender.send("myhrome:sync", { type: "sync-apply", ...t.syncApply });
});
ipcMain.on("myhrome:sync-state", (e, m) => {
  const t = wcTab(e.sender.id);
  if (!t?.sync || e.senderFrame !== e.sender.mainFrame || !m || typeof m !== "object") return;
  const out = { t: "update" };
  if (typeof m.scroll === "number" && isFinite(m.scroll)) out.scroll = Math.min(1, Math.max(0, m.scroll));
  if (m.video && typeof m.video === "object") out.video = { t: Number(m.video.t) || 0, paused: !!m.video.paused, rate: Number(m.video.rate) || 1 };
  if (out.scroll !== undefined || out.video) t.sync.link.send(out);
});
ipcMain.handle("myhrome:note-load", (e) => {
  const t = wcTab(e.sender.id);
  return boundaries.isNoteFrame(t?.note,e.senderFrame?.url,e.senderFrame===e.sender.mainFrame)?(!vaultReadFailed?store.notes[t.note]||"":null):null;
});
ipcMain.handle("myhrome:note-save",(e,html,title,expected)=>{
  const t=wcTab(e.sender.id);
  if(!boundaries.isNoteFrame(t?.note,e.senderFrame?.url,e.senderFrame===e.sender.mainFrame)||typeof html!=="string"||html.length>40*1024*1024||typeof expected!=="string")return {ok:false};
  const previous=store.notes[t.note]||"",oldTitle=t.title;
  if(previous!==expected&&previous!==html)return {ok:false,conflict:true};
  store.notes[t.note]=html;if(title)t.title=String(title).slice(0,180);
  if(!saveNow()){store.notes[t.note]=previous;t.title=oldTitle;return {ok:false};}
  push();t.sync?.link.send({t:"update",note:html,title:t.title});return {ok:true};
});

// a picture pasted into a note by its address: fetched through the page session, scaled to 1600 px, kept as JPEG
ipcMain.handle("myhrome:note-image", async (e, url) => {
  const t = wcTab(e.sender.id);
  if(!boundaries.isNoteFrame(t?.note,e.senderFrame?.url,e.senderFrame===e.sender.mainFrame)||!httpURL(url))return null;
  try {
    const {type,bytes:buf}=await readImage((u,o)=>t.wc.session.fetch(u,o),url,{limit:25*1024*1024});
    const { nativeImage } = require("electron");
    let img = nativeImage.createFromBuffer(buf);
    if (img.isEmpty()) return buf.length < 3 * 1024 * 1024 ? "data:" + type + ";base64," + buf.toString("base64") : null;
    const { width, height } = img.getSize();
    const k = Math.min(1, 1600 / Math.max(width, height));
    if (k < 1) img = img.resize({ width: Math.round(width * k), height: Math.round(height * k), quality: "best" });
    return "data:image/jpeg;base64," + img.toJPEG(86).toString("base64");
  } catch {
    return null;
  }
});
