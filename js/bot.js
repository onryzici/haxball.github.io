// TOPARLAK — basit ama inatçı yapay zeka
(function () {
  const C = TP.C;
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

    think(sim, idx) {
      this.t++;
      if (sim.phase === 'pens' && sim.pens) return this.penalty(sim, idx);
      const me = sim.players[idx], b = sim.ball;
      const opp = sim.nearestFoe ? sim.nearestFoe(me, b.x, b.y) : sim.players[1 - idx];
      const side = me.team === 0 ? -1 : 1;              // kendi kalemiz bu tarafta
      const goalX = -side * (C.FW + 10);                // hücum kalesi
      const ownX = side * C.FW;
      const cfg = this.cfg;
      if (this.t % cfg.react !== 0 && this.t > 1) return this.out;

      // Topun birkaç tick sonraki konumu
      const look = this.level === 'efsane' ? 12 : 8;
      const bx = b.x + b.vx * look, by = b.y + b.vy * look;
      const dB = Math.hypot(bx - me.x, by - me.y);
      const dO = Math.hypot(bx - opp.x, by - opp.y);

      // Hedef: topun arkasında, kaleye doğru bakacak nokta
      let aimY = Math.max(-C.GH + 18, Math.min(C.GH - 18, by * 0.3 + Math.sin(this.t * 0.01 + this.wobble) * 30));
      let gx = goalX - bx, gy = aimY - by;
      // pas istendi: topu isteyen takım arkadaşına (koşu yönüne biraz önden) at
      const pc = sim.passCall, passing = !!(pc && pc.team === me.team && pc.pi !== idx && sim.tick - pc.t < 160 && sim.players[pc.pi]);
      let passDist = 0;
      this.out.passTo = passing ? pc.pi : -1;
      if (passing) { const rc = sim.players[pc.pi]; gx = rc.x + rc.vx * 12 - bx; gy = rc.y + rc.vy * 12 - by; passDist = Math.hypot(gx, gy); }
      let gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      const behind = me.r + b.r + 4;
      let tx = bx - gx * behind, ty = by - gy * behind;

      // Takım rolü: topa en yakın arkadaş topa gider; ikinci destek, üçüncü defans
      let mates = sim.players.filter(q => q.team === me.team);
      // 4+ kişilik takımda son numara kaleci
      if (this.forceKeeper) return this.keeper(sim, me, b, side, ownX, goalX);
      if (mates.length >= 4) {
        const gk = mates.reduce((a, q) => q.slot > a.slot ? q : a, mates[0]);
        if (gk === me) return this.keeper(sim, me, b, side, ownX, goalX);
        mates = mates.filter(q => q !== gk);
      }
      let rank = 0;
      if (mates.length > 1) {
        // herkes aynı sıralamayı hesaplar (eşitlikte oyuncu numarası); top taşıyana küçük öncelik → rol titremez
        const dist = (q) => Math.hypot(bx - q.x, by - q.y) - (sim.lastToucher === q.i ? 30 : 0);
        const sorted = mates.slice().sort((a, c) => (dist(a) - dist(c)) || (a.i - c.i));
        rank = sorted.indexOf(me);
      }

      // Savunma: rakip topa çok daha yakın ve top bizim yarıda ise kaleyle top arasına gir
      const ballOurHalf = side * b.x > -60;
      const myKickoff = sim.phase === 'kickoff' && sim.kickoffTeam === me.team;
      const defend = rank === 0 && !myKickoff && dO + 40 < dB && ballOurHalf;
      if (rank > 0) {
        // destek / defans pozisyonu
        if (rank === 3) {
          // ileri kanat: topun önünde, karşı tarafta pas bekler
          tx = Math.max(-C.FW + 60, Math.min(C.FW - 60, b.x - side * 210));
          ty = (b.y > 0 ? -1 : 1) * C.FH * 0.45;
        } else if (rank === 1 && !(ballOurHalf && side * b.x > 120)) {
          tx = Math.max(-C.FW + 40, Math.min(C.FW - 40, b.x - side * 110));
          ty = b.y > 0 ? Math.max(-C.FH + 40, b.y - 150) : Math.min(C.FH - 40, b.y + 150);
        } else {
          tx = ownX - side * (rank === 1 ? 170 : 110) + (b.x - ownX) * 0.25;
          ty = Math.max(-C.GH, Math.min(C.GH, b.y * 0.55));
        }
        if (sim.phase === 'kickoff') { tx = me.x; ty = me.y; }
      }
      if (defend) {
        const k = 0.35;
        tx = ownX + (b.x - ownX) * k; ty = b.y * k * 1.4;
        tx -= side * 18;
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
      this.out.x = dx * speed; this.out.y = dy * speed;
      // Sprint: uzaktaysak ve nefesimiz varsa koş
      this.out.sp = (dB > 130 || (defend && dB > 70)) && me.stamina > (this.level === 'kolay' ? 0.7 : this.level === 'efsane' ? 0.22 : 0.35) && this.level !== 'kolay' || (this.level === 'kolay' && dB > 250 && me.stamina > 0.8);

      // Şut kararı
      const toBx = b.x - me.x, toBy = b.y - me.y, tl = Math.hypot(toBx, toBy) || 1;
      const align = (toBx / tl) * gx + (toBy / tl) * gy;
      const close = tl - me.r - b.r < 22;
      const distGoal = Math.abs(goalX - b.x);
      const inRange = tl - me.r - b.r < C.KICK_RANGE + 1;
      const dOppNow = Math.hypot(opp.x - me.x, opp.y - me.y);
      // Şut tuşu bırakınca vurur: bas, (gerekirse şarj et), topa değince bırak
      if (this.level === 'efsane' && !passing) {
        // Kalecinin uzağındaki köşeyi hedefle; fizik ve bekleme süreleri insanlarla aynı.
        const keeper = sim.players.filter(q => q.team !== me.team).sort((a, c) => Math.abs(a.x - goalX) - Math.abs(c.x - goalX))[0];
        aimY = keeper.y >= 0 ? -C.GH + 18 : C.GH - 18;
        if (close && align > 0.4) {
          const ax = goalX - b.x, ay = aimY - b.y, al = Math.hypot(ax, ay) || 1;
          this.out.x = ax / al; this.out.y = ay / al;
        }
      }
      if (this.holding) {
        this.held += cfg.react;
        const ready = this.held >= this.holdTarget;
        if ((ready && inRange && (align > cfg.aim - 0.2 || defend)) || this.held > 100 || this.tackling) { this.out.kick = false; this.holding = false; this.tackling = false; }
        else this.out.kick = true;
      } else if (close && (align > cfg.aim || (passing && align > 0.5) || (defend && align > -0.2))) {
        this.holding = true; this.held = 0; this.holdTarget = passing ? Math.min(34, passDist / 11) : distGoal > 260 && Math.random() < 0.5 ? 45 : 1; this.out.kick = true;
      } else if (!close && distGoal < 380 && align > 0.85 && tl < 90 && Math.random() < 0.1) {
        this.holding = true; this.held = 0; this.holdTarget = 40; this.out.kick = true; // şarj ederek yaklaş
      } else if (!close && dOppNow < me.r + opp.r + 9 && Math.random() < 0.25 * cfg.speed) {
        this.holding = true; this.held = 0; this.holdTarget = 0; this.tackling = true; this.out.kick = true; // rakibe vur
      } else this.out.kick = false;

      // Yetenek: 3 slot, her biri kendi bekleme süresinde; uygun olanları aynı anda kullanabilir (kombo)
      this.out.ab = 0;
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
        if (use) this.out.ab |= 1 << k;
      }
      return this.out;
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
