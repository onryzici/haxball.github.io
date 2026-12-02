// TOPARLAK — KARİYER MODU · Lig › Takvim ve Puan Durumu sekmeleri.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { C, badge, empty, esc, fact, ovrBox, rCls, ui } = K;

  // ---------------- Takvim
  const COMP_CLS = { league: 'lg', cup: 'cup', euro: 'eu', nat: 'nat', tour: 'nat' };
  function tCal() {
    const Cr = C(), cal = Cr.calendar(), S = Cr.state();
    const monthOf = it => String(it.label).split(' · ')[0];
    const months = [...new Set(cal.map(monthOf))];
    const current = cal.findIndex(it => it.now);
    const selected = months.includes(ui.calSel) ? ui.calSel : '';
    const fixtures = selected ? cal.filter(it => monthOf(it) === selected)
      : current >= 0 ? cal.slice(current, current + 4) : cal.slice(-4);
    const monthSelect = `<label class="ka-select-label" for="ka-cal-select">Dönem</label>
      <select class="ka-select" id="ka-cal-select" data-a="calSel">
        <option value="">Sıradaki 4 hafta</option>${months.map(mon => `<option value="${esc(mon)}" ${mon === selected ? 'selected' : ''}>${esc(mon)}</option>`).join('')}
      </select>`;
    let month = '', html = '';
    const fixComp = (it) => it.played ? it.played.comp : it.fx ? it.fx.comp : '';
    for (const it of fixtures) {
      const [mon, wk] = String(it.label).split(' · ');
      if (mon !== month) { month = mon; html += `<div class="ka-cal-mon">${esc(mon)}</div>`; }
      if (it.h && it.a) {
        const H = Cr.club(it.h), A = Cr.club(it.a), pl = it.played;
        const mine = [S.club, 'TR'];
        const side = mine.includes(it.h) ? 0 : mine.includes(it.a) ? 1 : -1;
        let res = '', resCls = '';
        if (pl && side >= 0) { const f = side === 0 ? pl.gh : pl.ga, g = side === 0 ? pl.ga : pl.gh; resCls = f > g ? 'G' : f < g ? 'M' : 'B'; res = `<i class="fm ${resCls}">${resCls}</i>`; }
        const right = pl ? (pl.rating != null ? `<span class="ka-rate ${rCls(pl.rating)}">${pl.rating.toFixed(1)}</span>${pl.goals ? `<span role="img" aria-label="${pl.goals} gol">⚽${pl.goals}</span>` : ''}${pl.assists ? `<span role="img" aria-label="${pl.assists} asist">🅰️${pl.assists}</span>` : ''}${pl.motm ? '<span role="img" aria-label="Maçın oyuncusu">⭐</span>' : ''}` : `<span class="ka-muted">${esc(Cr.ROLE_TXT[pl.role] || '')}</span>`)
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
    return `<section class="ka-card"><div class="ka-profile-head"><h3>${Cr.START_YEAR + S.season - 1}-${String(Cr.START_YEAR + S.season).slice(2)} Fikstürü</h3>
      <div class="ka-select-row">${monthSelect}</div></div>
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
    const Cr = C(), ls = Cr.leagues();
    const extra = [];
    for (const cid of Cr.cups()) extra.push(['cup:' + cid, Cr.cupName(cid)]);
    if (Cr.euroInfo()) extra.push(['euro', Cr.cupName(Cr.euroInfo().id)]);
    if (Cr.tourInfo()) extra.push(['tour', Cr.tourInfo().name]);
    const sel = ui.tableSel = (ls.some(l => l.id === ui.tableSel) || extra.some(([id]) => id === ui.tableSel)) ? ui.tableSel : Cr.myLeague() || ls[0].id;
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
    return `<div class="ka-select-row ka-competition-picker"><label class="ka-select-label" for="ka-competition">Turnuva</label>
      <select class="ka-select" id="ka-competition" data-a="tableSel">
        <optgroup label="Ligler">${ls.map(l => `<option value="${esc(l.id)}" ${sel === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</optgroup>
        <optgroup label="Kupalar">${extra.map(([id, name]) => `<option value="${esc(id)}" ${sel === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}</optgroup>
      </select></div>${body}`;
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


  Object.assign(K, { COMP_CLS, tCal, tableHtml, zoneLegend, tTable, legendZones, groupTable, koHtml });
})();
