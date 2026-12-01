'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  http = require('node:http'),
  { execFileSync } = require('node:child_process');
const { createGrabber, cookieFile, parseProgress, explain, safeName, registrable } = require('../src/grab.cjs');
const { ffmpegPath } = require('../src/media.cjs');

test('helpers: cookie file, progress lines, file names, error messages', () => {
  const file = cookieFile([
    { name: 'SID', value: 'abc', domain: '.youtube.com', path: '/', secure: true, httpOnly: true, expirationDate: 1900000000.5 },
    { name: 'bad\tname', value: 'x', domain: 'x', path: '/' },
  ]);
  assert.match(file, /^# Netscape HTTP Cookie File\n#HttpOnly_\.youtube\.com\tTRUE\t\/\tTRUE\t1900000000\tSID\tabc\n$/);
  assert.deepEqual(parseProgress('MYH 1024 4096 NA'), { received: 1024, total: 4096 });
  assert.deepEqual(parseProgress('MYH 10 NA 300.0'), { received: 10, total: 300 });
  assert.equal(parseProgress('[download] 5%'), null);
  assert.equal(safeName('Film: "część" 1/2?'), 'Film część 1 2');
  assert.equal(safeName('CON'), '_CON');
  assert.equal(registrable('www.gazeta.com.pl'), 'gazeta.com.pl');
  assert.equal(registrable('m.youtube.com'), 'youtube.com');
  assert.match(explain('ERROR: [youtube] x: Sign in to confirm you’re not a bot'), /zalogowania/);
  assert.match(explain('ERROR: [generic] Unsupported URL: https://x'), /Nagraj/);
  assert.match(explain('ERROR: [x] This video is DRM protected'), /DRM/);
});

function which(bin) {
  for (const d of (process.env.PATH || '').split(path.delimiter)) if (d && fs.existsSync(path.join(d, bin))) return path.join(d, bin);
  return null;
}

test('downloads the video of a page and its audio as MP3 through yt-dlp with the browser cookies', { skip: !which('yt-dlp') || !ffmpegPath() }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'myhrome-grab-'));
  const clip = path.join(dir, 'clip.mp4');
  execFileSync(ffmpegPath(), ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', clip]);
  let sawCookie = false;
  const server = http.createServer((req, res) => {
    if (/session=ok/.test(req.headers.cookie || '')) sawCookie = true;
    if (req.url.startsWith('/clip.mp4')) {
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': fs.statSync(clip).size });
      fs.createReadStream(clip).pipe(res);
    } else {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><head><title>Testowy film</title></head><body><video controls src="/clip.mp4"></video></body></html>');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const page = 'http://127.0.0.1:' + server.address().port + '/film';
  const downloads = new Map();
  let target = path.join(dir, 'Film testowy.mp4');
  const grabber = createGrabber({
    app: { getPath: (n) => (n === 'userData' ? path.join(dir, 'user') : dir) },
    session: {
      fetch,
      getUserAgent: () => 'Mozilla/5.0 Myhrome-test',
      cookies: { get: async () => [{ name: 'session', value: 'ok', domain: '127.0.0.1', path: '/', secure: false }] },
    },
    dialog: { showSaveDialog: async () => ({ canceled: false, filePath: target }) },
    window: () => null,
    downloads,
    changed: () => {},
    ffmpegPath,
  });
  const finished = (job) =>
    new Promise((resolve) => {
      const t = setInterval(() => {
        if (['completed', 'interrupted', 'cancelled'].includes(job.status)) {
          clearInterval(t);
          resolve(job);
        }
      }, 100);
    });
  try {
    const video = await finished(await grabber.add({ page, referer: page, audio: false, title: 'Testowy film' }));
    assert.equal(video.status, 'completed', video.error);
    assert.equal(video.file, path.join(dir, 'Film testowy.mp4'));
    assert.ok(fs.statSync(video.file).size > 1000);
    assert.ok(sawCookie, 'browser cookies were sent');
    target = path.join(dir, 'Dźwięk.mp3');
    const audio = await finished(await grabber.add({ page, referer: page, audio: true, title: 'x' }));
    assert.equal(audio.status, 'completed', audio.error);
    const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', audio.file]).toString().trim();
    assert.equal(probe, 'mp3');
    for (const j of [video, audio]) assert.equal(fs.existsSync(path.join(os.tmpdir(), 'myhrome-' + j.id + '.cookies')), false, 'cookie file removed');
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('page without video ends with a clear message instead of a crash', { skip: !which('yt-dlp') }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'myhrome-grab-'));
  const server = http.createServer((_q, res) => res.end('<html><body>Tekst bez filmu</body></html>'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const page = 'http://127.0.0.1:' + server.address().port + '/';
  const grabber = createGrabber({
    app: { getPath: () => dir },
    session: { fetch, getUserAgent: () => 'x', cookies: { get: async () => [] } },
    dialog: { showSaveDialog: async () => ({ canceled: false, filePath: path.join(dir, 'a.mp4') }) },
    window: () => null,
    downloads: new Map(),
    changed: () => {},
    ffmpegPath,
  });
  try {
    const job = await grabber.add({ page, referer: page, audio: false, title: 'a' });
    for (let i = 0; i < 300 && !['completed', 'interrupted'].includes(job.status); i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(job.status, 'interrupted');
    assert.match(job.error, /Nie znaleziono wideo|Nagraj/);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fallback classification is independent of translated UI and refuses protected sources',()=>{const {mayFallback}=require('../src/grab.cjs');assert.equal(mayFallback('ERROR: Unsupported URL'),true);assert.equal(mayFallback('ERROR: No video formats found'),true);assert.equal(mayFallback('DRM protected: No video formats found'),false);assert.equal(mayFallback('login required: Unable to extract'),false);});
