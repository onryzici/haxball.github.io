// TOPARLAK — oynanabilir antrenman oyunları: Sürat, Kuvvet, Dayanıklılık
// career.js trainingDrillSpec() → TP.Drills[kind](spec, { addHook, rating }) ; skor ctx.data.drillScore (≈8 = çok iyi)
(function () {
  const TP = window.TP = window.TP || {};
  const C = TP.C;
  const fmtT = (ticks) => { const s = Math.max(0, Math.ceil(ticks / 60)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function hud(ctx, title, rows) {
    // HUD'un tamamını ezme: main.js verim göstergesi de aynı kutuda
    let el = ctx.hud.querySelector('.dr-hud');
    if (!el) { el = document.createElement('div'); el.className = 'dr-hud'; ctx.hud.appendChild(el); }
    el.innerHTML = `<b>${title}</b>${rows.map(([k, v]) => `<div><span>${k}</span><em>${v}</em></div>`).join('')}`;
    TP.Icons.paint(el);
  }
  function freePitch(sim) {
    sim.phase = 'play'; sim.freeze = 0; sim.pickTimer = -1e9; sim.pickups = [];
  }
  function place(sim, x, y, n, me) { sim.pickups = [{ x: Math.round(x), y: Math.round(y), t: 1e9, cone: true, n, only: me }]; }

  // ---------- SÜRAT: sırayla çıkan konilere koş (40 sn) ----------
  function speed(spec, o) {
    spec.title = 'Sürat Antrenmanı · 40 sn';
    spec.time = 40; spec.drill = Object.assign({}, spec.drill, { time: 40 });
    o.addHook(spec, 'setup', (sim, ctx) => {
      freePitch(sim);
      const me = sim.players[ctx.meIdx]; me.x = -C.FW * 0.5; me.y = 0;
      sim.ball.x = -C.FW + 30; sim.ball.y = C.FH - 30; // top kenarda dursun
      const st = ctx.data.sp = { n: 0, fast: 0, last: sim.tick };
      const next = () => {
        let x, y, k = 0;
        do { x = (Math.random() * 2 - 1) * (C.FW - 70); y = (Math.random() * 2 - 1) * (C.FH - 40); k++; } while (k < 30 && Math.hypot(x - me.x, y - me.y) < 230);
        place(sim, x, y, st.n + 1, ctx.meIdx);
      };
      st.next = next; next();
    });
    o.addHook(spec, 'onStart', (ctx) => { ctx.centerText('SÜRAT: KONİLERE KOŞ!', 1700, true); ctx.spiker('Turuncu koniye koş, değince yenisi çıkar. Koşu tuşunu kullan ama barını bitirme!', 4000, true); });
    o.addHook(spec, 'onEvent', (ctx, e) => {
      if (e.k !== 'cone' || e.pi !== ctx.meIdx) return;
      const st = ctx.data.sp, sim = ctx.sim, dt = (sim.tick - st.last) / 60;
      st.n++; if (dt < 2.2) st.fast++;
      st.last = sim.tick; ctx.A && ctx.A.pop && ctx.A.pop();
      if (dt < 2.2) ctx.R.fx.text(e.x, e.y - 30, 'HIZLI! +', '#ffd23f', 16);
      st.next();
    });
    o.addHook(spec, 'onTick', (ctx) => {
      const st = ctx.data.sp; if (!st || ctx.sim.tick % 10) return;
      ctx.data.drillScore = Math.round((st.n * 0.55 + st.fast * 0.25) * 10) / 10;
      hud(ctx, '⚡ SÜRAT', [['Koni', st.n], ['Hızlı varış', st.fast], ['Süre', fmtT(ctx.sim.timeLeft)]]);
    });
    return spec;
  }

  // ---------- DAYANIKLILIK: iki uç arasında mekik (60 sn), koni koşu barını doldurmaz ----------
  function cardio(spec, o) {
    spec.title = 'Dayanıklılık Antrenmanı · 60 sn mekik';
    spec.time = 60; spec.drill = Object.assign({}, spec.drill, { time: 60 });
    o.addHook(spec, 'setup', (sim, ctx) => {
      freePitch(sim);
      const me = sim.players[ctx.meIdx]; me.x = -C.FW + 80; me.y = 0;
      sim.ball.x = 0; sim.ball.y = C.FH - 24;
      const st = ctx.data.cd = { n: 0, side: 1, exh: 0 };
      const next = () => { const x = st.side * (C.FW - 70); const y = (Math.random() * 2 - 1) * (C.FH - 60); st.side = -st.side; place(sim, x, y, st.n + 1, ctx.meIdx); };
      st.next = next; next();
    });
    o.addHook(spec, 'onStart', (ctx) => { ctx.centerText('MEKİK: UÇTAN UCA KOŞ!', 1700, true); ctx.spiker('Koniler sahanın iki ucunda. Koşu barını iyi yönet: tükenirsen yavaşlarsın!', 4000, true); });
    o.addHook(spec, 'onEvent', (ctx, e) => {
      if (e.k === 'tired' && e.pi === ctx.meIdx) { ctx.data.cd.exh++; ctx.R.fx.text(e.x, e.y - 30, 'TÜKENDİN', '#e63946', 15); }
      if (e.k !== 'cone' || e.pi !== ctx.meIdx) return;
      ctx.data.cd.n++; ctx.data.cd.next();
    });
    o.addHook(spec, 'onTick', (ctx) => {
      const st = ctx.data.cd; if (!st || ctx.sim.tick % 10) return;
      ctx.data.drillScore = Math.max(0, Math.round((st.n * 0.75 - st.exh * 0.6) * 10) / 10);
      const me = ctx.sim.players[ctx.meIdx];
      hud(ctx, '🫀 DAYANIKLILIK', [['Mekik', st.n], ['Tükenme', st.exh], ['Koşu barı', Math.round(me.stamina * 100) + '%'], ['Süre', fmtT(ctx.sim.timeLeft)]]);
    });
    return spec;
  }

  // ---------- KUVVET: topu rakipten koru, ikili mücadele (40 sn) ----------
  function power(spec, o) {
    spec.title = 'Kuvvet Antrenmanı · Topu Koru';
    spec.time = 40; spec.drill = Object.assign({}, spec.drill, { time: 40 });
    spec.oppNames = ['Defansçı'];
    const oppR = Math.min(95, (o.rating || 50) + 6);
    spec.away = Object.assign({}, spec.away, { rating: oppR });
    o.addHook(spec, 'botTweak', (bots) => { for (const b of bots) if (b) { b.forceKeeper = false; b.cfg = Object.assign({}, b.cfg, { ab: 0 }); } });
    o.addHook(spec, 'setup', (sim, ctx) => {
      freePitch(sim);
      for (const p of sim.players) p.deck = p.i === ctx.meIdx ? p.deck : [];
      const me = sim.players[ctx.meIdx], opp = sim.players.find(p => p.team !== ctx.side);
      me.x = -40; me.y = 0; sim.ball.x = -40 + me.r + sim.ball.r + 2; sim.ball.y = 0; sim.ball.vx = 0; sim.ball.vy = 0;
      if (opp) { opp.x = 140; opp.y = 0; }
      ctx.data.pw = { own: 0, tk: 0, lost: 0, had: true };
    });
    o.addHook(spec, 'onStart', (ctx) => { ctx.centerText('TOPU KORU!', 1600, true); ctx.spiker('Defansçı topu almaya çalışacak. Gövdeni araya koy, topu ayağında tut; kaparsa geri al!', 4000, true); });
    o.addHook(spec, 'onEvent', (ctx, e) => {
      if (e.k === 'tackle' && e.pi === ctx.meIdx) ctx.data.pw.tk++;
      if (e.k === 'goal') { // kaleye giden top: ortaya geri koy
        const sim = ctx.sim; setTimeout(() => { if (sim.phase !== 'over') { sim.phase = 'play'; sim.goalTimer = 0; } }, 0);
      }
    });
    o.addHook(spec, 'onTick', (ctx) => {
      const sim = ctx.sim, st = ctx.data.pw; if (!st) return;
      const me = sim.players[ctx.meIdx], opp = sim.players.find(p => p.team !== ctx.side), b = sim.ball;
      const dm = Math.hypot(b.x - me.x, b.y - me.y) - me.r - b.r, dop = opp ? Math.hypot(b.x - opp.x, b.y - opp.y) - opp.r - b.r : 1e9;
      const has = dm < 26 && dm < dop;
      if (has) st.own++;
      if (st.had && !has && dop < dm) { st.lost++; ctx.R.fx.text(me.x, me.y - 30, 'KAPTIRDIN', '#e63946', 14); }
      st.had = has;
      if (sim.tick % 10) return;
      ctx.data.drillScore = Math.max(0, Math.round((st.own / 60 / 3.2 + st.tk * 0.6 - st.lost * 0.25) * 10) / 10);
      hud(ctx, '💪 KUVVET', [['Topla geçen', Math.round(st.own / 60) + ' sn'], ['Geri kazanma', st.tk], ['Kaptırma', st.lost], ['Süre', fmtT(sim.timeLeft)]]);
    });
    return spec;
  }

  function challenge(spec, o, name, time, players, opponents, instruction, setup) {
    spec.title = name;
    spec.time = time;
    spec.fmt = players;
    Object.assign(spec.drill, { time, opponents });
    o.addHook(spec, 'setup', (sim, ctx) => {
      freePitch(sim);
      for (const p of sim.players) p.deck = [];
      ctx.data.drillScore = 0;
      setup(sim, ctx);
    });
    o.addHook(spec, 'onStart', (ctx) => ctx.spiker(instruction(), 5500, true));
    return spec;
  }

  function moveTo(p, x, y) { Object.assign(p, { x, y, vx: 0, vy: 0 }); }
  function line(x1, y1, x2, y2, color, dashed = false) { return { x1, y1, x2, y2, color, dashed }; }
  const openColor = '#70efb0', goalColor = '#ffdc65', closedColor = '#ff8389', waitingColor = '#b8c2cb';

  function readyRound(sim) {
    sim.phase = 'play';
    sim.goalTimer = 0;
    sim.lastTouch = sim.lastToucher = -1;
    sim.shot = sim.passCall = sim.passFlight = null;
  }

  function award(ctx) {
    ctx.data.drillScore = Math.min(8, ctx.data.drillScore + 2);
    if (ctx.data.drillScore === 8) ctx.end();
  }

  const challengeHud = (ctx, name, task) =>
    hud(ctx, name, [['Hedef', task], ['Süre', fmtT(ctx.sim.timeLeft)]]);

  function billiards(spec, o) {
    let state;
    const layouts = [[20, -105], [90, 115], [55, -130], [115, 90]];
    function next(sim, ctx) {
      readyRound(sim);
      const [x, y] = layouts[state.round++ % layouts.length], side = Math.sign(y);
      const goalY = side * 30, rail = side * (C.FH - sim.ball.r);
      // Yanal hız duvarda azalır, bu yüzden ilk vuruş daha dik olmalı.
      const slope = (rail - y + (rail - goalY) / C.BALL_BOUNCE) / (C.FW + sim.ball.r - x);
      const xHit = x + (rail - y) / slope;
      const scale = (sim.players[ctx.meIdx].r + sim.ball.r + 3) / Math.hypot(1, slope);
      const aimX = x - scale, aimY = y - scale * slope;
      moveTo(sim.ball, x, y);
      moveTo(sim.players[ctx.meIdx], aimX - 45, aimY + side * 38);
      const aimMarker = { x: aimX, y: aimY, radius: 20, color: waitingColor, dashed: true };
      Object.assign(state, { side, xHit, goalY, aimMarker, shot: 0, rails: 0, banked: false, reset: 0 });
      sim.drillMarks = [
        line(xHit - 38, side * C.FH, xHit + 38, side * C.FH, goalColor),
        line(C.FW + 7, goalY - 22, C.FW + 7, goalY + 22, openColor),
        line(x, y, xHit, rail, waitingColor, true),
        aimMarker,
      ];
    }
    challenge(spec, o, 'Duvar Bilardosu', 45, 1, 0,
      () => 'Topun arkasındaki halkaya hizalan. Dur, şutu doldurup bırak ve topu sarı duvardan sektir.', (sim, ctx) => {
        state = { round: 0 };
        next(sim, ctx);
        challengeHud(ctx, spec.title, 'Halkaya hizalan');
      });
    o.addHook(spec, 'onEvent', (ctx, e) => {
      const sim = ctx.sim;
      if (state.reset || sim.phase === 'over') return;
      if (e.pi === ctx.meIdx && ['kick', 'power', 'perfect'].includes(e.k)) {
        state.shot = sim.tick;
        state.rails = 0;
        state.banked = false;
      }
      if (e.k === 'wall' && state.shot) {
        state.rails++;
        state.banked = state.rails === 1 && e.y * state.side >= C.FH - sim.ball.r - 8 && Math.abs(e.x - state.xHit) <= 38;
      }
      if (e.k === 'goal') {
        const good = e.team === ctx.side && !e.own && e.pi === ctx.meIdx && state.banked && Math.abs(e.y - state.goalY) <= 22;
        if (good) award(ctx);
        sim.score[0] = sim.score[1] = 0;
        state.reset = sim.tick + 32;
        ctx.R.fx.text(C.FW - 52, e.y, good ? '+2' : 'Hedef dışı', good ? openColor : closedColor, 17);
      }
    });
    o.addHook(spec, 'onTick', (ctx) => {
      const sim = ctx.sim;
      if (sim.phase !== 'over' && ((state.reset && sim.tick >= state.reset) ||
        (state.shot && !state.reset && sim.tick - state.shot > 135))) next(sim, ctx);
      if (sim.tick % 10) return;
      let task = state.banked ? 'Yeşil köşeyi bul' : 'Sarı duvar → yeşil köşe';
      if (!state.shot && !state.reset) {
        const me = sim.players[ctx.meIdx], b = sim.ball;
        const dx = b.x - me.x, dy = b.y - me.y;
        const rail = state.side * (C.FH - b.r), goalX = C.FW + b.r;
        let aligned = false;
        if (dx > 0 && dy * state.side > 0 && Math.hypot(dx, dy) <= me.r + b.r + C.KICK_RANGE) {
          const aimSlope = dy / dx;
          const impactX = b.x + (rail - b.y) / aimSlope;
          const projectedY = rail - (goalX - impactX) * aimSlope * C.BALL_BOUNCE;
          aligned = Math.abs(impactX - state.xHit) < 34 && Math.abs(projectedY - state.goalY) < 18
            && Math.hypot(me.vx, me.vy) < 0.15 && Math.hypot(b.vx, b.vy) < 0.15;
        }
        state.aimMarker.color = aligned ? openColor : waitingColor;
        task = aligned ? 'Şutu doldur ve bırak' : 'Halkaya hizalan';
      }
      challengeHud(ctx, spec.title, task);
    });
    return spec;
  }

  function steer(p, x, y, speed) {
    const dx = x - p.x, dy = y - p.y, distance = Math.hypot(dx, dy);
    const factor = speed / Math.max(distance, 18);
    return { x: dx * factor, y: dy * factor };
  }

  function giveGo(spec, o) {
    let state, mate, defender;
    const laneX = 125, laneY = 112, reach = 62;
    function showLanes(sim) {
      sim.drillMarks = [-1, 1].map(side => {
        const y = side * laneY;
        const color = state.phase === 'pass' ? waitingColor : side === state.open ? openColor : closedColor;
        return { x: laneX, y, radius: reach, color, dashed: color !== openColor };
      });
    }
    function next(sim, ctx) {
      readyRound(sim);
      const me = sim.players[ctx.meIdx];
      moveTo(me, -145, 0);
      me.faceX = 1;
      me.faceY = 0;
      moveTo(sim.ball, -116, 0);
      moveTo(mate, 22, 0);
      moveTo(defender, 77, 0);
      state.open = state.round++ % 2 === 0 ? 1 : -1;
      state.phase = 'pass';
      state.deadline = 0;
      showLanes(sim);
    }
    challenge(spec, o, 'Boşa Kaç', 45, 2, 1,
      () => 'Arkadaşına pas ver, yeşil alana koş ve orada durup dönüş pasını al.', (sim, ctx) => {
        mate = sim.players.find(p => p.i !== ctx.meIdx && p.team === ctx.side);
        defender = sim.players.find(p => p.team !== ctx.side);
        state = { round: 0 };
        next(sim, ctx);
        challengeHud(ctx, spec.title, 'Takım arkadaşına pas ver');
      });
    spec.oppNames = ['Defansçı'];
    o.addHook(spec, 'botTweak', (bots) => {
      bots[mate.i].think = () => TP.NO_INPUT;
      bots[defender.i].think = () => steer(defender, 77, state.phase === 'pass' ? 0 : -state.open * laneY * 0.65, 0.86);
    });
    o.addHook(spec, 'onEvent', (ctx, e) => {
      if (ctx.sim.phase === 'over') return;
      if (e.k === 'kick' && e.pi === ctx.meIdx && state.phase === 'pass') state.deadline = ctx.sim.tick + 120;
      if (e.k === 'passresult' && e.pi === ctx.meIdx && e.receiver === mate.i && e.complete && state.phase === 'pass') {
        state.phase = 'run';
        state.deadline = ctx.sim.tick + 260;
        showLanes(ctx.sim);
      }
      if (e.k === 'passresult' && e.pi === mate.i && state.phase === 'return') {
        if (e.receiver === ctx.meIdx && e.complete && Math.hypot(ctx.sim.players[ctx.meIdx].x - laneX, ctx.sim.players[ctx.meIdx].y - state.open * laneY) <= reach) {
          award(ctx);
          ctx.R.fx.text(laneX, state.open * laneY - 22, '+2', openColor, 17);
        }
        if (ctx.data.drillScore < 8) next(ctx.sim, ctx);
      }
      if (e.k === 'goal') next(ctx.sim, ctx);
    });
    o.addHook(spec, 'onTick', (ctx) => {
      const sim = ctx.sim, me = sim.players[ctx.meIdx], b = sim.ball;
      if (sim.phase !== 'play') return;
      if (state.deadline && sim.tick >= state.deadline) next(sim, ctx);
      if (state.phase === 'run') {
        const dx = me.x - mate.x, dy = me.y - mate.y, d = Math.hypot(dx, dy) || 1;
        const offset = mate.r + b.r + 2;
        mate.faceX = dx / d;
        mate.faceY = dy / d;
        moveTo(b, mate.x + mate.faceX * offset, mate.y + mate.faceY * offset);
        if (Math.hypot(me.x - laneX, me.y - state.open * laneY) <= reach - 8 && Math.hypot(me.vx, me.vy) < 1.5) {
          sim.pass(mate);
          state.phase = 'return';
          state.deadline = sim.tick + 120;
        }
      }
      if (sim.tick % 10 === 0) challengeHud(ctx, spec.title,
        state.phase === 'pass' ? 'Takım arkadaşına pas ver' : state.phase === 'run' ? 'Yeşil koridora koş ve dur' : 'Koridorda pası karşıla');
    });
    return spec;
  }

  function corridor(spec, o) {
    const gates = [
      { x: -130, y: -55, width: 135, tilt: 0 },
      { x: 0, y: 55, width: 108, tilt: 0.33 },
      { x: 132, y: -28, width: 80, tilt: -0.32 },
      { x: 265, y: -28, width: 85, tilt: 0 },
    ];
    let state, defender;
    function showGates(sim) {
      sim.drillMarks = gates.map(({ x, y, width, tilt }, i) => {
        const dx = Math.sin(tilt) * width / 2, dy = Math.cos(tilt) * width / 2;
        const color = i < state.gate ? openColor : i === state.gate ? goalColor : waitingColor;
        return line(x - dx, y - dy, x + dx, y + dy, color, i !== state.gate);
      });
    }
    function next(sim, ctx) {
      readyRound(sim);
      moveTo(sim.ball, -237, -55);
      moveTo(sim.players[ctx.meIdx], -264, -55);
      moveTo(defender, 320, 44);
      state.gate = 0;
      state.prevX = sim.ball.x;
      state.prevY = sim.ball.y;
      showGates(sim);
    }
    challenge(spec, o, 'Daralan Koridor', 45, 1, 1,
      () => 'Topu sür, sarı kapılardan sırayla geç ve savunmacıya kaptırmadan çık.', (sim, ctx) => {
        defender = sim.players.find(p => p.team !== ctx.side);
        state = { gate: 0 };
        next(sim, ctx);
        challengeHud(ctx, spec.title, 'Topla 1. kapıdan geç');
      });
    spec.oppNames = ['Defansçı'];
    o.addHook(spec, 'botTweak', (bots) => {
      bots[defender.i].think = (sim) => state.gate < 3 ? TP.NO_INPUT : steer(defender, sim.ball.x, sim.ball.y, 0.78);
    });
    o.addHook(spec, 'onTick', (ctx) => {
      const sim = ctx.sim, b = sim.ball, me = sim.players[ctx.meIdx];
      if (sim.phase === 'over' || state.gate >= gates.length) return;
      if (sim.lastToucher === defender.i || sim.phase === 'goal') {
        ctx.R.fx.text(b.x, b.y - 20, 'Baştan!', closedColor, 17);
        next(sim, ctx);
        return;
      }
      const { x, y, width, tilt } = gates[state.gate];
      const tx = Math.sin(tilt), ty = Math.cos(tilt);
      const before = (state.prevX - x) * ty - (state.prevY - y) * tx;
      const after = (b.x - x) * ty - (b.y - y) * tx;
      if (before < 0 && after >= 0 && Math.hypot(b.x - me.x, b.y - me.y) <= me.r + b.r + 19) {
        const f = -before / (after - before);
        const across = (state.prevX + (b.x - state.prevX) * f - x) * tx + (state.prevY + (b.y - state.prevY) * f - y) * ty;
        if (Math.abs(across) <= width / 2 - b.r) {
          state.gate++;
          ctx.data.drillScore = Math.max(ctx.data.drillScore, state.gate * 2);
          showGates(sim);
          ctx.R.fx.text(x, y - 24, state.gate === 4 ? 'ÇIKIŞ!' : 'GEÇTİN', openColor, 17);
          if (state.gate === gates.length) ctx.end();
        }
      }
      state.prevX = b.x;
      state.prevY = b.y;
      if (sim.tick % 10 === 0) challengeHud(ctx, spec.title, state.gate >= 3 ? 'Topu kaptırmadan çık' : 'Topla ' + (state.gate + 1) + '. kapıdan geç');
    });
    return spec;
  }

  TP.Drills = { speed, cardio, power, billiards, giveGo, corridor };
  const st = document.createElement('style');
  st.textContent = `.dr-hud{min-width:170px;display:flex;flex-direction:column;gap:4px;font-size:13px}.dr-hud b{font-size:14px;font-weight:900;letter-spacing:.06em;margin-bottom:2px}
  .dr-hud div{display:flex;justify-content:space-between;gap:16px;border-top:1px solid rgba(255,255,255,.12);padding-top:3px}.dr-hud span{color:rgba(255,255,255,.65);font-weight:700}.dr-hud em{font-style:normal;font-weight:900}`;
  document.head.appendChild(st);
})();
