// Pazarlık masası: oyuncu ne istediğini seçer, sonra ibreyi anlaşma bölgesinde durdurmaya çalışır.
// Bölge genişliği, deneme hakkı ve ibre hızı TP.Career.dealTerms'ten gelir (kulübün ilgisi + isteğin büyüklüğü).
(function () {
  'use strict';
  const TP = (typeof window !== 'undefined' ? window : globalThis).TP;
  if (!TP?.Career || !TP.CareerUI) return;
  const C = TP.Career, UI = TP.CareerUI, X = UI.ext, h = UI.h, { esc } = h;
  const icon = id => TP.Icons?.markup(id) || '';
  const WHAT = { wage: ['banknote', 'Maaş'], role: ['jersey', 'Rol'], years: ['calendar', 'Süre'] };
  const LINES = ['"Bu rakam bizi zorlar."', '"Başka adaylarımız da var, biliyorsun."', '"Yönetime bunu nasıl anlatacağım?"', '"Biraz daha düşünelim."'];
  let deal = null, raf = 0, lastT = 0, lockUntil = 0;

  const offerOf = id => C.offers().find(o => o.id === id);
  const risk = g => g < 0.4 ? ['low', 'Düşük risk'] : g < 0.7 ? ['mid', 'Orta risk'] : ['high', 'Yüksek risk'];
  const termText = (what, t) => what === 'wage' ? h.M(t.wage) + '/hf' : what === 'role' ? C.ROLES[t.role] : t.years + ' yıl';

  function levels(o, what) {
    if (what === 'wage') return [1, 2, 3];
    if (what === 'role') return [o.role + 1, o.role + 2].filter(l => l <= 4);
    return [1, 2, 3, 4, 5].filter(y => y !== o.years);
  }
  function optLabel(what, l) { return what === 'wage' ? ['', '+%10', '+%20', '+%35'][l] : what === 'role' ? C.ROLES[l] : l + ' yıl'; }

  function interestBox(o) {
    const it = C.offerInterest(o);
    return `<div class="ka-deal-int"><span class="ka-dl-pips l${it.lv}"><i></i><i></i><i></i></span>
      <b>Kulübün ilgisi: ${it.label}</b>
      <small>Kulübün seni ne kadar istediğini gösterir. İlgi yükseldikçe anlaşma bölgesi genişler ve deneme hakkın artar. Bu kulüpte ${it.lv} deneme hakkın var.</small></div>`;
  }
  function head(o) {
    const k = C.club(o.club);
    return `<header class="ka-deal-h" style="--cc:${esc(k.c1)};--cc2:${esc(k.c2)}">${h.badge(k, 'lg')}
      <div><small>Pazarlık masası</small><b>${esc(k.name)}</b></div></header>`;
  }
  function meter(z0, w, live) {
    return `<div class="ka-deal-meter ${live ? 'live' : ''}${deal?.flash ? ' ' + deal.flash : ''}">
      <span class="ka-deal-zone" style="left:${(z0 * 100).toFixed(2)}%;width:${(w * 100).toFixed(2)}%"></span>
      ${live ? `<i class="ka-deal-needle" style="left:${(deal.pos * 100).toFixed(2)}%"></i>` : ''}</div>`;
  }

  function pickView(o) {
    const opts = levels(o, deal.what);
    if (!opts.includes(deal.level)) deal.level = opts[0] ?? null;
    const t = deal.level != null ? C.dealTerms(o.id, deal.what, deal.level) : null;
    const tabs = Object.entries(WHAT).map(([w, [ic, name]]) =>
      `<button class="ka-deal-tab ${w === deal.what ? 'on' : ''}" data-a="dealWhat" data-w="${w}">${icon(ic)}${name}</button>`).join('');
    const chips = opts.length ? opts.map(l => {
      const tl = C.dealTerms(o.id, deal.what, l), [rc, rl] = risk(tl.greed);
      return `<button class="ka-deal-opt ${l === deal.level ? 'on' : ''}" data-a="dealLevel" data-l="${l}">
        <b>${optLabel(deal.what, l)}</b>${deal.what === 'years' ? '' : `<span>${h.M(tl.wage)}/hf</span>`}<em class="${rc}">${rl}</em></button>`;
    }).join('') : '<p class="ka-muted">Bu teklifte rol zaten en üst seviyede.</p>';
    return `<div class="ka-deal">${head(o)}${interestBox(o)}
      <div class="ka-deal-lbl">Ne istiyorsun?</div><div class="ka-deal-tabs">${tabs}</div>
      <div class="ka-deal-opts">${chips}</div>
      ${t ? `<div class="ka-deal-prev">
        <div class="ka-deal-chg"><span>Teklif: <b>${termText(deal.what, o)}</b></span>→<span>İsteğin: <b>${termText(deal.what, t)}</b></span></div>
        ${meter((1 - t.zone) / 2, t.zone, false)}
        <small>Yeşil bölge anlaşma bölgesi. İbreyi orada durdurursan kulüp kabul eder.${t.walk ? ` Hepsini kaçırırsan kulübün masadan kalkma ihtimali %${Math.round(t.walk * 100)}.` : ''}</small>
      </div>` : ''}
      <div class="ka-deal-foot"><button class="btn ghost" data-a="closeModal">Vazgeç</button>
        <button class="btn primary" data-a="dealStart" ${t ? '' : 'disabled'} data-focus>Masaya Otur →</button></div></div>`;
  }

  function playView(o) {
    const t = deal.terms;
    const tries = Array.from({ length: t.tries }, (_, i) => `<span class="${i < t.tries - deal.left ? 'used' : ''}">${icon('handshake')}</span>`).join('');
    return `<div class="ka-deal">${head(o)}
      <div class="ka-deal-chg"><span>İsteğin</span><b>${WHAT[deal.what][1]}: ${termText(deal.what, t)}</b></div>
      <p class="ka-deal-line">${esc(deal.line)}</p>
      ${meter(deal.z0, t.zone, true)}
      <div class="ka-deal-tries"><small>Deneme hakkı</small>${tries}</div>
      <div class="ka-deal-foot"><button class="btn primary big-go" data-a="dealHit" data-focus>Şimdi! <kbd>Boşluk</kbd></button></div></div>`;
  }

  function resultView() {
    const r = deal.result, b = deal.before, a = r.offer;
    const rows = a && r.ok ? ['wage', 'role', 'years'].filter(w => termText(w, b) !== termText(w, a))
      .map(w => `<div class="ka-deal-row">${icon(WHAT[w][0])}<span>${WHAT[w][1]}</span><s>${termText(w, b)}</s><b>${termText(w, a)}</b></div>`).join('') : '';
    return `<div class="ka-deal ka-deal-res ${r.ok ? 'ok' : 'no'}">
      <div class="ka-deal-big">${icon(r.ok ? 'handshake' : r.withdrawn ? 'door' : 'cross')}</div>
      <b>${r.ok ? 'Anlaşma sağlandı' : r.withdrawn ? 'Kulüp masadan kalktı' : 'Kulüp geri adım atmadı'}</b>
      <p>${esc(r.msg)}</p>${rows}
      <div class="ka-deal-foot"><button class="btn primary" data-a="closeModal" data-focus>Tamam</button></div></div>`;
  }

  function show() {
    const o = offerOf(deal.id);
    if (deal.phase !== 'result' && !o) { deal = null; UI.closeModal(); return; }
    // modal içeriği render sırasında üretilir: armalar (canvas) ancak o turda çizilir
    UI.modal(() => deal.phase === 'pick' ? pickView(o) : deal.phase === 'play' ? playView(o) : resultView());
    document.querySelector('#careerScreen .ka-deal [data-focus]')?.focus({ preventScroll: true });
  }

  function tick(now) {
    const needle = document.querySelector('#careerScreen .ka-deal-needle');
    if (!deal || deal.phase !== 'play' || !needle) { raf = 0; return; }
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
    deal.pos += deal.dir * deal.speed * dt;
    if (deal.pos >= 1) { deal.pos = 2 - deal.pos; deal.dir = -1; }
    if (deal.pos <= 0) { deal.pos = -deal.pos; deal.dir = 1; }
    needle.style.left = (deal.pos * 100).toFixed(2) + '%';
    raf = requestAnimationFrame(tick);
  }
  function startLoop() { if (!raf) { lastT = 0; raf = requestAnimationFrame(tick); } }

  function finish(won) {
    deal.result = C.closeDeal(deal.id, won);
    deal.phase = 'result';
    show();
  }
  function hit() {
    if (!deal || deal.phase !== 'play' || performance.now() < lockUntil) return;
    lockUntil = performance.now() + 250;
    const t = deal.terms;
    if (deal.pos >= deal.z0 && deal.pos <= deal.z0 + t.zone) { finish(true); return; }
    deal.left--;
    if (!deal.left) { finish(false); return; }
    deal.speed *= 1.25;
    deal.z0 = Math.random() * (1 - t.zone);
    deal.line = deal.left === 1 ? 'Sportif direktör: "Son sözün bu mu?"' : 'Sportif direktör: ' + LINES[Math.floor(Math.random() * LINES.length)];
    deal.flash = 'miss';
    show(); startLoop();
  }

  X.action('offerNeg', b => {
    const o = offerOf(+b.dataset.id); if (!o) return;
    if (o.negotiated) { UI.toast('Bu teklif için pazarlık hakkını kullandın.'); return; }
    deal = { id: o.id, what: b.dataset.w || 'wage', level: null, phase: 'pick' };
    if (deal.what === 'wage') deal.level = 2;
    show();
  });
  X.action('dealWhat', b => { deal.what = b.dataset.w; deal.level = deal.what === 'wage' ? 2 : null; show(); });
  X.action('dealLevel', b => { deal.level = +b.dataset.l; show(); });
  X.action('dealStart', () => {
    const o = offerOf(deal.id);
    const t = o && C.openDeal(deal.id, deal.what, deal.level); if (!t) return;
    Object.assign(deal, { phase: 'play', terms: t, before: { wage: o.wage, role: o.role, years: o.years }, left: t.tries,
      pos: 0, dir: 1, speed: t.speed, z0: 0.15 + Math.random() * (0.85 - t.zone), flash: '',
      line: 'Sportif direktör: "Dinliyorum. Teklifini yap."' });
    show(); startLoop();
  });
  X.action('dealHit', hit);
  if (typeof document !== 'undefined') document.addEventListener('keydown', e => {
    if (!deal || deal.phase !== 'play' || (e.key !== ' ' && e.key !== 'Enter') || !document.querySelector('#careerScreen .ka-deal-needle')) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) hit();
  }, true);
})();
