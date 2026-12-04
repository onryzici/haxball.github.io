// cx_style — KARİYER: gol sevinçleri & kozmetik, sponsorlar, kupa odası & rekorlar
//
// Mantık (DOM yok, Node vm'de çalışır):
//   • 15 açılabilir gol sevinci (gol, popülerlik, kupa, ödül, milli maç, hat-trick, deplasman golü ya da satın alma ile)
//   • kozmetik: krampon rengi, bileklik, kaptan pazubendi (önizlemelerde görünür)
//   • sponsorlar: hayali markalar, haftalık ödeme, imza parası, süre, bonus/zorunluluk şartları, ihlal cezası, fesih
//   • rekorlar: kişisel / kulüp / lig rekorları, "REKOR KIRILDI!" haberleri, kilometre taşları
// Maç içi: insan oyuncu gol atınca seçili sevinç (parçacık/halka/yazı koreografisi + golcünün koşusu) oynar.
// UI (yalnızca TP.CareerUI varsa): "Sevinç & Stil", "Sponsorlar", "Kupa Odası" sekmeleri + prematch/post/ceremony/home/retired yuvaları.
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};
  const CR = TP.Career;
  if (!CR || !CR.use) return;
  const I = () => CR._int;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const rnd = () => Math.random();
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const M = (n) => I().money(n);
  function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seeded(seed) { let a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const fill = (s, v) => String(s).replace(/\{(\w)\}/g, (m, k) => v[k] != null ? v[k] : m);

  // ================================================================ KATALOG: GOL SEVİNÇLERİ
  // req.k: free | goals | fame | trophies | awards | caps | hat | away | buy
  const CELS = [
    { id: 'klasik', name: 'Yumruk', icon: '✊', col: '#ffd23f', req: { k: 'free' }, ct: 'EVEEET!',
      desc: 'Koş, zıpla, yumruğu havaya savur. Klasiklerin klasiği.',
      lines: ['{n} havaya sıçradı, yumruğunu savurdu! Tribünler yıkılıyor!', '{n} kendini tutamıyor — yumruklar havada!', 'İşte bu! {n} golü yumruk sallayarak kutluyor!'] },
    { id: 'ucak', name: 'Uçak', icon: '✈️', col: '#cfe8ff', req: { k: 'goals', n: 5 }, ct: '✈️ KALKIŞ İZNİ VERİLDİ',
      desc: 'Kollar açık, sahayı turlayan bir jet. Arkasında beyaz iz bırakır.',
      lines: ['{n} kanatlarını açtı, sahada alçak uçuş yapıyor!', 'Kule, burası {n}: iniş yok, tur atıyoruz!', '{n} uçağa döndü, stat motor sesiyle inliyor!'] },
    { id: 'diz', name: 'Diz Kayması', icon: '🦵', col: '#c7f464', req: { k: 'goals', n: 15 }, ct: 'ÇİMLER YANDI!',
      desc: 'Köşe bayrağına doğru dizlerin üstünde metrelerce kayış.',
      lines: ['{n} dizlerinin üstünde kayıyor… köşe bayrağına kadar!', 'Çim adamı tutamadı! {n} metrelerce kaydı!', '{n} diz kaymasıyla kameraların önüne kadar geldi!'] },
    { id: 'kalp', name: 'Kalp', icon: '❤️', col: '#ff5d8f', req: { k: 'fame', n: 15 }, ct: '❤️ TARAFTARA SEVGİLERLE',
      desc: 'Elleriyle kalp yapıp tribünlere gönderir.',
      lines: ['{n} elleriyle kalp yaptı: bu gol taraftarlara!', 'Tribünlere bir kalp: {n} ne kadar mutlu olduğunu gösteriyor!', '{n} golü sevdiklerine adadı. Ne güzel bir an!'] },
    { id: 'sus', name: 'Sessizlik İşareti', icon: '🤫', col: '#e8f1ff', req: { k: 'away', n: 10 }, ct: '🤫 ŞŞŞŞT…',
      desc: 'Parmak dudakta: koca deplasman tribününü tek hareketle susturur.',
      lines: ['{n} parmağını dudağına götürdü… stat buz kesti!', 'Şşşt! {n} tribünlere susmalarını söylüyor!', '{n} sessizlik işaretiyle karşı tribünü dondurdu!'] },
    { id: 'robot', name: 'Robot', icon: '🤖', col: '#7fd1ff', req: { k: 'buy', n: 6000 }, ct: '🤖 BİP BOP · GOL.EXE',
      desc: 'Kesik kesik robot dansı. Sistem: gol algılandı.',
      lines: ['{n} robota bağladı! Bip bop, sistem gol diyor!', 'Robot dansı! {n} pilleri sonuna kadar şarj etmiş!', '{n} kesik kesik dans ediyor, takım arkadaşları gülmekten yerde!'] },
    { id: 'griddy', name: 'Griddy', icon: '🕺', col: '#7cf0a8', req: { k: 'goals', n: 30 }, ct: '🕺 GRİDDY ZAMANI!',
      desc: 'Topuklara vurarak sekip kolları sallar, sonunda elleri gözlük yapar. Tribünler çıldırır.',
      lines: ['{n} Griddy yapıyor! Topuklar çimde, kollar havada!', 'Griddy! {n} sahayı dans pistine çevirdi!', '{n} gözlük işaretiyle bitirdi: Griddy klasiği!'] },
    { id: 'takla', name: 'Takla', icon: '🤸', col: '#ffb703', req: { k: 'buy', n: 15000 }, ct: '🤸 HAVADA TAKLA!',
      desc: 'Koşu, sıçrama ve havada ters takla. Jimnastikçilerden tam not.',
      lines: ['{n} havada takla attı! Jimnastik hakemleri 10 puan veriyor!', 'Takla! {n} ayakları üstüne indi, kusursuz!', 'Bu bir gol sevinci mi, olimpiyat finali mi? {n} takla attı!'] },
    { id: 'direk', name: 'Kale Direğine Tekme', icon: '🥅', col: '#ffffff', req: { k: 'hat', n: 1 }, ct: 'TEŞEKKÜRLER DİREK!',
      desc: 'Koşup kale direğine bir tekme: "Bu kez beni geri çeviremedin!"',
      lines: ['{n} koştu ve kale direğine bir tekme savurdu! Direk hâlâ titriyor!', 'Direğe tekme! {n} eski hesapları kapatıyor!', '{n} direğe ders verdi: bu sefer top içerideydi!'] },
    { id: 'taraftar', name: 'Taraftara Koşu', icon: '📣', col: '#ffd23f', req: { k: 'fame', n: 35 }, ct: '📣 TRİBÜNLER AYAKTA!',
      desc: 'Taraftara doğru koşar, elini kulağına götürür: "Duyamıyorum!"',
      lines: ['{n} doğruca tribünlere koşuyor! Taraftar çıldırdı!', 'Elini kulağına götürdü: {n} daha fazla ses istiyor!', '{n} kendini taraftarın kollarına bıraktı!'] },
    { id: 'selam', name: 'Asker Selamı', icon: '🫡', col: '#e30a17', req: { k: 'caps', n: 1 }, ct: '🫡 SELAM DUR!',
      desc: 'Hazır ol, selam dur. Takım arkadaşları yanında sıraya girer.',
      lines: ['{n} hazır ola geçti ve selam verdi! Takım sıraya dizildi!', 'Selam dur! {n} disiplinli bir sevinçle golü kutluyor!', '{n} asker selamıyla tribünleri selamlıyor!'] },
    { id: 'kupa', name: 'Şampiyon Pozu', icon: '🏆', col: '#ffd23f', req: { k: 'trophies', n: 1 }, ct: '🏆 BU KUPA BİZİM!',
      desc: 'Tek diz üstüne çöküp görünmez kupayı başının üstüne kaldırır.',
      lines: ['{n} görünmez kupayı havaya kaldırdı! Bir şampiyon gibi!', 'Tek diz yerde, kupa havada: {n} sezonun sonunu şimdiden görüyor!', '{n} kupa pozunda! Altın yağmuru başladı!'] },
    { id: 'halay', name: 'Halay', icon: '🎶', col: '#ff4d6d', req: { k: 'goals', n: 60 }, ct: '🎶 HALAYA DURDU!',
      desc: 'Takım halaya durur, mendil başta: hop hop!',
      lines: ['{n} mendili kaptı, takım halaya durdu! Hop hop!', 'Sahada düğün var! {n} halayın başını çekiyor!', 'Davul zurna eksik! {n} ve arkadaşları halay çekiyor!'] },
    { id: 'kral', name: 'Taç Giyme', icon: '👑', col: '#ffd23f', req: { k: 'awards', n: 1 }, ct: '👑 KRAL GERİ DÖNDÜ',
      desc: 'Görünmez tacı başına koyar. Krallığın tartışılmaz sahibi.',
      lines: ['{n} tacını başına koydu! Bu sahanın kralı kim sorusuna cevap!', 'Taç giyme töreni! {n} krallığını ilan etti!', '{n}: "Taç bende." Tribünler eğiliyor!'] },
    { id: 'buz', name: 'Buz Gibi', icon: '❄️', col: '#bfe9ff', req: { k: 'goals', n: 100 }, ct: '❄️ BUZ GİBİ',
      desc: 'Kollar bağlı, kılı kıpırdamaz. Soğukkanlılığın resmi.',
      lines: ['{n} kollarını bağladı, kılı kıpırdamıyor. Buz gibi!', 'Soğukkanlılık abidesi: {n} sanki her gün gol atıyor!', '{n} hiçbir şey olmamış gibi duruyor. Buz gibi bir sevinç!'] },
    { id: 'okcu', name: 'Okçu', icon: '🏹', col: '#ffe08a', req: { k: 'buy', n: 40000 }, ct: '🏹 TAM ON İKİDEN!',
      desc: 'Hamle duruşu, yay gerilir, ok gökyüzüne. Hedef: on iki.',
      lines: ['{n} yayını gerdi ve oku gökyüzüne bıraktı!', 'Okçu {n}! Hedef tam on ikiden vuruldu!', '{n} okunu attı; bu gol de tam kalbinden!'] },
  ];
  const CEL = {}; for (const c of CELS) CEL[c.id] = c;

  // ================================================================ KATALOG: KOZMETİK
  const BOOTS = [
    { id: 'siyah', name: 'Klasik Siyah', c: '#1d232d', s: '#ffd23f', req: { k: 'free' } },
    { id: 'beyaz', name: 'Kar Beyazı', c: '#f1f3f5', s: '#1d232d', req: { k: 'goals', n: 10 } },
    { id: 'gece', name: 'Gece Mavisi', c: '#1b3a8a', s: '#5fd3ff', req: { k: 'fame', n: 25 } },
    { id: 'neon', name: 'Neon Yeşil', c: '#8cff3f', s: '#14361b', req: { k: 'buy', n: 4000 } },
    { id: 'pembe', name: 'Pembe Şok', c: '#ff5d8f', s: '#ffffff', req: { k: 'buy', n: 7000 } },
    { id: 'alev', name: 'Alev Turuncu', c: '#ff7a1a', s: '#fff3b0', req: { k: 'goals', n: 40 } },
    { id: 'altin', name: 'Altın Krampon', c: '#ffd23f', s: '#7a4f00', req: { k: 'awards', n: 1 } },
    { id: 'tulpar', name: 'Tulpar Volt', c: '#2fd0ff', s: '#0a1f3a', req: { k: 'sponsor', id: 'tulpar' } },
  ];
  const BANDS = [
    { id: 'yok', name: 'Bileklik yok', c: null, req: { k: 'free' } },
    { id: 'beyaz', name: 'Beyaz Ter Bandı', c: '#f5f5f5', s: '#d0d0d0', req: { k: 'free' } },
    { id: 'siyah', name: 'Siyah', c: '#16181d', s: '#3a3f4a', req: { k: 'apps', n: 10 } },
    { id: 'takim', name: 'Takım Renkleri', c: 'team', req: { k: 'apps', n: 30 } },
    { id: 'milli', name: 'Kırmızı-Beyaz', c: '#e30a17', s: '#ffffff', req: { k: 'caps', n: 1 } },
    { id: 'altin', name: 'Altın Bileklik', c: '#ffd23f', s: '#b8860b', req: { k: 'trophies', n: 3 } },
    { id: 'mavis', name: 'Maviş Dalga', c: '#3a5bd9', s: '#9fd8ff', req: { k: 'sponsor', id: 'mavis' } },
  ];
  const ARMS = [
    { id: 'yok', name: 'Pazubent yok', c: null, req: { k: 'free' } },
    { id: 'sari', name: 'Sarı Kaptan Bandı', c: '#ffd23f', s: '#1a1405', req: { k: 'captain' } },
    { id: 'beyaz', name: 'Beyaz Kaptan Bandı', c: '#ffffff', s: '#111111', req: { k: 'captain' } },
    { id: 'kirmizi', name: 'Kırmızı Kaptan Bandı', c: '#e30a17', s: '#ffffff', req: { k: 'captain' } },
  ];
  const COS = { boot: BOOTS, band: BANDS, arm: ARMS };
  const COS_N = { boot: 'Krampon', band: 'Bileklik', arm: 'Kaptan Pazubendi' };

  // ================================================================ KATALOG: SPONSORLAR (tamamı hayali)
  const BRANDS = [
    { id: 'simitci', name: 'Simitçi Kemal', cat: 'gida', catN: 'Fırın & Kafe', c1: '#c8792b', c2: '#fff3d6', mono: 'SK', fame: 0, mult: 0.5, slogan: 'Susamı bol, enerjisi tam.', gift: { t: 'Her sabah taze simit ve çay', fx: { moraleBase: 2 } } },
    { id: 'sahil', name: 'Sahil Market', cat: 'market', catN: 'Market Zinciri', c1: '#1e88e5', c2: '#ffffff', mono: 'SM', fame: 0, mult: 0.55, slogan: 'Mahallenin marketi.', gift: { t: 'Haftalık sağlıklı alışveriş paketi', fx: { fitnessRegen: 1 } } },
    { id: 'demli', name: 'Demli Çay', cat: 'icecek', catN: 'Çay', c1: '#b3261e', c2: '#ffe8c2', mono: 'DÇ', fame: 4, mult: 0.6, slogan: 'İnce belli, dolu enerji.', gift: { t: 'Soyunma odasına sınırsız çay', fx: { moraleBase: 1 } } },
    { id: 'tulpar', name: 'Tulpar', cat: 'krampon', catN: 'Krampon', c1: '#0a1f3a', c2: '#2fd0ff', mono: 'T', fame: 8, mult: 1.0, wear: 'boot', item: 'tulpar', slogan: 'Rüzgârdan hızlı.', gift: { t: 'Ayağına özel Tulpar Volt kramponu', fx: { injuryMult: -0.05, xpMult: 0.03 } } },
    { id: 'mavis', name: 'Maviş', cat: 'aksesuar', catN: 'Aksesuar', c1: '#3a5bd9', c2: '#e6ecff', mono: 'M', fame: 10, mult: 0.7, wear: 'band', item: 'mavis', slogan: 'Bileğinde bir deniz.', gift: { t: 'Kampanya yüzü: reklam panolarında sen', fx: { fameTarget: 2 } } },
    { id: 'karadeniz', name: 'Karadeniz Fındık', cat: 'gida2', catN: 'Atıştırmalık', c1: '#5d4037', c2: '#ffe0b2', mono: 'KF', fame: 14, mult: 0.8, slogan: 'Bir avuç güç.', gift: { t: 'Antrenman sonrası enerji kutusu', fx: { fitnessRegen: 1 } } },
    { id: 'firtina', name: 'Fırtına Enerji', cat: 'enerji', catN: 'Enerji İçeceği', c1: '#141414', c2: '#ffd23f', mono: 'F', fame: 18, mult: 1.1, slogan: 'Kanat takmaya gerek yok, fırtına ol.', gift: { t: 'Fırtına performans laboratuvarı', fx: { fitnessRegen: 1, xpMult: 0.03 } } },
    { id: 'kartal', name: 'Kartal Spor Giyim', cat: 'giyim', catN: 'Spor Giyim', c1: '#1b1b1b', c2: '#ff5a1f', mono: 'K', fame: 22, mult: 1.3, slogan: 'Yükseğe bak.' },
    { id: 'bogaz', name: 'Boğaz Telekom', cat: 'telefon', catN: 'Telekom', c1: '#00897b', c2: '#e0fff9', mono: 'B', fame: 28, mult: 1.2, slogan: 'İki kıta, tek çekim.' },
    { id: 'tekno', name: 'Teknokent Oyun', cat: 'oyun', catN: 'Video Oyunu', c1: '#6a1b9a', c2: '#ea80fc', mono: 'TO', fame: 33, mult: 1.25, slogan: 'Kumandayı eline al.' },
    { id: 'cinar', name: 'Çınar Bank', cat: 'banka', catN: 'Banka', c1: '#2e7d32', c2: '#f1ffe9', mono: 'Ç', fame: 38, mult: 1.4, slogan: 'Kökü sağlam.' },
    { id: 'anadolu', name: 'Anadolu Motor', cat: 'otomotiv', catN: 'Otomotiv', c1: '#8e1b1b', c2: '#f5f5f5', mono: 'AM', fame: 48, mult: 1.6, slogan: 'Yolun ustası.' },
    { id: 'yildiz', name: 'Yıldız Saat', cat: 'saat', catN: 'Lüks Saat', c1: '#1a1a2e', c2: '#e9c46a', mono: 'Y', fame: 62, mult: 1.9, slogan: 'Zamanın yıldızı.' },
    { id: 'pusula', name: 'Pusula Havayolları', cat: 'havayolu', catN: 'Havayolu', c1: '#0d47a1', c2: '#ffffff', mono: 'P', fame: 72, mult: 2.2, slogan: 'Her rota bir hikâye.' },
  ];
  const BRAND = {}; for (const b of BRANDS) BRAND[b.id] = b;
  const MAX_SPONSORS = 3;

  // ================================================================ KATALOG: REKORLAR
  const PREC = [
    { k: 'sg', n: 'Bir sezonda en çok gol', th: 5 }, { k: 'sa', n: 'Bir sezonda en çok asist', th: 4 },
    { k: 'motm', n: 'Bir sezonda en çok Maçın Adamı', th: 3 }, { k: 'mg', n: 'Bir maçta en çok gol', th: 2 },
    { k: 'ma', n: 'Bir maçta en çok asist', th: 2 }, { k: 'fast', n: 'En hızlı gol', low: true, th: 12, f: (v) => v + '. dk' },
    { k: 'streak', n: 'Üst üste gol attığın maç', th: 3 }, { k: 'unb', n: 'Yenilmezlik serisi (maç)', th: 6 },
    { k: 'rate', n: 'En yüksek maç notu', th: 8.4, f: (v) => (+v).toFixed(1) }, { k: 'hat', n: 'Hat-trick sayısı', cum: true },
  ];
  const CREC = [
    { k: 'sg', n: 'Bir sezonda en çok gol' }, { k: 'sa', n: 'Bir sezonda en çok asist' }, { k: 'mg', n: 'Bir maçta en çok gol' },
    { k: 'all', n: 'Tüm zamanların golcüsü' }, { k: 'apps', n: 'En çok forma giyen' },
  ];
  const LREC = [{ k: 'sg', n: 'Bir sezonda en çok lig golü' }, { k: 'mg', n: 'Bir lig maçında en çok gol' }, { k: 'streak', n: 'Ligde üst üste gol attığı maç' }];
  const PRECM = {}; for (const r of PREC) PRECM[r.k] = r;
  const fmtRec = (def, v) => v == null ? '—' : def && def.f ? def.f(v) : String(v);

  // ================================================================ DURUM
  function S() { return I().S(); }
  function ensure(st) {
    if (!st) st = CR.ext('style');
    if (!st) return null;
    if (st.v !== 1) {
      Object.assign(st, { v: 1, cel: 'klasik', random: false, unl: {}, seen: { klasik: 1 }, cseen: {}, used: {},
        cos: { boot: 'siyah', band: 'yok', arm: 'yok' }, captain: false, stat: { away: 0 }, mc: 0 });
    }
    st.unl = st.unl || {}; st.seen = st.seen || { klasik: 1 }; st.cseen = st.cseen || {}; st.used = st.used || {};
    st.cos = Object.assign({ boot: 'siyah', band: 'yok', arm: 'yok' }, st.cos || {});
    st.stat = Object.assign({ away: 0 }, st.stat || {});
    st.sp = st.sp || { nid: 0, offers: [], active: [], hist: [], earned: 0, bonus: 0, fines: 0, cool: 2 };
    st.rec = st.rec || { p: {}, c: {}, l: {} };
    st.rec.p = st.rec.p || {}; st.rec.c = st.rec.c || {}; st.rec.l = st.rec.l || {};
    st.run = st.run || { score: 0, unb: 0, lg: 0, rid: 0, lrid: 0 };
    st.tot = st.tot || {};      // kulüp bazında toplamlar {clubId: {goals, apps, assists}}
    st.cnt = st.cnt || null;    // kulüp-sezon sayacı
    st.lcnt = st.lcnt || null;  // lig-sezon sayacı
    st.flag = st.flag || {};
    st.log = st.log || [];
    st.miles = st.miles || {};
    return st;
  }

  // ---------------------------------------------------------------- ilerleme / kilit
  function careerGoals(s) { s = s || S(); return (s.cs ? s.cs.goals : 0) + (s.nat ? s.nat.goals : 0); }
  function reqCur(req, st, id) {
    const s = S(); if (!s) return 0;
    switch (req.k) {
      case 'free': return 1;
      case 'goals': return careerGoals(s);
      case 'apps': return s.cs ? s.cs.apps : 0;
      case 'fame': return Math.round(s.p.fame);
      case 'trophies': return (s.trophies || []).length;
      case 'awards': return (s.awards || []).length;
      case 'caps': return s.nat ? s.nat.caps : 0;
      case 'hat': return (st.rec.p.hat && st.rec.p.hat.v) || 0;
      case 'away': return st.stat.away || 0;
      case 'buy': return st.unl[id] ? 1 : 0;
      case 'sponsor': return st.unl['sp:' + req.id] ? 1 : 0;
      case 'captain': return st.captain ? 1 : 0;
    }
    return 0;
  }
  function reqN(req) { return req.k === 'buy' || req.k === 'sponsor' || req.k === 'captain' || req.k === 'free' ? 1 : req.n; }
  function isOpen(req, st, id) { return reqCur(req, st, id) >= reqN(req); }
  function reqText(req) {
    switch (req.k) {
      case 'free': return 'Başlangıçta açık';
      case 'goals': return `Kariyerde ${req.n} gol`;
      case 'apps': return `${req.n} resmi maç`;
      case 'fame': return `Popülerlik ${req.n}`;
      case 'trophies': return req.n === 1 ? 'İlk kupanı kaldır' : `${req.n} kupa kazan`;
      case 'awards': return 'Bireysel ödül kazan';
      case 'caps': return 'A Milli forma giy';
      case 'hat': return 'Bir hat-trick yap';
      case 'away': return `Deplasmanda ${req.n} gol`;
      case 'buy': return `Satın al · ${M(req.n)}`;
      case 'sponsor': return `${(BRAND[req.id] || {}).name || 'Sponsor'} anlaşması`;
      case 'captain': return 'Takım kaptanı ol';
    }
    return '';
  }
  function celOpen(id, st) { const c = CEL[id]; return !!c && isOpen(c.req, st, 'cel:' + id); }
  function cosOpen(slot, id, st) { const it = (COS[slot] || []).find(x => x.id === id); return !!it && isOpen(it.req, st, slot + ':' + id); }
  function openCels(st) { return CELS.filter(c => celOpen(c.id, st)); }

  function checkUnlocks(st, silent) {
    const s = S(); if (!s) return;
    for (const c of CELS) {
      if (st.seen[c.id] || !celOpen(c.id, st)) continue;
      st.seen[c.id] = 1;
      if (!silent && c.req.k !== 'free' && c.req.k !== 'buy') {
        I().msg('event', 'Yeni stil ödülleri', pick([
          `Sosyal medyada herkes aynı şeyi soruyor: "${c.name}" ne zaman? Artık hazırsın! Sevinç & Stil sekmesinden seçebilirsin.`,
          `Antrenmandan sonra arkadaşlarınla çalıştığın "${c.name}" sevinci artık repertuvarında. Sıradaki golünde dene!`,
          `${reqText(c.req)} hedefine ulaştın ve yeni bir sevinç açtın: ${c.icon} ${c.name}. ${c.desc}`]), { icon: '✨', fold: true, digest: true });
      }
    }
    for (const slot of ['boot', 'band', 'arm']) for (const it of COS[slot]) {
      const key = slot + ':' + it.id;
      if (st.cseen[key] || !cosOpen(slot, it.id, st)) continue;
      st.cseen[key] = 1;
      if (!silent && it.req.k !== 'free' && it.req.k !== 'buy' && it.req.k !== 'sponsor' && !(slot === 'arm' && it.id !== 'sari')) {
        I().msg('event', 'Yeni stil ödülleri', `Yeni ${COS_N[slot].toLowerCase()}: ${it.name}. ${reqText(it.req)} hedefine ulaştın. Sevinç & Stil sekmesinden giyebilirsin.`, { icon: '✨', fold: true, digest: true });
      }
    }
  }

  // ================================================================ REKORLAR
  function natOf(clubId) {
    try { const c = I().club(clubId); const l = CR.leagues().find(x => x.id === c.league); return l ? l.country : 'TR'; } catch (e) { return 'TR'; }
  }
  function fakeName(r, country) {
    const D = I().D() || {};
    const F = (D.FIRST_NAMES || {})[country] || (D.FIRST_NAMES || {}).TR || ['Ali', 'Mert', 'Can'];
    const L = (D.LAST_NAMES || {})[country] || (D.LAST_NAMES || {}).TR || ['Yılmaz', 'Kaya'];
    return F[Math.floor(r() * F.length)] + ' ' + L[Math.floor(r() * L.length)];
  }
  function clubRecs(st, cid) {
    if (st.rec.c[cid]) return st.rec.c[cid];
    const c = I().club(cid), r = seeded(hashStr('rec:' + cid)), nat = natOf(cid), pr = c.prestige || 1;
    const Y0 = I().START_YEAR;
    const mk = (v) => ({ v: Math.round(v), who: fakeName(r, nat), year: Y0 - 2 - Math.floor(r() * 55) });
    st.rec.c[cid] = { sg: mk(10 + pr * 1.6 + r() * 5), sa: mk(7 + pr + r() * 4), mg: mk(3 + (r() < 0.35 + pr * 0.08 ? 1 : 0)),
      all: mk(28 + pr * 12 + r() * 30), apps: mk(110 + pr * 25 + r() * 60) };
    return st.rec.c[cid];
  }
  function leagueRecs(st, lid) {
    if (!lid) return null;
    if (st.rec.l[lid]) return st.rec.l[lid];
    const l = CR.leagues().find(x => x.id === lid) || { tier: 3, country: 'TR' }, r = seeded(hashStr('lrec:' + lid));
    const Y0 = I().START_YEAR;
    const mk = (v) => ({ v: Math.round(v), who: fakeName(r, l.country || 'TR'), year: Y0 - 1 - Math.floor(r() * 45), club: null });
    st.rec.l[lid] = { sg: mk(11 + (l.tier <= 1 ? 2 : 0) + r() * 5), mg: mk(4 + (r() < 0.3 ? 1 : 0)), streak: mk(6 + r() * 3) };
    return st.rec.l[lid];
  }
  // genel karşılaştırıcı: rekoru güncelle; duyurulacaksa kırılma nesnesi döndür
  function bump(st, scope, recs, key, val, def, episode, sub) {
    const s = S(); if (val == null) return null;
    const cur = recs[key];
    const better = !cur || cur.v == null ? true : def && def.low ? val < cur.v : val > cur.v;
    if (!better) return null;
    const prev = cur ? Object.assign({}, cur) : null;
    recs[key] = { v: val, who: s.p.name, me: true, year: I().seasonEndYear(), season: s.season, club: s.club || null };
    const fk = scope + ':' + (sub || '') + ':' + key;
    if (st.flag[fk] === episode) return null;
    // kişisel rekorlar: anlamlı değilse sessiz
    if (scope === 'p') {
      if (!prev || prev.v == null) return null;
      if (def.low ? prev.v > def.th && val > def.th : prev.v < def.th) return null;
    }
    if (scope !== 'p' && prev && prev.me && prev.season === s.season && def && !def.match) return null;
    st.flag[fk] = episode;
    return { scope, key, name: def.n, val, prev: prev ? prev.v : null, prevWho: prev ? (prev.me ? 'Sen' : prev.who) : null, prevYear: prev ? prev.year : null, def, sub };
  }
  function logBroken(st, list) {
    const s = S();
    for (const b of list) st.log.unshift({ season: s.season, year: I().seasonEndYear(), scope: b.scope, name: b.name, val: fmtRec(b.def, b.val), prev: b.prev == null ? null : fmtRec(b.def, b.prev), prevWho: b.prevWho, sub: b.subName || '' });
    if (st.log.length > 60) st.log.length = 60;
  }
  const SCOPE_N = { p: 'Kişisel', c: 'Kulüp', l: 'Lig', m: 'Kilometre Taşı' };
  function recordsAfterMatch(st, rep) {
    const s = S(); const fx = rep.fx || {};
    const nat = !!fx.nat, lg = fx.comp === 'league';
    const g = rep.goals | 0, a = rep.assists | 0;
    const out = [];
    st.mc = (st.mc || 0) + 1;
    const mEp = 'M' + st.mc, sEp = 'S' + s.season;
    // dakikalar
    let mins = [];
    const ex = rep.ext && rep.ext.cxstyle;
    if (ex && Array.isArray(ex.mins) && !rep.simulated) mins = ex.mins.slice(0, g);
    while (mins.length < g) mins.push(rep.role === 'sub' ? ri(61, 90) : ri(2, 90));
    // seriler
    if (g > 0) { if (st.run.score === 0) st.run.rid++; st.run.score++; } else st.run.score = 0;
    if (rep.outcome >= 0) st.run.unb++; else st.run.unb = 0;
    if (lg && !nat) {
      if (g > 0) { if (st.run.lg === 0) st.run.lrid++; st.run.lg++; } else st.run.lg = 0;
    }
    if (g >= 3) { const h = st.rec.p.hat || { v: 0 }; h.v = (h.v || 0) + 1; h.year = I().seasonEndYear(); h.me = true; st.rec.p.hat = h; }
    // deplasman golü
    if (g > 0 && rep.side === 1) st.stat.away = (st.stat.away || 0) + g;
    // --- kişisel
    const P = st.rec.p, rid = 'R' + st.run.rid;
    const pb = (k, v, ep) => { const b = bump(st, 'p', P, k, v, PRECM[k], ep); if (b) out.push(b); };
    if (!nat) { pb('sg', s.ss.goals, sEp); pb('sa', s.ss.assists, sEp); pb('motm', s.ss.motm, sEp); }
    if (g > 0) pb('mg', g, mEp);
    if (a > 0) pb('ma', a, mEp);
    if (mins.length) pb('fast', Math.min.apply(null, mins), mEp);
    if (st.run.score > 0) pb('streak', st.run.score, rid);
    if (st.run.unb > 0) pb('unb', st.run.unb, 'U' + (st.run.unb === 1 ? (st.run.uid = (st.run.uid || 0) + 1) : (st.run.uid || 0)));
    if (rep.rating) pb('rate', Math.round(rep.rating * 10) / 10, mEp);
    // --- kulüp
    if (!nat && s.club) {
      const cid = s.club, CRc = clubRecs(st, cid), cn = I().clubName(cid);
      if (!st.cnt || st.cnt.club !== cid || st.cnt.season !== s.season) st.cnt = { club: cid, season: s.season, goals: 0, assists: 0, apps: 0 };
      st.cnt.goals += g; st.cnt.assists += a; st.cnt.apps++;
      const T = st.tot[cid] = st.tot[cid] || { goals: 0, apps: 0, assists: 0 };
      T.goals += g; T.apps++; T.assists += a;
      const cb = (k, v, ep) => { const def = CREC.find(x => x.k === k); const b = bump(st, 'c', CRc, k, v, Object.assign({ match: k === 'mg' }, def), ep, cid); if (b) { b.subName = cn; out.push(b); } };
      cb('sg', st.cnt.goals, sEp); cb('sa', st.cnt.assists, sEp);
      if (g > 0) cb('mg', g, mEp);
      cb('all', T.goals, 'ALL'); cb('apps', T.apps, 'ALL');
      // --- lig
      if (lg) {
        const lid = I().club(cid).league, LR = leagueRecs(st, lid), ln = I().leagueName(lid);
        if (!st.lcnt || st.lcnt.league !== lid || st.lcnt.season !== s.season) st.lcnt = { league: lid, season: s.season, goals: 0 };
        st.lcnt.goals += g;
        const lb = (k, v, ep) => { const def = LREC.find(x => x.k === k); const b = bump(st, 'l', LR, k, v, Object.assign({ match: k === 'mg' }, def), ep, lid); if (b) { b.subName = ln; out.push(b); } };
        lb('sg', st.lcnt.goals, sEp);
        if (g > 0) lb('mg', g, mEp);
        if (st.run.lg > 0) lb('streak', st.run.lg, 'L' + st.run.lrid);
      }
    }
    // --- kilometre taşları
    const cg = careerGoals(s), apps = (s.cs ? s.cs.apps : 0) + (s.nat ? s.nat.caps : 0);
    for (const n of [25, 50, 100, 150, 200, 250, 300, 400, 500]) if (cg >= n && !st.miles['g' + n]) { st.miles['g' + n] = s.season; out.push({ scope: 'm', name: `Kariyerinde ${n}. gol`, val: n, def: { n: `${n}. gol` }, prev: null }); }
    for (const n of [100, 200, 300, 400, 500]) if (apps >= n && !st.miles['a' + n]) { st.miles['a' + n] = s.season; out.push({ scope: 'm', name: `${n}. resmi maç`, val: n, def: { n: `${n}. maç` }, prev: null }); }
    return out;
  }
  const REC_INTROS = [
    'Tarih yazıldı! {p} kayıtlara geçti.', 'İstatistikçiler arşivleri karıştırıyor: {p} bir rekoru daha devirdi.',
    'Spor yazarları aynı cümleyi kuruyor: {p} rekorlar kitabını yeniden yazıyor.', 'Tribünlerde pankart hazır: "{p} REKORLARIN ADAMI!"',
  ];
  function recordNews(st, list) {
    if (!list.length) return;
    const s = S(), big = list.filter(b => b.scope === 'c' || b.scope === 'l');
    const lines = list.map(b => `• ${SCOPE_N[b.scope]}${b.subName ? ' (' + b.subName + ')' : ''}: ${b.name} — ${fmtRec(b.def, b.val)}${b.prev != null ? ` (önceki: ${fmtRec(b.def, b.prev)}${b.prevWho ? ', ' + b.prevWho : ''}${b.prevYear && b.prevWho !== 'Sen' ? ', ' + b.prevYear : ''})` : ''}`);
    const title = big.length ? 'REKOR KIRILDI!' : list.every(b => b.scope === 'm') ? 'Kilometre taşı!' : 'Kişisel rekor!';
    I().msg('news', title, fill(pick(REC_INTROS), { p: s.p.name }) + '\n\n' + lines.join('\n'), { icon: big.length ? '📈' : list.every(b => b.scope === 'm') ? '🎯' : '⭐', fold: !big.length });
    if (big.length) s.p.fame = clamp(s.p.fame + 0.6 * big.length, 0, 100);
  }

  // ================================================================ SPONSORLAR
  function leagueTier() { const s = S(); if (!s.club) return 6; const lid = I().club(s.club).league; const l = CR.leagues().find(x => x.id === lid); return l ? l.tier : 5; }
  const r5 = (v) => Math.max(5, Math.round(v / 5) * 5);
  function expGoals() {
    const s = S(); const pos = s.p.pos; const o = I().ovr();
    const base = pos === 'FW' ? 7 : pos === 'MF' ? 4 : 1.5;
    const last = (s.hist || []).filter(h => h.season === s.season - 1).reduce((a, h) => a + h.goals, 0);
    return Math.max(2, Math.round(Math.max(base * (0.7 + (o - 50) / 50), last * 0.9)));
  }
  // sponsor ödemesi maaşa bağlı: kulüpsüzken kendi seviyendeki bir kulübün rotasyon maaşı esas alınır
  function refWage() {
    const s = S(), o = I().ovr();
    return s.contract && s.club ? s.contract.wage : Math.round(I().wageFor(o, 2, o) * 0.6);
  }
  const shareOf = (fame) => 0.04 + fame / 300;
  function mkOffer(st, b, renew) {
    const s = S(), fame = s.p.fame;
    let weekly = Math.max(10, refWage() * shareOf(fame) * b.mult) * (0.85 + rnd() * 0.3);
    if (renew) weekly *= 1.2;
    weekly = r5(weekly);
    const conds = [];
    if (b.wear) conds.push({ k: 'wear', slot: b.wear, item: b.item });
    const pool = ['goals', 'apps', 'post', 'rating', 'trophy'];
    if (s.p.pos !== 'FW') pool.push('assists');
    const n = ri(1, b.wear ? 2 : 3);
    for (const k of pool.sort(() => rnd() - 0.5).slice(0, n)) {
      if (k === 'goals') { const g = expGoals(); conds.push({ k, n: Math.max(3, Math.round(g * (1 + rnd() * 0.3))), bonus: r5(weekly * ri(6, 10)) }); }
      else if (k === 'assists') conds.push({ k, n: Math.max(3, Math.round((s.p.pos === 'MF' ? 5 : 2) * (0.8 + (o - 50) / 60))), bonus: r5(weekly * ri(5, 8)) });
      else if (k === 'apps') conds.push({ k, n: ri(12, 20), bonus: r5(weekly * ri(3, 5)) });
      else if (k === 'post') conds.push({ k, every: ri(6, 8) });
      else if (k === 'rating') conds.push({ k, v: [6.5, 6.6, 6.7, 6.8][ri(0, 3)] });
      else if (k === 'trophy') conds.push({ k, bonus: r5(weekly * ri(10, 16)) });
    }
    return { id: ++st.sp.nid, brand: b.id, weekly, bonus: r5(weekly * ri(4, 8)), seasons: renew ? 2 : ri(1, 3), conds, ttl: 4, mid: null, renew: !!renew };
  }
  function condText(c, of) {
    switch (c.k) {
      case 'wear': { const it = (COS[c.slot] || []).find(x => x.id === c.item) || {}; return c.slot === 'boot' ? `Her maçta ${it.name} kramponunu giy` : `Her maçta ${it.name} bilekliğini tak`; }
      case 'goals': return `Sezonda ${c.n} gol → +${M(c.bonus)}`;
      case 'assists': return `Sezonda ${c.n} asist → +${M(c.bonus)}`;
      case 'apps': return `Sezonda ${c.n} maça çık → +${M(c.bonus)}`;
      case 'trophy': return `Kaldırdığın her kupa → +${M(c.bonus)}`;
      case 'post': return `${c.every} haftada bir sosyal medya paylaşımı`;
      case 'rating': return `Sezon not ortalaman en az ${c.v.toFixed(1)}`;
    }
    return '';
  }
  const isDuty = (c) => c.k === 'wear' || c.k === 'post' || c.k === 'rating';
  function fineOf(c) { return r5(c.weekly * 3); }
  function offerBody(o) {
    const b = BRAND[o.brand];
    return `${b.name} (${b.catN}) seninle çalışmak istiyor. "${b.slogan || ''}"\n\n` +
      `Haftalık: ${M(o.weekly)} · İmza parası: ${M(o.bonus)} · Süre: ${o.seasons} sezon\n\nŞartlar:\n` + o.conds.map(c => '• ' + condText(c)).join('\n') +
      `\n\nİhlal başına ${M(r5(o.weekly * 3))} ceza; 3 ihlalde sözleşme feshedilir. Teklif 4 hafta geçerli.`;
  }
  function addOffer(st, b, renew) {
    const o = mkOffer(st, b, renew);
    const m = I().msg('agent', renew ? `${b.name}: uzatma teklifi` : `Sponsorluk teklifi: ${b.name}`, offerBody(o), { icon: '💼', choices: [{ t: '✍️ İmzala', fx: { money: o.bonus } }, { t: 'Reddet', fx: {} }] });
    o.mid = m.id;
    st.sp.offers.push(o);
    return o;
  }
  function findMsg(id) { const s = S(); return id ? s.inbox.find(x => x.id === id) : null; }
  function closeMsg(id, reply) { const m = findMsg(id); if (m && m.done == null) { m.done = 1; m.read = true; m.reply = reply; } }
  function activate(st, o, paid) {
    const s = S(), b = BRAND[o.brand];
    st.sp.offers = st.sp.offers.filter(x => x.id !== o.id);
    if (!paid) s.p.money += o.bonus;
    const c = Object.assign({}, o, { left: o.seasons, strikes: 0, earned: o.bonus, signed: { season: s.season, year: I().seasonEndYear() - 1 }, done: {}, doneSeason: s.season, posts: 0, post: null, postIn: 0, fineTot: 0 });
    for (const k of c.conds) if (k.k === 'post') c.postIn = k.every;
    st.sp.active.push(c);
    st.sp.earned += o.bonus;
    if (b.wear) { st.unl['sp:' + b.id] = 1; st.cos[b.wear] = b.item; }
    // aynı kategorideki / fazlalık teklifleri geri çek
    for (const x of st.sp.offers.slice()) {
      if (BRAND[x.brand].cat === b.cat || st.sp.active.length >= MAX_SPONSORS) { closeMsg(x.mid, 'Teklif geri çekildi.'); st.sp.offers = st.sp.offers.filter(y => y.id !== x.id); }
    }
    I().msg('agent', `${b.name} ile imza atıldı`, `${b.name} ailesine hoş geldin! İmza parası hesabına geçti.\n\nİmza parası: ${M(o.bonus)} · Haftalık: ${M(o.weekly)} · Süre: ${o.seasons} sezon` + (b.wear ? `\n\n${b.wear === 'boot' ? 'Kramponların' : 'Bilekliğin'} ${((COS[b.wear] || []).find(x => x.id === b.item) || {}).name} olarak güncellendi — maçlara bununla çık!` : ''), { icon: '🤝' });
    s.p.fame = clamp(s.p.fame + 0.8, 0, 100);
    checkUnlocks(st, true);
    return c;
  }
  function acceptOffer(st, id) {
    const o = st.sp.offers.find(x => x.id === id); if (!o) return { ok: false, msg: 'Teklif artık geçerli değil.' };
    const b = BRAND[o.brand];
    if (st.sp.active.length >= MAX_SPONSORS) return { ok: false, msg: `En fazla ${MAX_SPONSORS} sponsorla çalışabilirsin.` };
    if (st.sp.active.some(c => BRAND[c.brand].cat === b.cat)) return { ok: false, msg: 'Aynı kategoride zaten bir sponsorun var.' };
    const m = findMsg(o.mid); if (m && m.done == null) { m.done = 0; m.read = true; m.reply = `İmzalandı · Para +${M(o.bonus)}`; }
    activate(st, o, false);
    I().save();
    return { ok: true, msg: `${b.name} ile anlaştın! +${M(o.bonus)} imza parası.` };
  }
  function rejectOffer(st, id, why) {
    const o = st.sp.offers.find(x => x.id === id); if (!o) return { ok: false, msg: '' };
    closeMsg(o.mid, why || 'Teklif reddedildi.');
    st.sp.offers = st.sp.offers.filter(x => x.id !== id);
    st.sp.hist.push({ brand: o.brand, year: I().seasonEndYear() - 1, end: 'reddedildi', earned: 0 });
    I().save();
    return { ok: true, msg: `${BRAND[o.brand].name} teklifi reddedildi.` };
  }
  function endContract(st, c, why, quiet) {
    st.sp.active = st.sp.active.filter(x => x !== c);
    if (c.post) closeMsg(c.post.mid, 'Sözleşme sona erdi.');
    st.sp.hist.push({ brand: c.brand, year: I().seasonEndYear(), from: c.signed ? c.signed.year : null, end: why, earned: c.earned, strikes: c.strikes });
    if (st.sp.hist.length > 40) st.sp.hist.shift();
    if (!quiet) {
      const b = BRAND[c.brand];
      const T = { bitti: [`${b.name} ile sözleşmen sona erdi`, `${b.name} ile yollarınız ayrıldı. Toplam kazanç: ${M(c.earned)}. Teşekkürler ve başarılar dileklerini iletiyorlar.`, '📄'],
        fesih: [`${b.name} sözleşmeyi feshetti`, `Üç ihlal sonrası ${b.name} anlaşmayı tek taraflı feshetti. Basında "güvenilmez" yorumları dolaşıyor.`, '❌'],
        iptal: [`${b.name} ile anlaşma iptal edildi`, `Sözleşmeyi kendin feshettin; cayma bedelini ödedin. Kapı tamamen kapanmadı ama bir süre teklif bekleme.`, '✂️'] }[why] || [`${b.name}`, 'Sözleşme sona erdi.', '📄'];
      I().msg('agent', T[0], T[1], { icon: T[2], fold: why === 'bitti' });
    }
  }
  function strike(st, c, why) {
    const s = S(), b = BRAND[c.brand], fine = fineOf(c);
    c.strikes++; c.fineTot = (c.fineTot || 0) + fine; st.sp.fines += fine;
    s.p.money -= fine; s.p.fame = clamp(s.p.fame - 1, 0, 100);
    if (c.strikes >= 3) { s.p.fame = clamp(s.p.fame - 2, 0, 100); endContract(st, c, 'fesih'); st.sp.cool = 8; return; }
    I().msg('agent', `${b.name}: sözleşme ihlali (${c.strikes}/3)`, `${why}\n\nSözleşme gereği ${M(fine)} ceza kesildi. ${c.strikes === 2 ? 'Son uyarı: bir ihlal daha olursa anlaşma feshedilecek.' : 'Marka temsilcisi bir daha olmamasını rica ediyor.'}`, { icon: '⚠️' });
  }
  function payBonus(st, c, key, amount, text, rep) {
    const s = S(), b = BRAND[c.brand];
    s.p.money += amount; c.earned += amount; st.sp.earned += amount; st.sp.bonus += amount;
    I().msg('agent', `${b.name} bonusu: +${M(amount)}`, text, { icon: '💰', fold: true });
    if (rep) (rep.cxSponsor = rep.cxSponsor || []).push({ brand: b.name, amount, text: key });
  }
  // gelen kutusundan verilen cevapları işle (çekirdek answer() ödemeyi zaten yaptı)
  function syncInbox(st) {
    let ch = false; const s = S(); if (!s) return false;
    for (const o of st.sp.offers.slice()) {
      const m = findMsg(o.mid);
      if (!m) { st.sp.offers = st.sp.offers.filter(x => x !== o); ch = true; continue; }
      if (m.done === 0) {
        const b = BRAND[o.brand];
        if (st.sp.active.length >= MAX_SPONSORS || st.sp.active.some(c => BRAND[c.brand].cat === b.cat)) {
          s.p.money -= o.bonus; m.reply = 'İmzalanamadı: sponsor kotan dolu ya da kategori çakışıyor. Ödeme iade edildi.';
          st.sp.offers = st.sp.offers.filter(x => x !== o);
        } else activate(st, o, true);
        ch = true;
      } else if (m.done === 1) { st.sp.offers = st.sp.offers.filter(x => x !== o); st.sp.hist.push({ brand: o.brand, year: I().seasonEndYear() - 1, end: 'reddedildi', earned: 0 }); ch = true; }
    }
    for (const c of st.sp.active.slice()) {
      if (!c.post) continue;
      const m = findMsg(c.post.mid);
      if (!m) { c.post = null; continue; }
      const no = c.post.v === 2 ? 2 : 1;
      if (m.done != null && m.done !== no) { c.posts++; if (m.done === 1) c.celeb = true; c.post = null; ch = true; }
      else if (m.done === no) { c.post = null; strike(st, c, `${BRAND[c.brand].name} kampanya paylaşımını yapmayı reddettin.`); ch = true; }
    }
    return ch;
  }
  const POST_T = [
    '{b} yeni kampanyası için senden bir paylaşım bekliyor: "{s}" Hazırlanan fotoğraf ve metin hazır.',
    'Sosyal medya ekibi {b} için bir video çekti. Paylaşırsan takipçilerin artar, marka da memnun kalır.',
    '{b} hatırlatıyor: "Bu hafta bir paylaşım rica ediyoruz. Etiketimizi unutma!"',
  ];
  const POST_GAP = 4;
  function sponsorWeek(st, rep) {
    const s = S(); if (!s || s.phase !== 'season') return;
    syncInbox(st);
    // haftalık ödeme + paylaşımlar. Birden çok sponsor olsa da aynı anda tek paylaşım isteği gelir
    // ve iki istek arasında en az POST_GAP hafta olur.
    st.sp.postGap = Math.max(0, (st.sp.postGap || 0) - 1);
    let posting = st.sp.active.some(c => c.post);
    for (const c of st.sp.active.slice()) {
      s.p.money += c.weekly; c.earned += c.weekly; st.sp.earned += c.weekly;
      const pc = c.conds.find(k => k.k === 'post');
      if (pc) {
        if (c.post) { c.post.age++; if (c.post.age >= 3) { const mid = c.post.mid; c.post = null; closeMsg(mid, 'Süre doldu — paylaşım yapılmadı.'); strike(st, c, `${BRAND[c.brand].name} paylaşımını zamanında yapmadın.`); } }
        else if (c.postIn > 0) c.postIn--;
        if (!c.post && c.postIn <= 0 && !posting && !st.sp.postGap) {
          const b = BRAND[c.brand];
          const m = I().msg('agent', `${b.name}: paylaşım zamanı`, fill(pick(POST_T), { b: b.name, s: b.slogan || '' }) + `\n\nSeçeneklerin:\n• Kampanya çekimi: bu hafta çekime git\n• Golde marka sevinci: sıradaki golünde markanın sevincini yap → +${M(c.weekly * 2)}\n\nSon tarih: 3 hafta · Cevapsız kalırsa: ${M(fineOf(c))} ceza`,
            { icon: '📸', choices: [{ t: '📸 Kampanya çekimi', fx: { fame: 1, morale: 1 } }, { t: '🎉 Golde marka sevinci', fx: { morale: 2 } }, { t: 'Paylaşmayacağım', fx: { morale: 1 } }] });
          c.post = { mid: m.id, age: 0, v: 2 }; c.postIn = pc.every;
          posting = true; st.sp.postGap = POST_GAP;
        }
      }
    }
    // teklif süreleri
    for (const o of st.sp.offers.slice()) if (--o.ttl <= 0) rejectOffer(st, o.id, 'Teklifin süresi doldu.');
    // yeni teklif
    if (st.sp.cool > 0) { st.sp.cool--; return; }
    if (st.sp.active.length + st.sp.offers.length >= MAX_SPONSORS || st.sp.offers.length >= 2) return;
    const fame = s.p.fame;
    if (!s.club && fame < 10) return;
    const p = (0.035 + fame / 700 + (s.club ? [0, 0.04, 0.02, 0.01, 0, 0, 0][leagueTier()] || 0 : 0)) * (1 + (I().perkFx().offerMult || 0));
    if (rnd() > p) return;
    const used = new Set(st.sp.active.map(c => BRAND[c.brand].cat).concat(st.sp.offers.map(o => BRAND[o.brand].cat)));
    const recent = new Set(st.sp.hist.slice(-4).filter(h => h.end === 'fesih' || h.end === 'iptal').map(h => h.brand));
    const pool = BRANDS.filter(b => b.fame <= fame + 4 && !used.has(b.cat) && !recent.has(b.id));
    if (!pool.length) return;
    // ünlüysen büyük markalar öne çıksın
    pool.sort((a, b) => b.fame - a.fame);
    const b = rnd() < 0.6 ? pool[Math.floor(rnd() * Math.min(3, pool.length))] : pick(pool);
    addOffer(st, b, false);
    st.sp.cool = ri(2, 4);
  }
  function wearing(st, c) { const k = c.conds.find(x => x.k === 'wear'); return !k || st.cos[k.slot] === k.item; }
  function sponsorMatch(st, rep) {
    const s = S();
    for (const c of st.sp.active.slice()) {
      if (c.doneSeason !== s.season) { c.done = {}; c.doneSeason = s.season; }
      if (!wearing(st, c)) { const k = c.conds.find(x => x.k === 'wear'); const it = (COS[k.slot] || []).find(x => x.id === k.item) || {}; strike(st, c, `Maça ${it.name} ${k.slot === 'boot' ? 'kramponu' : 'bilekliği'} olmadan çıktın; marka temsilcisi tribündeydi.`); if (!st.sp.active.includes(c)) continue; }
      if (c.celeb && rep && rep.goals > 0) {
        c.celeb = false; s.p.fame = clamp(s.p.fame + 0.5, 0, 100);
        payBonus(st, c, 'sevinç', r5(c.weekly * 2), `Golden sonra ${BRAND[c.brand].name} sevincini yaptın; görüntüler her yerde. Marka ek primi yatırdı.`, rep);
      }
      for (const k of c.conds) {
        if (c.done[k.k]) continue;
        const cur = k.k === 'goals' ? s.ss.goals : k.k === 'assists' ? s.ss.assists : k.k === 'apps' ? s.ss.apps : null;
        if (cur != null && cur >= k.n) { c.done[k.k] = 1; payBonus(st, c, condText(k), k.bonus, `Sezon hedefini tutturdun: ${condText(k)}. ${BRAND[c.brand].name} sözünü tuttu ve bonusu yatırdı.`, rep); }
      }
    }
  }
  function sponsorSeasonEnd(st, cer) {
    const s = S(); const nT = (cer.trophies || []).length;
    cer.cxSponsor = [];
    for (const c of st.sp.active.slice()) {
      const tk = c.conds.find(k => k.k === 'trophy');
      if (tk && nT) { payBonus(st, c, 'kupa', tk.bonus * nT, `${nT} kupa kaldırdın! ${BRAND[c.brand].name} kupa bonusunu ödedi.`); cer.cxSponsor.push({ brand: BRAND[c.brand].name, amount: tk.bonus * nT }); }
      const rk = c.conds.find(k => k.k === 'rating');
      const avg = s.ss.apps ? s.ss.rsum / s.ss.apps : 0;
      if (rk && s.ss.apps >= 5 && avg < rk.v) strike(st, c, `Sezon ortalaman ${avg.toFixed(2)} oldu; sözleşmedeki ${rk.v.toFixed(1)} sınırının altında kaldın.`);
      if (!st.sp.active.includes(c)) continue;
      c.left--;
      if (c.left <= 0) {
        endContract(st, c, 'bitti');
        if (c.strikes === 0 && s.p.fame >= BRAND[c.brand].fame && cer.forced !== true) addOffer(st, BRAND[c.brand], true);
      }
    }
  }

  // ================================================================ KAPTANLIK
  function captainCheck(st) {
    const s = S(); if (!s.club || !s.contract) return;
    const T = st.tot[s.club] || { apps: 0 };
    const ok = (s.contract.role >= 4 && s.p.trust >= 62 && T.apps >= 10) || (T.apps >= 40 && s.p.trust >= 70 && s.contract.role >= 3) || (T.apps >= 90 && s.contract.role >= 2);
    st.capOf = st.capOf || {};
    // kaptanlık cx_journey'de: kıdem koşulu tutunca oraya bildirilir, pazubendi oradaki karara göre açılır
    const J = TP.CareerJourney;
    if (J?.makeCaptain) {
      // eski kayıt: bu kulüpte kaptanlık zaten duyurulduysa sessizce eşitle
      if ((ok || st.capOf[s.club]) && !J.captain()) J.makeCaptain(!!st.capOf[s.club]);
      if (J.captain() && !st.capOf[s.club]) { st.capOf[s.club] = s.season; st.captain = true; }
      return;
    }
    if (ok && !st.capOf[s.club]) {
      st.capOf[s.club] = s.season; st.captain = true;
      I().msg('club', 'Kaptanlık pazubendi senin!', `${I().clubName(s.club)} teknik heyeti ve oyuncular oy birliğiyle seni takım kaptanı seçti. Pazubendini Sevinç & Stil sekmesinden takabilirsin.`, { icon: '©️' });
      s.p.morale = clamp(s.p.morale + 6, 0, 100);
    }
  }

  // ================================================================ MAÇ İÇİ KOREOGRAFİ
  // R.fx koordinatları dünya (saha) koordinatlarıdır; golcü sim.players[pi].
  function fxAdd(R, o) { R.fx.add(Object.assign({ vx: 0, vy: 0, life: 40, max: 40, size: 3, color: '#fff', drag: 1, grav: 0 }, o)); }
  function steer(P, tx, ty, spd, k) {
    const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy);
    if (d < 6) { P.vx *= 0.75; P.vy *= 0.75; return true; }
    const s = Math.min(spd, d * 0.09 + 0.6);
    P.vx += (dx / d * s - P.vx) * (k || 0.18); P.vy += (dy / d * s - P.vy) * (k || 0.18);
    return d < 16;
  }
  function heartPts(cx, cy, sc, n) {
    const out = [];
    for (let i = 0; i < n; i++) { const t = i / n * TAU; const x = 16 * Math.pow(Math.sin(t), 3); const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); out.push([cx + x * sc, cy + y * sc]); }
    return out;
  }
  const CHOREO = {
    klasik(c) {
      const { R, P, t } = c;
      if (t < 50) steer(P, c.ax, c.ay, 4.5);
      else { P.vx *= 0.85; P.vy *= 0.85; }
      if (t === 55 || t === 95 || t === 135) {
        R.fx.burst(P.x, P.y, 22, { speed: 4.5, color: [c.col1, c.col2, '#ffd23f', '#fff'], life: 46, size: 3, shape: 'r', drag: 0.93, vz: 5 });
        R.fx.ring(P.x, P.y, 8, 60, 22, '#ffd23f', 5);
        R.fx.text(P.x, P.y - 34, pick(['EVET!', 'GOOL!', 'HADİ!', 'İŞTE BU!']), '#ffd23f', 24);
        R.shakeBy && R.shakeBy(3);
      }
    },
    ucak(c) {
      const { R, P, t } = c;
      const fwd = c.dirTo(0, 0), ang = Math.atan2(fwd[1], fwd[0]) + Math.sin(t * 0.07) * 0.9;
      if (t < 200) { P.vx += (Math.cos(ang) * 4.2 - P.vx) * 0.12; P.vy += (Math.sin(ang) * 4.2 - P.vy) * 0.12; c.keepIn(); }
      else { P.vx *= 0.9; P.vy *= 0.9; }
      if (t < 205 && t % 2 === 0) {
        const sp = Math.hypot(P.vx, P.vy) || 1, nx = -P.vy / sp, ny = P.vx / sp, w = P.r + 12;
        for (const sg of [-1, 1]) fxAdd(R, { x: P.x + nx * w * sg - P.vx * 2, y: P.y + ny * w * sg - P.vy * 2, life: 70, max: 70, size: 2.6, color: 'rgba(255,255,255,0.85)', shape: 'g' });
      }
      if (t === 20) R.fx.text(P.x, P.y - 40, '✈️', '#fff', 34);
      if (t === 205) { R.fx.ring(P.x, P.y, 10, 80, 26, '#cfe8ff', 6); R.fx.text(P.x, P.y - 36, 'İNİŞ!', '#cfe8ff', 22); }
    },
    diz(c) {
      const { R, P, t } = c;
      if (!c.tgt) { const s = Math.sign(P.y || 1); c.tgt = [c.ax * 0.98, s * (TP.C.FH - 30)]; }
      if (t < 60) steer(P, c.tgt[0], c.tgt[1], 5.2, 0.2);
      else if (t < 120) {
        if (t === 60) { const d = c.dirTo(c.tgt[0], c.tgt[1]); P.vx = d[0] * 6.4; P.vy = d[1] * 6.4; R.fx.text(P.x, P.y - 30, 'KAYIŞ!', '#c7f464', 20); }
        P.vx *= 0.975; P.vy *= 0.975; c.keepIn();
        if (t % 2 === 0) {
          fxAdd(R, { x: P.x - P.vx * 3, y: P.y - P.vy * 3 + (rnd() - 0.5) * 10, life: 90, max: 90, size: 3, color: pick(['#3c7a2a', '#4f8f35', '#6b4f2a']), shape: 'r', rot: rnd() * 6 });
          R.fx.burst(P.x, P.y, 2, { dir: Math.atan2(-P.vy, -P.vx), spread: 1.2, speed: 2.5, color: ['#cfe8a9', '#86c06c', '#a0855b'], life: 24, size: 2, vz: 2 });
        }
      } else { P.vx *= 0.8; P.vy *= 0.8; }
      if (t === 122) { R.fx.ring(P.x, P.y, 10, 90, 26, '#c7f464', 6); R.fx.burst(P.x, P.y, 26, { speed: 5, color: [c.col1, c.col2, '#fff'], life: 40, size: 3, shape: 'r', vz: 5 }); R.shakeBy && R.shakeBy(6); }
    },
    kalp(c) {
      const { R, P, t } = c;
      P.vx *= 0.86; P.vy *= 0.86;
      const big = (sc, n, life) => { for (const [x, y] of heartPts(P.x, P.y - 56, sc, n)) fxAdd(R, { x, y, vy: -0.32, life, max: life, size: 3.2, color: pick(['#ff4d6d', '#ff8fab', '#ff2e63']) }); };
      if (t === 30) big(2.2, 44, 130);
      if (t === 80) big(1.3, 30, 100);
      if (t === 120) big(3.2, 56, 120);
      if (t === 40) R.fx.text(P.x, P.y - 30, '❤️', '#ff5d8f', 30);
      if (t === 170) R.fx.burst(P.x, P.y - 60, 40, { speed: 4, color: ['#ff4d6d', '#ff8fab', '#fff'], life: 40, size: 2.6, drag: 0.93 });
    },
    sus(c) {
      const { R, P, t } = c;
      if (t < 30) steer(P, P.x + (c.towards[0]) * 30, P.y + c.towards[1] * 30, 2.5); else { P.vx *= 0.8; P.vy *= 0.8; }
      if (t === 35 || t === 65 || t === 95) R.fx.ring(P.x, P.y, 170, 14, 34, 'rgba(255,255,255,0.9)', 3);
      if (t > 30 && t < 120 && t % 3 === 0) { const a = rnd() * TAU, r = 150; fxAdd(R, { x: P.x + Math.cos(a) * r, y: P.y + Math.sin(a) * r, vx: -Math.cos(a) * 3.2, vy: -Math.sin(a) * 3.2, life: 44, max: 44, size: 2.2, color: 'rgba(220,230,255,0.8)', drag: 1 }); }
      if (t === 50) R.fx.text(P.x, P.y - 34, 'ŞŞŞŞT…', '#e8f1ff', 26);
      if (t === 60 && c.ctx.A && c.ctx.A.whistle) { /* tribün sessizliği: ses efektini zorlamıyoruz */ }
      if (t === 60) { if (typeof R.hype === 'number') R.hype = 0.05; }
    },
    robot(c) {
      const { R, P, t } = c;
      const ph = Math.floor(t / 22), inStep = (t % 22) < 11;
      const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]], d = dirs[ph % 4];
      if (inStep && t < 200) { P.vx = d[0] * 2.6; P.vy = d[1] * 2.6; } else { P.vx = 0; P.vy = 0; }
      c.keepIn();
      if (t % 22 === 11 && t < 210) {
        R.fx.burst(P.x, P.y, 10, { speed: 2.4, color: ['#7fd1ff', '#c0c0c0', '#fff'], life: 22, size: 2.4, shape: 'r' });
        R.fx.text(P.x, P.y - 30, ['BİP', 'BOP', 'BZZT', 'GOL.EXE'][ph % 4], '#7fd1ff', 16);
      }
      if (t === 8) R.fx.text(P.x, P.y - 44, '🤖', '#fff', 30);
    },
    griddy(c) {
      const { R, P, t } = c;
      if (t < 200) {
        const beat = Math.floor(t / 9), side = beat % 2 ? 1 : -1;
        const fw = c.dirTo(c.ax * 0.5, 0);
        P.vx = side * fw[1] * 1.6 + fw[0] * 0.55; P.vy = -side * fw[0] * 1.6 + fw[1] * 0.55; // ritmik yan yan sekme, hafif ileri
        if (t % 9 === 0) R.fx.burst(P.x, P.y + P.r * 0.6, 5, { speed: 1.6, color: ['#c7f464', '#8a6d3b', '#fff'], life: 16, size: 2, shape: 'r' });
        if (t % 18 === 4) R.fx.text(P.x + side * 24, P.y - 30, pick(['♪', '♫', '♬']), '#7cf0a8', 18);
      } else { P.vx *= 0.8; P.vy *= 0.8; }
      if (t === 6) R.fx.text(P.x, P.y - 44, '🕺', '#fff', 30);
      if (t === 206) { R.fx.text(P.x, P.y - 40, '👓 GRİDDY!', '#7cf0a8', 24); R.fx.ring(P.x, P.y, 8, 64, 22, '#7cf0a8', 5); }
      c.keepIn();
    },
    takla(c) {
      const { R, P, t } = c;
      const flip = (t0) => {
        if (t === t0) { const d = c.dirTo(c.ax * 0.6, 0); P.vx = d[0] * 6.5; P.vy = d[1] * 6.5; P.fly = 34; R.fx.ring(P.x, P.y, 6, 50, 18, '#ffb703', 5); }
        if (t === t0 + 36) { R.fx.burst(P.x, P.y, 26, { speed: 5, color: ['#ffb703', '#fff', c.col1], life: 34, size: 3, shape: 'r', vz: 4 }); R.fx.ring(P.x, P.y, 10, 74, 22, '#fff', 6); R.shakeBy && R.shakeBy(5); }
      };
      if (t < 24) steer(P, P.x + c.towards[0] * 40, P.y + c.towards[1] * 40, 4);
      flip(26); flip(110);
      if (t === 64) R.fx.text(P.x, P.y - 34, 'TAKLA!', '#ffb703', 24);
      if (t === 148) R.fx.text(P.x, P.y - 34, 'ÇİFT TAKLA!', '#ffb703', 26);
      if (t > 150) { P.vx *= 0.85; P.vy *= 0.85; }
      c.keepIn();
    },
    direk(c) {
      const { R, P, t } = c;
      if (!c.post) { const gy = TP.C.GH * (P.y >= 0 ? 1 : -1); c.post = [c.ax, gy]; }
      const tx = c.post[0] - Math.sign(c.post[0]) * (P.r + 10), ty = c.post[1];
      if (!c.hit) {
        const near = steer(P, tx, ty, 5.4, 0.22);
        if (near || t > 130) {
          c.hit = t;
          R.fx.burst(c.post[0], c.post[1], 30, { speed: 6, color: ['#fff', '#e0e0e0', '#ffd23f'], life: 30, size: 2.8 });
          R.fx.ring(c.post[0], c.post[1], 6, 70, 22, '#fff', 7);
          R.fx.text(c.post[0] - Math.sign(c.post[0]) * 30, c.post[1] - 30, 'GÜM!', '#fff', 28);
          R.shakeBy && R.shakeBy(14);
          if (R.netWobble) R.netWobble[c.post[0] > 0 ? 1 : 0] = [18, c.post[1], 0];
          if (c.ctx.A && c.ctx.A.post) try { c.ctx.A.post(6); } catch (e) {}
          P.vx = -Math.sign(c.post[0]) * 2.5; P.vy = 0;
        }
      } else {
        P.vx *= 0.88; P.vy *= 0.88;
        if (t === c.hit + 40) R.fx.text(P.x, P.y - 36, 'TEŞEKKÜRLER DİREK', '#fff', 18);
        if (t === c.hit + 12 || t === c.hit + 24) R.fx.burst(c.post[0], c.post[1], 8, { speed: 3, color: ['#fff', '#ddd'], life: 18, size: 2 });
      }
    },
    taraftar(c) {
      const { R, P, t } = c;
      if (!c.side) { c.side = P.y >= 0 ? 1 : -1; c.tgt = [clamp(P.x * 0.85, -TP.C.FW + 60, TP.C.FW - 60), c.side * (TP.C.FH - 24)]; }
      if (!c.arr) { if (steer(P, c.tgt[0], c.tgt[1], 5.2, 0.2) || t > 120) c.arr = t; }
      else {
        P.vx *= 0.85; P.vy *= 0.85;
        const k = t - c.arr;
        if (k === 1) { R.fx.ring(P.x, P.y, 10, 100, 26, '#ffd23f', 6); R.fx.text(P.x, P.y - 34 * c.side, 'TRİBÜNLER AYAKTA!', '#ffd23f', 20); if (typeof R.hype === 'number') R.hype = 1; R.shakeBy && R.shakeBy(6); }
        if (k < 90 && k % 4 === 0) for (let i = 0; i < 4; i++) fxAdd(R, { x: P.x + (rnd() - 0.5) * 260, y: c.side * (TP.C.FH + 30 + rnd() * 20), vx: (rnd() - 0.5) * 1.5, vy: -c.side * (2 + rnd() * 2.5), drag: 0.97, life: 70, max: 70, size: 3, shape: 'r', rot: rnd() * 6, vr: 0.3, color: pick([c.col1, c.col2, '#ffd23f', '#fff']) });
        if (k === 60) R.fx.text(P.x, P.y - 30 * c.side, '👂 DUYAMIYORUM!', '#fff', 18);
      }
    },
    selam(c) {
      const { R, P, t, mates } = c;
      P.vx *= 0.8; P.vy *= 0.8;
      mates.forEach((m, i) => { const sgn = i % 2 ? -1 : 1, k = Math.floor(i / 2) + 1; if (t < 180) steer(m, P.x - c.towards[0] * 6, P.y + sgn * k * (P.r * 2 + 8), 4, 0.15); });
      if (t === 20) R.fx.text(P.x, P.y - 40, '🫡', '#fff', 32);
      if (t === 40 || t === 80 || t === 120) {
        R.fx.ring(P.x, P.y, 10, 70, 24, c.col1, 6);
        R.fx.burst(P.x, P.y, 16, { speed: 3.5, color: ['#ffd23f', '#fff', c.col1], life: 30, size: 3, shape: 'r' });
      }
      if (t === 100) R.fx.text(P.x, P.y - 34, 'SELAM DUR!', '#fff', 20);
    },
    kupa(c) {
      const { R, P, t } = c;
      P.vx *= 0.82; P.vy *= 0.82;
      if (t > 25 && t < 150 && t % 4 === 0) R.fx.burst(P.x, P.y - 6, 4, { dir: -Math.PI / 2, spread: 1.4, speed: 3.6, color: ['#ffd23f', '#ffe08a', '#fff3b0', '#d4a017'], life: 60, size: 2.6, shape: 'r', vz: 7, drag: 0.97 });
      if (t === 30) { R.fx.ring(P.x, P.y, 6, 80, 26, '#ffd23f', 7); R.fx.text(P.x, P.y - 44, '🏆', '#ffd23f', 36); }
      if (t === 110) R.fx.text(P.x, P.y - 34, 'ŞAMPİYON!', '#ffd23f', 24);
    },
    halay(c) {
      const { R, P, t, mates } = c;
      P.vx *= 0.8; P.vy *= 0.8;
      const n = mates.length + 1, rad = P.r * 3.1;
      mates.forEach((m, i) => { const a = t * 0.03 + (i + 1) / n * TAU; if (t < 230) steer(m, P.x + Math.cos(a) * rad, P.y + Math.sin(a) * rad, 4.6, 0.25); });
      if (t % 30 === 0 && t > 0 && t < 220) { R.fx.text(P.x, P.y - 34, pick(['HOP!', 'HOP HOP!', '♪', 'HALAY!']), '#ff4d6d', 18); R.fx.ring(P.x, P.y, rad - 6, rad + 14, 14, 'rgba(255,255,255,0.7)', 3); }
      if (t % 3 === 0 && t < 220) fxAdd(R, { x: P.x + Math.cos(t * 0.2) * (P.r + 6), y: P.y - P.r - 6 + Math.sin(t * 0.3) * 4, life: 16, max: 16, size: 3.4, color: '#e30a17', shape: 'r', rot: t * 0.3 });
      if (t === 10) R.fx.text(P.x, P.y - 44, '🎶', '#fff', 30);
    },
    kral(c) {
      const { R, P, t } = c;
      P.vx *= 0.82; P.vy *= 0.82;
      if (t === 20) R.fx.ring(P.x, P.y, 120, 14, 50, '#ffd23f', 5);
      if (t === 40) R.fx.ring(P.x, P.y, 90, 18, 40, '#ffe08a', 4);
      if (t === 70) { R.fx.text(P.x, P.y - 40, '👑', '#ffd23f', 40); R.fx.burst(P.x, P.y - 24, 30, { speed: 4, color: ['#ffd23f', '#fff', '#ffe08a'], life: 40, size: 2.4 }); R.shakeBy && R.shakeBy(4); }
      if (t > 70 && t < 160 && t % 6 === 0) fxAdd(R, { x: P.x + (rnd() - 0.5) * 60, y: P.y - 30 - rnd() * 30, vy: -0.4, life: 30, max: 30, size: 2, color: '#fff3b0', shape: 'g' });
      if (t === 130) R.fx.text(P.x, P.y - 34, 'KRAL!', '#ffd23f', 24);
    },
    buz(c) {
      const { R, P, t } = c;
      P.vx *= 0.7; P.vy *= 0.7;
      if (t === 20 || t === 70) R.fx.ring(P.x, P.y, 70, 16, 30, '#bfe9ff', 5);
      if (t > 20 && t < 170 && t % 5 === 0) { const a = rnd() * TAU, r = P.r + 8 + rnd() * 26; fxAdd(R, { x: P.x + Math.cos(a) * r, y: P.y + Math.sin(a) * r, vy: 0.2, life: 50, max: 50, size: 2.4, color: pick(['#e8f7ff', '#9fd8ff', '#ffffff']), shape: 'r', rot: rnd() * 6, vr: 0.05 }); }
      if (t === 30) R.fx.text(P.x, P.y - 40, '❄️', '#bfe9ff', 32);
      if (t === 110) R.fx.text(P.x, P.y - 34, 'BUZ GİBİ', '#bfe9ff', 22);
    },
    okcu(c) {
      const { R, P, t } = c;
      P.vx *= 0.8; P.vy *= 0.8;
      if (t === 25) R.fx.ring(P.x, P.y, 4, 30, 30, '#ffe08a', 3);
      if (t === 60) {
        c.arrow = { x: P.x, y: P.y, vx: c.towards[0] * 0.2, vy: -9 };
        R.fx.text(P.x, P.y - 30, '🏹', '#ffe08a', 28);
      }
      if (c.arrow && t < 100) {
        const a = c.arrow; a.x += a.vx * 2; a.y += a.vy * 2;
        R.fx.add({ x: a.x, y: a.y, vx: a.vx * 1.6, vy: a.vy * 1.6, life: 10, max: 10, size: 3, color: '#ffe08a', shape: 'l', drag: 0.8, grav: 0, rot: 0, vr: 0, z: 0, vz: 0 });
        if (t === 99) { R.fx.ring(a.x, a.y, 4, 40, 22, '#ff4d6d', 4); R.fx.ring(a.x, a.y, 4, 24, 22, '#fff', 3); R.fx.burst(a.x, a.y, 20, { speed: 4, color: ['#ffe08a', '#ff4d6d', '#fff'], life: 30, size: 2.4 }); R.fx.text(a.x, a.y - 20, 'ON İKİDEN!', '#ffe08a', 18); }
      }
    },
  };
  function celLine(id, name) { const c = CEL[id]; return fill(pick(c.lines), { n: name }); }
  function banner(cel, who, show) {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('cxstyleCel');
    if (!el) { el = document.createElement('div'); el.id = 'cxstyleCel'; el.className = 'cxstyle-celban'; document.body.appendChild(el); }
    if (!show) { el.classList.remove('show'); return; }
    el.style.setProperty('--cc', cel.col);
    el.innerHTML = `<span class="cxstyle-celban-ic">${cel.icon}</span><span class="cxstyle-celban-tx"><small>GOL SEVİNCİ · ${escH(who)}</small><b>${escH(cel.name.toUpperCase())}</b></span>`;
    TP.Icons.paint(el);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function chooseCel(st) {
    if (st.random) { const o = openCels(st); if (o.length) return pick(o).id; }
    return celOpen(st.cel, st) ? st.cel : 'klasik';
  }
  function installMatch(spec, st) {
    let live = null;
    const addHook = CR.addHook;
    const meName = () => { const s = S(); return s ? s.p.name : 'Oyuncu'; };
    addHook(spec, 'onEvent', (ctx, e) => {
      if (!e || e.k !== 'goal') return;
      const d = ctx.data.cxstyle = ctx.data.cxstyle || { mins: [], cels: [] };
      if (e.pi !== ctx.meIdx || e.own || e.team !== ctx.side) return;
      const sim = ctx.sim; if (!sim) return;
      const total = spec.time || 180, el = Math.max(0, total - Math.max(0, sim.timeLeft) / 60);
      const sub = !!spec.startScore;
      let min = sub ? 60 + Math.ceil(el / total * 30) : Math.ceil(el / total * 90);
      if (sim.overtime || sim.timeLeft < 0) min = 90 + Math.min(30, Math.ceil(Math.abs(sim.timeLeft || 0) / 60 / total * 90) || 1);
      d.mins.push(clamp(min, 1, 120));
      const id = chooseCel(st); d.cels.push(id);
      const P = sim.players[e.pi]; if (!P) return;
      const ch = (spec.home && spec.away) ? (ctx.side === 0 ? spec.home : spec.away) : { c1: '#fff', c2: '#000' };
      const C = TP.C || { FW: 420, FH: 200, GH: 66 };
      const ax = (e.team === 0 ? 1 : -1) * C.FW; // gol atılan kale
      const mates = sim.players.filter(p => p.team === P.team && p.i !== P.i && p.i !== ctx.meIdx2);
      const towards = (() => { const dx = -Math.sign(ax), d = [dx, 0]; return d; })();
      live = { id, t: 0, pi: e.pi, ctx, R: ctx.R, P, mates, ax, ay: P.y * 0.6, col1: ch.c1 || '#fff', col2: ch.c2 || '#000', towards,
        dirTo(x, y) { const dx = x - this.P.x, dy = y - this.P.y, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; },
        keepIn() { const p = this.P, mx = C.FW - p.r - 6, my = C.FH - p.r - 6; if (p.x > mx && p.vx > 0) p.vx *= -0.4; if (p.x < -mx && p.vx < 0) p.vx *= -0.4; if (p.y > my && p.vy > 0) p.vy *= -0.4; if (p.y < -my && p.vy < 0) p.vy *= -0.4; } };
      live.ax = ax * 0.82; // varsayılan koşu hedefi (köşe yönü)
      if (id === 'diz' || id === 'direk') live.ax = ax;
      st.used[id] = (st.used[id] || 0) + 1;
      setTimeout(() => {
        if (!live || live.id !== id) return;
        const kit = Object.assign({}, meChar(), { c1: ch.c1 || '#fff', c2: ch.c2 || '#000', pattern: ch.pattern || 'duz' });
        const ok = playCut(kit, id, { who: meName(), cos: { boot: st.cos.boot, band: st.cos.band, arm: st.cos.arm }, st, crowd: [ch.c1 || '#fff', ch.c2 || '#000', '#2c3e50', '#f4d35e', '#e9ecef'] });
        if (!ok) banner(CEL[id], meName(), true);
      }, 380);
    });
    addHook(spec, 'onTick', (ctx) => {
      if (!live) return;
      const sim = ctx.sim;
      if (!sim || sim.phase !== 'goal' || live.t > 295) { live = null; banner(null, '', false); return; }
      live.t++;
      try { CHOREO[live.id](live); } catch (err) { live = null; throw err; }
      if (live && live.t === 150) ctx.centerText(CEL[live.id].ct, 1500, true);
      if (live && live.t === 80) ctx.spiker(celLine(live.id, meName()), 3200, true);
    });
    addHook(spec, 'onEnd', () => { live = null; banner(null, '', false); });
  }

  // ================================================================ EKLENTİ
  CR.use({
    id: 'style',
    // aktif sponsorların ürün hediyeleri yaşam tarzı etkilerine eklenir
    perkFx(st) {
      const fx = {};
      for (const c of (st && st.sp && st.sp.active) || []) { const g = BRAND[c.brand] && BRAND[c.brand].gift; if (g) for (const k in g.fx) fx[k] = (fx[k] || 0) + g.fx[k]; }
      return fx;
    },
    init(s, st) { ensure(st); checkUnlocks(st, true); },
    newCareer(s, st) { ensure(st); checkUnlocks(st, true); },
    spec(spec, u, st) { ensure(st); if (spec && !spec.drill && !spec.spectate) installMatch(spec, st); return spec; },
    match(rep, info, st) {
      ensure(st);
      const list = recordsAfterMatch(st, rep);
      if (list.length) { logBroken(st, list); recordNews(st, list); }
      rep.cxRecords = list;
      const ex = rep.ext && rep.ext.cxstyle; if (ex && ex.cels && ex.cels.length) rep.cxCels = ex.cels.slice();
      sponsorMatch(st, rep);
      checkUnlocks(st, false);
    },
    week(rep, st) {
      ensure(st);
      sponsorWeek(st, rep);
      captainCheck(st);
      checkUnlocks(st, false);
    },
    seasonEnd(cer, st) {
      ensure(st);
      sponsorSeasonEnd(st, cer);
      cer.cxRecords = st.log.filter(l => l.season === cer.season);
      checkUnlocks(st, false);
    },
    retire(sum, st) {
      ensure(st);
      for (const c of st.sp.active.slice()) endContract(st, c, 'bitti', true);
      for (const o of st.sp.offers.slice()) rejectOffer(st, o.id, 'Futbolu bıraktın.');
    },
    summary(sum, st) {
      ensure(st);
      sum.cxStyle = { earned: st.sp.earned, recs: st.log.length, fav: Object.keys(st.used).sort((a, b) => st.used[b] - st.used[a])[0] || null };
    },
  });

  // dışarıya küçük bir API (test & diğer eklentiler için)
  const API = TP.CareerStyle = {
    CELS, BOOTS, BANDS, ARMS, BRANDS, PREC, CREC, LREC,
    st: () => ensure(),
    open: (id) => { const st = ensure(); return st ? celOpen(id, st) : false; },
    select(id) { const st = ensure(); if (!st || !celOpen(id, st)) return { ok: false, msg: 'Bu sevinç henüz kilitli.' }; st.cel = id; st.random = false; I().save(); return { ok: true, msg: `Gol sevincin artık: ${CEL[id].icon} ${CEL[id].name}` }; },
    buyCel(id) {
      const st = ensure(), s = S(), c = CEL[id]; if (!c || c.req.k !== 'buy') return { ok: false, msg: 'Satın alınamaz.' };
      if (st.unl['cel:' + id]) return { ok: false, msg: 'Zaten senin.' };
      if (s.p.money < c.req.n) return { ok: false, msg: 'Yeterli paran yok.' };
      s.p.money -= c.req.n; st.unl['cel:' + id] = 1; st.seen[id] = 1; st.cel = id; st.random = false; I().save();
      return { ok: true, msg: `${c.icon} ${c.name} senin! Bir sonraki golünde göster.` };
    },
    setCos(slot, id) {
      const st = ensure(), s = S(); const it = (COS[slot] || []).find(x => x.id === id); if (!it) return { ok: false, msg: '' };
      if (!cosOpen(slot, id, st)) {
        if (it.req.k === 'buy') {
          if (s.p.money < it.req.n) return { ok: false, msg: `${it.name}: ${M(it.req.n)} gerekiyor.` };
          s.p.money -= it.req.n; st.unl[slot + ':' + id] = 1; st.cseen[slot + ':' + id] = 1;
        } else return { ok: false, msg: `${it.name} kilitli: ${reqText(it.req)}.` };
      }
      st.cos[slot] = id; I().save();
      const warn = st.sp.active.find(c => c.conds.some(k => k.k === 'wear' && k.slot === slot && k.item !== id));
      return { ok: true, msg: warn ? `⚠ ${BRAND[warn.brand].name} sözleşmen bunu istemiyor — maça böyle çıkarsan ceza alırsın!` : `${it.name} kuşanıldı.` };
    },
    toggleRandom() { const st = ensure(); st.random = !st.random; I().save(); return st.random; },
    acceptSponsor: (id) => acceptOffer(ensure(), id),
    rejectSponsor: (id) => rejectOffer(ensure(), id),
    cancelSponsor(id) {
      const st = ensure(), s = S(); const c = st.sp.active.find(x => x.id === id); if (!c) return { ok: false, msg: '' };
      const fee = c.bonus; s.p.money -= fee; st.sp.fines += fee; s.p.fame = clamp(s.p.fame - 1, 0, 100);
      endContract(st, c, 'iptal'); st.sp.cool = 6; I().save();
      return { ok: true, msg: `${BRAND[c.brand].name} sözleşmesi feshedildi · cayma bedeli ${M(fee)}` };
    },
    sync() { const st = ensure(); return st ? syncInbox(st) : false; },
    // haftalık sponsor geliri (Yaşam Tarzı özeti için)
    weekly() { const st = ensure(); return st ? st.sp.active.reduce((a, c) => a + c.weekly, 0) : 0; },
    refWage, shareOf,
    // test yardımcısı
    _force: { offer(brandId) { const st = ensure(); return addOffer(st, BRAND[brandId] || BRANDS[0], false); }, choreo: CHOREO },
    reqText, condText, fmtRec, CEL, BRAND, COS, COS_N, isOpen, reqCur, reqN, clubRecs, leagueRecs, SCOPE_N, wearing,
  };

  // =====================================================================================================
  //                                              ARAYÜZ
  // =====================================================================================================
  if (typeof document === 'undefined' || !TP.CareerUI || !TP.CareerUI.ext) return;
  const UIx = TP.CareerUI.ext, H = TP.CareerUI.h, esc = H.esc;
  const ui = { cel: null, celFilter: 'open', spSel: null, recTab: 'p', troSel: null };
  const rerender = () => TP.CareerUI.render();
  const toast = (m, ms) => TP.CareerUI.toast(m, ms);
  const sfx = (ok) => { try { const A = TP.Audio; if (A) ok ? A.uiOk() : A.ui(); } catch (e) {} };

  // ---------------------------------------------------------------- stil
  const CSS = `
#careerScreen .cxstyle-pv { position: relative; border-radius: 12px; overflow: hidden; border: 1px solid var(--ka-line); background: #0a3b36; }
#careerScreen .cxstyle-pv canvas { display: block; width: 100%; height: 270px; }
#careerScreen .cxstyle-filters { margin-bottom: 10px; }
#careerScreen .cxstyle-pv-name { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-top: 12px; }
#careerScreen .cxstyle-pv-name h2 { margin: 0; font-size: 28px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; line-height: 1; }
#careerScreen .cxstyle-pv-name p { margin: 6px 0 0; color: var(--ka-dim); font-size: 14px; }
#careerScreen .cxstyle-list { display: flex; flex-direction: column; max-height: 520px; overflow-y: auto; scrollbar-width: thin; }
#careerScreen .cxstyle-row { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 10px; background: none; color: var(--ka-ink); border: 1px solid transparent; border-top-color: var(--ka-line); border-radius: 0; text-align: left; cursor: pointer; font: inherit; }
#careerScreen .cxstyle-row:first-child { border-top-color: transparent; }
#careerScreen .cxstyle-row:hover { background: rgba(var(--ka-wrgb),0.06); }
#careerScreen .cxstyle-row.sel { background: rgba(var(--ka-wrgb),0.14); border: 1px solid rgba(var(--ka-wrgb),0.5); border-radius: 10px; }
#careerScreen .cxstyle-row .ic { font-size: 22px; text-align: center; }
#careerScreen .cxstyle-row.lock .ic { filter: grayscale(1); opacity: .45; }
#careerScreen .cxstyle-row .tx { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
#careerScreen .cxstyle-row .tx b { font-weight: 800; font-size: 14px; }
#careerScreen .cxstyle-row .tx small { color: var(--ka-dim); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#careerScreen .cxstyle-row .ka-bar { height: 4px; margin-top: 2px; }
#careerScreen .cxstyle-cos { display: grid; grid-template-columns: 1fr; gap: 6px; }
#careerScreen .cxstyle-cosrow { display: grid; grid-template-columns: 150px minmax(0,1fr); gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid var(--ka-line); }
#careerScreen .cxstyle-cosrow:first-child { border-top: 0; }
#careerScreen .cxstyle-cosrow > span { font-size: 11px; font-weight: 900; letter-spacing: 1.6px; text-transform: uppercase; color: var(--ka-dim); }
#careerScreen .cxstyle-sws { display: flex; gap: 8px; flex-wrap: wrap; }
#careerScreen .cxstyle-sw { position: relative; width: 40px; height: 40px; border-radius: 10px; border: 1px solid var(--ka-line2); background: rgba(var(--ka-wrgb),0.05); cursor: pointer; padding: 0; display: flex; align-items: center; justify-content: center; }
#careerScreen .cxstyle-sw i { display: block; width: 24px; height: 14px; border-radius: 7px 9px 4px 4px; border: 2px solid rgba(10,14,20,0.9); }
#careerScreen .cxstyle-sw.band i { width: 22px; height: 12px; border-radius: 4px; }
#careerScreen .cxstyle-sw.arm i { width: 24px; height: 12px; border-radius: 3px; font-style: normal; font-size: 9px; font-weight: 900; line-height: 8px; text-align: center; }
#careerScreen .cxstyle-sw.none i { border-style: dashed; border-color: var(--ka-line2); }
#careerScreen .cxstyle-sw.on { background: rgba(var(--ka-wrgb),0.14); border: 1px solid rgba(var(--ka-wrgb),0.75); }
#careerScreen .cxstyle-sw.lock { opacity: .4; }
#careerScreen .cxstyle-sw.lock::after { content: '🔒'; position: absolute; right: -4px; bottom: -4px; font-size: 11px; }
#careerScreen .cxstyle-note { color: var(--ka-dim2); font-size: 12px; margin-top: 8px; }
/* sponsorlar */
#careerScreen .cxstyle-logo { flex: none; width: 58px; height: 58px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 20px; letter-spacing: -0.5px; border: 1px solid rgba(var(--ka-wrgb),0.25); position: relative; overflow: hidden; font-style: italic; }
#careerScreen .cxstyle-logo::after { content: ''; position: absolute; left: -10%; right: -10%; bottom: 10px; height: 3px; background: currentColor; opacity: .55; transform: skewX(-20deg); }
#careerScreen .cxstyle-logo.sm { width: 34px; height: 34px; font-size: 12px; border-radius: 8px; }
#careerScreen .cxstyle-logo.sm::after { bottom: 5px; height: 2px; }
#careerScreen .cxstyle-logo.xs { width: 18px; height: 18px; font-size: 8px; border-radius: 5px; }
#careerScreen .cxstyle-logo.xs::after { display: none; }
#careerScreen .cxstyle-spc { display: flex; flex-direction: column; gap: 10px; padding: 12px 0; border-top: 1px solid var(--ka-line); }
#careerScreen .cxstyle-spc:first-of-type { border-top: 0; padding-top: 0; }
#careerScreen .cxstyle-sphead { display: flex; align-items: center; gap: 12px; }
#careerScreen .cxstyle-sphead h3 { margin: 0; font-size: 19px; font-weight: 900; letter-spacing: .5px; text-transform: uppercase; }
#careerScreen .cxstyle-sphead small { color: var(--ka-dim); font-size: 12px; font-weight: 600; }
#careerScreen .cxstyle-strikes { margin-left: auto; display: flex; gap: 4px; }
#careerScreen .cxstyle-strikes i { width: 10px; height: 10px; border-radius: 50%; border: 1px solid var(--ka-line2); }
#careerScreen .cxstyle-strikes i.on { background: var(--ka-red); border-color: var(--ka-red); }
#careerScreen .cxstyle-cond { display: grid; grid-template-columns: 18px minmax(0,1fr) 110px; gap: 8px; align-items: center; font-size: 13px; padding: 5px 0; border-top: 1px solid rgba(var(--ka-wrgb),0.06); }
#careerScreen .cxstyle-cond .ka-bar { height: 5px; }
#careerScreen .cxstyle-cond em { font-style: normal; font-size: 11px; font-weight: 800; letter-spacing: 1px; text-align: right; color: var(--ka-dim); }
#careerScreen .cxstyle-cond em.g { color: var(--ka-green-t); } #careerScreen .cxstyle-cond em.r { color: var(--ka-red); }
#careerScreen .cxstyle-offer { display: grid; grid-template-columns: 34px minmax(0,1.4fr) 90px 90px 60px; gap: 10px; align-items: center; }
#careerScreen .cxstyle-logo { position: relative; }
#careerScreen .cxstyle-logo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; opacity: 0; }
#careerScreen .cxstyle-logo.img { background: none !important; border-color: transparent; color: transparent; overflow: visible; border-radius: 0; }
#careerScreen .cxstyle-logo.img::after { display: none; }
#careerScreen .cxstyle-logo.img img { opacity: 1; filter: drop-shadow(0 3px 6px rgba(13,27,58,.2)); }
#careerScreen .cxstyle-cond .tp-icon { width: 18px; height: 18px; }
#careerScreen .cxstyle-cond em.y { color: #b7791f; }
/* sponsorlar · yeni */
#careerScreen .cxsp-hero { position: relative; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; align-items: end; padding: 26px 32px 24px; border-radius: var(--e-r); background: var(--e-navy) var(--sp-bg, url(assets/art/sponsor-bg.jpg)) right center / cover no-repeat; box-shadow: var(--e-shadow); color: #fff; }
#careerScreen .cxsp-hero::before { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, rgba(10,20,44,.94) 0%, rgba(10,20,44,.6) 45%, rgba(10,20,44,.25) 80%), linear-gradient(0deg, rgba(10,20,44,.75) 0%, rgba(10,20,44,0) 60%); pointer-events: none; }
#careerScreen .cxsp-hero > * { position: relative; }
#careerScreen .cxsp-head small { font-size: 12px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.6); }
#careerScreen .cxsp-head h2 { margin: 4px 0 8px; font-family: var(--e-display); font-size: 60px; line-height: .9; text-transform: uppercase; color: #fff; text-shadow: 0 4px 24px rgba(0,0,0,.4); }
#careerScreen .cxsp-head h2 span { font-size: 22px; margin-left: 8px; color: rgba(255,255,255,.65); }
#careerScreen .cxsp-head p { margin: 0; font-size: 15px; color: rgba(255,255,255,.78); }
#careerScreen .cxsp-head p b { color: #fff; }
#careerScreen .cxsp-stats { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
#careerScreen .cxsp-stats span { display: flex; flex-direction: column; gap: 1px; padding: 7px 12px; border-radius: 12px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.14); backdrop-filter: blur(4px); }
#careerScreen .cxsp-stats small { font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: rgba(255,255,255,.6); }
#careerScreen .cxsp-stats b { font-size: 14px; color: #fff; }
#careerScreen .cxsp-slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
#careerScreen .cxsp-slot { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 14px 8px 12px; border-radius: 16px; background: rgba(10,20,44,.55); border: 1px solid rgba(255,255,255,.16); border-top: 4px solid var(--bc, rgba(255,255,255,.3)); backdrop-filter: blur(6px); text-align: center; min-width: 0; }
#careerScreen .cxsp-slot .cxstyle-logo { width: 64px; height: 64px; margin-bottom: 4px; }
#careerScreen .cxsp-slot b { font-size: 14px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
#careerScreen .cxsp-slot small { font-size: 12px; color: rgba(255,255,255,.7); }
#careerScreen .cxsp-slot.empty { border: 1px dashed rgba(255,255,255,.3); background: rgba(255,255,255,.04); justify-content: center; min-height: 128px; }
#careerScreen .cxsp-slot-n { width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 2px dashed rgba(255,255,255,.35); color: rgba(255,255,255,.6); font-family: var(--e-display); font-size: 18px; margin-bottom: 4px; }
#careerScreen .cxsp-offers { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 14px; align-items: start; }
#careerScreen .cxsp-otable { display: flex; flex-direction: column; }
#careerScreen .cxsp-orow { display: grid; grid-template-columns: 38px minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.2fr) 96px; gap: 10px; align-items: center; padding: 10px 8px; border: 1px solid transparent; border-top-color: var(--e-line); border-radius: 0; background: none; color: var(--e-ink); font: inherit; text-align: left; cursor: pointer; }
#careerScreen .cxsp-orow.head { cursor: default; padding-top: 0; border-top-color: transparent; font-size: 10.5px; font-weight: 900; letter-spacing: .1em; text-transform: uppercase; color: var(--e-mute); }
#careerScreen .cxsp-orow:not(.head):hover { background: var(--e-soft); }
#careerScreen .cxsp-orow.sel { background: var(--e-acc-soft); border: 1px solid var(--e-acc-line); border-radius: 12px; }
#careerScreen .cxsp-orow > span { display: flex; flex-direction: column; min-width: 0; font-size: 13px; }
#careerScreen .cxsp-orow b { font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#careerScreen .cxsp-orow small { font-size: 11px; color: var(--e-mute); }
#careerScreen .cxsp-risk { font-style: normal; font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 999px; width: max-content; }
#careerScreen .cxsp-risk.g { background: var(--e-green-soft); color: var(--e-green-ink); }
#careerScreen .cxsp-risk.y { background: #fff4d6; color: #8a5a00; }
#careerScreen .cxsp-risk.r { background: #ffe1df; color: #b3261e; }
#careerScreen .cxsp-why { display: block; font-size: 11px; color: var(--e-mute); }
#careerScreen .cxsp-band { display: flex; align-items: center; gap: 14px; margin: -18px -20px 14px; padding: 16px 20px; border-radius: var(--e-r) var(--e-r) 0 0; background: linear-gradient(120deg, var(--bc), color-mix(in srgb, var(--bc) 70%, #000)); color: #fff; }
#careerScreen .cxsp-band .cxstyle-logo { width: 56px; height: 56px; }
#careerScreen .cxsp-band h3 { margin: 0; font-family: var(--e-display); font-size: 26px; line-height: 1; text-transform: uppercase; color: #fff; }
#careerScreen .cxsp-band small { color: rgba(255,255,255,.78); font-size: 12px; }
#careerScreen .cxsp-detail, #careerScreen .cxsp-card { padding: 18px 20px; overflow: hidden; }
#careerScreen .cxsp-gift { display: flex; align-items: center; gap: 10px; margin: 10px 0 4px; padding: 10px 12px; border-radius: 12px; background: var(--e-green-soft); }
#careerScreen .cxsp-gift .tp-icon { width: 26px; height: 26px; flex: none; }
#careerScreen .cxsp-gift span { display: flex; flex-direction: column; }
#careerScreen .cxsp-gift b { font-size: 13px; }
#careerScreen .cxsp-gift small { font-size: 12px; color: var(--e-green-ink); font-weight: 700; }
#careerScreen .cxsp-sec { display: flex; flex-direction: column; gap: 12px; }
#careerScreen .cxsp-sech { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
#careerScreen .cxsp-sech h3 { margin: 0; font-family: var(--e-display); font-size: 26px; line-height: 1; text-transform: uppercase; }
#careerScreen .cxsp-sech small { color: var(--e-mute); font-size: 13px; }
#careerScreen .cxsp-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }
#careerScreen .cxsp-card { display: flex; flex-direction: column; gap: 6px; border-radius: var(--e-r); background: var(--e-card); border: 1px solid var(--e-line); box-shadow: var(--e-shadow); }
#careerScreen .cxsp-strikes { margin-left: auto; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
#careerScreen .cxsp-strikes small { font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: rgba(255,255,255,.7); }
#careerScreen .cxsp-strikes span { display: flex; gap: 4px; }
#careerScreen .cxsp-strikes i { width: 12px; height: 12px; border-radius: 50%; border: 2px solid rgba(255,255,255,.55); }
#careerScreen .cxsp-strikes i.on { background: #ff4d4d; border-color: #fff; }
#careerScreen .cxsp-duty { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; background: var(--e-acc-soft); border: 1px solid var(--e-acc-line); }
#careerScreen .cxsp-duty.y { background: #fff4d6; border-color: #f2d48b; }
#careerScreen .cxsp-duty .tp-icon { width: 26px; height: 26px; flex: none; }
#careerScreen .cxsp-duty span { flex: 1; display: flex; flex-direction: column; }
#careerScreen .cxsp-duty b { font-size: 13px; } #careerScreen .cxsp-duty small { font-size: 12px; color: var(--e-mute); }
#careerScreen .cxsp-conds { margin-top: 4px; }
#careerScreen .cxsp-card .cxstyle-cond, #careerScreen .cxsp-detail .cxstyle-cond { grid-template-columns: 20px minmax(0,1fr) 92px; }
#careerScreen .cxsp-vitrin { padding: 18px 20px 20px; }
#careerScreen .cxsp-fame { position: relative; margin: 14px 0 16px; }
#careerScreen .cxsp-fame .ka-bar { display: block; height: 8px; }
#careerScreen .cxsp-fame .ka-bar i { background: var(--e-acc); }
#careerScreen .cxsp-fame .tick { position: absolute; top: -3px; width: 2px; height: 14px; background: var(--e-ink); opacity: .35; transform: translateX(-1px); }
#careerScreen .cxsp-shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 10px; }
#careerScreen .cxsp-brand { position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 14px 8px 12px; border-radius: 16px; border: 1px solid var(--e-line); background: var(--e-card); text-align: center; min-width: 0; }
#careerScreen .cxsp-brand .cxstyle-logo { width: 64px; height: 64px; margin-bottom: 6px; }
#careerScreen .cxsp-brand b { font-size: 13px; font-weight: 900; line-height: 1.15; }
#careerScreen .cxsp-brand small { font-size: 11px; color: var(--e-mute); }
#careerScreen .cxsp-brand i { margin-top: 4px; font-style: normal; font-size: 10.5px; font-weight: 900; letter-spacing: .06em; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: var(--e-soft); color: var(--e-mute); }
#careerScreen .cxsp-brand em { font-style: normal; display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 800; color: var(--e-green-ink); }
#careerScreen .cxsp-brand em .tp-icon { width: 14px; height: 14px; }
#careerScreen .cxsp-brand.on { border: 2px solid var(--e-green); background: linear-gradient(180deg, var(--e-green-soft), var(--e-card) 70%); }
#careerScreen .cxsp-brand.on i { background: var(--e-green); color: #fff; }
#careerScreen .cxsp-brand.offer { border: 2px solid var(--e-acc); }
#careerScreen .cxsp-brand.offer i { background: var(--e-acc); color: #fff; }
#careerScreen .cxsp-brand.open i { background: var(--e-green-soft); color: var(--e-green-ink); }
#careerScreen .cxsp-brand.lock .cxstyle-logo { filter: grayscale(1) brightness(1.1); opacity: .45; }
#careerScreen .cxsp-brand.lock b { color: var(--e-mute); }
#careerScreen .cxsp-brand.next { border: 2px dashed var(--e-acc); }
#careerScreen .cxsp-brand.next::before { content: 'Sıradaki'; position: absolute; top: -9px; left: 50%; transform: translateX(-50%); font-size: 10px; font-weight: 900; letter-spacing: .1em; text-transform: uppercase; background: var(--e-acc); color: #fff; padding: 2px 8px; border-radius: 999px; }
#careerScreen .cxsp-hint { margin: 14px 0 0; padding: 12px 14px; border-radius: 12px; background: var(--e-soft); color: var(--e-mute); font-size: 13px; }
#careerScreen .cxsp-hist summary { font-weight: 800; }
@media (max-width: 1100px) { #careerScreen .cxsp-offers { grid-template-columns: 1fr; } }
@media (max-width: 900px) {
  #careerScreen .cxsp-hero { grid-template-columns: 1fr; padding: 22px 16px; }
  #careerScreen .cxsp-hero::before { background: linear-gradient(180deg, rgba(10,20,44,.92) 0%, rgba(10,20,44,.72) 100%); }
  #careerScreen .cxsp-head h2 { font-size: 44px; }
}
/* kupa odası */
#careerScreen .cxtr-hero { position: relative; overflow: hidden; border-radius: var(--e-r); background: var(--e-navy) var(--tr-bg, url(assets/art/trophy-bg.jpg)) right top / cover no-repeat; box-shadow: var(--e-shadow); color: #fff; padding: 26px 32px 18px; }
#careerScreen .cxtr-hero::before { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, rgba(10,20,44,.94) 0%, rgba(10,20,44,.6) 40%, rgba(10,20,44,.1) 75%), linear-gradient(0deg, rgba(10,20,44,.85) 0%, rgba(10,20,44,0) 55%); pointer-events: none; }
#careerScreen .cxtr-head { position: relative; max-width: 560px; }
#careerScreen .cxtr-head small { font-size: 12px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.6); }
#careerScreen .cxtr-head h2 { margin: 4px 0 8px; color: #fff; font-family: var(--e-display); font-size: 64px; line-height: .9; text-transform: uppercase; text-shadow: 0 4px 24px rgba(0,0,0,.4); }
#careerScreen .cxtr-head p { margin: 0; font-size: 15px; color: rgba(255,255,255,.78); }
#careerScreen .cxtr-head p b { color: #fff; }
#careerScreen .cxtr-stats { display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
#careerScreen .cxtr-stats span { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px 5px 6px; border-radius: 999px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.14); font-size: 13px; font-weight: 700; color: rgba(255,255,255,.8); backdrop-filter: blur(4px); }
#careerScreen .cxtr-stats .tp-icon { width: 24px; height: 24px; }
#careerScreen .cxtr-stats b { font-family: var(--e-display); font-size: 18px; color: #fff; }
#careerScreen .cxtr-shelf { position: relative; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); margin-top: 22px; }
#careerScreen .cxtr-img { display: block; width: 100%; height: 100%; object-fit: contain; object-position: center bottom; }
#careerScreen .cxtr-item { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 0; padding: 0 6px 14px; border: 0; background: none; color: inherit; font: inherit; text-align: center; cursor: pointer; animation: cxtrIn .5s cubic-bezier(.2,.9,.25,1.1) both; animation-delay: calc(var(--i) * 45ms); }
#careerScreen .cxtr-still .cxtr-item { animation: none; }
@keyframes cxtrIn { from { opacity: 0; transform: translateY(14px); } }
#careerScreen .cxtr-stand { position: relative; display: block; width: 100%; height: 150px; }
#careerScreen .cxtr-stand::before { content: ''; position: absolute; left: 50%; bottom: 0; width: 120%; height: 100%; transform: translateX(-50%); background: radial-gradient(ellipse 45% 60% at 50% 100%, rgba(255,214,102,.28), transparent 70%); opacity: 0; transition: opacity .25s; pointer-events: none; }
#careerScreen .cxtr-stand .cxtr-img { position: relative; filter: drop-shadow(0 8px 10px rgba(0,0,0,.45)); transition: transform .25s cubic-bezier(.2,.9,.25,1.2); transform-origin: 50% 100%; }
#careerScreen .cxtr-hero .cxtr-item::after { content: ''; position: absolute; left: 0; right: 0; top: 150px; height: 10px; background: linear-gradient(180deg, rgba(255,255,255,.28), rgba(255,255,255,.06)); box-shadow: 0 6px 14px rgba(0,0,0,.35); pointer-events: none; }
#careerScreen .cxtr-item b { margin-top: 16px; font-size: 13px; font-weight: 800; line-height: 1.2; text-transform: uppercase; letter-spacing: .3px; text-shadow: 0 2px 6px rgba(0,0,0,.5); }
#careerScreen .cxtr-item small { font-size: 12px; font-weight: 700; color: rgba(255,255,255,.65); font-variant-numeric: tabular-nums; }
#careerScreen .cxtr-item:hover .cxtr-img, #careerScreen .cxtr-item.sel .cxtr-img { transform: scale(1.07); }
#careerScreen .cxtr-item.sel .cxtr-stand::before, #careerScreen .cxtr-item:hover .cxtr-stand::before { opacity: 1; }
#careerScreen .cxtr-item.sel b::after { content: ''; display: block; width: 28px; height: 4px; margin: 6px auto 0; border-radius: 2px; background: var(--e-acc); }
#careerScreen .cxtr-item:focus-visible { outline: 2px solid var(--e-acc); outline-offset: -2px; border-radius: 12px; }
#careerScreen .cxtr-x { position: absolute; right: 12%; top: 8px; padding: 2px 8px; border-radius: 999px; background: var(--e-acc); color: #fff; font-family: var(--e-display); font-style: normal; font-size: 16px; line-height: 1.2; box-shadow: 0 3px 8px rgba(0,0,0,.35); }
#careerScreen .cxtr-item.locked .cxtr-img { filter: brightness(0) invert(1) opacity(.16) drop-shadow(0 0 1px rgba(255,255,255,.6)); }
#careerScreen .cxtr-item.locked b { color: rgba(255,255,255,.6); }
#careerScreen .cxtr-lock { position: absolute; left: 50%; top: 55%; transform: translate(-50%, -50%); display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: rgba(10,20,44,.75); border: 1px solid rgba(255,255,255,.25); color: rgba(255,255,255,.8); }
#careerScreen .cxtr-grid { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 14px; align-items: start; }
#careerScreen .cxtr-dh { display: flex; align-items: center; gap: 18px; }
#careerScreen .cxtr-dimg { flex: none; width: 116px; height: 116px; border-radius: 16px; background: radial-gradient(circle at 50% 70%, #FFF3C4, var(--e-soft) 70%); padding: 8px; }
#careerScreen .cxtr-detail.locked .cxtr-dimg { background: var(--e-soft); }
#careerScreen .cxtr-detail.locked .cxtr-dimg .cxtr-img { filter: grayscale(1) opacity(.4); }
#careerScreen .cxtr-dh small { font-size: 12px; font-weight: 700; color: var(--e-mute); }
#careerScreen .cxtr-dh h3 { margin: 2px 0 8px; font-family: var(--e-display); font-size: 36px; line-height: 1; text-transform: uppercase; }
#careerScreen .cxtr-facts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
#careerScreen .cxtr-facts > div { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: 12px; background: var(--e-soft); }
#careerScreen .cxtr-facts small { font-size: 12px; font-weight: 700; color: var(--e-mute); }
#careerScreen .cxtr-facts b { font-family: var(--e-display); font-size: 22px; line-height: 1.1; }
#careerScreen .cxtr-mh { display: flex; justify-content: space-between; align-items: baseline; margin: 20px 0 8px; }
#careerScreen .cxtr-mh b { font-size: 15px; } #careerScreen .cxtr-mh small { font-size: 13px; font-weight: 700; color: var(--e-mute); }
#careerScreen .cxtr-tl { list-style: none; margin: 0; padding: 0 0 0 14px; border-left: 3px solid var(--e-line); }
#careerScreen .cxtr-tl li { position: relative; display: grid; grid-template-columns: 70px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 0; }
#careerScreen .cxtr-tl li::before { content: ''; position: absolute; left: -21px; top: 50%; width: 11px; height: 11px; margin-top: -6px; border-radius: 50%; background: var(--e-yellow); border: 2px solid var(--e-card); box-shadow: 0 0 0 1px var(--e-line2); }
#careerScreen .cxtr-sz { font-size: 13px; font-weight: 800; font-variant-numeric: tabular-nums; }
#careerScreen .cxtr-who { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 14px; }
#careerScreen .cxtr-who b { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#careerScreen .cxtr-who .ka-badge.xs { width: 24px; height: 24px; flex: none; }
#careerScreen .cxtr-who .tp-icon { width: 24px; height: 24px; flex: none; }
#careerScreen .cxtr-tl small { font-size: 12px; font-weight: 600; color: var(--e-mute); }
#careerScreen .cxtr-perk, #careerScreen .cxtr-how { display: flex; align-items: center; gap: 12px; margin-top: 16px; padding: 12px 14px; border-radius: 12px; background: var(--e-soft); font-size: 14px; }
#careerScreen .cxtr-how { margin-top: 0; background: none; border: 1px dashed var(--e-line2); }
#careerScreen .cxtr-perk .tp-icon, #careerScreen .cxtr-how .tp-icon { width: 36px; height: 36px; flex: none; }
#careerScreen .cxtr-perk > span { flex: 1; }
#careerScreen .cxtr-perk small { display: block; font-size: 12px; font-weight: 700; color: var(--e-mute); }
#careerScreen .cxtr-perk b { font-size: 16px; }
#careerScreen .cxtr-wallcard .ka-h small { margin-left: auto; font-size: 13px; font-weight: 700; text-transform: none; letter-spacing: 0; }
#careerScreen .cxtr-wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px; }
#careerScreen .cxtr-wall .cxtr-item { padding: 12px 6px 10px; border-radius: 14px; background: var(--e-soft); color: var(--e-ink); transition: background .2s, box-shadow .2s; }
#careerScreen .cxtr-wall .cxtr-stand { height: 84px; }
#careerScreen .cxtr-wall .cxtr-stand .cxtr-img { filter: drop-shadow(0 4px 6px rgba(10,20,44,.25)); }
#careerScreen .cxtr-wall .cxtr-stand::before { background: radial-gradient(ellipse 40% 55% at 50% 100%, rgba(255,196,0,.35), transparent 70%); }
#careerScreen .cxtr-wall .cxtr-item b { margin-top: 8px; font-size: 12px; text-transform: none; letter-spacing: 0; text-shadow: none; }
#careerScreen .cxtr-wall .cxtr-item small { color: var(--e-mute); }
#careerScreen .cxtr-wall .cxtr-item.sel { background: var(--e-card); box-shadow: 0 0 0 2px var(--e-acc), var(--e-shadow); }
#careerScreen .cxtr-wall .cxtr-x { right: 4px; top: 0; font-size: 13px; }
#careerScreen .cxtr-wall .cxtr-item.locked { background: none; border: 1px dashed var(--e-line2); }
#careerScreen .cxtr-wall .cxtr-item.locked .cxtr-img { filter: brightness(0) opacity(.12); }
#careerScreen .cxtr-wall .cxtr-item.locked b { color: var(--e-mute); }
#careerScreen .cxtr-wall .cxtr-lock { background: var(--e-card); border-color: var(--e-line2); color: var(--e-mute); }
#careerScreen .cxtr-sub { margin: -2px 0 10px; font-size: 13px; color: var(--e-mute); }
#careerScreen .cxtr-recs { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 10px; }
#careerScreen .cxtr-rec { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 12px 14px; border-radius: 14px; background: var(--e-soft); }
#careerScreen .cxtr-rec > .tp-icon { width: 34px; height: 34px; margin-bottom: 4px; }
#careerScreen .cxtr-rec > b { font-family: var(--e-display); font-size: 30px; line-height: 1; }
#careerScreen .cxtr-rec > span { font-size: 13px; font-weight: 700; line-height: 1.25; }
#careerScreen .cxtr-rec small { display: flex; align-items: center; gap: 4px; margin-top: 4px; font-size: 12px; font-weight: 600; color: var(--e-mute); }
#careerScreen .cxtr-rec small .tp-icon { width: 16px; height: 16px; }
#careerScreen .cxtr-rec.me { background: var(--e-acc-soft); box-shadow: inset 0 0 0 1px var(--e-acc-line); }
#careerScreen .cxtr-rec.me small { color: var(--ka-acc-t); font-weight: 800; }
#careerScreen .cxtr-log { list-style: none; margin: 0; padding: 0; }
#careerScreen .cxtr-log li { display: flex; align-items: center; gap: 12px; padding: 9px 0; border-top: 1px solid var(--e-line); }
#careerScreen .cxtr-log li:first-child { border-top: 0; }
#careerScreen .cxtr-log .tp-icon { width: 30px; height: 30px; flex: none; }
#careerScreen .cxtr-log span { flex: 1; min-width: 0; display: flex; flex-direction: column; }
#careerScreen .cxtr-log span b { font-size: 14px; font-weight: 700; }
#careerScreen .cxtr-log span small { font-size: 12px; color: var(--e-mute); }
#careerScreen .cxtr-log em { font-style: normal; font-family: var(--e-display); font-size: 22px; }
@media (max-width: 900px) {
  #careerScreen .cxtr-grid { grid-template-columns: 1fr; }
  #careerScreen .cxtr-head h2 { font-size: 44px; }
}
@media (max-width: 700px) {
  #careerScreen .cxtr-hero { padding: 22px 16px 12px; }
  #careerScreen .cxtr-hero::before { background: linear-gradient(180deg, rgba(10,20,44,.92) 0%, rgba(10,20,44,.7) 100%); }
  #careerScreen .cxtr-shelf { grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); }
  #careerScreen .cxtr-stand { height: 112px; }
  #careerScreen .cxtr-hero .cxtr-item::after { top: 112px; }
  #careerScreen .cxtr-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (prefers-reduced-motion: reduce) { #careerScreen .cxtr-item { animation: none; } }
#careerScreen .cxstyle-seg { display: flex; gap: 0; border: 1px solid var(--ka-line2); border-radius: 10px; overflow: hidden; }
#careerScreen .cxstyle-seg button { background: none; border: 0; color: var(--ka-dim); font: inherit; font-size: 12px; font-weight: 800; letter-spacing: 1px; padding: 7px 12px; cursor: pointer; text-transform: uppercase; }
#careerScreen .cxstyle-seg button + button { border-left: 1px solid var(--ka-line2); }
#careerScreen .cxstyle-seg button.on { background: rgba(var(--ka-wrgb),0.14); color: var(--ka-ink); }
#careerScreen .cxstyle-log { display: flex; flex-direction: column; }
#careerScreen .cxstyle-log div { display: grid; grid-template-columns: 58px 84px minmax(0,1fr) auto; gap: 8px; padding: 7px 0; border-top: 1px solid var(--ka-line); font-size: 13px; align-items: center; }
#careerScreen .cxstyle-log div:first-child { border-top: 0; }
#careerScreen .cxstyle-log small { color: var(--ka-dim); }
/* rekor bandı (maç sonu) */
#careerScreen .cxstyle-pm { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
#careerScreen .cxstyle-pm .ic { font-size: 26px; }
#careerScreen .cxstyle-pm .sep { width: 1px; align-self: stretch; background: var(--ka-line2); }
@media (max-width: 900px) { #careerScreen .cxstyle-cosrow { grid-template-columns: 1fr; } #careerScreen .cxstyle-offer { grid-template-columns: 34px minmax(0,1fr) 80px; } #careerScreen .cxstyle-offer .hm { display: none; } }
/* maç içi sevinç bandı */
.cxstyle-celban { position: fixed; left: 50%; bottom: 96px; z-index: 7; display: flex; align-items: center; gap: 12px; padding: 10px 22px 10px 14px; transform: translate(-50%, 30px); opacity: 0; pointer-events: none;
  background: rgba(6,42,44,0.92); border: 1px solid rgba(255,255,255,0.28); border-left: 6px solid var(--cc, #ffd23f); border-radius: 12px; color: #fff; font-family: Rubik, system-ui, sans-serif; }
.cxstyle-celban.show { animation: cxstyleBan 3.2s cubic-bezier(.2,1,.3,1) forwards; }
.cxstyle-celban-ic { font-size: 34px; line-height: 1; }
.cxstyle-celban-tx { display: flex; flex-direction: column; }
.cxstyle-celban-tx small { font-size: 11px; font-weight: 800; letter-spacing: 2px; color: rgba(255,255,255,0.6); }
.cxstyle-celban-tx b { font-size: 26px; font-weight: 900; letter-spacing: 1px; font-style: italic; line-height: 1.05; }
@keyframes cxstyleBan { 0% { opacity: 0; transform: translate(-50%, 30px); } 10% { opacity: 1; transform: translate(-50%, 0); } 85% { opacity: 1; transform: translate(-50%, 0); } 100% { opacity: 0; transform: translate(-50%, -10px); } }
/* gelen kutusu: sponsor mesajları (logo kartı, teklif başlığı, marka rengi) */
#careerScreen .cxsp-mart { display: flex; align-items: center; justify-content: center; aspect-ratio: 16 / 9; border-radius: 8px; overflow: hidden; position: relative;
  background: repeating-linear-gradient(-62deg, transparent 0 14px, rgba(255,255,255,.07) 14px 18px), linear-gradient(120deg, var(--bc), color-mix(in srgb, var(--bc) 62%, #000)); }
#careerScreen .cxsp-mart .cxstyle-logo { width: 54%; height: auto; aspect-ratio: 1; max-height: 80%; font-size: 13px; }
#careerScreen .ka-inrow .cxsp-mart.ka-inthumb { width: 76px; flex: none; border-radius: 7px; }
#careerScreen .ka-q-h .cxsp-mart.ka-q-thumb { width: 128px; }
#careerScreen .ka-ncard .cxsp-mart { width: 100%; }
#careerScreen .cxsp-mhero { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 6px 18px; padding: 18px 20px; border-radius: var(--e-r); color: #fff;
  background: repeating-linear-gradient(-62deg, transparent 0 26px, rgba(255,255,255,.06) 26px 34px), linear-gradient(120deg, var(--bc), color-mix(in srgb, var(--bc) 62%, #000)); }
#careerScreen .cxsp-mhero > .cxstyle-logo { width: 84px; height: 84px; font-size: 26px; }
#careerScreen .cxsp-mhero-t small { display: block; font-size: 11px; font-weight: 800; letter-spacing: 1.6px; text-transform: uppercase; color: rgba(255,255,255,.75); }
#careerScreen .cxsp-mhero-t h3 { margin: 2px 0 4px; font-family: var(--e-display); font-size: clamp(28px, 3vw, 38px); line-height: 1; text-transform: uppercase; color: #fff; }
#careerScreen .cxsp-mhero-t p { margin: 0; font-size: 16px; font-weight: 600; font-style: italic; color: var(--bc2); }
#careerScreen .cxsp-mhero .cxsp-gift { grid-column: 1 / -1; margin: 8px 0 0; background: rgba(255,255,255,.94); color: var(--e-ink); }
#careerScreen .ka-branded .ka-mlist li::before { background: var(--bc); }
#careerScreen .ka-branded .ka-quote { border-left-color: var(--bc); background: color-mix(in srgb, var(--bc) 10%, #fff); }
#careerScreen .ka-branded .ka-quote figcaption { color: color-mix(in srgb, var(--bc) 80%, #000); }
@media (max-width: 720px) {
  #careerScreen .ka-q-h .cxsp-mart.ka-q-thumb { width: 84px; }
  #careerScreen .cxsp-mhero > .cxstyle-logo { width: 60px; height: 60px; }
}
`;
  (function injectCss() { if (document.getElementById('cxstyle-css')) return; const s = document.createElement('style'); s.id = 'cxstyle-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); })();

  // ---------------------------------------------------------------- çizim yardımcıları
  function shade(hex, k) {
    if (!hex || hex[0] !== '#') return hex;
    if (hex.length === 4) hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = (c) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
    return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
  }
  const lum = (hex) => { if (!hex || hex[0] !== '#' || hex.length < 7) return 0.5; const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255; };
  const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
  function skinOf(ch) { if (ch.skin) return ch.skin; let h = 0; for (const c of String(ch.name || '')) h = (h * 31 + c.charCodeAt(0)) | 0; return SKINS[Math.abs(h) % SKINS.length]; }
  const INK = 'rgba(10,14,20,0.95)';
  function prepCanvas(cv) {
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * (cv.currentCSSZoom || 1));
    const w = cv.clientWidth || 200, h = cv.clientHeight || 150;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    return { g, w, h };
  }

  // ---------------------------------------------------------------- KUKLA (yan görünüm, poz verilebilir futbolcu)
  const LN = { th: 1.9, sh: 1.85, to: 2.5, hd: 1.0, up: 1.35, fo: 1.25 };
  const dv = (a, l) => ({ x: Math.sin(a) * l, y: Math.cos(a) * l });
  const BASE = { x: 0, air: 0, rot: 0, lean: 0.03, head: 0, lf: [0.1, 0.06], lb: [-0.1, -0.08], af: [0.14, 0.5], ab: [-0.14, 0.32], mouth: 'smile', eyes: 'open' };
  const Pz = (o) => Object.assign({}, BASE, o);
  function rigOf(P) {
    const leg = (a, hx) => { const k = { x: hx + Math.sin(a[0]) * LN.th, y: Math.cos(a[0]) * LN.th }; const an = { x: k.x + Math.sin(a[1]) * LN.sh, y: k.y + Math.cos(a[1]) * LN.sh }; return { k, a: an }; };
    const F = leg(P.lf, 0.12), B = leg(P.lb, -0.12);
    const low = Math.max(F.k.y + 0.34, F.a.y + 0.3, B.k.y + 0.34, B.a.y + 0.3);
    const hip = { x: P.x || 0, y: -low - (P.air || 0) };
    const tt = { x: hip.x + Math.sin(P.lean) * LN.to, y: hip.y - Math.cos(P.lean) * LN.to };
    const sh = { x: tt.x - Math.sin(P.lean) * 0.35, y: tt.y + Math.cos(P.lean) * 0.35 };
    const hc = { x: tt.x + Math.sin(P.lean) * 0.95 + Math.cos(P.lean) * 0.18, y: tt.y - Math.cos(P.lean) * 0.95 + Math.sin(P.lean) * 0.18 };
    return { F, B, hip, tt, sh, hc };
  }
  function solveArm(tx, ty, bend) {
    let d = Math.hypot(tx, ty); const max = LN.up + LN.fo - 0.03;
    if (d > max) { tx *= max / d; ty *= max / d; d = max; }
    d = Math.max(d, 0.3);
    const phi = Math.atan2(tx, ty);
    const ca = clamp((LN.up * LN.up + d * d - LN.fo * LN.fo) / (2 * LN.up * d), -1, 1);
    const ua = phi + (bend || -1) * Math.acos(ca);
    const e = dv(ua, LN.up);
    return [ua, Math.atan2(tx - e.x, ty - e.y)];
  }
  // kol hedefleri: 'mouth' | 'brow' | 'ear' | 'chest' | 'chest2' | 'over' | 'over2' | 'crown' | 'hipF' | 'cross1' | 'cross2' | 'chin' | {x,y,b}
  function armTarget(T, R, P, back) {
    const s = { x: R.sh.x + (back ? -0.15 : 0.12), y: R.sh.y }, hc = R.hc;
    let p, b = -1;
    switch (T) {
      case 'mouth': p = { x: hc.x + 0.72, y: hc.y + 0.36 }; b = -1; break;
      case 'brow': p = { x: hc.x + 0.78, y: hc.y - 0.42 }; b = 1; break;
      case 'ear': p = { x: hc.x - 0.25, y: hc.y + 0.05 }; b = 1; break;
      case 'chest': p = { x: R.sh.x + 1.45, y: R.sh.y + 0.35 }; b = -1; break;
      case 'chest2': p = { x: R.sh.x + 1.35, y: R.sh.y + 0.42 }; b = -1; break;
      case 'over': p = { x: hc.x + 0.35, y: hc.y - 1.75 }; b = 1; break;
      case 'over2': p = { x: hc.x - 0.1, y: hc.y - 1.7 }; b = 1; break;
      case 'crown': p = { x: hc.x + 0.25, y: hc.y - 1.05 }; b = 1; break;
      case 'crown2': p = { x: hc.x - 0.35, y: hc.y - 1.0 }; b = 1; break;
      case 'chin': p = { x: hc.x + 0.6, y: hc.y + 0.75 }; b = -1; break;
      case 'cross1': p = { x: R.sh.x + 0.25, y: R.sh.y + 0.85 }; b = -1; break;
      case 'cross2': p = { x: R.sh.x + 0.95, y: R.sh.y + 0.7 }; b = -1; break;
      case 'hip': p = { x: R.hip.x + 0.55, y: R.hip.y - 0.25 }; b = 1; break;
      default: p = { x: s.x + T.x, y: s.y + T.y }; b = T.b || -1;
    }
    return solveArm(p.x - s.x, p.y - s.y, b);
  }
  function solvePose(P) {
    if (typeof P.af !== 'string' && !(P.af && P.af.x != null) && typeof P.ab !== 'string' && !(P.ab && P.ab.x != null)) return P;
    const R = rigOf(P), Q = Object.assign({}, P);
    if (typeof P.af === 'string' || (P.af && P.af.x != null)) Q.af = armTarget(P.af, R, P, false);
    if (typeof P.ab === 'string' || (P.ab && P.ab.x != null)) Q.ab = armTarget(P.ab, R, P, true);
    return Q;
  }
  function mixPose(A, B, k) {
    const o = {};
    for (const key in A) {
      const a = A[key], b = B[key] != null ? B[key] : a;
      if (typeof a === 'number') o[key] = lerp(a, b, k);
      else if (Array.isArray(a)) o[key] = a.map((v, i) => lerp(v, b[i], k));
      else o[key] = k < 0.5 ? a : b;
    }
    for (const key in B) if (!(key in o)) o[key] = B[key];
    return o;
  }
  function kf(t, keys) {
    const res = (p) => solvePose(typeof p === 'function' ? p(t) : p);
    if (t <= keys[0][0]) return res(keys[0][1]);
    for (let i = 0; i < keys.length - 1; i++) {
      const [ta, A] = keys[i], [tb, B] = keys[i + 1];
      if (t < tb) return mixPose(res(A), res(B), ease((t - ta) / (tb - ta)));
    }
    return res(keys[keys.length - 1][1]);
  }
  function runPose(t, x, o) {
    const ph = t * TAU * 2.0, s = Math.sin(ph), c = Math.cos(ph);
    const leg = (s, c) => [0.78 * s, 0.78 * s - (0.3 + 1.15 * Math.max(0, c))];
    return Pz(Object.assign({ x, air: 0.22 * Math.abs(Math.sin(ph)), lean: 0.22, lf: leg(s, c), lb: leg(-s, -c), af: [-0.75 * s + 0.15, -0.75 * s + 1.6], ab: [0.75 * s - 0.15, 0.75 * s + 1.6], mouth: 'open', eyes: 'open' }, o || {}));
  }
  // sevinç animasyonları: süre (sn) + poz(t)
  const ANIM = {
    klasik: { D: 3.4, f: (t) => kf(t, [
      [0, (t) => runPose(t, -5 + t * 3.4)], [1.05, (t) => runPose(t, -5 + t * 3.4)],
      [1.25, Pz({ x: -1.2, lean: 0.3, lf: [0.75, -0.45], lb: [0.35, -0.8], af: [-0.5, 0.6], ab: [-0.7, 0.3], mouth: 'open' })],
      [1.55, Pz({ x: -0.7, air: 1.7, lean: -0.08, lf: [0.35, -0.65], lb: [-0.25, -1.0], af: [3.05, 3.12], ab: [0.6, 2.2], mouth: 'open', eyes: 'joy' })],
      [1.85, Pz({ x: -0.45, air: 0, lean: 0.12, lf: [0.35, -0.25], lb: [-0.2, -0.45], af: [2.95, 3.05], ab: [0.5, 2.0], mouth: 'open', eyes: 'joy' })],
      [2.15, Pz({ x: -0.45, lean: 0.18, lf: [0.3, -0.2], lb: [-0.25, -0.5], af: [0.6, 2.4], ab: [0.4, 1.9], mouth: 'open', eyes: 'joy', head: -0.15 })],
      [2.45, Pz({ x: -0.45, lean: 0.05, lf: [0.3, -0.2], lb: [-0.25, -0.5], af: [2.4, 3.1], ab: [0.4, 1.9], mouth: 'open', eyes: 'joy', head: -0.25 })],
      [2.75, Pz({ x: -0.45, lean: 0.2, lf: [0.3, -0.2], lb: [-0.25, -0.5], af: [0.6, 2.4], ab: [0.4, 1.9], mouth: 'open', eyes: 'joy', head: -0.1 })],
      [3.4, Pz({ x: -0.45, lean: 0.04, af: [2.9, 3.0], ab: [-0.3, 0.2], mouth: 'smile', eyes: 'joy' })]]) },
    ucak: { D: 3.8, f: (t) => { const p = runPose(t * 0.8, -4.2 + t * 2.2, { lean: 0.32, af: [1.95, 2.0], ab: [-1.85, -1.9], eyes: t % 1.2 < 0.5 ? 'joy' : 'open' }); p.rot = Math.sin(t * 2.6) * 0.16; return p; } },
    diz: { D: 3.6, f: (t) => kf(t, [
      [0, (t) => runPose(t, -5.2 + t * 3.2)], [0.95, (t) => runPose(t, -5.2 + t * 3.2)],
      [1.15, Pz({ x: -1.9, air: 0.3, lean: -0.05, lf: [0.5, -1.0], lb: [0.2, -1.4], af: [1.7, 2.1], ab: [1.3, 1.9], mouth: 'open' })],
      [1.35, Pz({ x: -1.2, lean: -0.35, head: -0.3, lf: [0.15, -1.52], lb: [0.05, -1.56], af: [2.6, 2.85], ab: [2.35, 2.6], mouth: 'open', eyes: 'joy' })],
      [2.3, Pz({ x: 1.6, lean: -0.5, head: -0.42, lf: [0.12, -1.53], lb: [0.02, -1.57], af: [2.95, 3.05], ab: [2.2, 2.5], mouth: 'open', eyes: 'joy' })],
      [2.7, Pz({ x: 1.6, lean: -0.3, head: -0.2, lf: [0.12, -1.53], lb: [0.02, -1.57], af: [1.0, 2.4], ab: [0.9, 2.3], mouth: 'open', eyes: 'joy' })],
      [3.0, Pz({ x: 1.6, lean: -0.45, head: -0.35, lf: [0.12, -1.53], lb: [0.02, -1.57], af: [2.9, 3.0], ab: [2.3, 2.6], mouth: 'open', eyes: 'joy' })],
      [3.6, Pz({ x: 1.6, lean: -0.4, head: -0.3, lf: [0.12, -1.53], lb: [0.02, -1.57], af: [2.9, 3.0], ab: [2.3, 2.6], mouth: 'smile', eyes: 'joy' })]]) },
    kalp: { D: 3.4, f: (t) => kf(t, [
      [0, Pz({ x: -0.3 })], [0.5, Pz({ x: -0.3, lean: -0.04, af: 'chest', ab: 'chest2', mouth: 'smile', eyes: 'open' })],
      [1.7, Pz({ x: -0.3, lean: -0.1, head: -0.12, af: 'chest', ab: 'chest2', mouth: 'smile', eyes: 'joy' })],
      [2.6, Pz({ x: -0.3, lean: -0.04, head: 0.05, af: 'chest', ab: 'chest2', mouth: 'smile', eyes: 'joy' })],
      [3.4, Pz({ x: -0.3, lean: 0.03, af: [0.3, 0.6], ab: [-0.1, 0.3], mouth: 'smile', eyes: 'open' })]]) },
    sus: { D: 3.4, f: (t) => kf(t, [
      [0, (t) => runPose(t, -3.4 + t * 3)], [0.7, (t) => runPose(t, -3.4 + t * 3)],
      [1.0, Pz({ x: -1.0, lean: 0.28, head: 0.12, lf: [0.35, 0.1], lb: [-0.3, -0.35], af: 'mouth', ab: [-0.5, -0.2], mouth: 'o' })],
      [2.2, Pz({ x: -1.0, lean: 0.3, head: 0.18, lf: [0.35, 0.1], lb: [-0.3, -0.35], af: 'mouth', ab: [-0.55, -0.25], mouth: 'o' })],
      [2.9, Pz({ x: -1.0, lean: 0.22, head: 0.05, lf: [0.35, 0.1], lb: [-0.3, -0.35], af: 'mouth', ab: [-0.5, -0.2], mouth: 'o' })],
      [3.4, Pz({ x: -1.0, lean: 0.1, lf: [0.2, 0.08], lb: [-0.2, -0.2], af: [0.4, 0.8], ab: [-0.3, 0.1], mouth: 'smile' })]]) },
    robot: { D: 3.6, f: (t) => {
      const q = Math.floor(t * 3.2), f = (t * 3.2) % 1, k = Math.min(1, f / 0.18);
      const POS = [
        { af: [1.57, 1.57], ab: [-0.1, 1.57], head: 0.12, lf: [0.06, 0.06], lb: [-0.06, -0.06] },
        { af: [1.57, 3.14], ab: [0.0, 0.0], head: -0.12, lf: [0.5, 0.0], lb: [-0.06, -0.06] },
        { af: [0.0, 1.57], ab: [1.57, 3.14], head: 0.12, lf: [0.06, 0.06], lb: [-0.06, -0.06] },
        { af: [3.14, 3.14], ab: [-1.57, -1.57], head: 0, lf: [0.06, 0.06], lb: [-0.5, -0.5] },
        { af: [1.57, 0.0], ab: [1.57, 0.0], head: -0.12, lf: [0.06, 0.06], lb: [-0.06, -0.06] },
        { af: [1.57, 3.14], ab: [1.57, 3.14], head: 0.12, lf: [0.4, 0.4], lb: [-0.06, -0.06] },
      ];
      const A = Pz(Object.assign({ lean: 0, mouth: 'flat', eyes: 'robot', x: -1.2 + (Math.floor(q / 2) % 4) * 0.45 }, POS[(q + 5) % 6]));
      const B = Pz(Object.assign({ lean: 0, mouth: 'flat', eyes: 'robot', x: -1.2 + (Math.floor((q + 1) / 2) % 4) * 0.45 }, POS[q % 6]));
      return mixPose(A, B, k);
    } },
    griddy: { D: 3.6, f: (t) => {
      if (t > 2.9) return kf(t, [ // final: eller gözlük
        [2.9, Pz({ x: 0, lean: -0.05, af: [0.3, 0.6], ab: [-0.2, 0.4], mouth: 'smile', eyes: 'joy' })],
        [3.15, Pz({ x: 0, lean: -0.08, head: -0.08, lf: [0.18, 0.05], lb: [-0.18, -0.1], af: 'brow', ab: 'ear', mouth: 'open', eyes: 'cool' })],
        [3.6, Pz({ x: 0, lean: -0.08, head: -0.08, lf: [0.18, 0.05], lb: [-0.18, -0.1], af: 'brow', ab: 'ear', mouth: 'smile', eyes: 'cool' })]]);
      const ph = t * TAU * 1.9, s = Math.sin(ph), up = Math.max(0, s), dn = Math.max(0, -s);
      return Pz({ x: 0.25 * Math.sin(ph / 2), air: 0.25 * Math.abs(s), lean: 0.08,
        lf: [0.25 * up, 0.25 * up - 1.55 * up], lb: [-0.05 + 0.25 * dn, -0.05 + 0.25 * dn - 1.55 * dn], // sırayla topuk geriye: Griddy adımı
        af: [-0.9 * s + 0.3, -0.9 * s + 1.4], ab: [0.9 * s - 0.3, 0.9 * s + 1.4], mouth: 'open', eyes: 'joy' });
    } },
    takla: { D: 3.6, f: (t) => kf(t, [
      [0, (t) => runPose(t, -5.4 + t * 3.4)], [0.8, (t) => runPose(t, -5.4 + t * 3.4)],
      [0.98, Pz({ x: -2.4, lean: 0.35, lf: [0.8, -0.5], lb: [0.4, -0.9], af: [-0.9, -0.3], ab: [-1.0, -0.4], mouth: 'open' })],
      [1.12, Pz({ x: -1.9, air: 1.6, rot: 0.4, lean: 0.1, lf: [0.3, 0.1], lb: [0.1, -0.1], af: [2.9, 3.0], ab: [2.7, 2.9], mouth: 'open' })],
      [1.42, Pz({ x: -0.9, air: 3.2, rot: Math.PI, lean: 0.2, lf: [2.2, -0.1], lb: [2.0, -0.2], af: [1.7, 0.6], ab: [1.5, 0.5], mouth: 'open' })],
      [1.72, Pz({ x: 0.1, air: 1.4, rot: TAU - 0.4, lean: 0.1, lf: [0.6, 0.2], lb: [0.3, -0.1], af: [2.6, 2.8], ab: [2.4, 2.6], mouth: 'open' })],
      [1.88, Pz({ x: 0.4, air: 0, rot: TAU, lean: 0.25, lf: [0.75, -0.4], lb: [0.3, -0.8], af: [2.3, 2.6], ab: [2.1, 2.4], mouth: 'open', eyes: 'joy' })],
      [2.3, Pz({ x: 0.5, rot: TAU, lean: -0.08, head: -0.2, af: [2.65, 2.75], ab: [3.7, 3.8], mouth: 'open', eyes: 'joy' })],
      [3.6, Pz({ x: 0.5, rot: TAU, lean: -0.05, head: -0.1, af: [2.6, 2.7], ab: [3.65, 3.75], mouth: 'smile', eyes: 'joy' })]]) },
    direk: { D: 3.8, f: (t) => kf(t, [
      [0, (t) => runPose(t, -4.8 + t * 3.6)], [1.05, (t) => runPose(t, -4.8 + t * 3.6)],
      [1.3, Pz({ x: -0.6, lean: 0.12, lf: [-0.55, -1.5], lb: [0.08, 0.02], af: [1.3, 1.9], ab: [-1.0, -0.6], mouth: 'open' })],
      [1.45, Pz({ x: -0.4, lean: -0.22, lf: [1.45, 1.38], lb: [-0.05, -0.05], af: [-0.6, 0.2], ab: [1.6, 1.9], mouth: 'open' })],
      [1.75, Pz({ x: -0.6, lean: 0.0, lf: [0.5, 0.1], lb: [-0.05, -0.05], af: [-0.3, 0.3], ab: [1.2, 1.7], mouth: 'open', eyes: 'joy' })],
      [2.2, Pz({ x: -0.8, lean: 0.02, af: [1.65, 1.62], ab: [-0.2, 0.2], mouth: 'open', eyes: 'open' })],
      [2.9, Pz({ x: -0.8, lean: 0.0, af: [1.6, 1.58], ab: [-0.2, 0.2], mouth: 'smile', eyes: 'open', head: 0.05 })],
      [3.3, Pz({ x: -0.8, lean: -0.05, af: [2.8, 2.9], ab: [3.6, 3.7], mouth: 'open', eyes: 'joy', head: -0.15 })],
      [3.8, Pz({ x: -0.8, lean: -0.05, af: [2.8, 2.9], ab: [3.6, 3.7], mouth: 'smile', eyes: 'joy', head: -0.1 })]]) },
    taraftar: { D: 4.0, f: (t) => kf(t, [
      [0, (t) => runPose(t, -5.2 + t * 4)], [1.35, (t) => runPose(t, -5.2 + t * 4)],
      [1.5, Pz({ x: 0.4, lean: 0.3, lf: [0.75, -0.45], lb: [0.35, -0.8], af: [-0.6, 0.4], ab: [-0.8, 0.2], mouth: 'open' })],
      [1.8, Pz({ x: 1.0, air: 1.5, lean: -0.1, lf: [0.4, -0.6], lb: [-0.3, -1.0], af: [2.4, 2.5], ab: [3.75, 3.85], mouth: 'open', eyes: 'joy', head: -0.2 })],
      [2.1, Pz({ x: 1.2, lean: 0.08, lf: [0.3, -0.2], lb: [-0.2, -0.45], af: [2.4, 2.5], ab: [3.7, 3.8], mouth: 'open', eyes: 'joy' })],
      [2.5, Pz({ x: 1.2, lean: 0.04, head: 0.1, af: [2.3, 3.0], ab: 'ear', mouth: 'open' })],
      [2.9, Pz({ x: 1.2, lean: 0.04, head: 0.14, af: [1.6, 2.6], ab: 'ear', mouth: 'o' })],
      [3.3, Pz({ x: 1.2, lean: 0.04, head: 0.1, af: [2.6, 3.1], ab: 'ear', mouth: 'open' })],
      [4.0, Pz({ x: 1.2, lean: 0.04, head: 0.12, af: [1.7, 2.7], ab: 'ear', mouth: 'o' })]]) },
    selam: { D: 3.4, f: (t) => kf(t, [
      [0, Pz({ x: -0.2 })], [0.45, Pz({ x: -0.2, lean: -0.04, lf: [0.03, 0.03], lb: [-0.03, -0.03], af: 'brow', ab: [-0.04, -0.02], mouth: 'flat', head: -0.05 })],
      [2.7, Pz({ x: -0.2, lean: -0.04, lf: [0.03, 0.03], lb: [-0.03, -0.03], af: 'brow', ab: [-0.04, -0.02], mouth: 'flat', head: -0.05 })],
      [3.4, Pz({ x: -0.2, lean: 0.02, af: [0.2, 0.4], ab: [-0.1, 0.2], mouth: 'smile' })]]) },
    kupa: { D: 3.8, f: (t) => kf(t, [
      [0, Pz({ x: -0.6 })],
      [0.55, Pz({ x: -0.6, lean: 0.05, lf: [1.45, 0.05], lb: [0.15, -1.5], af: [0.8, 1.4], ab: [0.7, 1.3], mouth: 'smile' })],
      [1.4, Pz({ x: -0.6, lean: -0.05, head: -0.3, lf: [1.45, 0.05], lb: [0.15, -1.5], af: 'over', ab: 'over2', mouth: 'open', eyes: 'joy' })],
      [2.0, Pz({ x: -0.6, lean: -0.08, head: -0.35, lf: [1.45, 0.05], lb: [0.15, -1.5], af: 'over', ab: 'over2', mouth: 'open', eyes: 'joy' })],
      [2.6, Pz({ x: -0.6, lean: -0.02, head: -0.25, lf: [1.45, 0.05], lb: [0.15, -1.5], af: { x: 0.5, y: -2.0, b: 1 }, ab: { x: 0.0, y: -2.05, b: 1 }, mouth: 'open', eyes: 'joy' })],
      [3.2, Pz({ x: -0.6, lean: -0.08, head: -0.35, lf: [1.45, 0.05], lb: [0.15, -1.5], af: 'over', ab: 'over2', mouth: 'open', eyes: 'joy' })],
      [3.8, Pz({ x: -0.6, lean: -0.06, head: -0.3, lf: [1.45, 0.05], lb: [0.15, -1.5], af: 'over', ab: 'over2', mouth: 'smile', eyes: 'joy' })]]) },
    halay: { D: 3.2, f: (t) => {
      const b = (t % 1.6) / 1.6, step = Math.floor(b * 4);
      const legs = [[[0.35, 0.05], [-0.2, -0.3]], [[0.05, 0.02], [-0.05, -0.05]], [[0.95, 0.75], [-0.05, -0.08]], [[0.1, 0.0], [-0.1, -0.15]]][step];
      const sh = Math.sin(t * 22) * 0.05;
      const wave = Math.sin(t * 9) * 0.35;
      return Pz({ x: -0.4 + (step === 0 ? 0.15 : step === 2 ? 0.1 : 0), air: step === 2 ? 0.15 : 0, lean: 0.04 + sh, lf: legs[0], lb: legs[1], af: [2.55 + wave * 0.3, 2.9 + wave], ab: [-1.25, -0.5], mouth: 'open', eyes: 'joy', head: sh * 2 });
    } },
    kral: { D: 3.8, f: (t) => kf(t, [
      [0, Pz({ x: -0.3 })],
      [0.6, Pz({ x: -0.3, lean: -0.03, af: { x: 0.3, y: -2.3, b: 1 }, ab: { x: -0.2, y: -2.3, b: 1 }, mouth: 'smile', head: -0.1 })],
      [1.4, Pz({ x: -0.3, lean: -0.03, af: 'crown', ab: 'crown2', mouth: 'smile', head: -0.05 })],
      [1.7, Pz({ x: -0.3, lean: -0.03, af: 'crown', ab: 'crown2', mouth: 'smile', head: -0.05 })],
      [2.3, Pz({ x: -0.3, lean: -0.08, head: -0.22, af: [0.9, 2.3], ab: [-0.9, -2.2], mouth: 'smile', eyes: 'open' })],
      [3.8, Pz({ x: -0.3, lean: -0.1, head: -0.25, af: [0.9, 2.3], ab: [-0.9, -2.2], mouth: 'smile', eyes: 'open' })]]) },
    buz: { D: 3.4, f: (t) => kf(t, [
      [0, Pz({ x: -0.3 })],
      [0.5, Pz({ x: -0.3, lean: -0.08, head: -0.12, lf: [0.18, 0.12], lb: [-0.16, -0.12], af: 'cross1', ab: 'cross2', mouth: 'flat', eyes: 'cool' })],
      [3.0, Pz({ x: -0.3, lean: -0.1, head: -0.16, lf: [0.18, 0.12], lb: [-0.16, -0.12], af: 'cross1', ab: 'cross2', mouth: 'flat', eyes: 'cool' })],
      [3.4, Pz({ x: -0.3, lean: -0.06, head: -0.1, lf: [0.18, 0.12], lb: [-0.16, -0.12], af: 'cross1', ab: 'cross2', mouth: 'smile', eyes: 'cool' })]]) },
    okcu: { D: 3.6, f: (t) => kf(t, [
      [0, Pz({ x: -0.8 })],
      [0.5, Pz({ x: -0.8, lean: -0.08, lf: [0.95, 0.05], lb: [-0.62, -0.7], af: [2.05, 2.05], ab: [1.9, 3.5], mouth: 'flat' })],
      [1.5, Pz({ x: -0.8, lean: -0.1, lf: [0.95, 0.05], lb: [-0.62, -0.7], af: [2.05, 2.05], ab: 'chin', mouth: 'flat', head: -0.12 })],
      [1.62, Pz({ x: -0.8, lean: -0.12, lf: [0.95, 0.05], lb: [-0.62, -0.7], af: [2.05, 2.05], ab: [-1.7, -1.9], mouth: 'open', head: -0.15 })],
      [2.6, Pz({ x: -0.8, lean: -0.1, lf: [0.95, 0.05], lb: [-0.62, -0.7], af: [2.05, 2.05], ab: [-1.7, -1.9], mouth: 'smile', head: -0.2 })],
      [3.6, Pz({ x: -0.8, lean: 0.0, af: [2.9, 3.0], ab: [-0.2, 0.2], mouth: 'smile', eyes: 'joy' })]]) },
  };

  function drawPuppet(g, P, ch, cos, u, ox, oy, alpha) {
    const R = rigOf(P), skin = skinOf(ch), c1 = ch.c1 || '#e63946', c2 = ch.c2 || '#ffffff';
    const boot = BOOTS.find(b => b.id === cos.boot) || BOOTS[0];
    const band = BANDS.find(b => b.id === cos.band) || BANDS[0];
    const armb = ARMS.find(b => b.id === cos.arm) || ARMS[0];
    const lw = 0.11;
    g.save();
    g.translate(ox, oy); g.scale(u, u);
    if (alpha != null) g.globalAlpha = alpha;
    // gölge
    g.fillStyle = 'rgba(0,0,0,0.3)';
    const sw = Math.max(0.6, 2.0 - (P.air || 0) * 0.3);
    g.beginPath(); g.ellipse(R.hip.x + 0.2, 0.02, sw, 0.26, 0, 0, TAU); g.fill();
    // gövde dönüşü (takla)
    if (P.rot) { const px = R.hip.x + Math.sin(P.lean) * 1.2, py = R.hip.y - 1.2; g.translate(px, py); g.rotate(P.rot); g.translate(-px, -py); }
    g.lineJoin = 'round'; g.lineCap = 'round';
    const J = { hip: R.hip, hc: R.hc };
    function leg(L, back) {
      const hx = R.hip.x + (back ? -0.12 : 0.12), hy = R.hip.y;
      const knee = { x: R.hip.x + L.k.x, y: hy + L.k.y }, ank = { x: R.hip.x + L.a.x, y: hy + L.a.y };
      const ank2 = { x: lerp(knee.x, ank.x, 0.9), y: lerp(knee.y, ank.y, 0.9) };
      const sock = back ? shade(c1, -0.35) : c1;
      g.strokeStyle = INK; g.lineWidth = 0.78 + lw * 2;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(knee.x, knee.y); g.stroke();
      g.lineCap = 'butt'; g.lineWidth = 0.66 + lw * 2; g.beginPath(); g.moveTo(knee.x, knee.y); g.lineTo(ank2.x, ank2.y); g.stroke(); g.lineCap = 'round';
      g.strokeStyle = back ? shade(skin, -0.2) : skin; g.lineWidth = 0.7; g.beginPath(); g.moveTo(hx, hy); g.lineTo(knee.x, knee.y); g.stroke();
      g.strokeStyle = sock; g.lineWidth = 0.66; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(lerp(knee.x, ank.x, 0.18), lerp(knee.y, ank.y, 0.18)); g.lineTo(ank2.x, ank2.y); g.stroke(); g.lineCap = 'round';
      g.strokeStyle = back ? shade(c2, -0.3) : c2; g.lineWidth = 0.98;
      g.beginPath(); g.moveTo(hx, hy - 0.1); g.lineTo(lerp(hx, knee.x, 0.5), lerp(hy, knee.y, 0.5)); g.stroke();
      // krampon
      const sa = Math.atan2(ank.x - knee.x, ank.y - knee.y);
      g.save(); g.translate(ank.x, ank.y); g.rotate(-sa);
      g.fillStyle = back ? shade(boot.c, -0.3) : boot.c; g.strokeStyle = INK; g.lineWidth = lw;
      g.beginPath(); g.moveTo(-0.28, -0.22); g.quadraticCurveTo(0.2, -0.32, 0.72, 0.02); g.quadraticCurveTo(0.78, 0.24, 0.55, 0.26); g.lineTo(-0.32, 0.26); g.quadraticCurveTo(-0.42, 0, -0.28, -0.22); g.fill(); g.stroke();
      g.fillStyle = back ? shade(boot.s, -0.35) : boot.s; g.fillRect(-0.15, 0.04, 0.5, 0.07);
      g.fillStyle = 'rgba(10,14,20,0.9)'; for (let i = 0; i < 3; i++) g.fillRect(-0.2 + i * 0.3, 0.26, 0.1, 0.07);
      g.restore();
      return { knee, ank };
    }
    function arm(A, back) {
      const sx = R.sh.x + (back ? -0.15 : 0.12), sy = R.sh.y;
      const el = { x: sx + Math.sin(A[0]) * LN.up, y: sy + Math.cos(A[0]) * LN.up };
      const hd = { x: el.x + Math.sin(A[1]) * LN.fo, y: el.y + Math.cos(A[1]) * LN.fo };
      const sk = back ? shade(skin, -0.2) : skin;
      g.strokeStyle = INK; g.lineWidth = 0.52 + lw * 2;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(el.x, el.y); g.lineTo(hd.x, hd.y); g.stroke();
      g.strokeStyle = sk; g.lineWidth = 0.46;
      g.beginPath(); g.moveTo(lerp(sx, el.x, 0.5), lerp(sy, el.y, 0.5)); g.lineTo(el.x, el.y); g.lineTo(hd.x, hd.y); g.stroke();
      g.strokeStyle = back ? shade(c1, -0.35) : c1; g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(lerp(sx, el.x, 0.55), lerp(sy, el.y, 0.55)); g.stroke();
      // kaptan pazubendi (ön kol)
      if (!back && armb.c) {
        const p0 = { x: lerp(sx, el.x, 0.32), y: lerp(sy, el.y, 0.32) }, p1 = { x: lerp(sx, el.x, 0.5), y: lerp(sy, el.y, 0.5) };
        g.strokeStyle = INK; g.lineWidth = 0.72; g.lineCap = 'butt'; g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke();
        g.strokeStyle = armb.c; g.lineWidth = 0.62; g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke(); g.lineCap = 'round';
        g.save(); g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2); g.fillStyle = armb.s; g.font = '900 0.36px Rubik, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('C', 0, 0.02); g.restore();
      }
      // bileklik
      if (band.c) {
        const bc = band.c === 'team' ? c1 : band.c, bs = band.c === 'team' ? c2 : band.s;
        const q0 = { x: lerp(el.x, hd.x, 0.66), y: lerp(el.y, hd.y, 0.66) }, q1 = { x: lerp(el.x, hd.x, 0.84), y: lerp(el.y, hd.y, 0.84) };
        g.lineCap = 'butt';
        g.strokeStyle = INK; g.lineWidth = 0.6; g.beginPath(); g.moveTo(q0.x, q0.y); g.lineTo(q1.x, q1.y); g.stroke();
        g.strokeStyle = back ? shade(bc, -0.3) : bc; g.lineWidth = 0.5; g.beginPath(); g.moveTo(q0.x, q0.y); g.lineTo(q1.x, q1.y); g.stroke();
        g.strokeStyle = back ? shade(bs, -0.3) : bs; g.lineWidth = 0.14; const qm = { x: (q0.x + q1.x) / 2, y: (q0.y + q1.y) / 2 };
        g.beginPath(); g.moveTo(lerp(q0.x, qm.x, 0.5), lerp(q0.y, qm.y, 0.5)); g.lineTo(lerp(q1.x, qm.x, 0.5), lerp(q1.y, qm.y, 0.5)); g.stroke();
        g.lineCap = 'round';
      }
      g.fillStyle = sk; g.strokeStyle = INK; g.lineWidth = lw;
      g.beginPath(); g.arc(hd.x, hd.y, 0.27, 0, TAU); g.fill(); g.stroke();
      return { el, hd };
    }
    function torso() {
      g.save(); g.translate(R.hip.x, R.hip.y); g.rotate(P.lean);
      const tw = 1.25, th = LN.to;
      const path = () => { g.beginPath(); g.moveTo(-tw * 0.55, 0.15); g.lineTo(-tw * 0.62, -th + 0.35); g.quadraticCurveTo(-tw * 0.55, -th - 0.05, 0, -th); g.quadraticCurveTo(tw * 0.62, -th - 0.02, tw * 0.6, -th + 0.4); g.quadraticCurveTo(tw * 0.72, -th * 0.5, tw * 0.55, 0.15); g.closePath(); };
      path(); g.fillStyle = c1; g.fill();
      g.save(); path(); g.clip(); jerseyPattern(g, ch.pattern, c2, -tw, -th - 0.2, tw * 2, th + 0.6); g.restore();
      path(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke();
      g.font = '900 0.85px Rubik, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const light = lum(c1) > 0.6; g.lineWidth = 0.1; g.strokeStyle = light ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.6)';
      const num = String(ch.number == null ? 10 : ch.number);
      g.strokeText(num, 0.08, -th * 0.5); g.fillStyle = light ? '#111' : '#fff'; g.fillText(num, 0.08, -th * 0.5);
      g.fillStyle = c2; g.strokeStyle = INK; g.lineWidth = lw;
      g.beginPath(); g.moveTo(-tw * 0.58, -0.05); g.lineTo(tw * 0.58, -0.05); g.lineTo(tw * 0.6, 0.55); g.lineTo(-tw * 0.6, 0.55); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    function head() {
      const r = LN.hd;
      g.save(); g.translate(R.hc.x, R.hc.y); g.rotate(P.head || 0);
      g.fillStyle = skin; g.strokeStyle = INK; g.lineWidth = lw;
      g.beginPath(); g.rect(-0.22, r * 0.6, 0.44, 0.45); g.fill(); g.stroke();
      hairBack(g, r, ch);
      g.fillStyle = skin; g.beginPath(); g.ellipse(0, 0, r * 0.95, r, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(-0.36, 0.16, 0.15, 0.21, -0.15, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(r * 0.9, -0.05); g.quadraticCurveTo(r * 1.12, 0.12, r * 0.9, 0.22); g.fill(); g.stroke();
      face(g, r, ch, P, skin);
      hairFront(g, r, ch);
      g.restore();
    }
    const bl = leg(R.B, true); const ba = arm(P.ab, true);
    torso();
    const fl = leg(R.F, false);
    head();
    const fa = arm(P.af, false);
    J.hF = fa.hd; J.hB = ba.hd; J.kF = fl.knee; J.kB = bl.knee; J.fF = fl.ank; J.fB = bl.ank; J.tt = R.tt;
    g.restore();
    // canvas koordinatına çevir
    const tf = (p) => {
      let x = p.x, y = p.y;
      if (P.rot) { const px = R.hip.x + Math.sin(P.lean) * 1.2, py = R.hip.y - 1.2, c = Math.cos(P.rot), s = Math.sin(P.rot); const dx = x - px, dy = y - py; x = px + dx * c - dy * s; y = py + dx * s + dy * c; }
      return { x: ox + x * u, y: oy + y * u };
    };
    const out = {}; for (const k in J) out[k] = tf(J[k]);
    out.u = u;
    return out;
  }
  function jerseyPattern(g, pat, c, x, y, w, h) {
    g.fillStyle = c; const step = 0.42;
    switch (pat) {
      case 'dikey': for (let i = x; i < x + w; i += step * 2) g.fillRect(i, y, step, h); break;
      case 'yatay': for (let i = y; i < y + h; i += step * 2) g.fillRect(x, i, w, step); break;
      case 'yarim': g.fillRect(x + w / 2, y, w / 2, h); break;
      case 'capraz': g.beginPath(); g.moveTo(x, y + h * 0.25); g.lineTo(x + w, y + h * 0.65); g.lineTo(x + w, y + h * 0.85); g.lineTo(x, y + h * 0.45); g.fill(); break;
      case 'halka': g.fillRect(x, y + h * 0.42, w, h * 0.16); break;
      case 'dama': for (let i = 0; i * step < w; i++) for (let j = 0; j * step < h; j++) if ((i + j) % 2) g.fillRect(x + i * step, y + j * step, step, step); break;
      case 'sevron': g.beginPath(); g.moveTo(x, y + h * 0.3); g.lineTo(x + w / 2, y + h * 0.5); g.lineTo(x + w, y + h * 0.3); g.lineTo(x + w, y + h * 0.45); g.lineTo(x + w / 2, y + h * 0.65); g.lineTo(x, y + h * 0.45); g.fill(); break;
      default: g.fillRect(x, y + 0.15, w, 0.22);
    }
  }
  function capPath(g, r, f, fy, n) {
    g.beginPath(); g.moveTo(f * r, fy * r);
    g.quadraticCurveTo(r * 0.15, fy * r - 0.02, -r * 0.12, -r * 0.18); g.lineTo(-r * 0.14, r * 0.2);
    g.quadraticCurveTo(-r * 0.3, r * 0.05, -r * 0.6, r * 0.08); g.quadraticCurveTo(-r * 0.7, n * r, -r * 0.55, (n + 0.1) * r);
    g.lineTo(-r * 1.3, r * 0.6); g.lineTo(-r * 1.3, -r * 1.4); g.lineTo(r * 1.4, -r * 1.4); g.lineTo(r * 1.4, fy * r - 0.3); g.closePath();
  }
  function cap(g, r, col, f, fy, n) {
    g.save(); g.beginPath(); g.ellipse(0, -0.02, r * 1.02, r * 1.07, 0, 0, TAU); g.clip();
    capPath(g, r, f, fy, n); g.fillStyle = col; g.fill();
    g.strokeStyle = shade(col, 0.28); g.lineWidth = 0.07; g.globalAlpha *= 0.7; g.beginPath(); g.arc(-0.05, -0.05, r * 0.78, -Math.PI * 0.85, -Math.PI * 0.45); g.stroke();
    g.restore();
    g.save(); capPath(g, r, f, fy, n); g.clip(); g.strokeStyle = INK; g.lineWidth = 0.1; g.beginPath(); g.ellipse(0, -0.02, r * 1.02, r * 1.07, 0, 0, TAU); g.stroke(); g.restore();
  }
  function hairBack(g, r, ch) {
    const hc = ch.hairColor || '#1b1b1b'; g.fillStyle = hc; g.strokeStyle = INK; g.lineWidth = 0.1;
    if (ch.hair === 'afro') { const pf = [[-0.2, -0.55, 0.85], [0.35, -0.75, 0.6], [-0.8, -0.2, 0.7], [-0.75, 0.35, 0.55], [-0.15, -0.95, 0.55]]; g.beginPath(); for (const [x, y, q] of pf) { g.moveTo(x * r + q * r, y * r); g.arc(x * r, y * r, q * r, 0, TAU); } g.stroke(); g.fill(); }
    else if (ch.hair === 'uzun') { g.beginPath(); g.moveTo(-r * 0.1, -r * 0.9); g.quadraticCurveTo(-r * 1.35, -r * 0.7, -r * 1.15, r * 0.6); g.quadraticCurveTo(-r * 1.1, r * 1.5, -r * 0.55, r * 1.75); g.quadraticCurveTo(-r * 0.45, r * 1.1, -r * 0.3, r * 0.4); g.closePath(); g.fill(); g.stroke(); }
    else if (ch.hair === 'atkuyrugu') { g.beginPath(); g.moveTo(-r * 0.85, -r * 0.45); g.quadraticCurveTo(-r * 1.75, -r * 0.2, -r * 1.45, r * 0.9); g.quadraticCurveTo(-r * 1.25, r * 0.4, -r * 0.8, -r * 0.1); g.closePath(); g.fill(); g.stroke(); }
  }
  function hairFront(g, r, ch) {
    const hc = ch.hairColor || '#1b1b1b';
    switch (ch.hair) {
      case 'yok': break;
      case 'kase': cap(g, r, hc, 0.92, -0.38, 0.55); break;
      case 'diken': {
        cap(g, r, hc, 0.58, -0.6, 0.4); g.fillStyle = hc; g.strokeStyle = INK; g.lineWidth = 0.09;
        for (let k = 0; k < 7; k++) { const a = -2.75 + k * 0.32, len = 1.42 + (k % 2) * 0.12; g.beginPath(); g.moveTo(Math.cos(a - 0.16) * r * 0.88, Math.sin(a - 0.16) * r * 0.92); g.lineTo(Math.cos(a + 0.12) * r * len, Math.sin(a + 0.12) * r * len); g.lineTo(Math.cos(a + 0.16) * r * 0.88, Math.sin(a + 0.16) * r * 0.92); g.fill(); g.stroke(); }
        break;
      }
      case 'ibik': g.fillStyle = hc; g.strokeStyle = INK; g.lineWidth = 0.09; g.beginPath(); g.moveTo(r * 0.55, -r * 0.78); g.quadraticCurveTo(r * 0.5, -r * 1.55, -r * 0.1, -r * 1.65); g.quadraticCurveTo(-r * 0.75, -r * 1.5, -r * 0.95, -r * 0.55); g.quadraticCurveTo(-r * 0.3, -r * 1.05, r * 0.55, -r * 0.78); g.fill(); g.stroke(); break;
      case 'afro': cap(g, r, hc, 0.7, -0.55, 0.5); break;
      case 'uzun': cap(g, r, hc, 0.75, -0.5, 0.6); break;
      case 'atkuyrugu': cap(g, r, hc, 0.66, -0.58, 0.3); break;
      default: cap(g, r, hc, 0.62, -0.62, 0.42);
    }
    if (ch.acc === 'biyik') { g.fillStyle = hc; g.beginPath(); g.ellipse(r * 0.72, 0.28, 0.24, 0.08, -0.15, 0, TAU); g.fill(); }
  }
  function face(g, r, ch, P, skin) {
    const ex = r * 0.48, ey = -0.1, e = P.eyes;
    g.fillStyle = 'rgba(255,110,110,0.22)'; g.beginPath(); g.ellipse(r * 0.42, 0.3, 0.2, 0.12, 0, 0, TAU); g.fill();
    if (e === 'joy') { g.strokeStyle = 'rgba(20,14,10,0.95)'; g.lineWidth = 0.08; g.beginPath(); g.arc(ex, ey + 0.06, 0.17, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
    else if (e === 'cool') {
      g.fillStyle = '#121212'; g.beginPath(); g.moveTo(ex - 0.32, ey - 0.16); g.lineTo(ex + 0.36, ey - 0.16); g.quadraticCurveTo(ex + 0.34, ey + 0.2, ex + 0.02, ey + 0.18); g.quadraticCurveTo(ex - 0.3, ey + 0.16, ex - 0.32, ey - 0.16); g.fill();
      g.strokeStyle = '#121212'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(ex - 0.3, ey - 0.12); g.lineTo(-r * 0.3, ey - 0.08); g.stroke();
      g.strokeStyle = 'rgba(191,233,255,0.8)'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(ex + 0.12, ey - 0.08); g.lineTo(ex + 0.22, ey + 0.04); g.stroke();
    } else if (e === 'robot') {
      g.fillStyle = '#fff'; g.strokeStyle = 'rgba(20,14,10,0.9)'; g.lineWidth = 0.055; g.fillRect(ex - 0.16, ey - 0.16, 0.32, 0.3); g.strokeRect(ex - 0.16, ey - 0.16, 0.32, 0.3);
      g.fillStyle = '#111'; g.fillRect(ex - 0.02, ey - 0.06, 0.12, 0.12);
    } else {
      g.fillStyle = '#fff'; g.strokeStyle = 'rgba(20,14,10,0.9)'; g.lineWidth = 0.055;
      g.beginPath(); g.ellipse(ex, ey, 0.17, 0.23, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#5a3a1e'; g.beginPath(); g.arc(ex + 0.06, ey, 0.12, 0, TAU); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(ex + 0.06, ey, 0.065, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + 0.1, ey - 0.045, 0.032, 0, TAU); g.fill();
    }
    g.strokeStyle = shade(ch.hairColor || '#1b1b1b', -0.15); g.lineCap = 'round'; g.lineWidth = 0.095;
    g.beginPath(); g.moveTo(ex - 0.21, ey - (e === 'joy' ? 0.42 : 0.36)); g.quadraticCurveTo(ex, ey - (e === 'joy' ? 0.54 : 0.46), ex + 0.21, ey - (e === 'joy' ? 0.43 : 0.37)); g.stroke();
    const mx = r * 0.6, my = 0.44;
    g.strokeStyle = 'rgba(70,25,20,0.9)'; g.lineWidth = 0.065; g.beginPath();
    switch (P.mouth) {
      case 'open': g.fillStyle = '#5a1a16'; g.moveTo(mx - 0.2, my - 0.08); g.quadraticCurveTo(mx + 0.02, my + 0.38, mx + 0.24, my - 0.08); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.fillRect(mx - 0.12, my - 0.07, 0.28, 0.06); break;
      case 'o': g.fillStyle = '#5a1a16'; g.ellipse(mx + 0.06, my + 0.02, 0.08, 0.1, 0, 0, TAU); g.fill(); g.stroke(); break;
      case 'flat': g.moveTo(mx - 0.1, my + 0.02); g.lineTo(mx + 0.14, my); g.stroke(); break;
      default: g.moveTo(mx - 0.15, my - 0.02); g.quadraticCurveTo(mx + 0.02, my + 0.15, mx + 0.18, my - 0.04); g.stroke();
    }
  }

  // ---------------------------------------------------------------- önizleme sahnesi
  const PV = new WeakMap();
  let crowdOverride = null;
  function crowdCols() { if (crowdOverride) return crowdOverride; const s = S(); const k = s && s.club ? I().club(s.club) : { c1: '#e63946', c2: '#ffffff' }; return [k.c1, k.c2, '#2c3e50', '#f4d35e', '#e9ecef']; }
  function drawScene(g, w, h, gy, celId, t, st) {
    // tribün
    const sky = g.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#08302f'); sky.addColorStop(1, '#0d4a44');
    g.fillStyle = sky; g.fillRect(0, 0, w, gy);
    const cols = crowdCols();
    const hype = celId === 'taraftar' ? (t > 1.6 ? 1 : 0.2) : celId === 'sus' && t > 1.0 && t < 3.0 ? 0 : 0.35;
    const rows = 4, top = gy * 0.12, rowH = (gy * 0.5) / rows;
    for (let rI = 0; rI < rows; rI++) {
      const y0 = top + rI * rowH;
      g.fillStyle = rI % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.2)'; g.fillRect(0, y0, w, rowH);
      for (let x = 6 + (rI % 2) * 6; x < w; x += 12) {
        const hsh = hashStr(rI + ':' + x) % 1000 / 1000;
        const bob = Math.max(0, Math.sin(t * (8 + hsh * 4) + hsh * 9)) * hype * rowH * 0.35;
        g.fillStyle = cols[Math.floor(hsh * cols.length)];
        g.beginPath(); g.arc(x, y0 + rowH * 0.6 - bob, rowH * 0.28, 0, TAU); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - rowH * 0.3, y0 + rowH * 0.82 - bob, rowH * 0.6, rowH * 0.3);
      }
    }
    // reklam panoları: aktif sponsorlar
    const by = top + rows * rowH + gy * 0.06, bh = gy * 0.16;
    g.fillStyle = '#0b1416'; g.fillRect(0, by, w, bh);
    const sp = st && st.sp ? st.sp.active.map(c => BRAND[c.brand]) : [];
    const ads = sp.length ? sp : [{ name: 'ROUNDIES', c1: '#0d5c4f', c2: '#ffd23f' }, { name: crowdOverride ? 'GOOOL!' : 'KARİYER MODU', c1: '#08302f', c2: '#ffffff' }];
    const aw = Math.max(120, w / Math.max(2, ads.length));
    const off = (t * 22) % (aw * ads.length);
    for (let i = -1; i < Math.ceil(w / aw) + 1; i++) {
      const a = ads[((i % ads.length) + ads.length) % ads.length], x = i * aw - off + (aw * ads.length) * Math.ceil(off / (aw * ads.length));
      g.fillStyle = a.c1; g.fillRect(x + 1, by + 2, aw - 2, bh - 4);
      g.fillStyle = a.c2; g.font = `900 ${Math.round(bh * 0.46)}px Rubik, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(a.name.toUpperCase(), x + aw / 2, by + bh / 2 + 1);
    }
    // çim
    const gr = g.createLinearGradient(0, by + bh, 0, h);
    gr.addColorStop(0, '#1f6b45'); gr.addColorStop(1, '#17573a');
    g.fillStyle = gr; g.fillRect(0, by + bh, w, h - by - bh);
    for (let x = -((t * 0) % 60); x < w; x += 60) { g.fillStyle = 'rgba(255,255,255,0.035)'; g.fillRect(x, by + bh, 30, h); }
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, gy + 6); g.lineTo(w, gy + 6); g.stroke();
  }
  function heartPath(g, x, y, s) { g.beginPath(); g.moveTo(x, y + s * 0.35); g.bezierCurveTo(x - s * 1.1, y - s * 0.4, x - s * 0.45, y - s * 1.1, x, y - s * 0.45); g.bezierCurveTo(x + s * 0.45, y - s * 1.1, x + s * 1.1, y - s * 0.4, x, y + s * 0.35); g.closePath(); }
  function drawCup(g, x, y, s, col) {
    const c = col || '#ffd23f', d = shade(c, -0.3), l = shade(c, 0.35);
    g.save(); g.translate(x, y); g.lineWidth = Math.max(1, s * 0.06); g.strokeStyle = INK;
    g.fillStyle = d; g.fillRect(-s * 0.32, s * 0.55, s * 0.64, s * 0.18); g.strokeRect(-s * 0.32, s * 0.55, s * 0.64, s * 0.18);
    g.fillStyle = c; g.beginPath(); g.moveTo(-s * 0.08, s * 0.55); g.lineTo(-s * 0.06, s * 0.25); g.lineTo(s * 0.06, s * 0.25); g.lineTo(s * 0.08, s * 0.55); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-s * 0.42, -s * 0.5); g.quadraticCurveTo(-s * 0.42, s * 0.28, 0, s * 0.28); g.quadraticCurveTo(s * 0.42, s * 0.28, s * 0.42, -s * 0.5); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(-s * 0.48, -s * 0.22, s * 0.15, Math.PI * 0.5, Math.PI * 1.5); g.stroke(); g.beginPath(); g.arc(s * 0.48, -s * 0.22, s * 0.15, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
    g.fillStyle = l; g.fillRect(-s * 0.26, -s * 0.42, s * 0.08, s * 0.5);
    g.restore();
  }
  function drawCrown(g, x, y, s) {
    g.save(); g.translate(x, y); g.fillStyle = '#ffd23f'; g.strokeStyle = INK; g.lineWidth = Math.max(1, s * 0.07);
    g.beginPath(); g.moveTo(-s * 0.55, s * 0.25); g.lineTo(-s * 0.6, -s * 0.35); g.lineTo(-s * 0.25, -s * 0.05); g.lineTo(0, -s * 0.5); g.lineTo(s * 0.25, -s * 0.05); g.lineTo(s * 0.6, -s * 0.35); g.lineTo(s * 0.55, s * 0.25); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#e63946'; g.beginPath(); g.arc(0, s * 0.05, s * 0.09, 0, TAU); g.fill();
    g.restore();
  }
  // ---- GOL SEVİNCİ ARA SAHNESİ: gol atınca ekranın altında tam boy karakter sevinci yapar ----
  const CUT = { el: null, cv: null, raf: 0, until: 0 };
  function playCut(ch, celId, o) {
    if (typeof document === 'undefined') return false;
    o = o || {};
    const A = ANIM[celId] || ANIM.klasik, cel = CEL[celId] || CEL.klasik;
    if (!CUT.el) {
      CUT.el = document.createElement('div'); CUT.el.className = 'cxstyle-cut hidden';
      CUT.el.innerHTML = '<div class="cxstyle-cut-h"><span class="cxstyle-cut-ic"></span><div><small>GOL SEVİNCİ</small><b></b></div><em></em></div><canvas width="720" height="300"></canvas>';
      document.body.appendChild(CUT.el); CUT.cv = CUT.el.querySelector('canvas');
    }
    TP.Icons.setText(CUT.el.querySelector('.cxstyle-cut-ic'), cel.icon || '🎉');
    CUT.el.querySelector('b').textContent = (cel.name || '').toLocaleUpperCase('tr');
    CUT.el.querySelector('em').textContent = o.who || ch.name || '';
    CUT.el.style.setProperty('--cc', o.color || cel.col || '#ffd23f');
    PV.delete(CUT.cv);
    const cos = o.cos || { boot: 'siyah', band: 'yok', arm: 'yok' };
    const t0 = performance.now(), dur = A.D * 1000 + 250;
    CUT.until = t0 + dur;
    CUT.el.classList.remove('hidden', 'out'); void CUT.el.offsetWidth; CUT.el.classList.add('in');
    cancelAnimationFrame(CUT.raf);
    const loop = (now) => {
      if (now > CUT.until) { CUT.el.classList.remove('in'); CUT.el.classList.add('out'); setTimeout(() => { if (performance.now() > CUT.until) CUT.el.classList.add('hidden'); }, 420); crowdOverride = null; return; }
      crowdOverride = o.crowd || null;
      try { drawPreview(CUT.cv, celId, ch, cos, o.st || null); } catch (e) { console.error(e); CUT.el.classList.add('hidden'); crowdOverride = null; return; }
      crowdOverride = null;
      CUT.raf = requestAnimationFrame(loop);
    };
    CUT.raf = requestAnimationFrame(loop);
    return true;
  }
  TP.CelebCut = {
    play: playCut,
    // kariyer dışı maçlar için: açık (ücretsiz/başlangıç) sevinçlerden rastgele biri
    randomFree() { const free = CELS.filter(c => c.req.k === 'free' || c.req.k === 'goals' && c.req.n <= 30 || ['ucak', 'kalp', 'sus', 'robot', 'takla', 'griddy', 'diz'].includes(c.id)); return pick(free.length ? free : CELS).id; },
  };

  function drawPreview(cv, celId, ch, cos, st) {
    const { g, w, h } = prepCanvas(cv);
    let S0 = PV.get(cv);
    const now = performance.now() / 1000;
    if (!S0 || S0.cel !== celId) { S0 = { cel: celId, t0: now, last: now, parts: [], pt: 0 }; PV.set(cv, S0); }
    const A = ANIM[celId] || ANIM.klasik;
    const dt = Math.min(0.05, now - S0.last); S0.last = now;
    const t = (now - S0.t0) % A.D, pt = S0.pt; S0.pt = t;
    const wrapped = t < pt;
    if (wrapped) S0.parts = S0.parts.filter(p => p.keep);
    const gy = h * 0.9;
    drawScene(g, w, h, gy - 6, celId, t, st);
    const u = h / 16.5, ox = w * 0.46, oy = gy;
    const P = A.f(t);
    // halay: arkada iki takım arkadaşı
    let fade = 1;
    if (t < 0.18) fade = t / 0.18; else if (t > A.D - 0.22) fade = (A.D - t) / 0.22;
    if (celId === 'halay') {
      const mate = Object.assign({}, ch, { name: 'Takım', hair: 'kisa', hairColor: '#2b1d14', number: 7, skin: '#e0ac69' });
      drawPuppet(g, Object.assign({}, P, { x: P.x - 2.7 }), mate, { boot: 'siyah', band: 'yok', arm: 'yok' }, u * 0.92, ox, oy - 4, 0.55 * fade);
      drawPuppet(g, Object.assign({}, P, { x: P.x + 2.7 }), Object.assign({}, mate, { number: 4, skin: '#c68642', hairColor: '#111' }), { boot: 'siyah', band: 'yok', arm: 'yok' }, u * 0.92, ox, oy - 4, 0.55 * fade);
    }
    // direk sahne objesi
    const postX = ox + 4.75 * u;
    let shake = 0;
    if (celId === 'direk') { const k = t - 1.45; if (k > 0 && k < 0.8) shake = Math.sin(k * 60) * (1 - k / 0.8) * 3; drawPost(g, postX + shake, oy, u); }
    const J = drawPuppet(g, P, ch, cos, u, ox, oy, fade);
    // sahne ekleri
    const cross = (a) => pt < a && t >= a && !wrapped;
    const add = (p) => S0.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, life: 1, max: 1, size: 3, rot: 0, vr: 0, shape: 'c', col: '#fff' }, p));
    const U = u;
    switch (celId) {
      case 'klasik': if (cross(1.55) || cross(2.45)) for (let i = 0; i < 26; i++) add({ x: J.hF.x, y: J.hF.y, vx: (rnd() - 0.5) * 220, vy: -rnd() * 220, g: 380, life: 1.2, max: 1.2, shape: 'r', size: 4, col: pick([ch.c1, ch.c2, '#ffd23f', '#fff']), vr: (rnd() - 0.5) * 12 }); break;
      case 'ucak': for (const hp of [J.hF, J.hB]) add({ x: hp.x, y: hp.y, life: 0.9, max: 0.9, size: 3, col: 'rgba(255,255,255,0.8)', shape: 'g' }); break;
      case 'diz': if (t > 1.35 && t < 2.3) for (const k of [J.kF, J.kB]) add({ x: k.x - 4, y: oy - 3, vx: -40 - rnd() * 60, vy: -rnd() * 90, g: 300, life: 0.6, max: 0.6, shape: 'r', size: 3, col: pick(['#3c7a2a', '#86c06c', '#a0855b']) }); break;
      case 'kalp': if (t > 0.6 && t < 2.8 && Math.floor(t * 3) !== Math.floor(pt * 3)) add({ x: (J.hF.x + J.hB.x) / 2 + 8, y: (J.hF.y + J.hB.y) / 2 - 4, vx: 8 + rnd() * 18, vy: -50 - rnd() * 20, life: 1.8, max: 1.8, shape: 'heart', size: 7 + rnd() * 5, col: pick(['#ff4d6d', '#ff8fab', '#ff2e63']) }); break;
      case 'sus': if (t > 1.0 && t < 2.9 && Math.floor(t * 1.6) !== Math.floor(pt * 1.6)) add({ x: J.hc.x, y: J.hc.y, life: 1.1, max: 1.1, shape: 'ring', r0: 90, r1: 10, col: 'rgba(232,241,255,0.9)' });
        if (cross(1.3)) add({ x: J.hc.x + 36, y: J.hc.y - 30, vy: -14, life: 1.6, max: 1.6, shape: 'txt', txt: 'ŞŞŞT…', size: 18, col: '#e8f1ff' }); break;
      case 'robot': if (Math.floor(t * 3.2) !== Math.floor(pt * 3.2)) { for (let i = 0; i < 6; i++) add({ x: J.hF.x, y: J.hF.y, vx: (rnd() - 0.5) * 120, vy: (rnd() - 0.5) * 120, life: 0.35, max: 0.35, shape: 'r', size: 3, col: pick(['#7fd1ff', '#c0c0c0']) }); add({ x: J.hc.x + 30, y: J.hc.y - 26, vy: -20, life: 0.7, max: 0.7, shape: 'txt', txt: pick(['BİP', 'BOP', 'BZZT']), size: 13, col: '#7fd1ff' }); } break;
      case 'takla': if (cross(1.12) || cross(1.88)) add({ x: J.hip.x, y: oy - 4, life: 0.5, max: 0.5, shape: 'ring', r0: 6, r1: 60, col: '#ffb703' });
        if (t > 1.12 && t < 1.8) add({ x: J.hip.x, y: J.hip.y, life: 0.25, max: 0.25, size: 5, col: 'rgba(255,183,3,0.5)', shape: 'g' }); break;
      case 'direk': if (cross(1.45)) { for (let i = 0; i < 22; i++) add({ x: postX - 2, y: J.fF.y, vx: -rnd() * 160, vy: (rnd() - 0.5) * 200, g: 200, life: 0.6, max: 0.6, size: 2.6, col: pick(['#fff', '#ffd23f', '#e0e0e0']) }); add({ x: postX - 30, y: J.fF.y - 30, vy: -20, life: 1.1, max: 1.1, shape: 'txt', txt: 'GÜM!', size: 22, col: '#fff' }); } break;
      case 'taraftar': if (t > 1.8 && Math.floor(t * 10) !== Math.floor(pt * 10)) for (let i = 0; i < 3; i++) add({ x: rnd() * w, y: -6, vx: (rnd() - 0.5) * 30, vy: 40 + rnd() * 60, life: 2.2, max: 2.2, shape: 'r', size: 4, col: pick([ch.c1, ch.c2, '#ffd23f', '#fff']), vr: (rnd() - 0.5) * 8 }); break;
      case 'selam': if (cross(0.6) || cross(1.4) || cross(2.2)) for (let i = 0; i < 8; i++) { const a = rnd() * TAU; add({ x: J.hc.x, y: J.hc.y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, life: 0.8, max: 0.8, shape: 'txt', txt: '★', size: 12, col: pick(['#ffd23f', '#fff', '#e30a17']) }); } break;
      case 'kupa': if (t > 1.3 && Math.floor(t * 14) !== Math.floor(pt * 14)) add({ x: rnd() * w, y: -6, vx: (rnd() - 0.5) * 20, vy: 50 + rnd() * 50, life: 2.5, max: 2.5, shape: 'r', size: 4, col: pick(['#ffd23f', '#ffe08a', '#d4a017', '#fff3b0']), vr: (rnd() - 0.5) * 8 }); break;
      case 'halay': if (Math.floor(t * 2.5) !== Math.floor(pt * 2.5)) add({ x: J.hc.x + 26, y: J.hc.y - 20, vx: 14, vy: -30, life: 1.2, max: 1.2, shape: 'txt', txt: pick(['♪', '♫', 'HOP!']), size: 15, col: '#ff8fab' }); break;
      case 'kral': if (t > 1.5 && Math.floor(t * 6) !== Math.floor(pt * 6)) add({ x: J.hc.x + (rnd() - 0.5) * 50, y: J.hc.y - 30 - rnd() * 20, vy: -18, life: 0.9, max: 0.9, shape: 'txt', txt: '✦', size: 11, col: '#fff3b0' }); break;
      case 'buz': if (Math.floor(t * 5) !== Math.floor(pt * 5)) add({ x: J.hip.x + (rnd() - 0.5) * 120, y: J.hip.y - rnd() * 90, vy: 10, life: 1.4, max: 1.4, shape: 'txt', txt: pick(['❄', '✱', '·']), size: 10 + rnd() * 8, col: pick(['#e8f7ff', '#9fd8ff']) }); break;
      case 'okcu': if (cross(1.62)) add({ x: J.hF.x, y: J.hF.y, vx: Math.sin(2.05) * 520, vy: Math.cos(2.05) * 520, life: 0.9, max: 0.9, shape: 'arrow', size: 1, col: '#ffe08a', keep: false }); break;
    }
    // el/aksesuar çizimleri
    if (celId === 'kalp' && t > 0.45 && t < 3.0) { g.save(); g.globalAlpha = fade; g.fillStyle = '#ff4d6d'; g.strokeStyle = INK; g.lineWidth = 1.5; heartPath(g, (J.hF.x + J.hB.x) / 2 + 4, (J.hF.y + J.hB.y) / 2 - 2, U * 0.55); g.fill(); g.stroke(); g.restore(); }
    if (celId === 'kupa' && t > 0.9) drawCup(g, (J.hF.x + J.hB.x) / 2, Math.min(J.hF.y, J.hB.y) - U * 0.75, U * 1.25);
    if (celId === 'kral') { const cy = t < 1.55 ? Math.min(J.hF.y, J.hB.y) - U * 0.25 : J.hc.y - U * 1.05; const cx = t < 1.55 ? (J.hF.x + J.hB.x) / 2 : J.hc.x - U * 0.05; drawCrown(g, cx, cy, U * 0.9); }
    if (celId === 'halay') { const hx = J.hF.x, hy = J.hF.y; g.save(); g.fillStyle = '#e30a17'; g.strokeStyle = INK; g.lineWidth = 1.2; const wv = Math.sin(t * 14) * U * 0.35; g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo(hx + U * 0.6, hy - U * 0.8 + wv, hx + U * 0.2, hy - U * 1.5 + wv); g.quadraticCurveTo(hx - U * 0.3, hy - U * 0.8, hx, hy); g.fill(); g.stroke(); g.restore(); }
    if (celId === 'okcu' && t > 0.35) {
      const hx = J.hF.x, hy = J.hF.y, a = 2.05 + Math.PI / 2, bow = U * 1.6;
      const tx = Math.sin(a), ty = Math.cos(a);
      const e1 = { x: hx + tx * bow, y: hy + ty * bow }, e2 = { x: hx - tx * bow, y: hy - ty * bow };
      g.save(); g.strokeStyle = '#8a5a2b'; g.lineWidth = 3; g.beginPath(); g.moveTo(e1.x, e1.y); g.quadraticCurveTo(hx + Math.sin(2.05) * U * 0.9, hy + Math.cos(2.05) * U * 0.9, e2.x, e2.y); g.stroke();
      const pull = t > 0.5 && t < 1.62 ? J.hB : { x: hx - Math.sin(2.05) * U * 0.25, y: hy - Math.cos(2.05) * U * 0.25 };
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1; g.beginPath(); g.moveTo(e1.x, e1.y); g.lineTo(pull.x, pull.y); g.lineTo(e2.x, e2.y); g.stroke();
      if (t > 0.5 && t < 1.62) { g.strokeStyle = '#ffe08a'; g.lineWidth = 2; g.beginPath(); g.moveTo(pull.x, pull.y); g.lineTo(hx + Math.sin(2.05) * U * 0.6, hy + Math.cos(2.05) * U * 0.6); g.stroke(); }
      g.restore();
    }
    // parçacıklar
    for (const p of S0.parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt; }
    S0.parts = S0.parts.filter(p => p.life > 0);
    if (S0.parts.length > 400) S0.parts.splice(0, S0.parts.length - 400);
    for (const p of S0.parts) {
      const k = p.life / p.max; g.globalAlpha = Math.min(1, k * 2.2) * fade;
      g.fillStyle = p.col; g.strokeStyle = p.col;
      if (p.shape === 'r') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size); g.restore(); }
      else if (p.shape === 'heart') { heartPath(g, p.x, p.y, p.size); g.fill(); }
      else if (p.shape === 'ring') { const e = 1 - Math.pow(k, 2); g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, Math.max(1, p.r0 + (p.r1 - p.r0) * e), 0, TAU); g.stroke(); }
      else if (p.shape === 'txt') { g.font = `900 ${p.size}px Rubik, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.6)'; TP.Icons.drawText(g, p.txt, p.x, p.y, p.size, undefined, true); }
      else if (p.shape === 'arrow') { const a = Math.atan2(p.vy, p.vx); g.save(); g.translate(p.x, p.y); g.rotate(a); g.lineWidth = 2.5; g.beginPath(); g.moveTo(-22, 0); g.lineTo(8, 0); g.stroke(); g.beginPath(); g.moveTo(12, 0); g.lineTo(4, -4); g.lineTo(4, 4); g.closePath(); g.fill(); g.restore(); }
      else if (p.shape === 'g') { g.beginPath(); g.arc(p.x, p.y, Math.max(0.3, p.size * k), 0, TAU); g.fill(); }
      else { g.beginPath(); g.arc(p.x, p.y, p.size, 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;
  }
  function drawPost(g, x, gy, u) {
    const top = gy - u * 8.4;
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(x, top + i * u * 0.93); g.lineTo(x + u * 2.6, top + u * 0.8 + i * u * 0.85); g.stroke(); }
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(x + i * u * 0.6, top + i * u * 0.18); g.lineTo(x + i * u * 0.6, gy); g.stroke(); }
    g.fillStyle = '#f5f5f5'; g.strokeStyle = INK; g.lineWidth = 1.5;
    g.fillRect(x - u * 0.22, top, u * 0.44, gy - top); g.strokeRect(x - u * 0.22, top, u * 0.44, gy - top);
    g.fillRect(x - u * 0.22, top - u * 0.22, u * 3, u * 0.44); g.strokeRect(x - u * 0.22, top - u * 0.22, u * 3, u * 0.44);
    g.restore();
  }

  // ---------------------------------------------------------------- kupa odası verisi
  // görseller: assets/trophy/<img>.webp (şeffaf, tam önden, dipleri aynı hizada)
  const TRO_KIND = {
    ucl: { n: 'Şampiyonlar Ligi', ghost: 'Şampiyonlar Ligi', img: 'tro-ucl', hint: 'Ligi ilk sıralarda bitirip Şampiyonlar Ligi\'ne katıl ve finali kazan.' },
    uel: { n: 'Avrupa Ligi', ghost: 'Avrupa Ligi', img: 'tro-uel', hint: 'Ligi Avrupa Ligi sırasında bitir ya da kupayı kazan, sonra Avrupa Ligi finalini kazan.' },
    euro: { n: 'Avrupa kupası', ghost: 'Avrupa kupası', img: 'tro-euro', hint: 'Ligi zirvede bitirip Avrupa kupasına katıl ve finali kazan.' },
    intl: { n: 'Milli takım kupası', ghost: 'Milli turnuva', img: 'tro-intl', hint: 'Milli takıma çağrıl ve büyük turnuvayı kazan.' },
    league: { n: 'Lig şampiyonluğu', ghost: 'Lig şampiyonluğu', img: 'tro-league', hint: 'Ligini birinci sırada bitir.' },
    cup: { n: 'Ulusal kupa', ghost: 'Ulusal kupa', img: 'tro-cup', hint: 'Ülkendeki kupa turnuvasında finali kazan.' },
    promo: { n: 'Lig yükselmesi', ghost: 'Yükselme', img: 'tro-promo', hint: 'Ligini yükselme hattında bitir.' },
  };
  const TRO_ORDER = ['ucl', 'euro', 'uel', 'intl', 'league', 'cup', 'promo'];
  const AW_KIND = {
    ballon: { ghost: 'Altın Top', img: 'aw-ballon', hint: 'Üst ligde 84+ güçle olağanüstü bir sezon geçir; dünyanın en iyisi seçil.' },
    boot: { ghost: 'Gol Kralı', img: 'aw-boot', hint: 'Liginde sezonu en çok gol atan oyuncu olarak bitir.' },
    best: { ghost: 'Sezonun Oyuncusu', img: 'aw-best', hint: 'Ligde en az 9 maça çık ve ligin en yüksek not ortalamasını yakala.' },
    young: { ghost: 'Yılın Genç Oyuncusu', img: 'aw-young', hint: '21 yaşına kadar en az 10 maçta yüksek not ortalaması tut.' },
    assist: { img: 'aw-assist' }, goal: { img: 'aw-goal' }, medal: { img: 'aw-medal' },
  };
  // Efsane Yolu puanı (career.js legendInfo): kupa 3, ödül 5
  const LEGEND_PTS = { t: 3, a: 5 };
  function trophyKind(t) { return TRO_KIND[t.kind] ? t.kind : 'cup'; }
  function awardKind(name) {
    const n = String(name).toLocaleLowerCase('tr');
    if (n.includes('altın top')) return 'ballon';
    if (n.includes('gol kral') || n.includes('ayakkabı')) return 'boot';
    if (n.includes('genç')) return 'young';
    if (n.includes('asist')) return 'assist';
    if (n.includes('yılın golü')) return 'goal';
    if (n.includes('oyuncusu') || n.includes('en iyisi')) return 'best';
    return 'medal';
  }

  // ---------------------------------------------------------------- canvas işleyici
  let loopOn = false;
  function drawMine(animOnly) {
    const root = document.getElementById('careerScreen'); if (!root) return 0;
    let live = 0;
    const st = ensure();
    root.querySelectorAll('canvas[data-cxs]').forEach(cv => {
      const k = cv.dataset.cxs;
      try {
        if (k === 'pv') { live++; const s = S(); if (!s) return; drawPreview(cv, cv.dataset.cel, meChar(), cosFor(cv), st); }
      } catch (e) { console.error('[cx_style çizim]', e); cv.removeAttribute('data-cxs'); }
    });
    return live;
  }
  function cosFor(cv) { const st = ensure(); return { boot: cv.dataset.boot || st.cos.boot, band: cv.dataset.band || st.cos.band, arm: cv.dataset.arm || st.cos.arm }; }
  function meChar() { try { return H.meChar() || {}; } catch (e) { return {}; } }
  function loop() {
    const root = document.getElementById('careerScreen');
    if (!root || root.classList.contains('hidden')) { loopOn = false; return; }
    const n = drawMine(true);
    if (!n) { loopOn = false; return; }
    requestAnimationFrame(loop);
  }
  function schedule() {
    if (typeof requestAnimationFrame !== 'function') return;
    requestAnimationFrame(() => { const n = drawMine(false); if (n && !loopOn) { loopOn = true; requestAnimationFrame(loop); } });
  }

  // ---------------------------------------------------------------- küçük bileşenler
  const bar = (v, max, cls) => H.bar(v, max, cls);
  const fact = (l, v) => H.fact(l, v);
  // marka logosu: assets/sponsor/<id>.webp yüklenirse monogramın yerini alır
  const LOGO_OK = new Set();
  TP.CareerStyle._logoOk = (img) => { LOGO_OK.add(img.dataset.b); img.parentNode.classList.add('img'); };
  const logo = (b, sm) => `<span class="cxstyle-logo ${sm === 'xs' ? 'sm xs' : sm ? 'sm' : ''}${LOGO_OK.has(b.id) ? ' img' : ''}" style="background:${b.c1};color:${b.c2}">${esc(b.mono)}<img src="assets/sponsor/${b.id}.webp" alt="" draggable="false" data-b="${b.id}" onload="TP.CareerStyle._logoOk(this)" onerror="this.remove()"></span>`;
  // ================================================================ SEKME: SEVİNÇ & STİL
  function tabStyle() {
    const st = ensure(), s = S(); if (!st || !s) return H.empty('Kariyer yok.');
    API.sync();
    const filters = [['open', 'Açık'], ['locked', 'Kilitli'], ['all', 'Tümü']];
    const visible = CELS.filter(x => ui.celFilter === 'all' || celOpen(x.id, st) === (ui.celFilter === 'open'));
    const sel = visible.find(x => x.id === ui.cel)?.id || visible.find(x => x.id === st.cel)?.id || visible[0]?.id || st.cel;
    const c = CEL[sel], open = celOpen(sel, st);
    const nOpen = openCels(st).length;
    let action = '';
    if (open && (st.cel !== sel || st.random)) action = `<button class="btn primary" data-a="cxstyleUse" data-id="${sel}">Bu sevinci kullan</button>`;
    else if (!open && c.req.k === 'buy') action = `<button class="btn ${s.p.money >= c.req.n ? 'primary' : ''}" data-a="cxstyleBuy" data-id="${sel}" ${s.p.money >= c.req.n ? '' : 'disabled'}>Satın al · ${M(c.req.n)}</button>`;
    else if (!open) {
      const target = reqN(c.req);
      const progress = target > 1 ? ` · ${Math.min(reqCur(c.req, st, 'cel:' + sel), target)}/${target}` : '';
      action = `<span class="ka-pill">🔒 ${esc(reqText(c.req))}${progress}</span>`;
    }
    const rows = visible.map(x => {
      const ok = celOpen(x.id, st);
      const tag = ok ? (st.cel === x.id && !st.random ? '<span class="ka-pill g">Seçili</span>' : '') : x.req.k === 'buy' ? `<span class="ka-pill y">${M(x.req.n)}</span>` : '<span class="ka-pill">Kilitli</span>';
      return `<button class="cxstyle-row ${x.id === sel ? 'sel' : ''} ${ok ? '' : 'lock'}" data-a="cxstyleSel" data-id="${x.id}" aria-pressed="${x.id === sel}"><span class="ic">${x.icon}</span><span class="tx"><b>${esc(x.name)}</b></span>${tag}</button>`;
    }).join('');
    const sws = (slot) => COS[slot].map(it => {
      const ok = cosOpen(slot, it.id, st), on = st.cos[slot] === it.id;
      const col = it.c === 'team' ? (s.club ? I().club(s.club).c1 : '#888') : it.c;
      const col2 = it.c === 'team' ? (s.club ? I().club(s.club).c2 : '#fff') : it.s;
      const inner = it.c ? `<i style="background:${col};${slot === 'band' ? `box-shadow: inset 0 -4px 0 ${col2}` : `color:${col2}`}">${slot === 'arm' ? 'C' : ''}</i>` : '<i></i>';
      const tip = `${it.name}${ok ? '' : ' — ' + reqText(it.req)}`;
      return `<button class="cxstyle-sw ${slot} ${it.c ? '' : 'none'} ${on ? 'on' : ''} ${ok ? '' : 'lock'}" title="${esc(tip)}" data-a="cxstyleCos" data-slot="${slot}" data-id="${it.id}">${inner}</button>`;
    }).join('');
    const cosName = (slot) => { const it = COS[slot].find(x => x.id === st.cos[slot]); return it ? it.name : '—'; };
    const duty = st.sp.active.filter(x => x.conds.some(k => k.k === 'wear'));
    return `<div class="ka-grid two wide-l">
      <div class="ka-col">
        <section class="ka-card ka-dark ka-stage"><div class="ka-h">GOL SEVİNCİ ÖNİZLEME <span class="ka-link" style="cursor:default;text-decoration:none">${nOpen}/${CELS.length} açık</span></div>
          <div class="cxstyle-pv"><canvas data-cxs="pv" data-cel="${sel}"></canvas></div>
          <div class="cxstyle-pv-name"><div><h2>${esc(c.name)}</h2><p>${esc(c.desc)}</p></div><div>${action}</div></div>
          <div class="ka-row"><button class="btn ghost small" data-a="cxstyleRnd" aria-pressed="${st.random}">Rastgele gol sevinci · ${st.random ? 'Açık' : 'Kapalı'}</button></div>
        </section>
        <section class="ka-card"><div class="ka-h">DOLAP · KRAMPON & AKSESUAR</div>
          <div class="cxstyle-cos">
            <div class="cxstyle-cosrow"><span>Krampon · ${esc(cosName('boot'))}</span><div class="cxstyle-sws">${sws('boot')}</div></div>
            <div class="cxstyle-cosrow"><span>Bileklik · ${esc(cosName('band'))}</span><div class="cxstyle-sws">${sws('band')}</div></div>
            <div class="cxstyle-cosrow"><span>Pazubent · ${esc(cosName('arm'))}</span><div class="cxstyle-sws">${sws('arm')}</div></div>
          </div>
          ${duty.map(x => { const ok = wearing(st, x); const k = x.conds.find(q => q.k === 'wear'); const it = COS[k.slot].find(q => q.id === k.item) || {}; return `<div class="ka-alert ${ok ? 'g' : 'red'}">${ok ? '✓' : '⚠'} ${esc(BRAND[x.brand].name)} sözleşmesi: ${esc(it.name)} ${ok ? 'giyili.' : 'giyili değil — maça böyle çıkarsan ceza!'}</div>`; }).join('')}
          <div class="cxstyle-note">Kilitli parçaların şartını görmek için üzerine gel. Kozmetikler profilinde ve sevinç önizlemesinde görünür.</div>
        </section>
      </div>
      <section class="ka-card"><div class="ka-profile-head"><h3>Sevinçler</h3></div>
        <div class="seg cxstyle-filters">${filters.map(([id, name]) => `<button class="${ui.celFilter === id ? 'on' : ''}" data-a="cxstyleFilter" data-id="${id}" aria-pressed="${ui.celFilter === id}">${name}</button>`).join('')}</div>
        ${rows ? `<div class="cxstyle-list">${rows}</div>` : H.empty('Bu grupta sevinç yok.')}</section>
    </div>`;
  }

  // ================================================================ SEKME: SPONSORLAR
  const SEASON_WEEKS = 32;
  function condProg(c, k, st) {
    const s = S();
    switch (k.k) {
      case 'goals': return { v: s.ss.goals, n: k.n, done: c.doneSeason === s.season && c.done && c.done.goals };
      case 'assists': return { v: s.ss.assists, n: k.n, done: c.doneSeason === s.season && c.done && c.done.assists };
      case 'apps': return { v: s.ss.apps, n: k.n, done: c.doneSeason === s.season && c.done && c.done.apps };
      case 'wear': return { ok: wearing(st, c) };
      case 'post': return { post: c.post, posts: c.posts, in: c.postIn };
      case 'rating': { const avg = s.ss.apps ? s.ss.rsum / s.ss.apps : null; return { avg, ok: avg == null || avg >= k.v }; }
      case 'trophy': return { n: s.ss.trophies.length };
    }
    return {};
  }
  function condRow(c, k, st) {
    const p = condProg(c, k, st);
    let right = '', mid = `<span>${esc(condText(k))}</span>`, ic = isDuty(k) ? 'contract' : 'target';
    if (k.k === 'goals' || k.k === 'assists' || k.k === 'apps') {
      mid = `<span>${esc(condText(k))}${bar(Math.min(p.v, p.n), p.n, p.done ? 'g' : 'y')}</span>`;
      right = p.done ? '<em class="g">ÖDENDİ</em>' : `<em>${p.v}/${p.n}</em>`;
    } else if (k.k === 'wear') right = p.ok ? '<em class="g">GİYİLİ</em>' : '<em class="r">GİYİLİ DEĞİL</em>';
    else if (k.k === 'post') right = p.post ? '<em class="r">CEVAP BEKLİYOR</em>' : p.in > 0 ? `<em>${p.in} hf sonra</em>` : '<em>Sırada</em>';
    else if (k.k === 'rating') right = p.avg == null ? '<em>—</em>' : `<em class="${p.ok ? 'g' : 'r'}">ORT. ${p.avg.toFixed(2)}</em>`;
    else if (k.k === 'trophy') right = `<em>${p.n} kupa</em>`;
    return `<div class="cxstyle-cond">${icon(ic)}${mid}${right}</div>`;
  }
  // zorunlu şartların riski: şu anki performansa göre
  function riskOf(k) {
    const s = S();
    if (k.k === 'rating') {
      const avg = s.ss.apps >= 3 ? s.ss.rsum / s.ss.apps : (I().S().p.form || []).length ? I().S().p.form.reduce((a, b) => a + b, 0) / I().S().p.form.length : null;
      if (avg == null) return { lv: 1, t: 'Henüz not ortalaman yok' };
      return avg >= k.v + 0.3 ? { lv: 0, t: `Ortalaman ${avg.toFixed(2)}` } : avg >= k.v ? { lv: 1, t: `Ortalaman ${avg.toFixed(2)}, sınıra yakın` } : { lv: 2, t: `Ortalaman ${avg.toFixed(2)}, sınırın altında` };
    }
    if (k.k === 'post') return { lv: 0, t: `${k.every} haftada bir gelen kutusundan cevap` };
    if (k.k === 'wear') return { lv: 0, t: 'Ürünü giyili tut' };
    return null;
  }
  const RISK_N = ['Düşük risk', 'Orta risk', 'Yüksek risk'], RISK_C = ['g', 'y', 'r'];
  const offerRisk = (o) => o.conds.filter(isDuty).map(riskOf).filter(Boolean).reduce((m, r) => Math.max(m, r.lv), 0);
  const giftLine = (b) => b.gift ? `<div class="cxsp-gift">${icon('gift')}<span><b>${esc(b.gift.t)}</b><small>${esc(Object.keys(b.gift.fx).map(k => GIFT_LBL[k] ? GIFT_LBL[k](b.gift.fx[k]) : '').filter(Boolean).join(' · '))}</small></span></div>` : '';
  const GIFT_LBL = { moraleBase: v => `Moral tabanı +${v}`, fitnessRegen: v => `Kondisyon +${v}/hf`, injuryMult: v => `Sakatlık riski −%${Math.round(-v * 100)}`, xpMult: v => `Antrenman +%${Math.round(v * 100)}`, fameTarget: v => `Popülerlik hedefi +${v}` };
  function brandState(b, st, fame) {
    if (st.sp.active.some(c => c.brand === b.id)) return ['on', 'Sözleşmeli'];
    if (st.sp.offers.some(o => o.brand === b.id)) return ['offer', 'Teklif masada'];
    if (b.fame <= fame + 4) return ['open', 'Teklif gelebilir'];
    return ['lock', `Popülerlik ${b.fame}`];
  }
  let spBg = { key: '', url: '' };
  function sponsorBg() {
    const s = S(), club = s && s.club && I().club(s.club);
    if (!club || !TP.Art?.url) return '';
    const key = club.c1 + '|' + club.c2;
    if (spBg.key !== key) {
      spBg = { key, url: '' };
      TP.Art.url('sponsor-bg', club.c1, club.c2).then(url => {
        if (spBg.key !== key || !url) return;
        spBg.url = url;
        const el = document.querySelector('#careerScreen .cxsp-hero'); if (el) el.style.setProperty('--sp-bg', `url('${url}')`);
      });
    }
    return spBg.url ? ` style="--sp-bg:url('${spBg.url}')"` : '';
  }
  function tabSponsor() {
    const st = ensure(), s = S(); if (!st || !s) return H.empty('Kariyer yok.');
    API.sync();
    const sp = st.sp, wk = sp.active.reduce((a, c) => a + c.weekly, 0), fame = Math.round(s.p.fame);
    const ref = refWage() || 1, pct = (v) => Math.round(v / ref * 100);
    if (ui.spSel == null || !sp.offers.some(o => o.id === ui.spSel)) ui.spSel = sp.offers[0] ? sp.offers[0].id : null;
    const sel = sp.offers.find(o => o.id === ui.spSel);
    const next = BRANDS.filter(b => b.fame > fame + 4).sort((a, b) => a.fame - b.fame)[0];
    // hero: 3 sponsor yeri
    const slots = [0, 1, 2].map(i => {
      const c = sp.active[i];
      if (!c) return `<div class="cxsp-slot empty"><span class="cxsp-slot-n">${i + 1}</span><b>Boş yer</b><small>${sp.offers.length ? 'Masada teklif var' : 'Teklif bekleniyor'}</small></div>`;
      const b = BRAND[c.brand];
      return `<div class="cxsp-slot" style="--bc:${b.c1}">${logo(b)}<b>${esc(b.name)}</b><small>${M(c.weekly)}/hf · ${c.left} sezon</small></div>`;
    }).join('');
    const hero = `<section class="cxsp-hero"${sponsorBg()}>
      <div class="cxsp-head"><small>Sponsorlar</small>
        <h2>${wk ? `${M(wk)}<span>/ hafta</span>` : 'Henüz sponsor yok'}</h2>
        <p>${wk ? `Maaşının <b>%${pct(wk)}</b>'i kadar ek gelir · ` : ''}Popülerlik <b>${fame}</b>${next ? ` · Sıradaki marka <b>${esc(next.name)}</b> (${next.fame})` : ' · Bütün markalar sana açık'}</p>
        <div class="cxsp-stats"><span><small>Toplam gelir</small><b>${M(sp.earned)}</b></span><span><small>Bonuslar</small><b>${M(sp.bonus)}</b></span><span><small>Cezalar</small><b>${M(sp.fines)}</b></span></div></div>
      <div class="cxsp-slots">${slots}</div>
    </section>`;
    // teklifler
    let offers = '';
    if (sp.offers.length) {
      const rows = sp.offers.map(o => {
        const b = BRAND[o.brand], tot = o.weekly * SEASON_WEEKS * o.seasons + o.bonus, rk = offerRisk(o);
        return `<button class="cxsp-orow ${o.id === ui.spSel ? 'sel' : ''}" data-a="cxstyleSpSel" data-id="${o.id}">${logo(b, true)}
          <span class="cl"><b>${esc(b.name)}</b><small>${esc(b.catN)}${o.renew ? ' · Uzatma' : ''}</small></span>
          <span><b>${M(o.weekly)}</b><small>maaşın %${pct(o.weekly)}'i</small></span><span><b>~${M(tot)}</b><small>${o.seasons} sezon · ${o.ttl} hf geçerli</small></span>
          <span><i class="cxsp-risk ${RISK_C[rk]}">${RISK_N[rk]}</i></span></button>`;
      }).join('');
      let detail = '';
      if (sel) {
        const b = BRAND[sel.brand];
        const block = sp.active.length >= MAX_SPONSORS ? `Üç sponsor yerin de dolu. İmzalamak için bir anlaşmayı bitir.` : sp.active.some(c => BRAND[c.brand].cat === b.cat) ? 'Bu kategoride zaten bir sponsorun var.' : '';
        const tot = sel.weekly * SEASON_WEEKS * sel.seasons + sel.bonus;
        detail = `<section class="ka-card cxsp-detail" style="--bc:${b.c1};--bc2:${b.c2}">
          <div class="cxsp-band">${logo(b)}<div><h3>${esc(b.name)}</h3><small>${esc(b.catN)} · "${esc(b.slogan || '')}"</small></div></div>
          <div class="ka-facts lg">${fact('Haftalık', M(sel.weekly))}${fact('İmza parası', M(sel.bonus))}${fact('Süre', sel.seasons + ' sezon')}${fact('Toplam (tahmini)', '~' + M(tot))}</div>
          ${giftLine(b)}
          <div class="ka-lbl">ŞARTLAR</div>${sel.conds.map(k => { const r = isDuty(k) ? riskOf(k) : null; return `<div class="cxstyle-cond">${icon(isDuty(k) ? 'contract' : 'target')}<span>${esc(condText(k))}${r ? `<small class="cxsp-why">${esc(r.t)}</small>` : ''}</span><em class="${r ? RISK_C[r.lv] : ''}">${isDuty(k) ? 'ZORUNLU' : 'BONUS'}</em></div>`; }).join('')}
          <div class="ka-alert">Zorunlu şart ihlal edilirse her seferinde ${M(r5(sel.weekly * 3))} ceza; üçüncü ihlalde sözleşme biter. Teklif ${sel.ttl} hafta daha geçerli.</div>
          ${block ? `<div class="ka-alert red">${esc(block)}</div>` : ''}
          <div class="ka-row end"><button class="btn ghost" data-a="cxstyleSpRej" data-id="${sel.id}">Reddet</button><button class="btn primary" data-a="cxstyleSpAcc" data-id="${sel.id}" ${block ? 'disabled' : ''}>İmzala</button></div></section>`;
      }
      offers = `<div class="cxsp-offers"><section class="ka-card"><div class="ka-h">Masadaki teklifler <small class="ka-muted">${sp.offers.length}</small></div>
        <div class="cxsp-otable"><div class="cxsp-orow head"><span></span><span>Marka</span><span>Haftalık</span><span>Toplam</span><span>Risk</span></div>${rows}</div></section>${detail}</div>`;
    }
    // aktif anlaşmalar
    const cards = sp.active.map(c => {
      const b = BRAND[c.brand];
      const duty = c.post ? `<div class="cxsp-duty">${icon('camera')}<span><b>Paylaşım bekleniyor</b><small>Gelen kutusunda iki seçeneğin var: kampanya çekimi ya da golde marka sevinci.</small></span><button class="btn small primary" data-a="cxstylePost" data-id="${c.id}">Kampanya çekimi</button></div>`
        : c.celeb ? `<div class="cxsp-duty y">${icon('party')}<span><b>Golde marka sevinci</b><small>Bir sonraki golünde ${M(r5(c.weekly * 2))} ek prim.</small></span></div>` : '';
      return `<article class="cxsp-card" style="--bc:${b.c1};--bc2:${b.c2}">
        <div class="cxsp-band">${logo(b)}<div><h3>${esc(b.name)}</h3><small>${esc(b.catN)} · ${c.left} sezon kaldı</small></div>
          <div class="cxsp-strikes" title="Sözleşme ihlali"><small>İhlal</small><span>${[0, 1, 2].map(i => `<i class="${i < c.strikes ? 'on' : ''}"></i>`).join('')}</span></div></div>
        <div class="ka-facts">${fact('Haftalık', M(c.weekly))}${fact('Kazandığın', M(c.earned))}${fact('Ceza', c.fineTot ? M(c.fineTot) : '—')}</div>
        ${giftLine(b)}${duty}
        <div class="cxsp-conds">${c.conds.map(k => condRow(c, k, st)).join('')}</div>
        <div class="ka-row end"><button class="btn ghost small" data-a="cxstyleCancel" data-id="${c.id}">Sözleşmeyi feshet</button></div></article>`;
    }).join('');
    const active = sp.active.length ? `<section class="cxsp-sec"><div class="cxsp-sech"><h3>Anlaşmaların</h3><small>${sp.active.length}/${MAX_SPONSORS} yer dolu</small></div><div class="cxsp-cards">${cards}</div></section>` : '';
    // marka vitrini
    const shelf = BRANDS.slice().sort((a, b) => a.fame - b.fame).map(b => {
      const [cls, t] = brandState(b, st, fame);
      return `<div class="cxsp-brand ${cls}${next && next.id === b.id ? ' next' : ''}" title="${esc(b.slogan || '')}">${logo(b)}<b>${esc(b.name)}</b><small>${esc(b.catN)}</small><i>${esc(t)}</i>${b.gift ? `<em>${icon('gift')}Ürün desteği</em>` : `<em>${'€'.repeat(b.mult >= 1.8 ? 3 : b.mult >= 1.1 ? 2 : 1)}</em>`}</div>`;
    }).join('');
    const openN = BRANDS.filter(b => b.fame <= fame + 4).length;
    const vitrin = `<section class="ka-card cxsp-vitrin"><div class="cxsp-sech"><h3>Marka vitrini</h3><small>${openN}/${BRANDS.length} marka sana teklif verebilir · popülerliğin arttıkça büyük markalar açılır</small></div>
      <div class="cxsp-fame"><span class="ka-bar"><i style="width:${fame}%"></i></span>${BRANDS.map(b => `<i class="tick" style="left:${b.fame}%" title="${esc(b.name)} · ${b.fame}"></i>`).join('')}</div>
      <div class="cxsp-shelf">${shelf}</div>
      ${!sp.active.length && !sp.offers.length ? `<p class="cxsp-hint">${s.p.fame < 10 && !s.club ? 'Bir kulübe imza at ve popülerliğini artır; ilk teklifler mahalle markalarından gelir.' : 'Teklifler gelen kutuna düşer. Gol at, maçın adamı seç, popülerliğini yükselt. Kişisel Menajer (Yaşam Tarzı) teklif şansını artırır.'}</p>` : ''}</section>`;
    const hist = sp.hist.filter(h => h.end !== 'reddedildi').slice(-6).reverse();
    const histH = hist.length ? `<details class="ka-card ka-details cxsp-hist"><summary>Geçmiş anlaşmalar · ${hist.length}</summary>${hist.map(h => { const b = BRAND[h.brand]; return `<div class="cxstyle-cond"><span>${b ? logo(b, 'xs') : ''}</span><span>${esc(b ? b.name : h.brand)} · ${h.from || h.year}–${h.year}</span><em class="${h.end === 'bitti' ? 'g' : 'r'}">${h.end === 'bitti' ? 'TAMAMLANDI' : h.end === 'fesih' ? 'FESHEDİLDİ' : 'İPTAL'} · ${M(h.earned)}</em></div>`; }).join('')}</details>` : '';
    return `<div class="ka-col cxsp">${hero}${offers}${active}${vitrin}${histH}</div>`;
  }

  // ================================================================ SEKME: KUPA ODASI
  const REC_IC = { sg: 'ball', sa: 'assist', motm: 'star', mg: 'fire', ma: 'handshake', fast: 'stopwatch', streak: 'repeat', unb: 'shield', rate: 'medal', hat: 'party', all: 'crown', apps: 'jersey' };
  const LOG_IC = { p: 'star', c: 'shield', l: 'trophy', m: 'finish' };
  const icon = id => TP.Icons ? TP.Icons.markup(id) : '';
  const season = y => `${y - 1}-${String(y).slice(2)}`;
  const troImg = (img, cls = '') => `<img class="cxtr-img ${cls}" src="assets/trophy/${img}.webp" alt="" draggable="false">`;
  function recTiles(defs, recs, scopeKey) {
    const s = S(), recorded = defs.filter(d => recs?.[d.k]);
    if (!recorded.length) return H.empty('Henüz rekor yok.');
    return `<div class="cxtr-recs">${recorded.map(d => {
      const r = recs[d.k], v = fmtRec(scopeKey === 'p' ? d : (d.k === 'fast' ? PRECM.fast : null), r.v);
      return `<div class="cxtr-rec ${r.me ? 'me' : ''}">${icon(REC_IC[d.k] || 'star')}<b>${esc(v)}</b><span>${esc(d.n)}</span>
        <small>${r.me ? `${icon('crown')}${esc(s.p.name)}` : esc(r.who)}${r.year ? ' · ' + r.year : ''}</small></div>`;
    }).join('')}</div>`;
  }
  // vitrin: aynı isimli kupalar ve ödüller tek parça; kazanılmamış ana kupalar silüet olarak hedef gösterilir
  function cabinet(s) {
    // kupa sezonun geçmiş satırı yazılmadan (sezon içinde) kazanılmış olabilir: o zaman şimdiki kulüp
    const club = t => { const h = s.hist.find(x => x.season === t.season && I().clubName(x.club) === t.club); const id = h ? h.club : s.club && I().clubName(s.club) === t.club ? s.club : null; return id ? I().club(id) : null; };
    const tro = [], ti = {};
    for (const t of s.trophies || []) {
      if (ti[t.name] == null) { ti[t.name] = tro.length; tro.push({ id: 't:' + t.name, type: 't', name: t.name, kind: trophyKind(t), items: [] }); }
      tro[ti[t.name]].items.push({ year: t.year, who: t.club, club: t.kind === 'intl' ? null : club(t), flag: t.kind === 'intl' });
    }
    tro.sort((a, b) => (TRO_ORDER.indexOf(a.kind) - TRO_ORDER.indexOf(b.kind)) || b.items.length - a.items.length);
    const aw = [], ai = {};
    for (const a of s.awards || []) {
      const [base, sub] = String(a.name).split(' · ');
      if (ai[base] == null) { ai[base] = aw.length; aw.push({ id: 'a:' + base, type: 'a', name: base, kind: awardKind(base), items: [] }); }
      aw[ai[base]].items.push({ year: a.year, who: sub || '', detail: a.detail || '' });
    }
    const AW_ORDER = ['ballon', 'boot', 'best', 'young', 'assist', 'goal', 'medal'];
    aw.sort((a, b) => (AW_ORDER.indexOf(a.kind) - AW_ORDER.indexOf(b.kind)) || b.items.length - a.items.length);
    for (const g of [...tro, ...aw]) g.items.sort((a, b) => a.year - b.year);
    const troGhost = ['league', 'cup', 'ucl', 'uel', 'intl'].filter(k => !tro.some(g => g.kind === k))
      .map(k => ({ id: 'g:' + k, type: 't', name: TRO_KIND[k].ghost, kind: k, items: [], locked: true }));
    const awGhost = ['ballon', 'boot', 'best', ...(s.p.age <= 21 ? ['young'] : [])].filter(k => !aw.some(g => g.kind === k))
      .map(k => ({ id: 'h:' + k, type: 'a', name: AW_KIND[k].ghost, kind: k, items: [], locked: true }));
    return { tro, aw, troGhost, awGhost };
  }
  const imgOf = g => g.type === 't' ? TRO_KIND[g.kind].img : AW_KIND[g.kind].img;
  function shelfItem(g, sel, i) {
    const n = g.items.length;
    return `<button class="cxtr-item ${g.type} k-${g.kind}${g.locked ? ' locked' : ''}${g.id === sel ? ' sel' : ''}" style="--i:${i}" data-a="cxtroSel" data-id="${esc(g.id)}" aria-label="${esc(g.name)}${g.locked ? ' (kazanılmadı)' : ''}">
      <span class="cxtr-stand">${troImg(imgOf(g))}${n > 1 ? `<i class="cxtr-x">×${n}</i>` : ''}${g.locked ? `<i class="cxtr-lock">${H.ic('lock', 14, 2.4)}</i>` : ''}</span>
      <b>${esc(g.name)}</b><small>${g.locked ? 'Hedef' : n > 1 ? `${season(g.items[0].year)} → ${season(g.items[n - 1].year)}` : season(g.items[0].year)}</small></button>`;
  }
  function detail(g, s) {
    const n = g.items.length, pts = g.type === 't' ? LEGEND_PTS.t : LEGEND_PTS.a;
    const kindN = g.type === 't' ? TRO_KIND[g.kind].n : 'Bireysel ödül';
    const hint = (g.type === 't' ? TRO_KIND[g.kind] : AW_KIND[g.kind]).hint;
    const head = `<div class="cxtr-dh"><span class="cxtr-dimg">${troImg(imgOf(g))}</span><div><small>${esc(kindN)}</small><h3>${esc(g.name)}</h3>
      ${g.locked ? '<span class="ka-tag">Henüz kazanılmadı</span>' : `<span class="ka-tag y">${n === 1 ? 'Bir kez kazandın' : n + ' kez kazandın'}</span>`}</div></div>`;
    const legend = `<div class="cxtr-perk">${icon('rise')}<span><small>Efsane Yolu</small>${g.locked
      ? `Kazanırsan statü puanına <b>+${pts}</b> eklenir.` : `Bu ${g.type === 't' ? 'kupa' : 'ödül'} statü puanına <b>+${pts * n}</b> kattı.`}</span>
      <button class="ka-link" data-a="tab" data-t="legendPath">Yola bak →</button></div>`;
    if (g.locked) return `<section class="ka-card cxtr-detail locked">${head}
      <div class="cxtr-mh"><b>Nasıl kazanılır</b></div><div class="cxtr-how">${icon('target')}<span>${esc(hint)}</span></div>${legend}</section>`;
    const row = it => `<li><span class="cxtr-sz">${season(it.year)}</span>
      <span class="cxtr-who">${it.club ? H.badge(it.club, 'xs') : it.flag ? icon('flag-tr') : icon(g.type === 't' ? 'trophy' : 'medal')}<b>${esc(it.who || s.p.name)}</b></span>
      ${it.detail ? `<small>${esc(it.detail)}</small>` : ''}</li>`;
    const clubs = [...new Set(g.items.map(it => it.who).filter(Boolean))];
    return `<section class="ka-card cxtr-detail">${head}
      <div class="cxtr-facts"><div><small>İlk</small><b>${season(g.items[0].year)}</b></div><div><small>Son</small><b>${season(g.items[n - 1].year)}</b></div>
        <div><small>${g.type === 't' ? 'Kulüp' : 'Lig'}</small><b>${clubs.length || 1}</b></div><div><small>Efsane puanı</small><b>+${pts * n}</b></div></div>
      <div class="cxtr-mh"><b>Kazandığın sezonlar</b><small>${n} sezon</small></div><ol class="cxtr-tl">${g.items.slice().reverse().map(row).join('')}</ol>${legend}</section>`;
  }
  function tabTrophy() {
    const st = ensure(), s = S(); if (!st || !s) return H.empty('Kariyer yok.');
    const { tro, aw, troGhost, awGhost } = cabinet(s);
    const all = [...tro, ...aw, ...troGhost, ...awGhost];
    if (!all.some(g => g.id === ui.troSel)) ui.troSel = all[0]?.id;
    const sel = all.find(g => g.id === ui.troSel);
    const nT = s.trophies.length, nA = s.awards.length;
    const clubs = new Set(tro.flatMap(g => g.items.filter(i => !i.flag).map(i => i.who))).size;
    const shelf = [...tro, ...troGhost].map((g, i) => shelfItem(g, ui.troSel, i)).join('');
    const wall = [...aw, ...awGhost].map((g, i) => shelfItem(g, ui.troSel, i)).join('');
    const tabs = [['p', 'Kişisel'], ['c', 'Kulüp'], ['l', 'Lig']];
    let rec = '';
    if (ui.recTab === 'c') {
      const cid = s.club || (s.hist.length ? s.hist[s.hist.length - 1].club : null);
      rec = cid ? `<p class="cxtr-sub">${esc(I().clubName(cid))} kulüp rekorları${st.tot[cid] ? ` · senin toplamın: ${st.tot[cid].goals} gol, ${st.tot[cid].apps} maç` : ''}</p>${recTiles(CREC, clubRecs(st, cid), 'c')}` : H.empty('Bir kulübe imza at; kulüp rekorları burada.');
    } else if (ui.recTab === 'l') {
      const lid = s.club ? I().club(s.club).league : null;
      rec = lid ? `<p class="cxtr-sub">${esc(I().leagueName(lid))} lig rekorları</p>${recTiles(LREC, leagueRecs(st, lid), 'l')}` : H.empty('Lig rekorları için bir kulübe imza at.');
    } else rec = recTiles(PREC, st.rec.p, 'p');
    const mine = Object.values(st.rec.c).reduce((a, r) => a + Object.values(r).filter(x => x && x.me).length, 0) + Object.values(st.rec.l).reduce((a, r) => a + Object.values(r).filter(x => x && x.me).length, 0);
    const log = st.log.slice(0, 10);
    const stat = (ic, v, l) => `<span>${icon(ic)}<b>${v}</b>${l}</span>`;
    return `<div class="ka-col${TP.CareerUI._ui.tabStill ? ' cxtr-still' : ''}">
      <section class="cxtr-hero"${trophyBg()}>
        <div class="cxtr-head"><small>Kupa Odası</small><h2>${nT ? `${nT} kupa` : 'Vitrin boş'}</h2>
          <p>${nT || nA ? `<b>${nA}</b> bireysel ödül${clubs ? ` · <b>${clubs}</b> kulüpte` : ''} · Efsane puanına <b>+${nT * LEGEND_PTS.t + nA * LEGEND_PTS.a}</b>` : 'Silüetler seni bekleyen kupalar. Birine dokun, nasıl kazanılacağını gör.'}</p>
          <div class="cxtr-stats">${stat('trophy', nT, 'kupa')}${stat('medal', nA, 'ödül')}${stat('rise', mine, 'rekor')}</div></div>
        <div class="cxtr-shelf">${shelf}</div>
      </section>
      <div class="cxtr-grid">${sel ? detail(sel, s) : ''}
        <section class="ka-card cxtr-wallcard"><div class="ka-h">Bireysel ödüller <small class="ka-muted">${nA ? nA + ' ödül' : 'Henüz yok'}</small></div><div class="cxtr-wall">${wall}</div></section></div>
      <section class="ka-card"><div class="ka-h">Rekorlar <div class="cxstyle-seg" style="margin-left:auto">${tabs.map(([k, n]) => `<button class="${ui.recTab === k ? 'on' : ''}" data-a="cxstyleRecTab" data-k="${k}">${n}</button>`).join('')}</div></div>${rec}</section>
      ${log.length ? `<section class="ka-card"><div class="ka-h">Rekor günlüğü</div><ol class="cxtr-log">${log.map(l => `<li class="s-${l.scope}">${icon(LOG_IC[l.scope] || 'star')}<span><b>${esc(l.name)}</b><small>${esc(SCOPE_N[l.scope])}${l.sub ? ' · ' + esc(l.sub) : ''} · ${season(l.year)}</small></span><em>${esc(l.val)}</em></li>`).join('')}</ol></section>` : ''}
    </div>`;
  }
  // arka planın vitrin ışıkları kulüp renklerine boyanır (TP.Art: macenta → c1, camgöbeği → c2)
  let trBg = { key: '', url: '' };
  function trophyBg() {
    const s = S(), club = s && s.club && I().club(s.club);
    if (!club || !TP.Art?.url) return '';
    const key = club.c1 + '|' + club.c2;
    if (trBg.key !== key) {
      trBg = { key, url: '' };
      TP.Art.url('trophy-bg', club.c1, club.c2).then(url => {
        if (trBg.key !== key || !url) return;
        trBg.url = url;
        if (TP.CareerUI._ui.tab === 'cxtrophy') rerender();
      });
    }
    return trBg.url ? ` style="--tr-bg:url('${trBg.url}')"` : '';
  }

  // ================================================================ YUVALAR
  // maç önü: yalnızca giyilmemiş sponsor ürünü varsa uyar (sponsorluk şartı)
  UIx.slot('prematchDetails', () => {
    const st = ensure(); if (!st) return '';
    const warn = st.sp.active.filter(x => x.conds.some(k => k.k === 'wear') && !wearing(st, x));
    if (!warn.length) return '';
    return `<div class="ka-alert cxstyle-pm">${warn.map(x => { const k = x.conds.find(q => q.k === 'wear'); return `<span>⚠ ${esc(BRAND[x.brand].name)} sponsor ürünü giyili değil</span><button class="btn small primary" data-a="cxstyleCos" data-slot="${k.slot}" data-id="${k.item}">Giy</button>`; }).join('')}</div>`;
  });
  UIx.slot('home', () => {
    const st = ensure(), s = S(); if (!st || !s) return '';
    const chips = [];
    if (st.sp.offers.length) chips.push(`<button class="ka-chip y" data-a="tab" data-t="cxsponsor">💼 ${st.sp.offers.length} sponsorluk teklifi</button>`);
    const pend = st.sp.active.filter(c => c.post);
    if (pend.length) chips.push(`<button class="ka-chip" data-a="tab" data-t="cxsponsor">📸 ${pend.length} sponsor paylaşımı bekliyor</button>`);
    const bad = st.sp.active.filter(c => !wearing(st, c));
    if (bad.length) chips.push(`<button class="ka-chip" data-a="tab" data-t="cxstyle">⚠ Sponsor kramponu/bilekliği giyili değil</button>`);
    const last = st.log.find(l => l.season === s.season && l.scope !== 'p');
    if (last) chips.push(`<button class="ka-chip" data-a="tab" data-t="cxtrophy">📈 ${esc(SCOPE_N[last.scope])} rekoru: ${esc(last.name)} (${esc(last.val)})</button>`);
    return chips.length ? `<div class="ka-chips" style="margin-top:14px">${chips.join('')}</div>` : '';
  });
  UIx.slot('ceremony', (ctx) => {
    const cer = ctx && ctx.cer; if (!cer) return '';
    const st = ensure(); if (!st) return '';
    const recs = st.log.filter(l => l.season === cer.season && l.scope !== 'm');
    const sp = cer.cxSponsor || [];
    if (!recs.length && !sp.length) return '';
    return `<div class="ka-grid two" style="margin-top:14px">
      ${recs.length ? `<section class="ka-card gold"><div class="ka-h">SEZONUN REKORLARI · ${recs.length}</div><div class="cxstyle-log">${recs.slice(0, 8).map(l => `<div><small></small><span class="ka-pill ${l.scope === 'p' ? '' : 'y'}">${esc(SCOPE_N[l.scope])}</span><span>${esc(l.name)}${l.sub ? ` <small>· ${esc(l.sub)}</small>` : ''}</span><b>${esc(l.val)}</b></div>`).join('')}</div></section>` : '<div></div>'}
      ${sp.length ? `<section class="ka-card"><div class="ka-h">SPONSOR KUPA BONUSLARI</div>${sp.map(x => `<div class="cxstyle-cond"><span>💰</span><span>${esc(x.brand)}</span><em class="g">+${M(x.amount)}</em></div>`).join('')}</section>` : ''}
    </div>`;
  });
  UIx.slot('retired', () => {
    const st = ensure(), s = S(); if (!st || !s) return '';
    const fav = Object.keys(st.used).sort((a, b) => st.used[b] - st.used[a])[0];
    const mineRecs = [];
    for (const cid in st.rec.c) for (const d of CREC) { const r = st.rec.c[cid][d.k]; if (r && r.me) mineRecs.push(`${I().clubName(cid)} · ${d.n}: ${r.v}`); }
    for (const lid in st.rec.l) for (const d of LREC) { const r = st.rec.l[lid][d.k]; if (r && r.me) mineRecs.push(`${I().leagueName(lid)} · ${d.n}: ${r.v}`); }
    return `<div class="ka-grid two" style="margin-top:14px">
      <section class="ka-card"><div class="ka-h">MİRAS · REKORLAR</div>${mineRecs.length ? mineRecs.slice(0, 10).map(x => `<div class="cxstyle-cond"><span>📈</span><span>${esc(x)}</span><em></em></div>`).join('') : H.empty('Rekor kitaplarında adın yok ama gönüllerde var.')}</section>
      <section class="ka-card"><div class="ka-h">İMZA SEVİNCİ & SPONSORLAR</div><div class="ka-facts lg">${fact('İmza Sevinci', fav ? CEL[fav].icon + ' ' + CEL[fav].name : '—')}${fact('Sahnelenen', fav ? st.used[fav] + ' kez' : '—')}${fact('Sponsor Geliri', M(st.sp.earned))}</div></section>
    </div>`;
  });

  // ================================================================ SEKMELER & EYLEMLER
  const wrap = (fn) => () => { schedule(); return fn(); };
  UIx.tab('cxstyle', 'Sevinç & Stil', wrap(tabStyle), { before: 'career' });
  UIx.tab('cxsponsor', 'Sponsorlar', wrap(tabSponsor), { before: 'life' });
  UIx.tab('cxtrophy', 'Kupa Odası', wrap(tabTrophy), { before: 'career' });

  // gelen kutusu: sponsor mesajlarında markanın logosu ve rengi; teklifte marka kartı
  const brandOfMsg = (m) => {
    if (m?.type !== 'agent') return null;
    const t = String(m.title || '').replace(/^Sponsorluk teklifi: /, '');
    return BRANDS.find(b => t === b.name || t.startsWith(b.name + ':') || t.startsWith(b.name + ' ')) || null;
  };
  UIx.msg?.((m) => {
    const b = brandOfMsg(m); if (!b) return null;
    const tint = `--bc:${b.c1};--bc2:${b.c2}`;
    const art = (sz, cls) => sz === 'hd' ? '' : `<span class="ka-art ka-art-${sz} ${cls || ''} cxsp-mart" style="${tint}">${logo(b)}</span>`;
    const kind = /uzatma/i.test(m.title) ? 'Uzatma teklifi' : /teklif/i.test(m.title) ? 'Sponsorluk teklifi' : /imza atıldı/.test(m.title) ? 'Yeni sponsorun' : '';
    if (!kind) return { tag: 'SPONSOR', art, style: tint };
    const hero = `<section class="cxsp-mhero">${logo(b)}
      <div class="cxsp-mhero-t"><small>${esc(b.catN)} · ${kind}</small><h3>${esc(b.name)}</h3>${b.slogan ? `<p>“${esc(b.slogan)}”</p>` : ''}</div>
      ${giftLine(b)}</section>`;
    // ilk satır (ad, kategori, slogan) artık kartta
    const body = String(m.body || '').replace(/^[^\n]*\n*/, (l) => /teklif/i.test(kind) && l.startsWith(b.name) ? '' : l);
    return { tag: 'SPONSOR', art, hero, body, style: tint };
  });
  UIx.action('cxstyleFilter', b => {
    ui.celFilter = b.dataset.id;
    ui.cel = null;
    sfx();
    rerender();
    document.querySelector('#careerScreen .cxstyle-filters .on')?.focus({ preventScroll: true });
  });
  UIx.action('cxstyleSel', (b) => { ui.cel = b.dataset.id; sfx(); rerender(); });
  UIx.action('cxstyleUse', (b) => { const r = API.select(b.dataset.id); toast(r.msg, 2400); sfx(r.ok); rerender(); });
  UIx.action('cxstyleBuy', b => {
    const r = API.buyCel(b.dataset.id);
    if (r.ok && ui.celFilter === 'locked') { ui.cel = b.dataset.id; ui.celFilter = 'open'; }
    toast(r.msg, 2600);
    sfx(r.ok);
    rerender();
  });
  UIx.action('cxstyleRnd', () => { const on = API.toggleRandom(); toast(on ? '🎲 Rastgele sevinç modu açık' : 'Rastgele mod kapalı', 2000); sfx(); rerender(); });
  UIx.action('cxstyleCos', (b) => { const r = API.setCos(b.dataset.slot, b.dataset.id); if (r.msg) toast(r.msg, 2600); sfx(r.ok); rerender(); });
  UIx.action('cxstyleSpSel', (b) => { ui.spSel = +b.dataset.id; sfx(); rerender(); });
  UIx.action('cxstyleSpAcc', (b) => { const r = API.acceptSponsor(+b.dataset.id); toast(r.msg, 2800); sfx(r.ok); rerender(); });
  UIx.action('cxstyleSpRej', (b) => { const r = API.rejectSponsor(+b.dataset.id); if (r.msg) toast(r.msg, 2200); sfx(); rerender(); });
  UIx.action('cxstyleCancel', (b) => {
    const st = ensure(); const c = st.sp.active.find(x => x.id === +b.dataset.id); if (!c) return;
    TP.CareerUI.modal(`<h3>${esc(BRAND[c.brand].name)} sözleşmesini feshet?</h3><p>Cayma bedeli olarak imza parası (${M(c.bonus)}) geri ödenir ve popülerliğin biraz düşer. Bu geri alınamaz.</p><div class="ka-row end"><button class="btn ghost" data-a="closeModal">Vazgeç</button><button class="btn primary" data-a="cxstyleCancelYes" data-id="${c.id}">Feshet</button></div>`);
  });
  UIx.action('cxstyleCancelYes', (b) => { const r = API.cancelSponsor(+b.dataset.id); toast(r.msg, 2600); TP.CareerUI.closeModal(); });
  UIx.action('cxstylePost', (b) => {
    const st = ensure(); const c = st.sp.active.find(x => x.id === +b.dataset.id); if (!c || !c.post) return;
    const r = CR.answer(c.post.mid, 0); API.sync(); toast(r.ok ? `📸 Paylaşıldı · ${r.msg}` : r.msg, 2400); sfx(r.ok); rerender();
  });
  UIx.action('cxstyleRecTab', (b) => { ui.recTab = b.dataset.k; sfx(); rerender(); });
  UIx.action('cxtroSel', (b) => { ui.troSel = b.dataset.id; sfx(); rerender(); });
  // gelen kutusu cevabı → sponsor durumunu hemen eşitle (çekirdek eylemi zincirlenir)
  const prevAnswer = TP.CareerUI._act && TP.CareerUI._act.answer;
  UIx.action('answer', (b, e) => { if (prevAnswer) prevAnswer(b, e); try { if (API.sync()) rerender(); } catch (err) { console.error(err); } });
  // yuva/sekme dışı ekranlarda da (prematch, post) önizleme kanvası çizilsin
  if (typeof MutationObserver !== 'undefined') {
    const hook = () => { const r = document.getElementById('careerScreen'); if (!r) return false; new MutationObserver(() => { if (r.querySelector('canvas[data-cxs]')) schedule(); }).observe(r, { childList: true }); return true; };
    if (!hook()) document.addEventListener('DOMContentLoaded', hook);
  }
})();
