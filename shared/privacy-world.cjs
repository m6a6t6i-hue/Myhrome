'use strict';
// Windows (Chromium) privacy layer, run in the page's main world before any page script, in every frame.
// Gecko on Android has its own fingerprinting protection and cookie isolation, so this is desktop only.
//  - Global Privacy Control signal
//  - fingerprinting: common hardware values, a per-site per-session noise on canvas and audio read-back, a generic
//    WebGL GPU name. The noise is stable within a site (pages keep working) and differs between sites and launches,
//    so the same fingerprint cannot follow you from one site to another.
//  - a frame from another site than the page cannot read or write cookies through document.cookie
function privacy(o) {
  const def = (obj, key, get, set) => {
    try {
      Object.defineProperty(obj, key, { get, set, configurable: true, enumerable: true });
    } catch {}
  };
  // keeps a patched function looking native to toString checks
  const wrap = (obj, key, apply) => {
    try {
      const orig = obj[key];
      if (typeof orig !== 'function') return;
      obj[key] = new Proxy(orig, { apply: (target, self, args) => apply(target, self, args) });
    } catch {}
  };
  const N = Navigator.prototype;
  if (!('globalPrivacyControl' in navigator)) def(N, 'globalPrivacyControl', () => true);

  const cores = navigator.hardwareConcurrency || 4;
  def(N, 'hardwareConcurrency', () => (cores >= 8 ? 8 : 4));
  if ('deviceMemory' in navigator) def(N, 'deviceMemory', () => 8);

  const seed = o.seed >>> 0;
  // canvas: flip the lowest bit of a sparse, seed-chosen set of pixels
  const noise = (data) => {
    for (let i = 0, p = 0; i < data.length; i += 4, p++) if ((Math.imul(p ^ seed, 2654435761) >>> 0) % 53 === 0) data[i] ^= 1;
  };
  const C2D = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  const getImageData = C2D && C2D.getImageData;
  if (C2D)
    wrap(C2D, 'getImageData', (target, self, args) => {
      const r = Reflect.apply(target, self, args);
      try {
        noise(r.data);
      } catch {}
      return r;
    });
  const noisyCopy = (canvas) => {
    const w = canvas.width,
      h = canvas.height;
    if (!w || !h || w * h > 16e6) return null;
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    const ctx = copy.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    const img = Reflect.apply(getImageData, ctx, [0, 0, w, h]);
    noise(img.data);
    ctx.putImageData(img, 0, 0);
    return copy;
  };
  const HC = HTMLCanvasElement.prototype;
  for (const key of ['toDataURL', 'toBlob'])
    wrap(HC, key, (target, self, args) => {
      let c = null;
      try {
        c = noisyCopy(self);
      } catch {}
      return Reflect.apply(target, c || self, args);
    });

  // WebGL: a common GPU name instead of the exact model
  const GL_VENDOR = 37445,
    GL_RENDERER = 37446;
  for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext])
    if (G)
      wrap(G.prototype, 'getParameter', (target, self, args) => {
        if (args[0] === GL_VENDOR) return 'Google Inc. (Intel)';
        if (args[0] === GL_RENDERER) return 'ANGLE (Intel, Intel(R) UHD Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)';
        return Reflect.apply(target, self, args);
      });

  // audio: an inaudible, seed-based offset on read-back
  const touched = new WeakSet();
  const shake = (arr) => {
    if (!arr || touched.has(arr)) return arr;
    touched.add(arr);
    for (let i = seed % 97; i < arr.length; i += 97) arr[i] += ((seed >>> (i % 24)) & 1 ? 1 : -1) * 1e-7;
    return arr;
  };
  if (window.AudioBuffer) wrap(AudioBuffer.prototype, 'getChannelData', (target, self, args) => shake(Reflect.apply(target, self, args)));
  if (window.AnalyserNode)
    wrap(AnalyserNode.prototype, 'getFloatFrequencyData', (target, self, args) => {
      const r = Reflect.apply(target, self, args);
      const a = args[0];
      if (a && a.length) for (let i = seed % 31; i < a.length; i += 31) a[i] += 1e-4;
      return r;
    });

  // third-party frames: no cookies through script either (the network side strips them from requests)
  if (o.thirdParty) def(Document.prototype, 'cookie', () => '', () => {});
}
const privacySource = (options) => '(' + privacy.toString() + ')(' + JSON.stringify(options) + ');';
module.exports = { privacy, privacySource };
