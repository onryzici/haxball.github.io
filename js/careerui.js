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
    inboxSel: null, inboxArchive: false, offerSel: null, tableSel: null, calDay: null, calMonth: null, trialRes: null,
    lifeCat: 'ev', lifeFx: null,  // Yaşam Tarzı: seçili kategori / etki filtresi
  };
  // ---------------------------------------------------------------- EKLENTİ UI API'si
  // TP.CareerUI.ext.tab(id, name, renderFn, { before, banner: false })   → hub'a yeni sekme (renderFn() html döner; banner:false kulüp bandını gizler)
  // TP.CareerUI.ext.slot(name, fn)   name: home | player | career | prematch | postGoals | postReward | ceremony | retired | band  → fn(ctx) html (ilgili ekrana eklenir)
  // TP.CareerUI.ext.action(name, fn) → data-a="name" düğmelerine eylem (fn(button, event))
  // TP.CareerUI.ext.view(name, fn)   → tam ekran özel görünüm (go(name) ile açılır)
  // yardımcılar: TP.CareerUI.h = { esc, fact, bar, meter, badge, hero, avatar, topbar, empty, M, teamLine, cv }
  const UIX = { tabs: [], slots: {}, views: {}, msg: [] };
  function extSlot(name, ctx) {
    return (UIX.slots[name] || []).map(f => { try { return f(ctx) || ''; } catch (e) { console.error('[kariyer UI eklentisi ' + name + ']', e); return ''; } }).join('');
  }
  function injectEnd(html, extra) { if (!extra) return html; const i = html.lastIndexOf('</main>'); return i < 0 ? html + extra : html.slice(0, i) + extra + html.slice(i); }
  const HUB_SECTIONS = [
    { name: 'Bu Hafta', tabs: [['home', 'Özet'], ['inbox', 'Gelen Kutusu']] },
    { name: 'Oyuncum', tabs: [['player', 'Profil'], ['train', 'Antrenman'], ['cxtraits', 'Özellikler']] },
    { name: 'Lig', tabs: [['cal', 'Takvim'], ['table', 'Puan Durumu'], ['rival', 'Rakip']] },
    { name: 'Kariyer', tabs: [['career', 'Yolculuk'], ['legendPath', 'Efsane Yolu'], ['transfer', 'Transfer & Sözleşme'], ['cxsponsor', 'Sponsorlar'], ['life', 'Yaşam Tarzı'], ['cxtrophy', 'Kupa Odası'], ['settings', 'Ayarlar']] },
    { name: 'Dolap', tabs: [['cxstyle', 'Sevinç & Stil'], ['cxcoop', 'Arkadaşım']] },
  ];

  // ---------------------------------------------------------------- çizim yardımcıları
  let kits = [], loopOn = false, modalOpen = false;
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
        const css = Math.round(el.clientWidth || el.clientHeight || 30), dpr = Math.min(3, Math.max(1, ((typeof window !== 'undefined' && window.devicePixelRatio) || 1) * (el.currentCSSZoom || 1)));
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
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * (el.currentCSSZoom || 1));
    const w = el.clientWidth || 40, h = el.clientHeight || 40; el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
    const g = el.getContext && el.getContext('2d'); if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  // fikstür / oynanan maç → takvim türü; kıta kupaları ŞL ve AL diye ayrılır
  function euroComp(x) { return !x ? '' : x.comp === 'euro' ? TP.euroKey(x.cid, x.compName) : x.comp; }
  function teamLine(c, right) { return `<span class="ka-team ${right ? 'rt' : ''}">${right ? `<b>${esc(c.name)}</b>${badge(c)}` : `${badge(c)}<b>${esc(c.name)}</b>`}</span>`; }
  function topbar(title, sub, extra) {
    return `<header class="ka-top">
      <button class="ka-back" data-a="back" title="Geri (Esc)">← Geri <kbd>Esc</kbd></button>
      <div class="ka-logo"><span class="ka-mark">◆</span><b>KARİYER</b></div>
      <div class="ka-ttl">${title ? `<b>${esc(title)}</b>` : ''}${sub ? `<small>${esc(sub)}</small>` : ''}</div>
      ${extra || ''}
    </header>`;
  }
  function details(label, body) {
    return body ? `<details class="ka-details"><summary>${esc(label)}</summary><div>${body}</div></details>` : '';
  }
  const PLAYER_STATUS = [
    ['morale', 'morale', 'Moral', 'Yüksek moral sahada daha çabuk ivmelenmeni sağlar. Maç kazanmak, yüksek maç puanı almak ve maçın oyuncusu seçilmek moralini artırır.'],
    ['trust', 'trust', 'Hoca güveni', 'Yüksek güven ilk 11’e girme ve daha büyük bir rol alma şansını artırır. Kulüp maçlarında yüksek puan almak, hocanın maç hedeflerini tamamlamak ve antrenman yapmak güvenini artırır.'],
    ['fame', 'popularity', 'Popülerlik', 'Yüksek popülerlik transfer ve sponsorluk teklifi alma şansını artırır. Gol atmak, maçın oyuncusu seçilmek ve kupa kazanmak popülerliğini artırır.'],
  ];
  function hint(id, label, note) {
    return `<button type="button" class="ka-hint" popovertarget="ka-hint-${id}" aria-label="${esc(label)} hakkında">?</button>
      <div class="ka-hint-note" id="ka-hint-${id}" popover>${esc(note)}</div>`;
  }
  function statusChanges(p, changes) {
    return `<ul class="ka-post-status">${PLAYER_STATUS.map(([key, icon, label]) => {
      const now = p[key], change = changes[key] || 0, before = Math.round(now - change);
      const low = Math.min(before, now), high = Math.max(before, now);
      return `<li class="${change > 0 ? 'up' : change < 0 ? 'down' : ''}"><img src="assets/icons/${icon}.webp" width="22" height="22" alt="">
        <span>${label}</span>
        <span class="ka-post-status-bar" role="img" aria-label="${label} ${before} → ${now}"><i style="width:${low}%"></i><b style="left:${low}%;width:${high - low}%"></b></span>
        <strong>${now}</strong><small>${signedNumber(change)}</small></li>`;
    }).join('')}</ul>`;
  }
  const signedNumber = value => (value > 0 ? '+' : '') + (value || 0).toLocaleString('tr-TR');
  function roleBadge(p) {
    return `<span class="ka-pill ${p.contract && p.contract.role >= 3 ? 'g' : ''}">${TP.CareerJourney?.captain() ? '© ' : ''}${p.contract ? C().ROLES[p.contract.role] : 'Serbest Oyuncu'}</span>`;
  }
  function empty(t) { return `<div class="ka-empty">${esc(t)}</div>`; }
  const stars = (n, max) => { n = Math.max(0, Math.min(max || 5, n | 0)); return `<span class="ka-stars" title="Prestij ${n}/${max || 5}">${'★'.repeat(n)}<i>${'★'.repeat((max || 5) - n)}</i></span>`; };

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
  const FROMSRC = { news: 'Roundies Spor Gazetesi', manager: 'Teknik Direktörün Notu', agent: 'Menajerlik Ajansı', press: 'Basın Toplantısı', event: 'Sosyal Medya', club: 'Kulüp Duyurusu',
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
    gr.addColorStop(0, '#0D1C38'); gr.addColorStop(0.5, '#13284D'); gr.addColorStop(1, '#0D1C38');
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
    g.fillStyle = 'rgba(13,28,56,0.35)'; g.fillRect(0, 0, W, H);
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
        g.fillStyle = 'rgba(10,20,40,0.85)'; rr(g, cx - 26 * u, 26 * u, 52 * u, 38 * u, 4 * u); g.fill();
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
        g.save(); g.globalAlpha = 0.18; for (let y = 0; y < 4; y++) for (let x = 0; x < Math.ceil(W / (26 * u)); x++) { const tx = x * 26 * u + (y % 2) * 13 * u, ty = 6 * u + y * 18 * u; artText(g, (x + y) % 2 ? 'ROUNDIES' : '◆ LİG', tx + 12 * u, ty + 6 * u, 5 * u); } g.restore();
        g.fillStyle = 'rgba(10,20,40,0.85)'; g.fillRect(0, 76 * u, W, 24 * u);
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
        g.save(); g.fillStyle = 'rgba(10,20,40,0.7)'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, 66 * u); g.quadraticCurveTo(cx, 40 * u, W, 66 * u); g.lineTo(W, H); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 40; i++) { g.fillRect(i * W / 40, 70 * u + Math.abs(i - 20) * 0.6 * u, W / 80, 30 * u); } g.restore();
        for (const lx of [cx - 60 * u, cx + 60 * u]) { g.fillStyle = '#20262c'; g.fillRect(lx - 0.8 * u, 18 * u, 1.6 * u, 50 * u); g.fillStyle = '#e8eef2'; g.fillRect(lx - 7 * u, 12 * u, 14 * u, 7 * u); }
        if (k) artCrest(g, cx, 42 * u, 50 * u, k); else artBall(g, cx, 42 * u, 16 * u);
        break;
      }
      default: {
        artBg(g, W, H);
        g.save(); g.translate(cx, 52 * u); g.rotate(-0.05);
        g.fillStyle = '#d9d4c5'; g.fillRect(-36 * u, -30 * u, 72 * u, 62 * u); g.fillStyle = '#f4f1e8'; g.fillRect(-38 * u, -34 * u, 72 * u, 62 * u);
        artText(g, 'ROUNDIES SPOR', -2 * u, -26 * u, 7 * u, '#0b2a2a');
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
  // ================================================================ 3D RENDER HABER GÖRSELLERİ + EKRAN ARKA PLANLARI
  // assets/news/manifest.json: { w, h, key:{primary,secondary}, types:{ <tür>: [dosya…] }, bg:{ <ad>: yol } }
  // Görsellerdeki anahtar renkler (macenta ≈300°, camgöbeği ≈180°) haberin kulübünün c1/c2 renklerine boyanır.
  // Manifest/görsel yüklenemezse eski prosedürel çizime (drawNewsArt) düşülür.
  const NA = { st: 'idle', man: null, base: '', imgs: new Map(), recol: new Map(), bgUrl: new Map(), waiters: 0 };
  const REND_TYPES = ['match', 'win', 'loss', 'press', 'transfer', 'rumor', 'injury', 'recovery', 'award', 'trophy', 'promotion', 'relegation', 'national', 'derby', 'season', 'retire', 'birthday', 'card', 'coach', 'social', 'club', 'trials', 'training', 'contract', 'fans', 'tunnel'];
  const REND_FALLBACK = { win: 'match', loss: 'match', derby: 'match', recovery: 'training', promotion: 'trophy', relegation: 'loss', award: 'trophy', rumor: 'transfer', contract: 'transfer', coach: 'training', trials: 'training', fans: 'match', tunnel: 'match', season: 'club', retire: 'fans', birthday: 'social', card: 'training', club: 'fans', national: 'match', press: 'club', social: 'fans' };
  const NEUTRAL = { id: '_neutral', c1: '#1f9e78', c2: '#f4f1e8', name: '', short: '' };
  function hash32(str) { let h = 2166136261 >>> 0; str = String(str); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; return (h ^ (h >>> 15)) >>> 0; }
  function artBase() { const o = TP.CareerUI && TP.CareerUI._artBase; return o || 'assets/news/'; }
  function naKick() { try { fillArts(); applyBg(true); } catch (e) {} }
  function loadManifest() {
    if (NA.st !== 'idle' || typeof fetch !== 'function' || typeof location === 'undefined') { if (NA.st === 'idle') NA.st = 'fail'; return; }
    NA.st = 'loading';
    let base; try { base = new URL(artBase(), location.href).href; } catch (e) { NA.st = 'fail'; return; }
    if (!/\/$/.test(base)) base += '/';
    NA.base = base;
    fetch(base + 'manifest.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))
      .then(j => { if (!j || !j.types) throw new Error('manifest'); NA.man = j; NA.st = 'ok'; naKick(); })
      .catch(() => { NA.st = 'fail'; naKick(); });
  }
  // yüklü <img> | null (yükleniyor) | false (hata)
  function naImg(url) {
    let e = NA.imgs.get(url);
    if (!e) {
      const im = new Image(); e = { im, st: 0 }; NA.imgs.set(url, e);
      try { if (new URL(url, location.href).origin !== location.origin) im.crossOrigin = 'anonymous'; } catch (er) {}
      im.decoding = 'async';
      im.onload = () => { e.st = 1; naKick(); }; im.onerror = () => { e.st = -1; naKick(); };
      im.src = url;
    }
    return e.st === 1 ? e.im : e.st === -1 ? false : null;
  }
  // anahtar rengi boyama: piksel = beyaz bileşen (min) + kroma × anahtar yönü → beyaz + kroma × hedef renk
  function rgbOf(hex) { const n = parseInt(String(hex || '#888888').replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; }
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
  // boyanmış kanvas (dosya × renk çifti) — küçük LRU
  function recolored(url, club, maxW) {
    const k = url + '|' + club.c1 + '|' + club.c2 + '|' + maxW;
    let cv0 = NA.recol.get(k); if (cv0) { NA.recol.delete(k); NA.recol.set(k, cv0); return cv0; }
    const im = naImg(url); if (!im) return im;
    const W0 = Math.min(maxW, im.naturalWidth || im.width || maxW), H0 = Math.round(W0 * (im.naturalHeight || im.height || 540) / (im.naturalWidth || im.width || 960));
    cv0 = document.createElement('canvas'); cv0.width = W0; cv0.height = H0;
    const g = cv0.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W0, H0);
    try { const id = g.getImageData(0, 0, W0, H0); recolorPixels(id.data, rgbOf(club.c1), rgbOf(club.c2)); g.putImageData(id, 0, 0); }
    catch (e) { /* çapraz köken: boyamadan kullan */ }
    NA.recol.set(k, cv0); if (NA.recol.size > 8) NA.recol.delete(NA.recol.keys().next().value);
    return cv0;
  }
  // haberin 3D render türü
  function myOutcome(m) {
    const S = C().state(), pl = matchOf(m);
    if (pl && S) { const side = pl.h === S.club ? 0 : pl.a === S.club ? 1 : (pl.mySide != null ? pl.mySide : 0); const a = side ? pl.ga : pl.gh, b = side ? pl.gh : pl.ga; return a > b ? 1 : a < b ? -1 : 0; }
    const sc = /(\d+)\s*-\s*(\d+)/.exec(m.title || '') || /(\d+)\s*-\s*(\d+)/.exec(m.body || '');
    if (!sc) return null;
    const tl = String(m.title || '').toLocaleLowerCase('tr');
    if (/yenil|kaybet|mağlup|hüsran|darbe/.test(tl)) return -1;
    if (/kazan|galip|zafer|geçti|devirdi|farklı/.test(tl)) return 1;
    if (S && S.club) { const mm = /^(.*?)\s(\d+)\s*-\s*(\d+)\s(.*)$/.exec(m.title || ''); if (mm) { const h = findClub(mm[1]), a = findClub(mm[4]); const x = +mm[2], y = +mm[3]; if (h === S.club) return x > y ? 1 : x < y ? -1 : 0; if (a === S.club) return y > x ? 1 : y < x ? -1 : 0; } }
    return 0;
  }
  function renderType(m, kind) {
    const tl = (String(m.title || '') + ' ' + String(m.body || '')).toLocaleLowerCase('tr');
    switch (kind) {
      case 'match': { const o = myOutcome(m); return o == null ? (hash32('t' + m.id) & 1 ? 'tunnel' : 'match') : o > 0 ? 'win' : o < 0 ? 'loss' : 'match'; }
      case 'recover': return 'recovery';
      case 'promo': return 'promotion';
      case 'releg': return 'relegation';
      case 'manager': return /antrenman|idman|çalış|kamp/.test(tl) ? 'training' : 'coach';
      case 'trial': return 'trials';
      case 'news': return /antrenman|idman/.test(tl) ? 'training' : /taraftar|tribün|stat/.test(tl) ? 'fans' : (hash32('n' + m.id) % 3 ? 'fans' : 'tunnel');
      default: return REND_TYPES.indexOf(kind) >= 0 ? kind : 'fans';
    }
  }
  function renderFile(m, type) {
    const T = NA.man && NA.man.types; if (!T) return null;
    let t = type, guard = 0;
    while (t && !(T[t] && T[t].length) && guard++ < 4) t = REND_FALLBACK[t];
    if (!t || !T[t] || !T[t].length) { const any = Object.keys(T).find(x => T[x] && T[x].length); if (!any) return null; t = any; }
    const list = T[t];
    return NA.base + list[hash32((m.id || 0) + ':' + (m.season || 0) + ':' + t) % list.length];
  }
  // haberin "sahibi" kulüp (renkler bu kulübe boyanır)
  function newsClub(m, kind) {
    const Cr = C(), S = Cr.state();
    const my = S && S.club ? Cr.club(S.club) : null;
    if (kind === 'national') return { id: '_tr', name: 'Türkiye', short: 'TÜR', c1: '#e30a17', c2: '#ffffff', prestige: 5 };
    if (kind === 'transfer' || kind === 'rumor' || kind === 'contract' || kind === 'club') { const id = findClub(m.title) || findClub(m.body); if (id) { try { return Cr.club(id); } catch (e) {} } }
    return my || NEUTRAL;
  }
  function matchTeams(m) {
    const Cr = C(), pl = matchOf(m);
    const club = (id) => { try { return id ? Cr.club(id) : null; } catch (e) { return null; } };
    if (pl) return { h: club(pl.h), a: club(pl.a), sc: [pl.gh, pl.ga], comp: pl.compName };
    const mm = /^(.*?)\s(\d+)\s*-\s*(\d+)\s(.*)$/.exec(m.title || '');
    if (mm) return { h: club(findClub(mm[1])), a: club(findClub(mm[4])), sc: [+mm[2], +mm[3]] };
    const b = /(\d+)\s*-\s*(\d+)/.exec(m.body || '');
    return { h: null, a: null, sc: b ? [+b[1], +b[2]] : null };
  }
  // görsel + yayın tarzı katmanlar
  function composeNewsArt(g, W, H, m, kind, base) {
    const u = H / 100, cx = W / 2, Cr = C(), S = Cr.state();
    const myClub = S && S.club ? Cr.club(S.club) : null;
    // cover yerleşim (dikeyde biraz yukarıdan kırp: yüzler/ana obje üst-orta bölgede)
    const iw = base.width, ih = base.height, sc = Math.max(W / iw, H / ih), dw = iw * sc, dh = ih * sc;
    g.drawImage(base, (W - dw) / 2, (H - dh) * 0.42, dw, dh);
    // okunurluk: alttan teal-siyah degrade + kenar kararması
    let gr = g.createLinearGradient(0, H * 0.45, 0, H);
    gr.addColorStop(0, 'rgba(4,22,24,0)'); gr.addColorStop(1, 'rgba(4,22,24,0.72)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    gr = g.createLinearGradient(0, 0, 0, H * 0.3); gr.addColorStop(0, 'rgba(4,22,24,0.38)'); gr.addColorStop(1, 'rgba(4,22,24,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H * 0.3);
    const rg = g.createRadialGradient(cx, H * 0.5, Math.min(W, H) * 0.35, cx, H * 0.5, Math.max(W, H) * 0.75);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,0.38)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
    const tag = KIND_TAG[kind] || 'HABER';
    const bad = kind === 'injury' || kind === 'releg' || kind === 'derby';
    const crestAt = (c, x, y, s) => { if (c) { try { TP.Crest.draw(g, x, y, s, fullClub(c)); } catch (e) {} } };
    if (kind === 'match' || kind === 'derby') {
      const t = matchTeams(m);
      let h = t.h, a = t.a;
      if (kind === 'derby' && (!h || !a)) { h = h || myClub; if (!a) { const txt = (m.title || '') + ' ' + (m.body || ''); const id = findClub(txt.split(myClub ? myClub.name : '§').join(' ')); try { a = id ? Cr.club(id) : null; } catch (e) {} } }
      // alt üçte bir skor bandı (yayın tarzı)
      const bw = Math.min(W * 0.86, 150 * u), bh = 22 * u, bx = cx - bw / 2, by = H - bh - 7 * u;
      g.fillStyle = 'rgba(5,24,26,0.9)'; rr(g, bx, by, bw, bh, 3 * u); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = Math.max(1, 0.5 * u); g.stroke();
      const hasSc = t.sc && kind === 'match' || (t.sc && kind === 'derby');
      const sw = 34 * u;
      g.fillStyle = '#f4f1e8'; rr(g, cx - sw / 2, by + 2.5 * u, sw, bh - 5 * u, 2 * u); g.fill();
      artText(g, hasSc ? `${t.sc[0]} - ${t.sc[1]}` : 'VS', cx, by + bh / 2 + 0.5 * u, (hasSc ? 13 : 10) * u, '#0b2a2a');
      const side = (c, right) => {
        if (!c) return;
        const x0 = right ? cx + sw / 2 + 4 * u : cx - sw / 2 - 4 * u;
        const cs = 30 * u;
        crestAt(c, right ? bx + bw - cs * 0.42 : bx + cs * 0.42, by + bh / 2 - 3 * u, cs);
        const label = String(c.short || c.name || '').toLocaleUpperCase('tr').slice(0, 4);
        artText(g, label, right ? x0 + (bx + bw - cs * 0.9 - x0) / 2 : x0 - (x0 - bx - cs * 0.9) / 2, by + bh / 2 + 0.5 * u, 10 * u, '#fff', 'center', 900);
      };
      side(h, false); side(a, true);
      const comp = t.comp ? String(t.comp).toLocaleUpperCase('tr').slice(0, 26) : '';
      if (comp && W > 400) artText(g, comp, cx, by - 4 * u, 4.6 * u, 'rgba(255,255,255,0.85)', 'center', 800);
    } else if (kind === 'transfer' || kind === 'rumor' || kind === 'contract' || kind === 'club') {
      const k = newsClub(m, kind);
      if (k && k !== NEUTRAL) crestAt(k, W - 24 * u, H - 26 * u, 40 * u);
      if (kind === 'rumor') artText(g, '?', W - 46 * u, H - 40 * u, 20 * u, '#ffd23f');
    } else if (kind === 'national') {
      artFlagTR(g, W - 40 * u, H - 30 * u, 32 * u, 22 * u);
    } else if (myClub) {
      const big = kind === 'trophy' || kind === 'promo' || kind === 'releg' || kind === 'season';
      const s = big ? 34 * u : 22 * u;
      crestAt(myClub, W - s * 0.62 - 3 * u, H - s * 0.66 - 3 * u, s);
    }
    artTag(g, tag, 5 * u, 6 * u, u, bad ? '#ff6b6b' : kind === 'national' ? '#ffffff' : '#ffd23f', bad ? '#fff' : kind === 'national' ? '#c00812' : '#1a1405');
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, H - Math.max(2, u * 0.8), W, Math.max(2, u * 0.8));
  }
  // null → henüz hazır değil (ağ bekleniyor); dize → dataURL
  function artURL(m, sz) {
    const size = ART_SIZES[sz] || ART_SIZES.th;
    const cache = artCache(size), key = m.id + '|' + m.season;
    if (cache.has(key)) return cache.get(key);
    if (typeof document === 'undefined') return BLANK;
    const kind = newsKind(m);
    if (kind === 'card' && !TP.Icons.ready(newsCards(C().state()))) return null;
    const { width: W, height: H, limit } = size;
    if (NA.st === 'idle') loadManifest();
    if (NA.st === 'loading') return null;
    let base = null;
    if (NA.st === 'ok' && TP.Crest) {
      const file = renderFile(m, renderType(m, kind));
      if (file) { base = recolored(file, newsClub(m, kind), 960); if (base === null) return null; }
    }
    const cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H;
    const g = cvs.getContext('2d'); if (!g) return BLANK;
    let url = BLANK;
    try { if (base) composeNewsArt(g, W, H, m, kind, base); else drawNewsArt(g, W, H, m, kind); url = cvs.toDataURL('image/jpeg', sz === 'hd' ? 0.88 : 0.84); }
    catch (e) { console.warn('[kariyer haber görseli]', e); try { drawNewsArt(g, W, H, m, kind); url = cvs.toDataURL('image/jpeg', 0.86); } catch (e2) {} }
    const fontsOk = !document.fonts || !document.fonts.check || document.fonts.check('900 20px Rubik');
    if (fontsOk) { cache.set(key, url); if (cache.size > limit) cache.delete(cache.keys().next().value); }
    return url;
  }
  // liste/detay için <img>: önbellekteyse hemen, değilse fillArts() kare kare doldurur
  function msgDecor(m) {
    for (const f of UIX.msg) { try { const d = f(m); if (d) return d; } catch (e) { console.error('[kariyer mesaj süsü]', e); } }
    return null;
  }
  const kindTag = (m) => msgDecor(m)?.tag || KIND_TAG[newsKind(m)] || 'HABER';
  function artImg(m, sz, cls) {
    const deco = msgDecor(m)?.art?.(sz, cls);
    if (deco) return deco;
    const src = (sz === 'hd' ? artURL(m, sz) : artCache(ART_SIZES[sz]).get(m.id + '|' + m.season)) || BLANK;
    return `<img class="ka-art ka-art-${sz} ${cls || ''}" src="${src}" alt="" data-art="${m.id}" data-sz="${sz}"${src === BLANK ? ' data-pending="1"' : ''}>`;
  }
  let artTimer = 0, artTimeout = 0;
  function fillArts() {
    const r = $root(); if (!r || artTimer || typeof requestAnimationFrame !== 'function') return;
    const step = () => {
      artTimer = 0;
      const imgs = r.querySelectorAll('img[data-pending]'); if (!imgs.length || !C() || !C().active()) return;
      const box = C().inbox(); const t0 = performance.now(); let waiting = false;
      // önce büyük (hd) görsel, sonra görünür sıradakiler
      const list = Array.from(imgs).sort((a, b) => (b.dataset.sz === 'hd') - (a.dataset.sz === 'hd'));
      for (const im of list) {
        const m = box.find(x => x.id === +im.dataset.art);
        if (!m) { im.removeAttribute('data-pending'); continue; }
        const url = artURL(m, im.dataset.sz);
        if (url == null) { waiting = true; continue; }
        im.removeAttribute('data-pending'); im.src = url;
        if (performance.now() - t0 > 10) break;
      }
      if (!r.querySelector('img[data-pending]')) return;
      if (waiting && performance.now() - t0 < 2) { clearTimeout(artTimeout); artTimeout = setTimeout(() => fillArts(), 80); }
      else artTimer = requestAnimationFrame(step);
    };
    artTimer = requestAnimationFrame(step);
  }

  let sceneTimer, currentScene;
  // ---------------------------------------------------------------- ekran arka planları (assets/bg, boyanmış + bulanık, teal örtü altında)
  const BG = { el: null, cur: '', want: '', layers: null, flip: 0 };
  function bgName() {
    const v = ui.view;
    if (v === 'prematch') return 'tunnel';
    if (v === 'post') return 'locker-room';
    if (v === 'trials') return 'training-ground';
    if (v === 'signing') return 'office';
    if (v === 'hub') return ({ train: 'training-ground', inbox: 'press-room', transfer: 'office', life: 'office', player: 'locker-room', cxtraits: 'locker-room', cxstyle: 'training-ground', cxcoop: 'training-ground', cxsponsor: 'office' })[ui.tab] || 'stadium-night';
    return 'stadium-night';
  }
  function bgClub() { try { const S = C() && C().state(); if (S && S.club) return C().club(S.club); } catch (e) {} return NEUTRAL; }
  function applyBg(late) {
    const r = $root(); if (!r || typeof document === 'undefined') return;
    if (!BG.el) {
      BG.el = document.createElement('div'); BG.el.className = 'ka-bgl'; BG.el.setAttribute('aria-hidden', 'true');
      BG.layers = [document.createElement('i'), document.createElement('i')]; BG.layers.forEach(x => BG.el.appendChild(x));
    }
    if (BG.el.parentNode !== r || r.firstChild !== BG.el) r.insertBefore(BG.el, r.firstChild);
    if (NA.st === 'idle') loadManifest();
    if (NA.st !== 'ok' || !NA.man.bg) return;
    const name = bgName(), club = bgClub(), rel = NA.man.bg[name] || NA.man.bg['stadium-night'];
    if (!rel) return;
    const want = name + '|' + club.c1 + '|' + club.c2;
    if (BG.cur === want) return;
    BG.want = want;
    const done = (url) => {
      if (BG.want !== want || !url) return;
      BG.cur = want; BG.flip ^= 1;
      const on = BG.layers[BG.flip], off = BG.layers[BG.flip ^ 1];
      on.style.backgroundImage = `url("${url}")`; on.classList.add('on'); off.classList.remove('on');
    };
    if (NA.bgUrl.has(want)) { done(NA.bgUrl.get(want)); return; }
    let src; try { src = new URL(rel, NA.base).href; } catch (e) { return; }
    const cvs = recolored(src, club, 1280);
    if (cvs === null) return; // yükleniyor → naKick tekrar çağırır
    if (cvs === false) { NA.bgUrl.set(want, ''); return; }
    const fin = (url) => { NA.bgUrl.set(want, url); if (NA.bgUrl.size > 24) { const k0 = NA.bgUrl.keys().next().value; const u0 = NA.bgUrl.get(k0); NA.bgUrl.delete(k0); if (u0 && u0.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(u0), 3000); } done(url); };
    if (cvs.toBlob) cvs.toBlob(b => fin(b ? URL.createObjectURL(b) : ''), 'image/jpeg', 0.85);
    else fin(cvs.toDataURL('image/jpeg', 0.85));
  }

  // ---------------------------------------------------------------- render
  // ---------------------------------------------------------------- vurgu rengi = kulübün rengi
  // kulüpsüz → karakterin forma rengi; milli maç ekranları → milli takım rengi. Lacivert zeminde okunmazsa açılmış bir ton (--ka-acc-nav) kullanılır.
  const NAVY = [13, 28, 56];
  const rgbArr = (h) => { const n = parseInt(String(h || '').replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; };
  const relLum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ctr = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hexOf = (c) => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  // lacivert üstünde görünür ton: yeterli kontrast yoksa beyaza doğru aç.
  // Renksiz tonlar (siyah/gri forma) açılınca gri kalır ve buton pasif görünür → doğrudan beyaz.
  function onNavy(h) { let c = rgbArr(h); if (Math.max(...c) - Math.min(...c) < 40) return '#FFFFFF'; for (let i = 0; i < 10 && ctr(c, NAVY) < 3; i++) c = c.map(v => v + (255 - v) * 0.22); return hexOf(c); }
  let accKey = '';
  function accentColor() {
    const Cr = C(); const S = Cr && Cr.state && Cr.state(); if (!S) return null;
    let nat = false;
    try {
      if (ui.view === 'prematch') { const u = Cr.upcoming(); nat = !!(u && u.fx && u.fx.nat); }
      else if (ui.view === 'post') { const m = ui.post && ui.post.match; nat = !!(m && (m.comp === 'nat' || m.nat)); }
    } catch (e) {}
    if (nat) { try { const n = Cr.club('TR'); if (n && n.c1) return n.c1; } catch (e) {} return '#D93F3F'; }
    if (S.club) { try { const k = Cr.club(S.club); if (k && k.c1) return k.c1; } catch (e) {} }
    return (S.p && S.p.char && S.p.char.c1) || null;
  }
  function applyAccent(r) {
    const col = accentColor(); if (!col) return;
    if (TP.Theme && TP.Theme.setAccent) TP.Theme.setAccent(col);
    if (accKey === col) return; accKey = col;
    const nav = onNavy(col), navInk = ctr(rgbArr(nav), [255, 255, 255]) >= ctr(rgbArr(nav), [26, 20, 5]) ? '#FFFFFF' : '#1A1405';
    r.style.setProperty('--ka-acc-nav', nav); r.style.setProperty('--ka-acc-nav-ink', navInk);
  }
  // banner şeritleri için iki kulüp rengi: lacivertte daha görünür olan öne
  function stripeCols(c) {
    if (!c) return [null, null];
    // çok açık renkler (beyaz forma) lacivertte göz yormasın: biraz kıs
    const tame = (h) => relLum(rgbArr(h)) > 0.7 ? hexOf(rgbArr(h).map((v, i) => v + (NAVY[i] - v) * 0.3)) : h;
    const a = c.c1 || '#888888', b = c.c2 || a;
    return (ctr(rgbArr(a), NAVY) >= ctr(rgbArr(b), NAVY) ? [a, b] : [b, a]).map(tame);
  }
  // kart başlıkları (.ka-h): BÜYÜK HARF metinleri cümle düzenine çevir (E tasarımı: "Gelen kutusu")
  const KEEP_UP = new Set(['XP', 'GP', 'ÖP', 'TD', 'VS', 'TR', 'MVP', 'OVR', 'P1', 'P2']);
  function sentence(t, first) {
    return t.split(' · ').map((seg, si) => {
      if (!/\p{Lu}{2}/u.test(seg) || seg !== seg.toLocaleUpperCase('tr')) return seg;
      let out = seg.split(/(\s+)/).map(w => KEEP_UP.has(w.replace(/[^\p{L}\d]/gu, '')) || /\d/.test(w) ? w : w.toLocaleLowerCase('tr')).join('');
      if (first && si === 0) out = out.replace(/\p{L}/u, ch => ch.toLocaleUpperCase('tr'));
      return out;
    }).join(' · ');
  }
  function tidyHeads(r) {
    r.querySelectorAll('.ka-h').forEach(h => {
      let first = true;
      for (const n of h.childNodes) {
        if (n.nodeType === 3) { if (n.nodeValue.trim()) { n.nodeValue = sentence(n.nodeValue, first); first = false; } }
        else if (!n.classList || !n.classList.contains('ka-link')) first = false;
      }
    });
  }
  let lastDrawn = null;
  function render() {
    const r = $root(); if (!r) return;
    try { applyAccent(r); } catch (e) {}
    kits = [];
    // aynı sekme yeniden çizilirse giriş animasyonları tekrar oynamasın
    ui.tabStill = lastDrawn === ui.view + '/' + ui.tab; lastDrawn = ui.view + '/' + ui.tab;
    let html = '';
    try {
      const Cr = C();
      if (!Cr) html = topbar('Kariyer') + empty('Kariyer modülü yüklenemedi.');
      else html = (UIX.views[ui.view] || { slots: vSlots, wizard: vWizard, trials: vTrials, signing: vSigning, hub: vHub, prematch: vPrematch, post: vPost, ceremony: vCeremony, retired: vRetired }[ui.view] || vSlots)();
    } catch (err) {
      console.error(err);
      html = topbar('Kariyer') + empty('Bir hata oluştu: ' + err.message);
    }
    // modal açıkken yeniden çizilirse açılış animasyonu tekrar oynamasın
    const modalStill = modalOpen; modalOpen = !!ui.modal;
    if (ui.modal) html += `<div class="ka-modal" data-a="modalBg"><div class="ka-mbox${modalStill ? ' still' : ''}" role="dialog">${typeof ui.modal === 'function' ? ui.modal() : ui.modal}</div></div>`;
    const scene = !ui.modal && ['hub', 'post', 'transferDeadline'].includes(ui.view) ? TP.CareerJourney?.scene() : null;
    if (scene) {
      html += `<div class="ka-scene" role="status"><span aria-hidden="true">${scene.icon}</span><h2>${esc(scene.headline)}</h2>
        <button class="btn ghost small" data-a="dismissScene" data-autofocus>Geç</button></div>`;
    }
    if (scene !== currentScene) {
      clearTimeout(sceneTimer);
      currentScene = scene;
      if (scene) sceneTimer = setTimeout(() => {
        if (TP.CareerJourney.scene() === scene) ACT.dismissScene();
      }, 3000);
    }
    r.innerHTML = `<div class="ka-root ka-v-${ui.view}">${html}</div>`;
    tidyHeads(r);
    TP.Icons.paint(r);
    if (scene) {
      for (const child of r.firstElementChild.children) child.inert = !child.classList.contains('ka-scene');
    }
    applyBg(); drawAll(); startLoop(); fillArts();
    if (ui.view === 'hub') takeSnap();
    const f = r.querySelector('.ka-scene button') || r.querySelector('[data-autofocus]') || r.querySelector('.ka-mbox .btn.primary') || r.querySelector('.ka-back');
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
    return topbar('Kariyer Kayıtları', '3 kayıt yuvası') + `<main class="ka-main ka-dark ka-stage-main"><div class="ka-slots">${sl.map(s => {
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
    return topbar('Yeni Kariyer', 'Oyuncunu yarat') + `<main class="ka-main ka-dark ka-stage-main"><div class="ka-wiz">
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
    return topbar('Teklifler', `Seçme puanın: ${S.trials.score}/100`) + `<main class="ka-main ka-dark ka-stage-main"><div class="ka-sign">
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
  // "E · Menajer Masası": solda lacivert yan menü, sağda lacivert banner + beyaz kartlar
  const svgI = (d, s = 17, sw = 2) => `<svg class="ka-ic" aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICP = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    inbox: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    player: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    train: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    cxtraits: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    table: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    rival: '<circle cx="9" cy="14" r="5"/><path d="M12 10l8-4v4l-6 2"/>',
    career: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    legendPath: '<path d="M5 21V4h12l-2 4 2 4H5"/>',
    transfer: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    cxsponsor: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
    life: '<path d="M4 9h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>',
    cxtrophy: '<circle cx="12" cy="15" r="5"/><path d="M8.5 3l3.5 7 3.5-7"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    cxstyle: '<path d="M8 3l-5 4 3 3 2-1v12h8V9l2 1 3-3-5-4a4 4 0 0 1-8 0z"/>',
    cxcoop: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
    dot: '<circle cx="12" cy="12" r="3"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    next: '<path d="M9 6l6 6-6 6"/>',
    ff: '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>',
    whistle: '<circle cx="9" cy="14" r="5"/><path d="M12 10l8-4v4l-6 2"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    paper: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    cross: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
    flag: '<path d="M5 21V4h12l-2 4 2 4H5"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
    money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  };
  const ic = (k, s, sw) => svgI(ICP[k] || ICP.dot, s, sw);
  const POS_SHORT = { FW: 'FOR', MF: 'OS', DF: 'DEF' };
  // banner şeritleri: turuncu + kulüp rengi (yarı saydam)
  function stripes(club) {
    const [a, b] = stripeCols(club);
    return `<svg class="ka-ban-stripes" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><path class="s1" d="M540 0 H650 L500 200 H390 Z"${a ? ` style="fill:${esc(a)}"` : ''}/><path class="s2" d="M680 0 H716 L566 200 H530 Z"${b ? ` style="fill:${esc(b)}"` : ''}/></svg>`;
  }
  function nextLabel(u, S) {
    if (!u) return '';
    const todo = !TP.CareerJourney?.deadline() && C().todos()[0];
    if (todo) return todo.label;
    const plays = u.fx && (u.role === 'start' || u.role === 'sub');
    const first = isFirstLeagueMatch(S, u);
    return u.kind === 'end' ? 'Sezon sonu törenine geç'
      : TP.CareerJourney?.deadline() ? 'Transfer son günü'
      : plays ? (first ? 'İlk maça hazırlan' : 'Maça hazırlan')
      : u.fx ? 'Maç sonucuna geç' : 'Takvimde ilerle';
  }
  const seasonTxt = (Cr, S) => { const y = Cr.START_YEAR + S.season - 1; return `${y}-${String(y + 1).slice(2)}`; };
  function clubBanner(u) {
    const Cr = C(), S = Cr.state(), p = Cr.player();
    const club = S.club ? Cr.club(S.club) : null;
    const tr = club ? tableRowOf(club.id) : null;
    const [mon, wk] = u ? String(u.label).split(' · ') : ['', ''];
    const pills = [];
    if (tr) pills.push(`${tr.row.pos}. sıra · ${tr.row.pts} puan`);
    pills.push(p.contract ? 'Rol: ' + Cr.ROLES[p.contract.role] : 'Serbest oyuncu');
    if (TP.CareerJourney?.captain()) pills.push('Kaptan');
    const label = nextLabel(u, S);
    const todos = TP.CareerJourney?.deadline() ? [] : Cr.todos(), rest = todos.length - 1;
    return `<section class="ka-ban ka-dark" aria-label="Kulüp">${stripes(club)}
      <div class="ka-ban-in">
        <div class="ka-ban-id">${club ? badge(club, 'ban') : '<div class="ka-noclub">?</div>'}
          <div class="ka-ban-tx"><small class="ka-ban-sub">${club ? esc(Cr.leagueName(club.league)) : 'Kulüpsüz'} · ${seasonTxt(Cr, S)}</small>
            <h1 class="ka-ban-name">${club ? esc(club.name) : 'Serbest oyuncu'}</h1>
            <div class="ka-ban-pills">${pills.map(x => `<span class="ka-bp">${esc(x)}</span>`).join('')}</div></div></div>
        <div class="ka-ban-r">
          <div class="ka-ban-meta">${u ? `<span>${ic('cal', 16)}<b>${esc(wk || '')}</b> · ${esc(mon || '')}</span>` : ''}
            <button class="ka-ban-m" data-a="tab" data-t="life" title="Bakiye">${ic('money', 16)}<b>${M(p.money)}</b></button>
            <button class="ka-ban-m" data-a="tab" data-t="train" title="Kondisyon">${ic('heart', 16)}<b>${p.fitness}</b>/100</button></div>
          ${u ? `<button class="ka-go${todos.length ? ' todo' : ''}" data-a="nextMatch"${ui.tab === 'home' ? ' data-autofocus' : ''}>Devam: ${esc(label)}${rest > 0 ? `<span class="ka-go-n" aria-label="Sırada ${rest} iş daha">+${rest}</span>` : ''} ${ic('next', 18, 3)}</button>` : ''}
        </div>
      </div></section>`;
  }
  function playerBanner() {
    const Cr = C(), S = Cr.state(), p = Cr.player(), c = p.contract;
    const club = S.club ? Cr.club(S.club) : null;
    const num = p.char && p.char.number;
    const pills = [`<span class="ka-bp acc">${esc(p.posName)}</span>`, `<span class="ka-bp">${TP.CareerJourney?.captain() ? '© ' : ''}${c ? Cr.ROLES[c.role] : 'Serbest oyuncu'}</span>`, `<span class="ka-bp">${p.age} yaş · ${esc(Cr.nationName ? Cr.nationName('TR') : 'Türkiye')}</span>`];
    return `<section class="ka-ban ka-ban-pl ka-dark" aria-label="Oyuncu">${stripes(club)}
      <div class="ka-ban-in">
        <div class="ka-ban-id">${avatar(meChar(), 'ka-ban-av')}
          <div class="ka-ban-tx"><small class="ka-ban-sub">${club ? badge(club, 'sm') : ''}${club ? esc(club.name) : 'Kulüpsüz'}${num ? ' · #' + num : ''}</small>
            <h1 class="ka-ban-name">${esc(p.name)}</h1>
            <div class="ka-ban-pills">${pills.join('')}</div>
            <div class="ka-ban-xp"><span>Seviye ${p.level}</span>${bar(p.xp, p.xpNeed, 'w', 'Seviye ilerlemesi')}<small>${p.xp}/${p.xpNeed} XP</small></div></div></div>
        <div class="ka-ban-r row">
          <dl class="ka-ban-kv"><div><dt>Piyasa değeri</dt><dd>${M(p.value)}</dd></div><div><dt>Sözleşme</dt><dd>${c ? c.years + ' yıl kaldı' : '—'}</dd></div>
            <div><dt>Maaş</dt><dd>${c ? M(c.wage) + ' / hf' : '—'}</dd></div><div><dt>Potansiyel</dt><dd>${p.pot.join('–')}</dd></div></dl>
          <div class="ka-ban-ovr"><b>${p.ovr}</b><small>Genel güç</small></div>
        </div>
      </div></section>`;
  }
  function vHub() {
    const Cr = C(), S = Cr.state(), p = Cr.player();
    const un = Cr.unread(), offers = Cr.offers().length;
    const traits = TP.CareerTraits;
    const unlock = traits?.nextUnlock();
    const ready = traits?.readyCards() || [];
    const gp = Cr.ATTRS.some(k => Cr.canUpgrade(k)) ? p.dp : 0;
    const op = unlock ? traits.state().pts : 0;
    const playerActions = [];
    if (gp) playerActions.push({ label: 'Stat geliştir', amount: `${gp} GP`, target: 'data-a="openStatUpgrades"' });
    if (op) playerActions.push({ label: 'Özellik aç', amount: `${op} ÖP`, target: `data-a="cxtrGo" data-s="tree" data-id="${esc(unlock)}"` });
    if (ready.length) playerActions.push({ label: 'Kart yükselt', amount: `${ready.length} hazır`, target: `data-a="cxtrGo" data-s="cards" data-k="${esc(ready[0])}"` });
    const baseTabs = ['home', 'inbox', 'player', 'train', 'cal', 'table', 'career', 'transfer', 'life', 'settings'];
    const extensions = UIX.tabs.filter(t => !HUB_SECTIONS.some(section => section.tabs.some(([id]) => id === t.id)));
    const sections = HUB_SECTIONS.map(section => ({ ...section, tabs: section.tabs.filter(([id]) =>
      baseTabs.includes(id) || UIX.tabs.some(t => t.id === id)) }));
    sections[3].tabs.push(...extensions.map(t => [t.id, t.name]));
    const dot = (n, cls, label) => n ? `<i class="ka-dot ${cls || ''}" role="img" aria-label="${esc(label)}">${n}</i>` : '';
    const badgeFor = (id) => id === 'inbox' ? dot(un, '', `${un} okunmamış`)
      : id === 'player' ? dot(gp, 'y', `${gp} harcanabilir gelişim puanı`)
      : id === 'cxtraits' ? dot(op + ready.length, 'y', `${op} özellik puanı, ${ready.length} kart yükseltmeye hazır`)
      : id === 'transfer' ? dot(offers, 'y', `${offers} teklif`) : '';
    const nav = sections.map(section => `<div class="ka-side-grp" role="group" aria-label="${esc(section.name)}"><span class="ka-side-h" aria-hidden="true">${esc(section.name)}</span>
      ${section.tabs.map(([id, name]) => `<button class="ka-side-it ${ui.tab === id ? 'on' : ''}" ${ui.tab === id ? 'aria-current="page"' : ''} data-a="tab" data-t="${id}">${ic(id)}<span>${esc(name)}</span>${badgeFor(id)}</button>`).join('')}</div>`).join('');
    const u = Cr.upcoming();
    const side = `<aside class="ka-side ka-dark">
      <div class="ka-side-logo"><b>ROUNDIES</b><small>KARİYER</small></div>
      <button class="ka-side-me" data-a="tab" data-t="player">${avatar(meChar(), 'ka-side-av')}<span><b>${esc(p.name)}</b><small>${POS_SHORT[p.pos] || p.pos} · ${p.ovr} · Sv. ${p.level}</small></span></button>
      <nav class="ka-side-nav ka-hub-nav" aria-label="Kariyer">${nav}</nav>
      <button class="ka-back ka-side-back" data-a="back" title="Geri (Esc)">${ic('back', 16, 2.5)}<span>${ui.tab === 'home' ? 'Kayıtlara dön' : 'Özete dön'}</span><kbd>Esc</kbd></button>
    </aside>`;
    const extTab = UIX.tabs.find(t => t.id === ui.tab);
    let body = extTab ? (() => { try { return extTab.render(); } catch (e) { console.error(e); return empty('Bu bölüm açılamadı.'); } })()
      : ({ player: tPlayer, train: tTrain, cal: tCal, table: tTable, inbox: tInbox, transfer: tTransfer, life: tLife, career: tCareer, settings: tSettings }[ui.tab] || tHome)(playerActions);
    if (!extTab && ui.tab === 'career') body += extSlot(ui.tab, { u });
    const banner = extTab?.banner === false || ui.tab === 'life' ? '' : ui.tab === 'player' ? playerBanner() : clubBanner(u);
    // rozetin sebebi: rozetli sekmede en üstte ne yapılacağını söyleyen şerit.
    // Devam düğmesiyle gelindiyse o işin şeridi (geçilebilirse "Şimdilik geç" ile) aynı sekmedeki rozet şeridinin yerini alır.
    const todo = [];
    const devam = ui.todo && Cr.todos().find(t => t.key.split(':')[0] === ui.todo && t.tab === ui.tab);
    if (devam) todo.push(devamStrip(devam));
    if (ui.tab === 'player' && gp && !devam) todo.push(`<div class="ka-todo-strip"><span class="tds-n">${gp}</span><span class="tds-tx"><b>${gp} gelişim puanın (GP) var</b><small>Aşağıdaki Statlar tablosunda bir statın yanındaki <em>+ GP</em> düğmesine basarak harca.</small></span><button class="btn primary small" data-a="openStatUpgrades">Statlara git</button></div>`);
    // Özellikler: ÖP ve kart işi tek ince şeritte; düğmeler sekmeye gitmekle kalmaz, ilgili öğeyi seçip eylem düğmesine odaklar
    const tdItem = (n, b, btn) => `<span class="tds-it"><span class="tds-n">${n}</span><b>${b}</b>${btn}</span>`;
    if (ui.tab === 'cxtraits' && (op || ready.length) && !devam) todo.push(`<div class="ka-todo-strip multi">${[
      op ? tdItem(op, 'özellik puanın (ÖP) var', `<button class="btn primary small" data-a="cxtrGo" data-s="tree" data-id="${esc(unlock)}">Özellik aç</button>`) : '',
      ready.length ? tdItem(ready.length, `yetenek kartı yükseltmeye hazır`, `<button class="btn primary small" data-a="cxtrGo" data-s="cards" data-k="${esc(ready[0])}">Kartı yükselt</button>`) : '',
    ].join('')}</div>`);
    return `<div class="ka-shell">${side}<main class="ka-main ka-hub-main ka-t-${esc(ui.tab)}">${banner}${extSlot('band', { u })}${todo.join('')}<div class="ka-hub-body">${body}</div></main></div>`;
  }

  function devamStrip(t) {
    const must = t.lv === 'must';
    const why = must ? (t.expiring ? 'Cevap vermezsen bu soru bu hafta düşer.' : 'Maça geçmeden önce bunu yapmalısın.') : t.hint || 'İstersen şimdilik geçip devam edebilirsin.';
    return `<div class="ka-todo-strip devam${must ? ' must' : ''}" role="status"><span class="tds-n">${t.n || '!'}</span>
      <span class="tds-tx"><b>${esc(t.label)}</b><small>${esc(why)}</small></span>
      ${t.alt ? `<button class="btn primary small" data-a="${esc(t.alt.a)}">${esc(t.alt.label)}</button>` : ''}
      ${must ? '' : `<button class="btn ghost small" data-a="todoSkip" data-k="${esc(t.key)}">Şimdilik geç ${ic('next', 14, 3)}</button>`}</div>`;
  }
  // Devam'ın götürdüğü iş: ui.todo türü ('msg', 'gp'…) tutar, aynı türün sıradaki işi de şeridi gösterir
  function goTodo(t) {
    ui.todo = t.key.split(':')[0];
    const dataset = {};
    for (const k in t.go) if (k !== 'a') dataset[k] = String(t.go[k]);
    ACT[t.go.a]?.({ dataset });
  }

  // ---------------- Ana Sayfa (Özet)
  function tableRowOf(id) {
    try { const c = C().club(id); if (!c || !c.league) return null; const t = C().table(c.league); const r = t.find(x => x.id === id); return r ? { row: r, n: t.length } : null; } catch (e) { return null; }
  }
  const formFm = (f) => (f || []).slice(-5).map(x => `<i class="fm ${x}">${x}</i>`).join('');
  function nextTeam(c, right) {
    const tr = tableRowOf(c.id);
    return `<div class="ka-nx-team ${right ? 'rt' : ''}">${badge(c, 'xxl')}<b>${esc(c.name)}</b>
      <small>${tr ? `${tr.row.pos}. sıra · ${tr.row.pts} puan` : esc(c.city || '')}</small>${tr && tr.row.form && tr.row.form.length ? `<span class="ka-nx-form">${formFm(tr.row.form)}</span>` : ''}</div>`;
  }
  function newsCard(m) {
    const Cr = C(), y = Cr.START_YEAR + (m.season || 1) - 1;
    return `<button class="ka-ncard ${m.read ? '' : 'unread'}" data-a="openMsg" data-id="${m.id}">
      ${artImg(m, 'card')}<span class="ka-ncard-t"><em>${esc(kindTag(m))}</em><b>${esc(m.title)}</b><small>${esc(Cr.weekLabel(m.wk).split(' · ')[0].replace(/\d{4}/, '').trim())} ${y}-${String(y + 1).slice(2)} · ${esc(FROMSRC[m.type] || 'Mesaj')}</small></span></button>`;
  }
  function isFirstLeagueMatch(state, upcoming) {
    return state.season === 1 && (!upcoming.fx || upcoming.fx.comp === 'league') &&
      !state.played.some(match => match.comp === 'league' && match.rating != null);
  }
  // mini saha: maç formatına göre iki takımın dizilişi (kendi renkleri; sen turuncu halkalı)
  function miniPitch(u) {
    const n = Math.max(1, Math.min(6, u.fmt || 3));
    const lay = { 1: [[.5]], 2: [[.35], [.65]], 3: [[.5], [.28, .72]], 4: [[.5], [.3, .7], [.5]], 5: [[.5], [.25, .75], [.3, .7]], 6: [[.5], [.25, .75], [.2, .5, .8]] }[n] || [[.5]];
    const cols = [.1, .27, .42];
    const dots = (side, club, mine) => {
      let out = '', idx = 0;
      lay.forEach((ys, ci) => ys.forEach(y => {
        const x = side === 0 ? cols[ci] : 1 - cols[ci];
        const me = mine && ci === lay.length - 1 && idx++ === 0;
        out += `<circle cx="${(x * 520).toFixed(0)}" cy="${(y * 300).toFixed(0)}" r="${me ? 17 : 14}" style="fill:${esc(club.c1 || '#888')};stroke:${me ? 'var(--e-acc)' : esc(club.c2 || '#fff')}" stroke-width="${me ? 5 : 3}"/>`;
      }));
      return out;
    };
    return `<svg class="ka-mpitch" viewBox="0 0 520 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${n}v${n} diziliş">
      <rect width="520" height="300" class="g"/>${[0, 1, 2, 3, 4, 5, 6, 7].map(i => i % 2 ? `<rect x="${i * 65}" width="65" height="300" class="g2"/>` : '').join('')}
      <g class="ln"><rect x="14" y="14" width="492" height="272" rx="2"/><path d="M260 14V286"/><circle cx="260" cy="150" r="46"/><rect x="14" y="95" width="50" height="110"/><rect x="456" y="95" width="50" height="110"/></g>
      ${dots(0, u.home, u.meSide === 0)}${dots(1, u.away, u.meSide === 1)}<circle cx="260" cy="150" r="7" fill="#fff" stroke="#0A0E14" stroke-width="2"/></svg>`;
  }
  function lastMeeting(a, b) {
    const S = C().state(); const pl = (S.played || []).filter(x => (x.h === a && x.a === b) || (x.h === b && x.a === a));
    const x = pl[pl.length - 1]; if (!x) return '—';
    return x.h === a ? `${x.gh} - ${x.ga}` : `${x.ga} - ${x.gh}`;
  }
  function preMatchCard(u, p, S, note) {
    if (!u.fx) {
      const Cr = C(), it = Cr.calendar().find(x => x.i > u.i && x.fx);
      if (it) {
        const fx = it.fx, side = [S.club, 'TR'].includes(fx.h) ? 0 : 1;
        const pu = { fx, label: it.label, home: Cr.club(fx.h), away: Cr.club(fx.a), meSide: side, fmt: fx.fmt, compName: fx.compName, round: fx.round, allowDraw: fx.allowDraw, role: 'next', roleText: 'Sıradaki maç · ' + it.label, derby: false };
        return preMatchCard(pu, p, S, `<div class="ka-alert">Bu hafta: ${esc(u.kindName || u.label)} · takvim sıradaki maç haftasına ilerler.</div>`);
      }
      return `<section class="ka-card ka-hm-pre"><div class="ka-ch"><h2>${esc(u.kindName || 'Bu hafta')}</h2><span class="ka-ch-r">${esc(u.label)}</span></div>
        <p class="ka-muted">${u.role === 'none' ? 'Kulübün yok — Transfer & Sözleşme sekmesinden teklifleri değerlendir.' : 'Takvim, sıradaki maç haftasına otomatik ilerler.'}</p>
        <div class="ka-row"><button class="btn primary" data-a="nextMatch">${esc(nextLabel(u, S))} ›</button></div></section>`;
    }
    const H = u.home, A = u.away, th = tableRowOf(H.id), ta = tableRowOf(A.id);
    const row = (l, a, b) => `<div class="ka-cmp-r"><b>${a}</b><span>${l}</span><b>${b}</b></div>`;
    const short = (c) => esc(c.short || c.name);
    return `<section class="ka-card ka-hm-pre">
      <div class="ka-ch"><h2>${u.role === 'next' ? 'Sıradaki maç' : 'Maç önü'} · ${esc(H.name)} – ${esc(A.name)}</h2><span class="ka-ch-r">${u.role === 'next' ? esc(u.label) + ' · ' : ''}${esc(u.compName)} · ${esc(u.round)} · ${u.meSide === 0 ? 'İç saha' : 'Deplasman'}</span></div>
      <div class="ka-hm-pre-b">
        <div class="ka-hm-pitch">${miniPitch(u)}</div>
        <div class="ka-cmp2">
          <div class="ka-cmp-top"><span class="ka-cmp-t">${badge(H, 'md')}<b>${short(H)}</b></span><span class="ka-cmp-vs">VS</span><span class="ka-cmp-t rt"><b>${short(A)}</b>${badge(A, 'md')}</span></div>
          ${row('Sıra', th ? th.row.pos + '.' : '—', ta ? ta.row.pos + '.' : '—')}
          ${row('Son 5', th && th.row.form.length ? `<span class="ka-f5">${formFm(th.row.form)}</span>` : '—', ta && ta.row.form.length ? `<span class="ka-f5">${formFm(ta.row.form)}</span>` : '—')}
          ${row('Atılan / yenen', th ? `${th.row.gf} / ${th.row.ga}` : '—', ta ? `${ta.row.gf} / ${ta.row.ga}` : '—')}
          ${row('Takım gücü', H.rating, A.rating)}
          ${row('Geçen maç', lastMeeting(H.id, A.id), '')}
          <div class="ka-cmp-pills">${u.role === 'next' ? '' : `<span class="ka-tag g role-${u.role}">Sen: ${esc(u.roleText)}</span>`}<span class="ka-tag">${u.fmt}v${u.fmt} · ${esc(u.compName)}</span>${u.derby ? '<span class="ka-tag red">Derbi</span>' : ''}${u.allowDraw === false ? '<span class="ka-tag y">Eleme</span>' : ''}</div>
        </div>
      </div>
      ${u.role === 'inj' && p.injury ? `<div class="ka-alert red">Sakatsın: ${esc(p.injury.name)} · ${p.injury.weeks} hafta</div>` : ''}
      ${u.role === 'out' ? '<div class="ka-alert">Teknik direktör seni bu maçın kadrosuna almadı. Antrenmanda ve maçlarda güven kazan.</div>' : ''}
      ${note || ''}
    </section>`;
  }
  const MSG_IC = { manager: ['whistle', 'n'], agent: ['pen', 'o'], offer: ['pen', 'o'], press: ['mic', 'p'], event: ['phone', 'g'], club: ['shield', 'n'], news: ['paper', 'b'], national: ['flag', 'r'], award: ['career', 'y'], medical: ['cross', 'r'] };
  const FROM_PLAIN = { news: 'Haber', manager: 'Teknik direktör', agent: 'Menajerin', press: 'Basın', event: 'Kişisel', club: 'Kulüp', national: 'Milli takım', offer: 'Transfer', award: 'Ödül', medical: 'Sağlık ekibi' };
  function msgIcon(m) { const [k, c] = MSG_IC[m.type] || ['inbox', 'n']; return `<span class="ka-mic ${c}">${ic(k, 18)}</span>`; }
  function inboxCard() {
    const Cr = C(), S = Cr.state(), list = Cr.inboxMessages(false).slice(0, 5);
    const when = (m) => {
      if (needsReply(m)) return '<em class="ka-mst o">Cevap bekliyor</em>';
      if (m.type === 'offer') return '<em class="ka-mst o">Teklif</em>';
      const d = (S.season - (m.season || S.season)) * 100 + (S.week - m.wk);
      return `<small>${m.season !== S.season ? m.season + '. sezon' : d <= 0 ? 'Bu hafta' : d === 1 ? 'Geçen hafta' : d + ' hafta önce'}</small>`;
    };
    return `<section class="ka-card ka-hm-inbox"><div class="ka-ch"><h2>Gelen kutusu</h2><button class="ka-link" data-a="tab" data-t="inbox">Tümünü gör</button></div>
      ${list.length ? `<div class="ka-mlist">${list.map(m => `<button class="ka-mrow ${m.read && !needsReply(m) ? '' : 'unread'}" data-a="openMsg" data-id="${m.id}">${msgIcon(m)}
        <span class="ka-mtx"><small>${esc(FROM_PLAIN[m.type] || 'Mesaj')}</small><b>${esc(m.title)}</b></span>${when(m)}</button>`).join('')}</div>` : empty('Gelen kutun boş.')}</section>`;
  }
  function calStrip() {
    const Cr = C(), S = Cr.state(), cal = Cr.calendar().filter(it => it.h && it.a);
    if (!cal.length) return '';
    let cur = cal.findIndex(it => !it.past || it.now); if (cur < 0) cur = cal.length - 1;
    const from = Math.max(0, Math.min(cal.length - 6, cur - 2));   // geniş ekranda 10'a kadar kart görünür (css: .ka-cstrip)
    const mine = [S.club, 'TR'];
    const COMP = { league: 'Lig', cup: 'Kupa', euro: 'Avrupa', ucl: 'ŞL', uel: 'AL', nat: 'Milli', tour: 'Turnuva' };
    const cards = cal.slice(from, from + 10).map(it => {
      const side = mine.includes(it.h) ? 0 : 1;
      const opp = Cr.club(side === 0 ? it.a : it.h), pl = it.played;
      const [mon0, wk] = String(it.label).split(' · '); const mon = String(mon0 || '').slice(0, 3);
      let res = '', cls = '';
      if (pl) { const f = side === 0 ? pl.gh : pl.ga, g = side === 0 ? pl.ga : pl.gh; cls = f > g ? 'G' : f < g ? 'M' : 'B'; res = `${cls} ${f}–${g}`; }
      const comp = euroComp(pl || it.fx);
      return `<button class="ka-cs ${it.now ? 'now' : ''} ${cls}" data-a="calDay" data-i="${it.i}" data-jump="1">
        <small>${esc(mon)} ${esc(wk || '')} · ${side === 0 ? 'İç saha' : 'Dep.'}</small>${badge(opp, 'lg')}<span class="ka-cs-n">${esc(opp.short || opp.name)}</span>
        <b>${pl ? esc(res) : it.now ? 'Sıradaki' : esc(COMP[comp] || '')}</b></button>`;
    }).join('');
    return `<section class="ka-card ka-hm-cal"><div class="ka-ch"><h2>Takvim</h2><button class="ka-link" data-a="tab" data-t="cal">Tüm fikstür</button></div><div class="ka-cstrip">${cards}</div></section>`;
  }
  function leagueCard() {
    const Cr = C(), lid = Cr.myLeague(); if (!lid) return '';
    const t = Cr.table(lid); const mi = Math.max(0, t.findIndex(r => r.me));
    let rows;
    if (mi < 8) rows = t.slice(0, Math.min(t.length, 8));
    else rows = t.slice(0, 3).concat([null], t.slice(mi - 1, Math.min(t.length, mi + 2)));
    const tr = (r) => r ? `<tr class="${r.me ? 'me' : ''} ${r.zone || ''}"><td class="pos"><i>${r.pos}</i></td><td class="cl">${badge(r, 'sm')}<span>${esc(r.name)}</span></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="pts">${r.pts}</td></tr>` : '<tr class="gap"><td colspan="8">…</td></tr>';
    return `<section class="ka-card ka-hm-table"><div class="ka-ch"><h2>${esc(Cr.leagueName(lid))} puan durumu</h2><button class="ka-link" data-a="tab" data-t="table">Tam tablo</button></div>
      <table class="ka-etable"><thead><tr><th>#</th><th class="cl">Takım</th><th>O</th><th>G</th><th>B</th><th>M</th><th>Av</th><th>P</th></tr></thead><tbody>${rows.map(tr).join('')}</tbody></table>${zoneLegend(t, true)}</section>`;
  }

  function tHome(playerActions) {
    const Cr = C(), S = Cr.state(), p = Cr.player(), u = Cr.upcoming();
    const todo = playerActions.map(({ target, label, amount }) => `<button class="ka-todo" ${target}>${esc(label)}<b>${esc(amount)}</b></button>`);
    const waiting = Cr.inbox().filter(m => m.choices && m.done == null).length;
    if (waiting) todo.push(`<button class="ka-todo" data-a="tab" data-t="inbox">Cevap bekleyen mesaj<b>${waiting}</b></button>`);
    if (Cr.offers().length) todo.push(`<button class="ka-todo y" data-a="tab" data-t="transfer">Masadaki teklif<b>${Cr.offers().length}</b></button>`);
    const todoCard = todo.length ? `<section class="ka-card ka-hm-todo"><div class="ka-ch"><h2>Bekleyen işler</h2></div><div class="ka-todos ka-development-actions" role="group" aria-label="Bekleyen işler">${todo.join('')}</div></section>` : '';
    const more = extSlot('home', { u });
    return `<div class="ka-hm">
      <div class="ka-hm-row r1">${u ? preMatchCard(u, p, S) : `<section class="ka-card">${empty('Takvim yok.')}</section>`}${inboxCard()}</div>
      ${calStrip()}
      <div class="ka-hm-row r3">${leagueCard() || ''}<div class="ka-col">${todoCard}${extSlot('homeGoals', { u })}${extSlot('homeChallenge', { u })}</div></div>
      ${details('Kulüp ve oyuncu haberleri', more)}
    </div>`;
  }

  // ---------------- Oyuncum (Profil)
  const ATTR_HINTS = {
    pac: 'Koşu hızını ve ivmelenmeni belirler.',
    sho: 'Şut gücünü ve isabetini artırır.',
    pas: 'Paslarının isabetini artırır.',
    dri: 'Top sürerken kontrolünü artırır.',
    phy: 'Omuz omuza mücadelelerde güçlü kalmanı sağlar.',
    sta: 'Maçta daha geç yorulmanı ve haftalık kondisyonun daha hızlı toparlanmasını sağlar.',
  };
  const statTier = (v) => v >= 80 ? 't4' : v >= 70 ? 't3' : v >= 60 ? 't2' : v >= 50 ? 't1' : 't0';
  function radarSvg(Cr, p) {
    const order = ['pac', 'sho', 'pas', 'dri', 'phy', 'sta'].filter(k => Cr.ATTRS.includes(k));
    const n = order.length, cx = 150, cy = 140, R = 92;
    const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
    const poly = (r) => order.map((_, i) => pt(i, r).map(v => v.toFixed(1)).join(',')).join(' ');
    const vals = order.map((k, i) => pt(i, R * Math.max(0, Math.min(100, p.attr[k])) / 100));
    const labels = order.map((k, i) => {
      const [x, y] = pt(i, R + 30), anc = Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end';
      const dx = anc === 'start' ? -14 : anc === 'end' ? 14 : 0;
      return `<text x="${(x + dx).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="${anc}" class="l">${esc(Cr.ATTR_NAMES[k])}</text><text x="${(x + dx).toFixed(1)}" y="${(y + 18).toFixed(1)}" text-anchor="${anc}" class="v">${p.attr[k]}</text>`;
    }).join('');
    return `<svg class="ka-radar" viewBox="-30 0 360 290" role="img" aria-label="Stat profili: ${order.map(k => Cr.ATTR_NAMES[k] + ' ' + p.attr[k]).join(', ')}">
      ${[1, .75, .5, .25].map(f => `<polygon class="ring" points="${poly(R * f)}"/>`).join('')}
      ${order.map((_, i) => { const [x, y] = pt(i, R); return `<line class="ax" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('')}
      <polygon class="area" points="${vals.map(v => v.map(x => x.toFixed(1)).join(',')).join(' ')}"/>
      ${vals.map(([x, y]) => `<circle class="dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`).join('')}${labels}</svg>`;
  }
  function ratingChart(list, avg) {
    if (list.length < 2) return `<p class="ka-muted">Grafik için en az iki maç notu gerekiyor.</p>`;
    const W = 300, H = 90, lo = 4, hi = 10, x = (i) => 10 + i * (W - 20) / (list.length - 1), y = (v) => H - 8 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (H - 16);
    const pts = list.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return `<svg class="ka-rchart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Maç notları: ${list.map(v => v.toFixed(1)).join(', ')}">
      <polygon class="fill" points="${x(0).toFixed(1)},${H} ${pts} ${x(list.length - 1).toFixed(1)},${H}"/>
      ${avg ? `<line class="avg" x1="0" x2="${W}" y1="${y(avg).toFixed(1)}" y2="${y(avg).toFixed(1)}"/>` : ''}
      <polyline class="ln" points="${pts}"/>${list.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5"/>`).join('')}</svg>`;
  }
  function tPlayer() {
    const Cr = C(), p = Cr.player(), S = Cr.state();
    const w = Cr.POS[p.pos].w, raw = Cr.ATTRS.reduce((a, k) => a + p.attr[k] * (w[k] || 0), 0);
    // stat potansiyeli: tüm statlar orantılı büyüyüp genel potansiyele ulaştığındaki değer (tahmini)
    const cap = (k) => Math.max(p.attr[k], Math.min(99, Math.round(p.attr[k] * S.p.pot / Math.max(1, raw))));
    const rows = Cr.ATTRS.map(k => {
      const name = Cr.ATTR_NAMES[k], value = p.attr[k], cost = Cr.attrCost(k), canRaise = Cr.canRaise(k);
      const weight = w[k] || 0, imp = weight >= 0.25 ? 3 : weight >= 0.15 ? 2 : 1;
      const note = `${ATTR_HINTS[k]} ${p.posName} için genel güç ağırlığı %${Math.round(weight * 100)}.`;
      const prog = Math.min(100, Math.floor((p.prog[k] || 0) / (p.need[k] || 1) * 100));
      const c = cap(k);
      return `<tr><th scope="row"><span class="ka-attr-label">${esc(name)}${hint(k, name, note)}</span></th>
        <td><span class="ka-sv ${statTier(value)}">${value}</span></td>
        <td class="ka-st-g"><div class="ka-pbar"><i class="cap" style="width:${c}%"></i><i style="width:${value}%"></i></div><small>Potansiyel ~${c}</small></td>
        <td class="ka-st-n"><span>%${prog}</span><div class="ka-bar thin b"><i style="width:${prog}%"></i></div></td>
        <td><span class="ka-imp" role="img" aria-label="${esc(p.posName)} için önem ${imp}/3">${[1, 2, 3].map(i => `<i class="${i <= imp ? 'on' : ''}"></i>`).join('')}</span></td>
        <td class="ka-st-up">${canRaise ? `<button class="ka-gp" data-a="upAttr" data-k="${k}" ${Cr.canUpgrade(k) ? '' : 'disabled'} aria-label="${esc(name)} +1, ${cost} gelişim puanı">${ic('plus', 15, 2.5)}${cost} GP</button>` : '<span class="ka-attr-limit">Tavanda</span>'}</td></tr>`;
    }).join('');
    const sorted = Cr.ATTRS.slice().sort((a, b) => p.attr[b] - p.attr[a]);
    const strong = sorted.slice(0, 2).map(k => Cr.ATTR_NAMES[k]).join(', ');
    const weak = sorted.slice(-2).reverse().map(k => Cr.ATTR_NAMES[k]).join(', ');
    const statusRow = (key, label, v, cls, note) => `<div class="ka-dr"><div class="ka-dr-h"><span>${label}${note ? hint(key, label, note) : ''}</span><b>${Math.round(v)}</b></div>${bar(v, 100, cls)}</div>`;
    const NOTE = Object.fromEntries(PLAYER_STATUS.map(([k, , , n]) => [k, n]));
    const deckCards = p.deck.filter(k => TP.ABILITIES?.[k]).map(k => { const ab = TP.ABILITIES[k]; return `<div class="ka-dcard"><span class="ka-dcard-ic">${TP.Icons.markup(k)}</span><span><b>${esc(ab.name)}</b><small>Bekleme ${String(ab.cd || 0).replace('.', ',')} sn</small></span></div>`; });
    for (let i = deckCards.length; i < p.slots; i++) deckCards.push(`<button class="ka-dcard empty" data-a="cxtrGo" data-s="cards"><span class="ka-dcard-ic">${ic('plus', 18)}</span><span><b>Boş yuva · kart seç</b></span></button>`);
    const ss = S.ss, avg = ss.apps ? ss.rsum / ss.apps : 0;
    const ratings = (S.played || []).filter(x => x.rating != null && (x.season == null || x.season === S.season)).slice(-12).map(x => x.rating);
    const s = Cr.careerSummary(), y0 = Cr.START_YEAR;
    const histRows = [];
    if (S.phase === 'season' && S.club) histRows.push({ year: y0 + S.season - 1, club: S.club, clubName: Cr.clubName(S.club), leagueName: Cr.leagueName(Cr.club(S.club).league), apps: ss.apps, goals: ss.goals, assists: ss.assists, avg: ss.apps ? Math.round(avg * 100) / 100 : 0, cur: true });
    histRows.push(...s.hist.slice().reverse());
    const histTable = histRows.length ? `<div class="ka-tscroll"><table class="ka-etable hist"><thead><tr><th class="cl">Sezon</th><th class="cl">Kulüp</th><th class="cl">Lig</th><th>Maç</th><th>Gol</th><th>Asist</th><th>Ort. not</th></tr></thead>
      <tbody>${histRows.map(h => { let k = null; try { k = Cr.club(h.club); } catch (e) {} return `<tr class="${h.cur ? 'me' : ''}"><td class="cl">${h.year}-${String(h.year + 1).slice(2)}</td><td class="cl">${k ? badge(k, 'sm') : ''}<span>${esc(h.clubName || '')}</span></td><td class="cl ka-muted">${esc(h.leagueName || '')}</td><td>${h.apps}</td><td>${h.goals}</td><td>${h.assists}</td><td>${h.avg ? Number(h.avg).toFixed(2).replace('.', ',') : '—'}</td></tr>`; }).join('')}</tbody></table></div>` : empty('İlk sezonun devam ediyor.');
    return `<div class="ka-pf ka-player-profile">
      <div class="ka-hm-row pf1">
        <section class="ka-card ka-pf-stats"><div class="ka-ch"><h2>Statlar</h2><span class="ka-gp-pill ${p.dp ? '' : 'off'}">${ic('bolt', 15)}${p.dp ? `${p.dp} gelişim puanı harcanabilir` : 'Gelişim puanı yok'}${hint('gp', 'Gelişim puanı', 'Her seviyede 3 gelişim puanı kazanırsın. Puanlarını stat yükseltmek için harcayabilirsin.')}</span></div>
          <div class="ka-tscroll"><table class="ka-stable"><thead><tr><th>Stat</th><th>Değer</th><th>Gelişim</th><th>Sonraki +1</th><th>${esc(p.posName)} için</th><th class="r">Yükselt</th></tr></thead><tbody>${rows}</tbody></table></div></section>
        <section class="ka-card ka-pf-radar"><div class="ka-ch"><h2>Stat profili</h2></div>${radarSvg(Cr, p)}
          <div class="ka-sw"><div class="g"><small>Güçlü yönler</small><b>${esc(strong)}</b></div><div class="o"><small>Geliştir</small><b>${esc(weak)}</b></div></div></section>
      </div>
      <div class="ka-hm-row pf2">
        <section class="ka-card ka-pf-durum"><div class="ka-ch"><h2>Durum</h2><button class="ka-link" data-a="tab" data-t="train">Antrenman</button></div>
          ${statusRow('fit', 'Kondisyon', p.fitness, 'g')}${statusRow('morale', 'Moral', p.morale, 'm', NOTE.morale)}${statusRow('trust', 'Hoca güveni', p.trust, 'b', NOTE.trust)}${statusRow('fame', 'Popülerlik', p.fame, 'p', NOTE.fame)}
          <div class="ka-inj ${p.injury ? 'bad' : ''}">${ic(p.injury ? 'cross' : 'heart', 16)}${p.injury ? `Sakat: ${esc(p.injury.name)} · ${p.injury.weeks} hafta` : 'Sakatlık yok, maça hazır'}</div></section>
        <section class="ka-card ka-pf-deck ka-loadout"><div class="ka-ch"><h2>Yetenek destesi · ${p.deck.length}/${p.slots}</h2><button class="ka-link" data-a="cxtrGo" data-s="cards">Yönet</button></div>
          <div class="ka-dcards">${deckCards.join('')}</div>${extSlot('playerLoadout', {})}</section>
        <section class="ka-card ka-pf-season"><div class="ka-ch"><h2>Bu sezon</h2></div>
          <div class="ka-bigs">${[['Maç', ss.apps], ['Gol', ss.goals], ['Asist', ss.assists], ['Maçın adamı', ss.motm || 0]].map(([l, v]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>
          <div class="ka-rc-h"><span>Maç notları</span>${avg ? `<small>- - - ort. ${avg.toFixed(2).replace('.', ',')}</small>` : ''}</div>${ratingChart(ratings, avg)}</section>
      </div>
      <section class="ka-card ka-pf-hist"><div class="ka-ch"><h2>Kariyer geçmişi</h2><button class="ka-link" data-a="tab" data-t="career">Yolculuk</button></div>${histTable}</section>
      ${extSlot('player', { u: Cr.upcoming() })}
    </div>`;
  }
  const fmtK = (n) => n.toLocaleString('tr-TR');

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
  // goal: oyunda ne yapacağın · pts: nasıl puan alacağın
  const MINI = {
    shoot: { name: 'Şut Antrenmanı', icon: '🎯', sec: 45, goal: 'Karşında sadece kaleci var. Onu geçip olabildiğince çok gol at.', pts: 'Her gol 1 puan' },
    pass: { name: 'Pas Antrenmanı', icon: '🔁', sec: 45, goal: 'Takım arkadaşınla kaleciye karşı oyna. Paslaşarak gol arayın.', pts: 'Pasla gelen gol 2 puan · diğer goller 1 puan' },
    billiards: { name: 'Duvar Bilardosu', icon: '🎱', sec: 45, goal: 'Topun arkasındaki halkaya hizalan, dur ve şutunu doldur. Topu sarı duvardan sektirip yeşil köşeye sok.', pts: 'Her isabet 2 puan' },
    giveGo: { name: 'Boşa Kaç', icon: '↗️', sec: 45, goal: 'Arkadaşına pas ver, yeşil koridora koş ve orada dönüş pasını karşıla.', pts: 'Her duvar pası 2 puan' },
    corridor: { name: 'Daralan Koridor', icon: '🚧', sec: 45, goal: 'Topu ayağına yakın tut ve üç daralan kapıdan sırayla geç. Savunmacıya kaptırma.', pts: 'Her kapı 2 puan · temiz çıkış +2 puan' },
    speed: { name: 'Sürat Antrenmanı', icon: '⚡', sec: 40, goal: 'Sırayla çıkan turuncu konilere en kısa sürede koş. Koşu barını bitirme.', pts: 'Her koni puan · 2 sn altı ekstra puan' },
    power: { name: 'Topu Koru', icon: '💪', sec: 40, goal: 'Bir defansçı topu almaya çalışır. Topu ayağında tut, kaptırırsan hemen geri al.', pts: 'Topu ne kadar uzun tutarsan o kadar puan' },
    cardio: { name: 'Mekik', icon: '🫀', sec: 60, goal: 'Sahanın iki ucundaki koniler arasında mekik koş. Koşu barını tüketme.', pts: 'Her mekik puan · bar biterse puan kaybı' },
  };
  const miniOf = (tr) => tr && tr.drill ? (MINI[tr.drill] || { name: tr.name + ' Antrenmanı', icon: '🎮', sec: 45, goal: 'Kısa bir beceri oyunu.', pts: 'Ne kadar çok puan toplarsan o kadar gelişirsin' }) : null;
  // odak kartının altında görünen kısa kazanç cümlesi
  const TR_GAIN = {
    shoot: 'Şutun gelişir: daha sert ve isabetli vuruşlar.',
    pass: 'Pas ve Dripling birlikte gelişir.',
    speed: 'Hızın gelişir: topa ve rakibe önce yetişirsin.',
    gym: 'Fiziğin gelişir: ikili mücadelede kolay düşmezsin.',
    cardio: 'Dayanıklılığın gelişir: maçta geç yorulursun.',
    rest: 'Yükü azaltırsın. Stat artmaz, kondisyonun toparlanır.',
  };
  const pctTxt = (v) => '%' + (Math.round(v * 10) / 10).toString().replace('.', ',');
  const xTxt = (v) => '×' + v.toFixed(2).replace('.', ',');
  function trainCalc(tr, bonus) {
    const Cr = C(), S = Cr.state(), p = Cr.player(), fx = p.perkFx || {};
    const xm = fx.xpMult || 0, age = S.p.age;
    const ageF = C().trainingAgeFactor(age);
    const fitF = S.p.fitness > 45 ? 1 : 0.5;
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
  // fromQuick verilirse "bu hafta" dilimi o genişlikten büyüyerek gelir (antrenman simülesi)
  function projBar(cur, quick, best, fromQuick) {
    const c = Math.min(100, cur), q = Math.min(100 - c, quick), b = Math.min(100 - c - q, Math.max(0, best - quick));
    const grow = fromQuick == null ? '' : ` grow" style="--from:${Math.min(q, fromQuick).toFixed(1)}%;`;
    return `<div class="ka-proj"><i class="c" style="width:${c.toFixed(1)}%"></i><i class="q${grow || '" style="'}width:${q.toFixed(1)}%"></i><i class="b" style="width:${b.toFixed(1)}%"></i></div>`;
  }
  const SIM_TIER = [[2.5, 'Kötü geçti', 'r'], [4, 'Ortalama geçti', 'y'], [5.5, 'İyi geçti', 'g'], [Infinity, 'Çok iyi geçti', 'g']];
  function tTrain() {
    const Cr = C(), S = Cr.state(), p = Cr.player(), T = (TP.CareerData && TP.CareerData.TRAINING) || [];
    const cur = Cr.training();
    const bonusNow = S.p.trainBonus || 1;
    const played = S.p.drillDone === S.week + S.season * 100;
    const q = trainCalc(cur, 1), best = trainCalc(cur, 2), now = trainCalc(cur, bonusNow);
    const shown = played ? now : q;
    // simüle edildiyse sonuç satırı; hemen ardından gelen ilk çizimde çubuklar hızlı antrenmandan büyür
    const sim = played && ui.simRes?.stamp === S.week + S.season * 100 ? ui.simRes : null;
    const anim = !!(sim && ui.trainAnim);
    ui.trainAnim = false;
    // odak kartları: her kartta ilgili stat ve ilerlemesi
    const cards = T.map(t => {
      const on = p.training === t.id;
      const stats = t.attrs?.length
        ? t.attrs.map(k => `<span class="ka-tr-stat"><em>${Cr.ATTR_SHORT[k]}</em><b>${p.attr[k]}</b>${bar(p.prog[k] || 0, p.need[k], 'y thin')}</span>`).join('')
        : `<span class="ka-tr-stat"><em>KON</em><b>${p.fitness}</b>${bar(p.fitness, 100, 'g thin')}</span>`;
      return `<button class="ka-tr ${on ? 'on' : ''}" data-a="setTrain" data-id="${t.id}" aria-pressed="${on}" title="${esc(TR_TXT[t.id] || t.desc || '')}">
        <span class="ic">${t.icon || '•'}</span><b>${esc(t.name)}</b>${stats}</button>`;
    }).join('');
    const chip = (icon, v, cls, title) => `<span class="ka-tchip ${cls || ''}"${title ? ` title="${esc(title)}"` : ''}>${icon}<b>${v}</b></span>`;
    // bu hafta: stat başına beklenen ilerleme
    let week;
    if (p.injury) week = `<div class="ka-tweek-empty">🩺<b>Sakatsın</b><small>Bu hafta antrenman yok</small></div>`;
    else if (q.rest) week = `<div class="ka-tchips">${chip('Kondisyon', '+' + q.fit, 'g', 'Ek kondisyon')}${chip('XP', '+' + q.xp, '', 'Deneyim')}</div>`;
    else {
      const rows = shown.per.map(x => {
        const b = best.per.find(y => y.k === x.k);
        const tag = !Cr.canRaise(x.k) ? '<span class="ka-ttag">Sınırda</span>'
          : x.lvl ? `<span class="ka-ttag up">${p.attr[x.k]} → ${p.attr[x.k] + 1}</span>`
          : `<span class="ka-ttag">+1 · ~${x.weeks} hf</span>`;
        return `<div class="ka-trow2"><div class="ka-trow2-h"><b>${esc(Cr.ATTR_NAMES[x.k])} <span>${p.attr[x.k]}</span></b>${tag}</div>
          ${projBar(x.from, x.pct, played ? x.pct : b.pct, anim ? q.per.find(y => y.k === x.k).pct : null)}</div>`;
      }).join('');
      let simLine = '';
      if (sim) {
        const [, tier, cls] = SIM_TIER.find(([max]) => sim.score < max);
        const sc = String(sim.score).replace('.', ',');
        // 8 dilim: her biri 1 puan, son dilim kısmen dolar
        const pips = Array.from({ length: 8 }, (_, i) => `<i style="--f:${Math.max(0, Math.min(1, sim.score - i)).toFixed(2)}"></i>`).join('');
        // hızlı antrenmana göre fazladan ilerleme, stat başına
        const extra = shown.per.map(x => [x, x.pct - q.per.find(y => y.k === x.k).pct]).filter(([, d]) => d > 0.05)
          .map(([x, d]) => chip('Fazladan', `${Cr.ATTR_NAMES[x.k]} +${pctTxt(d)}`, 'g', `Hızlı antrenmana göre ${Cr.ATTR_NAMES[x.k]} fazladan ${pctTxt(d)} ilerler`)).join('');
        simLine = `<div class="ka-tsimres ${cls}${anim ? ' pop' : ''}">
          <div class="ka-tsimres-sc" aria-label="8 üzerinden ${sc} puan"><b>${sc}</b><small>/ 8</small></div>
          <div class="ka-tsimres-m"><small>Simülasyon</small><b>${tier}</b><span class="ka-pips" aria-hidden="true">${pips}</span></div>
          <div class="ka-tchips">${chip('Verim', xTxt(sim.bonus), '', 'Bu haftanın antrenman verimi')}${extra}</div></div>`;
      }
      week = `${simLine}${rows}
        <div class="ka-legend-row"><span><i class="c"></i>Şimdi</span><span><i class="q"></i>Bu hafta</span>${played ? '' : '<span><i class="b"></i>Mini oyunla</span>'}</div>
        <div class="ka-tchips">${chip('XP', '+' + shown.xp, '', 'Deneyim')}${chip('Kondisyon', '−' + Math.abs(shown.fit), q.fitF < 1 ? 'r' : '', 'Kondisyon: ' + p.fitness + '/100')}${q.fitF < 1 ? '<span class="ka-ttag warn">Yorgunsun: verim yarıda</span>' : ''}</div>`;
    }
    const notes = q.rest ? '' : ` Yaş çarpanı ${xTxt(q.ageF)}. Sakatlık riski ${pctTxt(q.inj)}. Statlar potansiyelini aşamaz.`;
    // mini oyunlar: hepsi aynı haftalık verimi doldurur; oynandıysa yalnız deneme
    const kinds = cur.drill ? [cur.drill, ...(cur.drillVariants || [])] : [];
    const games = kinds.map((kind, i) => {
      const g = MINI[kind] || miniOf(cur);
      const done = played && i === 0, can = !p.injury && !done;
      return `<div class="ka-tgame ${done ? 'done' : ''}">
        <span class="ic">${g.icon}</span><span class="ka-tgame-t"><b>${esc(g.name)}</b><small>${g.sec} sn</small></span>
        <p class="ka-tgame-d">${esc(g.goal)}<span>⭐ ${esc(g.pts)}</span></p>
        ${done ? `<span class="ka-ttag up"${sim ? ' title="Simüle edildi"' : ''}>${sim ? 'Simüle' : '✓'} ${xTxt(bonusNow)}</span>`
          : `<button class="btn ${i === 0 && !played ? 'primary' : ''} small" data-a="drill"${i ? ` data-id="${kind}"` : ''} aria-label="${esc(g.name)} ${played ? 'dene' : 'oyna'}"${can ? '' : ' disabled'}>▶ ${played ? 'Dene' : 'Oyna'}</button>`}
      </div>`;
    }).join('');
    const vPct = Math.max(0, Math.min(100, (bonusNow - 1) * 100));
    const miniBox = kinds.length ? `<section class="ka-card ka-tr-mini">
      <div class="ka-profile-head"><h3>Mini oyun</h3>${hint('drill', 'Mini oyun', 'Haftada bir mini oyun sayılır: ilk oynadığın oyunun puanı bu haftanın verimini belirler. 8 puan = ×2. Sonrakiler deneme olarak oynanır.')}</div>
      <p class="ka-tmini-lead">${played ? 'Bu haftanın oyunu bitti. Diğerlerini deneme olarak oynayabilirsin.' : 'Birini seç ve puan topla: bu haftaki gelişimin ×2’ye kadar artar.'}</p>
      ${played || p.injury ? '' : `<div class="ka-tsim"><button class="btn ghost small" data-a="drillSim">${ic('ff', 14)} Simüle et</button><small>Oynamadan geç: puan rastgele gelir, verim ×1,1 ile ×1,9 arası.</small></div>`}
      <div class="ka-tverim"><span>Verim</span><div class="ka-bar y"><i${anim ? ' class="grow"' : ''} style="width:${vPct.toFixed(1)}%"></i></div><b>${xTxt(bonusNow)}</b><small>/ ×2</small></div>
      <div class="ka-tgames">${games}</div>
    </section>` : '';
    const last = ui.lastTrain && ui.lastTrain.diff && ui.lastTrain.diff.length
      ? details('Son antrenman', gainBars(ui.lastTrain.diff) + `<p class="ka-muted">+${ui.lastTrain.xp} XP</p>`) : '';
    return `<div class="ka-col ka-training">
      <div class="ka-train" role="group" aria-label="Antrenman odağı">${cards}</div>
      <div class="ka-training-week">
        <section class="ka-card ka-tweek"><div class="ka-profile-head"><h3>${cur.icon || ''} ${esc(cur.name)} <small>· bu hafta</small></h3>
          ${hint('train-focus', cur.name, (TR_TXT[cur.id] || cur.desc || '') + notes)}</div>
          <p class="ka-tweek-lead">${esc(TR_GAIN[cur.id] || cur.desc || '')}</p>
          ${week}
        </section>
        ${miniBox}
      </div>
      ${last}
    </div>`;
  }
  function drillResultModal(tr, drill, res) {
    const raw = res && res.ext && res.ext.drillScore != null ? res.ext.drillScore : res && res.drillScore;
    const Cr = C(), sc = res && !res.abandoned ? Math.round((+raw || 0) * 10) / 10 : 0, bonus = Cr.state().p.trainBonus || 1;
    const mini = MINI[drill.kind] || miniOf(tr) || { name: 'Antrenman' };
    if (drill.practice) {
      modal(`<div class="ka-h">ANTRENMAN DENEMESİ</div>
        <h3>${esc(mini.name)} · ${sc} puan</h3>
        <p>Bu haftaki antrenman verimi ${xTxt(bonus)}.</p>
        <div class="ka-row end"><button class="btn primary" data-a="closeModal" data-autofocus>Tamam</button></div>`);
      return;
    }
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

  // ---------------- Takvim (ay ızgarası + seçili gün + "bu tarihe ilerle")
  const COMP_CLS = { league: 'lg', cup: 'cup', euro: 'eu', ucl: 'eu', uel: 'eu uel', nat: 'nat', tour: 'nat' };
  const COMP_TAG = { league: 'Lig', cup: 'Kupa', euro: 'Avrupa', ucl: 'ŞL', uel: 'AL', nat: 'Milli', tour: 'Turnuva' };
  const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const EVT = { pre: ['transfer', 'Hazırlık kampı', 'Yaz transfer dönemi'], win: ['transfer', 'Devre arası', 'Kış transfer dönemi'], end: ['career', 'Sezon sonu', 'Ödül töreni'],
    I: ['flag', 'Milli ara', 'Milli takım haftası'], E: ['shield', 'Avrupa', 'Avrupa haftası'], C: ['cxtrophy', 'Kupa', 'Kupa haftası'], L: ['table', 'Lig', 'Lig haftası'], T: ['flag', 'Turnuva', 'Turnuva maçı'] };
  const mKey = (d) => d.y * 12 + d.m;
  function calFx(it, S) {
    if (!(it.h && it.a)) return null;
    const Cr = C(), mine = [S.club, 'TR'], side = mine.includes(it.h) ? 0 : 1, pl = it.played;
    const comp = euroComp(pl || it.fx);
    let res = '';
    if (pl) { const f = side === 0 ? pl.gh : pl.ga, g = side === 0 ? pl.ga : pl.gh; res = f > g ? 'G' : f < g ? 'M' : 'B'; }
    return { side, pl, comp, res, opp: Cr.club(side === 0 ? it.a : it.h), H: Cr.club(it.h), A: Cr.club(it.a) };
  }
  function calCell(it, S, sel) {
    const d = it.date, x = calFx(it, S);
    const cls = ['ka-cd', 'ev', x ? COMP_CLS[x.comp] || '' : 'evt', it.now ? 'now' : '', it.past ? 'past' : '', it.i === sel ? 'sel' : '', x && x.res ? 'r' + x.res : ''].join(' ');
    const lbl = `${d.d} ${AYLAR[d.m]}, ${it.compName || ''}${x ? ` · ${x.side === 0 ? 'iç saha' : 'deplasman'} · ${x.opp.name}` : ''}`;
    let body;
    if (x) {
      const score = x.pl ? `${x.side === 0 ? x.pl.gh : x.pl.ga}-${x.side === 0 ? x.pl.ga : x.pl.gh}` : '';
      body = `<span class="ka-cd-tag">${esc(COMP_TAG[x.comp] || '')}</span>${badge(x.opp, 'lg')}
        <span class="ka-cd-opp"><i class="ha ${x.side === 0 ? 'h' : 'a'}">${x.side === 0 ? 'İ' : 'D'}</i><b>${esc(x.opp.name)}</b></span>
        ${x.pl ? `<span class="ka-cd-res">${x.res} ${score}</span>` : ''}`;
    } else {
      const ev = EVT[it.kind] || ['dot', it.compName || '', ''];
      body = `<span class="ka-cd-ev">${ic(ev[0], 22)}<b>${esc(ev[1])}</b></span>`;
    }
    return `<button class="${cls}" data-a="calDay" data-i="${it.i}" aria-pressed="${it.i === sel}" aria-label="${esc(lbl)}"><span class="ka-cd-n">${d.d}</span>${it.now ? '<span class="ka-cd-now">Bugün</span>' : ''}${body}</button>`;
  }
  function calDetail(it, S, cal) {
    const Cr = C(), d = it.date, x = calFx(it, S), [, wk] = String(it.label).split(' · ');
    const head = `<div class="ka-cdt-date"><small>${esc(GUNLER[d.dow])}</small><b>${d.d} ${esc(AYLAR[d.m])} ${d.y}</b><span>${esc(wk || '')}${it.now ? ' · <em>Bugün</em>' : ''}</span></div>`;
    let body = '';
    if (x) {
      const pl = x.pl, comp = it.compName || '';
      const row = (c) => { const r = c.league && Cr.table(c.league).find(t => t.id === c.id); return `<div class="ka-cdt-team">${badge(c, 'xl')}<b>${esc(c.name)}</b><small>${r ? `${r.pos}. sıra · ` : ''}Güç ${c.rating || '-'}</small></div>`; };
      body = `<div class="ka-cdt-comp ${COMP_CLS[x.comp] || ''}"><i></i>${esc(comp)}</div>
        <div class="ka-cdt-vs">${row(x.H)}<div class="ka-cdt-sc ${x.res ? 'r' + x.res : ''}">${pl ? `${pl.gh}<i>-</i>${pl.ga}${pl.et ? '<sup>*</sup>' : ''}` : '<i>VS</i>'}</div>${row(x.A)}</div>
        <div class="ka-cdt-meta"><span>${ic('home', 15)}${x.side === 0 ? 'İç saha' : 'Deplasman'}</span>${pl ? `<span>${esc(Cr.ROLE_TXT[pl.role] || '')}</span>` : it.now && S.cur ? `<span>${esc(Cr.ROLE_TXT[S.cur.role] || '')}</span>` : ''}</div>
        ${pl && pl.rating != null ? `<div class="ka-facts">${fact('Notun', pl.rating.toFixed(1))}${fact('Gol', pl.goals || 0)}${fact('Asist', pl.assists || 0)}${pl.motm ? fact('Ödül', 'Maçın Adamı') : ''}</div>` : ''}`;
    } else {
      const ev = EVT[it.kind] || ['dot', '', ''];
      body = `<div class="ka-cdt-evt">${ic(ev[0], 30)}<div><b>${esc(ev[2] || ev[1])}</b><small>${esc(it.compName || '')}</small></div></div>`;
    }
    let act = '';
    const todo = it.now && !TP.CareerJourney?.deadline() && Cr.todos()[0];
    if (it.now) act = `<button class="btn primary big-go" data-a="nextMatch">${esc(todo ? 'Devam: ' + todo.label : x && !x.pl ? 'Maça hazırlan' : 'Devam et')} ${ic('next', 18)}</button>`;
    else if (!it.past) {
      const span = cal.filter(c => c.i >= S.week && c.i < it.i), nfx = span.filter(c => c.fx).length;
      act = `<p class="ka-muted">${span.length} hafta ilerlenecek${nfx ? ` · aradaki <b>${nfx} maç</b> simüle edilir` : ''}. Sakatlık ya da yeni bir teklif gelirse ilerleme durur; yanıt bekleyen mesajlar gelen kutunda kalır.</p>
        <button class="btn primary big-go" data-a="calGoAsk" data-i="${it.i}">Bu tarihe ilerle ${ic('ff', 18)}</button>`;
    }
    return `<aside class="ka-card ka-cdt">${head}${body}${act ? `<div class="ka-cdt-act">${act}</div>` : ''}</aside>`;
  }
  function tCal() {
    const Cr = C(), cal = Cr.calendar(), S = Cr.state();
    if (!cal.length) return `<section class="ka-card">${empty('Takvim yok.')}</section>`;
    const now = cal.find(it => it.now) || cal[cal.length - 1];
    const sel = cal.find(it => it.i === ui.calDay) || now;
    const months = [...new Set(cal.map(it => mKey(it.date)))];
    const mk = months.includes(ui.calMonth) ? ui.calMonth : mKey(sel.date), mi = months.indexOf(mk);
    const y = Math.floor(mk / 12), m = mk % 12, dim = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const byDay = {}; for (const it of cal) if (mKey(it.date) === mk) byDay[it.date.d] = it;
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span class="ka-cd off"></span>';
    for (let d = 1; d <= dim; d++) cells += byDay[d] ? calCell(byDay[d], S, sel.i) : `<span class="ka-cd ${(lead + d - 1) % 7 >= 5 ? 'we' : ''}"><span class="ka-cd-n">${d}</span></span>`;
    for (let i = (lead + dim) % 7; i && i < 7; i++) cells += '<span class="ka-cd off"></span>';
    const chips = months.map((k, i) => {
      const its = cal.filter(it => mKey(it.date) === k), n = its.filter(it => it.h && it.a).length;
      return `<button class="ka-cm ${k === mk ? 'on' : ''} ${its.some(it => it.now) ? 'now' : ''} ${its.every(it => it.past) ? 'past' : ''}" data-a="calMonth" data-m="${k}" aria-pressed="${k === mk}">${esc(AYLAR[k % 12].slice(0, 3))}<small>${n ? n + ' maç' : '—'}</small></button>`;
    }).join('');
    const pl = S.played.filter(x => x.rating != null);
    const w = S.played.filter(x => { const sd = [S.club, 'TR'].includes(x.h) ? 0 : 1; const f = sd === 0 ? x.gh : x.ga, g = sd === 0 ? x.ga : x.gh; return f > g; }).length;
    const next = cal.filter(it => !it.past && it.fx && it.i !== sel.i).slice(0, 4).map(it => {
      const x = calFx(it, S);
      return `<button class="ka-cnx ${COMP_CLS[x.comp] || ''}" data-a="calDay" data-i="${it.i}" data-jump="1"><span class="d"><b>${it.date.d}</b>${esc(AYLAR[it.date.m].slice(0, 3))}</span>${badge(x.opp, 'md')}<span class="t"><b>${esc(x.opp.name)}</b><small>${esc(COMP_TAG[x.comp] || '')} · ${x.side === 0 ? 'İç saha' : 'Deplasman'}</small></span></button>`;
    }).join('');
    return `<div class="ka-calv">
      <section class="ka-card ka-calm">
        <div class="ka-cal-top"><div><small>${Cr.START_YEAR + S.season - 1}-${String(Cr.START_YEAR + S.season).slice(2)} Sezonu</small><h3>${esc(AYLAR[m])} ${y}</h3></div>
          <div class="ka-cal-nav"><button class="ka-cal-arw" data-a="calMonth" data-m="${months[mi - 1]}" ${mi > 0 ? '' : 'disabled'} aria-label="Önceki ay">${ic('back', 18)}</button>
            <button class="btn ghost small" data-a="calToday">Bugün</button>
            <button class="ka-cal-arw" data-a="calMonth" data-m="${months[mi + 1]}" ${mi < months.length - 1 ? '' : 'disabled'} aria-label="Sonraki ay">${ic('next', 18)}</button></div></div>
        <div class="ka-cms">${chips}</div>
        <div class="ka-cgrid ka-cgh">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(g => `<span>${g}</span>`).join('')}</div>
        <div class="ka-cgrid">${cells}</div>
        <div class="ka-zlegend compact"><span><i class="zk lg"></i><b>Lig</b></span><span><i class="zk cup"></i><b>Kupa</b></span><span><i class="zk euro"></i><b>Şampiyonlar Ligi</b></span><span><i class="zk uel"></i><b>Avrupa Ligi</b></span><span><i class="zk nat"></i><b>Milli</b></span><span class="ka-muted"><b class="ka-ha-k">İ</b> iç saha · <b class="ka-ha-k">D</b> deplasman · * uzatma/penaltı</span></div>
      </section>
      <div class="ka-col">
        ${calDetail(sel, S, cal)}
        <section class="ka-card ka-csum"><div class="ka-facts">${fact('Oynanan', S.played.length)}${fact('Galibiyet', w)}${fact('Sahaya çıktın', pl.length)}${fact('Ort. not', pl.length ? (pl.reduce((a, x) => a + x.rating, 0) / pl.length).toFixed(2) : '-')}</div>
          ${next ? `<div class="ka-lbl">Sıradaki maçlar</div><div class="ka-cnxs">${next}</div>` : ''}</section>
      </div></div>`;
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
    if (n('euro')) it.push(['euro', 'Şampiyonlar Ligi', `İlk ${n('euro')} Şampiyonlar Ligi'ne katılır`]);
    if (n('uel')) it.push(['uel', 'Avrupa Ligi', `Sonraki ${n('uel')} sıra ve kupa galibi Avrupa Ligi'ne katılır`]);
    if (n('down')) it.push(['down', 'Düşme', `Son ${n('down')} bir alt lige düşer`]);
    if (!it.length) return '';
    return `<div class="ka-zlegend ${compact ? 'compact' : ''}">${it.map(([z, a, b]) => `<span><i class="zk ${z}"></i><b>${a}</b>${compact ? '' : `<small>${b}</small>`}</span>`).join('')}<span><i class="zk me"></i><b>Senin kulübün</b></span></div>`;
  }
  function tTable() {
    const Cr = C(), ls = Cr.leagues();
    const extra = [];
    for (const cid of Cr.cups()) extra.push(['cup:' + cid, Cr.cupName(cid)]);
    for (const cid of Cr.euros ? Cr.euros() : []) extra.push(['euro:' + cid, Cr.cupName(cid)]);
    if (ui.tableSel === 'euro') ui.tableSel = 'euro:ucl';
    if (Cr.tourInfo()) extra.push(['tour', Cr.tourInfo().name]);
    const sel = ui.tableSel = (ls.some(l => l.id === ui.tableSel) || extra.some(([id]) => id === ui.tableSel)) ? ui.tableSel : Cr.myLeague() || ls[0].id;
    let body;
    if (sel.startsWith('euro:') || sel === 'tour') {
      const ecid = sel.startsWith('euro:') ? sel.slice(5) : '', inf = ecid ? Cr.euroInfo(ecid) : Cr.tourInfo();
      const dropTo = ecid === 'ucl' && Cr.euros().includes('uel');
      const lgd = `<span><i class="zk up"></i><b>Gruptan çıkar</b><small>İlk 2 çeyrek finale kalır</small></span>`
        + (dropTo ? `<span><i class="zk uel"></i><b>Avrupa Ligi</b><small>Grup 3.sü Avrupa Ligi çeyrek finaline düşer</small></span>` : '')
        + (ecid === 'uel' ? `<span><i class="zk euro"></i><b>Şampiyonlar Ligi'nden</b><small>4 grup 3.sü çeyrek finalde katılır${inf.drop && inf.drop.length ? ': ' + esc(inf.drop.map(id => Cr.clubName(id)).join(', ')) : ''}</small></span>` : '');
      body = `${ecid ? `<div class="ka-euro-head ${ecid}"><img src="assets/art/comp-${ecid}.webp" alt=""><b>${esc(inf.name)}</b>${inf.stadium ? `<small>Final · ${esc(inf.stadium)}</small>` : ''}</div>` : ''}<div class="ka-groups">${inf.groups.map(g => `<div class="ka-card"><div class="ka-h">${esc(g.name)}</div>${groupTable(g.rows, dropTo)}</div>`).join('')}</div>
        <div class="ka-zlegend">${lgd}</div>${koHtml(inf.ko, sel === 'tour')}${inf.winner ? `<div class="ka-alert g">🏆 Şampiyon: ${esc(Cr.clubName(inf.winner))}</div>` : ''}`;
    } else if (sel.startsWith('cup:')) {
      const inf = Cr.cupInfo(sel.slice(4));
      body = inf ? `${koHtml(inf.rounds)}${!inf.rounds.length ? empty('Kura henüz çekilmedi. Takımlar: ' + inf.alive.map(id => Cr.clubName(id)).join(', ')) : ''}${inf.winner ? `<div class="ka-alert g">🏆 Şampiyon: ${esc(Cr.clubName(inf.winner))}</div>` : ''}` : empty('Kupa yok');
    } else {
      const L = ls.find(l => l.id === sel) || ls[0];
      const rows = Cr.table(L.id), me = rows.find(r => r.me), lead = rows[0];
      const sum = me ? `<div class="ka-facts lg">${fact('Sıran', me.pos + '. / ' + rows.length)}${fact('Puan', me.pts)}${fact(me.pos === 1 ? 'Farkın' : 'Lidere', me.pos === 1 ? '+' + (me.pts - (rows[1] ? rows[1].pts : 0)) : '−' + (lead.pts - me.pts))}${fact('Averaj', (me.gd > 0 ? '+' : '') + me.gd)}${fact('Atılan', me.gf)}</div>` : '';
      body = `<section class="ka-card"><div class="ka-h">${esc(L.name)} · ${L.fmt}v${L.fmt}${L.country !== 'TR' ? ' · ' + esc(L.country) : ''}</div>${sum}${tableHtml(rows)}${zoneLegend(rows)}</section>`;
    }
    return `<div class="ka-select-row ka-competition-picker"><label class="ka-select-label" for="ka-competition">Turnuva</label>
      <select class="ka-select" id="ka-competition" data-a="tableSel">
        <optgroup label="Ligler">${ls.map(l => `<option value="${esc(l.id)}" ${sel === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</optgroup>
        <optgroup label="Kupalar">${extra.map(([id, name]) => `<option value="${esc(id)}" ${sel === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}</optgroup>
      </select></div>${body}`;
  }
  function legendZones(L) { const p = []; if (L.tier === 1) p.push('<i class="zk euro"></i>Şampiyonlar Ligi', '<i class="zk uel"></i>Avrupa Ligi'); else p.push('<i class="zk up"></i>Yükselme'); if (L.country === 'TR' && L.tier < 5) p.push('<i class="zk down"></i>Düşme'); return p.join(' '); }
  function groupTable(rows, dropTo) {
    return `<div class="ka-table mini">${rows.map((r, i) => `<div class="ka-trow ${r.me ? 'me' : ''} ${i < 2 ? 'up' : dropTo && i === 2 ? 'uel' : ''}"><span class="pos">${i + 1}</span><span class="cl">${badge(r, 'sm')}<b>${esc(r.name)}</b></span><span>${r.p}</span><span>${r.gf}:${r.ga}</span><span class="pts">${r.pts}</span></div>`).join('')}</div>`;
  }
  function koHtml(rounds, nat) {
    if (!rounds || !rounds.length) return '';
    const Cr = C();
    const bd = (id) => { try { return badge(Cr.club(id), 'xs'); } catch (e) { return ''; } };
    return `<div class="ka-ko">${rounds.map(r => `<div class="ka-card"><div class="ka-h">${esc(r.name)}</div>${r.res.map(m => `<div class="ka-kom"><span class="${m[4] === m[0] ? 'w' : ''}">${esc(Cr.clubName(m[0]))}${bd(m[0])}</span><b>${m[2]}-${m[3]}</b><span class="${m[4] === m[1] ? 'w' : ''}">${bd(m[1])}${esc(Cr.clubName(m[1]))}</span></div>`).join('')}</div>`).join('')}</div>`;
  }

  // ---------------- Gelen Kutusu
  const needsReply = m => m.choices && m.done == null;
  function tInbox() {
    const Cr = C(), archived = ui.inboxArchive, list = Cr.inboxMessages(archived);
    const m = list.find(x => x.id === ui.inboxSel) || list[0];
    ui.inboxSel = m?.id ?? null;
    const pend = list.filter(needsReply), rest = list.filter(x => !needsReply(x));
    // cevap bekleyenlerde başlık hep aynı ("Basın soruyor"): alt satırda sorunun kendisi
    const row = x => `<button class="ka-inrow ${x === m ? 'sel' : ''} ${x.read && !needsReply(x) ? '' : 'unread'}" data-a="selMsg" data-id="${x.id}">
      ${artImg(x, 'th', 'ka-inthumb')}<span class="tx"><em>${esc(kindTag(x))}</em><b>${esc(x.title)}</b>${needsReply(x)
        ? `<small class="q">${esc(String(x.body || '').split('\n')[0])}</small>` : `<small>${esc(fromName(x.type))} · ${x.notes?.length ? `${x.notes.length} not` : `${x.season}. sezon`}</small>`}</span>${needsReply(x) ? '<i class="ka-dot y" role="img" aria-label="Cevap bekliyor">!</i>' : ''}</button>`;
    return `<div class="ka-inbox">
      <div class="ka-inlist">
        <div class="ka-in-tools">
          <span class="ka-lbl">${list.length} MESAJ</span>
          <button class="ka-link" data-a="toggleInboxArchive">${archived ? 'Gelen kutusuna dön' : 'Arşiv'}</button>
          ${archived ? '' : `<details class="ka-in-menu"><summary>İşlemler</summary><div><button class="ka-link" data-a="readAll" ${list.some(x => !x.read && !needsReply(x)) ? '' : 'disabled'}>Tümünü okundu say</button>
            <button class="ka-link" data-a="archiveRead" ${list.some(x => x.read && !needsReply(x)) ? '' : 'disabled'}>Okunanları arşivle</button></div></details>`}
        </div>
        <div class="ka-in-rows">${pend.length ? `<div class="ka-in-sec y">Cevap bekleyen · ${pend.length}</div>${pend.map(row).join('')}${rest.length ? '<div class="ka-in-sec">Diğer mesajlar</div>' : ''}` : ''}${rest.map(row).join('')}</div>
      </div>
      ${m ? `<div class="ka-inmsg">${msgHtml(m)}</div>` : empty(archived ? 'Arşiv boş.' : 'Gelen kutun boş.')}
    </div>`;
  }
  const FROMN = { news: '📰 Haber', manager: '🧑‍💼 Teknik Direktör', agent: '🤝 Menajerlik Ajansı', press: '🎤 Basın', event: '📱 Kişisel', club: '🏟️ Kulüp', national: '🇹🇷 Milli Takım', offer: '✍️ Transfer', award: '🏆 Ödül', medical: '🩺 Sağlık Ekibi' };
  const fromName = (t) => FROMN[t] || '✉️ Mesaj';
  // ---- cevaplı mesajlar: anlık değerler + her cevabın etkisi
  const FX_META = {
    morale: { label: 'Moral', img: 'morale', cls: 'm', marks: [50], note: '50 üstü sahada hız bonusu, altı ceza' },
    trust: { label: 'Hoca güveni', img: 'trust', cls: 'b', marks: [25, 75], note: 'İlk 11 şansı · 75 üstü rolün büyüyebilir' },
    fame: { label: 'Popülerlik', img: 'popularity', cls: 'p', marks: [45], note: 'Teklif ve sponsor · 45 üstü yurt dışı' },
    fitness: { label: 'Kondisyon', icon: 'heart', cls: 'g' },
    money: { label: 'Para', icon: 'money' },
  };
  const fxIcon = (k, s) => FX_META[k].img ? `<img src="assets/icons/${FX_META[k].img}.webp" width="${s}" height="${s}" alt="">` : ic(FX_META[k].icon, s - 2);
  const fxNum = (k, v) => (v > 0 ? '+' : '−') + (k === 'money' ? M(Math.abs(v)) : Math.round(Math.abs(v)));
  // e.gain: 0..100 sınırına göre gerçek etki (e.delta yazılı etki)
  function fxChips(fx) {
    const chips = fx.map(e => {
      const title = `${FX_META[e.k].label} ${fxNum(e.k, e.delta)}` + (e.gain !== e.delta ? ` (sınıra dayandı, gerçek etki ${e.gain ? fxNum(e.k, e.gain) : 'yok'})` : '');
      return `<i class="ka-fx ${e.delta > 0 ? 'up' : 'dn'}${e.gain ? '' : ' full'}" title="${esc(title)}">${fxIcon(e.k, 16)}${e.gain ? fxNum(e.k, e.gain) : 'dolu'}</i>`;
    }).join('');
    return chips || '<i class="ka-fx none">Etkisi yok</i>';
  }
  function fxGauges(fxs) {
    const p = C().player();
    // kondisyon ve para üst bantta zaten görünüyor; hiçbir cevabın değiştirmediği gösterge gizli
    const keys = ['morale', 'trust', 'fame'].filter(k => fxs.some(fx => fx.some(x => x.k === k)));
    if (!keys.length) return '';
    return `<div class="ka-gauges">${keys.map(k => {
      const f = FX_META[k], v = p[k];
      const pv = fxs.map((fx, i) => {
        const e = fx.find(x => x.k === k); if (!e) return '';
        const dir = e.gain > 0 ? 'up' : e.gain < 0 ? 'dn' : 'full';
        const txt = !e.gain ? 'zaten dolu' : `→ ${Math.round(e.to)}`;
        const bar = !e.gain ? '' : `<i class="ka-pv ${dir}" data-i="${i}" style="left:${Math.min(e.from, e.to)}%;width:${Math.abs(e.gain)}%"></i>`;
        return { txt: `<em class="ka-pv ${dir}" data-i="${i}">${txt}</em>`, bar };
      }).filter(Boolean);
      return `<div class="ka-gauge ${f.cls}">
        <span class="ka-gauge-h">${fxIcon(k, 20)}<b>${f.label}</b></span>
        <span class="ka-gauge-v"><strong>${v}</strong>${pv.map(x => x.txt).join('')}</span>
        <span class="ka-gbar">${f.marks.map(x => `<s style="left:${x}%"></s>`).join('')}<i class="now" style="width:${v}%"></i>${pv.map(x => x.bar).join('')}</span>
        <small>${esc(f.note)}</small>
      </div>`;
    }).join('')}</div>`;
  }
  function fxResult(m) {
    if (!m.applied) return m.reply ? `<div class="ka-alert g">${esc(m.reply)}</div>` : '';
    const list = m.applied.map(a => ({ ...a, gain: a.to - a.from })).filter(a => a.gain);
    const own = C().effectText(list);
    return `<div class="ka-fxres"><div class="ka-lbl">SONUÇ</div>${list.length ? list.map(a => `<div class="ka-fxres-r ${a.gain > 0 ? 'up' : 'dn'}">
        <span>${fxIcon(a.k, 18)}${FX_META[a.k].label}</span>
        ${a.k === 'money' ? '<span></span>' : `<span class="ka-bar anim ${FX_META[a.k].cls}" style="--a:${a.from}%;--b:${a.to}%"><i></i></span>`}
        <b>${a.k === 'money' ? M(a.from) : Math.round(a.from)} → ${a.k === 'money' ? M(a.to) : Math.round(a.to)}</b><em>${fxNum(a.k, a.gain)}</em></div>`).join('') : '<p class="ka-muted">Bu cevabın bir etkisi olmadı.</p>'}
      ${m.reply && m.reply !== own ? `<div class="ka-alert">${esc(m.reply)}</div>` : ''}</div>`;
  }
  function decisionHtml(m) {
    const Cr = C();
    if (!needsReply(m)) {
      // cevaplandı: yalnız seçilen cevap + sonuç
      const c = m.choices[m.done];
      return `<div class="ka-paper-response ka-dec">
        ${c ? `<div class="ka-lbl">VERDİĞİN CEVAP</div><div class="ka-choices"><button class="ka-choice on" disabled><span class="t">${esc(c.t)}</span></button></div>` : ''}
        ${fxResult(m)}
      </div>`;
    }
    const fxs = m.choices.map(c => Cr.choiceEffects(c.fx));
    return `<div class="ka-paper-response ka-dec">
      ${fxGauges(fxs)}
      <div class="ka-lbl">CEVABIN</div>
      <div class="ka-choices">${m.choices.map((c, i) => {
        const short = fxs[i].some(e => e.short);
        return `<button class="ka-choice" data-a="answer" data-id="${m.id}" data-i="${i}" ${short ? 'disabled' : ''}>
          <span class="t">${esc(c.t)}</span><span class="fx">${short ? '<i class="ka-fx dn">Paran yetmiyor</i>' : ''}${fxChips(fxs[i])}</span></button>`;
      }).join('')}</div>
    </div>`;
  }
  // ---- mesaj gövdesi: düz metni okunur bloklara çevirir
  // giriş cümlesi, "Etiket: değer · …" satırları → bilgi kutucukları, "•" satırları → liste,
  // uzun alıntılar → alıntı kutusu, sayılar (€, gol, hafta, XP) → vurgu, "X sekmesi" → buton
  const TAB_ALIAS = { 'Transfer & Sözleşme': 'transfer', 'Sevinç & Stil': 'cxstyle', 'Kart Koleksiyonu': 'cxtraits', 'Yaşam Tarzı': 'life', 'Efsane Yolu': 'legendPath',
    'Kupa Odası': 'cxtrophy', 'Özellikler': 'cxtraits', 'Sponsorlar': 'cxsponsor', 'Arkadaşım': 'cxcoop', 'Antrenman': 'train', 'Oyuncum': 'player', 'Profil': 'player',
    'Takvim': 'cal', 'Yolculuk': 'career' };
  const TAB_RE = new RegExp(`(${Object.keys(TAB_ALIAS).join('|')})(?=\\s*(?:sekme|→|'))`, 'g');
  const HL_RE = /([+−-]?€\s?\d[\d.,]*(?:\s?(?:bin|milyon))?)|((?<![\wçğıöşü\d])[+−-]\d+(?:[.,]\d+)?(?:\s?(?:XP|ÖP))?)|(\d+(?:[.,]\d+)?\s?(?:XP|ÖP)(?![a-zçğıöşü]))|(\d+(?:[.,]\d+)?\.?\s(?:hafta|gol|asist|maç|sezon|yıl|özellik|kupa|seviye|puan|kez|kart|ÖP)[a-zçğıöşü]*)|((?<![\d.])\d{1,2}-\d{1,2}(?![\d]))/g;
  const tq = (t) => String(t).replace(/"([^"]+)"/g, '“$1”');
  function hl(t) {
    t = tq(t); let out = '', i = 0;
    for (const mt of t.matchAll(HL_RE)) {
      const v = mt[0], neg = /^[−-]/.test(v);
      const cls = mt[1] ? (neg ? 'r' : v[0] === '+' ? 'g' : 'm') : mt[2] ? (neg ? 'r' : 'g') : mt[5] ? 's' : 'n';
      out += esc(t.slice(i, mt.index)) + `<b class="ka-hl ${cls}">${esc(v)}</b>`;
      i = mt.index + v.length;
    }
    return out + esc(t.slice(i));
  }
  const BULLET = /^[•·]\s+/;
  const FINE_RE = /ceza|feshedil|geçerli\.?$|ihlal/i;
  // "Rol: Yedek · Haftalık: €340" / "Haftalık €340" → [[etiket, değer], …]
  function factsOf(l) {
    const segs = l.replace(/\.$/, '').split(/\s+·\s+/);
    if (segs.length < 2 && !(l.length <= 42 && /^[^:]{2,24}: \S/.test(l))) return null;
    const out = [];
    for (const g of segs) {
      const a = /^([^:]{1,24}):\s*(.{1,32})$/.exec(g) || /^([A-Za-zÇĞİÖŞÜçğıöşü][^\d€:]{1,20}?)\s+([+−-]?(?:€|\d).{0,20})$/.exec(g);
      if (!a || /\.\s/.test(a[2])) return null;
      out.push([a[1], a[2]]);
    }
    return out;
  }
  // "Test: 7 maç · 1 gol · ort. 6.2" → isim + kısa değerler
  function statLineOf(l) {
    const a = /^([^:]{2,30}):\s(.+)$/.exec(l); if (!a) return null;
    const parts = a[2].replace(/\.$/, '').split(/\s+·\s+/);
    return parts.length >= 2 && parts.every(x => x.length <= 18 && /\d/.test(x) && !x.includes(':')) ? [a[1], parts] : null;
  }
  function quoteOf(l) {
    const a = /^(.*?)"([^"]{22,})"(.*)$/.exec(l); if (!a) return null;
    const pre = a[1].trim(), post = a[3].trim();
    if (pre.length > 70 || post.length > 24 || (post && !/^[—–-]/.test(post))) return null;
    // "X istiyor. "slogan"" → önce cümle, sonra imzasız alıntı; "Ajansın: "…"" → alıntının sahibi
    const sentence = /[.!?…]$/.test(pre);
    const who = (post.replace(/^[—–-]\s*/, '') || (sentence ? '' : pre.replace(/:$/, ''))).trim();
    return { pre: sentence ? pre : '', html: `<figure class="ka-quote"><blockquote>${hl('“' + a[2] + '”')}</blockquote>${who ? `<figcaption>${esc(who)}</figcaption>` : ''}</figure>` };
  }
  function splitLead(l) {
    if (l.length < 110) return [l, ''];
    const a = /^(.{18,}?[.!?…])\s+(?=[A-ZÇĞİÖŞÜ“"])/.exec(l);
    return a ? [a[1], l.slice(a[0].length)] : [l, ''];
  }
  function richBody(body, o = {}) {
    const raw = String(body || '').split('\n').map(x => x.trim());
    const out = []; let list = null, lead = !o.noLead;
    const flush = () => {
      if (!list) return;
      out.push(`<div class="ka-mlist">${list.head ? `<div class="ka-lbl">${esc(list.head)}</div>` : ''}<ul>${list.items.map(it => {
        const r = /^(.*?)\s*→\s*(.+)$/.exec(it);
        return r ? `<li><span>${hl(r[1])}</span><b class="ka-hl g">${esc(r[2])}</b></li>` : `<li><span>${hl(it)}</span></li>`;
      }).join('')}</ul></div>`);
      list = null; lead = false;
    };
    raw.forEach((l, i) => {
      if (!l) return;
      if (BULLET.test(l)) { (list ||= { head: '', items: [] }).items.push(l.replace(BULLET, '')); return; }
      const next = raw.slice(i + 1).find(Boolean);
      if (/:$/.test(l) && l.length <= 40 && next && BULLET.test(next)) { flush(); list = { head: l.slice(0, -1), items: [] }; return; }
      if (/\?$/.test(l) && l.length <= 40 && next && BULLET.test(next)) { flush(); list = { head: l, items: [] }; return; }
      flush();
      const f = factsOf(l);
      if (f) { out.push(`<div class="ka-mfacts">${f.map(([k, v]) => `<div><small>${esc(k)}</small><b>${hl(v)}</b></div>`).join('')}</div>`); lead = false; return; }
      const sl = statLineOf(l);
      if (sl) { out.push(`<div class="ka-mstatline"><b>${esc(sl[0])}</b>${sl[1].map(x => `<span>${hl(x)}</span>`).join('')}</div>`); lead = false; return; }
      const q = quoteOf(l);
      if (q) { if (q.pre) out.push(`<p${lead ? ' class="ka-lead"' : ''}>${hl(q.pre)}</p>`); out.push(q.html); lead = false; return; }
      if (!o.noLead && l.length <= 22 && /\d/.test(l) && !lead) {
        const n = /^(.*?)([+−-]?\d+(?:[.,]\d+)?)(.*)$/.exec(l);
        if (n) { out.push(`<div class="ka-bigstat"><b>${esc(n[2])}</b><small>${esc((n[1] + n[3]).trim())}</small></div>`); return; }
      }
      if (lead) {
        const [first, rest] = splitLead(l);
        out.push(`<p class="ka-lead">${hl(first)}</p>`); if (rest) out.push(`<p>${hl(rest)}</p>`);
        lead = false; return;
      }
      // sözleşme koşulları (ceza, geçerlilik) dipnot gibi durur
      out.push(`<p${FINE_RE.test(l) ? ' class="ka-fine"' : ''}>${hl(l)}</p>`);
    });
    flush();
    return out.join('');
  }
  // metinde geçen sekmelere giden butonlar
  function ctaHtml(m) {
    const text = [m.body, ...(m.notes || []).map(n => n.title + ' ' + n.body)].join('\n');
    const ids = [];
    for (const mt of text.matchAll(TAB_RE)) { const id = TAB_ALIAS[mt[1]]; if (!ids.includes(id)) ids.push(id); }
    if (m.type === 'offer' && !ids.includes('transfer')) ids.unshift('transfer');
    const names = Object.fromEntries(HUB_SECTIONS.flatMap(g => g.tabs));
    return ids.length ? `<div class="ka-mcta">${ids.slice(0, 3).map((id, i) => `<button class="btn small${i ? '' : ' primary'}" data-a="tab" data-t="${id}">${esc(names[id] || id)} <span aria-hidden="true">→</span></button>`).join('')}</div>` : '';
  }
  // maç raporu: not, gol, asist, maçın oyuncusu
  function matchStatsHtml(m) {
    if (m.type !== 'news') return '';
    const st = m.stats || (() => { const p = matchOf(m); return p && p.rating != null ? { rating: p.rating, goals: p.goals, assists: p.assists, motm: p.motm, role: p.role } : null; })();
    if (!st) return '';
    const cell = (v, l, cls = '') => `<div class="${cls}"><b>${v}</b><small>${l}</small></div>`;
    return `<div class="ka-mstats">${cell(Number(st.rating).toFixed(1), 'Not', 'rate ' + rCls(st.rating))}${cell(st.goals | 0, 'Gol')}${cell(st.assists | 0, 'Asist')}
      ${st.motm ? '<span class="ka-motm">Maçın oyuncusu</span>' : st.role === 'sub' ? '<span class="ka-mrole">Yedekten girdin</span>' : ''}</div>`;
  }
  // haftanın küçük gelişmeleri ayrı mail yerine raporun altında not olarak durur
  function notesHtml(m, hasBody) {
    if (!m.notes?.length) return '';
    return `<section class="ka-paper-notes"${hasBody ? '' : ' data-only'}>${hasBody ? '<div class="ka-lbl">Bu hafta ayrıca</div>' : ''}
      <ul>${m.notes.map(n => `<li><span class="ka-note-ic" aria-hidden="true">${n.icon || '•'}</span><div><b>${esc(n.title)}</b>${richBody(n.body, { noLead: true })}</div></li>`).join('')}</ul>
    </section>`;
  }
  // haber/ödül/milli takım: gazete düzeni (büyük görsel). Kulüp, hoca, menajer, sağlık…: kısa not düzeni.
  // Cevaplı mesajlar sıkı düzende (cevaplar kaydırmadan görünsün)
  const PAPER_TYPES = ['news', 'award', 'national'];
  function msgHtml(m) {
    const Cr = C();
    const y = Cr.START_YEAR + (m.season || 1) - 1;
    const deco = msgDecor(m), body = deco?.body ?? m.body;
    const hasBody = !!String(body || '').trim();
    const brand = deco?.style ? ` style="${deco.style}"` : '';
    const src = FROMSRC[m.type] || 'Kariyer Postası';
    const date = Cr.weekLabel(m.wk).replace(/\d{4}/, '').replace(/\s+·/, ' ·').trim();
    const kick = `${m.icon || '📰'} ${esc(kindTag(m))}`;
    // marka kartı (hero) olan mesajda küçük görsel tekrar etmesin
    const compactHead = () => `<header class="ka-q-h${deco?.hero ? ' nothumb' : ''}">${deco?.hero ? '' : artImg(m, 'th', 'ka-q-thumb')}<span><em>${kick}</em><h2>${esc(m.title)}</h2><small>${esc(src)} · ${esc(date)}</small></span></header>`;
    if (m.choices) return `<article class="ka-paper ka-paper-q${deco ? ' ka-branded' : ''}"${brand}>
      ${compactHead()}${deco?.hero || ''}
      <div class="ka-q-b ka-rich">${richBody(body)}</div>
      ${decisionHtml(m)}
    </article>`;
    if (!PAPER_TYPES.includes(m.type)) return `<article class="ka-paper ka-memo${deco ? ' ka-branded' : ''}"${brand}>
      ${compactHead()}${deco?.hero || ''}
      <div class="ka-rich">${richBody(body)}</div>
      ${notesHtml(m, hasBody)}
      ${ctaHtml(m)}
    </article>`;
    return `<article class="ka-paper">
      <div class="ka-paper-content">
        <header class="ka-paper-mast"><b>${m.type === 'news' ? 'ROUNDIES SPOR GAZETESİ' : esc(src.toLocaleUpperCase('tr'))}</b><small>${esc(date)} · ${y}-${String(y + 1).slice(2)} sezonu · Kariyerinin ${m.season}. sezonu</small></header>
        <figure class="ka-paper-fig">${artImg(m, 'hd')}</figure>
        <div class="ka-paper-kick">${kick}</div>
        <h2 class="ka-paper-h">${esc(m.title)}</h2>
        ${matchStatsHtml(m)}
        <div class="ka-rich">${richBody(body)}</div>
        ${notesHtml(m, hasBody)}
        ${ctaHtml(m)}
      </div>
    </article>`;
  }

  // ---------------- Transfer & Sözleşme
  function tTransfer() {
    const Cr = C(), p = Cr.player(), S = Cr.state(), offs = Cr.offers(), R = Cr.ROLES;
    const day = TP.CareerJourney?.deadline();
    const nextWindow = !offs.length && !day && Cr.calendar().find(it => it.i > S.week && (it.kind === 'pre' || it.kind === 'win'));
    const c = p.contract, clubC = S.club ? Cr.club(S.club) : null;
    if (ui.offerSel == null || !offs.some(o => o.id === ui.offerSel)) ui.offerSel = offs[0] ? offs[0].id : null;
    const sel = offs.find(o => o.id === ui.offerSel);
    const contract = clubC && c ? `<section class="ka-card"><div class="ka-h">MEVCUT SÖZLEŞME</div>
      <div class="ka-row">${badge(clubC, 'xl')}<div><b class="ka-big-t">${esc(clubC.name)}</b><div class="ka-muted">${esc(Cr.leagueName(clubC.league))}${clubC.city ? ' · ' + esc(clubC.city) : ''}</div>${stars(clubC.prestige || 1)}</div>${ovrBox(clubC.rating)}</div>
      <div class="ka-facts">${fact('Rol', R[c.role])}${fact('Haftalık', M(c.wage))}${fact('Kalan', c.years + ' yıl')}${fact('Serbest Kalma', c.clause ? M(c.clause) : '—')}${fact('Değerin', M(p.value))}</div>

      <div class="ka-row">${S.transferRequest ? '<span class="ka-pill y">Transfer talebin masada</span>' : '<button class="btn ghost small" data-a="reqTransfer">📤 Transfer Talep Et</button>'}</div></section>`
      : `<section class="ka-card"><div class="ka-h">SERBEST OYUNCU</div><p>Şu an bir kulübün yok. Kulüpler sana bonservissiz teklif yapabilir; her hafta yeni teklifler gelebilir.</p><div class="ka-facts">${fact('Değerin', M(p.value))}${fact('Genel', p.ovr)}</div></section>`;
    const list = offs.length ? `<div class="ka-clubcards">${offs.map(o => { const k = Cr.club(o.club); return `<button class="ka-ccard ${o.id === ui.offerSel ? 'sel' : ''}" data-a="selOffer" data-id="${o.id}" style="--cc:${esc(k.c1)};--cc2:${esc(k.c2)}">
        <span class="ka-ccard-top">${badge(k, 'lg')}<span class="ka-ccard-n"><b>${esc(k.name)}</b><small>${esc(Cr.leagueName(k.league))}</small>${stars(k.prestige || 1)}</span>${ovrBox(k.rating, 'sm')}</span>
        <span class="ka-ccard-f"><span><small>Rol</small><b>${R[o.role]}</b></span><span><small>Maaş/hf</small><b>${M(o.wage)}</b></span><span><small>Süre</small><b>${o.years} yıl</b></span><span><small>Bonservis</small><b>${o.fee ? M(o.fee) : '—'}</b></span></span>
        ${o.kind === 'renew' ? '<i class="ka-pill g">Uzatma</i>' : ''}</button>`; }).join('')}</div>`
      : empty(day ? 'Bu transfer döneminde henüz teklif yok.'
        : 'Teklif yok · sonraki dönem ' + (nextWindow ? nextWindow.label : 'sezon başında'));
    let detail = '';
    if (sel) {
      const k = Cr.club(sel.club);
      const cmp = (a, b) => a > b ? '<i class="up">▲</i>' : a < b ? '<i class="dn">▼</i>' : '';
      detail = `<section class="ka-card ka-odetail">
        <div class="ka-od-top">${badge(k, 'xxl')}<div><h2>${esc(k.name.toUpperCase())}</h2><small>${esc(Cr.leagueName(k.league))}${k.city ? ' · ' + esc(k.city) : ''}</small><div>${stars(k.prestige || 1)}</div></div><span class="ka-pl-ovr sm">${k.rating}</span></div>
        <div class="ka-facts lg">${fact('Rol', R[sel.role])}${fact('Haftalık Maaş', M(sel.wage))}${fact('Sözleşme', sel.years + ' yıl')}${fact('Bonservis', sel.fee ? M(sel.fee) : 'Yok')}${fact('Serbest Kalma', sel.clause ? M(sel.clause) : '—')}</div>
        ${clubC && c && sel.kind !== 'renew' ? `<div class="ka-cmp"><span>Şimdiki kulübüne göre:</span><b>Takım gücü ${clubC.rating} → ${k.rating} ${cmp(k.rating, clubC.rating)}</b><b>Maaş ${M(c.wage)} → ${M(sel.wage)} ${cmp(sel.wage, c.wage)}</b><b>Rol ${R[c.role]} → ${R[sel.role]} ${cmp(sel.role, c.role)}</b></div>` : ''}
        ${sel.note ? `<p class="ka-muted">${esc(sel.note)}</p>` : ''}
        <p class="ka-muted">${roleHint(sel.role)}</p>
        <div class="ka-row"><button class="btn primary" data-a="offerAccept" data-id="${sel.id}">✍️ İmzala</button><button class="btn ghost" data-a="offerReject" data-id="${sel.id}">Reddet</button></div>
        ${sel.negotiated ? '<p class="ka-muted">Bu kulüple pazarlık hakkını kullandın.</p>' : `<div class="ka-lbl">PAZARLIK (1 HAK)</div><div class="ka-row"><button class="btn small" data-a="offerNeg" data-id="${sel.id}" data-w="wage">💶 Daha yüksek maaş</button><button class="btn small" data-a="offerNeg" data-id="${sel.id}" data-w="role">⬆️ Daha büyük rol</button><button class="btn small" data-a="offerNeg" data-id="${sel.id}" data-w="years">📅 Süreyi değiştir</button></div>`}
      </section>`;
    }
    return `${day ? '<div class="ka-row"><button class="btn primary" data-a="deadline">Transfer Son Günü →</button></div>' : ''}${detail ? `<div class="ka-grid two wide-l"><div class="ka-col">${contract}<section class="ka-card"><div class="ka-h">TEKLİFLER · ${offs.length} ${day ? '<span class="ka-pill g">Transfer dönemi açık</span>' : ''}</div>${list}</section></div><div class="ka-col">${detail}</div></div>`
      : `<div class="ka-grid two">${contract}<section class="ka-card"><div class="ka-h">TEKLİFLER · ${offs.length} ${day ? '<span class="ka-pill g">Transfer dönemi açık</span>' : ''}</div>${list}</section></div>`}`;
  }
  function roleHint(r) { return ['Altyapı: nadiren süre alırsın, gelişimine odaklanırsın.', 'Yedek: çoğu maça kulübeden başlarsın.', 'Rotasyon: düzenli forma şansı, performansına bağlı.', 'İlk 11: takımın düzenli oyuncususun.', 'Yıldız: takım senin etrafında kurulur.'][r] || ''; }

  // ---------------- Yaşam Tarzı
  // etki grupları: perkFx anahtarları → oyuncunun anlayacağı yedi başlık (özet, kart ve filtre aynı tabloyu kullanır)
  const LIFE_EFX = [
    { id: 'gel', name: 'Gelişim', ic: '<path d="M4 17l6-6 4 4 6-7"/><path d="M15 8h5v5"/>', hint: 'Antrenman ve maçlardan aldığın gelişim artar.',
      keys: { xpMult: [v => `+%${Math.round(v * 100)}`, 'gelişim'] } },
    { id: 'sag', name: 'Sağlık', ic: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 9v6M9 12h6"/>', hint: 'Maçta ve antrenmanda sakatlanma ihtimalin düşer.',
      keys: { injuryMult: [v => `${v < 0 ? '−' : '+'}%${Math.round(Math.abs(v) * 100)}`, 'sakatlık'] }, neg: true },
    { id: 'kon', name: 'Kondisyon', ic: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 11v2M7 10v4M11 10v4"/>', hint: 'Kondisyonun her hafta bu kadar fazla toparlanır.',
      keys: { fitnessRegen: [v => `${v > 0 ? '+' : '−'}${Math.abs(v)}/hf`, 'kondisyon'] } },
    { id: 'mor', name: 'Moral', ic: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>', hint: 'Moralin her hafta daha yüksek bir seviyeye döner; kötü haftaları çabuk atlatırsın.',
      keys: { moraleBase: [v => `${v > 0 ? '+' : '−'}${Math.abs(v)}`, 'moral'] } },
    { id: 'un', name: 'Ün', ic: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>', hint: 'Popülerliğin daha yükseğe çıkar; takipçin ve sponsor ilgisi büyür.',
      keys: { fameTarget: [v => `${v > 0 ? '+' : '−'}${Math.abs(v)}`, 'ün'] } },
    { id: 'spo', name: 'Sponsor', ic: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>', hint: 'Sponsor teklifi gelme şansın artar, pazarlıkta ek hak kazanırsın.',
      keys: { offerMult: [v => `+%${Math.round(v * 100)}`, 'sponsor teklifi'], dealTries: [v => `+${v}`, 'pazarlık hakkı'] } },
    { id: 'mir', name: 'Miras', ic: '<path d="M5 21V4h12l-2 4 2 4H5"/>', hint: 'Efsane Yolu puanına eklenir; futbolu bıraktığında da anılırsın.',
      keys: { legacy: [v => `+${v}`, 'efsane puanı'] } },
  ];
  const LIFE_CAT_IC = {
    ev: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    ulasim: '<path d="M3 13l2-6h14l2 6v5H3z"/><path d="M3 13h18"/><circle cx="7" cy="16" r="1"/><circle cx="17" cy="16" r="1"/>',
    medya: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    ekip: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M15.5 14.6c3 0 5.5 1.8 5.5 4.9"/>',
    tesis: '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>',
    aile: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
    yatirim: '<path d="M4 20h16"/><path d="M5 16l5-5 4 3 6-7"/><path d="M16 7h4v4"/>',
  };
  const efxOf = (k) => LIFE_EFX.find(g => g.keys[k]);
  const efxIc = (g, s) => svgI(g.ic, s || 14, 2.2);
  // bir fx nesnesini grup sırasıyla etiketlere çevirir; d: basamaklı kategoride şu ankine göre fark
  function efxChips(fx, o) {
    const out = [];
    for (const g of LIFE_EFX) for (const k in g.keys) {
      const v = fx && fx[k]; if (!v) continue;
      const bad = g.neg ? v > 0 : v < 0;
      out.push(`<i class="lf-chip fx-${g.id}${bad ? ' bad' : ''}" title="${esc(g.name + ': ' + g.hint)}">${efxIc(g, 13)}<b>${esc(g.keys[k][0](v))}</b> ${esc(g.keys[k][1])}</i>`);
    }
    if (o && o.income) out.push(`<i class="lf-chip fx-inc">${svgI(LIFE_CAT_IC.yatirim, 13, 2.2)}+${esc(M(o.income))}/hf gelir</i>`);
    return out.join('');
  }
  const fxDiff = (a, b) => { const d = {}; for (const k of new Set(Object.keys(a || {}).concat(Object.keys(b || {})))) { const v = Math.round(((a?.[k] || 0) - (b?.[k] || 0)) * 100) / 100; if (v) d[k] = v; } return d; };
  const lifeImg = (pk) => `<img src="assets/life/${esc(pk.img || pk.id)}.webp" alt="" draggable="false" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const lifeWeeks = (w) => w <= 32 ? `~${w} haftada` : `~${Math.round(w / 32)} sezonda`;
  function tLife() {
    const Cr = C(), p = Cr.player(), S = Cr.state(), D = TP.CareerData || {};
    const PK = D.PERKS || [], CATS = D.PERK_CATS || [];
    const own = new Set(S.p.perks), sp = TP.CareerStyle?.weekly?.() || 0;
    const income = p.wage + sp + p.perkIncome, net = income - p.perkCost;
    const catOf = (id) => CATS.find(c => c.id === id);
    const ownTop = (cat) => PK.filter(x => x.cat === cat && own.has(x.id)).sort((a, b) => b.tier - a.tier)[0];
    const hasGrp = (pk, g) => Object.keys(pk.fx || {}).some(k => pk.fx[k] && g.keys[k]);
    // eşyanın durumu: own | past | buy | short
    const stateOf = (pk) => {
      const cat = catOf(pk.cat), top = cat?.tiered ? ownTop(cat.id) : null;
      if (own.has(pk.id)) return { st: 'own', top };
      if (top && top.tier > pk.tier) return { st: 'past', top };
      const trade = Cr.perkTradeIn ? Cr.perkTradeIn(pk) : null, price = pk.price - (trade ? trade.value : 0);
      return { st: p.money >= price ? 'buy' : 'short', top, trade, price };
    };
    const buyable = (pk) => stateOf(pk).st === 'buy';

    // eşya kartı
    const card = (pk, o) => {
      const cat = catOf(pk.cat), s = stateOf(pk), top = s.top;
      const ladder = cat?.tiered && !o?.flat;  // filtre listesinde basamak görünümü yok: toplam etki ve onay işareti
      const diff = ladder && top && s.st !== 'own' && s.st !== 'past';
      const chips = efxChips(diff ? fxDiff(pk.fx, top.fx) : pk.fx, { income: pk.weekly < 0 ? -pk.weekly : 0 });
      let act = '';
      if (s.st === 'own') act = pk.once ? '<span class="lf-tag g">Kalıcı</span>'
        : `<button class="btn ghost small" data-a="sellPerk" data-id="${pk.id}">${pk.resale ? `Sat · +${M(Math.round(pk.price * pk.resale))}` : 'İptal et'}</button>`;
      else if (s.st === 'past') act = '<span class="lf-tag">Geride kaldı</span>';
      else if (s.st === 'buy') act = `<button class="btn small primary" data-a="buyPerk" data-id="${pk.id}">${s.trade ? 'Yükselt' : 'Satın al'}</button>`;
      else {
        const left = s.price - p.money, wk = net > 0 ? Math.ceil(left / net) : null;
        act = `<span class="lf-save"><span class="lf-save-t"><b>${M(left)} eksik</b>${wk && wk <= 32 * 6 ? `<small>${lifeWeeks(wk)}</small>` : ''}</span><span class="ka-bar"><i style="width:${Math.max(3, Math.min(100, p.money / s.price * 100)).toFixed(0)}%"></i></span></span>`;
      }
      const badge = !ladder ? '' : s.st === 'own' ? '<em class="lf-badge own">Sende</em>' : o?.next ? '<em class="lf-badge next">Sıradaki</em>' : '';
      const check = !ladder && s.st === 'own' ? `<i class="lf-own" role="img" aria-label="Sende" title="Sende">${svgI('<path d="M5 12l5 5 9-10"/>', 12, 3.2)}</i>` : '';
      const cost = pk.weekly > 0 ? `${M(pk.weekly)}/hf gider` : pk.weekly < 0 ? `${lifeWeeks(Math.ceil(pk.price / -pk.weekly))} kendini öder` : 'Haftalık gider yok';
      const priceTxt = s.st === 'own' || s.st === 'past' ? M(pk.price) : M(s.price);
      return `<article class="lf-it ${s.st}${o?.next ? ' next' : ''}">
        <div class="lf-it-h"><span class="lf-img">${lifeImg(pk)}${check}</span>
          <div class="lf-it-t">${badge || (o?.catTag && cat ? `<small class="lf-it-cat">${svgI(LIFE_CAT_IC[cat.id], 11, 2.4)}${esc(cat.name)}</small>` : '')}<b>${esc(pk.name)}</b><p>${esc(pk.desc || '')}</p></div></div>
        <div class="lf-chips">${diff ? '<small class="lf-diff">Şu ankine göre</small>' : ''}${chips || '<i class="lf-chip none">Sahaya etkisi yok</i>'}</div>
        <div class="lf-it-f"><div class="lf-price"><strong>${priceTxt}</strong>${s.trade && s.trade.value && s.st !== 'own' ? `<small class="g">${esc(s.trade.pk.name)} satışı −${M(s.trade.value)}</small>` : `<small>${esc(cost)}</small>`}</div>
          <div class="lf-act">${act}</div></div>
      </article>`;
    };

    // seçili kategori ya da etki filtresi
    const fxSel = LIFE_EFX.find(g => g.id === ui.lifeFx) || null;
    const cat = catOf(ui.lifeCat) || CATS[0];
    const items = (c) => PK.filter(x => x.cat === c.id).sort((a, b) => (a.tier || 0) - (b.tier || 0) || a.price - b.price);
    const catNow = (c) => { const its = items(c), n = its.filter(x => own.has(x.id)).length, t = c.tiered && ownTop(c.id); return c.tiered ? (t ? t.name : c.short || c.base) : n ? `${n}/${its.length} sende` : 'Henüz yok'; };
    let panel;
    if (fxSel) {
      const list = PK.filter(pk => hasGrp(pk, fxSel)).sort((a, b) => (own.has(b.id) - own.has(a.id)) || a.price - b.price);
      panel = `<div class="lf-ph fx-${fxSel.id}"><span class="lf-ph-ic">${efxIc(fxSel, 22)}</span><div><h3>${esc(fxSel.name)} kazandıranlar</h3><small>${esc(fxSel.hint)}</small></div>
        <button class="btn ghost small" data-a="lifeFx" data-k="">Filtreyi kaldır ✕</button></div>
        <div class="lf-grid">${list.map(pk => card(pk, { catTag: true, flat: true })).join('')}</div>`;
    } else {
      const its = items(cat), top = cat.tiered ? ownTop(cat.id) : null;
      const nextPk = cat.tiered ? its.find(x => x.tier > (top ? top.tier : 0)) : null;
      const steps = cat.tiered ? `<ol class="lf-steps">${[{ name: cat.short || cat.base, tier: 0 }].concat(its).map(x => {
        const t = top ? top.tier : 0, cls = x.tier < t ? 'past' : x.tier === t ? 'cur' : nextPk && x.id === nextPk.id ? 'next' : '';
        return `<li class="${cls}"><i></i><span>${esc(x.name)}</span></li>`; }).join('')}</ol>` : '';
      panel = `<div class="lf-ph"><span class="lf-ph-ic">${svgI(LIFE_CAT_IC[cat.id] || ICP.dot, 22, 2)}</span><div><h3>${esc(cat.name)}</h3><small>${esc(cat.desc)}</small></div>
        <span class="lf-now">${cat.tiered ? 'Şu an: ' : ''}<b>${esc(catNow(cat))}</b></span></div>
        ${steps}<div class="lf-grid${cat.tiered ? ' tiered' : ''}"${cat.tiered ? ` style="--n:${its.length}"` : ''}>${its.map(pk => card(pk, { next: nextPk && pk.id === nextPk.id })).join('')}</div>`;
    }

    const rail = CATS.map(c => {
      const on = !fxSel && c.id === cat.id, dot = items(c).some(buyable);
      return `<button class="lf-rail-it${on ? ' on' : ''}" data-a="lifeCat" data-k="${c.id}" ${on ? 'aria-current="true"' : ''}>
        <span class="lf-rail-ic">${svgI(LIFE_CAT_IC[c.id] || ICP.dot, 18, 2)}</span><span class="lf-rail-tx"><b>${esc(c.name)}</b><small>${esc(catNow(c))}</small></span>${dot ? '<i class="lf-rail-dot" title="Alabileceğin bir şey var"></i>' : ''}</button>`;
    }).join('');

    // özet: toplam etki (kaynaklarıyla) ve para
    const fx = p.perkFx, ownList = PK.filter(x => own.has(x.id));
    const tiles = LIFE_EFX.map(g => {
      const parts = Object.keys(g.keys).filter(k => fx[k]);
      const val = parts.map(k => g.keys[k][0](Math.round(fx[k] * 100) / 100) + (k === 'dealTries' ? ' hak' : '')).join(' · ');
      const src = ownList.filter(pk => hasGrp(pk, g)).map(pk => pk.name);
      const fromOwn = (k) => ownList.reduce((a, pk) => a + (pk.fx?.[k] || 0), 0);
      if (parts.some(k => Math.abs(fx[k] - fromOwn(k)) > 1e-6)) src.push('Sponsor ürünleri');
      const tip = `${g.name}: ${g.hint}${src.length ? '\nKaynak: ' + src.join(', ') : ''}`;
      return `<button class="lf-tile fx-${g.id}${val ? '' : ' zero'}${ui.lifeFx === g.id ? ' on' : ''}" data-a="lifeFx" data-k="${g.id}" title="${esc(tip)}" aria-pressed="${ui.lifeFx === g.id}">
        <span class="lf-tile-ic">${efxIc(g, 16)}</span><span class="lf-tile-tx"><small>${esc(g.name)}</small><b>${val ? esc(val) : '—'}</b></span></button>`;
    }).join('');
    const breakdown = [`Maaş <b>${M(p.wage)}</b>`, sp ? `Sponsor <b>${M(sp)}</b>` : '', p.perkIncome ? `Yatırım <b>${M(p.perkIncome)}</b>` : '', `Gider <b>${M(p.perkCost)}</b>`].filter(Boolean).join(' · ');
    return `<div class="ka-col lf">
      <section class="lf-sum ka-dark">
        <div class="lf-money"><small>Banka</small><b>${M(p.money)}</b>
          <span class="lf-net ${net >= 0 ? 'pos' : 'neg'}">${net >= 0 ? '+' : '−'}${M(Math.abs(net))} <em>/ hafta</em></span><p>${breakdown}</p></div>
        <div class="lf-fx"><small>Hayatının sahaya etkisi <em>Bir etkiye bas, onu artıranları gör</em></small><div class="lf-tiles">${tiles}</div></div>
      </section>
      <div class="lf-body"><nav class="lf-rail" aria-label="Kategoriler">${rail}</nav><section class="ka-card lf-panel">${panel}</section></div>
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
        <section class="ka-card"><div class="ka-h">KUPA ODASI <button class="ka-link" data-a="tab" data-t="cxtrophy">Kupa ve ödüller →</button></div>
          <div class="ka-facts">${fact('Kupa', s.trophies.length)}${fact('Ödül', s.awards.length)}</div></section>
      </div>
      <div class="ka-col">
        <section class="ka-card"><div class="ka-h">KARİYER YOLCULUĞU · ${hist.length + (cur ? 1 : 0)} KAYIT</div>${timeline(hist, cur, s)}</section>
      </div>
    </div>`;
  }

  function tSettings() {
    const Cr = C(), S = Cr.state();
    return `<div class="ka-col ka-settings">
      <section class="ka-card"><div class="ka-profile-head"><h3>Maç süresi</h3></div>
        <div class="seg">${[120, 180, 240, 300].map(t => `<button class="${S.opt.matchTime === t ? 'on' : ''}" data-a="optTime" data-v="${t}" aria-pressed="${S.opt.matchTime === t}">${t / 60} dk</button>`).join('')}</div></section>
      <section class="ka-card"><div class="ka-profile-head"><h3>Devam düğmesi</h3></div>
        <p class="ka-muted">Devam, maça geçmeden önce bekleyen işlere (yanıt bekleyen mesaj, teklif, harcanmamış puan) götürür. Haftalık antrenman oyunu da bu sıraya girsin mi?</p>
        <div class="seg">${[[true, 'Antrenmana uğrasın'], [false, 'Antrenmanı atlasın']].map(([v, t]) => { const on = (S.opt.drillTodo !== false) === v; return `<button class="${on ? 'on' : ''}" data-a="optDrillTodo" data-v="${v ? 1 : ''}" aria-pressed="${on}">${t}</button>`; }).join('')}</div></section>
      ${extSlot('settings', {})}
      <section class="ka-card"><div class="ka-profile-head"><h3>Kariyer kaydı</h3></div>
        <div class="ka-row"><button class="btn ghost" data-a="toSlots">Kayıt yuvalarına dön</button>
          ${Cr.canRetire() ? '<button class="btn ghost" data-a="retireAsk">Futbolu Bırak</button>' : ''}</div></section>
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
    const euro = u.fx.comp === 'euro', ek = euro ? TP.euroKey(u.fx.cid, u.compName) : '';
    const first = isFirstLeagueMatch(Cr.state(), u);
    const moments = TP.CxMoments;
    const preferMoments = moments?.mode() === 'moments';
    const session = plays && moments?.session();
    const seconds = plays ? Cr.matchDuration(u.role) : 0;
    const minutes = Math.floor(seconds / 60);
    const duration = [minutes && minutes + ' dk', seconds % 60 && seconds % 60 + ' sn'].filter(Boolean).join(' ');
    const momentLength = u.role === 'sub' ? '2–3' : '2–4';
    const mine = u.meSide === 0 ? u.home : u.away;
    const goals = extSlot('matchGoals', { u, plays, expanded: true });
    const mode = (act, art, title, sub, primary, extra) => `<button class="btn ka-pmx-mode ${primary ? 'primary' : 'ghost'}" data-a="${act}"${extra || ''}${primary ? ' data-autofocus' : ''}>
      <img src="assets/art/${art}.webp" alt="" draggable="false"><span><b>${title}</b><small>${sub}</small></span>${primary ? '<em>Önerilen</em>' : ''}</button>`;
    const modes = plays ? [
      moments ? mode('cxMomentsPlay', 'mode-moments', session?.idx > 0 ? 'Önemli Anlara Devam Et' : 'Önemli Anları Oyna',
        session?.idx > 0 ? `${session.idx}/${session.moments.length} an tamamlandı` : `${momentLength} pozisyon · Her biri 30–55 sn`, preferMoments, ' data-preview') : '',
      mode('playFullMatch', 'mode-full', 'Tam Maç Oyna', `Yaklaşık ${duration}${u.role === 'sub' ? ' · 60. dakikadan' : ''}`, !moments || !preferMoments),
      mode('simMatch', 'mode-sim', 'Simüle Et', 'Doğrudan maç sonucuna geç', false),
    ].join('') : '';
    // rol: başlık, açıklama ve sahada olacağın dakikalar
    const ROLE = {
      start: ['İlk 11', 'İlk düdükten son düdüğe kadar sahadasın.', 0],
      sub: ['Yedek', '60. dakikada oyuna gireceksin.', 60],
      out: ['Kadro dışı', 'Hoca seni bu maçın kadrosuna almadı.', null],
      inj: ['Sakat', p.injury ? `${p.injury.name} · ${p.injury.weeks} hafta yoksun.` : 'Bu maçta oynayamazsın.', null],
    }[u.role] || [u.roleText, '', null];
    const [roleTitle, roleLine, from] = ROLE;
    const timeline = from == null ? '' : `<div class="ka-pmx-tl${from ? '' : ' full'}" style="--from:${(from / 90 * 100).toFixed(1)}%" aria-label="Sahada ${from}'–90'">
        <div class="ka-pmx-tl-bar"><i></i><span class="ka-pmx-tl-in">${TP.Icons.markup('ball')}</span></div>
        <div class="ka-pmx-tl-n"><span>0'</span><span>45'</span><span>90'</span></div>
        <b>${from ? `${from}' oyuna giriş` : 'Başlama düdüğü'}</b></div>`;
    const rival = extSlot('prematch', { u, plays });
    // Devam'da geçilen işler: oynamadan önce hatırlatma çipleri (dokununca işe gider)
    const warns = plays ? Cr.todos(true).filter(t => t.lv !== 'must' && t.warn && t.tab !== 'transfer') : [];
    const warnRow = warns.length ? `<div class="ka-pmx-warn" role="note">${warns.map(t => {
      const data = Object.keys(t.go).filter(k => k !== 'a').map(k => ` data-${k}="${esc(String(t.go[k]))}"`).join('');
      return `<button class="ka-pmx-warn-it" data-a="${esc(t.go.a)}"${data}>${ic('bolt', 14)}${esc(t.warn)}</button>`;
    }).join('')}</div>` : '';
    const side = (c, t, i) => `<div class="ka-pmx-side">${badge(c, 'ka-pmx-crest')}<b>${esc(c.name)}</b>
        <small>${t ? t.row.pos + '. sıra · ' : ''}Güç ${c.rating}${u.meSide === i ? ' · <em>Senin takımın</em>' : ''}</small></div>`;
    return topbar(first ? 'İlk Maç Hazırlığı' : 'Maç Önü', u.compName + ' · ' + u.round) + `<main class="ka-main">
      <div class="ka-pmx">
        <section class="ka-pmx-hero${euro ? ' euro ' + ek + (u.round === 'Final' ? ' final' : '') : ''}" style="--hc:${esc(u.home.c1)};--ac:${esc(u.away.c1)}${prematchArt(u, ek)}">
          <div class="ka-pmx-meta"><span${euro ? ' class="cup"' : ''}>${euro ? `<img class="ka-comp-ic" src="assets/art/comp-${ek}.webp" alt="" draggable="false">` : ''}${esc(u.compName)} · ${esc(u.round)}</span>${ek === 'uel' ? '<span>Perşembe gecesi</span>' : ''}<span>${u.meSide === 0 ? 'İç saha' : 'Deplasman'}</span>${u.derby ? '<span class="red">Derbi</span>' : ''}${u.allowDraw === false ? '<span class="y">Eleme</span>' : ''}</div>
          <div class="ka-pmx-vs">${side(u.home, tableRowOf(u.home.id), 0)}
            <div class="ka-pmx-fmt">${euro ? `<img class="ka-pmx-cup" src="assets/trophy/tro-${ek}.webp" alt="" draggable="false">` : ''}<b>${u.fmt}v${u.fmt}</b>${u.allowDraw ? '' : '<small>Altın gol</small>'}</div>
            ${side(u.away, tableRowOf(u.away.id), 1)}</div>
        </section>
        <section class="ka-pmx-brief">
          <div class="ka-pmx-role ${u.role}">
            <div class="ka-pmx-me" style="--mc:${esc(mine.c1)}">${hero(meChar(), 'ka-pmx-av')}<span class="ka-pmx-num">${esc(POS_SHORT[p.pos] || p.pos)} · ${p.ovr}</span></div>
            <div class="ka-pmx-role-b">
              <small class="ka-pmx-eye">Maçtaki rolün</small>
              <h2>${esc(roleTitle)}</h2>
              ${roleLine ? `<p>${esc(roleLine)}</p>` : ''}
              ${timeline}
              ${rival}
            </div>
            <div class="ka-pmx-fit ${p.fitness < 60 ? 'low' : ''}">${TP.Icons.markup('battery')}<small>Kondisyon</small><b>${Math.round(p.fitness)}</b>${bar(p.fitness, 100, 'g')}</div>
          </div>
          ${goals ? `<div class="ka-pmx-goals">${goals}</div>` : ''}
          <div class="ka-pmx-play">
            ${warnRow}<small class="ka-pmx-eye">Nasıl oynamak istersin?</small>
            ${plays ? `<div class="ka-pmx-modes">${modes}</div>` : '<button class="btn primary big-go" data-a="weekGo" data-autofocus>Maç Sonucuna Geç →</button>'}
          </div>
        </section>
        <div class="ka-pmx-extra">${extSlot('prematchDetails', { u, plays })}</div>
      </div>
    </main>`;
  }
  // maç önü afişi: stadyum görseli ev sahibi (macenta) ve deplasman (camgöbeği) renklerine boyanır
  let pmArt = { key: '', url: '' };
  function prematchArt(u, ek) {
    if (!TP.Art?.url) return '';
    const name = ek ? ek + '-bg' : 'matchday-bg', key = name + '|' + u.home.c1 + '|' + u.away.c1;
    if (pmArt.key !== key) {
      pmArt = { key, url: '' };
      TP.Art.url(name, u.home.c1, u.away.c1).then(url => {
        if (pmArt.key !== key || !url) return;
        pmArt.url = url;
        const el = document.querySelector('#careerScreen .ka-pmx-hero');
        if (el) el.style.setProperty('--pm-bg', `url('${url}')`);
      });
    }
    return pmArt.url ? `;--pm-bg:url('${pmArt.url}')` : '';
  }

  // final kupa töreni: tören görselinin kalabalığı şampiyon kulübün renklerine boyanır
  let cerArt = { key: '', url: '' };
  function ceremonyArt(ek, team) {
    if (!TP.Art?.url || !team) return '';
    const key = ek + '|' + team.c1 + '|' + team.c2;
    if (cerArt.key !== key) {
      cerArt = { key, url: '' };
      TP.Art.url(ek + '-final-bg', team.c1, team.c2 || team.c1).then(url => {
        if (cerArt.key !== key || !url) return;
        cerArt.url = url;
        const el = document.querySelector('#careerScreen .ka-cer');
        if (el) { el.style.setProperty('--cer-bg', `url('${url}')`); el.classList.add('has-bg'); }
      });
    }
    return cerArt.url ? `--cer-bg:url('${cerArt.url}')` : '';
  }

  // ================================================================ MAÇ SONU
  function vPost() {
    const Cr = C(), rep = ui.post, m = rep && rep.match;
    if (!m) { ui.view = 'hub'; return vHub(); }
    const p = Cr.player();
    const me = m.me || {};
    const res = m.outcome > 0 ? 'GALİBİYET' : m.outcome < 0 ? 'MAĞLUBİYET' : 'BERABERLİK';
    const st = [['Gol', m.goals], ['Asist', m.assists], ['Şut', me.shots | 0], ['Pas', me.passes | 0], ['Top Kapma', me.tackles | 0], ['Topla Buluşma', me.touches | 0]];
    if (me.ownGoals) st.push(['Kendi Kalesine', me.ownGoals]);
    const tr = rep.training;
    const gains = tr && tr.gains ? Object.keys(tr.gains).map(k => `${Cr.ATTR_NAMES[k]} +${tr.gains[k]}`).join(' · ') : '';
    const earned = rep.xpEarned ?? m.xp + (tr?.xp || 0);
    const objectiveXP = m.cxobj?.xp || 0;
    const goalXP = objectiveXP + (m.challenge?.xp || 0) + (rep.seasonGoalXP || 0);
    const xpParts = [['Maç', m.xp - objectiveXP], ['Hedefler', goalXP], ['Antrenman', tr?.xp || 0]].filter(([, v]) => v);
    const live = m.cxobj?.played && m.cxobj.live != null ? `Canlı not ${m.cxobj.live.toFixed(1)} · Formül ${m.cxobj.core.toFixed(1)}` : '';
    const goals = extSlot('postGoals', { rep, m }) + extSlot('postReward', { rep, m });
    const lp = rep.leaguePos;
    const table = !lp ? '' : lp.from && lp.from !== lp.to
      ? `Lig sırası ${lp.from}. → <b>${lp.to}.</b> <span class="${lp.to < lp.from ? 'up' : 'down'}">${lp.to < lp.from ? '▲' : '▼'}</span>`
      : `Lig sırası <b>${lp.to}.</b>`;
    const next = Cr.upcoming();
    const nextText = !next ? '' : next.fx
      ? `${esc(next.opp.name)} <small>${next.meSide === 0 ? 'İç saha' : 'Deplasman'} · ${esc(next.compName)} · ${esc(next.round)}</small>`
      : `${esc(next.kindName || next.label)}`;
    const fxm = m.fx || {}, champ = fxm.comp === 'euro' && m.round === 'Final' && m.outcome > 0;
    const ek = champ ? TP.euroKey(fxm.cid, m.compName) : '';
    if (champ && ui.cerShown !== rep) { ui.cerShown = rep; TP.Audio?.anthem?.(ek, true); }
    const cerStyle = champ ? ceremonyArt(ek, m.side === 1 ? m.away : m.home) : '';
    const ceremony = !champ ? '' : `<section class="ka-cer ${ek}${cerStyle ? ' has-bg' : ''}" style="${cerStyle}">
        <img class="ka-cer-cup" src="assets/trophy/tro-${ek}.webp" alt="" draggable="false">
        <div class="ka-cer-txt"><small>${esc(m.compName)}${fxm.stadium ? ' · ' + esc(fxm.stadium) : ''}</small><b>ŞAMPİYON</b><span>${esc((m.side === 1 ? m.away : m.home).name)}</span></div>
      </section>`;
    return topbar('Maç Sonu', m.compName + ' · ' + m.round) + `<main class="ka-main"><div class="ka-post">
      ${ceremony}
      <div class="ka-post-score ${m.outcome > 0 ? 'w' : m.outcome < 0 ? 'l' : 'd'}">
        ${teamLine(m.home)}<div class="ka-post-num">${m.score[0]}<i>–</i>${m.score[1]}</div>${teamLine(m.away, true)}
        <div class="ka-post-outcome">${res}${m.et ? ' · Uzatma' : ''}${m.simulated ? ' · Simüle' : ''}</div>
        ${table ? `<div class="ka-post-table">${table}</div>` : ''}
      </div>
      <div class="ka-post-summary">
        <section class="ka-card ka-post-performance">
          <h2 class="ka-h">Performansın</h2>
          <div class="ka-post-me">
            <strong class="ka-post-rate ${rCls(m.rating)}"${live ? ` title="${live}"` : ''}>${m.rating.toFixed(1)}</strong>
            <div>${m.motm ? '<span class="ka-motm">Maçın oyuncusu</span>' : `<small>${esc(Cr.ROLE_TXT[m.role] || '')}</small>`}</div>
          </div>
          <div class="ka-post-stats">${st.map(([l, v]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>
          <div class="ka-lbl">Son maçlar</div><div class="ka-formrow">${formChips(p.form)}</div>
        </section>
        ${goals ? `<section class="ka-card ka-post-goals"><h2 class="ka-h">Hocanın hedefleri</h2>${goals}</section>` : ''}
        <section class="ka-card ka-xp-reward">
          <h2 class="ka-h">İlerleme</h2>
          <strong>${signedNumber(earned)} <small>XP</small></strong>
          <div class="ka-row between"><b>Seviye ${p.level}${rep.levelUps ? ' <span class="ka-pill g">Seviye atladın</span>' : ''}</b><small>${p.xp} / ${p.xpNeed}</small></div>
          <div class="ka-bar y ka-earned" role="progressbar" aria-label="Seviye deneyimi" aria-valuenow="${p.xp}" aria-valuemax="${p.xpNeed}"><i style="width:${p.xp / p.xpNeed * 100}%"></i></div>
          ${xpParts.length > 1 ? `<p class="ka-post-xpparts">${xpParts.map(([l, v]) => `${l} <b>${signedNumber(v)}</b>`).join(' · ')}</p>` : ''}
          ${gains ? `<p class="ka-post-gains">Antrenman: <b>${esc(gains)}</b></p>` : ''}
          ${statusChanges(p, { morale: rep.moraleChange, trust: rep.trustChange, fame: rep.fameChange })}
        </section>
      </div>
      ${m.injury ? `<p class="ka-alert red">Sakatlandın: ${esc(m.injury.name)} · ${m.injury.weeks} hafta</p>` : ''}
    </div></main>
      <footer class="ka-post-footer"><div>
        ${nextText ? `<p class="ka-post-next"><span>Sıradaki</span>${nextText}</p>` : ''}
        <button class="btn primary" data-a="postDone" data-autofocus>Devam →</button>
      </div></footer>`;
  }

  // ================================================================ SEZON SONU
  function vCeremony() {
    const Cr = C(), c = ui.cer || Cr.state().ceremony;
    if (!c) { ui.view = 'hub'; return vHub(); }
    const club = c.myClub && Cr.club(c.myClub);
    const league = c.myLeague ? Cr.leagueName(c.myLeague) : '';
    const move = c.moves.find(m => m.club === c.myClub);
    const champion = c.myPos === 1;
    const season = `${c.year - 1}–${String(c.year).slice(2)}`;
    const trophy = c.trophies.find(name => !champion || name !== `${league} Şampiyonluğu`);
    const topAward = c.myAwards.find(a => a.name === TP.CareerData?.AWARDS?.ballon);
    const highlight = topAward?.name || trophy || c.myAwards[0]?.name;
    const notice = c.forced ? 'Futbolculuk kariyerin sona erdi.' : c.contractEnded ? 'Serbest oyuncusun' : '';

    return topbar('Sezon Sonu', season) + `<main class="ka-main"><div class="ka-season">
      <section class="ka-season-scoreboard" aria-labelledby="ka-season-title">
        <div class="ka-season-result">
          <div class="ka-season-club">
            ${badge(club, 'lg')}
            <div>${league ? `<p>${esc(league)}</p>` : ''}
              <h1 id="ka-season-title" tabindex="-1"${ui.modal ? '' : ' data-autofocus'}>${club ? esc(club.name) : 'Kulüpsüz sezon'}</h1>
              ${c.myMove ? `<p class="ka-season-move ${c.myMove > 0 ? 'up' : 'down'}"><span aria-hidden="true">${c.myMove > 0 ? '↑' : '↓'}</span> ${c.myMove > 0 ? 'Yükseldin' : 'Küme düştün'}${move ? ` · ${esc(Cr.leagueName(move.to))}` : ''}</p>` : ''}
            </div>
          </div>
          ${c.myPos ? `<div class="ka-season-rank${champion ? ' champion' : ''}"><strong>${c.myPos}.</strong><span>${champion ? 'Lig şampiyonu' : 'Lig sırası'}</span></div>` : ''}
        </div>
        <div class="ka-season-numbers" role="group" aria-label="Sezon performansı">
          ${fact('Maç', c.stats.apps)}${fact('Gol', c.stats.goals)}${fact('Asist', c.stats.assists)}${fact('Ort. Not', c.stats.avg ? c.stats.avg.toLocaleString('tr-TR', { minimumFractionDigits: 1 }) : '—')}
        </div>
        ${highlight || notice ? `<div class="ka-season-outcomes">
          ${highlight ? `<p class="ka-season-honor"><span aria-hidden="true">${trophy && !topAward ? '🏆' : '🏅'}</span> ${esc(highlight)}</p>` : ''}
          ${notice ? `<p class="ka-season-notice">${notice}</p>` : ''}
        </div>` : ''}
      </section>
    </div></main>
      <footer class="ka-season-footer"><div>
        ${c.retireChoice && !c.forced ? '<button class="btn ghost" data-a="retireNow">Futbolu Bırak</button>' : ''}
        <button class="btn primary" data-a="cerDone">${c.forced ? 'Kariyer Özetini Gör' : 'Kariyere Devam Et'} →</button>
      </div></footer>`;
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
  function weekModal(reps, note) {
    if (!Array.isArray(reps)) reps = [reps];
    reps = reps.filter(Boolean);
    if (!reps.length) return;
    const Cr = C();
    const gains = {}; let xp = 0;
    const res = [];
    for (const r of reps) {
      if (r.training) { xp += r.training.xp || 0; for (const k in (r.training.gains || {})) gains[k] = (gains[k] || 0) + r.training.gains[k]; }
      if (r.match) { const x = r.match; res.push(`<div class="ka-kom"><span>${esc(x.home.name)}</span><b>${x.score[0]}-${x.score[1]}</b><span>${esc(x.away.name)}</span><small>${x.rating != null ? 'Not ' + x.rating.toFixed(1) : ''}${x.goals ? ' · ⚽' + x.goals : ''}</small></div>`); }
      if (r.clubResult) { const x = r.clubResult; res.push(`<div class="ka-kom"><span>${esc(Cr.clubName(x.h))}</span><b>${x.score[0]}-${x.score[1]}</b><span>${esc(Cr.clubName(x.a))}</span><small>${esc(Cr.ROLE_TXT[x.role] || '')}</small></div>`); }
    }
    const lu = reps.reduce((a, r) => a + (r.levelUps || 0), 0);
    const g = Object.keys(gains).map(k => `${Cr.ATTR_NAMES[k]} +${gains[k]}`).join(', ');
    const last = reps[reps.length - 1];
    modal(`<h3>${reps.length > 1 ? reps.length + ' hafta geçti' : esc(reps[0].label)}</h3>
      ${note ? `<div class="ka-alert">${esc(note)}</div>` : ''}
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
    tab: (b) => {
      sfx();
      const inNav = !!b.closest('.ka-hub-nav, .ka-side');
      if (b.dataset.t === 'inbox') { ui.inboxArchive = false; ui.inboxSel = null; }
      if (b.dataset.t === 'cal') { ui.calDay = null; ui.calMonth = null; }
      go('hub', { tab: b.dataset.t });
      if (inNav) $root().querySelector('.ka-side [aria-current]')?.focus({ preventScroll: true });
    },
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
    playMatch: () => { const spec = C().matchSpec(); if (!spec) { render(); return; } playSpec(spec, (res) => afterWeek(C().finishWeek(res || null))); },
    playFullMatch: () => { TP.CxMoments?.setMode('full'); ACT.playMatch(); },
    simMatch: () => { sfx(); afterWeek(C().simulateMyMatch()); },
    weekGo: () => { sfx(); afterWeek(C().finishWeek(null)); },
    nextMatch: () => {
      const todo = !TP.CareerJourney?.deadline() && C().todos()[0];
      if (todo) { goTodo(todo); return; }
      sfx();
      ui.tab = 'home';
      ui.todo = null;
      if (TP.CareerJourney?.deadline()) { go('transferDeadline'); return; }
      const reps = C().advanceToMatch();
      const u = C().upcoming();
      const last = reps[reps.length - 1];
      const state = C().state();
      if (reps.length) noteTrain(reps);
      const decision = C().inbox().some(m => m.choices && m.done == null && m.season === state.season && m.wk >= state.week - 1);
      if (last && (last.recovered || last.training?.injury || decision || (!u?.fx && !TP.CareerJourney?.deadline() && C().offers().length))) {
        ui.view = 'hub';
        weekModal(reps);
        return;
      }
      if (TP.CareerJourney?.deadline()) { go('transferDeadline'); return; }
      if (u?.kind === 'end') { afterWeek(C().finishWeek(null)); return; }
      if (u?.fx) {
        if (u.role === 'start' || u.role === 'sub') go('prematch');
        else afterWeek(C().finishWeek(null));
        return;
      }
      go('hub');
    },
    todoOffer: (b) => { sfx(); go('hub', { tab: 'transfer', offerSel: +b.dataset.id }); },
    todoDrill: () => {
      sfx();
      go('hub', { tab: 'train' });
      const b = $root().querySelector('.ka-tr-mini [data-a="drill"]:enabled');
      if (b) { b.scrollIntoView({ block: 'center', behavior: 'smooth' }); b.focus({ preventScroll: true }); }
    },
    todoSkip: (b) => { C().skipTodo(b.dataset.k); ACT.nextMatch(); },
    calDay: (b) => {
      sfx(); ui.calDay = +b.dataset.i;
      if (b.dataset.jump) ui.calMonth = null;
      go('hub', { tab: 'cal' });
      $root().querySelector(`.ka-cd[data-i="${ui.calDay}"]`)?.focus({ preventScroll: true });
    },
    calMonth: (b) => { if (b.dataset.m === 'undefined') return; sfx(); ui.calMonth = +b.dataset.m; render(); },
    calToday: () => { sfx(); ui.calDay = null; ui.calMonth = null; render(); },
    calGoAsk: (b) => {
      const Cr = C(), i = +b.dataset.i, S = Cr.state(), it = Cr.calendar().find(c => c.i === i);
      if (!it) return;
      const n = Cr.calendar().filter(c => c.i >= S.week && c.i < i && c.fx).length;
      const lost = Cr.expiringWithin(i - S.week);
      if (!n && !lost) { ACT.calGo(b); return; }
      const parts = [n ? `Aradaki ${n} maç simüle edilecek; sahadaysan performansın otomatik hesaplanır.` : '', lost ? `Cevaplamadığın ${lost} soru bu sürede düşecek.` : '', 'Bu geri alınamaz.'];
      confirmBox(`${it.date.d} ${AYLAR[it.date.m]} tarihine ilerle?`, parts.filter(Boolean).join(' '), 'calGo', 'İlerle', `data-i="${i}"`);
    },
    calGo: (b) => {
      sfx();
      ui.modal = null;
      if (TP.CareerJourney?.deadline()) { go('transferDeadline'); return; }
      const Cr = C(), target = +b.dataset.i, mid0 = Cr.state().mid;
      const reps = Cr.advanceTo(target);
      const S = Cr.state(), last = reps[reps.length - 1];
      ui.calDay = null; ui.calMonth = null; ui.tab = 'cal';
      if (!reps.length) { render(); return; }
      noteTrain(reps);
      if (last.ceremony) { ui.cer = last.ceremony; go('ceremony'); return; }
      const deadline = !!TP.CareerJourney?.deadline();
      ui.view = deadline ? 'transferDeadline' : 'hub';
      const why = S.week >= target || last.newSeason ? '' : deadline ? 'Transfer son günü geldi.' : last.recovered ? 'Sakatlığın iyileşti.' : (last.training?.injury || last.match?.injury) ? 'Sakatlandın.' : 'Yeni bir teklif var.';
      const wait = Cr.inbox().filter(m => m.id > mid0 && m.choices && m.done == null).length;
      weekModal(reps, [why && `İlerleme durdu: ${why}`, wait && `Gelen kutunda yanıtını bekleyen ${wait} mesaj var.`].filter(Boolean).join(' '));
    },
    postDone: () => {
      sfx();
      // maç sonu ekranı raporu zaten gösterdi: ek notu olmayan rapor okunmuş sayılır
      const id = ui.post?.match?.msgId, report = id && C().inbox().find(x => x.id === id);
      if (report && !report.notes?.length) C().markRead(id);
      ui.post = null; ui.tab = 'home'; go('hub'); },
    cerDone: () => { sfx(true); C().continueAfterCeremony(); ui.cer = null; if (C().state().phase === 'retired') go('retired'); else { ui.tab = 'home'; go('hub'); } },
    retireNow: () => confirmBox('Futbolu bırak?', 'Kariyerin sona erecek ve özet ekranına geçeceksin. Bu geri alınamaz.', 'retireYes', 'Bırak'),
    retireAsk: () => confirmBox('Futbolu bırak?', 'Kariyerin sona erecek ve özet ekranına geçeceksin. Bu geri alınamaz.', 'retireYes', 'Bırak'),
    retireYes: () => { C().continueAfterCeremony(); C().retire(); ui.cer = null; go('retired'); },
    // oyuncu
    openStatUpgrades: () => {
      sfx();
      go('hub', { tab: 'player' });
      const b = $root().querySelector('[data-a="upAttr"]:enabled');
      if (b) { b.scrollIntoView({ block: 'center', behavior: 'smooth' }); b.focus({ preventScroll: true }); b.classList.remove('ka-pulse'); void b.offsetWidth; b.classList.add('ka-pulse'); }
    },
    upAttr: (b) => {
      const { k } = b.dataset;
      const r = C().upgradeAttr(k);
      toast(r.msg);
      sfx(r.ok);
      render();
      const root = $root();
      (root.querySelector(`[data-a="upAttr"][data-k="${k}"]:enabled`) || root.querySelector(`[popovertarget="ka-hint-${k}"]`))?.focus({ preventScroll: true });
    },
    card: (b) => { const r = C().toggleCard(b.dataset.k); if (!r.ok) toast(r.msg); sfx(r.ok); render(); },
    unlock: (b) => {
      const k = b.dataset.k, ab = TP.ABILITIES[k];
      if (C().player().tokens < 1) { toast('Kart hakkın yok. Seviye atla, kupa ve ödül kazan.'); return; }
      confirmBox(`${ab.icon} ${ab.name}`, ab.desc + ' — 1 kart hakkı harcanacak.', 'unlockYes', 'Kartı Aç', `data-k="${k}"`);
    },
    unlockYes: (b) => { const r = C().unlockCard(b.dataset.k); toast(r.msg); sfx(r.ok); closeModal(); },
    setTrain: (b) => {
      C().setTraining(b.dataset.id);
      sfx();
      render();
      $root().querySelector('.ka-tr.on')?.focus({ preventScroll: true });
    },
    drill: (b) => {
      const spec = C().trainingDrillSpec(b.dataset.id);
      if (!spec) return;
      spec.drill.pts = (MINI[spec.drill.kind] || {}).pts || '';
      const tr = C().training();
      playSpec(spec, (res) => {
        if (!spec.drill.practice) C().submitTrainingDrill(res);
        ui.view = 'hub'; ui.tab = 'train';
        drillResultModal(tr, spec.drill, res);
      });
    },
    // sonuç penceresi yok: antrenman sekmesinde çubuklar büyür, üstte ne kadar iyi geçtiği yazar
    drillSim: () => {
      const r = C().simulateTrainingDrill();
      if (!r) return;
      sfx(true);
      const S = C().state();
      ui.simRes = { stamp: S.week + S.season * 100, score: r.score, bonus: r.bonus };
      ui.trainAnim = true;
      go('hub', { tab: 'train' });
      $root().querySelector('.ka-tweek')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
    lifeCat: (b) => { ui.lifeCat = b.dataset.k; ui.lifeFx = null; sfx(); render(); },
    lifeFx: (b) => { const k = b.dataset.k || null; ui.lifeFx = ui.lifeFx === k ? null : k; sfx(); render(); },
    buyPerk: (b) => {
      const pk = ((TP.CareerData || {}).PERKS || []).find(x => x.id === b.dataset.id);
      if (pk && pk.once) return confirmBox(pk.name + '?', `${M(pk.price)} ödersin${pk.weekly ? `, her hafta ${M(pk.weekly)} gider başlar` : ''}. Bu kalıcıdır, geri alınamaz.`, 'buyPerkYes', 'Onayla', `data-id="${pk.id}"`);
      const r = C().buyPerk(b.dataset.id); toast(r.msg); sfx(r.ok); render();
    },
    buyPerkYes: (b) => { const r = C().buyPerk(b.dataset.id); closeModal(); toast(r.msg); sfx(r.ok); render(); },
    sellPerk: (b) => {
      const pk = ((TP.CareerData || {}).PERKS || []).find(x => x.id === b.dataset.id); if (!pk) return;
      const back = Math.round(pk.price * (pk.resale || 0));
      confirmBox(back ? `${pk.name} satılsın mı?` : `${pk.name} iptal edilsin mi?`, back ? `${M(back)} geri alırsın; haftalık ${pk.weekly < 0 ? 'gelir' : 'gider'} durur.` : 'Ödediğin bedel geri gelmez; haftalık gider durur.', 'sellPerkYes', back ? 'Sat' : 'İptal et', `data-id="${pk.id}"`);
    },
    sellPerkYes: (b) => { const r = C().sellPerk(b.dataset.id); closeModal(); if (r.msg) toast(r.msg); render(); },
    // diğer
    selMsg: (b) => {
      ui.inboxSel = +b.dataset.id;
      C().markRead(ui.inboxSel);
      sfx();
      render();
      $root().querySelector('.ka-inrow.sel')?.focus();
    },
    openMsg: (b) => {
      const message = C().inbox().find(m => m.id === +b.dataset.id);
      if (!message) return;
      if (!message.read) C().markRead(message.id);
      sfx();
      go('hub', { tab: 'inbox', inboxSel: message.id, inboxArchive: !!message.archived });
    },
    readAll: () => {
      C().markAllRead();
      render();
      const menu = $root().querySelector('.ka-in-menu');
      if (menu) { menu.open = true; menu.querySelector('summary').focus({ preventScroll: true }); }
    },
    archiveRead: () => {
      C().archiveReadMessages();
      sfx();
      render();
      const root = $root();
      (root.querySelector('.ka-inrow.sel') || root.querySelector('[data-a="toggleInboxArchive"]'))?.focus({ preventScroll: true });
    },
    toggleInboxArchive: () => {
      ui.inboxArchive = !ui.inboxArchive;
      ui.inboxSel = null;
      sfx();
      render();
      $root().querySelector('[data-a="toggleInboxArchive"]')?.focus({ preventScroll: true });
    },
    // cevaptan sonra sıradaki cevap bekleyen mesaja geçilir (sonuç bildirimde); kalmadıysa sonuç bu mesajda görünür
    answer: (b) => {
      const Cr = C(), id = +b.dataset.id;
      const inInbox = ui.view === 'hub' && ui.tab === 'inbox' && !ui.inboxArchive;
      const pending = inInbox ? Cr.inboxMessages().filter(needsReply) : [];
      const next = pending[pending.findIndex(m => m.id === id) + 1] || pending.find(m => m.id !== id);
      const r = Cr.answer(id, +b.dataset.i);
      sfx(r.ok);
      if (!r.ok) { toast(r.msg); return; }
      toast(r.msg, 2600);
      if (next) { ui.inboxSel = next.id; Cr.markRead(next.id); }
      render();
      queueMicrotask(() => ($root().querySelector('.ka-inmsg .ka-choice:enabled') || $root().querySelector('.ka-inrow.sel'))?.focus({ preventScroll: true }));
    },
    optTime: (b) => { C().setOption('matchTime', +b.dataset.v); sfx(); render(); },
    optDrillTodo: (b) => { C().setOption('drillTodo', !!b.dataset.v); sfx(); render(); },
  };
  function readWizName() { const el = document.getElementById('crName'); if (el && ui.wiz) ui.wiz.name = el.value.slice(0, 14); }
  function onClick(e) {
    const b = e.target.closest && e.target.closest('[data-a]');
    if (!b || b.disabled || (currentScene && b.dataset.a !== 'dismissScene')) return;
    const f = ACT[b.dataset.a]; if (!f) return;
    try { f(b, e); } catch (err) { console.error(err); toast('Hata: ' + err.message, 3000); }
  }
  function onChange(e) {
    const select = e.target;
    const key = select.dataset.a;
    if (key !== 'tableSel' || currentScene) return;
    ui[key] = select.value;
    sfx();
    render();
    document.getElementById(select.id)?.focus({ preventScroll: true });
  }
  function onKey(e) {
    if (e.key === 'Escape' && 'showPopover' in HTMLElement.prototype) {
      const hint = $root().querySelector('.ka-hint-note:popover-open');
      if (hint) {
        e.preventDefault();
        e.stopPropagation();
        hint.hidePopover();
        hint.previousElementSibling.focus({ preventScroll: true });
        return;
      }
    }
    if (e.key === 'Enter' && e.target && e.target.id === 'crName') { e.preventDefault(); ACT.wizStart(); }
  }

  function enterCareer() {
    const S = C().state(); if (!S) { go('slots'); return; }
    ui.tab = 'home'; ui.modal = null; ui.post = null; ui.tableSel = null; ui.calDay = null; ui.calMonth = null; ui.inboxSel = null; ui.inboxArchive = false; ui.offerSel = null; ui.lastTrain = null; takeSnap();
    if (S.ceremony) { ui.cer = S.ceremony; return go('ceremony'); }
    if (S.phase === 'retired') return go('retired');
    if (S.phase === 'trials') return go('trials');
    if (S.phase === 'signing') return go('signing');
    go('hub');
  }

  // ---------------------------------------------------------------- GERİ (Esc / ← Geri)
  function back() {
    if (currentScene) { ACT.dismissScene(); return true; }
    if (ui.modal) { closeModal(); return true; }
    switch (ui.view) {
      case 'slots': return false;
      case 'wizard': go('slots'); return true;
      case 'trials': case 'signing': case 'retired': case 'ceremony':
        ui.cer = null; C().save(); C().close(); go('slots'); return true;
      case 'prematch': go('hub'); return true;
      case 'post': ACT.postDone(); return true;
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
    if (!bound) { r.addEventListener('click', onClick); r.addEventListener('change', onChange); r.addEventListener('keydown', onKey); bound = true; }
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
      // mesaj süsü: fn(m) → { tag, art(sz, cls), hero, body, style } ya da null (ör. sponsor logosu)
      msg(fn) { UIX.msg.push(fn); },
    },
    h: { esc, fact, bar, meter, badge, hero, avatar, topbar, empty, M, teamLine, cv, kitChar, meChar, ic },
  };
})();
