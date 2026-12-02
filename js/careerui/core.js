// TOPARLAK — KARİYER MODU ekranları (#careerScreen içinde)
//
// PUBLIC API (TP.CareerUI)
//   open()  : kariyer ekranını açar (kayıt slotları; aktif kariyer varsa merkez)
//   back()  : bir üst seviyeye döner; en üstteyse (slot seçimi) false döner → main.js ana menüye döner
//   render(): mevcut görünümü yeniden çizer
// Bağımlılıklar: TP.Career (mantık), TP.App (show/toMenu/toast/drawChar/mainChar/editChar/playCareerMatch — yoksa korumalı)
// Dosyalar: js/careerui/{core,art,hub,home,inbox,player,train,league,career,start,match,season}.js (bu sırayla yüklenir). Ortak iç kayıt: TP.CareerUI._k
(function () {
  'use strict';
  const TP = window.TP = window.TP || {};
  const K = {};
  // sonra yüklenen dosyalardaki fonksiyonlar: çağrı anında K üzerinden bulunur
  const afterWeek = (...a) => K.afterWeek(...a);
  const fillArts = (...a) => K.fillArts(...a);
  const takeSnap = (...a) => K.takeSnap(...a);
  const vCeremony = (...a) => K.vCeremony(...a);
  const vHub = (...a) => K.vHub(...a);
  const vPost = (...a) => K.vPost(...a);
  const vPrematch = (...a) => K.vPrematch(...a);
  const vRetired = (...a) => K.vRetired(...a);
  const vSigning = (...a) => K.vSigning(...a);
  const vSlots = (...a) => K.vSlots(...a);
  const vTrials = (...a) => K.vTrials(...a);
  const vWizard = (...a) => K.vWizard(...a);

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
    inboxSel: null, inboxArchive: false, offerSel: null, tableSel: null, calSel: '', trialRes: null,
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
  function playerStatus(values, changes = false) {
    return `<dl class="ka-status">${PLAYER_STATUS.map(([key, icon, label, note]) => {
      const value = values[key] ?? 0;
      const tone = changes && value !== 0 ? (value > 0 ? 'up' : 'down') : '';
      return `<div class="${tone}"><img src="assets/icons/${icon}.webp" width="32" height="32" alt="">
        <dt>${label}${changes ? '' : hint(key, label, note)}</dt>
        <dd class="ka-status-value">${changes ? signedNumber(value) : Math.round(value) + '/100'}</dd></div>`;
    }).join('')}</dl>`;
  }
  const signedNumber = value => (value > 0 ? '+' : '') + value.toLocaleString('tr-TR');
  function matchDetailsButton(label) {
    return `<button class="btn ghost" data-a="openMatchDetails" aria-haspopup="dialog" aria-controls="ka-match-details">${label}</button>`;
  }
  function matchDetails(title, body) {
    return `<dialog class="ka-report" id="ka-match-details" aria-labelledby="ka-report-title">
      <header class="ka-report-head"><h2 id="ka-report-title">${title}</h2>
        <form method="dialog"><button class="btn ghost small" autofocus>Kapat</button></form>
      </header>
      <div class="ka-report-body">${body}</div>
    </dialog>`;
  }
  function roleBadge(p) {
    return `<span class="ka-pill ${p.contract && p.contract.role >= 3 ? 'g' : ''}">${TP.CareerJourney?.captain() ? '© ' : ''}${p.contract ? C().ROLES[p.contract.role] : 'Serbest Oyuncu'}</span>`;
  }
  function empty(t) { return `<div class="ka-empty">${esc(t)}</div>`; }
  const stars = (n, max) => { n = Math.max(0, Math.min(max || 5, n | 0)); return `<span class="ka-stars" title="Prestij ${n}/${max || 5}">${'★'.repeat(n)}<i>${'★'.repeat((max || 5) - n)}</i></span>`; };

  let sceneTimer, currentScene;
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
    TP.Icons.paint(r);
    if (scene) {
      for (const child of r.firstElementChild.children) child.inert = !child.classList.contains('ka-scene');
    }
    drawAll(); startLoop(); fillArts();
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

  function fact(l, v) { return `<div class="ka-fact"><small>${esc(l)}</small><b>${esc(v)}</b></div>`; }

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
    openMatchDetails: (b) => {
      b.focus({ preventScroll: true });
      const dialog = document.getElementById(b.getAttribute('aria-controls'));
      dialog.showModal();
      dialog.querySelectorAll('canvas[data-k]').forEach(drawOne);
    },
    tab: (b) => {
      sfx();
      const nav = b.closest('.ka-hub-nav') ? '.ka-hub-nav' : '.ka-hub-sub';
      if (b.dataset.t === 'inbox') { ui.inboxArchive = false; ui.inboxSel = null; }
      go('hub', { tab: b.dataset.t });
      $root().querySelector(`${nav} [aria-current]`)?.focus({ preventScroll: true });
    },
  };
  function onClick(e) {
    const b = e.target.closest && e.target.closest('[data-a]');
    if (!b || b.disabled || (currentScene && b.dataset.a !== 'dismissScene')) return;
    const f = ACT[b.dataset.a]; if (!f) return;
    try { f(b, e); } catch (err) { console.error(err); toast('Hata: ' + err.message, 3000); }
  }
  function onChange(e) {
    const select = e.target;
    const key = select.dataset.a;
    if ((key !== 'tableSel' && key !== 'calSel') || currentScene) return;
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
    if (e.key === 'Escape' && e.target.closest('.ka-report[open]')) {
      e.stopPropagation();
      return;
    }
    const tab = e.target.closest('.ka-post-nav [role="tab"]');
    if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const tabs = [...tab.parentElement.children];
      const index = tabs.indexOf(tab);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1
        : (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      ACT.postSection(tabs[next]);
      return;
    }
    if (e.key === 'Enter' && e.target && e.target.id === 'crName') { e.preventDefault(); ACT.wizStart(); }
  }

  function enterCareer() {
    const S = C().state(); if (!S) { go('slots'); return; }
    ui.tab = 'home'; ui.modal = null; ui.post = null; ui.tableSel = null; ui.calSel = ''; ui.inboxSel = null; ui.inboxArchive = false; ui.offerSel = null; ui.lastTrain = null; takeSnap();
    if (S.ceremony) { ui.cer = S.ceremony; return go('ceremony'); }
    if (S.phase === 'retired') return go('retired');
    if (S.phase === 'trials') return go('trials');
    if (S.phase === 'signing') return go('signing');
    go('hub');
  }

  // ---------------------------------------------------------------- GERİ (Esc / ← Geri)
  function back() {
    if (currentScene) { ACT.dismissScene(); return true; }
    const dialog = $root().querySelector('.ka-report[open]');
    if (dialog) { dialog.close(); return true; }
    if (ui.modal) { closeModal(); return true; }
    switch (ui.view) {
      case 'slots': return false;
      case 'wizard': go('slots'); return true;
      case 'trials': case 'signing': case 'retired': case 'ceremony':
        ui.cer = null; C().save(); C().close(); go('slots'); return true;
      case 'prematch': go('hub'); return true;
      case 'post': {
        const articleBack = $root().querySelector('.ka-post-panel:not([hidden]) .ka-post-article:not([hidden]) [data-a="closeMsgPost"]');
        if (articleBack) ACT.closeMsgPost(articleBack);
        else ACT.postDone();
        return true;
      }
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

  TP.CareerUI = { _k: K, open, back, render, go, toast: (m, ms) => toast(m, ms), _ui: ui, _act: ACT,
    playSpec: (spec, cb) => playSpec(spec, cb), afterWeek: (r) => afterWeek(r), modal: (html) => modal(html), closeModal: () => closeModal(),
    ext: {
      tab(id, name, render, o) { if (!UIX.tabs.some(t => t.id === id)) UIX.tabs.push(Object.assign({ id, name, render }, o || {})); },
      slot(name, fn) { (UIX.slots[name] = UIX.slots[name] || []).push(fn); },
      action(name, fn) { ACT[name] = fn; },
      view(name, fn) { UIX.views[name] = fn; },
    },
    h: { esc, fact, bar, meter, badge, hero, avatar, topbar, empty, M, teamLine, cv, kitChar, meChar },
  };

  Object.assign(K, { C, APP, $root, esc, sfx, toast, ui, UIX, extSlot, injectEnd, kitChar, meChar, cv, fullClub,
    badge, avatar, hero, drawOne, drawAll, loop, startLoop, M, rCls, ovrBox, bar, meter, formChips, teamLine, topbar,
    details, PLAYER_STATUS, hint, playerStatus, signedNumber, matchDetailsButton, matchDetails, roleBadge, empty,
    stars, render, go, modal, closeModal, confirmBox, fact, playSpec, ACT, onClick, onChange, onKey, enterCareer,
    back, open });
})();
