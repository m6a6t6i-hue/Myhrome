// Android shield: compiles freshly downloaded filter lists off the background thread, so pages keep loading.
// in: { texts: {ads: [...], annoyances: [...]}, resources }  out: { ok, bins: {ads, annoyances} } | { ok: false, error }
import { FiltersEngine } from '@ghostery/adblocker';
import { compile } from './lists.cjs';

self.onmessage = (e) => {
  try {
    const { texts, resources } = e.data;
    const bins = {};
    for (const k of ['ads', 'annoyances']) bins[k] = compile(FiltersEngine, texts[k], resources);
    self.postMessage({ ok: true, bins }, [bins.ads.buffer, bins.annoyances.buffer]);
  } catch (err) {
    self.postMessage({ ok: false, error: String(err && err.message ? err.message : err) });
  }
};
