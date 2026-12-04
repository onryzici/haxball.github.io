const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

// tohumlu rastgele: kura ve simülasyon her koşuda aynı
function game(seed = 7) {
  let a = seed >>> 0;
  const random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const saves = new Map();
  const ctx = vm.createContext({ console, random, localStorage: { getItem: k => saves.get(k), setItem: (k, v) => saves.set(k, v) } });
  ctx.window = ctx;
  vm.runInContext('Math.random = random', ctx);
  for (const name of ['config', 'career_data', 'career', 'cx_moments', 'cx_traits', 'cx_journey']) {
    const path = join(__dirname, '..', 'js', name + '.js');
    vm.runInContext(readFileSync(path, 'utf8'), ctx, { filename: path });
  }
  return { TP: ctx.TP, saves };
}
function signed(C) {
  const state = C.newCareer({ name: 'Test' });
  for (const i of [0, 1]) C.submitTrial(i, null);
  C.finishTrials();
  assert.equal(C.acceptOffer(C.offers()[0].id).ok, true);
  return state;
}
const country = (S, D, id) => D.LEAGUES.find(l => l.id === S.clubs[id].l).country;
function playSeason(C) {
  const S = C.state(), season = S.season;
  for (let guard = 0; guard < 80 && S.season === season && S.week < S.cal.length; guard++) C.finishWeek(null);
}

test('her sezon iki kıta kupası kurulur: ŞL 16 takım 4 grup, AL 8 takım 2 grup, çakışma yok', () => {
  const { TP } = game();
  const C = TP.Career, D = TP.CareerData;
  signed(C);
  const S = C.state();
  const { ucl, uel } = S.euro;
  assert.equal(ucl.teams.length, 16); assert.equal(ucl.groups.length, 4);
  assert.equal(uel.teams.length, 8); assert.equal(uel.groups.length, 2);
  assert.equal(ucl.teams.filter(id => uel.teams.includes(id)).length, 0);
  const tr = ucl.teams.filter(id => country(S, D, id) === 'TR').length;
  assert.equal(tr, C.euroSlots('tr1').ucl);
  assert.equal(C.cupName('ucl'), 'Şampiyonlar Ligi');
  assert.equal(C.cupName('elite'), 'Şampiyonlar Ligi');
  assert.equal(C.cupName('uel'), 'Avrupa Ligi');
  assert.ok(ucl.stadium && uel.stadium);
});

test('kupa galibi Avrupa Ligi\'ne gider; zaten ŞL\'deyse yeri lig sırasına geçer', () => {
  const { TP } = game(3);
  const C = TP.Career;
  signed(C);
  const S = C.state();
  const newSeasonWith = (cupWin) => { S.week = S.cal.length; S.cupWin = cupWin; C.finishWeek(null); };
  const lower = Object.keys(S.clubs).find(id => S.clubs[id].l === 'tr2');
  newSeasonWith({ trcup: lower });
  assert.ok(S.euro.uel.teams.includes(lower), '1. Lig kupa galibi Avrupa Ligi\'nde');
  const st = Object.keys(S.clubs).filter(id => S.clubs[id].l === 'tr1'), q = C.euroSlots('tr1');
  S.lastStand.tr1 = st;
  newSeasonWith({ trcup: st[0] });
  assert.ok(S.euro.ucl.teams.includes(st[0]));
  assert.ok(S.euro.uel.teams.includes(st[q.ucl]), 'kupa galibinin yeri lig sırasındaki ilk boş takıma geçti');
});

test('tam sezon: iki kupanın şampiyonu çıkar, AL çeyrek finalinde ŞL\'den düşen 4 üçüncü vardır', () => {
  const { TP } = game(11);
  const C = TP.Career;
  signed(C);
  const S = C.state();
  const { ucl, uel } = S.euro;
  playSeason(C);
  assert.ok(ucl.winner && ucl.teams.includes(ucl.winner));
  assert.ok(uel.winner && (uel.teams.includes(uel.winner) || uel.drop.includes(uel.winner)));
  assert.equal(uel.drop.length, 4);
  const qf = uel.ko[0].res.flatMap(r => [r[0], r[1]]);
  assert.equal(qf.length, 8);
  for (const id of uel.drop) assert.ok(qf.includes(id));
  assert.equal(ucl.ko.map(k => k.name).join('|'), 'Çeyrek Final|Yarı Final|Final');
  assert.equal(S.euroHist.length, 2);
});

