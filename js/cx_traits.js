// TOPARLAK — KARİYER EKLENTİSİ: OYUNCU ÖZELLİKLERİ (PlayStyle ağacı) + KART SEVİYELERİ + EFSANE KARTLAR + BAŞARIMLAR
//
// Mantık (DOM'suz, Node vm ile test edilebilir) → TP.Career.use({ id: 'traits', ... })
//   - Mevkiye özel 6 dal × 3 kademe (Bronz/Gümüş/Altın) = 18 özellik. Özellik Puanı (ÖP) ile açılır, seviyeyle artan yuvalara takılır.
//   - Her özelliğin GERÇEK maç etkisi var (spec kancaları: setup/onTick/onEvent sim.players[meIdx] üzerinde) ve simüle maçlarda
//     küçük bir not/gol/asist katkısı (match kancası; istatistikler tutarlı güncellenir).
//   - Yetenek kartları Sv1→3: ustalık puanıyla (maçta destedeyken birikir) ya da kart hakkıyla geliştirilir; bekleme süresi daha hızlı dolar,
//     Sv3'te etki süresi uzar. Başarımlar efsane (altın) kart varyantlarını açar: Altın Roket, Efsane Duvar, Kronos…
// Arayüz (TP.CareerUI varsa) → hub'a "Özellikler" sekmesi (Ağaç / Kart Koleksiyonu / Başarımlar), maç önü/sonu, tören, ana sayfa yuvaları.
// Dış API: TP.CareerTraits (UI ve testler için).
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};
  if (!TP.Career || !TP.Career.use) return;
  const CR = TP.Career;
  const I = () => CR._int;
  const S = () => I().S();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const rnd = () => (I() && I().rnd ? I().rnd() : Math.random());

  // ================================================================ ÖZELLİK KÜTÜPHANESİ
  // fx anahtarları (maç motoru): m{acc,kick,aim,mass,drain,regen} çarpanlar · perfWin (kare) · perfBoost/powBoost/longBoost/passBoost/combo (top hızı payı)
  // curve · touch · box · pens · clutch · cdRate · abStam · tiki · mates · dizzy · shrug · tCd · tBurst · tHit/tHitP · reflex{reach,cd} · stDelay · exh
  // sim{r: not, g: kredilenmemiş takım golünü sana yazma şansı, a: asist şansı} → yalnız simüle maçlarda
  const TRAITS = {
    bitirici:   { n: 'Bitirici', ic: '🎯', d: 'Mükemmel şut penceresi 10 → 15 kare (+%50): tam şarjda bırakma zamanlaması çok daha affedici.', fx: { perfWin: 5 }, sim: { r: .05, g: .04 } },
    sogukkanli: { n: 'Soğukkanlı', ic: '🧊', d: 'Penaltıda nişan +%35, şut gücü +%8; kaleciyken penaltıda hızın +%10. Mükemmel pencere +3 kare.', fx: { pens: 1, perfWin: 3 }, sim: { r: .04 } },
    olumcul:    { n: 'Ölümcül Bitirici', ic: '💀', d: 'Mükemmel şutların +%10 daha hızlı gider, mükemmel pencere +3 kare.', fx: { perfBoost: .10, perfWin: 3 }, sim: { r: .08, g: .06 } },
    roketayak:  { n: 'Roket Ayak', ic: '🦵', d: 'Bütün vuruşlarının gücü +%4.', fx: { m: { kick: 1.04 } }, sim: { r: .02, g: .03 } },
    patlatan:   { n: 'Top Patlatan', ic: '💥', d: 'Güçlü şutların (şarj > %60) +%6 daha hızlı.', fx: { powBoost: .06 }, sim: { r: .04, g: .03 } },
    uzaktan:    { n: 'Uzaktan Füze', ic: '🛰️', d: 'Orta sahadan ya da daha geriden güçlü şutlar +%10, diğer güçlü şutlar +%3.', fx: { longBoost: .10, powBoost: .03 }, sim: { r: .05, g: .04 } },
    cevik:      { n: 'Çevik', ic: '🐇', d: 'İvmelenme +%2,5.', fx: { m: { acc: 1.025 } }, sim: { r: .03 } },
    kacak:      { n: 'Kaçak', ic: '🏃', d: 'Koşu barın %15 daha yavaş tükenir.', fx: { m: { drain: .85 } }, sim: { r: .03 } },
    ruzgar:     { n: 'Rüzgar Gibi', ic: '🌪️', d: 'İvmelenme +%3, koşu barı dolumu +%15.', fx: { m: { acc: 1.03, regen: 1.15 } }, sim: { r: .06, g: .02 } },
    yapiskan:   { n: 'Yapışkan Ayak', ic: '🦶', d: 'İlk dokunuş: sana hızlı gelen top ayağında %25 yavaşlar (0,75 sn\'de bir). Kontrol kolaylaşır.', fx: { touch: .25 }, sim: { r: .03 } },
    nisanci:    { n: 'Nişancı', ic: '🏹', d: 'Şut yönlendirme (nişan yardımı) +%15.', fx: { m: { aim: 1.15 } }, sim: { r: .03, g: .03 } },
    falso:      { n: 'Falso Ustası', ic: '🌀', d: 'Şarjı %75\'i geçen şutların bastığın yöne falso alır (+%10 hız). Yana basıp kaleciyi ters köşeye yatır.', fx: { curve: 1 }, sim: { r: .05, g: .04 } },
    firsatci:   { n: 'Fırsatçı', ic: '🦊', d: 'Rakip kaleye 190 birimden yakınken ivmelenme +%6.', fx: { box: .06 }, sim: { r: .02, g: .04 } },
    sondakika:  { n: 'Son Dakika Canavarı', ic: '⏱️', d: 'Maçın son 30 saniyesinde ivmelenme ve şut gücü +%6.', fx: { clutch: .06 }, sim: { r: .04 } },
    cezakrali:  { n: 'Ceza Sahası Kralı', ic: '👑', d: 'Rakip kale yakınında ivmelenme +%5; ilk dokunuşun %15 daha yumuşak.', fx: { box: .05, touch: .15 }, sim: { r: .06, g: .05 } },
    kartusta:   { n: 'Kart Ustası', ic: '🃏', d: 'Bütün yetenek kartlarının bekleme süresi %8 daha hızlı dolar.', fx: { cdRate: .08 }, sim: { r: .02 } },
    enerji:     { n: 'Enerji Bankası', ic: '🔋', d: 'Her yetenek kullanımında koşu barının %20\'si geri dolar.', fx: { abStam: .2 }, sim: { r: .03 } },
    kombo:      { n: 'Kombo Ustası', ic: '🎴', d: 'Yetenekten sonraki 2 sn içindeki ilk vuruşun +%12 hızlı; kart bekleme süreleri %5 hızlı dolar.', fx: { combo: .12, cdRate: .05 }, sim: { r: .05 } },
    maestro:    { n: 'Maestro', ic: '🎼', d: 'Pasların (şarj < %60) +%8 hızlı, nişan yardımı +%5.', fx: { passBoost: .08, m: { aim: 1.05 } }, sim: { r: .05, a: .05 } },
    tikitaka:   { n: 'Tiki-Taka Beyni', ic: '🧠', d: 'Senin dahil olduğun paslaşmada ateşli tiki-taka şutu 3 yerine 2 pasta hazır olur.', fx: { tiki: 1 }, sim: { r: .05, a: .05 } },
    orkestra:   { n: 'Orkestra Şefi', ic: '🎻', d: 'Takım arkadaşlarının ivmesi ve şut gücü +%3; senin pasların +%5.', fx: { mates: .03, passBoost: .05 }, sim: { r: .08, a: .06 } },
    kondisyon:  { n: 'Kondisyon Canavarı', ic: '🐂', d: 'Koşu barın %15 yavaş tükenir, %12 hızlı dolar.', fx: { m: { drain: .85, regen: 1.12 } }, sim: { r: .04 } },
    dinamo:     { n: 'Dinamo', ic: '⚙️', d: 'Koşuyu bırakınca barın dolmaya başlama gecikmesi yarıya iner.', fx: { stDelay: 1 }, sim: { r: .03 } },
    bitmeyen:   { n: 'Bitmeyen Pil', ic: '♾️', d: 'Tükendiğinde barın %50 daha hızlı dolar; koşu barın %8 yavaş tükenir.', fx: { exh: .5, m: { drain: .92 } }, sim: { r: .05 } },
    pres:       { n: 'Pres Makinesi', ic: '🚜', d: 'Müdahale (top kapma) bekleme süresi 0,5 → 0,33 sn.', fx: { tCd: 10 }, sim: { r: .03 } },
    kaplan:     { n: 'Kaplan Çıkışı', ic: '🐯', d: 'Başarılı müdahaleden sonra 0,75 sn turbo hız patlaması (koşu barı harcamaz).', fx: { tBurst: 45 }, sim: { r: .04 } },
    kemik:      { n: 'Kemik Kıran', ic: '🦴', d: 'Müdahalen rakibi geri iter; %25 ihtimalle ekstra darbe sayılır (3 darbede sersemler).', fx: { tHit: 3, tHitP: .25 }, sim: { r: .05 } },
    dans:       { n: 'Dans Eden Ayaklar', ic: '💃', d: 'Aldığın darbelerin %30\'unu savuşturursun; ivmelenme +%2.', fx: { shrug: .3, m: { acc: 1.02 } }, sim: { r: .05 } },
    duvar:      { n: 'Duvar', ic: '🧱', d: '%12 daha ağırsın: çarpışmada savrulmaz, rakibi itersin.', fx: { m: { mass: .88 } }, sim: { r: .04 } },
    kalebekcisi:{ n: 'Kale Bekçisi', ic: '🥅', d: 'Kendi kalene giden topa 10 birim uzaktan refleks: topu geri çelersin (5 sn\'de bir, roket hariç).', fx: { reflex: { reach: 10, cd: 300 } }, sim: { r: .05 } },
    sonadam:    { n: 'Son Adam', ic: '🛡️', d: 'Refleks menzili 18 birim, bekleme 3,3 sn. Penaltıda kaleciyken de çalışır (yarım menzil).', fx: { reflex: { reach: 18, cd: 200 } }, sim: { r: .08 } },
    celikkafa:  { n: 'Çelik Kafa', ic: '🪖', d: 'Sersemleme süren %40 kısalır (2 sn → 1,2 sn).', fx: { dizzy: .4 }, sim: { r: .03 } },
    tank:       { n: 'Tank', ic: '🦏', d: 'Aldığın darbelerin %35\'ini savuşturursun; %5 daha ağırsın.', fx: { shrug: .35, m: { mass: .95 } }, sim: { r: .04 } },
    demir:      { n: 'Demir Adam', ic: '🗿', d: 'Sersemleme %25 kısa, darbelerin %20\'si savuşur, koşu barın %10 yavaş tükenir.', fx: { dizzy: .25, shrug: .2, m: { drain: .9 } }, sim: { r: .06 } },
    uzuntop:    { n: 'Uzun Top', ic: '📐', d: 'Orta sahadan ya da kendi yarından güçlü vuruşların +%10.', fx: { longBoost: .10 }, sim: { r: .04, a: .03 } },
    libero:     { n: 'Libero', ic: '🎩', d: 'Pasların +%5; ateşli tiki-taka 2 pasta hazır.', fx: { passBoost: .05, tiki: 1 }, sim: { r: .07, a: .05 } },
    lider:      { n: 'Lider', ic: '📣', d: 'Takım arkadaşlarının ivmesi ve şut gücü +%2,5.', fx: { mates: .025 }, sim: { r: .04 } },
    kaptan:     { n: 'Kaptan', ic: '🎖️', d: 'Takım arkadaşları +%4; maçın son 30 saniyesinde sen de +%4.', fx: { mates: .04, clutch: .04 }, sim: { r: .08 } },
  };
  for (const id in TRAITS) TRAITS[id].id = id;

  // mevkiye özel ağaç: 6 dal × [Bronz, Gümüş, Altın]
  const TREES = {
    FW: [['Bitiricilik', 'bitirici', 'sogukkanli', 'olumcul'], ['Şut Gücü', 'roketayak', 'patlatan', 'uzaktan'], ['Hız', 'cevik', 'kacak', 'ruzgar'],
      ['Teknik', 'yapiskan', 'nisanci', 'falso'], ['Golcü Zekâsı', 'firsatci', 'sondakika', 'cezakrali'], ['Kart Ustalığı', 'kartusta', 'enerji', 'kombo']],
    MF: [['Pas', 'maestro', 'tikitaka', 'orkestra'], ['Kondisyon', 'kondisyon', 'dinamo', 'bitmeyen'], ['Top Kapma', 'pres', 'kaplan', 'kemik'],
      ['Teknik', 'yapiskan', 'cevik', 'dans'], ['Şut', 'nisanci', 'falso', 'uzaktan'], ['Kart Ustalığı', 'kartusta', 'enerji', 'kombo']],
    DF: [['Duvar', 'duvar', 'kalebekcisi', 'sonadam'], ['Top Kapma', 'pres', 'kemik', 'kaplan'], ['Fizik', 'celikkafa', 'tank', 'demir'],
      ['Oyun Kurma', 'maestro', 'uzuntop', 'libero'], ['Liderlik', 'lider', 'sogukkanli', 'kaptan'], ['Hız', 'cevik', 'kacak', 'ruzgar']],
  };
  const TIERS = [
    { n: 'Bronz', key: 'b', cost: 1, lvl: 1, col: '#d08a4a', ink: '#A55F24' },
    { n: 'Gümüş', key: 's', cost: 2, lvl: 8, col: '#cfd6df', ink: '#66727F' },
    { n: 'Altın', key: 'g', cost: 4, lvl: 18, col: '#ffd23f', ink: '#A37800' },
  ];
  const SLOT_LV = [1, 6, 14, 24, 36];   // özellik yuvası açılış seviyeleri (en fazla 5)
  const slotsFor = (lv) => SLOT_LV.filter(x => lv >= x).length;

  // ================================================================ KART SEVİYELERİ & EFSANELER
  const CARD_LV = [null, { need: 0, cd: 0, dur: 1 }, { need: 12, cd: .12, dur: 1 }, { need: 30, cd: .25, dur: 1.15 }];
  const TOKEN_M = 10;   // 1 kart hakkı = 10 ustalık
  const LEGENDS = {
    roket:    { n: 'Altın Roket', d: 'Roket %10 daha hızlı uçar, vuruş anı daha uzun donar (büyük darbe), bekleme %15 hızlı dolar.' },
    atilma:   { n: 'Yıldırım Atılma', d: 'Atılma %20 daha güçlü ve uzun; bekleme %15 hızlı dolar.' },
    buz:      { n: 'Kutup Fırtınası', d: 'Buz isabet edince menzildeki ikinci rakibi de yavaşlatır; donma süresi uzar.' },
    miknatis: { n: 'Altın Mıknatıs', d: 'Mıknatıs süresi %30+ uzar, bekleme %15 hızlı dolar.' },
    cagir:    { n: 'Sihirli Değnek', d: 'Çağrılan top seni %30+ daha uzun takip eder.' },
    turbo:    { n: 'Nitro', d: 'Turbo süresi %30+ uzar, bekleme %15 hızlı dolar.' },
    hayalet:  { n: 'Gölge Adam', d: 'Hayalet süresi %30+ uzar.' },
    dev:      { n: 'Titan', d: 'Dev Mod süresi %30+ uzar.' },
    karadelik:{ n: 'Süpernova', d: 'Kara delik %30+ daha uzun açık kalır.' },
    eldiven:  { n: 'Ahtapot Eldiven', d: 'Eldiven %30+ daha uzun açık kalır.' },
    kalkan:   { n: 'Efsane Duvar', d: 'Kale duvarı %30+ uzun durur ve daha geniştir.' },
    zaman:    { n: 'Kronos', d: 'Rakipler %30+ daha uzun donar.' },
    isinlan:  { n: 'Kuantum Adım', d: 'Işınlandıktan sonraki 1,5 sn içindeki ilk vuruşun +%15 hızlı.' },
    yag:      { n: 'Petrol Gölü', d: 'Yağ birikintisi daha geniş ve %30+ daha kalıcı.' },
    sok:      { n: 'Deprem', d: 'Şok dalgası çarptığı rakipleri ayrıca kısa süre sersemletir.' },
  };
  const LEG_CD = .15, LEG_DUR = 1.3;

  // ================================================================ BAŞARIMLAR
  const tot = (s) => ({ goals: (s.cs.goals || 0) + (s.nat.goals || 0), assists: s.cs.assists || 0, motm: s.cs.motm || 0, apps: s.cs.apps || 0, caps: s.nat.caps || 0 });
  const AWN = (k, fb) => { const D = I().D(); return (D.AWARDS && D.AWARDS[k]) || fb; };
  const hasAward = (s, k, fb) => (s.awards || []).some(a => String(a.name || '').indexOf(AWN(k, fb)) === 0);
  function tier1Title(s) {
    const D = I().D(); const t1 = (D.LEAGUES || []).filter(l => l.tier === 1).map(l => I().leagueName(l.id));
    return (s.trophies || []).some(t => t.kind === 'league' && t1.some(n => String(t.name).indexOf(n) === 0));
  }
  function abroad(s) {
    if (!s.club) return false; const D = I().D(); const c = I().club(s.club); const l = (D.LEAGUES || []).find(x => x.id === (s.clubs[s.club] ? s.clubs[s.club].l : c.league));
    return !!l && l.country !== 'TR';
  }
  const ACH = [
    { id: 'debut', ic: '👟', n: 'İlk Adım', d: 'Profesyonel kulüp formasıyla ilk maçına çık.', pts: 1, p: (s) => [tot(s).apps, 1] },
    { id: 'gol1', ic: '⚽', n: 'Ağları İlk Sarsış', d: 'Kariyerinin ilk golünü at.', pts: 1, p: (s) => [tot(s).goals, 1] },
    { id: 'milli1', ic: '🇹🇷', n: 'Ay-Yıldızlı Forma', d: 'A Milli Takım\'da ilk maçına çık.', pts: 1, p: (s) => [tot(s).caps, 1] },
    { id: 'hattrick', ic: '🎩', n: 'Hat-trick Kahramanı', d: 'Tek maçta 3 gol at.', pts: 1, leg: 'buz', p: (s, st) => [st.flags.hat ? 1 : 0, 1] },
    { id: 'motm10', ic: '⭐', n: 'Sahnenin Sahibi', d: '10 kez maçın adamı seçil.', pts: 1, leg: 'turbo', p: (s) => [tot(s).motm, 10] },
    { id: 'kupa1', ic: '🏆', n: 'İlk Kupa', d: 'Kariyerinin ilk kupasını kaldır (yükselme sayılmaz).', pts: 2, leg: 'roket', p: (s) => [(s.trophies || []).filter(t => t.kind !== 'promo').length, 1] },
    { id: 'yurtdisi', ic: '✈️', n: 'Gurbetçi Yıldız', d: 'Yurt dışında bir kulübe transfer ol.', pts: 1, leg: 'isinlan', p: (s, st) => [st.flags.abroad || abroad(s) ? 1 : 0, 1] },
    { id: 'mac100', ic: '💯', n: 'Yüzüncü Maç', d: 'Kulüp kariyerinde 100 maça çık.', pts: 1, leg: 'hayalet', p: (s) => [tot(s).apps, 100] },
    { id: 'gol50', ic: '🔥', n: 'Gol Makinesi', d: 'Toplam 50 gole ulaş.', pts: 2, leg: 'atilma', p: (s) => [tot(s).goals, 50] },
    { id: 'asist50', ic: '🎁', n: 'Oyun Kurucu', d: 'Kulüp kariyerinde 50 asist yap.', pts: 2, leg: 'cagir', p: (s) => [tot(s).assists, 50] },
    { id: 'genc', ic: '🌱', n: 'Geleceğin Yıldızı', d: 'Yılın Genç Oyuncusu ödülünü kazan.', pts: 1, leg: 'yag', p: (s) => [hasAward(s, 'young', 'Yılın Genç Oyuncusu') ? 1 : 0, 1] },
    { id: 'golkrali', ic: '👟', n: 'Gol Kralı', d: 'Bir ligde gol krallığı ödülünü kazan.', pts: 2, leg: 'sok', p: (s) => [hasAward(s, 'leagueTop', 'Gol Kralı') ? 1 : 0, 1] },
    { id: 'lig1', ic: '🥇', n: 'Zirvenin Sahibi', d: 'Bir 1. kademe lig şampiyonluğu kazan.', pts: 2, leg: 'dev', p: (s) => [tier1Title(s) ? 1 : 0, 1] },
    { id: 'caps25', ic: '🧣', n: 'Milli Gurur', d: 'Milli takımda 25 maça çık.', pts: 1, leg: 'eldiven', p: (s) => [tot(s).caps, 25] },
    { id: 'gol100', ic: '💎', n: 'Asırlık Golcü', d: 'Toplam 100 gole ulaş.', pts: 2, leg: 'miknatis', p: (s) => [tot(s).goals, 100] },
    { id: 'avrupa', ic: '🌍', n: 'Avrupa Fatihi', d: 'Avrupa kupasını kazan.', pts: 3, leg: 'karadelik', p: (s) => [(s.trophies || []).some(t => t.kind === 'euro') ? 1 : 0, 1] },
    { id: 'turnuva', ic: '🏟️', n: 'Milli Kahraman', d: 'Türkiye ile bir milli turnuva kazan.', pts: 3, leg: 'kalkan', p: (s) => [(s.trophies || []).some(t => t.kind === 'intl') ? 1 : 0, 1] },
    { id: 'altintop', ic: '🏅', n: 'Altın Top', d: 'Dünyanın en iyisi seçil.', pts: 3, leg: 'zaman', p: (s) => [hasAward(s, 'ballon', 'Altın Top') ? 1 : 0, 1] },
    { id: 'ovr85', ic: '🌟', n: 'Dünya Yıldızı', d: 'Genel gücünü 85\'e çıkar.', pts: 2, p: (s) => [Math.max(s.p.peak || 0, I().ovr()), 85] },
    { id: 'caps50', ic: '🎖️', n: 'Milli Efsane', d: 'Milli takımda 50 maça çık.', pts: 2, p: (s) => [tot(s).caps, 50] },
    { id: 'gol250', ic: '👑', n: 'Gol Tanrısı', d: 'Toplam 250 gole ulaş.', pts: 3, p: (s) => [tot(s).goals, 250] },
    { id: 'caps100', ic: '🦅', n: 'Asırlık Milli', d: 'Milli takımda 100 maça çık.', pts: 3, p: (s) => [tot(s).caps, 100] },
  ];
  const ACHMAP = {}; for (const a of ACH) ACHMAP[a.id] = a;
  const legAch = (k) => ACH.find(a => a.leg === k);

  // ================================================================ DURUM
  function fresh(st) {
    if (!st.v) {
      st.v = 1; st.pts = st.pts || 0; st.owned = st.owned || {}; st.eq = st.eq || []; st.ach = st.ach || {}; st.legends = st.legends || {}; st.legOn = st.legOn || {};
      st.cards = st.cards || {}; st.flags = st.flags || {}; st.trig = st.trig || {}; st.news = st.news || [];
    }
    for (const k of ['owned', 'ach', 'legends', 'legOn', 'cards', 'flags', 'trig']) if (!st[k] || typeof st[k] !== 'object' || Array.isArray(st[k])) st[k] = {};
    if (!Array.isArray(st.eq)) st.eq = [];
    if (!Array.isArray(st.news)) st.news = [];
    st.pts = Math.max(0, +st.pts || 0);
    return st;
  }
  const ST = () => { const st = CR.ext('traits'); return st ? fresh(st) : null; };
  const pos = () => { const s = S(); return s && TREES[s.p.pos] ? s.p.pos : 'MF'; };
  function nodeInfo(id, p) {
    const tree = TREES[p || pos()];
    for (let b = 0; b < tree.length; b++) { const i = tree[b].indexOf(id); if (i > 0) return { branch: b, tier: i - 1, bname: tree[b][0], prev: i > 1 ? tree[b][i - 1] : null }; }
    return null;
  }
  function cardSt(st, k) { const c = st.cards[k] = st.cards[k] || { lv: 1, m: 0 }; c.lv = clamp(c.lv | 0 || 1, 1, 3); c.m = Math.max(0, +c.m || 0); return c; }
  function maxEq(s) { return slotsFor(s.p.level); }
  function cleanEq(st, s) {
    st.eq = st.eq.filter((id, i, a) => TRAITS[id] && st.owned[id] && nodeInfo(id) && a.indexOf(id) === i);
    const n = maxEq(s); if (st.eq.length > n) st.eq.length = n;
  }

  // ÖP: her 3 seviyede 1 (seviye izleyici)
  function syncLevels(st, s, quiet) {
    if (st.lvSeen == null) st.lvSeen = s.p.level;
    let got = 0;
    while (st.lvSeen < s.p.level) { st.lvSeen++; if (st.lvSeen % 3 === 0) { st.pts++; got++; } }
    const before = st.slotsSeen || 1, now = maxEq(s);
    if (now > before && !quiet) I().msg('club', 'Yeni özellik yuvası!', `Seviye ${s.p.level} oldun: artık ${now} oyuncu özelliğini aynı anda takabilirsin. Özellikler sekmesinden yeni bir özellik tak.`, { icon: '🧬' });
    st.slotsSeen = now;
    return got;
  }

  function unlockAch(st, s, a, quiet) {
    if (st.ach[a.id]) return null;
    st.ach[a.id] = { s: s.season, y: I().seasonEndYear() };
    st.pts += a.pts || 0;
    let legTxt = '';
    if (a.leg && LEGENDS[a.leg] && TP.ABILITIES && TP.ABILITIES[a.leg]) {
      st.legends[a.leg] = 1; st.legOn[a.leg] = true;
      const own = s.p.cards.includes(a.leg);
      if (!own) s.p.cards.push(a.leg);
      legTxt = `\n\nEFSANE KART AÇILDI: ${TP.ABILITIES[a.leg].icon} ${LEGENDS[a.leg].n} — ${LEGENDS[a.leg].d}${own ? '' : `\n${TP.ABILITIES[a.leg].name} kartı da koleksiyonuna eklendi.`}`;
    }
    st.news.push(a.id); if (st.news.length > 12) st.news.shift();
    if (!quiet) I().msg('award', 'Yeni başarımlar', `${a.n} · ${a.d}\nÖdül: +${a.pts} Özellik Puanı.${legTxt}`, { icon: '🏆', digest: true });
    return a;
  }
  function checkAch(st, s, quiet) {
    const out = [];
    for (const a of ACH) {
      if (st.ach[a.id]) continue;
      let ok = false; try { const [c, t] = a.p(s, st); ok = c >= t; } catch (e) { ok = false; }
      if (ok) { const r = unlockAch(st, s, a, quiet); if (r) out.push(r); }
    }
    return out;
  }

  // ---------------------------------------------------------------- birleşik etki
  function mergedFx(ids) {
    const fx = { m: { acc: 1, kick: 1, aim: 1, mass: 1, drain: 1, regen: 1 }, perfWin: 0, perfBoost: 0, powBoost: 0, longBoost: 0, passBoost: 0, combo: 0, curve: 0, touch: 0,
      box: 0, pens: 0, clutch: 0, cdRate: 0, abStam: 0, tiki: 0, mates: 0, dizzy: 0, shrug: 0, tCd: 0, tBurst: 0, tHit: 0, tHitP: 0, reflex: null, stDelay: 0, exh: 0, sim: { r: 0, g: 0, a: 0 } };
    for (const id of ids) {
      const t = TRAITS[id]; if (!t) continue;
      for (const k in t.fx) {
        const v = t.fx[k];
        if (k === 'm') { for (const q in v) fx.m[q] *= v[q]; }
        else if (k === 'reflex') { fx.reflex = fx.reflex ? { reach: Math.max(fx.reflex.reach, v.reach), cd: Math.min(fx.reflex.cd, v.cd) } : Object.assign({}, v); }
        else if (k === 'tBurst' || k === 'tCd') fx[k] = Math.max(fx[k], v);
        else fx[k] += v;
      }
      for (const q in (t.sim || {})) fx.sim[q] += t.sim[q];
    }
    // dengeler: hiçbir yığın oyunu bozmasın
    fx.perfWin = Math.min(fx.perfWin, 10); fx.touch = Math.min(fx.touch, .4); fx.shrug = Math.min(fx.shrug, .5); fx.mates = Math.min(fx.mates, .06);
    fx.dizzy = Math.min(fx.dizzy, .5); fx.cdRate = Math.min(fx.cdRate, .15); fx.box = Math.min(fx.box, .08); fx.clutch = Math.min(fx.clutch, .08);
    fx.sim.r = Math.min(fx.sim.r, .25); fx.sim.g = Math.min(fx.sim.g, .18); fx.sim.a = Math.min(fx.sim.a, .15);
    return fx;
  }
  function cardRate(st, k) { const c = st.cards[k]; const lv = c ? c.lv : 1; return CARD_LV[lv].cd + (st.legends[k] && st.legOn[k] !== false && LEGENDS[k] ? LEG_CD : 0); }
  function cardDur(st, k) { const c = st.cards[k]; const lv = c ? c.lv : 1; return CARD_LV[lv].dur * (st.legends[k] && st.legOn[k] !== false && LEGENDS[k] ? LEG_DUR : 1); }
  const isLeg = (st, k) => !!(st.legends[k] && st.legOn[k] !== false && LEGENDS[k]);

  // ================================================================ MAÇ İÇİ MOTOR (spec kancaları)
  function attachMatch(spec, st) {
    const s = S();
    const ids = st.eq.slice();
    const fx = mergedFx(ids);
    const deck = (spec.player && spec.player.deck) || [];
    const card = {}; let anyCard = false;
    for (const k of deck) { card[k] = { rate: cardRate(st, k) + fx.cdRate, dur: cardDur(st, k), leg: isLeg(st, k), lv: (st.cards[k] || { lv: 1 }).lv }; if (card[k].rate > 0 || card[k].leg || card[k].dur > 1) anyCard = true; }
    if (!ids.length && !anyCard) return spec;
    const C = TP.C;
    const rt = { hs0: 0, full: 0, lastFull: 0, cdAcc: [0, 0, 0], sd: 0, touchCd: 0, refCd: 0, comboT: 0, comboF: 0, myKick: -9999, tmp: { acc: 1, kick: 1, aim: 1 }, trig: {}, uses: {}, hud: null, hudT: 0, flash: '', flashT: 0 };
    const trig = (id, ctx, txt, col) => {
      rt.trig[id] = (rt.trig[id] || 0) + 1;
      const me = ctx.sim && ctx.sim.players[ctx.meIdx];
      if (txt && me && ctx.R && ctx.R.fx) try { ctx.R.fx.text(me.x, me.y - 30, txt, col || '#ffd23f', 15); } catch (e) {}
      if (TRAITS[id]) { rt.flash = TRAITS[id].ic + ' ' + TRAITS[id].n.toUpperCase(); rt.flashT = 90; }
    };
    const has = (id) => ids.includes(id);
    const whoHas = (keys) => keys.find(has);

    TP.Career.addHook(spec, 'setup', function (sim, ctx) {
      const me = sim && sim.players[ctx.meIdx]; if (!me) return;
      for (const q in fx.m) if (fx.m[q] !== 1) me.mod[q] = +(me.mod[q] * fx.m[q]).toFixed(4);
      me.invMass = C.PLAYER_INVMASS * me.mod.mass;
      if (fx.mates > 0) for (const p of sim.players) if (p.team === ctx.side && p.i !== ctx.meIdx && p.i !== ctx.meIdx2) { p.mod.acc *= 1 + fx.mates; p.mod.kick *= 1 + fx.mates; }
      // HUD: kendi küçük kutumuz (diğer eklentilerin içeriğini ezmeden)
      try {
        if (ctx.hud && typeof document !== 'undefined') {
          const el = document.createElement('div'); el.className = 'cxtraits-hud';
          ctx.hud.appendChild(el); rt.hud = el; drawHud(ctx);
        }
      } catch (e) {}
    });
    function drawHud(ctx) {
      if (!rt.hud) return;
      const icons = ids.map(id => `<span title="${TRAITS[id].n}">${TRAITS[id].ic}</span>`).join('');
      const legs = deck.filter(k => card[k] && card[k].leg).map(k => `<span class="lg" title="${LEGENDS[k].n}">${TP.Icons.markup(k)}</span>`).join('');
      rt.hud.innerHTML = `<small>ÖZELLİKLER</small><div class="row">${icons || '<i>—</i>'}${legs ? '<b class="sep"></b>' + legs : ''}</div>${rt.flashT > 0 ? `<em>${rt.flash}</em>` : ''}`;
      TP.Icons.paint(rt.hud);
    }
    function setTmp(me, k, v) { const o = rt.tmp[k]; if (Math.abs(o - v) < 1e-6) return; me.mod[k] = me.mod[k] / o * v; rt.tmp[k] = v; }

    TP.Career.addHook(spec, 'onTick', function (ctx) {
      const sim = ctx.sim; if (!sim) return; const me = sim.players[ctx.meIdx]; if (!me) return;
      const ran = rt.hs0 === 0; rt.hs0 = sim.hitstop || 0;
      if (rt.flashT > 0) rt.flashT--;
      if (rt.hud && ++rt.hudT % 12 === 0) drawHud(ctx);
      if (!ran || sim.phase === 'over') return;
      const b = sim.ball, side = ctx.side, atk = side === 0 ? 1 : -1;
      // 1) mükemmel şut penceresi (Bitirici & co.)
      if (me.kickReady && me.kickHeld && me.charge >= 1) {
        rt.full++;
        if (fx.perfWin > 0) { if (rt.full > 10 && rt.full <= 10 + fx.perfWin) me.fullT = 10; else if (rt.full > 10 + fx.perfWin) me.fullT = rt.full; }
      } else { if (rt.full) rt.lastFull = rt.full; rt.full = 0; }
      // 2) kart bekleme süreleri (kart seviyesi + efsane + Kart Ustası)
      if (sim.phase !== 'pens') for (let k = 0; k < 3; k++) {
        const key = me.deck[k], cs = key && card[key]; if (!cs || cs.rate <= 0 || !(me.cd[k] > 0)) { rt.cdAcc[k] = 0; continue; }
        rt.cdAcc[k] += cs.rate;
        while (rt.cdAcc[k] >= 1 && me.cd[k] > 0) { me.cd[k]--; rt.cdAcc[k]--; }
      }
      // 3) anlık çarpanlar: Fırsatçı (kale önü), Son Dakika (son 30 sn), Soğukkanlı (penaltı)
      let tA = 1, tK = 1, tM = 1;
      if (sim.phase === 'play' || sim.phase === 'kickoff') {
        if (fx.box > 0 && Math.hypot(me.x - atk * C.FW, me.y) < 190) tA *= 1 + fx.box;
        if (fx.clutch > 0 && sim.timeLeft > 0 && sim.timeLeft < 1800) { tA *= 1 + fx.clutch; tK *= 1 + fx.clutch; }
      }
      if (sim.phase === 'pens' && fx.pens && sim.pens) {
        if (sim.pens.shooter === ctx.meIdx) { tM *= 1.35; tK *= 1.08; }
        else if (sim.pens.keeper === ctx.meIdx) tA *= 1.1;
      }
      setTmp(me, 'acc', tA); setTmp(me, 'kick', tK); setTmp(me, 'aim', tM);
      // 4) Falso Ustası: güçlü şut falso alır
      if (fx.curve && me.kickReady && me.kickHeld && me.charge >= 0.75 && !(me.rocket > 0)) me.curve = Math.max(me.curve || 0, 3);
      // 5) ilk dokunuş
      if (rt.touchCd > 0) rt.touchCd--;
      if (fx.touch > 0 && rt.touchCd <= 0 && sim.phase === 'play' && sim.tick - rt.myKick > 20 && !(b.rocketT > 0) && !(b.fire > 0)) {
        const d = Math.hypot(b.x - me.x, b.y - me.y) - me.r - b.r;
        if (d < 1.5) {
          const rvx = b.vx - me.vx, rvy = b.vy - me.vy;
          if (Math.hypot(rvx, rvy) > 2.4) { b.vx = me.vx + rvx * (1 - fx.touch); b.vy = me.vy + rvy * (1 - fx.touch); rt.touchCd = 45; trig(whoHas(['cezakrali', 'yapiskan']), ctx); }
        }
      }
      // 6) refleks (Kale Bekçisi / Son Adam)
      if (rt.refCd > 0) rt.refCd--;
      if (fx.reflex && rt.refCd <= 0 && !(b.rocketT > 0)) {
        const pens = sim.phase === 'pens';
        if (sim.phase === 'play' || (pens && sim.pens && sim.pens.keeper === ctx.meIdx && has('sonadam'))) {
          const gx = pens ? C.FW : -atk * C.FW, toward = pens ? b.vx > 4 : -atk * b.vx > 4;
          const reach = fx.reflex.reach * (pens ? 0.5 : 1);
          if (toward && Math.abs(b.x - gx) < 210 && Math.abs(b.y) < C.GH + 70 && Math.hypot(b.x - me.x, b.y - me.y) - me.r - b.r < reach) {
            b.vx = -b.vx * 0.5; b.vy *= 0.7; b.spin = 0; rt.refCd = fx.reflex.cd;
            trig(whoHas(['sonadam', 'kalebekcisi']), ctx, 'REFLEKS!', '#3ee3b4');
            if (ctx.R && ctx.R.fx) try { ctx.R.fx.ring(b.x, b.y, 8, 46, 18, '#3ee3b4', 4); } catch (e) {}
          }
        }
      }
      // 7) kondisyon: Dinamo (gecikme), Bitmeyen Pil (tükenince dolum)
      if (fx.stDelay > 0 && me.stDelay > 0 && !me.sprinting) { rt.sd += 0.5 * fx.stDelay; while (rt.sd >= 1 && me.stDelay > 0) { me.stDelay--; rt.sd--; } }
      if (fx.exh > 0 && me.exhausted && !me.sprinting && me.stDelay <= 0) me.stamina = Math.min(1, me.stamina + C.STAMINA_REGEN * me.mod.regen * fx.exh);
      if (rt.comboT > 0) rt.comboT--;
    });

    const KICKS = { kick: 1, power: 1, curve: 1, perfect: 1, rocket: 1, tikishot: 1 };
    TP.Career.addHook(spec, 'onEvent', function (ctx, e) {
      const sim = ctx.sim; if (!sim || !e) return; const me = sim.players[ctx.meIdx]; if (!me) return;
      const b = sim.ball, side = ctx.side, atk = side === 0 ? 1 : -1;
      if (KICKS[e.k] && e.pi === ctx.meIdx) {
        rt.myKick = sim.tick;
        let mult = 1;
        const ch = +e.ch || 0;
        if (e.k === 'rocket') {
          if (card.roket && card.roket.leg) { mult *= 1.10; sim.hitstop = Math.max(sim.hitstop || 0, 9); rt.hs0 = sim.hitstop; rt.trig.legroket = (rt.trig.legroket || 0) + 1;
            if (ctx.R && ctx.R.fx) try { ctx.R.fx.burst(e.x, e.y, 26, { dir: Math.atan2(e.ny || 0, e.nx || 1), spread: 1.2, speed: 7, color: ['#fff3b0', '#ffd23f', '#e8b800'], life: 30, size: 3 }); ctx.R.fx.text(me.x, me.y - 30, 'ALTIN ROKET!', '#ffd23f', 16); } catch (er) {} }
          else if (card.roket && card.roket.lv >= 3) mult *= 1.05;
        } else if (e.k !== 'tikishot') {
          if (ch < 0.6 && fx.passBoost > 0 && (e.k === 'kick' || e.k === 'curve')) { mult *= 1 + fx.passBoost; rt.trig[whoHas(['maestro', 'orkestra', 'libero'])] = (rt.trig[whoHas(['maestro', 'orkestra', 'libero'])] || 0) + 1; }
          if (ch > 0.6) {
            if (fx.powBoost > 0) mult *= 1 + fx.powBoost;
            if (fx.longBoost > 0 && Math.abs(atk * C.FW - e.x) > C.FW * 0.95) { mult *= 1 + fx.longBoost; trig(whoHas(['uzaktan', 'uzuntop']), ctx, 'UZAKTAN!', '#ffd23f'); }
          }
          if (e.k === 'perfect') {
            if (fx.perfBoost > 0) mult *= 1 + fx.perfBoost;
            if (rt.lastFull > 10 && fx.perfWin > 0) trig(whoHas(['bitirici', 'olumcul', 'sogukkanli']), ctx, 'MÜKEMMEL!', '#ffd23f');
          }
          if (rt.comboT > 0) { mult *= 1 + rt.comboF; rt.comboT = 0; trig(rt.comboF >= .15 && card.isinlan && card.isinlan.leg ? null : 'kombo', ctx); }
          if (fx.curve && e.k !== 'kick' && ch >= 0.75) rt.trig.falso = (rt.trig.falso || 0) + 1;
        }
        mult = Math.min(mult, e.k === 'rocket' ? 1.12 : 1.18);
        if (mult > 1.0001) { b.vx *= mult; b.vy *= mult; }
        return;
      }
      if (e.k === 'pass' && fx.tiki && e.team === side && sim.chain && sim.combo && sim.chain[side] === 1 && !sim.combo[side]) {
        const pv = e.pi === ctx.meIdx || sim.tick - rt.myKick < 300;
        if (pv) { sim.combo[side] = 1; sim.emit('tiki', { team: side, pi: e.pi, x: e.x, y: e.y }); trig(whoHas(['tikitaka', 'libero']), ctx); }
        return;
      }
      if (e.k === 'tackle' && e.pi === ctx.meIdx) {
        if (fx.tCd > 0) me.tackleCd = Math.max(0, (me.tackleCd || 0) - fx.tCd);
        if (fx.tBurst > 0) { me.turbo = Math.max(me.turbo || 0, fx.tBurst); trig('kaplan', ctx, 'KAPLAN!', '#ff9f1c'); }
        if (fx.tHit > 0) {
          let o = null, bd = 1e9; for (const q of sim.players) if (q.team !== me.team) { const d = Math.hypot(q.x - e.x, q.y - e.y); if (d < bd) { bd = d; o = q; } }
          if (o && bd < 60) {
            const dx = o.x - me.x, dy = o.y - me.y, d = Math.hypot(dx, dy) || 1;
            o.vx += dx / d * fx.tHit; o.vy += dy / d * fx.tHit;
            if (rnd() < fx.tHitP && typeof sim.registerHit === 'function') { sim.registerHit(o, 1); trig('kemik', ctx, 'KEMİK KIRAN!', '#ff6b6b'); }
          }
        }
        if (fx.tCd > 0) rt.trig.pres = (rt.trig.pres || 0) + 1;
        return;
      }
      if (e.k === 'dizzy' && e.pi === ctx.meIdx && fx.dizzy > 0) { me.stun = Math.round(me.stun * (1 - fx.dizzy)); trig(whoHas(['celikkafa', 'demir']), ctx); return; }
      if (e.k === 'hit' && e.pi === ctx.meIdx && fx.shrug > 0 && me.hits > 0 && rnd() < fx.shrug) { me.hits--; trig(whoHas(['tank', 'dans', 'demir']), ctx, 'SAVUŞTURDU', '#ffffff'); return; }
      if (e.k === 'ab' && e.pi === ctx.meIdx && me.deck.includes(e.a)) {
        rt.uses[e.a] = (rt.uses[e.a] || 0) + 1;
        if (fx.abStam > 0) { me.stamina = Math.min(1, me.stamina + fx.abStam); if (me.stamina >= C.STAMINA_MIN) me.exhausted = false; rt.trig.enerji = (rt.trig.enerji || 0) + 1; }
        if (fx.combo > 0) { rt.comboT = 120; rt.comboF = fx.combo; }
        const cs = card[e.a];
        if (cs) boostAbility(sim, me, e, cs, ctx);
      }
    });
    // kart seviyesi (Sv3) ve efsane varyantın süre/etki takviyesi — sim zaten etkiyi uyguladı, biz uzatırız
    function boostAbility(sim, me, e, cs, ctx) {
      const m = cs.dur; const x = m - 1; const team = me.team;
      if (e.a === 'isinlan' && cs.leg) { rt.comboT = 90; rt.comboF = Math.max(rt.comboF || 0, .15); }
      if (e.a === 'sok' && cs.leg) { for (const o of sim.players) if (o.team !== team && Math.hypot(o.x - me.x, o.y - me.y) < 160) { o.stun = Math.max(o.stun || 0, 30); o.kickReady = false; } }
      if (e.a === 'atilma' && cs.leg) { me.vx *= 1.2; me.vy *= 1.2; me.dash = Math.max(me.dash || 0, 20); }
      if (e.a === 'buz' && cs.leg && e.hit) {
        let n = 0; for (const o of sim.players) if (o.team !== team && !(o.slow > 0) && Math.hypot(o.x - me.x, o.y - me.y) < C.BUZ_RANGE + o.r && n < 1) { o.slow = 90; o.kickReady = false; o.charge = 0; n++; }
      }
      if (e.a === 'kalkan' && cs.leg) for (const sh of (sim.shields || [])) if (sh.team === team) sh.r = 30;
      if (e.a === 'yag' && cs.leg) for (const o of (sim.oils || [])) if (o.team === team) o.r = 90;
      if (x <= 0.001) { if (cs.leg) legFx(ctx, me); return; }
      const ext = (v, base) => Math.round(v + base * x);
      switch (e.a) {
        case 'turbo': me.turbo = ext(me.turbo, 260); break;
        case 'hayalet': me.ghost = ext(me.ghost, 240); break;
        case 'dev': me.giant = ext(me.giant, 300); break;
        case 'miknatis': me.magnet = ext(me.magnet, 96); break;
        case 'eldiven': me.glove = ext(me.glove, C.GLOVE_TIME || 150); break;
        case 'cagir': if (sim.ball.callBy === me.i && sim.ball.callT > 0) sim.ball.callT = ext(sim.ball.callT, 90); break;
        case 'devtop': if (sim.bigT > 0) sim.bigT = ext(sim.bigT, 300); break;
        case 'kalkan': for (const sh of (sim.shields || [])) if (sh.team === team && sh.t > 0) sh.t = ext(sh.t, 210); break;
        case 'karadelik': for (const h of (sim.holes || [])) if (h.team === team && h.t > 0) h.t = ext(h.t, 180); break;
        case 'yag': for (const o of (sim.oils || [])) if (o.team === team && o.t > 0) o.t = ext(o.t, 420); break;
        case 'portal': for (const o of (sim.portals || [])) if (o.team === team && o.t > 0) o.t = ext(o.t, 300); break;
        case 'sahte': for (const d of (sim.decoys || [])) if (d.team === team && d.t > 0) d.t = ext(d.t, 240); break;
        case 'mayin': { const ms = (sim.mines || []).filter(q => q.team === team); if (ms.length) { const q = ms[ms.length - 1]; q.t = ext(q.t, 900); } break; }
        case 'zaman': for (const o of sim.players) if (o.team !== team && o.frz > 0) o.frz = ext(o.frz, 90); break;
        case 'buz': for (const o of sim.players) if (o.team !== team && o.slow > 0) o.slow = ext(o.slow, 150); break;
        case 'ters': for (const o of sim.players) if (o.team !== team && o.inv > 0) o.inv = ext(o.inv, 180); break;
        default: break;
      }
      if (cs.leg) legFx(ctx, me);
    }
    function legFx(ctx, me) { if (ctx.R && ctx.R.fx) try { ctx.R.fx.ring(me.x, me.y, me.r, me.r + 34, 20, '#ffd23f', 3); } catch (e) {} }

    TP.Career.addHook(spec, 'onEnd', function (ctx) {
      const t = {}; for (const k in rt.trig) if (k && k !== 'undefined' && k !== 'null') t[k] = rt.trig[k];
      ctx.data.cxtraits = { trig: t, uses: Object.assign({}, rt.uses), eq: ids.slice() };
    });
    spec.cxtraits = { eq: ids.slice(), fx };   // teşhis/test için
    return spec;
  }

  // ================================================================ SİMÜLE MAÇ ETKİSİ (istatistikler tutarlı güncellenir)
  function simEffect(report, info, st, s) {
    const fx = mergedFx(st.eq);
    if (!report.simulated || (!fx.sim.r && !fx.sim.g && !fx.sim.a)) return null;
    const side = report.side, fxo = report.fx || {};
    const inPlay = Math.max(0, report.score[side] - (report.startScore ? report.startScore[side] : 0));
    let free = Math.max(0, inPlay - report.goals - report.assists);
    let dg = 0, da = 0;
    const frac = report.role === 'sub' ? 0.5 : 1;
    while (free-- > 0) { const x = rnd(); if (x < fx.sim.g * frac) dg++; else if (x < (fx.sim.g + fx.sim.a) * frac) da++; }
    const gW = s.p.pos === 'FW' ? 0.85 : s.p.pos === 'MF' ? 1.0 : 1.2;
    const dr = Math.round((fx.sim.r * frac + dg * gW * 0.8 + da * 0.55) * 10) / 10;
    if (!dg && !da && dr <= 0) return null;
    const r0 = report.rating;
    report.rating = clamp(Math.round((report.rating + dr) * 10) / 10, 3, 10);
    const realDr = report.rating - r0;
    report.goals += dg; report.assists += da;
    if (report.me) { report.me.goals = (report.me.goals | 0) + dg; report.me.assists = (report.me.assists | 0) + da; }
    const nat = !!fxo.nat;
    const ck = fxo.comp === 'league' ? 'league' : fxo.comp === 'cup' ? 'cup' : fxo.comp === 'euro' ? 'euro' : 'nat';
    const ss = s.ss;
    if (ss && ss[ck]) { ss[ck].goals += dg; ss[ck].assists += da; }
    if (!nat) {
      ss.goals += dg; ss.assists += da; ss.rsum += realDr;
      s.cs.goals += dg; s.cs.assists += da; s.cs.rsum += realDr;
      if (s.seg) { s.seg.goals += dg; s.seg.assists += da; s.seg.rsum += realDr; }
    } else s.nat.goals += dg;
    if (s.p.form.length) s.p.form[s.p.form.length - 1] = report.rating;
    const pl = s.played[s.played.length - 1]; if (pl) { pl.rating = report.rating; pl.goals = report.goals; pl.assists = report.assists; }
    return { dr: Math.round(realDr * 10) / 10, dg, da };
  }

  // ================================================================ EKLENTİ
  CR.use({
    id: 'traits',
    init(s, st) {
      const first = !st.v;
      fresh(st);
      if (first) {
        st.lvSeen = s.p.level; st.pts = Math.floor(s.p.level / 3) + 1; st.slotsSeen = maxEq(s);
        if (s.phase !== 'trials') {
          const got = checkAch(st, s, true);
          if (s.phase !== 'retired') I().msg('club', 'Yeni: Oyuncu Özellikleri & Efsane Kartlar', `Kariyerine oyuncu özellikleri geldi! Seviyene göre ${st.pts} Özellik Puanı (ÖP) kazandın${got.length ? `; geçmiş başarıların (${got.map(a => a.n).join(', ')}) da sayıldı` : ''}. Özellikler sekmesinden mevkine özel ağaçtan özellik aç ve tak. Kartların artık seviye atlıyor; başarımlar efsane kartlar açıyor.`, { icon: '🧬' });
        }
      }
      cleanEq(st, s);
    },
    newCareer(s, st) {
      for (const k of Object.keys(st)) delete st[k];
      fresh(st); st.lvSeen = s.p.level; st.pts = 1; st.slotsSeen = maxEq(s);
      I().msg('club', 'Oyuncu Özellikleri', `Her futbolcunun bir imzası vardır. ${({ FW: 'Forvet', MF: 'Orta saha', DF: 'Defans' })[s.p.pos] || ''} ağacında 18 özellik seni bekliyor: Bronz, Gümüş ve Altın. Her 3 seviyede 1 Özellik Puanı (ÖP) kazanırsın; başarımlar ekstra ÖP ve efsane kartlar verir. İlk ÖP\'n hazır — Özellikler sekmesine bir göz at!`, { icon: '🧬' });
    },
    spec(spec, u, st) {
      fresh(st); const s = S(); if (!s || !spec || spec.spectate || !spec.player) return spec;
      cleanEq(st, s);
      try { return attachMatch(spec, st); } catch (e) { console.error('[cx_traits spec]', e); return spec; }
    },
    match(report, info, st) {
      fresh(st); const s = S(); if (!s || !report) return;
      const out = { trig: null, sim: null, mastery: [], unlocks: [], pts: 0, ready: [] };
      // simüle maç: özellik katkısı
      try { out.sim = simEffect(report, info, st, s); } catch (e) { console.error('[cx_traits simEffect]', e); }
      // oynanmış maç: tetiklenen özellikler
      const ex = report.ext && report.ext.cxtraits;
      if (ex && ex.trig) { out.trig = ex.trig; for (const k in ex.trig) st.trig[k] = (st.trig[k] || 0) + ex.trig[k]; }
      // kart ustalığı
      const deck = s.p.deck.slice(0, s.p.slots);
      for (const k of deck) {
        if (!TP.ABILITIES || !TP.ABILITIES[k]) continue;
        const c = cardSt(st, k);
        const uses = ex && ex.uses ? Math.min(4, ex.uses[k] | 0) : 0;
        const g = (report.simulated ? 2 : 3 + uses) * (report.role === 'sub' ? 0.5 : 1);
        const gi = Math.max(1, Math.round(g));
        c.m += gi; out.mastery.push({ k, g: gi });
        if (c.lv < 3 && c.m >= CARD_LV[c.lv + 1].need && c.rd !== c.lv) {
          c.rd = c.lv; out.ready.push(k);
          I().msg('club', 'Yetenek kartı ustalığı', `${TP.ABILITIES[k].icon} ${TP.ABILITIES[k].name} kartında yeterli ustalık birikti. Özellikler → Kart Koleksiyonu\'ndan Sv ${c.lv + 1}\'e yükselt: bekleme süresi %${Math.round(CARD_LV[c.lv + 1].cd * 100)} daha hızlı dolar${c.lv + 1 === 3 ? ', etki süresi +%15' : ''}.`, { icon: '🃏', digest: true });
        }
      }
      if (report.goals >= 3) st.flags.hat = 1;
      if (abroad(s)) st.flags.abroad = 1;
      out.pts = syncLevels(st, s);
      out.unlocks = checkAch(st, s).map(a => a.id);
      report.cxtr = out;
    },
    week(rep) {
      const st = ST(); if (!st) return; const s = S(); if (!s) return;
      if (abroad(s)) st.flags.abroad = 1;
      const p = syncLevels(st, s);
      const un = checkAch(st, s).map(a => a.id);
      if (rep && rep.match && rep.match.cxtr) { rep.match.cxtr.pts += p; rep.match.cxtr.unlocks.push(...un); }
    },
    seasonEnd(cer) {
      const st = ST(); if (!st || !cer) return; const s = S(); if (!s) return;
      syncLevels(st, s);
      checkAch(st, s);
      cer.cxtraits = ACH.filter(a => st.ach[a.id] && st.ach[a.id].s === s.season).map(a => a.id);
    },
    summary(sum) {
      const st = ST(); if (!st || !sum) return;
      sum.cxtraits = { ach: Object.keys(st.ach).length, achTotal: ACH.length, legends: Object.keys(st.legends).map(k => LEGENDS[k] && LEGENDS[k].n).filter(Boolean), traits: Object.keys(st.owned).length };
    },
  });

  // ================================================================ İŞLEMLER (UI + test API)
  function buy(id) {
    const st = ST(), s = S(); if (!st || !s) return { ok: false, msg: '' };
    const t = TRAITS[id], ni = nodeInfo(id); if (!t || !ni) return { ok: false, msg: 'Bu özellik senin ağacında yok.' };
    if (st.owned[id]) return { ok: false, msg: 'Zaten açık.' };
    const T = TIERS[ni.tier];
    if (ni.prev && !st.owned[ni.prev]) return { ok: false, msg: `Önce ${TRAITS[ni.prev].n} açılmalı.` };
    if (s.p.level < T.lvl) return { ok: false, msg: `${T.n} özellikler Sv ${T.lvl}'de açılır.` };
    if (st.pts < T.cost) return { ok: false, msg: `Özellik puanın yetmiyor (${T.cost} ÖP gerekli).` };
    st.pts -= T.cost; st.owned[id] = 1;
    if (st.eq.length < maxEq(s)) st.eq.push(id);
    CR.save();
    return { ok: true, msg: `${t.ic} ${t.n} açıldı!${st.eq.includes(id) ? ' Takıldı.' : ' Takmak için bir yuva boşalt.'}` };
  }
  function equip(id) {
    const st = ST(), s = S(); if (!st || !s) return { ok: false, msg: '' };
    if (!st.owned[id]) return { ok: false, msg: 'Önce özelliği aç.' };
    const i = st.eq.indexOf(id);
    if (i >= 0) { st.eq.splice(i, 1); CR.save(); return { ok: true, msg: `${TRAITS[id].n} çıkarıldı.` }; }
    if (st.eq.length >= maxEq(s)) return { ok: false, msg: `Bütün yuvaların dolu (${maxEq(s)}). Önce birini çıkar.` };
    st.eq.push(id); CR.save(); return { ok: true, msg: `${TRAITS[id].ic} ${TRAITS[id].n} takıldı.` };
  }
  function cardUp(k) {
    const st = ST(), s = S(); if (!st || !s || !TP.ABILITIES[k]) return { ok: false, msg: '' };
    if (!s.p.cards.includes(k)) return { ok: false, msg: 'Önce kartı açmalısın.' };
    const c = cardSt(st, k); if (c.lv >= 3) return { ok: false, msg: 'Kart en üst seviyede.' };
    const need = CARD_LV[c.lv + 1].need;
    const credits = Math.max(0, Math.ceil((need - c.m) / TOKEN_M));
    if (credits > s.p.tokens) return { ok: false, msg: 'Kart seviyesi için ilerleme yetersiz.' };
    s.p.tokens -= credits;
    c.m += credits * TOKEN_M;
    c.lv++; CR.save();
    return { ok: true, msg: `${TP.ABILITIES[k].icon} ${TP.ABILITIES[k].name} Sv ${c.lv}!` };
  }
  function toggleLegend(k) {
    const st = ST(); if (!st || !st.legends[k]) return { ok: false, msg: 'Efsane varyant kilitli.' };
    st.legOn[k] = st.legOn[k] === false; CR.save();
    return { ok: true, msg: st.legOn[k] ? `${LEGENDS[k].n} etkin.` : `${TP.ABILITIES[k].name} (standart) etkin.` };
  }
  function achProg(a) { const s = S(), st = ST(); try { const [c, t] = a.p(s, st); return [Math.min(c, t), t]; } catch (e) { return [0, 1]; } }
  function readyCards() { const s = S(), st = ST(); if (!s || !st) return []; return s.p.cards.filter(k => { const c = st.cards[k]; return c && c.lv < 3 && c.m >= CARD_LV[c.lv + 1].need; }); }
  function canBuy(id) {
    const st = ST(), s = S(); const ni = nodeInfo(id); if (!ni || st.owned[id]) return false;
    const T = TIERS[ni.tier]; return (!ni.prev || !!st.owned[ni.prev]) && s.p.level >= T.lvl && st.pts >= T.cost;
  }
  function nextUnlock() {
    return ST()?.pts > 0 ? TREES[pos()].flatMap(branch => branch.slice(1)).find(canBuy) : undefined;
  }
  TP.CareerTraits = { TRAITS, TREES, TIERS, LEGENDS, ACH, CARD_LV, SLOT_LV, slotsFor, state: ST, buy, equip, cardUp, toggleLegend, achProg, mergedFx, nodeInfo, canBuy, nextUnlock, readyCards,
    cardRate: (k) => { const st = ST(); return st ? cardRate(st, k) : 0; } };

  // ================================================================ ARAYÜZ
  if (!TP.CareerUI || !TP.CareerUI.ext || typeof document === 'undefined') return;
  const UI = TP.CareerUI, X = UI.ext, h = UI.h;
  const esc = h.esc;
  const ui = { sub: 'tree', sel: null, card: null, cardFilter: 'all' };

  (function css() {
    if (document.getElementById('cxtraits-css')) return;
    const el = document.createElement('style'); el.id = 'cxtraits-css';
    el.textContent = `
#careerScreen .cxtraits-subs { display: flex; gap: 0; margin-bottom: 14px; border-bottom: 1px solid var(--ka-line); overflow-x: auto; scrollbar-width: none; }
#careerScreen .cxtraits-sub { background: none; border: 0; color: var(--ka-dim); font: inherit; font-size: 13px; font-weight: 900; letter-spacing: 1.6px; text-transform: uppercase; padding: 10px 16px; cursor: pointer; position: relative; white-space: nowrap; flex: none; border-bottom: 2px solid transparent; margin-bottom: -1px; }
#careerScreen .cxtraits-sub + .cxtraits-sub::before { content: ''; position: absolute; left: 0; top: 30%; height: 40%; border-left: 1px solid var(--ka-line); }
#careerScreen .cxtraits-sub.on { color: var(--ka-ink); border-bottom-color: var(--ka-ink); }
#careerScreen .cxtraits-sub i { font-style: normal; color: var(--ka-acc-t); margin-left: 6px; }
#careerScreen .cxtraits-facts { display: flex; flex-wrap: wrap; margin: 0 0 12px -16px; }
#careerScreen .cxtraits-treewrap { overflow-x: auto; scrollbar-width: thin; }
#careerScreen .cxtraits-tree { display: grid; grid-template-columns: 62px repeat(6, minmax(0, 1fr)); gap: 0 8px; min-width: 560px; }
#careerScreen .cxtraits-bh { font-size: 11px; font-weight: 900; letter-spacing: 1.4px; text-transform: uppercase; color: var(--ka-dim); text-align: center; padding: 0 2px 8px; border-bottom: 1px solid var(--ka-line); margin-bottom: 8px; line-height: 1.25; display: flex; align-items: flex-end; justify-content: center; }
#careerScreen .cxtraits-tl { display: flex; flex-direction: column; justify-content: center; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding-right: 6px; border-right: 1px solid var(--ka-line); }
#careerScreen .cxtraits-tl small { display: block; color: var(--ka-dim2); font-weight: 700; letter-spacing: .5px; text-transform: none; font-size: 10px; line-height: 1.35; }
#careerScreen .cxtraits-cell { position: relative; padding: 0 0 16px; }
#careerScreen .cxtraits-cell.link::after { content: ''; position: absolute; left: 50%; bottom: 3px; height: 10px; border-left: 1px dashed var(--ka-line2); }
#careerScreen .cxtraits-cell.link.lit::after { border-left: 1px solid rgba(var(--ka-wrgb),0.6); }
#careerScreen .cxtraits-node { width: 100%; min-height: 86px; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 9px 4px 7px; border-radius: 10px; border: 1px solid var(--ka-line); background: var(--ka-sunk); color: var(--ka-ink); font: inherit; cursor: pointer; text-align: center; transition: transform .12s, border-color .12s, background .12s; }
#careerScreen .cxtraits-node:hover { transform: translateY(-2px); border-color: rgba(var(--ka-wrgb),0.4); }
#careerScreen .cxtraits-node .ic { font-size: 22px; line-height: 1.1; }
#careerScreen .cxtraits-node b { font-size: 14px; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
#careerScreen .cxtraits-node small { font-size: 12px; font-weight: 700; color: var(--ka-dim); }
#careerScreen .cxtraits-node.lock b { color: var(--ka-dim); }
#careerScreen .cxtraits-node.lock .ic { filter: grayscale(1); }
#careerScreen .cxtraits-node.avail small { color: var(--ka-acc-t); }
#careerScreen .cxtraits-node.own { background: rgba(var(--ka-wrgb),0.07); }
#careerScreen .cxtraits-node.own small { color: var(--ka-green-t); }
#careerScreen .cxtraits-node.eq small { color: var(--ka-green-t); }
#careerScreen .cxtraits-node.sel { background: var(--ka-surface); border-color: var(--ka-dim); }
#careerScreen .cxtraits-slots { display: flex; flex-direction: column; }
#careerScreen .cxtraits-slot { display: flex; align-items: center; gap: 10px; padding: 9px 4px; border-bottom: 1px solid var(--ka-line); min-height: 46px; }
#careerScreen .cxtraits-slot:last-child { border-bottom: 0; }
#careerScreen .cxtraits-slot .n { width: 22px; font-size: 11px; font-weight: 900; color: var(--ka-dim2); }
#careerScreen .cxtraits-slot .ic { font-size: 20px; width: 28px; text-align: center; }
#careerScreen .cxtraits-slot b { flex: 1; font-size: 14px; }
#careerScreen .cxtraits-slot.empty b, #careerScreen .cxtraits-slot.locked b { color: var(--ka-dim); font-weight: 600; font-size: 13px; }
#careerScreen .cxtraits-tierpill { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 10px; font-weight: 900; letter-spacing: 1.2px; text-transform: uppercase; border: 1px solid var(--cxt-c); color: var(--cxt-c); }
#careerScreen .cxtraits-det { display: flex; gap: 14px; align-items: flex-start; }
#careerScreen .cxtraits-det .big { font-size: 40px; line-height: 1; width: 64px; height: 64px; display: flex; align-items: center; justify-content: center; border-radius: 12px; border: 1px solid var(--ka-line2); background: var(--ka-sunk); flex: none; }
#careerScreen .cxtraits-det h3 { margin: 2px 0 6px; font-size: 22px; font-weight: 900; text-transform: uppercase; letter-spacing: .5px; }
#careerScreen .cxtraits-eff { font-size: 14px; line-height: 1.45; margin: 10px 0 0; }
#careerScreen .cxtraits-upgrade { column-gap: 14px; }
#careerScreen .cxtraits-upgrade small { color: var(--ka-dim); }
#careerScreen .cxtraits-lines { margin-top: 10px; }
#careerScreen .cxtraits-line { display: flex; justify-content: space-between; gap: 10px; padding: 7px 0; border-top: 1px solid var(--ka-line); font-size: 13px; }
#careerScreen .cxtraits-line span { color: var(--ka-dim); }
#careerScreen .cxtraits-line b.ok { color: var(--ka-green-t); } #careerScreen .cxtraits-line b.no { color: var(--ka-red); }
#careerScreen .cxtraits-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); gap: 8px; }
#careerScreen .cxtraits-card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 10px 6px 8px; border-radius: 10px; border: 1px solid var(--ka-line); background: var(--ka-sunk); color: var(--ka-ink); font: inherit; cursor: pointer; text-align: center; transition: transform .12s, border-color .12s; }
#careerScreen .cxtraits-card:hover { transform: translateY(-2px); border-color: rgba(var(--ka-wrgb),0.4); }
#careerScreen .cxtraits-card .ic { font-size: 24px; }
#careerScreen .cxtraits-card b { font-size: 14px; font-weight: 800; line-height: 1.15; }
#careerScreen .cxtraits-card small { font-size: 12px; color: var(--ka-dim); font-weight: 700; }
#careerScreen .cxtraits-card.lock { background: var(--ka-sunk); border-color: transparent; }
#careerScreen .cxtraits-card.lock .ic { filter: grayscale(1); opacity: .5; }
#careerScreen .cxtraits-card.lock b { color: var(--ka-dim); }
#careerScreen .cxtraits-card small svg { vertical-align: -1px; margin-right: 4px; }
#careerScreen .cxtraits-card.leg { border-color: rgba(var(--e-acc-rgb, 239,127,26),0.75); background: linear-gradient(180deg, rgba(var(--e-acc-rgb, 239,127,26),0.16), var(--ka-sunk) 70%); }
#careerScreen .cxtraits-card.leg b { color: var(--ka-acc-t); }
#careerScreen .cxtraits-card.sel { background: rgba(var(--ka-wrgb),0.14); border: 1px solid rgba(var(--ka-wrgb),0.5); }
#careerScreen .cxtraits-card.leg.sel { border-color: var(--ka-acc); }
#careerScreen .cxtraits-filters { margin-bottom: 12px; }
#careerScreen .cxtraits-pips { display: inline-flex; gap: 3px; margin: 2px 0; }
#careerScreen .cxtraits-pips i { width: 14px; height: 4px; border-radius: 2px; background: rgba(var(--ka-wrgb),0.16); }
#careerScreen .cxtraits-pips i.on { background: var(--ka-ink); }
#careerScreen .cxtraits-card.leg .cxtraits-pips i.on, #careerScreen .cxtraits-legbox .cxtraits-pips i.on { background: var(--ka-acc); }
#careerScreen .cxtraits-legbox { margin-top: 12px; padding: 12px; border-radius: 10px; border: 1px solid rgba(var(--e-acc-rgb, 239,127,26),0.55); background: rgba(var(--e-acc-rgb, 239,127,26),0.06); }
#careerScreen .cxtraits-legbox.off { border-color: var(--ka-line); background: var(--ka-sunk); }
#careerScreen .cxtraits-legbox h4 { margin: 0 0 4px; font-size: 15px; font-weight: 900; letter-spacing: .5px; text-transform: uppercase; color: var(--ka-acc-t); }
#careerScreen .cxtraits-legbox.off h4 { color: var(--ka-dim); }
#careerScreen .cxtraits-lvl { display: grid; grid-template-columns: 52px 1fr; gap: 0; margin-top: 10px; }
#careerScreen .cxtraits-lvl > * { padding: 7px 0; border-top: 1px solid var(--ka-line); font-size: 13px; }
#careerScreen .cxtraits-lvl b { font-weight: 900; } #careerScreen .cxtraits-lvl .cur { color: var(--ka-acc-t); }
#careerScreen .cxtraits-ach { display: grid; grid-template-columns: 40px minmax(0, 1fr) 150px 140px; gap: 12px; align-items: center; padding: 11px 6px; border-bottom: 1px solid var(--ka-line); }
#careerScreen .cxtraits-ach:last-child { border-bottom: 0; }
#careerScreen .cxtraits-ach .ic { font-size: 24px; text-align: center; }
#careerScreen .cxtraits-ach b { display: block; font-size: 15px; font-weight: 800; }
#careerScreen .cxtraits-ach small { color: var(--ka-dim); font-size: 13px; }
#careerScreen .cxtraits-ach .pr small { display: block; text-align: right; margin-top: 3px; font-weight: 700; }
#careerScreen .cxtraits-ach .rw { font-size: 12px; font-weight: 800; text-align: right; color: var(--ka-dim); line-height: 1.35; }
#careerScreen .cxtraits-ach .rw em { font-style: normal; color: var(--ka-acc-t); display: block; }
#careerScreen .cxtraits-ach.done .ic { filter: none; } #careerScreen .cxtraits-ach:not(.done) .ic { filter: grayscale(1); opacity: .6; }
#careerScreen .cxtraits-ach.done b::after { content: ' ✓'; color: var(--ka-green-t); }
#careerScreen .cxtraits-ach.fresh { background: rgba(var(--ka-wrgb),0.08); border-radius: 10px; }
#careerScreen .cxtraits-chips { display: flex; flex-wrap: wrap; gap: 6px; }
#careerScreen .cxtraits-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 8px; border: 1px solid var(--ka-line2); background: rgba(var(--ka-wrgb),0.06); font-size: 12px; font-weight: 800; }
#careerScreen .cxtraits-chip.g { border-color: rgba(var(--e-acc-rgb, 239,127,26),0.6); color: var(--ka-acc-t); }
#careerScreen .cxtraits-chip i { font-style: normal; color: var(--ka-dim); font-weight: 700; }
#careerScreen .cxtraits-un { display: flex; align-items: center; gap: 12px; padding: 10px 4px; border-top: 1px solid var(--ka-line); }
#careerScreen .ka-lbl + .cxtraits-un { border-top: 0; }
#careerScreen .cxtraits-un .ic { font-size: 26px; }
#careerScreen .cxtraits-un b { display: block; font-size: 15px; } #careerScreen .cxtraits-un small { color: var(--ka-dim); }
#careerScreen .cxtraits-un .lg { color: var(--ka-acc-t); font-weight: 800; }
.career-hud .cxtraits-hud { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; padding: 6px 10px; }
.career-hud .cxtraits-hud small { font-size: 9px; font-weight: 900; letter-spacing: 1.6px; color: rgba(255,255,255,0.55); }
.career-hud .cxtraits-hud .row { display: flex; gap: 4px; font-size: 17px; align-items: center; }
.career-hud .cxtraits-hud .row .lg { border-bottom: 2px solid #ffd23f; }
.career-hud .cxtraits-hud .row .sep { width: 1px; height: 16px; background: rgba(255,255,255,0.3); margin: 0 3px; }
.career-hud .cxtraits-hud em { font-style: normal; font-size: 11px; font-weight: 900; letter-spacing: 1px; color: #ffd23f; }
@media (max-width: 1100px) { #careerScreen .cxtraits-tree { grid-template-columns: 48px repeat(6, minmax(0, 1fr)); gap: 0 5px; } #careerScreen .cxtraits-node b { font-size: 11px; } }
@media (max-width: 760px) { #careerScreen .cxtraits-ach { grid-template-columns: 34px 1fr; } #careerScreen .cxtraits-ach .pr, #careerScreen .cxtraits-ach .rw { grid-column: 2; text-align: left; } }
@media (min-width: 981px) {
  #careerScreen .cxtraits-sub { font-size: 16px; font-weight: 700; letter-spacing: 0; text-transform: none; }
  #careerScreen .cxtraits-panel .ka-h { font-size: 17px; color: var(--ka-ink); letter-spacing: 0; text-transform: none; }
  #careerScreen .cxtraits-panel .ka-grid { align-items: start; }
  #careerScreen .ka-grid.cxtraits-tree-layout { grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); }
  #careerScreen .cxtraits-facts { margin-left: 0; }
  #careerScreen .cxtraits-facts .ka-fact small { font-size: 14px; color: var(--ka-dim); letter-spacing: 0; text-transform: none; }
  #careerScreen .cxtraits-tree { grid-template-columns: 63px repeat(6, minmax(0, 1fr)); }
  #careerScreen .cxtraits-bh, #careerScreen .cxtraits-tl {
    font-size: 13px; letter-spacing: 0; text-transform: none; overflow-wrap: anywhere;
  }
  #careerScreen .cxtraits-cell { display: flex; }
  #careerScreen .cxtraits-node b { font-size: 15px; }
  #careerScreen .cxtraits-card b { font-size: 16px; }
  #careerScreen .cxtraits-node small, #careerScreen .cxtraits-tl small,
  #careerScreen .cxtraits-card small, #careerScreen .cxtraits-det small,
  #careerScreen .cxtraits-upgrade small, #careerScreen .cxtraits-tierpill,
  #careerScreen .cxtraits-line, #careerScreen .cxtraits-lvl > * {
    font-size: 14px; letter-spacing: 0; text-transform: none;
  }
  #careerScreen .cxtraits-det h3 { text-transform: none; letter-spacing: 0; }
  #careerScreen .cxtraits-eff, #careerScreen .cxtraits-panel [data-a="cxtrBuy"] { font-size: 16px; }
}
/* ağaç: dar alanda tam genişlik (sütunlar ~130px, kelimeler bölünmez); detay ve yuvalar altta yan yana */
#careerScreen .cxtraits-panel { container: cxtraits / inline-size; }
@container cxtraits (max-width: 1199px) {
  #careerScreen .ka-grid.cxtraits-tree-layout { grid-template-columns: minmax(0, 1fr); }
  #careerScreen .cxtraits-side { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 20px; align-items: start; }
}
@container cxtraits (max-width: 760px) { #careerScreen .cxtraits-side { grid-template-columns: minmax(0, 1fr); } }
#careerScreen .cxtraits-thead { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 6px 18px; margin-bottom: 14px; }
#careerScreen .cxtraits-thead .ka-h { margin: 0; }
#careerScreen .cxtraits-meta { display: flex; gap: 18px; font-size: 14px; color: var(--ka-dim); }
#careerScreen .cxtraits-meta b { color: var(--ka-ink); font-weight: 800; }
#careerScreen .cxtraits-bh, #careerScreen .cxtraits-tl, #careerScreen .cxtraits-node b { overflow-wrap: break-word; }
/* durumlar: açılabilir = vurgu çerçeveli beyaz, kilitli = sönük, açık = yeşil, seçili = koyu halka */
#careerScreen .cxtraits-node { min-height: 80px; }
#careerScreen .cxtraits-node.lock { background: var(--ka-sunk); border-color: transparent; }
#careerScreen .cxtraits-node.lock .ic { opacity: .45; }
#careerScreen .cxtraits-node.lock small { color: var(--ka-dim2); }
#careerScreen .cxtraits-node small svg { vertical-align: -1px; margin-right: 4px; }
#careerScreen .cxtraits-node.avail { background: var(--ka-surface); border: 1.5px solid var(--ka-acc); }
#careerScreen .cxtraits-node.avail small { color: var(--ka-acc-t); font-weight: 800; }
#careerScreen .cxtraits-node.own { background: var(--e-green-soft); border-color: transparent; }
#careerScreen .cxtraits-node.own small, #careerScreen .cxtraits-node.eq small { color: var(--e-green-ink); }
#careerScreen .cxtraits-node.sel { box-shadow: 0 0 0 2px var(--ka-surface), 0 0 0 4px var(--ka-ink); }
#careerScreen .cxtraits-node.lock.sel { background: var(--ka-sunk); }
#careerScreen .cxtraits-node.own.sel { background: var(--e-green-soft); }
/* kart önizleme penceresi (body'de, kariyer ekranının dışında) */
.cxtraits-demo-pop { position: fixed; left: 0; top: 0; z-index: 60; width: 360px; padding: 12px; border-radius: 14px; background: var(--e-card); border: 1px solid var(--e-line); box-shadow: 0 18px 40px rgba(13,28,56,.22); color: var(--e-ink); font-family: var(--e-font); pointer-events: none; opacity: 0; visibility: hidden; transform: translateY(4px); transition: opacity .12s, transform .12s, visibility 0s .12s; }
.cxtraits-demo-pop.on { opacity: 1; visibility: visible; transform: none; transition: opacity .12s, transform .12s; }
.cxtraits-demo-pop .cdp-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.cxtraits-demo-pop .cdp-head .ic { font-size: 20px; line-height: 1; }
.cxtraits-demo-pop .cdp-head b { font-size: 16px; font-weight: 800; }
.cxtraits-demo-pop .cdp-head small { margin-left: auto; font-size: 12px; font-weight: 600; color: var(--e-mute); }
.cxtraits-demo-pop .cdp-video { position: relative; aspect-ratio: 16 / 9; border-radius: 10px; overflow: hidden; background: #0D1C38; }
.cxtraits-demo-pop canvas { display: block; width: 100%; height: 100%; }
.cxtraits-demo-pop .cdp-live { position: absolute; left: 8px; top: 8px; padding: 2px 6px; border-radius: 6px; background: rgba(13,28,56,.6); color: #fff; font-size: 10px; font-weight: 800; letter-spacing: 1px; }
.cxtraits-demo-pop .cdp-desc { margin: 8px 0 0; font-size: 13px; line-height: 1.45; color: var(--e-mute); }
/* başarımlar: yeni kazanılan yeşil tonlu, kazanılmış olanın ödülü yeşil */
#careerScreen .cxtraits-ach.fresh { background: var(--e-green-soft); }
#careerScreen .cxtraits-ach.done .rw { color: var(--e-green-ink); }
`;
    document.head.appendChild(el);
  })();

  const tierVar = (t) => `--cxt-c:${TIERS[t].ink}`;
  const pct = (v) => `%${Math.round(v * 100)}`;
  const secs = (t) => (Math.round(t * 10) / 10).toString().replace('.', ',');
  function cdLine(k, st) { const base = TP.ABILITIES[k].cd; const r = cardRate(st, k) + mergedFx(st.eq).cdRate; return { base, eff: base / (1 + r), r }; }

  // ---------------------------------------------------------------- Ağaç
  function vTree() {
    const s = S(), st = ST(), P = pos(), tree = TREES[P];
    const n = maxEq(s), next = SLOT_LV.find(x => x > s.p.level);
    if (!ui.sel || !nodeInfo(ui.sel)) ui.sel = st.eq[0] || tree[0][1];
    const head = `<div class="cxtraits-tree">
      <div></div>${tree.map(b => `<div class="cxtraits-bh" title="${esc(b[0])}">${esc(b[0])}</div>`).join('')}
      ${TIERS.map((T, ti) => `<div class="cxtraits-tl" style="color:${T.ink}">${T.n}<small>${T.cost} ÖP</small><small>Sv ${T.lvl}+</small></div>` + tree.map(b => {
        const id = b[ti + 1], t = TRAITS[id], own = !!st.owned[id], eq = st.eq.includes(id);
        const prevOk = ti === 0 || !!st.owned[b[ti]];
        const lock = !own && (!prevOk || s.p.level < T.lvl);
        const cls = [own ? 'own' : '', eq ? 'eq' : '', lock ? 'lock' : '', !own && !lock ? 'avail' : '', ui.sel === id ? 'sel' : ''].join(' ');
        const why = !prevOk && s.p.level >= T.lvl ? `Önce ${TIERS[ti - 1].n}` : `Sv ${T.lvl}`;
        const lbl = eq ? 'Takılı' : own ? 'Açık' : lock ? `${h.ic('lock', 12, 2.4)}${why}` : `${T.cost} ÖP`;
        return `<div class="cxtraits-cell ${ti < 2 ? 'link' : ''} ${ti < 2 && own ? 'lit' : ''}"><button class="cxtraits-node ${cls}" style="${tierVar(ti)}" data-a="cxtrSel" data-id="${id}" aria-pressed="${ui.sel === id}"><span class="ic">${t.ic}</span><b>${esc(t.n)}</b><small>${lbl}</small></button></div>`;
      }).join('')).join('')}
    </div>`;
    const slots = Array.from({ length: n }, (_, i) => {
      const id = st.eq[i]; if (!id) return `<div class="cxtraits-slot empty"><span class="n">${i + 1}</span><span class="ic">＋</span><b>Boş yuva</b></div>`;
      const t = TRAITS[id], ni = nodeInfo(id);
      return `<div class="cxtraits-slot"><span class="n">${i + 1}</span><span class="ic">${t.ic}</span><b>${esc(t.n)}</b><span class="cxtraits-tierpill" style="${tierVar(ni.tier)}">${TIERS[ni.tier].n}</span><button class="btn ghost small" data-a="cxtrEq" data-id="${id}">Çıkar</button></div>`;
    }).join('');
    // seçili detay
    const id = ui.sel, t = TRAITS[id], ni = nodeInfo(id), T = TIERS[ni.tier];
    const own = !!st.owned[id], eq = st.eq.includes(id);
    const prevOk = !ni.prev || !!st.owned[ni.prev], lvOk = s.p.level >= T.lvl, ptOk = st.pts >= T.cost;
    const simTxt = [t.sim.r ? `maç notu +${t.sim.r.toFixed(2).replace('.', ',')}` : '', t.sim.g ? `golü sana yazma şansı ${pct(t.sim.g)}` : '', t.sim.a ? `asist şansı ${pct(t.sim.a)}` : ''].filter(Boolean).join(' · ');
    const used = st.trig[id] ? `<div class="cxtraits-line"><span>Kariyer boyunca tetiklendi</span><b>${st.trig[id]} kez</b></div>` : '';
    let btn = '';
    if (own) btn = `<button class="btn ${eq ? 'ghost' : 'primary'}" data-a="cxtrEq" data-id="${id}">${eq ? 'Yuvadan Çıkar' : (st.eq.length >= n ? 'Yuvalar dolu' : 'Tak')}</button>`;
    else btn = `<button class="btn primary" data-a="cxtrBuy" data-id="${id}" ${prevOk && lvOk && ptOk ? '' : 'disabled'}>Aç · ${T.cost} ÖP</button>`;
    const det = `<section class="ka-card cxtraits-detcard"><div class="ka-h">Seçili özellik</div>
      <div class="cxtraits-det" style="${tierVar(ni.tier)}"><div class="big">${t.ic}</div><div style="min-width:0"><span class="cxtraits-tierpill" style="${tierVar(ni.tier)}">${T.n} · ${esc(ni.bname)}</span><h3>${esc(t.n)}</h3></div></div>
      <p class="cxtraits-eff"><b>Maçta:</b> ${esc(t.d)}</p>
      <div class="cxtraits-lines">
        <div class="cxtraits-line"><span>Simüle maçlarda</span><b>${esc(simTxt || '—')}</b></div>
        ${own ? `<div class="cxtraits-line"><span>Durum</span><b class="ok">${eq ? 'Takılı' : 'Açık'}</b></div>` : `
        ${ni.prev ? `<div class="cxtraits-line"><span>Önce: ${esc(TRAITS[ni.prev].n)}</span><b class="${prevOk ? 'ok' : 'no'}">${prevOk ? '✓' : '✗'}</b></div>` : ''}
        <div class="cxtraits-line"><span>Seviye ${T.lvl}+</span><b class="${lvOk ? 'ok' : 'no'}">${lvOk ? '✓' : 'Sv ' + s.p.level}</b></div>
        <div class="cxtraits-line"><span>Maliyet</span><b class="${ptOk ? 'ok' : 'no'}">${T.cost} ÖP (sende ${st.pts})</b></div>`}
        ${used}
      </div>
      <div class="ka-row">${btn}</div></section>`;
    const posName = ({ FW: 'Forvet', MF: 'Orta saha', DF: 'Defans' })[P];
    return `<div class="ka-grid two cxtraits-tree-layout">
      <section class="ka-card"><div class="cxtraits-thead"><div class="ka-h">${posName} özellik ağacı</div>
        <div class="cxtraits-meta"><span><b>${st.pts} ÖP</b> harcanabilir</span><span>Sonraki yuva <b>${next ? 'Sv ' + next : 'Tamam'}</b></span></div></div>
        <div class="cxtraits-treewrap">${head}</div>
        <details class="ka-details"><summary>Özellik puanı nasıl kazanılır?</summary><div>Her 3 seviyede ve belirli başarımlarda ÖP kazanırsın.</div></details>
      </section>
      <div class="ka-col cxtraits-side">
        ${det}
        <section class="ka-card"><div class="ka-h">Takılı özellikler · ${st.eq.length}/${n}</div><div class="cxtraits-slots">${slots}</div></section>
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------- Kart koleksiyonu
  function vCards() {
    const s = S(), st = ST(), keys = TP.ABILITY_KEYS || [];
    const own = (k) => s.p.cards.includes(k);
    const ready = readyCards();
    const pips = (lv) => `<span class="cxtraits-pips">${[1, 2, 3].map(i => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('')}</span>`;
    const order = keys.slice().sort((a, b) => (own(b) - own(a)) || ((st.legends[b] ? 1 : 0) - (st.legends[a] ? 1 : 0)));
    const filters = [['open', 'Açık'], ['locked', 'Kilitli'], ['all', 'Tümü']];
    if (ui.cardFilter === 'locked' && ui.card && own(ui.card)) ui.cardFilter = 'open';
    const visible = order.filter(k => ui.cardFilter === 'all' || own(k) === (ui.cardFilter === 'open'));
    if (!visible.includes(ui.card)) ui.card = visible[0] || null;
    const grid = visible.map(k => {
      const A = TP.ABILITIES[k], o = own(k), c = st.cards[k] || { lv: 1, m: 0 }, leg = isLeg(st, k);
      const nm = leg ? LEGENDS[k].n : A.name;
      return `<button class="cxtraits-card ${o ? '' : 'lock'} ${leg ? 'leg' : ''} ${ui.card === k ? 'sel' : ''}" data-a="cxtrCard" data-k="${k}" aria-pressed="${ui.card === k}">
        <span class="ic">${TP.Icons.markup(k)}</span><b>${esc(nm)}</b>${o ? pips(c.lv) : ''}<small>${o ? `Sv ${c.lv}${s.p.deck.includes(k) ? ' · Destede' : ''}${ready.includes(k) ? ' · Hazır' : ''}` : (st.legends[k] ? '🌟 Efsane hazır' : h.ic('lock', 12, 2.4) + 'Kilitli')}</small></button>`;
    }).join('');
    const controls = `<section class="ka-card"><div class="ka-profile-head"><h3>Kart koleksiyonu</h3><span>${s.p.tokens} kart hakkı</span></div>
      <div class="seg cxtraits-filters">${filters.map(([id, label]) => `<button class="${ui.cardFilter === id ? 'on' : ''}" data-a="cxtrCardFilter" data-s="${id}" aria-pressed="${ui.cardFilter === id}">${label}</button>`).join('')}</div>
      <div class="cxtraits-cards">${grid}</div>${grid ? '' : h.empty('Bu grupta kart yok.')}</section>`;
    if (!ui.card) return controls;
    const k = ui.card, A = TP.ABILITIES[k], o = own(k), c = st.cards[k] || { lv: 1, m: 0 }, cl = cdLine(k, st);
    const inDeck = s.p.deck.includes(k);
    const canToggle = inDeck ? s.p.deck.length > 1 : s.p.deck.length < s.p.slots;
    const nextLevel = CARD_LV[c.lv + 1];
    const credits = nextLevel ? Math.max(0, Math.ceil((nextLevel.need - c.m) / TOKEN_M)) : 0;
    const nextCooldown = nextLevel ? cl.base / (1 + cl.r - CARD_LV[c.lv].cd + nextLevel.cd) : null;
    const upgrade = o && nextLevel ? `<div class="ka-row cxtraits-upgrade">
      <button class="btn primary" data-a="cxtrCardUp" data-k="${k}" ${credits <= s.p.tokens ? '' : 'disabled'}>Sv ${c.lv + 1}'e yükselt${credits ? ' · ' + credits + ' kart hakkı' : ''}</button>
      <small>Bekleme süresi ${secs(cl.eff)} sn → ${secs(nextCooldown)} sn</small>
    </div>` : '';
    const L = LEGENDS[k], la = legAch(k), legHave = !!st.legends[k];
    const lvRows = [1, 2, 3].map(l => `<b class="${l === c.lv && o ? 'cur' : ''}">Sv ${l}</b><span class="${l === c.lv && o ? 'cur' : ''}">${l === 1 ? 'Standart kart' : `Bekleme ${pct(CARD_LV[l].cd)} hızlı dolar${l === 3 ? ' · etki süresi +%15 (roket +%5 hız)' : ''}`}</span>`).join('');
    let legHtml = '';
    if (L) {
      const pr = la ? achProg(la) : [0, 1];
      legHtml = `<div class="cxtraits-legbox ${legHave ? '' : 'off'}"><h4>🌟 ${esc(L.n)}</h4><p class="ka-muted" style="margin:0 0 8px">${esc(L.d)}</p>
        ${legHave ? `<div class="ka-row" style="margin-top:6px"><button class="btn ${isLeg(st, k) ? 'ghost' : 'primary'} small" data-a="cxtrLeg" data-k="${k}">${isLeg(st, k) ? 'Standart karta dön' : 'Efsane varyantı kullan'}</button><span class="ka-pill ${isLeg(st, k) ? 'y' : ''}">${isLeg(st, k) ? 'Etkin' : 'Kapalı'}</span></div>`
        : `<div class="cxtraits-line"><span>Açılış: ${la ? esc(la.ic + ' ' + la.n) + ' — ' + esc(la.d) : '—'}</span><b>${pr[0]}/${pr[1]}</b></div>${h.bar(pr[0], pr[1], 'y')}`}</div>`;
    } else legHtml = `<div class="cxtraits-legbox off"><h4>Efsane varyant yok</h4><p class="ka-muted" style="margin:0">Bu kartın efsane bir sürümü henüz yok; seviye atlayarak güçlendir.</p></div>`;
    const det = `<section class="ka-card"><div class="ka-h">Kart detayı</div>
      <div class="cxtraits-det" style="--cxt-c:${isLeg(st, k) ? '#ffd23f' : 'var(--ka-line2)'}"><div class="big">${TP.Icons.markup(k)}</div><div style="min-width:0">
        ${o ? pips(c.lv) : '<span class="ka-pill">Kilitli</span>'}<h3 style="${isLeg(st, k) ? 'color:var(--ka-acc)' : ''}">${esc(isLeg(st, k) ? L.n : A.name)}</h3>
        <small class="ka-muted">Bekleme ${secs(cl.base)} sn${o && cl.r > 0 ? ` → <b style="color:var(--ka-ink)">${secs(cl.eff)} sn</b>` : ''}</small></div></div>
      ${upgrade}
      <p class="cxtraits-eff">${esc(A.desc)}</p>
      <div class="ka-row">${o
        ? `<button class="btn ghost" data-a="card" data-k="${k}" ${canToggle ? '' : 'disabled'}>${inDeck ? 'Desteden çıkar' : 'Desteye ekle'}</button>
          <span class="ka-muted">${canToggle ? `${s.p.deck.length}/${s.p.slots} yuva dolu` : inDeck ? 'Destende en az bir kart kalmalı.' : 'Destede boş yuva yok.'}</span>`
        : `<button class="btn primary" data-a="unlock" data-k="${k}" ${s.p.tokens ? '' : 'disabled'}>Kartı aç · 1 hak</button>`}</div>
      ${o ? `<div class="ka-xp" style="margin-top:10px"><span>Kart Sv ${c.lv}</span>${h.bar(nextLevel ? c.m : 1, nextLevel ? nextLevel.need : 1, 'y')}<small>${nextLevel ? `${Math.floor(c.m)}/${nextLevel.need}` : 'En üst seviye'}</small></div>`
        : ''}
      <div class="cxtraits-lvl">${lvRows}</div>
      ${legHtml}
      </section>`;
    return `<div class="ka-grid two wide-l">${controls}<div class="ka-col">${det}</div></div>`;
  }

  // ---------------------------------------------------------------- Başarımlar
  function vAch() {
    const st = ST();
    const done = ACH.filter(a => st.ach[a.id]).length;
    const entries = ACH.map(a => ({ a, progress: achProg(a), done: st.ach[a.id] }));
    entries.sort((a, b) => Number(!!b.done) - Number(!!a.done)
      || b.progress[0] / b.progress[1] - a.progress[0] / a.progress[1]);
    const rows = entries.map(({ a, progress: [c, t], done: d }) => {
      const fresh = st.news.includes(a.id);
      const L = a.leg && LEGENDS[a.leg] ? `${TP.ABILITIES[a.leg].icon} ${LEGENDS[a.leg].n}` : '';
      return `<div class="cxtraits-ach ${d ? 'done' : ''} ${fresh && d ? 'fresh' : ''}"><span class="ic">${a.ic}</span><div><b>${esc(a.n)}</b><small>${esc(a.d)}</small></div>
        <div class="pr">${!d && t > 1 ? h.bar(c, t, 'y') : ''}<small>${d ? `${d.y - 1}-${String(d.y).slice(2)} sezonu` : t === 1 ? 'Bekliyor' : `${c}/${t}`}</small></div>
        <div class="rw">+${a.pts} ÖP${L ? `<em>${esc(L)}</em>` : ''}</div></div>`;
    }).join('');
    return `<section class="ka-card"><div class="ka-h">Başarımlar · ${done}/${ACH.length}</div>${rows}</section>`;
  }

  function vTab() {
    const s = S(), st = ST(); if (!s || !st) return h.empty('Kariyer yüklenemedi.');
    const done = ACH.filter(a => st.ach[a.id]).length, rc = readyCards().length;
    const subs = [['tree', 'Özellik Ağacı', st.pts ? st.pts + ' ÖP' : ''], ['cards', 'Kart Koleksiyonu', rc ? rc + ' hazır' : ''], ['ach', 'Başarımlar', done + '/' + ACH.length]];
    const nav = `<nav class="cxtraits-subs" aria-label="Özellikler bölümleri">${subs.map(([id, n, b]) => `<button class="cxtraits-sub ${ui.sub === id ? 'on' : ''}" ${ui.sub === id ? 'aria-current="page"' : ''} data-a="cxtrSub" data-s="${id}">${n}${b ? `<i>${b}</i>` : ''}</button>`).join('')}</nav>`;
    const body = ui.sub === 'cards' ? vCards() : ui.sub === 'ach' ? vAch() : vTree();
    if (ui.sub === 'ach') st.news = [];
    return `<div class="cxtraits-panel">${nav}${body}</div>`;
  }
  X.tab('cxtraits', 'Özellikler', vTab, { before: 'inbox' });

  const act = (fn) => (b) => { const r = fn(b); if (r && r.msg) UI.toast(r.msg); try { const A = TP.Audio; if (A) r && r.ok ? A.uiOk() : A.ui(); } catch (e) {} UI.render(); };
  const select = (key, fn) => (b) => {
    act(fn)(b);
    document.querySelector(`#careerScreen [data-a="${b.dataset.a}"][data-${key}="${b.dataset[key]}"]`)?.focus({ preventScroll: true });
  };
  X.action('cxtrSub', select('s', b => { ui.sub = b.dataset.s; }));
  X.action('cxtrSel', (b) => {
    select('id', x => { ui.sel = x.dataset.id; })(b);
    const L = document.querySelector('#careerScreen .cxtraits-tree-layout'), d = L && L.querySelector('.cxtraits-detcard');
    if (d && getComputedStyle(L).gridTemplateColumns.trim().split(/\s+/).length === 1 && d.getBoundingClientRect().top > innerHeight - 140) d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  X.action('cxtrBuy', act((b) => { ui.sel = b.dataset.id; return buy(b.dataset.id); }));
  X.action('cxtrEq', act((b) => equip(b.dataset.id)));
  X.action('cxtrCardFilter', select('s', b => { ui.cardFilter = b.dataset.s; ui.card = null; }));
  X.action('cxtrCard', select('k', b => { ui.card = b.dataset.k; }));
  X.action('cxtrCardUp', act((b) => cardUp(b.dataset.k)));
  X.action('cxtrLeg', act((b) => toggleLegend(b.dataset.k)));
  X.action('cxtrGo', (b) => {
    const { s, id, k } = b.dataset;
    ui.sub = s || 'tree';
    if (id) ui.sel = id;
    if (k) {
      ui.cardFilter = 'all';
      ui.card = k;
    }
    UI.go('hub', { tab: 'cxtraits' });
    if (id || k) document.querySelector(`#careerScreen [data-a="${id ? 'cxtrBuy' : 'cxtrCardUp'}"]:enabled`)?.focus();
    try { TP.Audio?.ui(); } catch (e) {}
  });

  // ---------------------------------------------------------------- kart önizlemesi
  // Fare bir kartın üzerine gelince yanında açılan pencerede hızlı maçtaki yetenek demosu (TP.AbilityDemo) oynar.
  // Pencere kariyer ekranının dışında (body) durur: tıklamayla yeniden çizim olunca kapanıp açılmasın diye.
  const demoPop = { el: null, k: null, hide: 0 };
  function popEl() {
    if (demoPop.el) return demoPop.el;
    const el = document.createElement('div');
    el.className = 'cxtraits-demo-pop'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="cdp-head"></div><div class="cdp-video"><canvas width="640" height="360"></canvas><span class="cdp-live">● ÖRNEK</span></div><p class="cdp-desc"></p>';
    document.body.appendChild(el);
    return (demoPop.el = el);
  }
  function popHide() {
    clearTimeout(demoPop.hide); demoPop.k = null;
    demoPop.el?.classList.remove('on');
  }
  // kart hâlâ ekranda mı (sekme değişti, kariyerden çıkıldı...): değilse pencere kapanır, demo döngüsü durur
  const popAlive = (k) => {
    const ok = demoPop.k === k && !!document.querySelector(`#careerScreen:not(.hidden) .cxtraits-card[data-k="${k}"]`);
    if (!ok && demoPop.k === k) popHide();
    return ok;
  };
  function popShow(card) {
    clearTimeout(demoPop.hide);
    const k = card.dataset.k, A = TP.ABILITIES?.[k];
    if (!A || !TP.AbilityDemo) return;
    const el = popEl(), z = card.currentCSSZoom || 1;
    if (demoPop.k !== k) {
      demoPop.k = k;
      el.querySelector('.cdp-head').innerHTML = `<span class="ic">${TP.Icons.markup(k)}</span><b>${esc(A.name)}</b><small>Bekleme ${secs(A.cd)} sn</small>`;
      el.querySelector('.cdp-desc').textContent = A.desc;
      TP.Icons.paint(el);
      el.style.zoom = z;
      TP.AbilityDemo.play(el.querySelector('canvas'), k, { me: h.meChar(), show: () => popAlive(k) });
    }
    // kartın sağına; sığmazsa soluna. Dikeyde kartla ortalı, ekrandan taşmaz. (zoom'lu öğede left/top zoom ile çarpılır)
    const r = card.getBoundingClientRect(), W = el.offsetWidth * z, H = el.offsetHeight * z, gap = 12;
    let x = r.right + gap; if (x + W > innerWidth - gap) x = r.left - gap - W;
    const y = Math.max(gap, Math.min(innerHeight - H - gap, r.top + r.height / 2 - H / 2));
    el.style.left = Math.max(gap, x) / z + 'px'; el.style.top = y / z + 'px';
    el.classList.add('on');
  }
  const cardAt = (n) => n?.closest?.('#careerScreen .cxtraits-card[data-k]');
  document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const c = cardAt(e.target); if (c) popShow(c); } });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse' || !demoPop.k || !cardAt(e.target) || cardAt(e.relatedTarget)) return;
    clearTimeout(demoPop.hide); demoPop.hide = setTimeout(popHide, 120);
  });
  document.addEventListener('scroll', () => { if (demoPop.k) popHide(); }, true);

  // ---------------------------------------------------------------- yuvalar
  const chipsOf = (st) => st.eq.map(id => `<span class="cxtraits-chip" title="${esc(TRAITS[id].d)}">${TRAITS[id].ic} ${esc(TRAITS[id].n)}</span>`).join('');
  X.slot('home', () => {
    const s = S(), st = ST(); if (!s || !st) return '';
    const items = [];
    if (st.eq.length < maxEq(s) && Object.keys(st.owned).some(id => !st.eq.includes(id))) items.push(`<button class="ka-chip" data-a="cxtrGo" data-s="tree">＋ Boş özellik yuvan var</button>`);
    if (st.news.length) items.push(`<button class="ka-chip y" data-a="cxtrGo" data-s="ach">🌟 ${st.news.length} yeni başarım</button>`);
    if (!items.length) return '';
    return `<section class="ka-card" style="margin-top:14px"><div class="ka-h">ÖZELLİKLER & KARTLAR</div><div class="ka-chips">${items.join('')}</div></section>`;
  });
  X.slot('playerLoadout', () => {
    const s = S(), st = ST(); if (!s || !st) return '';
    return `<div><div class="ka-profile-head"><h3>Pasif özellikler <span>${st.eq.length}/${maxEq(s)}</span></h3>
      <button class="ka-link" data-a="cxtrGo" data-s="tree">Özellik ağacı →</button></div>
      <div class="cxtraits-chips">${chipsOf(st) || '<span class="ka-muted">Takılı özellik yok</span>'}</div></div>`;
  });
  X.slot('prematchDetails', (ctx) => {
    const s = S(), st = ST(); if (!s || !st || !ctx || !ctx.plays) return '';
    const legs = s.p.deck.slice(0, s.p.slots).filter(k => isLeg(st, k)).map(k => `<span class="cxtraits-chip g">${TP.ABILITIES[k].icon} ${esc(LEGENDS[k].n)}</span>`).join('');
    const lv = s.p.deck.slice(0, s.p.slots).filter(k => st.cards[k] && st.cards[k].lv > 1 && !isLeg(st, k)).map(k => `<span class="cxtraits-chip">${TP.ABILITIES[k].icon} Sv ${st.cards[k].lv}</span>`).join('');
    if (!st.eq.length && !legs && !lv) return '';
    return `<div class="cxtraits-chips" style="justify-content:center;margin:6px 0">${chipsOf(st)}${legs}${lv}</div>`;
  });
  X.slot('post', (ctx) => {
    const m = ctx && ctx.m, x = m && m.cxtr; if (!x) return '';
    const st = ST(); const parts = [];
    if (x.trig && Object.keys(x.trig).length) {
      const t = Object.keys(x.trig).filter(id => TRAITS[id] || id === 'legroket').map(id => id === 'legroket' ? `<span class="cxtraits-chip g">🚀 Altın Roket <i>×${x.trig[id]}</i></span>` : `<span class="cxtraits-chip">${TRAITS[id].ic} ${esc(TRAITS[id].n)} <i>×${x.trig[id]}</i></span>`).join('');
      if (t) parts.push(`<div class="ka-lbl">MAÇTA DEVREYE GİREN ÖZELLİKLER</div><div class="cxtraits-chips">${t}</div>`);
    } else if (!m.simulated && st && st.eq.length) parts.push(`<div class="ka-lbl">ÖZELLİKLER</div><p class="ka-muted" style="margin:0">Bu maçta özelliklerin pasif olarak çalıştı (hız, güç, nişan çarpanları).</p>`);
    if (x.sim) parts.push(`<div class="ka-lbl">ÖZELLİK KATKISI (SİMÜLASYON)</div><div class="cxtraits-chips"><span class="cxtraits-chip">Not +${String(x.sim.dr).replace('.', ',')}</span>${x.sim.dg ? `<span class="cxtraits-chip g">+${x.sim.dg} gol</span>` : ''}${x.sim.da ? `<span class="cxtraits-chip g">+${x.sim.da} asist</span>` : ''}</div>`);
    if (x.mastery && x.mastery.length) parts.push(`<div class="ka-lbl">KART USTALIĞI</div><div class="cxtraits-chips">${x.mastery.map(q => { const c = st && st.cards[q.k]; return `<span class="cxtraits-chip ${x.ready.includes(q.k) ? 'g' : ''}">${TP.ABILITIES[q.k].icon} +${q.g}${c ? ` <i>Sv ${c.lv}${c.lv < 3 ? ` · ${Math.floor(c.m)}/${CARD_LV[c.lv + 1].need}` : ''}</i>` : ''}${x.ready.includes(q.k) ? ' · SEVİYE HAZIR' : ''}</span>`; }).join('')}</div>`);
    if (x.pts) parts.push(`<div class="ka-alert g">🧬 +${x.pts} Özellik Puanı kazandın</div>`);
    const un = (x.unlocks || []).map(id => ACHMAP[id]).filter(Boolean);
    if (un.length) parts.push(`<div class="ka-lbl">YENİ BAŞARIM</div>` + un.map(a => `<div class="cxtraits-un"><span class="ic">${a.ic}</span><div><b>${esc(a.n)}</b><small>${esc(a.d)} · +${a.pts} ÖP</small>${a.leg && LEGENDS[a.leg] ? `<div class="lg">🌟 Efsane kart: ${TP.ABILITIES[a.leg].icon} ${esc(LEGENDS[a.leg].n)}</div>` : ''}</div></div>`).join(''));
    if (!parts.length) return '';
    return `<section class="ka-card" style="margin-bottom:14px"><div class="ka-h">ÖZELLİKLER & KARTLAR <button class="ka-link" data-a="cxtrGo" data-s="${un.length ? 'ach' : 'tree'}">Özellikler →</button></div>${parts.join('')}</section>`;
  });
  X.slot('ceremony', (ctx) => {
    const c = ctx && ctx.cer; const ids = (c && c.cxtraits) || []; if (!ids.length) return '';
    const un = ids.map(id => ACHMAP[id]).filter(Boolean);
    return `<section class="ka-card" style="margin-top:14px"><div class="ka-h">BU SEZONUN BAŞARIMLARI · ${un.length}</div>${un.map(a => `<div class="cxtraits-un"><span class="ic">${a.ic}</span><div><b>${esc(a.n)}</b><small>${esc(a.d)} · +${a.pts} ÖP</small>${a.leg && LEGENDS[a.leg] ? `<div class="lg">🌟 ${TP.ABILITIES[a.leg].icon} ${esc(LEGENDS[a.leg].n)}</div>` : ''}</div></div>`).join('')}</section>`;
  });
  X.slot('retired', () => {
    const st = ST(); if (!st) return '';
    const legs = Object.keys(st.legends).filter(k => LEGENDS[k]);
    return `<section class="ka-card" style="margin-top:14px"><div class="ka-h">BAŞARIMLAR & EFSANE KARTLAR</div><div class="ka-facts">${h.fact('Başarım', Object.keys(st.ach).length + '/' + ACH.length)}${h.fact('Efsane Kart', legs.length)}${h.fact('Açılan Özellik', Object.keys(st.owned).length)}</div>
      ${legs.length ? `<div class="cxtraits-chips" style="margin-top:10px">${legs.map(k => `<span class="cxtraits-chip g">${TP.ABILITIES[k].icon} ${esc(LEGENDS[k].n)}</span>`).join('')}</div>` : ''}</section>`;
  });
})();
