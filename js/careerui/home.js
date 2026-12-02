// TOPARLAK — KARİYER MODU · Bu Hafta › Özet sekmesi.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { C, FROMSRC, KIND_TAG, artImg, badge, details, empty, esc, extSlot, fact, newsKind } = K;
  // sonra yüklenen dosyalardaki fonksiyonlar: çağrı anında K üzerinden bulunur
  const tableHtml = (...a) => K.tableHtml(...a);
  const zoneLegend = (...a) => K.zoneLegend(...a);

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
  function newsCard(m) {
    const Cr = C(), y = Cr.START_YEAR + (m.season || 1) - 1;
    return `<button class="ka-ncard ${m.read ? '' : 'unread'}" data-a="openMsg" data-id="${m.id}">
      ${artImg(m, 'card')}<span class="ka-ncard-t"><em>${esc(KIND_TAG[newsKind(m)] || 'HABER')}</em><b>${esc(m.title)}</b><small>${esc(Cr.weekLabel(m.wk).split(' · ')[0].replace(/\d{4}/, '').trim())} ${y}-${String(y + 1).slice(2)} · ${esc(FROMSRC[m.type] || 'Mesaj')}</small></span></button>`;
  }
  function isFirstLeagueMatch(state, upcoming) {
    return state.season === 1 && (!upcoming.fx || upcoming.fx.comp === 'league') &&
      !state.played.some(match => match.comp === 'league' && match.rating != null);
  }

  function tHome(playerActions) {
    const Cr = C(), S = Cr.state(), p = Cr.player(), u = Cr.upcoming();
    let next = '';
    if (!u) next = empty('Takvim yok.');
    else {
      const plays = u.fx && (u.role === 'start' || u.role === 'sub');
      const first = isFirstLeagueMatch(S, u);
      const label = u.kind === 'end' ? 'Sezon Sonu Törenine Geç'
        : TP.CareerJourney?.deadline() ? 'Transfer Son Günü'
        : plays ? (first ? 'İlk Maça Hazırlan' : 'Maça Hazırlan')
        : u.fx ? 'Maç Sonucuna Geç' : 'Takvimde İlerle';
      const head = u.fx ? `<div class="ka-nx">${nextTeam(u.home)}
            <div class="ka-nx-mid"><small>${esc(u.compName)}</small><b class="ka-vs">VS</b><small>${esc(u.round)} · ${u.fmt}v${u.fmt}</small></div>
            ${nextTeam(u.away, true)}</div>
          <div class="ka-next-meta"><span class="ka-pill">${u.meSide === 0 ? 'İÇ SAHA' : 'DEPLASMAN'}</span><span class="ka-pill role-${u.role}">${esc(u.roleText)}</span>${u.derby ? '<span class="ka-pill red">DERBİ</span>' : ''}${u.allowDraw === false ? '<span class="ka-pill y">ELEME</span>' : ''}</div>`
        : `<div class="ka-next-none"><b>${esc(u.kindName)}</b><small>${u.role === 'none' ? 'Kulübün yok — Transfer & Sözleşme sekmesinden teklifleri değerlendir.' : 'Takvim, sıradaki maç haftasına otomatik ilerler.'}</small></div>`;
      const tint = u.fx ? ` style="--hc:${esc(u.home.c1)};--ac:${esc(u.away.c1)}"` : '';
      next = `<section class="ka-card ka-next ${u.fx ? 'fx' : ''}"${tint}><div class="ka-h">SIRADAKİ · ${esc(u.label)}</div>${head}
        ${u.role === 'inj' && p.injury ? `<div class="ka-alert">🩺 Sakatsın: ${esc(p.injury.name)} · ${p.injury.weeks} hafta</div>` : ''}
        ${u.role === 'out' ? '<div class="ka-alert">🪑 Teknik direktör seni bu maçın kadrosuna almadı. Antrenmanda ve maçlarda güven kazan.</div>' : ''}
        <div class="ka-row"><button class="btn primary big-go" data-a="nextMatch" data-autofocus>${label} →</button></div></section>`;
    }
    const alerts = [];
    const waiting = Cr.inbox().filter(m => m.choices && m.done == null).length;
    if (waiting) alerts.push(`<button class="ka-chip" data-a="tab" data-t="inbox">✉️ ${waiting} mesaj cevap bekliyor</button>`);
    if (Cr.offers().length) alerts.push(`<button class="ka-chip y" data-a="tab" data-t="transfer">✍️ ${Cr.offers().length} teklif masada</button>`);
    const news = Cr.inbox().slice(0, 2);
    const lid = Cr.myLeague();
    let mini = '';
    if (lid) {
      const t = Cr.table(lid); const mi = Math.max(0, t.findIndex(r => r.me));
      const from = Math.max(0, Math.min(t.length - 6, mi - 2));
      mini = `<section class="ka-card"><div class="ka-h">${esc(Cr.leagueName(lid))} <button class="ka-link" data-a="tab" data-t="table">Tümü →</button></div>${tableHtml(t.slice(from, from + 6), true)}${zoneLegend(t, true)}</section>`;
    }
    const ss = S.ss;
    const tiles = [['Maç', ss.apps], ['Gol', ss.goals], ['Asist', ss.assists], ['Ort. Not', ss.apps ? (ss.rsum / ss.apps).toFixed(2) : '—']];
    const upgrades = playerActions.map(({ target, label, amount }) => `<button class="ka-chip" ${target}>${label} · <b>${amount}</b></button>`).join('');
    return `<div class="ka-grid home">
      <div class="ka-col">${upgrades ? `<div class="ka-chips ka-development-actions" role="group" aria-label="Oyuncu gelişimi">${upgrades}</div>` : ''}${next}${alerts.length ? `<div class="ka-chips">${alerts.join('')}</div>` : ''}
        <section class="ka-card"><div class="ka-h">BU SEZON</div><div class="ka-facts lg">${tiles.map(([l, v]) => fact(l, v)).join('')}</div></section>
        <section class="ka-card"><div class="ka-h">SON HABERLER <button class="ka-link" data-a="tab" data-t="inbox">Gelen Kutusu →</button></div>
          ${news.length ? `<div class="ka-ncards">${news.map(newsCard).join('')}</div>` : empty('Haber yok')}</section>
      </div>
      <div class="ka-col">
        ${extSlot('homeGoals', { u })}
        ${extSlot('homeChallenge', { u })}
        ${mini}
        ${details('Kulüp ve oyuncu haberleri', extSlot('home', { u }))}
      </div>
    </div>`;
  }


  Object.assign(K, { tableRowOf, formFm, nextTeam, newsCard, isFirstLeagueMatch, tHome });
})();