test('Avrupa Ligi fikstürü cid uel taşır; final tarafsız statta oynanır', () => {
  const { TP } = game(5);
  const C = TP.Career;
  signed(C);
  const S = C.state();
  const uel = S.euro.uel, ucl = S.euro.ucl;
  // kulübümü Avrupa Ligi'ne koy
  const mine = S.club, swap = uel.teams[0];
  for (const o of [ucl, uel]) for (const arr of [o.teams, ...o.groups, ...o.gfix.flat()]) for (let i = 0; i < arr.length; i++) if (arr[i] === mine) arr[i] = swap;
  for (const arr of [uel.teams, ...uel.groups, ...uel.gfix.flat()]) for (let i = 0; i < arr.length; i++) if (arr[i] === swap) arr[i] = mine;
  uel.tab[mine] = uel.tab[swap]; delete uel.tab[swap];
  const e0 = S.cal.indexOf('E0');
  while (S.week < e0) C.finishWeek(null);
  const fx = C._int.myFixture();
  assert.equal(fx.comp, 'euro'); assert.equal(fx.cid, 'uel'); assert.equal(fx.round, 'Grup 1. maç');
  assert.equal(C.weekDate(e0).dow, 4, 'Avrupa Ligi perşembe');
  const spec = C.matchSpec();
  assert.equal(spec.cid, 'uel');
  // final: plan F haftasında tarafsız stat
  const st = S.cal.indexOf('E8');
  uel.alive = [mine, uel.teams[1]]; uel.winner = null;
  S.week = st; S.cur = null;
  uel.pend = [[mine, uel.teams[1]]];
  const ff = C._int.myFixture();
  assert.equal(ff.round, 'Final'); assert.equal(ff.neutral, true); assert.equal(ff.stadium, uel.stadium);
});

test('eski kayıt (Avrupa Elit Kupası) yüklenir, Şampiyonlar Ligi\'ne taşınır, iki kez yüklense de bozulmaz', () => {
  const { TP } = game(9);
  const C = TP.Career;
  signed(C);
  const S = C.state();
  // eski biçim: tek kupa, id 'elite', KOR 3
  const old = S.euro.ucl; old.id = 'elite'; old.KOR = 3; delete old.plan; delete old.drop; delete old.stadium;
  S.euro = old; delete S.cupWin; delete S.euroHist;
  S.trophies.push({ name: 'Avrupa Elit Kupası', kind: 'euro', season: 1 });
  S.played.push({ i: 0, comp: 'euro', cid: 'elite', compName: 'Avrupa Elit Kupası', round: 'Final', h: S.club, a: old.teams[1], gh: 1, ga: 0 });
  C.save();
  const slot = S.slot;
  C.close(); assert.ok(C.load(slot));
  C.close(); assert.ok(C.load(slot));
  const N = C.state();
  assert.ok(N.euro.ucl && N.euro.uel === null);
  assert.equal(N.euro.ucl.id, 'ucl');
  assert.equal(N.euro.ucl.plan.join(','), 'G0,G1,G2,G3,G4,G5,QF,SF,F');
  assert.ok(N.trophies.some(t => t.kind === 'ucl' && t.name === 'Şampiyonlar Ligi'));
  assert.ok(N.played.some(p => p.cid === 'ucl' && p.compName === 'Şampiyonlar Ligi'));
  playSeason(C);
  C.finishWeek(null);
  assert.ok(N.euro.ucl && N.euro.uel, 'sonraki sezon iki kupa da var');
});

test('lig tablosu bölgeleri: kontenjan kadar ŞL, en güçlü iki ligin 4.sü AL', () => {
  const { TP } = game();
  const C = TP.Career;
  signed(C);
  for (const lid of ['eng', 'esp', 'ita', 'ger', 'fra', 'tr1']) {
    const q = C.euroSlots(lid), rows = C.table(lid);
    assert.equal(rows.filter(r => /\beuro\b/.test(r.zone)).length, q.ucl, lid);
    assert.equal(rows.filter(r => /\buel\b/.test(r.zone)).length, q.uel - 1, lid);
  }
});
