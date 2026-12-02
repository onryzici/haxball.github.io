// TOPARLAK — KARİYER MODU · Maç akışı: maç önü, maç sonu raporu, hafta geçişi.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { ACT, C, artImg, drawOne, esc, extSlot, fact, fillArts, formChips, gainBars, go, isFirstLeagueMatch,
    matchDetails, matchDetailsButton, meter, modal, msgHtml, noteTrain, playSpec, playerStatus, rCls, render, sfx,
    signedNumber, teamLine, topbar, ui, vHub } = K;

  // ================================================================ MAÇ ÖNÜ
  function vPrematch() {
    const Cr = C(), u = Cr.upcoming(), p = Cr.player();
    if (!u || !u.fx) { ui.view = 'hub'; return vHub(); }
    const plays = u.role === 'start' || u.role === 'sub';
    const first = isFirstLeagueMatch(Cr.state(), u);
    const moments = TP.CxMoments;
    const preferMoments = moments?.mode() === 'moments';
    const session = plays && moments?.session();
    const seconds = plays ? Cr.matchDuration(u.role) : 0;
    const minutes = Math.floor(seconds / 60);
    const duration = [minutes && minutes + ' dk', seconds % 60 && seconds % 60 + ' sn'].filter(Boolean).join(' ');
    const momentLength = u.role === 'sub' ? '2–3' : '2–4';
    const deck = p.deck.slice(0, p.slots).map(k => TP.ABILITIES && TP.ABILITIES[k] ? `<span class="ka-dk">${TP.Icons.markup(k)} ${esc(TP.ABILITIES[k].name)}</span>` : '').join('');
    const goals = extSlot('matchGoals', { u, plays, expanded: true });
    return topbar(first ? 'İlk Maç Hazırlığı' : 'Maç Önü', u.compName + ' · ' + u.round) + `<main class="ka-main">
      <div class="ka-post">
        <div class="ka-post-score ka-fixture" style="--hc:${esc(u.home.c1)};--ac:${esc(u.away.c1)}">
          ${teamLine(u.home)}<div class="ka-fixture-format"><b>${u.fmt}v${u.fmt}</b>${u.allowDraw ? '' : '<small>Altın gol</small>'}</div>${teamLine(u.away, true)}
        </div>
        <div class="ka-prep-grid">
          <section class="ka-card">
            <h2 class="ka-h">Maç modu</h2>
            ${plays ? `<div class="ka-match-options">
              ${moments ? `<button class="btn ${preferMoments ? 'primary' : 'ghost'}" data-a="cxMomentsPlay" data-preview ${preferMoments ? 'data-autofocus' : ''}>
                <b>${session?.idx > 0 ? 'Önemli Anlara Devam Et' : 'Önemli Anları Oyna'}</b><small>${session?.idx > 0 ? `${session.idx}/${session.moments.length} an tamamlandı` : `${momentLength} pozisyon · Her biri 30–55 sn`}</small></button>` : ''}
              <button class="btn ${preferMoments ? 'ghost' : 'primary'}" data-a="playFullMatch" ${preferMoments ? '' : 'data-autofocus'}><b>Tam Maç Oyna</b><small>Yaklaşık ${duration}${u.role === 'sub' ? ' · 60. dakikadan itibaren' : ''}</small></button>
              <button class="btn ghost" data-a="simMatch"><b>Simüle Et</b><small>Doğrudan maç sonucuna geç</small></button>
            </div>` : '<button class="btn primary" data-a="weekGo" data-autofocus>Maç Sonucuna Geç →</button>'}
          </section>
          <section class="ka-card">
            <h2 class="ka-h">Maçtaki rolün</h2>
            <p class="ka-prep-role">${esc(u.roleText)}</p>
            ${extSlot('prematch', { u, plays })}
            ${goals ? `<h3 class="ka-h">Hocanın hedefleri</h3>${goals}` : ''}
            <div class="ka-row">${matchDetailsButton('Kadro ve hazırlık')}</div>
          </section>
        </div>
      </div>
    </main>` + matchDetails('Kadro ve hazırlık', `<section class="ka-card">
      <div class="ka-facts">${fact(u.home.name, u.home.rating)}${fact(u.away.name, u.away.rating)}</div>
      ${meter('Kondisyon', p.fitness, 'g')}
      ${deck ? `<div class="ka-lbl">Yetenek kartların</div><div class="ka-pm-deck">${deck}</div>` : ''}
    </section>${extSlot('prematchDetails', { u, plays })}`);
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
    const gains = tr && tr.gains ? Object.keys(tr.gains).map(k => `${Cr.ATTR_NAMES[k]} +${tr.gains[k]}`).join(', ') : '';
    const prior = rep.xpBefore || { level: p.level, xp: 0, need: p.xpNeed };
    const earned = rep.xpEarned ?? m.xp + (tr?.xp || 0);
    const objectiveXP = m.cxobj?.xp || 0;
    const goalXP = objectiveXP + (m.challenge?.xp || 0) + (rep.seasonGoalXP || 0);
    const oldPct = prior.level === p.level ? Math.round(prior.xp / prior.need * 100) : 0;
    const stats = `<section class="ka-card"><div class="ka-statgrid">${st.map(([l, v]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>
      ${gains ? `<p>🏋️ ${esc(gains)}</p>` : ''}<div class="ka-lbl">Son maçlardaki formun</div><div class="ka-formrow">${formChips(p.form)}</div></section>`;
    const overview = `<div class="ka-post-summary">
      <section class="ka-card ka-post-performance">
        <h2 class="ka-h">Maç notun</h2>
        <strong class="ka-post-rate ${rCls(m.rating)}">${m.rating.toFixed(1)}</strong>
        <small>${m.motm ? 'Maçın oyuncusu' : esc(Cr.ROLE_TXT[m.role] || '')}</small>
        <div class="ka-post-contribution"><span><b>${m.goals}</b> Gol</span><span><b>${m.assists}</b> Asist</span></div>
      </section>
      <section class="ka-card ka-xp-reward">
        <h2 class="ka-h">Kazanılan XP</h2>
        <strong>${signedNumber(earned)} <small>XP</small></strong>
        <div class="ka-row between"><b>Seviye ${p.level}</b><small>${p.xp} / ${p.xpNeed}</small></div>
        <div class="ka-bar y ka-earned" style="--xp-before:${oldPct}%" role="progressbar" aria-label="Seviye deneyimi" aria-valuenow="${p.xp}" aria-valuemax="${p.xpNeed}"><i style="width:${p.xp / p.xpNeed * 100}%"></i></div>
        ${rep.levelUps ? '<span class="ka-pill g">Seviye atladın</span>' : ''}
      </section>
      <section class="ka-card ka-post-impact">
        <h2 class="ka-h">Haftalık etki</h2>
        ${playerStatus({ morale: rep.moraleChange, trust: rep.trustChange, fame: rep.fameChange }, true)}
      </section>
    </div>${m.injury ? `<p class="ka-alert red">${esc(m.injury.name)} · ${m.injury.weeks} hafta</p>` : ''}`;
    const updates = `<section class="ka-card">
      <h2 class="ka-h">XP dökümü</h2>
      <div class="ka-facts ka-reward-facts">
        ${fact('Maç XP’si', signedNumber(m.xp - objectiveXP) + ' XP')}
        ${fact('Hedef ödülü', signedNumber(goalXP) + ' XP')}
        ${tr?.xp ? fact('Antrenman', signedNumber(tr.xp) + ' XP') : ''}
      </div>
      ${extSlot('postReward', { rep, m })}
    </section>${extSlot('post', { rep, m })}`;
    const headlines = Cr.inbox().filter(x => rep.headlines?.includes(x.id));
    const sections = [['Özet', overview], ['İstatistikler', stats], ['Gelişmeler', updates]];
    if (headlines.length || rep.news.length) sections.push(['Haberler', `<section class="ka-card ka-post-headlines">
      ${headlines.length ? `<div class="ka-heads">${headlines.map(x => `<button class="ka-headl" data-a="openMsgPost" data-id="${x.id}">${artImg(x, 'th')}<span><b>${esc(x.title)}</b></span><span aria-hidden="true">→</span></button>`).join('')}</div>` : ''}
      ${rep.news.length ? `<ul>${rep.news.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    </section><div class="ka-post-article" hidden></div>`]);
    return topbar('Maç Sonu', m.compName + ' · ' + m.round) + `<main class="ka-main"><div class="ka-post">
      <div class="ka-post-score ${m.outcome > 0 ? 'w' : m.outcome < 0 ? 'l' : 'd'}">
        ${teamLine(m.home)}<div class="ka-post-num">${m.score[0]}<i>–</i>${m.score[1]}</div>${teamLine(m.away, true)}
        <div class="ka-post-outcome">${res}${m.et ? ' · Uzatma' : ''}${m.simulated ? ' · Simüle' : ''}</div>
      </div>
      <div class="ka-post-nav" role="tablist" aria-label="Maç raporu">
        ${sections.map(([label], i) => `<button role="tab" id="ka-post-tab-${i}" aria-controls="ka-post-panel-${i}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}" data-a="postSection"${i ? '' : ' data-autofocus'}>${label}</button>`).join('')}
      </div>
      ${sections.map(([, body], i) => `<div class="ka-post-panel" role="tabpanel" id="ka-post-panel-${i}" aria-labelledby="ka-post-tab-${i}" tabindex="0"${i ? ' hidden' : ''}>${body}</div>`).join('')}
    </div></main>
      <footer class="ka-post-footer"><div><button class="btn primary" data-a="postDone">Devam →</button></div></footer>`;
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

  Object.assign(ACT, {
    postSection: (b) => {
      if (b.getAttribute('aria-selected') === 'true') return;
      sfx();
      const report = b.closest('.ka-post');
      const previous = report.querySelector('[aria-selected="true"]');
      previous.setAttribute('aria-selected', 'false');
      previous.tabIndex = -1;
      document.getElementById(previous.getAttribute('aria-controls')).hidden = true;
      b.setAttribute('aria-selected', 'true');
      b.tabIndex = 0;
      const panel = document.getElementById(b.getAttribute('aria-controls'));
      panel.hidden = false;
      b.focus({ preventScroll: true });
      report.closest('.ka-main').scrollTop = 0;
      panel.querySelectorAll('canvas[data-k]').forEach(drawOne);
    },
    // hafta
    playMatch: () => { const spec = C().matchSpec(); if (!spec) { render(); return; } playSpec(spec, (res) => afterWeek(C().finishWeek(res || null))); },
    playFullMatch: () => { TP.CxMoments?.setMode('full'); ACT.playMatch(); },
    simMatch: () => { sfx(); afterWeek(C().simulateMyMatch()); },
    weekGo: () => { sfx(); afterWeek(C().finishWeek(null)); },
    nextMatch: () => {
      sfx();
      ui.tab = 'home';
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
    postDone: () => { sfx(); ui.post = null; ui.tab = 'home'; go('hub'); },
    openMsgPost: (b) => {
      const message = C().inbox().find(m => m.id === +b.dataset.id);
      if (!message) return;
      const panel = b.closest('.ka-post-panel');
      const article = panel.querySelector('.ka-post-article');
      article.innerHTML = '<button class="btn ghost small" data-a="closeMsgPost">← Haberlere dön</button>' + msgHtml(message);
      TP.Icons.paint(article);
      fillArts();
      article.dataset.id = b.dataset.id;
      panel.querySelector('.ka-post-headlines').hidden = true;
      article.hidden = false;
      if (!message.read) C().markRead(message.id);
      article.querySelector('button').focus();
      sfx();
    },
    closeMsgPost: (b) => {
      const article = b.parentElement;
      const panel = article.parentElement;
      panel.querySelector('.ka-post-headlines').hidden = false;
      panel.querySelector(`.ka-headl[data-id="${article.dataset.id}"]`).focus();
      article.hidden = true;
      article.replaceChildren();
      sfx();
    },
  });

  Object.assign(K, { vPrematch, vPost, weekModal, afterWeek });
})();
