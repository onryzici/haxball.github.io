// TOPARLAK — KARİYER EKLENTİSİ: EZELİ RAKİP + DERBİLER (cx_rival)
//
// EZELİ RAKİP: kariyer başında seninle aynı yaşta, aynı seçmelerden çıkan kurgusal bir rakip doğar.
//   Kariyeri her hafta paralel simüle edilir (gelişim, maçlar, gol/asist/not, transfer, milli takım, kupa, ödül yarışı).
//   Kulübün rakibin kulübüyle oynayınca özel maç: rakip, rakip takımda güçlendirilmiş bir bot olarak sahada.
//   Gelen kutusu: rakip haberleri, basının karşılaştırmaları (seçimli), maç önü soruları. Hub'da "Rakip" sekmesi.
// DERBİLER: kulüp kimliğiyle tanımlı gerçekçi rekabetler (+ aynı şehir yedeği). Maç önü rozet/atmosfer, spiker,
//   büyük moral/popülerlik/güven salınımları, derbi gol sayacı, Kariyer sekmesinde derbi karnesi, derbi öncesi basın.
// Durum: S.ext.rival  (TP.Career.use eklentisi — DOM'suz çalışır; arayüz kısmı yalnızca TP.CareerUI varsa kurulur)
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};
  if (!TP.Career || !TP.Career.use) return;
  const CR = TP.Career, I = CR._int;
  const ID = 'rival';

  // ------------------------------------------------------------ küçük yardımcılar
  const rnd = () => Math.random();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (a) => a && a.length ? a[Math.floor(rnd() * a.length)] : undefined;
  const r1 = (v) => Math.round(v * 10) / 10;
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 0.8165;
  const fill = (s, v) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m);
  const D = () => (I.D && I.D()) || TP.CareerData || {};
  const S_ = () => I.S();
  const lgInfo = (lid) => (D().LEAGUES || []).find(l => l.id === lid) || { id: lid, tier: 5, fmt: 3, country: 'TR' };
  const clubR = (id) => I.club(id).rating;
  const clubLg = (id) => I.club(id).league;
  const tierOf = (id) => lgInfo(clubLg(id)).tier;
  const countryOf = (id) => lgInfo(clubLg(id)).country;
  const yearNow = () => I.START_YEAR + S_().season - 1;
  const absWeek = (S) => S.season * 100 + S.week;
  const myOvr = () => I.ovr();
  function entryAt(S, i) { const k = S.cal && S.cal[i == null ? S.week : i]; if (!k) return null; const m = /^([A-Za-z]+)(\d*)$/.exec(k); return { k: m[1], n: m[2] === '' ? -1 : +m[2] }; }
  function ageF(a) { return a < 19 ? 1.7 : a < 22 ? 1.5 : a < 25 ? 1.25 : a < 28 ? 1.0 : a < 30 ? 0.8 : a < 32 ? 0.55 : a < 34 ? 0.35 : 0.2; }
  const surname = (n) => { const p = String(n || '').split(' '); return p.length > 1 ? p.slice(1).join(' ') : p[0]; };
  const firstName = (n) => String(n || '').split(' ')[0];

  // ================================================================ DERBİLER
  // [a, b, ad, seviye(1-3)] — kimlikler js/career_data.js'teki kulüp id'leri
  const DERBY_LIST = [
    // Türkiye
    ['galata', 'kadikoy', 'Kıtalararası Derbi', 3], ['galata', 'dolmabahce', 'İstanbul Derbisi', 3], ['kadikoy', 'dolmabahce', 'İstanbul Derbisi', 3],
    ['firtina', 'kadikoy', 'Karadeniz–İstanbul Rekabeti', 2], ['firtina', 'galata', 'Karadeniz–İstanbul Rekabeti', 2], ['firtina', 'dolmabahce', 'Karadeniz–İstanbul Rekabeti', 1],
    ['firtina', 'canik', 'Karadeniz Derbisi', 2], ['firtina', 'cayspor', 'Doğu Karadeniz Derbisi', 2], ['cayspor', 'findik', 'Doğu Karadeniz Derbisi', 1],
    ['canik', 'dalga', 'Karadeniz Kıyı Derbisi', 1], ['baskent', 'porsuk', 'İç Anadolu Rekabeti', 2], ['uludag', 'porsuk', 'Bursa–Eskişehir Rekabeti', 2],
    ['uludag', 'adapazari', 'Marmara Derbisi', 1], ['palandoken', 'kars', 'Doğu Anadolu Derbisi', 2], ['palandoken', 'sur', 'Doğu Derbisi', 1],
    ['maden', 'amasra', 'Batı Karadeniz Derbisi', 2], ['kaymak', 'hali', 'Ege İçi Derbisi', 1], ['egegucu', 'guzelyali', 'Ege Derbisi', 1],
    ['kapadokya', 'bozkir', 'Orta Anadolu Derbisi', 1], ['leblebi', 'yaprak', 'Orta Karadeniz Derbisi', 1], ['mevlana', 'baskent', 'Bozkır Rekabeti', 1],
    // İstanbul mahalle derbileri (amatör)
    ['kuzguncuk', 'fikirtepe', 'Anadolu Yakası Derbisi', 2], ['moda', 'fikirtepe', 'Kadıköy Derbisi', 2], ['tarlabasi', 'cihangir', 'Beyoğlu Derbisi', 2],
    ['balat', 'okmeydani', 'Haliç Derbisi', 2], ['kuzguncuk', 'moda', 'Boğaz Derbisi', 1],
    // İngiltere
    ['mansky', 'trafford', 'Manchester Derbisi', 3], ['merseyred', 'trafford', 'Kuzeybatı Derbisi', 3], ['gunners', 'lilywhite', 'Kuzey Londra Derbisi', 3],
    ['stamford', 'gunners', 'Londra Derbisi', 2], ['stamford', 'lilywhite', 'Londra Derbisi', 2], ['merseyred', 'mansky', 'Kuzey Devleri Rekabeti', 2],
    ['magpies', 'villapark', 'Kuzey–Midlands Rekabeti', 1],
    // İspanya
    ['blanco', 'blaugrana', 'El Clásico', 3], ['blanco', 'manzanares', 'Madrid Derbisi', 3], ['leones', 'txuri', 'Bask Derbisi', 2],
    ['mestalla', 'submarino', 'Valensiya Topluluğu Derbisi', 2], ['blaugrana', 'manzanares', 'Zirve Rekabeti', 1], ['nervion', 'mestalla', 'Güney Rekabeti', 1],
    // İtalya
    ['nerazzurro', 'rossonero', 'Derby della Madonnina', 3], ['nerazzurro', 'bianconero', 'Derby d\'Italia', 3], ['lupa', 'aquila', 'Derby della Capitale', 3],
    ['partenope', 'bianconero', 'Kuzey–Güney Rekabeti', 2], ['viola', 'bianconero', 'Floransa–Torino Rekabeti', 2], ['rossonero', 'bianconero', 'Kuzey Devleri Rekabeti', 1],
    ['partenope', 'lupa', 'Derby del Sole', 2],
    // Almanya
    ['munchenrot', 'westfalen', 'Der Klassiker', 3], ['werkself', 'fohlen', 'Ren Derbisi', 2], ['munchenrot', 'neckar', 'Güney Derbisi', 1],
    ['adler', 'neckar', 'Güneybatı Derbisi', 1], ['westfalen', 'fohlen', 'Borussia Derbisi', 2], ['sachsen', 'munchenrot', 'Yeni Para–Eski Güç', 1],
    // Fransa
    ['lutece', 'phoceens', 'Le Classique', 3], ['dogues', 'sangetor', 'Kuzey Derbisi', 3], ['rocher', 'aiglons', 'Azur Kıyısı Derbisi', 2],
    ['gones', 'phoceens', 'Olympico', 2], ['rougenoir', 'dogues', 'Kuzeybatı Rekabeti', 1],
  ];
  const DERBY_MAP = {};
  for (const [a, b, name, lvl] of DERBY_LIST) { const k = [a, b].sort().join('|'); DERBY_MAP[k] = { key: k, name, lvl, a, b }; }
  function derbyOf(h, a) {
    if (!h || !a || h === a) return null;
    const k = [h, a].sort().join('|');
    if (DERBY_MAP[k]) return DERBY_MAP[k];
    const ch = I.club(h), ca = I.club(a);
    if (ch.nation || ca.nation || !ch.city || ch.city !== ca.city) return null;
    const amateur = lgInfo(ch.league).tier >= 5 && lgInfo(ca.league).tier >= 5;
    return { key: k, name: amateur ? 'Mahalle Derbisi' : ch.city + ' Derbisi', lvl: 1, a: h, b: a, city: true };
  }
  const DERBY_ATMO = {
    3: ['Şehir iki renge bölündü. Haftalardır konuşulan maç geldi; kazanan bir yıl boyunca konuşur, kaybeden bir yıl susar.',
      'Biletler dakikalar içinde tükendi, koreografiler gece boyu hazırlandı. Bu maç puan tablosunun çok ötesinde.',
      'Tarih, kin ve gurur aynı statta. Burada yazılan goller kuşaktan kuşağa anlatılır.',
      'Taraftarlar takvime tek bir tarih işaretledi: bu derbi. Hata kaldırmayan, nefesleri kesen bir 90 dakika.'],
    2: ['Kıran kırana bir rekabet: iki taraf da bu maçı sezonun en önemlisi sayıyor.',
      'Tribünlerde gergin bir bekleyiş var. Bu maçı kazanan, bölgede sözünü geçirir.',
      'Yıllardır süren bir çekişme. Bugün yeni bir sayfa yazılacak.'],
    1: ['Yakın komşular karşı karşıya: kahvehanelerde iddialar çoktan girildi.',
      'Küçük bir derbi ama kimse kaybetmek istemiyor. Mahalle gururu sahada.',
      'Şehrin sohbet konusu bu maç: kazanan haftayı keyifle geçirecek.'],
  };
  const SPK = {
    dStart: ['Derbi günü! {h} ile {a} arasında nefesler tutuldu, tribünler ayakta!', 'Burada puan değil, gurur kazanılır! {d} başlıyor!',
      'Şehrin yarısı sevinecek, yarısı susacak… {d} başladı!', '{d}! Tribünlerden yükselen ses sahayı titretiyor!'],
    dOurGoal: ['DERBİDE GOL! {t} tribünü yerinden oynuyor!', 'Derbide gol sesi! {t} cephesinde bayram var!', '{t} derbide öne çıkıyor, tribünler çılgına döndü!'],
    dTheirGoal: ['Rakip tribün patladı! {t} derbide sesini yükseltti…', 'Soğuk duş! {t} derbide golü buldu.', 'Derbide {t} sevinci… Bu gol çok konuşulur.'],
    dMyGoal: ['{n}! Derbinin kahramanı olmaya aday! Bu gol yıllarca anlatılır!', '{n} derbiye imzasını attı! Taraftar adını haykırıyor!', 'İşte derbi golcüsü: {n}!'],
    dLate: ['Son dakikalarda derbi golü! Stat yıkılıyor!', 'Derbiye son dakika damgası! Kimse yerinde oturamıyor!'],
    rStart: ['Ve işte beklenen düello: {r} karşı takımda! Kariyerleri aynı seçmelerde başlayan iki isim yine karşı karşıya.',
      '{r} sahada! Ezeli rakip bugün {t} formasıyla karşımızda.', 'Gözler {n} ile {r} arasında: iki rakip, tek top!'],
    rGoal: ['{r} affetmedi! Ezeli rakip golünü attı!', 'Ve {r}! Kendisini bekleyenlere cevabı golle verdi.', '{r} sahneye çıktı: gol!'],
    rMyGoalVs: ['{n} cevabını verdi! Düelloda söz yine onda!', '{n} golü attı, {r} izlemekle kaldı!', 'Rekabet kızışıyor: {n} skora katkı yaptı!'],
  };
  const SPK_PLAIN = ['Tribünler ayakta, derbide tempo hiç düşmüyor!', 'Her ikili mücadele alkışlanıyor; bu bir derbi!'];

  // ================================================================ RAKİP OLUŞTURMA
  function mkRival(S, mid) {
    const F = (D().FIRST_NAMES || {}).TR || ['Emre', 'Burak', 'Mert'];
    const L = (D().LAST_NAMES || {}).TR || ['Yılmaz', 'Kaya', 'Demir'];
    let name = '';
    for (let i = 0; i < 12; i++) { name = pick(F) + ' ' + pick(L); if (name !== S.p.name && surname(name) !== surname(S.p.name)) break; }
    const others = ['FW', 'MF', 'DF'].filter(x => x !== S.p.pos);
    const pos = rnd() < 0.55 ? S.p.pos : pick(others);
    const char = TP.randomChar ? TP.randomChar(name) : { name, c1: '#e63946', c2: '#ffffff', pattern: 'duz', number: 9, eyes: 'normal', hair: 'kisa', hairColor: '#1b1b1b', acc: 'yok', ability: 'roket' };
    char.name = name; char.number = ri(7, 11);
    const o = myOvr();
    const ovr = mid ? clamp(o + gauss() * 2.5, 40, 94) : clamp(o + rnd() * 4 - 2, 40, 60);
    let pot = ri(83, 92); if (mid) pot = Math.max(pot, Math.round(ovr) + 2);
    const r = { name, pos, char, age: S.p.age || 16, ovr, pot, peak: Math.round(ovr), club: null, fame: S.p.fame || 2, swing: gauss() * 0.8,
      caps: 0, natGoals: 0, natCalled: false, natDebut: false, inj: 0, retired: false, retiredAt: null, form: [],
      ss: blankSS(ovr), cs: { apps: 0, goals: 0, assists: 0, rsum: 0, motm: 0 }, hist: [], trophies: [], awards: [], miles: {}, clubs: [], since: S.season };
    r.club = pickClub(S, r, mid ? 'near' : 'amateur');
    r.clubs.push(r.club);
    return r;
  }
  function blankSS(o) { return { ovr0: o == null ? null : Math.round(o), apps: 0, goals: 0, assists: 0, rsum: 0, motm: 0, lgApps: 0, lgGoals: 0, lgRsum: 0, tourApps: 0, clubs: [] }; }
  function pickClub(S, r, mode) {
    const ids = Object.keys(S.clubs || {});
    let pool;
    if (mode === 'amateur') pool = ids.filter(id => lgInfo(S.clubs[id].l).tier >= 5 && id !== S.club && id !== S.prevClub);
    else {
      const o = r.ovr;
      pool = ids.filter(id => id !== S.club && id !== r.club && Math.abs(clubR(id) - (o + 1)) <= 5 && (countryOf(id) === 'TR' || o >= 74));
      if (!pool.length) pool = ids.filter(id => id !== S.club && id !== r.club).sort((a, b) => Math.abs(clubR(a) - o) - Math.abs(clubR(b) - o)).slice(0, 4);
    }
    return pick(pool) || ids.find(id => id !== S.club) || null;
  }
  function blankH2H() { return { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, myG: 0, rivG: 0, list: [] }; }
  function blankDerby() { return { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, goals: 0, assists: 0, by: {}, list: [], best: null }; }
  function seenNow(S) {
    const s = { season: S.season, cups: {}, eg: 0, ek: 0, tg: 0, tk: 0 };
    for (const cid in (S.cups || {})) s.cups[cid] = (S.cups[cid].rounds || []).length;
    if (S.euro) { s.eg = (S.euro.res || []).length; s.ek = (S.euro.ko || []).length; }
    if (S.tour) { s.tg = (S.tour.res || []).length; s.tk = (S.tour.ko || []).length; }
    return s;
  }
  function ensure(S, st) {
    if (!S || !S.p) return false;
    if (!st.h2h) st.h2h = blankH2H();
    if (!st.dby) st.dby = blankDerby();
    if (!st.tl) st.tl = [];
    if (!st.pressed) st.pressed = {};
    if (!st.seen) st.seen = seenNow(S);
    if (!st.r) {
      const mid = S.phase !== 'trials' && !!(S.club || S.season > 1 || S.hist.length);
      st.r = mkRival(S, mid);
      st.nextCmp = absWeek(S) + ri(6, 10);
      if (mid) tl(st, '⚔️', `${st.r.name} ile yollarınız kesişti: ${I.clubName(st.r.club)} formasıyla senin ezeli rakibin oldu.`, 'both');
    }
    st.v = 1;
    return true;
  }
  // takım arkadaşı olamazlar: biri diğerinin kulübüne geçerse rakip yer değiştirir
  function keepApart(S, st, silent) {
    const r = st.r; if (!r || r.retired || !S.club || r.club !== S.club) return;
    const old = r.club;
    const nc = pickClub(S, r, tierOf(old) >= 5 && r.age < 18.5 ? 'amateur' : 'near');
    if (!nc || nc === S.club) return;
    r.club = nc; if (!r.clubs.includes(nc)) r.clubs.push(nc);
    if (!silent) {
      I.msg('news', `${surname(r.name)} ${I.clubName(old)}'dan ayrıldı`, `Senin ${I.clubName(old)}'a imza atmanın ardından ${r.name} aynı soyunma odasını paylaşmak istemedi ve ${I.clubName(nc)} ile anlaştı.\n\n"Aynı formayı giyemeyiz. Onu rakip olarak görmek istiyorum." — ${firstName(r.name)}`, { icon: '⚔️' });
      tl(st, '🔁', `${firstName(r.name)} sen gelince ${I.clubName(old)}'dan ayrılıp ${I.clubName(nc)}'a geçti.`, 'r');
    }
  }
  function tl(st, ic, t, who) {
    const S = S_();
    st.tl.push({ s: S.season, y: I.START_YEAR + S.season - 1, w: S.week, ic, t, who: who || 'r' });
    if (st.tl.length > 90) st.tl.splice(0, st.tl.length - 90);
  }
  function rivalValue(r) {
    let v = 20000 * Math.pow(1.19, r.ovr - 45) * ageF(r.age) * (1 + r.fame / 200);
    if (r.age < 23) v *= 1 + Math.max(0, r.pot - r.ovr) / 40;
    return Math.round(v / 1000) * 1000;
  }
  function rivalChar(r) {
    const ch = Object.assign({}, r.char, { name: r.name });
    if (r.club && !r.retired) { const k = I.club(r.club); ch.c1 = k.c1; ch.c2 = k.c2; ch.pattern = k.pattern; }
    return ch;
  }
  // milli takım için kısa ad (oppNames ile uyumlu)
  const shortName = (n) => String(n).slice(0, 14);

  // ================================================================ RAKİBİN MAÇ PERFORMANSI
  function rivalPerf(r, gf, ga, fmt, outcome, opt) {
    opt = opt || {};
    if (r.inj > 0 || r.retired) return null;
    const cr = clubR(r.club);
    const diff = r.ovr - cr;
    let frac = 1;
    if (!opt.force) {
      if (diff < -9 && rnd() < 0.6) return null;
      if (diff < -4 && rnd() < 0.5) frac = 0.33;
      else if (rnd() < 0.05) return null;  // rotasyon
    }
    const P = (CR.POS[r.pos] || CR.POS.MF);
    const rel = clamp(1 + diff / 30, 0.5, 1.8), fmtF = Math.pow(3 / (fmt || 5), 0.55);
    const gS = clamp(P.gShare * fmtF * rel * 1.05, 0.03, 0.85), aS = clamp(P.aShare * fmtF * rel * 1.02, 0.03, 0.7);
    let goals = 0, assists = 0;
    for (let g = 0; g < gf; g++) { if (rnd() > frac) continue; const x = rnd(); if (x < gS) goals++; else if (x < gS + aS) assists++; }
    return { goals, assists, rating: perfRating(r, goals, assists, outcome, ga, diff, frac), frac };
  }
  function perfRating(r, goals, assists, outcome, ga, diff, frac) {
    const gW = r.pos === 'FW' ? 0.85 : r.pos === 'MF' ? 1.0 : 1.2;
    let x = 6.4 + goals * gW + assists * 0.7 + outcome * 0.45 + clamp(diff * 0.03, -0.3, 0.4) + gauss() * 0.45;
    if (r.pos === 'DF') x += ga === 0 ? 0.6 : -Math.min(1, ga * 0.18);
    if ((frac || 1) < 0.6) x = 6.0 + (x - 6.0) * 0.8;
    return clamp(r1(x), 4, 10);
  }
  function applyPerf(st, p, comp, info) {
    const r = st.r, ss = r.ss, cs = r.cs;
    ss.apps++; ss.goals += p.goals; ss.assists += p.assists; ss.rsum += p.rating;
    cs.apps++; cs.goals += p.goals; cs.assists += p.assists; cs.rsum += p.rating;
    const motm = p.rating >= 7.8 && rnd() < 0.55;
    if (motm) { ss.motm++; cs.motm++; }
    if (comp === 'league') { ss.lgApps++; ss.lgGoals += p.goals; ss.lgRsum += p.rating; }
    if (!ss.clubs.includes(r.club)) ss.clubs.push(r.club);
    r.form.push(p.rating); if (r.form.length > 5) r.form.shift();
    // gelişim tekmesi: iyi oynayan genç daha hızlı gelişir
    if (r.age < 30 && r.ovr < r.pot) r.ovr = Math.min(r.pot + 0.4, r.ovr + clamp((p.rating - 6.6) * 0.025, -0.01, 0.06));
    // haber: hat-trick / kilometre taşları
    const S = S_();
    if (p.goals >= 3 && rnd() < 0.7 && info) {
      I.msg('news', `${surname(r.name)} hat-trick yaptı`, fill(pick([
        'Ezeli rakibin {r}, {o} karşısında {g} gol attı. Gazeteler "{s} yeni bir yıldızın doğuşunu izliyor" diye yazıyor.',
        '{r} bu hafta durdurulamadı: {o} ağlarına {g} kez top gönderdi. Sosyal medyada adı senin adınla yan yana anılıyor.',
        '{c} formasıyla {r} sahneyi tek başına taşıdı: {g} gol! Senden de benzer bir cevap bekleniyor.']),
        { r: r.name, o: I.clubName(info.opp), g: p.goals, s: I.club(r.club).city || 'Şehir', c: I.clubName(r.club) }), { icon: '⚔️' });
      tl(st, '🎩', `${firstName(r.name)}, ${I.clubName(info.opp)} karşısında hat-trick yaptı.`, 'r');
    }
    for (const m of [50, 100, 150, 200, 250, 300, 400]) {
      if (cs.goals >= m && !r.miles['g' + m]) {
        r.miles['g' + m] = 1;
        const mine = S.cs.goals;
        I.msg('news', `${surname(r.name)} ${m}. golüne ulaştı`, `Ezeli rakibin ${r.name}, kariyerindeki ${m}. golünü attı. Senin hanende ${mine} gol var.${mine >= m ? ' Bu yarışta hâlâ öndesin.' : ' Takip mesafesi açılıyor; cevabını sahada vermelisin.'}`, { icon: '⚔️' });
        tl(st, '🎯', `${firstName(r.name)} kariyerinde ${m} gole ulaştı (sen: ${mine}).`, 'r');
      }
    }
    // sakatlık
    if (rnd() < 0.012 * (r.age > 30 ? 1.5 : 1)) {
      r.inj = ri(1, 6);
      if (rnd() < 0.55) I.msg('news', `${surname(r.name)} sakatlandı`, `${I.clubName(r.club)}'da ${r.name} sakatlık geçirdi; ${r.inj} hafta sahalardan uzak kalacak.`, { icon: '🩹' });
      if (r.inj >= 4) tl(st, '🩹', `${firstName(r.name)} ${r.inj} haftalık sakatlık yaşadı.`, 'r');
    }
  }

  // bu haftanın sonuç listelerinde rakip kulübün maçını bul
  function findResult(S, st, e) {
    const r = st.r; const id = r.club; if (!id) return null;
    const out = [];
    if (e.k === 'L') {
      const lid = clubLg(id), L = S.L && S.L[lid];
      const row = L && (L.res[S.week] || []).find(x => x[0] === id || x[1] === id);
      if (row) out.push({ h: row[0], a: row[1], gh: row[2], ga: row[3], comp: 'league', fmt: lgInfo(lid).fmt || 5, w: row[2] > row[3] ? 0 : row[3] > row[2] ? 1 : -1 });
    }
    if (e.k === 'C') {
      for (const cid in (S.cups || {})) {
        const cup = S.cups[cid], n = (cup.rounds || []).length, was = st.seen.cups[cid] || 0;
        if (n > was) { const rd = cup.rounds[n - 1]; const row = (rd.res || []).find(x => x[0] === id || x[1] === id); if (row) out.push({ h: row[0], a: row[1], gh: row[2], ga: row[3], comp: 'cup', fmt: 5, w: row[4] === row[0] ? 0 : 1, cid }); }
        st.seen.cups[cid] = n;
      }
    }
    if (e.k === 'E' && S.euro) {
      const o = S.euro;
      const g = (o.res || []).length, k = (o.ko || []).length;
      const blocks = [];
      if (g > st.seen.eg) blocks.push(o.res[g - 1]); if (k > st.seen.ek) blocks.push(o.ko[k - 1]);
      st.seen.eg = g; st.seen.ek = k;
      for (const b of blocks) { const row = (b.res || []).find(x => x[0] === id || x[1] === id); if (row) out.push({ h: row[0], a: row[1], gh: row[2], ga: row[3], comp: 'euro', fmt: 5, w: row[4] === row[0] ? 0 : row[4] === row[1] ? 1 : -1 }); }
    }
    return out;
  }
  function tourPlayedThisWeek(S, st) {
    if (!S.tour) return false;
    const o = S.tour, g = (o.res || []).length, k = (o.ko || []).length;
    const blocks = [];
    if (g > st.seen.tg) blocks.push(o.res[g - 1]); if (k > st.seen.tk) blocks.push(o.ko[k - 1]);
    st.seen.tg = g; st.seen.tk = k;
    for (const b of blocks) { const row = (b.res || []).find(x => x[0] === I.MY_NATION || x[1] === I.MY_NATION); if (row) return row; }
    return false;
  }

  // ================================================================ GELİŞİM / TRANSFER / MİLLİ
  function seasonRate(r) {
    const a = Math.floor(r.age), gap = r.pot - r.ovr;
    let v;
    if (a <= 19) v = 0.16 * gap + 1; else if (a <= 22) v = 0.17 * gap; else if (a <= 26) v = 0.2 * gap; else if (a <= 29) v = 0.15 * gap;
    else if (a <= 31) v = -0.6; else if (a <= 33) v = -1.6; else v = -2.6;
    return v + (a < 30 ? r.swing : 0);
  }
  function growWeek(r, nWeeks) {
    const rate = seasonRate(r) / (nWeeks || 31);
    const benchF = r.ss.apps < Math.max(2, S_().week * 0.25) && r.age < 23 ? 0.75 : 1;
    let d = rate * (r.inj > 0 ? 0.4 : 1) * (rate > 0 ? benchF : 1);
    r.ovr = clamp(r.ovr + d, 35, d > 0 ? Math.max(r.ovr, r.pot + 0.4) : 99);
    r.peak = Math.max(r.peak || 0, Math.round(r.ovr));
    const tier = tierOf(r.club), abroad = countryOf(r.club) !== 'TR';
    const target = ([0, 40, 24, 15, 9, 4][tier] || 2) + (abroad ? 12 : 0) + Math.max(0, r.ovr - 70) * 0.8 + (r.caps > 0 ? 8 : 0);
    r.fame = clamp(r.fame + (target - r.fame) * 0.03, 0, 100);
  }
  function maybeTransfer(S, st, kind) {
    const r = st.r; if (r.retired) return;
    const o = r.ovr, cr = clubR(r.club);
    let want = 0;
    if (o > cr + 2.5) want = kind === 'pre' ? 0.55 : 0.28;
    if (o > cr + 6) want += 0.3;
    if (o < cr - 9 && r.age >= 20) want = Math.max(want, 0.35);
    if (r.age >= 32 && countryOf(r.club) !== 'TR' && rnd() < 0.12) want = Math.max(want, 0.4);   // yuvaya dönüş
    if (tierOf(r.club) >= 5 && r.age >= 17.5 && o >= cr) want = Math.max(want, 0.8);
    if (rnd() >= want) return;
    const home = r.age >= 32 && countryOf(r.club) !== 'TR';
    const ids = Object.keys(S.clubs).filter(id => {
      if (id === r.club || id === S.club) return false;
      const rr = clubR(id), L = lgInfo(S.clubs[id].l);
      if (rr > o + 4.5 || rr < o - (home ? 10 : 3.5)) return false;
      if (L.country !== 'TR' && o < 73) return false;
      if (home && L.country !== 'TR') return false;
      if (L.tier >= 5 && r.age > 18) return false;
      return true;
    });
    if (!ids.length) return;
    let tot = 0; const ws = ids.map(id => { const w = Math.exp(-Math.abs(clubR(id) - (o + 1.5)) / 3) * (1 + (I.club(id).prestige || 1) * 0.15) * (countryOf(id) !== 'TR' && o >= 78 ? 1.6 : 1); tot += w; return w; });
    let x = rnd() * tot, to = ids[ids.length - 1];
    for (let i = 0; i < ids.length; i++) { x -= ws[i]; if (x <= 0) { to = ids[i]; break; } }
    moveRival(S, st, to, kind);
  }
  function moveRival(S, st, to, kind) {
    const r = st.r, from = r.club;
    const fee = tierOf(from) >= 5 ? 0 : Math.round(rivalValue(r) * (0.9 + rnd() * 0.45) / 1000) * 1000;
    const abroadFirst = countryOf(to) !== 'TR' && !r.clubs.some(c => countryOf(c) !== 'TR');
    r.club = to; if (!r.clubs.includes(to)) r.clubs.push(to);
    const toN = I.clubName(to), fromN = I.clubName(from), lgN = I.leagueName(clubLg(to));
    const sameLg = S.club && clubLg(S.club) === clubLg(to);
    const bigger = S.club && clubR(to) > clubR(S.club) + 3;
    const body = fill(pick([
      '{r}, {f}\'dan {t}\'a transfer oldu{fee}. {l} ekibi, genç oyuncu için uzun süredir uğraşıyordu.',
      'Ve resmi açıklama geldi: ezeli rakibin {r} artık {t} forması giyecek{fee}. {f} taraftarı vedayı buruk karşıladı.',
      '{t}, {r} transferini duyurdu{fee}. Yorumcular "kariyerinde yeni bir sayfa" diyor; gözler şimdi sende.']),
      { r: r.name, f: fromN, t: toN, l: lgN, fee: fee ? ` (bonservis ${CR.money(fee)})` : ' (bedelsiz)' })
      + (abroadFirst ? `\n\n${firstName(r.name)} ilk kez yurt dışına açılıyor: ${lgN}.` : '')
      + (sameLg ? `\n\nArtık aynı ligdesiniz: gol krallığı ve sezonun oyuncusu yarışı doğrudan aranızda.` : '')
      + (bigger ? `\n\nBasın, rakibinin senden daha büyük bir kulübe gittiğini manşetlere taşıdı.` : '');
    I.msg('news', `Rakibin ${toN}'a transfer oldu`, body, { icon: '⚔️' });
    tl(st, abroadFirst ? '✈️' : '🔁', `${firstName(r.name)} ${fromN} → ${toN}${fee ? ' · ' + CR.money(fee) : ''}`, 'r');
    if (bigger && rnd() < 0.55) pressAsk(S, st, 'transfer');
  }
  function natWeek(S, st, e) {
    const r = st.r; if (r.retired) return;
    natWeek0(S, st, e);
    // turnuva haftaları sezon sonu töreninden SONRA oynanır: şampiyonluğu burada işle
    if (e.k === 'T' && S.tour && S.tour.winner && r.tourKey !== S.season) {
      r.tourKey = S.season;
      if (S.tour.winner === I.MY_NATION && (r.tourApps || 0) > 0) {
        const nm = I.cupName(S.tour.id);
        r.trophies.push({ name: nm, year: I.seasonEndYear(), club: 'Türkiye' });
        I.msg('national', `${nm}: ${surname(r.name)} de şampiyon`, `${r.name}, Türkiye'nin ${nm} zaferinde ${r.tourApps} maça çıktı.${S.nat && S.nat.called ? ' Bu kupayı birlikte kaldırdınız; rekabetiniz bir gece için tatile çıktı.' : ' Sen kadroda yoktun; bu kupa onun hanesine yazıldı.'}`, { icon: '🏆' });
        tl(st, '🏆', `${firstName(r.name)}: ${nm} (milli takım)`, 'r');
      }
      r.tourApps = 0;
    }
  }
  function natWeek0(S, st, e) {
    const r = st.r;
    const callNow = (e.k === 'I') || (e.k === 'T' && e.n === 0);
    if (callNow) {
      const was = r.natCalled;
      let called = (r.ovr >= 74 && r.form.length && r.form.reduce((a, b) => a + b, 0) / r.form.length >= 6.5) || r.ovr >= 79;
      if (was && r.ovr >= 71) called = true;
      if (r.inj > 1) called = false;
      r.natCalled = called;
      if (called && !was) {
        const meToo = S.nat && S.nat.called;
        I.msg('national', `${surname(r.name)} milli takımda`, `${r.name}, A Milli Takım kadrosuna çağrıldı. ${meToo ? 'Bu kez aynı kadrodasınız; kampta ikiniz de aynı formaya talipsiniz.' : 'Sen henüz bu kapıyı açamadın; teknik heyet ikinizi de izliyor.'}`, { icon: '🇹🇷' });
        tl(st, '🇹🇷', `${firstName(r.name)} milli takıma çağrıldı${meToo ? ' — aynı kadrodasınız' : ''}.`, 'r');
      }
    }
    if (!r.natCalled || r.inj > 0) { if (e.k === 'T') tourPlayedThisWeek(S, st); return; }
    let plays = false;
    if (e.k === 'I') plays = rnd() < 0.85;
    if (e.k === 'T') { const row = tourPlayedThisWeek(S, st); plays = !!row && rnd() < 0.9; if (plays) { r.tourApps = (r.tourApps || 0) + 1; } }
    if (!plays) return;
    r.caps++;
    if (!r.natDebut) { r.natDebut = true; tl(st, '🇹🇷', `${firstName(r.name)} milli formayla ilk maçına çıktı.`, 'r'); }
    const pG = r.pos === 'FW' ? 0.34 : r.pos === 'MF' ? 0.17 : 0.06;
    if (rnd() < pG) r.natGoals++;
  }

  // ================================================================ BASIN & HABER
  function pressAsk(S, st, kind, extra) {
    const r = st.r; if (!r) return;
    const me = S.p.name, rv = r.name, rs = surname(rv);
    const o = myOvr(), ro = Math.round(r.ovr);
    let q, a;
    if (kind === 'meet') {
      q = fill(pick([
        'Bu hafta {c} ile karşılaşıyorsunuz ve karşında ezeli rakibin {r} olacak. Basın soruyor: "{rs} hakkında ne düşünüyorsun?"',
        'Maç öncesi basın toplantısında tek bir konu var: sen ve {r}. "Bu düelloyu kim kazanacak?"',
        '"Seçmelerden beri {r} ile kıyaslanıyorsun. Bu hafta sahada karşılaşınca ne olacak?"']), { c: I.clubName(extra.opp), r: rv, rs });
      a = [{ t: `"${rs} iyi bir oyuncu ama ben kendi işime bakarım."`, fx: { morale: 3, trust: 2 } },
        { t: '"Sahada kimin daha iyi olduğunu herkes görecek."', fx: { morale: 4, fame: 2 } },
        { t: `"${rs} mı? Benim seviyemde değil."`, fx: { fame: 5, morale: 2, trust: -3 } }];
    } else if (kind === 'derby') {
      const d = extra.d;
      q = fill(pick([
        '{d} öncesi şehirde nabız yükseldi. Basın soruyor: "Taraftara bir mesajın var mı?"',
        '"{d} için hazır mısın? Rakip tribünler senin adını şimdiden ıslıklamaya başladı."',
        '"Bu hafta {d} var. Derbiyi kazanmak senin için ne ifade ediyor?"',
        '"{o} cephesinden iddialı açıklamalar geldi. {d} öncesi cevabın ne?"']), { d: d.name, o: I.clubName(extra.opp) });
      a = [{ t: '"Saygı duyuyoruz ama bu maçı kazanmak için her şeyimizi vereceğiz."', fx: { morale: 3, trust: 3 } },
        { t: '"Bu derbi bizim. Taraftarımız bayram edecek."', fx: { fame: 3 + d.lvl, morale: 3 } },
        { t: '"Onlar konuşsun, biz sahada cevap veririz."', fx: { morale: 4 + d.lvl, trust: 1 } }];
      if (d.lvl >= 3) a.push({ t: '"Rakip tribün ne kadar bağırırsa o kadar iyi oynarım."', fx: { fame: 7, morale: 2, trust: -4 } });
    } else if (kind === 'transfer') {
      q = fill(pick(['"{r} {c} gibi büyük bir kulübe gitti. Sen geride mi kaldın?"', '"Rakibin {c}\'a imza attı. Bu seni kıskandırdı mı?"']), { r: rv, c: I.clubName(r.club) });
      a = [{ t: '"Herkesin yolu farklı. Benim zamanım da gelecek."', fx: { morale: 3, trust: 2 } },
        { t: '"Kulüp büyüklüğü değil, sahadaki performans konuşur."', fx: { fame: 3, morale: 2 } },
        { t: '"Onu yakında transfer listelerinde değil, yedek kulübesinde görürsünüz."', fx: { fame: 6, trust: -3, morale: -1 } }];
    } else if (kind === 'award') {
      q = fill('"{a} ödülünü {r} kazandı. Bu yarışı kaybetmek nasıl bir duygu?"', { a: extra.award, r: rv });
      a = [{ t: `"${rs}'yi tebrik ederim. Seneye ben alacağım."`, fx: { morale: 4, fame: 2 } },
        { t: '"Bireysel ödüller beni ilgilendirmiyor, takım önemli."', fx: { trust: 4, morale: 1 } },
        { t: '"Jüri yanlış karar verdi, herkes bunu biliyor."', fx: { fame: 5, morale: -2, trust: -2 } }];
    } else {
      // genel karşılaştırma
      const ahead = o >= ro + 2, behind = ro >= o + 2;
      const sg = S.ss.goals, rg = r.ss.goals;
      const pool = [];
      if (behind) pool.push('"{r} genel güçte senin önünde görünüyor. Onu yakalayabilecek misin?"', '"Uzmanlar {rs}\'nin senden bir adım önde olduğunu söylüyor. Katılıyor musun?"');
      if (ahead) pool.push('"Şu an {rs}\'nin önündesin. {r} seni yakalayabilir mi?"', '"Kariyer yarışında öndesin. {rs} için ne düşünüyorsun?"');
      if (rg > sg + 2) pool.push('"{r} bu sezon {rg} gol attı, sen {sg}. Gol yarışında geride misin?"');
      if (sg > rg + 2) pool.push('"Bu sezon {sg} golün var, {rs} ise {rg}\'de kaldı. Gol yarışını kazanıyor musun?"');
      pool.push('"Seçmelerden beri {r} ile kıyaslanıyorsun. Bu rekabet seni nasıl etkiliyor?"', '"Taraftarlar ikiye bölündü: sen mi daha iyisin, {r} mi?"',
        '"Bir gün {r} ile aynı takımda oynamak ister misin?"');
      q = fill(pick(pool), { r: rv, rs, rg, sg });
      a = [{ t: '"Rekabet ikimizi de daha iyi yapıyor. Ona saygım var."', fx: { morale: 3, trust: 2 } },
        { t: '"Kariyerimin sonunda kimin daha büyük olduğunu göreceğiz."', fx: { fame: 3, morale: 2 } },
        { t: `"${rs} benim gölgemde kalmaya mahkûm."`, fx: { fame: 6, morale: 1, trust: -3 } }];
    }
    const m = I.msg('press', kind === 'derby' ? 'Derbi öncesi basın' : kind === 'meet' ? 'Rakip düellosu öncesi' : 'Basın sizi karşılaştırıyor', q, { icon: kind === 'derby' ? '🔥' : '🎤', choices: a });
    if (kind !== 'derby') st.lastPress = { id: m.id, kind, at: absWeek(S) };
    return m;
  }
  // kışkırtıcı cevaba rakipten yanıt
  function rivalReply(S, st) {
    const lp = st.lastPress; if (!lp || lp.replied) return;
    const m = S.inbox.find(x => x.id === lp.id);
    if (!m) { st.lastPress = null; return; }
    if (m.done == null) { if (absWeek(S) - lp.at > 6) st.lastPress = null; return; }
    lp.replied = true;
    const r = st.r;
    if (m.done === m.choices.length - 1 && m.choices.length >= 3) {
      I.msg('news', `${surname(r.name)}'den sert yanıt`, fill(pick([
        '{r} açıklamalarına cevap verdi: "{p} çok konuşuyor. Ben sahada konuşmayı tercih ederim."',
        '{r}: "{p}\'nin sözlerini duydum. Karşılaştığımızda kimin gölgede kalacağını göreceğiz."',
        '{r} sosyal medyadan göndermede bulundu: tek bir saat emojisi. Takipçiler bunu "zaman gösterecek" diye yorumladı.']),
        { r: r.name, p: S.p.name }), { icon: '⚔️' });
      tl(st, '🗯️', `Basında atıştınız: ${firstName(r.name)} sert yanıt verdi.`, 'both');
      r.fame = clamp(r.fame + 2, 0, 100);
    } else if (m.done === 0 && rnd() < 0.4) {
      I.msg('news', `${surname(r.name)}'den centilmen mesaj`, `${r.name}: "${S.p.name} ile rekabetimiz beni her gün daha çok çalışmaya itiyor. Ona saygım büyük."`, { icon: '🤝' });
    }
  }
  // haber niteliğinde karşılaştırma (seçimsiz)
  function compareNews(S, st) {
    const r = st.r, o = myOvr(), ro = Math.round(r.ovr);
    const v = { r: r.name, p: S.p.name, o, ro, sg: S.ss.goals, rg: r.ss.goals, rc: I.clubName(r.club) };
    const pool = [];
    if (ro > o + 2) pool.push(['{r} vitrinde', 'Spor sayfaları bu hafta {r}\'yi konuşuyor: genel güç {ro}. {p} ({o}) için baskı artıyor.']);
    if (o > ro + 2) pool.push(['{p} yarışta önde', 'Köşe yazarları {p}\'nin ({o}) yaşıtı {r}\'nin ({ro}) önüne geçtiğini yazıyor. "İki yetenek arasındaki fark açılıyor."']);
    if (v.rg >= v.sg + 3) pool.push(['Gol yarışında {r} önde', 'Bu sezon {r} {rg} golle {p}\'nin ({sg}) önünde. Taraftarlar cevabı bekliyor.']);
    if (v.sg >= v.rg + 3) pool.push(['Gol yarışında fark açıldı', '{p} bu sezon {sg} gole ulaştı; {r} {rg} golde kaldı.']);
    pool.push(['İki yetenek, tek soru', 'Bir spor programında tartışma: "{p} mi, {r} mi?" Stüdyo ikiye bölündü. {r} şu an {rc} forması giyiyor.']);
    const [t, b] = pick(pool);
    I.msg('news', fill(t, v), fill(b, v), { icon: '📰' });
  }
  function previewNext(S, st) {
    const nxt = S.week + 1; if (!S.cal || nxt >= S.cal.length || !S.club) return;
    let fx = null; try { fx = I.myFixture(nxt); } catch (e) { fx = null; }
    if (!fx || fx.nat) return;
    const opp = fx.h === S.club ? fx.a : fx.h;
    const key = S.season + ':' + nxt;
    if (st.pressed[key]) return;
    const r = st.r;
    const d = derbyOf(fx.h, fx.a);
    if (r && !r.retired && opp === r.club) { st.pressed[key] = 1; pressAsk(S, st, 'meet', { opp }); return; }
    if (d && rnd() < [0, 0.1, 0.4, 0.7][d.lvl]) { st.pressed[key] = 1; pressAsk(S, st, 'derby', { d, opp }); }
  }

  // ================================================================ MAÇ İÇİ (spec kancaları)
  function decorate(spec, u, st) {
    const S = S_(); if (!S || !u || !u.fx || u.fx.nat || !st.r) return spec;
    keepApart(S, st, false);
    const r = st.r;
    const opp = u.meSide === 0 ? u.fx.a : u.fx.h;
    const d = derbyOf(u.fx.h, u.fx.a);
    const isRival = !r.retired && opp === r.club && !(r.inj > 0);
    if (!d && !isRival) return spec;
    const myName = S.p.name, rName = shortName(r.name);
    const homeN = spec.home && spec.home.name, awayN = spec.away && spec.away.name;
    const oppTeamName = u.meSide === 0 ? awayN : homeN, myTeamName = u.meSide === 0 ? homeN : awayN;
    if (isRival) {
      spec.oppNames = (spec.oppNames || []).slice();
      spec.oppNames[0] = rName;
      const strong = Math.max(clubR(r.club), Math.round(r.ovr)) + 3;
      CR.addHook(spec, 'botTweak', function (bots, sim, ctx) {
        const idx = sim.players.findIndex(p => p.team !== ctx.side);
        if (idx < 0) return;
        const b = bots[idx];
        if (b && b.cfg) {
          const t = clamp((strong - 40) / 55, 0, 1);
          b.cfg = { speed: Math.max(b.cfg.speed, 0.62 + 0.4 * t), react: Math.min(b.cfg.react, Math.max(1, Math.round(13 - 13 * t))), aim: Math.max(b.cfg.aim, 0.57 + 0.39 * t), ab: Math.max(b.cfg.ab, 0.01 + 0.12 * t * t) };
        }
        if (r.ovr > clubR(r.club) && sim.players[idx] && sim.players[idx].mod) Object.assign(sim.players[idx].mod, CR.modsFromRating(Math.round(r.ovr)));
        ctx.data.cxrival = ctx.data.cxrival || {};
        ctx.data.cxrival.ri = idx;
      });
    }
    CR.addHook(spec, 'onStart', function (ctx) {
      const X = ctx.data.cxrival = Object.assign(ctx.data.cxrival || {}, { rival: isRival, rg: 0, ra: 0, derby: d ? d.name : null, q: [], t0: 0, intro: false });
      try {
        if (ctx.hud && typeof document !== 'undefined') {
          let el = ctx.hud.querySelector('.cxrival-hud');
          if (!el) { el = document.createElement('div'); el.className = 'cxrival-hud'; ctx.hud.appendChild(el); }
          X.el = null; Object.defineProperty(X, 'el', { value: el, enumerable: false, writable: true });
          hudDraw(X, rName);
        }
      } catch (e) {}
    });
    CR.addHook(spec, 'onTick', function (ctx) {
      const X = ctx.data.cxrival; if (!X || !ctx.sim) return;
      X.t0++;
      if (!X.intro && X.t0 > 150) {
        X.intro = true;
        if (d) { ctx.centerText((d.lvl >= 3 ? '🔥 ' : '') + d.name.toUpperCase(), 1700, true); ctx.spiker(fill(pick(SPK.dStart), { h: homeN, a: awayN, d: d.name }), 3800, true); if (isRival) X.q.push({ at: X.t0 + 260, txt: fill(pick(SPK.rStart), { r: rName, n: myName, t: oppTeamName }) }); }
        else if (isRival) { ctx.centerText('⚔️ EZELİ RAKİP', 1600, true); ctx.spiker(fill(pick(SPK.rStart), { r: rName, n: myName, t: oppTeamName }), 4000, true); }
        if (isRival && X.ri != null && ctx.R && ctx.R.fx && ctx.sim.players[X.ri]) { const p = ctx.sim.players[X.ri]; try { ctx.R.fx.text(p.x, p.y - 34, 'EZELİ RAKİP', '#ff6b6b', 15); } catch (e) {} }
      }
      if (d && X.t0 % 2400 === 0 && ctx.sim.phase === 'play' && rnd() < 0.5) X.q.push({ at: X.t0 + 1, txt: pick(SPK_PLAIN), soft: true });
      if (X.q.length && X.q[0].at <= X.t0) { const it = X.q.shift(); if (ctx.sim.phase !== 'over') ctx.spiker(it.txt, 3200, !it.soft); }
    });
    CR.addHook(spec, 'onEvent', function (ctx, e) {
      const X = ctx.data.cxrival; if (!X || !e || e.k !== 'goal') return;
      const sim = ctx.sim; const late = sim && sim.timeLeft != null && sim.timeLeft < 60 * 20;
      const ourGoal = e.team === ctx.side;
      let line = null;
      if (isRival && X.ri != null && !e.own) {
        if (e.pi === X.ri) { X.rg++; line = fill(pick(SPK.rGoal), { r: rName }); }
        else if (!ourGoal && rnd() < 0.3) X.ra++;
        if (ourGoal && (e.pi === ctx.meIdx)) line = fill(pick(SPK.rMyGoalVs), { n: myName, r: rName });
      }
      if (d && !line) {
        if (late && rnd() < 0.8) line = pick(SPK.dLate);
        else if (ourGoal && e.pi === ctx.meIdx && !e.own) line = fill(pick(SPK.dMyGoal), { n: myName });
        else line = fill(pick(ourGoal ? SPK.dOurGoal : SPK.dTheirGoal), { t: ourGoal ? myTeamName : oppTeamName });
      }
      if (line) X.q.push({ at: X.t0 + 140, txt: line });
      if (X.el) hudDraw(X, rName);
    });
    return spec;
  }
  function hudDraw(X, rName) {
    if (!X.el) return;
    const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let h = '';
    if (X.derby) h += `<div class="cxrival-hud-d">DERBİ · ${esc(X.derby)}</div>`;
    if (X.rival) h += `<div class="cxrival-hud-r">⚔️ ${esc(rName)} <b>${X.rg} gol</b></div>`;
    X.el.innerHTML = h;
  }

  // ================================================================ MAÇ SONU (rapor)
  function onMatch(report, info, st) {
    const S = S_(); if (!S || !st.r || !report || !report.fx || report.fx.nat) return;
    const fx = report.fx, side = report.side;
    const opp = side === 0 ? fx.a : fx.h;
    const myG = report.score[side], opG = report.score[1 - side];
    const r = st.r;
    const out = report.outcome;
    const lbl = { 1: 'G', 0: 'B', '-1': 'M' };
    // ---- ezeli rakip düellosu
    if (!r.retired && opp === r.club && !(r.inj > 0)) {
      const ex = report.ext && report.ext.cxrival;
      let rg, ra;
      if (ex && ex.rival && !report.simulated) {
        rg = ex.rg | 0; ra = ex.ra | 0;
        if (report.startScore) { const pre = report.startScore[1 - side] || 0; const p0 = rivalPerf(r, pre, 0, fx.fmt, 0, { force: true }); if (p0) { rg += p0.goals; ra += p0.assists; } }
      } else { const p0 = rivalPerf(r, opG, myG, fx.fmt, -out, { force: true }); rg = p0 ? p0.goals : 0; ra = p0 ? p0.assists : 0; }
      const rating = perfRating(r, rg, ra, -out, myG, r.ovr - clubR(r.club), 1);
      st.fix = { key: absWeek(S), goals: rg, assists: ra, rating };
      const h = st.h2h;
      h.p++; if (out > 0) h.w++; else if (out < 0) h.l++; else h.d++;
      h.gf += myG; h.ga += opG; h.myG += report.goals; h.rivG += rg;
      const duel = report.goals > rg ? 1 : report.goals < rg ? -1 : (report.rating >= rating + 0.3 ? 1 : report.rating <= rating - 0.3 ? -1 : 0);
      h.list.unshift({ s: S.season, y: yearNow(), comp: fx.compName, h: fx.h, a: fx.a, gh: report.score[0], ga: report.score[1], res: lbl[out], myG: report.goals, rivG: rg, myR: report.rating, rivR: rating, duel });
      if (h.list.length > 40) h.list.length = 40;
      const mo = out > 0 ? 4 : out < 0 ? -4 : 0;
      S.p.morale = clamp(S.p.morale + mo + duel * 2, 0, 100);
      S.p.fame = clamp(S.p.fame + (duel > 0 ? 1.5 : 0) + (out > 0 ? 1 : 0), 0, 100);
      const head = duel > 0 ? `Düelloyu ${S.p.name} kazandı` : duel < 0 ? `Düelloda ${surname(r.name)} güldü` : 'Düello berabere';
      I.msg('news', head, fill(pick([
        '{h} {sc} {a}. Gözler iki eski seçme arkadaşındaydı: {p} not {mr}{mg}, {r} not {rr}{rgx}.',
        'Ezeli rakipler bir kez daha karşı karşıya geldi: {h} {sc} {a}. {p}: {mr}{mg} · {r}: {rr}{rgx}.']),
        { h: I.clubName(fx.h), a: I.clubName(fx.a), sc: `${report.score[0]}-${report.score[1]}`, p: S.p.name, r: r.name, mr: report.rating.toFixed(1), rr: rating.toFixed(1),
          mg: report.goals ? `, ${report.goals} gol` : '', rgx: rg ? `, ${rg} gol` : '' }) + `\n\nKafa kafaya: ${h.w}G ${h.d}B ${h.l}M`, { icon: '⚔️' });
      tl(st, '⚔️', `${I.clubName(fx.h)} ${report.score[0]}-${report.score[1]} ${I.clubName(fx.a)} · sen ${report.goals}G/${report.rating.toFixed(1)}, ${firstName(r.name)} ${rg}G/${rating.toFixed(1)}`, 'both');
      report.cxRival = { name: r.name, rg, ra, rating, duel, h2h: { p: h.p, w: h.w, d: h.d, l: h.l }, mo: mo + duel * 2 };
    }
    // ---- derbi
    const d = derbyOf(fx.h, fx.a);
    if (d) {
      const D2 = st.dby;
      D2.p++; if (out > 0) D2.w++; else if (out < 0) D2.l++; else D2.d++;
      D2.gf += myG; D2.ga += opG; D2.goals += report.goals; D2.assists += report.assists;
      const b = D2.by[d.key] = D2.by[d.key] || { name: d.name, lvl: d.lvl, p: 0, w: 0, d: 0, l: 0, goals: 0 };
      b.opp = opp;
      b.p++; if (out > 0) b.w++; else if (out < 0) b.l++; else b.d++; b.goals += report.goals;
      const lv = d.lvl;
      const tierF = [0, 1.2, 1.0, 0.8, 0.65, 0.5][tierOf(S.club)] || 0.5;
      let mo = 0, tr = 0, fa = 0;
      if (out > 0) { mo = 2 + 3 * lv; tr = 1.5 * lv; fa = (1 + lv * 1.2) * tierF + report.goals * lv * 0.8; }
      else if (out < 0) { mo = -(2 + 3 * lv); tr = -1.2 * lv; fa = -0.6 * lv; }
      else { mo = lv >= 2 ? 1 : 0; fa = report.goals ? 0.5 * lv : 0; }
      S.p.morale = clamp(S.p.morale + mo, 0, 100);
      S.p.trust = clamp(S.p.trust + tr, 0, 100);
      S.p.fame = clamp(S.p.fame + fa, 0, 100);
      const sc = `${report.score[0]}-${report.score[1]}`;
      const v = { d: d.name, h: I.clubName(fx.h), a: I.clubName(fx.a), sc, p: S.p.name, c: I.clubName(S.club), o: I.clubName(opp), g: report.goals };
      let title, body;
      if (out > 0) { title = report.goals ? `${d.name}: ${S.p.name} sahneye çıktı` : `${d.name} bizim!`;
        body = pick(['{d} {c}\'nin! {h} {sc} {a}. Şehrin bir yarısı sokaklarda, öbür yarısı sessiz.', '{c} {d}\'nde {o}\'yu devirdi: {sc}. Taraftarlar bu galibiyeti uzun süre unutmayacak.', 'Derbi zaferi! {h} {sc} {a}. Soyunma odasında marşlar susmuyor.']);
        if (report.goals) body += pick(['\n\n{p} derbide {g} golle yıldızlaştı; adı tribün bestelerine girdi.', '\n\nDerbinin adamı {p}: {g} gol. Taraftar "işte bizim çocuk" diyor.']); }
      else if (out < 0) { title = `${d.name}: acı yenilgi`; body = pick(['{d}\'nde kaybeden taraf olduk: {h} {sc} {a}. Taraftar tepkili, bu hafta sokaklar zor.', '{o} {d}\'nde güldü: {sc}. Soyunma odasında kimse konuşmadı.', 'Derbi kaybedilince her şey daha ağır: {h} {sc} {a}. Hoca "bunun hesabını vereceğiz" dedi.']); }
      else { title = `${d.name} berabere`; body = pick(['{d} {sc} sona erdi. İki taraf da sahadan yarım bir gülümsemeyle ayrıldı.', 'Nefes kesen {d}\'nde kazanan çıkmadı: {h} {sc} {a}.']); }
      const fxTxt = [mo ? `Moral ${mo > 0 ? '+' : ''}${Math.round(mo)}` : '', tr ? `Güven ${tr > 0 ? '+' : ''}${r1(tr)}` : '', fa ? `Popülerlik ${fa > 0 ? '+' : ''}${r1(fa)}` : ''].filter(Boolean).join(' · ');
      if (lv >= 2 || (out > 0 && report.goals) || rnd() < 0.3) I.msg('news', title, fill(body, v) + (fxTxt ? `\n\nDerbi etkisi: ${fxTxt}` : '') + `\nDerbi karnen: ${D2.w}G ${D2.d}B ${D2.l}M · ${D2.goals} gol`, { icon: '🔥' });
      const entry = { s: S.season, y: yearNow(), key: d.key, name: d.name, lvl: lv, h: fx.h, a: fx.a, gh: report.score[0], ga: report.score[1], res: lbl[out], g: report.goals, r: report.rating };
      D2.list.unshift(entry); if (D2.list.length > 40) D2.list.length = 40;
      if (out > 0 && (!D2.best || report.goals > D2.best.g || (report.goals === D2.best.g && report.rating > D2.best.r))) D2.best = entry;
      if (lv >= 2 && (report.goals >= 2 || (out > 0 && report.goals))) tl(st, '🔥', `${d.name}: ${I.clubName(fx.h)} ${sc} ${I.clubName(fx.a)} — ${report.goals} gol attın.`, 'me');
      report.cxDerby = { name: d.name, lvl: lv, mo, tr, fa, rec: { p: D2.p, w: D2.w, d: D2.d, l: D2.l, goals: D2.goals } };
    }
  }

  // ================================================================ HAFTALIK
  function onWeek(rep, st) {
    const S = S_(); if (!S || !S.cal || !ensure(S, st)) return;
    if (!st.seen || st.seen.season !== S.season) st.seen = { season: S.season, cups: {}, eg: 0, ek: 0, tg: 0, tk: 0 };
    const r = st.r, e = entryAt(S);
    if (!e) return;
    keepApart(S, st, false);
    if (!r.retired) {
      if (r.inj > 0) r.inj--;
      const res = findResult(S, st, e);
      for (const x of res) {
        const rs = x.h === r.club ? 0 : 1;
        const gf = rs === 0 ? x.gh : x.ga, ga = rs === 0 ? x.ga : x.gh;
        const outc = x.w === rs ? 1 : x.w === 1 - rs ? -1 : 0;
        let p;
        if (st.fix && st.fix.key === absWeek(S) && (x.h === S.club || x.a === S.club)) p = { goals: st.fix.goals, assists: st.fix.assists, rating: st.fix.rating };
        else p = rivalPerf(r, gf, ga, x.fmt, outc);
        if (p) applyPerf(st, p, x.comp, { opp: rs === 0 ? x.a : x.h });
      }
      if (e.k === 'I' || e.k === 'T') natWeek(S, st, e);
      growWeek(r, S.cal.length - 1);
      if (e.k === 'pre' || e.k === 'win') maybeTransfer(S, st, e.k);
      // ilk profesyonel adım
      if (!r.miles.pro && tierOf(r.club) <= 4) { r.miles.pro = 1; tl(st, '✍️', `${firstName(r.name)} ilk profesyonel sözleşmesini ${I.clubName(r.club)} ile imzaladı.`, 'r'); }
    }
    st.fix = null;
    rivalReply(S, st);
    previewNext(S, st);
    // periyodik karşılaştırma (basın)
    if (!r.retired && S.club && absWeek(S) >= (st.nextCmp || 0) && e.k !== 'end') {
      st.nextCmp = absWeek(S) + ri(7, 12);
      const open = S.inbox.some(m => m.choices && m.done == null && m.type === 'press');
      if (!open && rnd() < 0.6) pressAsk(S, st, 'cmp'); else compareNews(S, st);
    }
  }

  // ================================================================ SEZON SONU
  function onSeasonEnd(cer, st) {
    const S = S_(); if (!S || !ensure(S, st)) return;
    const r = st.r;
    const AW = Object.assign({ leagueTop: 'Gol Kralı', leagueBest: 'Sezonun Oyuncusu', young: 'Yılın Genç Oyuncusu', ballon: 'Altın Top' }, D().AWARDS || {});
    const ss = r.ss, ageBefore = Math.floor(r.age);
    const avg = ss.apps ? ss.rsum / ss.apps : 0, lgAvg = ss.lgApps ? ss.lgRsum / ss.lgApps : 0;
    const ovrFrom = ss.ovr0 != null ? ss.ovr0 : Math.round(r.ovr);
    const won = [], troph = [];
    const year = cer.year;
    if (!r.retired) {
      const lid = clubLg(r.club);
      // kupalar
      const champ = (cer.champions || []).find(c => c.club === r.club);
      if (champ && ss.apps > 0) troph.push(I.leagueName(champ.league) + ' Şampiyonluğu');
      for (const cid in (S.cups || {})) if (S.cups[cid].winner === r.club && ss.apps > 0) troph.push(I.cupName(cid));
      if (S.euro && S.euro.winner === r.club && ss.apps > 0) troph.push(I.cupName(S.euro.id));
      for (const t of troph) r.trophies.push({ name: t, year, club: t === (S.tour && I.cupName(S.tour.id)) ? 'Türkiye' : I.clubName(r.club) });
      // ödül yarışı
      const who = (n) => ({ name: r.name, club: r.club, n, rival: true });
      const steal = (name) => {
        const i = S.awards.findIndex(a => a.name === name && a.season === S.season); if (i >= 0) S.awards.splice(i, 1);
        for (let k = cer.myAwards.length - 1; k >= 0; k--) if (cer.myAwards[k].name === name) cer.myAwards.splice(k, 1);
        S.inbox = S.inbox.filter(m => !(m.type === 'award' && m.title === name + '!' && m.season === S.season));
        S.p.fame = clamp(S.p.fame - 5, 0, 100); if (S.p.tokens > 0) S.p.tokens--;
        S.p.morale = clamp(S.p.morale - 5, 0, 100);
      };
      const lgTop = (cer.awards || []).find(a => a.league === lid && a.key === 'leagueTop');
      if (lgTop && ss.lgGoals > 0) {
        if (lgTop.who.me) {
          if (ss.lgGoals > lgTop.who.n) { const nm = lgTop.name + ' · ' + I.leagueName(lid); steal(nm); lgTop.who = who(ss.lgGoals); won.push({ name: nm, detail: `${ss.lgGoals} gol`, stolen: true, mine: S.ss.league.goals }); }
        } else if (ss.lgGoals >= lgTop.who.n) { lgTop.who = who(ss.lgGoals); won.push({ name: lgTop.name + ' · ' + I.leagueName(lid), detail: `${ss.lgGoals} gol` }); }
      }
      const lgBest = (cer.awards || []).find(a => a.league === lid && a.key === 'leagueBest');
      if (lgBest && ss.lgApps >= 9) {
        const ra = r1(lgAvg);
        if (lgBest.who.me) {
          if (ra > lgBest.who.n + 0.05) { const nm = lgBest.name + ' · ' + I.leagueName(lid); steal(nm); lgBest.who = who(ra); won.push({ name: nm, detail: `Ort. not ${ra}`, stolen: true }); }
        } else if (ra >= lgBest.who.n) { lgBest.who = who(ra); won.push({ name: lgBest.name + ' · ' + I.leagueName(lid), detail: `Ort. not ${ra}` }); }
      }
      if (ageBefore <= 21 && ss.apps >= 10 && avg >= 7.05 + (lgInfo(lid).tier - 1) * 0.12 && rnd() < 0.7) {
        const mine = cer.myAwards.find(a => a.name === AW.young);
        const myAvg = S.ss.apps ? S.ss.rsum / S.ss.apps : 0;
        if (!mine) won.push({ name: AW.young, detail: `Ort. not ${avg.toFixed(2)}` });
        else if (avg > myAvg + 0.1) { steal(AW.young); won.push({ name: AW.young, detail: `Ort. not ${avg.toFixed(2)}`, stolen: true }); }
      }
      if (lgInfo(lid).tier === 1 && r.ovr >= 84) {
        const tw = troph.length, euro = S.euro && S.euro.winner === r.club;
        const rs = (r.ovr - 80) * 2 + ss.goals * (r.pos === 'FW' ? 0.9 : 1.3) + ss.assists * 0.6 + tw * 6 + (avg - 7) * 12 + (euro ? 15 : 0);
        const mineB = cer.myAwards.find(a => a.name === AW.ballon);
        if (mineB) {
          const myAvg = S.ss.apps ? S.ss.rsum / S.ss.apps : 0;
          const ms = ((cer.ovrFrom || myOvr()) - 80) * 2 + S.ss.goals * (S.p.pos === 'FW' ? 0.9 : 1.3) + S.ss.assists * 0.6 + (cer.trophies || []).length * 6 + (myAvg - 7) * 12 + ((cer.trophies || []).includes(I.cupName('elite')) ? 15 : 0);
          if (rs > ms + 6) { steal(AW.ballon); cer.awards.push({ key: 'ballon', name: AW.ballon, who: who(null) }); won.push({ name: AW.ballon, detail: 'Dünyanın en iyisi', stolen: true }); }
        } else if (rs > (countryOf(r.club) !== 'TR' ? 64 : 76) + rnd() * 16) {
          const b = (cer.awards || []).find(a => a.key === 'ballon');
          if (b) b.who = who(null); else cer.awards.push({ key: 'ballon', name: AW.ballon, who: who(null) });
          won.push({ name: AW.ballon, detail: 'Dünyanın en iyisi' });
        }
      }
      for (const w of won) r.awards.push({ name: w.name, detail: w.detail, year });
      if (won.length && rnd() < 0.5) r.pot = clamp(r.pot + 1, 0, 94);
      // haberler: kupa & ödül
      if (troph.length) { I.msg('news', `${surname(r.name)} kupa kaldırdı`, `Ezeli rakibin ${r.name} bu sezon ${troph.join(', ')} kazandı.${S.ss.trophies.length ? ` Senin hanende de ${S.ss.trophies.length} kupa var.` : ' Senin kupa dolabın bu sezon boş kaldı.'}`, { icon: '🏆' }); for (const t of troph) tl(st, '🏆', `${firstName(r.name)}: ${t}`, 'r'); }
      for (const w of won) {
        if (w.stolen) {
          I.msg('award', `${w.name} rakibe gitti`, fill(pick([
            'Son haftalara kadar süren yarışı {r} kazandı. {a} ödülü bu sezon ezeli rakibinin. Fark çok küçüktü; jüri tercihini ondan yana kullandı.',
            'Kâbus gibi bir son: {a} senin olacak gibi görünürken {r} son düzlükte öne geçti. Bu acıyı unutmayacaksın.']), { r: r.name, a: w.name }), { icon: '🥈' });
          tl(st, '🥈', `${w.name} yarışını ${firstName(r.name)} kazandı — sen ikinci oldun.`, 'both');
          if (rnd() < 0.7) pressAsk(S, st, 'award', { award: w.name });
        } else {
          I.msg('news', `${surname(r.name)}: ${w.name}`, `Ezeli rakibin ${r.name} ${w.name} ödülünü kazandı (${w.detail}).`, { icon: '🏅' });
          tl(st, '🏅', `${firstName(r.name)}: ${w.name} (${w.detail})`, 'r');
        }
      }
      // senin bu sezonki ödüllerin rakibe karşı
      for (const a of cer.myAwards) tl(st, '🏅', `Sen: ${a.name} (${a.detail})`, 'me');
      for (const t of (cer.trophies || [])) tl(st, '🏆', `Sen: ${t}`, 'me');
      // geçmiş
      r.hist.push({ s: S.season, year: year - 1, age: ageBefore, club: r.club, clubs: ss.clubs.slice(), league: lid, apps: ss.apps, goals: ss.goals, assists: ss.assists, avg: ss.apps ? r1(avg) : 0, ovr: Math.round(r.ovr), trophies: troph.slice(), awards: won.map(w => w.name), caps: r.caps });
      // yaşlanma
      r.age += 1;
      if (r.age >= 30) r.pot = Math.max(Math.round(r.ovr), r.pot - 1);
      r.swing = gauss() * 0.8;
      if ((r.age >= 36 && (r.ovr < 74 || rnd() < 0.45)) || r.age >= 38 || (r.age >= 34 && r.ovr < 60)) {
        r.retired = true; r.retiredAt = { year, age: Math.floor(r.age), club: r.club };
        I.msg('news', `${r.name} futbolu bıraktı`, `Ezeli rakibin ${r.name}, ${Math.floor(r.age)} yaşında kramponlarını astı. ${r.cs.apps} maç, ${r.cs.goals} gol, ${r.trophies.length} kupa.\n\nVeda mesajında seni de andı: "${S.p.name} olmasaydı bu kadar ileri gidemezdim."`, { icon: '👋' });
        tl(st, '👋', `${firstName(r.name)} futbolu bıraktı (${r.cs.goals} gol, ${r.trophies.length} kupa).`, 'r');
      }
    } else { r.age += 1; }
    // tören için özet + sezon karnesi mesajı
    cer.rival = { name: r.name, club: r.club, retired: r.retired && !ss.apps, apps: ss.apps, goals: ss.goals, assists: ss.assists, avg: ss.apps ? r1(avg) : 0, ovrFrom, ovrTo: Math.round(r.ovr), trophies: troph, awards: won.map(w => ({ name: w.name, stolen: !!w.stolen })) };
    if (ss.apps > 0) {
      const my = cer.stats || { apps: 0, goals: 0, assists: 0, avg: 0 };
      const score = (my.goals - ss.goals) * 1 + (my.assists - ss.assists) * 0.6 + ((my.avg || 0) - (cer.rival.avg || 0)) * 8 + ((cer.trophies || []).length - troph.length) * 3 + (cer.myAwards.length - won.length) * 5;
      const verdict = score > 2 ? 'Basının hükmü: bu sezonu SEN kazandın.' : score < -2 ? `Basının hükmü: bu sezon ${firstName(r.name)} bir adım öndeydi.` : 'Basının hükmü: başa baş bir sezon.';
      I.msg('news', `Sezon karnesi: ${S.p.name} vs ${surname(r.name)}`,
        `${S.p.name}: ${my.apps} maç · ${my.goals} gol · ${my.assists} asist · ort. ${my.avg || '-'}\n${r.name}: ${ss.apps} maç · ${ss.goals} gol · ${ss.assists} asist · ort. ${cer.rival.avg}\n\n${verdict}`, { icon: '⚔️' });
      cer.rival.verdict = score > 2 ? 1 : score < -2 ? -1 : 0;
    }
    r.ss = blankSS(r.ovr);
    st.seen = { season: S.season + 1, cups: {}, eg: 0, ek: 0, tg: 0, tk: 0 };
  }

  // ================================================================ EKLENTİ KAYDI
  CR.use({
    id: ID,
    init(S, st) { try { if (S && S.p && S.phase !== 'trials') ensure(S, st); } catch (e) { console.error('[cx_rival init]', e); } },
    newCareer(S, st) {
      for (const k of Object.keys(st)) delete st[k];
      ensure(S, st);
      const r = st.r;
      I.msg('news', 'Seçmelerde biri dikkatini çekti', `Seçme günü kalabalığın içinde biri hep gözüne çarptı: ${r.name}. Senin yaşında, ${CR.POS[r.pos].name.toLowerCase()} oynuyor ve hocaların dilinde. Gözlemciler ikinizi aynı not defterine yazdı.\n\nŞimdilik ${I.clubName(r.club)} ile anlaşmaya yakın. Kariyerin boyunca bu ismi çok duyacaksın.`, { icon: '⚔️' });
      tl(st, '🤝', `Seçmelerde tanıştınız. ${firstName(r.name)} ${I.clubName(r.club)} ile anlaştı.`, 'both');
    },
    spec(spec, u) { try { return decorate(spec, u, CR.ext(ID)); } catch (e) { console.error('[cx_rival spec]', e); return spec; } },
    // not: çekirdek fire(name, a, b) eklentiye (a, b, st) geçirir; tek argümanlı olaylarda st 3. sıradadır → durumu doğrudan al
    match(report, info) { onMatch(report, info, CR.ext(ID)); },
    week(rep) { onWeek(rep, CR.ext(ID)); },
    seasonEnd(cer) { onSeasonEnd(cer, CR.ext(ID)); },
    retire(sum) {
      const st = CR.ext(ID); if (!st) return; const r = st.r; if (!r) return;
      tl(st, '👋', `Futbolu bıraktın. ${r.retired ? 'İkiniz de artık efsaneler arasında anılıyorsunuz.' : `${firstName(r.name)} hâlâ sahalarda.`}`, 'me');
    },
    summary(sum) {
      const st = CR.ext(ID); if (!st) return; const r = st.r; if (!r) return;
      sum.rival = { name: r.name, peak: r.peak, ovr: Math.round(r.ovr), apps: r.cs.apps, goals: r.cs.goals, assists: r.cs.assists, trophies: r.trophies.length, awards: r.awards.length, h2h: Object.assign({}, st.h2h, { list: undefined }) };
      sum.derbies = st.dby ? { p: st.dby.p, w: st.dby.w, d: st.dby.d, l: st.dby.l, goals: st.dby.goals } : null;
    },
  });

  // dışa açık küçük API (test/diğer eklentiler)
  TP.CxRival = {
    derbyOf, DERBY_LIST,
    state: () => CR.ext(ID),
    rival: () => { const st = CR.ext(ID); return st && st.r; },
    value: (r) => { r = r || (CR.ext(ID) || {}).r; return r ? rivalValue(r) : 0; },
  };

  // ================================================================ ARAYÜZ
  if (!TP.CareerUI || !TP.CareerUI.ext || typeof document === 'undefined') return;
  const UI = TP.CareerUI, X = UI.ext, h = UI.h;
  const esc = h.esc;

  const CSS = `
#careerScreen .cxrival-vs { padding: 18px 20px 16px; }
#careerScreen .cxrival-top { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
#careerScreen .cxrival-top h2 { font-size: 22px; letter-spacing: 1px; }
#careerScreen .cxrival-top small { color: var(--ka-dim); font-weight: 600; font-size: 13px; margin-left: auto; }
#careerScreen .cxrival-grid { display: grid; grid-template-columns: minmax(170px, 1fr) minmax(300px, 1.6fr) minmax(170px, 1fr); gap: 18px; align-items: center; }
#careerScreen .cxrival-side { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; min-width: 0; }
#careerScreen .cxrival-av { width: 190px; height: 240px; }
#careerScreen .cxrival-flip { transform: scaleX(-1); }
#careerScreen .cxrival-name { font-size: 20px; font-weight: 900; text-transform: uppercase; letter-spacing: .5px; line-height: 1.1; }
#careerScreen .cxrival-tag { font-size: 10px; font-weight: 900; letter-spacing: 2px; color: var(--ka-dim2); text-transform: uppercase; }
#careerScreen .cxrival-club { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 13px; color: var(--ka-dim); justify-content: center; }
#careerScreen .cxrival-big { font-size: 46px; font-weight: 900; line-height: 1; }
#careerScreen .cxrival-rows { display: flex; flex-direction: column; }
#careerScreen .cxrival-row { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; column-gap: 10px; row-gap: 4px; padding: 5px 0 6px; border-top: 1px solid var(--ka-line); }
#careerScreen .cxrival-row:first-child { border-top: 0; }
#careerScreen .cxrival-row > b { font-size: 17px; font-weight: 800; color: var(--ka-dim); }
#careerScreen .cxrival-row > b.l { text-align: left; } #careerScreen .cxrival-row > b.r { text-align: right; }
#careerScreen .cxrival-row > b.win { color: #fff; font-weight: 900; }
#careerScreen .cxrival-row > span { font-size: 10px; font-weight: 900; letter-spacing: 1.8px; color: var(--ka-dim2); text-transform: uppercase; text-align: center; min-width: 108px; }
#careerScreen .cxrival-split { grid-column: 1 / -1; display: flex; height: 4px; border-radius: 2px; overflow: hidden; background: rgba(255,255,255,0.08); }
#careerScreen .cxrival-split i { display: block; height: 100%; }
#careerScreen .cxrival-split i.m { background: var(--ka-green); } #careerScreen .cxrival-split i.o { background: var(--ka-red); margin-left: auto; }
#careerScreen .cxrival-verdict { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--ka-line); display: flex; gap: 10px; align-items: center; font-weight: 700; font-size: 14px; }
#careerScreen .cxrival-h2h { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; margin: 4px 0 10px; }
#careerScreen .cxrival-h2h > div { padding: 2px 6px; border-left: 1px solid var(--ka-line2); }
#careerScreen .cxrival-h2h > div:first-child { border-left: 0; }
#careerScreen .cxrival-h2h b { display: block; font-size: 34px; font-weight: 900; line-height: 1.05; }
#careerScreen .cxrival-h2h small { font-size: 10px; font-weight: 900; letter-spacing: 1.8px; color: var(--ka-dim2); text-transform: uppercase; }
#careerScreen .cxrival-h2h .w b { color: var(--ka-green); } #careerScreen .cxrival-h2h .l b { color: var(--ka-red); }
#careerScreen .cxrival-list { display: flex; flex-direction: column; }
#careerScreen .cxrival-li { display: grid; grid-template-columns: 54px 1fr auto; gap: 10px; align-items: center; padding: 7px 4px; border-top: 1px solid var(--ka-line); font-size: 13px; }
#careerScreen .cxrival-li:first-child { border-top: 0; }
#careerScreen .cxrival-li > small { color: var(--ka-dim2); font-weight: 800; font-size: 11px; letter-spacing: .5px; }
#careerScreen .cxrival-li > em { font-style: normal; color: var(--ka-dim); font-weight: 700; white-space: nowrap; }
#careerScreen .cxrival-li b { font-weight: 800; }
#careerScreen .cxrival-res { display: inline-flex; width: 20px; height: 20px; border-radius: 5px; align-items: center; justify-content: center; font-size: 11px; font-weight: 900; margin-right: 6px; border: 1px solid var(--ka-line2); }
#careerScreen .cxrival-res.G { background: var(--ka-green); color: #032b20; border-color: var(--ka-green); }
#careerScreen .cxrival-res.M { background: var(--ka-red); color: #fff; border-color: var(--ka-red); }
#careerScreen .cxrival-tl { display: flex; flex-direction: column; max-height: 420px; overflow-y: auto; scrollbar-width: thin; }
#careerScreen .cxrival-tli { display: grid; grid-template-columns: 46px 26px 1fr; gap: 8px; align-items: start; padding: 7px 2px; border-top: 1px solid var(--ka-line); font-size: 13px; line-height: 1.4; }
#careerScreen .cxrival-tli:first-child { border-top: 0; }
#careerScreen .cxrival-tli small { color: var(--ka-dim2); font-weight: 800; padding-top: 1px; }
#careerScreen .cxrival-tli.me span:last-child { color: #fff; } #careerScreen .cxrival-tli.r span:last-child { color: rgba(255,255,255,0.8); }
#careerScreen .cxrival-tli.both span:last-child { color: var(--ka-acc); font-weight: 700; }
#careerScreen .cxrival-hist .ka-lrow { grid-template-columns: 62px 1fr 34px 34px 34px 42px 38px; }
#careerScreen .cxrival-mini { display: flex; align-items: center; gap: 12px; }
#careerScreen .cxrival-mini .ka-avatar { width: 46px; height: 46px; }
#careerScreen .cxrival-mini > div { flex: 1; min-width: 0; }
#careerScreen .cxrival-mini b { font-weight: 900; text-transform: uppercase; letter-spacing: .5px; }
#careerScreen .cxrival-mini small { display: block; color: var(--ka-dim); font-weight: 600; font-size: 12px; }
#careerScreen .cxrival-band { border: 1px solid rgba(255,107,107,0.55); border-radius: 12px; padding: 10px 12px; margin: 8px 0; background: rgba(255,107,107,0.08); text-align: left; }
#careerScreen .cxrival-band.d { border-color: rgba(255,210,63,0.6); background: rgba(255,210,63,0.08); }
#careerScreen .cxrival-band-h { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; }
#careerScreen .cxrival-band-h em { font-style: normal; margin-left: auto; letter-spacing: 1px; }
#careerScreen .cxrival-band p { margin: 6px 0 0; font-size: 13px; color: rgba(255,255,255,0.85); line-height: 1.45; }
#careerScreen .cxrival-band .cxrival-mini { margin-top: 6px; }
#careerScreen .cxrival-cmp2 { display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px; align-items: center; }
#careerScreen .cxrival-cmp2 .ka-facts { justify-content: center; }
#careerScreen .cxrival-cmp2 .vs { font-weight: 900; color: var(--ka-dim); letter-spacing: 2px; }
#careerScreen .cxrival-dby .ka-lrow { grid-template-columns: 1fr 34px 34px 34px 34px 44px; }
#careerScreen .cxrival-lv { color: var(--ka-acc); letter-spacing: 1px; font-size: 11px; }
@media (max-width: 900px) {
  #careerScreen .cxrival-grid { grid-template-columns: 1fr 1fr; }
  #careerScreen .cxrival-rows { grid-column: 1 / -1; order: 3; }
  #careerScreen .cxrival-av { width: 130px; height: 170px; }
  #careerScreen .cxrival-big { font-size: 34px; }
}
.career-hud .cxrival-hud:empty { display: none; }
.career-hud .cxrival-hud { font-size: 13px; font-weight: 700; text-align: right; }
.career-hud .cxrival-hud-d { font-size: 11px; font-weight: 900; letter-spacing: 1.6px; color: #ffd23f; text-transform: uppercase; }
.career-hud .cxrival-hud-r { margin-top: 2px; } .career-hud .cxrival-hud-r b { color: #ff6b6b; margin-left: 6px; }
`;
  try { if (!document.getElementById('cxrival-style')) { const s = document.createElement('style'); s.id = 'cxrival-style'; s.textContent = CSS; document.head.appendChild(s); } } catch (e) {}

  const stR = () => { const st = CR.ext(ID); const S = CR.state(); if (st && S) ensure(S, st); return st; };
  const ovrBox = (n, cls) => `<span class="ka-ovr ${cls || ''}"><i>${n}</i></span>`;
  const res = (x) => `<span class="cxrival-res ${x}">${x}</span>`;
  const lvTxt = (lv) => '★'.repeat(lv) + '☆'.repeat(3 - lv);
  function myCareerNums() {
    const S = CR.state(), s = CR.careerSummary();
    return { apps: s.apps, goals: s.goals, assists: s.assists, avg: s.avg, tro: s.trophies.length, aw: s.awards.length, caps: s.caps, peak: s.peak };
  }
  function row(label, a, b, opt) {
    opt = opt || {};
    const na = +a || 0, nb = +b || 0;
    const better = opt.lower ? (na < nb ? 'l' : nb < na ? 'r' : '') : (na > nb ? 'l' : nb > na ? 'r' : '');
    const tot = Math.abs(na) + Math.abs(nb);
    const pa = tot ? Math.abs(na) / tot * 100 : 50;
    return `<div class="cxrival-row"><b class="l ${better === 'l' ? 'win' : ''}">${esc(opt.fa ? opt.fa(a) : a)}</b><span>${esc(label)}</span><b class="r ${better === 'r' ? 'win' : ''}">${esc(opt.fa ? opt.fa(b) : b)}</b>
      ${opt.noBar ? '' : `<div class="cxrival-split">${tot ? `<i class="m" style="width:${pa.toFixed(1)}%"></i><i class="o" style="width:${(100 - pa).toFixed(1)}%"></i>` : ''}</div>`}</div>`;
  }
  function verdictText(st) {
    const S = CR.state(), r = st.r, my = myCareerNums();
    const sc = (my.goals - r.cs.goals) * 0.4 + (my.tro - r.trophies.length) * 4 + (my.aw - r.awards.length) * 6 + (myOvrUI() - Math.round(r.ovr)) * 1.5 + (st.h2h.w - st.h2h.l) * 2;
    if (Math.abs(sc) < 4) return ['⚖️', 'Basının hükmü: başa baş. Kariyerin bu yarışı kimin kazanacağını belirleyecek.'];
    return sc > 0 ? ['🟢', `Basının hükmü: şu an SEN öndesin. ${firstName(r.name)} peşinde.`] : ['🔴', `Basının hükmü: ${firstName(r.name)} bir adım önde. Cevabını sahada ver.`];
  }
  const myOvrUI = () => CR.player().ovr;

  function tRival() {
    const st = stR(); if (!st || !st.r) return h.empty('Ezeli rakibin henüz ortaya çıkmadı.');
    const S = CR.state(), p = CR.player(), r = st.r;
    const my = myCareerNums();
    const myClub = S.club ? CR.club(S.club) : null, rClub = r.club ? CR.club(r.club) : null;
    const sideHtml = (ch, name, club, ovr, tag, flip, extra) => `<div class="cxrival-side">
        <div class="cxrival-tag">${tag}</div>${h.hero(ch, 'cxrival-av' + (flip ? ' cxrival-flip' : ''))}
        <div class="cxrival-name">${esc(name)}</div>
        <div class="cxrival-club">${club ? h.badge(club, 'sm') + esc(club.name) : 'Kulüpsüz'}</div>
        <div class="cxrival-big">${ovr}</div><div class="cxrival-tag">GENEL GÜÇ${extra || ''}</div></div>`;
    const ro = Math.round(r.ovr);
    const ravg = r.ss.apps ? r.ss.rsum / r.ss.apps : 0, mavg = S.ss.apps ? S.ss.rsum / S.ss.apps : 0;
    const rows = [
      row('Yaş', p.age, Math.floor(r.age), { noBar: true }),
      row('Piyasa Değeri', p.value, rivalValue(r), { fa: (v) => CR.money(v) }),
      row('Popülerlik', p.fame, Math.round(r.fame)),
      row('Sezon · Maç', S.ss.apps, r.ss.apps),
      row('Sezon · Gol', S.ss.goals, r.ss.goals),
      row('Sezon · Asist', S.ss.assists, r.ss.assists),
      row('Sezon · Ort. Not', mavg ? mavg.toFixed(2) : '-', ravg ? ravg.toFixed(2) : '-'),
      row('Kariyer · Maç', my.apps, r.cs.apps),
      row('Kariyer · Gol', my.goals, r.cs.goals),
      row('Kariyer · Asist', my.assists, r.cs.assists),
      row('Kupa', my.tro, r.trophies.length),
      row('Bireysel Ödül', my.aw, r.awards.length),
      row('Milli Maç', my.caps, r.caps),
    ].join('');
    const [vi, vt] = verdictText(st);
    const H = st.h2h;
    const meet = H.list.slice(0, 8).map(m => `<div class="cxrival-li"><small>${m.y}</small><span>${res(m.res)}<b>${esc(CR.clubName(m.h))} ${m.gh}-${m.ga} ${esc(CR.clubName(m.a))}</b><br><span class="ka-muted">${esc(m.comp || '')}</span></span><em>Sen ${m.myG}G · ${m.myR.toFixed(1)} &nbsp;|&nbsp; ${esc(firstName(r.name))} ${m.rivG}G · ${m.rivR.toFixed(1)}</em></div>`).join('');
    const tlHtml = st.tl.slice().reverse().slice(0, 40).map(x => `<div class="cxrival-tli ${x.who}"><small>${x.y}</small><span>${x.ic}</span><span>${esc(x.t)}</span></div>`).join('');
    const hist = r.hist.slice().reverse().map(x => `<div class="ka-lrow"><span>${x.year}-${String(x.year + 1).slice(2)}</span><span class="cl">${h.badge(CR.club(x.club), 'sm')}<b>${esc(CR.clubName(x.club))}</b></span><span>${x.apps}</span><span>${x.goals}</span><span>${x.assists}</span><span>${x.avg || '-'}</span><span>${x.ovr}</span></div>`).join('');
    const awList = (arr, me) => arr.slice().reverse().slice(0, 8).map(a => `<div class="ka-tro"><span>${a.detail != null ? '🏅' : '🏆'}</span><b>${esc(a.name)}</b><small>${a.year}${me ? '' : ''}</small></div>`).join('');
    const rTro = r.trophies.map(t => ({ name: t.name, year: t.year })), rAw = r.awards;
    const sum = CR.careerSummary();
    return `<div class="ka-col">
      <section class="ka-card cxrival-vs">
        <div class="cxrival-top"><span class="ka-pill red">EZELİ RAKİP</span><h2>${esc(S.p.name)} <span class="ka-muted">vs</span> ${esc(r.name)}</h2><small>${r.retired ? `${firstName(r.name)} ${r.retiredAt ? r.retiredAt.year : ''} yılında futbolu bıraktı` : `${esc(CR.POS[r.pos].name)} · ${rClub ? esc(CR.leagueName(rClub.league)) : ''}`}</small></div>
        <div class="cxrival-grid">
          ${sideHtml(h.meChar(), S.p.name, myClub, p.ovr, 'SEN · ' + esc(CR.POS[S.p.pos].name))}
          <div class="cxrival-rows">${rows}</div>
          ${sideHtml(rivalChar(r), r.name, r.retired ? null : rClub, ro, r.retired ? 'EMEKLİ' : 'RAKİP · ' + esc(CR.POS[r.pos].name), true, r.inj > 0 ? ' · 🩹 SAKAT' : '')}
        </div>
        <div class="cxrival-verdict"><span>${vi}</span><span>${esc(vt)}</span></div>
      </section>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">KAFA KAFAYA · ${H.p} MAÇ</div>
          <div class="cxrival-h2h"><div class="w"><b>${H.w}</b><small>Galibiyet</small></div><div><b>${H.d}</b><small>Beraberlik</small></div><div class="l"><b>${H.l}</b><small>Mağlubiyet</small></div></div>
          <div class="ka-facts">${h.fact('Takım golü', `${H.gf}-${H.ga}`)}${h.fact('Senin golün', H.myG)}${h.fact(firstName(r.name) + ' golü', H.rivG)}</div>
          ${meet ? `<div class="cxrival-list">${meet}</div>` : h.empty('Henüz karşılaşmadınız. Kulüplerin aynı ligde, kupada ya da Avrupa\'da eşleşince düello başlar.')}</section>
        <section class="ka-card"><div class="ka-h">KUPA & ÖDÜL YARIŞI</div>
          <div class="cxrival-cmp2"><div class="ka-facts">${h.fact('Kupa', my.tro)}${h.fact('Ödül', my.aw)}</div><span class="vs">VS</span><div class="ka-facts">${h.fact('Kupa', r.trophies.length)}${h.fact('Ödül', r.awards.length)}</div></div>
          <div class="ka-lbl">${esc(firstName(r.name).toUpperCase())} KAZANDI</div>
          ${rTro.length || rAw.length ? `<div class="ka-troph">${awList(rAw.concat([]), false)}${rTro.slice().reverse().slice(0, 8).map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t.name)}</b><small>${t.year}</small></div>`).join('')}</div>` : h.empty('Rakibin henüz kupa ya da ödül kazanamadı.')}
          <div class="ka-facts">${h.fact('Zirve güç (sen)', sum.peak)}${h.fact('Zirve güç (' + firstName(r.name) + ')', r.peak)}</div></section>
      </div>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">REKABETİN HİKÂYESİ</div>${tlHtml ? `<div class="cxrival-tl">${tlHtml}</div>` : h.empty('Hikâye yeni başlıyor.')}</section>
        <section class="ka-card cxrival-hist"><div class="ka-h">${esc(r.name.toUpperCase())} · SEZONLAR</div>${hist ? `<div class="ka-list hist"><div class="ka-lrow h"><span>Sezon</span><span>Kulüp</span><span>M</span><span>G</span><span>A</span><span>Not</span><span>OVR</span></div>${hist}</div>` : h.empty('İlk sezonu devam ediyor.')}
          <div class="ka-facts">${h.fact('Kulüpler', r.clubs.length)}${h.fact('Milli gol', r.natGoals)}${h.fact('Maçın adamı', r.cs.motm)}</div></section>
      </div>
    </div>`;
  }
  X.tab('rival', 'Rakip', tRival, { before: 'career' });

  function miniRival(st, extra) {
    const r = st.r;
    const clubN = r.retired ? 'Emekli' : CR.clubName(r.club);
    return `<div class="cxrival-mini">${h.avatar(rivalChar(r))}<div><b>${esc(r.name)}</b><small>${esc(clubN)} · ${Math.floor(r.age)} yaş · ${esc(CR.POS[r.pos].name)}${r.inj > 0 ? ' · 🩹 sakat' : ''}</small>${extra || ''}</div>${ovrBox(Math.round(r.ovr), 'sm')}</div>`;
  }
  // Ana sayfa: kısa rakip kartı
  X.slot('home', () => {
    const st = stR(); if (!st || !st.r) return '';
    const S = CR.state(), r = st.r, o = CR.player().ovr, ro = Math.round(r.ovr);
    const diff = o - ro;
    const line = r.retired ? 'Rakibin futbolu bıraktı; mirasını geçmek sana kaldı.' : diff >= 2 ? `Genel güçte ${diff} puan öndesin.` : diff <= -2 ? `Genel güçte ${-diff} puan gerisindesin.` : 'Genel güçte başa baş gidiyorsunuz.';
    return `<section class="ka-card"><div class="ka-h">EZELİ RAKİP <button class="ka-link" data-a="tab" data-t="rival">Karşılaştır →</button></div>
      ${miniRival(st, `<small>${esc(line)} Bu sezon: ${r.ss.goals} gol · ${r.ss.assists} asist${st.h2h.p ? ` · Kafa kafaya ${st.h2h.w}G ${st.h2h.d}B ${st.h2h.l}M` : ''}</small>`)}</section>`;
  });
  // Maç önü: rakip / derbi bandı
  X.slot('prematch', (ctx) => {
    const st = stR(); const u = ctx && ctx.u; if (!st || !u || !u.fx || u.fx.nat) return '';
    const S = CR.state(), r = st.r;
    const opp = u.meSide === 0 ? u.fx.a : u.fx.h;
    const d = derbyOf(u.fx.h, u.fx.a);
    let out = '';
    if (d) {
      const rec = st.dby.by[d.key];
      const atmo = (DERBY_ATMO[d.lvl] || DERBY_ATMO[1])[(S.season + S.week) % (DERBY_ATMO[d.lvl] || DERBY_ATMO[1]).length];
      out += `<div class="cxrival-band d"><div class="cxrival-band-h">🔥 DERBİ · ${esc(d.name)}<em class="cxrival-lv">${lvTxt(d.lvl)}</em></div><p>${esc(atmo)}</p>
        <p class="ka-muted">${rec ? `Bu derbide karnen: ${rec.w}G ${rec.d}B ${rec.l}M · ${rec.goals} gol` : 'Bu derbiye ilk kez çıkıyorsun.'} Kazanırsan moral ve popülerlik uçar; kaybedersen taraftar affetmez.</p></div>`;
    }
    if (r && !r.retired && opp === r.club) {
      const H = st.h2h;
      out += `<div class="cxrival-band"><div class="cxrival-band-h">⚔️ EZELİ RAKİP KARŞINDA<em>${H.p ? `${H.w}G ${H.d}B ${H.l}M` : 'İLK DÜELLO'}</em></div>
        ${miniRival(st, `<small>Bu sezon ${r.ss.apps} maç · ${r.ss.goals} gol · ${r.ss.assists} asist</small>`)}
        <p>${r.inj > 0 ? `${esc(firstName(r.name))} sakat, bu maçta yok. Yine de gözler üzerinde.` : `${esc(firstName(r.name))} rakip takımın ilk numarası olarak sahada olacak. Onu geçmek, takımını geçmekten daha tatlı.`}</p></div>`;
    }
    return out;
  });
  // Maç sonu: düello & derbi
  X.slot('post', (ctx) => {
    const m = ctx && ctx.m; if (!m) return '';
    let out = '';
    if (m.cxDerby) {
      const x = m.cxDerby;
      const eff = [x.mo ? `Moral ${x.mo > 0 ? '+' : ''}${Math.round(x.mo)}` : '', x.tr ? `Güven ${x.tr > 0 ? '+' : ''}${r1(x.tr)}` : '', x.fa ? `Popülerlik ${x.fa > 0 ? '+' : ''}${r1(x.fa)}` : ''].filter(Boolean).join(' · ');
      out += `<section class="ka-card"><div class="ka-h">🔥 ${esc(x.name)} <span class="cxrival-lv">${lvTxt(x.lvl)}</span></div>
        <div class="ka-facts lg">${h.fact('Derbi Karnesi', `${x.rec.w}G ${x.rec.d}B ${x.rec.l}M`)}${h.fact('Derbi Golü', x.rec.goals)}${h.fact('Etki', eff || '—')}</div>
        <p class="ka-muted">${m.outcome > 0 ? 'Derbi kazanılınca şehir senin. Bu hafta sokaklarda adın konuşulacak.' : m.outcome < 0 ? 'Derbi yenilgisi ağır: taraftar ve hoca bir tepki bekliyor.' : 'Derbide puanlar paylaşıldı; gerilim bir sonraki maça kaldı.'}</p></section>`;
    }
    if (m.cxRival) {
      const x = m.cxRival, st = stR();
      out += `<section class="ka-card"><div class="ka-h">⚔️ DÜELLO · ${esc(x.name)}</div>
        <div class="cxrival-cmp2"><div class="ka-facts">${h.fact('Senin notun', m.rating.toFixed(1))}${h.fact('Gol', m.goals)}</div><span class="vs">${x.duel > 0 ? 'KAZANDIN' : x.duel < 0 ? 'KAYBETTİN' : 'BERABERE'}</span><div class="ka-facts">${h.fact('Rakibin notu', x.rating.toFixed(1))}${h.fact('Gol', x.rg)}</div></div>
        <p class="ka-muted">Kafa kafaya: ${x.h2h.w}G ${x.h2h.d}B ${x.h2h.l}M${x.mo ? ` · Moral ${x.mo > 0 ? '+' : ''}${x.mo}` : ''}</p></section>`;
    }
    return out;
  });
  // Sezon sonu töreni: rakibin sezonu
  X.slot('ceremony', (ctx) => {
    const c = ctx && ctx.cer; if (!c || !c.rival) return '';
    const x = c.rival, st = stR(); if (!st || !st.r) return '';
    const s = c.stats || {};
    const aw = x.awards.map(a => `<div class="ka-tro"><span>${a.stolen ? '🥈' : '🏅'}</span><b>${esc(a.name)}</b><small>${a.stolen ? 'Seni geçerek kazandı' : esc(firstName(x.name))}</small></div>`).join('')
      + x.trophies.map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t)}</b><small>${esc(firstName(x.name))}</small></div>`).join('');
    const v = x.verdict > 0 ? '🟢 Bu sezonu SEN kazandın.' : x.verdict < 0 ? `🔴 Bu sezon ${firstName(x.name)} öndeydi.` : '⚖️ Başa baş bir sezon.';
    return `<section class="ka-card"><div class="ka-h">EZELİ RAKİP · ${esc(x.name.toUpperCase())}</div>
      <div class="cxrival-cmp2"><div class="ka-facts">${h.fact('Sen · Gol', s.goals || 0)}${h.fact('Asist', s.assists || 0)}${h.fact('Ort.', s.avg || '-')}</div><span class="vs">VS</span>
        <div class="ka-facts">${h.fact(firstName(x.name) + ' · Gol', x.goals)}${h.fact('Asist', x.assists)}${h.fact('Ort.', x.avg || '-')}</div></div>
      <div class="ka-facts">${h.fact('Kulübü', x.club ? CR.clubName(x.club) : '—')}${h.fact('Genel güç', `${x.ovrFrom} → ${x.ovrTo}`)}</div>
      ${aw ? `<div class="ka-troph">${aw}</div>` : ''}
      ${x.apps ? `<div class="cxrival-verdict"><span>${esc(v)}</span></div>` : ''}</section>`;
  });
  // Kariyer sekmesi: derbi karnesi
  X.slot('career', () => {
    const st = stR(); if (!st || !st.dby) return '';
    const Dd = st.dby;
    const by = Object.keys(Dd.by).map(k => Dd.by[k]).sort((a, b) => b.lvl - a.lvl || b.p - a.p);
    const best = Dd.best;
    return `<div class="ka-grid two" style="margin-top:14px">
      <section class="ka-card cxrival-dby"><div class="ka-h">🔥 DERBİ KARNESİ · ${Dd.p} MAÇ</div>
        <div class="cxrival-h2h"><div class="w"><b>${Dd.w}</b><small>Galibiyet</small></div><div><b>${Dd.d}</b><small>Beraberlik</small></div><div class="l"><b>${Dd.l}</b><small>Mağlubiyet</small></div></div>
        <div class="ka-facts">${h.fact('Derbi golü', Dd.goals)}${h.fact('Derbi asisti', Dd.assists)}${h.fact('Averaj', `${Dd.gf}-${Dd.ga}`)}${best ? h.fact('En iyi derbin', `${best.g} gol · ${best.y}`) : ''}</div>
        ${by.length ? `<div class="ka-list"><div class="ka-lrow h"><span>Derbi</span><span>O</span><span>G</span><span>B</span><span>M</span><span>Gol</span></div>${by.map(b => `<div class="ka-lrow"><span><b>${esc(b.name)}</b> <span class="cxrival-lv">${lvTxt(b.lvl)}</span>${b.opp ? `<br><small class="ka-muted">vs ${esc(CR.clubName(b.opp))}</small>` : ''}</span><span>${b.p}</span><span>${b.w}</span><span>${b.d}</span><span>${b.l}</span><span>${b.goals}</span></div>`).join('')}</div>` : h.empty('Henüz derbiye çıkmadın. Şehir rakipleriyle maçlar burada sayılır.')}
      </section>
      <section class="ka-card"><div class="ka-h">SON DERBİLER</div>${Dd.list.length ? `<div class="cxrival-list">${Dd.list.slice(0, 8).map(m => `<div class="cxrival-li"><small>${m.y}</small><span>${res(m.res)}<b>${esc(CR.clubName(m.h))} ${m.gh}-${m.ga} ${esc(CR.clubName(m.a))}</b><br><span class="ka-muted">${esc(m.name)}</span></span><em>${m.g ? m.g + ' gol · ' : ''}${(+m.r).toFixed(1)}</em></div>`).join('')}</div>` : h.empty('Derbi geçmişin boş.')}
        ${st.r ? `<div class="ka-lbl">EZELİ RAKİP</div>${miniRival(st, `<small>Kafa kafaya ${st.h2h.w}G ${st.h2h.d}B ${st.h2h.l}M</small>`)}<div class="ka-row"><button class="btn small" data-a="tab" data-t="rival">Rakip sayfası →</button></div>` : ''}</section>
    </div>`;
  });
  // Emeklilik: son hüküm
  X.slot('retired', () => {
    const st = stR(); if (!st || !st.r) return '';
    const r = st.r, s = CR.careerSummary();
    const sc = (s.goals - r.cs.goals) * 0.4 + (s.trophies.length - r.trophies.length) * 4 + (s.awards.length - r.awards.length) * 6 + (s.peak - r.peak) * 1.5 + (st.h2h.w - st.h2h.l) * 2;
    const v = Math.abs(sc) < 4 ? 'Tarih ikinizi yan yana yazacak: bu rekabetin galibi yok.' : sc > 0 ? `Rekabeti SEN kazandın. ${r.name} iyi bir oyuncuydu; sen bir efsane oldun.` : `${r.name} bu yarışı bir adım önde bitirdi. Ama onu en çok zorlayan sen oldun.`;
    return `<section class="ka-card" style="margin-top:14px"><div class="ka-h">EZELİ RAKİP · SON HÜKÜM</div>
      <div class="cxrival-cmp2"><div class="ka-facts">${h.fact('Gol', s.goals)}${h.fact('Kupa', s.trophies.length)}${h.fact('Ödül', s.awards.length)}${h.fact('Zirve', s.peak)}</div><span class="vs">VS</span>
        <div class="ka-facts">${h.fact('Gol', r.cs.goals)}${h.fact('Kupa', r.trophies.length)}${h.fact('Ödül', r.awards.length)}${h.fact('Zirve', r.peak)}</div></div>
      <div class="cxrival-verdict"><span>⚔️</span><span>${esc(v)} Kafa kafaya: ${st.h2h.w}G ${st.h2h.d}B ${st.h2h.l}M.</span></div></section>`;
  });
})();
