// TOPARLAK — KARİYER MODU ekranları (#careerScreen içinde)
//
// PUBLIC API (TP.CareerUI)
//   open()  : kariyer ekranını açar (kayıt slotları; aktif kariyer varsa merkez)
//   back()  : bir üst seviyeye döner; en üstteyse (slot seçimi) false döner → main.js ana menüye döner
//   render(): mevcut görünümü yeniden çizer
// Bağımlılıklar: TP.Career (mantık), TP.App (show/toMenu/toast/drawChar/mainChar/editChar/playCareerMatch — yoksa korumalı)
(function () {
  'use strict';
  const TP = window.TP = window.TP || {};
  const C = () => TP.Career;
  const APP = () => TP.App || null;
  const $root = () => document.getElementById('careerScreen');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sfx = (ok) => { try { const A = TP.Audio; if (A) ok ? A.uiOk() : A.ui(); } catch (e) {} };
  function toast(m, ms) { const A = APP(); if (A && A.toast) A.toast(m, ms); else console.log('[kariyer]', m); }

  // ---------------------------------------------------------------- UI durumu
  const ui = {
    view: 'slots',     // slots | wizard | trials | signing | hub | prematch | post | ceremony | retired
    tab: 'home',
    wiz: null,         // { name, pos, char }
    post: null,        // son maç raporu
    cer: null,         // sezon sonu töreni
    modal: null,       // { html }
    inboxSel: null, offerSel: null, tableSel: null, trialRes: null,
  };
  // ---------------------------------------------------------------- EKLENTİ UI API'si
  // TP.CareerUI.ext.tab(id, name, renderFn, { before })   → hub'a yeni sekme (renderFn() html döner)
  // TP.CareerUI.ext.slot(name, fn)   name: home | player | career | prematch | post | ceremony | retired | band  → fn(ctx) html (ilgili ekrana eklenir)
  // TP.CareerUI.ext.action(name, fn) → data-a="name" düğmelerine eylem (fn(button, event))
  // TP.CareerUI.ext.view(name, fn)   → tam ekran özel görünüm (go(name) ile açılır)
  // yardımcılar: TP.CareerUI.h = { esc, fact, bar, meter, badge, hero, avatar, topbar, empty, M, teamLine, cv }
  const UIX = { tabs: [], slots: {}, views: {} };
  function extSlot(name, ctx) {
    return (UIX.slots[name] || []).map(f => { try { return f(ctx) || ''; } catch (e) { console.error('[kariyer UI eklentisi ' + name + ']', e); return ''; } }).join('');
  }
  function injectEnd(html, extra) { if (!extra) return html; const i = html.lastIndexOf('</main>'); return i < 0 ? html + extra : html.slice(0, i) + extra + html.slice(i); }
  const TABS = [
    ['home', 'Ana Sayfa'], ['player', 'Oyuncum'], ['train', 'Antrenman'], ['cal', 'Takvim'], ['table', 'Puan Durumu'],
    ['inbox', 'Gelen Kutusu'], ['transfer', 'Transfer & Sözleşme'], ['life', 'Yaşam Tarzı'], ['career', 'Kariyer'],
  ];

  // ---------------------------------------------------------------- çizim yardımcıları
  let kits = [], loopOn = false;
  function kitChar(c, num) {
    return { name: '', c1: c.c1 || '#888888', c2: c.c2 || '#ffffff', pattern: c.pattern || 'duz', number: num || 0, eyes: 'normal', hair: 'yok', hairColor: '#1b1b1b', acc: 'yok', ability: 'roket' };
  }
  function meChar() {
    const S = C().state(); if (!S) return null;
    const ch = Object.assign({}, S.p.char, { name: S.p.name });
    if (S.club) { const k = C().club(S.club); ch.c1 = k.c1; ch.c2 = k.c2; ch.pattern = k.pattern; }
    return ch;
  }
  // canvas işaretleyiciler: data-k = kits[] indeksi; data-live = her karede tekrar çiz
  function cv(ch, cls, opt, live) { kits.push({ ch, opt: opt || {} }); return `<canvas class="${cls || ''}" data-k="${kits.length - 1}"${live ? ' data-live="1"' : ''}></canvas>`; }
  // kulüp arması (TP.Crest; yoksa eski forma-karakter rozeti). Tablo satırı gibi eksik nesneler kulüp verisiyle tamamlanır.
  function fullClub(c) {
    if (!c) return c;
    if (c.id != null && (c.prestige == null || !c.c1)) { try { const k = C() && C().club(c.id); if (k && k.c1) return Object.assign({}, k, c.c1 ? { c1: c.c1, c2: c.c2 || k.c2 } : {}); } catch (e) {} }
    return c;
  }
  function badge(c, cls) {
    if (!c) return '';
    if (TP.Crest) return cv(fullClub(c), 'ka-badge ka-crest ' + (cls || ''), { crest: true });
    return cv(kitChar(c), 'ka-badge ' + (cls || ''), { still: true, look: 0, scale: 0.34, noShadow: true });
  }
  function avatar(ch, cls, opt) { return cv(ch, 'ka-avatar ' + (cls || ''), Object.assign({ scale: 0.3 }, opt || {}), true); }
  // büyük portre: tam boy animasyonlu futbolcu (TP.drawHero), yoksa drawChar
  function hero(ch, cls, opt) { return cv(ch, 'ka-hero ' + (cls || ''), Object.assign({ hero: true, scale: 0.3 }, opt || {}), true); }
  function drawOne(el) {
    const k = kits[+el.dataset.k]; if (!k || !k.ch) return;
    if (k.opt.crest && TP.Crest) {
      try {
        const css = Math.round(el.clientWidth || el.clientHeight || 30), dpr = Math.min(3, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
        const px = Math.round(css * dpr);
        if (el.width !== px || el.height !== px) { el.width = px; el.height = px; }
        const g = el.getContext('2d'), src = TP.Crest.canvas(k.ch, px, css);
        g.clearRect(0, 0, px, px); if (src) g.drawImage(src, 0, 0); else TP.Crest.draw(g, px / 2, px / 2, px, k.ch, css);
        return;
      } catch (e) {}
    }
    if (k.opt.hero && typeof TP.drawHero === 'function') { try { TP.drawHero(el, k.ch, { flip: true, zoom: k.opt.zoom || 1.1 }); return; } catch (e) {} }
    const A = APP();
    if (A && A.drawChar) { try { A.drawChar(el, k.ch, k.opt); return; } catch (e) {} }
    // yedek çizim: renkli daire
    const w = el.clientWidth || 40, h = el.clientHeight || 40; el.width = w; el.height = h;
    const g = el.getContext && el.getContext('2d'); if (!g) return;
    g.clearRect(0, 0, w, h); g.fillStyle = k.ch.c1; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * 0.38, 0, 7); g.fill();
    g.lineWidth = Math.max(2, w * 0.06); g.strokeStyle = k.ch.c2; g.stroke();
  }
  function drawAll() { const r = $root(); if (!r) return; r.querySelectorAll('canvas[data-k]').forEach(drawOne); }
  function loop() {
    const r = $root();
    if (!r || r.classList.contains('hidden')) { loopOn = false; return; }
    r.querySelectorAll('canvas[data-live]').forEach(drawOne);
    requestAnimationFrame(loop);
  }
  function startLoop() { if (!loopOn && typeof requestAnimationFrame === 'function') { loopOn = true; requestAnimationFrame(loop); } }

  // ---------------------------------------------------------------- küçük bileşenler
  const M = (n) => C().money(n);
  const rCls = (r) => r == null ? '' : r >= 8 ? 'r-hi' : r >= 7 ? 'r-good' : r >= 6 ? 'r-ok' : 'r-bad';
  const ovrBox = (n, cls) => `<span class="ka-ovr ${cls || ''}"><i>${n}</i></span>`;
  function bar(v, max, cls, label) { const p = Math.max(0, Math.min(100, (v / (max || 100)) * 100)); return `<div class="ka-bar ${cls || ''}"${label ? ` title="${esc(label)}"` : ''}><i style="width:${p.toFixed(1)}%"></i></div>`; }
  function meter(label, v, cls) { return `<div class="ka-meter"><span>${label}</span>${bar(v, 100, cls)}<b>${Math.round(v)}</b></div>`; }
  function formChips(form) { if (!form || !form.length) return '<span class="ka-muted">Henüz maç yok</span>'; return form.map(r => `<span class="ka-fchip ${rCls(r)}">${r.toFixed(1)}</span>`).join(''); }
  function teamLine(c, right) { return `<span class="ka-team ${right ? 'rt' : ''}">${right ? `<b>${esc(c.name)}</b>${badge(c)}` : `${badge(c)}<b>${esc(c.name)}</b>`}</span>`; }
  function topbar(title, sub, extra) {
    return `<header class="ka-top">
      <button class="ka-back" data-a="back" title="Geri (Esc)">← Geri <kbd>Esc</kbd></button>
      <div class="ka-logo"><span class="ka-mark">◆</span><b>KARİYER</b></div>
      <div class="ka-ttl">${title ? `<b>${esc(title)}</b>` : ''}${sub ? `<small>${esc(sub)}</small>` : ''}</div>
      ${extra || ''}
    </header>`;
  }
  function empty(t) { return `<div class="ka-empty">${esc(t)}</div>`; }
  const stars = (n, max) => { n = Math.max(0, Math.min(max || 5, n | 0)); return `<span class="ka-stars" title="Prestij ${n}/${max || 5}">${'★'.repeat(n)}<i>${'★'.repeat((max || 5) - n)}</i></span>`; };

  // ================================================================ HABER GÖRSELLERİ
  // Her haber/mesaj için türüne göre prosedürel bir sahne çizilir (dış görsel yok). Sonuç dataURL olarak
  // kariyere özel önbellekte tutulur; listeler önce boş <img data-art> basar, fillArts() kare kare doldurur.
  const ART = { cache: new Map(), owner: null, clubIdx: null };
  const ART_SZ = { th: [320, 180], hd: [1200, 430] };
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const FROMSRC = { news: 'Toparlak Spor Gazetesi', manager: 'Teknik Direktörün Notu', agent: 'Menajerlik Ajansı', press: 'Basın Toplantısı', event: 'Sosyal Medya', club: 'Kulüp Duyurusu',
    national: 'Milli Takım Bülteni', offer: 'Transfer Masası', award: 'Ödül Töreni', medical: 'Sağlık Ekibi Raporu' };
  const KIND_TAG = { match: 'MAÇ SONUCU', transfer: 'İMZA', rumor: 'SÖYLENTİ', contract: 'SÖZLEŞME', injury: 'SAKATLIK', recover: 'DÖNÜŞ', award: 'ÖDÜL', trophy: 'ŞAMPİYON',
    promo: 'YÜKSELDİK', releg: 'KÜME DÜŞTÜK', press: 'BASIN', national: 'MİLLİ TAKIM', derby: 'DERBİ', season: 'YENİ SEZON', retire: 'VEDA', birthday: 'DOĞUM GÜNÜ',
    card: 'YETENEK KARTI', manager: 'TEKNİK DİREKTÖR', social: 'SOSYAL MEDYA', club: 'KULÜP', trial: 'SEÇMELER', news: 'HABER' };
  function artCache() {
    const S = C() && C().state();
    if (ART.owner !== S) { ART.owner = S; ART.cache.clear(); ART.clubIdx = null; }
    return ART.cache;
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
        const keys = (S && S.p.cards && S.p.cards.length ? S.p.cards : (TP.ABILITY_KEYS || [])).slice(-3);
        for (let i = 0; i < 3; i++) {
          g.save(); g.translate(cx + (i - 1) * 24 * u, 54 * u); g.rotate((i - 1) * 0.22);
          g.fillStyle = i === 1 ? '#ffd23f' : '#f4f1e8'; rr(g, -15 * u, -22 * u, 30 * u, 44 * u, 3 * u); g.fill();
          g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.8 * u; g.stroke();
          const ab = TP.ABILITIES && keys[i] ? TP.ABILITIES[keys[i]] : null;
          artText(g, ab ? ab.icon : '★', 0, -2 * u, 16 * u, '#1a1405');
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
  function artURL(m, sz) {
    const cache = artCache(), key = m.id + '|' + m.season + '|' + sz;
    if (cache.has(key)) return cache.get(key);
    if (typeof document === 'undefined') return BLANK;
    const [W, H] = ART_SZ[sz] || ART_SZ.th;
    const cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H;
    const g = cvs.getContext('2d'); if (!g) return BLANK;
    let url = BLANK;
    try { drawNewsArt(g, W, H, m, newsKind(m)); url = cvs.toDataURL('image/jpeg', 0.86); }
    catch (e) { console.warn('[kariyer haber görseli]', e); }
    const fontsOk = !document.fonts || !document.fonts.check || document.fonts.check('900 20px Rubik');
    if (fontsOk) { cache.set(key, url); if (cache.size > 260) cache.delete(cache.keys().next().value); }
    return url;
  }
  // liste/detay için <img>: önbellekteyse hemen, değilse fillArts() doldurur
  function artImg(m, sz, cls) {
    const cache = artCache(), key = m.id + '|' + m.season + '|' + sz;
    const src = sz === 'hd' ? artURL(m, sz) : (cache.get(key) || BLANK);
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
        im.removeAttribute('data-pending');
        if (m) im.src = artURL(m, im.dataset.sz);
        if (performance.now() - t0 > 12) break;
      }
      if (r.querySelector('img[data-pending]')) artTimer = requestAnimationFrame(step);
    };
    artTimer = requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------- render
  function render() {
    const r = $root(); if (!r) return;
    kits = [];
    let html = '';
    try {
      const Cr = C();
      if (!Cr) html = topbar('Kariyer') + empty('Kariyer modülü yüklenemedi.');
      else html = (UIX.views[ui.view] || { slots: vSlots, wizard: vWizard, trials: vTrials, signing: vSigning, hub: vHub, prematch: vPrematch, post: vPost, ceremony: vCeremony, retired: vRetired }[ui.view] || vSlots)();
    } catch (err) {
      console.error(err);
      html = topbar('Kariyer') + empty('Bir hata oluştu: ' + err.message);
    }
    if (ui.modal) html += `<div class="ka-modal" data-a="modalBg"><div class="ka-mbox" role="dialog">${ui.modal}</div></div>`;
    r.innerHTML = `<div class="ka-root ka-v-${ui.view}">${html}</div>`;
    drawAll(); startLoop(); fillArts();
    if (ui.view === 'hub') takeSnap();
    const f = r.querySelector('[data-autofocus]') || r.querySelector('.ka-mbox .btn.primary') || r.querySelector('.ka-back');
    if (f && f.focus) try { f.focus({ preventScroll: true }); } catch (e) {}
  }
  function go(view, extra) { Object.assign(ui, extra || {}); ui.view = view; ui.modal = null; render(); }
  function modal(html) { ui.modal = html; render(); }
  function closeModal() { ui.modal = null; render(); }
  function confirmBox(title, body, yesAct, yesLabel, data) {
    modal(`<h3>${esc(title)}</h3><p>${esc(body)}</p><div class="ka-row end"><button class="btn ghost" data-a="closeModal">Vazgeç</button><button class="btn primary" data-a="${yesAct}" ${data || ''}>${esc(yesLabel || 'Evet')}</button></div>`);
  }

  // ================================================================ SLOTLAR
  function vSlots() {
    const sl = C().slots();
    return topbar('Kariyer Kayıtları', '3 kayıt yuvası') + `<main class="ka-main"><div class="ka-slots">${sl.map(s => {
      if (!s.exists) return `<div class="ka-slot empty"><div class="ka-slot-n">YUVA ${s.n}</div><div class="ka-slot-plus">+</div><button class="btn primary" data-a="newCareer" data-n="${s.n}">Yeni Kariyer</button></div>`;
      const m = s.sum;
      return `<div class="ka-slot">
        <div class="ka-slot-n">YUVA ${s.n}${m.retired ? ' · <em>EMEKLİ</em>' : ''}</div>
        ${s.char ? hero(s.char, 'ka-slot-av') : ''}
        <div class="ka-slot-name">${esc(m.name)}</div>
        <div class="ka-slot-meta">${ovrBox(m.ovr)}<span>${esc(m.pos)} · ${m.age} yaş</span></div>
        <div class="ka-slot-club">${esc(m.club)}</div>
        <div class="ka-muted">${m.year}-${String(m.year + 1).slice(2)} · ${m.season}. sezon</div>
        <div class="ka-row"><button class="btn primary" data-a="loadSlot" data-n="${s.n}">${m.retired ? 'Özeti Gör' : 'Devam Et'}</button><button class="btn ghost small" data-a="delSlot" data-n="${s.n}">Sil</button></div>
      </div>`;
    }).join('')}</div>
    <p class="ka-muted center">Kariyerin her hafta otomatik kaydedilir. Esc ile ana menüye dönebilirsin.</p></main>`;
  }

  // ================================================================ SİHİRBAZ
  function vWizard() {
    const w = ui.wiz; const P = C().POS;
    const preview = (pos) => { const b = P[pos].base; return C().ATTRS.map(k => `<span><small>${C().ATTR_SHORT[k]}</small><b>${b[k]}</b></span>`).join(''); };
    return topbar('Yeni Kariyer', 'Oyuncunu yarat') + `<main class="ka-main"><div class="ka-wiz">
      <div class="ka-wiz-look">
        ${hero(Object.assign({}, w.char, { name: w.name }), 'ka-wiz-av')}
        <div class="ka-row center"><button class="btn small" data-a="wizEdit">🎨 Görünümü Düzenle</button><button class="btn ghost small" data-a="wizMain">Menü karakterini kullan</button></div>
      </div>
      <div class="ka-wiz-form">
        <label class="ka-lbl">OYUNCU ADI</label>
        <input id="crName" class="ka-input" maxlength="14" value="${esc(w.name)}" placeholder="Adın" data-autofocus>
        <label class="ka-lbl">MEVKİ</label>
        <div class="ka-pos">${['FW', 'MF', 'DF'].map(p => `<button class="ka-posbtn ${w.pos === p ? 'on' : ''}" data-a="wizPos" data-p="${p}">
          <b>${p}</b><span>${P[p].name}</span><div class="ka-posattr">${preview(p)}</div></button>`).join('')}</div>
        <p class="ka-muted">16 yaşında, ~47 genel güçle başlarsın. Antrenman, maç notları ve gelişim puanlarıyla potansiyeline doğru büyürsün.
          İlk yetenek kartın karakterinin yeteneği olur: <b>${esc((TP.ABILITIES && TP.ABILITIES[w.char.ability] || {}).name || '—')}</b>.</p>
        <div class="ka-row end"><button class="btn primary big-go" data-a="wizStart">Seçmelere Git →</button></div>
      </div>
    </div></main>`;
  }

  // ================================================================ SEÇMELER
  const TRIAL_TXT = {
    drill: { name: 'Şut Testi (45 sn)', desc: 'Karşında sadece kaleci var. 45 saniyede ne kadar gol atarsan puanın o kadar yüksek olur: her gol 9 puan (en fazla 50).' },
    match: { name: '3v3 Seçme Maçı', desc: 'Diğer adaylarla karışık takımlarda kısa bir 3v3 maç. Gözlemciler oyununu izler; maç notun puana çevrilir (en fazla 50).' },
  };
  function vTrials() {
    const list = C().trialList();
    const allDone = list.every(t => t.done);
    const total = list.reduce((a, t) => a + (t.done ? t.score : 0), 0);
    return topbar('Seçmeler', 'Bölgesel amatör kulüpler seni izliyor') + `<main class="ka-main"><div class="ka-trials">
      <div class="ka-trial-intro">${hero(meChar(), 'ka-trial-av')}<div><h2>SEÇME GÜNÜ</h2><p>Gözlemciler iki testte seni puanlayacak (toplam 100 puan). Ne kadar iyi olursan o kadar iyi kulüpler teklif yapar; 78+ puan 3. Lig kapısını bile açabilir.</p>
        <div class="ka-facts">${fact('Toplam', total + '/100')}${fact('Tamamlanan', list.filter(t => t.done).length + '/' + list.length)}</div></div></div>
      <div class="ka-trial-list">${list.map((t, i) => { const tx = TRIAL_TXT[t.id] || { name: t.name, desc: t.desc }; return `<div class="ka-trial ${t.done ? 'done' : ''}">
        <div class="ka-trial-ic">${t.icon}</div>
        <div class="ka-trial-txt"><b>${i + 1}. ${esc(tx.name)}</b><small>${esc(tx.desc)}</small></div>
        ${t.done ? `<div class="ka-trial-score"><b>${t.score}</b><small>/50 · ${esc(t.text)}</small></div>`
        : `<div class="ka-col"><button class="btn primary" data-a="trialPlay" data-i="${i}">▶ Oyna</button><button class="btn ghost small" data-a="trialSim" data-i="${i}">Simüle Et</button></div>`}
      </div>`; }).join('')}</div>
      <p class="ka-muted"><b>Oyna</b>: testi kendin oynarsın, puanı performansın belirler. <b>Simüle Et</b>: sonucu bilgisayar senin özelliklerine göre hesaplar (maçta en fazla 34 puan) — hızlıdır ama genelde daha düşük puan getirir.</p>
      ${allDone ? `<div class="ka-row end"><button class="btn primary big-go" data-a="trialFinish" data-autofocus>Sonuçları Gör →</button></div>` : ''}
    </div></main>`;
  }
  function vSigning() {
    const S = C().state();
    const offs = C().offers();
    return topbar('Teklifler', `Seçme puanın: ${S.trials.score}/100`) + `<main class="ka-main"><div class="ka-sign">
      <h2>${offs.length > 1 ? 'KULÜPLER SENİ İSTİYOR' : 'BİR KAPI AÇILDI'}</h2>
      <p class="ka-muted">Birini seç ve ilk sözleşmeni imzala. Amatör ligde maaş sembolik; asıl ödül forma ve süre.</p>
      <div class="ka-offer-cards">${offs.map(o => offerCard(o, true)).join('')}</div>
    </div></main>`;
  }
  function offerCard(o, big) {
    const c = C().club(o.club), R = C().ROLES;
    return `<div class="ka-ocard">
      <div class="ka-ocard-h">${badge(c, 'lg')}<div><b>${esc(c.name)}</b><small>${esc(C().leagueName(c.league))} · ${esc(c.city || '')}</small></div>${ovrBox(c.rating, 'sm')}</div>
      <div class="ka-facts">${fact('Rol', R[o.role])}${fact('Haftalık', M(o.wage))}${fact('Süre', o.years + ' yıl')}${o.fee ? fact('Bonservis', M(o.fee)) : ''}</div>
      ${o.note ? `<div class="ka-muted">${esc(o.note)}</div>` : ''}
      <div class="ka-row">${big ? `<button class="btn primary" data-a="offerAccept" data-id="${o.id}">İmzala</button>` : ''}
        ${!o.negotiated ? `<button class="btn ghost small" data-a="offerNeg" data-id="${o.id}" data-w="wage">Maaş iste</button><button class="btn ghost small" data-a="offerNeg" data-id="${o.id}" data-w="role">Rol iste</button>` : '<span class="ka-muted">Pazarlık yapıldı</span>'}</div>
    </div>`;
  }
  function fact(l, v) { return `<div class="ka-fact"><small>${esc(l)}</small><b>${esc(v)}</b></div>`; }

  // ================================================================ MERKEZ (HUB)
  function vHub() {
    const Cr = C(), S = Cr.state(), p = Cr.player();
    const clubC = S.club ? Cr.club(S.club) : null;
    const un = Cr.unread();
    const allTabs = TABS.slice(); for (const t of UIX.tabs) { const i = t.before ? allTabs.findIndex(x => x[0] === t.before) : -1; if (i >= 0) allTabs.splice(i, 0, [t.id, t.name]); else allTabs.push([t.id, t.name]); }
    // iki katmanlı menü: üstte grup, altta grubun sekmeleri (eklenti sekmeleri gruplara dağılır)
    const GROUP_OF = { home: 'kulup', cal: 'kulup', table: 'kulup', inbox: 'kulup', rival: 'kulup',
      player: 'oyuncu', train: 'oyuncu', cxtraits: 'oyuncu', cxstyle: 'oyuncu', cxcoop: 'oyuncu',
      transfer: 'kariyer', cxsponsor: 'kariyer', life: 'kariyer', career: 'kariyer', cxtrophy: 'kariyer' };
    const GROUPS = [['kulup', 'Kulüp'], ['oyuncu', 'Oyuncu'], ['kariyer', 'Kariyer']];
    const grpOf = (id) => GROUP_OF[id] || (UIX.tabs.find(t => t.id === id) || {}).group || 'kariyer';
    const curG = grpOf(ui.tab);
    const firstOf = (g) => (allTabs.find(t => grpOf(t[0]) === g) || ['home'])[0];
    const gDot = (g) => { let n = 0; if (g === 'kulup') n += un; if (g === 'kariyer') n += Cr.offers().length; return n ? `<i class="ka-dot${g === 'kariyer' ? ' y' : ''}">${n}</i>` : ''; };
    const groups = GROUPS.map(([g, nm]) => `<button class="ka-grp ${g === curG ? 'on' : ''}" data-a="tab" data-t="${g === curG ? ui.tab : firstOf(g)}">${nm}${gDot(g)}</button>`).join('');
    const tabs = allTabs.filter(([id]) => grpOf(id) === curG).map(([id, nm]) => `<button class="ka-tab ${ui.tab === id ? 'on' : ''}" data-a="tab" data-t="${id}">${nm}${id === 'inbox' && un ? `<i class="ka-dot">${un}</i>` : ''}${id === 'transfer' && Cr.offers().length ? `<i class="ka-dot y">${Cr.offers().length}</i>` : ''}</button>`).join('');
    const u = Cr.upcoming();
    const band = `<div class="ka-band">
      ${clubC ? badge(clubC, 'xl') : '<div class="ka-noclub">?</div>'}
      <div class="ka-band-club"><b>${clubC ? esc(clubC.name) : 'KULÜPSÜZ'}</b><small>${clubC ? esc(Cr.leagueName(clubC.league)) : 'Serbest oyuncu'} · ${u ? esc(u.label) : ''}</small></div>
      <div class="ka-band-stats">
        ${fact('Sezon', `${Cr.START_YEAR + S.season - 1}-${String(Cr.START_YEAR + S.season).slice(2)}`)}
        ${fact('Genel', p.ovr)}${fact('Para', M(p.money))}${fact('Moral', p.morale)}${fact('Kondisyon', p.fitness)}
      </div>
      ${extSlot('band', { u })}
      <div class="ka-band-me">${avatar(meChar(), 'ka-band-av')}<div><b>${esc(p.name.toUpperCase())}</b><small>${p.pos} · ${p.age} yaş · Sv ${p.level}</small></div></div>
    </div>`;
    const extTab = UIX.tabs.find(t => t.id === ui.tab);
    let body = extTab ? (() => { try { return extTab.render(); } catch (e) { console.error(e); return empty('Bu bölüm açılamadı.'); } })()
      : ({ home: tHome, player: tPlayer, train: tTrain, cal: tCal, table: tTable, inbox: tInbox, transfer: tTransfer, life: tLife, career: tCareer }[ui.tab] || tHome)();
    if (!extTab && ['home', 'player', 'career'].includes(ui.tab)) body += extSlot(ui.tab, { u });
    return topbar('', '', `<nav class="ka-grps">${groups}</nav><nav class="ka-tabs">${tabs}</nav>`) + band + `<main class="ka-main">${body}</main>`;
  }

  // ---------------- Ana Sayfa
  function tableRowOf(id) {
    try { const c = C().club(id); if (!c || !c.league) return null; const t = C().table(c.league); const r = t.find(x => x.id === id); return r ? { row: r, n: t.length } : null; } catch (e) { return null; }
  }
  const formFm = (f) => (f || []).slice(-5).map(x => `<i class="fm ${x}">${x}</i>`).join('');
  function nextTeam(c, right) {
    const tr = tableRowOf(c.id);
    return `<div class="ka-nx-team ${right ? 'rt' : ''}">${badge(c, 'xxl')}<b>${esc(c.name)}</b>
      <small>${tr ? `${tr.row.pos}. sıra · ${tr.row.pts} puan` : esc(c.city || '')}</small>${tr && tr.row.form && tr.row.form.length ? `<span class="ka-nx-form">${formFm(tr.row.form)}</span>` : ''}</div>`;
  }
  function newsCard(m, big) {
    const Cr = C(), y = Cr.START_YEAR + (m.season || 1) - 1;
    return `<button class="ka-ncard ${big ? 'big' : ''} ${m.read ? '' : 'unread'}" data-a="openMsg" data-id="${m.id}">
      ${artImg(m, 'th')}<span class="ka-ncard-t"><em>${esc(KIND_TAG[newsKind(m)] || 'HABER')}</em><b>${esc(m.title)}</b><small>${esc(Cr.weekLabel(m.wk).split(' · ')[0].replace(/\d{4}/, '').trim())} ${y}-${String(y + 1).slice(2)} · ${esc(FROMSRC[m.type] || 'Mesaj')}</small></span></button>`;
  }
  function tHome() {
    const Cr = C(), S = Cr.state(), p = Cr.player(), u = Cr.upcoming();
    let next = '';
    if (!u) next = empty('Takvim yok.');
    else {
      const plays = u.fx && (u.role === 'start' || u.role === 'sub');
      let acts = '';
      if (u.kind === 'end') acts = `<button class="btn primary big-go" data-a="weekGo" data-autofocus>🏆 Sezon Sonu Törenine Geç</button>`;
      else if (plays) acts = `<button class="btn primary big-go" data-a="prematch" data-autofocus>Maç Önü →</button><button class="btn ghost" data-a="simMatch">Simüle Et</button>`;
      else acts = `<button class="btn primary" data-a="weekGo" data-autofocus>${u.fx ? 'Haftayı Oynat' : 'Haftayı Geç'}</button><button class="btn ghost" data-a="advance">Sıradaki Maça İlerle ⏩</button>`;
      const head = u.fx ? `<div class="ka-nx">${nextTeam(u.home)}
            <div class="ka-nx-mid"><small>${esc(u.compName)}</small><b class="ka-vs">VS</b><small>${esc(u.round)} · ${u.fmt}v${u.fmt}</small></div>
            ${nextTeam(u.away, true)}</div>
          <div class="ka-next-meta"><span class="ka-pill">${u.meSide === 0 ? 'İÇ SAHA' : 'DEPLASMAN'}</span><span class="ka-pill role-${u.role}">${esc(u.roleText)}</span>${u.derby ? '<span class="ka-pill red">DERBİ</span>' : ''}${u.allowDraw === false ? '<span class="ka-pill y">ELEME</span>' : ''}</div>`
        : `<div class="ka-next-none"><b>${esc(u.kindName)}</b><small>${u.role === 'none' ? 'Kulübün yok — Transfer & Sözleşme sekmesinden teklifleri değerlendir.' : 'Bu hafta maçın yok. Antrenman sekmesinden haftalık odağını seç.'}</small></div>`;
      const tint = u.fx ? ` style="--hc:${esc(u.home.c1)};--ac:${esc(u.away.c1)}"` : '';
      next = `<section class="ka-card ka-next ${u.fx ? 'fx' : ''}"${tint}><div class="ka-h">SIRADAKİ · ${esc(u.label)}</div>${head}
        ${u.role === 'inj' ? `<div class="ka-alert">🩺 Sakatsın: ${esc(p.injury.name)} · ${p.injury.weeks} hafta</div>` : ''}
        ${u.role === 'out' ? '<div class="ka-alert">🪑 Teknik direktör seni bu maçın kadrosuna almadı. Antrenmanda ve maçlarda güven kazan.</div>' : ''}
        <div class="ka-row">${acts}</div></section>`;
    }
    const alerts = [];
    const waiting = Cr.inbox().filter(m => m.choices && m.done == null).length;
    if (waiting) alerts.push(`<button class="ka-chip" data-a="tab" data-t="inbox">✉️ ${waiting} mesaj cevap bekliyor</button>`);
    if (Cr.offers().length) alerts.push(`<button class="ka-chip y" data-a="tab" data-t="transfer">✍️ ${Cr.offers().length} teklif masada</button>`);
    if (Cr.windowOpen()) alerts.push('<span class="ka-chip g">🔓 Transfer dönemi açık</span>');
    if (p.dp >= 2) alerts.push(`<button class="ka-chip" data-a="tab" data-t="player">⬆️ ${p.dp} gelişim puanı</button>`);
    if (p.tokens > 0) alerts.push(`<button class="ka-chip" data-a="tab" data-t="player">🃏 ${p.tokens} kart hakkı</button>`);
    const tr = Cr.training();
    alerts.push(`<button class="ka-chip" data-a="tab" data-t="train">${tr.icon || '🏋️'} Antrenman: ${esc(tr.name)}</button>`);
    const news = Cr.inbox().slice(0, 3);
    const lid = Cr.myLeague();
    let mini = '';
    if (lid) {
      const t = Cr.table(lid); const mi = Math.max(0, t.findIndex(r => r.me));
      const from = Math.max(0, Math.min(t.length - 6, mi - 2));
      mini = `<section class="ka-card"><div class="ka-h">${esc(Cr.leagueName(lid))} <button class="ka-link" data-a="tab" data-t="table">Tümü →</button></div>${tableHtml(t.slice(from, from + 6), true)}${zoneLegend(t, true)}</section>`;
    }
    const ss = S.ss;
    const tiles = [['Maç', ss.apps], ['Gol', ss.goals], ['Asist', ss.assists], ['Ort. Not', ss.apps ? (ss.rsum / ss.apps).toFixed(2) : '-'], ['Maçın Adamı', ss.motm || 0], ['Genel', p.ovr]];
    return `<div class="ka-grid home">
      <div class="ka-col">${next}${alerts.length ? `<div class="ka-chips">${alerts.join('')}</div>` : ''}
        <section class="ka-card"><div class="ka-h">BU SEZON</div><div class="ka-tiles">${tiles.map(([l, v]) => `<div><b>${esc(v)}</b><small>${l}</small></div>`).join('')}</div></section>
        <section class="ka-card"><div class="ka-h">SON HABERLER <button class="ka-link" data-a="tab" data-t="inbox">Gelen Kutusu →</button></div>
          ${news.length ? `<div class="ka-ncards">${news.map((m, i) => newsCard(m, i === 0)).join('')}</div>` : empty('Haber yok')}</section>
      </div>
      <div class="ka-col">
        <section class="ka-card ka-mecard"><div class="ka-h">DURUM</div>
          ${meter('Kondisyon', p.fitness, 'g')}${meter('Moral', p.morale, 'y')}${meter('Hoca Güveni', p.trust, 'b')}${meter('Popülerlik', p.fame, 'p')}
          <div class="ka-formrow"><span class="ka-lbl">NOT FORMU</span>${formChips(p.form)}</div>
        </section>
        ${mini}
      </div>
    </div>`;
  }

  // ---------------- Oyuncum
  function tPlayer() {
    const Cr = C(), p = Cr.player(), S = Cr.state();
    const attrs = Cr.ATTRS.map(k => {
      const pr = Math.min(1, (p.prog[k] || 0) / p.need[k]);
      const cost = Cr.attrCost(k), can = Cr.canUpgrade(k);
      return `<div class="ka-attr"><small>${Cr.ATTR_SHORT[k]}</small><b class="${p.attr[k] >= 80 ? 'r-hi' : p.attr[k] >= 70 ? 'r-good' : p.attr[k] >= 60 ? 'r-ok' : ''}">${p.attr[k]}</b>
        ${bar(pr * 100, 100, 'thin')}<button class="ka-plus" data-a="upAttr" data-k="${k}" ${can ? '' : 'disabled'} title="${cost} gelişim puanı">+${cost}</button></div>`;
    }).join('');
    const c = p.contract;
    const slotsHtml = [0, 1, 2].map(i => {
      if (i >= p.slots) return `<div class="ka-slotcard locked"><span>🔒</span><small>${i === 1 ? 'Profesyonel olunca' : 'Üst seviyede (75+ ya da 1. kademe lig)'}</small></div>`;
      const k = p.deck[i]; const ab = k && TP.ABILITIES ? TP.ABILITIES[k] : null;
      return ab ? `<button class="ka-slotcard" data-a="card" data-k="${k}"><span>${ab.icon}</span><b>${esc(ab.name)}</b><small>Çıkar</small></button>` : '<div class="ka-slotcard emptyc"><span>＋</span><small>Boş yuva</small></div>';
    }).join('');
    const keys = TP.ABILITY_KEYS || [];
    const cards = keys.map(k => {
      const ab = TP.ABILITIES[k], have = p.cards.includes(k), inDeck = p.deck.includes(k);
      return `<button class="ka-abcard ${have ? 'have' : 'lock'} ${inDeck ? 'in' : ''}" data-a="${have ? 'card' : 'unlock'}" data-k="${k}" title="${esc(ab.desc)}">
        <span class="ic">${ab.icon}</span><b>${esc(ab.name)}</b><small>${have ? (inDeck ? 'Destede' : 'Desteye ekle') : '🔒 Aç (1 hak)'}</small></button>`;
    }).join('');
    return `<div class="ka-pl">
      <div class="ka-pl-hero">
        ${hero(meChar(), 'ka-pl-av')}
        <div class="ka-pl-id">
          <div class="ka-pl-top"><span class="ka-pl-ovr">${p.ovr}</span><div><span class="ka-postag">${p.pos}</span><span class="ka-flag">🇹🇷</span><h2>${esc(p.name.toUpperCase())}</h2>
            <small>${esc(p.posName)} · Potansiyel ${p.pot[0]}-${p.pot[1]} · Zirve ${p.peak}</small></div></div>
          <div class="ka-icons"><span title="Seviye">⭐ Sv ${p.level}</span><span title="Gelişim puanı">⬆️ ${p.dp} GP</span><span title="Kart hakkı">🃏 ${p.tokens}</span><span title="Takipçi">👥 ${fmtK(p.followers)}</span>${p.injury ? `<span class="red">🩺 ${esc(p.injury.name)} (${p.injury.weeks} hf)</span>` : ''}${p.nat.caps ? `<span>🇹🇷 ${p.nat.caps} maç</span>` : ''}</div>
          <div class="ka-facts lg">${fact('Yaş', p.age)}${fact('Piyasa Değeri', M(p.value))}${fact('Haftalık Maaş', c ? M(c.wage) : '—')}${fact('Serbest Kalma', c && c.clause ? M(c.clause) : '—')}</div>
          <div class="ka-xp"><span>Seviye ${p.level}</span>${bar(p.xp, p.xpNeed, 'y')}<small>${p.xp}/${p.xpNeed} XP</small></div>
          <div class="ka-attrs">${attrs}</div>
          <p class="ka-muted">Her seviyede 3 gelişim puanı (GP) kazanırsın. Özellik yükseldikçe maliyet artar; genel güç potansiyelini aşamaz. Çubuklar antrenmandan gelen ilerlemedir.</p>
        </div>
      </div>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">ÖZELLİK PROFİLİ</div><div class="ka-radar-w">${radarSvg(p)}
          <div class="ka-wlist"><div class="ka-lbl">${esc(p.posName)} İÇİN ÖNEMİ</div>${Cr.ATTRS.slice().sort((a, b) => (Cr.POS[p.pos].w[b] || 0) - (Cr.POS[p.pos].w[a] || 0)).map(k => `<div class="ka-meter"><span>${Cr.ATTR_NAMES[k]}</span>${bar((Cr.POS[p.pos].w[k] || 0) * 100, 35, 'thin')}<b>%${Math.round((Cr.POS[p.pos].w[k] || 0) * 100)}</b></div>`).join('')}
          <p class="ka-muted">Genel gücün bu ağırlıklarla hesaplanır: önemli özellikleri geliştirmek genel gücü daha çok artırır.</p></div></div></section>
        <section class="ka-card"><div class="ka-h">BU SEZON · ${esc(S.club ? Cr.clubName(S.club) : 'KULÜPSÜZ')}</div>
          <div class="ka-tiles">${[['Maç', S.ss.apps], ['Gol', S.ss.goals], ['Asist', S.ss.assists], ['Ort. Not', S.ss.apps ? (S.ss.rsum / S.ss.apps).toFixed(2) : '-'], ['Maçın Adamı', S.ss.motm || 0], ['Milli Maç', p.nat.caps || 0]].map(([l, v]) => `<div><b>${esc(v)}</b><small>${l}</small></div>`).join('')}</div>
          <div class="ka-formrow"><span class="ka-lbl">SON 5 MAÇ NOTU</span>${formChips(p.form)}</div>
          ${meter('Kondisyon', p.fitness, 'g')}${meter('Moral', p.morale, 'y')}${meter('Popülerlik', p.fame, 'p')}</section>
      </div>
      <section class="ka-card"><div class="ka-h">YETENEK DESTESİ · ${p.deck.length}/${p.slots} yuva · ${p.tokens} kart hakkı</div>
        <div class="ka-deck">${slotsHtml}</div>
        <div class="ka-abgrid">${cards}</div>
        <p class="ka-muted">Kart hakkı: her 4 seviyede, kupa ve ödüllerde kazanılır.</p></section>
    </div>`;
  }
  // altıgen özellik grafiği (SVG)
  function radarSvg(p) {
    const Cr = C(), K = Cr.ATTRS, n = K.length, cx = 110, cy = 105, R = 78;
    const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * Math.max(0, Math.min(1, v)); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
    const ring = (f) => K.map((k, i) => pt(i, f).map(x => x.toFixed(1)).join(',')).join(' ');
    const val = (k) => Math.max(0, (p.attr[k] - 20) / 79);
    const poly = K.map((k, i) => pt(i, val(k)).map(x => x.toFixed(1)).join(',')).join(' ');
    const pot = K.map((k, i) => pt(i, Math.min(1, val(k) + (p.prog[k] || 0) / (p.need[k] || 1) / 79)).map(x => x.toFixed(1)).join(',')).join(' ');
    return `<svg class="ka-radar" viewBox="0 0 220 210" role="img" aria-label="Özellik grafiği">
      ${[0.25, 0.5, 0.75, 1].map(f => `<polygon points="${ring(f)}" class="rg"/>`).join('')}
      ${K.map((k, i) => { const [x, y] = pt(i, 1); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="rg"/>`; }).join('')}
      <polygon points="${pot}" class="pv"/><polygon points="${poly}" class="pl"/>
      ${K.map((k, i) => { const [x, y] = pt(i, 1.2); const [vx, vy] = pt(i, val(k)); return `<circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="3" class="dt"/><text x="${x.toFixed(1)}" y="${(y + 1).toFixed(1)}" class="lb">${Cr.ATTR_SHORT[k]}</text><text x="${x.toFixed(1)}" y="${(y + 12).toFixed(1)}" class="vl">${p.attr[k]}</text>`; }).join('')}
    </svg>`;
  }
  const fmtK = (n) => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'B' : String(n);

  // ---------------- Antrenman
  // Antrenman bilgileri (career.js weekly() ile aynı formüller — değişirse burayı güncelle)
  const TR_TXT = {
    shoot: 'Kaleye şut çalışması. Şut özelliğin gelişir: daha sert ve daha isabetli vuruşlar.',
    pass: 'Takım arkadaşınla paslaşma çalışması. Pas ve Dripling birlikte gelişir (iki özelliğe bölündüğü için her biri biraz daha yavaş ilerler).',
    speed: 'Kısa sprintler ve çeviklik. Hız özelliğin gelişir: topa ve rakibe önce yetişirsin.',
    gym: 'Kuvvet salonu. Fizik özelliğin gelişir: omuz omuza mücadelede kolay düşmezsin.',
    cardio: 'Uzun koşu ve interval. Dayanıklılık gelişir: maçta daha geç yorulur, haftalık kondisyonun daha hızlı dolar.',
    rest: 'Yükü azaltırsın. Özellik gelişmez ama kondisyonun ekstra +10 toparlanır ve az da olsa XP (+8) kazanırsın.',
  };
  const MINI = {
    shoot: { name: 'Şut Antrenmanı', icon: '🎯', short: 'Şut Antrenmanı (45 sn)',
      desc: 'Karşında sadece kaleci var. Ne kadar gol atarsan o kadar fazla gelişirsin: her gol 1 puan.' },
    pass: { name: 'Pas Antrenmanı', icon: '🔁', short: 'Pas Antrenmanı (45 sn)',
      desc: 'Takım arkadaşınla birlikte kaleciye karşı oynarsın. Pasla gelen gol 2 puan, tek başına attığın gol 1 puan, arkadaşının senin pasınla attığı gol 1 puan.' },
    speed: { name: 'Sürat Antrenmanı', icon: '⚡', short: 'Sürat Antrenmanı (40 sn)',
      desc: 'Sırayla çıkan turuncu konilere koş. Her koni puan getirir, 2 saniyenin altında vardığın koniler ekstra puan verir. Koşu barını bitirme!' },
    power: { name: 'Kuvvet Antrenmanı', icon: '💪', short: 'Kuvvet Antrenmanı (40 sn): Topu Koru',
      desc: 'Bir defansçı topu senden almaya çalışır. Topu ne kadar uzun ayağında tutarsan ve kaptırınca ne kadar çabuk geri alırsan o kadar çok puan alırsın.' },
    cardio: { name: 'Dayanıklılık Antrenmanı', icon: '🫀', short: 'Dayanıklılık Antrenmanı (60 sn): Mekik',
      desc: 'Sahanın iki ucundaki koniler arasında mekik koş. Her mekik puan getirir; koşu barın tükenirse puan kaybedersin.' },
  };
  const miniOf = (tr) => tr && tr.drill ? (MINI[tr.drill] || { name: tr.name + ' Antrenmanı', icon: '🎮', short: tr.name + ' Antrenmanı', desc: 'Kısa bir beceri oyunu: ne kadar çok puan toplarsan o kadar fazla gelişirsin.' }) : null;
  const pctTxt = (v) => '%' + (Math.round(v * 10) / 10).toString().replace('.', ',');
  const xTxt = (v) => '×' + v.toFixed(2).replace('.', ',');
  function trainCalc(tr, bonus) {
    const Cr = C(), S = Cr.state(), p = Cr.player(), fx = p.perkFx || {};
    const xm = fx.xpMult || 0, age = S.p.age;
    const ageF = age < 19 ? 1.3 : age < 22 ? 1.15 : age < 26 ? 1.0 : age < 30 ? 0.8 : age < 33 ? 0.55 : 0.35;
    const fitF = p.fitness > 45 ? 1 : 0.5;
    const attrs = (tr && tr.attrs) || [];
    if (!attrs.length) return { rest: true, xp: 8, fit: 10, per: [], ageF, fitF, inj: 0 };
    const g = 34 * (1 + xm) * bonus * ageF * fitF * (attrs.length > 1 ? 0.62 : 1);
    const inj = 0.5 * Math.max(0.2, 1 + (fx.injuryMult || 0)) * (p.fitness < 50 ? 2 : 1);
    return { g, xp: Math.round(30 * (1 + xm) * bonus), fit: -4, inj, ageF, fitF,
      per: attrs.map(k => { const need = p.need[k] || 1, cur = p.prog[k] || 0; return { k, need, cur, pct: g / need * 100, from: Math.min(100, cur / need * 100), to: Math.min(100, (cur + g) / need * 100), lvl: cur + g >= need, weeks: Math.max(1, Math.ceil((need - cur) / g)) }; }) };
  }
  function takeSnap() { try { if (!C().active()) return; const p = C().player(); ui.snap = { attr: Object.assign({}, p.attr), prog: Object.assign({}, p.prog), need: Object.assign({}, p.need) }; } catch (e) {} }
  function trainDiff() {
    const s = ui.snap; if (!s || !C().active()) return [];
    const p = C().player(), out = [];
    for (const k of C().ATTRS) {
      const a0 = s.attr[k], a1 = p.attr[k], pr0 = s.prog[k] || 0, pr1 = p.prog[k] || 0;
      if (a1 > a0 || pr1 > pr0 + 0.01) out.push({ k, a0, a1, up: a1 - a0, from: Math.min(100, pr0 / (s.need[k] || 1) * 100), to: Math.min(100, pr1 / (p.need[k] || 1) * 100) });
    }
    return out;
  }
  function noteTrain(reps) {
    reps = (Array.isArray(reps) ? reps : [reps]).filter(Boolean);
    const tr = reps.map(r => r.training).filter(Boolean);
    ui.lastTrain = { diff: trainDiff(), xp: tr.reduce((a, t) => a + (t.xp || 0), 0), name: tr.length ? tr[tr.length - 1].name : '', weeks: reps.length, injury: tr.some(t => t.injury) };
  }
  // ilerleme çubukları: eski → yeni (seviye atlarsa doldurup sıfırdan tekrar başlar)
  function gainBars(list) {
    if (!list || !list.length) return '';
    const Cr = C();
    return `<div class="ka-tgains">${list.map((d, i) => `<div class="ka-tgain ${d.up > 0 ? 'up' : ''}"><span>${esc(Cr.ATTR_NAMES[d.k])}</span>
      <div class="ka-bar y anim ${d.up > 0 ? 'lvl' : ''}" style="--a:${d.from.toFixed(1)}%;--b:${d.to.toFixed(1)}%;--d:${(0.2 + i * 0.3).toFixed(2)}s"><i></i></div>
      <b>${d.up > 0 ? `${d.a0} → <em>${d.a1}</em>` : d.a1}</b><small>${d.up > 0 ? `+${d.up} puan` : `+${pctTxt(d.to - d.from)}`}</small></div>`).join('')}</div>`;
  }
  // beklenen kazanç çubuğu: mevcut ilerleme + hızlı antrenman + mini oyun (en fazla)
  function projBar(cur, quick, best) {
    const c = Math.min(100, cur), q = Math.min(100 - c, quick), b = Math.min(100 - c - q, Math.max(0, best - quick));
    return `<div class="ka-proj"><i class="c" style="width:${c.toFixed(1)}%"></i><i class="q" style="width:${q.toFixed(1)}%"></i><i class="b" style="width:${b.toFixed(1)}%"></i></div>`;
  }
  function trainHelpSeen() { try { return localStorage.getItem('tp_career_trainhelp') === '1'; } catch (e) { return !!ui.trainHelpOff; } }
  function trainHelpCard() {
    return `<section class="ka-card ka-explain"><div class="ka-h">ANTRENMAN NASIL ÇALIŞIR? <button class="ka-link" data-a="kaTrainHelpOff">Anladım, gizle ✕</button></div>
      <div class="ka-steps">
        <div><i>1</i><b>Odak seç</b><small>Her hafta bir antrenman odağın olur. Odak, hangi özelliğinin gelişeceğini belirler (ör. Bitiricilik → Şut).</small></div>
        <div><i>2</i><b>İstersen mini oyunu oyna</b><small>🎮 işaretli odaklarda 40-60 saniyelik bir Antrenman Mini Oyunu var (ör. Şut Antrenmanı: karşında sadece kaleci var). Ne kadar iyi oynarsan o haftanın verimi o kadar artar (en fazla ×2).</small></div>
        <div><i>3</i><b>Haftayı geç</b><small>Haftayı geçtiğinde antrenman otomatik yapılır: seçili özelliklerin ilerleme çubuğu dolar, çubuk dolunca özellik +1 olur ve XP kazanırsın.</small></div>
      </div>
      <p class="ka-muted">Mini oyunu oynamak zorunda değilsin: oynamazsan <b>Hızlı Antrenman</b> uygulanır (verim ×1). Antrenman her hafta kondisyondan 4 yer; kondisyon 45'in altındaysa verim yarıya iner. Gençken (16-18 yaş) gelişim %30 daha hızlıdır.</p>
    </section>`;
  }
  function tTrain() {
    const Cr = C(), S = Cr.state(), p = Cr.player(), T = (TP.CareerData && TP.CareerData.TRAINING) || [];
    const spec = Cr.trainingDrillSpec();
    const cur = Cr.training();
    const bonusNow = S.p.trainBonus || 1;
    const played = S.p.drillDone === S.week + S.season * 100;
    const q = trainCalc(cur, 1), best = trainCalc(cur, 2), now = trainCalc(cur, bonusNow);
    const mini = miniOf(cur);
    const cards = T.map(t => {
      const c = trainCalc(t, 1);
      const chips = c.rest ? `<span class="ka-tchip g">+10 kondisyon</span><span class="ka-tchip">+8 XP</span>`
        : c.per.map(x => `<span class="ka-tchip y">${Cr.ATTR_SHORT[x.k]} +${pctTxt(x.pct)}</span>`).join('') + `<span class="ka-tchip">+${c.xp} XP</span><span class="ka-tchip r">−4 kondisyon</span>`;
      return `<button class="ka-tr ${p.training === t.id ? 'on' : ''}" data-a="setTrain" data-id="${t.id}">
        <span class="ka-tr-top"><span class="ic">${t.icon || '•'}</span>${t.drill ? `<span class="ka-tmini">🎮 Mini oyun</span>` : ''}</span>
        <b>${esc(t.name)}</b><small>${esc(TR_TXT[t.id] || t.desc || '')}</small>
        <span class="ka-tchips">${chips}</span></button>`;
    }).join('');
    // seçili odak: beklenen kazanç
    let expect;
    if (q.rest) expect = `<div class="ka-alert g">🛌 Dinlenme haftası: özellik gelişmez. Kondisyon normal toparlanmaya ek olarak +10 dolar, +8 XP kazanırsın.</div>`;
    else expect = q.per.map(x => {
      const b = best.per.find(y => y.k === x.k), n = now.per.find(y => y.k === x.k);
      return `<div class="ka-exp"><div class="ka-exp-h"><b>${esc(Cr.ATTR_NAMES[x.k])} <span>${p.attr[x.k]}</span></b>
          <small>${played ? `Bu hafta: <em>+${pctTxt(n.pct)}</em>` : `Hızlı: <em>+${pctTxt(x.pct)}</em> · Mini oyunla en fazla: <em>+${pctTxt(b.pct)}</em>`}</small></div>
        ${projBar(x.from, played ? n.pct : x.pct, played ? n.pct : b.pct)}
        <small class="ka-muted">Çubuk dolunca ${esc(Cr.ATTR_NAMES[x.k])} +1 olur. ${(played ? n : x).lvl ? '<b class="r-hi">Bu hafta +1 olacak!</b>' : `Bu hızla yaklaşık ${(played ? n : x).weeks} hafta sonra +1.`}</small></div>`;
    }).join('');
    const facts = q.rest ? '' : `<div class="ka-facts">${fact('XP', '+' + (played ? now.xp : q.xp))}${fact('Kondisyon', '−4')}${fact('Sakatlık riski', pctTxt(q.inj))}${fact('Verim', xTxt(played ? bonusNow : 1))}</div>`;
    const notes = [];
    if (!q.rest) {
      notes.push(`Yaş çarpanı ${xTxt(q.ageF)}${q.ageF > 1 ? ' (gençler daha hızlı gelişir)' : q.ageF < 1 ? ' (yaş ilerledikçe gelişim yavaşlar)' : ''}.`);
      if (q.fitF < 1) notes.push('<b class="red">Kondisyonun 45\'in altında: verim yarıya düştü. Bir hafta Dinlenme seçmeyi düşün.</b>');
      if (p.perkFx && p.perkFx.xpMult) notes.push(`Yaşam tarzı bonusu: +%${Math.round(p.perkFx.xpMult * 100)} verim.`);
      notes.push('Özellikler potansiyelini aşamaz; sınıra gelince çubuk dolmaz.');
    }
    // mod seçimi
    let miniBox;
    if (!mini) miniBox = `<div class="ka-mode off"><div class="ka-mode-h"><span>🎮</span><b>ANTRENMAN MİNİ OYUNU</b></div><small>${esc(cur.name)} odağında mini oyun yok. Mini oyunlu odaklar kartlarda 🎮 ile işaretli.</small></div>`;
    else {
      const st = played ? `<div class="ka-alert g">✅ Bu hafta oynadın: verimin ${xTxt(bonusNow)} oldu. Kazanç haftayı geçince işlenecek.</div>`
        : p.injury ? '<div class="ka-alert red">🩺 Sakatken mini oyun oynanamaz.</div>'
        : spec ? `<button class="btn primary" data-a="drill">${mini.icon} ${esc(mini.name)}nı Oyna</button>` : '<div class="ka-alert">Bu hafta mini oyun oynanamıyor.</div>';
      miniBox = `<div class="ka-mode ${played ? 'done' : ''}"><div class="ka-mode-h"><span>🎮</span><b>ANTRENMAN MİNİ OYUNU</b><em>×1,00 – ×2,00</em></div>
        <b class="ka-mode-t">${esc(mini.short)}</b><small>${esc(mini.desc)}</small>
        <small>Her puan haftalık verimi <b>%12,5</b> artırır; <b>8 puanda ×2</b> (en fazla). Oyun bitince kazancın hemen hesaplanır, haftayı geçince işlenir.</small>
        ${st}</div>`;
    }
    const quickBox = `<div class="ka-mode ${played ? 'off' : ''}"><div class="ka-mode-h"><span>⏩</span><b>HIZLI ANTRENMAN</b><em>×1,00</em></div>
      <small>Hiçbir şey oynaman gerekmez. Ana Sayfa'da <b>Haftayı Geç</b> ya da maça çıktığında antrenman otomatik yapılır ve yukarıdaki "Hızlı" kazancı alırsın.</small></div>`;
    const last = ui.lastTrain && ui.lastTrain.diff && ui.lastTrain.diff.length
      ? `<section class="ka-card"><div class="ka-h">GEÇEN ANTRENMANIN SONUCU${ui.lastTrain.weeks > 1 ? ` · ${ui.lastTrain.weeks} HAFTA` : ''}</div>${gainBars(ui.lastTrain.diff)}<p class="ka-muted">+${ui.lastTrain.xp} XP</p></section>` : '';
    return `${trainHelpSeen() ? '' : trainHelpCard()}
    <div class="ka-grid two ka-trgrid">
      <div class="ka-col">
        <section class="ka-card"><div class="ka-h">1 · HAFTALIK ANTRENMAN ODAĞI ${trainHelpSeen() ? '<button class="ka-link" data-a="kaTrainHelpOn">❔ Antrenman nasıl çalışır?</button>' : ''}</div>
          <div class="ka-train">${cards}</div>
          <p class="ka-muted">Kartlardaki yüzdeler, ilgili özelliğin ilerleme çubuğunun bir haftada ne kadar dolacağını gösterir (Hızlı Antrenman, ×1 verim).</p></section>
        <section class="ka-card"><div class="ka-h">TÜM ÖZELLİKLER · İLERLEME</div>
          ${Cr.ATTRS.map(k => `<div class="ka-meter ${(cur.attrs || []).includes(k) ? 'on' : ''}"><span>${Cr.ATTR_NAMES[k]} <b>${p.attr[k]}</b></span>${bar((p.prog[k] || 0), p.need[k], 'thin y')}<b>${Math.floor((p.prog[k] || 0) / p.need[k] * 100)}%</b></div>`).join('')}
          <p class="ka-muted">Gelişim puanı (GP) ile Oyuncum sekmesinden de özellik yükseltebilirsin; antrenman bunun dışında ek gelişim sağlar.</p>
        </section>
      </div>
      <div class="ka-col">
        <section class="ka-card ka-tsel"><div class="ka-h">BU HAFTA · BEKLENEN KAZANÇ</div>
          <div class="ka-big"><span class="ic">${cur.icon || ''}</span><b>${esc(cur.name)}</b></div>
          ${expect}${facts}
          ${!q.rest ? `<div class="ka-legend-row"><span><i class="c"></i>Şu anki ilerleme</span><span><i class="q"></i>Hızlı antrenman</span>${mini && !played ? '<span><i class="b"></i>Mini oyunla ek</span>' : ''}</div>` : ''}
          ${meter('Kondisyon', p.fitness, 'g')}
          ${notes.length ? `<p class="ka-muted">${notes.join(' ')}</p>` : ''}
        </section>
        <section class="ka-card"><div class="ka-h">2 · NASIL ANTRENMAN YAPACAKSIN?</div>
          <div class="ka-modes">${quickBox}${miniBox}</div></section>
        ${last}
      </div>
    </div>`;
  }
  function drillResultModal(tr, o, res) {
    const raw = res && res.ext && res.ext.drillScore != null ? res.ext.drillScore : res && res.drillScore;
    const Cr = C(), sc = res && !res.abandoned ? Math.round((+raw || 0) * 10) / 10 : 0, bonus = Cr.state().p.trainBonus || 1;
    const mini = miniOf(tr) || { name: 'Antrenman' };
    const q = trainCalc(tr, 1), n = trainCalc(tr, bonus);
    const rows = n.per.map((x, i) => { const y = q.per[i]; return { k: x.k, a0: Cr.player().attr[x.k], a1: Cr.player().attr[x.k], up: 0, from: x.from, to: x.to, quick: y.pct, pct: x.pct }; });
    modal(`<div class="ka-h">ANTRENMAN MİNİ OYUNU BİTTİ</div>
      <h3>${esc(mini.name)} · ${sc} puan</h3>
      ${res && res.abandoned ? '<p>Mini oyunu yarıda bıraktın; bu hafta Hızlı Antrenman verimi uygulanacak.</p>' : ''}
      <div class="ka-xp"><span>Verim</span>${bar(bonus - 1, 1, 'y')}<small>${xTxt(bonus)} / ×2,00</small></div>
      <div class="ka-lbl">HAFTAYI GEÇİNCE BEKLENEN KAZANÇ</div>
      ${gainBars(rows)}
      ${rows.map(r => `<p class="ka-muted">${esc(Cr.ATTR_NAMES[r.k])}: +${pctTxt(r.pct)} ilerleme (Hızlı Antrenmanda +${pctTxt(r.quick)})</p>`).join('')}
      <p class="ka-muted">XP: +${n.xp} (Hızlı Antrenmanda +${q.xp})${sc < 8 ? ` · ${8 - sc} puan daha alsaydın ×2 olacaktı.` : ' · En yüksek verime ulaştın!'}</p>
      <div class="ka-row end"><button class="btn primary" data-a="closeModal" data-autofocus>Tamam</button></div>`);
  }

  // ---------------- Takvim
  const COMP_CLS = { league: 'lg', cup: 'cup', euro: 'eu', nat: 'nat', tour: 'nat' };
  function tCal() {
    const Cr = C(), cal = Cr.calendar(), S = Cr.state();
    let month = '', html = '';
    const fixComp = (it) => it.played ? it.played.comp : it.fx ? it.fx.comp : '';
    for (const it of cal) {
      const [mon, wk] = String(it.label).split(' · ');
      if (mon !== month) { month = mon; html += `<div class="ka-cal-mon">${esc(mon)}</div>`; }
      if (it.h && it.a) {
        const H = Cr.club(it.h), A = Cr.club(it.a), pl = it.played;
        const mine = [S.club, 'TR'];
        const side = mine.includes(it.h) ? 0 : mine.includes(it.a) ? 1 : -1;
        let res = '', resCls = '';
        if (pl && side >= 0) { const f = side === 0 ? pl.gh : pl.ga, g = side === 0 ? pl.ga : pl.gh; resCls = f > g ? 'G' : f < g ? 'M' : 'B'; res = `<i class="fm ${resCls}">${resCls}</i>`; }
        const right = pl ? (pl.rating != null ? `<span class="ka-rate ${rCls(pl.rating)}">${pl.rating.toFixed(1)}</span>${pl.goals ? `<span>⚽${pl.goals}</span>` : ''}${pl.assists ? `<span>🅰️${pl.assists}</span>` : ''}${pl.motm ? '<span>⭐</span>' : ''}` : `<span class="ka-muted">${esc(Cr.ROLE_TXT[pl.role] || '')}</span>`)
          : it.now ? '<span class="ka-pill y">SIRADAKİ</span>' : '';
        html += `<div class="ka-fxc ${COMP_CLS[fixComp(it)] || ''} ${it.now ? 'now' : ''} ${it.past ? 'past' : ''} ${resCls}">
          <span class="ka-fxc-w"><b>${esc(wk || '')}</b><small>${esc(it.compName || '')}</small></span>
          <span class="ka-fxc-m"><span class="ka-fxc-t"><b>${esc(H.name)}</b>${badge(H, 'md')}</span>
            <span class="ka-fxc-s">${pl ? `${pl.gh}<i>-</i>${pl.ga}${pl.et ? '<sup>*</sup>' : ''}` : '<i>vs</i>'}</span>
            <span class="ka-fxc-t rt">${badge(A, 'md')}<b>${esc(A.name)}</b></span></span>
          <span class="ka-fxc-r">${res}${right}</span></div>`;
      } else {
        html += `<div class="ka-fxc slim ${it.now ? 'now' : ''} ${it.past ? 'past' : ''}"><span class="ka-fxc-w"><b>${esc(wk || '')}</b></span><span class="ka-muted">${esc(it.compName || '')}</span><span class="ka-fxc-r">${it.now ? '<span class="ka-pill y">BU HAFTA</span>' : ''}</span></div>`;
      }
    }
    const pl = S.played.filter(x => x.rating != null);
    const w = S.played.filter(x => { const sd = [S.club, 'TR'].includes(x.h) ? 0 : 1; const f = sd === 0 ? x.gh : x.ga, g = sd === 0 ? x.ga : x.gh; return f > g; }).length;
    return `<section class="ka-card"><div class="ka-h">${Cr.START_YEAR + S.season - 1}-${String(Cr.START_YEAR + S.season).slice(2)} FİKSTÜRÜ</div>
      <div class="ka-facts">${fact('Oynanan', S.played.length)}${fact('Galibiyet', w)}${fact('Sahaya Çıktın', pl.length)}${fact('Ort. Not', pl.length ? (pl.reduce((a, x) => a + x.rating, 0) / pl.length).toFixed(2) : '-')}</div>
      <div class="ka-zlegend compact"><span><i class="zk lg"></i><b>Lig</b></span><span><i class="zk cup"></i><b>Kupa</b></span><span><i class="zk euro"></i><b>Avrupa</b></span><span><i class="zk down"></i><b>Milli</b></span><span class="ka-muted">* uzatma/penaltı</span></div>
      <div class="ka-callist">${html}</div></section>`;
  }

  // ---------------- Puan Durumu
  function tableHtml(rows, mini) {
    return `<div class="ka-table ${mini ? 'mini' : ''}"><div class="ka-tr-h"><span>#</span><span>Kulüp</span><span>O</span>${mini ? '' : '<span>G</span><span>B</span><span>M</span><span>AV</span>'}<span>P</span>${mini ? '' : '<span class="f">Son 5</span>'}</div>
      ${rows.map(r => `<div class="ka-trow ${r.me ? 'me' : ''} ${r.zone || ''}"><span class="pos">${r.pos}</span><span class="cl">${badge(r, 'sm')}<b>${esc(r.name)}</b>${mini ? '' : ovrBox(r.rating, 'xs')}</span><span>${r.p}</span>${mini ? '' : `<span>${r.w}</span><span>${r.d}</span><span>${r.l}</span><span>${r.gd > 0 ? '+' : ''}${r.gd}</span>`}<span class="pts">${r.pts}</span>${mini ? '' : `<span class="f">${(r.form || []).map(x => `<i class="fm ${x}">${x}</i>`).join('')}</span>`}</div>`).join('')}</div>`;
  }
  // bölge açıklaması: tablo satırlarındaki zone alanından sayılır
  function zoneLegend(rows, compact) {
    const n = (z) => rows.filter(r => (' ' + (r.zone || '') + ' ').indexOf(' ' + z + ' ') >= 0).length;
    const it = [];
    if (rows.some(r => /champ/.test(r.zone || ''))) it.push(['champ', 'Şampiyon', '1. sıra kupayı kaldırır']);
    if (n('up')) it.push(['up', 'Yükselme', `İlk ${n('up')} bir üst lige çıkar`]);
    if (n('euro')) it.push(['euro', 'Avrupa', `İlk ${n('euro')} Avrupa kupasına katılır`]);
    if (n('down')) it.push(['down', 'Düşme', `Son ${n('down')} bir alt lige düşer`]);
    if (!it.length) return '';
    return `<div class="ka-zlegend ${compact ? 'compact' : ''}">${it.map(([z, a, b]) => `<span><i class="zk ${z}"></i><b>${a}</b>${compact ? '' : `<small>${b}</small>`}</span>`).join('')}<span><i class="zk me"></i><b>Senin kulübün</b></span></div>`;
  }
  function tTable() {
    const Cr = C(), S = Cr.state();
    const ls = Cr.leagues();
    if (!ui.tableSel) ui.tableSel = Cr.myLeague() || 'tr1';
    const extra = [];
    for (const cid of Cr.cups()) extra.push(['cup:' + cid, Cr.cupName(cid)]);
    if (Cr.euroInfo()) extra.push(['euro', Cr.cupName(Cr.euroInfo().id)]);
    if (Cr.tourInfo()) extra.push(['tour', Cr.tourInfo().name]);
    const subs = ls.map(l => [l.id, l.name]).concat(extra);
    const sel = ui.tableSel;
    let body;
    if (sel === 'euro' || sel === 'tour') {
      const inf = sel === 'euro' ? Cr.euroInfo() : Cr.tourInfo();
      body = `<div class="ka-groups">${inf.groups.map(g => `<div class="ka-card"><div class="ka-h">${esc(g.name)}</div>${groupTable(g.rows)}</div>`).join('')}</div>
        <div class="ka-zlegend"><span><i class="zk up"></i><b>Gruptan çıkar</b><small>İlk 2 eleme turuna kalır</small></span></div>${koHtml(inf.ko, sel === 'tour')}${inf.winner ? `<div class="ka-alert g">🏆 Şampiyon: ${esc(Cr.clubName(inf.winner))}</div>` : ''}`;
    } else if (sel.startsWith('cup:')) {
      const inf = Cr.cupInfo(sel.slice(4));
      body = inf ? `${koHtml(inf.rounds)}${!inf.rounds.length ? empty('Kura henüz çekilmedi. Takımlar: ' + inf.alive.map(id => Cr.clubName(id)).join(', ')) : ''}${inf.winner ? `<div class="ka-alert g">🏆 Şampiyon: ${esc(Cr.clubName(inf.winner))}</div>` : ''}` : empty('Kupa yok');
    } else {
      const L = ls.find(l => l.id === sel) || ls[0];
      const rows = Cr.table(L.id), me = rows.find(r => r.me), lead = rows[0];
      const sum = me ? `<div class="ka-facts lg">${fact('Sıran', me.pos + '. / ' + rows.length)}${fact('Puan', me.pts)}${fact(me.pos === 1 ? 'Farkın' : 'Lidere', me.pos === 1 ? '+' + (me.pts - (rows[1] ? rows[1].pts : 0)) : '−' + (lead.pts - me.pts))}${fact('Averaj', (me.gd > 0 ? '+' : '') + me.gd)}${fact('Atılan', me.gf)}</div>` : '';
      body = `<section class="ka-card"><div class="ka-h">${esc(L.name)} · ${L.fmt}v${L.fmt}${L.country !== 'TR' ? ' · ' + esc(L.country) : ''}</div>${sum}${tableHtml(rows)}${zoneLegend(rows)}</section>`;
    }
    return `<div class="ka-subtabs">${subs.map(([id, nm]) => `<button class="${sel === id ? 'on' : ''}" data-a="tableSel" data-id="${esc(id)}">${esc(nm)}</button>`).join('')}</div>${body}`;
  }
  function legendZones(L) { const p = []; if (L.tier === 1) p.push('<i class="zk euro"></i>Avrupa'); else p.push('<i class="zk up"></i>Yükselme'); if (L.country === 'TR' && L.tier < 5) p.push('<i class="zk down"></i>Düşme'); return p.join(' '); }
  function groupTable(rows) {
    return `<div class="ka-table mini">${rows.map((r, i) => `<div class="ka-trow ${r.me ? 'me' : ''} ${i < 2 ? 'up' : ''}"><span class="pos">${i + 1}</span><span class="cl">${badge(r, 'sm')}<b>${esc(r.name)}</b></span><span>${r.p}</span><span>${r.gf}:${r.ga}</span><span class="pts">${r.pts}</span></div>`).join('')}</div>`;
  }
  function koHtml(rounds, nat) {
    if (!rounds || !rounds.length) return '';
    const Cr = C();
    const bd = (id) => { try { return badge(Cr.club(id), 'xs'); } catch (e) { return ''; } };
    return `<div class="ka-ko">${rounds.map(r => `<div class="ka-card"><div class="ka-h">${esc(r.name)}</div>${r.res.map(m => `<div class="ka-kom"><span class="${m[4] === m[0] ? 'w' : ''}">${esc(Cr.clubName(m[0]))}${bd(m[0])}</span><b>${m[2]}-${m[3]}</b><span class="${m[4] === m[1] ? 'w' : ''}">${bd(m[1])}${esc(Cr.clubName(m[1]))}</span></div>`).join('')}</div>`).join('')}</div>`;
  }

  // ---------------- Gelen Kutusu
  function tInbox() {
    const Cr = C(), list = Cr.inbox();
    if (!list.length) return empty('Gelen kutun boş.');
    if (ui.inboxSel == null || !list.some(m => m.id === ui.inboxSel)) ui.inboxSel = list[0].id;
    const m = list.find(x => x.id === ui.inboxSel);
    if (m && !m.read && !(m.choices && m.done == null)) Cr.markRead(m.id);
    return `<div class="ka-inbox">
      <div class="ka-inlist"><div class="ka-row between"><span class="ka-lbl">${list.length} MESAJ</span><button class="ka-link" data-a="readAll">Tümünü okundu say</button></div>
        ${list.map(x => `<button class="ka-inrow ${x.id === ui.inboxSel ? 'sel' : ''} ${x.read && !(x.choices && x.done == null) ? '' : 'unread'}" data-a="selMsg" data-id="${x.id}">
          ${artImg(x, 'th', 'ka-inthumb')}<span class="tx"><em>${esc(KIND_TAG[newsKind(x)] || 'HABER')}</em><b>${esc(x.title)}</b><small>${esc(fromName(x.type))} · ${x.season}. sezon</small></span>${x.choices && x.done == null ? '<i class="ka-dot y">!</i>' : ''}</button>`).join('')}</div>
      <div class="ka-inmsg">${m ? msgHtml(m) : ''}</div>
    </div>`;
  }
  const FROMN = { news: '📰 Haber', manager: '🧑‍💼 Teknik Direktör', agent: '🤝 Menajerlik Ajansı', press: '🎤 Basın', event: '📱 Kişisel', club: '🏟️ Kulüp', national: '🇹🇷 Milli Takım', offer: '✍️ Transfer', award: '🏆 Ödül', medical: '🩺 Sağlık Ekibi' };
  const fromName = (t) => FROMN[t] || '✉️ Mesaj';
  // gazete düzeni: künye, tarih, büyük görsel, manşet, spot, gövde
  function msgHtml(m) {
    const Cr = C();
    const ch = m.choices ? `<div class="ka-lbl">CEVABIN</div><div class="ka-choices">${m.choices.map((c, i) => `<button class="ka-choice ${m.done === i ? 'on' : ''}" data-a="answer" data-id="${m.id}" data-i="${i}" ${m.done != null ? 'disabled' : ''}>${esc(c.t)}</button>`).join('')}</div>${m.reply ? `<div class="ka-alert g">${esc(m.reply)}</div>` : ''}` : '';
    const y = Cr.START_YEAR + (m.season || 1) - 1;
    const lines = String(m.body || '').split('\n').map(x => x.trim()).filter(Boolean);
    const deck = lines.length > 1 ? lines[0] : '';
    const rest = lines.length > 1 ? lines.slice(1) : lines;
    const src = FROMSRC[m.type] || 'Kariyer Postası';
    const date = Cr.weekLabel(m.wk).replace(/\d{4}/, '').replace(/\s+·/, ' ·').trim();
    return `<article class="ka-paper">
      <header class="ka-paper-mast"><b>${m.type === 'news' ? 'TOPARLAK SPOR GAZETESİ' : esc(src.toLocaleUpperCase('tr'))}</b><small>${esc(date)} · ${y}-${String(y + 1).slice(2)} sezonu · Kariyerinin ${m.season}. sezonu</small></header>
      <figure class="ka-paper-fig">${artImg(m, 'hd')}</figure>
      <div class="ka-paper-kick">${m.icon || '📰'} ${esc(KIND_TAG[newsKind(m)] || 'HABER')}</div>
      <h2 class="ka-paper-h">${esc(m.title)}</h2>
      ${deck ? `<p class="ka-paper-deck">${esc(deck)}</p>` : ''}
      <div class="ka-paper-by">${esc(src)}${m.type === 'news' ? ' · Spor Servisi' : ''}</div>
      <div class="ka-paper-b ${rest.join(' ').length > 260 ? 'cols' : ''}">${rest.map(l => `<p>${esc(l)}</p>`).join('')}</div>
      ${ch}
      ${m.type === 'offer' ? '<div class="ka-row"><button class="btn small" data-a="tab" data-t="transfer">Tekliflere Git →</button></div>' : ''}
    </article>`;
  }

  // ---------------- Transfer & Sözleşme
  function tTransfer() {
    const Cr = C(), p = Cr.player(), S = Cr.state(), offs = Cr.offers(), R = Cr.ROLES;
    const c = p.contract, clubC = S.club ? Cr.club(S.club) : null;
    if (ui.offerSel == null || !offs.some(o => o.id === ui.offerSel)) ui.offerSel = offs[0] ? offs[0].id : null;
    const sel = offs.find(o => o.id === ui.offerSel);
    const contract = clubC && c ? `<section class="ka-card ka-clubhead" style="--cc:${esc(clubC.c1)}"><div class="ka-h">MEVCUT SÖZLEŞME</div>
      <div class="ka-row">${badge(clubC, 'xl')}<div><b class="ka-big-t">${esc(clubC.name)}</b><div class="ka-muted">${esc(Cr.leagueName(clubC.league))}${clubC.city ? ' · ' + esc(clubC.city) : ''}</div>${stars(clubC.prestige || 1)}</div>${ovrBox(clubC.rating)}</div>
      <div class="ka-facts">${fact('Rol', R[c.role])}${fact('Haftalık', M(c.wage))}${fact('Kalan', c.years + ' yıl')}${fact('Serbest Kalma', c.clause ? M(c.clause) : '—')}${fact('Değerin', M(p.value))}</div>
      ${meter('Hoca Güveni', p.trust, 'b')}
      <div class="ka-row">${S.transferRequest ? '<span class="ka-pill y">Transfer talebin masada</span>' : '<button class="btn ghost small" data-a="reqTransfer">📤 Transfer Talep Et</button>'}</div></section>`
      : `<section class="ka-card"><div class="ka-h">SERBEST OYUNCU</div><p>Şu an bir kulübün yok. Kulüpler sana bonservissiz teklif yapabilir; her hafta yeni teklifler gelebilir.</p><div class="ka-facts">${fact('Değerin', M(p.value))}${fact('Genel', p.ovr)}</div></section>`;
    const list = offs.length ? `<div class="ka-clubcards">${offs.map(o => { const k = Cr.club(o.club); return `<button class="ka-ccard ${o.id === ui.offerSel ? 'sel' : ''}" data-a="selOffer" data-id="${o.id}" style="--cc:${esc(k.c1)};--cc2:${esc(k.c2)}">
        <span class="ka-ccard-top">${badge(k, 'lg')}<span class="ka-ccard-n"><b>${esc(k.name)}</b><small>${esc(Cr.leagueName(k.league))}</small>${stars(k.prestige || 1)}</span>${ovrBox(k.rating, 'sm')}</span>
        <span class="ka-ccard-f"><span><small>Rol</small><b>${R[o.role]}</b></span><span><small>Maaş/hf</small><b>${M(o.wage)}</b></span><span><small>Süre</small><b>${o.years} yıl</b></span><span><small>Bonservis</small><b>${o.fee ? M(o.fee) : '—'}</b></span></span>
        ${o.kind === 'renew' ? '<i class="ka-pill g">Uzatma</i>' : ''}</button>`; }).join('')}</div>`
      : empty(Cr.windowOpen() ? 'Bu transfer döneminde henüz teklif yok.' : 'Masada teklif yok. Transfer dönemleri: yaz (sezon başı) ve kış (devre arası).');
    let detail = '';
    if (sel) {
      const k = Cr.club(sel.club);
      const cmp = (a, b) => a > b ? '<i class="up">▲</i>' : a < b ? '<i class="dn">▼</i>' : '';
      detail = `<section class="ka-card ka-odetail" style="--cc:${esc(k.c1)}">
        <div class="ka-od-top">${badge(k, 'xxl')}<div><h2>${esc(k.name.toUpperCase())}</h2><small>${esc(Cr.leagueName(k.league))}${k.city ? ' · ' + esc(k.city) : ''}</small><div>${stars(k.prestige || 1)}</div></div><span class="ka-pl-ovr sm">${k.rating}</span></div>
        <div class="ka-facts lg">${fact('Rol', R[sel.role])}${fact('Haftalık Maaş', M(sel.wage))}${fact('Sözleşme', sel.years + ' yıl')}${fact('Bonservis', sel.fee ? M(sel.fee) : 'Yok')}${fact('Serbest Kalma', sel.clause ? M(sel.clause) : '—')}</div>
        ${clubC && c && sel.kind !== 'renew' ? `<div class="ka-cmp"><span>Şimdiki kulübüne göre:</span><b>Takım gücü ${clubC.rating} → ${k.rating} ${cmp(k.rating, clubC.rating)}</b><b>Maaş ${M(c.wage)} → ${M(sel.wage)} ${cmp(sel.wage, c.wage)}</b><b>Rol ${R[c.role]} → ${R[sel.role]} ${cmp(sel.role, c.role)}</b></div>` : ''}
        ${sel.note ? `<p class="ka-muted">${esc(sel.note)}</p>` : ''}
        <p class="ka-muted">${roleHint(sel.role)}</p>
        <div class="ka-row"><button class="btn primary" data-a="offerAccept" data-id="${sel.id}">✍️ İmzala</button><button class="btn ghost" data-a="offerReject" data-id="${sel.id}">Reddet</button></div>
        ${sel.negotiated ? '<p class="ka-muted">Bu kulüple pazarlık hakkını kullandın.</p>' : `<div class="ka-lbl">PAZARLIK (1 HAK)</div><div class="ka-row"><button class="btn small" data-a="offerNeg" data-id="${sel.id}" data-w="wage">💶 Daha yüksek maaş</button><button class="btn small" data-a="offerNeg" data-id="${sel.id}" data-w="role">⬆️ Daha büyük rol</button><button class="btn small" data-a="offerNeg" data-id="${sel.id}" data-w="years">📅 Süreyi değiştir</button></div>`}
      </section>`;
    }
    return `<div class="ka-grid two wide-l"><div class="ka-col">${contract}<section class="ka-card"><div class="ka-h">TEKLİFLER · ${offs.length} ${Cr.windowOpen() ? '<span class="ka-pill g">Transfer dönemi açık</span>' : ''}</div>${list}</section></div><div class="ka-col">${detail}</div></div>`;
  }
  function roleHint(r) { return ['Altyapı: nadiren süre alırsın, gelişimine odaklanırsın.', 'Yedek: çoğu maça kulübeden başlarsın.', 'Rotasyon: düzenli forma şansı, performansına bağlı.', 'İlk 11: takımın düzenli oyuncususun.', 'Yıldız: takım senin etrafında kurulur.'][r] || ''; }

  // ---------------- Yaşam Tarzı
  function tLife() {
    const Cr = C(), p = Cr.player(), PK = (TP.CareerData && TP.CareerData.PERKS) || [];
    const S = Cr.state();
    const fxTxt = (fx) => { const L = { xpMult: 'Antrenman verimi', injuryMult: 'Sakatlık riski', fitnessRegen: 'Haftalık kondisyon', moraleWeekly: 'Haftalık moral', fameWeekly: 'Haftalık popülerlik' }; return Object.keys(fx || {}).map(k => `${L[k] || k} ${fx[k] > 0 ? '+' : ''}${k.endsWith('Mult') ? Math.round(fx[k] * 100) + '%' : fx[k]}`).join(' · '); };
    return `<div class="ka-col">
      <section class="ka-card"><div class="ka-facts lg">${fact('Banka', M(p.money))}${fact('Haftalık Gelir', M(p.wage))}${fact('Haftalık Gider', M(p.perkWeekly))}${fact('Net', M(p.wage - p.perkWeekly))}${fact('Takipçi', fmtK(p.followers))}</div></section>
      <div class="ka-perks">${PK.map(pk => { const own = S.p.perks.includes(pk.id); return `<div class="ka-perk ${own ? 'own' : ''}">
        <span class="ic">${pk.icon || '•'}</span><b>${esc(pk.name)}</b><small>${esc(pk.desc || '')}</small><em>${esc(fxTxt(pk.fx))}</em>
        <div class="ka-row between"><span class="ka-muted">${M(pk.price)}${pk.weekly ? ` + ${M(pk.weekly)}/hf` : ''}</span>${own ? `<button class="btn ghost small" data-a="sellPerk" data-id="${pk.id}">İptal Et</button>` : `<button class="btn small ${p.money >= pk.price ? 'primary' : ''}" data-a="buyPerk" data-id="${pk.id}" ${p.money >= pk.price ? '' : 'disabled'}>Satın Al</button>`}</div></div>`; }).join('')}</div>
    </div>`;
  }

  // ---------------- Kariyer
  function tCareer() {
    const Cr = C(), s = Cr.careerSummary(), S = Cr.state(), nat = Cr.nationInfo();
    const hist = s.hist.slice().reverse();
    const cur = S.phase === 'season' && S.club && S.ss ? { current: true, season: S.season, year: Cr.START_YEAR + S.season - 1, age: Math.floor(S.p.age), club: S.club, clubName: Cr.clubName(S.club), league: Cr.club(S.club).league,
      apps: S.ss.apps, goals: S.ss.goals, assists: S.ss.assists, avg: S.ss.apps ? Math.round(S.ss.rsum / S.ss.apps * 10) / 10 : 0, ovr: Cr.player().ovr } : null;
    return `<div class="ka-grid two">
      <div class="ka-col">
        <section class="ka-card"><div class="ka-h">KARİYER İSTATİSTİKLERİ</div><div class="ka-facts lg">${fact('Maç', s.apps)}${fact('Gol', s.goals)}${fact('Asist', s.assists)}${fact('Maçın Adamı', s.motm)}${fact('Ort. Not', s.avg || '-')}</div>
          <div class="ka-facts">${fact('Milli Maç', nat.caps)}${fact('Milli Gol', nat.goals)}${fact('Zirve Güç', s.peak)}${fact('Statü', s.legend)}</div></section>
        <section class="ka-card"><div class="ka-h">KUPA DOLABI · ${s.trophies.length}</div>${s.trophies.length ? `<div class="ka-troph">${s.trophies.map(t => `<div class="ka-tro"><span>${t.kind === 'promo' ? '📈' : t.kind === 'euro' ? '🌟' : t.kind === 'intl' ? '🌍' : '🏆'}</span><b>${esc(t.name)}</b><small>${t.year} · ${esc(t.club)}</small></div>`).join('')}</div>` : empty('Henüz kupa yok. İlk kupa her zaman en tatlısıdır.')}</section>
        <section class="ka-card"><div class="ka-h">BİREYSEL ÖDÜLLER · ${s.awards.length}</div>${s.awards.length ? `<div class="ka-troph">${s.awards.map(a => `<div class="ka-tro"><span>🏅</span><b>${esc(a.name)}</b><small>${a.year} · ${esc(a.detail)}</small></div>`).join('')}</div>` : empty('Henüz ödül yok.')}</section>
      </div>
      <div class="ka-col">
        <section class="ka-card"><div class="ka-h">KARİYER YOLCULUĞU · ${hist.length + (cur ? 1 : 0)} KAYIT</div>${timeline(hist, cur, s)}</section>
        <section class="ka-card"><div class="ka-h">AYARLAR</div>
          <div class="ka-row between"><span>Maç süresi</span><div class="seg">${[120, 180, 240, 300].map(t => `<button class="${S.opt.matchTime === t ? 'on' : ''}" data-a="optTime" data-v="${t}">${t / 60} dk</button>`).join('')}</div></div>
          ${Cr.canRetire() ? '<div class="ka-row"><button class="btn ghost" data-a="retireAsk">👋 Futbolu Bırak</button></div>' : ''}
          <div class="ka-row"><button class="btn ghost small" data-a="toSlots">💾 Kayıt yuvalarına dön</button></div></section>
      </div>
    </div>`;
  }

  // sezon sezon kulüp zaman çizelgesi
  function timeline(hist, cur, sum) {
    const Cr = C(), items = (cur ? [cur] : []).concat(hist);
    if (!items.length) return empty('İlk sezonun devam ediyor.');
    return `<div class="ka-tl">${items.map(h => {
      let k = null; try { k = Cr.club(h.club); } catch (e) {}
      const tro = (sum.trophies || []).filter(t => t.season === h.season && (t.club === h.clubName || t.kind === 'intl'));
      const aw = (sum.awards || []).filter(a => a.season === h.season);
      return `<div class="ka-tl-it ${h.current ? 'cur' : ''}" style="--cc:${esc(k ? k.c1 : '#888')}">
        <div class="ka-tl-y"><b>${h.year}-${String(h.year + 1).slice(2)}</b><small>${h.age != null ? h.age + ' yaş' : ''}</small></div>
        <div class="ka-tl-dot"></div>
        <div class="ka-tl-c">
          <div class="ka-tl-club">${k ? badge(k, 'md') : ''}<div><b>${esc(h.clubName || (k && k.name) || '')}</b><small>${esc(h.leagueName || (h.league ? Cr.leagueName(h.league) : ''))}${h.current ? ' · <em>devam ediyor</em>' : ''}</small></div><span class="ka-tl-ovr">${h.ovr}<small>GENEL</small></span></div>
          <div class="ka-tl-st"><span><b>${h.apps}</b> maç</span><span><b>${h.goals}</b> gol</span><span><b>${h.assists}</b> asist</span><span class="${rCls(h.avg)}"><b>${h.avg || '-'}</b> ort.</span></div>
          ${tro.length || aw.length ? `<div class="ka-tl-tro">${tro.map(t => `<span class="ka-pill y">🏆 ${esc(t.name)}</span>`).join('')}${aw.map(a => `<span class="ka-pill">🏅 ${esc(a.name)}</span>`).join('')}</div>` : ''}
        </div></div>`;
    }).join('')}</div>`;
  }

  // ================================================================ MAÇ ÖNÜ
  function vPrematch() {
    const Cr = C(), u = Cr.upcoming(), p = Cr.player();
    if (!u || !u.fx) { ui.view = 'hub'; return vHub(); }
    const plays = u.role === 'start' || u.role === 'sub';
    const deck = p.deck.slice(0, p.slots).map(k => TP.ABILITIES && TP.ABILITIES[k] ? `<span class="ka-dk">${TP.ABILITIES[k].icon} ${esc(TP.ABILITIES[k].name)}</span>` : '').join('');
    const side = (c, lbl, right) => `<div class="ka-pm-side ${right ? 'rt' : ''}"><div class="ka-pm-vert">${lbl}</div>${cv(kitChar(c, right ? 0 : 10), 'ka-pm-kit', { still: false, look: right ? Math.PI : 0, scale: 0.3 }, true)}<b>${esc(c.name.toUpperCase())}</b>${ovrBox(c.rating)}</div>`;
    return topbar(u.compName, u.round + ' · ' + u.label) + `<main class="ka-main ka-pm">
      ${side(u.home, 'EV')}
      <div class="ka-pm-mid">
        <div class="ka-pm-comp">${esc(u.compName)}<small>${esc(u.round)} · ${u.fmt}v${u.fmt} · ${u.allowDraw ? 'beraberlik olabilir' : 'eleme: uzatmada altın gol'}</small></div>
        ${hero(meChar(), 'ka-pm-me')}
        <div class="ka-pm-ready">${plays ? (u.role === 'sub' ? 'YEDEK · 60\'' : 'HAZIR') : esc(u.roleText.toUpperCase())}</div>
        <div class="ka-pm-info">${meter('Kondisyon', p.fitness, 'g')}${meter('Moral', p.morale, 'y')}</div>
        <div class="ka-pm-deck">${deck}</div>
        ${u.role === 'sub' ? '<p class="ka-muted center">Kulübeden başlıyorsun: maçın ilk bölümü simüle edilir, 60. dakikada skor neyse oyuna o anda girersin.</p>' : ''}
        ${extSlot('prematch', { u, plays })}
        <div class="ka-row center">${plays ? `<button class="btn primary big-go" data-a="playMatch" data-autofocus>⚽ Maça Çık</button><button class="btn ghost" data-a="simMatch">Simüle Et</button>` : `<button class="btn primary" data-a="weekGo">Haftayı Geç</button>`}</div>
      </div>
      ${side(u.away, 'DEPLASMAN', true)}
    </main>`;
  }

  // ================================================================ MAÇ SONU
  function vPost() {
    const Cr = C(), rep = ui.post, m = rep && rep.match;
    if (!m) { ui.view = 'hub'; return vHub(); }
    const p = Cr.player();
    const me = m.me || {};
    const myTeam = m.side === 0 ? m.home : m.away;
    const res = m.outcome > 0 ? 'GALİBİYET' : m.outcome < 0 ? 'MAĞLUBİYET' : 'BERABERLİK';
    const st = [['Gol', m.goals], ['Asist', m.assists], ['Şut', me.shots | 0], ['Pas', me.passes | 0], ['Top Kapma', me.tackles | 0], ['Topla Buluşma', me.touches | 0]];
    if (me.ownGoals) st.push(['Kendi Kalesine', me.ownGoals]);
    const tr = rep.training;
    const gains = tr && tr.gains ? Object.keys(tr.gains).map(k => `${Cr.ATTR_NAMES[k]} +${tr.gains[k]}`).join(', ') : '';
    return topbar('Maç Sonu', m.compName + ' · ' + m.round) + `<main class="ka-main"><div class="ka-post">
      <div class="ka-post-score ${m.outcome > 0 ? 'w' : m.outcome < 0 ? 'l' : 'd'}">
        ${teamLine(m.home)}<div class="ka-post-num">${m.score[0]}<i>-</i>${m.score[1]}<small>${res}${m.et ? ' · uzatma' : ''}${m.simulated ? ' · simüle' : ''}</small></div>${teamLine(m.away, true)}
      </div>
      <div class="ka-grid two">
        <section class="ka-card ka-post-me">
          ${hero(meChar(), 'ka-post-av')}
          <div><div class="ka-lbl">MAÇ NOTUN</div><div class="ka-post-rate ${rCls(m.rating)}">${m.rating.toFixed(1)}</div>${m.motm ? '<div class="ka-motm">⭐ MAÇIN ADAMI</div>' : ''}
          <div class="ka-muted">${esc(Cr.ROLE_TXT[m.role] || '')} · ${esc(myTeam.name)}</div></div>
        </section>
        <section class="ka-card"><div class="ka-h">İSTATİSTİKLERİN</div><div class="ka-statgrid">${st.map(([l, v]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div></section>
      </div>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">GELİŞİM</div>
          <div class="ka-xp"><span>Sv ${p.level}</span>${bar(p.xp, p.xpNeed, 'y')}<small>+${m.xp + (tr ? tr.xp : 0)} XP</small></div>
          ${rep.levelUps ? `<div class="ka-alert g">⭐ SEVİYE ATLADIN! Seviye ${p.level} · +${rep.levelUps * 3} gelişim puanı</div>` : ''}
          ${ui.lastTrain && ui.lastTrain.diff.length ? `<div class="ka-lbl">ANTRENMAN${tr ? ' · ' + esc(tr.name) : ''}</div>${gainBars(ui.lastTrain.diff)}` : gains ? `<div class="ka-alert">🏋️ Antrenman: ${esc(gains)}</div>` : ''}
          ${m.injury ? `<div class="ka-alert red">🩺 Sakatlandın: ${esc(m.injury.name)} · ${m.injury.weeks} hafta</div>` : ''}
          <div class="ka-formrow"><span class="ka-lbl">FORM</span>${formChips(p.form)}</div>
        </section>
        <section class="ka-card"><div class="ka-h">MANŞETLER</div><div class="ka-heads">${(C().inbox().filter(x => x.type === 'news').slice(0, 3)).map(x => `<button class="ka-headl" data-a="openMsgPost" data-id="${x.id}">${artImg(x, 'th')}<span><b>${esc(x.title)}</b><small>${esc(x.body.split('\n')[0])}</small></span></button>`).join('')}</div></section>
      </div>
      ${extSlot('post', { rep, m })}
      <div class="ka-row center"><button class="btn primary big-go" data-a="postDone" data-autofocus>Devam →</button></div>
    </div></main>`;
  }

  // ================================================================ SEZON SONU
  function vCeremony() {
    const html = vCeremony0(), extra = extSlot('ceremony', { cer: ui.cer || C().state().ceremony });
    const k = html.lastIndexOf('<div class="ka-row center">');
    return k < 0 ? injectEnd(html, extra) : html.slice(0, k) + extra + html.slice(k);
  }
  function vCeremony0() {
    const Cr = C(), c = ui.cer || Cr.state().ceremony;
    if (!c) { ui.view = 'hub'; return vHub(); }
    const lgAw = c.awards.filter(a => a.league && (a.league === c.myLeague || ['tr1', 'eng', 'esp', 'ita', 'ger', 'fra'].includes(a.league)));
    const ball = c.awards.find(a => a.key === 'ballon');
    const moves = c.moves.filter(m => m.from === c.myLeague || m.to === c.myLeague);
    return topbar('Sezon Sonu', `${c.year - 1}-${String(c.year).slice(2)}`) + `<main class="ka-main"><div class="ka-cer">
      <div class="ka-cer-head"><h1>${c.year - 1}-${String(c.year).slice(2)} SEZONU</h1><p>${c.myClub ? `${esc(Cr.clubName(c.myClub))} ligi <b>${c.myPos}.</b> sırada bitirdi.` : 'Sezonu kulüpsüz bitirdin.'} ${c.myMove > 0 ? '📈 <b>YÜKSELDİNİZ!</b>' : c.myMove < 0 ? '📉 Küme düştünüz.' : ''}</p></div>
      <div class="ka-grid two">
        <div class="ka-col">
          ${c.myAwards.length || c.trophies.length ? `<section class="ka-card gold"><div class="ka-h">SENİN SEZONUN</div><div class="ka-troph">${c.trophies.map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t)}</b></div>`).join('')}${c.myAwards.map(a => `<div class="ka-tro"><span>🏅</span><b>${esc(a.name)}</b><small>${esc(a.detail)}</small></div>`).join('')}</div></section>` : ''}
          <section class="ka-card"><div class="ka-h">SEZON KARNESİ</div><div class="ka-facts lg">${fact('Maç', c.stats.apps)}${fact('Gol', c.stats.goals)}${fact('Asist', c.stats.assists)}${fact('MoM', c.stats.motm)}${fact('Ort.', c.stats.avg || '-')}</div>
            <div class="ka-facts">${fact('Genel Güç', `${c.ovrFrom} → ${c.ovrTo}`)}${fact('Yaş', c.age)}</div>
            ${c.contractEnded ? `<div class="ka-alert">📄 ${esc(c.contractEnded)} ile sözleşmen bitti — serbest oyuncusun.</div>` : ''}</section>
          <section class="ka-card"><div class="ka-h">ÖDÜLLER</div>${lgAw.map(a => `<div class="ka-aw ${a.who.me ? 'me' : ''}"><small>${esc(Cr.leagueName(a.league))}</small><b>${esc(a.name)}</b><span>${esc(a.who.name)}${a.who.club ? ' · ' + esc(Cr.clubName(a.who.club)) : ''}${a.who.n != null ? ' · ' + a.who.n : ''}</span></div>`).join('')}
            ${ball ? `<div class="ka-aw"><small>Dünya</small><b>${esc(ball.name)}</b><span>${esc(ball.who.name)}${ball.who.club ? ' · ' + esc(Cr.clubName(ball.who.club)) : ''}</span></div>` : ''}</section>
        </div>
        <div class="ka-col">
          ${c.table ? `<section class="ka-card"><div class="ka-h">${esc(Cr.leagueName(c.myLeague))} · SON TABLO</div>${tableHtml(c.table)}</section>` : ''}
          ${moves.length ? `<section class="ka-card"><div class="ka-h">YÜKSELEN / DÜŞEN</div>${moves.map(m => `<div class="ka-aw"><b>${m.dir > 0 ? '📈' : '📉'} ${esc(Cr.clubName(m.club))}</b><span>${esc(Cr.leagueName(m.from))} → ${esc(Cr.leagueName(m.to))}</span></div>`).join('')}</section>` : ''}
          <section class="ka-card"><div class="ka-h">ŞAMPİYONLAR</div>${c.champions.map(x => `<div class="ka-aw"><small>${esc(Cr.leagueName(x.league))}</small><b>${esc(Cr.clubName(x.club))}</b></div>`).join('')}</section>
        </div>
      </div>
      <div class="ka-row center">
        ${c.forced ? '<p>Vücudun artık eskisi gibi değil. Futbolu bırakma zamanı geldi.</p><button class="btn primary big-go" data-a="cerDone" data-autofocus>Kariyer Özeti →</button>'
        : c.retireChoice ? `<button class="btn ghost" data-a="retireNow">👋 Futbolu Bırak</button><button class="btn primary big-go" data-a="cerDone" data-autofocus>Bir Sezon Daha →</button>`
        : '<button class="btn primary big-go" data-a="cerDone" data-autofocus>Devam →</button>'}
      </div>
    </div></main>`;
  }

  // ================================================================ EMEKLİLİK
  function vRetired() { return injectEnd(vRetired0(), extSlot('retired', {})); }
  function vRetired0() {
    const Cr = C(), s = Cr.careerSummary();
    return topbar('Kariyer Özeti', s.legend) + `<main class="ka-main"><div class="ka-ret">
      <div class="ka-ret-hero">${hero(s.char, 'ka-ret-av')}
        <div><div class="ka-lbl">BİR DEVRİN SONU</div><h1>${esc(s.name.toUpperCase())}</h1><p class="ka-legend">${esc(s.legend)}</p>
        <p class="ka-muted">${s.age} yaşında, ${s.seasons} sezonluk kariyerin ardından futbolu bıraktı. Zirvede ${s.peak} genel güç.</p></div></div>
      <div class="ka-facts lg">${fact('Maç', s.apps)}${fact('Gol', s.goals)}${fact('Asist', s.assists)}${fact('Maçın Adamı', s.motm)}${fact('Ort. Not', s.avg)}${fact('Milli Maç', s.caps)}${fact('Kupa', s.trophies.length)}${fact('Ödül', s.awards.length)}</div>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">KULÜPLERİ</div>${s.clubs.map(c => `<div class="ka-aw">${badge(C().club(c.id), 'sm')}<b>${esc(c.name)}</b></div>`).join('')}</section>
        <section class="ka-card"><div class="ka-h">KUPALAR & ÖDÜLLER</div><div class="ka-troph">${s.trophies.map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t.name)}</b><small>${t.year}</small></div>`).join('')}${s.awards.map(a => `<div class="ka-tro"><span>🏅</span><b>${esc(a.name)}</b><small>${a.year}</small></div>`).join('')}</div>${!s.trophies.length && !s.awards.length ? empty('Kupasız ama gönüllerde.') : ''}</section>
      </div>
      <div class="ka-row center"><button class="btn primary" data-a="toSlots" data-autofocus>Kayıt Yuvalarına Dön</button></div>
    </div></main>`;
  }

  // ================================================================ OLAYLAR
  function weekModal(reps) {
    if (!Array.isArray(reps)) reps = [reps];
    reps = reps.filter(Boolean);
    if (!reps.length) return;
    const Cr = C();
    const gains = {}; let xp = 0;
    const res = [];
    for (const r of reps) {
      if (r.training) { xp += r.training.xp || 0; for (const k in (r.training.gains || {})) gains[k] = (gains[k] || 0) + r.training.gains[k]; }
      if (r.clubResult) { const x = r.clubResult; res.push(`<div class="ka-kom"><span>${esc(Cr.clubName(x.h))}</span><b>${x.score[0]}-${x.score[1]}</b><span>${esc(Cr.clubName(x.a))}</span><small>${esc(Cr.ROLE_TXT[x.role] || '')}</small></div>`); }
    }
    const lu = reps.reduce((a, r) => a + (r.levelUps || 0), 0);
    const g = Object.keys(gains).map(k => `${Cr.ATTR_NAMES[k]} +${gains[k]}`).join(', ');
    const last = reps[reps.length - 1];
    modal(`<h3>${reps.length > 1 ? reps.length + ' hafta geçti' : esc(reps[0].label)}</h3>
      ${res.length ? `<div class="ka-lbl">KULÜBÜNÜN MAÇLARI</div>${res.join('')}` : ''}
      <div class="ka-lbl">ANTRENMAN${reps[reps.length - 1].training ? ' · ' + esc(reps[reps.length - 1].training.name) : ''}</div>
      ${ui.lastTrain && ui.lastTrain.diff.length ? gainBars(ui.lastTrain.diff) : `<p>${g ? esc(g) : 'Bu hafta özellik gelişimi yok.'}</p>`}<p class="ka-muted">+${xp} XP</p>
      ${lu ? `<div class="ka-alert g">⭐ ${lu} seviye atladın!</div>` : ''}
      ${last && last.training && last.training.injury ? `<div class="ka-alert red">🩺 Antrenmanda sakatlandın: ${esc(last.training.injury.name)}</div>` : ''}
      ${last && last.news && last.news.length ? `<p class="ka-muted">${esc(last.news.join(' '))}</p>` : ''}
      <div class="ka-row end"><button class="btn primary" data-a="closeModal">Tamam</button></div>`);
  }
  function afterWeek(rep) {
    if (!rep) { go('hub'); return; }
    try { noteTrain(rep); } catch (e) {}
    if (rep.ceremony) { ui.cer = rep.ceremony; go('ceremony'); return; }
    if (rep.match) { ui.post = rep; go('post'); return; }
    ui.view = 'hub'; weekModal(rep);
  }
  function playSpec(spec, cb) {
    const A = APP();
    if (!A || !A.playCareerMatch) { toast('Maç motoru hazır değil; simüle ediliyor.'); cb(null); return; }
    sfx(true);
    A.playCareerMatch(spec, (res) => { try { cb(res); } catch (e) { console.error(e); go('hub'); } if (A.show) A.show('careerScreen'); });
  }

  const ACT = {
    back: () => { sfx(); if (!back()) { const A = APP(); if (A && A.toMenu) A.toMenu(); } },
    modalBg: (b, e) => { if (e.target === b) closeModal(); },
    closeModal: () => closeModal(),
    tab: (b) => { sfx(); ui.tab = b.dataset.t; if (ui.view !== 'hub') ui.view = 'hub'; ui.modal = null; render(); const m = $root().querySelector('.ka-main'); if (m) m.scrollTop = 0; },
    // slotlar
    newCareer: (b) => {
      sfx();
      const A = APP(); const base = A && A.mainChar ? A.mainChar() : (TP.randomChar ? TP.randomChar() : {});
      ui.wiz = { slot: +b.dataset.n, name: base.name || 'Oyuncu', pos: 'FW', char: base };
      go('wizard');
    },
    loadSlot: (b) => { sfx(true); if (!C().load(+b.dataset.n)) { toast('Kayıt okunamadı.'); return; } enterCareer(); },
    delSlot: (b) => confirmBox('Kariyeri sil?', 'Bu yuvadaki kariyer kalıcı olarak silinecek.', 'delSlotYes', 'Sil', `data-n="${b.dataset.n}"`),
    delSlotYes: (b) => { C().remove(+b.dataset.n); sfx(); go('slots'); },
    toSlots: () => { C().save(); C().close(); go('slots'); },
    // sihirbaz
    wizPos: (b) => { readWizName(); ui.wiz.pos = b.dataset.p; sfx(); render(); },
    wizMain: () => { readWizName(); const A = APP(); if (A && A.mainChar) { ui.wiz.char = A.mainChar(); sfx(); render(); } },
    wizEdit: () => {
      readWizName();
      const A = APP(); if (!A || !A.editChar) { toast('Karakter editörü açılamadı.'); return; }
      A.editChar(Object.assign({}, ui.wiz.char, { name: ui.wiz.name }), (ch) => { if (ch) { ui.wiz.char = ch; ui.wiz.name = ch.name || ui.wiz.name; } ui.view = 'wizard'; render(); });
    },
    wizStart: () => {
      readWizName();
      const w = ui.wiz; if (!w.name.trim()) { toast('Bir isim yaz.'); return; }
      C().newCareer({ slot: w.slot, name: w.name.trim(), pos: w.pos, char: w.char });
      sfx(true); go('trials');
    },
    // seçmeler
    trialPlay: (b) => { const i = +b.dataset.i; playSpec(C().trialSpec(i), (res) => { const o = C().submitTrial(i, res && !res.abandoned ? res : null); go('trials'); toast(`Seçme puanı: ${o.score}/50 · ${o.text}`, 3000); }); },
    trialSim: (b) => { const o = C().submitTrial(+b.dataset.i, null); sfx(); render(); toast(`Seçme puanı: ${o.score}/50 · ${o.text}`, 3000); },
    trialFinish: () => { C().finishTrials(); sfx(true); go('signing'); },
    // teklifler
    offerAccept: (b) => {
      const id = +b.dataset.id; const o = C().offers().find(x => x.id === id); if (!o) return;
      const r = C().acceptOffer(id); toast(r.msg, 2600); sfx(r.ok);
      if (ui.view === 'signing') { ui.tab = 'home'; go('hub'); } else render();
    },
    offerReject: (b) => { const r = C().rejectOffer(+b.dataset.id); if (r.msg) toast(r.msg); sfx(); render(); },
    offerNeg: (b) => { const r = C().negotiate(+b.dataset.id, b.dataset.w); toast(r.msg, 2800); sfx(r.ok); render(); },
    selOffer: (b) => { ui.offerSel = +b.dataset.id; sfx(); render(); },
    reqTransfer: () => confirmBox('Transfer talep et?', 'Hocanın güveni düşer ama bir sonraki transfer döneminde teklif şansın artar ve kulüp satmaya daha razı olur.', 'reqTransferYes', 'Talep Et'),
    reqTransferYes: () => { const r = C().requestTransfer(); toast(r.msg); closeModal(); },
    // hafta
    prematch: () => { sfx(); go('prematch'); },
    playMatch: () => { const spec = C().matchSpec(); if (!spec) { render(); return; } playSpec(spec, (res) => afterWeek(C().finishWeek(res || null))); },
    simMatch: () => { sfx(); afterWeek(C().simulateMyMatch()); },
    weekGo: () => { sfx(); afterWeek(C().finishWeek(null)); },
    advance: () => {
      sfx(); const reps = C().advanceToMatch(); try { noteTrain(reps); } catch (e) {}
      const cer = reps.find(r => r && r.ceremony);
      if (cer) { ui.cer = cer.ceremony; go('ceremony'); return; }
      ui.view = 'hub'; ui.tab = 'home'; if (reps.length) weekModal(reps); else render();
    },
    postDone: () => { sfx(); ui.post = null; ui.tab = 'home'; go('hub'); },
    cerDone: () => { sfx(true); C().continueAfterCeremony(); ui.cer = null; if (C().state().phase === 'retired') go('retired'); else { ui.tab = 'home'; go('hub'); } },
    retireNow: () => confirmBox('Futbolu bırak?', 'Kariyerin sona erecek ve özet ekranına geçeceksin. Bu geri alınamaz.', 'retireYes', 'Bırak'),
    retireAsk: () => confirmBox('Futbolu bırak?', 'Kariyerin sona erecek ve özet ekranına geçeceksin. Bu geri alınamaz.', 'retireYes', 'Bırak'),
    retireYes: () => { C().continueAfterCeremony(); C().retire(); ui.cer = null; go('retired'); },
    // oyuncu
    upAttr: (b) => { const r = C().upgradeAttr(b.dataset.k); if (!r.ok) toast(r.msg); sfx(r.ok); render(); },
    card: (b) => { const r = C().toggleCard(b.dataset.k); if (!r.ok) toast(r.msg); sfx(r.ok); render(); },
    unlock: (b) => {
      const k = b.dataset.k, ab = TP.ABILITIES[k];
      if (C().player().tokens < 1) { toast('Kart hakkın yok. Seviye atla, kupa ve ödül kazan.'); return; }
      confirmBox(`${ab.icon} ${ab.name}`, ab.desc + ' — 1 kart hakkı harcanacak.', 'unlockYes', 'Kartı Aç', `data-k="${k}"`);
    },
    unlockYes: (b) => { const r = C().unlockCard(b.dataset.k); toast(r.msg); sfx(r.ok); closeModal(); },
    setTrain: (b) => { C().setTraining(b.dataset.id); sfx(); render(); },
    drill: () => { const spec = C().trainingDrillSpec(); if (!spec) return; const tr = C().training(); playSpec(spec, (res) => { const o = C().submitTrainingDrill(res); ui.view = 'hub'; ui.tab = 'train'; drillResultModal(tr, o, res); }); },
    kaTrainHelpOff: () => { ui.trainHelpOff = true; try { localStorage.setItem('tp_career_trainhelp', '1'); } catch (e) {} sfx(); render(); },
    kaTrainHelpOn: () => { ui.trainHelpOff = false; try { localStorage.removeItem('tp_career_trainhelp'); } catch (e) {} sfx(); render(); },
    buyPerk: (b) => { const r = C().buyPerk(b.dataset.id); toast(r.msg); sfx(r.ok); render(); },
    sellPerk: (b) => confirmBox('İptal et?', 'Satın alma bedeli geri ödenmez; haftalık gider durur.', 'sellPerkYes', 'İptal Et', `data-id="${b.dataset.id}"`),
    sellPerkYes: (b) => { C().sellPerk(b.dataset.id); closeModal(); },
    // diğer
    tableSel: (b) => { ui.tableSel = b.dataset.id; sfx(); render(); },
    selMsg: (b) => { ui.inboxSel = +b.dataset.id; sfx(); render(); },
    openMsg: (b) => { ui.inboxSel = +b.dataset.id; ui.tab = 'inbox'; if (ui.view !== 'hub') ui.view = 'hub'; sfx(); render(); const m = $root().querySelector('.ka-main'); if (m) m.scrollTop = 0; },
    openMsgPost: (b) => { ui.post = null; ui.inboxSel = +b.dataset.id; ui.tab = 'inbox'; sfx(); go('hub'); },
    readAll: () => { C().markAllRead(); render(); },
    answer: (b) => { const r = C().answer(+b.dataset.id, +b.dataset.i); if (!r.ok) toast(r.msg); else toast(r.msg, 2600); sfx(r.ok); render(); },
    optTime: (b) => { C().setOption('matchTime', +b.dataset.v); sfx(); render(); },
  };
  function readWizName() { const el = document.getElementById('crName'); if (el && ui.wiz) ui.wiz.name = el.value.slice(0, 14); }
  function onClick(e) {
    const b = e.target.closest && e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const f = ACT[b.dataset.a]; if (!f) return;
    try { f(b, e); } catch (err) { console.error(err); toast('Hata: ' + err.message, 3000); }
  }
  function onKey(e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'crName') { e.preventDefault(); ACT.wizStart(); }
  }

  function enterCareer() {
    const S = C().state(); if (!S) { go('slots'); return; }
    ui.tab = 'home'; ui.modal = null; ui.post = null; ui.tableSel = null; ui.inboxSel = null; ui.offerSel = null; ui.lastTrain = null; takeSnap();
    if (S.phase === 'retired') return go('retired');
    if (S.phase === 'trials') return go('trials');
    if (S.phase === 'signing') return go('signing');
    if (S.ceremony) { ui.cer = S.ceremony; return go('ceremony'); }
    go('hub');
  }

  // ---------------------------------------------------------------- GERİ (Esc / ← Geri)
  function back() {
    if (ui.modal) { closeModal(); return true; }
    switch (ui.view) {
      case 'slots': return false;
      case 'wizard': go('slots'); return true;
      case 'trials': case 'signing': case 'retired':
        C().save(); C().close(); go('slots'); return true;
      case 'prematch': go('hub'); return true;
      case 'post': ACT.postDone(); return true;
      case 'ceremony': ACT.cerDone(); return true;
      case 'hub':
        if (ui.tab !== 'home') { ui.tab = 'home'; render(); return true; }
        C().save(); C().close(); go('slots'); return true;
      default: if (UIX.views[ui.view]) { go('hub'); return true; } go('slots'); return true;
    }
  }

  let bound = false;
  function open() {
    const r = $root();
    if (!r) { toast('Kariyer ekranı bulunamadı.'); return; }
    if (!bound) { r.addEventListener('click', onClick); r.addEventListener('keydown', onKey); bound = true; }
    const A = APP(); if (A && A.show) A.show('careerScreen'); else r.classList.remove('hidden');
    try { if (C() && C().active()) enterCareer(); else go('slots'); }
    catch (err) { console.error(err); try { C().close(); } catch (e2) {} go('slots'); toast('Kayıt açılamadı, kayıt listesine dönüldü.', 3000); }
  }

  TP.CareerUI = { open, back, render, go, toast: (m, ms) => toast(m, ms), _ui: ui, _act: ACT,
    playSpec: (spec, cb) => playSpec(spec, cb), afterWeek: (r) => afterWeek(r), modal: (html) => modal(html), closeModal: () => closeModal(),
    ext: {
      tab(id, name, render, o) { if (!UIX.tabs.some(t => t.id === id)) UIX.tabs.push(Object.assign({ id, name, render }, o || {})); },
      slot(name, fn) { (UIX.slots[name] = UIX.slots[name] || []).push(fn); },
      action(name, fn) { ACT[name] = fn; },
      view(name, fn) { UIX.views[name] = fn; },
    },
    h: { esc, fact, bar, meter, badge, hero, avatar, topbar, empty, M, teamLine, cv, kitChar, meChar },
  };
})();
