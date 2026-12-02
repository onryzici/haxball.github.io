// TOPARLAK — KARİYER MODU · Kariyer › Yolculuk, Transfer & Sözleşme, Yaşam Tarzı ve Ayarlar sekmeleri.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { ACT, C, M, badge, closeModal, confirmBox, empty, esc, extSlot, fact, go, ovrBox, rCls, render, sfx, stars,
    toast, ui } = K;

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
  const fmtK = (n) => n.toLocaleString('tr-TR');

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
    return `${day ? '<div class="ka-row"><button class="btn primary" data-a="deadline">Transfer Son Günü →</button></div>' : ''}<div class="ka-grid two wide-l"><div class="ka-col">${contract}<section class="ka-card"><div class="ka-h">TEKLİFLER · ${offs.length} ${day ? '<span class="ka-pill g">Transfer dönemi açık</span>' : ''}</div>${list}</section></div><div class="ka-col">${detail}</div></div>`;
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
        <span class="ic">${pk.icon || '•'}</span><b>${esc(pk.name)}</b><em>${esc(fxTxt(pk.fx))}</em>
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


  Object.assign(ACT, {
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
    retireNow: () => confirmBox('Futbolu bırak?', 'Kariyerin sona erecek ve özet ekranına geçeceksin. Bu geri alınamaz.', 'retireYes', 'Bırak'),
    retireAsk: () => confirmBox('Futbolu bırak?', 'Kariyerin sona erecek ve özet ekranına geçeceksin. Bu geri alınamaz.', 'retireYes', 'Bırak'),
    retireYes: () => { C().continueAfterCeremony(); C().retire(); ui.cer = null; go('retired'); },
    buyPerk: (b) => { const r = C().buyPerk(b.dataset.id); toast(r.msg); sfx(r.ok); render(); },
    sellPerk: (b) => confirmBox('İptal et?', 'Satın alma bedeli geri ödenmez; haftalık gider durur.', 'sellPerkYes', 'İptal Et', `data-id="${b.dataset.id}"`),
    sellPerkYes: (b) => { C().sellPerk(b.dataset.id); closeModal(); },
    optTime: (b) => { C().setOption('matchTime', +b.dataset.v); sfx(); render(); },
  });

  Object.assign(K, { offerCard, fmtK, tTransfer, roleHint, tLife, tCareer, tSettings, timeline });
})();
