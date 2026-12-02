// TP.Art — menü/ekran görsellerini (assets/art/<ad>.jpg) oyuncunun takım renklerine boyar.
//
// PUBLIC API (TP.Art)
//   url(name, c1, c2) : Promise<string|null>
//       assets/art/<name>.jpg'yi yükler; macenta (#FF00FF, hue≈300) pikselleri c1'e, camgöbeği (#00FFFF,
//       hue≈180) pikselleri c2'ye boyar (beyaz bileşen + kroma × hedef renk → gölge/ışık korunur) ve
//       blob URL döner. Görsel yoksa/yüklenemezse null döner (reject etmez). Boyama yapılamazsa
//       (ör. file:// ile çapraz köken) boyanmamış dosya yolunu döner.
//   recolor(imageData, c1, c2) : ImageData'yı yerinde boyar (başka kanvaslar için)
//   base : görsel klasörü (varsayılan 'assets/art/')
//   clear() : önbelleği boşaltır, blob URL'leri bırakır
// Önbellek: (name|c1|c2) anahtarlı küçük LRU (16); düşen kayıtların blob URL'leri revoke edilir.
// Aynı anahtar için eşzamanlı çağrılar tek iş paylaşır.
(function () {
  const TP = (window.TP = window.TP || {});
  const MAX = 16;
  const cache = new Map();   // key -> Promise<string|null>
  const blobs = new Map();   // key -> blob URL (revoke için)

  function rgbOf(hex) {
    const n = parseInt(String(hex || '#888888').replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0;
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  // careerui.js recolorPixels ile aynı model: hue penceresi ±46°, kenarda yumuşak geçiş
  function recolorPixels(d, P, Q) {
    const p0 = P[0] / 255, p1 = P[1] / 255, p2 = P[2] / 255, q0 = Q[0] / 255, q1 = Q[1] / 255, q2 = Q[2] / 255;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b); if (mx < 10) continue;
      const mn = r < g ? (r < b ? r : b) : (g < b ? g : b); const c = mx - mn; if (c < 8) continue;
      const sat = c / mx; if (sat < 0.2) continue;
      let h; if (mx === r) h = (g - b) / c; else if (mx === g) h = (b - r) / c + 2; else h = (r - g) / c + 4;
      h *= 60; if (h < 0) h += 360;
      let dh = h - 300; if (dh < 0) dh = -dh; let t0, t1, t2;
      if (dh <= 46) { t0 = p0; t1 = p1; t2 = p2; } else { dh = h - 180; if (dh < 0) dh = -dh; if (dh > 46) continue; t0 = q0; t1 = q1; t2 = q2; }
      const wh = dh <= 24 ? 1 : 1 - (dh - 24) / 22;
      const ws = sat >= 0.45 ? 1 : (sat - 0.2) / 0.25;
      const w = wh * ws; if (w <= 0) continue;
      const nr = mn + c * t0, ng = mn + c * t1, nb = mn + c * t2;
      d[i] = r + (nr - r) * w; d[i + 1] = g + (ng - g) * w; d[i + 2] = b + (nb - b) * w;
    }
  }

  function loadImg(src) {
    return new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
  }

  function drop(key) {
    cache.delete(key);
    const u = blobs.get(key);
    if (u) { blobs.delete(key); try { URL.revokeObjectURL(u); } catch (e) { /* yok say */ } }
  }

  async function build(key, name, c1, c2) {
    const src = Art.base + name + '.jpg';
    const im = await loadImg(src);
    if (!im || !im.naturalWidth) return null;
    const W = im.naturalWidth, H = im.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    if (!g) return src;
    g.drawImage(im, 0, 0);
    try {
      const id = g.getImageData(0, 0, W, H);
      recolorPixels(id.data, rgbOf(c1), rgbOf(c2));
      g.putImageData(id, 0, 0);
    } catch (e) { return src; } // çapraz köken: boyamadan kullan
    const blob = await new Promise((res) => { try { cv.toBlob(res, 'image/jpeg', 0.9); } catch (e) { res(null); } });
    if (blob) {
      const u = URL.createObjectURL(blob);
      if (cache.has(key)) blobs.set(key, u); else setTimeout(() => URL.revokeObjectURL(u), 60000); // bu arada LRU'dan düştüyse
      return u;
    }
    try { return cv.toDataURL('image/jpeg', 0.9); } catch (e) { return src; }
  }

  function url(name, c1, c2) {
    if (!name) return Promise.resolve(null);
    const key = name + '|' + String(c1 || '').toLowerCase() + '|' + String(c2 || '').toLowerCase();
    let p = cache.get(key);
    if (p) { cache.delete(key); cache.set(key, p); return p; } // LRU: en sona taşı
    p = build(key, name, c1, c2).catch(() => null).then((u) => { if (u == null) cache.delete(key); return u; });
    cache.set(key, p);
    while (cache.size > MAX) drop(cache.keys().next().value);
    return p;
  }

  function recolor(imageData, c1, c2) { recolorPixels(imageData.data, rgbOf(c1), rgbOf(c2)); return imageData; }
  function clear() { [...cache.keys()].forEach(drop); }

  const Art = (TP.Art = { url, recolor, clear, base: 'assets/art/' });
})();
