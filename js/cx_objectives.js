// cx_objectives — MAÇ HEDEFLERİ + ANLIK MAÇ NOTU (kariyer eklentisi)
//
// • Her oynanacak maç öncesi hoca 1-3 hedef verir (mevki / rol / rakip gücü / turnuva tipine göre). İlki "hocanın önceliği" (kilit hedef).
// • Maç içinde sağ üstte küçük bir gösterge: canlı maç notu (6.0'dan başlar, olaylarla oynar, renkli, ▲/▼ animasyonu) + hedeflerin canlı ilerlemesi.
// • Maç sonunda hedefler değerlendirilir: tamamlanan hedefe XP / hoca güveni / moral; kilit hedef kaçarsa ceza. Maç sonu ekranında döküm.
// • Oynanan maçta nihai maç notu = canlı not (%70) + çekirdek formül (%30); kariyer istatistikleri (form, ortalama) buna göre düzeltilir.
// • Simüle maçlarda hedef sonuçları simüle istatistiklerden üretilir.
// Dışa açık: TP.CxObj = { newLive, bump, finalLive, objectivesFor(u) }  (cx_moments anlar arası canlı notu taşımak için kullanır)
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};
  if (!TP.Career || !TP.Career.use) return;
  const CR = TP.Career, I = CR._int;
  const ID = 'cxobj';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const r1 = (v) => Math.round(v * 10) / 10;
  const rnd = () => I.rnd();
  const HAS_DOM = typeof document !== 'undefined' && !!document.createElement;
  const st = () => CR.ext(ID);

  // ================================================================ CANLI NOT MOTORU
  // Ağırlıklar mevkiye göre (defansın gol yemesi daha pahalı, orta sahanın pası daha değerli…)
  const POSW = {
    FW: { goal: 0.9, assist: 0.65, sot: 0.2, shot: 0.05, pass: 0.045, tackle: 0.1, conc: 0.07, team: 0.1 },
    MF: { goal: 1.0, assist: 0.7, sot: 0.16, shot: 0.04, pass: 0.07, tackle: 0.14, conc: 0.15, team: 0.08 },
    DF: { goal: 1.15, assist: 0.7, sot: 0.14, shot: 0.03, pass: 0.055, tackle: 0.2, conc: 0.3, team: 0.06 },
  };
  function newLive() {
    return { r: 6.0, idle: 0, cnt: { goals: 0, assists: 0, shots: 0, sot: 0, passes: 0, tackles: 0, turnovers: 0, dizzied: 0, ownGoals: 0, scored: 0, conceded: 0 } };
  }
  function copyLive(L) { const o = newLive(); if (!L) return o; o.r = +L.r || 6; Object.assign(o.cnt, L.cnt || {}); return o; }
  // p: 0..1 maçın neresindeyiz (FC gibi: geç dakikadaki gol/yenen gol daha ağır basar)
  function bump(L, kind, pos, p) {
    const w = POSW[pos] || POSW.MF, c = L.cnt;
    p = p == null ? 0.5 : clamp(p, 0, 1);
    const late = 0.9 + 0.3 * p;
    let d = 0;
    switch (kind) {
      case 'goal': d = w.goal * late / (1 + c.goals * 0.12); c.goals++; c.scored++; if (c.sot < c.goals) { c.sot = c.goals; c.shots = Math.max(c.shots, c.sot); } break;
      case 'assist': d = w.assist * late / (1 + c.assists * 0.12); c.assists++; c.scored++; break;
      case 'team': d = w.team; c.scored++; break;
      case 'sot': d = w.sot / (1 + c.sot * 0.15); c.sot++; c.shots++; break;
      case 'shot': d = w.shot; c.shots++; break;
      case 'pass': d = w.pass / (1 + c.passes * 0.05); c.passes++; break;
      case 'tackle': d = w.tackle / (1 + c.tackles * 0.08); c.tackles++; break;
      case 'turnover': d = -0.07; c.turnovers++; break;
      case 'dizzy': d = -0.12; c.dizzied++; break;
      case 'own': d = -1.2; c.ownGoals++; c.conceded++; break;
      case 'conc': d = -w.conc * late; c.conceded++; break;
    }
    L.r = clamp(L.r + d, 3, 10);
    if (d > 0) L.idle = 0;
    return d;
  }
  function resultAdj(outcome, conceded, pos) {
    return (outcome > 0 ? 0.35 : outcome < 0 ? -0.35 : 0) + (conceded === 0 ? (pos === 'DF' ? 0.45 : pos === 'MF' ? 0.2 : 0) : 0);
  }
  function finalLive(L, outcome, conceded, pos) { return clamp(r1((L ? L.r : 6) + resultAdj(outcome, conceded, pos)), 3, 10); }
  const rCol = (r) => r >= 8 ? '#3ee3b4' : r >= 7 ? '#9be15d' : r >= 6 ? '#ffd23f' : '#ff6b6b';
  const rCls = (r) => r >= 8 ? 'r-hi' : r >= 7 ? 'r-good' : r >= 6 ? 'r-ok' : 'r-bad';

  // ================================================================ HEDEF TANIMLARI
  const DEFS = {
    goals: { icon: '⚽', t: (n) => n > 1 ? `${n} gol at` : 'Gol at', v: (c) => c.goals },
    assists: { icon: '🅰️', t: (n) => n > 1 ? `${n} asist yap` : 'Asist yap', v: (c) => c.assists },
    contrib: { icon: '🎯', t: (n) => n > 1 ? `${n} gole katkı ver` : 'Gole katkı ver', v: (c) => c.goals + c.assists },
    sot: { icon: '🥅', t: (n) => `${n} isabetli şut`, v: (c) => c.sot },
    passes: { icon: '🔁', t: (n) => `En az ${n} başarılı pas`, v: (c) => c.passes },
    tackles: { icon: '🛡️', t: (n) => `${n} top kapma`, v: (c) => c.tackles },
    clean: { icon: '🧱', t: () => 'Gol yeme', fin: true },
    win: { icon: '🏆', t: (n, o) => o && o.ko ? 'Turu geç' : 'Maçı kazan', fin: true },
    unbeaten: { icon: '🤝', t: () => 'Kaybetme', fin: true },
    rating: { icon: '📈', t: (n) => `Maç notu ${(+n).toFixed(1).replace('.', ',')}+`, fin: true },
    motm: { icon: '⭐', t: () => 'Maçın adamı ol', fin: true },
  };
  // hedef türü → uygulama ikonu (assets/icons/toparlak)
  const GOAL_ICON = { goals: 'ball', assists: 'assist', contrib: 'target', sot: 'goal', passes: 'repeat', tackles: 'shield', clean: 'wall', win: 'trophy', unbeaten: 'handshake', rating: 'rise', motm: 'star' };
  const QUOTES = {
    goals: ['Ceza sahasında soğukkanlı ol. Golü senden bekliyorum.', 'Bugün fileleri sen havalandıracaksın, buna inanıyorum.'],
    sot: ['Kaleyi yokla, şut çekmekten korkma.', 'Fırsat bulduğunda vur. Kaleciyi sına.'],
    contrib: ['Hücumda fark yarat; ya at ya attır.', 'Son üçte birde topu sen istiyorsun, skora katkı bekliyorum.'],
    assists: ['Gözün arkadaşlarında olsun, gol pasını sen ver.', 'Bugün oyun kurucu sensin; arkadaşlarını gole hazırla.'],
    passes: ['Topu sahiplen, oyunu sen kur. Basit oyna, topu kaybetme.', 'Pas trafiği senden geçecek. Sakin ol, oyunu yönet.'],
    tackles: ['İkili mücadeleleri kazan. Orta alanda geçit yok.', 'Rakibe nefes aldırma, topu kap ve çık.'],
    clean: ['Arkada hata istemiyorum. Kalemizi gole kapat.', 'Savunma kazandırır. Bugün kalemiz kilitli kalacak.'],
  };

  function teamOf(u) { return u.meSide === 0 ? u.home : u.away; }
  function oppOf(u) { return u.opp || (u.meSide === 0 ? u.away : u.home); }
  function keyOf(u) { const S = I.S(); return `${S.season}:${u.i}:${u.fx.h}:${u.fx.a}:${u.role}`; }
  function plays(u) { return !!(u && u.fx && (u.role === 'start' || u.role === 'sub')); }

  function gen(u) {
    const S = I.S(), pos = S.p.pos, sub = u.role === 'sub';
    const myC = teamOf(u) || { rating: 50 }, opC = oppOf(u) || { rating: 50 };
    const ovr = I.ovr();
    const diff = (myC.rating - opC.rating) + (ovr - myC.rating) * 0.25;
    const easy = diff >= 6 ? 1 : diff <= -6 ? -1 : 0;
    const ko = !u.allowDraw;
    const tf = clamp((S.opt && S.opt.matchTime || 180) / 180, 0.67, 1.67);
    const fmt = u.fmt || 5;
    const vol = tf * (sub ? 0.42 : 1) * (fmt <= 3 ? 1.1 : fmt === 4 ? 1 : 0.9);
    const star = (S.contract && S.contract.role >= 4) || ovr >= myC.rating + 8;
    const R = (x, lo, hi) => clamp(Math.round(x), lo, hi);
    const nOf = (k) => {
      switch (k) {
        case 'goals': return pos === 'FW' && easy > 0 && !sub && tf >= 1 && rnd() < 0.5 ? 2 : 1;
        case 'contrib': return pos === 'MF' && easy > 0 && !sub && rnd() < 0.4 ? 2 : 1;
        case 'sot': return R((pos === 'FW' ? 2.2 : 1.3) * vol + easy * 0.6, 1, 4);
        case 'passes': return R((pos === 'MF' ? 6.5 : pos === 'DF' ? 4.5 : 3.5) * vol + easy, 2, 12);
        case 'tackles': return R((pos === 'DF' ? 3.2 : 2) * vol + (easy < 0 ? 1 : 0), 1, 6);
        case 'rating': return easy < 0 ? 6.8 : 7.0;
        default: return 1;
      }
    };
    const diffOf = (k, n) => ({ goals: n > 1 ? 3 : 2, assists: 2, contrib: n > 1 ? 2 : 1, sot: n >= 3 ? 2 : 1, passes: n >= 8 ? 2 : 1, tackles: n >= 4 ? 2 : 1,
      clean: easy < 0 ? 3 : 2, win: easy > 0 ? 1 : easy < 0 ? 3 : 2, unbeaten: easy < 0 ? 2 : 1, rating: 2, motm: 3 }[k] || 1);
    const pool = {
      FW: [['goals', 3], ['sot', 2.4], ['contrib', 1.2], ['assists', 0.6], ['passes', 0.4]],
      MF: [['passes', 3], ['contrib', 1.6], ['assists', 1.2], ['sot', 1], ['tackles', 1.1], ['goals', 0.4]],
      DF: [['tackles', 3], ['clean', 2.6], ['passes', 1.6], ['contrib', 0.3]],
    }[pos] || [['passes', 1]];
    const total = 3;
    // takım hedefi
    let team = null;
    if (ko) team = 'win';
    else if (easy > 0) team = rnd() < 0.7 ? 'win' : null;
    else if (easy < 0) team = rnd() < 0.55 ? 'unbeaten' : null;
    else team = rnd() < 0.45 ? 'win' : null;
    if (!sub && star && rnd() < 0.35) team = team || 'motm';
    else if (!sub && !team && rnd() < 0.25) team = 'rating';
    const nPers = Math.max(1, total - (team ? 1 : 0));
    const picked = [];
    const left = pool.slice();
    const clash = { goals: ['contrib'], contrib: ['goals', 'assists'], assists: ['contrib'] };
    while (picked.length < nPers && left.length) {
      let tot = 0; for (const [, w] of left) tot += w;
      let r = rnd() * tot, idx = 0;
      for (; idx < left.length; idx++) { r -= left[idx][1]; if (r <= 0) break; }
      const k = left.splice(Math.min(idx, left.length - 1), 1)[0][0];
      if (picked.some(p => (clash[k] || []).includes(p))) continue;
      picked.push(k);
    }
    const list = picked.map((k, i) => { const n = nOf(k); return { k, n, key: i === 0, d: diffOf(k, n) }; });
    if (team) { const n = nOf(team); list.push({ k: team, n, key: false, d: diffOf(team, n), ko }); }
    const q = QUOTES[list[0].k] || QUOTES.passes;
    return { list, quote: q[Math.floor(rnd() * q.length)], easy };
  }
  function ensure(u) {
    if (!plays(u)) return null;
    const s = st(); if (!s) return null;
    const key = keyOf(u);
    if (!s.cur || s.cur.key !== key) { const g = gen(u); s.cur = Object.assign({ key }, g); try { I.save(); } catch (e) {} }
    return s.cur;
  }
  // rapordan u benzeri nesne (maç sırasında upcoming() güvenilir olmayabilir)
  function uFromReport(report) {
    const S = I.S(), fx = report.fx;
    return { i: S.week, fx, role: report.role, meSide: report.side, home: report.home, away: report.away,
      opp: report.side === 0 ? report.away : report.home, allowDraw: fx.allowDraw, fmt: fx.fmt };
  }

  // ---------------------------------------------------------------- durum / değerlendirme
  function objText(o) { const D = DEFS[o.k]; return D ? D.t(o.n, o) : o.k; }
  // canlı durum: { st: 'done'|'fail'|'on'|'risk'|'pend', v: '1/2' }
  function liveStatus(o, L, score, side) {
    const D = DEFS[o.k], c = L.cnt;
    if (!D) return { st: 'pend', v: '' };
    if (!D.fin) { const v = D.v(c); return { st: v >= o.n ? 'done' : 'pend', v: `${Math.min(v, o.n)}/${o.n}` }; }
    const d = score ? (score[side] - score[1 - side]) : 0;
    switch (o.k) {
      case 'clean': return c.conceded > 0 ? { st: 'fail', v: '✗' } : { st: 'on', v: 'temiz' };
      case 'win': return d > 0 ? { st: 'on', v: 'önde' } : d === 0 ? { st: 'pend', v: 'eşit' } : { st: 'risk', v: 'geride' };
      case 'unbeaten': return d >= 0 ? { st: 'on', v: d > 0 ? 'önde' : 'eşit' } : { st: 'risk', v: 'geride' };
      case 'rating': return L.r >= o.n ? { st: 'on', v: r1(L.r).toFixed(1) } : { st: 'pend', v: r1(L.r).toFixed(1) };
      case 'motm': return L.r >= 7.5 ? { st: 'on', v: 'aday' } : { st: 'pend', v: '—' };
    }
    return { st: 'pend', v: '' };
  }
  function evalObj(o, d) {
    const D = DEFS[o.k]; if (!D) return { ok: false, v: '' };
    if (!D.fin) { const v = D.v(d.cnt); return { ok: v >= o.n, v: `${v}/${o.n}` }; }
    switch (o.k) {
      case 'clean': return { ok: d.conceded === 0, v: d.conceded === 0 ? 'Kalesini gole kapadı' : `${d.conceded} gol yendi` };
      case 'win': return { ok: d.outcome > 0, v: d.outcome > 0 ? (o.ko ? 'Tur geçildi' : 'Galibiyet') : d.outcome < 0 ? (o.ko ? 'Elendi' : 'Mağlubiyet') : 'Beraberlik' };
      case 'unbeaten': return { ok: d.outcome >= 0, v: d.outcome > 0 ? 'Galibiyet' : d.outcome === 0 ? 'Beraberlik' : 'Mağlubiyet' };
      case 'rating': return { ok: d.rating >= o.n - 1e-9, v: d.rating.toFixed(1) };
      case 'motm': return { ok: !!d.motm, v: d.motm ? 'Maçın adamı' : 'Olamadı' };
    }
    return { ok: false, v: '' };
  }
  function binom(n, p) { let k = 0; for (let i = 0; i < n; i++) if (rnd() < p) k++; return k; }

  // ================================================================ EKLENTİ (mantık)
  CR.use({
    id: ID,
    init(S, s) { s.ss = s.ss || null; if (s.cur && typeof s.cur.key !== 'string') s.cur = null; },
    newCareer(S, s) { s.cur = null; s.last = null; s.ss = null; },
    spec(spec, u) {
      if (!spec || spec.drill || !plays(u)) return spec;
      const cur = ensure(u); if (!cur) return spec;
      attachHooks(spec, cur, u);
      return spec;
    },
    match(report, info) {
      const s = st(); if (!s || !report || !report.fx) return;
      const S = I.S(); const pos = S.p.pos;
      const u = uFromReport(report);
      const cur = ensure(u); if (!cur) return;
      const side = report.side, sc = report.score || [0, 0];
      const start = report.startScore || null;
      const conceded = Math.max(0, sc[1 - side] - (start ? start[1 - side] : 0));
      const ext = report.ext || (info && info.appRes && info.appRes.ext) || null;
      const me = report.me || {};
      const live = !report.simulated && ext && ext.cxobj && ext.cxobj.L ? copyLive(ext.cxobj.L) : null;
      // sayaçlar: App istatistiği esas; isabetli şut canlı takipten (simülede binom)
      const cnt = { goals: me.goals | 0, assists: me.assists | 0, shots: me.shots | 0, passes: me.passes | 0, tackles: me.tackles | 0, conceded };
      cnt.sot = live ? clamp(live.cnt.sot | 0, cnt.goals, Math.max(cnt.goals, cnt.shots)) : Math.max(cnt.goals, binom(Math.max(0, cnt.shots - cnt.goals), 0.45) + cnt.goals);
      // ---- nihai not: canlı not ile çekirdek formül harmanı
      const core = report.rating;
      let liveFinal = null;
      if (live) {
        liveFinal = finalLive(live, report.outcome, conceded, pos);
        const nr = clamp(r1(liveFinal * 0.7 + core * 0.3), 3, 10);
        const dR = r1(nr - core);
        if (Math.abs(dR) >= 0.05) {
          report.rating = nr;
          // çekirdek, notu kayda geçirdi; tutarlılık için aynı farkı uygula
          const nat = !!report.fx.nat;
          if (!nat) { if (S.ss) S.ss.rsum += dR; if (S.cs) S.cs.rsum += dR; if (S.seg) S.seg.rsum += dR; }
          if (S.p.form && S.p.form.length) S.p.form[S.p.form.length - 1] = nr;
          const pl = S.played && S.played[S.played.length - 1]; if (pl && pl.i === S.week) pl.rating = nr;
          S.p.morale = clamp(S.p.morale + dR * 2.5, 0, 100);
          if (!nat) S.p.trust = clamp(S.p.trust + dR * 3.2, 0, 100);
          if (dR > 0) { const x = Math.round(dR * 9); I.gainXP(x); report.xp += x; }
          if (!report.motm && nr >= 7.8 && report.outcome >= 0) {
            report.motm = true;
            if (!nat) { if (S.ss) S.ss.motm++; if (S.cs) S.cs.motm++; if (S.seg) S.seg.motm++; }
            if (pl && pl.i === S.week) pl.motm = true;
          }
        }
      }
      // ---- hedefleri değerlendir
      const data = { cnt, conceded, outcome: report.outcome, rating: report.rating, motm: report.motm };
      const nat = !!report.fx.nat, sub = report.role === 'sub';
      let xp = 0, trust = 0, morale = 0, fame = 0, done = 0, keyFail = false;
      const rows = cur.list.map(o => {
        const e = evalObj(o, data);
        const rw = { xp: 0, trust: 0, morale: 0 };
        if (e.ok) {
          rw.xp = 18 + 14 * o.d; rw.trust = nat ? 0 : r1((1 + 0.6 * o.d) * (sub ? 0.7 : 1)); rw.morale = r1(1 + 0.5 * o.d);
          done++;
        } else if (o.key) {
          keyFail = true; rw.trust = nat ? 0 : -r1((1.2 + 0.6 * o.d) * (sub ? 0.7 : 1)); rw.morale = -r1(1.5 + 0.5 * o.d);
        } else rw.morale = -0.5;
        xp += rw.xp; trust += rw.trust; morale += rw.morale;
        return { k: o.k, n: o.n, key: !!o.key, ko: !!o.ko, d: o.d, txt: objText(o), icon: (DEFS[o.k] || {}).icon || '•', ok: e.ok, v: e.v, rw };
      });
      const all = done === rows.length && rows.length >= 2;
      if (all) { xp += 25; fame = 0.6; morale += 1.5; }
      if (report.simulated) xp = Math.round(xp * 0.7);
      xp = Math.round(xp);
      if (xp > 0) I.gainXP(xp);
      report.xp += xp;
      S.p.trust = clamp(S.p.trust + trust, 0, 100);
      S.p.morale = clamp(S.p.morale + morale, 0, 100);
      S.p.fame = clamp(S.p.fame + fame, 0, 100);
      const out = { rows, done, total: rows.length, xp, trust: r1(trust), morale: r1(morale), fame, all, keyFail,
        played: !!live, live: liveFinal, core, rating: report.rating, quote: cur.quote, simulated: !!report.simulated, moments: !!(ext && ext.cxmom) };
      report.cxobj = out;
      // sezon karnesi
      if (!s.ss || s.ss.season !== S.season) s.ss = { season: S.season, done: 0, total: 0, matches: 0, perfect: 0, keyFail: 0 };
      s.ss.done += done; s.ss.total += rows.length; s.ss.matches++; if (all) s.ss.perfect++; if (keyFail) s.ss.keyFail++;
      s.last = { season: S.season, wk: S.week, done, total: rows.length, all, keyFail, opp: I.clubName(side === 0 ? report.fx.a : report.fx.h), rows: rows.map(r => ({ icon: r.icon, txt: r.txt, ok: r.ok, key: r.key })) };
      s.cur = null;
      // hocadan kısa not (yalnızca kayda değer durumlarda)
      if (!nat && keyFail && rows[0] && !report.simulated) {
        I.msg('manager', 'Hoca: "Senden beklediğim bu değildi"', `${rows[0].txt} — maç öncesi senden tek isteğim buydu. Olmadı.\n\nHoca güvenin ${Math.abs(rows[0].rw.trust)} puan düştü. Antrenmanda ve sıradaki maçta toparlanmanı bekliyorum.`, { icon: '🧑‍💼', fold: true });
      } else if (!nat && all && rows.length >= 3) {
        I.msg('manager', 'Hoca: "Tam istediğim gibi"', `Maç öncesi verdiğim ${rows.length} hedefin hepsini tamamladın. Böyle oyunculara takımda her zaman yer var.\n\n+${xp} XP · hoca güveni +${r1(trust)}`, { icon: '🧑‍💼', fold: true });
      }
    },
  });

  // ================================================================ MAÇ İÇİ KANCALAR + HUD
  function attachHooks(spec, cur, u) {
    const S = I.S(); const pos = S.p.pos, sub = u.role === 'sub';
    const M = { L: null, el: null, dirty: true, lastKick: null, shownR: null, arrowT: 0 };
    const C = () => TP.C || { FW: 600, GH: 84 };
    const progress = (ctx) => {
      const mo = ctx.spec && ctx.spec.cxMoment;
      if (mo) return clamp((mo.min || 0) / 90, 0, 1);
      const sim = ctx.sim; const tot = Math.max(1, (ctx.spec.time || 180) * 60);
      const e = sim && sim.timeLeft >= 0 ? clamp(1 - sim.timeLeft / tot, 0, 1) : 1;
      return sub ? (60 + 30 * e) / 90 : e;
    };
    TP.Career.addHook(spec, 'onStart', (ctx) => {
      const carry = ctx.spec && ctx.spec.cxCarry;
      M.L = carry && carry.L ? copyLive(carry.L) : newLive();
      M.shownR = r1(M.L.r);
      if (HAS_DOM && ctx.hud) {
        injectCss();
        const el = document.createElement('div'); el.className = 'cxobj-hud';
        el.innerHTML = `<div class="cxobj-rt"><span class="cxobj-rl">MAÇ NOTU</span><span class="cxobj-rv"></span><i class="cxobj-ar"></i></div><div class="cxobj-ol"></div>`;
        ctx.hud.appendChild(el); M.el = el;
        M.dirty = true; draw(ctx);
      }
    });
    TP.Career.addHook(spec, 'onEvent', (ctx, e) => {
      const sim = ctx.sim; if (!sim || !M.L || !e) return;
      const P = sim.players, me = ctx.meIdx, side = ctx.side, L = M.L;
      const p = progress(ctx);
      const kick = { kick: 1, power: 1, curve: 1, perfect: 1, rocket: 1, tikishot: 1 }[e.k];
      if (kick && e.pi != null && P[e.pi]) {
        const last = M.lastKick;
        if (last && !last.manualPass && last.pi === me && e.pi !== me && sim.tick - last.tk < 240) {
          if (P[e.pi].team === side) bump(L, 'pass', pos, p);
          else if (!last.shot) bump(L, 'turnover', pos, p);
        }
        let shot = false;
        if (e.pi === me) {
          L.idle = 0;
          const c = C(), atk = side === 0 ? 1 : -1, b = sim.ball;
          if (!e.manualPass && e.nx * atk > 0.45 && b.x * atk > c.FW * 0.15) {
            shot = true;
            // isabet: topun yolu kale ağzını kesiyor mu (kabaca, sürtünme payıyla menzil kontrolü)
            const vx = b.vx, vy = b.vy, gx = atk * c.FW;
            let on = false;
            if (vx * atk > 0.2) {
              const t = (gx - b.x) / vx, yAt = b.y + vy * t, dist = Math.hypot(gx - b.x, yAt - b.y);
              on = Math.abs(yAt) < c.GH + 6 && dist < Math.hypot(vx, vy) * 75;
            }
            bump(L, on ? 'sot' : 'shot', pos, p);
          }
        }
        M.lastKick = { pi: e.pi, tk: sim.tick, shot, manualPass: e.manualPass };
        M.dirty = true;
      } else if (e.k === 'passresult' && e.pi === me) {
        bump(L, e.complete ? 'pass' : 'turnover', pos, p); M.dirty = true;
      } else if (e.k === 'tackle' && e.pi === me) { bump(L, 'tackle', pos, p); M.dirty = true; }
      else if (e.k === 'dizzy' && e.pi === me) { bump(L, 'dizzy', pos, p); M.dirty = true; }
      else if (e.k === 'goal') {
        if (e.team === side) {
          if (!e.own && e.pi === me) bump(L, 'goal', pos, p);
          else if (!e.own && e.assist === me) bump(L, 'assist', pos, p);
          else bump(L, 'team', pos, p);
        } else if (e.own && e.pi === me) bump(L, 'own', pos, p);
        else bump(L, 'conc', pos, p);
        M.lastKick = null; M.dirty = true;
      }
    });
    TP.Career.addHook(spec, 'onTick', (ctx) => {
      const sim = ctx.sim; if (!sim || !M.L) return;
      if (sim.phase === 'play' && !(ctx.spec && ctx.spec.cxMoment)) {
        // uzun süre oyuna karışmayan oyuncunun notu yavaşça düşer (FC'deki gibi)
        M.L.idle = (M.L.idle || 0) + 1;
        if (M.L.idle > 1500 && M.L.idle % 600 === 0 && M.L.r > 5.6) { M.L.r = Math.max(5.6, M.L.r - 0.05); M.dirty = true; }
      }
      if (M.dirty && sim.tick % 4 === 0) draw(ctx);
    });
    TP.Career.addHook(spec, 'onEnd', (ctx) => {
      if (!M.L) return;
      ctx.data = ctx.data || {};
      ctx.data.cxobj = { v: 1, L: { r: M.L.r, cnt: Object.assign({}, M.L.cnt) } };
    });
    function draw(ctx) {
      M.dirty = false;
      if (!M.el) return;
      const L = M.L, r = r1(L.r);
      const rv = M.el.querySelector('.cxobj-rv'), ar = M.el.querySelector('.cxobj-ar'), ol = M.el.querySelector('.cxobj-ol');
      if (rv.textContent !== r.toFixed(1)) {
        rv.textContent = r.toFixed(1); rv.style.color = rCol(r);
        if (M.shownR != null && r !== M.shownR) {
          const up = r > M.shownR;
          ar.textContent = up ? '▲' : '▼';
          ar.className = 'cxobj-ar'; rv.classList.remove('pop'); void ar.offsetWidth;
          ar.className = 'cxobj-ar ' + (up ? 'up' : 'dn'); rv.classList.add('pop');
        }
        M.shownR = r;
      }
      const sim = ctx.sim;
      ol.innerHTML = cur.list.map(o => {
        const s = liveStatus(o, L, sim && sim.score, ctx.side);
        return `<div class="cxobj-o ${s.st}${o.key ? ' key' : ''}"><i>${s.st === 'done' ? '✓' : s.st === 'fail' ? '✗' : o.key ? '!' : '•'}</i><span>${esc(objText(o))}</span><b>${esc(s.v)}</b></div>`;
      }).join('');
    }
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ================================================================ STİL
  function injectCss() {
    if (!HAS_DOM || document.getElementById('cxobj-style')) return;
    const s = document.createElement('style'); s.id = 'cxobj-style';
    s.textContent = `
.career-hud > .cxobj-hud { width: 212px; padding: 8px 11px 7px; font-family: Rubik, system-ui, sans-serif; }
.cxobj-rt { display: flex; align-items: center; gap: 8px; padding-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.12); }
.cxobj-rl { font-size: 10px; font-weight: 900; letter-spacing: 1.8px; color: rgba(255,255,255,0.6); flex: 1; }
.cxobj-rv { font-size: 26px; font-weight: 900; line-height: 1; font-variant-numeric: tabular-nums; display: inline-block; }
.cxobj-rv.pop { animation: cxobjPop .35s ease-out; }
.cxobj-ar { font-style: normal; font-size: 12px; width: 12px; text-align: center; opacity: 0; }
.cxobj-ar.up { color: #3ee3b4; animation: cxobjUp 1.5s ease-out forwards; }
.cxobj-ar.dn { color: #ff6b6b; animation: cxobjDn 1.5s ease-out forwards; }
@keyframes cxobjPop { 0% { transform: scale(1); } 40% { transform: scale(1.2); } 100% { transform: scale(1); } }
@keyframes cxobjUp { 0% { opacity: 0; transform: translateY(7px); } 18% { opacity: 1; transform: translateY(0); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-5px); } }
@keyframes cxobjDn { 0% { opacity: 0; transform: translateY(-7px); } 18% { opacity: 1; transform: translateY(0); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(5px); } }
.cxobj-ol { display: flex; flex-direction: column; }
.cxobj-o { display: grid; grid-template-columns: 14px 1fr auto; gap: 6px; align-items: center; font-size: 12px; font-weight: 600; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.08); color: rgba(255,255,255,0.88); }
.cxobj-o:last-child { border-bottom: 0; padding-bottom: 0; }
.cxobj-o i { font-style: normal; font-weight: 900; font-size: 11px; color: rgba(255,255,255,0.45); text-align: center; }
.cxobj-o.key i { color: #ffd23f; }
.cxobj-o b { font-weight: 800; font-size: 11px; color: rgba(255,255,255,0.7); font-variant-numeric: tabular-nums; }
.cxobj-o.done { color: #3ee3b4; } .cxobj-o.done i, .cxobj-o.done b { color: #3ee3b4; }
.cxobj-o.fail { color: rgba(255,255,255,0.45); text-decoration: line-through; } .cxobj-o.fail i, .cxobj-o.fail b { color: #ff6b6b; text-decoration: none; }
.cxobj-o.on b { color: #9be15d; } .cxobj-o.risk b { color: #ff6b6b; }
#careerScreen .cxobj-card .ka-h small { margin-left: auto; font-weight: 800; letter-spacing: 1px; color: rgba(var(--ka-wrgb),0.55); }
#careerScreen .cxobj-q { margin: 0 0 8px; font-size: 13px; font-style: italic; color: rgba(var(--ka-wrgb),0.75); }
#careerScreen .cxobj-q b { font-style: normal; font-weight: 800; color: var(--ka-ink); }
#careerScreen .cxobj-list { display: flex; flex-direction: column; }
#careerScreen .cxobj-row { display: grid; grid-template-columns: 26px 1fr auto; gap: 10px; align-items: center; padding: 8px 2px; border-top: 1px solid rgba(var(--ka-wrgb),0.12); font-size: 14px; font-weight: 600; }
#careerScreen .cxobj-row:first-child { border-top: 0; }
#careerScreen .cxobj-row > span:first-child { font-size: 17px; text-align: center; }
#careerScreen .cxobj-row em { font-style: normal; display: inline-block; margin-left: 8px; padding: 1px 6px; border-radius: 6px; font-size: 10px; font-weight: 900; letter-spacing: 1px; border: 1px solid rgba(var(--e-acc-rgb, 239,127,26),0.6); color: var(--ka-acc-t); vertical-align: 1px; }
#careerScreen .cxobj-row small { display: block; font-size: 12px; font-weight: 600; color: rgba(var(--ka-wrgb),0.55); }
#careerScreen .cxobj-row .cxobj-res { text-align: right; font-weight: 800; font-size: 13px; white-space: nowrap; }
#careerScreen .cxobj-row .cxobj-res b { display: block; font-size: 15px; }
#careerScreen .cxobj-row.ok .cxobj-res b { color: var(--ka-green-t); } #careerScreen .cxobj-row.no .cxobj-res b { color: var(--ka-red); }
#careerScreen .cxobj-row .cxobj-res small { font-size: 11px; }
#careerScreen .cxobj-pm { width: 100%; margin-top: 4px; padding: 8px 10px 4px; border-radius: 12px; border: 1px solid rgba(var(--ka-wrgb),0.12); background: var(--ka-sunk); text-align: left; }
#careerScreen .cxobj-pm .ka-lbl { margin: 0 0 4px; display: flex; justify-content: space-between; }
#careerScreen .cxobj-pm .cxobj-row { padding: 6px 2px; font-size: 13px; }
#careerScreen .cxobj-pm .cxobj-row > span:first-child { font-size: 15px; }
#careerScreen .cxobj-sum { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
#careerScreen .cxobj-rate { display: flex; align-items: baseline; gap: 6px; }
`;
    document.head.appendChild(s);
  }

  // ================================================================ ARAYÜZ
  if (TP.CareerUI && TP.CareerUI.ext && HAS_DOM) {
    const UI = TP.CareerUI, X = UI.ext;
    const dec = (v) => String(v).replace('.', ',');
    const rewardTxt = (o) => {
      const p = [];
      if (o.ok) { p.push(`+${o.rw.xp} XP`); if (o.rw.trust) p.push(`Güven +${dec(o.rw.trust)}`); }
      else if (o.key) { if (o.rw.trust) p.push(`Güven ${dec(o.rw.trust)}`); p.push(`Moral ${dec(o.rw.morale)}`); }
      return p.join(' · ');
    };
    const potential = (o, sub, nat) => {
      const xp = 18 + 14 * o.d, tr = nat ? 0 : r1((1 + 0.6 * o.d) * (sub ? 0.7 : 1));
      return `+${xp} XP${tr ? ` · Güven +${String(tr).replace('.', ',')}` : ''}`;
    };
    function listHtml(cur, u) {
      const nat = !!(u.fx && u.fx.nat), sub = u.role === 'sub';
      return `<div class="cxobj-list">${cur.list.map(o => `<div class="cxobj-row"><span>${(DEFS[o.k] || {}).icon || '•'}</span>
        <div>${esc(objText(o))}${o.key ? '<em>ÖNCELİK</em>' : ''}<small>${'★'.repeat(o.d)}${'☆'.repeat(3 - o.d)} · ${esc(potential(o, sub, nat))}</small></div><span></span></div>`).join('')}</div>`;
    }
    function seasonLine() {
      const s = st(), S = I.S(); if (!s || !s.ss || s.ss.season !== S.season || !s.ss.total) return '';
      return `<span class="ka-pill">Sezon: ${s.ss.done}/${s.ss.total} hedef</span>${s.ss.perfect ? `<span class="ka-pill g">${s.ss.perfect} kusursuz maç</span>` : ''}`;
    }
    // ---- ana sayfa
    X.slot('home', (ctx) => {
      injectCss();
      const u = ctx.u || CR.upcoming();
      if (plays(u)) {
        const cur = ensure(u); if (!cur) return '';
        const opp = oppOf(u);
        return `<section class="ka-card cxobj-card"><div class="ka-h">MAÇ HEDEFLERİ <small>vs ${esc(opp ? opp.name : '')}</small></div>
          <p class="cxobj-q">🧑‍💼 <b>Hoca:</b> "${esc(cur.quote)}"</p>${listHtml(cur, u)}
          <div class="cxobj-sum">${seasonLine()}<span class="ka-pill">Kilit hedef kaçarsa: güven ve moral düşer</span></div></section>`;
      }
      const s = st(), S = I.S();
      if (s && s.last && s.last.season === S.season) {
        const l = s.last;
        return `<section class="ka-card cxobj-card"><div class="ka-h">SON MAÇ HEDEFLERİ <small>vs ${esc(l.opp)} · ${l.done}/${l.total}</small></div>
          <div class="cxobj-list">${l.rows.map(r => `<div class="cxobj-row ${r.ok ? 'ok' : 'no'}"><span>${r.icon}</span><div>${esc(r.txt)}${r.key ? '<em>ÖNCELİK</em>' : ''}</div><span class="cxobj-res"><b>${r.ok ? '✓' : '✗'}</b></span></div>`).join('')}</div>
          <div class="cxobj-sum">${seasonLine()}</div></section>`;
      }
      return '';
    });
    // ---- maç önü
    X.slot('matchGoals', (ctx) => {
      injectCss();
      const u = ctx.u; if (!ctx.plays || !plays(u)) return '';
      const cur = ensure(u); if (!cur) return '';
      if (ctx.expanded) {
        // maç önü: hocanın sözü + hedef listesi. Kutusuz düz satırlar; altındaki oyun modu butonlarıyla karışmasın
        const sub = u.role === 'sub', nat = !!u.fx.nat;
        const icon = (k) => TP.Icons && TP.Icons.markup ? TP.Icons.markup(GOAL_ICON[k] || 'target') : (DEFS[k]?.icon || '•');
        const hasKey = cur.list.some(o => o.key);
        return `<section class="ka-pmg" aria-label="Hocanın hedefleri">
          <div class="ka-pmg-coach">${TP.Icons && TP.Icons.markup ? TP.Icons.markup('coach') : ''}<p><small>Hocanın hedefleri</small>"${esc(cur.quote)}"</p></div>
          <ul class="ka-pmg-list">${cur.list.map(o => `<li class="ka-pmg-it${o.key ? ' key' : ''}">
            <span class="ka-pmg-ic" aria-hidden="true">${icon(o.k)}</span>
            <span class="ka-pmg-tx"><b>${esc(objText(o))}</b>${o.key ? '<em title="Öncelikli hedef kaçarsa hocanın güveni ve moralin düşer.">Öncelik</em>' : ''}
            <small><span class="ka-pmg-d" title="Zorluk ${o.d}/3" aria-label="Zorluk ${o.d}/3">${'<i class="on">★</i>'.repeat(o.d)}${'<i>☆</i>'.repeat(3 - o.d)}</span>${potential(o, sub, nat).split(' · ').map((t, i) => `<span class="${i ? '' : 'xp'}">${esc(t)}</span>`).join('')}</small></span></li>`).join('')}</ul>
          ${hasKey ? '<p class="ka-pmg-note">Öncelikli hedef kaçarsa hocanın güveni ve moralin düşer.</p>' : ''}</section>`;
      }
      return `<div class="ka-pm-goals" aria-label="Hocanın hedefleri">${cur.list.map(o => `<details>
        <summary title="${esc(objText(o))}" aria-label="${esc(objText(o))}">${DEFS[o.k]?.icon || '•'}</summary>
        <small>${esc(objText(o))} · +${18 + 14 * o.d} XP</small></details>`).join('')}</div>`;
    });
    // ---- maç sonu
    X.slot('postGoals', (ctx) => {
      injectCss();
      const o = ctx.m && ctx.m.cxobj; if (!o) return '';
      const head = o.all ? '<span class="ka-pill g">Kusursuz</span>' : o.keyFail ? '<span class="ka-pill red">Öncelik kaçtı</span>' : '';
      return `<div class="cxobj-list">${o.rows.map(r => `<div class="cxobj-row ${r.ok ? 'ok' : 'no'}"><span>${r.icon}</span>
          <div>${esc(r.txt)}${r.key ? '<em>ÖNCELİK</em>' : ''}<small>${esc(r.v)}</small></div>
          <span class="cxobj-res"><b>${r.ok ? '✓' : '✗'}</b><small>${esc(rewardTxt(r))}</small></span></div>`).join('')}</div>
        <div class="cxobj-sum"><span class="ka-pill">${o.done}/${o.total} tamamlandı</span>${head}</div>`;
    });
  }

  TP.CxObj = { newLive, copyLive, bump, finalLive, objectivesFor: (u) => ensure(u), rCol, rCls };
})();
