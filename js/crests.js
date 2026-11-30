// TOPARLAK — KULÜP ARMALARI (prosedürel, kulüp id'siyle tohumlanmış; her kulübün armasi hep aynıdır)
//
// PUBLIC API (TP.Crest)
//   draw(ctx, x, y, size, club, lod?) : (x, y) MERKEZLİ, size×size kutuya arma çizer. club = { id, name, short, c1, c2, pattern, prestige }
//                                   lod (varsayılan size) = ayrıntı boyutu: < 28 sade (yazısız, kalın hat), < 44 yazısız, ≥ 44 tam arma.
//   canvas(club, px, lod?)        : px×px önbellekli kanvas (drawImage için)
//   dataURL(club, px, lod?)       : önbellekli PNG dataURL
//   spec(club)                    : tohumdan çıkan tasarım { shape, symbol, field, text, year, stars, trim } (hata ayıklama)
//   SHAPES, SYMBOLS               : seçenek adları
// DOM gerektirmez (draw); canvas()/dataURL() için document gerekir.
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};

  const SHAPES = ['shield', 'round', 'roundel', 'diamond', 'hexagon', 'banner', 'double', 'castle', 'french', 'crown'];
  const SYMBOLS = ['star', 'crescent', 'eagle', 'lion', 'wolf', 'ball', 'anchor', 'tower', 'wave', 'mountain', 'tree', 'bolt', 'crown', 'ship', 'horse'];
  const INK = '#0d1418';
  const GOLD = ['#fff1b0', '#e7bd4a', '#a8761b', '#f3d36b'];
  const SILVER = ['#ffffff', '#cfd6dc', '#86929c', '#e8edf0'];

  // ---------------------------------------------------------------- yardımcılar
  function hashStr(s) { s = String(s == null ? '' : s); let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function rgb(hex) { let h = String(hex || '#888888').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h.slice(0, 6), 16); return isNaN(n) ? [136, 136, 136] : [n >> 16, (n >> 8) & 255, n & 255]; }
  function lum(hex) { const [r, g, b] = rgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function shade(hex, k) { const c = rgb(hex); const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`; }
  const onColor = (bg) => lum(bg) > 0.42 ? INK : '#ffffff';
  function upper(s) { try { return String(s || '').toLocaleUpperCase('tr'); } catch (e) { return String(s || '').toUpperCase(); } }
  function font(g, px, w) { g.font = `${w || 900} ${Math.max(1, px).toFixed(1)}px Rubik, system-ui, sans-serif`; }
  // birim uzayında yazı: K = birim başına ekran pikseli (draw sırasında ayarlanır)
  let K = 1;
  function uFont(g, px, w) { font(g, px * K, w); }
  function uMeasure(g, t) { return g.measureText(t).width / K; }
  function uText(g, text, x, y, px, w, fill, stroke, lw) {
    g.save(); g.translate(x, y); g.scale(1 / K, 1 / K); uFont(g, px, w); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (stroke) { g.lineJoin = 'round'; g.lineWidth = lw * K; g.strokeStyle = stroke; g.strokeText(text, 0, 0); }
    g.fillStyle = fill; g.fillText(text, 0, 0); g.restore();
  }

  // ---------------------------------------------------------------- tasarım (tohumdan)
  const SPEC = new Map();
  function spec(club) {
    const id = String(club && (club.id != null ? club.id : club.name) || '?');
    const key = id + '|' + (club && club.c1) + '|' + (club && club.c2) + '|' + (club && club.prestige);
    if (SPEC.has(key)) return SPEC.get(key);
    const R = rng(hashStr('crest:' + id));
    const pr = Math.max(1, Math.min(5, (club && club.prestige) | 0 || 1));
    let c1 = (club && club.c1) || '#777777', c2 = (club && club.c2) || '#ffffff';
    // çok yakın renkler: ikinciyi beyaz/siyaha çek
    if (contrast(c1, c2) < 1.6) c2 = lum(c1) > 0.4 ? '#14181c' : '#ffffff';
    const shape = SHAPES[Math.floor(R() * SHAPES.length)];
    const symbol = SYMBOLS[Math.floor(R() * SYMBOLS.length)];
    const pat = (club && club.pattern) || 'duz';
    const FIELD = { dikey: 'vstripes', yatay: 'hoops', yarim: 'halves', capraz: 'diag', halka: 'band', dama: 'quarters', sevron: 'chevron', duz: 'plain' };
    let field = FIELD[pat] || 'plain';
    if (field === 'plain') field = ['plain', 'plain', 'border', 'chevron', 'diagstripes', 'halves'][Math.floor(R() * 6)];
    const ring = shape === 'roundel' || shape === 'double';
    let text = ring ? 'ring' : ['chief', 'ribbon', 'ribbon', 'base'][Math.floor(R() * 4)];
    if (text === 'chief' && (shape === 'diamond' || shape === 'hexagon')) text = 'ribbon';
    const year = R() < 0.72 ? 1890 + Math.floor(R() * 101) : 0;
    const stars = pr >= 5 ? 2 + Math.floor(R() * 4) : pr >= 4 ? (R() < 0.6 ? 1 : 0) : 0;
    const trim = pr >= 5 ? 'gold' : pr >= 4 ? (R() < 0.5 ? 'gold' : 'silver') : (R() < 0.5 ? 'c2' : 'white');
    const busy = field !== 'plain' && field !== 'border';
    const medal = busy ? (R() < 0.55 ? 'disc' : 'none') : 'none';
    const symCol = R() < 0.5 ? 'c2' : 'light';
    const out = { id, c1, c2, shape, symbol, field, text, year, stars, trim, medal, symCol, prestige: pr, rot: R() };
    SPEC.set(key, out); return out;
  }

  // ---------------------------------------------------------------- dış şekiller (birim kutu: -1..1, y aşağı)
  function shapePath(g, shape) {
    g.beginPath();
    switch (shape) {
      case 'shield':
        g.moveTo(-0.78, -0.86); g.lineTo(0.78, -0.86); g.lineTo(0.78, -0.05);
        g.bezierCurveTo(0.76, 0.5, 0.36, 0.78, 0, 0.94); g.bezierCurveTo(-0.36, 0.78, -0.76, 0.5, -0.78, -0.05); g.closePath(); break;
      case 'round':
        g.moveTo(-0.76, -0.86); g.lineTo(0.76, -0.86); g.lineTo(0.76, 0.18); g.arc(0, 0.18, 0.76, 0, Math.PI, false); g.closePath(); break;
      case 'roundel': case 'double':
        g.arc(0, 0, 0.94, 0, Math.PI * 2); break;
      case 'diamond': {
        const r = 0.12; const P = [[0, -0.96], [0.9, 0], [0, 0.96], [-0.9, 0]];
        g.moveTo((P[0][0] + P[3][0]) / 2, (P[0][1] + P[3][1]) / 2);
        for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; g.arcTo(a[0], a[1], b[0], b[1], r); }
        g.closePath(); break;
      }
      case 'hexagon':
        for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3; const x = Math.cos(a) * 0.95, y = Math.sin(a) * 0.95; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); break;
      case 'banner':
        g.moveTo(-0.66, -0.84); g.lineTo(0.66, -0.84); g.lineTo(0.66, 0.42); g.lineTo(0, 0.95); g.lineTo(-0.66, 0.42); g.closePath(); break;
      case 'castle': {
        g.moveTo(-0.78, -0.88);
        const n = 5, w = 1.56 / n;
        for (let i = 0; i < n; i++) { const x0 = -0.78 + i * w; if (i % 2 === 0) { g.lineTo(x0 + w, -0.88); } else { g.lineTo(x0, -0.7); g.lineTo(x0 + w, -0.7); g.lineTo(x0 + w, -0.88); } }
        g.lineTo(0.78, -0.05); g.bezierCurveTo(0.76, 0.5, 0.36, 0.78, 0, 0.94); g.bezierCurveTo(-0.36, 0.78, -0.76, 0.5, -0.78, -0.05); g.closePath(); break;
      }
      case 'french':
        g.moveTo(-0.8, -0.86); g.quadraticCurveTo(-0.4, -0.7, 0, -0.9); g.quadraticCurveTo(0.4, -0.7, 0.8, -0.86);
        g.lineTo(0.76, 0.2); g.quadraticCurveTo(0.7, 0.62, 0.3, 0.74); g.quadraticCurveTo(0.08, 0.8, 0, 0.94); g.quadraticCurveTo(-0.08, 0.8, -0.3, 0.74); g.quadraticCurveTo(-0.7, 0.62, -0.76, 0.2); g.closePath(); break;
      case 'crown': // kalkan + üstte taç (taç ayrıca çizilir)
        g.moveTo(-0.74, -0.62); g.lineTo(0.74, -0.62); g.lineTo(0.74, 0.05);
        g.bezierCurveTo(0.72, 0.55, 0.34, 0.8, 0, 0.95); g.bezierCurveTo(-0.34, 0.8, -0.72, 0.55, -0.74, 0.05); g.closePath(); break;
      default: g.arc(0, 0, 0.94, 0, Math.PI * 2);
    }
  }
  // şeklin "alanı": sembolün oturacağı merkez ve ölçek
  function fieldBox(shape) {
    switch (shape) {
      case 'roundel': return { cx: 0, cy: 0, s: 0.42 };
      case 'double': return { cx: 0, cy: 0, s: 0.46 };
      case 'diamond': return { cx: 0, cy: 0.02, s: 0.48 };
      case 'hexagon': return { cx: 0, cy: 0.02, s: 0.56 };
      case 'banner': return { cx: 0, cy: -0.02, s: 0.5 };
      case 'crown': return { cx: 0, cy: 0.12, s: 0.5 };
      case 'castle': return { cx: 0, cy: 0.06, s: 0.54 };
      default: return { cx: 0, cy: 0.02, s: 0.56 };
    }
  }

  // ---------------------------------------------------------------- semboller (birim: -1..1) — yol kurar, dolgu kuralı döner
  function poly(g, pts, sx, sy) { sx = sx || 1; sy = sy || 1; g.moveTo(pts[0] * sx, pts[1] * sy); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i] * sx, pts[i + 1] * sy); g.closePath(); }
  function starPath(g, x, y, R, r, n, rot) { n = n || 5; rot = rot == null ? -Math.PI / 2 : rot; for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? r : R; const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); }
  function crescentPath(g, x, y, R, r, d) {
    const ix = (R * R - r * r + d * d) / (2 * d), iy = Math.sqrt(Math.max(0, R * R - ix * ix));
    const a = Math.atan2(iy, ix), b = Math.atan2(iy, ix - d);
    g.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    g.arc(x, y, R, a, -a + Math.PI * 2, false);
    g.arc(x + d, y, r, -b, b - Math.PI * 2, true); g.closePath();
  }
  const SYM = {
    star(g) { starPath(g, 0, 0.04, 1, 0.42); return 'nonzero'; },
    crescent(g) { crescentPath(g, -0.18, 0, 0.86, 0.68, 0.3); starPath(g, 0.52, 0, 0.34, 0.14, 5, Math.PI); return 'nonzero'; },
    eagle(g) {
      // açık kanatlı kartal (simetrik)
      poly(g, [0, -0.78, 0.13, -0.66, 0.16, -0.46, 0.3, -0.42, 0.52, -0.62, 0.72, -0.84, 0.98, -0.88, 0.9, -0.64, 1, -0.6, 0.88, -0.36, 0.98, -0.3, 0.82, -0.08, 0.9, -0.02, 0.66, 0.12, 0.38, 0.1, 0.22, 0.3,
        0.36, 0.56, 0.2, 0.52, 0.24, 0.8, 0.08, 0.66, 0, 0.88, -0.08, 0.66, -0.24, 0.8, -0.2, 0.52, -0.36, 0.56, -0.22, 0.3, -0.38, 0.1, -0.66, 0.12, -0.9, -0.02, -0.82, -0.08, -0.98, -0.3, -0.88, -0.36,
        -1, -0.6, -0.9, -0.64, -0.98, -0.88, -0.72, -0.84, -0.52, -0.62, -0.3, -0.42, -0.16, -0.46, -0.13, -0.66]);
      return 'nonzero';
    },
    lion(g) {
      // yele (çok uçlu yıldız) + yüz ayrıntıları detail()'de
      starPath(g, 0, 0, 0.98, 0.78, 14, -Math.PI / 2 + Math.PI / 14);
      return 'nonzero';
    },
    wolf(g) {
      poly(g, [-0.62, -0.9, -0.34, -0.48, 0.02, -0.5, 0.3, -0.92, 0.42, -0.42, 0.62, -0.16, 0.98, 0.06, 0.96, 0.26, 0.62, 0.34, 0.4, 0.42, 0.42, 0.62, 0.18, 0.92, -0.2, 0.96, -0.56, 0.78, -0.62, 0.56, -0.82, 0.6, -0.72, 0.34, -0.88, 0.3, -0.7, 0.06, -0.78, -0.1, -0.6, -0.36]);
      return 'nonzero';
    },
    ball(g) { g.moveTo(0.92, 0); g.arc(0, 0, 0.92, 0, Math.PI * 2); return 'nonzero'; },
    anchor(g) {
      // halka (evenodd ile delik) + gövde + kol + alt kavis + uçlar
      g.moveTo(0.24, -0.72); g.arc(0, -0.72, 0.24, 0, Math.PI * 2); g.moveTo(0.11, -0.72); g.arc(0, -0.72, 0.11, 0, Math.PI * 2, true);
      g.rect(-0.09, -0.5, 0.18, 1.2); g.rect(-0.46, -0.4, 0.92, 0.15);
      g.moveTo(-0.86, 0.22); g.lineTo(-0.66, 0.06); g.quadraticCurveTo(-0.5, 0.66, 0, 0.68); g.quadraticCurveTo(0.5, 0.66, 0.66, 0.06); g.lineTo(0.86, 0.22); g.lineTo(0.72, 0.28);
      g.quadraticCurveTo(0.6, 0.92, 0, 0.92); g.quadraticCurveTo(-0.6, 0.92, -0.72, 0.28); g.closePath();
      return 'nonzero';
    },
    tower(g) {
      poly(g, [-0.62, 0.94, -0.62, -0.2, -0.74, -0.32, -0.74, -0.82, -0.48, -0.82, -0.48, -0.62, -0.25, -0.62, -0.25, -0.82, 0.25, -0.82, 0.25, -0.62, 0.48, -0.62, 0.48, -0.82, 0.74, -0.82, 0.74, -0.32, 0.62, -0.2, 0.62, 0.94]);
      return 'nonzero';
    },
    wave(g) {
      for (let k = 0; k < 3; k++) {
        const y0 = -0.62 + k * 0.52, th = 0.26, N = 24;
        for (let i = 0; i <= N; i++) { const x = -0.95 + 1.9 * i / N, y = y0 + Math.sin(i / N * Math.PI * 2.4 + 0.4) * 0.14; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        for (let i = N; i >= 0; i--) { const x = -0.95 + 1.9 * i / N, y = y0 + th + Math.sin(i / N * Math.PI * 2.4 + 0.4) * 0.14; g.lineTo(x, y); }
        g.closePath();
      }
      return 'nonzero';
    },
    mountain(g) { poly(g, [-0.98, 0.72, -0.36, -0.5, -0.12, -0.08, 0.22, -0.82, 0.98, 0.72]); return 'nonzero'; },
    tree(g) {
      g.rect(-0.12, 0.2, 0.24, 0.72);
      for (const [x, y, r] of [[0, -0.42, 0.46], [-0.42, -0.1, 0.38], [0.42, -0.1, 0.38], [-0.2, 0.16, 0.34], [0.2, 0.16, 0.34], [0, -0.06, 0.4]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); }
      return 'nonzero';
    },
    bolt(g) { poly(g, [0.18, -0.98, -0.6, 0.12, -0.08, 0.12, -0.3, 0.98, 0.62, -0.18, 0.1, -0.18, 0.4, -0.98]); return 'nonzero'; },
    crown(g) {
      poly(g, [-0.86, 0.5, -0.94, -0.42, -0.46, 0.0, 0, -0.66, 0.46, 0.0, 0.94, -0.42, 0.86, 0.5]);
      g.rect(-0.86, 0.56, 1.72, 0.26);
      for (const [x, y] of [[-0.94, -0.52], [0, -0.78], [0.94, -0.52]]) { g.moveTo(x + 0.13, y); g.arc(x, y, 0.13, 0, Math.PI * 2); }
      return 'nonzero';
    },
    ship(g) {
      poly(g, [-0.96, 0.4, 0.96, 0.4, 0.66, 0.84, -0.7, 0.84]); // gövde
      g.rect(-0.05, -0.96, 0.1, 1.36); // direk
      poly(g, [0.1, -0.86, 0.1, 0.28, 0.78, 0.28]); // ana yelken
      poly(g, [-0.1, -0.62, -0.1, 0.28, -0.66, 0.28]); // ön yelken
      poly(g, [0.05, -0.96, 0.4, -0.86, 0.05, -0.78]); // flama
      return 'nonzero';
    },
    horse(g) {
      // at başı profili
      poly(g, [-0.3, -0.96, -0.12, -0.7, 0.18, -0.74, 0.5, -0.5, 0.86, 0.12, 0.84, 0.36, 0.62, 0.42, 0.34, 0.22, 0.14, 0.2, 0.02, 0.5, 0.12, 0.96, -0.62, 0.96, -0.7, 0.4, -0.6, -0.2, -0.42, -0.62]);
      return 'nonzero';
    },
  };
  // sembolün mürekkep rengiyle çizilen iç ayrıntıları
  function symDetail(g, sym, ink, fill, s) {
    g.fillStyle = ink; g.strokeStyle = ink;
    switch (sym) {
      case 'lion': {
        g.fillStyle = fill; g.beginPath(); g.ellipse(0, 0.06, 0.6, 0.66, 0, 0, Math.PI * 2); g.fill();
        g.lineWidth = 0.08; g.stroke();
        g.fillStyle = ink; g.beginPath(); g.ellipse(-0.24, -0.1, 0.08, 0.1, 0, 0, Math.PI * 2); g.ellipse(0.24, -0.1, 0.08, 0.1, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); poly(g, [-0.16, 0.18, 0.16, 0.18, 0, 0.34]); g.fill();
        g.lineWidth = 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0.34); g.lineTo(0, 0.44); g.moveTo(-0.2, 0.46); g.quadraticCurveTo(0, 0.6, 0.2, 0.46); g.stroke();
        break;
      }
      case 'wolf': g.beginPath(); poly(g, [0.12, -0.2, 0.36, -0.14, 0.18, -0.06]); g.fill(); g.beginPath(); g.arc(0.9, 0.12, 0.08, 0, Math.PI * 2); g.fill(); g.lineWidth = 0.06; g.beginPath(); g.moveTo(0.62, 0.34); g.lineTo(0.3, 0.36); g.stroke(); break;
      case 'horse': g.beginPath(); g.arc(0.3, -0.3, 0.08, 0, Math.PI * 2); g.fill(); g.lineWidth = 0.07; g.beginPath(); g.moveTo(-0.5, -0.5); g.lineTo(-0.2, -0.2); g.moveTo(-0.58, -0.2); g.lineTo(-0.3, 0.1); g.moveTo(-0.62, 0.12); g.lineTo(-0.38, 0.4); g.stroke(); g.beginPath(); g.arc(0.74, 0.22, 0.05, 0, Math.PI * 2); g.fill(); break;
      case 'eagle': g.beginPath(); g.arc(0.04, -0.6, 0.045, 0, Math.PI * 2); g.fill(); g.lineWidth = 0.05; g.beginPath(); for (const sx of [-1, 1]) { g.moveTo(sx * 0.34, -0.3); g.lineTo(sx * 0.66, -0.1); g.moveTo(sx * 0.3, -0.16); g.lineTo(sx * 0.5, 0.02); } g.stroke(); break;
      case 'ball': {
        g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; i ? g.lineTo(Math.cos(a) * 0.34, Math.sin(a) * 0.34) : g.moveTo(Math.cos(a) * 0.34, Math.sin(a) * 0.34); } g.closePath(); g.fill();
        g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; const x = Math.cos(a) * 0.34, y = Math.sin(a) * 0.34; g.moveTo(x, y); g.lineTo(Math.cos(a) * 0.92, Math.sin(a) * 0.92); } g.lineWidth = 0.08; g.stroke();
        for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + Math.PI / 5 + i * Math.PI * 2 / 5; g.beginPath(); g.arc(Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0.26, 0, Math.PI * 2); g.fill(); }
        break;
      }
      case 'tower': g.beginPath(); g.moveTo(-0.2, 0.94); g.lineTo(-0.2, 0.5); g.arc(0, 0.5, 0.2, Math.PI, 0); g.lineTo(0.2, 0.94); g.closePath(); g.fill(); g.fillRect(-0.36, -0.2, 0.12, 0.26); g.fillRect(0.24, -0.2, 0.12, 0.26); break;
      case 'mountain': g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); poly(g, [0.22, -0.82, 0.4, -0.42, 0.28, -0.5, 0.18, -0.38, 0.08, -0.5, 0.0, -0.4]); g.fill(); break;
      case 'ship': g.fillRect(-0.7, 0.54, 1.36, 0.06); break;
      case 'crown': g.beginPath(); for (const x of [-0.5, 0, 0.5]) { g.moveTo(x + 0.08, 0.69); g.arc(x, 0.69, 0.08, 0, Math.PI * 2); } g.fill(); break;
    }
  }
  function drawSymbol(g, sym, x, y, s, fill, ink, outline) {
    const f = SYM[sym] || SYM.star;
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); const rule = f(g);
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (outline > 0) { g.lineWidth = outline / s; g.strokeStyle = ink; g.stroke(); }
    g.fillStyle = fill; g.fill(rule);
    symDetail(g, sym, ink, fill, s);
    g.restore();
  }

  // ---------------------------------------------------------------- alan desenleri (kırpılmış şekil içinde)
  function drawField(g, sp, small) {
    const a = sp.c1, b = sp.c2;
    g.fillStyle = a; g.fillRect(-1.2, -1.2, 2.4, 2.4);
    g.fillStyle = b;
    switch (sp.field) {
      case 'vstripes': { const n = small ? 5 : 7, w = 2 / n; for (let i = 1; i < n; i += 2) g.fillRect(-1 + i * w, -1.2, w, 2.4); break; }
      case 'hoops': { const n = small ? 5 : 7, w = 2 / n; for (let i = 1; i < n; i += 2) g.fillRect(-1.2, -1 + i * w, 2.4, w); break; }
      case 'halves': g.fillRect(0, -1.2, 1.2, 2.4); break;
      case 'quarters': g.fillRect(0, -1.2, 1.2, 1.2); g.fillRect(-1.2, 0, 1.2, 1.2); break;
      case 'diag': g.save(); g.rotate(-Math.PI / 4); g.fillRect(-1.8, -0.24, 3.6, 0.48); g.restore(); break;
      case 'diagstripes': g.save(); g.rotate(Math.PI / 4); for (let i = -4; i <= 4; i += 2) g.fillRect(i * 0.2 - 0.1, -1.8, 0.2, 3.6); g.restore(); break;
      case 'band': g.fillRect(-1.2, -0.2, 2.4, 0.4); break;
      case 'chevron': g.beginPath(); g.moveTo(-1.2, 0.1); g.lineTo(0, -0.7); g.lineTo(1.2, 0.1); g.lineTo(1.2, 0.5); g.lineTo(0, -0.3); g.lineTo(-1.2, 0.5); g.closePath(); g.fill(); break;
      case 'border': break; // iç kenar aşağıda
    }
  }
  function trimPaint(g, sp, y0, y1) {
    if (sp.trim === 'gold' || sp.trim === 'silver') {
      const P = sp.trim === 'gold' ? GOLD : SILVER;
      const gr = g.createLinearGradient(-0.6, y0, 0.6, y1);
      gr.addColorStop(0, P[0]); gr.addColorStop(0.35, P[1]); gr.addColorStop(0.7, P[2]); gr.addColorStop(1, P[3]);
      return gr;
    }
    if (sp.trim === 'c2') return sp.c2;
    return '#ffffff';
  }
  // yazı rengi için güvenli eşleşme
  function symColors(sp) {
    let fill;
    if (sp.medal === 'disc') fill = sp.c2;
    else if (sp.field === 'plain' || sp.field === 'border') fill = sp.symCol === 'c2' ? sp.c2 : (sp.trim === 'gold' ? '#f1cd5c' : '#ffffff');
    else fill = sp.trim === 'gold' ? '#f1cd5c' : sp.trim === 'silver' ? '#eef2f4' : '#ffffff';
    if (sp.medal !== 'disc' && (sp.field === 'plain' || sp.field === 'border') && contrast(fill, sp.c1) < 1.5) fill = onColor(sp.c1);
    if (sp.medal === 'disc' && contrast(fill, sp.c1) < 1.5) fill = onColor(sp.c1);
    return fill;
  }

  // dairesel yazı (halka bandı)
  function ringText(g, text, r, px, color, startA, endA) {
    uFont(g, px, 800); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = Array.from(text); const ws = chars.map(c => uMeasure(g, c));
    const total = ws.reduce((a, b) => a + b, 0) + (chars.length - 1) * px * 0.08;
    const span = Math.min(endA - startA, total / r);
    const k = total / r > endA - startA ? (endA - startA) / (total / r) : 1;
    let a = (startA + endA) / 2 - span / 2;
    for (let i = 0; i < chars.length; i++) {
      const da = (ws[i] / r) * k; const am = a + da / 2;
      g.save(); g.translate(Math.cos(am) * r, Math.sin(am) * r); g.rotate(am + Math.PI / 2); g.scale(k / K, 1 / K); g.fillText(chars[i], 0, 0); g.restore();
      a += da + (px * 0.08 / r) * k;
    }
  }
  function ringTextBottom(g, text, r, px, color, centerA, maxSpan) {
    uFont(g, px, 800); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = Array.from(text); const ws = chars.map(c => uMeasure(g, c));
    const total = ws.reduce((a, b) => a + b, 0) + (chars.length - 1) * px * 0.08;
    const k = total / r > maxSpan ? maxSpan / (total / r) : 1;
    let a = centerA + (total / r) * k / 2;
    for (let i = 0; i < chars.length; i++) {
      const da = (ws[i] / r) * k; const am = a - da / 2;
      g.save(); g.translate(Math.cos(am) * r, Math.sin(am) * r); g.rotate(am - Math.PI / 2); g.scale(k / K, 1 / K); g.fillText(chars[i], 0, 0); g.restore();
      a -= da + (px * 0.08 / r) * k;
    }
  }
  function fitText(g, text, maxW, px, w) { uFont(g, px, w); const tw = uMeasure(g, text); return tw > maxW ? px * maxW / tw : px; }

  // ---------------------------------------------------------------- ana çizim
  function draw(g, x, y, size, club, lod) {
    if (!g || !club || !(size > 0)) return;
    const L = lod > 0 ? lod : size; // ayrıntı düzeyi: CSS boyutu (retina'da raster daha büyük olabilir)
    const sp = spec(club), small = L < 28, txt = L >= 44;
    const name = upper(club.name || club.short || '');
    const short = upper(club.short || (club.name || '').slice(0, 3)).slice(0, 4);
    g.save();
    g.translate(x, y);
    // yıldızlar ve taç için yer
    const hasCrown = sp.shape === 'crown';
    const top = (!small && sp.stars) ? 0.2 : 0;
    const dpr = size / L;
    const olPx = Math.max((small ? 1.5 : 1.8) * dpr, size * 0.042); // dış mürekkep çizgisi (raster px)
    const k = ((size / 2 - olPx - 0.5) / 0.96) * (top ? 0.87 : 1);
    g.translate(0, (size / 2) * (top ? 0.12 : 0));
    g.scale(k, k);
    const Kprev = K; K = k;
    const px1 = 1 / k; // 1 raster pikseli (birim cinsinden)
    const ol = olPx * px1;
    const trimW = Math.max((small ? 1.3 : 1.5) * dpr, size * 0.03) * px1;

    // --- gövde: gölge yok (sade), mürekkep dış hat + süs halkası + alan
    g.lineJoin = 'round';
    shapePath(g, sp.shape);
    g.fillStyle = INK; g.fill();
    g.lineWidth = ol * 2; g.strokeStyle = INK; g.stroke();
    g.lineWidth = trimW * 2; g.strokeStyle = trimPaint(g, sp, -1, 1); g.stroke();
    g.save(); shapePath(g, sp.shape); g.clip();
    // içe doğru alan (süs halkasının içinde)
    g.save(); const inset = 1 - (trimW * 1.1); g.scale(inset, inset);
    drawField(g, sp, small);
    g.restore();
    // halka bandı (roundel/double): koyu ya da c1 bant + yazı
    const ring = sp.shape === 'roundel' || sp.shape === 'double';
    if (ring) {
      const bandCol = sp.shape === 'roundel' ? (lum(sp.c1) > 0.5 ? INK : sp.c1) : sp.c2;
      const rIn = txt ? 0.6 : 0.7;
      g.fillStyle = bandCol; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.arc(0, 0, rIn, 0, Math.PI * 2, true); g.fill('evenodd');
      g.lineWidth = Math.max(px1 * 1.2, 0.035); g.strokeStyle = trimPaint(g, sp, -1, 1); g.beginPath(); g.arc(0, 0, rIn, 0, Math.PI * 2); g.stroke();
      if (sp.shape === 'double') { g.lineWidth = Math.max(px1, 0.02); g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, rIn - 0.05, 0, Math.PI * 2); g.stroke(); }
      if (txt) {
        const tc = onColor(bandCol) === INK ? INK : (sp.trim === 'gold' ? '#f1cd5c' : '#ffffff');
        const rr = (1 + rIn) / 2 - 0.02, tpx = (1 - rIn) * 0.62;
        ringText(g, name, rr, tpx, tc, -Math.PI * 0.95, -Math.PI * 0.05);
        if (sp.year) ringTextBottom(g, String(sp.year), rr, tpx * 0.92, tc, Math.PI / 2, Math.PI * 0.5);
        else ringTextBottom(g, short, rr, tpx * 0.92, tc, Math.PI / 2, Math.PI * 0.5);
        g.fillStyle = tc; for (const a of [0, Math.PI]) { g.beginPath(); starPath(g, Math.cos(a) * rr, Math.sin(a) * rr, tpx * 0.42, tpx * 0.18, 5); g.fill(); }
      }
    }
    // iç kenar (border alanı)
    if (sp.field === 'border' && !ring) { g.save(); g.scale(0.8, 0.8); shapePath(g, sp.shape); g.restore(); g.lineWidth = 0.09; g.strokeStyle = sp.c2; g.stroke(); }
    // üst bant (chief)
    const fb = fieldBox(sp.shape);
    let symY = fb.cy, symS = fb.s;
    if (txt && !ring && sp.text === 'chief') {
      const yTop = sp.shape === 'crown' ? -0.62 : sp.shape === 'banner' ? -0.84 : -0.9, h = 0.36;
      const bc = sp.trim === 'gold' ? INK : (lum(sp.c1) > 0.5 ? INK : sp.c2);
      g.fillStyle = bc; g.fillRect(-1.2, yTop - 0.1, 2.4, h + 0.1 + (yTop + 0.9) * 0);
      g.fillStyle = trimPaint(g, sp, -1, 1); g.fillRect(-1.2, yTop + h, 2.4, Math.max(px1 * 1.2, 0.035));
      const tc = bc === INK ? (sp.trim === 'gold' ? '#f1cd5c' : '#ffffff') : onColor(bc);
      const px = fitText(g, short, 1.1, h * 0.7, 900);
      uText(g, short, 0, yTop + h / 2 + 0.02, px, 900, tc);
      symY = fb.cy + 0.16; symS = fb.s * (sp.year && L >= 60 ? 0.74 : 0.84);
    }
    if (txt && !ring && sp.text === 'base') { symY = fb.cy - 0.1; symS = fb.s * 0.86; }
    if (txt && !ring && sp.text === 'ribbon') { symY = fb.cy - 0.12; symS = fb.s * 0.84; }
    if (ring) symS = small ? 0.5 : fb.s;
    if (!txt) { symS = ring ? (small ? 0.5 : 0.46) : fb.s * (small ? 1.08 : 1); symY = fb.cy; }
    // madalyon
    const symFill = symColors(sp);
    if (sp.medal === 'disc') {
      const mr = symS * 1.22;
      g.fillStyle = INK; g.beginPath(); g.arc(0, symY, mr + Math.max(px1 * 1.4, 0.04), 0, Math.PI * 2); g.fill();
      g.fillStyle = trimPaint(g, sp, -1, 1); g.beginPath(); g.arc(0, symY, mr, 0, Math.PI * 2); g.fill();
      g.fillStyle = sp.c1; g.beginPath(); g.arc(0, symY, mr - Math.max(px1 * 1.3, 0.05), 0, Math.PI * 2); g.fill();
    }
    // yıl (chief ile iki yana)
    if (txt && !ring && sp.year && sp.text === 'chief' && L >= 60) {
      const s = String(sp.year), tc = sp.medal === 'disc' ? onColor(sp.c1) : symFill;
      for (const [t, sx] of [[s.slice(0, 2), -0.6], [s.slice(2), 0.6]]) uText(g, t, sx, symY + 0.02, 0.17, 800, tc, INK, 0.05);
    }
    // sembol
    drawSymbol(g, sp.symbol, 0, symY, symS * 0.92, symFill, INK, Math.max(px1 * (small ? 1.4 : 1.8), 0.05));
    // emaye ışığı (hafif üstten aydınlık, alttan gölge — parlama değil)
    const lg = g.createLinearGradient(0, -1, 0, 1);
    lg.addColorStop(0, 'rgba(255,255,255,0.16)'); lg.addColorStop(0.45, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = lg; g.fillRect(-1.2, -1.2, 2.4, 2.4);
    g.restore(); // clip
    // iç ince mürekkep hattı
    g.save(); const ins = 1 - trimW * 1.1; g.scale(ins, ins); shapePath(g, sp.shape); g.restore();
    g.lineWidth = Math.max(px1 * 0.9, 0.018); g.strokeStyle = 'rgba(13,20,24,0.85)'; g.stroke();

    // --- taç (crown şekli)
    if (hasCrown) {
      g.save(); g.translate(0, -0.8); g.scale(0.42, 0.26);
      g.beginPath(); SYM.crown(g); g.lineJoin = 'round'; g.lineWidth = ol * 2 / 0.3; g.strokeStyle = INK; g.stroke();
      g.fillStyle = trimPaint(g, { trim: sp.trim === 'c2' || sp.trim === 'white' ? 'gold' : sp.trim }, -1, 1); g.fill();
      g.restore();
    }
    // --- kurdele (ribbon) / alt bant (base)
    if (!small && !ring && (sp.text === 'ribbon' || sp.text === 'base')) {
      const rib = sp.text === 'ribbon';
      const ry = rib ? (sp.shape === 'diamond' ? 0.38 : 0.42) : (sp.shape === 'banner' || sp.shape === 'diamond' ? 0.34 : 0.5);
      const rh = rib ? 0.34 : 0.26, rw = rib ? 1.0 : 0.62;
      const rc = sp.trim === 'gold' || sp.trim === 'silver' ? (lum(sp.c2) > 0.6 || contrast(sp.c2, sp.c1) < 2 ? sp.c1 : sp.c2) : sp.c2;
      const ribCol = contrast(rc, sp.c1) < 1.4 && rib ? INK : rc;
      g.lineJoin = 'round'; g.lineWidth = Math.max(px1 * 1.6, 0.05); g.strokeStyle = INK;
      if (rib) {
        // kıvrık uçlar (arkada, koyu)
        g.fillStyle = shade(ribCol === INK ? '#2a3238' : ribCol, -0.35);
        for (const sx of [-1, 1]) {
          g.beginPath(); g.moveTo(sx * (rw - 0.08), ry + 0.06); g.lineTo(sx * (rw + 0.14), ry + 0.06); g.lineTo(sx * (rw + 0.04), ry + rh / 2 + 0.06); g.lineTo(sx * (rw + 0.14), ry + rh + 0.06); g.lineTo(sx * (rw - 0.08), ry + rh + 0.06); g.closePath(); g.fill(); g.stroke();
        }
      }
      g.beginPath();
      if (rib) { g.moveTo(-rw, ry); g.quadraticCurveTo(0, ry - 0.12, rw, ry); g.lineTo(rw, ry + rh); g.quadraticCurveTo(0, ry + rh - 0.12, -rw, ry + rh); g.closePath(); }
      else { g.rect(-rw, ry, rw * 2, rh); }
      g.fillStyle = ribCol; g.fill(); g.stroke();
      if (sp.trim === 'gold' || sp.trim === 'silver') { g.lineWidth = Math.max(px1, 0.025); g.strokeStyle = trimPaint(g, sp, -1, 1); g.beginPath(); if (rib) { g.moveTo(-rw + 0.04, ry + 0.045); g.quadraticCurveTo(0, ry - 0.075, rw - 0.04, ry + 0.045); g.moveTo(-rw + 0.04, ry + rh - 0.045); g.quadraticCurveTo(0, ry + rh - 0.165, rw - 0.04, ry + rh - 0.045); } g.stroke(); }
      const label = rib ? (name.length <= 12 && L >= 70 ? name : short) + (sp.year && L >= 90 && name.length <= 9 ? ' · ' + sp.year : '') : (sp.year ? String(sp.year) : short);
      const tc = onColor(ribCol);
      const px = fitText(g, label, rw * 1.7, rh * 0.62, 900);
      uText(g, label, 0, ry + rh / 2 - (rib ? 0.05 : 0) + 0.01, px, 900, tc);
    }
    // --- yıldızlar
    if (!small && sp.stars) {
      const n = sp.stars, sr = 0.13, gap = 0.3, yTop = sp.shape === 'crown' ? -1.02 : -1.1;
      const col = sp.trim === 'silver' ? '#eef2f4' : '#f1cd5c';
      for (let i = 0; i < n; i++) {
        const sx = (i - (n - 1) / 2) * gap, sy = yTop - Math.cos((i - (n - 1) / 2) * 0.5) * 0.06 + (hasCrown ? 0 : 0);
        g.beginPath(); starPath(g, sx, sy, sr, sr * 0.45, 5); g.lineJoin = 'round'; g.lineWidth = Math.max(px1 * 1.4, 0.04); g.strokeStyle = INK; g.stroke(); g.fillStyle = col; g.fill();
      }
    }
    K = Kprev;
    g.restore();
  }

  // ---------------------------------------------------------------- önbellekli raster
  const CV = new Map(), URLS = new Map();
  const ckey = (club, px) => (club && (club.id != null ? club.id : club.name)) + '|' + (club && club.c1) + '|' + (club && club.c2) + '|' + (club && club.prestige) + '|' + (club && club.short) + '|' + px;
  function canvas(club, px, lod) {
    px = Math.max(8, Math.round(px || 64)); lod = Math.round(lod || px);
    const key = ckey(club, px) + '|' + lod;
    let c = CV.get(key); if (c) return c;
    if (typeof document === 'undefined') return null;
    c = document.createElement('canvas'); c.width = px; c.height = px;
    const g = c.getContext('2d'); if (!g) return null;
    draw(g, px / 2, px / 2, px, club, lod);
    const fontsOk = !document.fonts || !document.fonts.check || document.fonts.check('900 20px Rubik');
    if (fontsOk) { CV.set(key, c); if (CV.size > 400) CV.delete(CV.keys().next().value); }
    return c;
  }
  function dataURL(club, px, lod) {
    px = Math.round(px || 64); lod = Math.round(lod || px);
    const key = ckey(club, px) + '|' + lod;
    let u = URLS.get(key); if (u) return u;
    const c = canvas(club, px, lod); if (!c) return '';
    u = c.toDataURL('image/png');
    if (CV.has(key)) { URLS.set(key, u); if (URLS.size > 300) URLS.delete(URLS.keys().next().value); }
    return u;
  }
  function clear() { CV.clear(); URLS.clear(); }
  TP.Crest = { draw, canvas, dataURL, spec, clear, SHAPES, SYMBOLS };
})();
