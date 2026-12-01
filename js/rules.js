// TOPARLAK — FAUL KURALLARI (isteğe bağlı modül)
// Kayarak müdahale, faul, sarı/kırmızı kart, frikik (baraj + falso), maç içi penaltı.
// Kaldırmak için: index.html'den bu dosyanın <script> satırını silmen yeterli (oyun eskisi gibi çalışır).
// Açıp kapatma: menü > Maç ayarları > Fauller  (sim opts.fouls === false ise devre dışı)
//
// Felsefe: oyunu bozmamak. Normal omuz/itiş ve mevcut "rakibe vurma" FAUL DEĞİL.
// Sadece KAYARAK MÜDAHALE faul olabilir; o da topa ÖNCE değmediysen VE (arkadan geldiysen ya da çok sert/topu süren oyuncuya
// yaptıysan). Arkadan + sert = sarı kart; ikinci sarı = kırmızı (45 sn saha dışı). Kendi ceza sahanda faul = penaltı.
(function () {
  const TP = window.TP; if (!TP || !TP.Sim) return;
  const C = TP.C, TAU = Math.PI * 2;
  const P0 = TP.Sim.prototype;
  const NONE = { x: 0, y: 0, kick: false, ab: 0, sp: false, emo: 0 };
  const SLIDE_T = 26, SLIDE_V = 7.2, SLIDE_CD = 100, SINBIN = 45 * 60;
  const on = (s) => s.opts && s.opts.fouls !== false && !s.opts.drill && !s.client;
  const goalX = (team) => team === 0 ? -C.FW : C.FW;           // takımın KENDİ kalesi
  const penSpot = () => 92 * Math.pow(C.GH / 66, 1.6);
  const PEN_D = 112, penH = () => Math.min(C.FH - 40, C.GH + 76);
  const inBox = (team, x, y) => Math.abs(x - goalX(team)) < PEN_D && Math.abs(y) < penH();

  function pre(s, inputs) {
    const P = s.players, b = s.ball;
    inputs = inputs.slice();
    for (let i = 0; i < P.length; i++) {
      const p = P[i], raw = inputs[i] || NONE;
      // saha dışı (kırmızı kart) oyuncu
      if (p.sinbin > 0) { inputs[i] = NONE; continue; }
      // duran top: yalnız vuran oynar (yetenek yok); kaleci penaltıda çizgide
      if (s.phase === 'setpiece' && s.sp) {
        const sp = s.sp;
        if (i === sp.kicker) inputs[i] = Object.assign({}, raw, { ab: 0, sp: false });
        else if (sp.kind === 'pen' && i === sp.keeper) inputs[i] = Object.assign({}, raw, { ab: 0, kick: false });
        else inputs[i] = NONE;
        continue;
      }
      if (s.phase !== 'play') { p._kprev = !!raw.kick; continue; }
      // kayarak müdahale: koşarken top uzaktayken şut tuşuna BAS
      const press = raw.kick && !p._kprev; p._kprev = !!raw.kick;
      if (p.slide > 0) { inputs[i] = Object.assign({}, NONE, { emo: raw.emo }); continue; }
      if (p._slideHold) { if (!raw.kick) p._slideHold = false; inputs[i] = Object.assign({}, raw, { kick: false }); continue; }
      const dBall = Math.hypot(b.x - p.x, b.y - p.y) - p.r - b.r;
      const wants = raw.bot ? !!raw.slide : (press && raw.sp);
      if (wants && dBall > C.KICK_RANGE + 26 && dBall < 190 && (p.slideCd || 0) <= 0 && p.stamina > 0.15 && p.giant <= 0) {
        let dx = raw.x || 0, dy = raw.y || 0, l = Math.hypot(dx, dy);
        if (l < 0.2) { dx = b.x - p.x; dy = b.y - p.y; l = Math.hypot(dx, dy) || 1; }
        p.slide = SLIDE_T; p.slideDir = [dx / l, dy / l]; p.slideBall = false; p.slideHit = false; p.slideCd = SLIDE_CD; p._slideHold = true;
        p.vx = p.slideDir[0] * SLIDE_V; p.vy = p.slideDir[1] * SLIDE_V;
        p.stamina = Math.max(0, p.stamina - 0.12);
        s.emit('slide', { pi: p.i, team: p.team, x: p.x, y: p.y, dx: p.slideDir[0], dy: p.slideDir[1] });
        inputs[i] = Object.assign({}, NONE, { emo: raw.emo });
      }
    }
    return inputs;
  }

  function post(s) {
    const P = s.players, b = s.ball;
    for (const p of P) {
      if (p.slideCd > 0) p.slideCd--;
      if (p.sinbin > 0) {
        p.sinbin--; p.x = p.binX; p.y = p.binY; p.vx = 0; p.vy = 0;
        if (p.sinbin === 0) { p.x = goalX(p.team) * 0.5; p.y = 0; s.emit('sinbinEnd', { pi: p.i, team: p.team }); }
        continue;
      }
      if (!(p.slide > 0)) continue;
      p.slide--;
      // topa değdi mi → temiz müdahale, top kayma yönüne seker
      if (!p.slideBall && Math.hypot(b.x - p.x, b.y - p.y) < p.r + b.r + 4) {
        p.slideBall = true;
        b.vx = b.vx * 0.3 + p.slideDir[0] * 4.2; b.vy = b.vy * 0.3 + p.slideDir[1] * 4.2;
        s.lastToucher = p.i; s.lastTouch = p.team; s.shot = null;
        s.emit('slideBall', { pi: p.i, x: b.x, y: b.y });
      }
      // rakibe değdi mi
      if (!p.slideHit) for (const o of P) {
        if (o.team === p.team || o.sinbin > 0 || o.ghost > 0) continue;
        if (Math.hypot(o.x - p.x, o.y - p.y) > p.r + o.r + 5) continue;
        p.slideHit = true;
        o.stun = Math.max(o.stun, 34); o.kickReady = false; o.charge = 0;
        const v = Math.hypot(p.vx, p.vy);
        if (p.slideBall) { s.emit('slideClean', { pi: p.i, x: o.x, y: o.y }); break; } // önce top: faul yok
        // arkadan mı? (müdahale yönü ile rakibin hücum/gidiş yönü aynıysa arkadan gelmişsin)
        const ov = Math.hypot(o.vx, o.vy);
        const fdx = ov > 0.6 ? o.vx / ov : (o.team === 0 ? 1 : -1), fdy = ov > 0.6 ? o.vy / ov : 0;
        const behind = p.slideDir[0] * fdx + p.slideDir[1] * fdy > 0.45;
        const victimHasBall = Math.hypot(b.x - o.x, b.y - o.y) - o.r - b.r < 30;
        const foul = behind || (victimHasBall && v > 3.8);
        if (!foul) { s.emit('slideClean', { pi: p.i, x: o.x, y: o.y }); break; }
        let card = null;
        if (behind && victimHasBall && v > 6.7) card = 'red';
        else if (behind && v > 4.4) card = 'yellow';
        if (card === 'yellow') { p.yellows = (p.yellows || 0) + 1; if (p.yellows >= 2) card = 'red2'; }
        const fx = o.x, fy = o.y;
        s.emit('foul', { pi: p.i, team: p.team, victim: o.i, x: fx, y: fy, card, behind, pen: inBox(p.team, fx, fy) });
        if (card === 'red' || card === 'red2') sendOff(s, p);
        startSetPiece(s, inBox(p.team, fx, fy) ? 'pen' : 'fk', o.team, fx, fy, o.i);
        return;
      }
      if (p.slide === 0) p.slow = Math.max(p.slow, 22); // kalkış toparlanması
    }
    if (s.phase === 'setpiece' && s.sp) stepSetPiece(s);
  }

  function sendOff(s, p) {
    p.slide = 0; p.sinbin = SINBIN;
    const k = s.players.filter(q => q.sinbin > 0).length;
    p.binX = -C.FW * 0.6 + k * 34; p.binY = (p.team === 0 ? -1 : 1) * (C.FH + 30);
    p.x = p.binX; p.y = p.binY;
  }

  function startSetPiece(s, kind, team, x, y, victimI) {
    const P = s.players.filter(q => !(q.sinbin > 0)), b = s.ball;
    const defGoal = goalX(1 - team), dir = Math.sign(defGoal) || 1; // hücum yönü (rakip kaleye doğru)
    if (kind === 'pen') { x = defGoal - dir * penSpot(); y = 0; }
    x = Math.max(-C.FW + 30, Math.min(C.FW - 30, x)); y = Math.max(-C.FH + 24, Math.min(C.FH - 24, y));
    b.x = x; b.y = y; b.vx = 0; b.vy = 0; b.spin = 0; b.curveT = 0; b.fire = 0; b.rocketT = 0; b.callT = 0; b.bomb = 0;
    s.shot = null;
    const att = P.filter(q => q.team === team), def = P.filter(q => q.team !== team);
    let kicker = att.find(q => q.i === victimI) || att[0];
    if (!kicker) return;
    // vuran topun arkasında, kaleye bakar
    let gdx = defGoal - x, gdy = -y; const gl = Math.hypot(gdx, gdy) || 1; gdx /= gl; gdy /= gl;
    if (kind === 'fk' && gl > 480) { gdx = dir; gdy = 0; } // uzak frikik: ileri
    kicker.x = x - gdx * 46; kicker.y = y - gdy * 46; kicker.vx = 0; kicker.vy = 0; kicker.stun = 0; kicker.slide = 0;
    const sp = { kind, team, kicker: kicker.i, keeper: -1, t: 0, pins: [] };
    const keeper = def.length ? def.reduce((a, q) => q.slot > a.slot ? q : a, def[0]) : null;
    if (kind === 'pen') {
      sp.keeper = keeper ? keeper.i : -1;
      if (keeper) { keeper.x = defGoal - dir * 10; keeper.y = 0; keeper.vx = 0; keeper.vy = 0; keeper.stun = 0; }
      let k = 0;
      for (const q of P) if (q !== kicker && q !== keeper) { q.x = defGoal - dir * (PEN_D + 50 + (k % 2) * 40); q.y = (k - P.length / 2) * 40; q.vx = 0; q.vy = 0; k++; }
    } else {
      // baraj: kaleye yakın frikikte 1-2 savunmacı topla kale arasına
      const wallN = gl < 430 ? Math.min(def.length - 1, def.length >= 3 ? 2 : 1) : 0;
      const wall = def.filter(q => q !== keeper).sort((a, c) => Math.hypot(a.x - x, a.y - y) - Math.hypot(c.x - x, c.y - y)).slice(0, wallN);
      wall.forEach((q, i) => { const off = (i - (wallN - 1) / 2) * 26; q.x = x + gdx * 74 - gdy * off; q.y = y + gdy * 74 + gdx * off; q.vx = 0; q.vy = 0; });
      for (const q of P) {
        if (q === kicker || wall.includes(q)) continue;
        const d = Math.hypot(q.x - x, q.y - y);
        if (d < 90) { const a = d > 1 ? Math.atan2(q.y - y, q.x - x) : Math.random() * TAU; q.x = x + Math.cos(a) * 90; q.y = y + Math.sin(a) * 90; }
      }
      sp.wall = wall.map(q => q.i);
    }
    for (const q of P) { q.x = Math.max(-C.OW + q.r, Math.min(C.OW - q.r, q.x)); q.y = Math.max(-C.OH + q.r, Math.min(C.OH - q.r, q.y)); if (q !== kicker && !(kind === 'pen' && q === keeper)) sp.pins.push([q.i, q.x, q.y]); }
    s.sp = sp; s.phase = 'setpiece';
    s.emit('setpiece', { kind, team, pi: kicker.i, x, y });
  }

  function stepSetPiece(s) {
    const sp = s.sp, b = s.ball; sp.t++;
    for (const [i, x, y] of sp.pins) { const q = s.players[i]; q.x = x; q.y = y; q.vx = 0; q.vy = 0; }
    if (sp.kind === 'pen' && sp.keeper >= 0) { const k = s.players[sp.keeper], gx = goalX(1 - sp.team); k.x = Math.max(Math.min(gx, gx - Math.sign(gx) * 40), Math.min(Math.max(gx, gx - Math.sign(gx) * 40), k.x)); k.y = Math.max(-C.GH - 20, Math.min(C.GH + 20, k.y)); }
    if (!sp.kicked) { b.vx = 0; b.vy = 0; }
    if (sp.t > 8 * 60 && !sp.kicked) { // 8 sn vurmazsa oyun devam
      s.phase = 'play'; s.sp = null; s.emit('setpieceTimeout', {});
    }
  }

  // duran topta vuruş → falso + oyun başlar
  const kick0 = P0.kick;
  P0.kick = function (p) {
    const sp = this.phase === 'setpiece' && this.sp && this.sp.kicker === p.i ? this.sp : null;
    const ch = p.charge;
    kick0.call(this, p);
    if (!sp) return;
    const b = this.ball, sv = Math.hypot(b.vx, b.vy) || 1, nx = b.vx / sv, ny = b.vy / sv;
    const lat = p.ix * (-ny) + p.iy * nx; // vuruş yönüne dik basılan yön
    if (sp.kind === 'fk' && Math.abs(lat) > 0.25) {
      const sign = Math.sign(lat);
      b.spin = sign * (0.016 + 0.012 * Math.min(1, ch + 0.3));
      b.curveT = 85; b.curveTeam = p.team; b.curveBy = p.i;
      this.emit('fkCurve', { pi: p.i, x: b.x, y: b.y });
    }
    sp.kicked = true; this.phase = 'play'; this.sp = null;
  };

  const step0 = P0.step;
  P0.step = function (inputs) {
    if (!on(this)) return step0.call(this, inputs);
    if (this.hitstop > 0) return step0.call(this, inputs);
    const ins = pre(this, inputs || []);
    step0.call(this, ins);
    if (this.phase !== 'over' && this.phase !== 'pens') post(this);
  };
  const reset0 = P0.resetKickoff;
  P0.resetKickoff = function (first) {
    reset0.call(this, first);
    this.sp = null;
    for (const p of this.players) { p.slide = 0; if (p.sinbin > 0) { p.x = p.binX; p.y = p.binY; } }
  };

  // ---- botlar: duran topta vur, ara sıra kayarak müdahale et ----
  if (TP.Bot) {
    const think0 = TP.Bot.prototype.think;
    TP.Bot.prototype.think = function (sim, idx) {
      const me = sim.players[idx];
      if (me.sinbin > 0) return NONE;
      if (sim.phase === 'setpiece' && sim.sp) return spThink(this, sim, idx);
      const o = Object.assign({}, think0.call(this, sim, idx), { bot: true, slide: false });
      if (!on(sim) || sim.phase !== 'play' || this.level === 'kolay') return o;
      // kayma: rakip topla bana doğru/yakınken, top tam ayağımda değilken ve arkadan değilken
      const b = sim.ball, foe = sim.nearestFoe ? sim.nearestFoe(me, b.x, b.y) : null;
      if (!foe || (me.slideCd || 0) > 0 || me.slide > 0) return o;
      const dB = Math.hypot(b.x - me.x, b.y - me.y) - me.r - b.r, foeHas = Math.hypot(b.x - foe.x, b.y - foe.y) - foe.r - b.r < 22;
      const own = goalX(me.team), danger = Math.abs(b.x - own) < C.FW * 1.1;
      // yalnız önden/yandan (rakibin gidişine karşı) ve iyi açıda kay — botlar arkadan kaymaz
      const fv = Math.hypot(foe.vx, foe.vy), tx0 = b.x + b.vx * 6 - me.x, ty0 = b.y + b.vy * 6 - me.y, tl0 = Math.hypot(tx0, ty0) || 1;
      const fromFront = fv < 0.6 || (tx0 / tl0) * (foe.vx / fv) + (ty0 / tl0) * (foe.vy / fv) < 0.1;
      if (foeHas && danger && fromFront && dB > C.KICK_RANGE + 30 && dB < 90 && (this._slEval = (this._slEval || 0) + 1) % 30 === 0 && Math.random() < 0.2 * (this.cfg.react <= 2 ? 1.25 : 1)) {
        // topun birazcık önüne kay: önce topa değsin
        const dx = tx0, dy = ty0, l = tl0;
        return Object.assign({}, o, { x: dx / l, y: dy / l, sp: true, kick: true, slide: true });
      }
      return o;
    };
    function spThink(bot, sim, idx) {
      const sp = sim.sp, me = sim.players[idx], b = sim.ball, out = { x: 0, y: 0, kick: false, ab: 0, sp: false, emo: 0 };
      if (idx === sp.keeper) {
        const gx = goalX(me.team); const ty = 0, tx = gx - Math.sign(gx) * 12;
        const dx = tx - me.x, dy = ty - me.y, d = Math.hypot(dx, dy); if (d > 3) { out.x = dx / d * 0.3; out.y = dy / d * 0.3; }
        return out;
      }
      if (idx !== sp.kicker) return out;
      if (bot._spId !== sp) { bot._spId = sp; bot._spWait = 40 + Math.random() * 50; const gc = C.GH * (0.35 + Math.random() * 0.5); bot._spAim = (Math.random() < 0.5 ? -1 : 1) * gc; bot._spCurve = Math.random() < 0.6 ? (Math.random() < 0.5 ? -1 : 1) : 0; }
      if (sp.t < bot._spWait) return out;
      const tgX = goalX(1 - me.team);
      const far = Math.abs(tgX - b.x) > 480;
      let ax = tgX - b.x, ay = (far ? b.y * 0.3 : bot._spAim) - b.y; const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
      const tx = b.x - ax * (me.r + b.r + 3), ty = b.y - ay * (me.r + b.r + 3);
      const dt = Math.hypot(tx - me.x, ty - me.y), dB = Math.hypot(b.x - me.x, b.y - me.y) - me.r - b.r;
      if (dt > 8) { out.x = (tx - me.x) / dt * 0.7; out.y = (ty - me.y) / dt * 0.7; }
      else { out.x = ax - ay * bot._spCurve * 0.5; out.y = ay + ax * bot._spCurve * 0.5; }
      out.kick = dB > C.KICK_RANGE - 1;
      return out;
    }
  }

  // ---- olaylar: ekrana yazı, spiker, efekt (main.js handleEvent → TP.Rules.onEvent) ----
  const nm = (api, i) => api.name(i);
  TP.Rules = {
    onEvent(e, api) {
      const R = api.R, fx = R && R.fx;
      switch (e.k) {
        case 'slide': if (fx) fx.burst(e.x, e.y, 12, { dir: Math.atan2(-e.dy, -e.dx), spread: 1.2, speed: 2.5, color: ['#8a6d3b', '#6b8e23', '#a0855b'], life: 26, size: 2.4 }); break;
        case 'slideBall': if (fx) fx.text(e.x, e.y - 26, 'TEMİZ!', '#ffffff', 15); api.sfx && api.sfx('tackle'); break;
        case 'slideClean': if (fx) fx.text(e.x, e.y - 26, 'MÜCADELE', '#ffffff', 13); break;
        case 'foul':
          if (fx) { fx.ring(e.x, e.y, 8, 46, 20, '#ffd23f', 4); fx.text(e.x, e.y - 34, 'FAUL!', '#ffd23f', 22); }
          api.whistle && api.whistle();
          if (e.card === 'yellow') api.center('🟨 SARI KART', 1600);
          else if (e.card === 'red' || e.card === 'red2') api.center(e.card === 'red2' ? '🟨🟥 İKİNCİ SARIDAN KIRMIZI' : '🟥 KIRMIZI KART', 1900);
          else api.center(e.pen ? 'PENALTI!' : 'FAUL', 1300);
          api.spiker(e.card === 'red' || e.card === 'red2' ? `${nm(api, e.pi)} oyundan atıldı! 45 saniye eksik kalacaklar.` :
            e.card === 'yellow' ? `${nm(api, e.pi)} arkadan kaydı, sarı kartı gördü!` :
            e.pen ? `Ceza sahasında faul! ${nm(api, e.victim)} yerde, hakem penaltı noktasını gösteriyor!` : `${nm(api, e.pi)} faul yaptı, ${nm(api, e.victim)} yerde.`, 3200, true);
          break;
        case 'setpiece':
          if (e.kind === 'fk') { api.center('FRİKİK', 1100); api.spiker(`Frikik ${nm(api, e.pi)}'de. Vururken sağa ya da sola basılı tutarsan falso verirsin!`, 3000, false); }
          else api.spiker(`${nm(api, e.pi)} topun başında… Penaltı!`, 2600, true);
          break;
        case 'fkCurve': if (fx) fx.text(e.x, e.y - 28, 'FALSO!', '#b28dff', 17); break;
        case 'sinbinEnd': api.spiker(`${nm(api, e.pi)} cezasını tamamladı, oyuna geri dönüyor.`, 2600, false); break;
      }
    },
  };
})();
