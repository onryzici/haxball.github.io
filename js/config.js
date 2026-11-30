// TOPARLAK — sabitler, yetenekler, renkler
window.TP = window.TP || {};
TP.VERSION = 'v5.0 • 30.11.2026';

// saha boyutu takım kalabalığına göre (1v1 / 2v2 / 3v3)
TP.FIELDS = {
  1: { FW: 420, FH: 200, GH: 66 },
  2: { FW: 530, FH: 255, GH: 76 },
  3: { FW: 610, FH: 295, GH: 84 },
  4: { FW: 680, FH: 330, GH: 88 },
  5: { FW: 750, FH: 365, GH: 92 },
};
TP.setField = function (n) {
  const f = TP.FIELDS[n] || TP.FIELDS[1], C = TP.C;
  C.FW = f.FW; C.FH = f.FH; C.GH = f.GH; C.OW = f.FW + 82; C.OH = f.FH + 54;
  C.FIELD_N = TP.FIELDS[n] ? n : 1;
};

TP.C = {
  TICK: 1 / 60,
  // Saha (dünya koordinatları, merkez 0,0)
  FW: 420,          // saha yarı genişliği (çizgi)
  FH: 200,          // saha yarı yüksekliği
  GH: 66,           // kale ağzı yarı yüksekliği
  GD: 46,           // kale derinliği
  OW: 502,          // oyuncu sınırı yarı genişlik
  OH: 254,          // oyuncu sınırı yarı yükseklik
  CENTER_R: 76,
  POST_R: 7,

  PLAYER_R: 16,
  PLAYER_ACC: 0.125,
  PLAYER_KICK_ACC: 0.104,
  SPRINT_MULT: 1.5,
  STAMINA_DRAIN: 1 / 140,
  STAMINA_REGEN: 1 / 230,
  STAMINA_DELAY: 35,
  STAMINA_MIN: 0.3,  // tükenince tekrar koşmak için gereken
  PLAYER_DAMP: 0.958,
  PLAYER_INVMASS: 0.5,

  BALL_R: 10,
  BALL_DAMP: 0.99,
  BALL_INVMASS: 1,
  BALL_BOUNCE: 0.5,
  PLAYER_BOUNCE: 0.5,

  KICK_RANGE: 7,
  KICK_BUFFER: 12,   // tuşu bıraktıktan sonra şutun geçerli kaldığı tick
  AIM_ASSIST: 0.6,   // şut yönüne girdi yönünün katkısı
  KICK_BASE: 5.4,
  KICK_CHARGE_BONUS: 5.6,
  CHARGE_TIME: 55,  // tick'te tam şarj
  KICK_RECOIL: 0.35,
  // yetenek ayarları (Emir, PR #2)
  BUZ_RANGE: 220,     // buzun etki menzili
  GIANT_R: 27, GIANT_INVMASS: 0.12, GIANT_KICK: 1.25,
  GLOVE_TIME: 150,    // eldivenin açık kaldığı tick
  GLOVE_HOLD: 35,      // topu tutma süresi (tick)

  GOAL_PAUSE: 300,  // gol sonrası tick (5 sn: laf sokma zamanı)
  KICKOFF_FREEZE: 50,
};

