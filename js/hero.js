// TOPARLAK — menüdeki tam boy karakter: top sektirir, hareket yapar (yandan görünüm)
(function () {
  const TAU = Math.PI * 2;
  const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = (c) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
    return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
  }
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255; };
  function skinOf(ch) {
    if (ch.skin) return ch.skin;
    let h = 0; for (const c of String(ch.name || '')) h = (h * 31 + c.charCodeAt(0)) | 0;
    return SKINS[Math.abs(h) % SKINS.length];
  }

  // ---- iskelet ölçüleri (birim u) ----
  const S = { thigh: 1.9, shin: 1.85, torso: 2.5, head: 1.0, upper: 1.35, fore: 1.25, ball: 0.5 };
  // bacak pozları: a = uyluk açısı (0 aşağı, + ileri), k = diz bükülmesi (+ geri)
  const LEG = {
    stand: { a: 0.04, k: 0.08 },
    foot: { a: 0.72, k: 0.42 },     // ayak üstü sektirme
    knee: { a: 1.45, k: 1.5 },      // diz
    stall: { a: 0.62, k: 0.5 },     // topu ayakta durdurma
    flick: { a: 0.95, k: 0.25 },
  };

  // ---- hareket planı: dokunuş listesi ----
  // parça: 'fR','fL' (ayak), 'kR','kL' (diz), 'h' (kafa), 'c' (göğüs)
  function planCombo(startT) {
    const out = [];
    let t = startT;
    const push = (p, gap) => { t += gap; out.push({ p, t }); };
    const kind = Math.random();
    if (kind < 0.35) { // klasik ayak-ayak
      const n = 6 + (Math.random() * 6 | 0);
      for (let i = 0; i < n; i++) push(i % 2 ? 'fL' : 'fR', 0.56);
    } else if (kind < 0.6) { // ayak-diz-ayak-diz
      const seq = ['fR', 'kR', 'fL', 'kL', 'fR', 'kL', 'fL', 'kR'];
      for (const p of seq) push(p, p[0] === 'k' ? 0.48 : 0.52);
    } else if (kind < 0.82) { // ayaktan kafaya, kafa kafa kafa, göğüs, ayak
      push('fR', 0.55); push('fL', 0.5); push('h', 0.95); push('h', 0.72); push('h', 0.72); push('h', 0.72); push('c', 0.75); push('fR', 0.55); push('fL', 0.5);
    } else { // alçak hızlı ayak + diz şovu
      const n = 10;
      for (let i = 0; i < n; i++) push(['fR', 'fL', 'fR', 'kL', 'kR'][i % 5], 0.4);
    }
    return out;
  }

  const state = { plan: [], stallUntil: 0, t0: 0, last: 0 };

  function legPose(name) { return LEG[name] || LEG.stand; }

  // dokunuş anında temas noktası (kalça göreli, birim u)
  function contactPoint(p, hip) {
    if (p === 'h') return { x: 0.35, y: hip.y - S.torso - S.head * 1.95 };
    if (p === 'c') return { x: 0.95, y: hip.y - S.torso * 0.62 };
    const pose = p[0] === 'k' ? LEG.knee : p === 'stall' ? LEG.stall : LEG.foot;
    const knee = { x: Math.sin(pose.a) * S.thigh, y: hip.y + Math.cos(pose.a) * S.thigh };
    if (p[0] === 'k') return { x: knee.x + 0.05, y: knee.y - 0.25 - S.ball };
    const sa = pose.a - pose.k;
    const ankle = { x: knee.x + Math.sin(sa) * S.shin, y: knee.y + Math.cos(sa) * S.shin };
    return { x: ankle.x + 0.45, y: ankle.y - 0.2 - S.ball };
  }

  function drawHero(cv, ch, opt) {
    opt = opt || {};
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * (cv.currentCSSZoom || 1));
    const cw = cv.clientWidth || cv.width, chh = cv.clientHeight || cv.height;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(chh * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(chh * dpr); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const W = cv.width, H = cv.height;
    const u = H / 12.4 * (opt.zoom || 1);
    const now = performance.now() / 1000;
    if (now - state.last > 1.5) { state.plan = []; state.stallUntil = now + 0.6; } // sekme gizliyken atla
    state.last = now;

    // plan yenile: kombolar arası topu ayakta durdur → fırlat
    if (!state.plan.length || now > state.plan[state.plan.length - 1].t + 0.05) {
      if (now < state.stallUntil) { /* duruyor */ }
      else if (state.plan.length && !state.stalled) { state.stalled = true; state.stallUntil = now + 0.9 + Math.random() * 0.8; }
      else { state.stalled = false; state.plan = [{ p: 'stall', t: now }].concat(planCombo(now)); state.plan[1].t = now + 0.62; }
    }
    const plan = state.plan;
    const stallNow = (state.stalled || !plan.length) && now < state.stallUntil + 0.05;

    // aktif dokunuşlar
    let prev = null, next = null;
    for (let i = 0; i < plan.length; i++) { if (plan[i].t <= now) prev = plan[i]; else { next = plan[i]; break; } }

    // kalça yüksekliği (kafa topu öncesi çömelme)
    let dip = 0;
    const nearHead = plan.find(q => q.p === 'h' && Math.abs(q.t - now) < 0.35);
    if (nearHead) { const d = (now - nearHead.t) / 0.35; dip = d < 0 ? Math.sin((1 + d) * Math.PI) * 0.35 : 0; }
    const breath = Math.sin(now * 2.2) * 0.05;
    const hip = { x: 0, y: 0 };

    // bacak kaldırma miktarları
    const lift = { R: 0, L: 0 }, liftKind = { R: 'foot', L: 'foot' };
    for (const q of plan) {
      if (q.p === 'h' || q.p === 'c') continue;
      const side = q.p === 'stall' ? 'R' : q.p[1];
      const d = now - q.t;
      let v = d < 0 ? ease(1 + d / 0.24) : ease(1 - d / 0.26);
      if (q.p === 'stall' && stallNow) v = 1;
      if (v > lift[side]) { lift[side] = v; liftKind[side] = q.p === 'stall' ? 'stall' : q.p[0] === 'k' ? 'knee' : 'foot'; }
    }
    if (stallNow) { lift.R = 1; liftKind.R = 'stall'; }
    // destek ayağı yere bassın: kalçayı ona göre indir/kaldır
    const groundY = S.thigh + S.shin + 0.25;
    const legGeom = (side) => {
      const pose1 = legPose(liftKind[side]), L = lift[side], other = lift[side === 'R' ? 'L' : 'R'];
      const a = lerp(LEG.stand.a, pose1.a, L) - other * 0.08 + (side === 'L' ? -0.05 : 0.05);
      const k = lerp(LEG.stand.k, pose1.k, L) + other * 0.12 + Math.max(0, dip) * 0.6;
      const ky = Math.cos(a) * S.thigh, sa = a - k;
      return { a, k, sa, ay: ky + Math.cos(sa) * S.shin };
    };
    const sup = lift.R <= lift.L ? 'R' : 'L';
    hip.y = (groundY - 0.24) - legGeom(sup).ay;
    const chestT = plan.find(q => q.p === 'c' && Math.abs(q.t - now) < 0.4);
    const lean = chestT ? -0.22 * (1 - Math.abs(now - chestT.t) / 0.4) : 0.04;

    // top konumu
    let ball;
    if (stallNow || (!prev && next && next.p !== 'stall' && plan[0].p === 'stall' && now < plan[1].t && !prev)) {
      const c = contactPoint('stall', hip); ball = { x: c.x, y: c.y, spin: 0 };
    } else if (prev && next) {
      const a = contactPoint(prev.p, hip), b = contactPoint(next.p, hip);
      const s = (now - prev.t) / (next.t - prev.t);
      const dur = next.t - prev.t;
      // tepe noktası çerçeveden taşmasın
      const top = -(0.6 * 12.4 / (opt.zoom || 1)) + S.ball + 0.3, low = Math.min(a.y, b.y);
      const hgt = Math.max(0.4, Math.min(4.9 * dur * dur * 1.1, low - top));
      ball = { x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s) - hgt * 4 * s * (1 - s), spin: (now - prev.t) * 9 };
    } else if (prev) {
      const c = contactPoint('stall', hip); ball = { x: c.x, y: c.y, spin: 0 };
    } else { const c = contactPoint('stall', hip); ball = { x: c.x, y: c.y, spin: 0 }; }

    // --- çizim ---
    ctx.save();
    const flip = opt.flip ? -1 : 1;
    ctx.translate(W * (opt.flip ? 0.56 : 0.44), H * 0.6);
    ctx.scale(u * flip, u);
    // gölge
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(0.2, groundY, 2.0, 0.28, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    const bsh = Math.max(0.25, 0.6 - (groundY - ball.y) * 0.05);
    ctx.beginPath(); ctx.ellipse(ball.x, groundY, bsh, bsh * 0.28, 0, 0, TAU); ctx.fill();

    const skin = skinOf(ch);
    const c1 = ch.c1 || '#e63946', c2 = ch.c2 || '#ffffff';
    const lw = 0.11;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const ink = 'rgba(10,14,20,0.95)';

    const torsoTop = { x: hip.x + Math.sin(lean) * S.torso, y: hip.y - Math.cos(lean) * S.torso + breath };
    const shoulder = { x: torsoTop.x - 0.05, y: torsoTop.y + 0.35 };

    function leg(side, back) {
      const pose0 = LEG.stand, pose1 = legPose(liftKind[side]);
      const L = lift[side];
      // destek bacağı hafif büker
      const other = lift[side === 'R' ? 'L' : 'R'];
      const a = lerp(pose0.a, pose1.a, L) - other * 0.08 + (side === 'L' ? -0.05 : 0.05);
      const k = lerp(pose0.k, pose1.k, L) + other * 0.12 + Math.max(0, dip) * 0.6;
      const hx = hip.x + (back ? -0.12 : 0.12);
      const knee = { x: hx + Math.sin(a) * S.thigh, y: hip.y + Math.cos(a) * S.thigh };
      const sa = a - k;
      const ankle = { x: knee.x + Math.sin(sa) * S.shin, y: knee.y + Math.cos(sa) * S.shin };
      const sock = back ? shade(c1, -0.35) : c1, boot = back ? '#151a22' : '#1d232d';
      // uyluk (şort) + baldır (çorap)
      // bilekten biraz yukarıda bitir (yuvarlak uç kramponun altından taşmasın)
      const ank2 = { x: lerp(knee.x, ankle.x, 0.9), y: lerp(knee.y, ankle.y, 0.9) };
      ctx.strokeStyle = ink; ctx.lineWidth = 0.78 + lw * 2;
      ctx.beginPath(); ctx.moveTo(hx, hip.y); ctx.lineTo(knee.x, knee.y); ctx.stroke();
      ctx.lineCap = 'butt'; ctx.lineWidth = 0.66 + lw * 2;
      ctx.beginPath(); ctx.moveTo(knee.x, knee.y); ctx.lineTo(ank2.x, ank2.y); ctx.stroke();
      ctx.lineCap = 'round';
      ctx.strokeStyle = back ? shade(skin, -0.2) : skin; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(hx, hip.y); ctx.lineTo(knee.x, knee.y); ctx.stroke();
      ctx.strokeStyle = sock; ctx.lineWidth = 0.66;
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(lerp(knee.x, ankle.x, 0.18), lerp(knee.y, ankle.y, 0.18)); ctx.lineTo(ank2.x, ank2.y); ctx.stroke();
      ctx.lineCap = 'round';
      // şort paçası
      ctx.strokeStyle = back ? shade(c2, -0.3) : c2; ctx.lineWidth = 0.98;
      ctx.beginPath(); ctx.moveTo(hx, hip.y - 0.1); ctx.lineTo(lerp(hx, knee.x, 0.5), lerp(hip.y, knee.y, 0.5)); ctx.stroke();
      // krampon
      const fa = sa + Math.PI / 2 - 0.15 * (1 - L);
      ctx.save(); ctx.translate(ankle.x, ankle.y); ctx.rotate(-sa + (liftKind[side] === 'knee' ? 0 : 0.2 * L));
      ctx.fillStyle = boot; ctx.strokeStyle = ink; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(-0.28, -0.22); ctx.quadraticCurveTo(0.2, -0.32, 0.72, 0.02); ctx.quadraticCurveTo(0.78, 0.24, 0.55, 0.26); ctx.lineTo(-0.32, 0.26); ctx.quadraticCurveTo(-0.42, 0, -0.28, -0.22); ctx.fill(); ctx.stroke();
      ctx.fillStyle = back ? '#555' : '#ffd23f'; ctx.fillRect(-0.15, 0.04, 0.5, 0.06);
      ctx.restore();
      void fa;
    }
    function arm(back) {
      // denge: kaldırılan bacağın tersi kol açılır
      const swing = (back ? lift.R : lift.L) * 0.45 + (nearHead ? 0.3 : 0) + 0.1;
      const ua = (back ? -0.22 : 0.18) - swing * (back ? 0.55 : -0.6) + Math.sin(now * 2.2 + (back ? 1 : 0)) * 0.05;
      const sx = shoulder.x + (back ? -0.15 : 0.12), sy = shoulder.y;
      const el = { x: sx + Math.sin(ua) * S.upper, y: sy + Math.cos(ua) * S.upper };
      const fa = ua + (back ? -0.45 : 0.65);
      const hd = { x: el.x + Math.sin(fa) * S.fore, y: el.y + Math.cos(fa) * S.fore };
      ctx.strokeStyle = ink; ctx.lineWidth = 0.52 + lw * 2;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(el.x, el.y); ctx.lineTo(hd.x, hd.y); ctx.stroke();
      ctx.strokeStyle = back ? shade(skin, -0.2) : skin; ctx.lineWidth = 0.46;
      ctx.beginPath(); ctx.moveTo(lerp(sx, el.x, 0.5), lerp(sy, el.y, 0.5)); ctx.lineTo(el.x, el.y); ctx.lineTo(hd.x, hd.y); ctx.stroke();
      ctx.strokeStyle = back ? shade(c1, -0.35) : c1; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(lerp(sx, el.x, 0.55), lerp(sy, el.y, 0.55)); ctx.stroke();
      ctx.fillStyle = back ? shade(skin, -0.2) : skin; ctx.strokeStyle = ink; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(hd.x, hd.y, 0.27, 0, TAU); ctx.fill(); ctx.stroke();
    }
    function torso() {
      ctx.save();
      ctx.translate(hip.x, hip.y); ctx.rotate(lean);
      const tw = 1.25, th = S.torso + breath;
      const path = () => { ctx.beginPath(); ctx.moveTo(-tw * 0.55, 0.15); ctx.lineTo(-tw * 0.62, -th + 0.35); ctx.quadraticCurveTo(-tw * 0.55, -th - 0.05, 0, -th); ctx.quadraticCurveTo(tw * 0.62, -th - 0.02, tw * 0.6, -th + 0.4); ctx.quadraticCurveTo(tw * 0.72, -th * 0.5, tw * 0.55, 0.15); ctx.closePath(); };
      path(); ctx.fillStyle = c1; ctx.fill();
      ctx.save(); path(); ctx.clip(); drawPattern(ctx, ch.pattern, c2, -tw, -th - 0.2, tw * 2, th + 0.6); ctx.restore();
      path(); ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.stroke();
      // numara
      ctx.font = '900 0.85px Rubik, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const light = lum(c1) > 0.6;
      ctx.lineWidth = 0.1; ctx.strokeStyle = light ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.6)';
      ctx.save(); ctx.translate(0.08, -th * 0.5); ctx.scale(flip, 1);
      ctx.strokeText(String(ch.number == null ? 10 : ch.number), 0, 0); ctx.fillStyle = light ? '#111' : '#fff'; ctx.fillText(String(ch.number == null ? 10 : ch.number), 0, 0);
      ctx.restore();
      // şort beli
      ctx.fillStyle = c2; ctx.strokeStyle = ink; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(-tw * 0.58, -0.05); ctx.lineTo(tw * 0.58, -0.05); ctx.lineTo(tw * 0.6, 0.55); ctx.lineTo(-tw * 0.6, 0.55); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    function head() {
      const hc = { x: torsoTop.x + 0.18, y: torsoTop.y - S.head * 0.95 };
      // topa bak
      const look = Math.atan2(ball.y - hc.y, ball.x - hc.x);
      const tilt = Math.max(-0.35, Math.min(0.35, (ball.y - hc.y) * 0.08));
      ctx.save(); ctx.translate(hc.x, hc.y); ctx.rotate(tilt);
      const r = S.head;
      // boyun
      ctx.fillStyle = skin; ctx.strokeStyle = ink; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.rect(-0.22, r * 0.6, 0.44, 0.45); ctx.fill(); ctx.stroke();
      drawHairBack(ctx, r, ch);
      // kafa
      ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r, 0, 0, TAU); ctx.fill(); ctx.stroke();
      // kulak
      ctx.beginPath(); ctx.ellipse(-0.36, 0.16, 0.15, 0.21, -0.15, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(80,40,20,0.4)'; ctx.lineWidth = 0.045; ctx.beginPath(); ctx.arc(-0.33, 0.16, 0.08, Math.PI * 0.6, Math.PI * 1.4); ctx.stroke(); ctx.strokeStyle = ink; ctx.lineWidth = lw;
      // burun
      ctx.beginPath(); ctx.moveTo(r * 0.9, -0.05); ctx.quadraticCurveTo(r * 1.12, 0.12, r * 0.9, 0.22); ctx.fillStyle = skin; ctx.fill(); ctx.stroke();
      drawFace(ctx, r, ch, look - tilt, now, skin);
      drawHairFront(ctx, r, ch);
      drawAcc(ctx, r, ch, c2);
      ctx.restore();
    }
    function drawBall() {
      ctx.save(); ctx.translate(ball.x, ball.y); ctx.rotate(ball.spin);
      ctx.fillStyle = '#fbfbfb'; ctx.strokeStyle = ink; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(0, 0, S.ball, 0, TAU); ctx.fill();
      ctx.fillStyle = '#222';
      for (let k = 0; k < 5; k++) { const a = k * TAU / 5; ctx.beginPath(); ctx.arc(Math.cos(a) * S.ball * 0.62, Math.sin(a) * S.ball * 0.62, S.ball * 0.2, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, 0, S.ball * 0.24, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, S.ball, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    arm(true);
    leg('L', true);
    torso();
    leg('R', false);
    head();
    arm(false);
    drawBall();
    ctx.restore();
  }

  function drawPattern(ctx, pat, c, x, y, w, h) {
    ctx.fillStyle = c;
    const step = 0.42;
    switch (pat) {
      case 'dikey': for (let i = x; i < x + w; i += step * 2) ctx.fillRect(i, y, step, h); break;
      case 'yatay': for (let i = y; i < y + h; i += step * 2) ctx.fillRect(x, i, w, step); break;
      case 'yarim': ctx.fillRect(x + w / 2, y, w / 2, h); break;
      case 'capraz': ctx.beginPath(); ctx.moveTo(x, y + h * 0.25); ctx.lineTo(x + w, y + h * 0.65); ctx.lineTo(x + w, y + h * 0.85); ctx.lineTo(x, y + h * 0.45); ctx.fill(); break;
      case 'halka': ctx.fillRect(x, y + h * 0.42, w, h * 0.16); break;
      case 'dama': for (let i = 0; i * step < w; i++) for (let j = 0; j * step < h; j++) if ((i + j) % 2) ctx.fillRect(x + i * step, y + j * step, step, step); break;
      case 'sevron': ctx.beginPath(); ctx.moveTo(x, y + h * 0.3); ctx.lineTo(x + w / 2, y + h * 0.5); ctx.lineTo(x + w, y + h * 0.3); ctx.lineTo(x + w, y + h * 0.45); ctx.lineTo(x + w / 2, y + h * 0.65); ctx.lineTo(x, y + h * 0.45); ctx.fill(); break;
      default: // düz: yaka + kol bandı
        ctx.fillRect(x, y + 0.15, w, 0.22);
    }
  }
  // ---- yüz ----
  function drawFace(ctx, r, ch, look, now, skin) {
    const e = ch.eyes || 'normal';
    const ex = r * 0.48, ey = -0.1;
    const blink = e !== 'havali' && (now % 4.3) < 0.12;
    const brow = shade(ch.hairColor || '#1b1b1b', -0.15);
    // yanak
    if (e === 'sevimli' || e === 'normal') { ctx.fillStyle = 'rgba(255,110,110,0.22)'; ctx.beginPath(); ctx.ellipse(r * 0.42, 0.3, 0.2, 0.12, 0, 0, TAU); ctx.fill(); }
    // göz
    if (e === 'havali') {
      ctx.fillStyle = '#121212'; ctx.beginPath(); ctx.moveTo(ex - 0.3, ey - 0.16); ctx.lineTo(ex + 0.34, ey - 0.16); ctx.quadraticCurveTo(ex + 0.32, ey + 0.2, ex + 0.02, ey + 0.18); ctx.quadraticCurveTo(ex - 0.28, ey + 0.16, ex - 0.3, ey - 0.16); ctx.fill();
      ctx.strokeStyle = '#121212'; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.moveTo(ex - 0.3, ey - 0.12); ctx.lineTo(-r * 0.3, ey - 0.08); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(ex + 0.12, ey - 0.08); ctx.lineTo(ex + 0.22, ey + 0.04); ctx.stroke();
    } else {
      const big = e === 'sevimli' ? 1.18 : 1;
      const w = 0.17 * big, h = (e === 'uykulu' ? 0.16 : 0.23) * big;
      if (blink) { ctx.strokeStyle = 'rgba(20,14,10,0.9)'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.arc(ex, ey - 0.02, w, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
      else {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(20,14,10,0.9)'; ctx.lineWidth = 0.055;
        ctx.beginPath(); ctx.ellipse(ex, ey, w, h, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.save(); ctx.beginPath(); ctx.ellipse(ex, ey, w, h, 0, 0, TAU); ctx.clip();
        const px = ex + Math.cos(look) * 0.07, py = ey + Math.sin(look) * 0.08;
        ctx.fillStyle = '#5a3a1e'; ctx.beginPath(); ctx.arc(px, py, 0.12 * big, 0, TAU); ctx.fill();
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(px, py, 0.065 * big, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px + 0.04, py - 0.045, 0.032 * big, 0, TAU); ctx.fill();
        if (e === 'uykulu' || e === 'kizgin') { ctx.fillStyle = shade(skin, -0.08); ctx.fillRect(ex - 0.3, ey - h - 0.02, 0.6, e === 'uykulu' ? h * 1.05 : h * 0.55); }
        ctx.restore();
        ctx.strokeStyle = 'rgba(20,14,10,0.9)'; ctx.lineWidth = 0.065;
        ctx.beginPath(); ctx.arc(ex, ey + (e === 'uykulu' ? 0.06 : 0), w * 1.02, Math.PI * 1.1, Math.PI * 1.95); ctx.stroke(); // üst kapak
      }
    }
    // kaş
    ctx.strokeStyle = brow; ctx.lineCap = 'round'; ctx.lineWidth = e === 'kizgin' ? 0.12 : 0.095;
    ctx.beginPath();
    if (e === 'kizgin') { ctx.moveTo(ex - 0.22, ey - 0.36); ctx.lineTo(ex + 0.22, ey - 0.22); }
    else if (e === 'sevimli') { ctx.moveTo(ex - 0.2, ey - 0.4); ctx.quadraticCurveTo(ex, ey - 0.52, ex + 0.2, ey - 0.42); }
    else if (e === 'uykulu') { ctx.moveTo(ex - 0.2, ey - 0.3); ctx.lineTo(ex + 0.2, ey - 0.32); }
    else { ctx.moveTo(ex - 0.21, ey - 0.36); ctx.quadraticCurveTo(ex, ey - 0.46, ex + 0.21, ey - 0.37); }
    ctx.stroke();
    // ağız
    ctx.strokeStyle = 'rgba(70,25,20,0.9)'; ctx.lineWidth = 0.065;
    const mx = r * 0.6, my = 0.44;
    ctx.beginPath();
    if (e === 'kizgin') { ctx.moveTo(mx - 0.14, my + 0.05); ctx.quadraticCurveTo(mx, my - 0.04, mx + 0.16, my + 0.03); ctx.stroke(); }
    else if (e === 'uykulu') { ctx.moveTo(mx - 0.1, my); ctx.lineTo(mx + 0.12, my); ctx.stroke(); }
    else if (e === 'havali') { ctx.moveTo(mx - 0.12, my + 0.02); ctx.quadraticCurveTo(mx + 0.04, my + 0.08, mx + 0.17, my - 0.05); ctx.stroke(); }
    else if (e === 'sevimli') { ctx.fillStyle = '#7a2a22'; ctx.moveTo(mx - 0.14, my - 0.03); ctx.quadraticCurveTo(mx + 0.02, my + 0.24, mx + 0.18, my - 0.03); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else { ctx.moveTo(mx - 0.15, my - 0.02); ctx.quadraticCurveTo(mx + 0.02, my + 0.13, mx + 0.17, my - 0.03); ctx.stroke(); }
  }

  // ---- saç: kafa ovaline oturan takke + stile göre hacim ----
  function hairCol(ch) { return ch.hairColor || '#1b1b1b'; }
  function capPath(ctx, r, o) {
    // o: front (alın çizgisi x), fy (alın çizgisi y), nape (ense y)
    const f = o.front, fy = o.fy, n = o.nape;
    ctx.beginPath();
    ctx.moveTo(f * r, fy * r);
    ctx.quadraticCurveTo(r * 0.15, fy * r - 0.02, -r * 0.12, -r * 0.18);   // şakak
    ctx.lineTo(-r * 0.14, r * 0.2);                                         // favori
    ctx.quadraticCurveTo(-r * 0.3, r * 0.05, -r * 0.6, r * 0.08);           // kulak üstü
    ctx.quadraticCurveTo(-r * 0.7, n * r, -r * 0.55, (n + 0.1) * r);        // ense
    ctx.lineTo(-r * 1.3, r * 0.6); ctx.lineTo(-r * 1.3, -r * 1.4); ctx.lineTo(r * 1.4, -r * 1.4); ctx.lineTo(r * 1.4, fy * r - 0.3);
    ctx.closePath();
  }
  function fillCap(ctx, r, ch, o, alpha) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, -0.02, r * 1.02, r * 1.07, 0, 0, TAU); ctx.clip();
    capPath(ctx, r, o);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = hairCol(ch); ctx.fill();
    // ışık + tel çizgileri
    ctx.strokeStyle = shade(hairCol(ch), 0.28); ctx.lineWidth = 0.07; ctx.globalAlpha *= 0.7;
    ctx.beginPath(); ctx.arc(-0.05, -0.05, r * 0.78, -Math.PI * 0.85, -Math.PI * 0.45); ctx.stroke();
    ctx.strokeStyle = shade(hairCol(ch), -0.35); ctx.lineWidth = 0.04;
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(r * 0.25, r * 0.15, r * (0.65 + k * 0.12), -Math.PI * 0.95, -Math.PI * 0.62); ctx.stroke(); }
    ctx.restore();
    // dış kontur (kafanın üst sırtı)
    ctx.save(); ctx.beginPath(); capPath(ctx, r, o); ctx.clip();
    ctx.strokeStyle = 'rgba(10,14,20,0.95)'; ctx.lineWidth = 0.1;
    ctx.beginPath(); ctx.ellipse(0, -0.02, r * 1.02, r * 1.07, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  function drawHairBack(ctx, r, ch) {
    const hc = hairCol(ch), ink = 'rgba(10,14,20,0.95)';
    ctx.fillStyle = hc; ctx.strokeStyle = ink; ctx.lineWidth = 0.1;
    switch (ch.hair) {
      case 'afro': {
        const puffs = [[-0.2, -0.55, 0.85], [0.35, -0.75, 0.6], [-0.8, -0.2, 0.7], [-0.75, 0.35, 0.55], [-0.15, -0.95, 0.55], [0.55, -0.35, 0.45]];
        ctx.beginPath(); for (const [x, y, q] of puffs) { ctx.moveTo(x * r + q * r, y * r); ctx.arc(x * r, y * r, q * r, 0, TAU); } ctx.fill();
        ctx.save(); ctx.lineWidth = 0.2; ctx.beginPath(); for (const [x, y, q] of puffs) { ctx.moveTo(x * r + q * r, y * r); ctx.arc(x * r, y * r, q * r, 0, TAU); } ctx.stroke(); ctx.restore();
        ctx.beginPath(); for (const [x, y, q] of puffs) { ctx.moveTo(x * r + q * r * 0.95, y * r); ctx.arc(x * r, y * r, q * r * 0.95, 0, TAU); } ctx.fill();
        break;
      }
      case 'uzun':
        ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.9); ctx.quadraticCurveTo(-r * 1.35, -r * 0.7, -r * 1.15, r * 0.6);
        ctx.quadraticCurveTo(-r * 1.1, r * 1.5, -r * 0.55, r * 1.75); ctx.quadraticCurveTo(-r * 0.45, r * 1.1, -r * 0.3, r * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = shade(hc, -0.35); ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-r * 0.95, r * 0.1); ctx.quadraticCurveTo(-r * 1.0, r * 1.0, -r * 0.7, r * 1.55); ctx.stroke();
        break;
      case 'atkuyrugu':
        ctx.beginPath(); ctx.moveTo(-r * 0.85, -r * 0.45); ctx.quadraticCurveTo(-r * 1.75, -r * 0.2, -r * 1.45, r * 0.9); ctx.quadraticCurveTo(-r * 1.25, r * 0.4, -r * 0.8, -r * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
    }
  }
  function drawHairFront(ctx, r, ch) {
    const hc = hairCol(ch), ink = 'rgba(10,14,20,0.95)';
    switch (ch.hair) {
      case 'yok':
        ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r, 0, 0, TAU); ctx.clip();
        ctx.fillStyle = 'rgba(0,0,0,0.08)'; capPath(ctx, r, { front: 0.4, fy: -0.7, nape: 0.4 }); ctx.fill(); ctx.restore();
        break;
      case 'kisa': fillCap(ctx, r, ch, { front: 0.62, fy: -0.62, nape: 0.42 }); break;
      case 'kase':
        fillCap(ctx, r, ch, { front: 0.92, fy: -0.38, nape: 0.55 });
        ctx.strokeStyle = shade(hc, -0.4); ctx.lineWidth = 0.05;
        for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(r * (0.2 + k * 0.18), -r * 0.75); ctx.lineTo(r * (0.24 + k * 0.18), -r * 0.42); ctx.stroke(); }
        break;
      case 'diken': {
        fillCap(ctx, r, ch, { front: 0.58, fy: -0.6, nape: 0.4 });
        ctx.fillStyle = hc; ctx.strokeStyle = ink; ctx.lineWidth = 0.09; ctx.lineJoin = 'round';
        const n = 7;
        for (let k = 0; k < n; k++) {
          const a = -2.75 + k * 0.32, len = 1.42 + (k % 2) * 0.12;
          const b1 = a - 0.16, b2 = a + 0.16;
          ctx.beginPath(); ctx.moveTo(Math.cos(b1) * r * 0.88, Math.sin(b1) * r * 0.92); ctx.lineTo(Math.cos(a + 0.12) * r * len, Math.sin(a + 0.12) * r * len); ctx.lineTo(Math.cos(b2) * r * 0.88, Math.sin(b2) * r * 0.92); ctx.fill(); ctx.stroke();
        }
        break;
      }
      case 'ibik':
        fillCap(ctx, r, ch, { front: 0.5, fy: -0.62, nape: 0.4 }, 0.35);
        ctx.fillStyle = hc; ctx.strokeStyle = ink; ctx.lineWidth = 0.09;
        ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.78); ctx.quadraticCurveTo(r * 0.5, -r * 1.55, -r * 0.1, -r * 1.65); ctx.quadraticCurveTo(-r * 0.75, -r * 1.5, -r * 0.95, -r * 0.55);
        ctx.quadraticCurveTo(-r * 0.3, -r * 1.05, r * 0.55, -r * 0.78); ctx.fill(); ctx.stroke();
        break;
      case 'afro': fillCap(ctx, r, ch, { front: 0.7, fy: -0.55, nape: 0.5 }); break;
      case 'atkuyrugu':
        fillCap(ctx, r, ch, { front: 0.66, fy: -0.58, nape: 0.3 });
        ctx.fillStyle = '#ff5d8f'; ctx.strokeStyle = ink; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.ellipse(-r * 0.86, -r * 0.32, 0.1, 0.18, 0.5, 0, TAU); ctx.fill(); ctx.stroke();
        break;
      case 'uzun':
        fillCap(ctx, r, ch, { front: 0.75, fy: -0.5, nape: 0.6 });
        ctx.fillStyle = hc; ctx.strokeStyle = ink; ctx.lineWidth = 0.08;
        ctx.beginPath(); ctx.moveTo(-r * 0.05, -r * 0.2); ctx.quadraticCurveTo(-r * 0.25, r * 0.6, -r * 0.05, r * 1.05); ctx.lineTo(-r * 0.4, r * 0.95); ctx.quadraticCurveTo(-r * 0.55, r * 0.3, -r * 0.4, -r * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      default: fillCap(ctx, r, ch, { front: 0.62, fy: -0.62, nape: 0.42 });
    }
  }
  function drawAcc(ctx, r, ch, c2) {
    ctx.strokeStyle = 'rgba(10,14,20,0.95)'; ctx.lineWidth = 0.1;
    switch (ch.acc) {
      case 'sapka':
        ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(-r * 0.98, -r * 0.2); ctx.quadraticCurveTo(-r * 0.9, -r * 1.25, r * 0.2, -r * 1.05); ctx.quadraticCurveTo(r * 0.85, -r * 0.85, r * 0.85, -r * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = shade(c2, -0.25); ctx.beginPath(); ctx.moveTo(r * 0.5, -r * 0.45); ctx.lineTo(r * 1.55, -r * 0.35); ctx.lineTo(r * 1.5, -r * 0.22); ctx.lineTo(r * 0.5, -r * 0.3); ctx.fill(); ctx.stroke(); break;
      case 'bandana': ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(-r * 0.95, -r * 0.35); ctx.quadraticCurveTo(0, -r * 0.75, r * 0.88, -r * 0.48); ctx.lineTo(r * 0.9, -r * 0.3); ctx.quadraticCurveTo(0, -r * 0.55, -r * 0.95, -r * 0.15); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r * 0.95, -r * 0.25); ctx.lineTo(-r * 1.4, -r * 0.05); ctx.lineTo(-r * 1.3, r * 0.15); ctx.fill(); ctx.stroke(); break;
      case 'tac': ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.95); ctx.lineTo(-r * 0.5, -r * 1.55); ctx.lineTo(-r * 0.2, -r * 1.2); ctx.lineTo(0.05, -r * 1.65); ctx.lineTo(r * 0.3, -r * 1.2); ctx.lineTo(r * 0.55, -r * 1.55); ctx.lineTo(r * 0.55, -r * 0.95); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'kulaklik': ctx.strokeStyle = '#222'; ctx.lineWidth = 0.16; ctx.beginPath(); ctx.arc(-0.1, -0.05, r * 1.08, -Math.PI * 0.95, -Math.PI * 0.08); ctx.stroke();
        ctx.fillStyle = c2; ctx.strokeStyle = 'rgba(10,14,20,0.95)'; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.ellipse(-0.18, 0.08, 0.26, 0.34, 0, 0, TAU); ctx.fill(); ctx.stroke(); break;
      case 'biyik': ctx.fillStyle = ch.hairColor || '#1b1b1b'; ctx.beginPath(); ctx.ellipse(r * 0.72, 0.28, 0.24, 0.08, -0.15, 0, TAU); ctx.fill(); break;
      case 'yara': ctx.strokeStyle = '#a33'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(r * 0.3, -0.45); ctx.lineTo(r * 0.55, 0.1); ctx.stroke(); break;
    }
  }

  TP.drawHero = drawHero;
})();
