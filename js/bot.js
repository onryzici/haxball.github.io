// ROUNDIES — yapay zeka: boşa koşu, pas isteme/verme, açık şerite şut, adam adama savunma
(function () {
  const C = TP.C;
  // nokta (px,py) ile [a,b] doğru parçası arası mesafe
  function segDist(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
    let t = ((px - ax) * vx + (py - ay) * vy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(ax + vx * t - px, ay + vy * t - py);
  }
  // pas/şut yolu ne kadar açık: yola en yakın rakibin boşluğu
  function laneGap(foes, ax, ay, bx, by) { let m = 999; for (const f of foes) { const d = segDist(f.x, f.y, ax, ay, bx, by) - f.r; if (d < m) m = d; } return m; }
  // noktaya en yakın rakip uzaklığı
  function openAt(foes, x, y) { let m = 999; for (const f of foes) { const d = Math.hypot(f.x - x, f.y - y); if (d < m) m = d; } return m; }
  const BOTS = new WeakMap(); // sim -> bot oyuncu indeksleri (insanlar adam tutmaz)

  class Bot {
    // level: 'kolay'|'orta'|'zor'|'efsane' ya da rating (40-99 sayı; kariyer)
    constructor(level) {
      let rating = null;
      if (typeof level === 'number') { rating = level; level = rating >= 86 ? 'efsane' : rating >= 72 ? 'zor' : rating >= 55 ? 'orta' : 'kolay'; }
      this.level = level || 'orta';
      const L = { kolay: { speed: 0.62, react: 14, aim: 0.55, ab: 0.004 }, orta: { speed: 0.85, react: 7, aim: 0.75, ab: 0.012 }, zor: { speed: 1, react: 2, aim: 0.88, ab: 0.03 }, efsane: { speed: 1, react: 1, aim: 0.94, ab: 0.16 } };
      this.cfg = L[this.level] || L.orta;
      if (rating != null) {
        const t = Math.max(0, Math.min(1, (rating - 40) / 55));
        this.cfg = { speed: 0.6 + 0.4 * t, react: Math.max(1, Math.round(14 - 13 * t)), aim: 0.55 + 0.39 * t, ab: 0.004 + 0.1 * t * t };
      }
      this.out = { x: 0, y: 0, kick: false, ab: 0, sp: false };
      this.t = 0; this.kickHold = 0; this.mode = 'atk'; this.holding = false; this.held = 0; this.holdTarget = 0; this.tackling = false;
      this.wobble = Math.random() * 10;
    }

    // noAbility: kariyer maçında yapay zeka yetenek kartı kullanmaz
    think(sim, idx) {
      const o = this.decide(sim, idx);
      if (this.noAbility) o.ab = 0;
      return o;
    }

    decide(sim, idx) {
      this.t++;
      if (sim.phase === 'pens' && sim.pens) return this.penalty(sim, idx);
      let botSet = BOTS.get(sim); if (!botSet) BOTS.set(sim, botSet = new Set()); botSet.add(idx);
      const me = sim.players[idx], b = sim.ball, o = this.out;
      const opp = sim.nearestFoe ? sim.nearestFoe(me, b.x, b.y) : sim.players[1 - idx];
      const side = me.team === 0 ? -1 : 1;              // kendi kalemiz bu tarafta
      const fwd = -side;                                // hücum yönü (x işareti)
      const goalX = -side * (C.FW + 10);                // hücum kalesi
      const ownX = side * C.FW;
      const cfg = this.cfg;
      if (this.t % cfg.react !== 0 && this.t > 1) return o;
      o.call = false; o.pass = false;
      const iq = Math.max(0, Math.min(1, (cfg.aim - 0.55) / 0.39)); // 0 = acemi, 1 = usta

      // Topun birkaç tick sonraki konumu
      const look = this.level === 'efsane' ? 12 : 8;
      const bx = b.x + b.vx * look, by = b.y + b.vy * look;
      const dB = Math.hypot(bx - me.x, by - me.y);
      const dO = Math.hypot(bx - opp.x, by - opp.y);
      const foes = sim.players.filter(q => q.team !== me.team && !q.sinbin);

      // Top kimde? (topa en yakın oyuncu, yeterince yakınsa)
      let carrier = null, cD = 1e9;
      for (const q of sim.players) { if (q.sinbin) continue; const d = Math.hypot(b.x - q.x, b.y - q.y); if (d < cD) { cD = d; carrier = q; } }
      const ourBall = !!carrier && carrier.team === me.team && cD < me.r + b.r + 26;
      const theirBall = !!carrier && carrier.team !== me.team && cD < me.r + b.r + 26;

      // Takım rolleri (herkes aynı sıralamayı hesaplar; top taşıyana öncelik → rol titremez)
      let mates = sim.players.filter(q => q.team === me.team && !q.sinbin);
      if (this.forceKeeper) return this.keeper(sim, me, b, side, ownX, goalX);
      if (mates.length >= 4) {
        const gk = mates.reduce((a, q) => q.slot > a.slot ? q : a, mates[0]);
        if (gk === me) return this.keeper(sim, me, b, side, ownX, goalX);
        mates = mates.filter(q => q !== gk);
      }
      let rank = 0, sorted = [me];
      if (mates.length > 1) {
        const dist = (q) => Math.hypot(bx - q.x, by - q.y) - (sim.lastToucher === q.i ? 45 : 0) - (q === carrier ? 30 : 0);
        sorted = mates.slice().sort((a, c) => (dist(a) - dist(c)) || (a.i - c.i));
        rank = sorted.indexOf(me);
      }
      const myKickoff = sim.phase === 'kickoff' && sim.kickoffTeam === me.team;

      // ---- Topa giden (rank 0): şut / pas / çalım kararı ----
      // pas istendi mi? (insan isterse her zaman; bot isterse yol açıksa)
      const pc = sim.passCall;
      let passIdx = -1;
      if (pc && pc.team === me.team && pc.pi !== idx && sim.tick - pc.t < 160 && sim.players[pc.pi]) {
        const rc = sim.players[pc.pi];
        if (!botSet.has(pc.pi) || laneGap(foes, b.x, b.y, rc.x, rc.y) > 20) passIdx = pc.pi;
      }
      // kendi kararı: baskı altındaysa ve açık arkadaş varsa pas
      if (rank === 0 && passIdx < 0 && mates.length > 1 && !myKickoff) {
        if (this.passPick != null && this.t < this.passPickT) passIdx = this.passPick;
        else {
          this.passPick = null;
          const press = openAt(foes, me.x, me.y);
          const front = foes.some(f => Math.hypot(f.x - me.x, f.y - me.y) < 70 && (f.x - me.x) * fwd > -6);
          const distGoalNow = Math.abs(goalX - b.x);
          if (dB < 60 && (press < 55 || (front && distGoalNow > 260)) && Math.random() < 0.35 + 0.55 * iq) {
            let best = -1, bs = 0;
            for (const m of mates) {
              if (m === me) continue;
              const d = Math.hypot(m.x - b.x, m.y - b.y); if (d < 70 || d > 380) continue;
              const lane = laneGap(foes, b.x, b.y, m.x + m.vx * 10, m.y + m.vy * 10), open = openAt(foes, m.x, m.y);
              if (lane < 22 || open < 45) continue;
              const s = Math.min(open, 140) + Math.min(lane, 70) + fwd * (m.x - me.x) * 0.35 - d * 0.05;
              if (s > bs) { bs = s; best = m.i; }
            }
            if (best >= 0 && bs > 90) { this.passPick = best; this.passPickT = this.t + 40; passIdx = best; }
          }
        }
      }
      const passing = rank === 0 && passIdx >= 0;
      o.passTo = passing ? passIdx : -1;

      // şut hedefi: kaleye en açık şerit (kaleci dahil)
      let aimY = Math.max(-C.GH + 18, Math.min(C.GH - 18, by * 0.3 + Math.sin(this.t * 0.01 + this.wobble) * 30));
      const distGoal = Math.abs(goalX - b.x);
      let shotGap = 0;
      if (!passing && distGoal < 520) {
        let bestY = aimY, bg = -1;
        for (const f of [-0.78, -0.4, 0, 0.4, 0.78]) {
          const y = f * C.GH, g = laneGap(foes, b.x, b.y, goalX, y) + (Math.random() - 0.5) * (1 - iq) * 30;
          if (g > bg) { bg = g; bestY = y; }
        }
        aimY = bestY; shotGap = bg;
      }
      let gx = goalX - bx, gy = aimY - by;
      if (passing) { const rc = sim.players[passIdx]; gx = rc.x + rc.vx * 12 - bx; gy = rc.y + rc.vy * 12 - by; }
      let gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      // çalım: önünde rakip varsa ve şut açısı yoksa yana kır
      if (rank === 0 && !passing && dB < 50 && shotGap < 2 && distGoal > 230) {
        const f = foes.reduce((a, q) => { const d = Math.hypot(q.x - me.x, q.y - me.y); return d < a.d && (q.x - me.x) * fwd > -10 ? { d, q } : a; }, { d: 90, q: null }).q;
        if (f) {
          const sgn = (f.y - me.y) > 0 ? -1 : 1, edge = Math.abs(me.y) > C.FH - 50 ? -Math.sign(me.y) : sgn;
          gy += edge * 0.85;
          gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
        }
      }
      const behind = me.r + b.r + 4;
      let tx = bx - gx * behind, ty = by - gy * behind;

      // ---- Savunma (rank 0): kaleye dönük, topla kale arasında dur, yakınsa bas ----
      const ballOurHalf = side * b.x > -60;
      const defend = rank === 0 && !myKickoff && dO + 40 < dB && ballOurHalf;
      if (defend) {
        const ex = ownX - bx, ey = -by, el = Math.hypot(ex, ey) || 1;
        const gap = dB > 150 ? 40 : 0;
        tx = bx + ex / el * gap; ty = by + ey / el * gap;
      }

      // ---- Topsuz oyuncular ----
      const offBall = sorted.filter((q, k) => k > 0 && botSet.has(q.i));
      const role = offBall.indexOf(me);
      if (rank > 0) {
        if (sim.phase === 'kickoff') { tx = me.x; ty = me.y; }
        else if (ourBall || (!theirBall && side * b.x < -40 && offBall.length >= 2)) {
          // HÜCUM: boşa koş. 2+ topsuz botta en arkadaki "güvenlik" pası için geride kalır
          const deep = offBall.length >= 2 && role === offBall.length - 1;
          const sp = this.findSpace(sim, me, b, fwd, foes, mates, deep, iq);
          tx = sp.x; ty = sp.y; if (deep) { const lim = ownX - side * (C.FW * 0.9); if ((tx - lim) * fwd > 0) tx = lim; ty = ty * 0.5; }
          // pas iste: açıktaysam, yol temizse ve arkadaşım topla
          const pcBusy = pc && pc.team === me.team && sim.tick - pc.t < 160;
          if (ourBall && carrier !== me && !pcBusy && this.t - (this.callT || -999) > 150) {
            const dCar = Math.hypot(me.x - b.x, me.y - b.y);
            const open = openAt(foes, me.x, me.y), lane = laneGap(foes, b.x, b.y, me.x, me.y);
            const carPress = openAt(foes, carrier.x, carrier.y) < 60;
            if (dCar > 90 && dCar < 380 && open > 70 && lane > 26 && ((me.x - b.x) * fwd > 30 || carPress) && Math.random() < 0.25 + 0.5 * iq) { o.call = true; this.callT = this.t; }
          }
        } else {
          // SAVUNMA: kale ağzına yığılma yok — her bot bir rakibi tutar, artanlar bölge savunur
          // kalecisiz takımda en arkadaki bot süpürür: topla kale arasında, kale çizgisine yapışmadan
          const hasKeeper = sim.players.filter(q => q.team === me.team && !q.sinbin).length >= 4;
          const sweeper = !hasKeeper && offBall.length >= 1 && role === offBall.length - 1;
          const threats = foes.filter(f => f !== carrier && f !== opp).sort((a, c) => Math.hypot(a.x - ownX, a.y) - Math.hypot(c.x - ownX, c.y));
          const f = role >= 0 && !sweeper ? threats[role] : null;
          if (sweeper) {
            const k = Math.min(0.55, Math.max(0.22, 70 / (Math.abs(b.x - ownX) + 1) + 0.18));
            tx = ownX + (bx - ownX) * k; ty = by * k * 1.2;
            if (Math.abs(tx - ownX) < 60) tx = ownX - side * 60;
          } else if (f && side * f.x > -C.FW * 0.45) {
            const ex = ownX - f.x, ey = -f.y * 0.6, el = Math.hypot(ex, ey) || 1, gap = 30 + (1 - iq) * 20;
            tx = f.x + ex / el * gap + (b.x - f.x) * 0.12; ty = f.y + ey / el * gap + (b.y - f.y) * 0.12;
          } else {
            const depth = Math.max(130, Math.min(300, Math.abs(b.x - ownX) * 0.5));
            tx = ownX - side * depth; ty = b.y * 0.45 + (role % 2 ? 1 : -1) * C.FH * 0.28;
          }
        }
        tx = Math.max(-C.FW + 30, Math.min(C.FW - 30, tx)); ty = Math.max(-C.FH + 26, Math.min(C.FH - 26, ty));
      }

      // Topun yanlış tarafındaysak etrafından dolaş
      const mx = me.x - bx, my = me.y - by;
      const wrongSide = (mx * gx + my * gy) > 0;
      if (rank === 0 && !defend && wrongSide && Math.hypot(mx, my) < 90) {
        const perp = (mx * -gy + my * gx) >= 0 ? 1 : -1;
        tx = bx - gx * 30 + -gy * perp * 42; ty = by - gy * 30 + gx * perp * 42;
      }

      // Topun arkasında ve hizalıysak içinden geç (dripling)
      const nearBall = Math.hypot(me.x - bx, me.y - by) < me.r + b.r + 14;
      if (rank === 0 && !defend && !wrongSide && nearBall) { tx = bx + gx * 20; ty = by + gy * 20; }

      let dx = tx - me.x, dy = ty - me.y;
      const dl = Math.hypot(dx, dy);
      let speed = cfg.speed;
      if (dl < 6) speed *= dl / 6;
      if (dl > 0.01) { dx /= dl; dy /= dl; }
      o.x = dx * speed; o.y = dy * speed;
      // Sprint: uzaktaysak ve nefesimiz varsa koş (topsuz koşuda da)
      const runFar = rank > 0 && dl > 160;
      o.sp = (dB > 130 || runFar || (defend && dB > 70)) && me.stamina > (this.level === 'kolay' ? 0.7 : this.level === 'efsane' ? 0.22 : 0.35) && this.level !== 'kolay' || (this.level === 'kolay' && dB > 250 && me.stamina > 0.8);

      // Şut / pas kararı
      const toBx = b.x - me.x, toBy = b.y - me.y, tl = Math.hypot(toBx, toBy) || 1;
      const align = (toBx / tl) * gx + (toBy / tl) * gy;
      const close = tl - me.r - b.r < 22;
      const inRange = tl - me.r - b.r < C.KICK_RANGE + 1;
      const dOppNow = Math.hypot(opp.x - me.x, opp.y - me.y);
      if (passing) {
        // destekli pas: arkadaşa dön, menzildeyken pas tuşu
        this.holding = false; o.kick = false;
        if (tl - me.r - b.r < C.KICK_RANGE + 3) {
          const rc = sim.players[passIdx], lx = rc.x + rc.vx * 10 - b.x, ly = rc.y + rc.vy * 10 - b.y, ll = Math.hypot(lx, ly) || 1;
          o.x = lx / ll; o.y = ly / ll; o.pass = true; this.passPick = null;
        }
        // yetenekler aşağıda
      }
      // Şut tuşu bırakınca vurur: bas, (gerekirse şarj et), topa değince bırak
      if (this.level === 'efsane' && !passing) {
        if (close && align > 0.4) {
          const ax = goalX - b.x, ay = aimY - b.y, al = Math.hypot(ax, ay) || 1;
          o.x = ax / al; o.y = ay / al;
        }
      }
      const shootOk = shotGap > 2 || distGoal < 230;
      if (passing) { /* pas yukarıda */ }
      else if (this.holding) {
        this.held += cfg.react;
        const ready = this.held >= this.holdTarget;
        if ((ready && inRange && (align > cfg.aim - 0.2 || defend)) || this.held > 100 || this.tackling) { o.kick = false; this.holding = false; this.tackling = false; }
        else o.kick = true;
      } else if (close && rank === 0 && ((align > cfg.aim && (shootOk || distGoal > 420 || defend)) || (defend && align > -0.2))) {
        this.holding = true; this.held = 0; this.holdTarget = defend ? 1 : distGoal > 230 ? 30 + Math.random() * 18 : distGoal > 140 && Math.random() < 0.5 ? 18 : 1; o.kick = true;
      } else if (!close && rank === 0 && distGoal < 380 && shootOk && align > 0.85 && tl < 90 && Math.random() < 0.1) {
        this.holding = true; this.held = 0; this.holdTarget = 40; o.kick = true; // şarj ederek yaklaş
      } else if (!close && dOppNow < me.r + opp.r + 9 && Math.random() < 0.25 * cfg.speed) {
        this.holding = true; this.held = 0; this.holdTarget = 0; this.tackling = true; o.kick = true; // rakibe vur
      } else o.kick = false;
      this.out = o;

      // Yetenek: 3 slot, her biri kendi bekleme süresinde; uygun olanları aynı anda kullanabilir (kombo)
      o.ab = 0;
      const dOpp = Math.hypot(opp.x - me.x, opp.y - me.y);
      for (let k = 0; k < 3; k++) {
        const a = me.deck && me.deck[k];
        if (!a || me.cd[k] > 0 || Math.random() > cfg.ab * cfg.react) continue;
        let use = false;
        if (a === 'roket' && close && align > 0.6 && distGoal < 520) use = true;
        else if (a === 'atilma' && dB > 140 && !wrongSide) use = true;
        else if (a === 'sok' && dOpp < 90 && Math.hypot(opp.x - b.x, opp.y - b.y) < 60) use = true;
        else if (a === 'miknatis' && dB < 150 && dB > 50 && dO < dB) use = true;
        else if (a === 'dev' && (defend || dOpp < 70)) use = true;
        else if (a === 'buz' && dO < dB && dO < 80 && dOpp < C.BUZ_RANGE) use = true;
        else if (a === 'isinlan' && (wrongSide || dB > 220) && !defend) use = true;
        else if (a === 'kalkan' && Math.abs(ownX - b.x) < 200 && b.vx * side > 1.5) use = true;
        else if (a === 'eldiven' && side * b.x > 0 && b.vx * side > 1 && dB < 160) use = true;
        else if (a === 'hayalet' && dOpp < 60 && dB < 120) use = true;
        else if (a === 'turbo' && dB > 160) use = true;
        else if (a === 'ters' && dOpp < 160 && dO < dB + 40) use = true;
        else if (a === 'bomba' && Math.hypot(opp.x - b.x, opp.y - b.y) < 70 && dB > 60) use = true;
        else if (a === 'mayin' && (defend || Math.abs(ownX - me.x) < 220)) use = true;
        else if (a === 'cagir' && dB > 150 && dO > 60) use = true;
        else if (a === 'karadelik' && dO < 90 && Math.abs(goalX - b.x) < 380) use = true;
        else if (a === 'yerdegis' && dO < 40 && dB > 120) use = true;
        else if (a === 'zaman' && close && distGoal < 480) use = true;
        else if (a === 'kanca' && dOpp < 280 && dO < dB) use = true;
        else if (a === 'sahte' && close && dOpp < 200) use = true;
        else if (a === 'devtop' && close && distGoal < 500) use = true;
        else if (a === 'portal' && close && distGoal > 300) use = true;
        else if (a === 'yag' && dOpp < 160 && Math.abs(ownX - me.x) < 300) use = true;
        else if (a === 'hava' && dOpp > 80 && dO < 120) use = true;
        else if (a === 'cal' && dOpp < 400) use = true;
        if (use) o.ab |= 1 << k;
      }
      return o;
    }

    // Boş alan bul: topun önünde bir ızgara; rakipten uzak, pas yolu açık, arkadaşlardan ayrık noktalar
    findSpace(sim, me, b, fwd, foes, mates, deep, iq) {
      if (this.spot && this.t - this.spotT < 12 + (1 - iq) * 18) return this.spot;
      let best = null, bs = -1e9;
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        const ahead = deep ? -170 + i * 35 : 30 + i * 60;
        const x = Math.max(-C.FW + 40, Math.min(C.FW - 40, b.x + fwd * ahead));
        const y = (-0.82 + j * 0.41) * C.FH;
        let s = Math.min(openAt(foes, x, y), 130) + Math.min(laneGap(foes, b.x, b.y, x, y), 60) * 0.8;
        s -= Math.hypot(x - me.x, y - me.y) * 0.12;
        s -= Math.abs(Math.hypot(x - b.x, y - b.y) - (deep ? 140 : 190)) * 0.15;
        s += fwd * (x - b.x) * (deep ? 0 : 0.12);
        for (const m of mates) if (m !== me) { const d = Math.hypot(m.x - x, m.y - y); if (d < 120) s -= (120 - d) * 0.9; }
        if (this.spot && Math.hypot(x - this.spot.x, y - this.spot.y) < 45) s += 22; // karar titremesin
        s += (Math.random() - 0.5) * (1 - iq) * 40;
        if (s > bs) { bs = s; best = { x, y }; }
      }
      this.spot = best; this.spotT = this.t;
      return best;
    }

    // penaltı: şutçu bir köşe seçip şarjlı vurur; kaleci vuruşa kadar çizgide bekler
    penalty(sim, idx) {
      const pn = sim.pens, me = sim.players[idx], b = sim.ball, o = this.out, cfg = this.cfg;
      o.ab = 0; o.sp = false; o.kick = false; o.x = 0; o.y = 0;
      if (this.penId !== pn.id) { this.penId = pn.id; this.penAimY = (Math.random() < 0.5 ? -1 : 1) * C.GH * (0.3 + Math.random() * 0.82) * (1.12 - this.cfg.aim * 0.12); this.penWait = 45 + Math.random() * 70; this.penGuess = Math.random() < 0.5 ? -1 : 1; }
      if (idx === pn.keeper) {
        const late = pn.kicked && pn.t < cfg.react * 3 + 4;
        let ty = 0;
        if (pn.kicked && !late) ty = Math.max(-C.GH, Math.min(C.GH, b.y + b.vy * 10));
        else if (pn.kicked) ty = this.penGuess * C.GH * 0.7; // erken tahmin: bir tarafa atlar
        const tx = C.FW - 14, dx = tx - me.x, dy = ty - me.y, d = Math.hypot(dx, dy);
        if (d > 3) { const sp = pn.kicked ? 1 : 0.25; o.x = dx / d * sp; o.y = dy / d * sp; o.sp = !!pn.kicked; }
        return o;
      }
      if (idx !== pn.shooter || pn.kicked || pn.st !== 'aim' || pn.t < this.penWait) return o;
      let dx = C.FW + 12 - b.x, dy = this.penAimY - b.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const tx = b.x - dx * (me.r + b.r + 3), ty = b.y - dy * (me.r + b.r + 3);
      const dt = Math.hypot(tx - me.x, ty - me.y), dB = Math.hypot(b.x - me.x, b.y - me.y) - me.r - b.r;
      if (dt > 8) { o.x = (tx - me.x) / dt * 0.75; o.y = (ty - me.y) / dt * 0.75; }
      else { o.x = dx; o.y = dy; }
      o.kick = dB > C.KICK_RANGE - 1; // yaklaşırken şarj et, topa değince bırak = şut
      return o;
    }

    keeper(sim, me, b, side, ownX, goalX) {
      const cfg = this.cfg, o = this.out;
      const bx = b.x + b.vx * 6, by = b.y + b.vy * 6;
      const danger = side * b.x > C.FW - 190 && Math.abs(b.y) < C.GH + 110;
      let tx = ownX - side * 34, ty = Math.max(-C.GH + 6, Math.min(C.GH + 6, by * 0.55));
      if (danger) { tx = bx - side * 14; ty = by; }
      if (sim.phase === 'kickoff') { tx = me.x; ty = me.y; }
      let dx = tx - me.x, dy = ty - me.y; const dl = Math.hypot(dx, dy);
      let sp = cfg.speed; if (dl < 6) sp *= dl / 6;
      if (dl > 0.01) { dx /= dl; dy /= dl; }
      o.x = dx * sp; o.y = dy * sp; o.sp = danger && dl > 40 && me.stamina > 0.3; o.ab = 0;
      const tl = Math.hypot(b.x - me.x, b.y - me.y) - me.r - b.r;
      // topu uzaklaştır: yakınsa vur
      o.kick = !o.kick && tl < C.KICK_RANGE + 6 && (b.x - me.x) * -side > -4;
      if (o.kick === false && this.kickHold) this.kickHold = 0;
      if (me.deck && me.deck[0] && me.cd[0] <= 0 && danger && Math.abs(b.vx) > 3 && Math.random() < cfg.ab * 4 && (me.deck[0] === 'eldiven' || me.deck[0] === 'kalkan')) o.ab = 1;
      return o;
    }
  }
  TP.Bot = Bot;
})();
