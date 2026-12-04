// TOPARLAK — KARİYER EKLENTİSİ: TEKNİK DİREKTÖRLÜK (cx_manager)
//
// Emekli olan oyuncu teknik direktör olur. Bütün menajerlik durumu S.ext.manager'da (kayıtla birlikte) yaşar.
// Emeklilikte çekirdek dünya donar (finishWeek çalışmaz), bu yüzden eklenti KENDİ dünyasını yürütür:
//   S.clubs'tan kopyalanan kulüp güçleri/ligleri → kendi sezon takvimi, lig fikstürleri, puan tabloları, kupalar,
//   Avrupa eleme turnuvası, yükselme/düşme, kulüp gücü kayması. Yönetilen kulübün gücü = kadronun ilk dizilişi.
// Mantık DOM'suz çalışır (Node vm testi). Arayüz yalnızca TP.CareerUI varsa kurulur.
//
// Test/otomasyon API'si: TP.CxManager = { start, jobOffers, acceptJob, upcoming, week, advance, watchSpec, continueSeason, ... }
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};
  if (!TP.Career || typeof TP.Career.use !== 'function') return;
  const Cr = TP.Career;
  const ID = 'manager';
  const D = () => TP.CareerData || {};

  // ---------------------------------------------------------------- küçük yardımcılar
  const rnd = Math.random;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (a) => a && a.length ? a[Math.floor(rnd() * a.length)] : undefined;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const r1 = (v) => Math.round(v * 10) / 10;
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 0.8165;
  function poisson(l) { l = Math.max(0.02, l); const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd(); } while (p > L && k < 20); return k - 1; }
  function wpick(items, wf) { let tot = 0; const ws = items.map(x => { const w = Math.max(0, wf(x)); tot += w; return w; }); if (tot <= 0) return null; let r = rnd() * tot; for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; } return items[items.length - 1]; }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seeded(seed) { let a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const fill = (s, v) => String(s || '').replace(/\{(\w)\}/g, (m, k) => v[k] != null ? v[k] : m);
  const money = (n) => Cr.money(n);
  const log = (e) => { try { console.error('[cx_manager]', e); } catch (x) {} };

  // ---------------------------------------------------------------- sabitler
  // Sezon takvimi: 14 lig haftası, 4 kupa turu, 4 Avrupa eleme turu, 2 transfer dönemi
  const MCAL = ['pre', 'L0', 'L1', 'C0', 'L2', 'E0', 'L3', 'L4', 'C1', 'L5', 'E1', 'L6', 'win', 'L7', 'L8', 'C2', 'L9', 'E2', 'L10', 'L11', 'C3', 'L12', 'E3', 'L13', 'end'];
  const MONTHS = ['Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs'];
  const POSN = { GK: 'Kaleci', DF: 'Defans', MF: 'Orta Saha', FW: 'Forvet' };
  const POSS = { GK: 'KL', DF: 'DF', MF: 'OS', FW: 'FV' };
  // dizilişler: slot sırası sahada yukarıdan aşağıya (forvet → kaleci). 4+ kişide kaleci HER ZAMAN son (bot kalecisi en büyük slot).
  const FORMS = {
    3: [
      { id: '1-1-1', n: 'Üçgen', s: ['FW', 'MF', 'DF'], a: 1, d: 1, tip: 'Dengeli; her hatta bir oyuncu.' },
      { id: '2-0-1', n: 'Çift Stoper', s: ['FW', 'DF', 'DF'], a: 0.88, d: 0.85, tip: 'Az gol yer, az gol atar. Güçlü rakibe karşı ideal.' },
      { id: '1-0-2', n: 'İkili Forvet', s: ['FW', 'FW', 'DF'], a: 1.13, d: 1.12, tip: 'Çok gol, çok risk. Zayıf rakibi ezmek için.' },
    ],
    4: [
      { id: '1-1-1', n: 'Üçgen', s: ['FW', 'MF', 'DF', 'GK'], a: 1, d: 1, tip: 'Kaleci arkasında dengeli üçlü.' },
      { id: '2-0-1', n: 'Çift Stoper', s: ['FW', 'DF', 'DF', 'GK'], a: 0.88, d: 0.85, tip: 'Kale önünde duvar örer.' },
      { id: '1-0-2', n: 'İkili Forvet', s: ['FW', 'FW', 'DF', 'GK'], a: 1.13, d: 1.12, tip: 'İki golcü, tek stoper.' },
    ],
    5: [
      { id: '2-1-1', n: 'Klasik Kutu', s: ['FW', 'MF', 'DF', 'DF', 'GK'], a: 0.97, d: 0.92, tip: 'Sağlam savunma, orta sahadan oyun kurulur.' },
      { id: '1-2-1', n: 'Elmas', s: ['FW', 'MF', 'MF', 'DF', 'GK'], a: 1.03, d: 0.98, tip: 'Orta saha hakimiyeti; topu ayakta tutar.' },
      { id: '2-0-2', n: 'Direkt Futbol', s: ['FW', 'FW', 'DF', 'DF', 'GK'], a: 1.07, d: 0.99, tip: 'Uzun toplar, iki santrfor, iki stoper.' },
      { id: '1-1-2', n: 'Tam Hücum', s: ['FW', 'FW', 'MF', 'DF', 'GK'], a: 1.14, d: 1.12, tip: 'Rakibi kendi yarısına hapseder; arkası boş.' },
    ],
  };
  const TAC = {
    m: { sav: { n: 'Savunma', a: 0.8, d: 0.8, bot: { aim: 0.04, speed: -0.03, ab: 0.8 } },
      den: { n: 'Dengeli', a: 1, d: 1, bot: {} },
      huc: { n: 'Hücum', a: 1.18, d: 1.12, bot: { aim: -0.07, speed: 0.02, ab: 1.4 } } },
    p: { dus: { n: 'Düşük', r: -0.6, fat: -4, drain: 0.9, bot: { speed: -0.04, react: 1 } },
      orta: { n: 'Orta', r: 0, fat: 0, drain: 1, bot: {} },
      yuk: { n: 'Yüksek', r: 1.3, fat: 5, drain: 1.15, bot: { speed: 0.06, react: -1 } } },
    t: { yavas: { n: 'Yavaş', l: 0.9, fat: -2, bot: { react: 1, aim: 0.03 } },
      normal: { n: 'Normal', l: 1, fat: 0, bot: {} },
      hizli: { n: 'Hızlı', l: 1.1, fat: 3, bot: { react: -1, aim: -0.03 } } },
  };
  const TAC_ORDER = { m: ['sav', 'den', 'huc'], p: ['dus', 'orta', 'yuk'], t: ['yavas', 'normal', 'hizli'] };

  // ---------------------------------------------------------------- metinler
  const TX = {
    win: ['{c}, {o} karşısında {s} kazandı. Kenarda {t} gülümsüyordu.', 'Taktik tuttu! {c} sahadan {s} galip ayrıldı.', '{t} imzalı zafer: {c} {s}, {o} çaresiz.',
      '“Planımız buydu” — {t}, {s}lik galibiyetin ardından konuştu.', '{c} taraftarı tribünden {t} adını haykırdı: {s}.', 'Üç puan cebimizde. {o} engeli {s} aşıldı.'],
    loss: ['{c}, {o} karşısında {s} kaybetti. Gözler kulübede.', '{t}: “Bu yenilginin sorumlusu benim.” Skor {s}.', 'Kötü akşam: {o} {s} kazandı, {c} dağıldı.',
      'Taraftar sabırsız: {c} sahadan {s} yenik ayrıldı.', '{o} maçında hiçbir şey yolunda gitmedi: {s}.', 'Basın acımasız: “{t} hatalı kadro kurdu.” {s}.'],
    draw: ['{c} ile {o} yenişemedi: {s}.', 'Puanlar paylaşıldı: {s}. {t} yarım ağızla memnun.', '{s}lik beraberlik. Kenarda {t} kollarını kavuşturdu.',
      '{o} deplasmanında/ evinde tek puan: {s}.', 'Kazanmaya yakındık ama {s} bitti.'],
    hire: ['{t}, {c}\'nin yeni teknik direktörü oldu! İmza töreninde flaşlar patladı.', 'Resmi: {c} kulübesini {t}\'e emanet etti.', '{c} yönetimi açıkladı: “{t} projemizin mimarı olacak.”'],
    sack: ['{c} yönetimi {t} ile yollarını ayırdı. Açıklama kısa: “Sonuçlar beklentinin altında.”', 'Kovuldun! {c}, kötü gidişin faturasını {t}\'e kesti.', 'Bir dönem kapandı: {t}, {c}\'deki görevinden alındı.'],
    warn: ['Başkan aradı: “Bu gidişat kabul edilemez. Toparlanmazsak yollar ayrılır.”', 'Yönetim kurulu acil toplandı. Senin adın konuşuldu.', 'Tribünlerde “Yönetim istifa” değil, “Hoca istifa” sesleri var.'],
    praise: ['Başkan soyunma odasına geldi: “Tam istediğimiz futbol bu.”', 'Yönetimden tam destek: “Hocamızın arkasındayız.”', 'Taraftar grubu senin için pankart hazırladı.'],
    quoteW: ['Oyuncularımla gurur duyuyorum. Plan sahada birebir uygulandı.', 'Bugün takım ruhunu gördük. Bu yolda devam.', 'Rakibe saygı duyuyoruz ama bugün biz daha iyiydik.', 'Küçük detaylar kazandırdı. Antrenmanda çalıştığımız şeyler sahaya yansıdı.'],
    quoteL: ['Sonuç bizim adımıza üzücü. Hemen toparlanmalıyız.', 'Hataları kapalı kapılar ardında konuşacağız.', 'Taraftarımızdan özür dileriz, bu forma daha fazlasını hak ediyor.', 'Bugün rakip bizden daha çok istedi. Bunu kabul etmek zorundayız.'],
    quoteD: ['Bir puan bir puandır ama daha fazlasını istiyorduk.', 'Oyunun kontrolü bizdeydi, son vuruşlarda eksik kaldık.', 'Bu beraberliği küçümsemiyorum, zor bir deplasmandı.'],
  };
  const tx = (k, v) => fill(pick(TX[k]) || '', v);
  const inRound = (r) => /16$/.test(r) ? r + '\'da' : r + '\'de';

  // ---------------------------------------------------------------- durum erişimi
  function cur() { try { return Cr.active() ? Cr.ext(ID) : null; } catch (e) { return null; } }
  function S0() { return Cr._int.S(); }
  const LGS = () => D().LEAGUES || [];
  function lgOf(lid) { return LGS().find(l => l.id === lid) || { id: lid, name: String(lid), country: 'TR', tier: 5, fmt: 3, up: 0, down: 0 }; }
  function wc(T, id) { return T.w && T.w.clubs ? T.w.clubs[id] : null; }
  function leagueOf(T, id) { const c = wc(T, id); return c ? c.l : null; }
  function leagueClubs(T, lid) { return Object.keys(T.w.clubs).filter(id => T.w.clubs[id].l === lid); }
  function rating(T, id) { if (id && id === T.club) return myStrength(T, fmtOfClub(T, id)).r; const c = wc(T, id); return c ? c.r : 50; }
  function fmtOfClub(T, id) { return lgOf(leagueOf(T, id)).fmt || 5; }
  function clubObj(T, id) { const c = Cr.club(id); const w = wc(T, id); return Object.assign({}, c, { rating: Math.round(w ? (id === T.club ? rating(T, id) : w.r) : c.rating), league: w ? w.l : c.league }); }
  const cName = (id) => Cr.clubName(id);
  const lName = (lid) => Cr.leagueName(lid);
  const countryOf = (T, id) => lgOf(leagueOf(T, id) || (Cr.club(id) || {}).league).country || 'TR';
  function yearStart(T) { return (T.y0 || Cr.START_YEAR) + (T.season || 1) - 1; }
  function seasonTxt(T) { const y = yearStart(T); return `${y}-${String(y + 1).slice(2)}`; }
  function weekLabel(T, i) {
    i = i == null ? T.w.week : i;
    const total = MCAL.length;
    const m = Math.min(9, Math.floor(i * 10 / total));
    const wIn = (i - Math.ceil(m * total / 10)) + 1;
    return MONTHS[m] + ' ' + (yearStart(T) + (m >= 5 ? 1 : 0)) + ' · ' + Math.max(1, wIn) + '. hf';
  }
  function entry(T, i) { const k = T.w.cal[i == null ? T.w.week : i]; if (!k) return null; const m = /^([A-Za-z]+)(\d*)$/.exec(k); return { k: m[1], n: m[2] === '' ? -1 : +m[2], raw: k }; }
  const windowOpen = (T) => { const e = T && T.on && T.w ? entry(T) : null; return !!e && (e.k === 'pre' || e.k === 'win'); };
  function news(T, title, body, ic) {
    T.news = T.news || [];
    T.news.unshift({ t: title, b: body || '', ic: ic || '📰', s: T.season, wk: T.w ? T.w.week : 0, id: (T.nid = (T.nid || 0) + 1) });
    if (T.news.length > 40) T.news.length = 40;
  }
  function save() { try { Cr._int.save(); } catch (e) {} }

  // ---------------------------------------------------------------- oyuncular
  function shortName(n) { const p = String(n).split(' '); return (p.length > 1 ? p[0][0] + '. ' + p.slice(1).join(' ') : n).slice(0, 14); }
  function genName(country, r) {
    r = r || rnd;
    const F = (D().FIRST_NAMES || {})[country] || (D().FIRST_NAMES || {}).TR || ['Ali', 'Can', 'Efe', 'Mert'];
    const L = (D().LAST_NAMES || {})[country] || (D().LAST_NAMES || {}).TR || ['Yılmaz', 'Kaya', 'Demir'];
    return F[Math.floor(r() * F.length)] + ' ' + L[Math.floor(r() * L.length)];
  }
  function wageOf(ovr) { return Math.max(10, Math.round(40 * Math.pow(1.13, ovr - 40) / 5) * 5); }
  function ageF(age) { return age < 19 ? 1.7 : age < 22 ? 1.5 : age < 25 ? 1.25 : age < 28 ? 1.0 : age < 30 ? 0.8 : age < 32 ? 0.55 : age < 34 ? 0.35 : 0.2; }
  function valueOf(p) { let v = 20000 * Math.pow(1.19, p.ovr - 45) * ageF(p.age); if (p.age < 23) v *= 1 + Math.max(0, (p.pot || p.ovr) - p.ovr) / 40; return Math.max(1000, Math.round(v / 1000) * 1000); }
  function genPlayer(T, pos, ovr, age, country) {
    ovr = Math.round(clamp(ovr, 30, 94));
    const pot = clamp(age <= 19 ? ovr + ri(6, 18) : age <= 22 ? ovr + ri(2, 10) : age <= 25 ? ovr + ri(0, 4) : ovr, ovr, 97);
    const p = { id: (T.pid = (T.pid || 0) + 1), name: genName(country), pos, age, ovr, pot, fit: ri(88, 100), mor: ri(55, 72), form: [], yrs: ri(1, 4), wage: wageOf(ovr),
      apps: 0, g: 0, a: 0, rs: 0, motm: 0, inj: 0, listed: false, tot: { apps: 0, g: 0, a: 0 }, joined: T.season || 1 };
    return p;
  }
  function genSquad(T, clubId) {
    const r = wc(T, clubId) ? wc(T, clubId).r : 55; const ct = countryOf(T, clubId);
    const plan = [['GK', [1, -6]], ['DF', [1, 0, -3, -5]], ['MF', [1, -1, -3, -6]], ['FW', [1, -1, -3, -6]]];
    const out = [];
    for (const [pos, offs] of plan) for (const o of offs) {
      const age = ri(18, 33);
      out.push(genPlayer(T, pos, r + o + gauss() * 2.2 - (age < 21 ? 2 : 0), age, ct));
    }
    // altyapıdan bir genç
    out.push(genPlayer(T, pick(['DF', 'MF', 'FW']), r - ri(8, 12), ri(16, 18), ct));
    return out;
  }
  function formAvg(p) { const f = p.form || []; return f.length ? f.reduce((a, b) => a + b, 0) / f.length : null; }
  function posPen(pp, slot) {
    if (pp === slot) return 0;
    if (pp === 'GK' || slot === 'GK') return slot === 'GK' ? 22 : 18;
    const o = { DF: 0, MF: 1, FW: 2 }; return Math.abs(o[pp] - o[slot]) === 1 ? 3 : 7;
  }
  function condAdj(p) {
    let a = -Math.max(0, 72 - p.fit) * 0.22 + (p.mor - 55) * 0.04;
    const f = formAvg(p); if (f != null) a += clamp((f - 6.6) * 1.2, -1.5, 1.5);
    return a;
  }
  function eff(p, slot) { return p.ovr - posPen(p.pos, slot) + condAdj(p); }
  const pById = (T, id) => (T.squad || []).find(p => p.id === id);

  // ---------------------------------------------------------------- diziliş & güç
  function formsFor(fmt) { return FORMS[fmt] || FORMS[5]; }
  function formOf(T, fmt) { const L = (T.lu || {})[fmt]; const fs = formsFor(fmt); return fs.find(f => L && f.id === L.f) || fs[0]; }
  function autoPick(T, fmt, form, keep) {
    const slots = form.s; const ids = new Array(slots.length).fill(null);
    const used = new Set();
    const avail = (T.squad || []).filter(p => !p.inj);
    if (keep) keep.forEach((id, i) => { const p = id != null && avail.find(x => x.id === id); if (p && i < ids.length && !used.has(p.id)) { ids[i] = p.id; used.add(p.id); } });
    const order = slots.map((s, i) => i).sort((a, b) => ['GK', 'DF', 'FW', 'MF'].indexOf(slots[a]) - ['GK', 'DF', 'FW', 'MF'].indexOf(slots[b]));
    for (const i of order) {
      if (ids[i] != null) continue;
      let best = null, bv = -1e9;
      for (const p of avail) { if (used.has(p.id)) continue; const v = eff(p, slots[i]); if (v > bv) { bv = v; best = p; } }
      if (!best) { for (const p of (T.squad || [])) if (!used.has(p.id)) { best = p; break; } }
      if (best) { ids[i] = best.id; used.add(best.id); }
    }
    return ids;
  }
  // geçerli ilk 11'i döndür (sakat/ayrılan oyuncuları otomatik doldurur)
  function lineup(T, fmt) {
    T.lu = T.lu || {};
    const form = formOf(T, fmt);
    const L = T.lu[fmt] = T.lu[fmt] || { f: form.id, ids: [] };
    L.f = form.id;
    let ids = (L.ids || []).slice(0, form.s.length);
    while (ids.length < form.s.length) ids.push(null);
    const seen = new Set();
    ids = ids.map(id => { const p = id != null && pById(T, id); if (!p || p.inj || seen.has(id)) return null; seen.add(id); return id; });
    if (ids.some(x => x == null)) ids = autoPick(T, fmt, form, ids);
    L.ids = ids;
    return { form, ids, players: ids.map(id => pById(T, id)).filter(Boolean) };
  }
  function myStrength(T, fmt) {
    const lu = lineup(T, fmt);
    if (!lu.players.length) return { r: 45, effs: [], lu };
    const effs = lu.ids.map((id, i) => { const p = pById(T, id); return p ? eff(p, lu.form.s[i]) : 35; });
    const r = effs.reduce((a, b) => a + b, 0) / effs.length;
    return { r: r1(r), effs, lu };
  }
  function squadBase(T) { const s = (T.squad || []).map(p => p.ovr).sort((a, b) => b - a).slice(0, 5); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : 50; }

  // ---------------------------------------------------------------- maç motoru (simülasyon)
  function lam(a, b, fmt) { const base = fmt <= 3 ? 1.55 : fmt === 4 ? 1.45 : 1.35; return base * Math.exp((a - b) / 15); }
  function matchLams(T, fx, side) {
    // side: benim tarafım (0/1) ya da null (iki AI)
    const fmt = fx.fmt;
    let hr = fx.h === T.club ? null : rating(T, fx.h), ar = fx.a === T.club ? null : rating(T, fx.a);
    let mh = 1, ma = 1;
    if (side != null) {
      const st = myStrength(T, fmt), tac = T.tac || { m: 'den', p: 'orta', t: 'normal' };
      const M = TAC.m[tac.m] || TAC.m.den, P = TAC.p[tac.p] || TAC.p.orta, Tm = TAC.t[tac.t] || TAC.t.normal;
      const my = st.r + (P.r || 0), opp = side === 0 ? ar : hr;
      let a = st.lu.form.a * M.a * Tm.l, d = st.lu.form.d * M.d * Tm.l;
      if (tac.m === 'sav' && my < opp - 3) d *= 0.9;
      if (tac.m === 'huc' && my > opp + 3) a *= 1.06;
      if (side === 0) { hr = my; mh = a; ma = d; } else { ar = my; ma = a; mh = d; }
    }
    return { hr, ar, lh: (lam(hr, ar, fmt) + 0.12) * mh, la: lam(ar, hr, fmt) * ma };
  }
  function simLams(L, allowDraw, hr, ar) {
    const s = [poisson(L.lh), poisson(L.la)]; let et = false;
    if (!allowDraw && s[0] === s[1]) { const ph = 1 / (1 + Math.exp(-((L.lh - L.la) * 6 + 0.25))); s[rnd() < ph ? 0 : 1]++; et = true; }
    return { score: s, winner: s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : -1, et };
  }
  function simAI(T, h, a, allowDraw, fmt) { return simLams(matchLams(T, { h, a, fmt }, null), allowDraw); }
  function pmf(l, k) { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; }
  function probs(L) {
    let w = 0, d = 0, l = 0;
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const p = pmf(L.lh, i) * pmf(L.la, j); if (i > j) w += p; else if (i === j) d += p; else l += p; }
    const t = w + d + l || 1; return { h: w / t, d: d / t, a: l / t };
  }

  // ---------------------------------------------------------------- dünya / sezon
  function roundRobin(ids) {
    const a = ids.slice(); if (a.length % 2) a.push(null);
    const n = a.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) { let h = a[i], w = a[n - 1 - i]; if ((r + i) % 2) { const t = h; h = w; w = t; } if (h && w) pairs.push([h, w]); }
      rounds.push(pairs); a.splice(1, 0, a.pop());
    }
    return rounds.concat(rounds.map(rd => rd.map(([h, w]) => [w, h])));
  }
  const emptyRow = () => ({ p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });
  function addRow(tab, h, a, gh, ga) {
    const H = tab[h], A = tab[a]; if (!H || !A) return;
    H.p++; A.p++; H.gf += gh; H.ga += ga; A.gf += ga; A.ga += gh;
    if (gh > ga) { H.w++; A.l++; H.pts += 3; H.form.push('G'); A.form.push('M'); }
    else if (gh < ga) { A.w++; H.l++; A.pts += 3; H.form.push('M'); A.form.push('G'); }
    else { H.d++; A.d++; H.pts++; A.pts++; H.form.push('B'); A.form.push('B'); }
    if (H.form.length > 5) H.form.shift(); if (A.form.length > 5) A.form.shift();
  }
  function sortIds(T, tab, ids) {
    return ids.slice().sort((a, b) => { const A = tab[a], B = tab[b]; return (B.pts - A.pts) || ((B.gf - B.ga) - (A.gf - A.ga)) || (B.gf - A.gf) || (rating(T, b) - rating(T, a)) || String(a).localeCompare(String(b)); });
  }
  function koName(left) { return left === 2 ? 'Final' : left === 4 ? 'Yarı Final' : left === 8 ? 'Çeyrek Final' : left === 16 ? 'Son 16' : 'Tur'; }
  const pairsOf = (a) => { const out = []; for (let i = 0; i + 1 < a.length; i += 2) out.push([a[i], a[i + 1]]); return out; };
  // kıta kupaları: Şampiyonlar Ligi 16 takımla E0'dan, Avrupa Ligi 8 takımla E1'den başlar (tek maçlık eleme)
  const euroList = (T) => T.w && T.w.euro ? ['ucl', 'uel'].map(k => T.w.euro[k]).filter(Boolean) : [];
  const myEuroM = (T) => euroList(T).find(o => o.all.includes(T.club)) || null;
  const finalOf = (cid, year) => { const f = (Cr.cupStatic ? Cr.cupStatic(cid) : (D().CUPS || []).find(c => c.id === cid) || {}).finals || []; let h = 0; for (const ch of cid + year) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return f.length ? f[h % f.length] : ''; };

  function newWorld(T) {
    const S = S0();
    T.w = { clubs: {}, lastStand: {}, cal: MCAL.slice(), week: 0, L: {}, cups: {}, euro: null };
    for (const id in S.clubs) T.w.clubs[id] = { r: S.clubs[id].r, l: S.clubs[id].l };
    for (const lid in (S.lastStand || {})) T.w.lastStand[lid] = (S.lastStand[lid] || []).slice();
  }
  function buildSeason(T) {
    const w = T.w;
    w.L = {};
    for (const l of LGS()) {
      const ids = shuffle(leagueClubs(T, l.id)); const tab = {}; for (const id of ids) tab[id] = emptyRow();
      w.L[l.id] = { fix: roundRobin(ids), tab, res: {} };
    }
    w.cups = {};
    for (const c of (D().CUPS || [])) {
      if (c.euro) continue;
      let teams = []; for (const lid of (c.leagues || [])) teams = teams.concat(leagueClubs(T, lid));
      teams.sort((a, b) => rating(T, b) - rating(T, a));
      let n = 1; while (n * 2 <= teams.length && n < 16) n *= 2;
      if (n < 2) continue;
      teams = teams.slice(0, n);
      w.cups[c.id] = { alive: shuffle(teams), R: Math.round(Math.log2(n)), rounds: [], pend: null, winner: null, all: teams.slice() };
    }
    buildEuro(T);
    w.cal = MCAL.slice(); w.week = 0;
    T.ss = { w: 0, d: 0, l: 0, gf: 0, ga: 0, played: [], streak: 0, monthAw: 0, trophies: [], awards: [], cupOut: null, euroOut: null, startClub: T.club };
    for (const p of (T.squad || [])) { p.apps = 0; p.g = 0; p.a = 0; p.rs = 0; p.motm = 0; }
    T.warned = false;
    if (T.club) setObjective(T);
    prepWeek(T);
  }
  function euroSlotsM(T, order, i) { const base = Math.floor(16 / order.length); return { ucl: base + (i < 16 - base * order.length ? 1 : 0), uel: i < 2 ? 2 : 1 }; }
  function buildEuro(T) {
    const tier1 = LGS().filter(l => l.tier === 1);
    T.w.euro = { ucl: null, uel: null };
    if (!tier1.length || !(D().CUPS || []).some(c => c.euro)) return;
    const avg = (lid) => { const ids = leagueClubs(T, lid); return ids.reduce((a, id) => a + rating(T, id), 0) / Math.max(1, ids.length); };
    const order = tier1.slice().sort((a, b) => avg(b.id) - avg(a.id));
    const ucl = [], uel = [], year = yearStart(T) + 1;
    order.forEach((l, i) => {
      const ls = T.w.lastStand[l.id];
      const st = ls && ls.length && ls.every(id => wc(T, id) && wc(T, id).l === l.id) ? ls : leagueClubs(T, l.id).sort((a, b) => rating(T, b) - rating(T, a));
      const q = euroSlotsM(T, order, i);
      ucl.push(...st.slice(0, q.ucl)); uel.push(...st.slice(q.ucl, q.ucl + q.uel));
    });
    const mk = (id, teams, start) => ({ id, alive: shuffle(teams), all: teams.slice(), rounds: [], pend: null, winner: null, R: Math.round(Math.log2(teams.length)), start, stadium: finalOf(id, year) });
    T.w.euro.ucl = mk('ucl', ucl.slice(0, 16), 0);
    if ((D().CUPS || []).some(c => c.id === 'uel') && uel.length >= 8) T.w.euro.uel = mk('uel', uel.slice(0, 8), 1);
  }
  function prepWeek(T) {
    const e = entry(T); if (!e) return;
    if (e.k === 'C') for (const cid in T.w.cups) {
      const cup = T.w.cups[cid]; const r = e.n - (4 - cup.R);
      cup.pend = (r >= 0 && r < cup.R && !cup.winner && cup.alive.length > 1) ? pairsOf(shuffle(cup.alive)) : null;
    }
    if (e.k === 'E') for (const eu of euroList(T)) eu.pend = !eu.winner && e.n >= (eu.start || 0) && eu.alive.length > 1 ? pairsOf(e.n === (eu.start || 0) ? eu.alive : shuffle(eu.alive)) : null;
    if (e.k === 'pre' || e.k === 'win') openWindow(T);
  }
  function myFixture(T) {
    const e = entry(T); const me = T.club; if (!e || !me) return null;
    if (e.k === 'L') {
      const lid = leagueOf(T, me); const L = T.w.L[lid]; if (!L) return null;
      const pr = (L.fix[e.n] || []).find(p => p[0] === me || p[1] === me);
      if (pr) return { comp: 'league', cid: lid, compName: lName(lid), round: (e.n + 1) + '. Hafta', h: pr[0], a: pr[1], allowDraw: true, fmt: lgOf(lid).fmt || 5 };
    }
    if (e.k === 'C') for (const cid in T.w.cups) {
      const cup = T.w.cups[cid]; if (!cup.pend) continue;
      const pr = cup.pend.find(p => p[0] === me || p[1] === me);
      if (pr) return { comp: 'cup', cid, compName: Cr.cupName(cid), round: koName(cup.alive.length), h: pr[0], a: pr[1], allowDraw: false, fmt: 5 };
    }
    if (e.k === 'E') for (const eu of euroList(T)) {
      const pr = eu.pend && eu.pend.find(p => p[0] === me || p[1] === me); if (!pr) continue;
      const fin = eu.alive.length === 2;
      return { comp: 'euro', cid: eu.id, compName: Cr.cupName(eu.id), round: koName(eu.alive.length), h: pr[0], a: pr[1], allowDraw: false, fmt: 5, neutral: fin, stadium: fin ? eu.stadium : '' };
    }
    return null;
  }
  function recordResult(T, fx, gh, ga, winner) {
    if (fx.comp === 'league') { const L = T.w.L[fx.cid]; addRow(L.tab, fx.h, fx.a, gh, ga); const n = entry(T).n; (L.res[n] = L.res[n] || []).push([fx.h, fx.a, gh, ga]); return; }
    const o = fx.comp === 'cup' ? T.w.cups[fx.cid] : T.w.euro && T.w.euro[fx.cid === 'elite' ? 'ucl' : fx.cid]; if (!o) return;
    (o.cur = o.cur || []).push([fx.h, fx.a, gh, ga, winner === 0 ? fx.h : fx.a]);
  }
  function simulateWeek(T, myFx) {
    const e = entry(T);
    const skip = (h, a) => myFx && myFx.h === h && myFx.a === a;
    if (e.k === 'L') {
      for (const lid in T.w.L) {
        const L = T.w.L[lid], fmt = lgOf(lid).fmt || 5;
        for (const [h, a] of (L.fix[e.n] || [])) {
          if (skip(h, a)) continue;
          const s = simAI(T, h, a, true, fmt);
          addRow(L.tab, h, a, s.score[0], s.score[1]); (L.res[e.n] = L.res[e.n] || []).push([h, a, s.score[0], s.score[1]]);
        }
      }
    }
    const ko = (o, cid, isEuro) => {
      if (!o || !o.pend) return;
      const res = o.cur || [];
      for (const [h, a] of o.pend) { if (skip(h, a)) continue; const s = simAI(T, h, a, false, 5); res.push([h, a, s.score[0], s.score[1], s.winner === 0 ? h : a]); }
      o.rounds.push({ name: koName(o.alive.length), res });
      if (T.club && o.all.includes(T.club) && o.alive.includes(T.club)) {
        const mine = res.find(r => r[0] === T.club || r[1] === T.club);
        if (mine && mine[4] !== T.club) { if (isEuro) T.ss.euroOut = koName(o.alive.length); else T.ss.cupOut = koName(o.alive.length); }
      }
      o.alive = res.map(r => r[4]); o.cur = null; o.pend = null;
      if (o.alive.length === 1) {
        o.winner = o.alive[0]; cupWon(T, isEuro ? o.id : cid, o.winner, isEuro);
        if (isEuro && o.winner !== T.club) { const f = res[0], ru = f[4] === f[0] ? f[1] : f[0]; news(T, `${Cr.cupName(o.id)} şampiyonu ${cName(o.winner)}`, `Finalde ${cName(o.winner)}, ${cName(ru)} karşısında ${f[4] === f[0] ? f[2] + '-' + f[3] : f[3] + '-' + f[2]} kazandı.${o.stadium ? ' Final: ' + o.stadium : ''}`, '🏆'); }
      }
    };
    if (e.k === 'C') for (const cid in T.w.cups) ko(T.w.cups[cid], cid, false);
    if (e.k === 'E') for (const eu of euroList(T)) ko(eu, null, true);
  }
  function tierW(T, lid) { const l = lgOf(lid); return l.country !== 'TR' ? 1.2 : [0, 1, 0.7, 0.5, 0.35, 0.25][l.tier] || 0.25; }
  function addTrophy(T, name, kind) {
    const t = { name, kind, year: yearStart(T) + 1, season: T.season, club: T.club, clubName: cName(T.club) };
    T.trophies.push(t); T.ss.trophies.push(name);
  }
  function cupWon(T, cid, winner, isEuro) {
    if (!T.club || winner !== T.club) return;
    const uel = cid === 'uel';
    addTrophy(T, Cr.cupName(cid), isEuro ? (uel ? 'uel' : 'ucl') : 'cup');
    T.rep = clamp(T.rep + (isEuro ? (uel ? 7 : 12) : 4 * tierW(T, leagueOf(T, T.club)) + 2), 0, 100);
    T.board = clamp(T.board + (isEuro ? (uel ? 18 : 25) : 12), 0, 100); T.fans = clamp(T.fans + 12, 0, 100);
    T.budget += Math.round(budgetBase(rating(T, T.club)) * (isEuro ? (uel ? 0.35 : 0.6) : 0.25));
    news(T, `${Cr.cupName(cid)} bizim!`, `${cName(T.club)}, ${Cr.cupName(cid)} şampiyonu oldu! ${T.name} kupayı havaya kaldırırken tribünler yıkılıyordu.`, '🏆');
  }

  // ---------------------------------------------------------------- finans & hedefler
  function budgetBase(r) { return Math.round(60000 * Math.pow(1.13, r - 45) / 1000) * 1000; }
  function mgrWage(r) { return Math.max(40, Math.round(70 * Math.pow(1.12, r - 40) / 5) * 5); }
  function expectedPos(T, id) {
    const lid = leagueOf(T, id); const ids = leagueClubs(T, lid).sort((a, b) => rating(T, b) - rating(T, a));
    return Math.max(1, ids.indexOf(id) + 1);
  }
  function objectiveFor(T, id, relax) {
    const lid = leagueOf(T, id), L = lgOf(lid), n = leagueClubs(T, lid).length || 8;
    let ex = expectedPos(T, id) + (relax || 0);
    ex = clamp(ex, 1, n);
    let target, text;
    if (ex <= 1) { target = 1; text = 'Şampiyonluk'; }
    else if (L.up && L.tier > 1 && ex <= L.up + 1) { target = L.up; text = `Yükselme (ilk ${L.up})`; }
    else if (ex <= 2) { target = 2; text = 'İlk 2'; }
    else if (ex <= 4) { target = Math.min(n, ex + 1 <= 3 ? 3 : 4); text = `İlk ${target}`; }
    else if (L.down && ex >= n - L.down - 1) { target = n - L.down; text = 'Ligde kalmak'; }
    else { target = Math.min(n - 1, ex + 1); text = `İlk ${target}`; }
    return { target, text, exp: ex, lid };
  }
  function setObjective(T, relax) {
    const o = objectiveFor(T, T.club, relax);
    const cupIn = Object.keys(T.w.cups).find(cid => T.w.cups[cid].all.includes(T.club));
    o.cup = cupIn ? (o.exp <= 2 ? 'Kupada final' : 'Kupada çeyrek final') : null;
    const me = myEuroM(T);
    o.euro = me ? (me.id === 'uel' ? 'Avrupa Ligi\'nde tur atlamak' : 'Şampiyonlar Ligi\'nde tur atlamak') : null;
    T.obj = o;
  }
  function myPos(T, any) { if (!T.club) return null; const lid = leagueOf(T, T.club); const L = T.w.L[lid]; if (!L || !L.tab[T.club] || (!any && !L.tab[T.club].p)) return null; return sortIds(T, L.tab, Object.keys(L.tab)).indexOf(T.club) + 1; }
  function posTxt(T) { const p = myPos(T); return p ? p + '.' : '-'; }
  function boardLabel(b) { return b >= 75 ? 'Tam destek' : b >= 55 ? 'Güvende' : b >= 35 ? 'Sorgulanıyor' : b >= 20 ? 'Tehlikede' : 'Kovulmanın eşiğinde'; }

  // ---------------------------------------------------------------- transfer piyasası
  function openWindow(T) {
    T.bids = [];
    if (!T.club) { T.market = []; return; }
    T.market = genMarket(T, 14);
    // yıldızlarımıza istenmeyen teklifler
    const stars = T.squad.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 4);
    for (const p of stars) if (rnd() < 0.22) addBid(T, p, 1.1 + rnd() * 0.5, true);
    for (const p of T.squad) if (p.listed && rnd() < 0.75) addBid(T, p, 0.75 + rnd() * 0.4);
    if (T.bids.length) news(T, 'Oyuncularımıza teklif var', T.bids.map(b => `• ${b.club ? cName(b.club) : 'Bir kulüp'}: ${pById(T, b.pid) ? pById(T, b.pid).name : ''} için ${money(b.fee)}`).join('\n'), '📨');
  }
  function genMarket(T, n) {
    const myR = squadBase(T); const out = [];
    const clubs = Object.keys(T.w.clubs).filter(id => id !== T.club);
    for (let i = 0; i < n; i++) {
      const ovr = Math.round(clamp(myR - 7 + rnd() * 14 + (i < 2 ? 4 : 0), 35, 92));
      const from = wpick(clubs, id => Math.exp(-Math.abs(T.w.clubs[id].r - ovr) / 5)) || pick(clubs);
      const age = i % 4 === 0 ? ri(17, 21) : ri(21, 32);
      const pos = pick(['GK', 'DF', 'DF', 'MF', 'MF', 'FW', 'FW']);
      const p = genPlayer(T, pos, ovr, age, countryOf(T, from));
      p.club = from; p.val = valueOf(p); p.ask = Math.round(p.val * (1.05 + rnd() * 0.35) / 1000) * 1000; p.wage = Math.round(wageOf(p.ovr) * (1 + rnd() * 0.2) / 5) * 5; p.neg = false;
      out.push(p);
    }
    return out.sort((a, b) => b.ovr - a.ovr);
  }
  function addBid(T, p, mult, unsolicited) {
    if (T.bids.some(b => b.pid === p.id)) return null;
    const cands = Object.keys(T.w.clubs).filter(id => id !== T.club && Math.abs(T.w.clubs[id].r - p.ovr) < 8);
    const club = pick(cands.length ? cands : Object.keys(T.w.clubs).filter(id => id !== T.club));
    const b = { id: (T.bidN = (T.bidN || 0) + 1), pid: p.id, club, fee: Math.round(valueOf(p) * mult / 1000) * 1000, uns: !!unsolicited };
    T.bids.push(b); return b;
  }
  function wageBill(T) { return (T.squad || []).reduce((a, p) => a + p.wage, 0); }
  function canTransfer(T) { return windowOpen(T) && !!T.club; }
  function buy(T, mid, discount) {
    const p = (T.market || []).find(x => x.id === mid); if (!p) return { ok: false, msg: 'Oyuncu artık piyasada değil.' };
    if (!canTransfer(T)) return { ok: false, msg: 'Transfer dönemi kapalı.' };
    if (T.squad.length >= 18) return { ok: false, msg: 'Kadro dolu (en fazla 18 oyuncu). Önce birini sat ya da serbest bırak.' };
    const fee = discount ? p.offer : p.ask;
    if (fee > T.budget) return { ok: false, msg: `Bütçe yetmiyor: ${money(fee)} gerekli, elinde ${money(T.budget)}.` };
    if (wageBill(T) + p.wage > T.wageCap) return { ok: false, msg: `Maaş tavanı aşılıyor (${money(T.wageCap)}/hf). Yüksek maaşlı birini gönder.` };
    // oyuncu ikna: büyük yıldızlar küçük kulübe gelmek istemez
    const myR = rating(T, T.club);
    const gap = p.ovr - myR - (T.rep / 12);
    if (gap > 6 && rnd() < clamp((gap - 6) / 10, 0, 0.8)) { T.market = T.market.filter(x => x.id !== mid); return { ok: false, msg: `${p.name}, projeye ikna olmadı: “Daha büyük bir kulüpte oynamak istiyorum.”` }; }
    T.budget -= fee;
    T.market = T.market.filter(x => x.id !== mid);
    const np = Object.assign({}, p); delete np.club; delete np.val; delete np.ask; delete np.neg; delete np.offer;
    np.yrs = ri(2, 4); np.mor = ri(65, 80); np.joined = T.season; np.form = []; np.apps = 0; np.g = 0; np.a = 0; np.rs = 0; np.motm = 0; np.tot = { apps: 0, g: 0, a: 0 }; np.listed = false;
    T.squad.push(np);
    T.spent = (T.spent || 0) + fee;
    news(T, `Transfer: ${np.name}`, `${cName(p.club)} forması giyen ${np.name} (${POSN[np.pos]}, ${np.ovr}) ${money(fee)} bonservisle ${cName(T.club)}'ye katıldı. ${np.yrs} yıllık imza.`, '✍️');
    save();
    return { ok: true, msg: `${np.name} artık bizim! (${money(fee)})` };
  }
  function haggle(T, mid) {
    const p = (T.market || []).find(x => x.id === mid); if (!p) return { ok: false, msg: 'Oyuncu artık piyasada değil.' };
    if (p.neg) return { ok: false, msg: 'Bu oyuncu için pazarlık hakkını kullandın.' };
    p.neg = true;
    const chance = clamp(0.45 + T.rep / 300, 0.3, 0.8);
    if (rnd() < chance) { p.offer = Math.round(p.ask * (0.78 + rnd() * 0.1) / 1000) * 1000; p.ask = p.offer; save(); return { ok: true, msg: `${cName(p.club)} indirimi kabul etti: yeni bedel ${money(p.ask)}.` }; }
    if (rnd() < 0.3) { T.market = T.market.filter(x => x.id !== mid); save(); return { ok: false, msg: `${cName(p.club)} pazarlığa kızdı ve masadan kalktı.` }; }
    p.ask = Math.round(p.ask * 1.05 / 1000) * 1000; save();
    return { ok: false, msg: `${cName(p.club)} geri adım atmadı, üstelik bedeli ${money(p.ask)}'e çıkardı.` };
  }
  function minSquad(T) { return Math.max(7, (T.club ? fmtOfClub(T, T.club) : 5) + 2); }
  function sellTo(T, bidId) {
    const b = (T.bids || []).find(x => x.id === bidId); if (!b) return { ok: false, msg: 'Teklif bulunamadı.' };
    const p = pById(T, b.pid); if (!p) { T.bids = T.bids.filter(x => x.id !== bidId); return { ok: false, msg: 'Oyuncu artık kadroda değil.' }; }
    if (!canTransfer(T)) return { ok: false, msg: 'Transfer dönemi kapalı.' };
    if (T.squad.length <= minSquad(T)) return { ok: false, msg: 'Kadro çok dar; daha fazla oyuncu satamazsın.' };
    T.squad = T.squad.filter(x => x.id !== p.id); T.budget += b.fee; T.earned = (T.earned || 0) + b.fee;
    T.bids = T.bids.filter(x => x.pid !== p.id);
    news(T, `${p.name} satıldı`, `${p.name}, ${money(b.fee)} karşılığında ${cName(b.club)}'ye transfer oldu. Bütçe: ${money(T.budget)}.`, '💶');
    save(); return { ok: true, msg: `${p.name} ${money(b.fee)}'ye satıldı.` };
  }
  function rejectBid(T, bidId) { T.bids = (T.bids || []).filter(x => x.id !== bidId); save(); return { ok: true, msg: 'Teklif reddedildi.' }; }
  function listPlayer(T, pid) {
    const p = pById(T, pid); if (!p) return { ok: false, msg: '' };
    p.listed = !p.listed;
    if (p.listed && canTransfer(T)) {
      let n = 0; if (rnd() < 0.8) { addBid(T, p, 0.72 + rnd() * 0.4); n++; } if (rnd() < 0.35) { const b = addBid(T, p, 0.85 + rnd() * 0.35); if (b) n++; }
      save(); return { ok: true, msg: n ? `${p.name} satış listesinde — teklif geldi!` : `${p.name} satış listesinde. Şimdilik ilgilenen yok.` };
    }
    save(); return { ok: true, msg: p.listed ? `${p.name} satış listesine kondu; transfer döneminde teklifler gelecek.` : `${p.name} satış listesinden çıkarıldı.` };
  }
  function releasePlayer(T, pid) {
    const p = pById(T, pid); if (!p) return { ok: false, msg: '' };
    if (T.squad.length <= minSquad(T)) return { ok: false, msg: 'Kadro çok dar; serbest bırakamazsın.' };
    const cost = Math.round(p.wage * 10 * Math.max(1, p.yrs) / 1000) * 1000;
    if (cost > T.budget) return { ok: false, msg: `Tazminat için bütçe yetmiyor (${money(cost)}).` };
    T.budget -= cost; T.squad = T.squad.filter(x => x.id !== pid); T.bids = (T.bids || []).filter(b => b.pid !== pid);
    news(T, `${p.name} ile yollar ayrıldı`, `Sözleşme karşılıklı feshedildi. Tazminat: ${money(cost)}.`, '📄');
    save(); return { ok: true, msg: `${p.name} serbest bırakıldı (${money(cost)} tazminat).` };
  }
  function renewPlayer(T, pid) {
    const p = pById(T, pid); if (!p) return { ok: false, msg: '' };
    if (p.yrs >= 3) return { ok: false, msg: 'Sözleşmesi zaten uzun.' };
    if (p.renewTried === T.season) return { ok: false, msg: 'Bu sezon zaten görüştünüz.' };
    p.renewTried = T.season;
    if (p.mor < 40 && rnd() < 0.55) return { ok: false, msg: `${p.name} masadan kalktı: “Burada mutlu değilim.”` };
    const nw = Math.round(Math.max(p.wage * (1.08 + rnd() * 0.17), wageOf(p.ovr)) / 5) * 5;
    if (wageBill(T) - p.wage + nw > T.wageCap * 1.08) return { ok: false, msg: `${p.name} haftalık ${money(nw)} istiyor; maaş tavanı izin vermiyor.` };
    p.wage = nw; p.yrs = ri(2, 4); p.mor = clamp(p.mor + 8, 0, 100);
    save(); return { ok: true, msg: `${p.name} ${p.yrs} yıllık yeni sözleşme imzaladı (haftalık ${money(nw)}).` };
  }

  // ---------------------------------------------------------------- iş teklifleri
  function jobTarget(T) { return 47 + T.rep * 0.42; }
  function mkJob(T, id, note, kind) {
    const r = T.w.clubs[id].r;
    const o = objectiveFor(T, id, kind === 'mid' ? 1 : 0);
    return { id: (T.jobN = (T.jobN || 0) + 1), club: id, years: kind === 'renew' ? ri(2, 3) : ri(2, 3), wage: mgrWage(r), budget: budgetBase(r), obj: o.text, note: note || '', kind: kind || 'job', season: T.season };
  }
  function genJobOffers(T, n, opt) {
    opt = opt || {};
    const t = jobTarget(T) + (opt.boost || 0);
    const taken = new Set((T.offers || []).map(o => o.club));
    let cands = Object.keys(T.w.clubs).filter(id => {
      if (id === T.club || taken.has(id)) return false;
      if (T.sackedBy && T.sackedBy[id] && T.season - T.sackedBy[id] < 3) return false;
      const r = T.w.clubs[id].r, L = lgOf(T.w.clubs[id].l);
      if (r > t + 3 || r < t - 13) return false;
      if (L.country !== 'TR' && T.rep < 58) return false;
      return true;
    });
    const out = [];
    if (opt.former) {
      const fid = opt.former;
      if (wc(T, fid) && fid !== T.club && !taken.has(fid) && T.w.clubs[fid].r <= t + 8 && (opt.legend >= 3 || rnd() < 0.72)) {
        out.push(mkJob(T, fid, 'Eski kulübün seni yuvaya çağırıyor', opt.kind)); cands = cands.filter(x => x !== fid);
      }
    }
    while (out.length < n && cands.length) {
      const c = wpick(cands, id => Math.exp(-Math.abs(T.w.clubs[id].r - t) / 4) * (1 + ((Cr.club(id) || {}).prestige || 1) * 0.12));
      if (!c) break; out.push(mkJob(T, c, '', opt.kind)); cands = cands.filter(x => x !== c);
    }
    if (!out.length && opt.ensure) {
      const ids = Object.keys(T.w.clubs).filter(id => id !== T.club && lgOf(T.w.clubs[id].l).country === 'TR').sort((a, b) => Math.abs(T.w.clubs[a].r - (t - 4)) - Math.abs(T.w.clubs[b].r - (t - 4)));
      if (ids[0]) out.push(mkJob(T, ids[0], 'Son dakika: bu kulüp seni çok istiyor', opt.kind));
    }
    T.offers = (T.offers || []).concat(out);
    return out;
  }

  // ---------------------------------------------------------------- başla / işe gir / ayrıl
  function canStart() { const S = S0(); return !!S && S.phase === 'retired'; }
  function start() {
    const T = cur(); const S = S0(); if (!T || !S) return { ok: false, msg: 'Kariyer yok.' };
    if (S.phase !== 'retired') return { ok: false, msg: 'Önce futbolu bırakmalısın.' };
    if (T.on) return { ok: true, msg: 'Zaten teknik direktörsün.' };
    const sum = Cr.careerSummary();
    const lv = Cr.legendInfo().lv;
    Object.assign(T, { v: 1, on: true, done: false, name: S.p.name, age0: Math.floor(S.p.age), y0: Cr.START_YEAR + S.season, season: 1, legend: sum.legend, lv,
      rep: clamp(Cr.LEGEND_TIERS[lv].coachRep + (S.p.fame || 0) * 0.08, 0, 80), club: null, contract: null, board: 60, fans: 60, budget: 0, wageCap: 0,
      squad: [], lu: {}, tac: { m: 'den', p: 'orta', t: 'normal' }, tot: { w: 0, d: 0, l: 0, gf: 0, ga: 0 }, hist: [], trophies: [], awards: [], news: [], offers: [], market: [], bids: [],
      cer: null, opt: { time: (S.opt && S.opt.matchTime) || 180 }, clubs: [], sacked: 0, money: 0, pid: 0, former: (S.retiredAt && S.retiredAt.club) || S.prevClub || null });
    newWorld(T); buildSeason(T);
    genJobOffers(T, 3, { former: T.former, legend: lv, ensure: true });
    if (T.offers.length < 2) genJobOffers(T, 2 - T.offers.length, { ensure: true, boost: -4 });
    news(T, 'Yeni bir yolculuk', `${T.name}, kramponlarını astıktan sonra teknik direktörlük lisansını aldı. Telefon çalmaya başladı: ${T.offers.length} kulüp görüşmek istiyor.`, '📋');
    save();
    return { ok: true, msg: 'Teknik direktörlük kariyerin başladı!' };
  }
  function acceptJob(jid) {
    const T = cur(); if (!T || !T.on) return { ok: false, msg: '' };
    const o = (T.offers || []).find(x => x.id === jid); if (!o) return { ok: false, msg: 'Teklif bulunamadı.' };
    if (T.club && T.club !== o.club) leaveClub(T, 'move');
    const fresh = T.club !== o.club;
    const e0 = entry(T); const objPre = fresh ? objectiveFor(T, o.club, e0 && e0.k !== 'pre' ? 1 : 0) : null;
    T.club = o.club;
    T.contract = { years: o.years, wage: o.wage, since: T.season };
    if (fresh) {
      T.squad = genSquad(T, o.club); T.lu = {}; T.board = 60; T.fans = clamp(55 + T.rep / 5, 0, 90);
      T.budget = o.budget; T.wageCap = Math.round(wageBill(T) * 1.18 / 5) * 5; T.clubs.push({ id: o.club, from: T.season });
      setObjective(T, e0 && e0.k !== 'pre' ? 1 : 0);
      if (objPre) { T.obj.target = objPre.target; T.obj.text = objPre.text; T.obj.exp = objPre.exp; }
      if (windowOpen(T)) T.market = genMarket(T, 14);
      T.ss.startClub = T.ss.startClub || o.club;
      news(T, `Yeni kulübün: ${cName(o.club)}`, tx('hire', { t: T.name, c: cName(o.club) }) + `\n\nHedef: ${T.obj.text}. Bütçe: ${money(T.budget)}. Sözleşme: ${o.years} yıl.`, '🤝');
    } else news(T, 'Sözleşme uzatıldı', `${cName(o.club)} ile ${o.years} yıllık yeni sözleşme imzalandı.`, '📄');
    T.offers = [];
    save();
    return { ok: true, msg: fresh ? `${cName(o.club)} ile anlaştın!` : 'Sözleşme uzatıldı.' };
  }
  function declineJob(jid) { const T = cur(); if (!T) return { ok: false }; T.offers = (T.offers || []).filter(x => x.id !== jid); save(); return { ok: true, msg: 'Teklif geri çevrildi.' }; }
  function leaveClub(T, why) {
    if (!T.club) return;
    const id = T.club;
    T.w.clubs[id].r = Math.round(clamp(myStrength(T, fmtOfClub(T, id)).r, 38, 93));
    closeHist(T, why);
    const cl = T.clubs.find(c => c.id === id && c.to == null); if (cl) cl.to = T.season;
    T.club = null; T.contract = null; T.squad = []; T.lu = {}; T.market = []; T.bids = []; T.budget = 0; T.wageCap = 0;
  }
  function closeHist(T, why) {
    if (!T.club || !T.ss || (T.ss.w + T.ss.d + T.ss.l) === 0) return null;
    const h = { season: T.season, year: yearStart(T), club: T.club, league: leagueOf(T, T.club), w: T.ss.w, d: T.ss.d, l: T.ss.l, gf: T.ss.gf, ga: T.ss.ga, pos: myPos(T, true), obj: T.obj ? T.obj.text : '', met: null, trophies: T.ss.trophies.slice(), note: why === 'sack' ? 'Kovuldu' : why === 'move' ? 'Ayrıldı' : why === 'quit' ? 'Bıraktı' : '' };
    T.hist.push(h);
    T.ss.w = 0; T.ss.d = 0; T.ss.l = 0; T.ss.gf = 0; T.ss.ga = 0; T.ss.trophies = [];
    return h;
  }
  function sack(T, why) {
    const club = T.club;
    T.sackedBy = T.sackedBy || {}; T.sackedBy[club] = T.season;
    T.sacked++; T.rep = clamp(T.rep - 6, 0, 100);
    news(T, 'Görevine son verildi', tx('sack', { t: T.name, c: cName(club) }) + (why ? `\n\n${why}` : ''), '🚪');
    leaveClub(T, 'sack');
    T.offers = [];
    if (rnd() < 0.5) genJobOffers(T, 1, { boost: -6 });
  }
  function retireMgr() {
    const T = cur(); if (!T || !T.on || T.done) return { ok: false, msg: '' };
    if (T.club) leaveClub(T, 'quit');
    T.done = true; T.offers = []; T.cer = null;
    news(T, 'Kulübeye veda', `${T.name}, teknik direktörlük kariyerini noktaladı. ${T.trophies.length} kupa, ${T.tot.w} galibiyet.`, '👋');
    save(); return { ok: true, msg: 'Teknik direktörlük kariyerin sona erdi.' };
  }

  // ---------------------------------------------------------------- hafta akışı
  function upcoming() {
    const T = cur(); if (!T || !T.on || T.done || !T.w) return null;
    const e = entry(T); if (!e) return null;
    const fx = myFixture(T);
    const u = { i: T.w.week, kind: e.k, label: weekLabel(T), fx, window: windowOpen(T),
      kindName: { pre: 'Hazırlık Kampı · Yaz Transfer Dönemi', win: 'Devre Arası · Kış Transfer Dönemi', end: 'Sezon Sonu', L: 'Lig Haftası', C: 'Kupa Haftası', E: 'Avrupa Haftası' }[e.k] || '' };
    if (fx) {
      u.side = fx.h === T.club ? 0 : 1; u.home = clubObj(T, fx.h); u.away = clubObj(T, fx.a); u.opp = u.side === 0 ? u.away : u.home;
      u.compName = fx.compName; u.round = fx.round; u.fmt = fx.fmt; u.allowDraw = fx.allowDraw; u.title = fx.compName + ' · ' + fx.round;
      const L = matchLams(T, fx, u.side); const p = probs(L);
      u.p = u.side === 0 ? { w: p.h, d: p.d, l: p.a } : { w: p.a, d: p.d, l: p.h };
      u.derby = u.home.city && u.home.city === u.away.city;
    }
    return u;
  }
  // tek hafta: appRes = App sonucu (izlenen maç) ya da null (simüle)
  function week(appRes) {
    const T = cur(); if (!T || !T.on || T.done || T.cer) return null;
    const e = entry(T); if (!e) return null;
    const rep = { kind: e.k, label: weekLabel(T), match: null, news: [], cer: null, sacked: false };
    if (e.k === 'end') { rep.cer = seasonEnd(T); save(); return rep; }
    const fx = myFixture(T);
    if (fx) rep.match = playMine(T, fx, appRes);
    simulateWeek(T, fx);
    weekly(T, rep);
    T.w.week++;
    prepWeek(T);
    save();
    return rep;
  }
  function advance(max) {
    const T = cur(); const reps = []; max = max || 30;
    for (let i = 0; i < max; i++) {
      if (!T || !T.on || T.done || T.cer) break;
      const u = upcoming(); if (!u) break;
      if (u.fx || u.kind === 'end') break;
      if (u.window && i > 0 && T.club) break;
      const r = week(null); if (!r) break; reps.push(r);
      if (r.sacked || (T.offers.length && !T.club)) break;
    }
    return reps;
  }
  function playMine(T, fx, appRes) {
    const side = fx.h === T.club ? 0 : 1;
    const st = myStrength(T, fx.fmt);
    const lu = st.lu;
    const L = matchLams(T, fx, side);
    const pr = probs(L); const pW = side === 0 ? pr.h : pr.a, pD = pr.d;
    let score, winner, et = false, simulated = true, scorers = [], assists = [];
    const k = lu.players.length;
    const watched = appRes && !appRes.abandoned && appRes.score;
    if (watched) {
      simulated = false;
      score = appRes.score.slice(0, 2).map(x => Math.max(0, x | 0));
      winner = appRes.winner != null ? appRes.winner : (score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1);
      if (!fx.allowDraw && winner !== 0 && winner !== 1) { const s = simLams({ lh: L.lh * 0.2, la: L.la * 0.2 }, false); score = [score[0] + s.score[0], score[1] + s.score[1]]; winner = s.winner; et = true; }
      if (!fx.allowDraw && score[0] === score[1]) et = true;
      const ex = appRes.ext && appRes.ext.cxmgr;
      if (ex && Array.isArray(ex.goals)) { for (const g of ex.goals) { if (g.k >= 0 && g.k < k) scorers.push(g.k); if (g.as >= 0 && g.as < k) assists.push(g.as); } }
    } else {
      const s = simLams(L, fx.allowDraw); score = s.score; winner = s.winner; et = s.et;
    }
    const gf = score[side], ga = score[1 - side];
    // atılmamış (izlenen maçta kayıt dışı kalan) goller rastgele dağıtılır
    const wGoal = (p, slot) => ({ FW: 0.5, MF: 0.28, DF: 0.13, GK: 0.01 }[slot] || 0.2) * Math.pow(1.05, p.ovr - 60);
    const wAst = (p, slot) => ({ FW: 0.3, MF: 0.42, DF: 0.2, GK: 0.03 }[slot] || 0.2) * Math.pow(1.04, p.ovr - 60);
    const idxs = lu.players.map((_, i) => i);
    while (scorers.length < gf && k) { const i = wpick(idxs, j => wGoal(lu.players[j], lu.form.s[j])); scorers.push(i == null ? 0 : i); if (rnd() < 0.62 && assists.length < gf) { const a = wpick(idxs.filter(j => j !== i), j => wAst(lu.players[j], lu.form.s[j])); if (a != null) assists.push(a); } }
    scorers = scorers.slice(0, gf);
    const outcome = winner === side ? 1 : winner === 1 - side ? -1 : 0;
    recordResult(T, fx, score[0], score[1], winner);
    // oyuncu notları
    const P = TAC.p[T.tac.p] || TAC.p.orta, Tm = TAC.t[T.tac.t] || TAC.t.normal;
    const rows = lu.players.map((p, i) => {
      const g = scorers.filter(x => x === i).length, a = assists.filter(x => x === i).length, slot = lu.form.s[i];
      let r = 6.3 + g * (slot === 'FW' ? 0.85 : 1.05) + a * 0.55 + outcome * 0.45 + (st.effs[i] - st.r) * 0.03 + gauss() * 0.45;
      if (slot === 'GK' || slot === 'DF') r += ga === 0 ? 0.7 : -Math.min(1.1, ga * 0.22);
      r = clamp(r1(r), 3.5, 10);
      return { id: p.id, name: p.name, pos: slot, r, g, a };
    });
    let motm = null; for (const x of rows) if (!motm || x.r > motm.r) motm = x;
    if (motm && outcome < 0 && rnd() < 0.5) motm = null;
    const injuries = [];
    for (const x of rows) {
      const p = pById(T, x.id); if (!p) continue;
      p.apps++; p.g += x.g; p.a += x.a; p.rs += x.r; p.tot.apps++; p.tot.g += x.g; p.tot.a += x.a;
      if (motm && motm.id === p.id) p.motm++;
      p.form.push(x.r); if (p.form.length > 5) p.form.shift();
      p.fit = clamp(p.fit - (13 + (P.fat || 0) + (Tm.fat || 0)) * (p.age > 31 ? 1.15 : 1), 10, 100);
      p.mor = clamp(p.mor + outcome * 4 + (x.r - 6.6) * 2, 0, 100);
      if (rnd() < 0.022 * (p.fit < 55 ? 1.7 : 1) * (p.age > 31 ? 1.3 : 1)) { p.inj = ri(1, 5); injuries.push({ name: p.name, w: p.inj }); }
    }
    const playing = new Set(rows.map(x => x.id));
    for (const p of T.squad) if (!playing.has(p.id)) {
      p.mor = clamp(p.mor + outcome * 1 - (!p.inj && p.ovr >= Math.min(...lu.players.map(q => q.ovr)) ? 2 : 0.5), 0, 100);
    }
    // istatistik
    const ss = T.ss; ss.gf += gf; ss.ga += ga; T.tot.gf += gf; T.tot.ga += ga;
    if (outcome > 0) { ss.w++; T.tot.w++; } else if (outcome < 0) { ss.l++; T.tot.l++; } else { ss.d++; T.tot.d++; }
    // yönetim & taraftar
    let dB;
    if (fx.comp === 'league') { const pts = outcome > 0 ? 3 : outcome === 0 ? 1 : 0; dB = (pts - (3 * pW + pD)) * 2.6; }
    else dB = outcome > 0 ? 1.5 + (1 - pW) * 3 : -(pW * 6);
    T.board = clamp(T.board + dB + (55 - T.board) * 0.02, 0, 100);
    T.fans = clamp(T.fans + dB * 1.3 + (fx.h === T.club ? outcome : 0), 0, 100);
    // lig serisi → ayın teknik direktörü
    if (fx.comp === 'league') {
      ss.streak = outcome > 0 ? ss.streak + 1 : 0;
      if (ss.streak > 0 && ss.streak % 4 === 0 && ss.monthAw < 2) {
        ss.monthAw++;
        const nm = `Ayın Teknik Direktörü · ${weekLabel(T).split(' · ')[0]}`;
        T.awards.push({ name: nm, detail: `${ss.streak} maçlık galibiyet serisi`, year: yearStart(T) + 1, season: T.season, club: T.club });
        ss.awards.push(nm); T.rep = clamp(T.rep + 1, 0, 100);
        news(T, 'Ayın Teknik Direktörü!', `${T.name}, ${ss.streak} maçlık galibiyet serisiyle ayın en iyisi seçildi.`, '🏅');
      }
    }
    const opp = side === 0 ? fx.a : fx.h;
    const v = { c: cName(T.club), o: cName(opp), s: `${score[0]}-${score[1]}`, t: T.name };
    const head = tx(outcome > 0 ? 'win' : outcome < 0 ? 'loss' : 'draw', v);
    const quote = pick(outcome > 0 ? TX.quoteW : outcome < 0 ? TX.quoteL : TX.quoteD);
    news(T, `${cName(fx.h)} ${score[0]}-${score[1]} ${cName(fx.a)}`, head + (injuries.length ? `\n\nSakatlık: ${injuries.map(x => `${x.name} (${x.w} hf)`).join(', ')}` : ''), outcome > 0 ? '✅' : outcome < 0 ? '❌' : '➖');
    const row = { i: T.w.week, comp: fx.comp, cid: fx.cid, compName: fx.compName, round: fx.round, h: fx.h, a: fx.a, gh: score[0], ga: score[1], et, sim: simulated, o: outcome };
    ss.played.push(row);
    return { fx, side, home: clubObj(T, fx.h), away: clubObj(T, fx.a), score, winner, outcome, et, simulated, rows, motm, injuries, boardDelta: r1(dB),
      scorers: scorers.map(i => lu.players[i] ? lu.players[i].name : '?'), quote, head, compName: fx.compName, round: fx.round, tac: Object.assign({}, T.tac), form: lu.form.id, p: { w: pW, d: pD } };
  }
  function weekly(T, rep) {
    if (T.club) {
      for (const p of T.squad) {
        p.fit = clamp(p.fit + 15 + (p.age < 25 ? 2 : 0), 0, 100);
        if (p.inj) { p.inj--; p.fit = Math.min(p.fit, 75); }
        p.mor = clamp(p.mor + (62 - p.mor) * 0.05, 0, 100);
      }
      T.money += T.contract ? T.contract.wage : 0;
      // AI kulüpler: lig gücüne çekim yok (sezon sonunda)
      const e = entry(T);
      // kovulma
      const lid = leagueOf(T, T.club); const L = T.w.L[lid]; const played = L && L.tab[T.club] ? L.tab[T.club].p : 0;
      if (played >= 5 && T.board < 12) { sack(T, 'Yönetim kurulu oybirliğiyle karar aldı.'); rep.sacked = true; return; }
      if (T.board < 30 && !T.warned) { T.warned = true; news(T, 'Yönetimden uyarı', tx('warn', {}), '⚠️'); }
      if (T.board > 45) T.warned = false;
      if (T.board > 82 && rnd() < 0.08) news(T, 'Yönetimden destek', tx('praise', {}), '👏');
      // pencere içinde liste oyuncularına teklif
      if (e && (e.k === 'pre' || e.k === 'win')) { /* pencere haftası biterken teklifler düşer */ T.bids = []; T.market = []; }
    } else {
      // işsiz: haftalık teklif şansı
      if (!T.offers.length && rnd() < 0.3) { const o = genJobOffers(T, 1, { boost: -3, kind: 'mid' }); if (o.length) news(T, 'Telefon çaldı', `${cName(o[0].club)} kulübesi boş ve seninle görüşmek istiyor.`, '📞'); }
    }
  }

  // ---------------------------------------------------------------- sezon sonu
  function seasonEnd(T) {
    const cer = { season: T.season, year: yearStart(T) + 1, club: T.club, champions: [], moves: [], trophies: [], awards: [], left: [], youth: [], offers: [], sacked: false, renew: null, prize: 0 };
    const stand = {};
    for (const l of LGS()) { const L = T.w.L[l.id]; if (!L) continue; const ids = sortIds(T, L.tab, Object.keys(L.tab)); stand[l.id] = ids; cer.champions.push({ league: l.id, club: ids[0] }); }
    const lid = T.club ? leagueOf(T, T.club) : null;
    if (T.club) {
      cer.league = lid; cer.pos = stand[lid].indexOf(T.club) + 1; cer.table = tableRows(T, lid);
      if (cer.pos === 1) {
        addTrophy(T, lName(lid) + ' Şampiyonluğu', 'league');
        T.rep = clamp(T.rep + 7 * tierW(T, lid) + 2, 0, 100); T.board = clamp(T.board + 15, 0, 100);
        news(T, `${lName(lid)} şampiyonu!`, `${cName(T.club)} şampiyon! ${T.name} omuzlarda taşındı.`, '🏆');
      }
      // hedef
      const o = T.obj || objectiveFor(T, T.club);
      cer.obj = o.text; cer.target = o.target; cer.exp = o.exp;
      cer.met = cer.pos <= o.target; cer.diff = o.target - cer.pos;
      const dB = cer.met ? 12 + cer.diff * 4 : -10 + cer.diff * 5;
      T.board = clamp(T.board + dB, 0, 100); cer.boardDelta = dB;
      T.rep = clamp(T.rep + (cer.met ? 2 + cer.diff * 1.5 : -3 + cer.diff) * tierW(T, lid) + (cer.met ? 1 : 0), 0, 100);
      // ödüller
      if (cer.pos === 1 || (cer.pos <= 3 && cer.pos <= o.exp - 3)) giveAward(T, cer, `Yılın Teknik Direktörü · ${lName(lid)}`, cer.pos === 1 ? 'Şampiyonluk' : `Beklenti ${o.exp}., bitiriş ${cer.pos}.`);
      const L = lgOf(lid);
      if (L.up && L.tier > 1 && cer.pos <= L.up && o.exp >= L.up + 3) giveAward(T, cer, 'Mucize Adam', `${o.exp}. sıra beklenirken yükseldi`);
      if (euroList(T).some(o => o.winner === T.club) && cer.pos === 1) giveAward(T, cer, 'Altın Kulübe', 'Avrupa ve lig aynı sezonda');
      if (T.ss.ga <= T.ss.w + T.ss.d + T.ss.l - 4 && T.ss.w + T.ss.d + T.ss.l >= 10) giveAward(T, cer, 'Beton Savunma Ödülü', `${T.ss.w + T.ss.d + T.ss.l} maçta ${T.ss.ga} gol`);
      // para ödülü
      const base = budgetBase(rating(T, T.club));
      cer.prize = Math.round(base * clamp(0.55 - (cer.pos - 1) * 0.07, 0.05, 0.6) / 1000) * 1000;
    }
    // yükselme / düşme (TR)
    const tr = LGS().filter(l => l.country === 'TR').sort((a, b) => a.tier - b.tier);
    for (let i = 0; i + 1 < tr.length; i++) {
      const up = tr[i], lo = tr[i + 1]; const n = Math.min(up.down || 0, lo.up || 0); if (!n || !stand[up.id] || !stand[lo.id]) continue;
      const down = stand[up.id].slice(-n), upc = stand[lo.id].slice(0, n);
      for (const id of down) { T.w.clubs[id].l = lo.id; cer.moves.push({ club: id, from: up.id, to: lo.id, dir: -1 }); }
      for (const id of upc) { T.w.clubs[id].l = up.id; cer.moves.push({ club: id, from: lo.id, to: up.id, dir: 1 }); }
      if (T.club && down.includes(T.club)) { cer.myMove = -1; T.board = clamp(T.board - 25, 0, 100); T.rep = clamp(T.rep - 4, 0, 100); news(T, 'Küme düştük', `${cName(T.club)} ${lName(lo.id)}'e düştü. Taraftar kulübeyi işaret ediyor.`, '📉'); }
      if (T.club && upc.includes(T.club)) { cer.myMove = 1; addTrophy(T, lName(up.id) + '\'e Yükselme', 'promo'); T.rep = clamp(T.rep + 4, 0, 100); T.board = clamp(T.board + 10, 0, 100); news(T, 'Yükseldik!', `${cName(T.club)} artık ${lName(up.id)}'de! Şehir sokaklara döküldü.`, '📈'); }
    }
    T.w.lastStand = stand;
    // AI kulüp güç kayması
    for (const id in T.w.clubs) {
      if (id === T.club) continue;
      const st = stand[T.w.clubs[id].l] || []; const pos = st.indexOf(id);
      let d = (rnd() - 0.5) * 3; if (pos === 0) d += 1; if (pos >= 0 && pos >= st.length - 2) d -= 0.8;
      const mv = cer.moves.find(m => m.club === id); if (mv) d += mv.dir * 2;
      const ids = leagueClubs(T, T.w.clubs[id].l); const lavg = ids.reduce((a, x) => a + T.w.clubs[x].r, 0) / ids.length;
      d += (lavg - T.w.clubs[id].r) * 0.06;
      T.w.clubs[id].r = Math.round(clamp(T.w.clubs[id].r + d, 38, 93));
    }
    cer.trophies = T.ss.trophies.slice();
    cer.record = { w: T.ss.w, d: T.ss.d, l: T.ss.l, gf: T.ss.gf, ga: T.ss.ga };
    cer.cupOut = T.ss.cupOut; cer.euroOut = T.ss.euroOut;
    // geçmiş satırı
    if (T.club) { const h = closeHist(T, ''); if (h) { h.met = cer.met; h.pos = cer.pos; h.trophies = cer.trophies.slice(); } }
    // kadro: yaşlanma, gelişim, emeklilik, sözleşmeler, altyapı
    if (T.club) {
      const top = T.squad.slice().sort((a, b) => b.apps - a.apps)[0];
      if (top) cer.topPlayer = { name: top.name, apps: top.apps, g: top.g, a: top.a, avg: top.apps ? r1(top.rs / top.apps) : 0 };
      const scorer = T.squad.slice().sort((a, b) => b.g - a.g)[0]; if (scorer && scorer.g) cer.topScorer = { name: scorer.name, g: scorer.g };
      const keep = [];
      for (const p of T.squad) {
        p.age++;
        let d = 0;
        if (p.age <= 21) d = ri(1, 4) + (p.apps >= 8 ? 1 : 0); else if (p.age <= 25) d = ri(0, 2) + (p.apps >= 10 ? 1 : 0); else if (p.age <= 29) d = ri(-1, 1);
        else if (p.age <= 32) d = -ri(0, 2); else d = -ri(1, 4);
        p.ovr = Math.round(clamp(d > 0 ? Math.min(p.ovr + d, Math.max(p.pot, p.ovr)) : p.ovr + d, 30, 96));
        p.wage = Math.max(p.wage, Math.round(wageOf(p.ovr) * 0.8 / 5) * 5);
        p.yrs--;
        p.listed = false;
        if (p.age >= 37 || (p.age >= 34 && rnd() < 0.3 + (p.age - 34) * 0.15)) { cer.left.push({ name: p.name, why: 'Futbolu bıraktı', age: p.age }); continue; }
        if (p.yrs <= 0) { cer.left.push({ name: p.name, why: 'Sözleşmesi bitti', age: p.age }); continue; }
        keep.push(p);
      }
      T.squad = keep;
      const ct = countryOf(T, T.club), r = squadBase(T);
      const nY = ri(1, 2) + (T.squad.length < 12 ? 1 : 0);
      for (let i = 0; i < nY || T.squad.length < minSquad(T) + 3; i++) {
        const y = genPlayer(T, pick(["GK", "DF", "MF", "FW"]), r - ri(5, 11), ri(16, 18), ct); y.yrs = 3; y.wage = Math.max(10, Math.round(y.wage * 0.6 / 5) * 5);
        T.squad.push(y); cer.youth.push({ name: y.name, pos: y.pos, ovr: y.ovr, pot: y.pot });
        if (i > 8) break;
      }
      if (!T.squad.some(p => p.pos === 'GK')) { const g = genPlayer(T, 'GK', r - 4, ri(20, 28), ct); T.squad.push(g); cer.youth.push({ name: g.name, pos: 'GK', ovr: g.ovr, pot: g.pot }); }
      T.wageCap = Math.max(T.wageCap, Math.round(wageBill(T) * 1.1 / 5) * 5);
      // bütçe
      const rr = rating(T, T.club);
      T.budget = Math.round((T.budget * 0.5 + budgetBase(rr) + cer.prize) / 1000) * 1000;
      cer.budget = T.budget;
      // kovulma / sözleşme
      const relegated = cer.myMove === -1;
      if ((!cer.met && cer.diff <= -2 && T.board < 35) || (relegated && T.board < 50) || T.board < 15) {
        cer.sacked = true; const hh = T.hist[T.hist.length - 1];
        sack(T, cer.met ? '' : `Hedef: ${cer.obj}. Bitiriş: ${cer.pos}.`);
        if (hh) hh.note = 'Kovuldu';
      } else if (T.contract) {
        T.contract.years--;
        if (T.contract.years <= 0) {
          if (T.board >= 50) { const o = mkJob(T, T.club, 'Yönetim seninle devam etmek istiyor', 'renew'); o.wage = Math.round(Math.max(T.contract.wage * 1.15, mgrWage(rr)) / 5) * 5; T.offers.push(o); cer.renew = o.id; }
          else { cer.contractEnded = true; news(T, 'Sözleşmen bitti', `${cName(T.club)} sözleşmeni uzatmadı. Yeni bir maceraya hazır ol.`, '📄'); const hh = T.hist[T.hist.length - 1]; if (hh) hh.note = 'Sözleşme bitti'; leaveClub(T, ''); }
        }
      }
    }
    // yeni iş teklifleri (iyi sezon → daha çok)
    const good = cer.met && cer.diff >= 1;
    const nOff = (T.club ? (good ? ri(1, 2) : rnd() < 0.35 ? 1 : 0) : ri(1, 3));
    genJobOffers(T, nOff, { boost: good ? 2 : 0, ensure: !T.club });
    cer.offers = T.offers.map(o => o.id);
    cer.repTo = Math.round(T.rep); cer.board = Math.round(T.board);
    T.cer = cer;
    return cer;
  }
  function giveAward(T, cer, name, detail) {
    T.awards.push({ name, detail, year: yearStart(T) + 1, season: T.season, club: T.club });
    cer.awards.push({ name, detail }); T.ss.awards.push(name);
    T.rep = clamp(T.rep + 3, 0, 100);
    news(T, name + '!', `${T.name}: ${detail}`, '🏅');
  }
  // tören sonrası: choice = { job: id } | 'stay' | 'quit'
  function continueSeason(choice) {
    const T = cur(); if (!T || !T.on || !T.cer) return { ok: false, msg: '' };
    if (choice === 'quit') { T.cer = null; retireMgr(); return { ok: true, msg: 'Kariyer tamamlandı.' }; }
    if (choice && choice.job) { const r = acceptJob(choice.job); if (!r.ok) return r; }
    else if (T.cer.renew && T.offers.some(o => o.id === T.cer.renew)) {
      // uzatma teklifini cevapsız bırakmak = ayrılmak
      T.offers = T.offers.filter(o => o.id !== T.cer.renew);
      if (T.club) { news(T, 'Kulüpten ayrıldın', `${cName(T.club)} ile sözleşmeni uzatmadın.`, '📄'); leaveClub(T, ''); }
    }
    T.cer = null;
    T.season++;
    T.offers = (T.offers || []).filter(o => o.kind !== 'renew');
    buildSeason(T);
    news(T, `${seasonTxt(T)} sezonu başlıyor`, T.club ? `${cName(T.club)} ile ${lName(leagueOf(T, T.club))}'de yeni sezon. Hedef: ${T.obj.text}.` : 'Kulübün yok. Gelen teklifleri değerlendir ya da haftaları izle.', '📅');
    save();
    return { ok: true, msg: 'Yeni sezon!' };
  }

  // ---------------------------------------------------------------- görünüm verileri
  function tableRows(T, lid) {
    const L = T.w.L[lid]; if (!L) return [];
    const l = lgOf(lid); const ids = sortIds(T, L.tab, Object.keys(L.tab)); const n = ids.length;
    return ids.map((id, i) => {
      const r = L.tab[id], c = clubObj(T, id);
      let zone = '';
      if (l.tier === 1) { const order = LGS().filter(x => x.tier === 1).sort((a, b) => { const av = (lid) => { const ids = leagueClubs(T, lid); return ids.reduce((s2, id) => s2 + rating(T, id), 0) / Math.max(1, ids.length); }; return av(b.id) - av(a.id); });
        const q = euroSlotsM(T, order, order.findIndex(x => x.id === l.id)); zone = i < q.ucl ? 'euro' : i < q.ucl + q.uel ? 'uel' : ''; }
      if (l.up && i < l.up && l.tier > 1) zone = 'up';
      if (l.down && i >= n - l.down) zone = 'down';
      if (i === 0) zone = zone === 'up' ? 'champ up' : 'champ' + (zone ? ' ' + zone : '');
      return { pos: i + 1, id, name: c.name, short: c.short, c1: c.c1, c2: c.c2, pattern: c.pattern, rating: c.rating, p: r.p, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, gd: r.gf - r.ga, pts: r.pts, form: r.form.slice(), me: id === T.club, zone };
    });
  }
  function summary(T) {
    T = T || cur(); if (!T || !T.on) return null;
    const g = T.tot.w + T.tot.d + T.tot.l;
    return { name: T.name, seasons: T.season - (T.cer ? 0 : 0), games: g, w: T.tot.w, d: T.tot.d, l: T.tot.l, gf: T.tot.gf, ga: T.tot.ga, pct: g ? Math.round(T.tot.w / g * 100) : 0,
      trophies: T.trophies.slice(), awards: T.awards.slice(), clubs: T.clubs.map(c => ({ id: c.id, name: cName(c.id), from: c.from, to: c.to })), rep: Math.round(T.rep), sacked: T.sacked, done: !!T.done,
      club: T.club, age: T.age0 + T.season - 1, earned: T.money, title: repTitle(T.rep) };
  }
  function repTitle(r) { return r >= 85 ? 'Efsane Hoca' : r >= 70 ? 'Dünya Çapında' : r >= 55 ? 'Saygın Teknik Adam' : r >= 40 ? 'Yükselen İsim' : r >= 25 ? 'Tecrübe Kazanıyor' : 'Acemi Hoca'; }

  // ---------------------------------------------------------------- izlenen maç (App spec)
  function botCfg(r, tac) {
    const t = clamp((r - 40) / 55, 0, 1);
    const c = { speed: 0.6 + 0.4 * t, react: Math.max(1, Math.round(14 - 13 * t)), aim: 0.55 + 0.39 * t, ab: 0.004 + 0.1 * t * t };
    for (const g of ['m', 'p', 't']) {
      const b = (TAC[g][tac[g]] || {}).bot || {};
      if (b.speed) c.speed += b.speed; if (b.react) c.react += b.react; if (b.aim) c.aim += b.aim; if (b.ab) c.ab *= b.ab;
    }
    c.speed = clamp(c.speed, 0.5, 1); c.react = clamp(Math.round(c.react), 1, 16); c.aim = clamp(c.aim, 0.45, 0.97); c.ab = clamp(c.ab, 0.002, 0.2);
    return c;
  }
  function oppNames(T, id, n) {
    const r = seeded(hashStr(id + ':' + T.season)); const ct = countryOf(T, id); const out = [];
    for (let i = 0; i < n; i++) out.push(shortName(genName(ct, r)));
    return out;
  }
  function watchSpec() {
    const T = cur(); if (!T) return null;
    const fx = myFixture(T); if (!fx) return null;
    const side = fx.h === T.club ? 0 : 1;
    const st = myStrength(T, fx.fmt), lu = st.lu;
    const mk = (id, mine) => { const c = clubObj(T, id); return { name: c.name, short: c.short, c1: c.c1, c2: c.c2, pattern: c.pattern, rating: mine ? Math.round(st.r) : c.rating }; };
    const S = S0();
    const names = lu.players.map(p => shortName(p.name));
    const mates = names.slice(1); mates[-1] = names[0]; // izleme modunda App takım arkadaşı adlarını k-1 ile okur
    const spec = { title: fx.compName + ' · ' + fx.round, home: mk(fx.h, side === 0), away: mk(fx.a, side === 1), fmt: fx.fmt, time: (T.opt && T.opt.time) || 180, allowDraw: fx.allowDraw, comp: fx.comp, cid: fx.cid, compName: fx.compName, round: fx.round, stadium: fx.stadium || "",
      meSide: side, spectate: true, player: { char: Object.assign({}, S.p.char, { name: S.p.name }), attr: Object.assign({}, S.p.attr), fitness: 90, morale: 60, deck: (S.p.deck || []).slice(0, 1) },
      mateNames: mates, oppNames: oppNames(T, side === 0 ? fx.a : fx.h, fx.fmt) };
    const live = { tac: Object.assign({}, T.tac), bots: null, idx: [], effs: st.effs.slice(), goals: [], touch: [], changes: [] };
    const myIdx = (sim) => { const out = []; sim.players.forEach((p, i) => { if (p.team === side) out.push(i); }); return out; };
    const applyMods = (sim) => {
      const P = TAC.p[live.tac.p] || TAC.p.orta;
      live.idx.forEach((pi, k) => { const p = sim.players[pi]; if (!p) return; const m = Cr.modsFromRating(clamp(live.effs[k] != null ? live.effs[k] : st.r, 30, 99)); m.drain = r1(m.drain * P.drain * 100) / 100; Object.assign(p.mod, m); });
    };
    const applyBots = () => { if (!live.bots) return; live.idx.forEach((pi, k) => { const b = live.bots[pi]; if (b && b.cfg) b.cfg = botCfg(live.effs[k] != null ? live.effs[k] : st.r, live.tac); }); };
    Cr.addHook(spec, 'setup', (sim) => { try { live.idx = myIdx(sim); applyMods(sim); } catch (e) { log(e); } });
    Cr.addHook(spec, 'botTweak', (bots) => { try { live.bots = bots; applyBots(); } catch (e) { log(e); } });
    const hudHtml = () => {
      const seg = (g, keys) => `<div class="cxmgr-hseg">${TAC_ORDER[g].map((k, i) => `<button data-g="${g}" data-v="${k}" class="${live.tac[g] === k ? 'on' : ''}">${TAC[g][k].n}${keys ? `<kbd>${keys[i]}</kbd>` : ''}</button>`).join('')}</div>`;
      return `<div class="cxmgr-hud-t">TEKNİK ALAN <small>${esc(cName(T.club))}</small></div>
        <div class="cxmgr-hlbl">ANLAYIŞ</div>${seg('m', ['1', '2', '3'])}
        <div class="cxmgr-hlbl">PRES</div>${seg('p', ['4', '5', '6'])}
        <div class="cxmgr-hlbl">TEMPO</div>${seg('t', null)}
        <button class="cxmgr-hsim" data-x="sim">${TP.Icons.markup('fast')} Kalanı simüle et</button>`;
    };
    let box = null, ctxRef = null;
    const setTac = (g, v) => {
      if (!TAC[g] || !TAC[g][v] || live.tac[g] === v) return;
      live.tac[g] = v; T.tac[g] = v;
      try { if (ctxRef && ctxRef.sim) { applyMods(ctxRef.sim); applyBots(); const s = ctxRef.sim; live.changes.push({ g, v, t: s.tick }); }
        if (ctxRef) ctxRef.spiker(`Kenardan talimat: ${{ m: 'Anlayış', p: 'Pres', t: 'Tempo' }[g]} → ${TAC[g][v].n}`, 1800); } catch (e) { log(e); }
      if (box) box.innerHTML = hudHtml();
    };
    const simRest = () => {
      const c = ctxRef; if (!c || !c.sim || c.sim.phase === 'over') return;
      const s = c.sim; const total = Math.max(1, spec.time * 60); const frac = clamp((s.timeLeft || 0) / total, 0, 1);
      const L = matchLams(T, fx, side);
      const add = [poisson(L.lh * frac), poisson(L.la * frac)];
      const sc = [s.score[0] + add[0], s.score[1] + add[1]];
      for (let t = 0; t < 2; t++) for (let g = 0; g < add[t]; g++) if (t === side) live.goals.push({ k: -1, as: -1 });
      let w = sc[0] > sc[1] ? 0 : sc[1] > sc[0] ? 1 : -1;
      if (!spec.allowDraw && w < 0) { w = rnd() < (side === 0 ? L.lh : L.la) / (L.lh + L.la) ? side : 1 - side; sc[w]++; }
      s.score = sc; s.endMatch(w);
    };
    let keyFn = null;
    Cr.addHook(spec, 'onStart', (ctx) => {
      try {
        ctxRef = ctx;
        if (!ctx.hud || typeof document === 'undefined') return;
        box = document.createElement('div'); box.className = 'cxmgr-hud'; box.innerHTML = hudHtml();
        box.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.dataset.x === 'sim') simRest(); else setTac(b.dataset.g, b.dataset.v); });
        ctx.hud.appendChild(box); ctx.hud.classList.remove('hidden');
        keyFn = (e) => { const m = { '1': ['m', 'sav'], '2': ['m', 'den'], '3': ['m', 'huc'], '4': ['p', 'dus'], '5': ['p', 'orta'], '6': ['p', 'yuk'] }[e.key]; if (m) setTac(m[0], m[1]); };
        W.addEventListener('keydown', keyFn);
      } catch (e) { log(e); }
    });
    Cr.addHook(spec, 'onTick', (ctx) => {
      const s = ctx.sim; if (!s) return; const lt = s.lastToucher;
      if (lt != null && lt >= 0 && live.touch[live.touch.length - 1] !== lt) { live.touch.push(lt); if (live.touch.length > 6) live.touch.shift(); }
    });
    Cr.addHook(spec, 'onEvent', (ctx, e) => {
      try {
        if (!e || e.k !== 'goal' || e.team !== side) return;
        const s = ctx.sim; const k = e.own ? -1 : live.idx.indexOf(e.pi);
        let as = -1;
        for (let i = live.touch.length - 1; i >= 0; i--) { const q = live.touch[i]; if (q === e.pi) continue; const kk = live.idx.indexOf(q); if (kk >= 0) as = kk; break; }
        live.goals.push({ k, as: k >= 0 ? as : -1 });
        if (k >= 0 && lu.players[k] && s) ctx.spiker(`GOL! ${shortName(lu.players[k].name)}${as >= 0 && lu.players[as] ? ` · asist ${shortName(lu.players[as].name)}` : ''}`, 2200);
      } catch (x) { log(x); }
    });
    Cr.addHook(spec, 'onEnd', (ctx) => {
      try { if (keyFn) W.removeEventListener('keydown', keyFn); keyFn = null; ctx.data.cxmgr = { goals: live.goals.slice(), changes: live.changes.slice(), tac: Object.assign({}, live.tac) }; } catch (e) { log(e); }
    });
    return spec;
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------------------------------------------------------------- kadro/taktik ayarları
  function setFormation(fmt, fid) { const T = cur(); if (!T) return; const f = formsFor(fmt).find(x => x.id === fid); if (!f) return; T.lu[fmt] = { f: f.id, ids: [] }; T.lu[fmt].ids = autoPick(T, fmt, f, []); save(); }
  function setTactic(g, v) { const T = cur(); if (!T || !TAC[g] || !TAC[g][v]) return; T.tac[g] = v; save(); }
  function assign(fmt, slot, pid) {
    const T = cur(); if (!T) return { ok: false };
    const lu = lineup(T, fmt); const p = pById(T, pid); if (!p) return { ok: false, msg: '' };
    if (p.inj) return { ok: false, msg: `${p.name} sakat (${p.inj} hf).` };
    const ids = lu.ids.slice(); const j = ids.indexOf(pid);
    if (j >= 0) { ids[j] = ids[slot]; }
    ids[slot] = pid;
    T.lu[fmt].ids = ids; save(); return { ok: true };
  }
  function autoLineup(fmt) { const T = cur(); if (!T) return; const f = formOf(T, fmt); T.lu[fmt] = { f: f.id, ids: autoPick(T, fmt, f, []) }; save(); }
  function fmtsNeeded(T) {
    const out = []; if (!T.club) return [5];
    const lf = fmtOfClub(T, T.club); out.push(lf);
    const inCup = Object.values(T.w.cups || {}).some(c => c.all.includes(T.club)) || !!myEuroM(T);
    if (inCup && !out.includes(5)) out.push(5);
    return out;
  }

  // ---------------------------------------------------------------- eklenti kaydı
  Cr.use({
    id: ID,
    init(S, st) {
      try {
        if (!st.on) return;
        st.news = st.news || []; st.offers = st.offers || []; st.market = st.market || []; st.bids = st.bids || []; st.trophies = st.trophies || []; st.awards = st.awards || [];
        st.tac = Object.assign({ m: 'den', p: 'orta', t: 'normal' }, st.tac || {}); st.lu = st.lu || {}; st.opt = Object.assign({ time: 180 }, st.opt || {}); st.clubs = st.clubs || []; st.hist = st.hist || [];
        st.tot = Object.assign({ w: 0, d: 0, l: 0, gf: 0, ga: 0 }, st.tot || {}); st.squad = st.squad || [];
        if (!st.w || !st.w.clubs || !st.w.cal) { st.w = null; newWorld(st); buildSeason(st); }
        // eski tek kıta kupası (Avrupa Elit Kupası) → Şampiyonlar Ligi
        if (st.w.euro && st.w.euro.alive) { st.w.euro.id = 'ucl'; st.w.euro.start = 0; st.w.euro = { ucl: st.w.euro, uel: null }; }
        const fixN = (n) => n === 'Avrupa Elit Kupası' ? Cr.cupName('ucl') : n;
        for (const t of st.trophies) if (t.kind === 'euro' || t.name === 'Avrupa Elit Kupası') { t.kind = 'ucl'; t.name = fixN(t.name); }
        if (st.ss && st.ss.trophies) st.ss.trophies = st.ss.trophies.map(fixN);
        for (const h of st.hist) if (h.trophies) h.trophies = h.trophies.map(fixN);
        if (!st.ss) buildSeason(st);
      } catch (e) { log(e); }
    },
    summary(sum, st) { try { if (st && st.on) sum.manager = summary(st); } catch (e) { log(e); } },
  });

  TP.CxManager = {
    canStart, start, jobOffers: () => { const T = cur(); return T ? (T.offers || []).slice() : []; }, acceptJob, declineJob,
    upcoming, week, advance, watchSpec, continueSeason, retire: retireMgr, summary: () => summary(),
    state: cur, strength: (fmt) => { const T = cur(); return T && T.club ? myStrength(T, fmt || fmtOfClub(T, T.club)) : null; }, lineup: (fmt) => { const T = cur(); return T ? lineup(T, fmt) : null; },
    autoLineup, setFormation, setTactic, assign, FORMS, TAC,
    buy: (id) => buy(cur(), id, false), haggle: (id) => haggle(cur(), id), sell: (bid) => sellTo(cur(), bid), rejectBid: (bid) => rejectBid(cur(), bid),
    list: (pid) => listPlayer(cur(), pid), release: (pid) => releasePlayer(cur(), pid), renew: (pid) => renewPlayer(cur(), pid),
    table: (lid) => tableRows(cur(), lid), windowOpen: () => windowOpen(cur()),
  };

  // ================================================================ ARAYÜZ
  if (!TP.CareerUI || !TP.CareerUI.ext || typeof document === 'undefined') return;
  const UI = TP.CareerUI, H = UI.h, X = UI.ext;
  const mui = { tab: 'home', sel: null, slot: null, fmt: null, tsel: null, trSub: 'market', post: null, offSel: null };
  const VIEWS = ['cxmgr', 'cxmgrJobs', 'cxmgrPre', 'cxmgrPost', 'cxmgrCer'];
  const isMine = () => VIEWS.includes(UI._ui.view);
  const sfx = (ok) => { try { const A = TP.Audio; if (A) ok ? A.uiOk() : A.ui(); } catch (e) {} };
  const ovrBox = (n, cls) => `<span class="ka-ovr ${cls || ''}"><i>${n}</i></span>`;
  const rCls = (r) => r == null ? '' : r >= 8 ? 'r-hi' : r >= 7 ? 'r-good' : r >= 6 ? 'r-ok' : 'r-bad';
  const pct = (x) => Math.round(x * 100) + '%';
  const posPill = (p) => `<span class="cxmgr-pos ${p}">${POSS[p] || p}</span>`;
  function mgrChar() { const S = S0(); if (!S) return null; const T = cur(); const ch = Object.assign({}, S.p.char, { name: S.p.name }); if (T && T.club) { const k = Cr.club(T.club); ch.c1 = k.c1; ch.c2 = k.c2; ch.pattern = k.pattern; } return ch; }

  // ---------------- stiller
  (function css() {
    if (document.getElementById('cxmgr-style')) return;
    const s = document.createElement('style'); s.id = 'cxmgr-style';
    s.textContent = `
#careerScreen .cxmgr-sq { display: grid; grid-template-columns: 34px minmax(0,1.7fr) 38px 40px minmax(60px,.9fr) 44px 46px 36px 72px; align-items: center; gap: 8px; padding: 7px 10px; width: 100%; border: 1px solid transparent; border-top-color: rgba(var(--ka-wrgb),0.12); background: none; color: var(--ka-ink); font: inherit; font-size: 13px; font-weight: 600; text-align: left; }
#careerScreen .cxmgr-sq > span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#careerScreen button.cxmgr-sq { cursor: pointer; }
#careerScreen button.cxmgr-sq:hover { background: rgba(var(--ka-wrgb),0.06); }
#careerScreen .cxmgr-sq.sel { background: rgba(var(--ka-wrgb),0.14); border: 1px solid rgba(var(--ka-wrgb),0.5); border-radius: 10px; }
#careerScreen .cxmgr-sq.h { font-size: 10px; font-weight: 900; letter-spacing: 1.5px; color: rgba(var(--ka-wrgb),0.42); text-transform: uppercase; border-top: 0; }
#careerScreen .cxmgr-sq.mk { grid-template-columns: 34px minmax(0,1.6fr) 38px 40px minmax(0,1.1fr) 74px 64px; }
#careerScreen .cxmgr-sq.inj { color: rgba(var(--ka-wrgb),0.5); }
#careerScreen .cxmgr-sq b { font-weight: 800; }
#careerScreen .cxmgr-sq small { color: rgba(var(--ka-wrgb),0.5); font-weight: 700; margin-left: 6px; }
#careerScreen .cxmgr-pos { display: inline-flex; justify-content: center; min-width: 28px; padding: 2px 5px; border-radius: 6px; font-size: 10px; font-weight: 900; letter-spacing: 1px; border: 1px solid; }
.cxmgr-pos.GK { color: #ffd23f; border-color: rgba(255,210,63,0.6); } .cxmgr-pos.DF { color: #5fa8ff; border-color: rgba(95,168,255,0.6); }
.cxmgr-pos.MF { color: #3ee3b4; border-color: rgba(62,227,180,0.6); } .cxmgr-pos.FW { color: #ff6b6b; border-color: rgba(255,107,107,0.6); }
#careerScreen .cxmgr-mini { display: flex; align-items: center; gap: 6px; }
#careerScreen .cxmgr-mini .ka-bar { min-width: 30px; }
#careerScreen .cxmgr-pitch { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 18px 14px; border-radius: 14px; border: 1px solid rgba(var(--ka-wrgb),0.22);
  background: repeating-linear-gradient(180deg, rgba(var(--ka-wrgb),0.035) 0 46px, rgba(var(--ka-wrgb),0) 46px 92px), var(--ka-sunk); }
#careerScreen .cxmgr-pitch::before { content: ''; position: absolute; left: 12%; right: 12%; top: 50%; border-top: 1px solid rgba(var(--ka-wrgb),0.14); }
#careerScreen .cxmgr-line { position: relative; display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }
#careerScreen .cxmgr-slot { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 128px; padding: 8px 6px; border-radius: 10px; border: 1px solid rgba(var(--ka-wrgb),0.22); background: rgba(6,28,30,0.7); color: var(--ka-ink); font: inherit; cursor: pointer; }
#careerScreen .cxmgr-slot:hover { border-color: rgba(var(--ka-wrgb),0.5); }
#careerScreen .cxmgr-slot.sel { background: rgba(var(--ka-wrgb),0.14); border-color: rgba(var(--ka-wrgb),0.5); outline: 1px solid rgba(var(--ka-wrgb),0.5); }
#careerScreen .cxmgr-slot b { font-size: 13px; font-weight: 800; max-width: 116px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#careerScreen .cxmgr-slot small { font-size: 11px; color: rgba(var(--ka-wrgb),0.55); font-weight: 700; }
#careerScreen .cxmgr-slot .warn { color: var(--ka-red); }
#careerScreen .cxmgr-seg { display: flex; gap: 0; border: 1px solid rgba(var(--ka-wrgb),0.22); border-radius: 10px; overflow: hidden; margin: 6px 0 4px; }
#careerScreen .cxmgr-seg button { flex: 1; background: none; border: 0; border-left: 1px solid rgba(var(--ka-wrgb),0.12); color: rgba(var(--ka-wrgb),0.6); font: inherit; font-size: 13px; font-weight: 800; padding: 9px 8px; cursor: pointer; }
#careerScreen .cxmgr-seg button:first-child { border-left: 0; }
#careerScreen .cxmgr-seg button:hover { color: var(--ka-ink); background: rgba(var(--ka-wrgb),0.06); }
#careerScreen .cxmgr-seg button.on { color: var(--ka-ink); background: rgba(var(--ka-wrgb),0.14); box-shadow: inset 0 0 0 1px rgba(var(--ka-wrgb),0.5); border-radius: 10px; }
#careerScreen .cxmgr-tip { font-size: 12px; color: rgba(var(--ka-wrgb),0.55); margin: 2px 0 10px; }
#careerScreen .cxmgr-prob { display: flex; height: 26px; border-radius: 8px; overflow: hidden; margin: 8px 0 4px; font-size: 11px; font-weight: 900; }
#careerScreen .cxmgr-prob > i { display: flex; align-items: center; justify-content: center; font-style: normal; min-width: 0; overflow: hidden; }
#careerScreen .cxmgr-prob .w { background: rgba(31,157,87,0.75); color: #032b20; } #careerScreen .cxmgr-prob .d { background: rgba(var(--ka-wrgb),0.22); } #careerScreen .cxmgr-prob .l { background: rgba(217,63,63,0.75); }
#careerScreen .cxmgr-big { font-size: 40px; font-weight: 900; line-height: 1; }
#careerScreen .cxmgr-kv { display: flex; justify-content: space-between; gap: 10px; padding: 6px 0; border-top: 1px solid rgba(var(--ka-wrgb),0.12); font-size: 13px; }
#careerScreen .cxmgr-kv:first-of-type { border-top: 0; }
#careerScreen .cxmgr-kv span { color: rgba(var(--ka-wrgb),0.55); font-weight: 700; } #careerScreen .cxmgr-kv b { font-weight: 800; text-align: right; }
#careerScreen .cxmgr-job { display: grid; grid-template-columns: 52px minmax(0,1fr) auto; gap: 12px; align-items: center; padding: 12px; border-top: 1px solid rgba(var(--ka-wrgb),0.12); width: 100%; background: none; border-left: 1px solid transparent; border-right: 1px solid transparent; border-bottom: 1px solid transparent; color: var(--ka-ink); font: inherit; text-align: left; cursor: pointer; }
#careerScreen .cxmgr-job:hover { background: rgba(var(--ka-wrgb),0.06); }
#careerScreen .cxmgr-job.sel { background: rgba(var(--ka-wrgb),0.14); border: 1px solid rgba(var(--ka-wrgb),0.5); border-radius: 10px; }
#careerScreen .cxmgr-job b { font-size: 17px; font-weight: 900; text-transform: uppercase; } #careerScreen .cxmgr-job small { display: block; color: rgba(var(--ka-wrgb),0.55); font-weight: 700; font-size: 12px; }
#careerScreen .cxmgr-job .note { color: var(--ka-acc-t); }
#careerScreen .cxmgr-intro { display: flex; gap: 22px; align-items: center; margin-bottom: 14px; }
#careerScreen .cxmgr-intro .ka-hero { width: 170px; height: 220px; }
#careerScreen .cxmgr-intro h1 { font-size: clamp(28px, 4vw, 44px); }
#careerScreen .cxmgr-ret { border-color: rgba(var(--ka-wrgb),0.3); margin-top: 14px; }
#careerScreen .cxmgr-fx { display: grid; grid-template-columns: 104px minmax(0,1fr) 52px minmax(0,1fr) 28px; gap: 8px; align-items: center; padding: 6px 4px; border-top: 1px solid rgba(var(--ka-wrgb),0.12); font-size: 13px; }
#careerScreen .cxmgr-fx > span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#careerScreen .cxmgr-fx .rt { text-align: right; } #careerScreen .cxmgr-fx b { text-align: center; font-weight: 900; }
#careerScreen .cxmgr-fx.now { background: rgba(var(--ka-wrgb),0.14); border: 1px solid rgba(var(--ka-wrgb),0.5); border-radius: 10px; }
#careerScreen .cxmgr-fx .me { font-weight: 900; } #careerScreen .cxmgr-fx small { color: rgba(var(--ka-wrgb),0.5); font-weight: 700; font-size: 11px; }
#careerScreen .cxmgr-res { display: inline-flex; width: 22px; height: 22px; align-items: center; justify-content: center; border-radius: 6px; font-size: 11px; font-weight: 900; }
#careerScreen .cxmgr-res.G { background: var(--ka-green); color: #032b20; } #careerScreen .cxmgr-res.B { background: rgba(var(--ka-wrgb),0.3); } #careerScreen .cxmgr-res.M { background: var(--ka-red); }
#careerScreen .cxmgr-rate { display: grid; grid-template-columns: 34px minmax(0,1fr) 28px 28px 44px; gap: 8px; align-items: center; padding: 6px 0; border-top: 1px solid rgba(var(--ka-wrgb),0.12); font-size: 13px; }
#careerScreen .cxmgr-rate > b:last-child { text-align: right; font-size: 15px; }
#careerScreen .cxmgr-quote { font-size: 16px; font-weight: 600; font-style: italic; border-left: 3px solid rgba(var(--ka-wrgb),0.5); padding: 4px 0 4px 12px; margin: 8px 0; }
#careerScreen .cxmgr-news { display: grid; grid-template-columns: 26px minmax(0,1fr); gap: 10px; padding: 9px 0; border-top: 1px solid rgba(var(--ka-wrgb),0.12); font-size: 13px; }
#careerScreen .cxmgr-news:first-of-type { border-top: 0; }
#careerScreen .cxmgr-news b { display: block; font-weight: 800; } #careerScreen .cxmgr-news small { display: block; color: rgba(var(--ka-wrgb),0.55); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#careerScreen .cxmgr-off { display: grid; grid-template-columns: 30px minmax(0,1fr) auto auto; gap: 10px; align-items: center; padding: 8px 0; border-top: 1px solid rgba(var(--ka-wrgb),0.12); font-size: 13px; }
#careerScreen .cxmgr-off small { display: block; color: rgba(var(--ka-wrgb),0.55); font-weight: 700; }
#careerScreen .cxmgr-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
#careerScreen .cxmgr-card { padding: 10px 12px; border: 1px solid rgba(var(--ka-wrgb),0.22); border-radius: 12px; }
#careerScreen .cxmgr-card small { display: block; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; color: rgba(var(--ka-wrgb),0.45); text-transform: uppercase; }
#careerScreen .cxmgr-card b { font-size: 22px; font-weight: 900; }
.cxmgr-hud { pointer-events: auto; display: flex; flex-direction: column; gap: 4px; width: 236px; font-family: Rubik, system-ui, sans-serif; user-select: none; }
.cxmgr-hud .cxmgr-hud-t { font-size: 12px; font-weight: 900; letter-spacing: 2px; display: flex; justify-content: space-between; gap: 8px; }
.cxmgr-hud .cxmgr-hud-t small { font-size: 10px; letter-spacing: 1px; color: rgba(255,255,255,0.6); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cxmgr-hud .cxmgr-hlbl { font-size: 9px; font-weight: 900; letter-spacing: 1.6px; color: rgba(255,255,255,0.5); margin-top: 3px; }
.cxmgr-hud .cxmgr-hseg { display: flex; border: 1px solid rgba(255,255,255,0.22); border-radius: 9px; overflow: hidden; }
.cxmgr-hud button { pointer-events: auto; cursor: pointer; font: inherit; color: #fff; }
.cxmgr-hud .cxmgr-hseg button { flex: 1; background: none; border: 0; border-left: 1px solid rgba(255,255,255,0.12); font-size: 11px; font-weight: 800; padding: 6px 2px; color: rgba(255,255,255,0.65); display: flex; align-items: center; justify-content: center; gap: 4px; }
.cxmgr-hud .cxmgr-hseg button:first-child { border-left: 0; }
.cxmgr-hud .cxmgr-hseg button.on { background: rgba(255,255,255,0.18); color: #fff; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.55); border-radius: 9px; }
.cxmgr-hud kbd { font-family: inherit; font-size: 9px; color: rgba(255,255,255,0.5); border: 1px solid rgba(255,255,255,0.25); border-radius: 4px; padding: 0 3px; }
.cxmgr-hud .cxmgr-hsim { margin-top: 6px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.3); border-radius: 9px; padding: 6px; font-size: 12px; font-weight: 800; }
.cxmgr-hud .cxmgr-hsim:hover, .cxmgr-hud .cxmgr-hseg button:hover { background: rgba(255,255,255,0.12); }
@media (max-width: 820px) {
  #careerScreen .cxmgr-sq { grid-template-columns: 34px minmax(0,1.6fr) 34px 38px 44px 64px; }
  #careerScreen .cxmgr-sq > span:nth-child(5), #careerScreen .cxmgr-sq > span:nth-child(6), #careerScreen .cxmgr-sq > span:nth-child(8) { display: none; }
  #careerScreen .cxmgr-sq.mk { grid-template-columns: 34px minmax(0,1.6fr) 34px 38px 70px 60px; }
  #careerScreen .cxmgr-sq.mk > span { display: block; } #careerScreen .cxmgr-sq.mk > span:nth-child(5) { display: none; }
  #careerScreen .cxmgr-slot { width: 104px; } #careerScreen .cxmgr-intro { flex-direction: column; text-align: center; }
  .cxmgr-hud { width: 200px; }
}`;
    document.head.appendChild(s);
  })();

  // ---------------- ortak parçalar
  function tabsNav() {
    const T = cur();
    const tabs = T && T.club ? [['home', 'Merkez'], ['squad', 'Kadro'], ['lineup', 'İlk Diziliş'], ['tactics', 'Taktik'], ['transfer', 'Transfer'], ['fix', 'Fikstür'], ['table', 'Puan Durumu'], ['board', 'Yönetim'], ['career', 'Kariyer']]
      : [['home', 'Merkez'], ['table', 'Puan Durumu'], ['career', 'Kariyer']];
    const bids = T && T.bids ? T.bids.length : 0;
    return `<nav class="ka-tabs">${tabs.map(([id, nm]) => `<button class="ka-tab ${mui.tab === id ? 'on' : ''}" data-a="cxmgrTab" data-t="${id}">${nm}${id === 'transfer' && bids ? `<i class="ka-dot y">${bids}</i>` : ''}</button>`).join('')}</nav>`;
  }
  function band(T) {
    const u = upcoming();
    if (!T.club) return `<div class="ka-band"><div class="ka-noclub">TD</div><div class="ka-band-club"><b>İŞSİZ TEKNİK DİREKTÖR</b><small>${esc(seasonTxt(T))} · ${u ? esc(u.label) : ''}</small></div>
      <div class="ka-band-stats">${H.fact('İtibar', Math.round(T.rep))}${H.fact('Kazanç', H.M(T.money))}</div>
      <div class="ka-band-me">${H.avatar(mgrChar(), 'ka-band-av')}<div><b>${esc(T.name.toUpperCase())}</b><small>${T.age0 + T.season - 1} yaş · ${esc(repTitle(T.rep))}</small></div></div></div>`;
    const c = clubObj(T, T.club);
    const st = myStrength(T, fmtOfClub(T, T.club));
    return `<div class="ka-band">${H.badge(c, 'xl')}
      <div class="ka-band-club"><b>${esc(c.name)}</b><small>${esc(lName(leagueOf(T, T.club)))} · ${u ? esc(u.label) : ''}</small></div>
      <div class="ka-band-stats">${H.fact('Sezon', seasonTxt(T))}${H.fact('Takım Gücü', Math.round(st.r))}${H.fact('Sıra', posTxt(T))}${H.fact('Bütçe', H.M(T.budget))}${H.fact('Yönetim', Math.round(T.board))}</div>
      <div class="ka-band-me">${H.avatar(mgrChar(), 'ka-band-av')}<div><b>${esc(T.name.toUpperCase())}</b><small>Teknik Direktör · ${T.age0 + T.season - 1} yaş</small></div></div></div>`;
  }
  function tableHtml(rows, mini) {
    return `<div class="ka-table ${mini ? 'mini' : ''}"><div class="ka-tr-h"><span>#</span><span>Kulüp</span><span>O</span>${mini ? '' : '<span>G</span><span>B</span><span>M</span><span>AV</span>'}<span>P</span>${mini ? '' : '<span class="f">Form</span>'}</div>
      ${rows.map(r => `<div class="ka-trow ${r.me ? 'me' : ''} ${r.zone || ''}"><span class="pos">${r.pos}</span><span class="cl">${H.badge(r, 'sm')}<b>${esc(r.name)}</b>${mini ? '' : ovrBox(r.rating, 'xs')}</span><span>${r.p}</span>${mini ? '' : `<span>${r.w}</span><span>${r.d}</span><span>${r.l}</span><span>${r.gd > 0 ? '+' : ''}${r.gd}</span>`}<span class="pts">${r.pts}</span>${mini ? '' : `<span class="f">${(r.form || []).map(x => `<i class="fm ${x}">${x}</i>`).join('')}</span>`}</div>`).join('')}</div>`;
  }
  function koHtml(rounds) {
    if (!rounds || !rounds.length) return '';
    return `<div class="ka-ko">${rounds.map(r => `<div class="ka-card"><div class="ka-h">${esc(r.name)}</div>${r.res.map(m => `<div class="ka-kom"><span class="${m[4] === m[0] ? 'w' : ''}">${esc(cName(m[0]))}</span><b>${m[2]}-${m[3]}</b><span class="${m[4] === m[1] ? 'w' : ''}">${esc(cName(m[1]))}</span></div>`).join('')}</div>`).join('')}</div>`;
  }
  function probBar(p) { return `<div class="cxmgr-prob"><i class="w" style="width:${pct(p.w)}">${p.w > 0.12 ? 'G ' + pct(p.w) : ''}</i><i class="d" style="width:${pct(p.d)}">${p.d > 0.12 ? 'B ' + pct(p.d) : ''}</i><i class="l" style="width:${pct(p.l)}">${p.l > 0.12 ? 'M ' + pct(p.l) : ''}</i></div>`; }
  function fitBar(v) { return `<span class="cxmgr-mini">${H.bar(v, 100, v >= 75 ? 'g' : v >= 55 ? 'y' : '', 'Kondisyon')}<small>${Math.round(v)}</small></span>`; }
  const morTxt = (m) => m >= 75 ? '😀' : m >= 58 ? '🙂' : m >= 40 ? '😐' : '😠';

  // ---------------- MERKEZ
  function tHome(T) {
    const u = upcoming();
    let next;
    if (!T.club) {
      const offs = T.offers || [];
      next = `<section class="ka-card ka-next"><div class="ka-h">KULÜBESİZ · ${esc(u ? u.label : '')}</div>
        <div class="ka-next-none"><b>Telefon başında bekliyorsun</b><small>Kulüpler kötü giden hocalarını gönderdikçe teklif gelir. Haftaları ilerlet ya da gelen teklifleri değerlendir.</small></div>
        ${offs.length ? `<div class="ka-alert g">📞 ${offs.length} kulüp seninle görüşmek istiyor.</div>` : ''}
        <div class="ka-row">${offs.length ? '<button class="btn primary big-go" data-a="cxmgrJobs" data-autofocus>Teklifleri Gör →</button>' : ''}
        ${u && u.kind === 'end' ? '<button class="btn primary" data-a="cxmgrWeek">🏆 Sezon Sonu</button>' : '<button class="btn" data-a="cxmgrWeek">Haftayı Geç</button><button class="btn ghost" data-a="cxmgrAdvance">Teklif Gelene Kadar ⏩</button>'}</div></section>`;
    } else if (!u) next = H.empty('Takvim yok.');
    else {
      let acts;
      if (u.kind === 'end') acts = '<button class="btn primary big-go" data-a="cxmgrWeek" data-autofocus>🏆 Sezon Sonu Değerlendirmesi</button>';
      else if (u.fx) acts = '<button class="btn primary big-go" data-a="cxmgrPre" data-autofocus>Maç Önü →</button><button class="btn ghost" data-a="cxmgrSim">Sonucu Simüle Et</button>';
      else acts = `<button class="btn primary" data-a="cxmgrWeek" data-autofocus>Haftayı Geç</button><button class="btn ghost" data-a="cxmgrAdvance">Sıradaki Maça İlerle ⏩</button>`;
      const head = u.fx ? `<div class="ka-next-vs">${H.teamLine(u.home)}<span class="ka-vs">VS</span>${H.teamLine(u.away, true)}</div>
        <div class="ka-next-meta"><span class="ka-pill">${esc(u.compName)}</span><span class="ka-pill">${esc(u.round)}</span><span class="ka-pill">${u.fmt}v${u.fmt}</span>${u.derby ? '<span class="ka-pill red">DERBİ</span>' : ''}<span class="ka-pill">${u.side === 0 ? 'İç saha' : 'Deplasman'}</span></div>
        ${probBar(u.p)}`
        : `<div class="ka-next-none"><b>${esc(u.kindName)}</b><small>${u.window ? 'Transfer dönemi açık: kadronu güçlendirmenin tam zamanı.' : 'Bu hafta maç yok. Takım antrenmanda.'}</small></div>`;
      next = `<section class="ka-card ka-next"><div class="ka-h">SIRADAKİ · ${esc(u.label)}</div>${head}<div class="ka-row">${acts}</div></section>`;
    }
    const chips = [];
    if (T.club) {
      if (windowOpen(T)) chips.push('<button class="ka-chip g" data-a="cxmgrTab" data-t="transfer">🔓 Transfer dönemi açık</button>');
      if (T.bids && T.bids.length) chips.push(`<button class="ka-chip y" data-a="cxmgrTab" data-t="transfer">📨 ${T.bids.length} teklif oyuncularımız için</button>`);
      const inj = T.squad.filter(p => p.inj); if (inj.length) chips.push(`<button class="ka-chip" data-a="cxmgrTab" data-t="squad">🩺 ${inj.length} sakat</button>`);
      const exp = T.squad.filter(p => p.yrs <= 1); if (exp.length) chips.push(`<button class="ka-chip" data-a="cxmgrTab" data-t="squad">📄 ${exp.length} sözleşme bitiyor</button>`);
      const tired = T.squad.filter(p => !p.inj && p.fit < 60); if (tired.length) chips.push(`<button class="ka-chip" data-a="cxmgrTab" data-t="lineup">🥵 ${tired.length} yorgun oyuncu</button>`);
      if (T.board < 30) chips.push('<button class="ka-chip y" data-a="cxmgrTab" data-t="board">⚠️ Koltuğun sallanıyor</button>');
    }
    const newsHtml = (T.news || []).slice(0, 7).map(n => `<div class="cxmgr-news"><span>${n.ic}</span><div><b>${esc(n.t)}</b><small>${esc(String(n.b).split('\n')[0])}</small></div></div>`).join('');
    let mini = '';
    const lid = T.club ? leagueOf(T, T.club) : 'tr1';
    const rows = tableRows(T, lid);
    if (rows.length) { const mi = Math.max(0, rows.findIndex(r => r.me)); const from = Math.max(0, Math.min(rows.length - 5, mi - 2)); mini = `<section class="ka-card"><div class="ka-h">${esc(lName(lid))} <button class="ka-link" data-a="cxmgrTab" data-t="table">Tümü →</button></div>${tableHtml(T.club ? rows.slice(from, from + 5) : rows.slice(0, 5), true)}</section>`; }
    const obj = T.club && T.obj ? `<section class="ka-card"><div class="ka-h">YÖNETİM <button class="ka-link" data-a="cxmgrTab" data-t="board">Detay →</button></div>
      <div class="cxmgr-kv"><span>Sezon hedefi</span><b>${esc(T.obj.text)}</b></div><div class="cxmgr-kv"><span>Şu anki sıra</span><b>${posTxt(T)}</b></div>
      ${H.meter('Yönetim güveni', T.board, T.board >= 55 ? 'g' : T.board >= 30 ? 'y' : '')}${H.meter('Taraftar', T.fans, 'b')}</section>` : '';
    return `<div class="ka-grid home"><div class="ka-col">${next}${chips.length ? `<div class="ka-chips">${chips.join('')}</div>` : ''}
      <section class="ka-card"><div class="ka-h">HABERLER</div>${newsHtml || H.empty('Henüz haber yok.')}</section></div>
      <div class="ka-col">${obj}${mini}
      <section class="ka-card"><div class="ka-h">SEZON KARNESİ</div><div class="ka-facts lg">${H.fact('G', T.ss.w)}${H.fact('B', T.ss.d)}${H.fact('M', T.ss.l)}${H.fact('Gol', `${T.ss.gf}-${T.ss.ga}`)}</div></section></div></div>`;
  }

  // ---------------- KADRO
  function sqRow(T, p, inLu) {
    const f = formAvg(p);
    return `<button class="cxmgr-sq ${mui.sel === p.id ? 'sel' : ''} ${p.inj ? 'inj' : ''}" data-a="cxmgrSel" data-id="${p.id}">
      <span>${posPill(p.pos)}</span><span><b>${esc(p.name)}</b>${p.inj ? `<small>🩺 ${p.inj} hf</small>` : ''}${p.listed ? '<small>💶 satışta</small>' : ''}${inLu ? '<small>★</small>' : ''}</span>
      <span>${p.age}</span><span>${ovrBox(p.ovr, 'xs')}</span><span>${fitBar(p.fit)}</span><span>${morTxt(p.mor)}</span><span class="${rCls(f)}">${f != null ? f.toFixed(1) : '-'}</span><span>${p.yrs}y</span><span>${H.M(valueOf(p))}</span></button>`;
  }
  function tSquad(T) {
    const fmt = fmtOfClub(T, T.club); const lu = lineup(T, fmt); const inLu = new Set(lu.ids);
    const order = { GK: 0, DF: 1, MF: 2, FW: 3 };
    const list = T.squad.slice().sort((a, b) => order[a.pos] - order[b.pos] || b.ovr - a.ovr);
    const p = pById(T, mui.sel) || null;
    const det = p ? (() => {
      const f = formAvg(p);
      return `<section class="ka-card"><div class="ka-h">${posPill(p.pos)} ${esc(POSN[p.pos])}</div>
        <div class="ka-row" style="margin-top:0">${ovrBox(p.ovr)}<div><h3 style="margin:0">${esc(p.name)}</h3><span class="ka-muted">${p.age} yaş · potansiyel ${Math.max(p.ovr, p.pot - 2)}-${Math.max(p.ovr, p.pot + 2)}</span></div></div>
        ${H.meter('Kondisyon', p.fit, p.fit >= 75 ? 'g' : 'y')}${H.meter('Moral', p.mor, 'y')}
        <div class="ka-facts">${H.fact('Maç', p.apps)}${H.fact('Gol', p.g)}${H.fact('Asist', p.a)}${H.fact('Ort.', p.apps ? (p.rs / p.apps).toFixed(1) : '-')}${H.fact('Form', f != null ? f.toFixed(1) : '-')}</div>
        <div class="cxmgr-kv"><span>Sözleşme</span><b>${p.yrs} yıl · ${H.M(p.wage)}/hf</b></div><div class="cxmgr-kv"><span>Piyasa değeri</span><b>${H.M(valueOf(p))}</b></div>
        <div class="cxmgr-kv"><span>Kariyer (bizde)</span><b>${p.tot.apps} maç · ${p.tot.g} gol · ${p.tot.a} asist</b></div>
        <div class="ka-row">${p.yrs <= 2 ? `<button class="btn small" data-a="cxmgrRenew" data-id="${p.id}">📄 Sözleşme Uzat</button>` : ''}
          <button class="btn ghost small" data-a="cxmgrList" data-id="${p.id}">${p.listed ? 'Satış Listesinden Çıkar' : '💶 Satış Listesine Koy'}</button>
          <button class="btn ghost small" data-a="cxmgrRelease" data-id="${p.id}">Serbest Bırak</button></div></section>`;
    })() : `<section class="ka-card">${H.empty('Ayrıntı için bir oyuncu seç.')}</section>`;
    const avgAge = T.squad.length ? (T.squad.reduce((a, x) => a + x.age, 0) / T.squad.length).toFixed(1) : '-';
    return `<div class="ka-grid two wide-l"><section class="ka-card"><div class="ka-h">KADRO · ${T.squad.length} OYUNCU <span class="ka-link" style="cursor:default">Yaş ort. ${avgAge} · Maaş ${H.M(wageBill(T))}/hf</span></div>
      <div class="cxmgr-sq h"><span>Mvk</span><span>Oyuncu</span><span>Yaş</span><span>GNL</span><span>Kondisyon</span><span>Moral</span><span>Form</span><span>Söz.</span><span>Değer</span></div>
      ${list.map(x => sqRow(T, x, inLu.has(x.id))).join('')}</section><div class="ka-col">${det}</div></div>`;
  }

  // ---------------- İLK DİZİLİŞ
  function tLineup(T) {
    const need = fmtsNeeded(T);
    if (!mui.fmt || !need.includes(mui.fmt)) mui.fmt = need[0];
    const fmt = mui.fmt; const st = myStrength(T, fmt); const lu = st.lu; const form = lu.form;
    const subs = need.length > 1 ? `<div class="ka-subtabs">${need.map(f => `<button class="${f === fmt ? 'on' : ''}" data-a="cxmgrFmt" data-f="${f}">${f}v${f} · ${f === fmtOfClub(T, T.club) ? 'Lig' : 'Kupa/Avrupa'}</button>`).join('')}</div>` : '';
    const forms = `<div class="cxmgr-seg">${formsFor(fmt).map(f => `<button class="${f.id === form.id ? 'on' : ''}" data-a="cxmgrForm" data-f="${f.id}">${f.id}<br><small style="font-weight:600">${esc(f.n)}</small></button>`).join('')}</div><div class="cxmgr-tip">${esc(form.tip)}</div>`;
    // saha: forvetler üstte, kaleci altta
    const groups = []; form.s.forEach((pos, i) => { const g = groups.find(x => x.pos === pos); if (g) g.idx.push(i); else groups.push({ pos, idx: [i] }); });
    const pitch = `<div class="cxmgr-pitch">${groups.map(g => `<div class="cxmgr-line">${g.idx.map(i => {
      const p = pById(T, lu.ids[i]); const e = st.effs[i];
      const warn = p && p.pos !== form.s[i];
      return `<button class="cxmgr-slot ${mui.slot === i ? 'sel' : ''}" data-a="cxmgrSlot" data-i="${i}">${posPill(form.s[i])}<b>${p ? esc(shortName(p.name)) : '—'}</b><small>${p ? `${p.ovr} → <span class="${warn ? 'warn' : ''}">${Math.round(e)}</span> · ⚡${Math.round(p.fit)}` : 'Boş'}</small></button>`;
    }).join('')}</div>`).join('')}</div>`;
    const order = { GK: 0, DF: 1, MF: 2, FW: 3 };
    const inLu = new Set(lu.ids);
    const slotPos = mui.slot != null && form.s[mui.slot] ? form.s[mui.slot] : null;
    const list = T.squad.slice().sort((a, b) => slotPos ? (eff(b, slotPos) - eff(a, slotPos)) : (order[a.pos] - order[b.pos] || b.ovr - a.ovr));
    return `${subs}<div class="ka-grid two"><section class="ka-card"><div class="ka-h">DİZİLİŞ · ${fmt}v${fmt} <span class="ka-link" style="cursor:default">Takım gücü <b style="color:#fff">${Math.round(st.r)}</b></span></div>${forms}${pitch}
      <div class="ka-row"><button class="btn small" data-a="cxmgrAuto">🧠 En İyi Kadroyu Kur</button><span class="ka-muted">${mui.slot != null ? 'Yuvaya koymak için sağdan bir oyuncu seç.' : 'Değiştirmek için sahada bir yuvaya tıkla.'}${fmt >= 4 ? ' Kaleci her zaman en arkadaki yuva.' : ''}</span></div></section>
      <section class="ka-card"><div class="ka-h">${slotPos ? `${esc(POSN[slotPos])} YUVASI İÇİN ADAYLAR` : 'OYUNCULAR'}</div>
      <div class="cxmgr-sq h"><span>Mvk</span><span>Oyuncu</span><span>Yaş</span><span>GNL</span><span>Kondisyon</span><span>Moral</span><span>Form</span><span>Söz.</span><span>${slotPos ? 'Yuvada' : 'Değer'}</span></div>
      ${list.map(p => { const f = formAvg(p); return `<button class="cxmgr-sq ${inLu.has(p.id) ? 'sel' : ''} ${p.inj ? 'inj' : ''}" data-a="cxmgrPick" data-id="${p.id}"><span>${posPill(p.pos)}</span><span><b>${esc(p.name)}</b>${p.inj ? `<small>🩺 ${p.inj} hf</small>` : ''}</span><span>${p.age}</span><span>${ovrBox(p.ovr, 'xs')}</span><span>${fitBar(p.fit)}</span><span>${morTxt(p.mor)}</span><span class="${rCls(f)}">${f != null ? f.toFixed(1) : '-'}</span><span>${p.yrs}y</span><span>${slotPos ? `<b>${Math.round(eff(p, slotPos))}</b>` : H.M(valueOf(p))}</span></button>`; }).join('')}</section></div>`;
  }

  // ---------------- TAKTİK
  function tTactics(T) {
    const g = (k, label, tips) => `<div class="ka-lbl">${label}</div><div class="cxmgr-seg">${TAC_ORDER[k].map(v => `<button class="${T.tac[k] === v ? 'on' : ''}" data-a="cxmgrTac" data-g="${k}" data-v="${v}">${TAC[k][v].n}</button>`).join('')}</div><div class="cxmgr-tip">${tips[T.tac[k]]}</div>`;
    const u = upcoming();
    return `<div class="ka-grid two"><section class="ka-card"><div class="ka-h">OYUN PLANI</div>
      ${g('m', 'Oyun Anlayışı', { sav: 'Geride kalabalık, kontra atak. Daha az gol yer, daha az atar. Güçlü rakibe karşı ekstra etkili.', den: 'Ne çok açık ne çok kapalı.', huc: 'Rakibi kendi yarısına hapset. Bol pozisyon, ama arkada boşluk. Zayıf rakibe karşı ekstra etkili.' })}
      ${g('p', 'Pres Yoğunluğu', { dus: 'Enerji saklanır, oyuncular daha az yorulur; rakip rahat oynar.', orta: 'Standart baskı.', yuk: 'Topu önde kazanırsın (+güç), ama oyuncular çok daha hızlı yorulur.' })}
      ${g('t', 'Tempo', { yavas: 'Topu ayakta tut; maç daha az gollü ve kontrollü geçer.', normal: 'Doğal akış.', hizli: 'Dikine ve hızlı; iki kale de daha çok pozisyon görür, yorgunluk artar.' })}
      <p class="ka-muted">Taktikler hem simülasyon olasılıklarını hem de “İzle” modunda botların hız/tepki/şut kararlarını değiştirir. Maç sırasında sağ üstteki teknik alan panelinden (ya da 1-6 tuşlarıyla) anında değiştirebilirsin.</p></section>
      <section class="ka-card"><div class="ka-h">ETKİ ÖNİZLEME</div>${u && u.fx ? `<div class="ka-next-vs">${H.teamLine(u.home)}<span class="ka-vs">VS</span>${H.teamLine(u.away, true)}</div>${probBar(u.p)}<p class="ka-muted">Sıradaki maç için mevcut kadro ve taktikle tahmini olasılıklar. Ayarları değiştir, farkı gör.</p>` : H.empty('Sıradaki haftada maç yok.')}</section></div>`;
  }

  // ---------------- TRANSFER
  function tTransfer(T) {
    const open = canTransfer(T);
    const head = `<section class="ka-card"><div class="ka-facts lg">${H.fact('Transfer bütçesi', H.M(T.budget))}${H.fact('Maaş', `${H.M(wageBill(T))} / ${H.M(T.wageCap)}`)}${H.fact('Kadro', `${T.squad.length}/18`)}${H.fact('Dönem', open ? 'AÇIK' : 'KAPALI')}</div>
      ${open ? '' : '<div class="ka-alert">🔒 Transfer dönemi kapalı. Yaz (hazırlık kampı) ve kış (devre arası) haftalarında açılır. Satış listesine koyduğun oyunculara dönem açılınca teklif gelir.</div>'}</section>`;
    const sub = `<div class="ka-subtabs">${[['market', 'Piyasa'], ['bids', `Gelen Teklifler (${(T.bids || []).length})`], ['list', 'Satış Listesi']].map(([id, n]) => `<button class="${mui.trSub === id ? 'on' : ''}" data-a="cxmgrTr" data-s="${id}">${n}</button>`).join('')}</div>`;
    let body = '';
    if (mui.trSub === 'market') {
      const m = T.market || [];
      body = `<section class="ka-card"><div class="ka-h">PİYASADAKİ OYUNCULAR</div>${!open ? H.empty('Dönem kapalı; piyasa dönem başında yenilenir.') : !m.length ? H.empty('Piyasada ilginç oyuncu kalmadı.') : `
        <div class="cxmgr-sq mk h"><span>Mvk</span><span>Oyuncu</span><span>Yaş</span><span>GNL</span><span>Kulübü</span><span>Bedel</span><span>Maaş</span></div>
        ${m.map(p => `<button class="cxmgr-sq mk ${mui.mSel === p.id ? 'sel' : ''}" data-a="cxmgrMSel" data-id="${p.id}"><span>${posPill(p.pos)}</span><span><b>${esc(p.name)}</b>${p.age <= 20 ? `<small>POT ${Math.max(p.ovr, p.pot - 3)}+</small>` : ''}</span><span>${p.age}</span><span>${ovrBox(p.ovr, 'xs')}</span><span>${esc(cName(p.club))}</span><span>${H.M(p.ask)}</span><span>${H.M(p.wage)}</span></button>
          ${mui.mSel === p.id ? `<div class="ka-row" style="margin:6px 0 10px 44px"><button class="btn primary small" data-a="cxmgrBuy" data-id="${p.id}">✍️ ${H.M(p.ask)} Teklif Et</button>${p.neg ? '<span class="ka-muted">Pazarlık yapıldı</span>' : `<button class="btn ghost small" data-a="cxmgrHaggle" data-id="${p.id}">🤝 Pazarlık Yap</button>`}<span class="ka-muted">Değer ${H.M(p.val)} · bizde ${Math.round(eff(p, p.pos))} güç</span></div>` : ''}`).join('')}`}</section>`;
    } else if (mui.trSub === 'bids') {
      const bs = T.bids || [];
      body = `<section class="ka-card"><div class="ka-h">OYUNCULARIMIZA GELEN TEKLİFLER</div>${!bs.length ? H.empty('Şu an masada teklif yok.') : bs.map(b => { const p = pById(T, b.pid); if (!p) return ''; return `<div class="cxmgr-kv"><span>${posPill(p.pos)} <b style="color:#fff">${esc(p.name)}</b> (${p.ovr}) · ${esc(cName(b.club))}${b.uns ? ' · <i>istenmeyen teklif</i>' : ''}</span><b>${H.M(b.fee)} <small class="ka-muted">değer ${H.M(valueOf(p))}</small></b></div>
        <div class="ka-row end" style="margin-top:4px"><button class="btn primary small" data-a="cxmgrSell" data-id="${b.id}" ${open ? '' : 'disabled'}>Kabul Et</button><button class="btn ghost small" data-a="cxmgrRejBid" data-id="${b.id}">Reddet</button></div>`; }).join('')}</section>`;
    } else {
      const ls = T.squad.filter(p => p.listed);
      body = `<section class="ka-card"><div class="ka-h">SATIŞ LİSTESİ</div>${!ls.length ? H.empty('Satış listesinde oyuncu yok. Kadro sekmesinden oyuncu seçip listeye koyabilirsin.') : ls.map(p => `<div class="cxmgr-kv"><span>${posPill(p.pos)} <b style="color:#fff">${esc(p.name)}</b> · ${p.age} yaş · ${p.ovr}</span><b>${H.M(valueOf(p))} <button class="ka-link" data-a="cxmgrList" data-id="${p.id}">Listeden çıkar</button></b></div>`).join('')}</section>`;
    }
    return head + sub + body;
  }

  // ---------------- FİKSTÜR
  function tFix(T) {
    const lid = leagueOf(T, T.club); const L = T.w.L[lid];
    const rows = [];
    for (let i = 0; i < T.w.cal.length; i++) {
      const e = entry(T, i); const label = weekLabel(T, i);
      const pl = T.ss.played.find(x => x.i === i);
      const now = i === T.w.week;
      let h = null, a = null, sc = null, comp = '', res = '';
      if (pl) { h = pl.h; a = pl.a; sc = `${pl.gh}-${pl.ga}`; comp = pl.compName + ' · ' + pl.round; res = pl.o > 0 ? 'G' : pl.o < 0 ? 'M' : 'B'; }
      else if (e.k === 'L' && L && i >= T.w.week) { const pr = (L.fix[e.n] || []).find(p => p[0] === T.club || p[1] === T.club); if (pr) { h = pr[0]; a = pr[1]; comp = lName(lid) + ' · ' + (e.n + 1) + '. Hafta'; } }
      else if (now && (e.k === 'C' || e.k === 'E')) { const fx = myFixture(T); if (fx) { h = fx.h; a = fx.a; comp = fx.compName + ' · ' + fx.round; } }
      if (h) rows.push(`<div class="cxmgr-fx ${now ? 'now' : ''}"><span><small>${esc(label)}</small></span><span class="rt ${h === T.club ? 'me' : ''}">${esc(cName(h))}</span><b>${sc || 'vs'}</b><span class="${a === T.club ? 'me' : ''}">${esc(cName(a))}<small> · ${esc(comp)}</small></span><span>${res ? `<i class="cxmgr-res ${res}">${res}</i>` : ''}</span></div>`);
      else if (e.k === 'C' || e.k === 'E' || e.k === 'pre' || e.k === 'win' || e.k === 'end') {
        const nm = { C: 'Kupa haftası', E: 'Avrupa haftası', pre: 'Hazırlık · yaz transfer dönemi', win: 'Devre arası · kış transfer dönemi', end: 'Sezon sonu' }[e.k];
        rows.push(`<div class="cxmgr-fx ${now ? 'now' : ''}"><span><small>${esc(label)}</small></span><span class="rt ka-muted">${esc(nm)}</span><b>·</b><span class="ka-muted">${i < T.w.week || e.k === 'pre' || e.k === 'win' || e.k === 'end' ? '' : 'kura bekleniyor'}</span><span></span></div>`);
      }
    }
    return `<section class="ka-card"><div class="ka-h">${esc(seasonTxt(T))} FİKSTÜRÜ</div>${rows.join('')}</section>`;
  }

  // ---------------- PUAN DURUMU
  function tTable(T) {
    const ls = LGS();
    if (!mui.tsel) mui.tsel = T.club ? leagueOf(T, T.club) : 'tr1';
    const subs = ls.map(l => [l.id, lName(l.id)]);
    for (const cid in T.w.cups) subs.push(['cup:' + cid, Cr.cupName(cid)]);
    for (const eu of euroList(T)) subs.push(['euro:' + eu.id, Cr.cupName(eu.id)]);
    if (mui.tsel === 'euro') mui.tsel = 'euro:ucl';
    const sel = mui.tsel; let body;
    if (sel.startsWith('euro:') && T.w.euro && T.w.euro[sel.slice(5)]) { const eu = T.w.euro[sel.slice(5)]; body = koHtml(eu.rounds) + (!eu.rounds.length ? H.empty('Eleme turları henüz başlamadı. Katılımcılar: ' + eu.all.map(cName).join(', ')) : '') + (eu.winner ? `<div class="ka-alert g">🏆 Şampiyon: ${esc(cName(eu.winner))}</div>` : ''); }
    else if (sel.startsWith('cup:')) { const c = T.w.cups[sel.slice(4)]; body = c ? koHtml(c.rounds) + (!c.rounds.length ? H.empty('Kura henüz çekilmedi. Takımlar: ' + c.all.map(cName).join(', ')) : '') + (c.winner ? `<div class="ka-alert g">🏆 Şampiyon: ${esc(cName(c.winner))}</div>` : '') : H.empty('Kupa yok.'); }
    else body = `<section class="ka-card"><div class="ka-h">${esc(lName(sel))}</div>${tableHtml(tableRows(T, sel))}</section>`;
    return `<div class="ka-subtabs">${subs.map(([id, n]) => `<button class="${sel === id ? 'on' : ''}" data-a="cxmgrTSel" data-id="${esc(id)}">${esc(n)}</button>`).join('')}</div>${body}`;
  }

  // ---------------- YÖNETİM
  function tBoard(T) {
    const o = T.obj || {};
    const pos = myPos(T);
    const onTrack = pos && pos <= o.target;
    return `<div class="ka-grid two"><section class="ka-card"><div class="ka-h">YÖNETİM KURULU</div>
      <div class="cxmgr-big">${Math.round(T.board)}<small class="ka-muted" style="font-size:14px"> / 100</small></div><p><b>${esc(boardLabel(T.board))}</b></p>
      ${H.meter('Yönetim güveni', T.board, T.board >= 55 ? 'g' : T.board >= 30 ? 'y' : '')}${H.meter('Taraftar', T.fans, 'b')}
      <p class="ka-muted">Güven, beklentiye göre alınan sonuçlarla değişir: favori olduğun maçı kaybetmek çok, sürpriz galibiyetler çok değerli. Güven 12'nin altına düşerse ya da sezon hedefi tutmazsa görevine son verilebilir.</p></section>
      <section class="ka-card"><div class="ka-h">SEZON HEDEFLERİ</div>
      <div class="cxmgr-kv"><span>Lig hedefi</span><b>${esc(o.text || '-')}</b></div>
      <div class="cxmgr-kv"><span>Beklenen sıra (kadro gücüne göre)</span><b>${o.exp || '-'}.</b></div>
      <div class="cxmgr-kv"><span>Şu anki sıra</span><b class="${onTrack ? 'r-hi' : 'r-bad'}">${pos ? pos + '.' : '-'} ${pos ? (onTrack ? '· hedefte' : '· hedefin gerisinde') : ''}</b></div>
      ${o.cup ? `<div class="cxmgr-kv"><span>Kupa</span><b>${esc(o.cup)}${T.ss.cupOut ? ` · ${esc(inRound(T.ss.cupOut))} elendi` : ''}</b></div>` : ''}
      ${o.euro ? `<div class="cxmgr-kv"><span>Avrupa</span><b>${esc(o.euro)}${T.ss.euroOut ? ` · ${esc(inRound(T.ss.euroOut))} elendi` : ''}</b></div>` : ''}
      <div class="cxmgr-kv"><span>Sözleşmen</span><b>${T.contract ? `${T.contract.years} yıl · ${H.M(T.contract.wage)}/hf` : '-'}</b></div>
      <div class="cxmgr-kv"><span>Sezon bütçesi</span><b>${H.M(T.budget)}</b></div></section></div>`;
  }

  // ---------------- KARİYER
  function tCareer(T) {
    const s = summary(T);
    return `<div class="ka-grid two"><section class="ka-card"><div class="ka-h">TEKNİK DİREKTÖR KARNESİ</div>
      <div class="ka-facts lg">${H.fact('Maç', s.games)}${H.fact('G', s.w)}${H.fact('B', s.d)}${H.fact('M', s.l)}${H.fact('Galibiyet %', s.pct)}</div>
      <div class="ka-facts">${H.fact('İtibar', s.rep + ' · ' + s.title)}${H.fact('Kupa', s.trophies.length)}${H.fact('Ödül', s.awards.length)}${H.fact('Kovulma', s.sacked)}${H.fact('Kazanç', H.M(s.earned))}</div>
      <div class="ka-lbl">SEZONLAR</div>
      ${(T.hist || []).length ? T.hist.slice().reverse().map(h => `<div class="cxmgr-kv"><span>${h.year}-${String(h.year + 1).slice(2)} · ${esc(cName(h.club))} · ${esc(lName(h.league))}</span><b>${h.pos ? h.pos + '.' : '-'} · ${h.w}G ${h.d}B ${h.l}M${h.met === true ? ' · ✅' : h.met === false ? ' · ❌' : ''}${h.note ? ' · ' + esc(h.note) : ''}</b></div>`).join('') : H.empty('Henüz tamamlanmış sezon yok.')}
      </section><div class="ka-col"><section class="ka-card"><div class="ka-h">KUPALAR & ÖDÜLLER</div><div class="ka-troph">${s.trophies.map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t.name)}</b><small>${t.year} · ${esc(t.clubName || '')}</small></div>`).join('')}${s.awards.map(a => `<div class="ka-tro"><span>🏅</span><b>${esc(a.name)}</b><small>${a.year}</small></div>`).join('')}</div>${!s.trophies.length && !s.awards.length ? H.empty('Vitrin henüz boş.') : ''}</section>
      <section class="ka-card"><div class="ka-h">AYARLAR</div><div class="ka-row between"><span>İzlenen maç süresi</span><div class="seg">${[120, 180, 240, 300].map(t => `<button class="${T.opt.time === t ? 'on' : ''}" data-a="cxmgrTime" data-v="${t}">${t / 60} dk</button>`).join('')}</div></div>
      <div class="ka-row"><button class="btn ghost" data-a="cxmgrQuitAsk">👋 Teknik Direktörlüğü Bırak</button><button class="btn ghost small" data-a="cxmgrExit">Emeklilik ekranına dön</button></div></section></div></div>`;
  }

  // ---------------- GÖRÜNÜMLER
  function vHub() {
    const T = cur(); if (!T || !T.on) return vGone();
    if (T.done) { UI._ui.view = 'retired'; return H.topbar('Teknik Direktör', '') + `<main class="ka-main">${H.empty('Teknik direktörlük kariyeri tamamlandı.')}<div class="ka-row center"><button class="btn primary" data-a="cxmgrExit">Özet Ekranı</button></div></main>`; }
    if (T.cer) return vCer();
    if (!T.club && !['home', 'table', 'career'].includes(mui.tab)) mui.tab = 'home';
    const R = { home: tHome, squad: tSquad, lineup: tLineup, tactics: tTactics, transfer: tTransfer, fix: tFix, table: tTable, board: tBoard, career: tCareer };
    let body; try { body = (R[mui.tab] || tHome)(T); } catch (e) { log(e); body = H.empty('Bu bölüm açılamadı.'); }
    return H.topbar('', '', tabsNav()) + band(T) + `<main class="ka-main">${body}</main>`;
  }
  function vGone() { return H.topbar('Teknik Direktör', '') + `<main class="ka-main">${H.empty('Teknik direktörlük kariyeri bulunamadı.')}<div class="ka-row center"><button class="btn primary" data-a="cxmgrExit">Geri</button></div></main>`; }
  function vJobs() {
    const T = cur(); if (!T || !T.on) return vGone();
    const offs = T.offers || [];
    if (!mui.offSel || !offs.some(o => o.id === mui.offSel)) mui.offSel = offs[0] ? offs[0].id : null;
    const o = offs.find(x => x.id === mui.offSel);
    const detail = o ? (() => {
      const c = clubObj(T, o.club);
      const lid = leagueOf(T, o.club);
      return `<section class="ka-card"><div class="ka-h">GÖRÜŞME MASASI</div><div class="ka-row" style="margin-top:0">${H.badge(c, 'xl')}<div><h2>${esc(c.name)}</h2><span class="ka-muted">${esc(lName(lid))} · ${esc(c.city || '')}</span></div></div>
        <div class="ka-facts lg">${H.fact('Kadro gücü', c.rating)}${H.fact('Lig sırası (beklenen)', expectedPos(T, o.club) + '.')}${H.fact('Format', (lgOf(lid).fmt || 5) + 'v' + (lgOf(lid).fmt || 5))}</div>
        <div class="cxmgr-kv"><span>Yönetimin hedefi</span><b>${esc(o.obj)}</b></div><div class="cxmgr-kv"><span>Transfer bütçesi</span><b>${H.M(o.budget)}</b></div>
        <div class="cxmgr-kv"><span>Maaşın</span><b>${H.M(o.wage)}/hf</b></div><div class="cxmgr-kv"><span>Sözleşme</span><b>${o.years} yıl</b></div>
        ${o.note ? `<div class="ka-alert g">⭐ ${esc(o.note)}</div>` : ''}
        <div class="ka-row"><button class="btn primary big-go" data-a="cxmgrAccept" data-id="${o.id}" data-autofocus>✍️ İmzala</button><button class="btn ghost" data-a="cxmgrDecline" data-id="${o.id}">Geri Çevir</button></div></section>`;
    })() : `<section class="ka-card">${H.empty('Masada teklif kalmadı. Merkezden haftaları ilerletebilirsin.')}<div class="ka-row center"><button class="btn primary" data-a="cxmgrHome">Merkeze Git</button></div></section>`;
    const first = !T.club && !(T.hist || []).length && !(T.tot.w + T.tot.d + T.tot.l);
    return H.topbar('Teknik Direktörlük', first ? 'İlk iş teklifleri' : 'İş teklifleri') + `<main class="ka-main">
      <div class="cxmgr-intro">${H.hero(mgrChar(), '')}<div><div class="ka-lbl">${first ? 'KULÜBEDE YENİ BİR SAYFA' : 'TELEFON ÇALIYOR'}</div><h1>${esc(T.name.toUpperCase())}</h1>
        <p class="ka-muted">${first ? `Futbolculuk mirasın (<b>${esc(T.legend)}</b>) kapıları açtı. Küçük kulüpler tecrübesiz hocalara şans verir; efsaneleri büyükler arar.` : `İtibarın: <b>${Math.round(T.rep)}</b> · ${esc(repTitle(T.rep))}.`} Bir teklif seç ve projeni başlat.</p></div></div>
      <div class="ka-grid two"><section class="ka-card"><div class="ka-h">TEKLİFLER · ${offs.length}</div>${offs.map(x => { const c = clubObj(T, x.club); return `<button class="cxmgr-job ${x.id === mui.offSel ? 'sel' : ''}" data-a="cxmgrOff" data-id="${x.id}">${H.badge(c, 'lg')}<span><b>${esc(c.name)}</b><small>${esc(lName(leagueOf(T, x.club)))} · Hedef: ${esc(x.obj)}</small>${x.note ? `<small class="note">⭐ ${esc(x.note)}</small>` : ''}</span>${ovrBox(c.rating, 'sm')}</button>`; }).join('') || H.empty('Teklif yok.')}</section>${detail}</div></main>`;
  }
  function vPre() {
    const T = cur(); const u = upcoming();
    if (!T || !u || !u.fx) { UI._ui.view = 'cxmgr'; return vHub(); }
    const st = myStrength(T, u.fmt); const lu = st.lu;
    const side = (c, lbl, right) => `<div class="ka-pm-side ${right ? 'rt' : ''}"><div class="ka-pm-vert">${lbl}</div>${H.cv(H.kitChar(c, right ? 0 : 10), 'ka-pm-kit', { still: false, look: right ? Math.PI : 0, scale: 0.3 }, true)}<b>${esc(c.name.toUpperCase())}</b>${ovrBox(c.rating)}</div>`;
    const luHtml = lu.players.map((p, i) => `<div class="cxmgr-rate">${posPill(lu.form.s[i])}<span>${esc(p.name)}</span><small class="ka-muted">${p.ovr}</small><small class="ka-muted">⚡${Math.round(p.fit)}</small><b>${Math.round(st.effs[i])}</b></div>`).join('');
    return H.topbar(u.compName, u.round + ' · ' + u.label) + `<main class="ka-main ka-pm">${side(u.home, 'EV')}
      <div class="ka-pm-mid"><div class="ka-pm-comp">${esc(u.compName)}<small>${esc(u.round)} · ${u.fmt}v${u.fmt} · ${u.allowDraw ? 'beraberlik olabilir' : 'eleme maçı'}</small></div>
        ${probBar(u.p)}
        <div class="ka-lbl">İLK DİZİLİŞ · ${esc(lu.form.id)} ${esc(lu.form.n)}</div>${luHtml}
        <div class="ka-lbl">TAKTİK</div><div class="ka-next-meta"><span class="ka-pill">${TAC.m[T.tac.m].n}</span><span class="ka-pill">Pres: ${TAC.p[T.tac.p].n}</span><span class="ka-pill">Tempo: ${TAC.t[T.tac.t].n}</span></div>
        <div class="ka-row center"><button class="btn small" data-a="cxmgrTab" data-t="lineup">Kadroyu Düzenle</button><button class="btn small" data-a="cxmgrTab" data-t="tactics">Taktik</button></div>
        <div class="ka-row center"><button class="btn primary big-go" data-a="cxmgrWatch" data-autofocus>📺 İzle ve Yönet</button><button class="btn ghost" data-a="cxmgrSim">Sonucu Simüle Et</button></div>
        <p class="ka-muted center">İzlerken sağ üstteki teknik alandan taktiği anında değiştirebilirsin.</p></div>
      ${side(u.away, 'DEPLASMAN', true)}</main>`;
  }
  function vPost() {
    const T = cur(); const m = mui.post;
    if (!T || !m) { UI._ui.view = 'cxmgr'; return vHub(); }
    const res = m.outcome > 0 ? 'GALİBİYET' : m.outcome < 0 ? 'MAĞLUBİYET' : 'BERABERLİK';
    const rows = m.rows.slice().sort((a, b) => b.r - a.r);
    const lid = m.fx.comp === 'league' ? m.fx.cid : null;
    const n = lid ? (m.weekN != null ? m.weekN : null) : null;
    const others = lid && n != null ? ((T.w.L[lid].res[n] || []).filter(r => !(r[0] === m.fx.h && r[1] === m.fx.a))) : [];
    return H.topbar('Maç Sonu', m.compName + ' · ' + m.round) + `<main class="ka-main"><div class="ka-post">
      <div class="ka-post-score ${m.outcome > 0 ? 'w' : m.outcome < 0 ? 'l' : 'd'}">${H.teamLine(m.home)}<div class="ka-post-num">${m.score[0]}<i>-</i>${m.score[1]}<small>${res}${m.et ? ' · uzatma/penaltı' : ''}${m.simulated ? ' · simüle' : ' · izlendi'}</small></div>${H.teamLine(m.away, true)}</div>
      <div class="ka-grid two"><section class="ka-card"><div class="ka-h">OYUNCU NOTLARI</div>
        ${rows.map(x => `<div class="cxmgr-rate">${posPill(x.pos)}<span>${esc(x.name)}${m.motm && m.motm.id === x.id ? ' ⭐' : ''}</span><small>${x.g ? '⚽' + (x.g > 1 ? x.g : '') : ''}</small><small>${x.a ? '🅰️' + (x.a > 1 ? x.a : '') : ''}</small><b class="${rCls(x.r)}">${x.r.toFixed(1)}</b></div>`).join('')}
        ${m.injuries.length ? `<div class="ka-alert red">🩺 ${m.injuries.map(x => `${esc(x.name)} (${x.w} hf)`).join(', ')}</div>` : ''}</section>
      <div class="ka-col"><section class="ka-card"><div class="ka-h">BASIN TOPLANTISI</div><div class="cxmgr-quote">“${esc(m.quote)}”</div><p class="ka-muted">${esc(m.head)}</p>
        ${m.scorers.length ? `<div class="cxmgr-kv"><span>Gollerimiz</span><b>${esc(m.scorers.join(', '))}</b></div>` : ''}
        <div class="cxmgr-kv"><span>Yönetim güveni</span><b class="${m.boardDelta >= 0 ? 'r-hi' : 'r-bad'}">${m.boardDelta >= 0 ? '+' : ''}${m.boardDelta} → ${Math.round(T.board)}</b></div>
        <div class="cxmgr-kv"><span>Taktik</span><b>${esc(m.form)} · ${TAC.m[m.tac.m].n} · Pres ${TAC.p[m.tac.p].n}</b></div></section>
        ${others.length ? `<section class="ka-card"><div class="ka-h">HAFTANIN DİĞER SONUÇLARI</div>${others.map(r => `<div class="ka-kom"><span>${esc(cName(r[0]))}</span><b>${r[2]}-${r[3]}</b><span>${esc(cName(r[1]))}</span></div>`).join('')}</section>` : ''}</div></div>
      <div class="ka-row center"><button class="btn primary big-go" data-a="cxmgrPostDone" data-autofocus>Devam →</button></div></div></main>`;
  }
  function vCer() {
    const T = cur(); const c = T && T.cer;
    if (!c) { UI._ui.view = 'cxmgr'; return vHub(); }
    const offs = (T.offers || []);
    const renew = offs.find(o => o.id === c.renew);
    const jobs = offs.filter(o => o.id !== c.renew);
    const verdict = c.sacked ? '<div class="ka-alert red">🚪 Yönetim görevine son verdi. Yeni bir kulüp bulman gerekecek.</div>'
      : c.contractEnded ? '<div class="ka-alert">📄 Sözleşmen sona erdi ve uzatılmadı.</div>'
      : c.obj ? (c.met ? `<div class="ka-alert g">✅ Hedef tuttu: ${esc(c.obj)} (bitiriş ${c.pos}.)</div>` : `<div class="ka-alert red">❌ Hedef tutmadı: ${esc(c.obj)} (bitiriş ${c.pos}.)</div>`) : '';
    const lg = c.league;
    return H.topbar('Sezon Sonu', `${c.year - 1}-${String(c.year).slice(2)} değerlendirmesi`) + `<main class="ka-main"><div class="ka-cer">
      <div class="ka-grid two"><div class="ka-col">
        ${c.trophies.length || c.awards.length ? `<section class="ka-card gold"><div class="ka-h">SEZONUN KAZANIMLARI</div><div class="ka-troph">${c.trophies.map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t)}</b></div>`).join('')}${c.awards.map(a => `<div class="ka-tro"><span>🏅</span><b>${esc(a.name)}</b><small>${esc(a.detail)}</small></div>`).join('')}</div></section>` : ''}
        <section class="ka-card"><div class="ka-h">KARNE</div>${c.club ? `<div class="ka-facts lg">${H.fact('Sıra', c.pos + '.')}${H.fact('G', c.record.w)}${H.fact('B', c.record.d)}${H.fact('M', c.record.l)}${H.fact('Gol', c.record.gf + '-' + c.record.ga)}</div>` : '<p class="ka-muted">Bu sezonu kulübesiz geçirdin.</p>'}
          ${verdict}
          ${c.club ? `<div class="cxmgr-kv"><span>Yönetim</span><b>${c.board} · ${esc(boardLabel(c.board))}</b></div><div class="cxmgr-kv"><span>İtibar</span><b>${c.repTo} · ${esc(repTitle(c.repTo))}</b></div>` : ''}
          ${c.cupOut ? `<div class="cxmgr-kv"><span>Kupa</span><b>${esc(inRound(c.cupOut))} elendi</b></div>` : ''}${c.euroOut ? `<div class="cxmgr-kv"><span>Avrupa</span><b>${esc(inRound(c.euroOut))} elendi</b></div>` : ''}
          ${c.topScorer ? `<div class="cxmgr-kv"><span>Gol kralımız</span><b>${esc(c.topScorer.name)} · ${c.topScorer.g}</b></div>` : ''}
          ${c.prize ? `<div class="cxmgr-kv"><span>Lig ödül parası</span><b>${H.M(c.prize)}</b></div>` : ''}${c.budget != null && !c.sacked ? `<div class="cxmgr-kv"><span>Yeni sezon bütçesi</span><b>${H.M(c.budget)}</b></div>` : ''}</section>
        ${c.left.length || c.youth.length ? `<section class="ka-card"><div class="ka-h">KADRO DEĞİŞİMİ</div>${c.left.map(x => `<div class="cxmgr-kv"><span>👋 ${esc(x.name)}</span><b>${esc(x.why)}</b></div>`).join('')}${c.youth.map(y => `<div class="cxmgr-kv"><span>🌱 ${esc(y.name)} ${posPill(y.pos)}</span><b>Altyapı · ${y.ovr} (pot. ${y.pot})</b></div>`).join('')}</section>` : ''}
      </div><div class="ka-col">
        ${c.table ? `<section class="ka-card"><div class="ka-h">${esc(lName(lg))} · SON TABLO</div>${tableHtml(c.table)}</section>` : ''}
        <section class="ka-card"><div class="ka-h">ŞAMPİYONLAR</div>${c.champions.map(x => `<div class="ka-aw"><small>${esc(lName(x.league))}</small><b>${esc(cName(x.club))}</b></div>`).join('')}</section>
      </div></div>
      <section class="ka-card"><div class="ka-h">GELECEK</div>
        ${renew ? `<div class="cxmgr-off">${H.badge(clubObj(T, renew.club), 'sm')}<span><b>${esc(cName(renew.club))} sözleşmeni uzatmak istiyor</b><small>Yönetim projene güveniyor</small></span><b>${renew.years} yıl · ${H.M(renew.wage)}/hf</b><button class="btn primary small" data-a="cxmgrCerJob" data-id="${renew.id}">Uzat</button></div>` : ''}
        ${jobs.length ? jobs.map(o => { const k = clubObj(T, o.club); return `<div class="cxmgr-off">${H.badge(k, 'sm')}<span><b>${esc(k.name)}</b><small>${esc(lName(leagueOf(T, o.club)))} · Hedef: ${esc(o.obj)}${o.note ? ' · ⭐ ' + esc(o.note) : ''}</small></span><b>${H.M(o.budget)} bütçe · ${H.M(o.wage)}/hf</b><button class="btn small" data-a="cxmgrCerJob" data-id="${o.id}">İmzala</button></div>`; }).join('') : '<p class="ka-muted">Başka kulüplerden teklif yok.</p>'}
        <div class="ka-row center"><button class="btn ghost" data-a="cxmgrQuitAsk">👋 Teknik Direktörlüğü Bırak</button>
          <button class="btn primary big-go" data-a="cxmgrCerGo" data-autofocus>${T.club && !renew ? `${esc(cName(T.club))} ile Devam →` : renew ? 'Uzatmadan Ayrıl →' : 'Yeni Sezona Geç →'}</button></div></section>
    </div></main>`;
  }
  X.view('cxmgr', vHub); X.view('cxmgrJobs', vJobs); X.view('cxmgrPre', vPre); X.view('cxmgrPost', vPost); X.view('cxmgrCer', vCer);

  // ---------------- emeklilik ekranı yuvası
  X.slot('retired', () => {
    const T = cur(); if (!T) return '';
    if (!T.on) return `<section class="ka-card cxmgr-ret"><div class="ka-h">TEKNİK DİREKTÖRLÜK</div>
      <div class="ka-row" style="margin-top:0"><div style="flex:1;min-width:240px"><h3>Kulübeye geç</h3><p class="ka-muted">Futbolculuk bitti ama oyun bitmedi. Lisansını al, iş tekliflerini değerlendir: kadro kur, taktik belirle, transfer yap, yönetimi memnun et. Efsaneler büyük kulüplerden, emektarlar alt liglerden teklif alır.</p></div>
      <button class="btn primary big-go" data-a="cxmgrStart">📋 Teknik Direktör Ol</button></div></section>`;
    const s = summary(T);
    return `<section class="ka-card cxmgr-ret"><div class="ka-h">TEKNİK DİREKTÖRLÜK KARİYERİ ${s.done ? '· TAMAMLANDI' : ''}</div>
      <div class="ka-facts lg">${H.fact('Sezon', T.season - (T.done ? 0 : 0))}${H.fact('Maç', s.games)}${H.fact('Galibiyet %', s.pct)}${H.fact('Kupa', s.trophies.length)}${H.fact('Ödül', s.awards.length)}${H.fact('İtibar', s.rep)}</div>
      <p class="ka-muted">${s.club ? `Şu an ${esc(cName(s.club))} kulübesinde · ` : s.done ? '' : 'Şu an kulüpsüz · '}${esc(s.title)}${s.clubs.length ? ' · Kulüpler: ' + s.clubs.map(c => esc(c.name)).filter((x, i, a) => a.indexOf(x) === i).join(', ') : ''}</p>
      ${s.trophies.length ? `<div class="ka-troph">${s.trophies.slice(-6).map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t.name)}</b><small>${t.year}</small></div>`).join('')}</div>` : ''}
      ${s.done ? '' : '<div class="ka-row"><button class="btn primary big-go" data-a="cxmgrOpen">Kulübeye Dön →</button></div>'}</section>`;
  });

  // ---------------- eylemler
  const rerender = () => UI.render();
  const goHub = (tab) => { if (tab) mui.tab = tab; UI.go('cxmgr'); };
  function weekModal(reps) {
    const T = cur(); reps = (Array.isArray(reps) ? reps : [reps]).filter(Boolean);
    if (!reps.length) { rerender(); return; }
    const sacked = reps.some(r => r.sacked);
    const ns = (T.news || []).slice(0, Math.min(6, reps.length + 2));
    UI.modal(`<h3>${reps.length > 1 ? reps.length + ' hafta geçti' : esc(reps[0].label)}</h3>
      ${sacked ? '<div class="ka-alert red">🚪 Görevine son verildi.</div>' : ''}
      ${ns.map(n => `<p><b>${n.ic} ${esc(n.t)}</b><br><span class="ka-muted">${esc(String(n.b).split('\n')[0])}</span></p>`).join('')}
      <div class="ka-row end">${T && !T.club && T.offers && T.offers.length ? '<button class="btn" data-a="cxmgrJobs">Teklifleri Gör</button>' : ''}<button class="btn primary" data-a="closeModal">Tamam</button></div>`);
  }
  function afterWeek(rep) {
    const T = cur();
    if (!rep) { goHub(); return; }
    if (rep.cer) { UI.go('cxmgrCer'); return; }
    if (rep.match) { rep.match.weekN = rep.kind === 'L' && T ? entry(T, T.w.week - 1).n : null; mui.post = rep.match; UI.go('cxmgrPost'); return; }
    UI._ui.view = 'cxmgr'; weekModal(rep);
  }
  const act = (name, fn) => X.action(name, (b, e) => { try { fn(b, e); } catch (err) { log(err); UI.toast('Bir şeyler ters gitti: ' + err.message); } });
  act('cxmgrStart', () => { const r = start(); sfx(r.ok); if (!r.ok) { UI.toast(r.msg); return; } mui.offSel = null; UI.go('cxmgrJobs'); });
  act('cxmgrOpen', () => { sfx(true); const T = cur(); if (!T || !T.on) return; mui.tab = 'home'; UI.go(T.cer ? 'cxmgrCer' : !T.club && T.offers.length && !(T.tot.w + T.tot.d + T.tot.l) ? 'cxmgrJobs' : 'cxmgr'); });
  act('cxmgrExit', () => { sfx(); UI.go('retired'); });
  act('cxmgrHome', () => { sfx(); goHub('home'); });
  act('cxmgrTab', (b) => { sfx(); mui.tab = b.dataset.t; mui.slot = null; UI.go('cxmgr'); const m = document.querySelector('#careerScreen .ka-main'); if (m) m.scrollTop = 0; });
  act('cxmgrJobs', () => { sfx(); mui.offSel = null; UI.go('cxmgrJobs'); });
  act('cxmgrOff', (b) => { sfx(); mui.offSel = +b.dataset.id; rerender(); });
  act('cxmgrAccept', (b) => { const r = acceptJob(+b.dataset.id); sfx(r.ok); UI.toast(r.msg, 2600); if (r.ok) goHub('home'); else rerender(); });
  act('cxmgrDecline', (b) => { declineJob(+b.dataset.id); sfx(); const T = cur(); if (T && !T.club && !T.offers.length) { genJobOffers(T, 1, { ensure: true, boost: -5 }); save(); } rerender(); });
  act('cxmgrWeek', () => { sfx(); afterWeek(week(null)); });
  act('cxmgrAdvance', () => { sfx(); const reps = advance(); const cer = reps.find(r => r && r.cer); if (cer) { UI.go('cxmgrCer'); return; } UI._ui.view = 'cxmgr'; mui.tab = 'home'; if (reps.length) weekModal(reps); else rerender(); });
  act('cxmgrPre', () => { sfx(); UI.go('cxmgrPre'); });
  act('cxmgrSim', () => { sfx(); afterWeek(week(null)); });
  act('cxmgrWatch', () => {
    const spec = watchSpec(); if (!spec) { goHub(); return; }
    UI.playSpec(spec, (res) => { const rep = week(res && !res.abandoned ? res : null); if (res && res.abandoned) UI.toast('Maç yarıda bırakıldı; sonuç simüle edildi.', 2600); afterWeek(rep); });
  });
  act('cxmgrPostDone', () => { sfx(); mui.post = null; goHub('home'); });
  act('cxmgrSel', (b) => { sfx(); mui.sel = +b.dataset.id; rerender(); });
  act('cxmgrRenew', (b) => { const r = renewPlayer(cur(), +b.dataset.id); sfx(r.ok); UI.toast(r.msg, 2800); rerender(); });
  act('cxmgrList', (b) => { const r = listPlayer(cur(), +b.dataset.id); sfx(r.ok); if (r.msg) UI.toast(r.msg, 2800); rerender(); });
  act('cxmgrRelease', (b) => { const T = cur(); const p = pById(T, +b.dataset.id); if (!p) return; UI.modal(`<h3>${esc(p.name)} serbest bırakılsın mı?</h3><p>Sözleşme feshedilecek. Tazminat: <b>${H.M(Math.round(p.wage * 10 * Math.max(1, p.yrs) / 1000) * 1000)}</b> (bütçeden).</p><div class="ka-row end"><button class="btn ghost" data-a="closeModal">Vazgeç</button><button class="btn primary" data-a="cxmgrReleaseYes" data-id="${p.id}">Serbest Bırak</button></div>`); });
  act('cxmgrReleaseYes', (b) => { const r = releasePlayer(cur(), +b.dataset.id); sfx(r.ok); UI.toast(r.msg, 2600); if (r.ok) mui.sel = null; UI.closeModal(); });
  act('cxmgrFmt', (b) => { sfx(); mui.fmt = +b.dataset.f; mui.slot = null; rerender(); });
  act('cxmgrForm', (b) => { sfx(); const T = cur(); setFormation(mui.fmt || fmtOfClub(T, T.club), b.dataset.f); mui.slot = null; rerender(); });
  act('cxmgrSlot', (b) => { sfx(); const i = +b.dataset.i; mui.slot = mui.slot === i ? null : i; rerender(); });
  act('cxmgrPick', (b) => {
    const T = cur(); const fmt = mui.fmt || fmtOfClub(T, T.club);
    if (mui.slot == null) { const lu = lineup(T, fmt); const j = lu.ids.indexOf(+b.dataset.id); if (j >= 0) { mui.slot = j; sfx(); rerender(); return; } UI.toast('Önce sahadan bir yuva seç.'); return; }
    const r = assign(fmt, mui.slot, +b.dataset.id); sfx(r.ok); if (!r.ok && r.msg) UI.toast(r.msg); else mui.slot = null; rerender();
  });
  act('cxmgrAuto', () => { const T = cur(); autoLineup(mui.fmt || fmtOfClub(T, T.club)); mui.slot = null; sfx(true); UI.toast('En güçlü ilk diziliş kuruldu.'); rerender(); });
  act('cxmgrTac', (b) => { setTactic(b.dataset.g, b.dataset.v); sfx(); rerender(); });
  act('cxmgrTr', (b) => { sfx(); mui.trSub = b.dataset.s; rerender(); });
  act('cxmgrMSel', (b) => { sfx(); const id = +b.dataset.id; mui.mSel = mui.mSel === id ? null : id; rerender(); });
  act('cxmgrBuy', (b) => { const r = buy(cur(), +b.dataset.id); sfx(r.ok); UI.toast(r.msg, 3000); rerender(); });
  act('cxmgrHaggle', (b) => { const r = haggle(cur(), +b.dataset.id); sfx(r.ok); UI.toast(r.msg, 3000); rerender(); });
  act('cxmgrSell', (b) => { const r = sellTo(cur(), +b.dataset.id); sfx(r.ok); UI.toast(r.msg, 3000); rerender(); });
  act('cxmgrRejBid', (b) => { rejectBid(cur(), +b.dataset.id); sfx(); rerender(); });
  act('cxmgrTSel', (b) => { sfx(); mui.tsel = b.dataset.id; rerender(); });
  act('cxmgrTime', (b) => { const T = cur(); T.opt.time = clamp(+b.dataset.v || 180, 60, 600); save(); sfx(); rerender(); });
  act('cxmgrQuitAsk', () => UI.modal(`<h3>Teknik direktörlüğü bırak?</h3><p>Kulübeye veda edeceksin. Teknik direktörlük kariyerin özetlenip kapanacak. Bu geri alınamaz.</p><div class="ka-row end"><button class="btn ghost" data-a="closeModal">Vazgeç</button><button class="btn primary" data-a="cxmgrQuitYes">Bırak</button></div>`));
  act('cxmgrQuitYes', () => { const T = cur(); if (T && T.cer) continueSeason('quit'); else retireMgr(); sfx(true); UI.go('retired'); UI.toast('Teknik direktörlük kariyerin sona erdi. Teşekkürler hocam!', 3000); });
  act('cxmgrCerJob', (b) => { const r = continueSeason({ job: +b.dataset.id }); sfx(r.ok); if (r.msg) UI.toast(r.msg, 2600); goHub('home'); });
  act('cxmgrCerGo', () => { const r = continueSeason(null); sfx(r.ok); const T = cur(); if (T && !T.club && T.offers.length) { mui.offSel = null; UI.go('cxmgrJobs'); } else goHub('home'); });

  // ---------------- Geri (← Geri düğmesi + Esc)
  function mgrBack() {
    if (UI._ui.modal) { UI.closeModal(); return; }
    const v = UI._ui.view, T = cur();
    if (v === 'cxmgrPre') return goHub();
    if (v === 'cxmgrPost') { mui.post = null; return goHub('home'); }
    if (v === 'cxmgrCer') return UI.go('retired');
    if (v === 'cxmgrJobs') return T && T.club ? goHub() : UI.go(T && (T.hist.length || T.tot.w + T.tot.d + T.tot.l) ? 'cxmgr' : 'retired');
    if (v === 'cxmgr') { if (mui.tab !== 'home') { mui.tab = 'home'; mui.slot = null; return rerender(); } return UI.go('retired'); }
    UI.go('retired');
  }
  const prevBack = UI._act && UI._act.back;
  X.action('back', (b, e) => { if (isMine()) { try { sfx(); mgrBack(); } catch (err) { log(err); UI.go('retired'); } return; } if (prevBack) prevBack(b, e); });
  W.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isMine()) return;
    const scr = document.getElementById('careerScreen'); if (!scr || scr.classList.contains('hidden')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    try { mgrBack(); } catch (err) { log(err); }
  }, true);
})();