// Yetenekler
TP.ABILITIES = {
  roket:  { name: 'Roket Şut',   icon: '🚀', cd: 10, desc: 'Top dibindeyse anında füze olur, değilse sonraki şutun. Kaleye kilitlenir, rakibi uçurur, duvarı kırar.' },
  atilma: { name: 'Atılma',      icon: '💨', cd: 4.5, desc: 'Gittiğin yöne ani hız patlaması. Rakibe çarparsan onu itersin.' },
  sok:    { name: 'Şok Dalgası', icon: '💥', cd: 8,   desc: 'Etrafındaki top ve rakibi güçlü bir dalgayla dışarı fırlatır.' },
  miknatis:{ name: 'Mıknatıs',   icon: '🧲', cd: 10,  desc: '1.6 saniye boyunca topu ayağının önüne, hücum yönüne çeker. Dripling ustası.' },
  dev:    { name: 'Dev Mod',     icon: '🦍', cd: 13,  desc: '5 saniye boyunca büyür ve ağırlaşırsın. Kaleyi kapat, rakibi ez.' },
  buz:    { name: 'Buz',         icon: '🧊', cd: 10,  desc: 'Yakınındaki rakibi 2.5 saniye dondurur: yavaşlar, koşamaz, şut şarjı sıfırlanır. Uzaktaysa ıskalarsın.' },
  isinlan:{ name: 'Işınlanma',   icon: '✨', cd: 13,   desc: 'Anında topun arkasına, rakip kaleye bakacak şekilde ışınlanırsın.' },
  kalkan: { name: 'Kale Duvarı', icon: '🛡️', cd: 12,  desc: 'Kale ağzına 3.5 saniyelik küçük bir duvar dikersin; topu yavaşça takip eder. Roket onu kırar.' },
  eldiven:{ name: 'Kaleci Eldiveni', icon: '🧤', cd: 13, desc: '2.5 saniye boyunca kale önünde topa değersen kısa süre tutarsın, şutla bırakırsın. Roketi tutamaz.' },
  hayalet:{ name: 'Hayalet',     icon: '👻', cd: 9,   desc: '4 saniye boyunca RAKİP SENİ GÖREMEZ, içinden geçersin, mayınlara basmazsın.' },
  turbo:  { name: 'Turbo',       icon: '⚡', cd: 11,  desc: '4 saniye boyunca çok hızlısın ve koşu barın hiç azalmaz.' },
  ters:   { name: 'Ters Kontrol',icon: '🔄', cd: 12,  desc: 'Rakibin tuşları 3 saniye ters çalışır. Sola basan sağa gider!' },
  bomba:  { name: 'Bomba Top',   icon: '💣', cd: 10,  desc: 'Top 1.7 saniye sonra patlar: yakındakiler savrulur, rakip sersemler.' },
  mayin:  { name: 'Mayın',       icon: '🧨', cd: 6,   desc: 'Bulunduğun yere mayın bırakırsın (en fazla 3). Rakip yaklaşırsa havaya uçar.' },
  cagir:  { name: 'Topu Çağır',  icon: '🪄', cd: 12,  desc: 'Top hızla ayağına gelir ve önünde durur; sen hareket etsen de seni takip eder. Yolda biri araya girerse kesilir.' },
  karadelik:{ name: 'Kara Delik', icon: '🌀', cd: 11, desc: 'Önüne 3 saniyelik bir kara delik açarsın: topu ve rakipleri içine çeker, top etrafında döner. Sen etkilenmezsin.' },
  yerdegis:{ name: 'Yer Değiştir', icon: '🔀', cd: 9,  desc: 'En yakın rakiple anında yer değiştirirsin. Topu ayağında tutanın yerine geç, kalende bekleyeni sahaya at!' },
  zaman:  { name: 'Zaman Durdur', icon: '⏸️', cd: 13, desc: 'Rakipler 1.5 saniye boyunca heykel gibi donar: kıpırdayamaz, top onlardan seker. Sen serbestsin.' },
  sahte:  { name: 'Sahte Toplar', icon: '🎭', cd: 10, desc: 'Toptan 3 sahte top fırlar. Rakip hangisinin gerçek olduğunu bilemez; sen sahteleri soluk görürsün.' },
  devtop: { name: 'Dev Top',     icon: '🎈', cd: 11,  desc: 'Top 5 saniye boyunca kocaman olur: kaleye sığdırmak kolay, kurtarmak zor.' },
  portal: { name: 'Portal',      icon: '🌌', cd: 12,  desc: 'Önüne giriş, rakip kalenin dibine çıkış portalı açarsın. Topu girişe sok, kalenin önünden fırlasın! (5 sn, tek kullanım)' },
  yag:    { name: 'Yağ Lekesi',  icon: '🛢️', cd: 9,   desc: 'Önüne kocaman bir yağ birikintisi dökersin. Üstüne basan rakip kayar, duramaz, yön değiştiremez.' },
  hava:   { name: 'Hava Saldırısı', icon: '☄️', cd: 12, desc: 'Her rakibin gideceği yere bir meteor yağar. 1 saniye içinde kaçamayan havaya uçar.' },
  cal:    { name: 'Yetenek Çal', icon: '🃏', cd: 10,  desc: 'En yakın rakibin hazır bir yeteneğini çalıp anında SEN kullanırsın; onunki beklemeye girer.' },
  kanca:  { name: 'Kanca',       icon: '🪝', cd: 9,   desc: 'En yakın rakibe kanca fırlatıp onu hızla yanına çekersin; çarpınca sersemler. Menzil 300.' },
};
// Bekleme süreleri: tablodaki temel değerler x2.5 (yarım saniyeye yuvarlanır)
TP.CD_MULT = 2.5;
for (const k in TP.ABILITIES) TP.ABILITIES[k].cd = Math.round(TP.ABILITIES[k].cd * TP.CD_MULT * 2) / 2;
TP.ABILITY_KEYS = Object.keys(TP.ABILITIES);
TP.EMOTES = ['', '😂', '🔥', '😡', '👍'];
TP.TAUNTS = [
  'Siktir git, kaleci misin direk mi? 😂',
  'Ağla ağla, kimse duymaz!',
  'Oha amk, ne oynuyorsun sen?',
  'Bok gibi oynuyorsun kardeşim',
  'Top orada geri zekalı, orada!',
  'Hadi lan, git yatağında ağla',
];
TP.THEMES = [{ id: 'rastgele', name: 'Rastgele' }, { id: 'gunduz', name: 'Gündüz' }, { id: 'aksam', name: 'Akşam' }, { id: 'gece', name: 'Gece' }];
TP.DECK_SIZE = 3;
TP.randomDeck = function () { const k = TP.ABILITY_KEYS.slice().sort(() => Math.random() - 0.5); return k.slice(0, TP.DECK_SIZE); };

