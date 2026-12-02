// cx_coop — ARKADAŞLA CO-OP KARİYER (aynı klavye)
//
// Mevcut bir kariyere ikinci bir oyuncu ("arkadaşın") davet edilir. Arkadaş aynı kulüpte takım arkadaşın olur,
// oynanan maçlarda spec.player2 ile aynı takımda ikinci insan olarak sahaya çıkar (P1: WASD+Space…, P2: oklar+L…).
// Arkadaşın bütün durumu eklenti durumunda (S.ext.coop) saklanır: özellikler, seviye/XP, gelişim puanı, deste, form,
// notlar, sezon & kariyer istatistikleri, moral, kondisyon, kulüpteki rolü. Ana oyuncu transfer olunca arkadaşına
// "birlikte gelsin mi?" seçimi sorulur; gelmezse co-op duraklar, aynı kulüpte buluşunca yeniden başlar.
//
// Mantık: TP.Career.use({ id:'coop', … })   ·   Dışa açık yardımcı API: TP.CareerCoop
// Arayüz (yalnızca tarayıcıda): "Arkadaşım" sekmesi + home/prematch/post/ceremony/career/retired yuvaları.
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};
  if (!TP.Career || !TP.Career.use) return;
  const CR = TP.Career, I = CR._int;
  const ID = 'coop';
  const SUB_FRAC = 0.33;
  const ATTRS = CR.ATTRS;
  const ROLES = CR.ROLES;
  const ROLE_TXT = { start: 'İlk 11', sub: 'Yedek', out: 'Kadro dışı', inj: 'Sakat' };

  // ---------------------------------------------------------------- küçük yardımcılar
  const rnd = () => I.rnd();
  const ri = (a, b) => I.ri(a, b);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const r1 = (v) => Math.round(v * 10) / 10;
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 0.8165;
  function poisson(l) { l = Math.max(0.02, l); const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd(); } while (p > L && k < 20); return k - 1; }
  const S = () => I.S();
  const ST = () => (S() ? CR.ext(ID) : null);
  const lgOf = (lid) => (I.D().LEAGUES || []).find(l => l.id === lid) || { id: lid, tier: 5, fmt: 3, country: 'TR' };
  const tierOf = (cid) => cid ? (lgOf(CR.club(cid).league).tier || 5) : 6;
  const wk = () => S().season * 100 + S().week;
  const calKey = () => { const s = S(); return s && s.cal ? String(s.cal[s.week] || '') : ''; };
  function ovrRawOf(attr, pos) { const w = (CR.POS[pos] || CR.POS.MF).w; let s = 0; for (const k of ATTRS) s += (attr[k] || 0) * w[k]; return s; }
  const fOvr = (p) => CR.ovrOf(p.attr, p.pos);
  const xpNeed = (l) => 200 + 42 * l;
  const attrNeed = (a) => 40 + Math.max(0, a - 40) * 5.5;
  const attrCost = (a) => a < 55 ? 1 : a < 65 ? 2 : a < 75 ? 3 : a < 85 ? 4 : 5;
  function canRaise(p, k) { if (p.attr[k] >= 99) return false; const a = Object.assign({}, p.attr); a[k]++; return ovrRawOf(a, p.pos) <= p.pot + 0.49; }
  function roleFor(o, clubR, age) { const d = o - clubR; if (d >= 6) return 4; if (d >= 1) return 3; if (d >= -4) return 2; if (d >= -9 || age >= 21) return 1; return 0; }
  function wageFor(clubR, role, o) {
    const rm = [0.35, 0.6, 0.85, 1.15, 1.7][role] || 1;
    return Math.max(25, Math.round(45 * Math.pow(1.14, clubR - 40) * rm * (1 + clamp((o - clubR) * 0.025, -0.25, 0.4)) / 5) * 5);
  }
  const formAvg = (p) => p.form && p.form.length ? p.form.reduce((a, b) => a + b, 0) / p.form.length : 6.5;
  const save = () => I.save();
  const msg = (type, title, body, extra) => I.msg(type, title, body, extra);
  const validCard = (k) => !!(TP.ABILITIES && TP.ABILITIES[k]);
  const abilityKeys = () => (TP.ABILITY_KEYS || Object.keys(TP.ABILITIES || {}));
  const defaultTraining = (pos) => pos === 'FW' ? 'shoot' : pos === 'MF' ? 'pass' : 'gym';
  const trainingDef = (id) => { const T = I.D().TRAINING || []; return T.find(t => t.id === id) || T[0] || { id: 'rest', name: 'Dinlenme', attrs: [] }; };

  // ---------------------------------------------------------------- durum
  function blankSS(season) { return { season, apps: 0, starts: 0, goals: 0, assists: 0, motm: 0, rsum: 0, combos: 0, together: 0, lg: { apps: 0, goals: 0, assists: 0 } }; }
  function blankCS() { return { apps: 0, starts: 0, goals: 0, assists: 0, motm: 0, rsum: 0, combos: 0, together: 0 }; }
  function ensure(st) {
    if (!st) return st;
    st.v = st.v || 1;
    if (!st.on) return st;
    const p = st.p;
    p.prog = p.prog || { pac: 0, sho: 0, pas: 0, dri: 0, phy: 0, sta: 0 };
    p.cards = (p.cards || []).filter(validCard); p.deck = (p.deck || []).filter(k => p.cards.includes(k));
    if (!p.cards.length) { const k = validCard(p.char && p.char.ability) ? p.char.ability : abilityKeys()[0]; p.cards = [k]; }
    if (!p.deck.length) p.deck = [p.cards[0]];
    p.slots = clamp(p.slots || 1, 1, 3); p.form = p.form || []; p.tokens = p.tokens || 0; p.dp = p.dp || 0;
    p.training = p.training || defaultTraining(p.pos);
    st.cs = st.cs || blankCS(); st.hist = st.hist || []; st.awards = st.awards || []; st.trophies = st.trophies || [];
    if (!st.ss) st.ss = blankSS(S().season); // sezon değişince playFriend/view tembel sıfırlar (kayıt döngüsü bozulmasın)
    if (st.role == null) st.role = 2;
    if (st.lastMain === undefined) st.lastMain = S().club;
    return st;
  }
  const together = (st) => !!(st && st.on && !st.p.retired && st.club && st.club === S().club);

  // ---------------------------------------------------------------- arkadaşı yarat
  function invite(o) {
    const s = S(), st = ST();
    if (!s || !st) return { ok: false, msg: 'Aktif kariyer yok.' };
    if (st.on) return { ok: false, msg: 'Zaten bir arkadaşın kariyerde.' };
    if (s.phase !== 'season' || !s.club) return { ok: false, msg: 'Önce bir kulüple sözleşme imzalamalısın.' };
    o = o || {};
    const pos = CR.POS[o.pos] ? o.pos : 'MF';
    const name = String(o.name || (o.char && o.char.name) || 'Arkadaşım').trim().slice(0, 14) || 'Arkadaşım';
    const ch = TP.sanitizeChar ? TP.sanitizeChar(Object.assign({}, o.char || (TP.randomChar ? TP.randomChar(name) : {}), { name }), 1) : Object.assign({}, o.char || {}, { name });
    ch.name = name;
    const attr = {}; for (const k of ATTRS) attr[k] = CR.POS[pos].base[k] + ri(-2, 2);
    const mainOvr = I.ovr();
    const p = { name, pos, char: ch, age: Math.floor(s.p.age), attr, prog: { pac: 0, sho: 0, pas: 0, dri: 0, phy: 0, sta: 0 },
      pot: clamp(s.p.pot + ri(-3, 2), 78, 94), xp: 0, level: Math.max(1, s.p.level - 1), dp: 0, tokens: 0, fitness: 90, morale: 66, trust: 50,
      injury: null, cards: [], deck: [], slots: 1, form: [], training: defaultTraining(pos), peak: 0, retired: false };
    // ana oyuncunun gelişimine yakın başlasın (aynı yaşta, aynı yolda büyüyorlar)
    const target = Math.max(fOvr(p), mainOvr + ri(-3, 1));
    const w = CR.POS[pos].w; const order = ATTRS.slice().sort((a, b) => w[b] - w[a]);
    for (let guard = 0; guard < 400 && fOvr(p) < target; guard++) { const k = order[guard % 3 === 2 ? ri(0, 5) : ri(0, 2)]; if (canRaise(p, k)) p.attr[k]++; else if (!ATTRS.some(x => canRaise(p, x))) break; }
    p.peak = fOvr(p);
    // deste: karakterin yeteneği + ilerlemeye göre 1-3 kart
    const first = validCard(ch.ability) ? ch.ability : abilityKeys()[0];
    p.cards = [first]; p.deck = [first];
    p.slots = slotsWanted(p, s.club, 1);
    const pool = abilityKeys().filter(k => k !== first).sort(() => rnd() - 0.5);
    while (p.cards.length < Math.min(p.slots, s.p.cards.length || 1) && pool.length) { const k = pool.pop(); p.cards.push(k); p.deck.push(k); }
    Object.assign(st, { v: 1, on: true, p, club: s.club, lastMain: s.club, invitedSeason: s.season, invitedYear: I.START_YEAR + s.season - 1,
      role: roleFor(fOvr(p), CR.club(s.club).rating, p.age), ss: blankSS(s.season), cs: blankCS(), hist: [], awards: [], trophies: [], pend: null, last: null, cur: null, doneKey: null, pitchKey: null, reunions: 0 });
    p.trust = [40, 44, 50, 58, 66][st.role];
    msg('club', `${name} takıma katıldı!`, `Çocukluk arkadaşın ${name} (${CR.POS[pos].name}) ${CR.clubName(s.club)} ile sözleşme imzaladı. Artık aynı formayı giyiyorsunuz!\n\nOynadığın maçlarda ${name} ikinci oyuncu olarak sahada: oklar ile hareket, L şut, K koşu, U/I/O yetenek, J pas iste.`, { icon: '👥' });
    save();
    return { ok: true, msg: `${name} kariyere katıldı!` };
  }
  function slotsWanted(p, clubId, cur) {
    let want = Math.max(1, cur || 1);
    if (clubId && tierOf(clubId) <= 4) want = Math.max(want, 2);
    if (clubId && (fOvr(p) >= 75 || tierOf(clubId) === 1)) want = 3;
    return clamp(want, 1, 3);
  }

  // ---------------------------------------------------------------- kulüp eşitleme (transfer)
  function moveChoice(st, clubId, kind) {
    const c = CR.club(clubId), p = st.p;
    const role = roleFor(fOvr(p), c.rating, p.age);
    const body = kind === 'join'
      ? `${CR.clubName(clubId)} ile anlaştın. Yönetim, arkadaşın ${p.name} için de bir teklif hazırladı: ${ROLES[role]} rolü, haftalık ${CR.money(wageFor(c.rating, role, fOvr(p)))}.\n\n${p.name} seninle gelsin mi? Gelmezse ${CR.clubName(st.club)} kulübünde kalır ve aynı kulüpte buluşana kadar co-op maçlar duraklar.`
      : `${CR.clubName(clubId)}, arkadaşın ${p.name} için ${CR.clubName(st.club)} kulübüyle anlaşmaya vardı (${ROLES[role]} rolü). Kabul edersen yeniden aynı takımda oynarsınız!`;
    const m = msg('agent', kind === 'join' ? `${p.name} de seninle gelsin mi?` : `Yeniden birlikte: ${p.name} için teklif`, body,
      { icon: '👥', choices: [{ t: kind === 'join' ? 'Birlikte gidelim' : 'Evet, gelsin', fx: { morale: 3 } }, { t: kind === 'join' ? 'Kulübünde kalsın' : 'Şimdilik hayır', fx: { morale: -1 } }] });
    st.pend = { id: m.id, club: clubId, kind, role, season: S().season };
    save();
  }
  function joinClub(st, clubId, role) {
    const p = st.p, prev = st.club;
    st.club = clubId;
    st.role = role != null ? role : roleFor(fOvr(p), CR.club(clubId).rating, p.age);
    p.trust = [40, 44, 50, 58, 66][st.role];
    p.morale = clamp(p.morale + 8, 0, 100);
    st.pend = null; if (prev && prev !== clubId) st.reunions = (st.reunions || 0) + 1;
    p.slots = slotsWanted(p, clubId, p.slots);
    msg('news', `${p.name} ${CR.clubName(clubId)} kulübünde!`, `İkili yeniden aynı formada! ${p.name}, ${CR.clubName(clubId)} ile ${ROLES[st.role]} rolünde sözleşme imzaladı. Co-op maçlar kaldığı yerden devam ediyor.`, { icon: '🤝' });
  }
  function resolvePend(st) {
    if (!st.pend) return;
    const m = CR.inbox().find(x => x.id === st.pend.id);
    if (m && m.done == null) {
      if (st.pend.kind === 'join' && S().club !== st.pend.club) { m.done = 1; m.read = true; m.reply = 'Teklif geçersiz kaldı'; st.pend = null; }
      return;
    }
    const pd = st.pend; st.pend = null;
    if (m && m.done === 0 && S().club === pd.club) joinClub(st, pd.club, pd.role);
    else if (pd.kind === 'join') msg('club', `${st.p.name} kulübünde kalıyor`, `${st.p.name}, ${CR.clubName(st.club)} kulübünde kalmaya karar verdi. Co-op duraklatıldı: aynı kulüpte buluşunca maçlara yeniden birlikte çıkacaksınız. Transfer dönemlerinde kulübün onu yeniden isteyebilir.`, { icon: '⏸️' });
  }
  function sync() {
    const st = ST(); if (!st || !st.on || st.p.retired) return;
    ensure(st);
    resolvePend(st);
    const cur = S().club;
    if (cur === st.lastMain) return;
    const prev = st.lastMain; st.lastMain = cur;
    if (!cur) {
      if (st.pend) { const m = CR.inbox().find(x => x.id === st.pend.id); if (m && m.done == null) { m.done = 1; m.read = true; m.reply = 'Teklif geçersiz kaldı'; } st.pend = null; }
      if (prev && st.club === prev) msg('club', 'Yollarınız şimdilik ayrıldı', `Sözleşmen bittiği için ${CR.clubName(prev)} kulübünden ayrıldın; ${st.p.name} kulüpte kalıyor. Co-op duraklatıldı. Yeni kulübün belli olunca ${st.p.name}'ı da yanına çağırabilirsin.`, { icon: '⏸️' });
      save(); return;
    }
    if (st.club === cur) {
      if (st.pend) { const m = CR.inbox().find(x => x.id === st.pend.id); if (m && m.done == null) { m.done = 1; m.read = true; m.reply = 'Gerek kalmadı'; } st.pend = null; }
      st.reunions = (st.reunions || 0) + 1;
      msg('news', 'Yeniden aynı takımdasınız!', `${CR.clubName(cur)} formasıyla ${st.p.name} ile yeniden takım arkadaşısınız. Co-op maçlar devam ediyor!`, { icon: '🤝' });
      save(); return;
    }
    if (st.pend) { const m = CR.inbox().find(x => x.id === st.pend.id); if (m && m.done == null) { m.done = 1; m.read = true; m.reply = 'Teklif geçersiz kaldı'; } st.pend = null; }
    moveChoice(st, cur, 'join');
  }
  // UI: "Kulübüme öner" (transfer dönemi başına bir kez)
  function pitch() {
    const st = ST(); if (!st || !st.on) return { ok: false, msg: '' };
    sync();
    const s = S();
    if (together(st)) return { ok: false, msg: 'Zaten aynı takımdasınız.' };
    if (!s.club) return { ok: false, msg: 'Önce kendine bir kulüp bul.' };
    if (!CR.windowOpen()) return { ok: false, msg: 'Transfer dönemi kapalı. Yaz ya da devre arası dönemini bekle.' };
    if (st.pend) return { ok: false, msg: 'Bekleyen bir transfer kararı var (Gelen Kutusu).' };
    const key = s.season * 100 + (calKey() === 'win' ? 50 : 0);
    if (st.pitchKey === key) return { ok: false, msg: 'Bu transfer döneminde yönetimle zaten konuştun.' };
    st.pitchKey = key;
    const gap = CR.club(s.club).rating - fOvr(st.p);
    const p = clamp(0.8 - Math.max(0, gap - 3) * 0.07 + (s.p.trust - 50) * 0.004, 0.2, 0.92);
    if (rnd() < p) { joinClub(st, s.club); save(); return { ok: true, msg: `${st.p.name} kulübe katıldı! Co-op yeniden başladı.` }; }
    save();
    return { ok: false, msg: `Yönetim şimdilik ${st.p.name} için teklif yapmayacak. ${gap > 3 ? 'Arkadaşının genel gücü kulübün seviyesinin altında.' : 'Bir sonraki dönemi dene.'}` };
  }

  // ---------------------------------------------------------------- rol (bu hafta kadroda mı?)
  function friendRole(st, mainPlays) {
    const k = wk();
    if (st.cur && st.cur.k === k) return st.cur.role;
    const p = st.p;
    let role;
    if (p.injury) role = 'inj';
    else if (!st.club) role = 'out';
    else {
      const o = fOvr(p), r = CR.club(st.club).rating;
      let sc = (o - r) * 2.2 + p.trust * 0.6 + (formAvg(p) - 6.5) * 8 + [-14, -8, 0, 10, 20][st.role || 0] + (p.morale - 50) * 0.08 + gauss() * 5;
      if (p.fitness < 55) sc -= (55 - p.fitness) * 0.9;
      if (together(st) && mainPlays !== false) sc += 7; // hoca ikiliyi birlikte kullanmayı seviyor
      role = sc >= 30 ? 'start' : sc >= 6 ? 'sub' : 'out';
    }
    st.cur = { k, role };
    return role;
  }

  // ---------------------------------------------------------------- maç işleme
  function p2Spec(st, kitClub) {
    const p = st.p, ch = Object.assign({}, p.char, { name: p.name });
    if (kitClub) { const k = CR.club(kitClub); ch.c1 = k.c1; ch.c2 = k.c2; ch.pattern = k.pattern; }
    return { char: ch, attr: Object.assign({}, p.attr), fitness: Math.round(p.fitness), morale: Math.round(p.morale), deck: p.deck.filter(validCard).slice(0, p.slots) };
  }
  // o: { score, side, fmt, outcome, frac, role, live(me2|null), mainGoals, mainAssists, mainPlayed, mainRating, mainMotm, comp, startScore, compName, h, a }
  function playFriend(st, o) {
    const p = st.p, s = S();
    const myR = CR.club(st.club).rating;
    const gf = o.score[o.side], ga = o.score[1 - o.side];
    const frac = o.frac || 1, fmt = o.fmt || 5;
    let me, combos = 0;
    if (o.live) {
      me = Object.assign({ goals: 0, assists: 0, shots: 0, passes: 0, tackles: 0, touches: 0, ownGoals: 0, dizzied: 0 }, o.live);
      combos = o.combos || 0;
    } else {
      const P = CR.POS[p.pos], ov = fOvr(p);
      const inPlay = Math.max(0, gf - (o.startScore ? o.startScore[o.side] : 0));
      const mainG = o.mainPlayed ? Math.min(inPlay, o.mainGoals || 0) : 0;
      const rel = clamp(1 + (ov - myR) / 30, 0.5, 1.8), fmtF = Math.pow(3 / fmt, 0.55);
      const gShare = clamp(P.gShare * fmtF * rel * (0.75 + p.attr.sho / 200), 0.03, 0.85);
      const aShare = clamp(P.aShare * fmtF * rel * (0.75 + p.attr.pas / 200) * (o.mainPlayed ? 0.8 : 1), 0.03, 0.7);
      let goals = 0, assists = 0;
      for (let g = 0; g < inPlay - mainG; g++) { const x = rnd(); if (x < gShare) goals++; else if (x < gShare + aShare) assists++; }
      for (let g = 0; g < mainG; g++) if (rnd() < aShare * 0.6) { assists++; combos++; } // arkadaşının golüne asist
      if (o.mainPlayed && o.mainAssists) for (let g = 0; g < Math.min(goals, o.mainAssists); g++) if (rnd() < 0.4) combos++;
      me = {
        goals, assists,
        shots: goals + poisson((p.pos === 'FW' ? 2.6 : p.pos === 'MF' ? 1.5 : 0.6) * frac * rel),
        passes: poisson((p.pos === 'MF' ? 13 : p.pos === 'FW' ? 7 : 9) * frac * (0.7 + p.attr.pas / 160)),
        tackles: poisson((p.pos === 'DF' ? 5 : p.pos === 'MF' ? 2.6 : 1.1) * frac * (0.7 + p.attr.phy / 160)),
        touches: 0, ownGoals: rnd() < 0.01 ? 1 : 0, dizzied: poisson(0.3 * frac),
      };
      me.touches = me.passes + me.shots + poisson(14 * frac);
    }
    let rating = CR.matchRating(me, p.pos, gf, ga, o.outcome, frac, fmt);
    if (!o.live) rating = clamp(r1(6.1 + (rating - 6.1) * 0.8 + clamp((fOvr(p) - myR) * 0.012, -0.3, 0.15) + gauss() * 0.35), 3, 10);
    const bestOther = Math.max(6.7 + rnd() * 1.5 + (o.outcome !== 0 ? 0.3 : 0), o.mainPlayed && o.mainRating != null ? o.mainRating + 0.05 : 0);
    const motm = !o.mainMotm && rating >= 7.0 && rating > bestOther && o.outcome >= 0;
    const goals = Math.max(0, me.goals | 0), assists = Math.max(0, me.assists | 0);
    // istatistik
    if (!st.ss || st.ss.season !== s.season) st.ss = blankSS(s.season);
    const add = (t) => { t.apps++; if (o.role === 'start') t.starts++; t.goals += goals; t.assists += assists; t.rsum += rating; if (motm) t.motm++; t.combos += combos; if (o.mainPlayed) t.together++; };
    add(st.ss); add(st.cs);
    if (o.comp === 'league') { st.ss.lg.apps++; st.ss.lg.goals += goals; st.ss.lg.assists += assists; }
    let row = st.hist.find(h => h.season === s.season && h.club === st.club);
    if (!row) { row = { season: s.season, year: I.START_YEAR + s.season - 1, age: Math.floor(p.age), club: st.club, league: CR.club(st.club).league, apps: 0, goals: 0, assists: 0, rsum: 0, motm: 0, ovr: fOvr(p) }; st.hist.push(row); }
    row.apps++; row.goals += goals; row.assists += assists; row.rsum += rating; if (motm) row.motm++; row.ovr = fOvr(p);
    p.form.push(rating); if (p.form.length > 5) p.form.shift();
    // XP & gelişim
    let xp = 25 + rating * 9 + goals * 14 + assists * 9 + (o.outcome > 0 ? 14 : 0) + (motm ? 30 : 0) + combos * 6;
    if (o.role === 'sub') xp *= 0.6; if (!o.live) xp *= 0.85;
    xp = Math.round(xp);
    const lv = gainXP(st, xp);
    p.fitness = clamp(p.fitness - (o.role === 'sub' ? 7 : 17) * (1.25 - p.attr.sta / 160), 5, 100);
    p.morale = clamp(p.morale + o.outcome * 3 + (rating - 6.6) * 2.5 + (motm ? 3 : 0) + (combos ? 2 : 0), 0, 100);
    p.trust = clamp(p.trust + (rating - 6.4) * 3.2 + (motm ? 2 : 0), 0, 100);
    let inj = null;
    if (rnd() < 0.016 * (p.fitness < 60 ? 1 + (60 - p.fitness) / 22 : 1) * (p.age > 30 ? 1 + (p.age - 30) * 0.12 : 1) * frac) inj = injure(st, 'maç');
    st.last = { season: s.season, week: s.week, played: true, live: !!o.live, role: o.role, rating, motm, goals, assists, combos, me, xp, levelUps: lv, injury: inj,
      score: o.score.slice(), side: o.side, h: o.h, a: o.a, compName: o.compName || '', together: !!o.mainPlayed };
    if (!o.mainPlayed && (goals >= 2 || motm)) msg('news', motm ? `Maçın adamı: ${p.name}` : `${p.name} gol yağdırdı`, `${p.name} ${CR.clubName(o.h)} ${o.score[0]}-${o.score[1]} ${CR.clubName(o.a)} maçında ${goals ? goals + ' gol' : ''}${goals && assists ? ', ' : ''}${assists ? assists + ' asist' : ''} ile ${rating.toFixed(1)} not aldı.`, { icon: '👥' });
    return st.last;
  }
  function gainXP(st, x) {
    const p = st.p; let lv = 0;
    p.xp += x;
    while (p.xp >= xpNeed(p.level)) {
      p.xp -= xpNeed(p.level); p.level++; p.dp += 3; lv++;
      if (p.level % 4 === 0) p.tokens++;
    }
    return lv;
  }
  function injure(st, where) {
    const list = I.D().INJURIES && I.D().INJURIES.length ? I.D().INJURIES : [{ name: 'Kas zorlanması', weeks: [1, 3] }];
    const wl = where === 'antrenman' ? list.filter(x => (x.weeks || [1, 2])[0] <= 2) : list;
    const it = I.pick(wl.length ? wl : list);
    const w = ri(it.weeks[0], it.weeks[1]);
    st.p.injury = { name: it.name, weeks: w, total: w };
    st.p.morale = clamp(st.p.morale - 6, 0, 100);
    msg('medical', `${st.p.name} sakatlandı`, `Arkadaşın ${st.p.name} ${where === 'maç' ? 'maçta' : 'antrenmanda'} sakatlandı: ${it.name}. Tahmini ${w} hafta sahalardan uzak.`, { icon: '🩺' });
    return st.p.injury;
  }

  // ---------------------------------------------------------------- haftalık
  function weekly(st, rep) {
    const p = st.p;
    const tr = trainingDef(p.injury ? 'rest' : p.training);
    const out = { id: tr.id, name: tr.name, gains: {}, xp: 0 };
    if (!p.injury && tr.attrs && tr.attrs.length) {
      const ageF = p.age < 19 ? 1.3 : p.age < 22 ? 1.15 : p.age < 26 ? 1.0 : p.age < 30 ? 0.8 : p.age < 33 ? 0.55 : 0.35;
      const g = 34 * ageF * (p.fitness > 45 ? 1 : 0.5) * (tr.attrs.length > 1 ? 0.62 : 1) * (together(st) ? 1.06 : 1); // birlikte çalışmak motive eder
      for (const k of tr.attrs) {
        if (!(k in p.attr)) continue;
        p.prog[k] = (p.prog[k] || 0) + g;
        let up = 0;
        while (p.prog[k] >= attrNeed(p.attr[k])) {
          if (!canRaise(p, k)) { p.prog[k] = Math.min(p.prog[k], attrNeed(p.attr[k]) - 1); break; }
          p.prog[k] -= attrNeed(p.attr[k]); p.attr[k]++; up++;
        }
        if (up) out.gains[k] = up;
      }
      out.xp = 30; out.levelUps = gainXP(st, 30);
      p.fitness = clamp(p.fitness - 4, 5, 100);
      if (rnd() < 0.005 * (p.fitness < 50 ? 2 : 1)) out.injury = injure(st, 'antrenman');
      p.trust = clamp(p.trust + 0.4, 0, 100);
    } else if (!p.injury) { p.fitness = clamp(p.fitness + 10, 0, 100); out.xp = 8; out.levelUps = gainXP(st, 8); }
    p.fitness = clamp(p.fitness + 11 + p.attr.sta / 12, 0, 100);
    if (p.injury) {
      p.injury.weeks--; p.fitness = Math.min(p.fitness, 70);
      if (p.injury.weeks <= 0) { msg('medical', `${p.name} iyileşti`, `Arkadaşın ${p.name} sakatlığını atlattı ve yeniden forma için hazır!`, { icon: '💪' }); p.injury = null; }
    }
    p.morale = clamp(p.morale + (62 - p.morale) * 0.06 + (together(st) ? 0.4 : -0.3), 0, 100);
    if (st.club) {
      const want = roleFor(fOvr(p), CR.club(st.club).rating, p.age);
      if (p.trust > 75 && want > st.role && rnd() < 0.25) { st.role++; out.roleUp = true; }
      else if (p.trust < 25 && st.role > 0 && rnd() < 0.2) { st.role--; out.roleDown = true; }
    }
    const before = p.slots; p.slots = slotsWanted(p, st.club, p.slots);
    if (p.slots > before) { if (p.tokens < 1) p.tokens++; msg('club', `${p.name}: ${p.slots}. yetenek yuvası açıldı`, `Arkadaşın artık maçlara ${p.slots} yetenek kartıyla çıkabilir. Arkadaşım sekmesinden destesini düzenle.`, { icon: '🃏' }); }
    p.peak = Math.max(p.peak || 0, fOvr(p));
    rep.coopTraining = out;
    // ayrıyken: transfer dönemlerinde yeniden birleşme teklifi gelebilir
    const ck = calKey();
    if (!together(st) && S().club && !st.pend && (ck === 'pre' || ck === 'win') && rnd() < 0.35) moveChoice(st, S().club, 'reunite');
  }

  // ---------------------------------------------------------------- sezon sonu
  function naturalDev(p) {
    const a = p.age;
    for (const k of ATTRS) {
      let d = 0;
      if (a <= 20) d = ri(1, 3); else if (a <= 23) d = ri(0, 2); else if (a <= 27) d = ri(0, 1);
      else if (a <= 30) d = (k === 'pac' || k === 'sta') ? -ri(0, 1) : 0;
      else if (a <= 32) d = (k === 'pac' || k === 'sta') ? -ri(1, 2) : k === 'phy' ? -ri(0, 1) : -ri(0, 1) * (rnd() < 0.5 ? 1 : 0);
      else d = (k === 'pac') ? -ri(2, 4) : k === 'sta' ? -ri(2, 3) : k === 'phy' ? -ri(1, 2) : -ri(0, 2);
      if (d > 0) { for (let i = 0; i < d && canRaise(p, k); i++) p.attr[k]++; } else p.attr[k] = clamp(p.attr[k] + d, 20, 99);
    }
  }
  function seasonEnd(cer, st) {
    if (!st.on || st.p.retired) return;
    ensure(st);
    const s = S(), p = st.p;
    const ss = st.ss && st.ss.season === cer.season ? st.ss : blankSS(cer.season);
    const avg = ss.apps ? ss.rsum / ss.apps : 0;
    const wasTogether = !!(st.club && st.club === cer.myClub);
    const out = { name: p.name, char: p.char, pos: p.pos, club: st.club, together: wasTogether, stats: { apps: ss.apps, goals: ss.goals, assists: ss.assists, motm: ss.motm, combos: ss.combos, together: ss.together, avg: ss.apps ? r1(avg) : 0 },
      awards: [], trophies: [] };
    const award = (name, detail) => { st.awards.push({ name, detail, season: cer.season, year: cer.year }); out.awards.push({ name, detail }); p.tokens++; p.morale = clamp(p.morale + 5, 0, 100); };
    // kupalar: aynı takımdaysanız kulübün kazandıkları (milli hariç)
    if (wasTogether) for (const t of s.trophies) if (t.season === cer.season && t.kind !== 'intl') { st.trophies.push({ name: t.name, kind: t.kind, year: cer.year, club: t.club }); out.trophies.push(t.name); }
    if (!wasTogether && st.club) {
      const mv0 = (cer.moves || []).find(m => m.club === st.club);
      const lid = mv0 ? mv0.from : CR.club(st.club).league, champ = (cer.champions || []).find(c => c.league === lid);
      if (champ && champ.club === st.club) { const n = CR.leagueName(lid) + ' Şampiyonluğu'; st.trophies.push({ name: n, kind: 'league', year: cer.year, club: CR.clubName(st.club) }); out.trophies.push(n); p.tokens++; }
    }
    // bireysel ödüller (lig ödüllerinde rakip yerine arkadaşın kazanabilir)
    // seasonEnd çağrıldığında yükselme/düşme işlenmiş olur: sezonun oynandığı ligi cer.moves'tan geri al
    const mv = st.club ? (cer.moves || []).find(m => m.club === st.club) : null;
    const lid = st.club ? (mv ? mv.from : CR.club(st.club).league) : null;
    for (const a of (cer.awards || [])) {
      if (a.league !== lid || !a.who || a.who.me) continue;
      if (a.key === 'leagueTop' && ss.lg.goals > (a.who.n || 0)) { a.who = { name: p.name, club: st.club, n: ss.lg.goals, coop: true }; award(a.name + ' · ' + CR.leagueName(lid), `${ss.lg.goals} gol`); }
      if (a.key === 'leagueBest' && ss.lg.apps >= 9 && avg > (a.who.n || 99) + 0.1) { a.who = { name: p.name, club: st.club, n: r1(avg), coop: true }; award(a.name + ' · ' + CR.leagueName(lid), `Ort. not ${avg.toFixed(2)}`); }
    }
    if (p.age <= 21 && ss.apps >= 10 && avg >= 7.0 + (lid ? (lgOf(lid).tier - 1) * 0.12 : 0) && !(cer.myAwards || []).some(a => /Genç/.test(a.name)) && rnd() < 0.7) award('Yılın Genç Oyuncusu', `Ort. not ${avg.toFixed(2)}`);
    if (ss.combos >= 6 && ss.together >= 10) award('Sezonun İkilisi', `${s.p.name} ile ${ss.combos} gol ortaklığı`);
    // geçmiş satırı kapat
    for (const h of st.hist) if (h.season === cer.season) h.closed = true;
    // yaşlanma & gelişim
    out.ovrFrom = fOvr(p);
    p.age += 1; naturalDev(p);
    if (out.awards.length) p.pot = clamp(p.pot + 1, 0, 95);
    if (p.age >= 30) p.pot = Math.max(fOvr(p), p.pot - 1);
    out.ovrTo = fOvr(p); out.age = Math.floor(p.age);
    p.peak = Math.max(p.peak || 0, out.ovrTo);
    st.lastCer = { season: cer.season };
    cer.coop = out;
  }

  // ---------------------------------------------------------------- maç kancaları (canlı maç)
  function attachHooks(spec, st) {
    CR.addHook(spec, 'onStart', (ctx) => {
      if (ctx.meIdx2 == null) return;
      ctx.data.coop = { combos: 0 };
      setTimeout(() => { try { ctx.toast && ctx.toast(`👥 Co-op: ${st.p.name} oklar + L ile sahada!`); } catch (e) {} }, 2200);
    });
    CR.addHook(spec, 'onEvent', (ctx, e) => {
      if (ctx.meIdx2 == null || !e || e.k !== 'goal' || e.own || e.team !== ctx.side) return;
      const a = ctx.meIdx, b = ctx.meIdx2;
      if ((e.pi === a && e.assist === b) || (e.pi === b && e.assist === a)) {
        ctx.data.coop = ctx.data.coop || { combos: 0 }; ctx.data.coop.combos++;
        try { ctx.spiker && ctx.spiker(e.pi === b ? `KANKA KOMBİNASYONU! ${st.p.name} bitirdi!` : `KANKA KOMBİNASYONU! ${st.p.name}'dan muhteşem pas!`, 2600, true); } catch (err) {}
      }
    });
  }

  // ---------------------------------------------------------------- eklenti
  CR.use({
    id: ID,
    init(Sx, st) { ensure(st); },
    newCareer(Sx, st) { st.v = 1; st.on = false; },
    spec(spec, u, st) {
      if (!st.on || st.p.retired || !spec || spec.drill || spec.spectate) return spec;
      sync();
      if (!together(st) || !u || !u.fx || u.fx.nat) return spec;
      const r = friendRole(st, true);
      if (r !== 'start' && r !== 'sub') return spec;
      spec.player2 = p2Spec(st, st.club);
      spec.coop = { name: st.p.name, role: r };
      attachHooks(spec, st);
      return spec;
    },
    match(report, info, st) {
      if (!st.on || st.p.retired || !report || !report.fx || report.fx.nat) return;
      ensure(st);
      if (!together(st)) return;
      const appRes = info && info.appRes;
      const live = appRes && !appRes.abandoned && appRes.me2 && !report.simulated ? appRes.me2 : null;
      const r = live ? (report.role === 'sub' ? 'sub' : 'start') : friendRole(st, true);
      st.doneKey = wk();
      const base = { score: report.score, side: report.side, fmt: report.fx.fmt, outcome: report.outcome, comp: report.fx.comp, compName: report.compName, h: report.fx.h, a: report.fx.a,
        mainPlayed: true, mainGoals: report.goals, mainAssists: report.assists, mainRating: report.rating, mainMotm: report.motm, startScore: report.startScore || null };
      if (live) {
        const ext = report.ext || (appRes && appRes.ext) || null; // çekirdek report.ext'i canlı maçta taşımıyor → appRes.ext
        const combos = (ext && ext.coop && ext.coop.combos) || 0;
        report.coop = playFriend(st, Object.assign(base, { live, combos, role: r, frac: report.role === 'sub' ? SUB_FRAC : 1 }));
      } else if (r === 'start' || r === 'sub') {
        // ana oyuncu yedekse maçın ilk bölümü zaten başlangıç skoru: arkadaş da 60'ta girer
        const frac = report.role === 'sub' || r === 'sub' ? SUB_FRAC : 1;
        report.coop = playFriend(st, Object.assign(base, { live: null, role: r, frac }));
      } else {
        st.last = { season: S().season, week: S().week, played: false, role: r, reason: r === 'inj' ? `Sakat: ${st.p.injury ? st.p.injury.name : ''}` : 'Teknik direktör kadroya almadı', score: report.score.slice(), h: report.fx.h, a: report.fx.a };
        report.coop = st.last;
      }
    },
    week(rep) {
      const st = ST(); // core fire() → (rep, undefined, st): durumu doğrudan al
      if (!st || !st.on || st.p.retired) return;
      ensure(st);
      sync();
      const s = S(), ck = calKey();
      if (st.doneKey !== wk() && ck !== 'end') {
        const cr = rep.clubResult;
        if (together(st) && cr && (cr.h === st.club || cr.a === st.club)) {
          // sen yoktun ama kulübün oynadı
          const r = friendRole(st, false);
          const side = cr.h === st.club ? 0 : 1, sc = cr.score;
          const outcome = sc[side] > sc[1 - side] ? 1 : sc[side] < sc[1 - side] ? -1 : 0;
          if (r === 'start' || r === 'sub') rep.coopMatch = playFriend(st, { score: sc, side, fmt: lgOf(CR.club(st.club).league).fmt || 5, outcome, role: r, frac: r === 'sub' ? SUB_FRAC : 1, live: null, mainPlayed: false, comp: /Lig|Hafta/.test(cr.compName || '') ? 'league' : 'cup', compName: cr.compName, h: cr.h, a: cr.a });
          st.doneKey = wk();
        } else if (!together(st) && st.club && /^L\d+$/.test(ck)) {
          const lid = CR.club(st.club).league, L = s.L && s.L[lid];
          const row = L && (L.res[s.week] || []).find(x => x[0] === st.club || x[1] === st.club);
          if (row) {
            const r = friendRole(st, false);
            const side = row[0] === st.club ? 0 : 1, sc = [row[2], row[3]];
            const outcome = sc[side] > sc[1 - side] ? 1 : sc[side] < sc[1 - side] ? -1 : 0;
            if (r === 'start' || r === 'sub') rep.coopMatch = playFriend(st, { score: sc, side, fmt: lgOf(lid).fmt || 5, outcome, role: r, frac: r === 'sub' ? SUB_FRAC : 1, live: null, mainPlayed: false, comp: 'league', compName: CR.leagueName(lid), h: row[0], a: row[1] });
          }
          st.doneKey = wk();
        }
      }
      if (ck !== 'end') weekly(st, rep);
    },
    seasonEnd(cer) { try { const st = ST(); if (st) seasonEnd(cer, st); } catch (e) { console.error('[coop seasonEnd]', e); } },
    retire() { const st = ST(); if (st && st.on && !st.p.retired) { st.p.retired = true; st.retiredAge = Math.floor(st.p.age); } },
    summary(sum) { const st = ST(); if (sum && st && st.on) sum.coop = friendSummary(st); },
  });

  // ---------------------------------------------------------------- görünüm & işlemler (UI ve testler için)
  function friendSummary(st) {
    st = st || ST(); if (!st || !st.on) return null;
    const p = st.p, cs = st.cs || blankCS();
    return { name: p.name, pos: p.pos, char: p.char, age: Math.floor(p.age), ovr: fOvr(p), peak: p.peak, apps: cs.apps, goals: cs.goals, assists: cs.assists, motm: cs.motm,
      combos: cs.combos, together: cs.together, avg: cs.apps ? r1(cs.rsum / cs.apps) : 0, trophies: (st.trophies || []).slice(), awards: (st.awards || []).slice(), clubs: Array.from(new Set((st.hist || []).map(h => h.club))) };
  }
  function view() {
    const st = ST(); if (!st || !st.on) return null;
    ensure(st);
    const p = st.p, o = fOvr(p), need = {};
    for (const k of ATTRS) need[k] = attrNeed(p.attr[k]);
    const clubR = st.club ? CR.club(st.club).rating : 50;
    return { name: p.name, pos: p.pos, posName: CR.POS[p.pos].name, char: p.char, age: Math.floor(p.age), ovr: o, pot: [Math.max(o, p.pot - 3), Math.max(o, p.pot + 2)], attr: Object.assign({}, p.attr),
      prog: Object.assign({}, p.prog), need, level: p.level, xp: p.xp, xpNeed: xpNeed(p.level), dp: p.dp, tokens: p.tokens, fitness: Math.round(p.fitness), morale: Math.round(p.morale),
      trust: Math.round(p.trust), injury: p.injury, deck: p.deck.slice(), cards: p.cards.slice(), slots: p.slots, form: p.form.slice(), formAvg: p.form.length ? r1(formAvg(p)) : null,
      training: p.training, peak: p.peak, club: st.club, role: st.role, wage: st.club ? wageFor(clubR, st.role, o) : 0, together: together(st), pend: st.pend, retired: !!p.retired,
      ss: st.ss && st.ss.season === S().season ? Object.assign({}, st.ss) : blankSS(S().season), cs: Object.assign({}, st.cs), hist: st.hist.slice(), awards: st.awards.slice(), trophies: st.trophies.slice(), last: st.last, reunions: st.reunions || 0 };
  }
  function upgrade(k) {
    const st = ST(); if (!st || !st.on || !(k in st.p.attr)) return { ok: false, msg: '' };
    const p = st.p, c = attrCost(p.attr[k]);
    if (p.dp < c) return { ok: false, msg: `Gelişim puanı yetmiyor (${c} gerekli).` };
    if (!canRaise(p, k)) return { ok: false, msg: `${p.name} potansiyel tavanına ulaştı.` };
    p.dp -= c; p.attr[k]++; p.peak = Math.max(p.peak || 0, fOvr(p)); save();
    return { ok: true, msg: `${CR.ATTR_NAMES[k]} ${p.attr[k]}` };
  }
  function autoUpgrade() {
    const st = ST(); if (!st || !st.on) return { ok: false, msg: '' };
    const p = st.p, w = CR.POS[p.pos].w; let n = 0;
    for (let g = 0; g < 60; g++) {
      const ks = ATTRS.filter(k => canRaise(p, k) && p.dp >= attrCost(p.attr[k])).sort((a, b) => (w[b] / attrCost(p.attr[b])) - (w[a] / attrCost(p.attr[a])));
      if (!ks.length) break; const k = ks[0]; p.dp -= attrCost(p.attr[k]); p.attr[k]++; n++;
    }
    p.peak = Math.max(p.peak || 0, fOvr(p)); save();
    return { ok: n > 0, msg: n ? `${n} özellik puanı dağıtıldı.` : 'Dağıtılacak puan yok.' };
  }
  function unlockCard(key) {
    const st = ST(); if (!st || !st.on) return { ok: false, msg: '' };
    const p = st.p;
    if (!validCard(key)) return { ok: false, msg: 'Kart yok.' };
    if (p.cards.includes(key)) return { ok: false, msg: 'Bu kart zaten açık.' };
    if (p.tokens < 1) return { ok: false, msg: 'Kart hakkı yok. Arkadaşın seviye atlayınca, kupa ve ödüllerle kazanır.' };
    p.tokens--; p.cards.push(key); if (p.deck.length < p.slots) p.deck.push(key);
    save(); return { ok: true, msg: `${TP.ABILITIES[key].name} açıldı!` };
  }
  function toggleCard(key) {
    const st = ST(); if (!st || !st.on) return { ok: false, msg: '' };
    const p = st.p;
    if (!p.cards.includes(key)) return { ok: false, msg: 'Önce kartı açmalısın.' };
    const i = p.deck.indexOf(key);
    if (i >= 0) { if (p.deck.length <= 1) return { ok: false, msg: 'Destede en az 1 kart olmalı.' }; p.deck.splice(i, 1); save(); return { ok: true, msg: 'Kart desteden çıkarıldı.' }; }
    if (p.deck.length >= p.slots) return { ok: false, msg: `Sadece ${p.slots} yuva var.` };
    p.deck.push(key); save(); return { ok: true, msg: 'Kart desteye eklendi.' };
  }
  function setTraining(id) { const st = ST(); if (!st || !st.on) return false; if (!(I.D().TRAINING || []).some(t => t.id === id)) return false; st.p.training = id; save(); return true; }
  function answerMove(idx) {
    const st = ST(); if (!st || !st.on || !st.pend) return { ok: false, msg: '' };
    const r = CR.answer(st.pend.id, idx);
    sync(); save();
    return r.ok ? { ok: true, msg: idx === 0 ? (together(st) ? `${st.p.name} seninle! Co-op devam ediyor.` : 'Karar verildi.') : `${st.p.name} kulübünde kalıyor. Co-op duraklatıldı.` } : r;
  }
  function removeFriend() {
    const st = ST(); if (!st || !st.on) return false;
    const n = st.p.name;
    for (const k of Object.keys(st)) delete st[k];
    st.v = 1; st.on = false;
    msg('club', 'Co-op sona erdi', `${n} artık kariyerinde değil. İstediğin zaman yeni bir arkadaş davet edebilirsin.`, { icon: '👋' });
    save(); return true;
  }
  TP.CareerCoop = { invite, view, sync, pitch, upgrade, autoUpgrade, unlockCard, toggleCard, setTraining, answerMove, remove: removeFriend, summary: () => friendSummary(),
    active: () => { const st = ST(); return !!(st && st.on && !st.p.retired); }, together: () => together(ST()), role: () => { const st = ST(); return st && st.on ? friendRole(st, true) : null; },
    attrCost: (k) => { const st = ST(); return st && st.on ? attrCost(st.p.attr[k]) : 0; }, canUpgrade: (k) => { const st = ST(); return !!(st && st.on && st.p.dp >= attrCost(st.p.attr[k]) && canRaise(st.p, k)); } };

  // ====================================================================== ARAYÜZ
  if (!TP.CareerUI || typeof document === 'undefined') return;
  const UI = TP.CareerUI, H = UI.h, esc = H.esc, fact = H.fact, bar = H.bar, meter = H.meter;
  const CC = TP.CareerCoop;
  const rCls = (r) => r == null ? '' : r >= 8 ? 'r-hi' : r >= 7 ? 'r-good' : r >= 6 ? 'r-ok' : 'r-bad';
  const sfx = (ok) => { try { const A = TP.Audio; if (A) ok ? A.uiOk() : A.ui(); } catch (e) {} };
  const toast = (m, ms) => UI.toast(m, ms);
  const formChips = (form) => !form || !form.length ? '<span class="ka-muted">Henüz maç yok</span>' : form.map(r => `<span class="ka-fchip ${rCls(r)}">${r.toFixed(1)}</span>`).join('');

  (function css() {
    if (document.getElementById('cxcoop-style')) return;
    const s = document.createElement('style'); s.id = 'cxcoop-style';
    s.textContent = `
#careerScreen .cxcoop-status { display: flex; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 12px; border: 1px solid var(--ka-line2); background: var(--ka-sunk); margin-bottom: 14px; flex-wrap: wrap; }
#careerScreen .cxcoop-status b { font-size: 15px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; }
#careerScreen .cxcoop-status small { color: var(--ka-dim); font-size: 13px; display: block; margin-top: 2px; }
#careerScreen .cxcoop-status .cxcoop-st-ic { font-size: 26px; }
#careerScreen .cxcoop-status.on { border-color: rgba(31,157,87,0.55); }
#careerScreen .cxcoop-status.pause { border-color: rgba(var(--e-acc-rgb, 239,127,26),0.55); }
#careerScreen .cxcoop-status .ka-row { margin: 0 0 0 auto; }
#careerScreen .cxcoop-tag { display: inline-block; font-size: 11px; font-weight: 900; letter-spacing: 1.5px; padding: 3px 8px; border-radius: 6px; border: 1px solid var(--ka-line2); color: var(--ka-ink); text-transform: uppercase; }
#careerScreen .cxcoop-tag.p1 { border-color: rgba(var(--e-acc-rgb, 239,127,26),0.7); color: var(--ka-acc-t); }
#careerScreen .cxcoop-tag.p2 { border-color: rgba(95,168,255,0.8); color: var(--ka-blue); }
#careerScreen .cxcoop-keys { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; align-items: center; font-size: 13px; }
#careerScreen .cxcoop-keys small { color: var(--ka-dim); font-weight: 700; letter-spacing: .5px; }
#careerScreen .cxcoop-keys span { display: flex; gap: 4px; flex-wrap: wrap; }
#careerScreen .cxcoop-keys kbd, #careerScreen .cxcoop-kbd { font-family: inherit; font-size: 12px; font-weight: 800; min-width: 22px; text-align: center; padding: 2px 6px; border-radius: 6px; border: 1px solid var(--ka-line2); border-bottom-width: 2px; background: rgba(var(--ka-wrgb),0.07); color: var(--ka-ink); }
#careerScreen .cxcoop-duo { display: grid; grid-template-columns: 1fr 1fr; gap: 0; border: 1px solid var(--ka-line2); border-radius: 12px; overflow: hidden; background: var(--ka-sunk); }
#careerScreen .cxcoop-duo > div { padding: 12px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
#careerScreen .cxcoop-duo > div + div { border-left: 1px solid var(--ka-line); }
#careerScreen .cxcoop-duo-h { display: flex; align-items: center; gap: 10px; min-width: 0; }
#careerScreen .cxcoop-duo-h > div { min-width: 0; }
#careerScreen .cxcoop-duo-h .cxcoop-tag { margin-bottom: 3px; }
#careerScreen .cxcoop-pmcard .cxcoop-keys em { display: none; }
#careerScreen .cxcoop-pmcard .cxcoop-duo > div { padding: 10px; }
#careerScreen .cxcoop-duo-h b { display: block; font-size: 15px; font-weight: 900; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#careerScreen .cxcoop-duo-h small { display: block; color: var(--ka-dim); font-size: 12px; }
#careerScreen .cxcoop-av { width: 54px; height: 54px; flex: none; }
#careerScreen .cxcoop-pmcard { margin: 10px 0 4px; text-align: left; }
#careerScreen .cxcoop-pmcard .ka-h { justify-content: center; margin-bottom: 8px; }
#careerScreen .cxcoop-pmcard .cxcoop-keys { font-size: 12px; gap: 4px 8px; }
#careerScreen .cxcoop-pmcard .cxcoop-keys kbd { font-size: 11px; padding: 1px 5px; min-width: 18px; }
#careerScreen .cxcoop-note { font-size: 12px; color: var(--ka-dim); margin-top: 8px; display: flex; gap: 6px; align-items: center; }
#careerScreen .cxcoop-wiz { display: grid; grid-template-columns: minmax(0, 300px) minmax(0, 1fr); gap: 22px; align-items: start; }
#careerScreen .cxcoop-wiz-look { padding: 16px; border-radius: 14px; background: var(--ka-sunk); border: 1px solid var(--ka-line); }
#careerScreen .cxcoop-wiz-av { width: 230px; height: 300px; margin: 0 auto; display: block; }
#careerScreen .cxcoop-hero { width: 240px; height: 310px; justify-self: center; }
#careerScreen .cxcoop-postav { width: 120px; height: 150px; flex: none; }
#careerScreen .cxcoop-post { display: grid; grid-template-columns: auto auto 1fr; gap: 18px; align-items: center; }
#careerScreen .cxcoop-post .ka-statgrid { grid-template-columns: repeat(6, 1fr); }
#careerScreen .cxcoop-post .ka-statgrid b { font-size: 22px; }
#careerScreen .cxcoop-big { font-size: 54px; font-weight: 900; line-height: 1; }
#careerScreen .cxcoop-combo { display: inline-flex; align-items: center; gap: 6px; font-weight: 900; font-size: 13px; letter-spacing: 1px; padding: 4px 10px; border-radius: 8px; border: 1px solid rgba(var(--e-acc-rgb, 239,127,26),0.7); color: var(--ka-acc-t); margin-top: 6px; }
#careerScreen .cxcoop-home { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: center; }
#careerScreen .cxcoop-home b { font-size: 16px; font-weight: 900; text-transform: uppercase; }
#careerScreen .cxcoop-home small { display: block; color: var(--ka-dim); font-size: 12px; margin-top: 2px; }
#careerScreen .cxcoop-cta { display: flex; gap: 16px; align-items: center; }
#careerScreen .cxcoop-cta .ic { font-size: 34px; }
#careerScreen .cxcoop-train { display: flex; flex-wrap: wrap; gap: 6px; }
#careerScreen .cxcoop-train button { background: rgba(var(--ka-wrgb),0.05); color: var(--ka-ink); border: 1px solid var(--ka-line); border-radius: 10px; padding: 7px 10px; font-size: 13px; font-weight: 700; cursor: pointer; }
#careerScreen .cxcoop-train button.on { background: rgba(var(--ka-wrgb),0.14); border-color: rgba(var(--ka-wrgb),0.5); font-weight: 900; }
#careerScreen .cxcoop-cer { display: grid; grid-template-columns: auto 1fr; gap: 16px; align-items: center; }
#careerScreen .cxcoop-online { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 10px; border: 1px dashed var(--ka-line2); color: var(--ka-dim); font-size: 13px; margin-top: 14px; }
#careerScreen .cxcoop-online b { color: var(--ka-ink); }
@media (max-width: 900px) {
  #careerScreen .cxcoop-wiz { grid-template-columns: 1fr; }
  #careerScreen .cxcoop-post { grid-template-columns: auto 1fr; }
  #careerScreen .cxcoop-post .ka-statgrid { grid-column: 1 / -1; grid-template-columns: repeat(3, 1fr); }
  #careerScreen .cxcoop-hero { width: 170px; height: 220px; }
  #careerScreen .cxcoop-duo { grid-template-columns: 1fr; }
  #careerScreen .cxcoop-duo > div + div { border-left: 0; border-top: 1px solid var(--ka-line); }
}`;
    document.head.appendChild(s);
  })();

  // ---------------- yardımcılar
  const kl = (scheme, act, fb) => { try { return TP.Input ? TP.Input.label(scheme, act, 1) : fb; } catch (e) { return fb; } };
  const kb = (t) => `<kbd>${esc(t)}</kbd>`;
  function keysHtml(scheme) {
    const P2 = scheme === 'p2';
    const mv = ['up', 'left', 'down', 'right'].map(a => kb(kl(scheme, a, P2 ? { up: '↑', left: '←', down: '↓', right: '→' }[a] : { up: 'W', left: 'A', down: 'S', right: 'D' }[a]))).join('');
    return `<div class="cxcoop-keys">
      <small>Hareket</small><span>${mv}</span>
      <small>Şut</small><span>${kb(kl(scheme, 'kick', P2 ? 'L' : 'Space'))}<em class="ka-muted">basılı tut / bırak</em></span>
      <small>Pas</small><span>${kb(kl(scheme, 'pass', P2 ? 'H' : 'Q'))}</span>
      <small>Koşu</small><span>${kb(kl(scheme, 'sp', P2 ? 'K' : 'Shift'))}</span>
      <small>Yetenek</small><span>${kb(kl(scheme, 'ab1', P2 ? 'U' : '1'))}${kb(kl(scheme, 'ab2', P2 ? 'I' : '2'))}${kb(kl(scheme, 'ab3', P2 ? 'O' : '3'))}</span>
      <small>Pas iste</small><span>${kb(kl(scheme, 'call', P2 ? 'J' : 'F'))}</span>
    </div>`;
  }
  function friendChar(v) {
    const ch = Object.assign({}, v.char, { name: v.name });
    if (v.club) { const k = CR.club(v.club); ch.c1 = k.c1; ch.c2 = k.c2; ch.pattern = k.pattern; }
    return ch;
  }
  const onlineNote = () => `<div class="cxcoop-online">🌐 <span><b>Online co-op kariyer</b> planlanıyor — şimdilik ikiniz aynı klavyede oynuyorsunuz.</span></div>`;
  function statusBar(v) {
    if (v.retired) return `<div class="cxcoop-status"><span class="cxcoop-st-ic">👋</span><div><b>Futbolu birlikte bıraktınız</b><small>${esc(v.name)} de kramponlarını astı.</small></div></div>`;
    if (v.pend && v.pend.kind) {
      return `<div class="cxcoop-status pause"><span class="cxcoop-st-ic">✍️</span><div><b>${v.pend.kind === 'join' ? `${esc(v.name)} seninle gelsin mi?` : `${esc(CR.clubName(v.pend.club))} ${esc(v.name)}'ı istiyor`}</b>
        <small>${esc(CR.clubName(v.pend.club))} · ${esc(ROLES[v.pend.role] || '')} rolü teklif ediliyor. Gelmezse co-op duraklar.</small></div>
        <div class="ka-row"><button class="btn primary small" data-a="cxcoopMove" data-i="0">🤝 Birlikte</button><button class="btn ghost small" data-a="cxcoopMove" data-i="1">Kalsın</button></div></div>`;
    }
    if (v.together) return `<div class="cxcoop-status on"><span class="cxcoop-st-ic">🤝</span><div><b>Aynı formada · ${esc(CR.clubName(v.club))}</b><small>Oynadığın maçlarda ${esc(v.name)} ikinci oyuncu olarak sahada (P2 tuşları). Kadroya girmesi kendi formuna ve hocanın güvenine bağlı.</small></div></div>`;
    const S0 = S();
    const canPitch = !!S0.club && CR.windowOpen();
    return `<div class="cxcoop-status pause"><span class="cxcoop-st-ic">⏸️</span><div><b>Co-op duraklatıldı</b><small>${esc(v.name)} şu an ${esc(CR.clubName(v.club))} kulübünde${S0.club ? `, sen ${esc(CR.clubName(S0.club))} kulübündesin` : ', sen kulüpsüzsün'}. Aynı kulüpte buluşunca maçlara yeniden birlikte çıkarsınız.</small></div>
      <div class="ka-row"><button class="btn ${canPitch ? 'primary' : 'ghost'} small" data-a="cxcoopPitch" ${canPitch ? '' : 'disabled'} title="${canPitch ? '' : 'Transfer döneminde açılır'}">📞 Kulübüme öner</button></div></div>`;
  }

  // ---------------- davet sihirbazı (sekme içinde: ← Geri ana sayfaya döner)
  let wiz = null;
  function wizInit() {
    if (wiz) return wiz;
    const mainPos = S().p.pos;
    const pos = mainPos === 'FW' ? 'MF' : mainPos === 'MF' ? 'FW' : 'MF';
    const ch = TP.randomChar ? TP.randomChar('Kanka') : { name: 'Kanka' };
    wiz = { name: '', pos, char: ch };
    return wiz;
  }
  function readWizName() { const el = document.getElementById('cxcoopName'); if (el && wiz) wiz.name = el.value.slice(0, 14); }
  function tInvite() {
    const s = S();
    if (s.phase !== 'season' || !s.club) return `<section class="ka-card"><div class="ka-h">ARKADAŞINI DAVET ET</div>${H.empty('Arkadaşını davet etmek için önce bir kulüple sözleşme imzalamalısın.')}${onlineNote()}</section>`;
    const w = wizInit(); const P = CR.POS;
    const preview = (pos) => { const b = P[pos].base; return ATTRS.map(k => `<span><small>${CR.ATTR_SHORT[k]}</small><b>${b[k]}</b></span>`).join(''); };
    const ab = TP.ABILITIES && TP.ABILITIES[w.char.ability];
    return `<section class="ka-card"><div class="ka-h">👥 ARKADAŞLA CO-OP KARİYER</div>
      <p class="ka-muted" style="margin:0 0 12px">Aynı klavyede, aynı kulüpte iki kişi oynayın.</p>
      <div class="cxcoop-wiz">
        <div class="cxcoop-wiz-look ka-wiz-look">
          ${H.hero(Object.assign({}, w.char, { name: w.name || 'Kanka' }, (() => { const k = CR.club(s.club); return { c1: k.c1, c2: k.c2, pattern: k.pattern }; })()), 'cxcoop-wiz-av')}
          <div class="ka-row center"><button class="btn small" data-a="cxcoopEdit">🎨 Görünümü Düzenle</button><button class="btn ghost small" data-a="cxcoopRand">🎲 Rastgele</button></div>
        </div>
        <div>
          <label class="ka-lbl" for="cxcoopName">ARKADAŞININ ADI</label>
          <input id="cxcoopName" class="ka-input" maxlength="14" value="${esc(w.name)}" placeholder="Arkadaşının adı" data-autofocus>
          <label class="ka-lbl">MEVKİ</label>
          <div class="ka-pos">${['FW', 'MF', 'DF'].map(p => `<button class="ka-posbtn ${w.pos === p ? 'on' : ''}" data-a="cxcoopPos" data-p="${p}"><b>${p}</b><span>${P[p].name}</span><div class="ka-posattr">${preview(p)}</div></button>`).join('')}</div>
          <div class="ka-row end"><button class="btn primary big-go" data-a="cxcoopInvite">Takıma Kat →</button></div>
          <details class="ka-details"><summary>Oyuncu bilgileri ve tuşlar</summary><div>
            <p class="ka-muted">${Math.floor(s.p.age)} yaşında ${esc(CR.clubName(s.club))} kadrosuna katılır. İlk kartı ${esc(ab ? ab.name : '—')}.</p>
            <div class="ka-grid two">
              <div><span class="cxcoop-tag p1">P1 · ${esc(s.p.name)}</span>${keysHtml('p1')}</div>
              <div><span class="cxcoop-tag p2">P2 · Arkadaşın</span>${keysHtml('p2')}</div>
            </div>
          </div></details>
        </div>
      </div>
      ${onlineNote()}
    </section>`;
  }

  // ---------------- Arkadaşım sekmesi
  function tFriend() {
    CC.sync();
    const v = CC.view();
    if (!v) return tInvite();
    const attrs = ATTRS.map(k => {
      const pr = Math.min(1, (v.prog[k] || 0) / v.need[k]);
      const cost = CC.attrCost(k), can = !v.retired && CC.canUpgrade(k);
      return `<div class="ka-attr"><small>${CR.ATTR_SHORT[k]}</small><b class="${v.attr[k] >= 80 ? 'r-hi' : v.attr[k] >= 70 ? 'r-good' : v.attr[k] >= 60 ? 'r-ok' : ''}">${v.attr[k]}</b>
        ${bar(pr * 100, 100, 'thin')}<button class="ka-plus" data-a="cxcoopUp" data-k="${k}" ${can ? '' : 'disabled'} title="${cost} gelişim puanı">+${cost}</button></div>`;
    }).join('');
    const slotsHtml = [0, 1, 2].map(i => {
      if (i >= v.slots) return `<div class="ka-slotcard locked"><span>🔒</span><small>${i === 1 ? 'Profesyonel ligde' : 'Üst seviyede (75+ ya da 1. kademe lig)'}</small></div>`;
      const k = v.deck[i]; const ab = k && TP.ABILITIES ? TP.ABILITIES[k] : null;
      return ab ? `<button class="ka-slotcard" data-a="cxcoopCard" data-k="${k}"><span>${TP.Icons.markup(k)}</span><b>${esc(ab.name)}</b><small>Çıkar</small></button>` : '<div class="ka-slotcard emptyc"><span>＋</span><small>Boş yuva</small></div>';
    }).join('');
    const cards = (TP.ABILITY_KEYS || []).map(k => {
      const ab = TP.ABILITIES[k], have = v.cards.includes(k), inDeck = v.deck.includes(k);
      return `<button class="ka-abcard ${have ? 'have' : 'lock'} ${inDeck ? 'in' : ''}" data-a="${have ? 'cxcoopCard' : 'cxcoopUnlock'}" data-k="${k}" title="${esc(ab.desc)}">
        <span class="ic">${TP.Icons.markup(k)}</span><b>${esc(ab.name)}</b><small>${have ? (inDeck ? 'Destede' : 'Desteye ekle') : '🔒 Aç (1 hak)'}</small></button>`;
    }).join('');
    const T = (I.D().TRAINING || []);
    const ss = v.ss, cs = v.cs;
    const hist = v.hist.slice().reverse();
    const last = v.last;
    const lastHtml = !last ? H.empty('Henüz maç yok.') : last.played
      ? `<div class="ka-aw"><small>${esc(last.compName || '')}</small><b>${esc(CR.clubName(last.h))} ${last.score[0]}-${last.score[1]} ${esc(CR.clubName(last.a))}</b><span class="${rCls(last.rating)}">${last.rating.toFixed(1)}${last.motm ? ' · ⭐ MoM' : ''} · ${last.goals}G ${last.assists}A${last.live ? ' · 🎮 canlı' : ''}</span></div>`
      : `<div class="ka-aw"><b>${esc(CR.clubName(last.h))} ${last.score[0]}-${last.score[1]} ${esc(CR.clubName(last.a))}</b><span class="ka-muted">Oynamadı · ${esc(last.reason || '')}</span></div>`;
    const role = v.together && !v.retired ? CC.role() : null;
    return `${statusBar(v)}
    <div class="ka-pl">
      <div class="ka-pl-hero">
        ${H.hero(friendChar(v), 'cxcoop-hero')}
        <div class="ka-pl-id">
          <div class="ka-pl-top"><span class="ka-pl-ovr">${v.ovr}</span><div><span class="ka-postag">${v.pos}</span><span class="cxcoop-tag p2">P2</span><h2>${esc(v.name.toUpperCase())}</h2>
            <small>${esc(v.posName)} · Potansiyel ${v.pot[0]}-${v.pot[1]} · Zirve ${v.peak}</small></div></div>
          <div class="ka-icons"><span title="Seviye">⭐ Sv ${v.level}</span><span title="Gelişim puanı">⬆️ ${v.dp} GP</span><span title="Kart hakkı">🃏 ${v.tokens}</span>${v.injury ? `<span class="red">🩺 ${esc(v.injury.name)} (${v.injury.weeks} hf)</span>` : ''}${role ? `<span>📋 Bu hafta: ${esc(ROLE_TXT[role] || role)}</span>` : ''}</div>
          <div class="ka-facts lg">${fact('Yaş', v.age)}${fact('Kulüp', v.club ? CR.clubName(v.club) : '—')}${fact('Rol', ROLES[v.role] || '—')}${fact('Haftalık Maaş', v.club ? CR.money(v.wage) : '—')}</div>
          <div class="ka-xp"><span>Seviye ${v.level}</span>${bar(v.xp, v.xpNeed, 'y')}<small>${v.xp}/${v.xpNeed} XP</small></div>
          <div class="ka-attrs">${attrs}</div>
          <div class="ka-row between"><p class="ka-muted" style="margin:0">Arkadaşın kendi gelişim puanlarını kazanır: her seviyede 3 GP. Potansiyeli aşamaz.</p>${v.dp > 0 && !v.retired ? '<button class="btn small" data-a="cxcoopAuto">⚡ Önerilen dağıtım</button>' : ''}</div>
        </div>
      </div>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">DURUM</div>
          ${meter('Kondisyon', v.fitness, 'g')}${meter('Moral', v.morale, 'y')}${meter('Hoca Güveni', v.trust, 'b')}
          <div class="ka-formrow"><span class="ka-lbl">FORM</span>${formChips(v.form)}</div>
          <div class="ka-lbl">SON MAÇI</div>${lastHtml}
          <div class="ka-lbl">HAFTALIK ANTRENMAN</div>
          <div class="cxcoop-train">${T.map(t => `<button class="${v.training === t.id ? 'on' : ''}" data-a="cxcoopTrain" data-id="${t.id}" title="${esc(t.desc || '')}">${t.icon || ''} ${esc(t.name)}</button>`).join('')}</div>
        </section>
        <section class="ka-card"><div class="ka-h">KONTROLLER · AYNI KLAVYE</div>
          <div class="ka-grid two" style="gap:12px">
            <div><span class="cxcoop-tag p1">P1 · ${esc(S().p.name)}</span>${keysHtml('p1')}</div>
            <div><span class="cxcoop-tag p2">P2 · ${esc(v.name)}</span>${keysHtml('p2')}</div>
          </div>
          <p class="ka-muted">Tuşlar ana menüdeki Ayarlar › Tuşlar bölümünden değiştirilebilir. Milli maçlara ve antrenman drillerine yalnızca sen çıkarsın.</p>
          ${onlineNote()}
        </section>
      </div>
      <section class="ka-card"><div class="ka-h">YETENEK DESTESİ · ${v.deck.length}/${v.slots} yuva · ${v.tokens} kart hakkı</div>
        <div class="ka-deck">${slotsHtml}</div>
        <div class="ka-abgrid">${cards}</div>
        <p class="ka-muted">Arkadaşının kart hakları: her 4 seviyede bir, kupa ve bireysel ödüllerle.</p></section>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">BU SEZON</div><div class="ka-facts lg">${fact('Maç', ss.apps)}${fact('Gol', ss.goals)}${fact('Asist', ss.assists)}${fact('MoM', ss.motm)}${fact('Ort.', ss.apps ? (ss.rsum / ss.apps).toFixed(2) : '-')}</div>
          <div class="ka-facts">${fact('Birlikte maç', ss.together)}${fact('İkili gol', ss.combos)}</div></section>
        <section class="ka-card"><div class="ka-h">KARİYER</div><div class="ka-facts lg">${fact('Maç', cs.apps)}${fact('Gol', cs.goals)}${fact('Asist', cs.assists)}${fact('MoM', cs.motm)}${fact('Ort.', cs.apps ? (cs.rsum / cs.apps).toFixed(2) : '-')}</div>
          <div class="ka-facts">${fact('Birlikte maç', cs.together)}${fact('İkili gol', cs.combos)}${fact('Kupa', v.trophies.length)}${fact('Ödül', v.awards.length)}</div></section>
      </div>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">SEZON GEÇMİŞİ</div>${hist.length ? `<div class="ka-list hist"><div class="ka-lrow h"><span>Sezon</span><span>Kulüp</span><span>M</span><span>G</span><span>A</span><span>Not</span><span>OVR</span></div>
          ${hist.map(h => { const a = h.apps ? r1(h.rsum / h.apps) : 0; return `<div class="ka-lrow"><span>${h.year}-${String(h.year + 1).slice(2)}</span><span class="cl">${H.badge(CR.club(h.club), 'sm')}<b>${esc(CR.clubName(h.club))}</b></span><span>${h.apps}</span><span>${h.goals}</span><span>${h.assists}</span><span class="${rCls(a || null)}">${a || '-'}</span><span>${h.ovr}</span></div>`; }).join('')}</div>` : H.empty('İlk maçını bekliyor.')}</section>
        <section class="ka-card"><div class="ka-h">KUPALAR & ÖDÜLLER</div>${v.trophies.length || v.awards.length ? `<div class="ka-troph">${v.trophies.map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t.name)}</b><small>${t.year} · ${esc(t.club || '')}</small></div>`).join('')}${v.awards.map(a => `<div class="ka-tro"><span>🏅</span><b>${esc(a.name)}</b><small>${a.year} · ${esc(a.detail)}</small></div>`).join('')}</div>` : H.empty('Henüz kupa yok. İlkini birlikte kaldırın!')}
          ${!v.retired ? '<div class="ka-row end"><button class="btn ghost small" data-a="cxcoopRemove">Co-op\'u bitir</button></div>' : ''}</section>
      </div>
    </div>`;
  }
  UI.ext.tab('cxcoop', 'Arkadaşım', tFriend, { before: 'inbox' });

  // ---------------- yuvalar
  UI.ext.slot('home', () => {
    const s = S(); if (!s || s.phase !== 'season') return '';
    CC.sync();
    const v = CC.view();
    if (!v) return `<section class="ka-card" style="margin-top:14px"><div class="cxcoop-cta"><span class="ic">👥</span><div style="flex:1"><b style="font-size:16px;font-weight:900">ARKADAŞINLA BİRLİKTE BÜYÜ</b><div class="ka-muted">Aynı klavyede co-op kariyer: arkadaşın aynı kulüpte takım arkadaşın olur. Online co-op planlanıyor.</div></div>
      <button class="btn primary" data-a="tab" data-t="cxcoop">Arkadaşını davet et</button></div></section>`;
    const r = v.together && !v.retired ? CC.role() : null;
    const st = v.pend ? '✍️ Transfer kararı bekliyor' : v.retired ? 'Emekli' : v.together ? `🤝 Aynı takımda · bu hafta ${ROLE_TXT[r] || ''}` : `⏸️ Co-op duraklatıldı · ${CR.clubName(v.club)}`;
    return `<section class="ka-card" style="margin-top:14px"><div class="ka-h">CO-OP · ARKADAŞIN <button class="ka-link" data-a="tab" data-t="cxcoop">Arkadaşım →</button></div>
      <div class="cxcoop-home">${H.avatar(friendChar(v), 'cxcoop-av')}<div><b>${esc(v.name)}</b><small>${v.pos} · ${v.ovr} genel · Sv ${v.level}${v.dp ? ` · ⬆️ ${v.dp} GP` : ''}${v.tokens ? ` · 🃏 ${v.tokens}` : ''}</small><small>${esc(st)}</small></div>
      <div class="ka-formrow">${formChips(v.form)}</div></div></section>`;
  });

  UI.ext.slot('prematchDetails', (ctx) => {
    const v = CC.view(); if (!v || v.retired) return '';
    const u = ctx.u, s = S();
    if (!u || !u.fx) return '';
    if (u.fx.nat) return `<div class="ka-alert">🇹🇷 Milli maç: bu maça yalnızca sen çıkıyorsun.</div>`;
    if (v.pend) return `<div class="ka-alert">✍️ ${esc(v.name)} için transfer kararı bekliyor (Arkadaşım sekmesi).</div>`;
    if (!v.together) return `<div class="ka-alert">⏸️ Co-op duraklatıldı: ${esc(v.name)} ${esc(CR.clubName(v.club))} kulübünde.</div>`;
    const r = CC.role();
    if (r !== 'start' && r !== 'sub') return `<div class="ka-alert">${r === 'inj' ? `🩺 ${esc(v.name)} sakat (${esc(v.injury ? v.injury.name : '')}). Bu maça tek başına çıkıyorsun.` : `🪑 Hoca ${esc(v.name)}'ı bu maçın kadrosuna almadı. Bu maça tek başına çıkıyorsun.`}</div>`;
    if (!ctx.plays) return '';
    const p = CR.player();
    return `<section class="ka-card cxcoop-pmcard"><div class="ka-h">👥 CO-OP MAÇ · AYNI TAKIM</div>
      <div class="cxcoop-duo">
        <div><div class="cxcoop-duo-h">${H.avatar(H.meChar(), 'cxcoop-av')}<div><span class="cxcoop-tag p1">P1</span><b>${esc(p.name)}</b><small>${p.pos} · ${p.ovr} genel</small></div></div>${keysHtml('p1')}</div>
        <div><div class="cxcoop-duo-h">${H.avatar(friendChar(v), 'cxcoop-av')}<div><span class="cxcoop-tag p2">P2</span><b>${esc(v.name)}</b><small>${v.pos} · ${v.ovr} genel · kond. ${v.fitness}</small></div></div>${keysHtml('p2')}</div>
      </div>
      <div class="cxcoop-note">⚽ Birbirinize pas verip attığınız her gol "ikili gol" sayılır.</div>
    </section>`;
  });

  UI.ext.slot('post', (ctx) => {
    const m = ctx.m; if (!m || !m.coop) return '';
    const c = m.coop, v = CC.view(); if (!v) return '';
    if (!c.played) return `<section class="ka-card"><div class="ka-h">👥 ARKADAŞIN · ${esc(v.name)}</div><div class="ka-alert">Bu maçta oynamadı · ${esc(c.reason || '')}</div></section>`;
    const me = c.me || {};
    const st = [['Gol', c.goals], ['Asist', c.assists], ['Şut', me.shots | 0], ['Pas', me.passes | 0], ['Top Kapma', me.tackles | 0], ['Topla Buluşma', me.touches | 0]];
    return `<section class="ka-card"><div class="ka-h">👥 ARKADAŞIN · ${esc(v.name)} <span class="cxcoop-tag p2">P2</span>${c.live ? '<span class="ka-pill">🎮 canlı oynandı</span>' : '<span class="ka-pill">simüle</span>'}</div>
      <div class="cxcoop-post">
        ${H.hero(friendChar(v), 'cxcoop-postav')}
        <div><div class="ka-lbl" style="margin-top:0">MAÇ NOTU</div><div class="cxcoop-big ${rCls(c.rating)}">${c.rating.toFixed(1)}</div>${c.motm ? '<div class="ka-motm">⭐ MAÇIN ADAMI</div>' : ''}
          ${c.combos ? `<div class="cxcoop-combo">🤝 ${c.combos} İKİLİ GOL</div>` : ''}</div>
        <div class="ka-statgrid">${st.map(([l, x]) => `<div><b>${x}</b><small>${l}</small></div>`).join('')}</div>
      </div>
      <div class="ka-xp"><span>Sv ${v.level}</span>${bar(v.xp, v.xpNeed, 'y')}<small>+${c.xp} XP</small></div>
      ${c.levelUps ? `<div class="ka-alert g">⭐ ${esc(v.name)} seviye atladı! Seviye ${v.level} · +${c.levelUps * 3} gelişim puanı</div>` : ''}
      ${c.injury ? `<div class="ka-alert red">🩺 ${esc(v.name)} sakatlandı: ${esc(c.injury.name)} · ${c.injury.weeks} hafta</div>` : ''}
      <div class="ka-formrow"><span class="ka-lbl">FORM</span>${formChips(v.form)}</div>
    </section>`;
  });

  UI.ext.slot('ceremony', (ctx) => {
    const cer = ctx.cer; if (!cer || !cer.coop) return '';
    const c = cer.coop, s = c.stats;
    const ch = Object.assign({}, c.char, { name: c.name }); if (c.club) { const k = CR.club(c.club); ch.c1 = k.c1; ch.c2 = k.c2; ch.pattern = k.pattern; }
    return `<section class="ka-card ${c.awards.length || c.trophies.length ? 'gold' : ''}" style="margin-top:14px"><div class="ka-h">👥 ARKADAŞININ SEZONU · ${esc(c.name)}</div>
      <div class="cxcoop-cer">${H.hero(ch, 'cxcoop-postav')}
        <div>
          <div class="ka-facts lg">${fact('Maç', s.apps)}${fact('Gol', s.goals)}${fact('Asist', s.assists)}${fact('MoM', s.motm)}${fact('Ort.', s.avg || '-')}${fact('İkili gol', s.combos)}</div>
          <div class="ka-facts">${fact('Genel Güç', `${c.ovrFrom} → ${c.ovrTo}`)}${fact('Yaş', c.age)}${fact('Kulüp', c.club ? CR.clubName(c.club) : '—')}${fact('Birlikte maç', s.together)}</div>
          ${c.trophies.length || c.awards.length ? `<div class="ka-troph" style="margin-top:10px">${c.trophies.map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t)}</b></div>`).join('')}${c.awards.map(a => `<div class="ka-tro"><span>🏅</span><b>${esc(a.name)}</b><small>${esc(a.detail)}</small></div>`).join('')}</div>` : ''}
          ${!c.together ? '<div class="ka-alert">⏸️ Bu sezonu ayrı kulüplerde bitirdiniz.</div>' : ''}
        </div></div></section>`;
  });

  UI.ext.slot('career', () => {
    const v = CC.view(); if (!v) return '';
    return `<section class="ka-card" style="margin-top:14px"><div class="ka-h">👥 CO-OP İKİLİSİ · ${esc(S().p.name)} & ${esc(v.name)}</div>
      <div class="ka-facts lg">${fact('Birlikte maç', v.cs.together)}${fact('İkili gol', v.cs.combos)}${fact(`${v.name} gol`, v.cs.goals)}${fact(`${v.name} asist`, v.cs.assists)}${fact('Yeniden birleşme', v.reunions)}</div></section>`;
  });

  UI.ext.slot('retired', () => {
    const f = CC.summary(); if (!f) return '';
    return `<section class="ka-card" style="margin-top:14px"><div class="ka-h">👥 ${esc(f.name)} · ARKADAŞININ KARİYERİ</div>
      <div class="ka-facts lg">${fact('Maç', f.apps)}${fact('Gol', f.goals)}${fact('Asist', f.assists)}${fact('Ort. Not', f.avg || '-')}${fact('Zirve Güç', f.peak)}${fact('Birlikte maç', f.together)}${fact('İkili gol', f.combos)}${fact('Kupa', f.trophies.length)}</div></section>`;
  });

  // ---------------- eylemler
  const A = UI.ext.action;
  A('cxcoopPos', (b) => { readWizName(); wizInit().pos = b.dataset.p; sfx(); UI.render(); });
  A('cxcoopRand', () => { readWizName(); const w = wizInit(); if (TP.randomChar) w.char = TP.randomChar(w.name || 'Kanka'); sfx(); UI.render(); });
  A('cxcoopEdit', () => {
    readWizName(); const w = wizInit();
    const App = TP.App; if (!App || !App.editChar) { toast('Karakter editörü açılamadı.'); return; }
    App.editChar(Object.assign({}, w.char, { name: w.name || 'Kanka' }), (ch) => { if (ch) { w.char = ch; if (ch.name && ch.name !== 'Kanka') w.name = ch.name; } UI._ui.view = 'hub'; UI._ui.tab = 'cxcoop'; UI.render(); });
  });
  A('cxcoopInvite', () => {
    readWizName(); const w = wizInit();
    if (!w.name.trim()) { toast('Arkadaşın için bir isim yaz.'); const el = document.getElementById('cxcoopName'); if (el) el.focus(); return; }
    if (w.name.trim().toLowerCase() === S().p.name.toLowerCase()) { toast('Arkadaşının adı seninkinden farklı olmalı.'); return; }
    const r = CC.invite({ name: w.name.trim(), pos: w.pos, char: w.char });
    toast(r.msg, 2600); sfx(r.ok); if (r.ok) wiz = null; UI.render();
  });
  A('cxcoopUp', (b) => { const r = CC.upgrade(b.dataset.k); if (!r.ok) toast(r.msg); sfx(r.ok); UI.render(); });
  A('cxcoopAuto', () => { const r = CC.autoUpgrade(); toast(r.msg); sfx(r.ok); UI.render(); });
  A('cxcoopCard', (b) => { const r = CC.toggleCard(b.dataset.k); if (!r.ok) toast(r.msg); sfx(r.ok); UI.render(); });
  A('cxcoopUnlock', (b) => {
    const k = b.dataset.k, ab = TP.ABILITIES[k], v = CC.view();
    if (!v || v.tokens < 1) { toast('Arkadaşının kart hakkı yok. Seviye atlayınca, kupa ve ödüllerle kazanır.'); return; }
    UI.modal(`<h3>${TP.Icons.markup(k)} ${esc(ab.name)}</h3><p>${esc(ab.desc)}</p><p class="ka-muted">${esc(v.name)} için 1 kart hakkı harcanacak.</p><div class="ka-row end"><button class="btn ghost" data-a="closeModal">Vazgeç</button><button class="btn primary" data-a="cxcoopUnlockYes" data-k="${k}">Kartı Aç</button></div>`);
  });
  A('cxcoopUnlockYes', (b) => { const r = CC.unlockCard(b.dataset.k); toast(r.msg); sfx(r.ok); UI.closeModal(); });
  A('cxcoopTrain', (b) => { CC.setTraining(b.dataset.id); sfx(); UI.render(); });
  A('cxcoopMove', (b) => { const r = CC.answerMove(+b.dataset.i); if (r.msg) toast(r.msg, 2800); sfx(r.ok); UI.render(); });
  A('cxcoopPitch', () => { const r = CC.pitch(); toast(r.msg, 3000); sfx(r.ok); UI.render(); });
  A('cxcoopRemove', () => {
    const v = CC.view(); if (!v) return;
    UI.modal(`<h3>Co-op'u bitir?</h3><p>${esc(v.name)} kariyerinden ayrılacak; bütün ilerlemesi silinecek. Bu geri alınamaz.</p><div class="ka-row end"><button class="btn ghost" data-a="closeModal">Vazgeç</button><button class="btn primary" data-a="cxcoopRemoveYes">Bitir</button></div>`);
  });
  A('cxcoopRemoveYes', () => { CC.remove(); toast('Co-op sona erdi.'); UI.closeModal(); });
  // Enter ile davet
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && e.target.id === 'cxcoopName') { e.preventDefault(); const f = UI._act && UI._act.cxcoopInvite; if (f) f(); } });
})();
