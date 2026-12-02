// TOPARLAK — KARİYER MODU · Haber görselleri: gelen kutusu ve maç sonu manşetleri için canvas çizimleri ve önbellek.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { $root, C, fullClub, kitChar } = K;

  // ================================================================ HABER GÖRSELLERİ
  // Her haber/mesaj için türüne göre prosedürel bir sahne çizilir (dış görsel yok). Sonuç dataURL olarak
  // kariyere özel önbellekte tutulur; listeler önce boş <img data-art> basar, fillArts() kare kare doldurur.
  const ART = { owner: null, clubIdx: null };
  const ART_SIZES = {
    th: { width: 320, height: 180, limit: 260, cache: new Map() },
    card: { width: 960, height: 540, limit: 24, cache: new Map() },
    hd: { width: 2400, height: 860, limit: 12, cache: new Map() },
  };
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const FROMSRC = { news: 'Toparlak Spor Gazetesi', manager: 'Teknik Direktörün Notu', agent: 'Menajerlik Ajansı', press: 'Basın Toplantısı', event: 'Sosyal Medya', club: 'Kulüp Duyurusu',
    national: 'Milli Takım Bülteni', offer: 'Transfer Masası', award: 'Ödül Töreni', medical: 'Sağlık Ekibi Raporu' };
  const KIND_TAG = { match: 'MAÇ SONUCU', transfer: 'İMZA', rumor: 'SÖYLENTİ', contract: 'SÖZLEŞME', injury: 'SAKATLIK', recover: 'DÖNÜŞ', award: 'ÖDÜL', trophy: 'ŞAMPİYON',
    promo: 'YÜKSELDİK', releg: 'KÜME DÜŞTÜK', press: 'BASIN', national: 'MİLLİ TAKIM', derby: 'DERBİ', season: 'YENİ SEZON', retire: 'VEDA', birthday: 'DOĞUM GÜNÜ',
    card: 'YETENEK KARTI', manager: 'TEKNİK DİREKTÖR', social: 'SOSYAL MEDYA', club: 'KULÜP', trial: 'SEÇMELER', news: 'HABER' };
  function artCache(size) {
    const S = C() && C().state();
    if (ART.owner !== S) {
      ART.owner = S;
      ART.clubIdx = null;
      for (const variant of Object.values(ART_SIZES)) variant.cache.clear();
    }
    return size.cache;
  }
  function clubIndex() {
    if (ART.clubIdx) return ART.clubIdx;
    const S = C().state(), out = [];
    try { for (const id of Object.keys(S.clubs || {})) { const n = C().clubName(id); if (n) out.push([n, id]); } } catch (e) {}
    out.sort((a, b) => b[0].length - a[0].length);
    return (ART.clubIdx = out);
  }
  function findClub(text) { if (!text) return null; for (const [n, id] of clubIndex()) if (text.indexOf(n) >= 0) return id; return null; }
  function matchOf(m) {
    const S = C().state(); if (!S || !S.played || m.season !== S.season) return null;
    return S.played.find(x => x.i === m.wk) || null;
  }
  function newsKind(m) {
    const T = String(m.title || ''), tl = T.toLocaleLowerCase('tr'), ic = m.icon || '', ty = m.type;
    if (ty === 'rival' || /derbi|rakib|rakip|ezeli/.test(tl)) return 'derby';
    if (ty === 'medical') return ic === '💪' || /bitti|iyileş/.test(tl) ? 'recover' : 'injury';
    if (ty === 'award' || ic === '🏅') return 'award';
    if (ty === 'national') return 'national';
    if (ty === 'press' || ic === '🎤') return 'press';
    if (/seçme/.test(tl)) return 'trial';
    if (ic === '🏆' || /şampiyon|bizim!/.test(tl)) return 'trophy';
    if (ic === '📈' || /yüksel/.test(tl)) return 'promo';
    if (ic === '📉' || /küme düş/.test(tl)) return 'releg';
    if (ic === '👋' || /devrin sonu|emekli|futbolu bırak/.test(tl)) return 'retire';
    if (ic === '📅' || /sezonu başlıyor/.test(tl)) return 'season';
    if (ic === '🎂' || /doğdun/.test(tl)) return 'birthday';
    if (ty === 'offer' || ic === '✍️' || ic === '🎉' || /yeni kulübün|imza|uzatıldı/.test(tl)) return 'transfer';
    if (ic === '🕵️' || /söylenti/.test(tl)) return 'rumor';
    if (ic === '📄' || ic === '📤' || ic === '🚫' || /sözleşme|transfer talebi|teklif/.test(tl)) return 'contract';
    if (ic === '🃏' || /kart|yuva/.test(tl)) return 'card';
    if (ty === 'news' && (matchOf(m) || /\d+\s*-\s*\d+/.test(T) || ic === '⚽' || /hat-trick|maçın adamı/.test(tl))) return 'match';
    if (ty === 'manager') return 'manager';
    if (ty === 'agent') return 'rumor';
    if (ty === 'event') return 'social';
    if (ty === 'club') return 'club';
    return 'news';
  }
  // ---- çizim yardımcıları (g = 2d context, u = yükseklik/100)
  function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hexA(hex, a) { const h = String(hex || '#888888').replace('#', ''); const f = h.length === 3 ? h.split('').map(x => x + x).join('') : h.slice(0, 6); const n = parseInt(f, 16) || 0; return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
  function lumOf(hex) { const n = parseInt(String(hex || '#888888').replace('#', '').slice(0, 6), 16) || 0; return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255; }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function font(g, px, w) { g.font = `${w || 900} ${Math.round(px)}px Rubik, system-ui, sans-serif`; }
  function artBg(g, W, H, tint, R) {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#062a2c'); gr.addColorStop(0.5, '#0b4a45'); gr.addColorStop(1, '#08302f');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (tint) { g.fillStyle = hexA(tint, 0.28); g.beginPath(); g.moveTo(W * 0.58, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(W * 0.42, H); g.closePath(); g.fill(); }
    // çapraz şeritler
    g.save(); g.globalAlpha = 0.07; g.fillStyle = '#fff';
    for (let i = -2; i < 8; i++) { const x = i * W / 5; g.beginPath(); g.moveTo(x, H); g.lineTo(x + H * 0.6, 0); g.lineTo(x + H * 0.6 + W * 0.04, 0); g.lineTo(x + W * 0.04, H); g.closePath(); g.fill(); }
    g.restore();
    // gazete raster noktaları (sol alt köşe)
    g.save(); g.fillStyle = 'rgba(255,255,255,0.09)'; const s = H / 26;
    for (let y = 0; y < 9; y++) for (let x = 0; x < 14; x++) { const k = 1 - (x / 14 + (8 - y) / 9) / 1.4; if (k <= 0) continue; g.beginPath(); g.arc(x * s + s / 2, H - y * s - s / 2, s * 0.36 * k, 0, 7); g.fill(); }
    g.restore();
  }
  function artPitch(g, W, H) {
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? 'rgba(20,110,80,0.55)' : 'rgba(16,96,70,0.55)'; g.fillRect(i * W / 12, 0, W / 12 + 1, H); }
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = Math.max(1.5, H / 110);
    g.strokeRect(H * 0.06, H * 0.08, W - H * 0.12, H * 0.84);
    g.beginPath(); g.moveTo(W / 2, H * 0.08); g.lineTo(W / 2, H * 0.92); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, H * 0.2, 0, 7); g.stroke();
    g.fillStyle = 'rgba(4,24,26,0.35)'; g.fillRect(0, 0, W, H);
  }
  function crestPath(g, x, y, s) {
    g.beginPath(); g.moveTo(x - s * 0.5, y - s * 0.55); g.lineTo(x + s * 0.5, y - s * 0.55); g.lineTo(x + s * 0.5, y - s * 0.05);
    g.quadraticCurveTo(x + s * 0.48, y + s * 0.4, x, y + s * 0.62); g.quadraticCurveTo(x - s * 0.48, y + s * 0.4, x - s * 0.5, y - s * 0.05); g.closePath();
  }
  function artCrest(g, x, y, s, c) {
    if (!c) return;
    if (TP.Crest) { try { TP.Crest.draw(g, x, y + s * 0.02, s * 1.32, fullClub(c)); return; } catch (e) {} }
    const c1 = c.c1 || '#888', c2 = c.c2 || '#fff';
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.35)'; crestPath(g, x + s * 0.05, y + s * 0.06, s); g.fill();
    crestPath(g, x, y, s); g.fillStyle = c1; g.fill(); g.save(); g.clip();
    g.fillStyle = c2; const w = s / 6;
    switch (c.pattern) {
      case 'dikey': for (let i = -3; i <= 3; i += 2) g.fillRect(x + i * w - w / 2, y - s, w, s * 2); break;
      case 'yatay': for (let i = -3; i <= 3; i += 2) g.fillRect(x - s, y + i * w - w / 2, s * 2, w); break;
      case 'yarim': g.fillRect(x, y - s, s, s * 2); break;
      case 'capraz': g.save(); g.translate(x, y); g.rotate(-Math.PI / 4); g.fillRect(-s, -s * 0.12, s * 2, s * 0.24); g.restore(); break;
      case 'halka': g.fillRect(x - s, y - s * 0.1, s * 2, s * 0.2); break;
      case 'dama': for (let i = -3; i < 3; i++) for (let j = -4; j < 4; j++) if ((i + j) & 1) g.fillRect(x + i * w, y + j * w, w, w); break;
      case 'sevron': g.beginPath(); g.moveTo(x - s, y - s * 0.2); g.lineTo(x, y + s * 0.2); g.lineTo(x + s, y - s * 0.2); g.lineTo(x + s, y + s * 0.05); g.lineTo(x, y + s * 0.45); g.lineTo(x - s, y + s * 0.05); g.closePath(); g.fill(); break;
    }
    // üst bant + kısaltma
    g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(x - s, y - s * 0.55, s * 2, s * 0.28);
    g.restore();
    g.lineWidth = Math.max(2, s * 0.05); g.strokeStyle = 'rgba(8,14,18,0.95)'; crestPath(g, x, y, s); g.stroke();
    g.lineWidth = Math.max(1, s * 0.02); g.strokeStyle = 'rgba(255,255,255,0.55)'; crestPath(g, x, y, s * 0.88); g.stroke();
    font(g, s * 0.17); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText(String(c.short || c.name || '').slice(0, 4).toLocaleUpperCase('tr'), x, y - s * 0.41);
    g.restore();
  }
  function artBody(g, x, y, r, ch, mood, look) {
    if (!ch) return;
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(r * 0.08, r * 0.95, r * 0.9, r * 0.26, 0, 0, 7); g.fill();
    try { if (TP.drawPlayerBody) TP.drawPlayerBody(g, { r }, ch, { look: look == null ? Math.PI / 2 : look, t: 0, mood }); else throw 0; }
    catch (e) { g.fillStyle = ch.c1 || '#888'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.lineWidth = r * 0.12; g.strokeStyle = '#0a0e14'; g.stroke(); }
    g.restore();
  }
  // tam boy oyuncu (TP.drawHero) — geçici kanvasa çizilip sahneye kopyalanır; yoksa yuvarlak gövde
  function artHero(g, x, yBottom, h, ch, mood) {
    if (!ch) return;
    if (typeof TP.drawHero === 'function' && typeof document !== 'undefined') {
      try {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.round(h * 0.78), cvs = document.createElement('canvas');
        cvs.width = Math.max(1, Math.round(w / dpr)); cvs.height = Math.max(1, Math.round(h / dpr));
        TP.drawHero(cvs, ch, { flip: true, zoom: 1.05 });
        g.drawImage(cvs, x - w / 2, yBottom - h, w, h); return;
      } catch (e) {}
    }
    artBody(g, x, yBottom - h * 0.4, h * 0.3, ch, mood);
  }
  function artTag(g, text, x, y, u, bg, fg) {
    font(g, u * 7.2); const tw = g.measureText(text).width;
    g.save(); g.translate(x, y); g.transform(1, 0, -0.18, 1, 0, 0);
    g.fillStyle = bg || '#ffd23f'; g.fillRect(0, 0, tw + u * 7, u * 11);
    g.fillStyle = fg || '#1a1405'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, u * 3.5, u * 5.8);
    g.restore();
  }
  function artText(g, text, x, y, px, color, align, w) { font(g, px, w); g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillStyle = color || '#fff'; g.fillText(text, x, y); }
  function artTrophy(g, x, y, s, col) {
    g.save(); g.fillStyle = col || '#ffd23f'; g.strokeStyle = 'rgba(60,40,0,0.85)'; g.lineWidth = Math.max(1.5, s * 0.03);
    // kulplar
    g.beginPath(); g.ellipse(x - s * 0.36, y - s * 0.28, s * 0.16, s * 0.2, 0, 0, 7); g.moveTo(x + s * 0.52, y - s * 0.28); g.ellipse(x + s * 0.36, y - s * 0.28, s * 0.16, s * 0.2, 0, 0, 7); g.stroke();
    // kupa gövdesi
    g.beginPath(); g.moveTo(x - s * 0.38, y - s * 0.5); g.lineTo(x + s * 0.38, y - s * 0.5); g.quadraticCurveTo(x + s * 0.36, y + s * 0.02, x, y + s * 0.1); g.quadraticCurveTo(x - s * 0.36, y + s * 0.02, x - s * 0.38, y - s * 0.5); g.closePath(); g.fill(); g.stroke();
    g.fillRect(x - s * 0.06, y + s * 0.08, s * 0.12, s * 0.22); g.strokeRect(x - s * 0.06, y + s * 0.08, s * 0.12, s * 0.22);
    rr(g, x - s * 0.26, y + s * 0.3, s * 0.52, s * 0.16, s * 0.03); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x - s * 0.24, y - s * 0.44, s * 0.08, s * 0.34);
    g.restore();
  }
  function artConfetti(g, W, H, R, n, cols) {
    cols = cols || ['#ffd23f', '#3ee3b4', '#ff6b6b', '#5fa8ff', '#ffffff'];
    for (let i = 0; i < n; i++) {
      g.save(); g.translate(R() * W, R() * H * 0.9); g.rotate(R() * 6.28); g.fillStyle = cols[i % cols.length];
      const s = H * (0.012 + R() * 0.018); g.fillRect(-s, -s * 0.45, s * 2, s * 0.9); g.restore();
    }
  }
  function artBall(g, x, y, r) {
    g.save(); g.fillStyle = '#fff'; g.strokeStyle = '#0a0e14'; g.lineWidth = Math.max(1.5, r * 0.14);
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#0a0e14'; g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566; g.lineTo(x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38); } g.closePath(); g.fill();
    g.restore();
  }
  function artMic(g, x, y, s, a, col) {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = '#20262c'; g.fillRect(-s * 0.05, 0, s * 0.1, s * 1.2);
    g.fillStyle = col || '#ff6b6b'; g.fillRect(-s * 0.13, s * 0.18, s * 0.26, s * 0.2);
    g.fillStyle = '#cfd6dc'; g.beginPath(); g.ellipse(0, 0, s * 0.16, s * 0.2, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = s * 0.02; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(-s * 0.15, i * s * 0.07); g.lineTo(s * 0.15, i * s * 0.07); g.stroke(); }
    g.restore();
  }
  function artFlagTR(g, x, y, w, h) {
    g.save(); g.fillStyle = '#e30a17';
    g.beginPath(); g.moveTo(x, y); for (let i = 0; i <= 10; i++) g.lineTo(x + w * i / 10, y + Math.sin(i * 0.7) * h * 0.06);
    for (let i = 10; i >= 0; i--) g.lineTo(x + w * i / 10, y + h + Math.sin(i * 0.7) * h * 0.06); g.closePath(); g.fill();
    const cx = x + w * 0.36, cy = y + h * 0.5;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, h * 0.25, 0, 7); g.fill();
    g.fillStyle = '#e30a17'; g.beginPath(); g.arc(cx + h * 0.065, cy, h * 0.2, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? h * 0.045 : h * 0.11; g.lineTo(cx + h * 0.27 + Math.cos(a + 0.3) * rr2, cy + Math.sin(a + 0.3) * rr2); } g.closePath(); g.fill();
    g.restore();
  }
  function artCross(g, x, y, s, col) {
    g.save(); g.fillStyle = '#fff'; rr(g, x - s * 0.55, y - s * 0.55, s * 1.1, s * 1.1, s * 0.18); g.fill();
    g.fillStyle = col || '#e5383b'; g.fillRect(x - s * 0.13, y - s * 0.4, s * 0.26, s * 0.8); g.fillRect(x - s * 0.4, y - s * 0.13, s * 0.8, s * 0.26);
    g.restore();
  }
  function artArrow(g, x, y, s, up, col) {
    g.save(); g.fillStyle = col; g.translate(x, y); if (!up) g.rotate(Math.PI);
    g.beginPath(); g.moveTo(0, -s * 0.6); g.lineTo(s * 0.5, -s * 0.05); g.lineTo(s * 0.2, -s * 0.05); g.lineTo(s * 0.2, s * 0.6); g.lineTo(-s * 0.2, s * 0.6); g.lineTo(-s * 0.2, -s * 0.05); g.lineTo(-s * 0.5, -s * 0.05); g.closePath(); g.fill();
    g.restore();
  }
  function myKitChar(clubId, mood) {
    const S = C().state(); if (!S) return null;
    const ch = Object.assign({}, S.p.char, { name: S.p.name });
    const c = clubId ? C().club(clubId) : (S.club ? C().club(S.club) : null);
    if (c) { ch.c1 = c.c1; ch.c2 = c.c2; ch.pattern = c.pattern; }
    return ch;
  }
  // sahne: türüne göre çiz
  function drawNewsArt(g, W, H, m, kind) {
    const Cr = C(), S = Cr.state(), u = H / 100, cx = W / 2, wide = W / H > 2.2;
    const R = rng((m.id || 1) * 31 + (m.season || 0) * 7 + kind.length);
    const myClub = S && S.club ? Cr.club(S.club) : null;
    const txt = (m.title || '') + ' ' + (m.body || '');
    const club = (id) => { try { return id ? Cr.club(id) : null; } catch (e) { return null; } };
    const tag = KIND_TAG[kind] || 'HABER';
    switch (kind) {
      case 'match': {
        const pl = matchOf(m);
        let h = pl ? club(pl.h) : null, a = pl ? club(pl.a) : null, sc = pl ? [pl.gh, pl.ga] : null;
        if (!pl) {
          const mm = /^(.*?)\s(\d+)\s*-\s*(\d+)\s(.*)$/.exec(m.title || '');
          if (mm) { h = club(findClub(mm[1])); a = club(findClub(mm[4])); sc = [+mm[2], +mm[3]]; }
          else { const b = /(\d+)\s*-\s*(\d+)/.exec(m.body || ''); if (b) sc = [+b[1], +b[2]]; }
        }
        artBg(g, W, H); artPitch(g, W, H);
        if (h) { g.fillStyle = hexA(h.c1, 0.34); g.beginPath(); g.moveTo(0, 0); g.lineTo(cx - 6 * u, 0); g.lineTo(cx - 22 * u, H); g.lineTo(0, H); g.closePath(); g.fill(); }
        if (a) { g.fillStyle = hexA(a.c1, 0.34); g.beginPath(); g.moveTo(W, 0); g.lineTo(cx + 22 * u, 0); g.lineTo(cx + 6 * u, H); g.lineTo(W, H); g.closePath(); g.fill(); }
        const dx = wide ? 70 * u : 56 * u;
        if (wide && h) artBody(g, cx - dx - 58 * u, 58 * u, 22 * u, kitChar(h, 10), 'happy', 0);
        if (wide && a) artBody(g, cx + dx + 58 * u, 58 * u, 22 * u, kitChar(a, 9), null, Math.PI);
        if (h) artCrest(g, cx - dx, 44 * u, 44 * u, h); else artBody(g, cx - dx, 46 * u, 20 * u, myKitChar(), 'happy', 0);
        if (a) artCrest(g, cx + dx, 44 * u, 44 * u, a); else artBall(g, cx + dx, 46 * u, 14 * u);
        if (h) artText(g, String(h.short || '').toLocaleUpperCase('tr'), cx - dx, 84 * u, 10 * u);
        if (a) artText(g, String(a.short || '').toLocaleUpperCase('tr'), cx + dx, 84 * u, 10 * u);
        g.fillStyle = 'rgba(4,20,22,0.85)'; rr(g, cx - 26 * u, 26 * u, 52 * u, 38 * u, 4 * u); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = Math.max(1, u * 0.6); g.stroke();
        artText(g, sc ? `${sc[0]}-${sc[1]}` : 'MAÇ', cx, 46 * u, sc ? 26 * u : 15 * u);
        if (pl && pl.compName) artText(g, String(pl.compName).toLocaleUpperCase('tr').slice(0, 22), cx, 72 * u, 5.6 * u, 'rgba(255,255,255,0.8)', 'center', 800);
        if (pl && pl.goals) { for (let i = 0; i < Math.min(5, pl.goals); i++) artBall(g, cx - (Math.min(5, pl.goals) - 1) * 4 * u + i * 8 * u, 86 * u, 3.4 * u); }
        break;
      }
      case 'transfer': case 'rumor': case 'contract': {
        const id = findClub(m.title) || findClub(m.body) || (S && S.club);
        const k = club(id) || myClub;
        artBg(g, W, H, k && k.c1);
        const heroX = cx - (wide ? 34 : 30) * u;
        if (kind === 'contract') {
          g.save(); g.translate(cx - 30 * u, 52 * u); g.rotate(-0.08);
          g.fillStyle = '#f4f1e8'; g.fillRect(-24 * u, -36 * u, 48 * u, 66 * u);
          g.fillStyle = 'rgba(0,0,0,0.22)'; for (let i = 0; i < 9; i++) g.fillRect(-18 * u, -26 * u + i * 6 * u, (i % 3 === 2 ? 22 : 36) * u, 1.6 * u);
          g.strokeStyle = '#123a8f'; g.lineWidth = 1.2 * u; g.beginPath(); g.moveTo(-14 * u, 22 * u); for (let i = 0; i < 6; i++) g.quadraticCurveTo(-10 * u + i * 5 * u, (i % 2 ? 14 : 28) * u, -6 * u + i * 5 * u, 22 * u); g.stroke();
          g.restore();
        } else {
          const ch = myKitChar(kind === 'rumor' ? (S && S.club) : id);
          if (kind === 'rumor') g.globalAlpha = 0.85;
          artHero(g, heroX, 100 * u, 96 * u, ch);
          g.globalAlpha = 1;
        }
        if (k) artCrest(g, cx + (wide ? 34 : 30) * u, 46 * u, 52 * u, k);
        if (kind === 'rumor') { artText(g, '?', cx + 58 * u, 22 * u, 30 * u, '#ffd23f'); artText(g, '?', cx + 8 * u, 26 * u, 18 * u, 'rgba(255,255,255,0.7)'); }
        if (kind === 'transfer') { g.save(); g.strokeStyle = '#ffd23f'; g.lineWidth = 1.6 * u; g.beginPath(); const sx = cx + 8 * u; g.moveTo(sx, 88 * u); for (let i = 0; i < 7; i++) g.quadraticCurveTo(sx + 3 * u + i * 6 * u, (i % 2 ? 80 : 94) * u, sx + 6 * u + i * 6 * u, 88 * u); g.stroke(); g.restore(); }
        break;
      }
      case 'injury': case 'recover': {
        artBg(g, W, H, kind === 'injury' ? '#e5383b' : '#3ee3b4');
        artHero(g, cx - 28 * u, 100 * u, 96 * u, myKitChar(), kind === 'injury' ? 'sad' : 'happy');
        artCross(g, cx + 32 * u, 46 * u, 40 * u, kind === 'injury' ? '#e5383b' : '#1f9e78');
        if (kind === 'injury') { g.save(); g.translate(cx + 32 * u, 84 * u); g.rotate(-0.1); g.fillStyle = '#f4f1e8'; g.fillRect(-20 * u, -3 * u, 40 * u, 6 * u); g.fillStyle = 'rgba(0,0,0,0.15)'; for (let i = -3; i <= 3; i++) g.fillRect(i * 5 * u, -3 * u, 1 * u, 6 * u); g.restore(); }
        else artText(g, '✓', cx + 56 * u, 22 * u, 20 * u, '#3ee3b4');
        break;
      }
      case 'award': case 'trophy': {
        artBg(g, W, H, '#ffd23f');
        artConfetti(g, W, H, R, wide ? 70 : 34);
        if (kind === 'trophy') { artTrophy(g, cx + 22 * u, 52 * u, 62 * u); if (myClub) artCrest(g, cx - 30 * u, 48 * u, 40 * u, myClub); }
        else {
          artHero(g, cx - 26 * u, 100 * u, 94 * u, myKitChar(), 'happy');
          g.save(); g.fillStyle = '#c9302c'; g.beginPath(); g.moveTo(cx + 22 * u, 10 * u); g.lineTo(cx + 34 * u, 10 * u); g.lineTo(cx + 40 * u, 40 * u); g.lineTo(cx + 28 * u, 40 * u); g.closePath(); g.fill();
          g.fillStyle = '#2b5fd9'; g.beginPath(); g.moveTo(cx + 46 * u, 10 * u); g.lineTo(cx + 58 * u, 10 * u); g.lineTo(cx + 46 * u, 40 * u); g.lineTo(cx + 34 * u, 40 * u); g.closePath(); g.fill(); g.restore();
          g.save(); g.fillStyle = '#ffd23f'; g.strokeStyle = 'rgba(60,40,0,0.85)'; g.lineWidth = 0.9 * u; g.beginPath(); g.arc(cx + 37 * u, 56 * u, 17 * u, 0, 7); g.fill(); g.stroke();
          g.beginPath(); g.arc(cx + 37 * u, 56 * u, 12 * u, 0, 7); g.stroke(); g.restore();
          artText(g, '★', cx + 37 * u, 57 * u, 14 * u, '#7a5a00');
        }
        break;
      }
      case 'promo': case 'releg': {
        artBg(g, W, H, kind === 'promo' ? '#3ee3b4' : '#e5383b');
        if (myClub) artCrest(g, cx - 26 * u, 48 * u, 54 * u, myClub);
        artArrow(g, cx + 30 * u, 50 * u, 60 * u, kind === 'promo', kind === 'promo' ? '#3ee3b4' : '#ff6b6b');
        if (kind === 'promo') artConfetti(g, W, H, R, 24);
        break;
      }
      case 'press': {
        artBg(g, W, H, '#5fa8ff');
        // sponsor panosu
        g.save(); g.globalAlpha = 0.18; for (let y = 0; y < 4; y++) for (let x = 0; x < Math.ceil(W / (26 * u)); x++) { const tx = x * 26 * u + (y % 2) * 13 * u, ty = 6 * u + y * 18 * u; artText(g, (x + y) % 2 ? 'TOPARLAK' : '◆ LİG', tx + 12 * u, ty + 6 * u, 5 * u); } g.restore();
        g.fillStyle = 'rgba(4,20,22,0.85)'; g.fillRect(0, 76 * u, W, 24 * u);
        artBody(g, cx, 52 * u, 22 * u, myKitChar(), null, Math.PI / 2);
        artMic(g, cx - 18 * u, 70 * u, 30 * u, -0.45, '#ff6b6b'); artMic(g, cx + 2 * u, 72 * u, 30 * u, 0.05, '#ffd23f'); artMic(g, cx + 20 * u, 70 * u, 30 * u, 0.5, '#3ee3b4');
        if (wide) { artMic(g, cx - 36 * u, 78 * u, 28 * u, -0.7, '#5fa8ff'); artMic(g, cx + 38 * u, 78 * u, 28 * u, 0.75, '#c18bff'); }
        break;
      }
      case 'national': {
        artBg(g, W, H, '#e30a17');
        artFlagTR(g, cx + 2 * u, 16 * u, 58 * u, 40 * u);
        artHero(g, cx - 28 * u, 100 * u, 96 * u, Object.assign(myKitChar() || {}, { c1: '#e30a17', c2: '#ffffff', pattern: 'duz' }));
        break;
      }
      case 'derby': {
        const dpl = matchOf(m); const opp = dpl && S ? (dpl.h === S.club ? dpl.a : dpl.h) : findClub(txt.split(myClub ? myClub.name : '§').join(' ')); const o = club(opp);
        artBg(g, W, H, '#e5383b');
        g.save(); g.fillStyle = 'rgba(255,107,107,0.85)'; g.beginPath(); g.moveTo(cx - 4 * u, 0); g.lineTo(cx + 10 * u, 0); g.lineTo(cx + 2 * u, 44 * u); g.lineTo(cx + 12 * u, 44 * u); g.lineTo(cx - 8 * u, 100 * u); g.lineTo(cx - 2 * u, 54 * u); g.lineTo(cx - 12 * u, 54 * u); g.closePath(); g.fill(); g.restore();
        if (myClub) artCrest(g, cx - 34 * u, 50 * u, 48 * u, myClub);
        if (o) artCrest(g, cx + 34 * u, 50 * u, 48 * u, o); else artText(g, '?', cx + 34 * u, 50 * u, 36 * u);
        break;
      }
      case 'season': {
        artBg(g, W, H, myClub && myClub.c1);
        g.save(); g.translate(cx - 26 * u, 50 * u); g.rotate(-0.06);
        g.fillStyle = '#f4f1e8'; g.fillRect(-26 * u, -32 * u, 52 * u, 64 * u); g.fillStyle = '#e5383b'; g.fillRect(-26 * u, -32 * u, 52 * u, 16 * u);
        const y0 = Cr.START_YEAR + (m.season || 1) - 1;
        artText(g, 'SEZON', 0, -24 * u, 7 * u); artText(g, `${y0}`, 0, 0, 15 * u, '#0b2a2a'); artText(g, `–${String(y0 + 1).slice(2)}`, 0, 18 * u, 11 * u, '#0b2a2a');
        g.restore();
        if (myClub) artCrest(g, cx + 30 * u, 46 * u, 48 * u, myClub); else artBall(g, cx + 30 * u, 50 * u, 16 * u);
        break;
      }
      case 'retire': {
        artBg(g, W, H, '#ffd23f');
        g.save(); g.translate(cx + 28 * u, 48 * u); g.fillStyle = '#3b2a1a'; g.fillRect(-28 * u, -36 * u, 56 * u, 72 * u);
        const ch = myKitChar() || { c1: '#888', c2: '#fff' }; g.fillStyle = ch.c1;
        g.beginPath(); g.moveTo(-14 * u, -28 * u); g.lineTo(14 * u, -28 * u); g.lineTo(24 * u, -16 * u); g.lineTo(16 * u, -8 * u); g.lineTo(14 * u, 28 * u); g.lineTo(-14 * u, 28 * u); g.lineTo(-16 * u, -8 * u); g.lineTo(-24 * u, -16 * u); g.closePath(); g.fill();
        artText(g, String((S && S.p.char && S.p.char.number) || 10), 0, 4 * u, 20 * u, lumOf(ch.c1) > 0.6 ? '#111' : '#fff');
        g.restore();
        artHero(g, cx - 28 * u, 100 * u, 94 * u, myKitChar(), 'happy');
        break;
      }
      case 'birthday': {
        artBg(g, W, H, '#c18bff'); artConfetti(g, W, H, R, wide ? 60 : 30);
        g.save(); g.fillStyle = '#f4f1e8'; rr(g, cx + 6 * u, 50 * u, 46 * u, 30 * u, 3 * u); g.fill(); g.fillStyle = '#ff6b6b'; g.fillRect(cx + 6 * u, 60 * u, 46 * u, 5 * u);
        for (let i = 0; i < 4; i++) { g.fillStyle = '#5fa8ff'; g.fillRect(cx + 13 * u + i * 10 * u, 38 * u, 3 * u, 12 * u); g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(cx + 14.5 * u + i * 10 * u, 34 * u, 2 * u, 3.4 * u, 0, 0, 7); g.fill(); }
        g.restore();
        artBody(g, cx - 28 * u, 56 * u, 24 * u, myKitChar(), 'happy', 0);
        break;
      }
      case 'card': {
        artBg(g, W, H, '#c18bff');
        const keys = newsCards(S);
        for (let i = 0; i < 3; i++) {
          g.save(); g.translate(cx + (i - 1) * 24 * u, 54 * u); g.rotate((i - 1) * 0.22);
          g.fillStyle = i === 1 ? '#ffd23f' : '#f4f1e8'; rr(g, -15 * u, -22 * u, 30 * u, 44 * u, 3 * u); g.fill();
          g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.8 * u; g.stroke();
          TP.Icons.draw(g, keys[i], 0, -2 * u, 19 * u);
          g.restore();
        }
        break;
      }
      case 'manager': {
        artBg(g, W, H, '#3ee3b4');
        g.save(); g.fillStyle = '#145c47'; rr(g, cx - 6 * u, 14 * u, 58 * u, 62 * u, 3 * u); g.fill(); g.strokeStyle = '#d9d2c0'; g.lineWidth = 2 * u; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 0.7 * u; g.beginPath(); g.moveTo(cx + 23 * u, 14 * u); g.lineTo(cx + 23 * u, 76 * u); g.stroke(); g.beginPath(); g.arc(cx + 23 * u, 45 * u, 8 * u, 0, 7); g.stroke();
        g.lineWidth = 0.9 * u; g.strokeStyle = '#fff';
        for (const [px, py] of [[4, 28], [10, 58], [34, 36]]) { g.beginPath(); g.arc(cx + px * u, py * u, 2.6 * u, 0, 7); g.stroke(); }
        g.strokeStyle = '#ffd23f'; for (const [px, py] of [[16, 40], [40, 60], [44, 26]]) { g.beginPath(); g.moveTo(cx + (px - 2.4) * u, (py - 2.4) * u); g.lineTo(cx + (px + 2.4) * u, (py + 2.4) * u); g.moveTo(cx + (px + 2.4) * u, (py - 2.4) * u); g.lineTo(cx + (px - 2.4) * u, (py + 2.4) * u); g.stroke(); }
        g.beginPath(); g.moveTo(cx + 6 * u, 30 * u); g.quadraticCurveTo(cx + 22 * u, 20 * u, cx + 32 * u, 34 * u); g.stroke();
        g.restore();
        artBody(g, cx - 32 * u, 58 * u, 22 * u, { c1: '#20262c', c2: '#3b444d', pattern: 'duz', number: 0, eyes: 'normal', hair: 'kisa', hairColor: '#6b6b6b', acc: 'yok', name: 'Hoca' }, null, 0);
        break;
      }
      case 'social': {
        artBg(g, W, H, '#5fa8ff');
        g.save(); g.translate(cx + 18 * u, 50 * u); g.rotate(0.08);
        g.fillStyle = '#111820'; rr(g, -20 * u, -40 * u, 40 * u, 80 * u, 6 * u); g.fill(); g.fillStyle = '#e8eef2'; rr(g, -17 * u, -34 * u, 34 * u, 66 * u, 3 * u); g.fill();
        artText(g, '♥', 0, -8 * u, 20 * u, '#ff4d6d'); artText(g, String(10 + Math.floor(R() * 990)) + 'B', 0, 12 * u, 7 * u, '#111820');
        g.restore();
        artBody(g, cx - 30 * u, 56 * u, 22 * u, myKitChar(), 'happy', 0);
        break;
      }
      case 'trial': {
        artBg(g, W, H); artPitch(g, W, H);
        for (let i = 0; i < 5; i++) { const x = cx - 40 * u + i * 20 * u, y = 70 * u + (i % 2) * 8 * u; g.fillStyle = '#ff8a1f'; g.beginPath(); g.moveTo(x, y - 9 * u); g.lineTo(x + 4 * u, y); g.lineTo(x - 4 * u, y); g.closePath(); g.fill(); }
        artBody(g, cx - 10 * u, 42 * u, 18 * u, myKitChar(), null, 0); artBall(g, cx + 14 * u, 50 * u, 6 * u);
        g.save(); g.fillStyle = '#c8a46a'; g.translate(cx + 40 * u, 40 * u); g.rotate(0.12); g.fillRect(-12 * u, -16 * u, 24 * u, 32 * u); g.fillStyle = '#f4f1e8'; g.fillRect(-10 * u, -12 * u, 20 * u, 26 * u);
        g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i < 5; i++) g.fillRect(-8 * u, -8 * u + i * 4.6 * u, 16 * u, 1.2 * u); g.restore();
        break;
      }
      case 'club': {
        const k = club(findClub(txt)) || myClub;
        artBg(g, W, H, k && k.c1);
        g.save(); g.fillStyle = 'rgba(4,20,22,0.7)'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, 66 * u); g.quadraticCurveTo(cx, 40 * u, W, 66 * u); g.lineTo(W, H); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 40; i++) { g.fillRect(i * W / 40, 70 * u + Math.abs(i - 20) * 0.6 * u, W / 80, 30 * u); } g.restore();
        for (const lx of [cx - 60 * u, cx + 60 * u]) { g.fillStyle = '#20262c'; g.fillRect(lx - 0.8 * u, 18 * u, 1.6 * u, 50 * u); g.fillStyle = '#e8eef2'; g.fillRect(lx - 7 * u, 12 * u, 14 * u, 7 * u); }
        if (k) artCrest(g, cx, 42 * u, 50 * u, k); else artBall(g, cx, 42 * u, 16 * u);
        break;
      }
      default: {
        artBg(g, W, H);
        g.save(); g.translate(cx, 52 * u); g.rotate(-0.05);
        g.fillStyle = '#d9d4c5'; g.fillRect(-36 * u, -30 * u, 72 * u, 62 * u); g.fillStyle = '#f4f1e8'; g.fillRect(-38 * u, -34 * u, 72 * u, 62 * u);
        artText(g, 'TOPARLAK SPOR', -2 * u, -26 * u, 7 * u, '#0b2a2a');
        g.fillStyle = '#0b2a2a'; g.fillRect(-34 * u, -21 * u, 64 * u, 0.8 * u);
        g.fillStyle = '#9aa5b1'; g.fillRect(-34 * u, -17 * u, 30 * u, 22 * u);
        g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i < 6; i++) g.fillRect(0, -17 * u + i * 4 * u, 30 * u, 1.3 * u); for (let i = 0; i < 4; i++) g.fillRect(-34 * u, 9 * u + i * 4 * u, 64 * u, 1.3 * u);
        g.restore();
      }
    }
    artTag(g, tag, 5 * u, 6 * u, u, kind === 'injury' || kind === 'releg' || kind === 'derby' ? '#ff6b6b' : kind === 'national' ? '#ffffff' : '#ffd23f', kind === 'injury' || kind === 'releg' || kind === 'derby' ? '#fff' : kind === 'national' ? '#c00812' : '#1a1405');
    // ince alt şerit (gazete kesiği)
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, H - Math.max(2, u * 0.8), W, Math.max(2, u * 0.8));
  }
  function newsCards(S) {
    const cards = (S?.p.cards?.length ? S.p.cards : TP.ABILITY_KEYS).slice(-3);
    return [0, 1, 2].map(i => TP.ABILITIES[cards[i]] ? cards[i] : 'star');
  }
  function artURL(m, sz) {
    const size = ART_SIZES[sz] || ART_SIZES.th;
    const cache = artCache(size), key = m.id + '|' + m.season;
    if (cache.has(key)) return cache.get(key);
    if (typeof document === 'undefined') return BLANK;
    const kind = newsKind(m);
    if (kind === 'card' && !TP.Icons.ready(newsCards(C().state()))) return null;
    const { width: W, height: H, limit } = size;
    const cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H;
    const g = cvs.getContext('2d'); if (!g) return BLANK;
    let url = BLANK;
    try { drawNewsArt(g, W, H, m, kind); url = cvs.toDataURL('image/png'); }
    catch (e) { console.warn('[kariyer haber görseli]', e); }
    const fontsOk = !document.fonts || !document.fonts.check || document.fonts.check('900 20px Rubik');
    if (fontsOk) { cache.set(key, url); if (cache.size > limit) cache.delete(cache.keys().next().value); }
    return url;
  }
  // liste/detay için <img>: önbellekteyse hemen, değilse fillArts() doldurur
  function artImg(m, sz, cls) {
    const src = (sz === 'hd' ? artURL(m, sz) : artCache(ART_SIZES[sz]).get(m.id + '|' + m.season)) || BLANK;
    return `<img class="ka-art ka-art-${sz} ${cls || ''}" src="${src}" alt="" data-art="${m.id}" data-sz="${sz}"${src === BLANK ? ' data-pending="1"' : ''}>`;
  }
  let artTimer = 0;
  function fillArts() {
    const r = $root(); if (!r || artTimer) return;
    const step = () => {
      artTimer = 0;
      const imgs = r.querySelectorAll('img[data-pending]'); if (!imgs.length || !C() || !C().active()) return;
      const box = C().inbox(); const t0 = performance.now();
      for (const im of imgs) {
        const m = box.find(x => x.id === +im.dataset.art);
        const src = m ? artURL(m, im.dataset.sz) : null;
        if (m && src === null) continue;
        im.removeAttribute('data-pending');
        if (src) im.src = src;
        if (performance.now() - t0 > 12) break;
      }
      if (r.querySelector('img[data-pending]')) artTimer = requestAnimationFrame(step);
    };
    artTimer = requestAnimationFrame(step);
  }


  Object.assign(K, { ART, ART_SIZES, BLANK, FROMSRC, KIND_TAG, artCache, clubIndex, findClub, matchOf, newsKind, rng,
    hexA, lumOf, rr, font, artBg, artPitch, crestPath, artCrest, artBody, artHero, artTag, artText, artTrophy,
    artConfetti, artBall, artMic, artFlagTR, artCross, artArrow, myKitChar, drawNewsArt, newsCards, artURL, artImg,
    fillArts });
})();