TP.PATTERNS = [
  { id: 'duz', name: 'Düz' },
  { id: 'dikey', name: 'Dikey Çizgi' },
  { id: 'yatay', name: 'Yatay Çizgi' },
  { id: 'yarim', name: 'Yarım' },
  { id: 'capraz', name: 'Çapraz Bant' },
  { id: 'halka', name: 'Halka' },
  { id: 'dama', name: 'Dama' },
  { id: 'sevron', name: 'Şevron' },
];

TP.EYES = [
  { id: 'normal', name: 'Normal' },
  { id: 'kizgin', name: 'Kızgın' },
  { id: 'sevimli', name: 'Sevimli' },
  { id: 'havali', name: 'Havalı' },
  { id: 'uykulu', name: 'Uykulu' },
];

TP.HAIRS = [
  { id: 'yok', name: 'Kel' },
  { id: 'kisa', name: 'Kısa' },
  { id: 'diken', name: 'Diken' },
  { id: 'ibik', name: 'İbik' },
  { id: 'afro', name: 'Afro' },
  { id: 'kase', name: 'Kâse' },
  { id: 'atkuyrugu', name: 'At Kuyruğu' },
  { id: 'uzun', name: 'Uzun' },
];
TP.HAIR_COLORS = ['#1b1b1b', '#4a2c17', '#8b5a2b', '#e8c14f', '#c0392b', '#d9d9d9', '#3a86ff', '#ff5d8f', '#06d6a0', '#7b2cbf'];
TP.ACCS = [
  { id: 'yok', name: 'Yok' },
  { id: 'sapka', name: 'Şapka' },
  { id: 'bandana', name: 'Bandana' },
  { id: 'tac', name: 'Taç' },
  { id: 'kulaklik', name: 'Kulaklık' },
  { id: 'biyik', name: 'Bıyık' },
  { id: 'yara', name: 'Yara Bandı' },
];

