// cx_moments — ÖNEMLİ ANLAR (FC "Big Moments") kariyer eklentisi
//
// Kariyer ayarı: "Maç modu: Tam maç / Önemli anlar". Önemli anlar modunda oyuncu maçın tamamı yerine 2-4 kısa senaryo oynar
// (yedekse yalnızca 60. dakikadan sonra); maçın geri kalanı simüle edilir. Her an kendi App maçıdır (setup kancasıyla oyuncu/top/skor/süre
// yerleştirilir, an çözülünce ctx.end()). Anlar arasında "anlar" ekranı (cxMoments görünümü): skor, dakika, maçın akışı.
// Son anda tüm anlar + simülasyon tek bir App sonucu gibi birleştirilir → TP.CareerUI.afterWeek(TP.Career.finishWeek(sonuç)).
// Durum: S.ext.cxmom = { mode: 'full'|'moments', sess: {…yarım kalmış anlar oturumu} }
// Dışa açık (test için): TP.CxMoments = { mode, setMode, build, session, autoResolveAll, result, momentSpec }
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};
  if (!TP.Career || !TP.Career.use) return;
  const CR = TP.Career, I = CR._int;
  const ID = 'cxmom';
  const HAS_DOM = typeof document !== 'undefined' && !!document.createElement;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const rnd = () => I.rnd();
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  function poisson(l) { l = Math.max(0.02, l); const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd(); } while (p > L && k < 20); return k - 1; }
  function wpick(list) { let t = 0; for (const [, w] of list) t += w; let r = rnd() * t; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[list.length - 1][0]; }
  const st = () => CR.ext(ID);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ================================================================ AYAR
  function mode() { const s = st(); return s && s.mode === 'moments' ? 'moments' : 'full'; }
  function setMode(m) { const s = st(); if (!s) return; s.mode = m === 'moments' ? 'moments' : 'full'; try { I.save(); } catch (e) {} }

  // ================================================================ OTURUM
  const plays = (u) => !!(u && u.fx && (u.role === 'start' || u.role === 'sub'));
  function fxKey(u) { const S = I.S(); return `${S.season}:${S.week}:${u.fx.h}:${u.fx.a}:${u.role}`; }
  // geçerli (bu haftaya ait) oturum ya da null
  function session() {
    const s = st(); if (!s || !s.sess) return null;
    const u = CR.upcoming();
    if (!plays(u) || s.sess.key !== fxKey(u)) { s.sess = null; return null; }
    return s.sess;
  }
  function ratingsOf(fx) {
    if (fx.nat) return { hr: I.nation(fx.h).rating, ar: I.nation(fx.a).rating };
    const r = I.fxRatings(fx); return { hr: r.hr, ar: r.ar };
  }
  const lam = (a, b, fmt) => (fmt <= 3 ? 1.55 : fmt === 4 ? 1.45 : 1.35) * Math.exp((a - b) / 15);
  const POS_SHARE = { FW: [0.46, 0.26], MF: [0.26, 0.40], DF: [0.12, 0.16] };
  const WINDOWS = {
    start: { 2: [[28, 52], [76, 88]], 3: [[14, 34], [50, 70], [79, 89]], 4: [[11, 26], [33, 44], [57, 72], [80, 89]] },
    sub: { 2: [[63, 74], [80, 89]], 3: [[62, 69], [73, 80], [84, 89]] },
  };

  function build() {
    const S = I.S(), u = CR.upcoming();
    if (!plays(u)) return null;
    const spec0 = CR.matchSpec(); if (!spec0) return null; // yedekse S.cur.startScore burada belirlenir
    const fx = u.fx, side = u.meSide, sub = u.role === 'sub', fmt = fx.fmt || 5, pos = S.p.pos;
    const R = ratingsOf(fx);
    const myR = side === 0 ? R.hr : R.ar, opR = side === 0 ? R.ar : R.hr;
    const eff = myR + (I.ovr() - myR) / fmt * 1.25;
    const startMin = sub ? 60 : 0;
    // an dakikaları
    const n = sub ? (rnd() < 0.4 ? 3 : 2) : wpick([[2, 0.2], [3, 0.5], [4, 0.3]]);
    const wins = (sub ? WINDOWS.sub : WINDOWS.start)[n];
    const moments = wins.map(([a, b]) => ({ min: ri(a, b), type: null, res: null }));
    const busy = new Set(); for (const m of moments) { busy.add(m.min); busy.add(m.min + 1); busy.add(m.min - 1); }
    const freeMin = (a, b) => { for (let k = 0; k < 30; k++) { const m = ri(a, b); if (!busy.has(m)) return m; } return ri(a, b); };
    const events = [];
    if (sub) {
      const ss = (S.cur && S.cur.startScore) || [0, 0];
      for (const t of [0, 1]) for (let k = 0; k < ss[t]; k++) events.push({ min: ri(3, 58), t, src: 'sim' });
    }
    // simüle edilen bölüm: kritik pozisyonlar anlara ayrıldığı için gol beklentisi ~%70
    const span = (90 - startMin) / 90;
    const hE = side === 0 ? eff : opR, aE = side === 0 ? opR : eff;
    const gH = poisson((lam(hE, aE, fmt) + 0.12) * span * 0.7), gA = poisson(lam(aE, hE, fmt) * span * 0.7);
    const [gS, aS] = POS_SHARE[pos] || POS_SHARE.MF;
    const fmtF = Math.pow(3 / fmt, 0.55);
    for (const [t, g] of [[0, gH], [1, gA]]) for (let k = 0; k < g; k++) {
      const ev = { min: freeMin(startMin + 2, 90), t, src: 'sim' };
      if (t === side) { const x = rnd(); if (x < gS * fmtF * 0.45) ev.who = 'me'; else if (x < (gS + aS) * fmtF * 0.45) ev.who = 'ast'; }
      events.push(ev);
    }
    events.sort((a, b) => a.min - b.min);
    // arka plan katkısı (simüle edilen dakikalardaki pas/top kapma)
    const frac = sub ? 0.33 : 1;
    const bg = {
      passes: poisson((pos === 'MF' ? 5.5 : pos === 'DF' ? 3.8 : 2.8) * (sub ? 0.42 : 1)),
      tackles: poisson((pos === 'DF' ? 2.8 : pos === 'MF' ? 1.6 : 0.6) * (sub ? 0.42 : 1)),
      shots: poisson((pos === 'FW' ? 1.0 : pos === 'MF' ? 0.6 : 0.2) * frac),
      touches: poisson(8 * frac),
    };
    const sess = { v: 1, key: fxKey(u), side, sub, pos, fmt, startMin, allowDraw: !!fx.allowDraw, myR, opR, ovr: I.ovr(),
      moments, events, idx: 0, me: blankMe(), bg, carry: null, ext: {}, lastLine: null };
    st().sess = sess;
    try { I.save(); } catch (e) {}
    return sess;
  }
  function blankMe() { return { goals: 0, assists: 0, shots: 0, passes: 0, tackles: 0, touches: 0, ownGoals: 0, dizzied: 0 }; }
  const scoreBefore = (s, m) => { const sc = [0, 0]; for (const e of s.events) if (e.min < m) sc[e.t]++; return sc; };
  const scoreAll = (s) => scoreBefore(s, 999);

  // ================================================================ SENARYOLAR
  const DUR = { counter: 40, edge: 35, oneonone: 30, hold: 55, defend: 40 };
  const ATTACK = { counter: 1, edge: 1, oneonone: 1 };
  function pickType(s, i) {
    const mo = s.moments[i], sc = scoreBefore(s, mo.min), d = sc[s.side] - sc[1 - s.side];
    const used = {}; for (let k = 0; k < i; k++) if (s.moments[k].type) used[s.moments[k].type] = (used[s.moments[k].type] || 0) + 1;
    const pos = s.pos, last = i === s.moments.length - 1;
    const W8 = (list) => wpick(list.map(([k, w]) => [k, w * (used[k] ? 0.3 : 1)]));
    if (mo.min >= 80 && d > 0) return rnd() < 0.75 ? 'hold' : 'counter';
    if (pos === 'DF' && last && !used.defend) return 'defend';
    if (mo.min >= 80 && d === 0) return pos === 'DF' ? W8([['defend', 1], ['edge', 1]]) : W8([['edge', 1.2], ['counter', 1], ['oneonone', 0.8]]);
    if (mo.min >= 70 && d < 0) return pos === 'DF' ? W8([['edge', 1], ['defend', 1]]) : W8([['counter', 1.2], ['edge', 1], ['oneonone', 0.8]]);
    const base = { FW: [['counter', 3], ['edge', 2], ['oneonone', 2], ['defend', 0.3]], MF: [['counter', 2], ['edge', 3], ['oneonone', 1], ['defend', 1.5]], DF: [['defend', 4], ['edge', 1.5], ['counter', 0.5]] }[pos];
    return W8(base || [['counter', 1]]);
  }
  function scoreTxt(d) { return d < 0 ? `${-d} farkla gerideyiz` : d > 0 ? `${d} farkla öndeyiz` : 'skor eşit'; }
  function describe(s, i) {
    const mo = s.moments[i], sc = scoreBefore(s, mo.min), d = sc[s.side] - sc[1 - s.side], m = mo.min;
    const T = mo.type;
    let title = '', desc = '', goal = '';
    switch (T) {
      case 'counter':
        title = 'KONTRA ATAK'; goal = 'Golü bul';
        desc = d < 0 && m >= 70 ? 'Geri dönüş için büyük fırsat! Top orta sahada kapıldı, kontra atak — top sende.'
          : d > 0 ? 'Rakip öne yığıldı, arkası bomboş. Kontra atak — farkı açma zamanı!'
          : 'Top orta sahada kapıldı. Kontra atak, top sende! Dengeyi bozacak an bu olabilir.';
        break;
      case 'edge':
        if (s.pos === 'DF') { title = 'KORNER SONRASI'; desc = 'Korner sonrası seken top ceza sahası önünde sana düştü. Vur ya da kanada çevir!'; }
        else {
          title = 'CEZA SAHASI ÖNÜ';
          desc = d === 0 && m >= 80 ? `${m}. dakika, skor eşit. Ceza sahası dışında top sende — galibiyet golü için belki de son şans!`
            : d < 0 ? 'Top ceza sahası dışında sana geldi. Tek bir şut her şeyi değiştirebilir!'
            : 'Ceza yayının önünde top sende. Şut mu, pas mı? Karar senin.';
        }
        goal = 'Golü bul'; break;
      case 'oneonone':
        title = 'KALECİYLE KARŞI KARŞIYA'; goal = 'Golü bul';
        desc = 'Ara pasıyla savunmanın arkasına sarktın. Önünde sadece kaleci var — soğukkanlı ol!'; break;
      case 'hold':
        title = 'SON DAKİKALAR: ÖNDE BİTİR'; goal = 'Gol yeme';
        desc = `Rakip tüm oyuncularıyla yüklendi. ${DUR.hold} saniye dayan, skoru koru! Topu ayağında tutmak da bir savunmadır.`; break;
      case 'defend':
        title = 'SAVUNMA: KONTRAYI DURDUR'; goal = 'Topu kazan';
        desc = d < 0 ? 'Bir gol daha yersek iş biter! Rakip kontraya çıktı — durdur.'
          : d > 0 ? 'Rakip hızlı çıktı, savunma dengesiz. Önümüzdeki skoru koru: topu kap ya da uzaklaştır!'
          : 'Rakip hızlı çıktı, savunma dengesiz! Topu kap ya da uzaklaştır.';
        break;
    }
    return { title, desc, goal, d, sc };
  }
  function ensureType(s, i) {
    const mo = s.moments[i]; if (!mo || mo.type) return mo;
    mo.type = pickType(s, i); mo.dur = DUR[mo.type] || 35;
    const ds = describe(s, i); mo.title = ds.title; mo.desc = ds.desc; mo.goal = ds.goal;
    try { I.save(); } catch (e) {}
    return mo;
  }
  const OUT = {
    goal: ['GOL!', 'g'], conceded: ['Gol yedik', 'red'], lost: ['Top kaybedildi', ''], saved: ['Kaleci kurtardı', ''], timeout: ['Pozisyon dağıldı', ''],
    held: ['Skor korundu', 'g'], stopped: ['Top kazanıldı', 'g'], cleared: ['Tehlike uzaklaştırıldı', 'g'], skip: ['Yarıda bırakıldı', ''],
  };
  const LINE = {
    goal: (who) => who === 'me' ? 'GOOOL! Anı sonuna kadar değerlendirdin, stat ayağa kalktı!' : who === 'ast' ? 'GOL! Senin pasınla geldi, ne görüş!' : 'GOL! Takım arkadaşın son noktayı koydu!',
    conceded: () => 'Ve gol… Rakip bu pozisyonu affetmedi.',
    lost: () => 'Top rakipte. Atak sonuçsuz kaldı.',
    saved: () => 'Kaleci geçit vermedi! Büyük kurtarış.',
    timeout: () => 'Zaman doldu, pozisyon dağıldı.',
    held: () => 'Dayandık! Skor korundu, tribünler ayakta.',
    stopped: () => 'Müthiş müdahale! Top kazanıldı, tehlike geçti.',
    cleared: () => 'Top uzaklaştırıldı, tehlike savuşturuldu.',
    skip: () => 'An yarıda bırakıldı.',
  };

  // ---------------------------------------------------------------- oynanabilir an (App spec)
  function momentSpec(s, i) {
    const mo = ensureType(s, i); if (!mo) return null;
    const spec = CR.matchSpec(); if (!spec) return null;
    const sc = scoreBefore(s, mo.min);
    spec.time = mo.dur; spec.allowDraw = true; spec.startScore = sc.slice();
    spec.title = `${mo.min}' · ${mo.title}`;
    spec.cxMoment = { min: mo.min, type: mo.type, i, n: s.moments.length };
    spec.cxCarry = s.carry || null;
    attachMomentHooks(spec, s, mo, sc);
    return spec;
  }
  function attachMomentHooks(spec, s, mo, sc0) {
    const M = { endAt: -1, res: null, ourT: 0, oppT: 0, t: 0, scorer: null, el: null };
    const T = mo.type;
    CR.addHook(spec, 'setup', (sim, ctx) => place(sim, ctx, mo, sc0));
    CR.addHook(spec, 'botTweak', (bots, sim, ctx) => {
      if (T !== 'oneonone') return;
      const opps = sim.players.filter(p => p.team !== ctx.side);
      if (opps.length >= 4) return; // zaten kalecisi var
      const gk = opps.slice().sort((a, b) => Math.abs(a.x - (ctx.side === 0 ? 1 : -1) * TP.C.FW) - Math.abs(b.x - (ctx.side === 0 ? 1 : -1) * TP.C.FW))[0];
      if (gk && bots[gk.i]) bots[gk.i].forceKeeper = true;
    });
    CR.addHook(spec, 'onStart', (ctx) => {
      if (HAS_DOM && ctx.hud) {
        injectCss();
        const el = document.createElement('div'); el.className = 'cxmom-hud';
        el.innerHTML = `<small>⚡ ÖNEMLİ AN ${(s.moments.indexOf(mo) + 1)}/${s.moments.length} · ${mo.min}'</small><b>${esc(mo.title)}</b><span>Hedef: ${esc(mo.goal)}</span>`;
        ctx.hud.insertBefore(el, ctx.hud.firstChild); M.el = el;
      }
      setTimeout(() => { try { ctx.spiker(mo.desc, 4200, true); } catch (e) {} }, 60);
    });
    const finish = (res, delay) => { if (M.res) return; M.res = res; M.endAt = delay; };
    CR.addHook(spec, 'onEvent', (ctx, e) => {
      if (!e) return;
      if (e.k === 'goal') {
        // gol her şeyi geçersiz kılar (ör. "top kaybı" bekleme süresinde gelen gol)
        if (M.res === 'goal' || M.res === 'conceded') return;
        if (e.team === ctx.side) { M.scorer = !e.own && e.pi === ctx.meIdx ? 'me' : !e.own && e.assist === ctx.meIdx ? 'ast' : 'mate'; M.res = 'goal'; }
        else M.res = 'conceded';
        M.endAt = 80;
      } else if (e.k === 'catch' && ATTACK[T] && e.team !== ctx.side) finish('saved', 50);
      else if (e.k === 'end') {
        const line = LINE[M.res || (ATTACK[T] ? 'timeout' : 'held')](M.scorer);
        setTimeout(() => { try { ctx.spiker(line, 2600, true); } catch (er) {} }, 0);
      }
    });
    CR.addHook(spec, 'onTick', (ctx) => {
      const sim = ctx.sim; if (!sim || sim.phase === 'over') return;
      M.t++;
      if (M.endAt > 0) { if (--M.endAt === 0) ctx.end(); return; }
      if (M.res || sim.freeze > 0 || sim.phase !== 'play') return;
      const atk = ctx.side === 0 ? 1 : -1, X = sim.ball.x * atk, FW = TP.C.FW;
      if (sim.lastTouch === ctx.side) { M.ourT++; M.oppT = 0; } else if (sim.lastTouch >= 0) { M.oppT++; M.ourT = 0; }
      if (ATTACK[T]) {
        if (sim.lastTouch !== ctx.side && sim.lastTouch >= 0 && (M.oppT > 110 || X < -0.12 * FW)) finish('lost', 40);
      } else if (T === 'defend') {
        if (sim.lastTouch === ctx.side && (M.ourT > 80 || X > 0.05 * FW)) finish(M.ourT > 80 ? 'stopped' : 'cleared', 40);
      }
    });
    CR.addHook(spec, 'onEnd', (ctx, res) => {
      const side = ctx.side, sc = (res && res.score) || sc0;
      ctx.data = ctx.data || {};
      ctx.data.cxmom = { type: T, min: mo.min, res: M.res || (ATTACK[T] ? 'timeout' : 'held'), scorer: M.scorer,
        gf: Math.max(0, sc[side] - sc0[side]), ga: Math.max(0, sc[1 - side] - sc0[1 - side]) };
    });
  }
  // oyuncu / top / skor / süre yerleşimi
  function place(sim, ctx, mo, sc0) {
    const C = TP.C, FW = C.FW, FH = C.FH, side = ctx.side, atk = side === 0 ? 1 : -1;
    const P = sim.players, me = P[ctx.meIdx]; if (!me) return;
    const mates = P.filter(p => p.team === side && p !== me), opps = P.filter(p => p.team !== side);
    const gkO = opps.length >= 4 ? opps.reduce((a, q) => q.slot > a.slot ? q : a, opps[0]) : null;
    const gkM = mates.length + 1 >= 4 ? mates.reduce((a, q) => q.slot > a.slot ? q : a, mates[0]) : null;
    const oF = opps.filter(p => p !== gkO), mF = mates.filter(p => p !== gkM);
    const R = C.PLAYER_R || 16, BR = C.BALL_R || 10;
    // X: hücum yönünde koordinat (bizim kalemiz -FW, rakip kale +FW)
    const put = (p, X, y) => {
      if (!p) return;
      p.x = clamp(X * atk, -FW + p.r, FW - p.r); p.y = clamp(y, -FH + p.r, FH - p.r); p.vx = 0; p.vy = 0;
      p.charge = 0; p.kickReady = false; p.stun = 0; p.dash = 0; p.slow = 0; p.frz = 0; p.fly = 0;
      p.stamina = Math.max(p.stamina || 0, 0.8); p.exhausted = false;
    };
    const b = sim.ball;
    Object.assign(b, { vx: 0, vy: 0, fire: 0, spin: 0, curveT: 0, rocketT: 0, callT: 0, bomb: 0 });
    const ry = (rnd() < 0.5 ? -1 : 1) * (0.15 + rnd() * 0.25) * FH;
    let ballX = 0, ballY = 0, holder = me;
    sim.shields = []; sim.mines = []; sim.holes = []; sim.decoys = []; sim.portals = []; sim.oils = []; sim.pickups = []; sim.passCall = null;
    sim.chain = [0, 0]; sim.combo = [0, 0];
    if (gkO) put(gkO, FW - 30, 0);
    if (gkM) put(gkM, -(FW - 30), 0);
    switch (mo.type) {
      case 'counter': {
        put(me, -0.12 * FW, ry); ballX = me.x * atk + R + BR + 3; ballY = ry;
        put(oF[0], 0.42 * FW, ry * 0.3);
        put(oF[1], -0.3 * FW, ry + (ry > 0 ? -50 : 50));
        oF.slice(2).forEach((p, k) => put(p, 0.62 * FW, (k % 2 ? 1 : -1) * 0.4 * FH));
        put(mF[0], -0.18 * FW, -ry * 1.2);
        mF.slice(1).forEach((p, k) => put(p, -0.5 * FW, (k % 2 ? 1 : -1) * 0.3 * FH));
        break;
      }
      case 'edge': {
        ballX = FW - Math.max(170, 0.33 * FW); ballY = ry * 0.6;
        put(me, ballX - R - BR - 4, ballY);
        put(oF[0], FW - 0.16 * FW, ballY * 0.4 + 38);
        put(oF[1], FW - 0.16 * FW, ballY * 0.4 - 38);
        oF.slice(2).forEach((p, k) => put(p, ballX - 70 - k * 40, (k % 2 ? 1 : -1) * 0.45 * FH));
        put(mF[0], FW - 0.22 * FW, -ballY - (ballY > 0 ? 40 : -40));
        mF.slice(1).forEach((p, k) => put(p, 0.2 * FW, (k % 2 ? 1 : -1) * 0.35 * FH));
        break;
      }
      case 'oneonone': {
        ballX = FW - 0.42 * FW; ballY = ry * 0.25;
        put(me, ballX - R - BR - 4, ballY);
        let rest = oF;
        if (!gkO && oF.length) { const k = oF[oF.length - 1]; put(k, FW - 26, 0); rest = oF.slice(0, -1); }
        rest.forEach((p, k) => put(p, ballX - 120 - k * 55, ballY + (k % 2 ? 60 : -60)));
        mF.forEach((p, k) => put(p, ballX - 190 - k * 40, (k % 2 ? 1 : -1) * 0.35 * FH));
        break;
      }
      case 'hold': {
        ballX = -0.1 * FW; ballY = ry * 0.5;
        holder = oF[0] || opps[0];
        put(holder, ballX + R + BR + 4, ballY);
        oF.slice(1).forEach((p, k) => put(p, -0.32 * FW, (k % 2 ? 1 : -1) * 0.42 * FH));
        put(me, -0.42 * FW, ballY * 0.6);
        mF.forEach((p, k) => put(p, -0.62 * FW, (k % 2 ? 1 : -1) * 0.28 * FH));
        break;
      }
      case 'defend': {
        ballX = -0.2 * FW; ballY = ry * 0.6;
        holder = oF[0] || opps[0];
        put(holder, ballX + R + BR + 4, ballY);
        put(oF[1], -0.05 * FW, -ballY * 0.8);
        oF.slice(2).forEach((p, k) => put(p, 0.15 * FW, (k % 2 ? 1 : -1) * 0.35 * FH));
        put(me, -0.56 * FW, ballY * 0.5);
        put(mF[0], ballX + 120, ballY + (ballY > 0 ? -60 : 60));
        mF.slice(1).forEach((p, k) => put(p, -0.66 * FW, (k % 2 ? 1 : -1) * 0.3 * FH));
        break;
      }
    }
    b.x = clamp(ballX * atk, -FW + BR, FW - BR); b.y = clamp(ballY, -FH + BR, FH - BR);
    sim.score = sc0.slice();
    sim.timeLeft = Math.round((mo.dur || 35) * 60);
    sim.overtime = false;
    sim.phase = 'play'; sim.freeze = 70;
    sim.lastTouch = holder ? holder.team : side; sim.lastToucher = holder ? holder.i : me.i;
    sim.kickoffTeam = 1 - (holder ? holder.team : side);
    // kritik anda kartların hazır
    if (me.cd) for (let k = 0; k < me.cd.length; k++) me.cd[k] = 0;
  }

  // ---------------------------------------------------------------- sonuç işleme
  function addMe(s, me) { if (!me) return; for (const k in s.me) s.me[k] += Math.max(0, +me[k] || 0); }
  function mergeExt(dst, src) {
    for (const k in src) {
      if (k === 'cxmom' || k === 'cxobj') continue;
      const a = dst[k], b = src[k];
      if (typeof b === 'number' && typeof a === 'number') dst[k] = a + b;
      else if (Array.isArray(b) && Array.isArray(a)) dst[k] = a.concat(b);
      else if (b && typeof b === 'object' && !Array.isArray(b) && a && typeof a === 'object' && !Array.isArray(a)) mergeExt(a, b);
      else dst[k] = (b && typeof b === 'object') ? JSON.parse(JSON.stringify(b)) : b;
    }
    return dst;
  }
  // bir anın App sonucunu oturuma işle
  function applyMoment(s, res) {
    const i = s.idx, mo = s.moments[i]; if (!mo) return;
    const sc0 = scoreBefore(s, mo.min);
    if (!res) { autoResolve(s, i); s.idx++; return; }
    const d = (res.ext && res.ext.cxmom) || {};
    const sc = res.score || sc0;
    const gf = Math.max(0, (sc[s.side] | 0) - sc0[s.side]), ga = Math.max(0, (sc[1 - s.side] | 0) - sc0[1 - s.side]);
    const me = res.me || {};
    let myG = Math.min(gf, me.goals | 0), myA = Math.min(gf - myG, me.assists | 0);
    for (let k = 0; k < gf; k++) s.events.push({ min: mo.min + (k ? 1 : 0), t: s.side, src: 'mom', mi: i, who: myG-- > 0 ? 'me' : myA-- > 0 ? 'ast' : null });
    for (let k = 0; k < ga; k++) s.events.push({ min: mo.min + (k ? 1 : 0), t: 1 - s.side, src: 'mom', mi: i });
    s.events.sort((a, b) => a.min - b.min);
    const out = res.abandoned && !d.res ? 'skip' : (d.res || (gf > ga ? 'goal' : ga > gf ? 'conceded' : ATTACK[mo.type] ? 'timeout' : 'held'));
    mo.res = { out, gf, ga, scorer: d.scorer || null, played: true, me: { goals: me.goals | 0, assists: me.assists | 0, shots: me.shots | 0, tackles: me.tackles | 0, passes: me.passes | 0 } };
    addMe(s, me);
    if (res.ext) { mergeExt(s.ext, res.ext); if (res.ext.cxobj) s.carry = res.ext.cxobj; }
    s.lastLine = { i, out, txt: LINE[out] ? LINE[out](d.scorer) : '' };
    s.idx++;
  }
  // oynanmayan anı olasılıkla çöz
  function autoResolve(s, i) {
    const mo = ensureType(s, i); if (!mo || mo.res) return;
    const diff = (s.ovr - s.opR) * 0.012 + (s.myR - s.opR) * 0.006;
    let gf = 0, ga = 0, who = null, out;
    const me = blankMe();
    if (ATTACK[mo.type]) {
      const p = clamp(0.3 + diff + (mo.type === 'oneonone' ? 0.15 : 0), 0.1, 0.68);
      me.touches = 2 + ri(0, 2); me.passes = ri(0, 1);
      if (rnd() < p) {
        gf = 1; const x = rnd();
        const mineP = s.pos === 'FW' ? 0.8 : s.pos === 'MF' ? 0.6 : 0.5;
        if (x < mineP) { who = 'me'; me.goals = 1; me.shots = 1; } else if (x < mineP + 0.3) { who = 'ast'; me.assists = 1; } else who = 'mate';
        out = 'goal';
      } else { me.shots = rnd() < 0.6 ? 1 : 0; out = rnd() < 0.4 ? 'saved' : 'lost'; if (rnd() < 0.05) { ga = 1; out = 'conceded'; } }
    } else {
      const p = clamp(0.3 - diff, 0.08, 0.55);
      me.touches = ri(1, 3);
      if (rnd() < p) { ga = 1; out = 'conceded'; }
      else { out = mo.type === 'defend' ? (rnd() < 0.6 ? 'stopped' : 'cleared') : 'held'; if (out === 'stopped') me.tackles = 1; if (mo.type === 'hold' && rnd() < 0.1) { gf = 1; who = 'mate'; } }
    }
    for (let k = 0; k < gf; k++) s.events.push({ min: mo.min, t: s.side, src: 'mom', mi: i, who: who === 'me' ? 'me' : who === 'ast' ? 'ast' : null });
    for (let k = 0; k < ga; k++) s.events.push({ min: mo.min, t: 1 - s.side, src: 'mom', mi: i });
    s.events.sort((a, b) => a.min - b.min);
    mo.res = { out, gf, ga, scorer: who, played: false, me: { goals: me.goals, assists: me.assists, shots: me.shots, tackles: me.tackles, passes: me.passes } };
    addMe(s, me);
    // canlı not taşıması (objectives eklentisi varsa)
    const X = TP.CxObj;
    if (X) {
      const L = s.carry && s.carry.L ? X.copyLive(s.carry.L) : X.newLive();
      const p = mo.min / 90;
      if (gf) X.bump(L, who === 'me' ? 'goal' : who === 'ast' ? 'assist' : 'team', s.pos, p);
      if (ga) X.bump(L, 'conc', s.pos, p);
      if (me.tackles) X.bump(L, 'tackle', s.pos, p);
      if (me.shots && !me.goals) X.bump(L, 'shot', s.pos, p);
      s.carry = { v: 1, L };
    }
  }
  function autoResolveAll(s) { s = s || session(); if (!s) return; while (s.idx < s.moments.length) { autoResolve(s, s.idx); s.idx++; } try { I.save(); } catch (e) {} }
  // tüm oturumu App sonucu biçimine çevir
  function result(s) {
    s = s || session(); if (!s) return null;
    while (s.idx < s.moments.length) { autoResolve(s, s.idx); s.idx++; }
    const score = scoreAll(s);
    const me = Object.assign({}, s.me);
    // simüle edilen dakikalardaki katkı
    let bgG = 0, bgA = 0;
    const X = TP.CxObj;
    const L = X ? (s.carry && s.carry.L ? X.copyLive(s.carry.L) : X.newLive()) : null;
    for (const e of s.events) {
      if (e.src !== 'sim' || e.min < s.startMin) continue;
      const p = e.min / 90;
      if (e.t === s.side) {
        if (e.who === 'me') { bgG++; if (L) X.bump(L, 'goal', s.pos, p); }
        else if (e.who === 'ast') { bgA++; if (L) X.bump(L, 'assist', s.pos, p); }
        else if (L) X.bump(L, 'team', s.pos, p);
      } else if (L) X.bump(L, 'conc', s.pos, p);
    }
    me.goals += bgG; me.assists += bgA;
    me.passes += s.bg.passes; me.tackles += s.bg.tackles; me.shots += s.bg.shots + bgG; me.touches += s.bg.touches + s.bg.passes + s.bg.shots + bgG;
    if (L) {
      for (let k = 0; k < s.bg.passes; k++) X.bump(L, 'pass', s.pos, 0.5);
      for (let k = 0; k < s.bg.tackles; k++) X.bump(L, 'tackle', s.pos, 0.5);
      for (let k = 0; k < s.bg.shots; k++) X.bump(L, rnd() < 0.45 ? 'sot' : 'shot', s.pos, 0.5);
    }
    const ext = JSON.parse(JSON.stringify(s.ext || {}));
    ext.cxmom = {
      n: s.moments.length, sub: s.sub, startMin: s.startMin, bgGoals: bgG, bgAssists: bgA,
      list: s.moments.map(m => ({ min: m.min, type: m.type, title: m.title, out: m.res ? m.res.out : 'skip', gf: m.res ? m.res.gf : 0, ga: m.res ? m.res.ga : 0, played: !!(m.res && m.res.played), scorer: m.res ? m.res.scorer : null })),
      goals: s.events.map(e => ({ min: e.min, t: e.t, src: e.src, who: e.who || null })),
    };
    if (L) ext.cxobj = { v: 1, L: { r: L.r, cnt: Object.assign({}, L.cnt) } };
    return { score, winner: score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1, abandoned: false, me, ext };
  }

  // ================================================================ EKLENTİ (mantık)
  CR.use({
    id: ID,
    init(S, s) { if (s.mode !== 'moments') s.mode = 'full'; if (s.sess && s.sess.v !== 1) s.sess = null; },
    match(report, info) {
      const ext = report.ext || (info && info.appRes && info.appRes.ext) || null;
      if (ext && ext.cxmom && !report.simulated) report.cxmom = ext.cxmom;
      const s = st(); if (s) s.sess = null;
    },
    week() { const s = st(); if (s && s.sess) { const S = I.S(); if (s.sess.key && !s.sess.key.startsWith(S.season + ':')) s.sess = null; } },
  });

  // ================================================================ STİL
  function injectCss() {
    if (!HAS_DOM || document.getElementById('cxmom-style')) return;
    const s = document.createElement('style'); s.id = 'cxmom-style';
    s.textContent = `
.career-hud > .cxmom-hud { width: 212px; padding: 8px 11px; font-family: Rubik, system-ui, sans-serif; display: flex; flex-direction: column; gap: 2px; border-color: rgba(255,210,63,0.55); }
.cxmom-hud small { font-size: 10px; font-weight: 900; letter-spacing: 1.6px; color: #ffd23f; }
.cxmom-hud b { font-size: 13px; font-weight: 900; letter-spacing: .4px; text-transform: uppercase; line-height: 1.2; }
.cxmom-hud span { font-size: 12px; font-weight: 600; color: rgba(255,255,255,0.7); }
#careerScreen .cxmom-pm { display: flex; flex-direction: column; align-items: center; gap: 6px; margin-top: 2px; }
#careerScreen .cxmom-pm .ka-row { margin-top: 4px; }
#careerScreen .cxmom-pm .ka-muted { margin: 0; }
#careerScreen .cxmom-seg { display: flex; align-items: center; gap: 10px; }
#careerScreen .cxmom-seg .ka-lbl { margin: 0; }
#careerScreen .cxmom-pm.on ~ .ka-row [data-a="playMatch"] { display: none; }
#careerScreen .cxmom-wrap { max-width: 1100px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
#careerScreen .cxmom-board { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 18px; padding: 18px 22px; }
#careerScreen .cxmom-board .ka-team.rt { justify-content: flex-end; }
#careerScreen .cxmom-score { text-align: center; }
#careerScreen .cxmom-score b { display: block; font-size: clamp(40px, 6vw, 62px); font-weight: 900; line-height: 1; font-variant-numeric: tabular-nums; white-space: nowrap; }
#careerScreen .cxmom-score b i { font-style: normal; color: rgba(255,255,255,0.42); margin: 0 8px; }
#careerScreen .cxmom-min { display: inline-block; margin-top: 8px; padding: 3px 10px; border-radius: 7px; background: #fff; color: #0b2a2a; font-weight: 900; font-size: 13px; letter-spacing: 1px; }
#careerScreen .cxmom-dots { display: flex; gap: 6px; justify-content: center; margin-top: 10px; }
#careerScreen .cxmom-dots span { min-width: 34px; padding: 2px 6px; border-radius: 6px; font-size: 11px; font-weight: 900; border: 1px solid rgba(255,255,255,0.22); color: rgba(255,255,255,0.55); }
#careerScreen .cxmom-dots span.now { background: rgba(255,255,255,0.14); border-color: rgba(255,255,255,0.5); color: #fff; }
#careerScreen .cxmom-dots span.g { border-color: rgba(62,227,180,0.7); color: #3ee3b4; }
#careerScreen .cxmom-dots span.red { border-color: rgba(255,107,107,0.7); color: #ff6b6b; }
#careerScreen .cxmom-tl { display: flex; flex-direction: column; max-height: 46vh; overflow-y: auto; }
#careerScreen .cxmom-ev { display: grid; grid-template-columns: 42px 26px 1fr; gap: 8px; align-items: center; padding: 8px 2px; border-top: 1px solid rgba(255,255,255,0.12); font-size: 14px; }
#careerScreen .cxmom-ev:first-child { border-top: 0; }
#careerScreen .cxmom-ev > b { font-weight: 900; color: rgba(255,255,255,0.7); font-variant-numeric: tabular-nums; }
#careerScreen .cxmom-ev > span:nth-child(2) { text-align: center; }
#careerScreen .cxmom-ev small { display: block; color: rgba(255,255,255,0.55); font-size: 12px; }
#careerScreen .cxmom-ev.mom { background: rgba(255,255,255,0.05); border-radius: 10px; border-top-color: transparent; padding-left: 6px; }
#careerScreen .cxmom-ev.me > div { font-weight: 800; }
#careerScreen .cxmom-ev .sc { font-weight: 900; margin-left: 6px; }
#careerScreen .cxmom-next h2 { font-size: clamp(22px, 3vw, 32px); line-height: 1.1; margin: 2px 0 6px; }
#careerScreen .cxmom-next p { margin: 4px 0 8px; font-size: 15px; }
#careerScreen .cxmom-next .ka-lbl { margin-top: 0; }
#careerScreen .cxmom-big { font-size: 46px; font-weight: 900; line-height: 1; }
#careerScreen .cxmom-card .seg { margin-left: auto; }
`;
    document.head.appendChild(s);
  }

  // ================================================================ ARAYÜZ
  if (TP.CareerUI && TP.CareerUI.ext && HAS_DOM) {
    const UI = TP.CareerUI, X = UI.ext, h = UI.h;
    const modeSeg = (on) => `<div class="seg"><button class="${!on ? 'on' : ''}" data-a="cxMomentsMode" data-v="full">Tam Maç</button><button class="${on ? 'on' : ''}" data-a="cxMomentsMode" data-v="moments">⚡ Önemli Anlar</button></div>`;
    // maç önü: diğer eklentilerin (hedefler vb.) altında, butonların hemen üstünde dursun diye kayıt bir tık sonra
    setTimeout(() => X.slot('prematch', (ctx) => {
      injectCss();
      if (!ctx.plays || !plays(ctx.u)) return '';
      const on = mode() === 'moments', s = on ? session() : null;
      const sub = ctx.u.role === 'sub';
      return `<div class="cxmom-pm ${on ? 'on' : ''}">
        <div class="cxmom-seg"><span class="ka-lbl">MAÇ MODU</span>${modeSeg(on)}</div>
        ${on ? `<p class="ka-muted center">${sub ? '60. dakikadan sonraki 2-3 kritik anı' : 'Maçın 2-4 kritik anını'} sen oynarsın; gerisi simüle edilir.</p>
        <div class="ka-row center"><button class="btn primary big-go" data-a="cxMomentsPlay" data-autofocus>${s && s.idx > 0 ? `⚡ Anlara Devam Et (${s.idx}/${s.moments.length})` : '⚡ Önemli Anları Oyna'}</button><button class="btn ghost" data-a="playMatch">Tam Maç</button></div>` : ''}
      </div>`;
    }), 0);
    X.slot('career', () => {
      injectCss();
      const on = mode() === 'moments';
      return `<section class="ka-card cxmom-card"><div class="ka-h">MAÇ MODU ${modeSeg(on)}</div>
        <p class="ka-muted">${on ? '<b>Önemli Anlar:</b> her maçta 2-4 kritik pozisyonu (kontra atak, ceza sahası önü, kaleciyle karşı karşıya, son dakika savunması…) 30-60 saniyelik sahnelerle oynarsın; maçın geri kalanı simüle edilir. Yedekken anlar 60. dakikadan sonra gelir.'
          : '<b>Tam Maç:</b> her maçı baştan sona sen oynarsın. Daha hızlı bir kariyer için Önemli Anlar modunu seçebilirsin.'}</p></section>`;
    });
    X.action('cxMomentsMode', (b) => { setMode(b.dataset.v); try { TP.Audio && TP.Audio.ui(); } catch (e) {} UI.render(); });
    X.action('cxMomentsPlay', () => {
      let s = session();
      if (!s) s = build();
      if (!s) { UI.toast('Bu hafta oynanacak maç yok.'); UI.render(); return; }
      try { TP.Audio && TP.Audio.uiOk(); } catch (e) {}
      UI.go('cxMoments');
    });
    X.action('cxMomentsGo', () => {
      const s = session(); if (!s) { UI.go('hub'); return; }
      if (s.idx >= s.moments.length) { UI.render(); return; }
      const spec = momentSpec(s, s.idx);
      if (!spec) { UI.go('hub'); return; }
      UI.playSpec(spec, (res) => {
        const s2 = session(); if (!s2) { UI.go('hub'); return; }
        applyMoment(s2, res || null);
        try { I.save(); } catch (e) {}
        UI.go('cxMoments');
      });
    });
    X.action('cxMomentsSimRest', () => { const s = session(); if (!s) return; autoResolveAll(s); s.lastLine = null; try { TP.Audio && TP.Audio.ui(); } catch (e) {} UI.render(); });
    X.action('cxMomentsFinish', () => {
      const s = session(); if (!s) { UI.go('hub'); return; }
      const res = result(s);
      try { TP.Audio && TP.Audio.uiOk(); } catch (e) {}
      UI.afterWeek(CR.finishWeek(res));
    });
    // ← Geri / Esc: anlar ekranından maç önüne dön (oturum kayıtlı, kaldığın yerden devam)
    const ACT = UI._act || {};
    const prevAct = ACT.back;
    X.action('back', (b, e) => { if (UI._ui.view === 'cxMoments' && !UI._ui.modal) { UI.go('prematch'); return; } if (prevAct) prevAct(b, e); });
    const prevBack = UI.back;
    UI.back = function () { if (UI._ui.view === 'cxMoments' && !UI._ui.modal) { UI.go('prematch'); return true; } return prevBack.apply(UI, arguments); };

    // ---- anlar ekranı
    X.view('cxMoments', () => {
      injectCss();
      const s = session(), u = CR.upcoming();
      if (!s || !u || !u.fx) return h.topbar('Önemli Anlar') + `<main class="ka-main">${h.empty('Aktif bir maç yok.')}<div class="ka-row center"><button class="btn primary" data-a="tab" data-t="home">Ana Sayfa</button></div></main>`;
      const n = s.moments.length, done = s.idx >= n;
      const next = done ? null : ensureType(s, s.idx);
      const curMin = done ? 91 : next.min;
      const sc = done ? scoreAll(s) : scoreBefore(s, curMin);
      const home = u.home, away = u.away, myC = s.side === 0 ? home : away;
      const dots = s.moments.map((m, i) => {
        const r = m.res; const cls = i === s.idx && !done ? 'now' : r ? (OUT[r.out] || ['', ''])[1] : '';
        const ic = !r ? '' : r.gf ? ' ⚽' : r.ga ? ' ✗' : ['held', 'stopped', 'cleared'].includes(r.out) ? ' ✓' : ' –';
        return `<span class="${cls}">${m.min}'${ic}</span>`;
      }).join('');
      // maçın akışı
      const rows = [];
      const shown = s.events.filter(e => done || e.min < curMin);
      const run = [0, 0];
      const evRow = (min, ic, txt, sub, cls) => `<div class="cxmom-ev ${cls || ''}"><b>${min}'</b><span>${ic}</span><div>${txt}${sub ? `<small>${sub}</small>` : ''}</div></div>`;
      rows.push(evRow(1, '🟢', 'Başlama düdüğü', `${esc(home.name)} – ${esc(away.name)}`));
      const items = [];
      for (const e of shown) items.push({ min: e.min, ord: 1, e });
      s.moments.forEach((m, i) => { if (m.res && (done || i < s.idx)) items.push({ min: m.min, ord: 0, m, i }); });
      if (s.sub && curMin > 60) items.push({ min: 60, ord: 2, sub: true });
      if (!s.sub && curMin > 45) items.push({ min: 45, ord: 3, ht: true });
      items.sort((a, b) => (a.min - b.min) || (a.ord - b.ord));
      for (const it of items) {
        if (it.sub) { rows.push(evRow(60, '🔁', 'Oyuna girdin', `Skor ${run[0]}-${run[1]}`)); continue; }
        if (it.ht) { rows.push(evRow(45, '⏸', 'İlk yarı sona erdi', `Devre arası: ${run[0]}-${run[1]}`)); continue; }
        if (it.m) {
          const r = it.m.res, o = OUT[r.out] || ['', ''];
          rows.push(evRow(it.min, '⚡', `<b>${esc(it.m.title)}</b> · <span class="${o[1] === 'g' ? 'r-hi' : o[1] === 'red' ? 'r-bad' : ''}">${esc(o[0])}</span>`, r.played ? 'Önemli an · oynandı' : 'Önemli an · simüle', 'mom'));
          continue;
        }
        const e = it.e; run[e.t]++;
        const mine = e.t === s.side;
        const tName = e.t === 0 ? home.name : away.name;
        const who = mine && e.who === 'me' ? 'Golü sen attın!' : mine && e.who === 'ast' ? 'Asist senden!' : '';
        rows.push(evRow(e.min, '⚽', `GOL · ${esc(tName)}<span class="sc">${run[0]}-${run[1]}</span>`, `${who ? who + ' · ' : ''}${e.src === 'sim' ? 'simülasyon' : 'önemli an'}`, mine && e.who ? 'me' : ''));
      }
      if (done) rows.push(evRow(90, '🏁', 'Maç sona erdi', `Son skor ${sc[0]}-${sc[1]}`));
      const tl = rows.join('');
      const last = s.lastLine ? `<div class="ka-alert ${(OUT[s.lastLine.out] || ['', ''])[1]}">🎙️ ${esc(s.lastLine.txt)}</div>` : '';
      let card;
      if (!done) {
        const d = sc[s.side] - sc[1 - s.side];
        card = `<section class="ka-card cxmom-next"><div class="ka-lbl">SIRADAKİ AN · ${s.idx + 1}/${n}</div>
          <div class="cxmom-big">${next.min}'</div><h2>${esc(next.title)}</h2><p>${esc(next.desc)}</p>
          <div class="ka-facts">${h.fact('Durum', d === 0 ? 'Berabere' : d > 0 ? `${d} farkla öndeyiz` : `${-d} farkla gerideyiz`)}${h.fact('Hedef', next.goal)}${h.fact('Süre', next.dur + ' sn')}</div>
          ${s.idx === 0 ? '<p class="ka-muted">Maçın kritik pozisyonlarını sen oynarsın; aradaki dakikalar simüle edilir. An; gol, top kaybı ya da süre dolunca biter.</p>' : ''}
          <div class="ka-row"><button class="btn primary big-go" data-a="cxMomentsGo" data-autofocus>▶ Anı Oyna</button><button class="btn ghost" data-a="cxMomentsSimRest">⏩ Kalanını Simüle Et</button></div></section>`;
      } else {
        const d = sc[s.side] - sc[1 - s.side];
        const res = d > 0 ? 'GALİBİYET' : d < 0 ? 'MAĞLUBİYET' : (s.allowDraw ? 'BERABERLİK' : 'UZATMALARA GİDİYOR');
        const played = s.moments.filter(m => m.res && m.res.played).length;
        card = `<section class="ka-card cxmom-next"><div class="ka-lbl">MAÇ SONU</div><h2>${res}</h2>
          <p>${esc(myC.name)} için ${s.moments.length} önemli anın ${played}'${played === 1 ? 'ini' : 'sini'} sen oynadın. ${!s.allowDraw && d === 0 ? 'Eleme maçı berabere bitti; uzatma/penaltılar simüle edilecek.' : ''}</p>
          <div class="ka-facts">${h.fact('Gol', s.me.goals + s.events.filter(e => e.src === 'sim' && e.who === 'me' && e.min >= s.startMin).length)}${h.fact('Asist', s.me.assists + s.events.filter(e => e.src === 'sim' && e.who === 'ast' && e.min >= s.startMin).length)}${h.fact('Anlar', `${s.moments.filter(m => m.res && ['goal', 'held', 'stopped', 'cleared'].includes(m.res.out)).length}/${n} başarılı`)}</div>
          <div class="ka-row"><button class="btn primary big-go" data-a="cxMomentsFinish" data-autofocus>Maç Sonuna Geç →</button></div></section>`;
      }
      return h.topbar('Önemli Anlar', `${u.compName} · ${u.round}`) + `<main class="ka-main"><div class="cxmom-wrap">
        <section class="ka-card cxmom-board">${h.teamLine(home)}<div class="cxmom-score"><b>${sc[0]}<i>-</i>${sc[1]}</b><span class="cxmom-min">${done ? 'MS' : curMin + "'"}</span><div class="cxmom-dots">${dots}</div></div>${h.teamLine(away, true)}</section>
        ${last}
        <div class="ka-grid two"><section class="ka-card"><div class="ka-h">MAÇIN AKIŞI</div><div class="cxmom-tl">${tl}</div></section>${card}</div>
      </div></main>`;
    });
    // ---- maç sonu: anların dökümü
    X.slot('post', (ctx) => {
      const m = ctx.m, c = m && m.cxmom; if (!c || !c.list) return '';
      injectCss();
      return `<section class="ka-card"><div class="ka-h">ÖNEMLİ ANLAR · ${c.list.length}</div><div class="cxmom-tl">${c.list.map(x => {
        const o = OUT[x.out] || ['—', ''];
        return `<div class="cxmom-ev"><b>${x.min}'</b><span>⚡</span><div><b>${esc(x.title || '')}</b> · <span class="${o[1] === 'g' ? 'r-hi' : o[1] === 'red' ? 'r-bad' : ''}">${esc(o[0])}</span><small>${x.played ? 'oynandı' : 'simüle'}${x.scorer === 'me' ? ' · golü sen attın' : x.scorer === 'ast' ? ' · asist senden' : ''}</small></div></div>`;
      }).join('')}</div>${c.bgGoals || c.bgAssists ? `<p class="ka-muted">Simüle edilen dakikalarda: ${c.bgGoals ? c.bgGoals + ' gol' : ''}${c.bgGoals && c.bgAssists ? ', ' : ''}${c.bgAssists ? c.bgAssists + ' asist' : ''}.</p>` : ''}</section>`;
    });
  }

  TP.CxMoments = { mode, setMode, build, session, autoResolveAll, result, momentSpec, applyMoment };
})();
