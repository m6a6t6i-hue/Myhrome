'use strict';
// Compiles the bundled filter engines and builds every generated script for Windows and Android.
// Run after `npm ci` in desktop/. Refresh lists first with tools/update-filters.cjs when preparing a release.
const fs = require('node:fs'),
  path = require('node:path');
const base = path.resolve(__dirname, '..'),
  desktop = path.join(base, 'desktop');
const req = (m) => require(path.join(desktop, 'node_modules', m));
const { FiltersEngine } = req('@ghostery/adblocker');
const esbuild = req('esbuild');
const { spec, compile } = require('../shared/lists.cjs');

const assets = path.join(desktop, 'assets'),
  lists = path.join(assets, 'lists');
const shield = path.join(base, 'android/app/src/main/assets/shield'),
  bridge = path.join(base, 'android/app/src/main/assets/media-bridge');
fs.mkdirSync(shield, { recursive: true });

const resources = fs.readFileSync(path.join(lists, 'resources.json'), 'utf8');
let built = new Date().toISOString();
try {
  built = JSON.parse(fs.readFileSync(path.join(lists, 'fetched.json'), 'utf8')).date;
} catch {}
const report = { built, engines: {} };
for (const engine of Object.keys(spec.engines)) {
  const start = Date.now();
  const texts = spec.engines[engine].map((l) => fs.readFileSync(path.join(lists, engine, l.file), 'utf8'));
  const binary = compile(FiltersEngine, texts, resources);
  const name = 'engine-' + engine + '.bin';
  fs.writeFileSync(path.join(assets, name), binary);
  fs.writeFileSync(path.join(shield, name), binary);
  report.engines[engine] = { lists: spec.engines[engine].map((l) => l.file), bytes: binary.length, ms: Date.now() - start };
}
fs.writeFileSync(path.join(assets, 'engine.json'), JSON.stringify({ version: spec.version, built }));
fs.writeFileSync(path.join(shield, 'engine.json'), JSON.stringify({ version: spec.version, built }));
fs.copyFileSync(path.join(desktop, 'node_modules/@duckduckgo/autoconsent/rules/compact-rules.json'), path.join(shield, 'consent-rules.json'));
for (const old of [path.join(assets, 'filters-v3.bin'), path.join(shield, 'filters.bin')]) fs.rmSync(old, { force: true });

const nodePaths = [path.join(desktop, 'node_modules')];
const browserBuild = (entry, outfile) =>
  esbuild.buildSync({ entryPoints: [path.join(base, 'shared', entry)], outfile, bundle: true, platform: 'browser', target: 'firefox115', minify: true, nodePaths, legalComments: 'eof' });
browserBuild('shield-background.js', path.join(shield, 'background.js'));
browserBuild('shield-content.js', path.join(shield, 'content.js'));
browserBuild('lists-worker.js', path.join(shield, 'lists-worker.js'));
browserBuild('android-media.js', path.join(bridge, 'media.js'));
esbuild.buildSync({
  entryPoints: [path.join(base, 'shared/guest-preload.cjs')],
  outfile: path.join(desktop, 'src/guest-preload.cjs'),
  bundle: true,
  platform: 'node',
  external: ['electron'],
  target: 'node22',
  minify: true,
  nodePaths,
  legalComments: 'eof',
});
esbuild.buildSync({
  entryPoints: [path.join(base, 'shared/main-entry.cjs')],
  outfile: path.join(desktop, 'src/shared.cjs'),
  bundle: true,
  platform: 'node',
  external: ['@ghostery/*', 'tldts-experimental', '@duckduckgo/*', 'electron'],
  target: 'node22',
  nodePaths,
});
// notepad tab page: Windows serves it as myhrome://note/, Android as an extension page of the media add-on
for (const dir of [path.join(desktop, 'src/note'), path.join(bridge, 'note')]) {
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['note.html', 'note.css', 'note.js']) fs.copyFileSync(path.join(base, 'shared/note', f), path.join(dir, f));
}
// interface language: English dictionary for Android (Java) and the Windows main process and window
const i18n = path.join(base, 'android/app/src/main/assets/i18n');
fs.mkdirSync(i18n, { recursive: true });
fs.copyFileSync(path.join(base, 'shared/i18n-en.json'), path.join(i18n, 'en.json'));
esbuild.buildSync({ entryPoints: [path.join(base, 'shared/i18n.cjs')], outfile: path.join(desktop, 'src/i18n.cjs'), bundle: true, platform: 'node', target: 'node22', minify: true });
esbuild.buildSync({
  stdin: { contents: "const m = require('./i18n.cjs'); window.tr = m.tr; window.translateDom = m.translateDom;", resolveDir: path.join(base, 'shared') },
  outfile: path.join(desktop, 'src/i18n.js'),
  bundle: true,
  platform: 'browser',
  target: 'chrome120',
  minify: true,
});
esbuild.buildSync({ entryPoints: [path.join(base, 'shared/tab-record.cjs')], outfile: path.join(desktop, 'src/tab-record.js'), bundle: true, platform: 'browser', target: 'chrome120', minify: true });
console.log(JSON.stringify(report, null, 1));
