// TOPARLAK — oynanabilir antrenman oyunları: Sürat, Kuvvet, Dayanıklılık
// career.js trainingDrillSpec() → TP.Drills[kind](spec, { addHook, rating }) ; skor ctx.data.drillScore (≈8 = çok iyi)
(function () {
  const TP = window.TP = window.TP || {};
  const C = TP.C;
  const fmtT = (ticks) => { const s = Math.max(0, Math.ceil(ticks / 60)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function hud(ctx, title, rows) {
    ctx.hud.innerHTML = `<div class="dr-hud"><b>${title}</b>${rows.map(([k, v]) => `<div><span>${k}</span><em>${v}</em></div>`).join('')}</div>`;
    TP.Icons.paint(ctx.hud);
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
      hud(ctx, '⚡ SÜRAT', [['Koni', st.n], ['Hızlı varış', st.fast], ['Süre', fmtT(ctx.sim.timeLeft)], ['Puan', ctx.data.drillScore]]);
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
      hud(ctx, '🫀 DAYANIKLILIK', [['Mekik', st.n], ['Tükenme', st.exh], ['Koşu barı', Math.round(me.stamina * 100) + '%'], ['Süre', fmtT(ctx.sim.timeLeft)], ['Puan', ctx.data.drillScore]]);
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
      hud(ctx, '💪 KUVVET', [['Topla geçen', Math.round(st.own / 60) + ' sn'], ['Geri kazanma', st.tk], ['Kaptırma', st.lost], ['Süre', fmtT(sim.timeLeft)], ['Puan', ctx.data.drillScore]]);
    });
    return spec;
  }

  TP.Drills = { speed, cardio, power };
  const st = document.createElement('style');
  st.textContent = `.dr-hud{min-width:170px;display:flex;flex-direction:column;gap:4px;font-size:13px}.dr-hud b{font-size:14px;font-weight:900;letter-spacing:.06em;margin-bottom:2px}
  .dr-hud div{display:flex;justify-content:space-between;gap:16px;border-top:1px solid rgba(255,255,255,.12);padding-top:3px}.dr-hud span{color:rgba(255,255,255,.65);font-weight:700}.dr-hud em{font-style:normal;font-weight:900}`;
  document.head.appendChild(st);
})();
