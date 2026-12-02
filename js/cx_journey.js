(function () {
  'use strict';
  const TP = (typeof window !== 'undefined' ? window : globalThis).TP;
  if (!TP?.Career) return;
  const C = TP.Career, I = C._int;
  const state = () => C.ext('journey');
  const roles = {
    creator: { name: 'Oyun Kurucu', attrs: ['pas', 'dri'], task: 'asist', measure: m => m.assists },
    runner: { name: 'Bitirici', attrs: ['sho', 'pac'], task: 'gol', measure: m => m.goals },
    anchor: { name: 'Savunma Lideri', attrs: ['phy', 'sta'], task: 'gol yemeden bitirilen maç', measure: m => Number(m.score[1 - m.side] === 0) },
  };

  function legend() {
    const s = I.S();
    const award = I.D().AWARDS?.ballon || 'Altın Top';
    return [
      { name: award, icon: '🏅', value: Number(s.awards.some(a => a.name === award)), target: 1 },
      { name: '100 Gol', icon: '⚽', value: s.cs.goals + s.nat.goals, target: 100 },
      { name: 'Avrupa Kupası', icon: '🏆', value: Number(s.trophies.some(t => t.kind === 'euro')), target: 1 },
    ];
  }

  function seasonGoals() {
    const s = I.S(), stats = s.ss, pos = s.p.pos;
    const veteran = s.season >= 9;
    const cleanSheets = () => s.played.filter(m => {
      if (m.rating == null || m.comp === 'nat' || m.comp === 'tour') return false;
      const side = m.side ?? (m.h === s.club ? 0 : m.a === s.club ? 1 : -1);
      return side === 0 ? m.ga === 0 : side === 1 && m.gh === 0;
    }).length;
    return [
      { name: 'Süre al', icon: '👟', value: stats.apps, target: veteran ? 14 : 8 },
      pos === 'DF'
        ? { name: 'Güvenli savunma', icon: '🛡️', value: cleanSheets(), target: veteran ? 5 : 3 }
        : { name: pos === 'FW' ? 'Gol at' : 'Asist yap', icon: pos === 'FW' ? '⚽' : '🎯', value: pos === 'FW' ? stats.goals : stats.assists, target: veteran ? 8 : 4 },
      { name: 'Maçın oyuncusu ol', icon: '⭐', value: stats.motm || 0, target: veteran ? 3 : 1 },
    ];
  }

  function role() {
    const current = state()?.role;
    if (!current) return null;
    const level = 1 + Number(current.progress >= 8) + Number(current.progress >= 20);
    return { ...roles[current.id], ...current, level };
  }

  function evolve(id) {
    const s = I.S();
    if (!s || s.phase !== 'season' || s.p.age < 24 || state().role || !Object.hasOwn(roles, id)) return false;
    state().role = { id, progress: 0 };
    C.save();
    return true;
  }

  function deadline() {
    const s = I.S();
    if (!s || s.phase !== 'season' || !C.windowOpen()) return null;
    if (s.season === 1 && s.week === 0 && s.club) return null;
    const key = s.season + ':' + s.week;
    const day = state().deadline;
    if (day?.key === key && day.hour >= 24) return null;
    return day?.key === key ? day : { key, hour: 18 };
  }

  function advanceDeadline() {
    const day = deadline();
    if (!day) return null;
    const s = I.S();
    const hour = day.hour + 1;
    state().deadline = { key: day.key, hour };
    if (hour === 24) I.closeTransferDay();
    else if (hour % 2 === 1 && !s.contract?.fresh) {
      if (hour === 19) returnOffer(s, state());
      const kind = s.club ? 'transfer' : 'free';
      if (s.offers.filter(o => o.kind === kind).length < 4) I.genOffers(2, kind);
    }
    C.save();
    return hour;
  }

  function advanceToOffer() {
    while (!C.offers().length && deadline()) advanceDeadline();
  }

  const playable = u => u?.fx && (u.role === 'start' || u.role === 'sub');
  function challenge(u = C.upcoming()) {
    if (!playable(u)) return null;
    const st = state();
    if (st.comeback) return { name: 'Sahalara dönüş', icon: '💪', targets: [6.2, 7, 8], read: m => m.rating };
    if (u.derby) return { name: 'Derbide gol at', icon: '🔥', targets: [1, 2, 3], read: m => m.goals };
    if (st.captain && st.captain === I.S().club) return { name: 'Kaptan olarak takımına puan kazandır', icon: '©', targets: [1, 2, 3], read: m => Number(m.outcome >= 0) + Number(m.outcome > 0) + Number(m.outcome > 0 && m.rating >= 7.5) };
    switch (I.S().p.pos) {
      case 'FW': return { name: 'Gol katkısı yap', icon: '⚽', targets: [1, 2, 3], read: m => m.goals + m.assists };
      case 'MF': return { name: 'Asist yap', icon: '🎯', targets: [1, 2, 3], read: m => m.assists };
      default: return { name: 'Maç notunu yükselt', icon: '🛡️', targets: [6.5, 7.2, 8], read: m => m.rating };
    }
  }

  function addScene(st, key, icon, headline) {
    if (st.seen[key]) return;
    st.seen[key] = true;
    st.scenes.push({ icon, headline });
  }

  function dismissScene() {
    state().scenes.shift();
    C.save();
  }

  function careerEvent(s, st) {
    if (s.p.age < 23 || !s.club || !s.contract) return;
    if (!st.captain && s.contract.role >= 3 && s.p.trust >= 72 && s.ss.starts >= 6) {
      st.captain = s.club;
      s.p.morale = I.clamp(s.p.morale + 8, 0, 100);
      I.msg('club', 'Kaptanlık pazubandı senin', 'Takım bu sezon sana emanet. Maçlarda kaptanlık meydan okumaları açıldı.', { icon: '©' });
    }
    if (s.week === 1 && !st.rivalSeasons[s.club] && s.contract.role >= 2) {
      st.rivalSeasons[s.club] = s.season;
      const competition = { FW: 'bir yıldız forvet', MF: 'bir yıldız orta saha', DF: 'bir yıldız savunmacı' }[s.p.pos];
      s.p.trust = I.clamp(s.p.trust - 7, 0, 100);
      I.msg('club', 'Mevkine yıldız transferi', `${C.clubName(s.club)} ${competition} transfer etti. Forma rekabetine nasıl karşılık vereceksin?`, {
        icon: '⚔️',
        choices: [
          { t: 'Antrenmanda rekabete gir', fx: { trust: 9, fitness: -5 } },
          { t: 'Takım arkadaşımı destekle', fx: { morale: 7, fame: 3 } },
        ],
      });
    }
  }

  function returnOffer(s, st) {
    if (s.p.age >= 23 && s.club && s.prevClub && s.prevClub !== s.club && !st.returns[s.prevClub] && !s.offers.some(o => o.club === s.prevClub)) {
      const [offer] = I.genOffers(1, 'transfer', [s.prevClub]);
      if (offer) {
        st.returns[s.prevClub] = true;
        offer.note = 'Eski kulübün seni geri istiyor.';
        I.msg('offer', 'Eski kulübünden dönüş teklifi', `${C.clubName(s.prevClub)} ile yeniden sözleşme imzalayabilirsin.`, { icon: '↩️' });
      }
    }
  }

  C.use({
    id: 'journey',
    init(s, st) {
      st.seen ||= {};
      st.scenes ||= [];
      st.rivalSeasons ||= {};
      st.returns ||= {};
      st.seasonRewards ||= {};
    },
    playerAttributes(attr) {
      const r = role();
      if (r) for (const k of r.attrs) attr[k] = Math.min(99, attr[k] + r.level * 2);
    },
    signed(offer, previous, st) {
      if (offer.kind === 'renew') return;
      if (previous !== offer.club) st.captain = null;
      addScene(st, 'sign:' + offer.id, '✍️', `${C.clubName(offer.club)} ile imzaladın!`);
    },
    match(m, info, st) {
      if (m.professional && m.goals) {
        const s = I.S();
        if (!s.p.proGoals) addScene(st, 'pro-goal', '⚽', 'İlk profesyonel golün!');
        s.p.proGoals = (s.p.proGoals || 0) + m.goals;
      }
      if (m.nationalDebut) addScene(st, 'national', '🇹🇷', 'İlk milli maçın!');
      const r = role();
      if (r) st.role.progress += Math.max(0, r.measure(m));
      const goal = challenge();
      if (!goal) return;
      const value = goal.read(m);
      const stars = goal.targets.filter(target => value >= target).length;
      const xp = stars * 20;
      if (xp) I.gainXP(xp);
      m.challenge = { name: goal.name, value, stars, xp };
      if (st.comeback) st.comeback = false;
    },
    week(rep, st) {
      const s = I.S();
      if (rep.recovered && rep.recovered.total >= 3) {
        st.comeback = true;
        addScene(st, 'return:' + s.season + ':' + s.week, '💪', 'Sahalara geri döndün!');
      }
      const reached = seasonGoals().filter(g => g.value >= g.target);
      for (const goal of reached) {
        const key = s.season + ':' + goal.name;
        if (st.seasonRewards[key]) continue;
        st.seasonRewards[key] = true;
        I.gainXP(80);
        rep.seasonGoalXP = (rep.seasonGoalXP || 0) + 80;
        rep.news.push('Sezon hedefi tamamlandı · ' + goal.name + ' · +80 XP');
      }
      careerEvent(s, st);
    },
  });

  TP.CareerJourney = { legend, seasonGoals, role, evolve, deadline, advanceDeadline, advanceToOffer, challenge, dismissScene,
    scene: () => state()?.scenes[0], captain: () => state()?.captain === I.S()?.club && !!I.S()?.club };

  if (!TP.CareerUI) return;
  const UI = TP.CareerUI, X = UI.ext, h = UI.h;
  const { esc } = h;
  const progress = g => Math.min(g.value, g.target);
  const GOAL_BAR = ['g', 'o', 'b'];
  let goalIdx = 0;
  function goalCard(g, binary = false, kind = 'Sezon hedefi') {
    const done = g.value >= g.target, cls = GOAL_BAR[goalIdx++ % 3];
    return `<div class="ka-goal ${done ? 'done' : ''}"><small class="k">${esc(kind)}</small><b><span aria-hidden="true">${g.icon}</span> ${esc(g.name)}</b>
      <span class="v">${done ? 'Tamamlandı' : binary ? 'Kazanılmadı' : progress(g) + ' / ' + g.target}</span>
      ${binary ? '' : h.bar(progress(g), g.target, cls, g.name)}</div>`;
  }

  X.slot('homeChallenge', () => {
    const g = challenge();
    return g ? `<section class="ka-card"><div class="ka-h">HAFTANIN MEYDAN OKUMASI</div>
      <b>${g.icon} ${esc(g.name)}</b><div class="ka-chips">${g.targets.map((t, i) => `<span class="ka-chip" aria-label="${i + 1} yıldız">${'★'.repeat(i + 1)} · ${t.toLocaleString('tr-TR')}</span>`).join('')}</div></section>` : '';
  });
  X.slot('homeGoals', () => { goalIdx = 0; return `<section class="ka-card ka-hm-goals"><div class="ka-h">Hedefler <button class="ka-link" data-a="tab" data-t="legendPath">Efsane Yolu</button></div><div class="ka-goals">${seasonGoals().map(g => goalCard(g)).join('')}</div></section>`; });
  X.slot('postReward', ({ m }) => m.challenge ? `<p class="ka-challenge-result">${esc(m.challenge.name)} · <b aria-label="${m.challenge.stars} yıldız">${'★'.repeat(m.challenge.stars)}${'☆'.repeat(3 - m.challenge.stars)}</b>${m.challenge.xp ? ' · +' + m.challenge.xp + ' XP' : ''}</p>` : '');
  X.slot('player', () => {
    if (C.player().age < 24) return '';
    const r = role();
    return `<section class="ka-card"><div class="ka-h">ROL EVRİMİ</div>${r
      ? `<b>${esc(r.name)} · Sv ${r.level}</b><p class="ka-muted">${r.progress} ${r.task} · maçta ${r.attrs.map(k => C.ATTR_NAMES[k]).join(' ve ')} +${r.level * 2}</p>
        ${r.level < 3 ? h.bar(r.progress, r.level === 1 ? 8 : 20, 'y', 'Rol ilerlemesi') : ''}`
      : `<div class="ka-goals">${Object.entries(roles).map(([id, r]) => `<div class="ka-goal">
          <b>${esc(r.name)}</b><small>${r.attrs.map(k => C.ATTR_NAMES[k]).join(' ve ')} · ${r.task} ile gelişir</small>
          <button class="btn ghost small" data-a="chooseEvolution" data-id="${id}">Rolü Seç</button></div>`).join('')}</div>`}</section>`;
  });
  X.action('chooseEvolution', b => {
    const id = b.dataset.id, r = roles[id];
    if (!r) return;
    UI.modal(`<h3>${esc(r.name)}</h3><p>Kariyerinin geri kalanında bu rolle gelişeceksin.</p><div class="ka-row end"><button class="btn ghost" data-a="closeModal">Vazgeç</button><button class="btn primary" data-a="evolve" data-id="${id}">Rolü Onayla</button></div>`);
  });
  X.action('evolve', b => { if (evolve(b.dataset.id)) UI.closeModal(); });

  X.tab('legendPath', 'Efsane Yolu', () => `<section class="ka-card"><div class="ka-h">EFSANE YOLU</div>
    <ol class="ka-legend-path">${legend().map(g => `<li class="${g.value >= g.target ? 'done' : ''}">${goalCard(g, g.target === 1, 'Efsane yolu')}</li>`).join('')}</ol></section>`);
  X.view('transferDeadline', () => {
    const day = deadline();
    const hour = day?.hour ?? 24;
    const offers = C.offers();
    const rows = offers.map(o => `<div class="ka-deadline-offer"><div><b>${esc(C.clubName(o.club))}</b>
      <small>${C.ROLES[o.role]} · ${C.money(o.wage)}/hf · ${o.years} yıl${o.fee ? ' · ' + C.money(o.fee) + ' bonservis' : ''}</small>
      ${o.note ? `<small>${esc(o.note)}</small>` : ''}</div>
      <div class="ka-row"><button class="btn primary small" data-a="offerAccept" data-id="${o.id}">İmzala</button>
      <button class="btn ghost small" data-a="offerReject" data-id="${o.id}">Reddet</button></div></div>`).join('');
    return h.topbar('Transfer Son Günü') + `<main class="ka-main"><section class="ka-card ka-dark ka-stage ka-deadline">
      <div class="ka-h">TRANSFER SON GÜNÜ <span class="ka-pill y">${hour === 24 ? 'Pencere kapandı' : (24 - hour) + ' saat kaldı'}</span></div>
      <div class="ka-deadline-clock">${hour}:00</div>
      ${rows || h.empty('Bekleyen teklif yok.')}
      <div class="ka-row">${day
        ? offers.length ? '<button class="btn primary" data-a="advanceDeadline" data-autofocus>Bir Saat İlerle →</button>'
          : '<button class="btn primary" data-a="advanceToOffer" data-autofocus>Sonraki Teklife veya Gün Sonuna İlerle →</button>'
        : '<button class="btn primary" data-a="nextMatch" data-autofocus>Sıradaki Maç →</button>'}
      ${offers.length ? '<button class="btn ghost" data-a="tab" data-t="transfer">Teklifleri İncele</button>' : ''}</div></section></main>`;
  });
  X.action('advanceDeadline', () => { advanceDeadline(); UI.render(); });
  X.action('advanceToOffer', () => { advanceToOffer(); UI.render(); });
  X.action('deadline', () => UI.go('transferDeadline'));
  X.action('dismissScene', () => { dismissScene(); UI.render(); });
})();
