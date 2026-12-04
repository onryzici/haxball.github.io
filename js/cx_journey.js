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

  // başarımlar (cx_traits) hangi statü basamağının durağı olarak gösterilir
  const LEGEND_STOPS = [
    [],
    ['debut', 'gol1', 'milli1', 'hattrick', 'motm10'],
    ['kupa1', 'yurtdisi', 'mac100', 'caps25'],
    ['gol50', 'asist50', 'genc', 'golkrali'],
    ['lig1', 'gol100', 'ovr85', 'turnuva', 'caps50'],
    ['avrupa', 'altintop', 'gol250', 'caps100'],
  ];
  function perkExtra(lv) {
    return lv === C.LEGEND_TIERS.length - 1 ? 'yurt dışı kulüpler de teklif yapar' : lv >= 3 ? 'eski kulübün seni hoca olarak geri çağırır' : '';
  }
  function tierPerk(t, lv) {
    return `Hocalıkta başlangıç itibarı: ${t.coachRep}+${perkExtra(lv) ? ' · ' + perkExtra(lv) : ''}`;
  }
  function legendPath() {
    const info = C.legendInfo();
    const T = TP.CareerTraits, st = T?.state();
    const ach = T ? Object.fromEntries(T.ACH.map(a => [a.id, a])) : {};
    const tiers = C.LEGEND_TIERS.map((t, lv) => ({
      ...t, lv, extra: perkExtra(lv),
      state: lv < info.lv ? 'done' : lv === info.lv ? 'now' : 'lock',
      stops: LEGEND_STOPS[lv].filter(id => ach[id]).map(id => {
        const [value, target] = T.achProg(ach[id]);
        const leg = ach[id].leg && T.LEGENDS[ach[id].leg] ? { key: ach[id].leg, name: T.LEGENDS[ach[id].leg].n } : null;
        return { id, icon: ach[id].ic, name: ach[id].n, desc: ach[id].d, value, target, done: !!st.ach[id], pts: ach[id].pts || 0, leg };
      }),
    }));
    const need = info.next ? Math.floor(info.next.min - info.score) + 1 : 0;
    return { ...info, tiers, need };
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
      const before = new Set(s.offers.map(o => o.id));
      if (hour === 19) returnOffer(s, state());
      const kind = s.club ? 'transfer' : 'free';
      if (s.offers.filter(o => o.kind === kind).length < 4) I.genOffers(2, kind);
      for (const o of s.offers) if (!before.has(o.id)) o.dh = hour;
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

  // kaptanlığın tek sahibi burası: cx_style'ın kıdem koşulu da makeCaptain'i çağırır, mesaj bir kez gelir
  function makeCaptain(s, st, quiet) {
    if (!s.club || st.captain === s.club) return false;
    st.captain = s.club;
    if (quiet) return true;
    s.p.morale = I.clamp(s.p.morale + 8, 0, 100);
    I.msg('club', 'Kaptanlık pazubandı senin!', `${C.clubName(s.club)} teknik heyeti ve oyuncular seni takım kaptanı seçti. Maçlarda kaptanlık meydan okumaları açıldı; pazubendini Sevinç & Stil sekmesinden takabilirsin.`, { icon: '©️' });
    return true;
  }
  function careerEvent(s, st) {
    if (s.p.age < 23 || !s.club || !s.contract) return;
    if (!st.captain && s.contract.role >= 3 && s.p.trust >= 72 && s.ss.starts >= 6) makeCaptain(s, st);
    if (s.week === 1 && !st.rivalSeasons[s.club] && s.contract.role >= 2) {
      st.rivalSeasons[s.club] = s.season;
      const competition = { FW: 'bir yıldız forvet', MF: 'bir yıldız orta saha', DF: 'bir yıldız savunmacı' }[s.p.pos];
      s.p.trust = I.clamp(s.p.trust - 7, 0, 100);
      I.msg('club', 'Mevkine yıldız transferi', `${C.clubName(s.club)} ${competition} transfer etti. Forma rekabetine nasıl karşılık vereceksin?`, {
        icon: '⚔️',
        choices: [
          { t: 'Antrenmanda rekabete gir', fx: { trust: 9, fitness: -5 } },
          { t: 'Takım arkadaşımı destekle', fx: { morale: 6, fame: 3, trust: -2 } },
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
      st.tier ??= C.legendInfo().lv;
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
      const info = C.legendInfo();
      if (info.lv > st.tier) {
        addScene(st, 'tier:' + info.tier, '🌟', 'Yeni statü: ' + info.tier);
        I.msg('award', 'Yeni statü: ' + info.tier, `Kariyerin seni bir basamak yukarı taşıdı. ${tierPerk(C.LEGEND_TIERS[info.lv], info.lv)}.`, { icon: '🌟' });
      }
      st.tier = Math.max(st.tier, info.lv);
    },
  });

  TP.CareerJourney = { legendPath, seasonGoals, role, evolve, deadline, advanceDeadline, advanceToOffer, challenge, dismissScene,
    scene: () => state()?.scenes[0], captain: () => state()?.captain === I.S()?.club && !!I.S()?.club,
    makeCaptain: (quiet) => { const s = I.S(), st = state(); return !!(s && st && makeCaptain(s, st, quiet)); } };

  if (!TP.CareerUI) return;
  const UI = TP.CareerUI, X = UI.ext, h = UI.h;
  const { esc } = h;
  const progress = g => Math.min(g.value, g.target);
  const GOAL_BAR = ['g', 'o', 'b'];
  let goalIdx = 0;
  function goalCard(g) {
    const done = g.value >= g.target, cls = GOAL_BAR[goalIdx++ % 3];
    return `<div class="ka-goal ${done ? 'done' : ''}"><small class="k">Sezon hedefi</small><b><span aria-hidden="true">${g.icon}</span> ${esc(g.name)}</b>
      <span class="v">${done ? 'Tamamlandı' : progress(g) + ' / ' + g.target}</span>
      ${h.bar(progress(g), g.target, cls, g.name)}</div>`;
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

  const num = (n, d = 1) => n.toLocaleString('tr-TR', { maximumFractionDigits: d });
  const tierImg = lv => `<img class="ka-lp-badge" src="assets/legend/tier-${lv + 1}.webp" alt="" draggable="false">`;
  // yol duraklarının sahnedeki yeri (% olarak); sahne dar ekranda yatay kayar
  const ROUTE = [[7, 80], [21, 66], [35, 74], [49, 54], [62, 46], [74, 26]];
  // puan kalemlerinin oyuncuya anlatımı: [ikon, renk, başlık, açıklama(n)]
  const PART_INFO = {
    peak: ['rise', 'b', 'Kariyer zirven', n => `Ulaştığın en yüksek genel güç (${n}). Her güç puanı 1 puan.`],
    trophies: ['trophy', 'y', 'Kupalar', n => `${n} kupa (yükselmeler dahil). Her kupa 3 puan.`],
    awards: ['medal', 'p', 'Bireysel ödüller', n => `${n} ödül: gol krallığı, sezonun oyuncusu… Her ödül 5 puan.`],
    goals: ['ball', 'g', 'Kulüp golleri', n => `${n} gol. Her 20 gol 1 puan.`],
    caps: ['flag-tr', 'r', 'Milli maçlar', n => `${n} maç. Her 5 maç 1 puan.`],
    legacy: ['house', 'g', 'Miras', n => `Yaşam Tarzı'ndaki kalıcı izlerin (akademi). ${n} puan.`],
  };
  let lpSel = null, bg = { key: '', url: '' };
  // arka planın stadyum ışıkları kulüp renklerine boyanır (TP.Art: macenta → c1, camgöbeği → c2)
  function legendBg() {
    const club = C.state().club && C.club(C.state().club);
    if (!club || !TP.Art?.url) return '';
    const key = club.c1 + '|' + club.c2;
    if (bg.key !== key) {
      bg = { key, url: '' };
      TP.Art.url('legend-bg', club.c1, club.c2).then(url => {
        if (bg.key !== key || !url) return;
        bg.url = url;
        if (UI._ui.tab === 'legendPath') UI.render();
      });
    }
    return bg.url ? ` style="--lp-bg:url('${bg.url}')"` : '';
  }

  function legendRoute(L) {
    const seg = (i, cls, frac) => {
      const [x1, y1] = ROUTE[i], [x2, y2] = ROUTE[i + 1], dx = (x2 - x1) / 2;
      return `<path class="${cls}" d="M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}" pathLength="1"${frac != null ? ` stroke-dasharray="${frac.toFixed(3)} 1"` : ''}/>`;
    };
    const next = L.next, frac = next ? Math.max(0, Math.min(1, (L.score - (L.lv ? L.tiers[L.lv].min : 0)) / (next.min - (L.lv ? L.tiers[L.lv].min : 0)))) : 0;
    const paths = ROUTE.slice(0, -1).map((_, i) => seg(i, 'rest') + (i < L.lv ? seg(i, 'done') : i === L.lv && frac > 0 ? seg(i, 'done', frac) : '')).join('');
    const nodes = L.tiers.map((t, i) => `<button class="ka-lp-node ${t.state}${i === lpSel ? ' sel' : ''}" style="left:${ROUTE[i][0]}%;top:${ROUTE[i][1]}%" data-a="lpSel" data-lv="${i}" aria-label="${esc(t.name)}">
        ${t.state === 'now' ? `<span class="ka-lp-me">${h.avatar(h.meChar(), 'ka-lp-av')}</span>` : ''}
        ${tierImg(i)}<b>${esc(t.name)}</b><small>${t.lv ? t.min + '+' : 'Başlangıç'}</small></button>`).join('');
    return `<section class="ka-lp-hero"${legendBg()}><div class="ka-lp-head"><small>Efsane Yolu</small><h2>${esc(L.tier)}</h2>
        <p><b>${num(L.score)}</b> puan${next ? ` · ${esc(next.name)} için <b>${L.need}</b> puan daha` : ' · yolun sonundasın'}</p></div>
      <div class="ka-lp-scroll"><div class="ka-lp-stage"><svg class="ka-lp-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${nodes}</div></div></section>`;
  }

  function legendStop(L, t) {
    const done = t.stops.filter(a => a.done).length;
    const gap = t.state === 'lock' ? Math.floor(t.min - L.score) + 1 : 0;
    const ways = t.lv === L.lv + 1 ? [
      ['medal', Math.ceil(L.need / 5), 'bireysel ödül'], ['trophy', Math.ceil(L.need / 3), 'kupa'],
      ...(C.state().p.peak + L.need <= 99 ? [['rise', C.state().p.peak + L.need, 'genel güce çık']] : []),
    ] : [];
    const head = t.state === 'done' ? '<span class="ka-tag g">Geçildi</span>' : t.state === 'now' ? '<span class="ka-tag y">Buradasın</span>' : `<span class="ka-tag">${gap} puan uzakta</span>`;
    return `<section class="ka-card ka-lp-stop-card ${t.state}">
      <div class="ka-lp-sh">${tierImg(t.lv)}<div><small>${t.lv + 1}. durak · ${t.lv ? t.min + ' puanı geçince' : 'herkes buradan başlar'}</small><h3>${esc(t.name)}</h3>${head}</div></div>
      <div class="ka-lp-perk">${TP.Icons.markup('coach')}<span><small>Futbolu bırakıp teknik direktör olursan</small><b>${t.coachRep}+ itibarla</b> başlarsın${t.extra ? ', ' + esc(t.extra) : ''}.</span></div>
      ${ways.length ? `<div class="ka-lp-mh"><b>Buraya ulaşmanın kısa yolu</b><small>Bunlardan biri yeter</small></div>
        <div class="ka-lp-ways">${ways.map(([ic, n, w]) => `<div>${TP.Icons.markup(ic)}<b>${n}</b><small>${w}</small></div>`).join('<i>ya da</i>')}</div>` : ''}
      ${t.stops.length ? `<div class="ka-lp-mh"><b>Bu seviyede hedefleyebileceğin başarımlar</b><small>${done} / ${t.stops.length} kazanıldı</small></div>
        <div class="ka-lp-medals">${t.stops.map(a => `<div class="ka-lp-medal ${a.done ? 'done' : ''}">
          <span class="ic">${a.icon}</span><b>${esc(a.name)}</b><p>${esc(a.desc)}</p>
          ${a.done ? '<small>Kazanıldı</small>' : `<small>${num(a.value)} / ${num(a.target)}</small>${h.bar(a.value, a.target, 'y')}`}
          <div class="ka-lp-rw"><span>+${a.pts} ÖP</span>${a.leg ? `<span class="leg" title="Efsane kart">${TP.Icons.markup(a.leg.key)} ${esc(a.leg.name)}</span>` : ''}</div></div>`).join('')}</div>` : ''}
    </section>`;
  }

  function legendPower(L) {
    const max = Math.max(160, Math.ceil(L.score / 10) * 10 + 10), pc = v => (v / max * 100).toFixed(2) + '%';
    return `<section class="ka-card ka-lp-power"><div class="ka-h">Puanın nereden geliyor</div>
      <p class="ka-muted">Statün tek bir puanla belirlenir. Puan arttıkça yolda ilerlersin; rozetler eşikleri gösterir.</p>
      <div class="ka-lp-meter">
        <div class="ka-lp-ticks">${L.tiers.slice(1).map(t => `<span class="${t.state}" style="left:${pc(t.min)}" title="${esc(t.name)}: ${t.min}">${tierImg(t.lv)}<small>${t.min}</small></span>`).join('')}</div>
        <div class="ka-lp-bar">${L.parts.filter(x => x.pts > 0).map(x => `<i class="${PART_INFO[x.id][1]}" style="width:${pc(x.pts)}" title="${esc(PART_INFO[x.id][2])}: ${num(x.pts)}"></i>`).join('')}
          ${L.tiers.slice(1).map(t => `<em style="left:${pc(t.min)}"></em>`).join('')}</div>
        <div class="ka-lp-total"><b>${num(L.score)}</b> puan</div>
      </div>
      <div class="ka-lp-parts">${L.parts.map(x => { const [ic, cls, name, desc] = PART_INFO[x.id]; return `<div class="${cls}">${TP.Icons.markup(ic)}<span>${name}<small>${desc(num(x.n))}</small></span><b>+${num(x.pts)}</b></div>`; }).join('')}</div>
    </section>`;
  }

  X.tab('legendPath', 'Efsane Yolu', () => {
    const L = legendPath();
    if (lpSel == null || !L.tiers[lpSel]) lpSel = Math.min(L.lv + 1, L.tiers.length - 1);
    // dar ekranda sahne yatay kayar: açılışta oyuncunun durağını ortala
    requestAnimationFrame(() => {
      const box = document.querySelector('#careerScreen .ka-lp-scroll'), me = box?.querySelector('.ka-lp-node.now');
      if (box && me && box.scrollWidth > box.clientWidth) box.scrollLeft = me.offsetLeft - box.clientWidth / 2;
    });
    return `<div class="ka-col">${legendRoute(L)}<div class="ka-lp-grid">${legendStop(L, L.tiers[lpSel])}${legendPower(L)}</div></div>`;
  }, { banner: false });
  X.action('lpSel', b => { lpSel = +b.dataset.lv; UI.render(); });
  const icon = id => TP.Icons?.markup(id) || '';
  const clockText = hr => String(hr % 24).padStart(2, '0') + ':00';
  const trend = (a, b) => a > b ? 'up' : a < b ? 'dn' : '';
  const arrow = { up: '▲', dn: '▼', '': '' };
  function dlStat(ic, label, value, dir, was) {
    return `<div class="ka-dl-stat ${dir}">${icon(ic)}<small>${label}</small><b>${esc(value)}${dir ? `<i>${arrow[dir]}</i>` : ''}</b>${was ? `<em>şu an ${esc(was)}</em>` : ''}</div>`;
  }
  function dlOffer(o, cur, hour) {
    const k = C.club(o.club), R = C.ROLES, M = h.M, contract = cur?.contract;
    const dOvr = cur ? k.rating - cur.club.rating : 0;
    const it = C.offerInterest(o);
    const back = /eski kulüb/i.test(o.note);
    const okNote = /bonservisi kabul etti/.test(o.note);
    const tags = [
      o.dh === hour ? '<span class="ka-dl-tag new">Yeni geldi</span>' : '',
      back ? `<span class="ka-dl-tag back">${icon('return')} Eski kulübün</span>` : '',
      o.kind === 'renew' ? '<span class="ka-dl-tag">Uzatma</span>' : '',
    ].join('');
    const note = okNote ? `${icon('check')} ${esc(C.clubName(cur?.club.id ?? ''))} satışa onay verdi` : back ? '' : esc(o.note);
    const neg = o.negotiated ? '<span class="ka-dl-negdone">Pazarlık hakkını kullandın</span>'
      : `<span class="ka-dl-neglbl">Pazarlık yap · 1 hak</span>
        <button class="ka-dl-neg" data-a="offerNeg" data-id="${o.id}" data-w="wage" title="Daha yüksek maaş iste">${icon('banknote')}Maaş</button>
        <button class="ka-dl-neg" data-a="offerNeg" data-id="${o.id}" data-w="role" title="Daha büyük rol iste">${icon('jersey')}Rol</button>
        <button class="ka-dl-neg" data-a="offerNeg" data-id="${o.id}" data-w="years" title="Süreyi değiştir">${icon('calendar')}Süre</button>`;
    return `<article class="ka-dl-offer ${o.dh === hour ? 'fresh' : ''}" style="--cc:${esc(k.c1)};--cc2:${esc(k.c2)}">
      <header class="ka-dl-oh">
        ${h.badge(k, 'ka-dl-crest')}
        <div class="ka-dl-on"><div class="ka-dl-tags">${tags}</div><b>${esc(k.name)}</b>
          <small>${esc(C.leagueName(k.league))}${k.city ? ' · ' + esc(k.city) : ''}</small>
          <span class="ka-stars" title="Prestij ${k.prestige || 1}/5">${'★'.repeat(k.prestige || 1)}<i>${'★'.repeat(5 - (k.prestige || 1))}</i></span></div>
        <div class="ka-dl-power ${trend(dOvr, 0)}"><small>Güç</small><b>${k.rating}</b>${cur && dOvr ? `<i>${arrow[trend(dOvr, 0)]}${Math.abs(dOvr)}</i>` : ''}</div>
      </header>
      <div class="ka-dl-stats">
        ${dlStat('jersey', 'Rol', R[o.role], contract ? trend(o.role, contract.role) : '', contract && o.role !== contract.role ? R[contract.role] : '')}
        ${dlStat('banknote', 'Maaş / hf', M(o.wage), contract ? trend(o.wage, contract.wage) : '', contract && o.wage !== contract.wage ? M(contract.wage) : '')}
        ${dlStat('calendar', 'Sözleşme', o.years + ' yıl', '', '')}
        ${dlStat('coins', 'Bonservis', o.fee ? M(o.fee) : 'Yok', '', '')}
      </div>
      <div class="ka-dl-meta">
        <span class="ka-dl-interest" title="Kulübün seni ne kadar istediği. İlgi yüksekse pazarlıkta anlaşma bölgesi geniş olur.">${icon('handshake')}İlgi<span class="ka-dl-pips l${it.lv}"><i></i><i></i><i></i></span>${it.label}</span>
        ${note ? `<span class="ka-dl-note">${note}</span>` : ''}
      </div>
      <div class="ka-dl-negrow">${neg}</div>
      <footer class="ka-dl-act">
        <button class="btn ghost" data-a="offerReject" data-id="${o.id}">Reddet</button>
        <button class="btn primary" data-a="offerAccept" data-id="${o.id}">${icon('sign')} İmzala</button>
      </footer>
    </article>`;
  }
  function dlTrack(hour, offers) {
    const ticks = [];
    for (let t = 18; t <= 24; t++) {
      const came = offers.filter(o => o.dh === t);
      ticks.push(`<li class="${t < hour ? 'past' : t === hour ? 'now' : ''}" style="--x:${(t - 18) / 6}">
        ${came.length ? `<span class="ka-dl-arr">${came.map(o => h.badge(C.club(o.club), 'xs')).join('')}</span>` : ''}
        <b>${clockText(t)}</b></li>`);
    }
    return `<div class="ka-dl-track" style="--p:${(hour - 18) / 6}"><div class="ka-dl-rail"><i></i></div><ol>${ticks.join('')}</ol></div>`;
  }
  function dlCurrent(s) {
    if (!s.club) return `<div class="ka-dl-me"><small>Durumun</small><b>Serbest oyuncu</b><span>Bonservis yok, kulüpler doğrudan imza teklif eder.</span></div>`;
    const k = C.club(s.club), c = s.contract;
    return `<div class="ka-dl-me" style="--cc:${esc(k.c1)};--cc2:${esc(k.c2)}"><small>Şu anki kulübün</small>
      <div class="ka-dl-me-c">${h.badge(k, 'lg')}<div><b>${esc(k.name)}</b><span>Güç ${k.rating}${c ? ` · ${C.ROLES[c.role]} · ${h.M(c.wage)}/hf · ${c.years} yıl kaldı` : ''}</span></div></div></div>`;
  }
  X.view('transferDeadline', () => {
    const day = deadline(), s = I.S();
    const hour = day?.hour ?? 24;
    const offers = C.offers();
    const cur = s.club ? { club: C.club(s.club), contract: s.contract } : null;
    const left = 24 - hour;
    const next = !day && C.todos()[0];
    const action = day
      ? offers.length ? `<button class="btn primary big-go" data-a="advanceDeadline" data-autofocus>${icon('stopwatch')} Bir Saat İlerle</button>`
        : `<button class="btn primary big-go" data-a="advanceToOffer" data-autofocus>${icon('fast')} Sonraki Teklife İlerle</button>`
      : `<button class="btn primary big-go" data-a="nextMatch" data-autofocus>${esc(next ? 'Devam: ' + next.label : 'Sıradaki Maç')} →</button>`;
    const signed = s.contract?.fresh && s.contract.signed === s.season;
    const emptyMsg = !day ? ['Pencere kapandı', `Transfer dönemi sona erdi. Bir sonraki pencereye kadar ${s.club ? 'mevcut kulübünle' : 'serbest oyuncu olarak'} devam ediyorsun.`]
      : signed ? ['İmza atıldı', 'Yeni sözleşmen hazır. Pencere kapanana kadar başka teklif gelmeyecek.']
      : ['Telefon şimdilik sessiz', 'Kulüpler her iki saatte bir yeni teklif yapabilir. Saati ilerlet ve bekle.'];
    const body = offers.length
      ? `<div class="ka-dl-grid">${offers.map(o => dlOffer(o, cur, hour)).join('')}</div>`
      : `<div class="ka-dl-empty">${icon(!day || signed ? 'contract' : 'phone')}<b>${emptyMsg[0]}</b><span>${emptyMsg[1]}</span></div>`;
    return h.topbar('Transfer Son Günü') + `<main class="ka-main ka-dl-main">
      <section class="ka-dl-hero">
        <div class="ka-dl-clockbox">
          <small class="ka-dl-kick">Transfer son günü</small>
          <div class="ka-dl-clock ${day && left <= 2 ? 'hot' : ''}">${clockText(hour)}</div>
          <span class="ka-dl-left ${day ? '' : 'shut'}">${day ? `${left} saat kaldı · pencere 00:00'da kapanır` : 'Pencere kapandı'}</span>
        </div>
        ${dlCurrent(s)}
        ${dlTrack(hour, offers)}
        <div class="ka-dl-cta">${action}</div>
      </section>
      <div class="ka-dl-head"><h2>Masadaki teklifler</h2><span class="ka-dl-count">${offers.length}</span></div>
      ${body}
    </main>`;
  });
  X.action('advanceDeadline', () => { advanceDeadline(); UI.render(); });
  X.action('advanceToOffer', () => { advanceToOffer(); UI.render(); });
  X.action('deadline', () => UI.go('transferDeadline'));
  X.action('dismissScene', () => { dismissScene(); UI.render(); });
})();
