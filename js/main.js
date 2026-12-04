// TOPARLAK — oyun akışı, menüler, kart seçimi, ağ senkronu
(function () {
  const $ = (id) => document.getElementById(id);
  const C = TP.C;
  const A = TP.Audio;
  const I = TP.Input;
  const icons = TP.Icons;

  function load(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  let chars = load('tp_chars', null);
  if (!Array.isArray(chars) || chars.length < 2) chars = [TP.defaultChar(0), TP.defaultChar(1)];
  chars = chars.map((c, i) => TP.sanitizeChar(c, i));
  const settings = Object.assign({ time: 180, goals: 5, bot: 'orta', theme: 'rastgele', extra: 'yok' }, load('tp_settings', {}));
  if (settings.theme === 'kar') settings.theme = 'rastgele';
  if (!['yok', 'langirt', 'kaos', 'ikisi'].includes(settings.extra)) settings.extra = 'yok';
  delete settings.map; delete settings.chaos;
  // Co-op Kupa: arkadaşınla aynı takım, gittikçe zorlaşan bot takımları, finalde Boss
  const KUPA = [
    { name: 'Tur 1 · Isınma', bot: 'orta' },
    { name: 'Tur 2 · Çeyrek Final', bot: 'zor' },
    { name: 'Tur 3 · Yarı Final', bot: 'efsane' },
    { name: 'FİNAL · BOSS', bot: 'efsane', boss: true },
  ];
  let kupa = null; // { r } — aktif kupa koşusu (yerel coop ya da oda sahibi)
  function kupaOpts(opts) {
    if (!kupa) return opts;
    const R0 = KUPA[kupa.r];
    return Object.assign(opts, { goals: 3, time: 150, boss: !!R0.boss, kupa: { r: kupa.r, n: KUPA.length, name: R0.name } });
  }
  function bossify(cs, teams) {
    let k = -1; teams.forEach((t, i) => { if (t === 1) k = i; });
    if (k >= 0) cs[k] = Object.assign({}, cs[k], { name: 'BOSS ' + cs[k].name.replace(/^BOT /, '').slice(0, 8) });
    return cs;
  }
  const pickMap = () => (settings.extra === 'langirt' || settings.extra === 'ikisi') ? 'langirt' : 'klasik';
  const pickChaos = () => settings.extra === 'kaos' || settings.extra === 'ikisi';
  const pickTheme = () => settings.theme === 'rastgele' ? ['gunduz', 'aksam', 'gece'][(Math.random() * 3) | 0] : settings.theme;

  const canvas = $('game');
  const R = new TP.Renderer(canvas);
  window.addEventListener('resize', () => R.resize());

  // ---------- durum ----------
  let mode = 'attract';          // attract | bot | local | host | guest
  let sim = null, bots = [], net = null;
  let remotes = new Map(), stallShown = false; // oyuncu no → { inp, q, at, gid }
  let matchTeams = [0, 1], me = 0, hudIdx = [0, 1];
  let paused = false, slowT = 0, acc = 0;
  let recentEv = [], lastEvId = 0, lastSnapTk = -1, snapAt = 0;
  let matchChars = null, matchOpts = null, matchId = 0, matchMode = null, matchEx = {};
  let opponentChar = null, endShown = false, hintTimer = null;
  let guestSeq = 0;
  // Misafir tarafı tahmin: hostIn = oda sahibinin son girdisi, pred = henüz onaylanmamış kendi girdilerimiz,
  // off = düzeltme sıçramalarını yumuşatmak için çizime eklenen sönümlü kayma (top, oyuncu 0, oyuncu 1)
  let hostIns = [], pred = [], pendingSnap = null;
  let off = [];
  let onlineDecks = [];
  let netPaused = false;
  let recBuf = [], replay = null;
  const mouse = { x: 0, y: 0 };
  window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

  const SCREENS = ['menu', 'creator', 'online', 'lobbyScreen', 'help', 'pause', 'endScreen', 'draft', 'keys', 'taunts', 'careerScreen'];
  function show(id) {
    for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
    if (id === 'menu') refreshMenu();
  }
  const visible = (id) => !$(id).classList.contains('hidden');

  function toast(msg, ms) {
    const t = $('toast'); icons.setText(t, msg); t.classList.remove('hidden');
    clearTimeout(toast.tm); toast.tm = setTimeout(() => t.classList.add('hidden'), ms || 2200);
  }

  function showNetBanner(t) { const b = $('netBanner'); b.querySelector('span').textContent = t; b.classList.remove('hidden'); }
  function hideNetBanner() { $('netBanner').classList.add('hidden'); }

  // ---------- arka plan (menüde botlar oynar) ----------
  function startAttract() {
    mode = 'attract'; paused = false;
    // arkada bazen 1v1 bazen 2v2 oynanır
    const n = Math.random() < 0.5 ? 2 : 4, teams = n === 2 ? [0, 1] : [0, 0, 1, 1];
    const cs = teamKits(teams.map(() => TP.randomChar()), teams);
    TP.setField(n / 2); R.resize();
    sim = new TP.Sim({ chars: cs, teams, timeLimit: 0, scoreLimit: 0, decks: teams.map(() => TP.randomDeck()) });
    bots = teams.map((_, i) => new TP.Bot(i % 2 ? 'orta' : 'zor'));
    matchTeams = teams; me = -1;
    R.setTeams(cs, teams); R.reset(); R.setViewer('shared');
    $('hud').classList.add('hidden');
  }

  // ---------- maç ----------
  // Takım formaları: 1v1'de çakışma çözülür; takımlarda herkes kaptanın (ilk oyuncu) formasını giyer
  function teamKits(cs, teams) {
    if (cs.length === 1) return cs;
    if (cs.length === 2 && teams[0] !== teams[1]) { const a = teams[0] === 0 ? 0 : 1; const r = TP.resolveKits([cs[a], cs[1 - a]]); const o = []; o[a] = r[0]; o[1 - a] = r[1]; return o; }
    const capI = [teams.indexOf(0), teams.indexOf(1)];
    const caps = TP.resolveKits([cs[capI[0]], cs[capI[1]]]);
    const used = new Set();
    return cs.map((c, i) => {
      const cap = caps[teams[i]];
      const o = Object.assign({}, c, { c1: cap.c1, c2: cap.c2, pattern: cap.pattern });
      let nm = o.name, k = 2; while (used.has(nm)) nm = o.name.slice(0, 11) + ' ' + (k++); o.name = nm; used.add(nm);
      return o;
    });
  }
  const isLocal = () => mode === 'local' || mode === 'coop';
  const isTeamMatch = () => matchChars && matchChars.length > 2;
  function teamName(t) {
    if (matchOpts && matchOpts.teamNames && mode !== 'attract') return matchOpts.teamNames[t];
    if (!matchChars) return '';
    const i = matchTeams.indexOf(t); if (i < 0) return '';
    return isTeamMatch() ? matchChars[i].name + ' takımı' : matchChars[i].name;
  }
  const teamCol = (t) => { const i = matchTeams.indexOf(t); return matchChars && matchChars[i] ? matchChars[i].c1 : '#fff'; };

  // ex: { teams, me, botIdx }
  function startMatch(m, cs, opts, decks, ex) {
    ex = ex || {}; matchEx = ex;
    const teams = ex.teams || cs.map((_, i) => i % 2);
    const teamMarkerColors = m === 'career' ? ['#7fd1ff', '#ffb454'] : null;
    mode = m; matchMode = m; paused = false; endShown = false; slowT = 0; acc = 0;
    remotes = new Map(); stallShown = false;
    if (m !== 'guest') cs = teamKits(cs, teams);
    matchChars = cs; matchOpts = opts; matchTeams = teams;
    me = ex.me != null ? ex.me : ((m === 'local' || m === 'coop') ? -1 : 0);
    if (!opts.field) opts.field = Math.max(teams.filter(t => t === 0).length, teams.filter(t => t === 1).length);
    TP.setField(opts.field);
    sim = new TP.Sim({ chars: cs, teams, timeLimit: opts.time, scoreLimit: opts.goals, decks, client: m === 'guest', map: opts.map || 'klasik', chaos: !!opts.chaos, boss: !!opts.boss,
      fouls: opts.fouls != null ? opts.fouls : settings.fouls !== 'off',
      mods: opts.mods, startScore: opts.startScore, allowDraw: !!opts.allowDraw, drill: !!opts.drill, goalPause: opts.goalPause, kickoff: opts.kickoff });
    if (opts.kupa) setTimeout(() => centerText('🏆 ' + opts.kupa.name, 1800, true), 300);
    if (!opts.theme) opts.theme = pickTheme();
    R.setVenue(opts.venue || null);
    R.setTheme(opts.theme);
    showVenue(opts.venue, opts.teamNames);
    recBuf = []; replay = null; setReplayUI(false);
    bots = cs.map((_, i) => (ex.botIdx || []).includes(i) ? new TP.Bot(ex.botLevel || settings.bot) : null);
    lastSnapTk = -1; lastEvId = 0; recentEv = [];
    hostIns = []; pred = []; pendingSnap = null; snapAt = 0; off = new Array(2 + cs.length * 2).fill(0);
    R.setTeams(cs, teams, teamMarkerColors); R.reset();
    R.setViewer((m === 'local' || m === 'coop') ? 'shared' : me >= 0 ? teams[me] : 'izle');
    R.setMe((m === 'local' || m === 'coop') ? -1 : me);
    for (const s of SCREENS) $(s).classList.add('hidden');
    clearTimeout(centerText.tm);
    $('centerText').classList.remove('show', 'pop');
    $('goalBanner').classList.remove('show');
    $('hud').classList.remove('hidden');
    // yetenek kartları: 1v1'de iki taraf; takım maçında yalnız kendi kartın (kendi tarafında)
    hudIdx = cs.length === 2 ? [teams.indexOf(0), teams.indexOf(1)] : [-1, -1];
    if (cs.length > 2 && me >= 0) hudIdx[teams[me]] = me;
    if (m === 'coop') hudIdx = [0, 1];
    for (let t = 0; t < 2; t++) {
      const ci = teams.indexOf(t);
      const tn = teamName(t);
      $('sbName' + t).textContent = sbAbbr(tn); $('sbTeam' + t).title = tn;
      $('sbBadge' + t).style.background = teamMarkerColors
        ? teamMarkerColors[t]
        : `linear-gradient(90deg, ${cs[ci].c1} 50%, ${cs[ci].c2} 50%)`;
      sbColors($('sbTeam' + t), teamMarkerColors ? teamMarkerColors[t] : cs[ci].c1, teamMarkerColors ? '#ffffff' : cs[ci].c2);
      $('sbTeam' + t).classList.remove('goal');
      if ($('sbFlash')) $('sbFlash').classList.remove('on');
      const card = $('ab' + t);
      const cardChar = cs[hudIdx[t]] || cs[ci];
      if (cardChar) card.style.setProperty('--tc', cardChar.c1);
      else card.style.removeProperty('--tc');
      card.title = hudIdx[t] >= 0 ? cs[hudIdx[t]].name : '';
      card.classList.toggle('hidden', hudIdx[t] < 0);
    }
    hud.ab = [null, null]; hud.slot = [[], []];
    $('ping').classList.toggle('hidden', !(m === 'host' || m === 'guest'));
    hud.score = [-1, -1];
    const L = (s, a) => I.label(s, a, 1);
    const hint = (isLocal() || (m === 'career' && career && career.meIdx2 != null))
      ? `P1: WASD • ${L('p1', 'kick')} şut • ${L('p1', 'pass')} pas • ${L('p1', 'sp')} koş • 1-2-3 yetenek • 5-8 tepki   |   P2: Oklar • ${L('p2', 'kick')} şut • ${L('p2', 'pass')} pas • ${L('p2', 'sp')} koş • ${L('p2', 'ab1')}-${L('p2', 'ab2')}-${L('p2', 'ab3')} yetenek`
      : `${I.label('solo', 'kick')}: basılı tut → BIRAK = şut • ${L('solo', 'pass')} pas • ${I.label('solo', 'sp')} koş • 1-2-3 yetenek (aynı anda bas = KOMBO) • 5-8 tepki • Esc menü`;
    const h = $('controlsHint'); h.textContent = hint; h.classList.remove('fade', 'hidden');
    if (m === 'career' && me < 0) h.classList.add('hidden'); // teknik direktör izleme modu: oyuncu yok
    clearTimeout(hintTimer); hintTimer = setTimeout(() => h.classList.add('fade'), 7000);
    let ser0 = null; try { ser0 = JSON.parse(sessionStorage.getItem(seriesKey())); } catch (e) {}
    const mapName = opts.map === 'langirt' ? ' Langırt sahasında' : '';
    const tn0 = teamName(0), tn1 = teamName(1), fmtN = cs.length > 2 ? ` ${cs.length / 2 | 0}v${Math.ceil(cs.length / 2)}` : '';
    spiker(ser0 && ser0[0] + ser0[1] > 0 ? `Seri ${ser0[0]}-${ser0[1]}! ${tn0} ile ${tn1} yine karşı karşıya!` : `Hoş geldiniz!${mapName}${fmtN} ${tn0} ile ${tn1} karşı karşıya!`, 3500, true);
    A.init(); A.crowdLevel(0.3);
  }

  // i: oyuncu, k: yuva -> tuş adı (karşı taraf ise boş)
  function slotKey(i, k) {
    const act = 'ab' + (k + 1);
    if (isLocal()) return I.label(i === 0 ? 'p1' : 'p2', act, 1);
    if (mode === 'career' && career && career.meIdx2 != null) { if (i === me) return I.label('p1', act, 1); if (i === career.meIdx2) return I.label('p2', act, 1); }
    if (i === me) return I.label('solo', act, 1);
    return '';
  }

  function hostStep() {
    let inputs;
    if (isLocal()) inputs = sim.players.map((_, i) => bots[i] ? bots[i].think(sim, i) : I.read(i === 0 ? 'p1' : 'p2', i));
    else inputs = sim.players.map((_, i) => {
      if (bots[i]) return bots[i].think(sim, i);
      if (mode === 'career' && career && career.meIdx2 != null) { if (i === me) return I.read('p1', 0); if (i === career.meIdx2) return I.read('p2', 1); }
      if (i === me) return I.read('solo', 0);
      const r = remotes.get(i); return r ? r.inp : TP.NO_INPUT;
    });
    if (mode === 'host') hostIns = inputs;
    sim.step(inputs);
    if (mode === 'career' && career) { careerHook('onTick'); if (career && career.meterEl && sim.tick % 6 === 0) drillMeter(); }
    const evs = sim.events; sim.events = [];
    for (const e of evs) { e.tk = sim.tick; handleEvent(e, mode === 'attract'); }
    if (mode === 'host' && net) {
      if (evs.length) recentEv.push(...evs);
      if (recentEv.length) recentEv = recentEv.filter(e => e.tk > sim.tick - 40);
    }
    if (mode === 'attract' && (sim.score[0] + sim.score[1] >= 7 || sim.tick > 60 * 150)) startAttract();
  }

  // ---------- spiker ----------
  const LINES = {
    goal: ['{n} ağları sarsıyor!', 'GOOOL! {n} affetmedi!', 'Ne vuruş! {n} kaleciyi çaresiz bıraktı!', '{n} topu ağlara gömdü!', 'Tribünler ayakta! Gol {n}\'den!'],
    goalFast: ['{n} füze gibi vurdu, {k} km/sa!', 'Top ışık hızında! {n}, {k} km/sa!'],
    own: ['Eyvah! {o} kendi kalesine attı!', 'Talihsiz an! {o} topu kendi ağlarına gönderdi!'],
    post: ['Direk! {n} çok şanssız!', 'Direkten döndü! Nefesler tutuldu!', 'Tahta çıktı! {n} az kalsın…'],
    power: ['{n} sert vurdu!', 'Bomba gibi şut {n}\'den!', '{n} topu patlattı!'],
    burn: ['{v} alevlerin içinde kaldı!', 'Roket {v}\'yi yerle bir etti!'],
    tired: ['{n} nefes nefese kaldı!', '{n} çok yoruldu, biraz dinlenmeli.'],
    ab: { dev: '{n} devleşti!', sok: '{n} şok dalgasıyla ortalığı dağıttı!', atilma: '{n} rüzgar gibi atıldı!', roket: '{n} roketi ateşledi!',
      miknatis: '{n} topu ayağına çekiyor!', buz: '{n} rakibini dondurdu!', isinlan: '{n} topun arkasına ışınlandı!', kalkan: '{n} kalesinin önüne duvar ördü!', eldiven: '{n} eldivenlerini giydi!',
      hayalet: '{n} hayalete dönüştü!', turbo: '{n} turboyu açtı!', ters: '{n} rakibinin beynini ters çevirdi!', bomba: '{n} topa bomba bağladı!',
      mayin: '{n} mayın döşüyor…', cagir: '{n} topu kendine çağırdı!', karadelik: '{n} kara delik açtı, her şey içine çekiliyor!',
      yerdegis: '{n} yer değiştirdi!', zaman: '{n} zamanı durdurdu!', kanca: '{n} kancayı fırlattı!',
      sahte: 'Hangisi gerçek top?! {n} ortalığı karıştırdı!', devtop: 'Top dev gibi oldu!', portal: '{n} portal açtı!', yag: '{n} sahaya yağ döktü!', hava: '{n} hava saldırısı çağırdı!', cal: '{n} bir yetenek çaldı!' },
    overtime: ['Süre bitti, eşitlik! Altın gol zamanı!'],
    dizzy: ['{n} yıldızları sayıyor!', '{n} sersemledi, kafası dönüyor!', 'Üç darbe, {n} yere serildi!'],
    burn2: ['{v} füzeyle uzaya gönderildi!', 'Roket {v}\'yi tribünlere uçurdu!', '{v} havada takla atıyor!'],
    intogoal: ['{v} kaleye gömüldü!', 'Topu değil {v}\'yi kaleye soktular!', 'Ağlarda bir oyuncu var: {v}!'],
    boom: ['BOOOM! Ortalık toz duman!', 'Bomba patladı, saha savaş alanı!'],
    mine: ['{v} mayına bastı!', 'Mayın tarlası! {v} havada!'],
    pickup: ['{n} enerjiyi kaptı: {a} yeniden hazır!'],
    perfect: ['MÜKEMMEL zamanlama! {n} topu ışınladı!', '{n} saniyesi saniyesine vurdu!'],
    chaos: { buz: 'Zemin buz tuttu! Kimse duramıyor!', devtop: 'Top devleşti! Kaleler daraldı sanki!', meteor: 'Gökten meteor yağıyor! Kırmızı halkalardan kaçın!', turbo: 'Herkese turbo! Hız sınırı yok!' },
    end: ['Ve maç bitti! {n} kazanıyor!', 'Son düdük! Zafer {n}\'nin!'],
  };
  const CHAOS = { buz: '🧊 BUZLU ZEMİN!', devtop: '⚽ DEV TOP!', meteor: '☄️ METEOR YAĞMURU!', turbo: '⚡ HERKESE TURBO!' };
  const pick = (a) => a[(Math.random() * a.length) | 0];
  function spiker(text, ms, force) {
    const el = $('spiker');
    if (!force && spiker.lock > performance.now()) return;
    icons.setText($('spikerText'), text); el.classList.add('show');
    spiker.lock = performance.now() + Math.min(ms || 2500, 1600);
    clearTimeout(spiker.tm); spiker.tm = setTimeout(() => el.classList.remove('show'), ms || 2500);
  }
  function fmtLine(s, d) { return s.replace(/\{(\w)\}/g, (_, k) => d[k] != null ? d[k] : ''); }

  // ---------- olaylar ----------
  function handleEvent(e, silent) {
    R.onEvent(e);
    if (career && mode === 'career') careerEvent(e);
    if (TP.Rules && !silent) TP.Rules.onEvent(e, { R, center: (t, ms) => centerText(t, ms, true), spiker: (t, ms, f) => spiker(t, ms, f), whistle: () => A.whistle(false),
      name: (i) => (matchChars && matchChars[i] ? matchChars[i].name : 'Oyuncu') });
    if (silent) return;
    const nm = (t) => teamName(t);
    const pn = (e) => e.pi != null && e.pi >= 0 && matchChars && matchChars[e.pi] ? matchChars[e.pi].name : nm(e.team >= 0 ? e.team : 0);
    switch (e.k) {
      case 'kick': A.kick(e.s); break;
      case 'curve': A.curve(); break;
      case 'power': A.power(e.s); if (Math.random() < 0.35) spiker(fmtLine(pick(LINES.power), { n: pn(e) })); break;
      case 'rocket': A.rocket(); break;
      case 'post': A.post(e.s); spiker(fmtLine(pick(LINES.post), { n: sim.lastToucher >= 0 && matchChars[sim.lastToucher] ? matchChars[sim.lastToucher].name : nm(sim.lastTouch >= 0 ? sim.lastTouch : 0) }), 2500, true); break;
      case 'wall': A.wall(e.s); break;
      case 'net': A.net(e.s); break;
      case 'bump': A.bump(e.s); break;
      case 'burn': A.burn(); A.boom(false); spiker(fmtLine(pick(LINES.burn2), { v: pn(e) }), 2800, true); break;
      case 'tired': spiker(fmtLine(pick(LINES.tired), { n: pn(e) })); break;
      case 'hit': A.hit(e.n); break;
      case 'dizzy': A.dizzy(); spiker(fmtLine(pick(LINES.dizzy), { n: pn(e) }), 2500, true); break;
      case 'tackle': A.tackle(); break;
      case 'smack': A.smack(e.s); break;
      case 'slam': A.slam(e.s); break;
      case 'intogoal': A.boom(false); spiker(fmtLine(pick(LINES.intogoal), { v: pn(e) }), 3000, true); break;
      case 'mine': A.boom(false); spiker(fmtLine(pick(LINES.mine), { v: pn(e) }), 2500, true); break;
      case 'boom': A.boom(true); spiker(pick(LINES.boom), 2500, true); break;
      case 'pickup': A.pickup(); spiker(e.a ? fmtLine(pick(LINES.pickup), { n: pn(e), a: TP.ABILITIES[e.a].icon + ' ' + TP.ABILITIES[e.a].name }) : fmtLine('{n} enerjiyi kaptı, koşu barı doldu!', { n: pn(e) })); break;
      case 'emote': A.pop(); break;
      case 'perfect': A.perfect(); spiker(fmtLine(pick(LINES.perfect), { n: pn(e) }), 2200, true); break;
      case 'bumper': A.bumper(); break;
      case 'meteor': A.boom(false); break;
      case 'chaos': A.chaos(); centerText(CHAOS[e.c] || 'KAOS!', 1600, true); spiker(LINES.chaos[e.c] || 'Kaos başladı!', 3000, true); break;
      case 'chaosend': spiker('Kaos sona erdi, düzen geri geldi.', 2000); break;
      case 'shieldhit': A.wall(6); break;
      case 'catch': A.wall(4); if (Math.random() < 0.5) spiker(fmtLine('{n} topu kucakladı!', { n: pn(e) })); break;
      case 'ab': A.ability(e.a); if (e.a === 'buz' && e.hit === 0) spiker(fmtLine('{n} ıskaladı, buz boşa gitti!', { n: pn(e) }));
        else if (LINES.ab[e.a]) spiker(fmtLine(LINES.ab[e.a], { n: pn(e) })); break;
      case 'whistle':
        A.whistle(false);
        if (!career?.spec.cxMoment) centerText('BAŞLA!', 650, true);
        break;
      case 'goal': {
        A.goal(); slowT = 0.6; goalBanner(e);
        // gol sevinci ara sahnesi: insan oyuncu attıysa (kariyerde cx_style kendisi gösterir)
        if (TP.CelebCut && mode !== 'career' && mode !== 'attract' && !e.own && e.pi != null && e.pi >= 0 && matchChars && matchChars[e.pi]) {
          const isBot = matchEx && matchEx.botIdx ? matchEx.botIdx.includes(e.pi) : /^BOT /.test(matchChars[e.pi].name);
          if (!isBot) { const ch = matchChars[e.pi]; setTimeout(() => TP.CelebCut.play(ch, TP.CelebCut.randomFree(), { who: ch.name, crowd: [ch.c1, ch.c2, '#2c3e50', '#f4d35e', '#e9ecef'] }), 380); }
        }
        const k = Math.round(e.s * 10.8);
        const line = e.own ? pick(LINES.own) : k > 115 ? pick(LINES.goalFast) : pick(LINES.goal);
        spiker(fmtLine(line, { n: e.own ? nm(e.team) : pn(e), o: pn(e), k }), 3500, true);
        break;
      }
      case 'overtime': A.whistle(false); centerText('UZATMA · 30 SN', 2000, true); spiker('Berabere! 30 saniyelik uzatma — ilk gol kazanır, olmazsa penaltılar!', 3500, true); break;
      case 'pens': A.whistle(true); centerText('PENALTILAR!', 2200, true); spiker('Uzatmada da gol yok! Kazanan penaltılarla belli olacak!', 3500, true); break;
      case 'pen_setup': spiker(`${pn(e)} topun başında… (${e.n}. penaltı)`, 2500, true); break;
      case 'pen': if (e.goal) { A.goal(); centerText('GOL!', 1100, true); } else { A.post(4); centerText('KAÇTI!', 1100, true); } break;
      case 'end': A.whistle(true); A.end(); if (e.winner >= 0) spiker(fmtLine(pick(LINES.end), { n: nm(e.winner) }), 4000, true); setTimeout(showEnd, 1700); break;
    }
  }

  function centerText(str, ms, pop) {
    const el = $('centerText');
    icons.setText(el, str); el.classList.add('show');
    if (pop) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    clearTimeout(centerText.tm);
    if (ms) centerText.tm = setTimeout(() => el.classList.remove('show'), ms);
  }

  // skorbord: 3 harfli kısaltma + takım renkleri (yazı rengi okunurluğa göre)
  function sbAbbr(n) {
    const w = String(n || '').replace(/ takımı$/i, '').trim().split(/\s+/).filter(Boolean);
    const letters = (w.length > 1 && /^\d+$/.test(w[w.length - 1])) ? w[0].slice(0, 2) + w[w.length - 1] : (w[0] || '—');
    return letters.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3).toLocaleUpperCase('tr') || '—';
  }
  function sbColors(el, c1, c2) {
    const lum = (h) => { const n = parseInt(String(h || '#888').replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0; const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
    const ink = lum(c1) > 0.42 ? '#0A0E14' : '#FFFFFF';
    el.style.setProperty('--tc1', c1); el.style.setProperty('--tc2', c2 && c2.toLowerCase() !== String(c1).toLowerCase() ? c2 : ink); el.style.setProperty('--tink', ink);
  }
  // Avrupa gecesi: skorbord kılığı, turnuva/tur şeridi, başlama kartı ve marş
  function showVenue(v, names) {
    const hudEl = $('hud'), intro = $('venueIntro'), uel = !!(v && v.comp === 'uel');
    hudEl.classList.toggle('venue-euro', !!v); hudEl.classList.toggle('venue-ucl', !!v && !uel); hudEl.classList.toggle('venue-uel', uel);
    hudEl.classList.toggle('venue-final', !!(v && v.final));
    intro.classList.remove('on');
    if (!v) { $('sbComp').textContent = ''; return; }
    const tag = uel ? '●' : '★';
    $('sbComp').textContent = tag + ' ' + [v.name, v.round].filter(Boolean).join(' · ') + ' ' + tag;
    $('viImg').src = 'assets/trophy/tro-' + (uel ? 'uel' : 'ucl') + '.webp';
    $('viName').textContent = (v.name || '') + (v.final && v.stadium ? ' · ' + v.stadium : '');
    $('viRound').textContent = v.round || '';
    $('viTeams').textContent = names ? names.join('  —  ') : '';
    void intro.offsetWidth; intro.classList.add('on');
    A.anthem(uel ? 'uel' : 'ucl', !!v.final);
  }
  function goalBanner(e) {
    const cs = matchChars;
    const gb = $('goalBanner');
    gb.style.setProperty('--gcol', teamCol(e.team));
    const kmh = Math.round(e.s * 10.8);
    gb.querySelector('.gb-word').textContent = kmh > 110 ? 'GOOOOL!' : kmh > 80 ? 'GOOOL!' : 'GOOL!';
    const fire = sim.lastGoal && sim.lastGoal.fire;
    const who = e.pi >= 0 && cs[e.pi] ? cs[e.pi].name : teamName(e.team);
    let sub = e.own ? `${who} kendi kalesine!` : `${who}${fire ? ' • 🔥 ROKET GOL' : ''}`;
    sub += `  •  ${kmh} km/sa`;
    icons.setText(gb.querySelector('.gb-sub'), sub);
    gb.classList.remove('show'); void gb.offsetWidth; gb.classList.add('show');
    // skorbord: takım renginde GOL bandı skoru kaplar, çekilince yeni skor zıplar
    const sc = $('sbScore' + e.team), st = $('sbTeam' + e.team), fl = $('sbFlash');
    if (fl && st) {
      for (const v of ['--tc1', '--tc2', '--tink']) fl.style.setProperty(v, st.style.getPropertyValue(v));
      $('sfAb').textContent = $('sbName' + e.team).textContent;
      fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
      clearTimeout(fl._t); fl._t = setTimeout(() => fl.classList.remove('on'), 3000);
    }
    clearTimeout(sc._bt); sc._bt = setTimeout(() => { sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump'); }, fl ? 2650 : 0);
  }

  // ---------- HUD ----------
  const hud = { score: [-1, -1], time: '', cls: ['', ''], ab: [null, null], next: [null, null], st: [-1, -1] };
  function fmt(t) { t = Math.max(0, Math.ceil(t / 60)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
  function updateHUD() {
    if (!sim || mode === 'attract') return;
    for (let i = 0; i < 2; i++) if (hud.score[i] !== sim.score[i]) { hud.score[i] = sim.score[i]; $('sbScore' + i).textContent = sim.score[i]; }
    let t;
    if (sim.overtime) t = 'ALTIN GOL';
    else if (sim.timeLeft < 0) t = fmt(sim.tick);
    else t = fmt(sim.timeLeft);
    if (t !== hud.time) { hud.time = t; const el = $('sbTime'); el.textContent = t; el.classList.toggle('ot', sim.overtime || (sim.timeLeft >= 0 && sim.timeLeft < 600)); }
    for (let c = 0; c < 2; c++) {
      const i = hudIdx[c];
      if (i < 0 || !sim.players[i]) continue;
      const p = sim.players[i];
      const card = $('ab' + c);
      const deckKey = (p.deck || []).join(',');
      const slots = card.querySelectorAll('.slot');
      if (hud.ab[i] !== deckKey) {
        hud.ab[i] = deckKey; hud.slot[i] = [];
        slots.forEach((el, k) => {
          const a = p.deck && p.deck[k], A_ = a && TP.ABILITIES[a];
          el.classList.toggle('hidden', !A_);
          if (!A_) return;
          el.querySelector('.s-icon').innerHTML = icons.markup(a);
          el.querySelector('.s-key').textContent = slotKey(i, k);
          el.title = A_.name;
        });
      }
      const armed = { roket: p.rocket > 0, miknatis: p.magnet > 0, dev: p.giant > 0, hayalet: p.ghost > 0, turbo: p.turbo > 0, eldiven: p.glove > 0 };
      slots.forEach((el, k) => {
        const a = p.deck && p.deck[k];
        if (!a) return;
        const cd = p.cd[k] || 0, mx = p.cdMax[k] || 1;
        const st = armed[a] ? 'armed' : cd > 0 ? 'cool' : 'ready';
        const sec = cd > 0 ? Math.ceil(cd / 60) : '';
        const key = st + sec;
        if (hud.slot[i][k] !== key) {
          hud.slot[i][k] = key;
          el.classList.remove('armed', 'cool', 'ready'); el.classList.add(st);
          el.querySelector('.s-cd').textContent = sec;
        }
        el.style.setProperty('--p', cd > 0 ? (1 - cd / mx) : 1);
      });
      const stv = Math.round(p.stamina * 100) + (p.exhausted ? 1000 : 0);
      if (hud.st[i] !== stv) {
        hud.st[i] = stv;
        const bar = card.querySelector('.ab-stam i');
        bar.style.width = (p.stamina * 100) + '%';
        bar.style.background = p.exhausted ? 'var(--red)' : p.stamina < 0.35 ? 'var(--yellow)' : 'var(--green)';
      }
    }
    if (sim.freeze > 0 && sim.phase === 'kickoff') {
      const el = $('centerText');
      if (!el.classList.contains('show') || el.textContent !== 'HAZIR') { el.textContent = 'HAZIR'; el.classList.add('show'); el.classList.remove('pop'); clearTimeout(centerText.tm); }
    }
    if (net && mode === 'guest') $('ping').textContent = `ping ${Math.round(net.rtt)} ms${net.via === 'relay' ? ' • sunucu' : net.via === 'lan' ? ' • yerel ağ' : ''}`;
    else if (net && mode === 'host') { const n = remotes.size; $('ping').textContent = n ? `oda sahibi • ${n} misafir` : 'oda sahibi'; }
  }

  // ---------- maç sonu ----------
  let endWinnerChar = null;
  // aynı iki oyuncu arasında seri skoru (sekme açık kaldıkça)
  function seriesKey() { return 'tp_series_' + (matchMode || mode) + '_' + matchChars.map(c => c.name).join('|'); }
  function bumpSeries(w) {
    let ser = [0, 0]; try { ser = JSON.parse(sessionStorage.getItem(seriesKey())) || [0, 0]; } catch (e) {}
    if (w >= 0) ser[w]++;
    try { sessionStorage.setItem(seriesKey(), JSON.stringify(ser)); } catch (e) {}
    return ser;
  }
  function showEnd() {
    if (endShown || !sim || sim.phase !== 'over') return;
    endShown = true;
    if (mode === 'career') { finishCareer(false); return; }
    const cs = matchChars, w = sim.winner;
    let title;
    const myT = me >= 0 && mode !== 'local' ? matchTeams[me] : -1;
    if (w < 0) title = 'BERABERE';
    else if (myT >= 0) title = w === myT ? 'KAZANDIN! 🏆' : 'KAYBETTİN';
    else title = `${teamName(w).toLocaleUpperCase('tr')} KAZANDI! 🏆`;
    icons.setText($('endTitle'), title);
    $('endScore').innerHTML = `<span style="color:${teamCol(0)}">${sim.score[0]}</span> - <span style="color:${teamCol(1)}">${sim.score[1]}</span>`;
    const st = sim.stats;
    const pt = st.poss[0] + st.poss[1] || 1;
    const rows = [
      ['Şut', st.kicks[0], st.kicks[1]],
      ['Sert şut', st.power[0], st.power[1]],
      ['Top hakimiyeti', Math.round(st.poss[0] / pt * 100) + '%', Math.round(st.poss[1] / pt * 100) + '%'],
      ['Yetenek', st.abil[0], st.abil[1]],
      ['En sert şut', (st.fast ? st.fast[0] : 0) + ' km/sa', (st.fast ? st.fast[1] : 0) + ' km/sa'],
      ['Sersemletme', st.dizzy ? st.dizzy[0] : 0, st.dizzy ? st.dizzy[1] : 0],
    ];
    $('endStats').innerHTML = `<tr><td style="color:${teamCol(0)}">${esc(teamName(0))}</td><td></td><td style="color:${teamCol(1)}">${esc(teamName(1))}</td></tr>` +
      rows.map(r => `<tr><td>${r[1]}</td><td>${r[0]}</td><td>${r[2]}</td></tr>`).join('');
    endWinnerChar = cs[Math.max(0, matchTeams.indexOf(w >= 0 ? w : 0))];
    const ser = bumpSeries(w);
    $('endNote').innerHTML = `<div class="series">SERİ <span style="color:${teamCol(0)}">${ser[0]}</span> – <span style="color:${teamCol(1)}">${ser[1]}</span></div>` + (mode === 'guest' ? '<br>Oda sahibi yeni maçı başlatınca devam edersin.' : '');
    $('lobbyBtn').classList.toggle('hidden', mode !== 'host');
    icons.setText($('rematchBtn'), mode === 'guest' ? '🔁 Rövanş iste' : '🔁 Rövanş');
    const ku = matchOpts && matchOpts.kupa;
    if (ku) {
      const won = w === 0, last = ku.r >= ku.n - 1;
      icons.setText($('endTitle'), won ? (last ? 'ŞAMPİYON! 🏆👑' : 'TURU GEÇTİNİZ!') : w < 0 ? 'BERABERE — ELENDİNİZ' : 'ELENDİNİZ');
      const steps = KUPA.map((k, i) => `<span class="kstep${i < ku.r || (i === ku.r && won) ? ' done' : i === ku.r ? ' cur' : ''}">${i === KUPA.length - 1 ? '👑' : i + 1}</span>`).join('');
      $('endNote').innerHTML = `<div class="kupa-road">${steps}</div>` + (mode === 'guest' ? '<br>Oda sahibi sonraki maçı başlatınca devam edersin.' : '');
      icons.paint($('endNote'));
      if (kupa && mode !== 'guest') {
        if (won && !last) { kupa.r = ku.r + 1; icons.setText($('rematchBtn'), '▶ ' + KUPA[kupa.r].name); }
        else { kupa.r = 0; icons.setText($('rematchBtn'), won ? '🏆 Yeni Kupa' : '🔁 Kupaya Baştan'); }
        if (lobby) pushLobby();
      }
    }
    $('endMenuBtn').textContent = mode === 'host' ? 'Odayı Kapat' : mode === 'guest' ? 'Odadan Çık' : 'Menü';
    show('endScreen');
  }

  function rematch() {
    A.uiOk();
    if (mode === 'bot' || isLocal()) beginOffline(mode);
    else if (mode === 'host') hostBeginDraft();
    else if (mode === 'guest' && net) { net.send({ t: 'rematch' }); toast('Rövanş isteği oda sahibine gönderildi'); }
  }

  function quitToMenu() {
    netPaused = false; hideNetBanner();
    if (net) { net.close(); net = null; }
    draft = null; lobby = null; guestLobby = null; playing = null; joining = false;
    startAttract();
    menuView('home');
    show('menu');
  }

  // ---------- duraklatma ----------
  function openPause() {
    if (mode === 'attract' || endShown) return;
    const online = mode === 'host' || mode === 'guest';
    if (!online) paused = true;
    $('pauseTitle').textContent = online ? 'Menü (maç devam ediyor)' : 'Duraklatıldı';
    $('restartBtn').classList.toggle('hidden', mode === 'guest' || mode === 'career');
    $('quitBtn').textContent = mode === 'career' ? (career && career.spec.drill ? 'Antrenmanı Bitir' : 'Maçı Bırak') : mode === 'host' ? 'Odayı Kapat' : online ? 'Odadan Çık' : 'Menüye Dön';
    show('pause');
  }
  function closePause() { paused = false; $('pause').classList.add('hidden'); }
  window.addEventListener('keydown', (e) => {
    A.init();
    if (e.code === 'Escape') {
      if (I.capturing && I.capturing()) return;
      if (visible('pause')) closePause();
      else if (goBack()) {}
      else if (mode !== 'attract' && !visible('endScreen') && !visible('draft')) openPause();
    }
  });
  window.addEventListener('pointerdown', () => A.init());
  $('resumeBtn').onclick = () => { A.ui(); closePause(); };
  $('restartBtn').onclick = () => { A.ui(); if (mode === 'host') hostBeginDraft(); else startMatch(mode, matchChars, matchOpts, sim.players.map(p => p.deck), matchEx); };
  $('quitBtn').onclick = () => { A.ui(); if (mode === 'career' && career) { closePause(); finishCareer(true); } else quitToMenu(); };
  $('rematchBtn').onclick = rematch;
  $('endMenuBtn').onclick = () => { A.ui(); quitToMenu(); };
  $('lobbyBtn').onclick = () => { A.ui(); hostBackToLobby(); };

  // ---------- menü ----------
  function refreshMenu() {
    $('menuCharName').textContent = chars[0].name;
    if ($('mCharNum')) { // E menüsü: karakter kartı
      const c = chars[0], pt = (TP.PATTERNS || []).find(p => p.id === c.pattern);
      $('mCharNum').textContent = c.number; $('mCharC1').style.background = c.c1; $('mCharC2').style.background = c.c2;
      $('mCharPat').textContent = pt ? pt.name : '';
    }
    if (typeof applyMenuArt === 'function') try { applyMenuArt(); } catch (e) {}
    if ($('mSlots')) { // kariyer yuvaları özeti (salt okunur)
      const sl = TP.Career && TP.Career.slots ? TP.Career.slots() : [];
      $('mSlots').innerHTML = sl.map(x => x.exists
        ? `<div class="qslot"><span class="qn">${x.n}</span><span class="tx"><b>${esc(x.sum.name)}</b><small>${esc(x.sum.club)} · ${x.sum.year} · ${esc(x.sum.pos || '')}</small></span><span class="qo">${x.sum.ovr}</span></div>`
        : `<div class="qslot empty"><span class="qn">${x.n}</span><span class="tx"><b>Boş yuva</b><small>Yeni kariyer başlat</small></span></div>`).join('');
    }
    if ($('mKeys')) { try { // tuş hatırlatması (kullanıcının kendi tuşları)
      $('mKeys').innerHTML = '<div class="mk-h">Tuşların</div>' + [['kick', 'Şut'], ['sp', 'Koşu'], ['pass', 'Pas'], ['ab1', 'Yetenek 1'], ['ab2', 'Yetenek 2'], ['ab3', 'Yetenek 3']].map(([a, n]) => { let k = ''; try { k = I.label('solo', a, 1); } catch (e) {} return k ? `<span><kbd>${esc(k)}</kbd>${n}</span>` : ''; }).join('') + '<span><kbd>Esc</kbd>Menü</span>';
    } catch (e) {} }
    for (const b of $('botLevel').children) b.classList.toggle('on', b.dataset.v === settings.bot);
    for (const b of $('botSize').children) b.classList.toggle('on', +b.dataset.n === (settings.botSize || 1));
    $('botSub').textContent = (settings.botSize || 1) > 1 ? `${settings.botSize}v${settings.botSize} · bot takım arkadaşlarınla` : 'Isın, şutunu çalış';
    $('setTime').value = String(settings.time);
    $('setGoals').value = String(settings.goals);
    $('setTheme').value = settings.theme;
    $('setExtra').value = settings.extra;
    $('setFouls').value = settings.fouls === 'off' ? 'off' : 'on';
    { const ex = $('setExtra').selectedOptions[0], th = $('setTheme').selectedOptions[0];
      $('setSummary').textContent = `${$('setTime').selectedOptions[0].textContent} · ${$('setGoals').value === '0' ? 'gol sınırı yok' : $('setGoals').value + ' gol'} · ${ex ? ex.textContent : ''} · ${th ? th.textContent : ''}`; }
    icons.setText($('muteBtn'), A.muted ? '🔇 Ses kapalı' : '🔊 Ses açık');
  }
  $('botSize').onclick = (e) => { const n = +e.target.dataset.n; if (!n) return; settings.botSize = n; save('tp_settings', settings); A.ui(); refreshMenu(); };
  $('botLevel').onclick = (e) => { const v = e.target.dataset.v; if (!v) return; settings.bot = v; save('tp_settings', settings); A.ui(); refreshMenu(); };
  $('setTime').onchange = (e) => { settings.time = +e.target.value; save("tp_settings", settings); refreshMenu(); };
  $('setGoals').onchange = (e) => { settings.goals = +e.target.value; save("tp_settings", settings); refreshMenu(); };
  $('setTheme').onchange = (e) => { settings.theme = e.target.value; save("tp_settings", settings); refreshMenu(); };
  $('setFouls').onchange = (e) => { settings.fouls = e.target.value; save('tp_settings', settings); refreshMenu(); };
  $('setExtra').onchange = (e) => { settings.extra = e.target.value; save("tp_settings", settings); refreshMenu(); };
  $('muteBtn').onclick = () => { A.init(); A.toggleMute(); refreshMenu(); };

  function beginOffline(m) {
    const opts = { time: settings.time, goals: settings.goals, theme: pickTheme(), map: pickMap(), chaos: pickChaos() };
    if (m === 'coop') {
      const cs = [chars[0], chars[1], botChar(0), botChar(1)], teams = [0, 0, 1, 1];
      kupaOpts(opts); if (opts.boss) bossify(cs, teams);
      openDraft([{ idx: 0, ch: cs[0], slot: 0 }, { idx: 1, ch: cs[1], slot: 1 }], (decks) =>
        startMatch('coop', cs, opts, [decks[0], decks[1], TP.randomDeck(), TP.randomDeck()],
          { teams, me: -1, botIdx: [2, 3], botLevel: kupa ? KUPA[kupa.r].bot : 'efsane' }));
    } else if (m === 'bot') {
      const n = settings.botSize || 1;
      const cs = [chars[0]], teams = [0], botIdx = [];
      for (let k = 1; k < n * 2; k++) { cs.push(botChar(k)); teams.push(k < n ? 0 : 1); botIdx.push(k); }
      openDraft([{ idx: 0, ch: chars[0], slot: 0 }], (decks) => startMatch('bot', cs, opts, cs.map((_, i) => i === 0 ? decks[0] : TP.randomDeck()), { teams, me: 0, botIdx }));
    } else {
      const cs = [chars[0], chars[1]];
      openDraft([{ idx: 0, ch: chars[0], slot: 0 }, { idx: 1, ch: chars[1], slot: 1 }], (decks) => startMatch('local', cs, opts, decks));
    }
  }

  function menuView(v) {
    $('menu').dataset.view = v;
    if (v === 'online') startMenuOnline(); else stopMenuOnline();
    const items = [...document.querySelectorAll('#mlist .mi')];
    const it = items.find(b => b.dataset.mv === v);
    if (it) focusItem(it, true);
    renderBack();
  }
  // E menüsü görselleri (js/art.js varsa): banner/kart arka planları seçili moda ve forma renklerine göre. Yoksa düz lacivert + şerit yedek kalır.
  const ART_BANNER = { career: 'banner-career', quick: 'banner-quick', friends: 'banner-friends', creator: 'banner-character', help: 'banner-help', keys: 'banner-help', taunts: 'banner-help' };
  const ART_CARD = { career: 'card-career', friends: 'card-friends' };
  function setArt(el, name) {
    if (!el) return;
    const c = chars[0], key = name + '|' + c.c1 + '|' + c.c2;
    if (!(window.TP && TP.Art && TP.Art.url)) { el.classList.remove('has-art'); delete el.dataset.artKey; return; }
    if (el.dataset.artKey === key) return;
    el.dataset.artKey = key;
    Promise.resolve(TP.Art.url(name, c.c1, c.c2)).then((u) => {
      if (el.dataset.artKey !== key) return;
      if (u) { el.style.setProperty('--art', `url("${u}")`); el.classList.add('has-art'); } else el.classList.remove('has-art');
    }).catch(() => { if (el.dataset.artKey === key) el.classList.remove('has-art'); });
  }
  function applyMenuArt() {
    const m = $('menu'); if (!m) return;
    const sel = m.dataset.sel || 'career';
    setArt(m.querySelector('.mbanner'), ART_BANNER[sel] || 'banner-quick');
    setArt(m.querySelector('.mqs'), ART_CARD[sel] || 'card-quick');
    setArt(m.querySelector('.mshow'), 'card-character');
    setArt(m.querySelector('.mtips-card'), 'card-training');
  }
  // menü listesi: üzerine gelince / oklarla seçilince ortada açıklama
  function focusItem(b, keepView) {
    document.querySelectorAll('#mlist .mi').forEach(x => x.classList.toggle('on', x === b));
    $('mTitle').textContent = b.dataset.t || b.textContent; $('mDesc').textContent = b.dataset.d || '';
    if ($('mGoT')) $('mGoT').textContent = b.dataset.b || 'Aç';
    $('menu').dataset.sel = b.dataset.go || b.dataset.mv || '';
    applyMenuArt();
    if (!keepView && $('menu').dataset.view !== 'home' && !b.dataset.mv) { $('menu').dataset.view = 'home'; renderBack(); }
  }
  document.querySelectorAll('#mlist .mi').forEach(b => {
    b.addEventListener('mouseenter', () => { if ($('menu').dataset.view === 'home') focusItem(b); });
    b.addEventListener('focus', () => { if ($('menu').dataset.view === 'home') focusItem(b); });
  });
  focusItem(document.querySelector('#mlist .mi'));
  // banner'daki birincil düğme: seçili menü öğesini açar
  if ($('mGo')) $('mGo').onclick = () => { const b = document.querySelector('#mlist .mi.on'); if (b) b.click(); };
  // ---- GERİ: her ekranda sol üstte görünür düğme + Esc ----
  const backFab = document.createElement('button');
  backFab.className = 'back-fab hidden'; backFab.innerHTML = '← Geri<small>Esc</small>';
  document.body.appendChild(backFab);
  function backTarget() {
    if (mode !== 'attract' && !visible('endScreen')) return null; // maç sırasında Esc = duraklat
    if (visible('menu')) return $('menu').dataset.view !== 'home' ? 'menuHome' : null;
    for (const s of ['creator', 'online', 'lobbyScreen', 'help', 'keys', 'taunts', 'draft', 'endScreen', 'careerScreen']) if (visible(s)) return s;
    return null;
  }
  function goBack() {
    const t = backTarget(); if (!t) return false;
    A.ui();
    if (t === 'menuHome') menuView('home');
    else if (t === 'creator') $('creatorDone').click();
    else if (t === 'online') $('onlineBack').click();
    else if (t === 'lobbyScreen') $('lbLeave').click();
    else if (t === 'endScreen') $('endMenuBtn').click();
    else if (t === 'draft') { if (draft && draft.online) { if ($('draftReady') && !$('draftReady').classList.contains('hidden')) draftUnready(); else draftLeave(); return true; } clearInterval(draft && draft.timer); draft = null; kupa = null; quitToMenu(); }
    else if (t === 'careerScreen') { if (TP.CareerUI && TP.CareerUI.back) { if (!TP.CareerUI.back()) quitToMenu(); } else quitToMenu(); }
    else { I.cancelCapture(); show('menu'); }
    renderBack(); return true;
  }
  function renderBack() {
    const t = backTarget();
    // kendi geri düğmesi olan ekranlarda (lobi, kariyer, maç sonu) gösterme
    backFab.classList.toggle('hidden', !!(!t || t === 'menuHome' || t === 'lobbyScreen' || t === 'endScreen' || t === 'careerScreen' || false));
  }
  backFab.onclick = goBack;
  setInterval(renderBack, 250);
  window.addEventListener('keydown', (e) => {
    if (!visible('menu') || mode !== 'attract') return;
    const items = [...document.querySelectorAll('#mlist .mi')];
    if ($('menu').dataset.view !== 'home') return;
    let i = items.findIndex(b => b.classList.contains('on'));
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); i = (i + (e.code === 'ArrowDown' ? 1 : items.length - 1)) % items.length; focusItem(items[i]); A.ui(); }
    else if (e.code === 'Enter' && i >= 0 && document.activeElement && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); items[i].click(); }
  });
  document.addEventListener('click', (e) => {
    const mv = e.target.closest('[data-mv]');
    if (mv) { A.init(); A.ui(); menuView(mv.dataset.mv); return; }
    const go = e.target.closest('[data-go]');
    if (!go) return;
    A.init(); A.ui();
    const g = go.dataset.go;
    if (g === 'bot') { mode = 'attract'; beginOffline('bot'); }
    else if (g === 'local') { mode = 'attract'; beginOffline('local'); }
    else if (g === 'coop') { kupa = null; mode = 'attract'; beginOffline('coop'); }
    else if (g === 'kupa') { kupa = { r: 0 }; mode = 'attract'; beginOffline('coop'); }
    else if (g === 'online') openOnline();
    else if (g === 'creator') openCreator(0);
    else if (g === 'help') { fillHelp(); show('help'); }
    else if (g === 'keys') { buildKeys(); show('keys'); }
    else if (g === 'taunts') { buildTauntEdit(); show('taunts'); }
    else if (g === 'career') { if (TP.CareerUI) TP.CareerUI.open(); else toast('Kariyer modu yüklenemedi.'); }
    else if (g === 'menu') { I.cancelCapture(); if (charEdit) { $('creatorDone').click(); return; } show('menu'); }
  });

  // ---------- NASIL OYNANIR: sekmeli rehber ----------
  const kc = (s, a, n) => `<kbd>${esc(I.label(s, a, n || 1))}</kbd>`;
  const HELP = {
    temel: [
      { ic: '🏃', t: 'Hareket & Koşu', d: 'Yön tuşlarıyla hareket edersin. Koşu tuşunu basılı tutunca sprint atarsın; alttaki dayanıklılık barı azalır. Bar biterse bir süre koşamazsın — en az %30 dolana kadar beklemen gerekir.', k: ['up', 'left', 'down', 'right', 'sp'] },
      { ic: '🦶', t: 'Şut & Şarj', d: 'Şut tuşuna basılı tut, topa değince BIRAK: bıraktığın an vurursun. Ne kadar uzun tutarsan halka o kadar dolar ve şut o kadar sert gider. Basılı tutarken biraz yavaşlarsın.', k: ['kick'] },
      { ic: '💎', t: 'Mükemmel Şut', d: 'Halka tamamen dolup maviye döndüğü an bırakırsan şut %20 daha sert gider ve ekranda MÜKEMMEL yazar. Zamanlama her şey.', k: ['kick'] },
      { ic: '🎯', t: 'Nişan Alma', d: 'Şut anında hangi yöne basıyorsan top o yöne kayar. Kaleye koşarken köşeye basarak bırak.', k: ['up', 'down', 'kick'] },
      { ic: '👊', t: 'Rakibe Vurma & Sersemletme', d: 'Top uzaktayken rakibin dibinde şutu bırakırsan ona vurursun. 2.5 saniye içinde ard arda 3 isabet ettirirsen rakip sersemler ve bir süre oynayamaz. Roket şut rakibi uçurur!', k: ['kick'] },
      { ic: '🔁', t: 'Pas', d: 'Topa yaklaş, takım arkadaşına doğru yön ver ve Pas tuşuna dokun. Top mesafeye uygun hızda, arkadaşın koşuyorsa biraz önüne gider. Arkadaşın topu aldığında pas tamamlanır.', k: ['pass'] },
      { ic: '🙋', t: 'Pas İste', d: 'Takım maçlarında Pas iste tuşuna bas: topu süren bot takım arkadaşın sana destekli pas atar — top koşu yoluna, mesafeye uygun güçte gelir. Boşa çık, iste, bitir!', k: ['call'] },
      { ic: '🦵', t: 'Kayarak Müdahale', d: 'Koşu tuşu basılıyken, top senden biraz uzaktayken şut tuşuna bas: topa doğru kayarsın. Önce TOPA değersen temiz müdahaledir ve top kayma yönüne seker. Rakibe önce değersen faul olabilir. Kaydıktan sonra kalkman biraz zaman alır.', k: ['sp', 'kick'] },
      { ic: '🟨', t: 'Faul & Kartlar', d: 'Her temas faul değildir: itişmek ve rakibe vurmak serbest. Sadece kayarak müdahale faul olur — topa değmeden arkadan kayarsan ya da topu süren oyuncuyu sertçe biçersen. Arkadan sert müdahale SARI kart görür. Faulleri menüdeki Maç ayarlarından kapatabilirsin.' },
      { ic: '🎯', t: 'Frikik, Baraj & Falso', d: 'Faulden sonra top faul yerine konur, rakipler uzaklaşır; kaleye yakınsa 1-2 savunmacı baraj kurar. Vururken sağa ya da sola basılı tutarsan topa FALSO verirsin: top havada kıvrılarak barajın yanından dolanır. Kendi ceza sahanda faul yaparsan PENALTI.', k: ['left', 'right', 'kick'] },
      { ic: '🔁', t: 'Tiki-Taka', d: 'Takım maçlarında arkadaşınla üst üste 2 pas yaparsan TİKİ-TAKA olur: takımının sonraki şutu alev alıp çok sert gider. Rakip topa vurursa kombo bozulur.' },
      { ic: '⚡', t: 'Enerji Küresi', d: 'Sahaya ara ara ⚡ küre düşer. Kapan oyuncunun bekleme süresi en uzun kalan yeteneği anında hazır olur ve koşu barı dolar.' },
      { ic: '😂', t: 'Tepkiler & Laf Sokma', d: '5-6-7-8 tuşlarıyla tepki gönderirsin (2. oyuncu: 9, 0, -, =). Golden sonraki birkaç saniyede menüdeki “Laflar” ile yazdığın lafları rakibine atabilirsin.' },
    ],
    kontrol: [
      { ic: '🎮', t: 'Tek Oyuncu / Online', s: 'solo' },
      { ic: '⌨️', t: 'Aynı Klavye · 1. Oyuncu', s: 'p1' },
      { ic: '⌨️', t: 'Aynı Klavye · 2. Oyuncu', s: 'p2' },
      { ic: '🕹️', t: 'Gamepad', pad: true },
    ],
    mod: [
      { ic: '⭐', t: 'Kariyer', d: '16 yaşında seçmelere çıkarsın: şut testi ve deneme maçı. Amatör kulüpte başlayıp antrenman, maç notu ve gelişim puanlarıyla büyürsün. Transfer teklifleri, sözleşmeler, kupalar, ödüller ve milli takım seni bekler. Maçlar ligine göre 3v3’ten 5v5’e büyür.' },
      { ic: '⚡', t: 'Hızlı Maç', d: 'Botlara karşı 1v1, 2v2 ya da 3v3. Bot seviyesini Kolay’dan Çok Zor’a kadar seçersin; takım maçlarında bot arkadaşların olur.' },
      { ic: '🌐', t: 'Online & Yerel Ağ', d: 'Oda kur, linki gönder. 1v1’den 3v3’e kadar; boş yerleri bot doldurur. Takım düzeninden “Hepimiz aynı takım” seçersen arkadaşlarınla botlara karşı oynarsın.' },
      { ic: '🏆', t: 'Co-op Kupa', d: 'Arkadaşınla aynı takımda 4 tur: bot takımlar giderek zorlaşır, finalde dev BOSS bekler. Kaybedersen kupaya baştan başlarsın.' },
      { ic: '🕹️', t: 'Langırt', d: 'Sahanın ortasındaki tamponlar topu ve oyuncuları sektirip fırlatır.' },
      { ic: '🌪️', t: 'Kaos', d: 'Ara ara buzlu zemin, dev top, meteor yağmuru ya da herkese turbo gelir. Ne olacağı belli olmaz.' },
      { ic: '⏱️', t: 'Uzatma & Penaltılar', d: 'Eleme maçları berabere biterse 30 saniyelik uzatma oynanır; ilk gol kazanır. Uzatmada da gol olmazsa penaltılara gidilir: 5’er atış, sonra tek tek. Şutçuysan topa koş ve köşeye bırak; kaleciysen vuruş anında doğru tarafa atla.' },
    ],
  };
  let helpTab = 'temel';
  function fillHelp() { helpTabShow(helpTab); }
  function helpTabShow(tab) {
    helpTab = tab;
    for (const b of $('helpTabs').children) b.classList.toggle('on', b.dataset.h === tab);
    let rows;
    if (tab === 'yetenek') rows = TP.ABILITY_KEYS.map(a => { const A_ = TP.ABILITIES[a], c = CARD_COLORS[a] || ['#2b3748', '#18202b']; return `<button class="acard arow" data-k="${a}" style="--ca:${c[0]};--cb:${c[1]}"><span class="ai">${icons.markup(a)}</span><span class="an">${A_.name}</span><span class="acd">${A_.cd} sn</span></button>`; });
    else rows = HELP[tab].map((h, i) => `<button class="acard arow" data-k="${i}"><span class="ai plain">${h.ic}</span><span class="an">${h.t}</span></button>`);
    $('helpList').innerHTML = rows.join('');
    icons.paint($('helpList'));
    helpShow(tab === 'yetenek' ? TP.ABILITY_KEYS[0] : '0');
  }
  function helpShow(k) {
    const box = $('hpVideoBox');
    $('helpList').querySelectorAll('.arow').forEach(el => el.classList.toggle('cur', el.dataset.k === String(k)));
    if (helpTab === 'yetenek') {
      const A_ = TP.ABILITIES[k]; if (!A_) return;
      box.classList.remove('hidden');
      if (demo?.a !== k || demo.R.cv !== $('hpVideo') || !demo.raf) demoStart(k, 'hpVideo');
      const c = CARD_COLORS[k] || ['#2b3748', '#18202b'];
      $('helpDetail').innerHTML = `<div class="dd-head"><div class="dd-art" style="--ca:${c[0]};--cb:${c[1]}">${icons.markup(k)}</div><div><div class="dd-cat">${CAT_NAME[CARD_CAT[k]] || ''}</div><div class="dd-name">${A_.name}</div></div></div>
        <div class="dd-facts"><div><small>Bekleme</small><b>${A_.cd} sn</b></div><div><small>Kullanım</small><b>${kc('solo', 'ab1')} ${kc('solo', 'ab2')} ${kc('solo', 'ab3')}</b></div></div>
        <p class="dd-desc">${A_.desc}</p>`;
    } else {
      box.classList.add('hidden');
      const h = HELP[helpTab][+k]; if (!h) return;
      let body = h.d ? `<p class="dd-desc">${h.d}</p>` : '';
      if (h.k) body += `<div class="hp-keys">${h.k.map(a => `<div><small>${(I.ACTIONS.find(x => x.id === a) || {}).name || a}</small>${kc('solo', a, 2)}</div>`).join('')}</div>`;
      if (h.s) body += `<div class="hp-keys big">${I.ACTIONS.map(a => `<div><small>${a.name}</small>${kc(h.s, a.id, 3)}</div>`).join('')}</div><p class="dd-desc muted">Tuşları menüdeki “Tuşlar” bölümünden değiştirebilirsin.</p>`;
      if (h.pad) body += `<div class="hp-keys big">${[['Hareket', 'Sol çubuk'], ['Şut', 'A / RT'], ['Koş', 'RB / LT'], ['Yetenek 1', 'B'], ['Yetenek 2', 'X'], ['Yetenek 3', 'Y']].map(([n, v]) => `<div><small>${n}</small><kbd>${v}</kbd></div>`).join('')}</div>`;
      $('helpDetail').innerHTML = `<div class="hp-ic">${h.ic}</div><div class="dd-cat">${$('helpTabs').querySelector('.on').textContent}</div><div class="dd-name">${h.t}</div>${body}`;
      icons.paint($('helpDetail'));
    }
    $('helpDetail').dataset.k = k;
  }
  $('helpTabs').onclick = (e) => { const t = e.target.dataset.h; if (t) { A.ui(); helpTabShow(t); } };
  $('helpList').addEventListener('mouseover', (e) => { const c = e.target.closest('.arow'); if (c) helpShow(c.dataset.k); });
  $('helpList').addEventListener('click', (e) => { const c = e.target.closest('.arow'); if (c) { A.ui(); helpShow(c.dataset.k); } });

  // ---------- tuş ayarları ----------
  let keyScheme = 'solo';
  function buildKeys() {
    for (const b of $('keyTabs').children) b.classList.toggle('on', b.dataset.s === keyScheme);
    $('keyList').innerHTML = I.ACTIONS.map(a => `<div class="krow"><span>${a.name}</span><button class="kbtn" data-a="${a.id}">${esc(I.label(keyScheme, a.id, 3))}</button></div>`).join('');
  }
  $('keyTabs').onclick = (e) => { const s = e.target.dataset.s; if (!s) return; I.cancelCapture(); keyScheme = s; A.ui(); buildKeys(); };
  $('keyList').onclick = (e) => {
    const b = e.target.closest('.kbtn'); if (!b) return;
    buildKeys();
    const btn = $('keyList').querySelector(`[data-a="${b.dataset.a}"]`);
    btn.classList.add('wait'); btn.textContent = 'Bir tuşa bas…';
    I.capture((code) => { if (code !== 'Escape') { I.setBind(keyScheme, b.dataset.a, code); A.uiOk(); } buildKeys(); });
  };
  $('keyReset').onclick = () => { I.resetBinds(keyScheme); A.ui(); buildKeys(); };

  // ---------- karakter çizimi (önizlemeler) ----------
  function fitCanvas(cv) {
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * (cv.currentCSSZoom || 1));
    const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (w > 0 && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; }
  }
  const blinkState = new Map();
  function drawChar(cv, ch, opt) {
    opt = opt || {};
    fitCanvas(cv);
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const r = cv.width * (opt.scale || 0.3);
    const t = performance.now() / 16.67;
    let look = opt.look;
    if (look == null) {
      const rect = cv.getBoundingClientRect();
      look = Math.atan2(mouse.y - (rect.top + rect.height / 2), mouse.x - (rect.left + rect.width / 2));
    }
    let bs = blinkState.get(cv); if (!bs) { bs = { t: 60 + Math.random() * 200 }; blinkState.set(cv, bs); }
    bs.t -= 1; if (bs.t < -7) bs.t = 120 + Math.random() * 220;
    const bob = opt.still ? 0 : Math.abs(Math.sin(t * 0.06)) * r * 0.06;
    ctx.translate(cv.width / 2, cv.height / 2 + r * 0.12);
    if (!opt.noShadow) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(r * 0.1, r * 0.95, r * 0.9 * (1 - bob / r), r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.translate(0, -bob);
    TP.drawPlayerBody(ctx, { r }, ch, { look, blink: !opt.still && bs.t < 0, kickReady: !!opt.ring, t, mood: opt.mood, feet: opt.noFeet ? false : null });
  }

  // ---------- karakter oluşturucu ----------
  let editIdx = 0;
  function openCreator(i) { editIdx = i; show('creator'); buildCreator(); }
  function chipsHTML(list, cur, attr) { return list.map(p => `<button class="chip ${cur === p.id ? 'on' : ''}" data-${attr}="${p.id}"><canvas width="92" height="92"></canvas>${p.name}</button>`).join(''); }
  function buildCreator() {
    const ch = chars[editIdx];
    for (const b of $('creatorTabs').children) b.classList.toggle('on', +b.dataset.i === editIdx);
    $('cName').value = ch.name; $('cNum').value = ch.number;
    buildSwatches('sw1', 'c1', TP.SWATCHES); buildSwatches('sw2', 'c2', TP.SWATCHES); buildSwatches('swH', 'hairColor', TP.HAIR_COLORS); buildSwatches('swS', 'skin', TP.SKINS);
    $('patterns').innerHTML = chipsHTML(TP.PATTERNS, ch.pattern, 'p');
    $('eyes').innerHTML = chipsHTML(TP.EYES, ch.eyes, 'e');
    $('hairs').innerHTML = chipsHTML(TP.HAIRS, ch.hair, 'h');
    $('accs').innerHTML = chipsHTML(TP.ACCS, ch.acc, 'c');
    drawChips(); crCard();
  }
  function crCard() {
    const ch = chars[editIdx], nm = (L, id) => (L.find(x => x.id === id) || {}).name || '—';
    $('crNum').textContent = ch.number; $('crBigName').textContent = ch.name;
    $('crFacts').innerHTML = [['Desen', nm(TP.PATTERNS, ch.pattern)], ['Yüz', nm(TP.EYES, ch.eyes)], ['Saç', nm(TP.HAIRS, ch.hair)], ['Aksesuar', nm(TP.ACCS, ch.acc)]]
      .map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('');
  }
  $('crNav').onclick = (e) => { const c = e.target.dataset.cat; if (!c) return; A.ui(); for (const b of $('crNav').children) b.classList.toggle('on', b === e.target); document.querySelector('.cr-list').dataset.cat = c; };
  function drawChips() {
    const ch = chars[editIdx];
    const o = { look: 0.6, still: true, noShadow: true, scale: 0.34, noFeet: true };
    $('patterns').querySelectorAll('.chip').forEach(el => drawChar(el.querySelector('canvas'), Object.assign({}, ch, { pattern: el.dataset.p }), o));
    $('eyes').querySelectorAll('.chip').forEach(el => drawChar(el.querySelector('canvas'), Object.assign({}, ch, { eyes: el.dataset.e }), o));
    $('hairs').querySelectorAll('.chip').forEach(el => drawChar(el.querySelector('canvas'), Object.assign({}, ch, { hair: el.dataset.h }), o));
    $('accs').querySelectorAll('.chip').forEach(el => drawChar(el.querySelector('canvas'), Object.assign({}, ch, { acc: el.dataset.c }), o));
  }
  function buildSwatches(id, key, list) {
    const ch = chars[editIdx];
    const el = $(id);
    el.innerHTML = list.map(c => `<button class="swatch ${ch[key] === c ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('') +
      `<label class="swatch custom ${list.includes(ch[key]) ? '' : 'on'}" title="Özel renk"><input type="color" value="${ch[key]}"></label>`;
    el.onclick = (e) => { const c = e.target.dataset && e.target.dataset.c; if (!c) return; ch[key] = c; A.ui(); buildSwatches(id, key, list); drawChips(); };
    el.querySelector('input').oninput = (e) => { ch[key] = e.target.value; drawChips(); el.querySelectorAll('.swatch').forEach(s => s.classList.remove('on')); el.querySelector('.custom').classList.add('on'); };
  }
  $('creatorTabs').onclick = (e) => { const i = e.target.dataset.i; if (i == null) return; A.ui(); editIdx = +i; buildCreator(); };
  $('cName').oninput = (e) => { chars[editIdx].name = e.target.value.slice(0, 14) || 'Oyuncu'; crCard(); };
  $('cNum').oninput = (e) => { chars[editIdx].number = Math.max(0, Math.min(99, parseInt(e.target.value, 10) || 0)); drawChips(); crCard(); };
  const chipHandler = (id, key, attr) => { $(id).onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; chars[editIdx][key] = b.dataset[attr]; A.ui(); buildCreator(); }; };
  chipHandler('patterns', 'pattern', 'p'); chipHandler('eyes', 'eyes', 'e'); chipHandler('hairs', 'hair', 'h'); chipHandler('accs', 'acc', 'c');
  $('randomBtn').onclick = () => { const r = TP.randomChar(chars[editIdx].name); r.number = chars[editIdx].number; chars[editIdx] = r; A.uiOk(); buildCreator(); };
  $('creatorDone').onclick = () => {
    if (charEdit) {
      const done = charEdit, ch = TP.sanitizeChar(chars[2], 0); charEdit = null;
      chars.length = 2; $('creatorTabs').classList.remove('hidden'); A.uiOk();
      show('careerScreen'); done(ch); return;
    }
    chars = chars.map((c, i) => TP.sanitizeChar(c, i));
    save('tp_chars', chars); A.uiOk();
    if (net && lobby) { const h = lobby.members.find(m => m.id === 'host'); if (h) h.ch = chars[0]; show('lobbyScreen'); pushLobby(); }
    else if (net && net.role === 'guest') { net.send({ t: 'hello', ch: chars[0] }); show('lobbyScreen'); }
    else show('menu');
  };

  // ---------- KART SEÇİMİ ----------
  const CARD_COLORS = { roket: ['#ff7b00', '#7a1e00'], atilma: ['#9aa5b1', '#2b3748'], sok: ['#f8f9fa', '#5c677d'], miknatis: ['#3a86ff', '#0b3d91'],
    dev: ['#8ac926', '#2d5016'], buz: ['#a2d2ff', '#1d4e89'], isinlan: ['#e0c3ff', '#5a189a'], kalkan: ['#ffd23f', '#7a5c00'], eldiven: ['#ffe08a', '#8a5a00'],
    hayalet: ['#dfe7fd', '#4a4e69'], turbo: ['#ffd23f', '#b5179e'], ters: ['#ff5d8f', '#590d22'], bomba: ['#555', '#111'],
    mayin: ['#e85d04', '#370617'], cagir: ['#c77dff', '#240046'],
    karadelik: ['#5a189a', '#05010a'], yerdegis: ['#06d6a0', '#073b4c'], zaman: ['#e9ecef', '#495057'], kanca: ['#c0c0c0', '#3d405b'],
    sahte: ['#ffafcc', '#6a0572'], devtop: ['#ff5d8f', '#9d0208'], portal: ['#4cc9f0', '#3a0ca3'], yag: ['#6c757d', '#1b1b1b'], hava: ['#ff9f1c', '#6a040f'], cal: ['#ffd23f', '#2b2d42'] };
  let draft = null;
  const draftPick = $('ddPick');
  // players: [{idx, ch, slot}], online: true ise süre sınırı ve bekleme
  function openDraft(players, onDone, online) {
    draft = { players, k: 0, decks: [null, null], onDone, online, sel: [] };
    draftFor(0);
  }
  // ---- online: HAZIR bekleme ekranı (FC tarzı) ----
  let readyList = null;
  function showReady(deck) {
    const r = $('draftReady'); if (!r) return;
    $('drMeName').textContent = chars[0].name;
    $('drCards').innerHTML = (deck || []).map(a => TP.ABILITIES[a] ? `<span class="dq-card">${icons.markup(a)}<b>${esc(TP.ABILITIES[a].name)}</b></span>` : '').join('');
    $('drLeave').textContent = mode === 'guest' || (net && net.role !== 'host' && !lobby) ? 'Odadan çık' : 'Lobiye dön';
    r.classList.remove('hidden'); $('draft').classList.add('is-ready');
    renderReadyList();
  }
  function hideReady() { const r = $('draftReady'); if (r) r.classList.add('hidden'); $('draft').classList.remove('is-ready'); }
  function renderReadyList() {
    const el = $('drList'); if (!el) return;
    const list = readyList || [];
    const others = list.filter(x => !x.me);
    el.innerHTML = others.length ? others.map(x => `<div class="dq-row ${x.ready ? 'ok' : ''}"><i class="dq-dot" style="background:${esc(x.c1 || '#888')}"></i><b>${esc(x.name)}</b><span>${x.ready ? 'HAZIR' : 'Kart seçiyor…'}</span></div>`).join('')
      : '<div class="dq-row"><b>Rakipler</b><span>Bekleniyor…</span></div>';
    const waiting = others.filter(x => !x.ready).length;
    $('drTitle').textContent = waiting ? `${waiting} oyuncu bekleniyor` : 'Herkes hazır · maç başlıyor';
  }
  // oda sahibi: kim hazır? → herkese yayınla
  function hostDraftStatus() {
    if (!playing || !lobby) return;
    const L = playing.lineup;
    const list = L.ids.map((id, i) => L.botIdx.includes(i) ? null : { id, name: L.cs[i].name, c1: L.cs[i].c1, ready: !!onlineDecks[i] }).filter(Boolean);
    readyList = list.map(x => Object.assign({}, x, { me: x.id === 'host' }));
    renderReadyList();
    for (const m of lobby.members) if (m.kind === 'guest') net.send(m.id, { t: 'dstat', gen: lobby.gen, list: list.map(x => Object.assign({}, x, { me: x.id === m.id })) });
  }
  // HAZIR'dan geri: kart seçimine dön (maç başlamadıysa)
  function draftUnready() {
    if (!draft || !draft.online) return;
    if (mode === 'guest' || (net && !lobby)) { net && net.send({ t: 'unready' }); }
    else if (playing && !playing.msg) { onlineDecks[idxOf.get('host')] = null; hostDraftStatus(); }
    else return;
    hideReady(); $('draftOk').disabled = false;
    draftFor(0);
  }
  // seçimden/beklemeden çık: oda sahibi herkesi lobiye döndürür, misafir odadan ayrılır
  function draftLeave() {
    hideReady();
    if (lobby && net && playing && !playing.msg) { clearTimeout(hostBeginDraft.t); clearInterval(draft && draft.timer); hostBackToLobby(); return; }
    clearInterval(draft && draft.timer);
    toast('Odadan ayrıldın.', 2200); quitToMenu();
  }
  $('drChange').onclick = () => { A.ui(); draftUnready(); };
  $('drLeave').onclick = () => { A.ui(); draftLeave(); };
  function draftFor(k) {
    hideReady();
    const pl = draft.players[k];
    draft.k = k;
    const prev = load('tp_deck' + pl.slot, []);
    draft.sel = Array.isArray(prev) ? prev.filter(a => TP.ABILITIES[a]).slice(0, TP.DECK_SIZE) : [];
    draft.ch = pl.ch;
    $('draftWho').textContent = draft.players.length > 1 ? `${pl.ch.name} seçiyor (${k + 1}/${draft.players.length})` : pl.ch.name;
    $('draftCards').innerHTML = TP.ABILITY_KEYS.map((a) => {
      const A_ = TP.ABILITIES[a], c = CARD_COLORS[a] || ['#2b3748', '#18202b'];
      return `<button class="acard arow" data-a="${a}" data-c="${CARD_CAT[a] || 'foe'}" style="--ca:${c[0]};--cb:${c[1]}"><span class="ai">${icons.markup(a)}</span><span class="an">${A_.name}</span><span class="acd">${A_.cd} sn</span><span class="badge"></span></button>`;
    }).join('');
    draftTab('all');
    $('draftWait').classList.add('hidden');
    $('draftCards').classList.remove('hidden'); $('draftRandom').disabled = false; draftPick.disabled = false;
    show('draft');
    delete $('draftDetail').dataset.a;
    refreshDraft(draft.sel[0] || TP.ABILITY_KEYS[0]);
    clearInterval(draft.timer);
    $('draftTimer').classList.toggle('hidden', !draft.online);
    if (draft.online) {
      let left = 30; $('draftTimer').textContent = left;
      draft.timer = setInterval(() => {
        left--; $('draftTimer').textContent = left;
        if (left <= 5 && left > 0) A.tick();
        if (left <= 0) { clearInterval(draft.timer); fillRandom(); confirmDraft(); }
      }, 1000);
    }
  }
  const CARD_CAT = { roket: 'atk', atilma: 'atk', miknatis: 'atk', isinlan: 'atk', turbo: 'atk', cagir: 'atk', devtop: 'atk', portal: 'atk', sahte: 'atk',
    kalkan: 'def', eldiven: 'def', dev: 'def', mayin: 'def', yag: 'def', hayalet: 'def',
    buz: 'foe', sok: 'foe', ters: 'foe', bomba: 'foe', karadelik: 'foe', yerdegis: 'foe', zaman: 'foe', hava: 'foe', cal: 'foe', kanca: 'foe' };
  const CAT_NAME = { atk: 'Hücum', def: 'Savunma', foe: 'Rakibe Etki' };
  function draftTab(c) {
    for (const b of $('draftTabs').children) b.classList.toggle('on', b.dataset.c === c);
    $('draftCards').querySelectorAll('.arow').forEach(el => el.classList.toggle('hidden', c !== 'all' && el.dataset.c !== c));
  }
  $('draftTabs').onclick = (e) => {
    const c = e.target.dataset.c;
    if (!c || draftPick.disabled) return;
    A.ui(); draftTab(c);
    if (!$('draftCards').querySelector('.cur:not(.hidden)')) {
      const first = $('draftCards').querySelector('.arow:not(.hidden)');
      if (first) draftShow(first.dataset.a);
    }
  };
  function draftShow(a) {
    const A_ = TP.ABILITIES[a]; if (!A_ || !draft) return;
    const c = CARD_COLORS[a] || ['#2b3748', '#18202b'], i = draft.sel.indexOf(a);
    const changed = $('draftDetail').dataset.a !== a;
    $('draftDetail').innerHTML = `<div class="dd-head"><div class="dd-art" style="--ca:${c[0]};--cb:${c[1]}">${icons.markup(a)}</div><div>
      <div class="dd-cat">${CAT_NAME[CARD_CAT[a]] || ''}</div><h3 class="dd-name">${A_.name}</h3>
      <div class="dd-meta">Bekleme ${A_.cd} sn${i >= 0 ? ` · Tuş ${i + 1}` : ''}</div></div></div>`;
    $('draftDetail').dataset.a = a;
    $('draftDescription').textContent = A_.desc;
    draftPick.classList.toggle('primary', i < 0);
    draftPick.classList.toggle('ghost', i >= 0);
    draftPick.textContent = i >= 0 ? 'Desteden çıkar' : draft.sel.length >= TP.DECK_SIZE ? 'Son kartla değiştir' : 'Desteye ekle';
    $('draftCards').querySelectorAll('.arow').forEach(el => el.classList.toggle('cur', el.dataset.a === a));
    if (changed || demo?.R.cv !== $('ddVideo') || !demo.raf) demoStart(a);
  }
  function inspectDraftCard(e) {
    const c = e.target.closest('.arow');
    if (c && c.dataset.a !== $('draftDetail').dataset.a) draftShow(c.dataset.a);
  }
  $('draftCards').addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse') inspectDraftCard(e);
  });
  $('draftCards').addEventListener('focusin', inspectDraftCard);
  window.addEventListener('resize', () => {
    if (demo) demo.needsResize = true;
  });
  // ---- kart demosu ----
  let demo = null;
  function demoBuild() {
    const d = demo;
    const player = TP.sanitizeChar(d.me || draft?.ch || chars[0], 0);
    const opponent = { ...TP.defaultChar(1), name: 'Rakip' };
    const cs = teamKits([player, opponent], [0, 1]);
    d.scene = TP.createAbilityDemo(d.a, cs);
    d.R.setTeams(cs, [0, 1]); d.R.reset(); d.R.setViewer(0);
    d.R.ballTrail.length = 0;
    d.R.craters = [];
    d.R.hookLine = d.R.swapLine = null;
    d.R.netWobble.forEach(wobble => wobble.fill(0));
    demoCamera(1);
  }
  function demoCamera(blend) {
    const { ball, players: [player, opponent] } = demo.scene.sim;
    const cam = demo.R.cam;
    const tx = (Math.min(ball.x, player.x, opponent.x) + Math.max(ball.x, player.x, opponent.x)) / 2;
    const ty = (Math.min(ball.y, player.y, opponent.y) + Math.max(ball.y, player.y, opponent.y)) / 2;
    const vx = C.OW + 40 - (C.OW + 30) / cam.z;
    const vy = C.OH + 40 - (C.OH + 62) / cam.z;
    cam.x += (Math.max(-vx, Math.min(vx, tx)) - cam.x) * blend;
    cam.y += (Math.max(-vy, Math.min(vy, ty)) - cam.y) * blend;
  }
  // opts (kariyer gibi dış ekranlar): me = oynayan karakter, show = her karede "hâlâ görünür mü"
  function demoStart(a, cvId, opts) {
    const cv = cvId instanceof HTMLCanvasElement ? cvId : $(cvId || 'ddVideo'); if (!cv) return;
    const field = C.FIELD_N;
    TP.setField(1);
    try {
      if (!demo || demo.R.cv !== cv) {
        const raf = demo?.raf || 0;
        demo = { R: new TP.Renderer(cv), raf };
        demo.R.cam = { x: 0, y: 0, z: 2.1 };
        demo.R.setTheme('gunduz');
      }
      demo.R.resize();
      demo.needsResize = false;
      demo.last = performance.now();
      demo.acc = 0;
      demo.me = opts?.me || null; demo.show = opts?.show || null;
      demo.a = a; demoBuild();
      if (!demo.raf) demo.raf = requestAnimationFrame(demoLoop);
    } finally {
      TP.setField(field);
    }
  }
  function demoLoop(now) {
    const d = demo;
    const showingDemo = d.show ? d.show()
      : d.R.cv.id === 'ddVideo' ? visible('draft') && draft
      : visible('help') && d.R.cv.clientWidth;
    if (!showingDemo) { d.raf = 0; return; }
    d.raf = requestAnimationFrame(demoLoop);
    const dt = Math.min(3, Math.max(0, (now - d.last) / (C.TICK * 1000)));
    d.last = now; d.acc += dt;
    const field = C.FIELD_N;
    TP.setField(1);
    try {
      if (d.needsResize) { d.R.resize(); d.needsResize = false; }
      while (d.acc >= 1) {
        d.acc -= 1;
        const finished = d.scene.step();
        const { events } = d.scene.sim;
        for (const e of events) d.R.onEvent(e);
        events.length = 0;
        if (finished) demoBuild();
      }
      demoCamera(1 - Math.pow(0.9, dt));
      d.R.draw(d.scene.sim, dt, 0);
    } finally {
      TP.setField(field);
    }
  }
  TP.AbilityDemo = { play: (cv, a, opts) => demoStart(a, cv, opts) };
  function refreshDraft(a = $('draftDetail').dataset.a) {
    const sel = draft.sel;
    $('draftCards').querySelectorAll('.acard').forEach(el => {
      const i = sel.indexOf(el.dataset.a);
      el.classList.toggle('on', i >= 0);
      el.classList.toggle('dim', i < 0 && sel.length >= TP.DECK_SIZE);
      el.querySelector('.badge').textContent = i >= 0 ? i + 1 : '';
      el.title = i >= 0 ? `Maçta ${i + 1} tuşu` : '';
    });
    let h = '';
    for (let i = 0; i < TP.DECK_SIZE; i++) h += sel[i] ? `<span class="f" data-a="${sel[i]}"><i>${i + 1}</i>${icons.markup(sel[i])}<em>${TP.ABILITIES[sel[i]].name}</em></span>` : `<span><i>${i + 1}</i>?<em>Boş</em></span>`;
    $('draftPicked').innerHTML = h;
    draftShow(a);
    $('draftOk').disabled = sel.length !== TP.DECK_SIZE;
  }
  function fillRandom() {
    const pool = TP.ABILITY_KEYS.filter(a => !draft.sel.includes(a)).sort(() => Math.random() - 0.5);
    while (draft.sel.length < TP.DECK_SIZE) draft.sel.push(pool.shift());
  }
  function toggleDraftCard(a) {
    if (!draft || draftPick.disabled || !TP.ABILITIES[a]) return;
    const i = draft.sel.indexOf(a);
    if (i >= 0) { draft.sel.splice(i, 1); A.ui(); }
    else if (draft.sel.length < TP.DECK_SIZE) { draft.sel.push(a); A.ability(a); }
    else { draft.sel[TP.DECK_SIZE - 1] = a; A.ability(a); }
    refreshDraft(a);
  }
  $('draftCards').onclick = (e) => {
    const c = e.target.closest('.acard'); if (!c) return;
    if (e.pointerType === 'touch') draftShow(c.dataset.a);
    else toggleDraftCard(c.dataset.a);
  };
  draftPick.onclick = () => toggleDraftCard($('draftDetail').dataset.a);
  $('draftRandom').onclick = () => { if (!draft) return; draft.sel = []; fillRandom(); A.uiOk(); refreshDraft(); };
  $('draftOk').onclick = () => confirmDraft();
  function confirmDraft() {
    if (!draft || draft.sel.length !== TP.DECK_SIZE) return;
    clearInterval(draft.timer);
    const pl = draft.players[draft.k];
    draft.decks[pl.idx] = draft.sel.slice();
    save('tp_deck' + pl.slot, draft.sel);
    A.uiOk();
    if (draft.k + 1 < draft.players.length) { draftFor(draft.k + 1); return; }
    const d = draft; draft = d.online ? d : null;
    if (d.online) {
      $('draftOk').disabled = true; $('draftRandom').disabled = true; draftPick.disabled = true; $('draftTimer').classList.add('hidden');
      showReady(d.decks[pl.idx] || d.sel);
    }
    d.onDone(d.decks);
  }

  // =====================================================================
  //  ONLINE — oda sahibinin tarayıcısı sunucudur, herkes ona bağlanır
  // =====================================================================
  // lobby: { code, size, gen, members: [{ id, kind:'host'|'guest'|'bot', ch, team }] }
  let lobby = null, guestLobby = null, idxOf = new Map(), playing = null, myGen = 0, syncAsk = 0, joining = false;
  const inviteURL = (code) => location.origin + location.pathname + '?oda=' + code;
  const teamCount = (t) => lobby.members.filter(m => m.team === t).length;
  function freeTeam(prefer) {
    if (prefer != null && prefer >= 0 && teamCount(prefer) < lobby.size) return prefer;
    const a = teamCount(0), b = teamCount(1);
    if (a < lobby.size && (a <= b || b >= lobby.size)) return 0;
    if (b < lobby.size) return 1;
    return -1;
  }
  function fitSize() {
    for (const t of [0, 1]) while (teamCount(t) > lobby.size) {
      const list = lobby.members.filter(m => m.team === t);
      const b = list.slice().reverse().find(m => m.kind === 'bot');
      if (b) { lobby.members.splice(lobby.members.indexOf(b), 1); continue; }
      const g = list.slice().reverse().find(m => m.kind === 'guest') || list[list.length - 1];
      const ft = freeTeam(1 - t); g.team = ft === 1 - t ? ft : -1;
    }
  }
  function lobbyState() {
    return {
      code: lobby.code, size: lobby.size, playing: !!playing, gen: lobby.gen,
      time: settings.time, goals: settings.goals, extra: settings.extra, bot: settings.bot, coop: lobby.coop, kupa: !!kupa, kupaR: kupa ? kupa.r : 0,
      members: lobby.members.map(m => ({ id: m.id, kind: m.kind, team: m.team, ch: m.ch, ping: m.kind === 'guest' && net && net.rtt ? (typeof net.rtt === 'function' ? net.rtt(m.id) : 0) : 0, via: m.kind === 'guest' && net && typeof net.via === 'function' ? net.via(m.id) : '' })),
    };
  }
  function pushLobby() {
    if (!lobby || !net) return;
    const st = lobbyState();
    for (const m of lobby.members) if (m.kind === 'guest') net.send(m.id, { t: 'lobby', st, you: m.id });
    if (!playing && mode !== 'host') renderLobby(st, 'host', true);
    updateListing();
  }
  function lobbyErr(msg) { const el = $('lbError'); el.textContent = msg; el.classList.toggle('hidden', !msg); }

  function openOnline(code) {
    if (!TP.Net.available()) { toast('Online kütüphanesi yüklenemedi — internet bağlantını kontrol et.', 3500); return; }
    show('online');
    $('onlineError').classList.add('hidden'); $('onlineStatusBox').classList.add('hidden');
    for (const b of $('hostSize').children) b.classList.toggle('on', +b.dataset.n === (settings.size || 1));
    $('hostBot').value = settings.bot;
    $('hostCoop').value = settings.kupa ? 'kupa' : settings.coop ? 'coop' : 'versus';
    $('hostPublic').checked = settings.pub !== false;
    $('pubRooms').classList.toggle('hidden', !!TP.Net.LAN);
    if (code) { $('joinCode').value = code; doJoin(); }
    else if (TP.Net.LAN) startRoomPoll();
    else startPubRooms();
  }
  // internetteki herkese açık odalar (MQTT kalıcı mesajları; sunucu yok)
  let pubWatch = null, lastRooms = [];
  // Hızlı Eşleş: dolu olmayan, maçta olmayan en yakın odaya gir; yoksa açık oda kur
  $('quickBtn').onclick = () => {
    A.ui();
    const r = (lastRooms || []).find(x => x.n < x.max && !x.playing && x.mode === 'versus') || (lastRooms || []).find(x => x.n < x.max && !x.playing);
    if (r) { $('joinCode').value = r.code; doJoin(); return; }
    settings.pub = true; $('hostPublic').checked = true; save('tp_settings', settings);
    toast('Açık oda yok — senin odan kuruldu, listede görünüyor.', 3000);
    doHost();
  };
  const tzCity = (tz) => String(tz || '').split('/').pop().replace(/_/g, ' ');
  function startPubRooms() {
    stopPubRooms();
    const el = $('pubRooms');
    el.innerHTML = '<div class="rooms-h">Açık odalar aranıyor…</div>';
    pubWatch = TP.Net.watchRooms((list) => {
      lastRooms = list || [];
      if (!visible('online')) return;
      if (!list) { el.innerHTML = '<div class="rooms-h">Oda listesine ulaşılamadı — kodla katılabilirsin.</div>'; return; }
      if (!list.length) { el.innerHTML = ROOMS_EMPTY('Şu an açık oda yok', 'İlk odayı sen kur ya da Hızlı Eşleş\'e bas — odan burada herkese görünür.'); return; }
      el.innerHTML = `<div class="rooms-h">Açık odalar <span>${list.length}</span></div>` + list.slice(0, 30).map(r => {
        const full = r.n >= r.max;
        const mode = r.mode === 'kupa' ? 'Co-op Kupa' : r.mode === 'coop' ? 'Co-op' : `${r.size}v${r.size}`;
        const tags = [r.near ? '<em class="near">Yakın</em>' : '', r.playing ? '<em>Maçta</em>' : '', full ? '<em class="full">Dolu</em>' : ''].join('');
        return `<button class="room-row" data-code="${esc(r.code)}" ${full ? 'disabled' : ''}>
          <span class="rr-mode">${esc(mode)}</span>
          <span class="rr-tx"><b>${esc(r.name)}</b><small>${esc(tzCity(r.tz) || 'Bilinmiyor')}${tags}</small></span>
          <span class="rr-n">${r.n}/${r.max}</span></button>`;
      }).join('');
    });
  }
  const ROOMS_EMPTY = (title, sub) => `<div class="rooms-empty">
      <svg class="re-face" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43" fill="var(--e-acc)" stroke="#0A0E14" stroke-width="7"/><ellipse cx="37" cy="46" rx="10" ry="12" fill="#fff" stroke="#0A0E14" stroke-width="4"/><ellipse cx="63" cy="46" rx="10" ry="12" fill="#fff" stroke="#0A0E14" stroke-width="4"/><circle cx="41" cy="49" r="5" fill="#0A0E14"/><circle cx="67" cy="49" r="5" fill="#0A0E14"/></svg>
      <b>${title}</b><span>${sub}</span>
      <ol class="re-steps"><li><i>1</i><strong>Oda kur</strong><small>ya da listeden bir odaya gir</small></li><li><i>2</i><strong>Linki at</strong><small>arkadaşın direkt lobine düşer</small></li><li><i>3</i><strong>Başlat</strong><small>boş yerlerde bot oynar</small></li></ol></div>`;
  function stopPubRooms() { if (pubWatch) { pubWatch.close(); pubWatch = null; } }
  $('pubRooms').onclick = (e) => { const b = e.target.closest('.room-row'); if (!b || b.disabled) return; $('joinCode').value = b.dataset.code; doJoin(); };
  $('hostPublic').onchange = (e) => { settings.pub = e.target.checked; save('tp_settings', settings); };
  // oda sahibi: listedeki kaydı güncel tut
  function updateListing() {
    if (!net || mode === 'guest' || !lobby || typeof net.setListing !== 'function') return;
    if (settings.pub === false) { net.setListing(null); return; }
    const humans = lobby.members.filter(m => m.kind !== 'bot').length;
    const max = lobby.coop ? lobby.size : lobby.size * 2;
    net.setListing({ name: (chars[0].name || 'Oyuncu') + "'in odası", size: lobby.size, n: humans, max, mode: kupa ? 'kupa' : lobby.coop ? 'coop' : 'versus', playing: !!playing });
  }
  setInterval(() => { try { updateListing(); } catch (e) {} }, 3000);
  // yerel ağdaki açık odalar
  let roomPoll = null;
  function startRoomPoll() {
    stopRoomPoll();
    const tick = () => TP.Net.lanRooms((list) => {
      const el = $('lanRooms');
      if (!list) { el.classList.add('hidden'); return; }
      el.classList.remove('hidden');
      el.innerHTML = list.length
        ? list.map(r => `<button class="room-row room" data-code="${r.code}"><span class="rr-mode">${esc(r.code)}</span><span class="rr-tx"><b>${esc(r.name)}</b><small>Yerel ağ</small></span><span class="rr-n">${r.n || 1} kişi</span></button>`).join('')
        : ROOMS_EMPTY('Henüz açık oda yok', 'Aynı ağdaki biri oda kurunca burada görünür. İlk odayı sen kurabilirsin.');
    });
    tick(); roomPoll = setInterval(() => { if (visible('online')) tick(); }, 2000);
  }
  function stopRoomPoll() { clearInterval(roomPoll); roomPoll = null; }
  $('lanRooms').onclick = (e) => { const b = e.target.closest('.room'); if (!b) return; $('joinCode').value = b.dataset.code; doJoin(); };
  // ---------- ONLINE: ana menüde yandan açılan panel ----------
  let mvWatch = null, mvPoll = null;
  function mvSync() {
    for (const b of $('mvSize').children) b.classList.toggle('on', +b.dataset.n === (settings.size || 1));
    $('mvBot').value = settings.bot; $('mvCoop').value = settings.kupa ? 'kupa' : settings.coop ? 'coop' : 'versus';
    $('mvPublic').checked = settings.pub !== false;
  }
  function mvRoomsRender(list, lan) {
    const el = $('mvRooms'); if (!el) return;
    lastRooms = lan ? lastRooms : (list || []);
    $('mvRoomsN').textContent = list && list.length ? list.length : '';
    if (!list) { el.innerHTML = '<div class="mv-empty">Oda listesine ulaşılamadı · kodla katılabilirsin.</div>'; return; }
    if (!list.length) { el.innerHTML = `<div class="mv-empty">Şu an açık oda yok · ilk odayı sen kur${lan ? '' : ' ya da Hızlı Eşleş\'e bas'}.</div>`; return; }
    el.innerHTML = list.slice(0, 40).map(r => {
      const full = r.n >= (r.max || 99);
      const mode = lan ? r.code : r.mode === 'kupa' ? 'Kupa' : r.mode === 'coop' ? 'Co-op' : `${r.size}v${r.size}`;
      const tags = lan ? '' : [r.near ? '<em class="near">Yakın</em>' : '', r.playing ? '<em>Maçta</em>' : '', full ? '<em class="full">Dolu</em>' : ''].join('');
      return `<button class="mrow go mv-room" data-code="${esc(r.code)}" ${full ? 'disabled' : ''}><span class="ic rr">${esc(mode)}</span><span class="tx"><b>${esc(r.name)}</b><small>${lan ? 'Yerel ağ' : esc(tzCity(r.tz) || '')}${tags}</small></span><span class="rn">${r.n || 1}${r.max ? '/' + r.max : ''}</span></button>`;
    }).join('');
  }
  function startMenuOnline() {
    stopMenuOnline(); mvSync(); mvStatus('');
    const lan = !!TP.Net.LAN;
    $('mvQuick').classList.toggle('hidden', lan); $('mvPubRow').classList.toggle('hidden', lan);
    $('mvOnTitle').textContent = lan ? 'Yerel Ağ' : 'Online';
    if (!TP.Net.available()) { mvRoomsRender(null); return; }
    if (lan) { const tick = () => TP.Net.lanRooms((l) => mvRoomsRender(l, true)); tick(); mvPoll = setInterval(tick, 2000); }
    else mvWatch = TP.Net.watchRooms((l) => mvRoomsRender(l));
  }
  function stopMenuOnline() { clearInterval(mvPoll); mvPoll = null; if (mvWatch) { mvWatch.close(); mvWatch = null; } }
  function mvStatus(msg, err) { const el = $('mvStatus'); if (!el) return; el.textContent = msg || ''; el.classList.toggle('hidden', !msg); el.classList.toggle('err', !!err); }
  $('mvSize').onclick = (e) => { const n = +e.target.dataset.n; if (!n) return; settings.size = n; save('tp_settings', settings); A.ui(); mvSync(); };
  $('mvBot').onchange = (e) => { settings.bot = e.target.value; save('tp_settings', settings); };
  $('mvCoop').onchange = (e) => {
    settings.coop = e.target.value !== 'versus'; settings.kupa = e.target.value === 'kupa';
    if (settings.coop) { settings.size = 2; settings.bot = 'efsane'; }
    save('tp_settings', settings); mvSync();
  };
  $('mvPublic').onchange = (e) => { settings.pub = e.target.checked; save('tp_settings', settings); };
  $('mvHost').onclick = () => { if (!TP.Net.available()) { toast('Online kütüphanesi yüklenemedi — internet bağlantını kontrol et.', 3500); return; } stopMenuOnline(); A.ui(); doHost(); };
  const mvJoinCode = (code) => { code = String(code || '').trim().toUpperCase(); if (code.length < 5) { mvStatus('Kod 5 karakter olmalı.', true); return; } $('joinCode').value = code; doJoin(); };
  $('mvJoin').onclick = () => mvJoinCode($('mvCode').value);
  $('mvCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); mvJoinCode($('mvCode').value); } e.stopPropagation(); });
  $('mvRooms').onclick = (e) => { const b = e.target.closest('.mv-room'); if (!b || b.disabled) return; mvJoinCode(b.dataset.code); };
  $('mvQuick').onclick = () => {
    const r = (lastRooms || []).find(x => x.n < x.max && !x.playing && x.mode === 'versus') || (lastRooms || []).find(x => x.n < x.max && !x.playing);
    if (r) { mvJoinCode(r.code); return; }
    settings.pub = true; save('tp_settings', settings); stopMenuOnline();
    toast('Açık oda yok — senin odan kuruldu, listede görünüyor.', 3000); doHost();
  };
  function onlineErr(msg) { mvStatus(msg, true); const el = $('onlineError'); el.textContent = msg; el.classList.remove('hidden'); $('onlineStatusBox').classList.add('hidden'); }
  function onlineStatus(msg) { mvStatus(msg); $('onlineStatusBox').classList.remove('hidden'); $('onlineStatus').textContent = msg; }
  $('hostSize').onclick = (e) => { const n = +e.target.dataset.n; if (!n) return; settings.size = n; save('tp_settings', settings); A.ui(); for (const b of $('hostSize').children) b.classList.toggle('on', +b.dataset.n === n); };

  $('hostBot').onchange = e => { settings.bot = e.target.value; save('tp_settings', settings); };
  $('hostCoop').onchange = e => {
    settings.coop = e.target.value !== 'versus'; settings.kupa = e.target.value === 'kupa';
    if (settings.coop) { settings.size = 2; settings.bot = 'efsane'; $('hostBot').value = settings.bot; }
    save('tp_settings', settings);
    for (const b of $('hostSize').children) b.classList.toggle('on', +b.dataset.n === (settings.size || 1));
  };

  // ---------- ODA SAHİBİ ----------
  function doHost() {
    A.init(); stopRoomPoll(); stopPubRooms();
    if (net) net.close();
    kupa = settings.coop && settings.kupa ? { r: 0 } : null;
    lobby = { code: '…', size: settings.size || 1, coop: !!settings.coop, gen: 0, members: [{ id: 'host', kind: 'host', ch: chars[0], team: 0 }] };
    playing = null; guestLobby = null;
    renderLobby(lobbyState(), 'host', true);
    show('lobbyScreen'); lobbyErr('');
    $('lbInfo').textContent = 'Oda kuruluyor…';
    const n = net = TP.Net.host(chars[0].name);
    n.on('code', (code) => { if (net !== n) return; lobby.code = code; $('lbInfo').textContent = settings.pub === false ? 'Linki gönder, arkadaşların gelsin.' : 'Oda herkese açık listede · linki de gönderebilirsin.'; pushLobby(); updateListing(); });
    n.on('error', (msg) => { if (net === n) { lobbyErr(msg); toast(msg, 4000); } });
    n.on('join', () => {});
    n.on('leave', (gid) => hostGuestLeft(gid));
    n.on('msg', (gid, m) => hostMsg(gid, m));
    n.on('paused', () => showNetBanner('Bağlantı koptu, yeniden bağlanılıyor…'));
    n.on('resumed', () => { hideNetBanner(); });
    n.on('lost', () => { if (net !== n) return; net = null; toast('Oda sunucusuyla bağlantı kurtarılamadı 😕', 4000); quitToMenu(); });
    clearInterval(doHost.t); doHost.t = setInterval(() => { if (net === n && lobby) pushLobby(); else clearInterval(doHost.t); }, 2000);
  }
  function hostGuestLeft(gid) {
    if (!lobby) return;
    const m = lobby.members.find(x => x.id === gid);
    if (!m) return;
    toast(`${m.ch.name} ayrıldı.`, 3000);
    lobby.members.splice(lobby.members.indexOf(m), 1);
    if (idxOf.has(gid)) {
      const i = idxOf.get(gid); idxOf.delete(gid); remotes.delete(i);
      if (mode === 'host' && sim && sim.players[i]) bots[i] = new TP.Bot(settings.bot); // yerine bot geçer
      if (draft && draft.online && onlineDecks[i] == null) { onlineDecks[i] = TP.randomDeck(); tryHostStart(); }
      if (playing && !playing.msg) hostDraftStatus();
    }
    pushLobby();
  }
  function hostMsg(gid, m) {
    if (!lobby || !m || typeof m !== 'object') return;
    const mem = lobby.members.find(x => x.id === gid);
    switch (m.t) {
      case 'hello': {
        const ch = TP.sanitizeChar(m.ch, 1);
        if (mem) { mem.ch = ch; pushLobby(); return; }
        if (lobby.coop && !playing && teamCount(0) >= lobby.size && lobby.size < 3) { lobby.size++; settings.size = lobby.size; }
        let team = playing ? -1 : freeTeam(lobby.coop ? 0 : undefined);
        if (team < 0 && !playing) { const b = lobby.members.find(x => x.kind === 'bot'); if (b) { team = b.team; lobby.members.splice(lobby.members.indexOf(b), 1); } }
        lobby.members.push({ id: gid, kind: 'guest', ch, team });
        toast(`${ch.name} odaya katıldı!`, 2500); A.uiOk();
        pushLobby();
        if (playing && playing.msg && (mode === 'host')) net.send(gid, Object.assign({ t: 'start', you: -1 }, playing.msg));
        return;
      }
      case 'team':
        if (!mem || playing) return;
        if (m.team === -1) mem.team = -1; else if (m.team !== mem.team && teamCount(m.team) < lobby.size) mem.team = m.team;
        pushLobby(); return;
      case 'sync':
        if (!mem) return;
        if (playing && playing.msg && mode === 'host') net.send(gid, Object.assign({ t: 'start', you: idxOf.has(gid) ? idxOf.get(gid) : -1 }, playing.msg));
        else if (playing && draft && idxOf.has(gid) && onlineDecks[idxOf.get(gid)] == null) net.send(gid, { t: 'draft', gen: lobby.gen });
        else if (!playing) net.send(gid, { t: 'tolobby', gen: lobby.gen });
        return;
      case 'deck': {
        if (!idxOf.has(gid) || !Array.isArray(m.deck)) return;
        const i = idxOf.get(gid);
        let d = m.deck.filter(a => TP.ABILITIES[a]).slice(0, TP.DECK_SIZE);
        if (d.length < 1) d = TP.randomDeck();
        onlineDecks[i] = d; hostDraftStatus(); tryHostStart(); return;
      }
      case 'unready': {
        if (!idxOf.has(gid) || !playing || playing.msg) return;
        onlineDecks[idxOf.get(gid)] = null; hostDraftStatus();
        // geri dönen seçici için süreyi yenile
        clearTimeout(hostBeginDraft.t); const gen = lobby.gen;
        hostBeginDraft.t = setTimeout(() => { if (lobby && lobby.gen === gen && playing && !playing.msg) { onlineDecks = onlineDecks.map(d => d || TP.randomDeck()); tryHostStart(); } }, 40000);
        return;
      }
      case 'say':
        if (!idxOf.has(gid) || typeof m.text !== 'string') return;
        { const pi = idxOf.get(gid), text = m.text.slice(0, 48); if (mode === 'host') { R.say(pi, text); A.pop(); } net.broadcast({ t: 'say', pi, text }); }
        return;
      case 'rematch':
        if (sim && (sim.phase === 'over' || endShown) && mode === 'host') toast(`${mem ? mem.ch.name : 'Biri'} rövanş istiyor!`, 3000);
        return;
      case 'i': {
        if (!idxOf.has(gid)) return;
        const i = idxOf.get(gid);
        let r = remotes.get(i); if (!r) { r = { inp: TP.NO_INPUT, q: 0, at: 0, gid }; remotes.set(i, r); }
        r.at = performance.now();
        const lan = typeof net.via === 'function' ? net.via(gid) === 'lan' : net.via === 'lan';
        // yerel ağda (TCP) mesajlar sıralı gelir; doğrudan/aktarmada eskileri ele
        if (lan || m.q > r.q || m.q < r.q - 30) { r.q = m.q; r.inp = { x: +m.x || 0, y: +m.y || 0, kick: !!m.k, ab: (+m.a | 0) & 7, sp: !!m.p, emo: (+m.e | 0) % 5, call: !!m.c, pass: !!m.ps }; }
        return;
      }
    }
  }
  // maç kadrosu: takım 0 sonra takım 1; boş yerleri bot doldurur
  function buildLineup() {
    const cs = [], teams = [], ids = [], botIdx = [];
    let bk = 0;
    for (const t of [0, 1]) {
      const list = lobby.members.filter(m => m.team === t);
      for (const m of list) { ids.push(m.id); cs.push(m.ch); teams.push(t); if (m.kind === 'bot') botIdx.push(cs.length - 1); }
      for (let k = list.length; k < lobby.size; k++) { const b = botChar(bk++); ids.push('fill' + bk); cs.push(b); teams.push(t); botIdx.push(cs.length - 1); }
    }
    return { cs, teams, ids, botIdx };
  }
  function botChar(k) {
    const names = ['Robo', 'Çelik', 'Vınn', 'Tornado', 'Pervane', 'Pistonlu', 'Zıpzıp'];
    const c = TP.randomChar(names[(k + ((Math.random() * 7) | 0)) % names.length]); c.name = 'BOT ' + c.name; return c;
  }
  function hostBeginDraft() {
    if (!net || !lobby) return;
    const L = buildLineup();
    idxOf = new Map(); L.ids.forEach((id, i) => idxOf.set(id, i));
    lobby.gen++;
    playing = { lineup: L, msg: null };
    onlineDecks = L.cs.map((_, i) => L.botIdx.includes(i) ? TP.randomDeck() : null);
    remotes = new Map();
    mode = 'attract'; startAttract();
    for (const m of lobby.members) if (m.kind === 'guest') net.send(m.id, idxOf.has(m.id) ? { t: 'draft', gen: lobby.gen } : { t: 'wait', gen: lobby.gen });
    pushLobby();
    readyList = null;
    openDraft([{ idx: idxOf.get('host'), ch: chars[0], slot: 0 }], (decks) => { onlineDecks[idxOf.get('host')] = decks[idxOf.get('host')]; hostDraftStatus(); tryHostStart(); }, true);
    setTimeout(hostDraftStatus, 300);
    // bir misafir kartını hiç yollamazsa 40 sn sonra rastgele kart verilir
    clearTimeout(hostBeginDraft.t);
    const gen = lobby.gen;
    hostBeginDraft.t = setTimeout(() => { if (lobby && lobby.gen === gen && playing && !playing.msg) { onlineDecks = onlineDecks.map(d => d || TP.randomDeck()); tryHostStart(); } }, 40000);
  }
  function tryHostStart() {
    if (!net || !playing || playing.msg || onlineDecks.some(d => !d)) return;
    clearTimeout(hostBeginDraft.t);
    matchId++;
    draft = null;
    const L = playing.lineup;
    const cs = teamKits(L.cs, L.teams);
    const opts = kupaOpts({ time: settings.time, goals: settings.goals, theme: pickTheme(), map: pickMap(), chaos: pickChaos() });
    if (opts.boss) bossify(cs, L.teams);
    const decks = onlineDecks.slice();
    playing.msg = { id: matchId, chars: cs, opts, decks, teams: L.teams, gen: lobby.gen };
    for (const m of lobby.members) if (m.kind === 'guest') net.send(m.id, Object.assign({ t: 'start', you: idxOf.has(m.id) ? idxOf.get(m.id) : -1 }, playing.msg));
    startMatch('host', cs, opts, decks, { teams: L.teams, me: idxOf.get('host'), botIdx: L.botIdx, botLevel: kupa ? KUPA[kupa.r].bot : settings.bot });
    pushLobby();
  }
  function hostBackToLobby() {
    clearInterval(draft && draft.timer); hideReady(); clearTimeout(hostBeginDraft.t);
    playing = null; draft = null;
    for (const m of lobby.members) if (m.team < 0 && m.kind === 'guest') { const t = freeTeam(); if (t >= 0) m.team = t; }
    mode = 'attract'; startAttract();
    net && net.broadcast({ t: 'tolobby', gen: lobby.gen });
    show('lobbyScreen');
    pushLobby();
  }

  // ---------- MİSAFİR ----------
  function doJoin() {
    A.init(); stopPubRooms();
    const code = $('joinCode').value.trim().toUpperCase();
    if (code.length < 5) { onlineErr('Kod 5 karakter olmalı.'); return; }
    if (net) net.close();
    lobby = null; guestLobby = null; myGen = 0; joining = true;
    $('onlineError').classList.add('hidden');
    onlineStatus(`${code} odasına bağlanılıyor…`);
    const n = net = TP.Net.join(code);
    n.on('error', (m) => { if (net === n) { onlineErr(m); joining = false; } });
    n.on('status', (m) => { if (net === n) onlineStatus(m); });
    n.on('connected', (via) => { if (net !== n) return; stopRoomPoll(); onlineStatus(via === 'relay' ? 'Bağlandı (sunucu üzerinden)! Lobiye giriliyor…' : 'Bağlandı! Lobiye giriliyor…'); n.send({ t: 'hello', ch: chars[0] }); A.uiOk(); });
    n.on('lost', () => {
      if (net !== n) return;
      netPaused = false; hideNetBanner();
      toast('Oda kapandı ya da bağlantı koptu 😕', 4000);
      net = null; draft = null; guestLobby = null;
      startAttract(); show('menu');
    });
    n.on('paused', (who) => { netPaused = true; showNetBanner(who === 'self' ? 'Bağlantı koptu, yeniden bağlanılıyor…' : 'Oda sahibinin bağlantısı koptu, bekleniyor…'); });
    n.on('resumed', () => { netPaused = false; hideNetBanner(); });
    n.on('msg', (m) => { if (net === n) guestMsg(m); });
  }
  function guestMsg(m) {
    if (!m || typeof m !== 'object') return;
    switch (m.t) {
      case 'lobby': {
        guestLobby = { st: m.st, you: m.you };
        const g = m.st.gen || 0;
        // kendini onarma: kaçan 'draft/start' ya da 'tolobby' mesajı
        const mine = m.st.members.find(x => x.id === m.you);
        if (m.st.playing && g > myGen && mine && mine.team >= 0 && !visible('draft') && performance.now() - syncAsk > 2000) { syncAsk = performance.now(); net.send({ t: 'sync' }); }
        if (!m.st.playing && myGen > 0 && g >= myGen && (mode === 'guest' || visible('draft'))) { guestToLobby(); break; }
        if (joining || (mode !== 'guest' && !visible('draft') && !visible('creator'))) { joining = false; renderLobby(m.st, m.you, false); if (!visible('lobbyScreen') && !visible('help') && !visible('keys')) show('lobbyScreen'); }
        break;
      }
      case 'draft':
        if (m.gen && m.gen < myGen) return;
        myGen = m.gen || myGen;
        mode = 'attract'; startAttract();
        readyList = null;
        openDraft([{ idx: 0, ch: chars[0], slot: 0 }], (decks) => net && net.send({ t: 'deck', deck: decks[0] }), true);
        break;
      case 'dstat':
        if (m.gen && m.gen < myGen) return;
        if (Array.isArray(m.list)) { readyList = m.list.slice(0, 8).map(x => ({ name: String(x.name || '').slice(0, 20), c1: /^#[0-9a-f]{3,8}$/i.test(x.c1) ? x.c1 : '#888', ready: !!x.ready, me: !!x.me })); renderReadyList(); }
        break;
      case 'wait':
        myGen = m.gen || myGen;
        if (guestLobby) renderLobby(Object.assign({}, guestLobby.st, { playing: true }), guestLobby.you, false);
        break;
      case 'start':
        if (m.gen && m.gen < myGen) return;
        if (mode === 'guest' && m.id === matchId) return; // zaten bu maçtayız
        myGen = m.gen || myGen;
        matchId = m.id; draft = null;
        startMatch('guest', m.chars.map((c, i) => TP.sanitizeChar(c, i)), m.opts, m.decks, { teams: m.teams, me: m.you });
        if (m.you < 0) toast('Maç sürüyor — izliyorsun, sonraki maçta oyuna gireceksin.', 3500);
        break;
      case 'tolobby':
        if (m.gen && m.gen < myGen) return;
        guestToLobby();
        break;
      case 'kick': toast('Oda sahibi seni çıkardı.', 3500); quitToMenu(); break;
      case 'say':
        if ((mode === 'host' || mode === 'guest') && typeof m.text === 'string' && m.pi !== me) { R.say(m.pi, m.text.slice(0, 48)); A.pop(); }
        break;
      case 's':
        if (mode !== 'guest' || m.m !== matchId) return;
        if (m.s.tk <= lastSnapTk) return;
        lastSnapTk = m.s.tk; snapAt = performance.now();
        pendingSnap = m; // bir karede birden fazla gelirse yalnız sonuncusu uygulanır
        for (const e of m.ev) if (e.id > lastEvId) { lastEvId = e.id; handleEvent(e, false); }
        break;
    }
  }
  function guestToLobby() {
    clearInterval(draft && draft.timer); hideReady();
    draft = null; netPaused = false; hideNetBanner();
    mode = 'attract'; startAttract();
    if (guestLobby) renderLobby(guestLobby.st, guestLobby.you, false);
    show('lobbyScreen');
  }

  // ---------- LOBİ ARAYÜZÜ ----------
  function renderLobby(st, you, isHost) {
    $('lbCode').textContent = st.code;
    const ok = st.code && st.code.length === 5;
    $('inviteUrl').value = ok ? inviteURL(st.code) : '…';
    for (const b of $('lbSize').children) b.classList.toggle('on', +b.dataset.n === st.size);
    $('lbSize').classList.toggle('locked', !isHost);
    $('lbTime').value = String(st.time); $('lbGoals').value = String(st.goals); $('lbExtra').value = st.extra;
    $('lbBot').value = st.bot || 'orta';
    $('lbCoop').value = st.kupa ? 'kupa' : st.coop ? 'coop' : 'versus';
    $('lbKupa').classList.toggle('hidden', !st.kupa);
    if (st.kupa) icons.setText($('lbKupa'), '🏆 Sıradaki: ' + KUPA[st.kupaR || 0].name);
    for (const id of ['lbTime', 'lbGoals', 'lbExtra', 'lbBot', 'lbCoop']) $(id).disabled = !isHost;
    const mine = st.members.find(m => m.id === you);
    lobbyCanvases = [];
    for (const t of [0, 1]) {
      const box = $('slots' + t); box.innerHTML = '';
      const list = st.members.filter(m => m.team === t);
      for (const m of list) {
        const el = document.createElement('div'); el.className = 'lslot';
        const sub = m.kind === 'bot' ? 'Bot · ' + $('lbBot').selectedOptions[0].textContent : m.kind === 'host' ? 'Oda sahibi' : (m.via === 'lan' ? 'yerel ağ' : m.ping ? `${m.ping} ms` : 'bağlı') + (m.via === 'relay' ? ' · aktarma' : '');
        el.innerHTML = `<canvas width="96" height="96"></canvas><div class="nm"><b>${esc(m.ch.name)}${m.id === you ? '<span class="lbadge you">SEN</span>' : ''}${m.kind === 'host' ? '<span class="lbadge host">HOST</span>' : ''}</b><small>${esc(sub)}</small></div>`;
        if (isHost && m.kind === 'guest' && !st.playing) {
          const mv = document.createElement('button'); mv.className = 'btn small ghost xs'; mv.textContent = '⇄'; mv.title = 'Diğer takıma al';
          mv.onclick = () => moveMember(m.id, 1 - t); el.appendChild(mv);
        }
        if (isHost && m.kind !== 'host') {
          const b = document.createElement('button'); b.className = 'btn small ghost xs'; b.textContent = m.kind === 'bot' ? '✕' : 'At';
          b.title = m.kind === 'bot' ? 'Botu çıkar' : 'Odadan at';
          b.onclick = () => { if (m.kind === 'bot') lobby.members = lobby.members.filter(x => x.id !== m.id); else net.kick(m.id); A.ui(); pushLobby(); };
          el.appendChild(b);
        }
        box.appendChild(el);
        lobbyCanvases.push([el.querySelector('canvas'), m.ch, t]);
      }
      for (let k = list.length; k < st.size; k++) {
        const el = document.createElement('div'); el.className = 'lslot empty';
        el.innerHTML = `<span>${icons.markup('bot')} Boş — ${esc($('lbBot').selectedOptions[0].textContent)} bot oynar</span>`;
        if (isHost) { const b = document.createElement('button'); b.className = 'btn small xs'; b.textContent = '+ Bot'; b.onclick = () => addBot(t); el.appendChild(b); }
        box.appendChild(el);
      }
      const jb = document.querySelector(`[data-join="${t}"]`);
      jb.classList.toggle('hidden', !mine || mine.team === t || list.length >= st.size || st.playing);
    }
    const spec = st.members.filter(m => m.team < 0);
    $('lbSpecBox').classList.toggle('hidden', !spec.length);
    $('lbSpec').textContent = spec.map(m => m.ch.name).join(', ');
    $('lbStart').classList.toggle('hidden', !isHost);
    const humans = st.members.filter(m => m.kind !== 'bot').length;
    if (!isHost) $('lbInfo').textContent = st.playing ? 'Maç sürüyor — bitince katılacaksın.' : 'Oda sahibinin maçı başlatması bekleniyor…';
    else if (ok) $('lbInfo').textContent = humans > 1 ? `${humans} oyuncu odada.` : 'Linki gönder, arkadaşların gelsin.';
  }
  let lobbyCanvases = [];
  // insanı diğer takıma al; yer yoksa oradaki botla yer değiştir, o da yoksa takımı büyüt
  function moveMember(id, t) {
    if (!lobby || playing) return;
    const m = lobby.members.find(x => x.id === id); if (!m) return;
    if (teamCount(t) >= lobby.size) {
      const b = lobby.members.slice().reverse().find(x => x.team === t && x.kind === 'bot');
      if (b) b.team = m.team;
      else if (lobby.size < 3) { lobby.size++; settings.size = lobby.size; save('tp_settings', settings); }
      else return;
    }
    m.team = t; A.ui(); pushLobby();
  }
  // co-op: tüm insanlar sol takımda, botlar sağda
  function applyCoop() {
    const humans = lobby.members.filter(m => m.kind !== 'bot' && m.team >= 0);
    lobby.size = Math.min(3, Math.max(lobby.size, 2, humans.length)); settings.size = lobby.size;
    lobby.members = lobby.members.filter(m => m.kind !== 'bot' || m.team === 1);
    for (const m of lobby.members) if (m.kind !== 'bot') m.team = humans.includes(m) && humans.indexOf(m) < lobby.size ? 0 : -1;
    fitSize();
  }
  $('lbCoop').onchange = e => {
    if (!lobby || playing) return;
    lobby.coop = settings.coop = e.target.value !== 'versus';
    kupa = e.target.value === 'kupa' ? { r: 0 } : null; lobby.kupa = !!kupa;
    if (lobby.coop) { applyCoop(); settings.bot = 'efsane'; }
    save('tp_settings', settings); A.ui(); pushLobby();
  };
  function addBot(t) {
    if (!lobby || teamCount(t) >= lobby.size) return;
    lobby.members.push({ id: 'bot' + Math.random().toString(36).slice(2, 7), kind: 'bot', team: t, ch: botChar(lobby.members.length) });
    A.ui(); pushLobby();
  }
  $('lbSize').onclick = (e) => { const n = +e.target.dataset.n; if (!n || !lobby) return; lobby.size = n; settings.size = n; save('tp_settings', settings); fitSize(); A.ui(); pushLobby(); };
  $('lbBot').onchange = e => { if (!lobby) return; settings.bot = e.target.value; save('tp_settings', settings); pushLobby(); };
  $('lbTime').onchange = (e) => { settings.time = +e.target.value; save('tp_settings', settings); pushLobby(); };
  $('lbGoals').onchange = (e) => { settings.goals = +e.target.value; save('tp_settings', settings); pushLobby(); };
  $('lbExtra').onchange = (e) => { settings.extra = e.target.value; save('tp_settings', settings); pushLobby(); };
  document.querySelectorAll('[data-join]').forEach(b => b.onclick = () => {
    const t = +b.dataset.join; A.ui();
    if (lobby) { const h = lobby.members.find(m => m.id === 'host'); if (teamCount(t) < lobby.size) h.team = t; pushLobby(); }
    else if (net) net.send({ t: 'team', team: t });
  });
  $('lbCopy').onclick = () => { const u = $('inviteUrl').value; if (/oda=/.test(u)) copy(u); };
  $('lbEdit').onclick = () => openCreator(0);
  $('lbStart').onclick = () => { A.uiOk(); hostBeginDraft(); };
  $('lbLeave').onclick = () => { A.ui(); quitToMenu(); };
  $('hostBtn').onclick = doHost;
  $('joinBtn').onclick = doJoin;
  $('joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
  $('joinCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  function copy(s) { (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(() => toast('Kopyalandı: ' + s)).catch(() => toast(s, 5000)); }
  $('onlineBack').onclick = () => { A.ui(); stopRoomPoll(); stopPubRooms(); if (net) { net.close(); net = null; } show('menu'); };

  // ---------- misafir: tahmin + düzeltme ----------
  // Misafir simülasyonu kendi tarafında da 60 Hz çalıştırır; kendi oyuncusu tuşa anında tepki verir.
  // Oda sahibinin görüntüsü gelince o duruma dönülür, henüz işlenmemiş kendi girdilerimiz yeniden oynatılır.
  const inputsFor = (own) => sim.players.map((_, i) => i === me && own ? own : (hostIns[i] || TP.NO_INPUT));
  function guestStep(live) {
    let inp = null;
    if (me >= 0) {
      inp = I.read('solo', 0);
      const q = ++guestSeq;
      net.send({ t: 'i', q, x: inp.x, y: inp.y, k: inp.kick ? 1 : 0, a: inp.ab | 0, p: inp.sp ? 1 : 0, e: inp.emo || 0, c: inp.call ? 1 : 0, ps: inp.pass ? 1 : 0 }, true);
      pred.push({ q, inp });
      if (pred.length > 120) pred.shift();
    }
    if (live) { sim.step(inputsFor(inp)); sim.events = []; }
  }
  const posList = () => { const o = [sim.ball.x, sim.ball.y]; for (const p of sim.players) o.push(p.x, p.y); return o; };
  function reconcile(m) {
    const before = posList();
    sim.applySnapshot(m.s);
    if (Array.isArray(m.ins)) hostIns = m.ins.map(a => a ? { x: +a[0] || 0, y: +a[1] || 0, kick: !!a[2], ab: a[3] | 0, sp: !!a[4], pass: !!a[5] } : TP.NO_INPUT);
    const ack = m.a && me >= 0 ? m.a[me] : null;
    if (ack != null) while (pred.length && pred[0].q <= ack) pred.shift();
    if (me >= 0) {
      const lead = Math.min(pred.length, Math.ceil(net.rtt / (C.TICK * 1000)) + 6);
      for (let i = pred.length - lead; i < pred.length; i++) sim.step(inputsFor(pred[i].inp));
    }
    sim.events = [];
    const after = posList();
    if (off.length !== after.length) off = new Array(after.length).fill(0);
    for (let i = 0; i < after.length; i += 2) {
      const dx = before[i] - after[i] + off[i], dy = before[i + 1] - after[i + 1] + off[i + 1];
      // büyük fark (gol sonrası santra, ışınlanma) yumuşatılmaz
      if (Math.hypot(dx, dy) > 80) { off[i] = 0; off[i + 1] = 0; } else { off[i] = dx; off[i + 1] = dy; }
    }
  }
  function nudge(s) {
    const b = sim.ball, P = sim.players;
    if (off.length < 2) return;
    b.x += off[0] * s; b.y += off[1] * s;
    for (let i = 0; i < P.length; i++) { P[i].x += (off[2 + i * 2] || 0) * s; P[i].y += (off[3 + i * 2] || 0) * s; }
  }
  function sendSnap() {
    const a = {};
    for (const [i, r] of remotes) a[i] = r.q;
    const ins = hostIns.map(h => h ? [Math.round((h.x || 0) * 100) / 100, Math.round((h.y || 0) * 100) / 100, h.kick ? 1 : 0, h.ab | 0, h.sp ? 1 : 0, h.pass ? 1 : 0] : 0);
    net.broadcast({ t: 's', m: matchId, s: sim.snapshot(), ev: recentEv, a, ins }, true);
  }

  // ---------- GOL TEKRARI ----------
  function snapFrame(sim) {
    const cp = (o) => Object.assign({}, o);
    return { t: performance.now(), ball: cp(sim.ball), players: sim.players.map(cp), shields: sim.shields.map(cp), mines: (sim.mines || []).map(cp), holes: (sim.holes || []).map(cp), decoys: (sim.decoys || []).map(cp), portals: (sim.portals || []).map(cp), oils: (sim.oils || []).map(cp), meteors: (sim.meteors || []).map(cp),
      pickups: (sim.pickups || []).map(cp), wind: sim.wind ? cp(sim.wind) : null, fog: sim.fog, fogTeam: sim.fogTeam, bouncy: sim.bouncy };
  }
  function scheduleReplay() {
    const now = performance.now();
    replay = { goalT: now, start: now + 1500, frames: null, speed: 0.55 };
  }
  function setReplayUI(on) { document.body.classList.toggle('replay', !!on); }
  function replayFrame(now) {
    if (!replay) return null;
    if (!sim || sim.phase !== 'goal' || mode === 'attract') { replay = null; setReplayUI(false); return null; }
    if (now < replay.start) return null;
    if (!replay.frames) {
      replay.frames = recBuf.filter(f => f.t >= replay.goalT - 2000 && f.t <= replay.goalT + 300);
      if (replay.frames.length < 10) { replay = null; return null; }
      R.reset(); setReplayUI(true);
    }
    const fr = replay.frames, t0 = fr[0].t;
    const tt = t0 + (now - replay.start) * replay.speed;
    if (tt > fr[fr.length - 1].t) { replay = null; setReplayUI(false); R.reset(); return null; }
    let i = 0; while (i < fr.length - 1 && fr[i + 1].t < tt) i++;
    return fr[i];
  }
  window.addEventListener('keydown', (e) => { if (replay && replay.frames && (e.code === 'Space' || e.code === 'Enter')) { replay = null; setReplayUI(false); R.reset(); } });

  // ---------- LAF SOKMA (gol sonrası 5 sn) ----------
  let taunts = load('tp_taunts', null);
  if (!Array.isArray(taunts) || taunts.length !== 6) taunts = TP.TAUNTS.slice();
  const TAUNT_KEYS = { solo: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'], p2: ['KeyU', 'KeyI', 'KeyO', 'KeyJ', 'KeyK', 'KeyL'] };
  const tauntCd = {};
  // laf atabilen oyuncular (oyuncu no); panel, oyuncunun takım tarafında açılır
  function myTeams() {
    if (isLocal()) return [0, 1];
    if (mode === 'attract' || me < 0) return [];
    return [me];
  }
  function keyNameT(pi) { return isLocal() && pi === 1 ? ['U', 'I', 'O', 'J', 'K', 'L'] : ['1', '2', '3', '4', '5', '6']; }
  let tauntOpen = false;
  function updateTauntPanels() {
    const open = !!sim && sim.phase === 'goal' && mode !== 'attract' && !endShown;
    if (open === tauntOpen) return;
    tauntOpen = open;
    const mine = myTeams();
    for (let t = 0; t < 2; t++) {
      const el = $('taunt' + t);
      const pi = mine.find(i => matchTeams[i] === t);
      if (!open || pi == null) { el.classList.add('hidden'); continue; }
      const kn = keyNameT(pi);
      el.innerHTML = `<div class="tp-h">${icons.markup('speech')} Laf sok</div>` + taunts.map((x, i) => `<button class="tp-b" data-t="${pi}" data-i="${i}"><b>${kn[i]}</b>${esc(x)}</button>`).join('');
      icons.paint(el);
      el.classList.remove('hidden');
    }
  }
  function sayTaunt(pi, i) {
    const now = performance.now();
    if (now < (tauntCd[pi] || 0)) return;
    tauntCd[pi] = now + 900;
    const text = String(taunts[i] || '').slice(0, 48);
    if (!text) return;
    R.say(pi, text); A.pop();
    if (net && mode === 'host') net.broadcast({ t: 'say', pi, text });
    else if (net && mode === 'guest') net.send({ t: 'say', text });
    const btn = $('taunt' + matchTeams[pi]).querySelector(`[data-i="${i}"]`);
    if (btn) { btn.classList.remove('sent'); void btn.offsetWidth; btn.classList.add('sent'); }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('.tp-b'); if (b) sayTaunt(+b.dataset.t, +b.dataset.i); });
  window.addEventListener('keydown', (e) => {
    if (!tauntOpen || e.repeat) return;
    const mine = myTeams();
    for (const t of mine) {
      const keys = isLocal() && t === 1 ? TAUNT_KEYS.p2 : TAUNT_KEYS.solo;
      const i = keys.indexOf(e.code);
      if (i >= 0) { sayTaunt(t, i); return; }
    }
  });
  function buildTauntEdit() {
    $('tauntList').innerHTML = taunts.map((x, i) => `<div class="krow"><span>${i + 1}</span><input class="tinp" data-i="${i}" maxlength="48" value="${esc(x)}"></div>`).join('');
  }
  $('tauntSave').onclick = () => {
    taunts = [...document.querySelectorAll('.tinp')].map((el, i) => el.value.trim().slice(0, 48) || TP.TAUNTS[i]);
    save('tp_taunts', taunts); A.uiOk(); toast('Laflar kaydedildi'); show('menu');
  };
  $('tauntReset').onclick = () => { taunts = TP.TAUNTS.slice(); save('tp_taunts', taunts); buildTauntEdit(); A.ui(); };

  // ---------- döngü ----------
  let last = performance.now();
  function pump(now, maxSteps) {
    const dt = Math.min(0.25, (now - last) / 1000); last = now;
    let ts = 1;
    if (slowT > 0) { slowT -= dt; ts = 0.3; }
    if (mode === 'guest') {
      if (!sim || !net) return { dt, ts, ext: 0 };
      if (pendingSnap) { reconcile(pendingSnap); pendingSnap = null; }
      // görüntü gelmiyorsa tahmini durdur (oda sahibi beklemede), girdi yollamaya devam et
      const live = now - snapAt < 250;
      acc += dt * ts;
      let n = 0;
      while (acc >= C.TICK && n < maxSteps) { acc -= C.TICK; guestStep(live); n++; }
      if (n >= maxSteps) acc = 0;
      const k = Math.pow(0.85, dt * 60);
      for (let i = 0; i < off.length; i++) off[i] *= k;
      return { dt, ts, ext: live ? acc / C.TICK : 0 };
    }
    // Rakibin girdisi 0.3 sn gelmezse dünyayı dondur (boş kaleye gol olmasın)
    let stalled = false;
    if (mode === 'host' && net && sim && sim.phase !== 'over' && remotes.size) {
      let gap = 0;
      for (const r of remotes.values()) {
        const g = now - r.at, relay = net.via && typeof net.via === 'function' && net.via(r.gid) === 'relay';
        if (g < 3000) gap = Math.max(gap, relay ? g - 300 : g); // aktarma paketleri daha düzensiz gelir
      }
      stalled = gap > 300;
      if (gap > 1200 && !stallShown && !netPaused) { stallShown = true; showNetBanner('Rakibin bağlantısı takıldı, bekleniyor…'); }
      if (!stalled && stallShown) { stallShown = false; if (!netPaused) hideNetBanner(); }
    }
    if (stalled) acc = 0;
    if (sim && !paused && !stalled && !(netPaused && mode === 'host')) {
      acc += dt * ts;
      let n = 0;
      while (acc >= C.TICK && n < maxSteps) { acc -= C.TICK; hostStep(); n++; }
      if (n >= maxSteps) acc = 0;
      // her tick yerine karede bir görüntü: aynı karede art arda paket yollanmaz
      if (n && mode === 'host' && net) sendSnap();
    }
    // tick'ler arasında kalan süre kadar ileri çiz (ekran yenilemesi tick'le hizalı olmasa da akar)
    return { dt, ts, ext: sim ? acc / C.TICK : 0 };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const { dt, ts, ext } = pump(now, 8);
    const rf = replayFrame(now);
    if (rf) {
      R.draw(rf, dt * 60 * replay.speed, 0);
    } else {
      const smooth = mode === 'guest' && sim;
      if (smooth) nudge(1);
      if (sim) R.draw(sim, paused ? 0 : dt * 60 * ts, ext);
      if (smooth) nudge(-1);

    }
    updateHUD();
    updateTauntPanels();
    // E teması: kariyer dışında vurgu rengi = oyuncunun forma rengi (oluşturucuda canlı; aynı renkse setAccent bir şey yapmaz)
    if (TP.Theme && mode !== 'career' && !visible('careerScreen')) TP.Theme.setAccent((visible('creator') ? chars[editIdx] : chars[0]).c1);
    if (visible('menu')) TP.drawHero($('menuPreview'), chars[0], { flip: true });
    if (visible('menu') && $('menuShow')) TP.drawHero($('menuShow'), chars[0]);
    if (visible('creator')) TP.drawHero($('bigPreview'), chars[editIdx], { flip: true, zoom: 1.18 });
    if (visible('draft') && draft && draft.ch) drawChar($('draftChar'), draft.ch, { scale: 0.28 });
    if (visible('draft') && $('draftReady') && !$('draftReady').classList.contains('hidden')) TP.drawHero($('drMeCv'), chars[0]);
    if (visible('lobbyScreen')) for (const [cv, ch, t] of lobbyCanvases) drawChar(cv, ch, { look: t === 0 ? 0 : Math.PI, scale: 0.3 });
    if (visible('endScreen') && endWinnerChar) drawChar($('endWinner'), endWinnerChar, { mood: 'happy' });
  }
  setInterval(() => { if (document.hidden && mode === 'host') pump(performance.now(), 120); }, 50);
  window.addEventListener('pagehide', () => { if (net) try { net.close(); } catch (e) {} });

  // ---------- başlat ----------
  $('version').textContent = TP.VERSION + (TP.Net.LAN ? ' • yerel ağ' : '');
  if (TP.Net.LAN) {
    $('miOnline').textContent = 'YEREL AĞ'; $('miOnline').dataset.t = 'Yerel ağda oyna'; $('miOnline').dataset.d = 'Aynı ağdaki arkadaşlarınla: biri oda kurar, diğerleri listeden girer. 1v1, 2v2, 3v3.';
    $('onlineTitle').textContent = 'Yerel Ağ'; $('onlineKicker').textContent = 'Aynı ağda';
    $('quickBtn').classList.add('hidden');
    $('hostPublicRow').classList.add('hidden'); $('lanBox').classList.remove('hidden');
    $('pubRoomsNote').textContent = 'Aynı ağda kurulan odalar burada görünür.';
  }
  startAttract();
  show('menu');
  // davet linki: ?oda=KOD (eski biçim #KOD da çalışır)
  const qm = /[?&]oda=([A-Za-z0-9]{5})/.exec(location.search);
  const hash = qm ? qm[1].toUpperCase() : location.hash.replace('#', '').toUpperCase();
  if (/^[A-Z0-9]{5}$/.test(hash)) { history.replaceState(null, '', location.pathname); setTimeout(() => openOnline(hash), 200); }
  requestAnimationFrame(frame);

  // ---------- KARİYER köprüsü (TP.App) ----------
  let career = null, charEdit = null;
  // insanın (ve co-op'ta ikinci insanın) maç istatistiği
  function careerEvent(e) {
    const c = career, P = sim.players;
    const humans = [[c.meIdx, c.me]]; if (c.meIdx2 != null) humans.push([c.meIdx2, c.me2]);
    const kickKinds = { kick: 1, power: 1, curve: 1, perfect: 1, rocket: 1, tikishot: 1 };
    if (kickKinds[e.k] && e.pi != null) {
      const last = c.kicks[c.kicks.length - 1];
      for (const [mi, st] of humans) {
        if (last && !last.manualPass && last.pi === mi && e.pi !== mi && P[e.pi] && P[e.pi].team === c.side && sim.tick - last.tk < 240) st.passes++;
        if (e.pi === mi) {
          st.touches++;
          const atk = c.side === 0 ? 1 : -1, bx = sim.ball.x;
          if (!e.manualPass && e.nx * atk > 0.45 && bx * atk > C.FW * 0.15) st.shots++;
        }
      }
      c.kicks.push({ pi: e.pi, team: P[e.pi] ? P[e.pi].team : -1, tk: sim.tick, manualPass: e.manualPass });
      if (c.kicks.length > 30) c.kicks.shift();
    }
    for (const [mi, st] of humans) {
      if (e.k === 'passresult' && e.pi === mi && e.complete) st.passes++;
      if (e.k === 'tackle' && e.pi === mi) st.tackles++;
      if (e.k === 'dizzy' && e.pi === mi) st.dizzied++;
    }
    if (e.k === 'goal') {
      const sc = e.pi;
      let assist = -1;
      if (!e.own && e.team === c.side) for (let k = c.kicks.length - 1; k >= 0; k--) { const q = c.kicks[k]; if (q.pi === sc) continue; if (q.team === c.side && sim.tick - q.tk < 420) assist = q.pi; break; }
      e.assist = assist;
      for (const [mi, st] of humans) {
        if (e.own) { if (sc === mi) st.ownGoals++; continue; }
        if (e.team !== c.side) continue;
        if (sc === mi) { st.goals++; if (mi === c.meIdx) c.drillScore += (c.spec.drill && c.spec.drill.kind === 'pass' && assist >= 0) ? 2 : 1; }
        else if (mi === c.meIdx && c.spec.drill && c.spec.drill.kind === 'pass' && assist === mi) c.drillScore += 1;
        if (assist === mi && sc !== mi) st.assists++;
      }
      c.kicks = [];
    }
    careerHook('onEvent', e);
  }
  // ---- eklenti kancaları (spec.hooks) ve maç içi kariyer göstergesi ----
  const careerHud = document.createElement('div'); careerHud.id = 'careerHud'; careerHud.className = 'career-hud hidden'; document.body.appendChild(careerHud);
  function careerHook(name, a) {
    const c = career; if (!c || !c.spec.hooks || typeof c.spec.hooks[name] !== 'function') return;
    try { c.spec.hooks[name](c.ctx, a); } catch (err) { console.error('[kariyer maç kancası ' + name + ']', err); }
  }
  // mini oyun: puan / 8 ve ×2 verime kalan puan (career.js submitTrainingDrill: verim = 1 + puan/8)
  function drillMeter() {
    const c = career, d = c.spec.drill, raw = c.ctx.data.drillScore != null ? c.ctx.data.drillScore : c.drillScore;
    const sc = Math.max(0, Math.round((+raw || 0) * 10) / 10);
    if (c.meterSc === sc) return;
    c.meterSc = sc;
    const ok = sc >= 8, pct = Math.min(1, sc / 8), n = (v) => String(v).replace('.', ',');
    if (ok && !c.meterDone) { c.meterDone = true; if (!d.practice) centerText('×2 VERİM!', 1400, true); }
    const el = c.meterEl;
    el.className = 'dr-meter' + (ok ? ' ok' : '') + (d.practice ? ' practice' : '');
    el.innerHTML = `<div class="dr-m-h"><b>${d.practice ? 'Deneme' : 'Verim'}</b><em>×${(1 + pct).toFixed(2).replace('.', ',')}</em></div>
      <div class="dr-m-bar"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>
      <div class="dr-m-s"><span>${n(sc)} / 8 puan</span><b>${ok ? '×2 tamam!' : '×2 için ' + n(Math.round((8 - sc) * 10) / 10) + ' puan'}</b></div>
      ${d.pts ? `<small>⭐ ${d.pts}</small>` : ''}${d.practice ? '<small>Bu haftanın oyunu oynandı: verim değişmez.</small>' : ''}`;
  }
  function finishCareer(abandoned) {
    if (!career) return;
    const c = career; career = null;
    const res = { score: sim ? sim.score.slice() : [0, 0], winner: sim ? sim.winner : -1, abandoned: !!abandoned, me: c.me, me2: c.me2 || null, drillScore: c.drillScore,
      pens: sim && sim.pens ? sim.pens.score.slice() : null };
    career = c; careerHook('onEnd', res); career = null;
    res.ext = c.ctx.data;
    careerHud.classList.add('hidden'); careerHud.innerHTML = '';
    if (abandoned && sim && sim.phase !== 'over') res.winner = res.score[0] > res.score[1] ? 0 : res.score[1] > res.score[0] ? 1 : -1;
    paused = false; $('pause').classList.add('hidden');
    startAttract();
    show('careerScreen');
    try { c.onDone(res); } catch (err) { console.error(err); }
  }
  function playCareerMatch(spec, onDone) {
    const CR = TP.Career;
    const drill = spec.drill;
    const sides = [spec.home, spec.away];
    const cs = [], teams = [], mods = [], decks = [], botIdx = [], ratings = [];
    let meIdx = -1, meIdx2 = null;
    const nm = (list, k, fb) => (list && list[k]) || fb;
    for (const t of [0, 1]) {
      const club = sides[t], mine = t === spec.meSide;
      const count = drill ? (mine ? spec.fmt : (drill.opponents ?? 1)) : spec.fmt;
      for (let k = 0; k < count; k++) {
        const isMe = mine && k === 0 && !spec.spectate, isMe2 = mine && k === 1 && !!spec.player2 && !drill && !spec.spectate;
        if (isMe2) {
          meIdx2 = cs.length;
          const ch2 = Object.assign({}, spec.player2.char, { c1: club.c1, c2: club.c2, pattern: club.pattern || 'duz' });
          cs.push(ch2); teams.push(t);
          mods.push(CR.modsFromAttr(spec.player2.attr, spec.player2.fitness, spec.player2.morale));
          decks.push(spec.player2.deck && spec.player2.deck.length ? spec.player2.deck.slice(0, 3) : ['atilma']);
          continue;
        }
        const ch = isMe ? Object.assign({}, spec.player.char) : TP.randomChar(nm(mine ? spec.mateNames : spec.oppNames, isMe ? 0 : mine ? k - 1 : k, (club.short || 'BOT') + ' ' + (k + 1)).slice(0, 14));
        Object.assign(ch, { c1: club.c1, c2: club.c2, pattern: club.pattern || 'duz' });
        if (!isMe) ch.number = (k * 7 + 3) % 99 + 1;
        if (isMe) meIdx = cs.length;
        else { botIdx.push(cs.length); ratings[cs.length] = club.rating; }
        cs.push(ch); teams.push(t);
        mods.push(isMe ? CR.modsFromAttr(spec.player.attr, spec.player.fitness, spec.player.morale) : CR.modsFromRating(club.rating));
        decks.push(isMe ? (spec.player.deck && spec.player.deck.length ? spec.player.deck.slice(0, 3) : ['atilma']) : TP.randomDeck().slice(0, club.rating >= 70 ? 3 : club.rating >= 55 ? 2 : 1));
      }
    }
    const field = spec.fmt;
    const venue = spec.comp === 'euro' ? { kind: 'euro', comp: TP.euroKey(spec.cid, spec.compName), name: spec.compName, round: spec.round, final: spec.round === 'Final', stadium: spec.stadium || '' } : null;
    const opts = { time: drill ? (drill.time || 45) : spec.time, goals: 0, theme: venue ? 'gece' : pickTheme(), venue, map: 'klasik', chaos: false, field,
      mods, startScore: spec.startScore, allowDraw: drill ? true : !!spec.allowDraw, drill: !!drill, goalPause: drill ? 70 : undefined,
      teamNames: [spec.home.name, spec.away.name], kickoff: drill ? 0 : undefined };
    const blank = () => ({ goals: 0, assists: 0, shots: 0, passes: 0, tackles: 0, touches: 0, ownGoals: 0, dizzied: 0 });
    career = { spec, onDone, meIdx, meIdx2, side: spec.meSide, kicks: [], drillScore: 0, me: blank(), me2: meIdx2 != null ? blank() : null };
    startMatch('career', cs, opts, decks, { teams, me: meIdx, botIdx });
    if (meIdx2 != null) { hudIdx = [meIdx, meIdx2]; hud.ab = [null, null]; hud.slot = [[], []]; for (const t of [0, 1]) $('ab' + t).classList.remove('hidden'); }
    const c = career;
    c.ctx = { get sim() { return sim; }, R, A, meIdx, meIdx2, side: spec.meSide, hud: careerHud, data: {}, spec,
      centerText: (t, ms, pop) => centerText(t, ms, pop), spiker: (t, ms, f) => spiker(t, ms, f), toast,
      end: () => { if (sim && sim.phase !== 'over') sim.endMatch(); } };
    careerHud.innerHTML = ''; careerHud.classList.toggle('hidden', !spec.hooks && !drill);
    if (drill) { c.meterEl = document.createElement('div'); careerHud.appendChild(c.meterEl); drillMeter(); }
    if (typeof spec.setup === 'function') { try { spec.setup(sim, c.ctx); } catch (err) { console.error(err); } }
    careerHook('onStart');
    bots = cs.map((_, i) => { if (!botIdx.includes(i)) return null; const b = new TP.Bot(ratings[i]); b.noAbility = true; return b; });
    if (drill) bots.forEach((b, i) => { if (b && teams[i] !== spec.meSide) b.forceKeeper = true; });
    if (spec.botTweak) try { spec.botTweak(bots, sim, c.ctx); } catch (err) { console.error(err); }
    if (spec.title) setTimeout(() => { if (mode === 'career') centerText(spec.title, 1800, true); }, 250);
  }
  TP.App = {
    show(id) { show(id); if (mode === 'attract') $('hud').classList.add('hidden'); },
    toMenu() { quitToMenu(); },
    toast,
    drawChar(cv, ch, o) { drawChar(cv, ch, o); },
    mainChar() { return Object.assign({}, chars[0]); },
    editChar(ch, onDone) {
      chars[2] = TP.sanitizeChar(ch, 0); charEdit = onDone; editIdx = 2;
      $('creatorTabs').classList.add('hidden'); show('creator'); buildCreator();
    },
    playCareerMatch,
  };

  window.__tp = { get sim() { return sim; }, get mode() { return mode; }, get me() { return me; }, get lobby() { return lobby; }, get guestLobby() { return guestLobby; }, get net() { return net; }, get draft() { return draft; }, startMatch, chars, settings, R, beginOffline };
})();
