'use strict';
// Refreshes the bundled filter lists. Needs network access; run before prepare-assets.cjs when preparing a release.
const fs = require('node:fs'), path = require('node:path');
const { fetchAll } = require('../shared/lists.cjs');
const out = path.resolve(__dirname, '../desktop/assets/lists');
(async () => {
  const data = await fetchAll(fetch, (name) => process.stdout.write(name + ' '));
  fs.rmSync(out, { recursive: true, force: true });
  for (const [engine, lists] of Object.entries(data.engines)) {
    fs.mkdirSync(path.join(out, engine), { recursive: true });
    for (const l of lists) fs.writeFileSync(path.join(out, engine, l.file), l.text);
  }
  fs.writeFileSync(path.join(out, 'resources.json'), data.resources);
  fs.writeFileSync(path.join(out, 'fetched.json'), JSON.stringify({ date: new Date().toISOString() }));
  console.log('\nZapisano listy w', out);
})().catch((e) => { console.error(e); process.exitCode = 1; });
