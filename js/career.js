// TOPARLAK — KARİYER MODU mantığı (DOM yok; Node vm ile test edilebilir)
//
// ============================== PUBLIC API (TP.Career) ==============================
// Sabitler / yardımcılar
//   ATTRS ['pac','sho','pas','dri','phy','sta'], ATTR_NAMES, POS {FW,MF,DF}, ROLES (0..4: Altyapı..Yıldız)
//   modsFromAttr(attr, fitness, morale) -> { acc, kick, aim, mass, drain, regen }   (App maç fiziği)
//   modsFromRating(r)                    -> aynı, bot takımları için
//   clubName(id) clubShort(id) leagueName(id) cupName(id) nationName(id)   (TP.CAREER_REAL varsa gerçek isimler)
//   club(id) -> { id,name,short,c1,c2,pattern,rating,league,prestige,city }   nation(id) -> {...}
//   money(n) -> '€1,2M' biçimli metin;  ovrOf(attr,pos)
// Kayıt
//   slots() -> [{ n, exists, sum:{name,age,ovr,club,season,pos,retired,phase} }]  (3 slot, localStorage tp_career_<n>)
//   load(n) -> bool, save(), remove(n), active() -> bool, state() -> ham durum (UI sadece OKUR), close()
// Yeni kariyer & seçmeler
//   newCareer({ slot, name, pos:'FW'|'MF'|'DF', char }) -> state   (phase 'trials')
//   trialList() -> [{ id, name, desc, done, score }]
//   trialSpec(i) -> App spec (0: şut drili, 1: 3v3 seçme maçı)
//   submitTrial(i, appResult|null)  (null = simüle) -> { score, text }
//   finishTrials() -> { score, offers }  (phase 'signing'; teklif kabulüyle 'season')
// Hafta akışı
//   upcoming() -> { i, kind, label, compName, fx|null, role:'start'|'sub'|'out'|'inj'|'none', roleText, opp, home, away, meSide, window }
//   matchSpec() -> App.playCareerMatch spec'i (yoksa null)
//   finishWeek(appResult|null) -> rapor { kind, label, match|null, training, levelUps, news[], ceremony|null, retired, newSeason }
//        appResult null => oyuncunun maçı (varsa) simüle edilir
//   simulateMyMatch() == finishWeek(null)
//   advanceToMatch() -> [rapor...]  (maç / sezon sonu / yeni teklif / sakatlık gelene kadar haftaları ilerletir)
//   continueAfterCeremony() (tören görüldü işareti), retire(), canRetire(), careerSummary()
// Oyuncu
//   player() -> türetilmiş görünüm { name,pos,age,ovr,pot:[a,b],attr,prog,need,level,xp,xpNeed,dp,fitness,morale,fame,followers,money,
//                                    trust,injury,deck,cards,slots,tokens,form,formAvg,value,wage,contract,clubId,perkFx }
//   attrCost(k), canUpgrade(k), upgradeAttr(k) -> {ok,msg}
//   unlockCard(key) -> {ok,msg}, toggleCard(key) -> {ok,msg}
//   setTraining(id), trainingDrillSpec(), submitTrainingDrill(appResult) -> {bonus,text}, simulateTrainingDrill() -> {score,bonus}|null
//   buyPerk(id), sellPerk(id) -> {ok,msg}  (basamaklı kategoride eski eşya resale payıyla satılır)
//   perkNetPrice(pk), perkTradeIn(pk) -> {pk,value}|null   player().perkCost / perkIncome = haftalık gider / yatırım geliri
//   setOption(k, v)  (matchTime 120..300, drillTodo: Devam haftalık antrenmana uğrar mı)
// Transfer & sözleşme
//   offers() -> [teklif], acceptOffer(id), rejectOffer(id), offerInterest(o) -> {lv,label}
//   dealTerms(id, 'wage'|'role'|'years', level) -> {wage,role,years,zone,tries,speed,walk}, openDeal(id, what, level), closeDeal(id, won) -> {ok,msg,offer,withdrawn}
//   requestTransfer() -> {ok,msg}, value(), windowOpen()
// Gelen kutusu
//   inbox() (yeni -> eski), unread(), markRead(id), markAllRead(), answer(id, idx) -> {ok,msg}  (m.applied = [{k,from,to}])
//   choiceEffects(fx) -> [{ k, delta, from, to, gain, short }]  (cevap önizlemesi, 0..100 sınırıyla), effectText(list)
// Devam sırası
//   todos(withSkipped) -> [{ key, lv:'must'|'should', label, n, tab, go:{a,...}, alt:{a,label}?, hint, warn, expiring, skipped }]  (önce zorunlular)
//   skipTodo(key) -> bool (yalnız 'should'), expiringWithin(hafta) -> o sürede düşecek soru sayısı
// Tablolar / takvim
//   table(lid) -> [{ id,name,short,p,w,d,l,gf,ga,gd,pts,form,me,zone }], leagues() -> [lig], myLeague()
//   calendar() -> [{ i,kind,label,compName,fx,res,mine }], played() -> bu sezon oynadığım maçlar
//   euroInfo() -> { groups:[{name,rows}], ko:[...], winner } | null, cupInfo(cid), nationInfo()
// ====================================================================================
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : globalThis;
  const TP = W.TP = W.TP || {};

  // ---------------------------------------------------------------- sabitler
  const ATTRS = ['pac', 'sho', 'pas', 'dri', 'phy', 'sta'];
  const ATTR_NAMES = { pac: 'Hız', sho: 'Şut', pas: 'Pas', dri: 'Dripling', phy: 'Fizik', sta: 'Dayanıklılık' };
  const ATTR_SHORT = { pac: 'HIZ', sho: 'ŞUT', pas: 'PAS', dri: 'DRİ', phy: 'FİZ', sta: 'DAY' };
  const POS = {
    FW: { id: 'FW', name: 'Forvet', w: { pac: .22, sho: .32, pas: .10, dri: .20, phy: .08, sta: .08 },
      base: { pac: 50, sho: 52, pas: 42, dri: 47, phy: 41, sta: 44 }, gShare: .46, aShare: .26 },
    MF: { id: 'MF', name: 'Orta Saha', w: { pac: .14, sho: .14, pas: .30, dri: .22, phy: .08, sta: .12 },
      base: { pac: 45, sho: 42, pas: 51, dri: 49, phy: 41, sta: 49 }, gShare: .26, aShare: .40 },
    DF: { id: 'DF', name: 'Defans', w: { pac: .18, sho: .04, pas: .16, dri: .10, phy: .32, sta: .20 },
      base: { pac: 46, sho: 35, pas: 44, dri: 40, phy: 52, sta: 50 }, gShare: .12, aShare: .16 },
  };
  const ROLES = ['Altyapı', 'Yedek', 'Rotasyon', 'İlk 11', 'Yıldız'];
  const ROLE_TXT = { start: 'İlk 11', sub: 'Yedek (60\' girer)', out: 'Kadro dışı', inj: 'Sakat', none: 'Kulüpsüz', rest: 'Maç yok' };
  const MONTHS = ['Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz'];
  const START_YEAR = 2026;
  const MATCH_TIME = 180;
  const SUB_FRAC = 0.33;           // yedek: maçın son ~%33'ü (60. dk)

  // Sezon şablonu: L=lig turu, C=kupa turu (4 yuva), E=Avrupa (6 grup + 3 eleme), I=milli ara, pre/win=transfer dönemi, end=sezon sonu
  const TEMPLATE = ['pre', 'L0', 'L1', 'E0', 'L2', 'C0', 'L3', 'E1', 'L4', 'I0', 'L5', 'E2', 'L6', 'C1', 'win',
    'L7', 'E3', 'L8', 'E4', 'L9', 'C2', 'E5', 'L10', 'I1', 'L11', 'E6', 'L12', 'C3', 'E7', 'L13', 'E8', 'end'];

  // ---------------------------------------------------------------- küçük yardımcılar
  const rnd = Math.random;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (a) => a && a.length ? a[Math.floor(rnd() * a.length)] : undefined;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const r1 = (v) => Math.round(v * 10) / 10;
  function poisson(l) { l = Math.max(0.02, l); const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd(); } while (p > L && k < 20); return k - 1; }
  function gauss() { return (rnd() + rnd() + rnd() + rnd() - 2) / 0.8165; }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seeded(seed) { let a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function wpick(items, wf) { let tot = 0; const ws = items.map(x => { const w = Math.max(0, wf(x)); tot += w; return w; }); if (tot <= 0) return null; let r = rnd() * tot; for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; } return items[items.length - 1]; }
  function money(n) {
    n = Math.round(n || 0); const neg = n < 0; n = Math.abs(n);
    let s;
    if (n >= 1e6) s = (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '').replace('.', ',') + ' milyon';
    else if (n >= 1e3) s = (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '').replace('.', ',') + ' bin';
    else s = String(n);
    return (neg ? '-' : '') + '€' + s;
  }

  // ---------------------------------------------------------------- veri erişimi
  const D = () => TP.CareerData || {};
  let CLUBMAP = null, LEAGUEMAP = null;
  function maps() {
    if (CLUBMAP && CLUBMAP._src === D().CLUBS) return;
    CLUBMAP = {}; LEAGUEMAP = {};
    Object.defineProperty(CLUBMAP, '_src', { value: D().CLUBS, enumerable: false });
    for (const c of (D().CLUBS || [])) CLUBMAP[c.id] = c;
    for (const l of (D().LEAGUES || [])) LEAGUEMAP[l.id] = l;
  }
  function lg(id) { maps(); return LEAGUEMAP[id] || { id, name: id, country: 'TR', tier: 5, fmt: 3, up: 0, down: 0 }; }
  const REAL = () => TP.CAREER_REAL || null;
  function clubName(id) {
    const R = REAL(); if (R && R.clubs && R.clubs[id] && R.clubs[id].name) return R.clubs[id].name;
    if (id === '_trA') return 'Seçme Takımı A'; if (id === '_trB') return 'Seçme Takımı B';
    maps(); if (CLUBMAP[id]) return CLUBMAP[id].name;
    const n = nationStatic(id); return n ? n.name : String(id || '—');
  }
  function clubShort(id) {
    const R = REAL(); if (R && R.clubs && R.clubs[id] && R.clubs[id].short) return R.clubs[id].short;
    maps(); if (CLUBMAP[id]) return CLUBMAP[id].short || CLUBMAP[id].name.slice(0, 3).toUpperCase();
    const n = nationStatic(id); return n ? (n.short || n.id) : String(id || '').slice(0, 3).toUpperCase();
  }
  function leagueName(id) { const R = REAL(); if (R && R.leagues && R.leagues[id]) return R.leagues[id]; return lg(id).name; }
  // eski kayıtlarda tek kıta kupası 'elite' idi; artık Şampiyonlar Ligi
  const CUP_ALIAS = { elite: 'ucl' };
  function cupStatic(id) { id = CUP_ALIAS[id] || id; return (D().CUPS || []).find(c => c.id === id); }
  function cupName(id) {
    id = CUP_ALIAS[id] || id;
    const R = REAL(); if (R && R.cups && R.cups[id]) return R.cups[id];
    const c = cupStatic(id); if (c) return c.name;
    const t = (D().INTL || []).find(x => x.id === id); return t ? t.name : String(id);
  }
  // Türkçe ek: son ünlüye göre A→a/e, I→ı/i/u/ü ("Şampiyonlar Ligi'nde", "Türkiye Kupası'nı")
  function sfx(name, form) {
    const v = (String(name).toLocaleLowerCase('tr').match(/[aeıioöuü](?=[^aeıioöuü]*$)/) || ['a'])[0];
    return "'" + form.replace(/A/g, 'eiöü'.includes(v) ? 'e' : 'a').replace(/I/g, { a: 'ı', ı: 'ı', o: 'u', u: 'u', e: 'i', i: 'i', ö: 'ü', ü: 'ü' }[v]);
  }
  function nationStatic(id) { return (D().NATIONS || []).find(n => n.id === id); }
  function nationName(id) { const n = nationStatic(id); return n ? n.name : id; }
  const MY_NATION = 'TR';
  const EURO_IDS = () => (D().CUPS || []).filter(c => c.euro).map(c => c.id);
  const euroComps = () => S && S.euro ? EURO_IDS().map(id => S.euro[id]).filter(Boolean) : [];
  const inEuro = (o, id) => !!o && (o.teams.includes(id) || (o.drop || []).includes(id));
  const myEuro = () => euroComps().find(o => inEuro(o, S.club)) || null;

  // ---------------------------------------------------------------- fizik çarpanları
  const tt = (v) => clamp((v - 40) / 55, 0, 1);
  function modsFromAttr(a, fitness, morale) {
    a = a || {}; const g = (k) => (a[k] == null ? 60 : +a[k]);
    fitness = fitness == null ? 100 : fitness; morale = morale == null ? 50 : morale;
    let acc = 0.93 + 0.17 * tt(g('pac'));
    acc *= 1 + clamp((morale - 50) / 50, -1, 1) * 0.02;
    if (fitness < 40) acc *= 1 - (40 - fitness) / 40 * 0.03;
    const kick = 0.88 + 0.26 * tt(g('sho'));
    const aim = 0.6 + 0.9 * tt((g('pas') + g('dri')) / 2);
    const mass = 1.15 - 0.33 * tt(g('phy'));
    let drain = 1.3 - 0.55 * tt(g('sta'));
    if (fitness < 50) drain *= 1 + (50 - fitness) / 50 * 0.4;
    const regen = 0.8 + 0.45 * tt(g('sta'));
    const R = (v) => Math.round(v * 1000) / 1000;
    return { acc: R(acc), kick: R(kick), aim: R(aim), mass: R(mass), drain: R(drain), regen: R(regen) };
  }
  function modsFromRating(r) { r = clamp(+r || 60, 30, 99); return modsFromAttr({ pac: r, sho: r, pas: r, dri: r, phy: r, sta: r }, 85, 50); }

  // ---------------------------------------------------------------- EKLENTİLER
  // TP.Career.use(plugin): her özellik kendi dosyasında yaşar, kariyere kancalarla bağlanır.
  // plugin = { id, init(S, st), newCareer(S, st), spec(spec, u, st) -> spec, match(report, ctx, st), week(rep, st),
  //            seasonEnd(cer, st), newSeason(st), retire(sum, st), summary(sum, st), rating(r, ctx, st) -> r,
  //            perkFx(st) -> { fx anahtarı: değer }  (yaşam tarzı etkilerine eklenir; ör. sponsorun verdiği ürün) }
  // st = S.ext[plugin.id] (kayıtla birlikte saklanan, eklentiye ait durum)
  const EXT = [];
  // maç kancalarını zincirle (birden çok eklenti aynı maça kanca takabilsin)
  // name: 'setup' (sim, ctx) | 'botTweak' (bots, sim, ctx) | 'onStart' | 'onEvent' | 'onTick' | 'onEnd'  (hooks: fn(ctx, arg))
  function addHook(spec, name, fn) {
    if (name === 'setup' || name === 'botTweak') { const prev = spec[name]; spec[name] = prev ? function (a, b, c) { prev(a, b, c); fn(a, b, c); } : fn; return spec; }
    spec.hooks = spec.hooks || {}; const prev = spec.hooks[name];
    spec.hooks[name] = prev ? function (ctx, a) { prev(ctx, a); fn(ctx, a); } : fn; return spec;
  }
  function use(p) { if (!p || !p.id || EXT.some(x => x.id === p.id)) return; EXT.push(p); if (S) extInit(p); }
  function extSt(id) { if (!S) return null; S.ext = S.ext || {}; return (S.ext[id] = S.ext[id] || {}); }
  function extInit(p) { if (p.init) try { p.init(S, extSt(p.id)); } catch (e) { console.error('[kariyer eklentisi ' + p.id + ']', e); } }
  function fire(name, ...args) {
    let a = args[0];
    for (const p of EXT) if (typeof p[name] === 'function') {
      // imza: (…gerçek argümanlar, st, st) → hem fn(x, st) hem fn(x, info, st) çalışır; argümansızda fn(st)
      const st = extSt(p.id), call = args.length === 0 ? [st, st] : args.length === 1 ? [a, st, st] : [a].concat(args.slice(1), [st]);
      try { const r = p[name](...call); if (r !== undefined && (name === 'spec' || name === 'rating')) a = r; }
      catch (e) { console.error('[kariyer eklentisi ' + p.id + '.' + name + ']', e); }
    }
    return a;
  }

  // ---------------------------------------------------------------- durum
  let S = null;      // aktif kariyer
  const KEY = (n) => 'tp_career_' + n;
  function store() { try { return W.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null); } catch (e) { return null; } }
  function save() { if (!S) return false; try { const ls = store(); if (!ls) return false; ls.setItem(KEY(S.slot), JSON.stringify(S)); return true; } catch (e) { return false; } }
  // yarım kalmış eski sürümlerin kayıtları uyumsuz: sürümü ya da temel alanları tutmayan kaydı yok say
  const SAVE_V = 2;
  function validSave(s) { return !!(s && s.v === SAVE_V && s.p && s.p.attr && s.p.char && s.clubs && s.L && s.cs && Array.isArray(s.inbox)); }
  function readSlot(n) { try { const ls = store(); if (!ls) return null; const v = ls.getItem(KEY(n)); const s = v ? JSON.parse(v) : null; return validSave(s) ? s : null; } catch (e) { return null; } }
  function load(n) { const s = readSlot(n); if (!s || !s.p) return false; S = s; S.slot = n; migrate(); return true; }
  function remove(n) { try { const ls = store(); if (ls) ls.removeItem(KEY(n)); } catch (e) {} if (S && S.slot === n) S = null; }
  function slots() {
    const out = [];
    for (let n = 1; n <= 3; n++) {
      const s = readSlot(n);
      if (!s || !s.p) { out.push({ n, exists: false }); continue; }
      out.push({ n, exists: true, char: s.p.char, sum: { name: s.p.name, age: Math.floor(s.p.age), ovr: ovrOf(s.p.attr, s.p.pos), club: s.club ? clubName(s.club) : (s.phase === 'trials' ? 'Seçmeler' : 'Kulüpsüz'),
        season: s.season, year: START_YEAR + s.season - 1, pos: s.p.pos, retired: s.phase === 'retired', phase: s.phase, saved: s.savedAt || 0 } });
    }
    return out;
  }
  function migrate() {
    S.opt = Object.assign({ matchTime: MATCH_TIME }, S.opt || {});
    S.inbox = S.inbox || []; S.offers = S.offers || []; S.trophies = S.trophies || []; S.awards = S.awards || [];
    S.hist = S.hist || []; S.p.perks = S.p.perks || []; S.p.tokens = S.p.tokens || 0;
    S.ext = S.ext || {};
    if (S.p.proGoals == null) {
      const pro = h => h.league && lg(h.league).tier < 5;
      const segments = S.hist.slice();
      if (S.seg && !S.ceremony && S.phase !== 'retired') segments.push(S.seg);
      S.p.proGoals = segments.filter(pro).reduce((n, h) => n + (h.goals || 0), 0);
    }
    for (const item of S.inbox) repairNews(item);
    migrateEuro();
    for (const p of EXT) extInit(p);
  }
  // tek kıta kupalı (Avrupa Elit Kupası) eski kayıtlar: kupa Şampiyonlar Ligi olur, Avrupa Ligi sonraki sezon başlar
  function migrateEuro() {
    const OLD = ['Avrupa Elit Kupası'], N = cupName('ucl'), fix = (n) => OLD.includes(n) ? N : n, e = S.euro;
    if (e && e.groups && !('ucl' in e)) {
      e.id = 'ucl'; e.drop = e.drop || [];
      e.plan = e.plan || ['G0', 'G1', 'G2', 'G3', 'G4', 'G5'].concat(['QF', 'SF', 'F'].slice(3 - (e.KOR || 3)));
      S.euro = { ucl: e, uel: null };
    } else if (!e) S.euro = { ucl: null, uel: null };
    for (const t of S.trophies) if (t.kind === 'euro' || OLD.includes(t.name)) { t.kind = 'ucl'; t.name = fix(t.name); }
    if (S.ss && S.ss.trophies) S.ss.trophies = S.ss.trophies.map(fix);
    for (const h of S.hist) if (h.trophies) h.trophies = h.trophies.map(fix);
    for (const p of S.played || []) if (p.comp === 'euro') { p.cid = CUP_ALIAS[p.cid] || p.cid || 'ucl'; p.compName = fix(p.compName); }
    if (S.ceremony && S.ceremony.trophies) S.ceremony.trophies = S.ceremony.trophies.map(fix);
    S.cupWin = S.cupWin || {}; S.euroHist = S.euroHist || [];
  }

  // ---------------------------------------------------------------- oyuncu hesapları
  function ovrRaw(attr, pos) { const w = (POS[pos] || POS.MF).w; let s = 0; for (const k of ATTRS) s += (attr[k] || 0) * w[k]; return s; }
  function ovrOf(attr, pos) { return Math.round(ovrRaw(attr, pos)); }
  function ovr() { return ovrOf(S.p.attr, S.p.pos); }
  function formAvg(p) { p = p || S.p; const f = p.form || []; if (!f.length) return 6.5; return f.reduce((a, b) => a + b, 0) / f.length; }
  const perkDef = (id) => (D().PERKS || []).find(x => x.id === id);
  const perkCat = (id) => (D().PERK_CATS || []).find(x => x.id === id);
  // basamaklı kategoride yalnız en üst basamak sayılır (eski kayıtlarda aynı kategoriden birden çok eşya kalmış olabilir)
  function ownedPerks() {
    const top = {}, out = [];
    for (const id of S.p.perks) { const pk = perkDef(id); if (!pk) continue; const c = perkCat(pk.cat); if (c && c.tiered) { if (!top[pk.cat] || top[pk.cat].tier < pk.tier) top[pk.cat] = pk; } else out.push(pk); }
    return out.concat(Object.values(top));
  }
  function perkFx() {
    const fx = { xpMult: 0, injuryMult: 0, fitnessRegen: 0, moraleBase: 0, fameTarget: 0, offerMult: 0, dealTries: 0, legacy: 0 };
    for (const pk of ownedPerks()) for (const k in pk.fx || {}) fx[k] = (fx[k] || 0) + (+pk.fx[k] || 0);
    for (const p of EXT) if (p.perkFx) try { const e = p.perkFx(extSt(p.id)) || {}; for (const k in e) fx[k] = (fx[k] || 0) + (+e[k] || 0); } catch (e) { console.error(e); }
    return fx;
  }
  // haftalık gider (pozitif) ve yatırım geliri (pozitif) ayrı; perkWeekly = net gider
  function perkCost() { return ownedPerks().reduce((a, pk) => a + Math.max(0, pk.weekly || 0), 0); }
  function perkIncome() { return ownedPerks().reduce((a, pk) => a + Math.max(0, -(pk.weekly || 0)), 0); }
  function perkWeekly() { return perkCost() - perkIncome(); }
  function ageFactorValue(age) { return age < 19 ? 1.7 : age < 22 ? 1.5 : age < 25 ? 1.25 : age < 28 ? 1.0 : age < 30 ? 0.8 : age < 32 ? 0.55 : age < 34 ? 0.35 : 0.2; }
  function valueOf() {
    const o = ovr(), age = S.p.age;
    let v = 20000 * Math.pow(1.19, o - 45) * ageFactorValue(age) * (1 + S.p.fame / 200);
    if (age < 23) v *= 1 + Math.max(0, S.p.pot - o) / 40;
    return Math.round(v / 1000) * 1000;
  }
  function wageFor(clubR, role, o) {
    const rm = [0.35, 0.6, 0.85, 1.15, 1.7][role] || 1;
    const w = 45 * Math.pow(1.14, clubR - 40) * rm * (1 + clamp((o - clubR) * 0.025, -0.25, 0.4));
    return Math.max(25, Math.round(w / 5) * 5);
  }
  function roleFor(o, clubR, age) {
    const d = o - clubR;
    if (d >= 6) return 4; if (d >= 1) return 3; if (d >= -4) return 2; if (d >= -9 || age >= 21) return 1; return 0;
  }
  function xpNeed(level) { return 200 + 42 * level; }
  function trainingAgeFactor(age) {
    return age < 19 ? 1.3 : age < 22 ? 1.15 : age < 28 ? 1.1 : age < 31 ? 0.95 : age < 34 ? 0.7 : 0.4;
  }
  function attrNeed(a) { return 40 + Math.max(0, a - 40) * 5.5; }
  function attrCost(k) { const a = S.p.attr[k]; return a < 55 ? 1 : a < 65 ? 2 : a < 75 ? 3 : a < 85 ? 4 : 5; }
  function canRaise(k) {
    if (S.p.attr[k] >= 99) return false;
    const a = Object.assign({}, S.p.attr); a[k]++;
    return ovrRaw(a, S.p.pos) <= S.p.pot + 0.49;
  }
  function raise(k, n) {
    let done = 0;
    for (let i = 0; i < n; i++) { if (!canRaise(k)) break; S.p.attr[k]++; done++; }
    return done;
  }

  // ---------------------------------------------------------------- kulüpler
  function club(id) {
    maps();
    const st = CLUBMAP[id];
    if (!st) {
      const n = nationStatic(id);
      if (n) return { id, name: n.name, short: n.short || n.id, c1: n.c1 || '#e30a17', c2: n.c2 || '#ffffff', pattern: n.pattern || 'duz', rating: n.rating || 75, league: null, prestige: 5, city: '', nation: true };
      if (id === '_trA') return { id, name: 'Seçme Takımı A', short: 'SÇA', c1: '#ffd23f', c2: '#1d1d1d', pattern: 'yatay', rating: 45, league: null, prestige: 1, city: '' };
      if (id === '_trB') return { id, name: 'Seçme Takımı B', short: 'SÇB', c1: '#118ab2', c2: '#f8f9fa', pattern: 'dikey', rating: 46, league: null, prestige: 1, city: '' };
      return { id, name: String(id), short: '???', c1: '#888888', c2: '#ffffff', pattern: 'duz', rating: 50, league: null, prestige: 1, city: '' };
    }
    const dyn = (S && S.clubs && S.clubs[id]) || {};
    return { id, name: clubName(id), short: clubShort(id), c1: st.c1, c2: st.c2, pattern: st.pattern || 'duz', rating: dyn.r != null ? dyn.r : st.rating,
      league: dyn.l || st.league, prestige: st.prestige || 1, city: st.city || '' };
  }
  const cR = (id) => club(id).rating;
  function nation(id) { return club(id); }
  function leagueClubs(lid) { return Object.keys(S.clubs).filter(id => S.clubs[id].l === lid); }
  function clubCountry(id) { return lg(club(id).league).country; }
  function squadNames(id, n, seedExtra) {
    const st = (CLUBMAP && CLUBMAP[id]) || {};
    const country = st.league ? lg(st.league).country : (nationStatic(id) ? (['TR', 'EN', 'ES', 'IT', 'DE', 'FR'].includes(id) ? id : 'TR') : 'TR');
    const F = (D().FIRST_NAMES || {})[country] || (D().FIRST_NAMES || {}).TR || ['Ali', 'Veli', 'Can', 'Efe', 'Mert'];
    const L = (D().LAST_NAMES || {})[country] || (D().LAST_NAMES || {}).TR || ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik'];
    const r = seeded(hashStr(String(id) + ':' + (seedExtra || (S ? S.season : 1))));
    const out = [];
    for (let i = 0; i < n; i++) { const nm = F[Math.floor(r() * F.length)].slice(0, 1) + '. ' + L[Math.floor(r() * L.length)]; out.push(nm.slice(0, 14)); }
    return out;
  }
  function rivalName(country) {
    const F = (D().FIRST_NAMES || {})[country] || (D().FIRST_NAMES || {}).TR || ['Ali'];
    const L = (D().LAST_NAMES || {})[country] || (D().LAST_NAMES || {}).TR || ['Yılmaz'];
    return pick(F) + ' ' + pick(L);
  }

  // ---------------------------------------------------------------- metin şablonları
  function fill(s, v) { return String(s || '').replace(/\{(\w)\}/g, (m, k) => v[k] != null ? v[k] : m); }
  const FALLBACK = {
    win: ['{c}, {o} karşısında {s} kazandı.'], loss: ['{c}, {o} deplasmanında {s} kaybetti.'], draw: ['{c} ile {o} {s} berabere kaldı.'],
    goal: ['{p} golünü attı!'], hattrick: ['{p} hat-trick yaptı!'], motm: ['Maçın adamı: {p}!'], transferRumor: ['{o}, {p} için harekete geçti.'],
    injury: ['{p} sakatlandı, {n} hafta yok.'], promotion: ['{c} {l} için yükseldi!'], relegation: ['{c} küme düştü.'], title: ['{c} şampiyon!'],
    cupWin: ['{c} kupayı kaldırdı!'], debut: ['{p}, {c} formasıyla ilk maçına çıktı.'], nationalCall: ['{p} milli takıma çağrıldı!'],
    benched: ['{p} kadroda yer bulamadı.'], contract: ['{p}, {c} ile {n} yıllık sözleşme imzaladı.'], retirement: ['{p} futbolu bıraktı.'],
    award: ['{p}: {n}!'], trialPass: ['{p} seçmelerde göz doldurdu.'], trialFail: ['{p} seçmelerde zorlandı.'], birthday: ['{p} bugün {n} yaşına girdi!'],
  };
  function newsT(k, v) {
    const variants = (D().NEWS || {})[k] || [];
    const ready = variants.filter(line => Array.from(line.matchAll(/\{(\w)\}/g)).every(([, key]) => v[key] != null && v[key] !== ''));
    return fill(pick(ready) || pick(FALLBACK[k]) || '{p}', v);
  }
  function mgrT(k, v) { const M = D().MANAGER || {}; const F = { praise: ['İyi gidiyorsun {p}, böyle devam.'], warn: ['{p}, son maçlarda yoksun. Toparlan.'], drop: ['Bu hafta kadroda yoksun {p}. Antrenmanda göster kendini.'], start: ['Bu hafta ilk 11\'desin {p}.'], newRole: ['Takımdaki rolün değişti: {n}.'] };
    return fill(pick(M[k] && M[k].length ? M[k] : F[k]), v); }
  function vars(extra) { return Object.assign({ p: S.p.name, c: S.club ? clubName(S.club) : '', l: S.club ? leagueName(club(S.club).league) : '' }, extra || {}); }

  // ---------------------------------------------------------------- gelen kutusu
  function repairNews(item) {
    const body = item?.body;
    if (typeof body !== 'string' || !/\{[ons]\}/.test(body)) return;
    if (item.type === 'agent' && item.title === 'Transfer söylentisi') {
      const club = /Ajansın: "([^\n]+?) seni yakından takip ediyor\./.exec(body)?.[1];
      if (!club) return;
      item.body = body.replaceAll('{o}', () => club).replace(/ için \{n\}\s*€ gözden çıkardı\./, ' için teklif hazırlıyor.');
    } else if (item.type === 'national') {
      item.body = body.replace('{n} kişilik aday kadroda.', 'aday kadroda.');
    } else if (item.type === 'news' && item.title?.endsWith(' şampiyonu!')) {
      item.body = body.replace(' {n} puanla şampiyonluğa ulaştı.', ' şampiyonluğa ulaştı.')
        .replace(/ finalde [^\n]+ karşısında \{s\} kazandı\./, ' finali kazandı.')
        .replace(' Skor: {s}.', '');
    } else if (item.type === 'news' && item.title === 'Bir devrin sonu') {
      item.body = body.replace('Kariyeri boyunca {n} gol attı.', () => `Kariyeri boyunca ${S.cs.goals + S.nat.goals} gol attı.`);
    }
  }
  // finishWeek boyunca { fold: true } mesajları ayrı mail olmaz; haftanın maç raporuna (maç yoksa
  // "Haftalık gelişmeler"e) not olarak eklenir. Böylece maç sonrası tek mail gelir.
  let weekNotes = null;
  function msg(type, title, body, extra) {
    if (extra?.fold && weekNotes && !extra.choices) {
      const note = weekNotes.find(n => n.title === title);
      if (note) note.body = [note.body, body].filter(Boolean).join('\n');
      else weekNotes.push({ title, body: body || '', icon: extra.icon || '' });
      return null;
    }
    if (extra?.digest && !extra.choices) {
      const digest = S.inbox.find(m => m.digest && m.type === type && m.title === title &&
        m.season === S.season && m.wk === S.week && !m.read && !m.archived);
      if (digest) {
        digest.body += '\n\n' + body;
        return digest;
      }
    }
    const m = Object.assign({ id: ++S.mid, type, title, body: body || '', season: S.season, wk: S.week, read: false }, extra || {});
    delete m.fold;
    S.inbox.unshift(m);
    // eski, cevaplanmış/okunmuş mesajları buda
    if (S.inbox.length > 90) S.inbox = S.inbox.filter((x, i) => i < 70 || (x.choices && x.done == null));
    return m;
  }
  function flushWeekNotes(rep) {
    const notes = weekNotes || [];
    weekNotes = null;
    for (const t of rep.news) notes.push({ title: t, body: '', icon: '📋' });
    if (!notes.length) return;
    const host = rep.match && rep.match.msgId && S.inbox.find(m => m.id === rep.match.msgId);
    if (host) { host.notes = notes; host.read = false; }
    else msg('club', 'Haftalık gelişmeler', '', { icon: '📋', notes });
  }
  // cevapsız kalan soru süresi dolunca kapanır ve arşive gider (ttl: kaç hafta geçişi bekler)
  function expireQuestions() {
    for (const m of S.inbox) {
      if (!m.choices || m.done != null || !m.ttl) continue;
      if (--m.ttl > 0) continue;
      m.done = -1; m.read = true; m.archived = true; m.expired = true;
      m.reply = 'Cevap vermedin; soru güncelliğini yitirdi.';
    }
  }
  const FROM = { news: '📰 Haber', manager: '🧑‍💼 Teknik Direktör', agent: '🤝 Menajerlik Ajansı', press: '🎤 Basın', event: '📱 Kişisel', club: '🏟️ Kulüp', national: '🇹🇷 Milli Takım', offer: '✍️ Transfer', award: '🏆 Ödül', medical: '🩺 Sağlık Ekibi' };

  // ---------------------------------------------------------------- yeni kariyer
  function newCareer(o) {
    o = o || {};
    const pos = POS[o.pos] ? o.pos : 'FW';
    const attr = {};
    for (const k of ATTRS) attr[k] = POS[pos].base[k] + ri(-2, 2);
    const ch = TP.sanitizeChar ? TP.sanitizeChar(Object.assign({}, o.char || {}, { name: o.name || (o.char && o.char.name) })) : (o.char || {});
    const name = String(o.name || ch.name || 'Oyuncu').trim().slice(0, 14) || 'Oyuncu';
    ch.name = name;
    S = {
      v: SAVE_V, slot: o.slot || 1, created: Date.now(), mid: 0, phase: 'trials',
      season: 1, week: 0, opt: { matchTime: MATCH_TIME },
      p: { name, pos, char: ch, age: 16, attr, prog: { pac: 0, sho: 0, pas: 0, dri: 0, phy: 0, sta: 0 }, pot: ri(84, 91),
        xp: 0, level: 1, dp: 0, tokens: 0, fitness: 92, morale: 60, fame: 2, money: 500, trust: 50, injury: null,
        cards: [], deck: [], slots: 1, form: [], training: 'shoot', trainBonus: 1, drillDone: -1, perks: [], peak: 0, proSince: 0, natCalled: false },
      club: null, contract: null, prevClub: null, transferRequest: false,
      clubs: {}, L: {}, cups: {}, euro: null, tour: null, natFx: null, lastStand: {}, cupWin: {}, euroHist: [],
      ss: null, cs: { apps: 0, starts: 0, goals: 0, assists: 0, motm: 0, rsum: 0, mins: 0 }, seg: null,
      nat: { caps: 0, goals: 0, called: false, debut: false, tours: [] },
      inbox: [], offers: [], trophies: [], awards: [], hist: [], played: [],
      trials: { res: [null, null], score: 0 }, cur: null, ceremony: null, savedAt: 0,
    };
    const first = (ch.ability && TP.ABILITIES && TP.ABILITIES[ch.ability]) ? ch.ability : (TP.ABILITY_KEYS ? TP.ABILITY_KEYS[0] : 'roket');
    S.p.cards = [first]; S.p.deck = [first];
    S.ext = {};
    S.p.peak = ovr();
    maps();
    for (const c of (D().CLUBS || [])) S.clubs[c.id] = { r: c.rating, l: c.league };
    buildSeason();
    msg('club', 'Kariyerine hoş geldin!', `${name}, 16 yaşındasın ve hayalin profesyonel futbolcu olmak.\nSeçme günü seni bekleyenler:\n• Şut drili: kaleyi ne kadar iyi bulduğunu gösterir\n• 3v3 seçme maçı: oyun içindeki kararlarını gösterir\nGöz doldurursan bölgesel amatör kulüpler kapını çalar.`);
    save();
    for (const p of EXT) { extInit(p); if (p.newCareer) try { p.newCareer(S, extSt(p.id)); } catch (e) { console.error(e); } }
    save();
    return S;
  }

  // ---------------------------------------------------------------- seçmeler
  function trialList() {
    const r = S.trials.res;
    return [
      { id: 'drill', name: 'Şut Seçmesi', icon: '🎯', desc: '45 saniyede kaleciyi olabildiğince çok geç. Her gol hanene yazılır.', done: !!r[0], score: r[0] ? r[0].score : null, text: r[0] ? r[0].text : '' },
      { id: 'match', name: '3v3 Seçme Maçı', icon: '⚽', desc: 'Diğer adaylarla karışık takımlarda 3v3 maç. Gözlemciler not veriyor.', done: !!r[1], score: r[1] ? r[1].score : null, text: r[1] ? r[1].text : '' },
    ];
  }
  function matchAttributes() {
    return fire('playerAttributes', { ...S.p.attr });
  }
  function playerSpec(kitClub) {
    const ch = Object.assign({}, S.p.char, { name: S.p.name });
    if (kitClub) { const k = club(kitClub); ch.c1 = k.c1; ch.c2 = k.c2; ch.pattern = k.pattern; }
    return { char: ch, attr: matchAttributes(), fitness: Math.round(S.p.fitness), morale: Math.round(S.p.morale), deck: S.p.deck.slice(0, S.p.slots) };
  }
  function teamSpec(id) { const c = club(id); return { name: c.name, short: c.short, c1: c.c1, c2: c.c2, pattern: c.pattern, rating: c.rating }; }
  function trialSpec(i) {
    if (i === 0) {
      return { title: 'Seçmeler · Şut Testi', home: teamSpec('_trA'), away: teamSpec('_trB'), fmt: 1, time: 45, allowDraw: true, meSide: 0,
        player: playerSpec('_trA'), drill: { kind: 'shoot', time: 45 }, mateNames: [], oppNames: ['Kaleci'] };
    }
    return { title: 'Seçmeler · 3v3 Maç', home: teamSpec('_trA'), away: teamSpec('_trB'), fmt: 3, time: 120, allowDraw: true, meSide: 0,
      player: playerSpec('_trA'), mateNames: squadNames('_trA', 2), oppNames: squadNames('_trB', 3) };
  }
  function submitTrial(i, res) {
    let out;
    if (i === 0) {
      let g = res && !res.abandoned && res.drillScore != null ? +res.drillScore : null;
      if (g == null) g = Math.max(0, Math.round(1.5 + (S.p.attr.sho - 40) / 7 + gauss() * 1.2)) - (res && res.abandoned ? 1 : 0);
      g = Math.max(0, g);
      const score = clamp(Math.round(g * 9), 0, 50);
      out = { score, goals: g, text: `${g} gol` };
    } else {
      let r = res && !res.abandoned ? res : simPerformance({ h: '_trA', a: '_trB', meSide: 0, fmt: 3, allowDraw: true, hr: 45, ar: 46 }, 'start').res;
      const myF = r.score[0], myA = r.score[1];
      const simd = !(res && !res.abandoned);
      let rating = matchRating(r.me || {}, S.p.pos, myF, myA, r.winner === 0 ? 1 : r.winner === 1 ? -1 : 0, 1, 3);
      if (simd) rating = clamp(r1(6.0 + (rating - 6.0) * 0.6 + gauss() * 0.3), 4, 8);
      const score = clamp(Math.round((rating - 4.5) * 12), 0, simd ? 34 : 50);
      out = { score, rating, text: `Not ${rating.toFixed(1)} · ${r.score[0]}-${r.score[1]}` };
    }
    S.trials.res[i] = out;
    save();
    return out;
  }
  function finishTrials() {
    const r = S.trials.res.map(x => x || { score: 10 });
    const score = clamp(r[0].score + r[1].score, 0, 100);
    S.trials.score = score;
    S.p.pot = clamp(S.p.pot + Math.round((score - 50) / 25), 82, 93);
    S.offers = [];
    const tr5 = leagueClubs('tr5').sort((a, b) => cR(a) - cR(b));
    const tr4 = leagueClubs('tr4').sort((a, b) => cR(a) - cR(b));
    let picks = [];
    if (score >= 78 && tr4.length) picks.push(tr4[ri(0, Math.min(2, tr4.length - 1))]);
    let nT5 = score >= 60 ? 3 : score >= 40 ? 2 : score >= 25 ? 1 : 0;
    // iyi skor → daha iyi amatör kulüpler
    const lo = Math.floor(clamp((score - 20) / 80, 0, 1) * (tr5.length - 3));
    const pool = tr5.slice(Math.max(0, lo), Math.min(tr5.length, lo + 5));
    picks = picks.concat(shuffle(pool).slice(0, nT5));
    if (!picks.length && tr5.length) picks.push(tr5[0]);
    for (const id of picks) {
      const c = club(id); const role = roleFor(ovr(), c.rating, 16);
      const amateur = lg(c.league).tier >= 5;
      S.offers.push(mkOffer(id, { kind: 'trial', role: Math.max(role, amateur ? 1 : 0), years: amateur ? 1 : 2, wage: amateur ? ri(4, 10) * 5 : wageFor(c.rating, Math.max(role, 0), ovr()), fee: 0 }));
    }
    const pass = score >= 40;
    msg('news', pass ? 'Seçmelerde göz doldurdun!' : 'Seçmeler zor geçti', newsT(pass ? 'trialPass' : 'trialFail', vars({ n: score })) + `\n\nSeçme puanı: ${score}/100 · Teklif yapan kulüp: ${S.offers.length}`);
    S.phase = 'signing';
    save();
    return { score, offers: S.offers.slice() };
  }

  // ---------------------------------------------------------------- sezon kurulumu
  function roundRobin(ids) {
    const a = ids.slice(); if (a.length % 2) a.push(null);
    const n = a.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      // sabit takım (i=0) her tur, diğerleri sütun sırasına göre ev sahipliği değiştirir; (r + i) % 2 bir takımı yarım sezon aynı yerde tutuyordu
      for (let i = 0; i < n / 2; i++) { let h = a[i], w = a[n - 1 - i]; if (i === 0 ? r % 2 : i % 2) { const t = h; h = w; w = t; } if (h && w) pairs.push([h, w]); }
      rounds.push(pairs);
      a.splice(1, 0, a.pop());
    }
    return rounds.concat(rounds.map(rd => rd.map(([h, w]) => [w, h])));
  }
  function emptyRow() { return { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }; }
  function seasonEndYear() { return START_YEAR + S.season; }
  function tourThisSeason() {
    const y = seasonEndYear();
    for (const t of (D().INTL || [])) { const ev = t.every || 4; if ((((y - 2024) % ev) + ev) % ev === (t.offset || 0) % ev) return t; }
    return null;
  }
  function buildSeason() {
    S.L = {};
    for (const l of (D().LEAGUES || [])) {
      const ids = shuffle(leagueClubs(l.id));
      const tab = {}; for (const id of ids) tab[id] = emptyRow();
      S.L[l.id] = { fix: roundRobin(ids), res: [], tab };
    }
    // kupalar
    S.cups = {};
    for (const c of (D().CUPS || [])) {
      if (c.euro) continue;
      let teams = [];
      for (const lid of (c.leagues || [])) teams = teams.concat(leagueClubs(lid));
      teams.sort((a, b) => cR(b) - cR(a));
      let n = 1; while (n * 2 <= teams.length && n < 16) n *= 2;
      if (n < 2) continue;
      teams = teams.slice(0, n);
      S.cups[c.id] = { alive: teams, R: Math.round(Math.log2(n)), rounds: [], pend: null, winner: null, all: teams.slice() };
    }
    buildEuros();
    // milli
    const t = tourThisSeason();
    S.tour = t ? buildTour(t) : null;
    S.natFx = null;
    // takvim
    S.cal = TEMPLATE.slice();
    if (S.tour) for (let i = 0; i < S.tour.slots; i++) S.cal.push('T' + i);
    S.week = 0;
    S.ss = { apps: 0, starts: 0, goals: 0, assists: 0, motm: 0, rsum: 0, mins: 0, league: { apps: 0, goals: 0, assists: 0 }, cup: { apps: 0, goals: 0, assists: 0 }, euro: { apps: 0, goals: 0, assists: 0 }, nat: { apps: 0, goals: 0, assists: 0 }, trophies: [], clubs: [] };
    S.played = [];
    S.seg = S.club ? newSeg(S.club) : null;
    S.cur = null;
    S.p.renewAsked = false;
  }
  function newSeg(id) { return { club: id, league: club(id).league, apps: 0, goals: 0, assists: 0, rsum: 0, motm: 0 }; }
  // kıta kupası kontenjanları: ligler güce göre sıralanır; ŞL 16 (ilk 4 lige 3, diğerlerine 2),
  // AL 8 (her ülkenin kupa galibi + en güçlü 2 ligin 4.'sü). Kupa galibi zaten ŞL'deyse yeri lig sırasına geçer.
  function euroOrder() {
    const avg = (lid) => { const ids = leagueClubs(lid); return ids.reduce((a, id) => a + cR(id), 0) / Math.max(1, ids.length); };
    return (D().LEAGUES || []).filter(l => l.tier === 1).sort((a, b) => avg(b.id) - avg(a.id));
  }
  function euroSlots(lid) {
    const order = euroOrder(), i = order.findIndex(l => l.id === lid); if (i < 0) return { ucl: 0, uel: 0 };
    const ucl = cupStatic('ucl'), size = ucl ? ucl.size || 16 : 0, base = Math.floor(size / order.length);
    return { ucl: base + (i < size - base * order.length ? 1 : 0), uel: cupStatic('uel') ? (i < 2 ? 2 : 1) : 0 };
  }
  function euroQualify() {
    const ucl = [], uel = [], taken = new Set();
    const stand = (lid) => S.lastStand[lid] && S.lastStand[lid].every(id => S.clubs[id] && S.clubs[id].l === lid) ? S.lastStand[lid] : leagueClubs(lid).sort((a, b) => cR(b) - cR(a));
    const order = euroOrder();
    for (const l of order) for (const id of stand(l.id).slice(0, euroSlots(l.id).ucl)) { ucl.push(id); taken.add(id); }
    for (const l of order) {
      let need = euroSlots(l.id).uel;
      const cup = (D().CUPS || []).find(c => !c.euro && (c.leagues || []).includes(l.id));
      const w = cup && S.cupWin && S.cupWin[cup.id];
      if (need && w && S.clubs[w] && !taken.has(w)) { uel.push(w); taken.add(w); need--; }
      for (const id of stand(l.id)) { if (!need) break; if (taken.has(id)) continue; uel.push(id); taken.add(id); need--; }
    }
    return { ucl, uel };
  }
  // torba kurası: aynı ülkeden iki kulüp aynı gruba düşmesin (olmazsa en az çakışanı al)
  function drawGroups(teams, G) {
    const ctry = (id) => lg(club(id).league).country;
    let best = null, bestBad = 1e9;
    for (let t = 0; t < 80 && bestBad > 0; t++) {
      const groups = []; for (let g = 0; g < G; g++) groups.push([]);
      for (let pot = 0; pot < 4; pot++) shuffle(teams.slice(pot * G, pot * G + G)).forEach((id, g) => groups[g].push(id));
      const bad = groups.reduce((n, gr) => n + gr.length - new Set(gr.map(ctry)).size, 0);
      if (bad < bestBad) { best = groups; bestBad = bad; }
    }
    return best;
  }
  function buildComp(cid, teams) {
    teams = teams.slice().sort((a, b) => cR(b) - cR(a));
    const G = teams.length / 4, groups = drawGroups(teams, G);
    const gfix = [[], [], [], [], [], []];
    for (const [a, b, c, d] of groups) {
      const md = [[[a, b], [c, d]], [[a, c], [b, d]], [[a, d], [b, c]]];
      for (let r = 0; r < 3; r++) { gfix[r].push(...md[r]); gfix[r + 3].push(...md[r].map(([h, w]) => [w, h])); }
    }
    const tab = {}; for (const id of teams) tab[id] = emptyRow();
    const fin = cupStatic(cid).finals || [];
    return { id: cid, teams, groups, gfix, tab, res: [], ko: [], alive: null, pend: null, cur: null, winner: null, drop: [],
      plan: ['G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'QF', 'SF', 'F'], stadium: fin.length ? fin[hashStr(cid + seasonEndYear()) % fin.length] : '' };
  }
  function buildEuros() {
    S.euro = { ucl: null, uel: null };
    if (!cupStatic('ucl') || !euroOrder().length) return;
    const q = euroQualify();
    if (q.ucl.length >= 8) S.euro.ucl = buildComp('ucl', q.ucl.slice(0, q.ucl.length - q.ucl.length % 4));
    if (cupStatic('uel') && q.uel.length >= 8) S.euro.uel = buildComp('uel', q.uel.slice(0, 8));
    if (!S.club) return;
    for (const o of euroComps()) {
      if (!o.teams.includes(S.club)) continue;
      const g = o.groups.findIndex(gr => gr.includes(S.club));
      const rivals = o.groups[g].filter(id => id !== S.club).map(clubName).join(', ');
      msg('news', `${cupName(o.id)}${sfx(cupName(o.id), 'ndAyIz')}!`, `${clubName(S.club)} bu sezon ${cupName(o.id)}${sfx(cupName(o.id), 'ndA')}. Kura çekildi: Grup ${'ABCDEFGH'[g]} — ${rivals}.\n\nFinal: ${o.stadium}`, { icon: o.id === 'uel' ? '🟠' : '⭐' });
    }
  }
  function buildTour(t) {
    let ns = (D().NATIONS || []).slice().sort((a, b) => (b.rating || 0) - (a.rating || 0));
    const size = ns.length >= 16 ? 16 : ns.length >= 8 ? 8 : 0;
    if (!size) return null;
    let teams = ns.slice(0, size).map(n => n.id);
    if (!teams.includes(MY_NATION) && nationStatic(MY_NATION)) teams[teams.length - 1] = MY_NATION;
    teams.sort((a, b) => (nation(b).rating) - (nation(a).rating));
    const G = size / 4, groups = []; for (let g = 0; g < G; g++) groups.push([]);
    for (let pot = 0; pot < 4; pot++) shuffle(teams.slice(pot * G, pot * G + G)).forEach((id, g) => groups[g].push(id));
    const gfix = [[], [], []];
    for (const [a, b, c, d] of groups) { gfix[0].push([a, b], [c, d]); gfix[1].push([a, c], [b, d]); gfix[2].push([d, a], [b, c]); }
    const tab = {}; for (const id of teams) tab[id] = emptyRow();
    const KOR = Math.round(Math.log2(G * 2));
    return { id: t.id, name: t.name, teams, groups, gfix, tab, res: [], KOR, slots: 3 + KOR, ko: [], alive: null, pend: null, winner: null, called: false };
  }

  // ---------------------------------------------------------------- maç simülasyonu
  function lam(r1_, r2_, fmt) { const base = fmt <= 3 ? 1.55 : fmt === 4 ? 1.45 : 1.35; return base * Math.exp((r1_ - r2_) / 15); }
  function simScore(hr, ar, allowDraw, fmt, frac, start, neutral) {
    frac = frac == null ? 1 : frac;
    const s = start ? start.slice() : [0, 0];
    s[0] += poisson((lam(hr, ar, fmt) + (neutral ? 0 : 0.12)) * frac);
    s[1] += poisson(lam(ar, hr, fmt) * frac);
    let et = false;
    if (!allowDraw && s[0] === s[1]) { const ph = 1 / (1 + Math.exp(-(hr - ar + 2) / 8)); s[rnd() < ph ? 0 : 1]++; et = true; }
    return { score: s, winner: s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : -1, et };
  }
  function addRow(tab, h, a, gh, ga) {
    const H = tab[h], A = tab[a]; if (!H || !A) return;
    H.p++; A.p++; H.gf += gh; H.ga += ga; A.gf += ga; A.ga += gh;
    if (gh > ga) { H.w++; A.l++; H.pts += 3; H.form.push('G'); A.form.push('M'); }
    else if (gh < ga) { A.w++; H.l++; A.pts += 3; H.form.push('M'); A.form.push('G'); }
    else { H.d++; A.d++; H.pts++; A.pts++; H.form.push('B'); A.form.push('B'); }
    if (H.form.length > 5) H.form.shift(); if (A.form.length > 5) A.form.shift();
  }
  function sortIds(tab, ids) {
    return ids.slice().sort((a, b) => {
      const A = tab[a], B = tab[b];
      return (B.pts - A.pts) || ((B.gf - B.ga) - (A.gf - A.ga)) || (B.gf - A.gf) || (cR(b) - cR(a)) || String(a).localeCompare(String(b));
    });
  }

  // ---------------------------------------------------------------- takvim / hafta
  function entry(i) { const k = S.cal[i == null ? S.week : i]; if (!k) return null; const m = /^([A-Za-z]+)(\d*)$/.exec(k); return { k: m[1], n: m[2] === '' ? -1 : +m[2], raw: k }; }
  function weekLabel(i) {
    i = i == null ? S.week : i;
    const total = TEMPLATE.length;
    if (i >= total) return 'Haziran · Turnuva';
    const m = Math.min(9, Math.floor(i * 10 / total));
    const wIn = (i - Math.ceil(m * total / 10)) + 1;
    return MONTHS[m] + ' ' + (START_YEAR + S.season - 1 + (m >= 5 ? 1 : 0)) + ' · ' + Math.max(1, wIn) + '. hf';
  }
  // haftanın takvim günü: her ayın haftaları aya eşit yayılır, gün türe göre seçilir (lig cmt, Avrupa çar, kupa salı…)
  const KIND_DOW = { L: 6, E: 3, C: 2, I: 5, pre: 1, win: 1, end: 0 };
  function weekDate(i) {
    i = i == null ? S.week : i;
    const total = TEMPLATE.length, y0 = START_YEAR + S.season - 1;
    const at = (y, m, d) => { const t = new Date(y, m, d); return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate(), dow: t.getDay() }; };
    if (i >= total) return at(y0 + 1, 5, 10 + (i - total) * 4);
    const m = Math.floor(i * 10 / total);
    const first = Math.ceil(m * total / 10), n = Math.ceil((m + 1) * total / 10) - first, k = i - first;
    const y = y0 + (m >= 5 ? 1 : 0), jm = (7 + m) % 12, dim = new Date(y, jm + 1, 0).getDate();
    const ws = n > 1 ? 1 + Math.round(k * (dim - 7) / (n - 1)) : 8;
    const e = entry(i);
    let dow = KIND_DOW[e && e.k] != null ? KIND_DOW[e.k] : 6;
    // Avrupa Ligi perşembe; finaller: Avrupa Ligi çarşamba, Şampiyonlar Ligi cumartesi
    const eo = e && e.k === 'E' && S.club ? myEuro() : null;
    if (eo) { const st = euroStage(eo, e.n); dow = st && st.final ? (eo.id === 'uel' ? 3 : 6) : eo.id === 'uel' ? 4 : 3; }
    return at(y, jm, ws + (dow - new Date(y, jm, ws).getDay() + 7) % 7);
  }
  function cupRoundIdx(cup, n) { const r = n - (4 - cup.R); return r >= 0 && r < cup.R ? r : -1; }
  function koName(left) { return left === 2 ? 'Final' : left === 4 ? 'Yarı Final' : left === 8 ? 'Çeyrek Final' : left === 16 ? 'Son 16' : left === 32 ? 'Son 32' : 'Tur'; }
  // kıta kupası haftası planı: G0..G5 grup maçları, QF/SF/F tek maçlık eleme (final tarafsız statta)
  function euroStage(o, n) {
    const p = o && o.plan && o.plan[n]; if (!p) return null;
    if (p[0] === 'G') return { g: true, md: +p.slice(1) };
    return { g: false, k: n - o.plan.findIndex(x => x[0] !== 'G'), final: p === 'F' };
  }
  const euroRound = (o, st) => st.g ? `Grup ${st.md + 1}. maç` : koName((o.pend || []).length * 2 || (o.alive || []).length || o.groups.length * 2);
  function tourStage(n) { if (!S.tour) return null; if (n < 3) return { g: true, md: n }; return { g: false, k: n - 3 }; }
  function koPairsFromGroups(o) {
    const st = o.groups.map(g => sortIds(o.tab, g));
    const pairs = [];
    for (let g = 0; g < st.length; g += 2) { const A = st[g], B = st[g + 1] || st[g]; pairs.push([A[0], B[1]], [B[0], A[1]]); }
    return pairs;
  }
  // sıralı grup tablosu: [1.ler, 2.ler, 3.ler] ve 3.lerin kendi arasındaki sırası
  function groupPlaces(o, place) { return sortIds(o.tab, o.groups.map(g => sortIds(o.tab, g)[place]).filter(Boolean)); }
  // seribaşı / seribaşı olmayan kura: aynı gruptan ve mümkünse aynı ülkeden eşleşme yok; seribaşı iç sahada
  function seededDraw(seeds, others, groupOf) {
    const ctry = (id) => lg(club(id).league).country;
    let best = null, bestBad = 1e9;
    for (let t = 0; t < 80 && bestBad > 0; t++) {
      const o = shuffle(others), pairs = shuffle(seeds).map((id, i) => [id, o[i]]);
      const bad = pairs.reduce((n, [a, b]) => n + (groupOf(a) != null && groupOf(a) === groupOf(b) ? 10 : 0) + (ctry(a) === ctry(b) ? 1 : 0), 0);
      if (bad < bestBad) { best = pairs; bestBad = bad; }
    }
    return best;
  }
  function euroKO0(o) {
    const gi = (x) => (id) => { const i = x.groups.findIndex(g => g.includes(id)); return i < 0 ? null : x.id + i; };
    if (o.id !== 'uel') return seededDraw(groupPlaces(o, 0), groupPlaces(o, 1), gi(o));
    // Avrupa Ligi çeyrek finali: 2 grup birincisi + 2 ikinci + Şampiyonlar Ligi'nden düşen 4 grup üçüncüsü
    const ucl = S.euro && S.euro.ucl, thirds = ucl && ucl.groups.length ? groupPlaces(ucl, 2) : [];
    o.drop = thirds.slice();
    for (const id of thirds) if (!o.tab[id]) o.tab[id] = emptyRow();
    const w = groupPlaces(o, 0), r = groupPlaces(o, 1);
    const seeds = w.concat(thirds.slice(0, 2)), others = r.concat(thirds.slice(2));
    if (seeds.length !== others.length) return seededDraw(w, r, gi(o));
    return seededDraw(seeds, others, (id) => gi(o)(id) || gi(ucl)(id));
  }
  function koPairs(o, k) {
    if (k === 0) return o.plan ? euroKO0(o) : koPairsFromGroups(o);
    const a = o.alive || []; const pairs = []; for (let i = 0; i + 1 < a.length; i += 2) pairs.push([a[i], a[i + 1]]); return pairs;
  }
  // hafta başı: kura, milli kadro, rol
  function startWeek() {
    const e = entry(); if (!e) return;
    if (e.k === 'C') {
      for (const cid in S.cups) { const cup = S.cups[cid]; const r = cupRoundIdx(cup, e.n); if (r < 0 || cup.winner) { cup.pend = null; continue; }
        const a = shuffle(cup.alive); const pairs = []; for (let i = 0; i + 1 < a.length; i += 2) pairs.push([a[i], a[i + 1]]); cup.pend = pairs; }
    }
    if (e.k === 'E') for (const o of euroComps()) {
      const st = euroStage(o, e.n);
      o.pend = !st ? null : st.g ? o.gfix[st.md] : (o.winner ? null : koPairs(o, st.k));
      if (st && !st.g && st.k === 0 && o.pend) euroDrawNews(o);
    }
    if (e.k === 'T' && S.tour) { const st = tourStage(e.n); S.tour.pend = st.g ? S.tour.gfix[st.md] : (S.tour.winner ? null : koPairs(S.tour, st.k)); if (e.n === 0) callUp(true); }
    if (e.k === 'I') {
      callUp(false);
      const opp = pick((D().NATIONS || []).filter(n => n.id !== MY_NATION));
      S.natFx = opp ? (rnd() < .5 ? [MY_NATION, opp.id] : [opp.id, MY_NATION]) : null;
    }
    if (e.k === 'pre' || e.k === 'win') windowOffers(e.k);
    S.cur = { week: S.week, role: decideRole() };
  }
  function callUp(isTour) {
    const o = ovr(), f = formAvg();
    const was = S.nat.called;
    let called = (o >= 74 && f >= 6.5 && S.club) || o >= 79;
    if (was && o >= 71 && !S.p.injury) called = true;
    if (S.p.injury && S.p.injury.weeks > (isTour ? 2 : 0)) called = false;
    S.nat.called = !!called;
    if (called && !was) {
      msg('national', isTour ? `${cupName(S.tour.id)} kadrosundasın!` : 'Milli takıma davet!', newsT('nationalCall', vars({})) + (isTour ? `\n\nTürkiye, ${cupName(S.tour.id)}'nda mücadele edecek ve sen kadrodasın!` : '\n\nTeknik direktör seni bu arada kadroya çağırdı.'));
      S.p.fame = clamp(S.p.fame + 4, 0, 100); S.p.morale = clamp(S.p.morale + 6, 0, 100);
    } else if (!called && was) msg('national', 'Milli takım kadrosunda yoksun', 'Bu dönem milli takım kadrosuna çağrılmadın. Formunu yükseltirsen kapı açık.');
  }
  function myFixture(i) {
    const e = entry(i); if (!e) return null;
    const isNow = i == null || i === S.week;
    const me = S.club;
    if (e.k === 'L' && me) {
      const lid = club(me).league; const L = S.L[lid]; if (!L) return null;
      const pr = (L.fix[e.n] || []).find(p => p[0] === me || p[1] === me);
      if (pr) return { comp: 'league', cid: lid, compName: leagueName(lid), round: (e.n + 1) + '. Hafta', h: pr[0], a: pr[1], allowDraw: true, fmt: lg(lid).fmt || 5 };
    }
    if (e.k === 'C' && me && isNow) {
      for (const cid in S.cups) { const cup = S.cups[cid]; if (!cup.pend) continue; const pr = cup.pend.find(p => p[0] === me || p[1] === me);
        if (pr) return { comp: 'cup', cid, compName: cupName(cid), round: koName(cup.alive.length), h: pr[0], a: pr[1], allowDraw: false, fmt: 5 }; }
    }
    if (e.k === 'E' && me && isNow) for (const o of euroComps()) {
      const pr = o.pend && o.pend.find(p => p[0] === me || p[1] === me); if (!pr) continue;
      const st = euroStage(o, e.n);
      return { comp: 'euro', cid: o.id, compName: cupName(o.id), round: euroRound(o, st), h: pr[0], a: pr[1], allowDraw: st.g, fmt: 5,
        neutral: !!st.final, stadium: st.final ? o.stadium : '' };
    }
    if (e.k === 'I' && isNow && S.natFx && S.nat.called) return { comp: 'nat', cid: 'nat', compName: 'Milli Maç', round: 'Hazırlık', h: S.natFx[0], a: S.natFx[1], allowDraw: true, fmt: 5, nat: true };
    if (e.k === 'T' && isNow && S.tour && S.tour.pend && S.nat.called) {
      const pr = S.tour.pend.find(p => p[0] === MY_NATION || p[1] === MY_NATION);
      if (pr) { const st = tourStage(e.n); return { comp: 'tour', cid: S.tour.id, compName: cupName(S.tour.id), round: st.g ? `Grup ${st.md + 1}. maç` : koName((S.tour.alive || []).length || S.tour.groups.length * 2), h: pr[0], a: pr[1], allowDraw: st.g, fmt: 5, nat: true }; }
    }
    return null;
  }
  function decideRole() {
    const fx = myFixture();
    if (!fx) return S.club || S.nat.called ? 'rest' : 'none';
    if (S.p.injury) return 'inj';
    const o = ovr();
    if (fx.nat) { const nr = nation(MY_NATION).rating; return o >= nr + 2 || (o >= nr - 2 && formAvg() >= 7) ? 'start' : 'sub'; }
    const r = cR(S.club);
    let sc = (o - r) * 2.2 + S.p.trust * 0.6 + Math.min(30, (S.p.outStreak || 0) * 7) + (formAvg() - 6.5) * 8 + [-14, -8, 0, 10, 20][S.contract ? S.contract.role : 2] + (S.p.morale - 50) * 0.08 + gauss() * 5;
    if (S.p.fitness < 55) sc -= (55 - S.p.fitness) * 0.9;
    if (S.p.age < 18 && lg(club(S.club).league).tier <= 3) sc -= 6;
    return sc >= 30 ? 'start' : sc >= 6 ? 'sub' : 'out';
  }
  function transferWeek() { const e = entry(); return !!e && (e.k === 'pre' || e.k === 'win'); }
  function windowOpen() {
    if (!transferWeek()) return false;
    const clock = S.ext?.journey?.deadline;
    return clock?.key !== S.season + ':' + S.week || clock.hour < 24;
  }

  function upcoming() {
    if (!S || !S.cal) return null;
    if (S.week >= S.cal.length) return null;
    if (!S.cur || S.cur.week !== S.week) S.cur = { week: S.week, role: decideRole() };
    const e = entry(), fx = myFixture();
    let kindName = { pre: 'Hazırlık Kampı · Yaz Transfer Dönemi', win: 'Devre Arası · Kış Transfer Dönemi', end: 'Sezon Sonu', L: 'Lig Haftası', C: 'Kupa Haftası', E: 'Avrupa Haftası', I: 'Milli Ara', T: 'Turnuva' }[e.k] || '';
    const u = { i: S.week, kind: e.k, label: weekLabel(), kindName, fx, role: S.cur.role, roleText: ROLE_TXT[S.cur.role] || '', window: windowOpen() };
    if (fx) {
      const myTeam = fx.nat ? MY_NATION : S.club;
      u.meSide = fx.h === myTeam ? 0 : 1;
      u.home = club(fx.h); u.away = club(fx.a); u.opp = u.meSide === 0 ? u.away : u.home;
      u.compName = fx.compName; u.round = fx.round; u.fmt = fx.fmt; u.allowDraw = fx.allowDraw;
      u.title = fx.compName + ' · ' + fx.round;
      u.derby = !fx.nat && ((u.home.city && u.home.city === u.away.city) || !!(TP.CxRival && TP.CxRival.derbyOf && TP.CxRival.derbyOf(fx.h, fx.a)));
    }
    return u;
  }
  function fxRatings(fx) {
    const hr = cR(fx.h), ar = cR(fx.a);
    return { hr, ar };
  }
  function matchOvr() { return ovrOf(matchAttributes(), S.p.pos); }
  function effRating(teamR, fmt, frac) { const o = matchOvr(); return teamR + (o - teamR) / fmt * 1.25 * (frac == null ? 1 : frac); }

  function matchDuration(role) {
    const time = S.opt.matchTime || MATCH_TIME;
    return role === 'sub' ? Math.max(30, Math.round(time * SUB_FRAC)) : time;
  }

  function matchSpec() {
    const u = upcoming(); if (!u || !u.fx || (u.role !== 'start' && u.role !== 'sub')) return null;
    const fx = u.fx;
    const spec = { title: u.title, home: teamSpec(fx.h), away: teamSpec(fx.a), fmt: fx.fmt, time: matchDuration(u.role), allowDraw: fx.allowDraw, meSide: u.meSide, comp: fx.comp, cid: fx.cid, compName: fx.compName, round: fx.round, stadium: fx.stadium || "",
      player: playerSpec(u.meSide === 0 ? fx.h : fx.a), mateNames: squadNames(u.meSide === 0 ? fx.h : fx.a, fx.fmt - 1), oppNames: squadNames(u.meSide === 0 ? fx.a : fx.h, fx.fmt) };
    if (u.role === 'sub') {
      if (!S.cur.startScore) { const r = fxRatings(fx); S.cur.startScore = simScore(r.hr, r.ar, true, fx.fmt, 1 - SUB_FRAC).score; }
      spec.startScore = S.cur.startScore.slice();
      spec.title += ' · 60\' oyuna giriyorsun';
    }
    return fire('spec', spec, u);
  }

  // ---------------------------------------------------------------- oyuncu performansı
  function matchRating(me, pos, gf, ga, res, frac, fmt) {
    me = me || {}; frac = frac || 1; fmt = fmt || 5;
    const n = (k) => Math.max(0, +me[k] || 0);
    const gW = pos === 'FW' ? 0.85 : pos === 'MF' ? 1.0 : 1.2;
    let r = 6.0;
    r += n('goals') * gW + n('assists') * 0.7;
    r += Math.min(0.6, n('shots') * 0.07);
    r += Math.min(pos === 'MF' ? 1.1 : 0.7, n('passes') * (pos === 'MF' ? 0.045 : 0.03));
    r += Math.min(pos === 'DF' ? 1.3 : 0.7, n('tackles') * (pos === 'DF' ? 0.16 : 0.09));
    r += Math.min(0.5, n('touches') * 0.008);
    r -= n('ownGoals') * 1.2 + Math.min(0.6, n('dizzied') * 0.1);
    r += res > 0 ? 0.5 : res < 0 ? -0.45 : 0;
    if (pos === 'DF') r += ga === 0 ? 0.7 : -Math.min(1.2, ga * 0.2);
    else if (pos === 'MF') r += ga === 0 ? 0.3 : -Math.min(0.6, ga * 0.08);
    if (frac < 0.6) r = 6.0 + (r - 6.0) * 0.85;
    if (fmt <= 3) r = 6.0 + (r - 6.0) * 0.92;
    return clamp(r1(r), 3, 10);
  }
  // fx: { h, a, meSide, fmt, allowDraw, hr?, ar? }
  function simPerformance(fx, role, startScore) {
    const frac = role === 'sub' ? SUB_FRAC : 1;
    const myR = fx.meSide === 0 ? (fx.hr != null ? fx.hr : cR(fx.h)) : (fx.ar != null ? fx.ar : cR(fx.a));
    const opR = fx.meSide === 0 ? (fx.ar != null ? fx.ar : cR(fx.a)) : (fx.hr != null ? fx.hr : cR(fx.h));
    const eff = effRating(myR, fx.fmt, 1);
    const hr = fx.meSide === 0 ? eff : opR, ar = fx.meSide === 0 ? opR : eff;
    let s;
    if (role === 'sub') {
      const st = startScore || simScore(fx.meSide === 0 ? myR : opR, fx.meSide === 0 ? opR : myR, true, fx.fmt, 1 - SUB_FRAC).score;
      s = simScore(hr, ar, fx.allowDraw, fx.fmt, SUB_FRAC, st, fx.neutral);
      s.before = st.slice();
    } else s = simScore(hr, ar, fx.allowDraw, fx.fmt, 1, null, fx.neutral);
    const myGoalsInPlay = s.score[fx.meSide] - (s.before ? s.before[fx.meSide] : 0);
    const P = POS[S.p.pos], o = ovr();
    const rel = clamp(1 + (o - myR) / 30, 0.5, 1.8), fmtF = Math.pow(3 / fx.fmt, 0.55);
    const gShare = clamp(P.gShare * fmtF * rel * (0.75 + S.p.attr.sho / 200), 0.03, 0.85);
    const aShare = clamp(P.aShare * fmtF * rel * (0.75 + S.p.attr.pas / 200), 0.03, 0.7);
    let goals = 0, assists = 0;
    for (let g = 0; g < myGoalsInPlay; g++) { const x = rnd(); if (x < gShare) goals++; else if (x < gShare + aShare) assists++; }
    const me = {
      goals, assists,
      shots: goals + poisson((S.p.pos === 'FW' ? 2.6 : S.p.pos === 'MF' ? 1.5 : 0.6) * frac * rel),
      passes: poisson((S.p.pos === 'MF' ? 13 : S.p.pos === 'FW' ? 7 : 9) * frac * (0.7 + S.p.attr.pas / 160)),
      tackles: poisson((S.p.pos === 'DF' ? 5 : S.p.pos === 'MF' ? 2.6 : 1.1) * frac * (0.7 + S.p.attr.phy / 160)),
      touches: 0, ownGoals: rnd() < 0.012 ? 1 : 0, dizzied: poisson(0.3 * frac),
    };
    me.touches = me.passes + me.shots + poisson(14 * frac);
    return { res: { score: s.score, winner: s.winner, me, et: s.et, simulated: true }, startScore: s.before };
  }

  // ---------------------------------------------------------------- kayıt: maç sonucu işleme
  function recordResult(fx, gh, ga, winner) {
    if (fx.comp === 'league') { const L = S.L[fx.cid]; addRow(L.tab, fx.h, fx.a, gh, ga); (L.res[S.week] = L.res[S.week] || []).push([fx.h, fx.a, gh, ga]); return; }
    if (fx.comp === 'cup') { const cup = S.cups[fx.cid]; cup.res = cup.res || {}; (cup.cur = cup.cur || []).push([fx.h, fx.a, gh, ga, winner === 0 ? fx.h : fx.a]); return; }
    if (fx.comp === 'euro' || fx.comp === 'tour') {
      const o = fx.comp === 'euro' ? S.euro[CUP_ALIAS[fx.cid] || fx.cid] : S.tour;
      (o.cur = o.cur || []).push([fx.h, fx.a, gh, ga, winner === 0 ? fx.h : winner === 1 ? fx.a : null]);
      return;
    }
  }
  function simulateWeek(myFx) {
    const e = entry();
    const skip = (h, a) => myFx && myFx.h === h && myFx.a === a;
    if (e.k === 'L') {
      for (const lid in S.L) {
        const L = S.L[lid], fmt = lg(lid).fmt || 5;
        for (const [h, a] of (L.fix[e.n] || [])) {
          if (skip(h, a)) continue;
          const s = simScore(cR(h), cR(a), true, fmt);
          addRow(L.tab, h, a, s.score[0], s.score[1]);
          (L.res[S.week] = L.res[S.week] || []).push([h, a, s.score[0], s.score[1]]);
        }
      }
    }
    if (e.k === 'C') {
      for (const cid in S.cups) {
        const cup = S.cups[cid]; if (!cup.pend) continue;
        const res = cup.cur || [];
        for (const [h, a] of cup.pend) { if (skip(h, a)) continue; const s = simScore(cR(h), cR(a), false, 5); res.push([h, a, s.score[0], s.score[1], s.winner === 0 ? h : a]); }
        cup.rounds.push({ name: koName(cup.alive.length), res });
        cup.alive = res.map(r => r[4]); cup.cur = null; cup.pend = null;
        if (cup.alive.length === 1) { cup.winner = cup.alive[0]; onCupWin(cid, res[0]); }
      }
    }
    if (e.k === 'E') for (const o of euroComps()) if (o.pend) koOrGroup(o, euroStage(o, e.n), skip, 'euro');
    if (e.k === 'T' && S.tour && S.tour.pend) koOrGroup(S.tour, tourStage(e.n), skip, 'tour');
  }
  function koOrGroup(o, st, skip, kind) {
    const res = o.cur || [];
    const rating = (id) => kind === 'tour' ? nation(id).rating : cR(id);
    for (const [h, a] of o.pend) {
      if (skip(h, a)) continue;
      const s = simScore(rating(h), rating(a), st.g, 5, null, null, st.final);
      res.push([h, a, s.score[0], s.score[1], s.winner === 0 ? h : s.winner === 1 ? a : null]);
    }
    if (st.g) {
      for (const r of res) addRow(o.tab, r[0], r[1], r[2], r[3]); o.res.push({ name: `Grup ${st.md + 1}. maç`, res });
      if (kind === 'euro' && st.md === 5) euroGroupNews(o);
    }
    else {
      o.ko.push({ name: koName(o.pend.length * 2), res });
      o.alive = res.map(r => r[4]);
      if (kind === 'euro' && S.club && o.alive.length > 1 && res.some(r => (r[0] === S.club || r[1] === S.club) && r[4] !== S.club)) msg('news', `${cupName(o.id)}${sfx(cupName(o.id), 'nA')} veda`, `${clubName(S.club)}, ${cupName(o.id)} ${koName(o.pend.length * 2)} turunda elendi.`, { icon: '💔' });
      if (o.alive.length === 1) { o.winner = o.alive[0]; if (kind === 'euro') onEuroWin(o, res[0]); else onTourWin(o.winner); }
    }
    o.cur = null; o.pend = null;
  }
  // grup aşaması bitti: kulübümün durumu (tur, Avrupa Ligi'ne düşme, veda)
  function euroGroupNews(o) {
    if (!S.club || !o.teams.includes(S.club)) return;
    const g = o.groups.find(gr => gr.includes(S.club)), pos = sortIds(o.tab, g).indexOf(S.club), N = cupName(o.id);
    if (pos < 2) msg('news', `${N}: gruptan çıktık!`, `${clubName(S.club)} grubu ${pos + 1}. bitirdi ve ${N} çeyrek finalinde.`, { icon: o.id === 'uel' ? '🟠' : '⭐' });
    else if (pos === 2 && o.id === 'ucl' && S.euro.uel) msg('news', 'Avrupa Ligi\'ne düştük', `${clubName(S.club)} ${N} grubunu 3. sırada bitirdi. Yolculuk Avrupa Ligi çeyrek finalinde sürecek.`, { icon: '🟠' });
    else msg('news', `${N}${sfx(N, 'nA')} veda`, `${clubName(S.club)} ${N} grubunu ${pos + 1}. sırada bitirdi ve Avrupa defterini kapattı.`, { icon: '💔' });
  }
  // çeyrek final kurası: eşleşmem ve tablo
  function euroDrawNews(o) {
    const pr = S.club && o.pend.find(p => p[0] === S.club || p[1] === S.club);
    if (!pr) return;
    const opp = pr[0] === S.club ? pr[1] : pr[0];
    msg('news', `${cupName(o.id)} çeyrek final kurası`, `Rakibimiz ${clubName(opp)} (${pr[0] === S.club ? 'iç sahada' : 'deplasmanda'}).\n\n` + o.pend.map(([h, a]) => `${clubName(h)} — ${clubName(a)}`).join('\n') + `\n\nFinal: ${o.stadium}`, { icon: o.id === 'uel' ? '🟠' : '⭐' });
  }
  // kıta kupası finali: herkese haber; benim kulübümse kupa, şöhret ve prim (ŞL ≫ AL)
  function onEuroWin(o, row) {
    const [home, away, homeGoals, awayGoals, winner] = row, runner = winner === home ? away : home;
    const score = winner === home ? `${homeGoals}-${awayGoals}` : `${awayGoals}-${homeGoals}`;
    S.euroHist = S.euroHist || [];
    S.euroHist.push({ year: seasonEndYear(), cid: o.id, winner, runner, score, stadium: o.stadium });
    if (winner === S.club) return onCupWin(o.id, row);
    msg('news', `${cupName(o.id)} şampiyonu ${clubName(winner)}`, `Finalde ${clubName(winner)}, ${clubName(runner)} karşısında ${score} kazanarak ${cupName(o.id)} kupasını kaldırdı.${o.stadium ? `\n\nFinal: ${o.stadium}` : ''}`, { icon: '🏆', fold: true });
  }
  function onCupWin(cid, [home, away, homeGoals, awayGoals, winner]) {
    const isEuro = !!(cupStatic(cid) || {}).euro, uel = cid === 'uel';
    if (winner === S.club) {
      addTrophy(cupName(cid), isEuro ? (uel ? 'uel' : 'ucl') : 'cup');
      const rival = winner === home ? away : home;
      const score = winner === home ? `${homeGoals}-${awayGoals}` : `${awayGoals}-${homeGoals}`;
      msg('news', `${cupName(cid)} şampiyonu!`, newsT('cupWin', vars({ o: clubName(rival), s: score })) + `\n\n${clubName(winner)} ${cupName(cid)}${sfx(cupName(cid), 'nI')} kazandı! Bu senin kariyerine altın harflerle yazıldı.`);
      S.p.fame = clamp(S.p.fame + (isEuro ? (uel ? 6 : 10) : 4), 0, 100); S.p.morale = clamp(S.p.morale + 10, 0, 100);
      S.p.money += Math.round((S.contract ? S.contract.wage : 0) * (isEuro && !uel ? 4 : uel ? 2.5 : 4)); S.p.tokens++;
    }
  }
  function onTourWin(winner) {
    if (winner === MY_NATION && S.nat.called && S.ss.nat.apps > 0) {
      addTrophy(cupName(S.tour.id), 'intl');
      msg('national', `${cupName(S.tour.id)} BİZİM!`, `Türkiye ${cupName(S.tour.id)}'nı kazandı! Milyonlar sokaklarda.`);
      S.p.fame = clamp(S.p.fame + 15, 0, 100); S.p.tokens++;
    }
  }
  function addTrophy(name, kind) {
    const t = { name, kind, season: S.season, year: seasonEndYear(), club: kind === 'intl' ? nationName(MY_NATION) : clubName(S.club) };
    S.trophies.push(t); S.ss.trophies.push(name);
  }

  // ---------------------------------------------------------------- haftayı bitir
  function finishWeek(appRes) {
    if (!S || S.phase === 'retired') return null;
    if (S.week >= S.cal.length) { newSeason(); startWeek(); save(); return { kind: 'newSeason', newSeason: true, news: [], levelUps: 0 }; }
    const e = entry();
    if (!S.cur || S.cur.week !== S.week) S.cur = { week: S.week, role: decideRole() };
    const rep = { kind: e.k, label: weekLabel(), match: null, training: null, levelUps: 0, news: [], ceremony: null, retired: false, newSeason: false };
    expireQuestions();
    weekNotes = [];
    const lvl0 = S.p.level, xp0 = S.p.xp;
    const { trust: trust0, morale: morale0, fame: fame0 } = S.p;
    const fx = myFixture();
    const plays = fx && (S.cur.role === 'start' || S.cur.role === 'sub');
    const table0 = fx && fx.comp === 'league' && S.L[club(S.club).league];
    const leaguePos = () => sortIds(table0.tab, Object.keys(table0.tab)).indexOf(S.club) + 1;
    const pos0 = table0 && table0.tab[S.club].p ? leaguePos() : null;
    if (e.k === 'end') {
      rep.ceremony = seasonEnd();
      if (S.phase === 'retired') { rep.retired = true; flushWeekNotes(rep); save(); return rep; }
    } else if (fx && plays) {
      rep.match = playMyMatch(fx, S.cur.role, appRes);
      if (!fx.nat) S.p.outStreak = S.cur.role === 'sub' ? Math.max(0, (S.p.outStreak || 0) - 1) : 0;
    } else if (fx) {
      // kulübüm oynuyor ama ben yokum
      const r = fxRatings(fx);
      const s = simScore(fx.nat ? nation(fx.h).rating : r.hr, fx.nat ? nation(fx.a).rating : r.ar, fx.allowDraw, fx.fmt, 1, null, fx.neutral);
      recordResult(fx, s.score[0], s.score[1], s.winner);
      const myTeam = fx.nat ? MY_NATION : S.club, side = fx.h === myTeam ? 0 : 1;
      S.played.push({ i: S.week, comp: fx.comp, cid: fx.cid, compName: fx.compName, round: fx.round, h: fx.h, a: fx.a, gh: s.score[0], ga: s.score[1], role: S.cur.role, rating: null, goals: 0, assists: 0, et: s.et });
      rep.clubResult = { h: fx.h, a: fx.a, score: s.score, side, role: S.cur.role, compName: fx.compName };
      if (S.cur.role === 'out' && !fx.nat) { S.p.morale = clamp(S.p.morale - 2, 0, 100); S.p.outStreak = (S.p.outStreak || 0) + 1; }
    }
    // milli maç (benim maçım değilse simüle et)
    if (e.k === 'I' && S.natFx && !(fx && fx.nat)) S.natFx = null;
    simulateWeek(fx && (plays || fx) ? fx : null);
    if (table0) rep.leaguePos = { from: pos0, to: leaguePos() };
    if (e.k !== 'end') weekly(rep);
    fire('week', rep);
    flushWeekNotes(rep);
    rep.levelUps = S.p.level - lvl0;
    rep.xpEarned = S.p.xp - xp0;
    for (let lv = lvl0; lv < S.p.level; lv++) rep.xpEarned += xpNeed(lv);
    S.week++;
    if (S.week >= S.cal.length) { newSeason(); rep.newSeason = true; }
    if (S.phase !== 'retired') startWeek();
    rep.trustChange = r1(S.p.trust - trust0);
    rep.moraleChange = r1(S.p.morale - morale0);
    rep.fameChange = r1(S.p.fame - fame0);
    S.savedAt = Date.now();
    save();
    return rep;
  }
  function simulateMyMatch() { return finishWeek(null); }
  function closeTransferDay() {
    if (!S || !transferWeek() || !S.club) return;
    S.offers = S.offers.filter(o => o.kind === 'renew');
  }

  function playMyMatch(fx, role, appRes) {
    const myTeam = fx.nat ? MY_NATION : S.club;
    const side = fx.h === myTeam ? 0 : 1;
    const frac = role === 'sub' ? SUB_FRAC : 1;
    let res, simulated = false, penalty = 0;
    const startScore = role === 'sub' ? (S.cur.startScore || null) : null;
    const r = fxRatings(fx);
    const pfx = { h: fx.h, a: fx.a, meSide: side, fmt: fx.fmt, allowDraw: fx.allowDraw, hr: fx.nat ? nation(fx.h).rating : r.hr, ar: fx.nat ? nation(fx.a).rating : r.ar };
    if (appRes && !appRes.abandoned && appRes.score) {
      res = { score: appRes.score.slice(), winner: appRes.winner, me: Object.assign({}, appRes.me || {}), ext: appRes.ext || null };
      if (startScore && (res.score[0] < startScore[0] || res.score[1] < startScore[1])) { res.score[0] += startScore[0]; res.score[1] += startScore[1]; }
      if (res.winner == null || res.winner === undefined) res.winner = res.score[0] > res.score[1] ? 0 : res.score[1] > res.score[0] ? 1 : -1;
      if (!fx.allowDraw && res.score[0] === res.score[1]) { if (res.winner === 0 || res.winner === 1) res.et = true; else { const s = simScore(pfx.hr, pfx.ar, false, 5, 0); res.score = [res.score[0] + s.score[0], res.score[1] + s.score[1]]; res.winner = s.winner; res.et = true; } }
    } else {
      const sp = simPerformance(pfx, role, startScore);
      res = sp.res; simulated = true;
      if (appRes && appRes.abandoned) penalty = 0.8;
    }
    const gf = res.score[side], ga = res.score[1 - side];
    const outcome = res.winner === side ? 1 : res.winner === 1 - side ? -1 : 0;
    let rating = matchRating(res.me, S.p.pos, gf, ga, outcome, frac, fx.fmt);
    if (simulated) rating = clamp(r1(6.1 + (rating - 6.1) * 0.8 + clamp((ovr() - (side === 0 ? pfx.hr : pfx.ar)) * 0.012, -0.3, 0.15) + gauss() * 0.35 - penalty), 3, 10);
    // maçın adamı
    const bestOther = 6.7 + rnd() * 1.5 + (outcome !== 0 ? 0.3 : 0);
    const motm = rating >= 7.0 && rating > bestOther && outcome >= 0;
    recordResult(fx, res.score[0], res.score[1], res.winner);
    const me = res.me || {};
    const goals = Math.max(0, me.goals | 0), assists = Math.max(0, me.assists | 0);
    // istatistikler
    const ck = fx.comp === 'league' ? 'league' : fx.comp === 'cup' ? 'cup' : fx.comp === 'euro' ? 'euro' : 'nat';
    const ss = S.ss;
    if (!fx.nat) {
      ss.apps++; if (role === 'start') ss.starts++; ss.goals += goals; ss.assists += assists; ss.rsum += rating; if (motm) ss.motm++;
      S.cs.apps++; if (role === 'start') S.cs.starts++; S.cs.goals += goals; S.cs.assists += assists; S.cs.rsum += rating; if (motm) S.cs.motm++;
      if (!S.seg || S.seg.club !== S.club) { flushSeg(); S.seg = newSeg(S.club); }
      S.seg.apps++; S.seg.goals += goals; S.seg.assists += assists; S.seg.rsum += rating; if (motm) S.seg.motm++;
    } else { S.nat.caps++; S.nat.goals += goals; }
    ss[ck].apps++; ss[ck].goals += goals; ss[ck].assists += assists;
    S.p.form.push(rating); if (S.p.form.length > 5) S.p.form.shift();
    const firstApp = !fx.nat && S.cs.apps === 1;
    const nationalDebut = fx.nat && S.nat.caps === 1;
    // XP
    const fxp = perkFx();
    let xp = 25 + rating * 9 + goals * 14 + assists * 9 + (outcome > 0 ? 14 : 0) + (motm ? 30 : 0);
    if (role === 'sub') xp *= 0.6; if (simulated) xp *= 0.85;
    xp *= 1 + fxp.xpMult * 0.5;
    xp = Math.round(xp);
    gainXP(xp);
    // kondisyon, moral, güven, şöhret
    const cost = (role === 'sub' ? 7 : 17) * (1.25 - S.p.attr.sta / 160);
    S.p.fitness = clamp(S.p.fitness - cost, 5, 100);
    S.p.morale = clamp(S.p.morale + outcome * 3 + (rating - 6.6) * 2.5 + (motm ? 3 : 0), 0, 100);
    if (!fx.nat) S.p.trust = clamp(S.p.trust + (rating - 6.4) * 3.2 + (motm ? 2 : 0), 0, 100);
    const tierF = fx.nat ? 1.6 : fx.comp === 'euro' ? (fx.cid === 'uel' ? 1.25 : 1.5) : [0, 1.2, 0.8, 0.55, 0.35, 0.2][lg(club(S.club).league).tier] || 0.3;
    S.p.fame = clamp(S.p.fame + (goals * 0.6 + (motm ? 0.8 : 0) + (rating - 6.5) * 0.3) * tierF, 0, 100);
    // haberler
    const opp = side === 0 ? fx.a : fx.h;
    const sTxt = `${res.score[0]}-${res.score[1]}`;
    const news = [];
    const v = vars({ o: clubName(opp), s: sTxt, n: goals, c: clubName(myTeam) });
    if (firstApp) news.push(newsT('debut', v));
    if (fx.nat && !S.nat.debut) { S.nat.debut = true; news.push(`${S.p.name}, A Milli Takım formasıyla ilk maçına çıktı!`); }
    if (goals >= 3) news.push(newsT('hattrick', v)); else if (goals > 0) news.push(newsT('goal', { ...v, n: fx.nat ? S.ss.nat.goals : S.ss.goals }));
    if (motm) news.push(newsT('motm', v));
    news.push(newsT(outcome > 0 ? 'win' : outcome < 0 ? 'loss' : 'draw', v));
    const headline = goals >= 3 ? `${S.p.name} hat-trick yaptı!` : motm ? `Maçın adamı ${S.p.name}` : `${clubName(fx.h)} ${sTxt} ${clubName(fx.a)}`;
    const matchMsg = msg('news', headline, news.join('\n'), { icon: goals ? '⚽' : '📰', stats: { rating, goals, assists, motm, role, simulated } });
    // sakatlık
    let inj = null;
    const ir = 0.018 * (S.p.fitness < 60 ? 1 + (60 - S.p.fitness) / 22 : 1) * Math.max(0.2, 1 + fxp.injuryMult) * (S.p.age > 30 ? 1 + (S.p.age - 30) * 0.12 : 1) * frac;
    if (rnd() < ir) inj = injure('maç');
    S.played.push({ i: S.week, side, comp: fx.comp, cid: fx.cid, compName: fx.compName, round: fx.round, h: fx.h, a: fx.a, gh: res.score[0], ga: res.score[1], role, rating, goals, assists, motm, et: res.et, simulated });
    const report = { fx, home: club(fx.h), away: club(fx.a), side, score: res.score, winner: res.winner, et: !!res.et, outcome, rating, motm, goals, assists, me, xp, role, simulated, injury: inj, nationalDebut, professional: !fx.nat && lg(club(S.club).league).tier < 5, compName: fx.compName, round: fx.round, startScore, ext: res.ext || null, msgId: matchMsg.id };
    fire('match', report, { appRes, fx, role });
    return report;
  }
  function flushSeg() {
    const sg = S.seg; if (!sg || !sg.club) return;
    if (sg.apps > 0 || !S.hist.some(h => h.season === S.season && h.club === sg.club)) {
      const ex = S.hist.find(h => h.season === S.season && h.club === sg.club && !h.closed);
      const row = ex || { season: S.season, year: START_YEAR + S.season - 1, age: Math.floor(S.p.age), club: sg.club, league: sg.league, apps: 0, goals: 0, assists: 0, rsum: 0, motm: 0, ovr: ovr(), trophies: [] };
      row.apps += sg.apps; row.goals += sg.goals; row.assists += sg.assists; row.rsum += sg.rsum; row.motm += sg.motm; row.ovr = ovr();
      if (!ex) S.hist.push(row);
    }
    S.seg = null;
  }
  function gainXP(x) {
    S.p.xp += x;
    while (S.p.xp >= xpNeed(S.p.level)) {
      S.p.xp -= xpNeed(S.p.level); S.p.level++;
      S.p.dp += 3;
      if (S.p.level % 4 === 0) { S.p.tokens++; msg('club', 'Yeni yetenek kartı hakkı!', `Seviye ${S.p.level} oldun ve 1 kart hakkı kazandın. Oyuncum sekmesinden yeni bir yetenek kartı açabilirsin.`, { icon: '🃏', fold: true }); }
    }
  }
  function injure(where) {
    const list = D().INJURIES && D().INJURIES.length ? D().INJURIES : [{ name: 'Kas zorlanması', weeks: [1, 3] }];
    const wl = where === 'antrenman' ? list.filter(x => (x.weeks || [1, 2])[0] <= 2) : list;
    const it = pick(wl.length ? wl : list);
    const w = ri(it.weeks[0], it.weeks[1]);
    S.p.injury = { name: it.name, weeks: w, total: w };
    S.p.morale = clamp(S.p.morale - 6, 0, 100);
    msg('medical', `Sakatlık: ${it.name}`, newsT('injury', vars({ n: w })) + `\n\nSağlık ekibi ${w} hafta sahalardan uzak kalacağını düşünüyor (${where}).`, { icon: '🩺' });
    return S.p.injury;
  }

  // ---------------------------------------------------------------- haftalık işlemler
  function trainingDef(id) { const T = D().TRAINING || []; return T.find(t => t.id === id) || T[0] || { id: 'rest', name: 'Dinlenme', attrs: [] }; }
  function weekly(rep) {
    const fxp = perkFx();
    const prevRole = S.contract ? S.contract.role : null;
    // antrenman
    const tr = trainingDef(S.p.injury ? 'rest' : S.p.training);
    const trRep = { id: tr.id, name: tr.name, gains: {}, xp: 0 };
    if (!S.p.injury && tr.attrs && tr.attrs.length) {
      const ageF = trainingAgeFactor(S.p.age);
      const fitF = S.p.fitness > 45 ? 1 : 0.5;
      const g = 34 * (1 + fxp.xpMult) * (S.p.trainBonus || 1) * ageF * fitF * (tr.attrs.length > 1 ? 0.62 : 1);
      for (const k of tr.attrs) {
        if (!(k in S.p.attr)) continue;
        S.p.prog[k] = (S.p.prog[k] || 0) + g;
        let up = 0;
        while (S.p.prog[k] >= attrNeed(S.p.attr[k])) {
          if (!canRaise(k)) { S.p.prog[k] = Math.min(S.p.prog[k], attrNeed(S.p.attr[k]) - 1); break; }
          S.p.prog[k] -= attrNeed(S.p.attr[k]); S.p.attr[k]++; up++;
        }
        if (up) trRep.gains[k] = up;
      }
      const xp = Math.round(30 * (1 + fxp.xpMult) * (S.p.trainBonus || 1));
      gainXP(xp); trRep.xp = xp;
      S.p.fitness = clamp(S.p.fitness - 4, 5, 100);
      if (rnd() < 0.005 * Math.max(0.2, 1 + fxp.injuryMult) * (S.p.fitness < 50 ? 2 : 1)) trRep.injury = injure('antrenman');
      S.p.trust = clamp(S.p.trust + 0.4, 0, 100);
    } else if (!S.p.injury) {
      S.p.fitness = clamp(S.p.fitness + 10, 0, 100);
      gainXP(8); trRep.xp = 8;
    }
    S.p.trainBonus = 1;
    rep.training = trRep;
    // toparlanma
    S.p.fitness = clamp(S.p.fitness + 11 + S.p.attr.sta / 12 + (fxp.fitnessRegen || 0), 0, 100);
    if (S.p.injury) {
      S.p.injury.weeks--;
      S.p.fitness = Math.min(S.p.fitness, 70);
      if (S.p.injury.weeks <= 0) { rep.recovered = S.p.injury; msg('medical', 'Sakatlık bitti', `${S.p.injury.name} tamamen iyileşti. Tekrar sahalara dönmeye hazırsın!`, { icon: '💪' }); S.p.injury = null; }
    }
    // moral, şöhret kayması
    S.p.morale = clamp(S.p.morale + (60 + (fxp.moraleBase || 0) - S.p.morale) * 0.06, 0, 100);
    const tier = S.club ? lg(club(S.club).league).tier : 6;
    const abroad = S.club && clubCountry(S.club) !== 'TR';
    const fameTarget = ([0, 40, 24, 15, 9, 4][tier] || 2) + (abroad ? 12 : 0) + Math.max(0, ovr() - 70) * 0.8 + (S.nat.caps > 0 ? 8 : 0);
    S.p.fame = clamp(S.p.fame + (fameTarget + (fxp.fameTarget || 0) - S.p.fame) * 0.03, 0, 100);
    if (!S.club) S.p.trust = 50;
    // para
    const wage = S.contract && S.club ? S.contract.wage : 0;
    S.p.money += wage - perkWeekly();
    if (S.p.money < 0) {
      // en pahalı, iptal edilebilir gider kalemi bırakılır
      const pk = ownedPerks().filter(x => !x.once && (x.weekly || 0) > 0).sort((a, b) => b.weekly - a.weekly)[0];
      if (pk) {
        const back = Math.round(pk.price * (pk.resale || 0));
        S.p.perks = S.p.perks.filter(id => id !== pk.id); S.p.money += back;
        msg('event', 'Harcamalar kısıldı', `Paran eksiye düştü; ${pk.name} ${back ? `${money(back)} karşılığında satıldı` : 'iptal edildi'}. Haftalık ${money(pk.weekly)} gider kalktı.`, { icon: '💸' });
      }
    }
    // rol değişimi (güven)
    if (S.contract && S.club) {
      const o = ovr(), r = cR(S.club);
      const want = roleFor(o, r, S.p.age);
      if (S.p.trust > 75 && want > S.contract.role && rnd() < 0.25) { S.contract.role++; msg('manager', 'Rolün büyüdü!', mgrT('newRole', vars({ n: ROLES[S.contract.role] })), { icon: '⬆️' }); S.p.morale = clamp(S.p.morale + 5, 0, 100); }
      else if (S.p.trust < 25 && S.contract.role > 0 && rnd() < 0.2) { S.contract.role--; msg('manager', 'Rolün küçüldü', mgrT('newRole', vars({ n: ROLES[S.contract.role] })), { icon: '⬇️' }); S.p.morale = clamp(S.p.morale - 5, 0, 100); }
    }
    // menajer mesajları
    if (rep.match && S.club && !rep.match.fx.nat) {
      const f = S.p.form;
      if (f.length >= 3 && formAvg() >= 7.6 && rnd() < 0.3) msg('manager', 'Teknik direktörden övgü', mgrT('praise', vars({})), { icon: '👏', fold: true });
      else if (f.length >= 3 && formAvg() < 5.9 && rnd() < 0.4) msg('manager', 'Teknik direktör uyardı', mgrT('warn', vars({})), { icon: '⚠️', fold: true });
    }
    if (rep.clubResult && rep.clubResult.role === 'out' && rnd() < 0.5) msg('manager', 'Kadroda yoksun', mgrT('drop', vars({})), { icon: '🪑', fold: true });
    // basın & olaylar
    const e = entry();
    // aynı türden cevapsız soru varken yenisi gelmez
    const open = (t) => S.inbox.some(m => m.type === t && needsReply(m));
    if (rep.match && !open('press') && rnd() < 0.24) pressQ(rep.match);
    else if (S.club && !open('event') && rnd() < 0.09) eventQ();
    // menajerlik ajansı söylentisi
    if (S.club && !windowOpen() && rnd() < 0.05 + Math.max(0, formAvg() - 7) * 0.08) {
      const cand = interestedClubs(1)[0];
      if (cand) { msg('agent', 'Transfer söylentisi', newsT('transferRumor', vars({ o: clubName(cand) })) + `\n\nAjansın: "${clubName(cand)} seni yakından takip ediyor. Transfer döneminde bir teklif gelebilir."`, { icon: '🕵️', fold: true }); S.p.rumor = cand; }
    }
    // sözleşme yenileme
    if (S.club && S.contract && S.contract.years <= 1 && !S.p.renewAsked && (e.k === 'win' || (S.week > 14 && rnd() < 0.15))) renewalOffer();
    // serbest oyuncu: her hafta teklif
    if (!S.club && S.phase === 'season' && !S.offers.some(o => o.kind === 'free') && rnd() < 0.6) genOffers(ri(1, 2), 'free');
    // transfer teklifleri pencere sonunda düşer (serbest değilse)
    if ((e.k === 'pre' || e.k === 'win') && S.club) {
      const n0 = S.offers.length;
      S.offers = S.offers.filter(o => o.kind === 'renew' || o.kind === 'free' && !S.club);
      if (n0 > S.offers.length) rep.news.push('Transfer dönemi kapandı; bekleyen teklifler düştü.');
    }
    // kart yuvaları
    unlockSlots();
    S.p.peak = Math.max(S.p.peak || 0, ovr());
    if (prevRole !== (S.contract && S.contract.role)) rep.roleChanged = true;
  }
  function unlockSlots() {
    let want = 1;
    if (S.p.proSince) want = 2;
    if (S.p.slots >= 3 || (S.p.proSince && (ovr() >= 75 || (S.club && lg(club(S.club).league).tier === 1)))) want = 3;
    if (want > S.p.slots) {
      S.p.slots = want;
      msg('club', `${want}. yetenek yuvası açıldı!`, `Artık maçlara ${want} yetenek kartıyla çıkabilirsin. Oyuncum sekmesinden destene kart ekle.`, { icon: '🃏' });
      if (S.p.tokens < 1) S.p.tokens++;
    }
  }
  function pressQ(m) {
    const P = D().PRESS || []; if (!P.length) return;
    const derby = m && m.home && m.away && m.home.city && m.home.city === m.away.city;
    let pool = P.filter(q => !q.tags || !q.tags.length || (derby && q.tags.includes('derby')) || (m && m.outcome > 0 && q.tags.includes('win')) || (m && m.outcome < 0 && q.tags.includes('loss')) || (S.p.injury && q.tags.includes('injury')));
    if (!pool.length) pool = P;
    const q = pick(pool);
    msg('press', 'Basın soruyor', q.q, { icon: '🎤', ttl: 2, choices: q.a.map(a => ({ t: a.t, fx: { morale: a.morale || 0, trust: a.trust || 0, fame: a.fame || 0 } })) });
  }
  function eventQ() {
    const E = D().EVENTS || []; if (!E.length) return;
    const ev = pick(E);
    // para bedeli haftalık maaşın katı: amatörde de yıldızda da aynı ağırlıkta
    const weekly = Math.max(25, S.contract ? S.contract.wage : 0);
    const cash = (w) => w ? Math.round(w * weekly / 10) * 10 : 0;
    msg('event', ev.title, ev.body, { icon: ev.icon || '📱', ttl: 3, choices: (ev.a || []).map(a => ({ t: a.t, fx: { morale: a.morale || 0, trust: a.trust || 0, fame: a.fame || 0, fitness: a.fitness || 0, money: cash(a.wage) } })) });
  }
  // cevap etkisi: şu anki değerden 0..100 sınırına göre gerçekte ne kadar değişeceği (para sınırsız)
  const FX_KEYS = ['morale', 'trust', 'fame', 'fitness', 'money'];
  const FX_LABEL = { morale: 'Moral', trust: 'Güven', fame: 'Popülerlik', fitness: 'Kondisyon', money: 'Para' };
  function choiceEffects(fx) {
    return FX_KEYS.filter(k => fx && fx[k]).map(k => {
      const from = S.p[k], to = k === 'money' ? from + fx[k] : clamp(from + fx[k], 0, 100);
      return { k, delta: fx[k], from, to, gain: to - from, short: k === 'money' && to < 0 };
    });
  }
  function effectText(list) {
    return list.filter(e => e.gain).map(e => `${FX_LABEL[e.k]} ${e.gain > 0 ? '+' : ''}${e.k === 'money' ? money(e.gain) : r1(e.gain)}`).join(' · ') || 'Etkisi yok';
  }
  function answer(id, idx) {
    const m = S.inbox.find(x => x.id === id); if (!m || !m.choices || m.done != null) return { ok: false, msg: 'Bu mesaj zaten cevaplandı.' };
    const c = m.choices[idx]; if (!c) return { ok: false, msg: 'Geçersiz seçim.' };
    const fx = choiceEffects(c.fx);
    if (fx.some(e => e.short)) return { ok: false, msg: 'Bunun için yeterli paran yok.' };
    for (const e of fx) S.p[e.k] = e.to;
    m.done = idx; m.read = true;
    m.applied = fx.map(({ k, from, to }) => ({ k, from, to }));
    m.reply = effectText(fx);
    save();
    return { ok: true, msg: m.reply };
  }

  // ---------------------------------------------------------------- transferler
  function mkOffer(id, o) {
    const c = club(id);
    const role = o.role != null ? o.role : roleFor(ovr(), c.rating, S.p.age);
    const amateur = lg(c.league).tier >= 5;
    const wage = o.wage != null ? o.wage : wageFor(c.rating, role, ovr());
    const years = o.years || (S.p.age < 24 ? ri(3, 5) : S.p.age < 30 ? ri(2, 4) : ri(1, 2));
    const v = valueOf();
    const clause = amateur ? 0 : Math.round(v * (2 + rnd()) / 1000) * 1000;
    return { id: ++S.mid, kind: o.kind || 'transfer', club: id, role, wage, years, fee: o.fee || 0, clause, interest: o.interest != null ? o.interest : 0.5 + rnd() * 0.4,
      negotiated: false, season: S.season, wk: S.week, note: o.note || '' };
  }
  function interestedClubs(n, free) {
    const o = ovr(), age = S.p.age, f = formAvg();
    const pull = clamp((f - 6.6) * 2.5 + S.p.fame / 35 + (age < 22 ? Math.max(0, S.p.pot - o) / 9 : 0) + (S.transferRequest ? 1 : 0), -3, 3.5);
    const cur = S.club ? cR(S.club) : 0, curTier = S.club ? lg(club(S.club).league).tier : 9;
    const ideal = o + 1 + pull;
    const cands = Object.keys(S.clubs).filter(id => {
      if (id === S.club) return false;
      const r = cR(id), L = lg(S.clubs[id].l);
      if (r > o + 5 + pull) return false;
      if (r < o - 14) return false;
      if (S.club && !free && r < cur - 3 && S.p.trust > 30 && !S.transferRequest) return false;
      if (S.club && L.tier > curTier + 1) return false;
      if (L.country !== 'TR' && !(o >= 72 || (o >= 69 && S.p.fame >= 45))) return false;
      if (L.tier >= 5 && S.p.proSince && age > 18) return false;
      return true;
    });
    const out = [];
    let pool = cands.slice();
    for (let i = 0; i < n && pool.length; i++) {
      const c = wpick(pool, id => Math.exp(-Math.abs(cR(id) - ideal) / 3.5) * (1 + (club(id).prestige || 1) * 0.1) * (id === S.p.rumor ? 3 : 1));
      if (!c) break; out.push(c); pool = pool.filter(x => x !== c);
    }
    return out;
  }
  function genOffers(n, kind, ids = interestedClubs(n, kind === 'free')) {
    const made = [];
    for (const id of ids) {
      if (id === S.club || S.offers.some(x => x.club === id)) continue;
      const underContract = S.club && S.contract && S.contract.years > 0 && kind !== 'free';
      const v = valueOf();
      let fee = underContract ? Math.round(v * (0.8 + rnd() * 0.5) / 1000) * 1000 : 0;
      const off = mkOffer(id, { kind, fee });
      if (underContract && S.contract.clause && fee >= S.contract.clause) { off.fee = S.contract.clause; off.note = 'Serbest kalma bedeli ödendi'; }
      else if (underContract) {
        // kulübüm satmaya razı mı?
        if (S.contract.role >= 3 && S.p.trust > 50 && !S.transferRequest && rnd() < 0.35) {
          msg('club', 'Teklif reddedildi', `${clubName(id)} senin için ${money(fee)} teklif etti ama ${clubName(S.club)} yönetimi teklifi reddetti. "Kilit oyuncumuz, satılık değil."`, { icon: '🚫' });
          S.p.morale = clamp(S.p.morale + (cR(id) > cR(S.club) ? -3 : 2), 0, 100);
          continue;
        }
        off.note = `${clubName(S.club)} ${money(fee)} bonservisi kabul etti`;
      }
      S.offers.push(off); made.push(off);
    }
    if (made.length) msg('offer', made.length > 1 ? `${made.length} yeni transfer teklifi!` : `${clubName(made[0].club)}'dan teklif!`,
      made.map(o => `• ${clubName(o.club)} (${leagueName(club(o.club).league)}) — ${ROLES[o.role]}, haftalık ${money(o.wage)}, ${o.years} yıl`).join('\n') + '\n\nTransfer & Sözleşme sekmesinden incele.', { icon: '✍️' });
    return made;
  }
  function windowOffers(k) {
    if (S.phase !== 'season') return;
    if (S.club && S.contract && S.contract.signed === S.season && S.contract.fresh) { S.contract.fresh = false; return; } // yeni imzalayana hemen teklif gelmesin
    if (!S.club) { genOffers(Math.max(2, ri(2, 4)), 'free'); ensureFreeOffer(); return; }
    let n = 0;
    const f = formAvg();
    const chance = 0.45 + (f - 6.6) * 0.25 + S.p.fame / 250 + (S.transferRequest ? 0.4 : 0) + (k === 'pre' ? 0.15 : -0.1);
    if (rnd() < chance) n = 1 + (f > 7.2 ? 1 : 0) + (rnd() < 0.35 ? 1 : 0) + (S.transferRequest ? 1 : 0);
    if (n) genOffers(n, 'transfer');
  }
  function ensureFreeOffer() {
    if (S.club || S.offers.length) return;
    const o = ovr();
    const ids = Object.keys(S.clubs).filter(id => lg(S.clubs[id].l).country === 'TR').sort((a, b) => Math.abs(cR(a) - (o - 3)) - Math.abs(cR(b) - (o - 3)));
    if (ids[0]) { const off = mkOffer(ids[0], { kind: 'free' }); S.offers.push(off); msg('offer', 'Kulüpsüz kalmadın', `${clubName(ids[0])} sana bir sözleşme teklif ediyor.`, { icon: '✍️' }); }
  }
  function renewalOffer() {
    S.p.renewAsked = true;
    if (S.p.trust < 35 || ovr() < cR(S.club) - 10) {
      msg('club', 'Sözleşme uzatılmayacak', `${clubName(S.club)}, sezon sonunda biten sözleşmeni uzatmayı düşünmüyor. Yaz transfer döneminde serbest oyuncu olacaksın.`, { icon: '📄' });
      return;
    }
    const role = Math.max(S.contract.role, roleFor(ovr(), cR(S.club), S.p.age));
    const off = mkOffer(S.club, { kind: 'renew', role, wage: Math.round(Math.max(S.contract.wage * 1.1, wageFor(cR(S.club), role, ovr())) / 5) * 5 });
    S.offers.push(off);
    msg('club', 'Sözleşme uzatma teklifi', `${clubName(S.club)} sözleşmeni ${off.years} yıl uzatmak istiyor: ${ROLES[role]}, haftalık ${money(off.wage)}.`, { icon: '📄' });
  }
  function offers() { return S ? S.offers.slice() : []; }
  function acceptOffer(id) {
    const o = S.offers.find(x => x.id === id); if (!o) return { ok: false, msg: 'Teklif bulunamadı.' };
    const prev = S.club;
    if (o.kind !== 'renew') {
      flushSeg();
      if (prev && prev !== o.club) S.prevClub = prev;
      S.club = o.club;
      S.seg = newSeg(o.club);
      S.p.trust = [38, 42, 50, 58, 66][o.role]; S.p.outStreak = 0;
      S.p.rumor = null;
      S.ss.clubs.push(o.club);
      if (!S.p.proSince && lg(club(o.club).league).tier <= 4) { S.p.proSince = S.season; msg('club', 'İlk profesyonel sözleşmen!', `Tebrikler ${S.p.name}! Artık profesyonel bir futbolcusun. 2. yetenek yuvası açıldı.`, { icon: '🎉' }); }
    }
    S.contract = { club: o.club, role: o.role, wage: o.wage, years: o.years, clause: o.clause, signed: S.season, fresh: o.kind !== 'renew' && windowOpen() };
    S.transferRequest = false;
    const txt = o.kind === 'renew' ? `${S.p.name}, ${clubName(o.club)} ile sözleşmesini ${o.years} yıl uzattı.` : newsT('contract', vars({ c: clubName(o.club), n: o.years }));
    msg('news', o.kind === 'renew' ? 'Sözleşme uzatıldı' : `Yeni kulübün: ${clubName(o.club)}`, txt + `\n\nRol: ${ROLES[o.role]} · Haftalık: ${money(o.wage)} · Süre: ${o.years} yıl` + (o.fee ? ` · Bonservis: ${money(o.fee)}` : ''), { icon: '✍️' });
    S.p.money += o.kind !== 'renew' ? Math.round(o.wage * 2) : 0; // imza parası
    S.p.morale = clamp(S.p.morale + 8, 0, 100);
    S.offers = S.offers.filter(x => x.id !== id && x.kind !== 'trial' && (o.kind === 'renew' ? true : x.kind !== 'renew'));
    if (o.kind !== 'renew') S.offers = S.offers.filter(x => x.kind === 'transfer' && windowOpen() ? false : x.kind === 'renew');
    if (S.phase === 'signing') { S.phase = 'season'; S.seg = newSeg(o.club); S.ss.clubs = [o.club]; startWeek(); }
    unlockSlots();
    S.cur = null;
    fire('signed', o, prev);
    save();
    return { ok: true, msg: o.kind === 'renew' ? 'Sözleşme uzatıldı!' : `${clubName(o.club)} ile imzaladın!` };
  }
  function rejectOffer(id) {
    const o = S.offers.find(x => x.id === id); if (!o) return { ok: false, msg: '' };
    if (S.phase === 'signing' && S.offers.length === 1) return { ok: false, msg: 'Elindeki tek teklif bu; reddedemezsin.' };
    S.offers = S.offers.filter(x => x.id !== id);
    if (o.kind === 'renew') msg('club', 'Uzatma teklifini reddettin', `${clubName(o.club)} yönetimi kararına saygı duyuyor. Sözleşmen bitince serbest kalacaksın.`, { icon: '📄' });
    if (!S.club) ensureFreeOffer();
    save();
    return { ok: true, msg: 'Teklif reddedildi.' };
  }
  // pazarlık: oyuncu ne istediğini seçer (dealTerms), sonucu arayüzdeki mini oyun belirler (closeDeal)
  const WAGE_ASK = [0, 0.1, 0.2, 0.35], WAGE_GREED = [0, 0.25, 0.5, 0.85];
  function offerInterest(o) {
    const v = o.interest ?? 0.6;
    return v >= 0.8 ? { lv: 3, label: 'Yüksek' } : v >= 0.65 ? { lv: 2, label: 'Orta' } : { lv: 1, label: 'Düşük' };
  }
  function dealAsk(o, what, level) {
    if (what === 'wage' && WAGE_ASK[level]) return { greed: WAGE_GREED[level], wage: Math.round(o.wage * (1 + WAGE_ASK[level]) / 5) * 5, role: o.role, years: o.years };
    const step = level - o.role;
    if (what === 'role' && step >= 1 && step <= 2 && level <= 4) return { greed: step === 1 ? 0.5 : 0.9, role: level, wage: Math.round(o.wage * (1 + 0.12 * step) / 5) * 5, years: o.years };
    const d = Math.abs(level - o.years);
    if (what === 'years' && d && level >= 1 && level <= 5) return { greed: Math.min(0.8, 0.2 + 0.15 * d), years: level, wage: o.wage, role: o.role };
    return null;
  }
  // zone: ibrenin durması gereken bölgenin genişliği (0..1), tries: deneme hakkı, speed: ibre hızı (bar/sn), walk: başarısızlıkta masadan kalkma olasılığı
  function dealTerms(id, what, level) {
    const o = S.offers.find(x => x.id === id);
    if (!o || (o.negotiated && !(o.deal && o.deal.what === what && o.deal.level === level))) return null;
    const a = dealAsk(o, what, level); if (!a) return null;
    const i = clamp(((o.interest ?? 0.6) - 0.5) / 0.4, 0, 1);
    return Object.assign(a, { what, level,
      zone: clamp(0.06 + 0.13 * i + 0.1 * (1 - a.greed) + (formAvg() - 6.8) * 0.03, 0.05, 0.3),
      tries: offerInterest(o).lv + (perkFx().dealTries || 0),
      speed: 0.75 + 0.6 * a.greed,
      walk: o.kind === 'trial' || o.kind === 'renew' || S.phase === 'signing' ? 0 : 0.1 + 0.35 * a.greed });
  }
  // masaya oturunca hak kullanılmış sayılır: oyun yarıda bırakılırsa teklif aynen kalır
  function openDeal(id, what, level) {
    const t = dealTerms(id, what, level); if (!t) return null;
    const o = S.offers.find(x => x.id === id);
    o.negotiated = true; o.deal = { what, level };
    save();
    return t;
  }
  function closeDeal(id, won) {
    const o = S.offers.find(x => x.id === id);
    const t = o && o.deal && dealTerms(id, o.deal.what, o.deal.level);
    if (!t) return { ok: false, msg: 'Bu teklif için pazarlık yapılamaz.' };
    delete o.deal;
    if (won) {
      o.wage = t.wage; o.role = t.role; o.years = t.years;
      save();
      return { ok: true, msg: 'Kulüp şartlarını kabul etti!', offer: o };
    }
    if (t.walk && (S.club || S.offers.length > 1) && rnd() < t.walk) {
      S.offers = S.offers.filter(x => x.id !== id); save();
      return { ok: false, msg: `${clubName(o.club)} pazarlıktan çekildi ve teklifini geri aldı.`, withdrawn: true };
    }
    save();
    return { ok: false, msg: 'Kulüp şartlarını değiştirmeyi reddetti. Teklif aynen masada.', offer: o };
  }
  function requestTransfer() {
    if (!S.club) return { ok: false, msg: 'Zaten kulüpsüzsün.' };
    if (S.transferRequest) return { ok: false, msg: 'Transfer talebin zaten masada.' };
    S.transferRequest = true;
    S.p.trust = clamp(S.p.trust - 12, 0, 100);
    msg('club', 'Transfer talebi', `${clubName(S.club)} yönetimine transfer talebini ilettin. Taraftar ve hoca bundan hoşnut değil, ama bir sonraki transfer döneminde teklif şansın artacak.`, { icon: '📤' });
    save();
    return { ok: true, msg: 'Transfer talebin iletildi.' };
  }

  // ---------------------------------------------------------------- sezon sonu
  function seasonEnd() {
    const cer = { season: S.season, year: seasonEndYear(), myClub: S.club, myLeague: S.club ? club(S.club).league : null, awards: [], myAwards: [], trophies: [], moves: [], champions: [], retireChoice: false, forced: false };
    // lig sonuçları & şampiyonlar
    const stand = {};
    for (const l of (D().LEAGUES || [])) {
      const ids = sortIds(S.L[l.id].tab, Object.keys(S.L[l.id].tab)); stand[l.id] = ids;
      cer.champions.push({ league: l.id, club: ids[0] });
      if (ids[0] === S.club) {
        const tname = (l.tier === 1 ? '' : '') + leagueName(l.id) + ' Şampiyonluğu';
        addTrophy(tname, 'league');
        msg('news', `${leagueName(l.id)} şampiyonu!`, newsT('title', vars({ n: S.L[l.id].tab[S.club].pts })), { icon: '🏆' });
        S.p.fame = clamp(S.p.fame + (l.tier === 1 ? 8 : 3), 0, 100); S.p.tokens++;
        S.p.money += Math.round((S.contract ? S.contract.wage : 0) * 4);
      }
    }
    if (S.club) {
      const lid = club(S.club).league; cer.myPos = stand[lid].indexOf(S.club) + 1;
      cer.table = table(lid);
    }
    cer.trophies = S.ss.trophies.slice();
    // ödüller
    const AW = Object.assign({ leagueTop: 'Gol Kralı', leagueBest: 'Sezonun Oyuncusu', young: 'Yılın Genç Oyuncusu', ballon: 'Altın Top' }, D().AWARDS || {});
    const myLid = S.club ? club(S.club).league : null;
    const avg = S.ss.apps ? S.ss.rsum / S.ss.apps : 0;
    const lgApps = S.ss.league.apps;
    for (const l of (D().LEAGUES || [])) {
      const fmt = l.fmt || 5;
      const rivalGoals = Math.round((fmt <= 3 ? 13 : fmt === 4 ? 11 : 10) + rnd() * 6);
      const rivalTeam = pick(stand[l.id].slice(0, 4));
      let top = { name: rivalName(l.country), club: rivalTeam, n: rivalGoals };
      if (l.id === myLid && S.ss.league.goals >= rivalGoals) top = { name: S.p.name, club: S.club, n: S.ss.league.goals, me: true };
      const rivalAvg = 7.4 + rnd() * 0.6;
      let best = { name: rivalName(l.country), club: stand[l.id][ri(0, 2)], n: r1(rivalAvg) };
      if (l.id === myLid && lgApps >= 9 && avg >= rivalAvg) best = { name: S.p.name, club: S.club, n: r1(avg), me: true };
      cer.awards.push({ league: l.id, key: 'leagueTop', name: AW.leagueTop, who: top }, { league: l.id, key: 'leagueBest', name: AW.leagueBest, who: best });
      if (top.me) myAward(AW.leagueTop + ' · ' + leagueName(l.id), `${top.n} gol`, cer);
      if (best.me) myAward(AW.leagueBest + ' · ' + leagueName(l.id), `Ort. not ${best.n}`, cer);
    }
    // genç oyuncu & altın top (genel)
    if (S.p.age <= 21 && S.ss.apps >= 10 && avg >= 7.0 + (myLid ? (lg(myLid).tier - 1) * 0.12 : 0) && rnd() < 0.75) myAward(AW.young, `Ort. not ${avg.toFixed(2)}`, cer);
    const tier1 = myLid && lg(myLid).tier === 1;
    const ballonScore = (ovr() - 80) * 2 + S.ss.goals * (S.p.pos === 'FW' ? 0.9 : 1.3) + S.ss.assists * 0.6 + cer.trophies.length * 6 + (avg - 7) * 12 + (S.ss.trophies.some(t => t === cupName('ucl')) ? 15 : S.ss.trophies.some(t => t === cupName('uel')) ? 7 : 0);
    if (tier1 && ovr() >= 84 && ballonScore > (clubCountry(S.club) !== 'TR' ? 55 : 68) + rnd() * 15) myAward(AW.ballon, 'Dünyanın en iyisi!', cer);
    else cer.awards.push({ key: 'ballon', name: AW.ballon, who: { name: rivalName(pick(['EN', 'ES', 'IT', 'DE', 'FR'])), club: pick(Object.keys(S.clubs).filter(id => cR(id) >= 84)) || null } });
    if (S.euro && S.euro.ucl && S.euro.ucl.winner) cer.euroWinner = S.euro.ucl.winner;
    if (S.euro && S.euro.uel && S.euro.uel.winner) cer.uelWinner = S.euro.uel.winner;
    // yerel kupa galipleri gelecek sezon Avrupa Ligi'ne gider
    S.cupWin = {}; for (const cid in S.cups) if (S.cups[cid].winner) S.cupWin[cid] = S.cups[cid].winner;
    // geçmiş satırı
    flushSeg();
    for (const h of S.hist) if (h.season === S.season) { h.trophies = S.ss.trophies.slice(); h.closed = true; }
    // yükselme / düşme
    const tr = (D().LEAGUES || []).filter(l => l.country === 'TR').sort((a, b) => a.tier - b.tier);
    for (let i = 0; i + 1 < tr.length; i++) {
      const upper = tr[i], lower = tr[i + 1];
      const n = Math.min(upper.down || 0, lower.up || 0);
      if (!n) continue;
      const down = stand[upper.id].slice(-n), up = stand[lower.id].slice(0, n);
      for (const id of down) { S.clubs[id].l = lower.id; cer.moves.push({ club: id, from: upper.id, to: lower.id, dir: -1 }); }
      for (const id of up) { S.clubs[id].l = upper.id; cer.moves.push({ club: id, from: lower.id, to: upper.id, dir: 1 }); }
      if (down.includes(S.club)) { msg('news', 'Küme düştük', newsT('relegation', vars({ l: leagueName(lower.id) })), { icon: '📉' }); S.p.morale = clamp(S.p.morale - 10, 0, 100); cer.myMove = -1; }
      if (up.includes(S.club)) { msg('news', 'Yükseldik!', newsT('promotion', vars({ l: leagueName(upper.id) })), { icon: '📈' }); S.p.morale = clamp(S.p.morale + 10, 0, 100); cer.myMove = 1;
        addTrophy(leagueName(upper.id) + '\'e Yükselme', 'promo'); }
    }
    S.lastStand = stand;
    // kulüp rating kayması
    for (const id in S.clubs) {
      const st = stand[S.clubs[id].l] || []; const pos = st.indexOf(id);
      let d = (rnd() - 0.5) * 3;
      if (pos === 0) d += 1; if (pos >= 0 && pos >= st.length - 2) d -= 0.8;
      const mv = cer.moves.find(m => m.club === id); if (mv) d += mv.dir * 2;
      // lig bandına doğru hafif çekim
      const ids = Object.keys(S.clubs).filter(x => S.clubs[x].l === S.clubs[id].l);
      const lavg = ids.reduce((a, x) => a + S.clubs[x].r, 0) / ids.length;
      d += (lavg - S.clubs[id].r) * 0.06;
      // Avrupa'da ilerlemek kulübü büyütür (ŞL'de AL'nin iki katı)
      for (const o of euroComps()) if (inEuro(o, id)) d += (o.id === 'uel' ? 0.5 : 1) * (0.2 + 0.2 * o.ko.filter(k => k.res.some(r => r[4] === id)).length + (o.winner === id ? 0.5 : 0));
      S.clubs[id].r = clamp(Math.round((S.clubs[id].r + d) * 10) / 10, 38, 93);
    }
    for (const id in S.clubs) S.clubs[id].r = Math.round(S.clubs[id].r);
    // yaşlanma & doğal gelişim
    const before = ovr();
    S.p.age += 1;
    naturalDev();
    cer.ovrFrom = before; cer.ovrTo = ovr(); cer.age = Math.floor(S.p.age);
    // potansiyel güncelle
    if (cer.myAwards.length) S.p.pot = clamp(S.p.pot + 1, 0, 95);
    if (S.p.age >= 30) S.p.pot = Math.max(ovr(), S.p.pot - 1);
    msg('news', 'İyi ki doğdun!', newsT('birthday', vars({ n: Math.floor(S.p.age) })), { icon: '🎂', fold: true });
    // sözleşme
    if (S.contract && S.club) {
      S.contract.years--;
      if (S.contract.years <= 0) {
        cer.contractEnded = clubName(S.club);
        S.prevClub = S.club;
        msg('club', 'Sözleşmen sona erdi', `${clubName(S.club)} ile sözleşmen bitti. Artık serbest oyuncusun; yaz transfer döneminde kulüpler seninle ücretsiz anlaşabilir.`, { icon: '📄' });
        S.club = null; S.contract = null;
      }
    }
    S.offers = S.offers.filter(o => o.kind !== 'renew');
    // emeklilik
    const o = ovr();
    if (S.p.age >= 39 || (S.p.age >= 34 && o < 60) || (S.p.age >= 37 && rnd() < 0.5)) { cer.forced = true; }
    else if (S.p.age >= 33) cer.retireChoice = true;
    cer.stats = { apps: S.ss.apps, goals: S.ss.goals, assists: S.ss.assists, motm: S.ss.motm, avg: S.ss.apps ? r1(S.ss.rsum / S.ss.apps) : 0 };
    S.ceremony = cer;
    if (cer.forced) retire(true);
    fire('seasonEnd', cer);
    return cer;
  }
  function myAward(name, detail, cer) {
    S.awards.push({ name, detail, season: S.season, year: seasonEndYear() });
    cer.myAwards.push({ name, detail });
    S.p.fame = clamp(S.p.fame + 5, 0, 100); S.p.tokens++;
    msg('award', name + '!', newsT('award', vars({ n: name })) + `\n\n${detail}`, { icon: '🏅' });
  }
  function naturalDev() {
    const a = S.p.age;
    for (const k of ATTRS) {
      let d = 0;
      if (a <= 20) d = ri(1, 3); else if (a <= 23) d = ri(0, 2); else if (a <= 30 && (k === 'pas' || k === 'dri' || k === 'sho')) d = ri(0, 2); else if (a <= 27) d = ri(0, 1);
      else if (a <= 30) d = (k === 'pac' || k === 'sta') ? -ri(0, 1) : 0;
      else if (a <= 32) d = (k === 'pac' || k === 'sta') ? -ri(1, 2) : k === 'phy' ? -ri(0, 1) : -ri(0, 1) * (rnd() < 0.5 ? 1 : 0);
      else d = (k === 'pac') ? -ri(2, 4) : k === 'sta' ? -ri(2, 3) : k === 'phy' ? -ri(1, 2) : -ri(0, 2);
      if (d > 0) raise(k, d); else S.p.attr[k] = clamp(S.p.attr[k] + d, 20, 99);
    }
  }
  function continueAfterCeremony() { if (S) { S.ceremony = null; save(); } }
  function canRetire() { return !!S && S.phase !== 'retired' && S.p.age >= 32; }
  function retire(forced) {
    if (!S || S.phase === 'retired') return careerSummary();
    flushSeg();
    S.phase = 'retired';
    S.retiredAt = { season: S.season, age: Math.floor(S.p.age), forced: !!forced, club: S.club || S.prevClub };
    msg('news', 'Bir devrin sonu', newsT('retirement', vars({ n: S.cs.goals + S.nat.goals })), { icon: '👋' });
    fire('retire', careerSummary());
    save();
    return careerSummary();
  }
  function newSeason() {
    if (S.phase === 'retired') return;
    S.season++;
    if (S.tour) { S.nat.tours.push({ id: S.tour.id, name: cupName(S.tour.id), year: seasonEndYear() - 1, winner: S.tour.winner, played: S.ss.nat.apps > 0 }); }
    buildSeason();
    fire('newSeason');
    msg('club', `${START_YEAR + S.season - 1}-${String(START_YEAR + S.season).slice(2)} sezonu başlıyor`, S.club ? `${clubName(S.club)} ile ${leagueName(club(S.club).league)}'de yeni sezon. Hazırlık kampı başladı.` : 'Yeni sezon başlıyor ve henüz bir kulübün yok. Gelen teklifleri değerlendir!', { icon: '📅' });
  }

  // ---------------------------------------------------------------- ilerle
  function advanceToMatch(max) {
    const reps = [];
    max = max || 40;
    for (let i = 0; i < max && S && S.phase === 'season'; i++) {
      const u = upcoming();
      if (!u || u.fx || u.kind === 'end' || (TP.CareerJourney && TP.CareerJourney.deadline())) break;
      const before = S.mid;
      const r = finishWeek(null);
      if (!r) break;
      reps.push(r);
      if (r.ceremony || r.retired || r.newSeason || r.recovered || (r.training && r.training.injury)) break;
      if (S.offers.some(o => o.id > before) || S.inbox.some(m => m.id > before && m.choices && m.done == null)) break;
    }
    return reps;
  }

  // takvimde seçilen haftaya kadar ilerle (aradaki maçlar simüle edilir); sakatlık, yeni teklif ya da törende durur.
  // yanıt bekleyen mesajlarda durmaz: gelen kutusunda kalırlar
  function advanceTo(target) {
    const reps = [];
    if (!S || S.phase !== 'season') return reps;
    target = Math.min(target, S.cal.length - 1);
    while (S && S.phase === 'season' && S.week < target) {
      if (TP.CareerJourney && TP.CareerJourney.deadline()) break;
      const before = S.mid;
      const r = finishWeek(null);
      if (!r) break;
      reps.push(r);
      if (r.ceremony || r.retired || r.newSeason || r.recovered || (r.training && r.training.injury) || (r.match && r.match.injury)) break;
      if (S.offers.some(o => o.id > before)) break;
    }
    return reps;
  }

  // ---------------------------------------------------------------- oyuncu işlemleri
  function upgradeAttr(k) {
    if (!(k in S.p.attr)) return { ok: false, msg: '' };
    const c = attrCost(k);
    if (S.p.dp < c) return { ok: false, msg: `Gelişim puanın yetmiyor (${c} gerekli).` };
    if (!canRaise(k)) return { ok: false, msg: 'Potansiyel tavanına ulaştın. Ödüller ve iyi performans potansiyelini artırabilir.' };
    S.p.dp -= c; S.p.attr[k]++; S.p.peak = Math.max(S.p.peak, ovr()); save();
    return { ok: true, msg: `${ATTR_NAMES[k]} ${S.p.attr[k]}` };
  }
  function unlockCard(key) {
    if (!TP.ABILITIES || !TP.ABILITIES[key]) return { ok: false, msg: 'Kart yok.' };
    if (S.p.cards.includes(key)) return { ok: false, msg: 'Bu kart zaten açık.' };
    if (S.p.tokens < 1) return { ok: false, msg: 'Kart hakkın yok. Seviye atla, kupa ve ödül kazan.' };
    S.p.tokens--; S.p.cards.push(key);
    if (S.p.deck.length < S.p.slots) S.p.deck.push(key);
    save(); return { ok: true, msg: `${TP.ABILITIES[key].name} açıldı!` };
  }
  function toggleCard(key) {
    if (!S.p.cards.includes(key)) return { ok: false, msg: 'Önce kartı açmalısın.' };
    const i = S.p.deck.indexOf(key);
    if (i >= 0) { if (S.p.deck.length <= 1) return { ok: false, msg: 'Destende en az 1 kart olmalı.' }; S.p.deck.splice(i, 1); save(); return { ok: true, msg: 'Kart desteden çıkarıldı.' }; }
    if (S.p.deck.length >= S.p.slots) return { ok: false, msg: `Sadece ${S.p.slots} yuvan var.` };
    S.p.deck.push(key); save(); return { ok: true, msg: 'Kart desteye eklendi.' };
  }
  function setTraining(id) { if ((D().TRAINING || []).some(t => t.id === id)) { S.p.training = id; save(); return true; } return false; }
  function trainingDrillSpec(kind) {
    const tr = trainingDef(S.p.training);
    kind = kind || tr.drill;
    const variant = (tr.drillVariants || []).includes(kind);
    const practice = S.p.drillDone === S.week + S.season * 100;
    if (!kind || S.p.injury || (!variant && (kind !== tr.drill || practice))) return null;
    const kit = S.club || '_trA';
    const spec = { title: `Antrenman · ${tr.name}`, home: teamSpec(kit), away: teamSpec('_trB'), fmt: kind === 'pass' ? 2 : 1, time: 45, allowDraw: true, meSide: 0,
      player: playerSpec(kit), drill: { kind, time: 45, practice }, mateNames: squadNames(kit, 1), oppNames: ['Kaleci'] };
    // sürat / kuvvet / dayanıklılık gibi özel antrenman oyunları js/drills.js'te (TP.Drills)
    const DR = TP.Drills && TP.Drills[kind];
    return DR ? DR(spec, { addHook, rating: S.club ? cR(S.club) : 50 }) : spec;
  }
  function submitTrainingDrill(res) {
    const raw = res && res.ext && res.ext.drillScore != null ? res.ext.drillScore : res && res.drillScore;
    const sc = res && !res.abandoned ? Math.round((+raw || 0) * 10) / 10 : 0;
    S.p.drillDone = S.week + S.season * 100;
    S.p.trainBonus = 1 + clamp(sc / 8, 0, 1);
    S.p.trust = clamp(S.p.trust + Math.min(3, sc * 0.4), 0, 100);
    save();
    return { bonus: S.p.trainBonus, text: `${sc} puan · bu haftaki antrenman verimi ×${S.p.trainBonus.toFixed(2)}` };
  }
  // mini oyunu oynamadan antrenman: puan iki zarla gelir (1–7, çoğunlukla 3–5 → verim ×1,1–×1,9, ortalama ×1,5).
  // 8 puanlık tam verim (×2) yalnız oynayarak alınır.
  function simulateTrainingDrill() {
    if (!S || !trainingDef(S.p.training).drill || S.p.injury || S.p.drillDone === S.week + S.season * 100) return null;
    const score = Math.round((1 + rnd() * 3 + rnd() * 3) * 10) / 10;
    submitTrainingDrill({ drillScore: score });
    return { score, bonus: S.p.trainBonus };
  }
  // basamaklı kategoride değiştirilen eşyanın satış bedeli (net fiyatı bu kadar düşer)
  function perkTradeIn(pk) {
    const c = perkCat(pk.cat); if (!c || !c.tiered) return null;
    const cur = ownedPerks().find(x => x.cat === pk.cat);
    return cur ? { pk: cur, value: Math.round(cur.price * (cur.resale || 0)) } : null;
  }
  function perkNetPrice(pk) { const t = perkTradeIn(pk); return pk.price - (t ? t.value : 0); }
  function buyPerk(id) {
    const pk = perkDef(id); if (!pk) return { ok: false, msg: '' };
    if (S.p.perks.includes(id)) return { ok: false, msg: 'Zaten sahipsin.' };
    const t = perkTradeIn(pk);
    if (t && t.pk.tier >= pk.tier) return { ok: false, msg: `Zaten daha iyisine sahipsin: ${t.pk.name}.` };
    const net = perkNetPrice(pk);
    if (S.p.money < net) return { ok: false, msg: 'Yeterli paran yok.' };
    S.p.money -= net;
    if (t) S.p.perks = S.p.perks.filter(x => { const d = perkDef(x); return !d || d.cat !== pk.cat; });
    S.p.perks.push(id);
    S.p.morale = clamp(S.p.morale + (pk.once ? 8 : 3), 0, 100); save();
    return { ok: true, msg: !t ? `${pk.name} artık senin!` : t.value ? `${pk.name} artık senin! ${t.pk.name} ${money(t.value)} karşılığında satıldı.` : `${pk.name} artık senin! ${t.pk.name} bırakıldı.` };
  }
  function sellPerk(id) {
    const i = S.p.perks.indexOf(id); if (i < 0) return { ok: false, msg: '' };
    const pk = perkDef(id); if (pk && pk.once) return { ok: false, msg: 'Bu kalıcı; geri alınamaz.' };
    const back = pk ? Math.round(pk.price * (pk.resale || 0)) : 0;
    S.p.perks.splice(i, 1); S.p.money += back; save();
    return { ok: true, msg: back ? `${pk.name} satıldı · +${money(back)}` : `${pk ? pk.name : 'Harcama'} iptal edildi.` };
  }
  function setOption(k, v) {
    if (k === 'matchTime') S.opt.matchTime = clamp(+v || MATCH_TIME, 60, 600);
    else if (k === 'drillTodo') S.opt.drillTodo = !!v;
    save();
  }

  // ---------------------------------------------------------------- görünümler
  function player() {
    if (!S) return null;
    const o = ovr(), p = S.p;
    const potLo = Math.max(o, p.pot - 3), potHi = Math.max(o, p.pot + 2);
    const need = {}; for (const k of ATTRS) need[k] = attrNeed(p.attr[k]);
    return { name: p.name, pos: p.pos, posName: POS[p.pos].name, char: p.char, age: Math.floor(p.age), ovr: o, pot: [potLo, potHi], attr: Object.assign({}, p.attr), prog: Object.assign({}, p.prog), need,
      level: p.level, xp: p.xp, xpNeed: xpNeed(p.level), dp: p.dp, fitness: Math.round(p.fitness), morale: Math.round(p.morale), fame: Math.round(p.fame),
      followers: Math.round(150 * Math.pow(1.115, p.fame)), money: p.money, trust: Math.round(p.trust), injury: p.injury, deck: p.deck.slice(), cards: p.cards.slice(), slots: p.slots,
      tokens: p.tokens, form: p.form.slice(), formAvg: p.form.length ? r1(formAvg()) : null, value: valueOf(), wage: S.contract ? S.contract.wage : 0, contract: S.contract ? Object.assign({}, S.contract) : null,
      clubId: S.club, perkFx: perkFx(), perkWeekly: perkWeekly(), perkCost: perkCost(), perkIncome: perkIncome(), training: p.training, peak: p.peak, nat: Object.assign({}, S.nat), transferRequest: S.transferRequest };
  }
  function leagues() { return (D().LEAGUES || []).map(l => ({ id: l.id, name: leagueName(l.id), country: l.country, tier: l.tier, fmt: l.fmt })); }
  function myLeague() { return S && S.club ? club(S.club).league : null; }
  function table(lid) {
    const L = S.L[lid]; if (!L) return [];
    const l = lg(lid);
    const ids = sortIds(L.tab, Object.keys(L.tab));
    const n = ids.length;
    return ids.map((id, i) => {
      const r = L.tab[id]; const c = club(id);
      let zone = '';
      if (l.tier === 1) { const q = euroSlots(lid); zone = i < q.ucl ? 'euro' : i < q.ucl + q.uel - 1 ? 'uel' : ''; }
      if (l.up && i < l.up && l.tier > 1) zone = 'up';
      if (l.down && i >= n - l.down) zone = 'down';
      if (i === 0) zone = zone === 'up' ? 'champ up' : 'champ' + (zone ? ' ' + zone : '');
      return { pos: i + 1, id, name: c.name, short: c.short, c1: c.c1, c2: c.c2, pattern: c.pattern, rating: c.rating, p: r.p, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, gd: r.gf - r.ga, pts: r.pts, form: r.form.slice(), me: id === S.club, zone };
    });
  }
  function calendar() {
    const out = [];
    for (let i = 0; i < S.cal.length; i++) {
      const e = entry(i);
      const it = { i, kind: e.k, label: weekLabel(i), date: weekDate(i), past: i < S.week, now: i === S.week };
      const pl = S.played.find(x => x.i === i);
      if (pl) { it.played = pl; it.compName = pl.compName; it.h = pl.h; it.a = pl.a; }
      else if (i >= S.week) {
        const fx = myFixture(i);
        if (fx) { it.fx = fx; it.compName = fx.compName + ' · ' + fx.round; it.h = fx.h; it.a = fx.a; }
        else it.compName = { pre: 'Hazırlık · Yaz transfer dönemi', win: 'Devre arası · Kış transfer dönemi', end: 'Sezon sonu töreni', C: 'Kupa haftası', E: 'Avrupa haftası', I: 'Milli ara', L: 'Lig haftası', T: 'Turnuva' }[e.k];
      } else it.compName = { pre: 'Hazırlık', win: 'Devre arası', end: 'Sezon sonu', C: 'Kupa haftası', E: 'Avrupa haftası', I: 'Milli ara', L: 'Lig haftası', T: 'Turnuva' }[e.k];
      out.push(it);
    }
    return out;
  }
  function played() { return S ? S.played.slice() : []; }
  function groupInfo(o, isNat) {
    if (!o) return null;
    const groups = o.groups.map((g, i) => ({ name: 'Grup ' + 'ABCDEFGH'[i], rows: sortIds(o.tab, g).map(id => { const r = o.tab[id]; const c = isNat ? nation(id) : club(id); return { id, name: c.name, short: c.short, c1: c.c1, c2: c.c2, p: r.p, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, pts: r.pts, me: id === (isNat ? MY_NATION : S.club) }; }) }));
    return { id: o.id, name: isNat ? cupName(o.id) : cupName(o.id), groups, ko: o.ko.map(k => ({ name: k.name, res: k.res })), winner: o.winner, mine: o.teams.includes(isNat ? MY_NATION : S.club) };
  }
  function euroInfo(cid) {
    const o = S && S.euro && S.euro[CUP_ALIAS[cid] || cid || 'ucl']; if (!o) return null;
    const inf = groupInfo(o, false); inf.mine = inEuro(o, S.club); inf.drop = (o.drop || []).slice(); inf.stadium = o.stadium || ''; return inf;
  }
  function euros() { return euroComps().map(o => o.id); }
  function tourInfo() { return S ? groupInfo(S.tour, true) : null; }
  function cupInfo(cid) { const c = S.cups[cid]; if (!c) return null; return { id: cid, name: cupName(cid), rounds: c.rounds, alive: c.alive.slice(), winner: c.winner, mine: c.all.includes(S.club) }; }
  function cups() { return Object.keys(S.cups); }
  function nationInfo() { return { caps: S.nat.caps, goals: S.nat.goals, called: S.nat.called, tours: S.nat.tours.slice(), nation: nation(MY_NATION) }; }
  function inbox() { return S ? S.inbox : []; }
  function needsReply(m) { return m.choices && m.done == null; }
  function inboxPriority(m) {
    if (needsReply(m)) return 0;
    return m.type === 'offer' && !m.read ? 1 : 2;
  }
  function inboxMessages(archived = false) {
    const list = inbox().filter(m => !!m.archived === archived);
    return archived ? list : list.sort((a, b) => inboxPriority(a) - inboxPriority(b));
  }
  function unread() { return inbox().filter(m => !m.archived && (!m.read || needsReply(m))).length; }
  function markRead(id) { const m = S.inbox.find(x => x.id === id); if (m) { m.read = true; save(); } }
  function markAllRead() { for (const m of S.inbox) if (!needsReply(m)) m.read = true; save(); }
  function archiveReadMessages() {
    for (const m of inbox()) if (m.read && !needsReply(m)) m.archived = true;
    save();
  }

  // ---------------------------------------------------------------- devam sırası
  // "Devam" düğmesi takvimi ilerletmeden önce sıradaki işe götürür (FIFA'daki bekleyen eylemler gibi).
  // lv 'must': yapılmadan maça geçilmez · 'should': bir kez götürür, skipTodo ile geçilir. key işin o anki hâlini taşır:
  // yeni GP ya da yeni teklif gelince anahtar değişir ve iş yeniden sorulur.
  // go: arayüz eylemi (data-a + data-*), tab: işin yapıldığı sekme. Eklentiler use({ todos(st) {…} }) ile iş ekler.
  const REPLY_TXT = { press: 'Basın sorusunu yanıtla', event: 'Kişisel kararını ver', agent: 'Menajer mesajını yanıtla', manager: 'Hocaya cevap ver', club: 'Kulübe cevap ver', national: 'Milli takıma cevap ver' };
  const canAnswer = (m) => m.choices.some(c => !choiceEffects(c.fx).some(e => e.short));
  function todos(withSkipped) {
    if (!S || S.phase !== 'season') return [];
    const list = [];
    const asks = S.inbox.filter(m => !m.archived && needsReply(m)).sort((a, b) => (a.ttl || 99) - (b.ttl || 99) || a.id - b.id);
    const must = asks.filter(canAnswer), m = must[0] || asks[0];
    if (m) list.push({ key: 'msg:' + m.id, lv: must.length ? 'must' : 'should', n: asks.length, tab: 'inbox', go: { a: 'openMsg', id: m.id },
      label: asks.length > 1 ? asks.length + ' mesajı yanıtla' : REPLY_TXT[m.type] || 'Mesajı yanıtla', expiring: m.ttl === 1, warn: 'Yanıt bekleyen mesaj var' });
    const offs = S.offers.filter(o => o.kind !== 'trial');
    if (offs.length) list.push({ key: 'offer:' + offs.map(o => o.id).join(','), lv: 'should', n: offs.length, tab: 'transfer', go: { a: 'todoOffer', id: offs[0].id },
      label: offs.length > 1 ? offs.length + ' teklifi incele' : offs[0].kind === 'renew' ? 'Uzatma teklifini incele' : 'Teklifi incele', warn: 'Bekleyen teklif var',
      hint: 'Teklifler Transfer sekmesinde bekliyor. Kabul etmezsen bir süre sonra düşebilir.' });
    const stamp = S.week + S.season * 100;
    if (S.opt.drillTodo !== false && trainingDef(S.p.training).drill && !S.p.injury && S.p.drillDone !== stamp)
      list.push({ key: 'drill:' + stamp, lv: 'should', tab: 'train', go: { a: 'todoDrill' }, alt: { a: 'drillSim', label: 'Simüle et' }, label: 'Haftalık antrenman',
        warn: 'Bu haftanın antrenman oyunu oynanmadı', hint: 'Mini oyunda puan topla, gelişimin ×2’ye kadar artar. Simüle edersen puan rastgele gelir.' });
    if (S.p.dp && ATTRS.some(k => S.p.dp >= attrCost(k) && canRaise(k)))
      list.push({ key: 'gp:' + S.p.dp, lv: 'should', n: S.p.dp, tab: 'player', go: { a: 'openStatUpgrades' }, label: S.p.dp + ' GP harca', warn: S.p.dp + ' GP harcanmadı',
        hint: 'Statlar tablosunda bir statın yanındaki + GP düğmesine basarak harca.' });
    for (const p of EXT) if (typeof p.todos === 'function') {
      try { list.push(...(p.todos(extSt(p.id)) || [])); } catch (e) { console.error('[kariyer eklentisi ' + p.id + ']', e); }
    }
    const skip = S.todoSkip || [];
    for (const t of list) t.skipped = t.lv !== 'must' && skip.includes(t.key);
    const out = withSkipped ? list : list.filter(t => !t.skipped);
    return out.sort((a, b) => (a.lv === 'must' ? 0 : 1) - (b.lv === 'must' ? 0 : 1));
  }
  function skipTodo(key) {
    const t = todos().find(x => x.key === key);
    if (!t || t.lv === 'must') return false;
    S.todoSkip = (S.todoSkip || []).concat(key).slice(-30);
    save();
    return true;
  }
  // takvimde atlarken bu kadar hafta geçerse süresi dolacak sorular
  function expiringWithin(weeks) { return S ? S.inbox.filter(m => needsReply(m) && !m.archived && m.ttl && m.ttl <= weeks).length : 0; }
  function careerSummary() {
    if (!S) return null;
    const cs = S.cs;
    const clubs = []; for (const h of S.hist) if (!clubs.includes(h.club)) clubs.push(h.club);
    return { name: S.p.name, pos: S.p.pos, char: S.p.char, age: Math.floor(S.p.age), seasons: S.season, peak: S.p.peak, ovr: ovr(),
      apps: cs.apps, goals: cs.goals, assists: cs.assists, motm: cs.motm, avg: cs.apps ? r1(cs.rsum / cs.apps) : 0,
      caps: S.nat.caps, natGoals: S.nat.goals, trophies: S.trophies.slice(), awards: S.awards.slice(), hist: S.hist.map(h => Object.assign({}, h, { avg: h.apps ? r1(h.rsum / h.apps) : 0, clubName: clubName(h.club), leagueName: leagueName(h.league) })),
      clubs: clubs.map(id => ({ id, name: clubName(id) })), fame: Math.round(S.p.fame), money: S.p.money, retired: S.phase === 'retired', retiredAt: S.retiredAt || null,
      legend: legendTier() };
  }
  function summaryExt() { const s = careerSummary(); if (s) fire('summary', s); return s; }
  // statü basamağı için puan `min`'i aşmalı; coachRep teknik direktörlüğe başlarken itibarın tabanı (cx_manager)
  const LEGEND_TIERS = [
    { name: 'Amatör Ruh', min: -Infinity, coachRep: 6 },
    { name: 'Emektar', min: 70, coachRep: 14 },
    { name: 'Saygın Profesyonel', min: 85, coachRep: 24 },
    { name: 'Yıldız', min: 100, coachRep: 36 },
    { name: 'Dünya Yıldızı', min: 120, coachRep: 48 },
    { name: 'Efsane', min: 150, coachRep: 60 },
  ];
  function legendInfo() {
    const parts = [
      { id: 'peak', name: 'Zirve güç', n: S.p.peak, per: 1 },
      { id: 'trophies', name: 'Kupa', n: S.trophies.length, per: 3 },
      { id: 'awards', name: 'Bireysel ödül', n: S.awards.length, per: 5 },
      { id: 'goals', name: 'Kulüp golü', n: S.cs.goals, per: 0.05 },
      { id: 'caps', name: 'Milli maç', n: S.nat.caps, per: 0.2 },
    ].concat(perkFx().legacy ? [{ id: 'legacy', name: 'Miras', n: perkFx().legacy, per: 1 }] : []).map(x => Object.assign(x, { pts: x.n * x.per }));
    const score = parts.reduce((sum, x) => sum + x.pts, 0);
    let lv = 0; while (lv + 1 < LEGEND_TIERS.length && score > LEGEND_TIERS[lv + 1].min) lv++;
    return { score, lv, tier: LEGEND_TIERS[lv].name, parts, next: LEGEND_TIERS[lv + 1] || null };
  }
  function legendTier() { return legendInfo().tier; }

  TP.Career = {
    ATTRS, ATTR_NAMES, ATTR_SHORT, POS, ROLES, ROLE_TXT, START_YEAR,
    modsFromAttr, modsFromRating, clubName, clubShort, leagueName, cupName, nationName, club, nation, money, ovrOf,
    slots, load, save, remove, active: () => !!S, state: () => S, close: () => { S = null; },
    newCareer, trialList, trialSpec, submitTrial, finishTrials,
    upcoming, matchSpec, matchDuration, finishWeek, simulateMyMatch, advanceToMatch, advanceTo, continueAfterCeremony, retire, canRetire, careerSummary, LEGEND_TIERS, legendInfo: () => S ? legendInfo() : null,
    player, attrCost: (k) => attrCost(k), canRaise, canUpgrade: (k) => !!S && S.p.dp >= attrCost(k) && canRaise(k), upgradeAttr, unlockCard, toggleCard,
    trainingAgeFactor, setTraining, trainingDrillSpec, submitTrainingDrill, simulateTrainingDrill, buyPerk, sellPerk, perkNetPrice, perkTradeIn, setOption, training: () => trainingDef(S.p.training),
    offers, acceptOffer, rejectOffer, offerInterest, dealTerms, openDeal, closeDeal, requestTransfer, value: () => valueOf(), windowOpen: () => !!S && windowOpen(),
    inbox, inboxMessages, unread, markRead, markAllRead, archiveReadMessages, answer, todos, skipTodo, expiringWithin, choiceEffects: (fx) => S ? choiceEffects(fx) : [], effectText,
    table, leagues, myLeague, calendar, played, euroInfo, euros, euroSlots, tourInfo, cupInfo, cups, nationInfo, weekLabel: (i) => weekLabel(i), weekDate: (i) => weekDate(i),
    matchRating, // test/yardımcı
    // eklenti API'si
    use, ext: extSt, fire, addHook, careerSummaryExt: summaryExt,
    _int: { S: () => S, D, msg, newsT, vars, gainXP, addTrophy, genOffers, closeTransferDay, save, ovr, matchOvr, club, nation, clubName, leagueName, cupName, leagueClubs, simScore, fxRatings, myFixture, upcoming,
      rnd: () => rnd(), ri, clamp, pick: (a) => a[Math.floor(rnd() * a.length)], START_YEAR, seasonEndYear, money, MY_NATION, wageFor, perkFx },
  };
})();
