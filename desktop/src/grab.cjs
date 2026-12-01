'use strict';
const { tr } = require('./i18n.cjs');
// "Pobierz wideo" for players without a plain file (YouTube, Vimeo, Facebook, CDA, TikTok, X, news players...).
// Uses yt-dlp (public domain, https://github.com/yt-dlp/yt-dlp) with the browser's own cookies, so whatever the
// user can watch while signed in can be saved. FFmpeg from the package merges video and audio.
const { spawn } = require('node:child_process');
const { randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const WIN = process.platform === 'win32';
const EXE = WIN ? 'yt-dlp.exe' : 'yt-dlp';
const RELEASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/';
const DENO_ZIP = 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip';
const DAY = 24 * 3600 * 1000;

function safeName(s, fallback = tr('wideo')) {
  s = String(s || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 120);
  if (!s) s = fallback;
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)) s = '_' + s;
  return s;
}

// Netscape cookie file for yt-dlp. Only cookies of the sites involved in this download.
function cookieFile(cookies) {
  const lines = ['# Netscape HTTP Cookie File'];
  for (const c of cookies) {
    if (!c.name || /[\t\r\n]/.test(c.name + c.value + c.domain + c.path)) continue;
    const domain = c.domain || '';
    const flag = domain.startsWith('.') ? 'TRUE' : 'FALSE';
    const expiry = c.expirationDate ? Math.floor(c.expirationDate) : 0;
    lines.push([(c.httpOnly ? '#HttpOnly_' : '') + domain, flag, c.path || '/', c.secure ? 'TRUE' : 'FALSE', expiry, c.name, c.value || ''].join('\t'));
  }
  return lines.join('\n') + '\n';
}

function hostOf(u) {
  try {
    return new URL(u).hostname;
  } catch {
    return '';
  }
}

function registrable(host) {
  const parts = String(host || '').split('.');
  if (parts.length <= 2) return host;
  const two = parts.slice(-2).join('.');
  // com.pl, co.uk, net.pl ...
  if (/^(com|net|org|co|gov|edu|ac|waw|info|biz)\.[a-z]{2}$/.test(two)) return parts.slice(-3).join('.');
  return two;
}

// Progress lines printed by our --progress-template.
function parseProgress(line) {
  const m = /^MYH (\S+) (\S+) (\S+)(?: (\S+))?/.exec(line);
  if (!m) return null;
  const n = (x) => (x === 'NA' || x === 'None' ? 0 : Math.round(Number(x)) || 0);
  const p={received:n(m[1]),total:n(m[2])||n(m[3])};
  if(m[4]!==undefined)p.speed=Number.isFinite(Number(m[4]))&&Number(m[4])>=0?Number(m[4]):null;
  return p;
}

function mayFallback(log){return !/DRM|Sign in to confirm|confirm you.?re not a bot|login required|requires? (?:login|authentication)|Private video|members[- ]only/i.test(log)&&/Unsupported URL|No video formats found|Unable to extract|no suitable/i.test(log);}
function explain(log) {
  if (/DRM/i.test(log)) return tr('Materiał jest chroniony DRM. Pobranie nie jest możliwe, nagrywanie też zostanie zablokowane.');
  if (/Sign in to confirm|confirm you.?re not a bot|login required|requires? (?:login|authentication)|Private video|members[- ]only/i.test(log))
    return tr('Serwis wymaga zalogowania. Zaloguj się na tej stronie w Myhrome i spróbuj ponownie.');
  if (/Unsupported URL|No video formats found|Unable to extract|no suitable/i.test(log)) return tr('Nie znaleziono wideo na tej stronie. Użyj opcji „Nagraj”.');
  if (/HTTP Error 403|Forbidden/i.test(log)) return tr('Serwer odmówił pobrania (403). Odśwież stronę i spróbuj ponownie lub użyj „Nagraj”.');
  if (/HTTP Error 429|Too Many Requests/i.test(log)) return tr('Serwis chwilowo ogranicza pobieranie. Spróbuj za kilka minut.');
  if (/is not a valid URL|getaddrinfo|Unable to download webpage|timed out/i.test(log)) return tr('Brak połączenia z serwisem. Sprawdź internet i spróbuj ponownie.');
  if (/live event|is live|premieres in/i.test(log)) return tr('To transmisja na żywo lub premiera. Użyj „Nagraj”, aby zapisać ją podczas oglądania.');
  const last = log.split(/\r?\n/).filter((l) => /^ERROR:/.test(l)).pop();
  return last ? tr('Nie udało się pobrać: ') + last.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/, '').slice(0, 220) : tr('Nie udało się pobrać materiału.');
}

