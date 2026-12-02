// TOPARLAK — KARİYER MODU · Oyuncum › Antrenman sekmesi, mini oyun sonuçları ve haftalık gelişim hesabı.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { $root, ACT, C, bar, details, esc, fact, hint, modal, playSpec, render, sfx, ui } = K;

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
    billiards: { name: 'Duvar Bilardosu', icon: '🎱', short: 'Duvar Bilardosu (45 sn)',
      desc: 'Topun arkasındaki halkaya hizalan, dur ve şutunu doldur. Topu sarı duvardan yeşil kale köşesine sektir. Her isabet 2 puan.' },
    giveGo: { name: 'Boşa Kaç', icon: '↗️', short: 'Boşa Kaç (45 sn)',
      desc: 'Arkadaşına pas ver, yeşil koridora koş ve orada kalıp dönüş pasını karşıla. Her duvar pası 2 puan.' },
    corridor: { name: 'Daralan Koridor', icon: '🚧', short: 'Daralan Koridor (45 sn)',
      desc: 'Topu ayağına yakın tutarak üç daralan kapıdan sırayla geç. Her kapı 2 puan, savunmacıdan topu kaptırmadan çıkmak 2 puan daha.' },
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
  function projBar(cur, quick, best) {
    const c = Math.min(100, cur), q = Math.min(100 - c, quick), b = Math.min(100 - c - q, Math.max(0, best - quick));
    return `<div class="ka-proj"><i class="c" style="width:${c.toFixed(1)}%"></i><i class="q" style="width:${q.toFixed(1)}%"></i><i class="b" style="width:${b.toFixed(1)}%"></i></div>`;
  }
  function tTrain() {
    const Cr = C(), S = Cr.state(), p = Cr.player(), T = (TP.CareerData && TP.CareerData.TRAINING) || [];
    const spec = Cr.trainingDrillSpec();
    const cur = Cr.training();
    const bonusNow = S.p.trainBonus || 1;
    const played = S.p.drillDone === S.week + S.season * 100;
    const q = trainCalc(cur, 1), best = trainCalc(cur, 2), now = trainCalc(cur, bonusNow);
    const mini = miniOf(cur);
    const forecast = played ? now : q;
    const cards = T.map(t => `<button class="ka-tr ${p.training === t.id ? 'on' : ''}" data-a="setTrain" data-id="${t.id}" aria-pressed="${p.training === t.id}">
        <span class="ic">${t.icon || '•'}</span><b>${esc(t.name)}</b>
        <small>${t.attrs?.length ? t.attrs.map(k => Cr.ATTR_NAMES[k]).join(' + ') : 'Kondisyon toparlanır'}</small></button>`).join('');
    const forecastText = p.injury ? 'Bu hafta sakatlık nedeniyle antrenman yapamayacaksın.'
      : q.rest ? 'Dinlenme haftası · özellik artışı yok'
      : forecast.per.map(x => {
        const name = Cr.ATTR_NAMES[x.k];
        if (!Cr.canRaise(x.k)) return name + ' · potansiyel sınırında';
        return x.lvl ? name + ' bu hafta artar' : name + ' +1 · yaklaşık ' + x.weeks + ' hafta';
      }).join(' / ');
    // seçili odak: beklenen kazanç
    let expect;
    if (q.rest) expect = `<div class="ka-alert g">🛌 Dinlenme haftası: özellik gelişmez. Kondisyon normal toparlanmaya ek olarak +10 dolar, +8 XP kazanırsın.</div>`;
    else expect = q.per.map(x => {
      const b = best.per.find(y => y.k === x.k), n = now.per.find(y => y.k === x.k);
      return `<div class="ka-exp"><div class="ka-exp-h"><b>${esc(Cr.ATTR_NAMES[x.k])} <span>${p.attr[x.k]}</span></b>
          <small>${played ? `Bu hafta: <em>+${pctTxt(n.pct)}</em>` : `Hızlı: <em>+${pctTxt(x.pct)}</em> · Mini oyunla en fazla: <em>+${pctTxt(b.pct)}</em>`}</small></div>
        ${projBar(x.from, played ? n.pct : x.pct, played ? n.pct : b.pct)}
        <small class="ka-muted">Mevcut ilerleme ${pctTxt(x.from)} · Dolunca +1</small></div>`;
    }).join('');
    const projections = p.injury ? '' : `${expect}
      ${!q.rest ? `<div class="ka-legend-row"><span><i class="c"></i>Şu anki ilerleme</span><span><i class="q"></i>${played ? 'Bu haftaki antrenman' : 'Hızlı antrenman'}</span>${mini && !played ? '<span><i class="b"></i>Mini oyunla ek</span>' : ''}</div>
      <div class="ka-facts">${fact('Sakatlık riski', pctTxt(q.inj))}${fact('Verim', xTxt(played ? bonusNow : 1))}</div>` : ''}`;
    const notes = [];
    if (!q.rest) {
      notes.push(`Yaş çarpanı ${xTxt(q.ageF)}${q.ageF > 1 ? ' (gençler daha hızlı gelişir)' : q.ageF < 1 ? ' (yaş ilerledikçe gelişim yavaşlar)' : ''}.`);
      if (q.fitF < 1) notes.push('<b class="red">Kondisyonun 45\'in altında: verim yarıya düştü. Bir hafta Dinlenme seçmeyi düşün.</b>');
      if (p.perkFx && p.perkFx.xpMult) notes.push(`Yaşam tarzı bonusu: +%${Math.round(p.perkFx.xpMult * 100)} verim.`);
      notes.push('Özellikler potansiyelini aşamaz; sınıra gelince çubuk dolmaz.');
    }
    const miniStatus = played ? `<p class="ka-muted">Bu hafta tamamlandı · ${xTxt(bonusNow)} verim</p>`
      : p.injury ? '<p class="ka-muted">Sakatken mini oyun oynanamaz.</p>'
      : spec ? `<button class="btn primary" data-a="drill">${mini.icon} Mini Oyunu Oyna</button>`
      : '<p class="ka-muted">Bu hafta mini oyun oynanamıyor.</p>';
    const variants = (cur.drillVariants || []).map(kind => {
      const game = MINI[kind];
      return `<div class="ka-tr-variant">
        <b>${game.icon} ${esc(game.short)}</b>
        <p class="ka-muted">${esc(game.desc)}</p>
        <button class="btn" data-a="drill" data-id="${kind}" aria-label="${esc(game.name)} ${played ? 'dene' : 'oyna'}"${p.injury ? ' disabled' : ''}>${played ? 'Dene' : 'Oyna'}</button>
      </div>`;
    }).join('');
    const miniBox = mini ? `<section class="ka-card ka-tr-mini">
      <div class="ka-profile-head"><h3>${variants ? 'Mini oyunlar' : 'Mini oyun'}</h3>${hint('drill', mini.name, mini.desc)}</div>
      <b>${esc(mini.short)}</b>${miniStatus}
      ${variants}
    </section>` : '';
    const last = ui.lastTrain && ui.lastTrain.diff && ui.lastTrain.diff.length
      ? details('Son antrenman', gainBars(ui.lastTrain.diff) + `<p class="ka-muted">+${ui.lastTrain.xp} XP</p>`) : '';
    return `<div class="ka-col ka-training">
      <section class="ka-card"><div class="ka-profile-head"><h3>Antrenman odağı</h3>
        ${hint('train-help', 'Antrenman', 'Takvim ilerleyince seçili odakta antrenman yaparsın. Mini oyun o haftanın verimini en fazla iki katına çıkarır.')}</div>
        <div class="ka-train">${cards}</div></section>
      <div class="ka-training-week">
        <section class="ka-card"><div class="ka-profile-head"><h3>${esc(cur.name)} · Bu hafta</h3>
          ${hint('train-focus', cur.name, TR_TXT[cur.id] || cur.desc || '')}</div>
          <div class="ka-training-forecast">${esc(forecastText)}</div>
          <div class="ka-facts">${fact('XP', p.injury ? '0' : '+' + forecast.xp)}
            ${fact('Kondisyon etkisi', p.injury ? '0' : forecast.fit < 0 ? '−' + Math.abs(forecast.fit) : '+' + forecast.fit)}${fact('Kondisyon', p.fitness + '/100')}</div>
          ${projections}
          ${notes.length && !p.injury ? details('Antrenman ayrıntıları', `<p class="ka-muted">${notes.join(' ')}</p>`) : ''}
        </section>
        ${miniBox}
      </div>
      ${details('Tüm statlarda ilerleme', Cr.ATTRS.map(k => `<div class="ka-meter ${(cur.attrs || []).includes(k) ? 'on' : ''}">
        <span>${Cr.ATTR_NAMES[k]} <b>${p.attr[k]}</b></span>${bar(p.prog[k] || 0, p.need[k], 'y')}<b>${Math.floor((p.prog[k] || 0) / p.need[k] * 100)}%</b></div>`).join(''))}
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


  Object.assign(ACT, {
    setTrain: (b) => {
      C().setTraining(b.dataset.id);
      sfx();
      render();
      $root().querySelector('.ka-tr.on')?.focus({ preventScroll: true });
    },
    drill: (b) => {
      const spec = C().trainingDrillSpec(b.dataset.id);
      if (!spec) return;
      const tr = C().training();
      playSpec(spec, (res) => {
        if (!spec.drill.practice) C().submitTrainingDrill(res);
        ui.view = 'hub'; ui.tab = 'train';
        drillResultModal(tr, spec.drill, res);
      });
    },
  });

  Object.assign(K, { TR_TXT, MINI, miniOf, pctTxt, xTxt, trainCalc, takeSnap, trainDiff, noteTrain, gainBars,
    projBar, tTrain, drillResultModal });
})();