TP.SWATCHES = ['#e63946', '#f4a261', '#ffd23f', '#2a9d8f', '#06d6a0', '#118ab2', '#3a86ff', '#7b2cbf',
  '#ff5d8f', '#1d1d1d', '#f8f9fa', '#6c4f3d', '#8ac926', '#0b3d91', '#ff7b00', '#9aa5b1'];

TP.defaultChar = function (i) {
  const presets = [
    { name: 'Oyuncu 1', c1: '#e63946', c2: '#f8f9fa', pattern: 'dikey', number: 10, eyes: 'kizgin', ability: 'roket', hair: 'diken', hairColor: '#1b1b1b', acc: 'yok' },
    { name: 'Oyuncu 2', c1: '#3a86ff', c2: '#ffd23f', pattern: 'halka', number: 7, eyes: 'normal', ability: 'atilma', hair: 'kisa', hairColor: '#e8c14f', acc: 'bandana' },
  ];
  return Object.assign({}, presets[i % 2]);
};

TP.randomChar = function (name) {
  const r = (a) => a[Math.floor(Math.random() * a.length)];
  let c1 = r(TP.SWATCHES), c2 = r(TP.SWATCHES);
  while (c2 === c1) c2 = r(TP.SWATCHES);
  return {
    name: name || r(['Robo', 'Bilye', 'Topçu', 'Fırtına', 'Kartal', 'Yumurcak']),
    c1, c2, pattern: r(TP.PATTERNS).id, number: 1 + Math.floor(Math.random() * 99),
    eyes: r(TP.EYES).id, ability: r(TP.ABILITY_KEYS),
    hair: r(TP.HAIRS).id, hairColor: r(TP.HAIR_COLORS), acc: Math.random() < 0.5 ? 'yok' : r(TP.ACCS).id,
  };
};

TP.SKINS = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e'];
TP.sanitizeChar = function (c, i) {
  const d = TP.defaultChar(i || 0);
  c = c || {};
  const hex = (v, f) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : f);
  return {
    name: String(c.name || d.name).slice(0, 14),
    c1: hex(c.c1, d.c1),
    c2: hex(c.c2, d.c2),
    pattern: TP.PATTERNS.some(p => p.id === c.pattern) ? c.pattern : d.pattern,
    number: Math.max(0, Math.min(99, parseInt(c.number, 10) || 0)),
    eyes: TP.EYES.some(p => p.id === c.eyes) ? c.eyes : d.eyes,
    ability: TP.ABILITIES[c.ability] ? c.ability : d.ability,
    hair: TP.HAIRS.some(p => p.id === c.hair) ? c.hair : d.hair,
    hairColor: hex(c.hairColor, d.hairColor),
    acc: TP.ACCS.some(p => p.id === c.acc) ? c.acc : d.acc,
    skin: hex(c.skin, TP.SKINS[(String(c.name || d.name).length) % TP.SKINS.length]),
  };
};

// Forma çakışması: renkler çok benzerse ikinci oyuncu deplasman formasını giyer
TP.resolveKits = function (cs) {
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const a = cs[0], b = Object.assign({}, cs[1]);
  if (dist(a.c1, b.c1) < 90) {
    if (dist(a.c1, b.c2) >= 90) { const t = b.c1; b.c1 = b.c2; b.c2 = t; }
    else {
      let best = TP.SWATCHES[0], bd = -1;
      for (const s of TP.SWATCHES) { const d = Math.min(dist(s, a.c1), dist(s, a.c2)); if (d > bd) { bd = d; best = s; } }
      b.c1 = best;
    }
  }
  if (a.name === b.name) b.name = b.name.slice(0, 12) + ' 2';
  return [a, b];
};