function needsJsRuntime(log) {
  return /JavaScript runtime|n challenge solving failed|signature solving failed|jsc|EJS/i.test(log) && /youtube/i.test(log);
}

function createGrabber({ app, session, retainSession=()=>()=>{}, dialog, window, downloads, changed, ffmpegPath, fallback,route=()=>null }) {
  const binDir = path.join(app.getPath('userData'), 'bin');
  const stamp = path.join(binDir, 'yt-dlp.updated');
  const queue = [];
  // cookie files of downloads cut off by a previous exit
  try {
    for (const f of fs.readdirSync(os.tmpdir())) if (/^myhrome-[0-9a-f-]{36}\.cookies$/.test(f)) fs.rmSync(path.join(os.tmpdir(), f), { force: true });
  } catch {}
  let running = 0,
    installing = null,
    updating = null;

  function bundled() {
    for (const root of [path.join(process.resourcesPath || '', 'bin'), path.join(__dirname, '..', 'bin')]) {
      const f = path.join(root, EXE);
      if (fs.existsSync(f)) return f;
    }
    return null;
  }
  function located() {
    const own = path.join(binDir, EXE);
    if (fs.existsSync(own)) return own;
    const b = bundled();
    if (b) {
      // copy next to user data so yt-dlp can update itself without admin rights
      try {
        fs.mkdirSync(binDir, { recursive: true });
        fs.copyFileSync(b, own);
        if (!WIN) fs.chmodSync(own, 0o755);
        return own;
      } catch {
        return b;
      }
    }
    if (!WIN) for (const dir of (process.env.PATH || '').split(path.delimiter)) if (dir && fs.existsSync(path.join(dir, EXE))) return path.join(dir, EXE);
    return null;
  }
  function deno() {
    const own = path.join(binDir, WIN ? 'deno.exe' : 'deno');
    return fs.existsSync(own) ? own : null;
  }

  async function fetchFile(url, file, job, label) {
    const r = await session.fetch(url, { signal: AbortSignal.timeout(10 * 60 * 1000) });
    if (!r.ok) throw Error(tr('Nie udało się pobrać modułu (') + r.status + ').');
    const total = Number(r.headers.get('content-length')) || 0;
    const tmp = file + '.part';
    const out = fs.createWriteStream(tmp);
    const hash = createHash('sha256');
    let got = 0;
    try {
      for await (const chunk of r.body) {
        hash.update(chunk);
        got += chunk.length;
        if (!out.write(chunk)) await new Promise((res) => out.once('drain', res));
        if (job) {
          job.detail = label + (total ? ' ' + Math.round((got / total) * 100) + '%' : '');
          changed();
        }
      }
      await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
    } catch (e) {
      out.destroy();
      fs.rmSync(tmp, { force: true });
      throw e;
    }
    return { tmp, sha: hash.digest('hex') };
  }

  // Downloads yt-dlp from its official release when the package does not carry it, checking SHA2-256SUMS.
  async function install(job) {
    if (installing) return installing;
    installing = (async () => {
      fs.mkdirSync(binDir, { recursive: true });
      const name = WIN ? 'yt-dlp.exe' : process.platform === 'darwin' ? 'yt-dlp_macos' : 'yt-dlp_linux';
      const sums = await (await session.fetch(RELEASE + 'SHA2-256SUMS', { signal: AbortSignal.timeout(30000) })).text();
      const expected = sums
        .split(/\r?\n/)
        .map((l) => l.trim().split(/\s+/))
        .find((p) => p[1] === name)?.[0];
      if (!expected) throw Error(tr('Brak sumy kontrolnej modułu pobierania.'));
      const target = path.join(binDir, EXE);
      const { tmp, sha } = await fetchFile(RELEASE + name, target, job, tr('Instaluję moduł pobierania (jednorazowo)'));
      if (sha !== expected.toLowerCase()) {
        fs.rmSync(tmp, { force: true });
        throw Error(tr('Moduł pobierania ma nieprawidłową sumę kontrolną.'));
      }
      fs.renameSync(tmp, target);
      if (!WIN) fs.chmodSync(target, 0o755);
      fs.writeFileSync(stamp, String(Date.now()));
      return target;
    })().finally(() => (installing = null));
    return installing;
  }

  // YouTube needs a JavaScript runtime. Myhrome.exe itself acts as Node (ELECTRON_RUN_AS_NODE); Deno is fetched
  // once only if that does not work on this machine.
  async function installDeno(job) {
    if (!WIN) throw Error(tr('Zainstaluj Deno (https://deno.com), aby pobierać z YouTube.'));
    fs.mkdirSync(binDir, { recursive: true });
    const zip = path.join(binDir, 'deno.zip');
    const { tmp } = await fetchFile(DENO_ZIP, zip, job, tr('Instaluję silnik JavaScript dla YouTube (jednorazowo)'));
    fs.renameSync(tmp, zip);
    await new Promise((res, rej) => {
      const c = spawn('tar', ['-xf', zip, '-C', binDir], { windowsHide: true });
      c.on('error', rej);
      c.on('close', (code) => (code === 0 ? res() : rej(Error(tr('Nie udało się rozpakować Deno.')))));
    });
    fs.rmSync(zip, { force: true });
    if (!deno()) throw Error(tr('Nie udało się zainstalować Deno.'));
  }

  // yt-dlp runs the YouTube challenge solver as `node --permission -` (Node 22+). Check Myhrome.exe can do that.
  let nodeCheck = null;
  function nodeRuntimeOk() {
    if (!process.versions.electron) return Promise.resolve(true);
    if (Number(process.versions.node.split('.')[0]) < 22) return Promise.resolve(false);
    return (nodeCheck ||= new Promise((resolve) => {
      const [maj, min] = process.versions.node.split('.').map(Number);
      const flag = maj > 23 || (maj === 23 && min >= 5) ? ['--permission'] : ['--experimental-permission', '--no-warnings=ExperimentalWarning'];
      let out = '';
      const c = spawn(process.execPath, [...flag, '-'], { windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
      const t = setTimeout(() => c.kill(), 15000);
      c.stdout.on('data', (d) => (out += d));
      c.on('error', () => resolve(false));
      c.on('close', (code) => {
        clearTimeout(t);
        resolve(code === 0 && out.trim() === '2');
      });
      c.stdin.end('process.stdout.write(String(1+1))');
    }));
  }

  function update(tool) {
    if (updating) return updating;
    let last = 0;
    try {
      last = Number(fs.readFileSync(stamp, 'utf8')) || 0;
    } catch {}
    if (Date.now() - last < DAY || tool !== path.join(binDir, EXE)) return Promise.resolve();
    updating = new Promise((resolve) => {
      const c = spawn(tool, ['-U'], { windowsHide: true, stdio: 'ignore' });
      const t = setTimeout(() => c.kill(), 90000);
      c.on('error', () => {});
      c.on('close', () => {
        clearTimeout(t);
        try {
          fs.writeFileSync(stamp, String(Date.now()));
        } catch {}
        resolve();
      });
    }).finally(() => (updating = null));
    return updating;
  }

  async function prepareCookies(job) {
    const domains = new Set();
    for (const u of [job.page, job.referer]) {
      try {
        domains.add(registrable(new URL(u).hostname));
      } catch {}
    }
    // YouTube embeds and Google sign-in
    if ([...domains].some((d) => /youtube|youtu\.be|google/.test(d))) domains.add('youtube.com').add('google.com');
    const all = [];
    for (const d of domains) if (d) all.push(...(await job.sourceSession.cookies.get({ domain: d })));
    const file = path.join(os.tmpdir(), 'myhrome-' + job.id + '.cookies');
    fs.writeFileSync(file, cookieFile(all), { mode: 0o600 });
    return file;
  }

  function args(job, cookies) {
    const a = [
      '--ignore-config',
      '--no-playlist',
      '--no-mtime',
      '--newline',
      '--no-color',
      '--progress',
      '--no-simulate',
      '--progress-template',
      'download:MYH %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s',
      '--print',
      'after_move:MYHFILE %(filepath)s',
      '--cookies',
      cookies,
      '--user-agent',
      session.getUserAgent(),
      '--retries',
      '5',
      '--fragment-retries',
      '10',
      '--concurrent-fragments',
      '4',
      '--js-runtimes',
      'deno' + (deno() ? ':' + deno() : ''),
    ];
    if (process.versions.electron) a.push('--js-runtimes', 'node:' + process.execPath);
    const ff = ffmpegPath();
    if (ff) a.push('--ffmpeg-location', path.dirname(ff));
    if (job.referer && job.referer !== job.page) a.push('--referer', job.referer);
    a.push('-o', job.template);
    if (job.audio) a.push('-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0');
    else a.push('-f', 'bv*+ba/b', '-S', 'res,fps,vcodec:h264,acodec:m4a', '--merge-output-format', 'mp4');
    a.push('--', job.page);
    return a;
  }

  function spawnTool(job, tool, cookies) {
    return new Promise((resolve) => {
      const env = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' };
      if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1';
      const child = spawn(tool, args(job, cookies), { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env, shell: false });
      job.child = child;
      let log = '',
        buf = '';
      const line = (l) => {
        const p = parseProgress(l);
        if (p) {
          job.received = p.received;
          job.total = p.total;
          job.networkSpeed=p.speed??null;job.networkSpeedAt=Date.now();
          job.detail = (job.audio ? tr('Pobieranie dźwięku') : job.part > 1 ? tr('Pobieranie ścieżki dźwięku') : tr('Pobieranie wideo')) + (p.total ? ' ' + Math.min(100, Math.round((p.received / p.total) * 100)) + '%' : '');
          changed();
          return;
        }
        if (/^MYHFILE /.test(l)) job.result = l.slice(8).trim();
        else if (/^\[download\] Destination:/.test(l)) job.part = (job.part || 0) + 1;
        else if (/^\[Merger\]/.test(l)) (job.networkSpeed=null,job.detail = tr('Łączenie obrazu i dźwięku')), changed();
        else if (/^\[ExtractAudio\]/.test(l)) (job.networkSpeed=null,job.detail = tr('Konwersja do MP3')), changed();
        else if (/^\[youtube\]|^\[info\]|^\[generic\]/.test(l) && !job.received) (job.detail = tr('Analiza strony')), changed();
        log = (log + l + '\n').slice(-8000);
      };
      const feed = (d) => {
        buf += d;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          line(buf.slice(0, i).replace(/\r$/, ''));
          buf = buf.slice(i + 1);
        }
      };
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', feed);
      child.stderr.on('data', feed);
      child.on('error', (e) => resolve({ code: -1, log: String(e.message) }));
      child.on('close', (code) => {
        if (buf) line(buf);
        delete job.child;
        resolve({ code, log });
      });
    });
  }

  function cleanupParts(job) {
    try {
      const dir = path.dirname(job.template),
        base = path.basename(job.template).replace('.%(ext)s', '');
      for (const f of fs.readdirSync(dir)) if (f.startsWith(base + '.') && /\.(part|ytdl|f\d+\.\w+|temp\.\w+)$/.test(f)) fs.rmSync(path.join(dir, f), { force: true });
    } catch {}
  }

  async function run(job) {
    let cookies = null;
    job.status = 'progress';
    job.detail = tr('Przygotowanie');
    changed();
    try {
      let tool = located();
      if (!tool) tool = await install(job);
      if (job.status === 'cancelled') return;
      job.detail = tr('Sprawdzam aktualizację modułu');
      changed();
      await update(tool);
      if (job.status === 'cancelled') return;
      cookies = await prepareCookies(job);
      job.detail = tr('Analiza strony');
      changed();
      if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(hostOf(job.page)) && !deno() && !(await nodeRuntimeOk())) await installDeno(job);
      if (job.status === 'cancelled') return;
      let r = await spawnTool(job, tool, cookies);
      if (job.status === 'cancelled') return;
      if (r.code !== 0 && needsJsRuntime(r.log) && !deno()) {
        await installDeno(job);
        job.received = 0;
        job.part = 0;
        r = await spawnTool(job, tool, cookies);
      }
      if (job.status === 'cancelled') return;
      if (r.code !== 0) {
        const message = explain(r.log);
        if (mayFallback(r.log) && job.manifests?.length && fallback) {
          job.status = 'interrupted';
          job.error = tr('Strona nieobsługiwana przez moduł. Zapisuję wykryty strumień.');
          changed();
          await fallback(job);
          return;
        }
        throw Error(message);
      }
      const file = job.result && fs.existsSync(job.result) ? job.result : null;
      if (file) {
        job.file = file;
        job.name = path.basename(file);
        job.received = job.total = fs.statSync(file).size;
      }
      job.status = 'completed';
      job.detail = '';
    } catch (e) {
      if (job.status !== 'cancelled') {
        job.status = 'interrupted';
        job.error = e.message;
      }
    } finally {
      try{if(cookies)fs.rmSync(cookies,{force:true});}catch{}
      job.releaseSession?.();delete job.releaseSession;delete job.sourceSession;
      if (job.status !== 'completed') cleanupParts(job);
      if(job.status!=='interrupted'||!job.retryable){delete job.page;delete job.referer;delete job.manifests;job.retryable=false;}
      running--;
      changed();
      next();
    }
  }
  function next() {
    while (running < 3 && queue.length) {
      const job = queue.shift();
      if(job.status==='cancelled'){job.releaseSession?.();delete job.releaseSession;delete job.sourceSession;delete job.page;delete job.referer;delete job.manifests;job.retryable=false;continue;}
      running++;
      void run(job);
    }
  }

  async function add({ page, referer, audio, title, manifests, sourceSession=session }) {
    if (!/^https?:\/\//i.test(page || '')) throw Error(tr('Nieobsługiwany adres strony.'));
    if (queue.length >= 12) throw Error(tr('Kolejka jest pełna. Poczekaj na zakończenie bieżących pobrań.'));
    const ext = audio ? 'mp3' : 'mp4';
    const releaseSession=retainSession(sourceSession);let queued=false;try{const routed=route(safeName(title)+'.'+ext,audio?'audio/mpeg':'video/mp4',true);const choice = routed?{filePath:routed}:await dialog.showSaveDialog(window(), {
      title: audio ? tr('Zapisz dźwięk') : tr('Zapisz wideo'),
      defaultPath: path.join(app.getPath('downloads'), safeName(title) + '.' + ext),
      filters: [{ name: audio ? tr('Dźwięk MP3') : tr('Wideo MP4'), extensions: [ext] }],
    });
    if (choice.canceled || !choice.filePath) return null;
    const selected = choice.filePath.replace(/\.(mp4|mp3|mkv|webm|m4a)$/i, '');
    const key=p=>path.resolve(p).toLowerCase();
    const occupied=new Set([...downloads.values()].filter(j=>['queued','progress','progressing','paused'].includes(j.status)).flatMap(j=>[j.base,j.file&&j.file.replace(/\.(mp4|mp3|mkv|webm|m4a)$/i,'')]).filter(Boolean).map(key));
    let file=selected,n=1;while(occupied.has(key(file)))file=selected+' ('+(n++)+')';
    const id = randomUUID();
    const job = {
      id,
      type: 'grab',retryable:sourceSession===session,sourceSession,releaseSession,
      name: path.basename(file) + '.' + ext,
      page,
      referer,
      audio: !!audio,
      manifests: Array.isArray(manifests) ? manifests.filter((u) => /^https?:/.test(u)).slice(0, 8) : [],
      base: file,
      template: file.replace(/%/g, '%%') + '.%(ext)s',
      received: 0,
      total: 0,
      status: 'queued',
      detail: tr('W kolejce'),
      pausable: false,
      file: '',
    };
    downloads.set(id, job);
    queue.push(job);queued=true;
    changed();
    next();
    return job;}finally{if(!queued)releaseSession();}
  }
  async function retry(id){const j=downloads.get(id);if(j?.type!=='grab'||j.status!=='interrupted'||!j.retryable||j.retrying||j.sourceSession)return false;j.retrying=true;try{const next=await add({page:j.page,referer:j.referer,audio:j.audio,title:j.name.replace(/\.[^.]+$/,''),manifests:j.manifests,sourceSession:session});if(next){downloads.delete(id);changed();return true;}return false;}finally{j.retrying=false;}}
  function cancel(id) {
    const job = downloads.get(id);
    if (job?.type === 'grab' && !['completed', 'interrupted', 'cancelled'].includes(job.status)) {
      job.status = 'cancelled';
      job.child?.kill();
      changed();
      return true;
    }
    return false;
  }
  function stop() {
    for (const [id, job] of downloads) if (job.type === 'grab') cancel(id);
  }
  // Background refresh shortly after start, so the first download does not wait for it.
  function warm() {
    const tool = located();
    if (tool) setTimeout(() => update(tool).catch(() => {}), 45000).unref?.();
  }
  return { add, retry, cancel, stop, warm };
}

module.exports={ createGrabber, cookieFile, parseProgress, explain, safeName, registrable, needsJsRuntime ,mayFallback};
