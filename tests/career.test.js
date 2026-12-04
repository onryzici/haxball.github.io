const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function game(random = 0.5) {
  const saves = new Map();
  const ctx = vm.createContext({
    console,
    random: () => random,
    localStorage: {
      getItem: key => saves.get(key),
      setItem: (key, value) => saves.set(key, value),
    },
  });
  ctx.window = ctx;
  vm.runInContext('Math.random = random', ctx);
  for (const name of ['config', 'career_data', 'career', 'cx_moments', 'cx_traits', 'cx_journey']) {
    const path = join(__dirname, '..', 'js', name + '.js');
    const source = readFileSync(path, 'utf8');
    vm.runInContext(source, ctx, { filename: path });
  }
  return ctx.TP;
}

function signed(C) {
  const state = C.newCareer({ name: 'Test' });
  for (const index of [0, 1]) C.submitTrial(index, null);
  C.finishTrials();
  assert.equal(C.acceptOffer(C.offers()[0].id).ok, true);
  return state;
}

test('new careers start with moments and saved full match preference survives loading', () => {
  const { Career: C, CxMoments: moments } = game();
  C.newCareer({ name: 'Test' });
  assert.equal(moments.mode(), 'moments');
  moments.setMode('full');
  C.close();
  assert.equal(C.load(1), true);
  assert.equal(moments.mode(), 'full');
});

test('money uses Turkish units at thousands and millions', () => {
  const { Career: C } = game();
  assert.equal(C.money(103000), '€103 bin');
  assert.equal(C.money(-1200000), '-€1,2 milyon');
});

test('inbox keeps older decisions and unread offer notices ahead of match reports', () => {
  const { Career: C } = game();
  C.newCareer({ name: 'Test' });
  const reply = C._int.msg('press', 'Basın soruyor', '', { choices: [{ t: 'Cevap' }], read: true });
  const offer = C._int.msg('offer', 'Transfer teklifi');
  const match = C._int.msg('news', 'Maç haberi');
  const read = C._int.msg('news', 'Okunan haber', '', { read: true });
  const list = C.inboxMessages();
  assert.deepEqual(Array.from(list.slice(0, 4), m => m.id), [reply.id, offer.id, read.id, match.id]);
  assert.equal(C.inbox()[0].id, read.id);
});

test('archiving read mail preserves pending replies, unread mail and the news history', () => {
  const { Career: C } = game();
  C.newCareer({ name: 'Test' });
  const pending = C._int.msg('press', 'Basın soruyor', '', { choices: [{ t: 'Cevap' }], read: true });
  const answered = C._int.msg('event', 'Kişisel mesaj', '', { choices: [{ t: 'Cevap' }] });
  const read = C._int.msg('news', 'Okunan haber', '', { read: true });
  const unread = C._int.msg('news', 'Yeni haber');
  assert.equal(C.answer(answered.id, 0).ok, true);
  const unreadCount = C.unread();
  C.archiveReadMessages();
  C.close();
  assert.equal(C.load(1), true);
  assert.deepEqual(Array.from(C.inboxMessages(true), m => m.id), [read.id, answered.id]);
  assert.deepEqual(Array.from(C.inboxMessages().slice(0, 2), m => m.id), [pending.id, unread.id]);
  assert.equal(C.unread(), unreadCount);
  assert.ok(C.inbox().some(m => m.id === read.id));
  assert.equal(C.answer(pending.id, 0).ok, true);
});

test('reply previews cap stats at 100 and the answer applies exactly the previewed change', () => {
  const { Career: C } = game();
  const state = C.newCareer({ name: 'Test' });
  Object.assign(state.p, { trust: 98, morale: 40, fame: 0, money: 100 });
  const fx = { trust: 6, morale: 3, fame: -2 };
  const message = C._int.msg('press', 'Basın soruyor', '', { choices: [{ t: 'Cevap', fx }, { t: 'Pahalı', fx: { money: -500 } }] });
  const preview = C.choiceEffects(fx);
  assert.deepEqual(Array.from(preview, e => [e.k, e.from, e.to, e.gain]), [['morale', 40, 43, 3], ['trust', 98, 100, 2], ['fame', 0, 0, 0]]);
  assert.equal(C.choiceEffects({ money: -500 })[0].short, true);
  assert.equal(C.answer(message.id, 1).ok, false);
  const result = C.answer(message.id, 0);
  assert.equal(result.msg, 'Moral +3 · Güven +2');
  assert.deepEqual(Array.from(message.applied, a => [a.k, a.from, a.to]), [['morale', 40, 43], ['trust', 98, 100], ['fame', 0, 0]]);
  assert.equal(state.p.trust, 100);
});

test('every press and event answer is a trade-off and none is worse than another in every way', () => {
  const { CareerData: D } = game();
  const keys = ['morale', 'trust', 'fame', 'fitness', 'wage'];
  const value = (answer, key) => answer[key] || 0;
  for (const question of [...D.PRESS, ...D.EVENTS]) {
    const name = question.title || question.q;
    for (const answer of question.a) {
      assert.ok(keys.some(k => value(answer, k) > 0), `${name} / ${answer.t}: artısı yok`);
      assert.ok(keys.some(k => value(answer, k) < 0), `${name} / ${answer.t}: bedeli yok`);
      assert.equal(answer.money, undefined, `${name} / ${answer.t}: sabit para yerine wage kullan`);
      const better = question.a.find(other => other !== answer
        && keys.every(k => value(other, k) >= value(answer, k)) && keys.some(k => value(other, k) > value(answer, k)));
      assert.equal(better, undefined, `${name} / ${answer.t}: "${better && better.t}" her yönden daha iyi`);
    }
  }
});

test('event money is scaled to the weekly wage', () => {
  const { Career: C, CareerData: D } = game(0);
  const state = signed(C);
  D.EVENTS = [{ title: 'Test', body: '', a: [{ t: 'Öde', morale: 2, wage: -4 }, { t: 'Kazan', trust: -1, wage: 2 }] }];
  state.contract.wage = 1000;
  state.inbox = [];
  for (let i = 0; i < 200 && !state.inbox.some(m => m.title === 'Test'); i++) C.finishWeek(null);
  const message = state.inbox.find(m => m.title === 'Test');
  assert.ok(message, 'olay mesajı gelmedi');
  assert.deepEqual(Array.from(message.choices, c => c.fx.money), [-4000, 2000]);
});

test('routine notices share one unread entry per topic and week', () => {
  const { Career: C } = game();
  const state = signed(C);
  state.inbox = [];
  C._int.msg('club', 'Kart ustalığı', 'İlk kart hazır.', { digest: true });
  C._int.msg('club', 'Kart ustalığı', 'İkinci kart hazır.', { digest: true });
  const decision = C._int.msg('press', 'Basın soruyor', '', { choices: [{ t: 'Cevap' }] });
  assert.equal(C.unread(), 2);
  const [first, digest] = C.inboxMessages();
  assert.equal(first.id, decision.id);
  assert.match(digest.body, /İlk kart hazır\.[\s\S]*İkinci kart hazır\./);
  C.finishWeek(null);
  C._int.msg('club', 'Kart ustalığı', 'Üçüncü kart hazır.', { digest: true });
  const digests = C.inboxMessages().filter(m => m.title === 'Kart ustalığı');
  assert.equal(digests.length, 2);
  assert.equal(digests[0].body, 'Üçüncü kart hazır.');
});

test('week report notices are saved to the inbox', () => {
  const { Career: C } = game();
  signed(C);
  C.use({ id: 'report-fixture', week(rep) { rep.news.push('Haftalık gelişme'); } });
  C.finishWeek(null);
  C.close();
  assert.equal(C.load(1), true);
  assert.ok(C.inboxMessages().some(m => m.body === 'Haftalık gelişme' && !m.read));
});

test('advancing stops at a transfer decision and processes empty weeks as normal', () => {
  const { Career: C, CareerJourney: J } = game();
  const state = signed(C);
  assert.equal(J.deadline(), null);
  assert.equal(J.advanceDeadline(), null);
  assert.equal(C.offers().length, 0);
  while (C.upcoming().kind !== 'win') C.finishWeek(null);
  const week = state.week;
  const money = state.p.money;
  assert.equal(J.deadline().hour, 18);
  assert.equal(C.advanceToMatch().length, 0);
  assert.equal(state.week, week);
  assert.equal(J.advanceDeadline(), 19);
  C.close();
  assert.equal(C.load(1), true);
  const loaded = C.state();
  assert.equal(J.deadline().hour, 19);
  for (let i = 0; i < 5; i++) J.advanceDeadline();
  assert.equal(J.deadline(), null);
  assert.equal(C.windowOpen(), false);
  const reps = C.advanceToMatch();
  assert.ok(reps.length >= 1);
  assert.ok(loaded.p.money > money);
  const upcoming = C.upcoming();
  assert.ok(upcoming.fx || upcoming.kind === 'end');
});

test('skipping an empty deadline stops on the first new offer or at closing time', () => {
  const { Career: C, CareerJourney: J } = game();
  const state = signed(C);
  while (C.upcoming().kind !== 'win') C.finishWeek(null);
  state.offers = [];
  const pending = { id: 999, kind: 'transfer' };
  C._int.genOffers = () => {
    if (J.deadline().hour === 21) state.offers.push(pending);
    return [];
  };
  J.advanceToOffer();
  assert.equal(J.deadline().hour, 21);
  assert.equal(C.offers()[0], pending);
  assert.equal(pending.dh, 21);
  J.advanceToOffer();
  assert.equal(J.deadline().hour, 21);
  state.offers = [];
  state.contract.fresh = true;
  J.advanceToOffer();
  assert.equal(J.deadline(), null);
  assert.equal(C.windowOpen(), false);
});

test('match duration preview matches the engine without generating a substitute score', () => {
  const { Career: C } = game();
  const state = signed(C);
  C.advanceToMatch();
  C.setOption('matchTime', 150);
  for (const [role, duration] of [['start', 150], ['sub', 50]]) {
    state.cur = { week: state.week, role };
    assert.equal(C.matchDuration(role), duration);
    assert.equal(state.cur.startScore, undefined);
    assert.equal(C.matchSpec().time, duration);
  }
});

test('legend path scores career records into the same status the retirement summary uses', () => {
  const { Career: C, CareerJourney: J, CareerTraits: T } = game();
  const state = signed(C);
  state.p.peak = 85;
  state.nat.caps = 0;
  state.cs.goals = 100;
  state.trophies.push({ kind: 'euro' }, { kind: 'league' });
  state.awards.push({ name: 'Altın Top' });
  const path = J.legendPath();
  assert.equal(path.score, 85 + 2 * 3 + 5 + 100 * 0.05);
  assert.equal(path.tier, C.careerSummary().legend);
  assert.equal(path.tier, 'Yıldız');
  assert.equal(path.need, 20, 'needs to pass 120, not reach it');
  assert.deepEqual([...path.tiers.map(t => t.state)], ['done', 'done', 'done', 'now', 'lock', 'lock']);
  const stops = path.tiers.flatMap(t => t.stops.map(a => a.id));
  assert.deepEqual([...stops].sort(), [...T.ACH.map(a => a.id)].sort());
});

test('reaching a new legend status shows a scene once and is saved', () => {
  const { Career: C, CareerJourney: J } = game();
  const state = signed(C);
  C.advanceToMatch();
  while (J.scene()) J.dismissScene();
  state.p.peak = 101;
  C.finishWeek(null);
  assert.equal(C.legendInfo().tier, 'Yıldız');
  assert.ok(J.scene()?.headline.includes('Yıldız'));
  assert.ok(C.inbox().some(m => m.title === 'Yeni statü: Yıldız'));
  while (J.scene()) J.dismissScene();
  C.finishWeek(null);
  assert.ok(!J.scene()?.headline.includes('statü'));
});

test('journey role evolution persists', () => {
  const { Career: C, CareerJourney: J } = game();
  signed(C);
  const state = C.state();
  assert.equal(J.evolve('creator'), false);
  state.p.age = 24;
  assert.equal(J.evolve('creator'), true);
  C.close();
  assert.equal(C.load(1), true);
  assert.equal(J.role().id, 'creator');
  assert.equal(J.evolve('runner'), false);
});

test('match rewards include challenge XP and pay season goals once', () => {
  const { Career: C, CareerJourney: J } = game();
  const state = signed(C);
  C.advanceToMatch();
  state.p.trust = 100;
  state.contract.role = 4;
  state.cur = null;
  const u = C.upcoming();
  assert.ok(u.fx);
  const goal = J.challenge();
  assert.ok(goal);
  state.ss.apps = 7;
  const score = u.meSide === 0 ? [4, 0] : [0, 4];
  const trust = state.p.trust = 60;
  const rep = C.finishWeek({ score, winner: u.meSide, me: { goals: 3, assists: 1 } });
  assert.equal(rep.match.challenge.stars, 3);
  assert.equal(rep.match.challenge.xp, 60);
  assert.ok(rep.news.some(line => line.includes('Süre al')));
  assert.ok(rep.seasonGoalXP >= 80);
  assert.equal(rep.xpEarned, rep.match.xp + rep.match.challenge.xp + rep.seasonGoalXP + rep.training.xp);
  assert.equal(rep.trustChange, Math.round((state.p.trust - trust) * 10) / 10);
  const following = C.finishWeek(null);
  assert.ok(!following.news.some(line => line.includes('Süre al')));
});

test('card levels can use match progress and only the credits needed', () => {
  const { Career: C, CareerTraits: traits } = game();
  const s = C.newCareer({ name: 'Test' });
  const key = s.p.cards[0];
  const cards = traits.state().cards;
  cards[key] = { lv: 1, m: 3 };
  assert.equal(traits.cardUp(key).ok, false);
  assert.equal(cards[key].lv, 1);
  s.p.tokens = 2;
  assert.equal(traits.cardUp(key).ok, true);
  assert.equal(cards[key].lv, 2);
  assert.equal(s.p.tokens, 1);
  assert.equal(cards[key].m, 13);
});

test('a serious injury creates a return scene and next-match goal', () => {
  const { Career: C, CareerJourney: J } = game();
  const state = signed(C);
  J.dismissScene();
  state.p.injury = { name: 'Test injury', weeks: 1, total: 4 };
  state.cur = null;
  const [report] = C.advanceToMatch();
  assert.equal(report.recovered.total, 4);
  assert.equal(J.scene().headline, 'Sahalara geri döndün!');
  state.p.trust = 100;
  state.contract.role = 4;
  state.cur = null;
  assert.equal(J.challenge().name, 'Sahalara dönüş');
});

test('a transfer signing blocks a same-day return offer', () => {
  const { Career: C, CareerJourney: J } = game();
  const s = signed(C);
  s.p.age = 23;
  const former = s.club;
  while (C.upcoming().kind !== 'win') C.finishWeek(null);
  if (!C.offers().some(o => o.kind === 'transfer')) C._int.genOffers(2, 'transfer');
  const offer = C.offers().find(o => o.kind === 'transfer');
  assert.ok(offer);
  assert.equal(C.acceptOffer(offer.id).ok, true);
  assert.equal(s.prevClub, former);
  assert.equal(J.advanceDeadline(), 19);
  assert.ok(!C.offers().some(o => o.club === former));
});

test('old saves infer professional goals from the leagues actually played', () => {
  const { Career: C } = game();
  const s = signed(C);
  const league = C.leagues().find(item => item.tier === 4);
  assert.ok(league);
  s.hist.push({ league: league.id, season: 1, goals: 3 });
  s.p.proSince = 0;
  delete s.p.proGoals;
  C.save();
  C.close();
  assert.equal(C.load(1), true);
  assert.equal(C.state().p.proGoals, 3);
});

test('transfer rumors name the interested club without unresolved fields', () => {
  const { Career: C, CareerData: data } = game(0.01);
  const s = signed(C);
  data.NEWS.transferRumor = data.NEWS.transferRumor.filter(line => line.startsWith('İddia'));
  C.finishWeek(null);
  C.finishWeek(null);
  const rumor = C.inbox().find(m => m.title === 'Transfer söylentisi');
  assert.ok(rumor);
  const club = C.clubName(s.p.rumor);
  assert.ok(rumor.body.startsWith(`İddia: ${club}, Test için teklif hazırlıyor.`));
  assert.doesNotMatch(rumor.body, /\{[on]\}/);
});

test('loading repairs already saved template fields and preserves the message history', () => {
  const { Career: C } = game();
  signed(C);
  const news = C._int.msg('agent', 'Transfer söylentisi', 'İddia: {o}, Test için {n} € gözden çıkardı.\n\nAjansın: "Dalga seni yakından takip ediyor. Transfer döneminde bir teklif gelebilir."');
  C.markRead(news.id);
  C._int.msg('national', 'Milli takıma davet!', 'Milli davet! Test, {n} kişilik aday kadroda.');
  C._int.msg('news', 'Türkiye Kupası şampiyonu!', 'Kupa bizim! Dalga finalde Türkiye Kupası karşısında {s} kazandı.\n\nDalga kupayı kazandı!');
  C.save();
  C.close();
  assert.equal(C.load(1), true);
  const fixed = C.inbox().find(m => m.id === news.id);
  assert.equal(fixed.read, true);
  assert.equal(fixed.body, 'İddia: Dalga, Test için teklif hazırlıyor.\n\nAjansın: "Dalga seni yakından takip ediyor. Transfer döneminde bir teklif gelebilir."');
  assert.equal(C.inbox().find(m => m.type === 'national').body, 'Milli davet! Test, aday kadroda.');
  assert.equal(C.inbox().find(m => m.title === 'Türkiye Kupası şampiyonu!').body, 'Kupa bizim! Dalga finali kazandı.\n\nDalga kupayı kazandı!');
});

test('cup and league headlines use the recorded final score and points', () => {
  const { Career: C, CareerData: data } = game();
  const s = signed(C);
  const rival = C._int.leagueClubs(C.myLeague()).find(id => id !== s.club);
  const cup = s.cups[C.cups()[0]];
  data.NEWS.cupWin = data.NEWS.cupWin.filter(line => line.startsWith('Kupa bizim'));
  s.week = s.cal.indexOf('C3');
  s.cur = null;
  cup.alive = [rival, s.club];
  cup.pend = [[rival, s.club]];
  s.p.trust = 100;
  for (const key of C.ATTRS) s.p.attr[key] = 85;
  s.contract.role = 4;
  assert.equal(C.upcoming().meSide, 1);
  C.finishWeek({ score: [1, 3], winner: 1, me: {} });
  assert.ok(C.inbox().some(m => m.body.includes(`finalde ${C.clubName(rival)} karşısında 3-1 kazandı.`)));

  data.NEWS.title = data.NEWS.title.filter(line => line.startsWith('Tarihi sezon'));
  s.L[C.myLeague()].tab[s.club].pts = 50;
  s.week = s.cal.indexOf('end');
  s.cur = null;
  C.finishWeek(null);
  assert.ok(C.inbox().some(m => m.body.includes('50 puanla şampiyonluğa ulaştı.')));
});

test('league match reports show the table position before and after the week', () => {
  const { Career: C } = game();
  signed(C);
  const reports = [];
  for (let i = 0; i < 60 && reports.length < 2; i++) {
    const rep = C.finishWeek(null);
    if (rep.match && rep.match.fx.comp === 'league') reports.push(rep);
    else if (rep.match) assert.equal(rep.leaguePos, undefined);
  }
  const [first, second] = reports;
  assert.equal(first.leaguePos.from, null);
  assert.ok(first.leaguePos.to >= 1);
  assert.ok(second.leaguePos.from >= 1);
  assert.ok(second.leaguePos.to >= 1);
});

test('negotiation asks are chosen by the player and settled by the mini game result', () => {
  const { Career: C } = game();
  const state = signed(C);
  state.offers = [];
  const offer = { id: 900, kind: 'transfer', club: state.club, role: 1, wage: 200, years: 3, fee: 0, interest: 0.85, negotiated: false };
  state.offers.push(offer, { ...offer, id: 901 });
  const small = C.dealTerms(900, 'wage', 1), big = C.dealTerms(900, 'wage', 3);
  assert.ok(big.zone < small.zone && big.speed > small.speed && big.walk > small.walk);
  assert.equal(small.tries, 3);
  assert.equal(C.dealTerms(900, 'years', 3), null);
  assert.equal(C.dealTerms(900, 'role', 4), null);
  assert.equal(C.dealTerms(900, 'years', 5).years, 5);

  assert.ok(C.openDeal(900, 'years', 5));
  assert.equal(C.dealTerms(900, 'wage', 1), null);
  assert.equal(C.closeDeal(900, true).ok, true);
  assert.equal(offer.years, 5);
  assert.equal(offer.wage, 200);
  assert.equal(C.openDeal(900, 'wage', 1), null);

  const other = state.offers.find(o => o.id === 901);
  C.openDeal(901, 'role', 2);
  const lost = C.closeDeal(901, false);
  assert.equal(lost.ok, false);
  assert.ok(lost.withdrawn || other.role === 1);
});

test('takvim haftaları sırayla gerçek günlere düşer ve etiketteki ayla eşleşir', () => {
  const C = game().Career;
  signed(C);
  const cal = C.calendar();
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  let prev = 0;
  for (const it of cal) {
    const t = new Date(it.date.y, it.date.m, it.date.d).getTime();
    assert.ok(t > prev, `${it.label} bir önceki haftadan sonra olmalı`);
    prev = t;
    assert.ok(String(it.label).startsWith(AY[it.date.m]), `${it.label} ≠ ${AY[it.date.m]}`);
    if (it.kind === 'L') assert.equal(it.date.dow, 6);
  }
});

test('advanceTo seçilen haftaya kadar ilerler ve aradaki maçları oynatır', () => {
  const C = game().Career;
  signed(C);
  const target = C.calendar().filter(it => it.fx && it.i > 2)[1].i + 1;
  const reps = C.advanceTo(target);
  const S = C.state();
  assert.ok(reps.length > 0);
  if (S.week === target) assert.ok(S.played.filter(p => p.i < target).length >= 2);
  else assert.ok(S.week < target, 'hedefi geçmemeli');
});

test('yaşam tarzı: basamaklı kategoride yenisi eskisinin yerini alır, eskisi satılır', () => {
  const C = game().Career;
  const S = signed(C);
  S.p.money = 20000;
  assert.equal(C.buyPerk('bike').ok, true);
  const before = S.p.money;
  assert.equal(C.buyPerk('hatch').ok, true);
  assert.equal(S.p.perks.filter(id => ['bike', 'hatch'].includes(id)).join(), 'hatch');
  assert.equal(S.p.money, before - (3500 - 125));
  assert.equal(C.buyPerk('bike').ok, false, 'alt basamak geri alınamaz');
});

test('yaşam tarzı: kalıcı eşya satılamaz, yatırım haftalık gelir getirir, akademi Efsane puanı verir', () => {
  const C = game().Career;
  const S = signed(C);
  S.p.money = 5_000_000;
  assert.equal(C.buyPerk('family').ok, true);
  assert.equal(C.sellPerk('family').ok, false);
  assert.equal(C.buyPerk('cafe').ok, true);
  const p = C.player();
  assert.equal(p.perkIncome, 300);
  assert.equal(p.perkWeekly, -300);
  const before = C.legendInfo().score;
  assert.equal(C.buyPerk('academy').ok, true);
  assert.equal(Math.round(C.legendInfo().score - before), 10);
});

test('yaşam tarzı: moral tabanı dengeyi taşır, 100e kilitlemez', () => {
  const C = game().Career;
  const S = signed(C);
  S.p.money = 2_000_000;
  for (const id of ['villa', 'psych', 'car']) assert.equal(C.buyPerk(id).ok, true);
  assert.equal(C.player().perkFx.moraleBase, 19);
  // denge: 60 + taban; eski "haftalık +moral" modeli 100'e kilitliyordu
  assert.ok(60 + C.player().perkFx.moraleBase < 100);
});

test('devam sırası: süresi bu hafta biten soru en başta, zorunlu işler geçilemez', () => {
  const { Career: C } = game();
  const state = signed(C);
  state.inbox.forEach(m => { if (m.choices && m.done == null) m.done = 0; });
  state.offers = [];
  state.p.dp = 0;
  state.opt.drillTodo = false;
  C.ext('traits').pts = 0;
  assert.equal(C.todos().length, 0);
  const later = C._int.msg('event', 'Kişisel', '', { choices: [{ t: 'Tamam', fx: {} }], ttl: 3 });
  const derby = C._int.msg('press', 'Derbi öncesi basın', '', { choices: [{ t: 'Cevap', fx: {} }], ttl: 1 });
  const [first] = C.todos();
  assert.equal(first.lv, 'must');
  assert.equal(first.go.id, derby.id);
  assert.equal(first.expiring, true);
  assert.equal(first.label, '2 mesajı yanıtla');
  assert.equal(C.skipTodo(first.key), false);
  assert.equal(C.answer(derby.id, 0).ok, true);
  assert.equal(C.todos()[0].go.id, later.id);
  assert.equal(C.answer(later.id, 0).ok, true);
  assert.equal(C.todos().length, 0);
});

test('devam sırası: geçilen iş o hâliyle düşer, yeni puan gelince yeniden sorulur', () => {
  const { Career: C } = game();
  const state = signed(C);
  state.inbox.forEach(m => { if (m.choices && m.done == null) m.done = 0; });
  state.offers = [];
  state.opt.drillTodo = false;
  C.ext('traits').pts = 0;
  state.p.dp = 5;
  const gp = C.todos().find(t => t.key.startsWith('gp:'));
  assert.equal(gp.lv, 'should');
  assert.equal(C.skipTodo(gp.key), true);
  assert.equal(C.todos().some(t => t.key.startsWith('gp:')), false);
  assert.equal(C.todos(true).find(t => t.key === gp.key).skipped, true);
  state.p.dp = 6;
  assert.equal(C.todos().some(t => t.key === 'gp:6'), true);
});

test('devam sırası: haftalık antrenman ayarla açılıp kapanır, oynanınca düşer', () => {
  const { Career: C } = game();
  const state = signed(C);
  state.p.injury = null;
  C.setTraining('shoot');
  const drill = () => C.todos().some(t => t.key.startsWith('drill:'));
  assert.equal(drill(), true);
  C.setOption('drillTodo', false);
  assert.equal(drill(), false);
  C.setOption('drillTodo', true);
  C.submitTrainingDrill({ drillScore: 4 });
  assert.equal(drill(), false);
  C.setTraining('rest');
  state.p.drillDone = -1;
  assert.equal(drill(), false);
});

test('cevabı karşılanamayan soru maçı engellemez ve takvimde düşecek sorular sayılır', () => {
  const { Career: C } = game();
  const state = signed(C);
  state.inbox.forEach(m => { if (m.choices && m.done == null) m.done = 0; });
  state.p.money = 0;
  C._int.msg('event', 'Pahalı', '', { choices: [{ t: 'Öde', fx: { money: -1e9 } }], ttl: 2 });
  assert.equal(C.todos().find(t => t.key.startsWith('msg:')).lv, 'should');
  assert.equal(C.expiringWithin(1), 0);
  assert.equal(C.expiringWithin(2), 1);
});

test('antrenman simülesi rastgele puanla haftanın verimini belirler, haftada bir kez', () => {
  for (const [random, score] of [[0, 1], [0.5, 4], [0.999, 7]]) {
    const { Career: C } = game(random);
    const state = signed(C);
    state.p.injury = null;
    C.setTraining('shoot');
    const r = C.simulateTrainingDrill();
    assert.equal(Math.round(r.score), score);
    assert.equal(r.bonus, 1 + r.score / 8);
    assert.equal(C.todos().some(t => t.key.startsWith('drill:')), false);
    assert.equal(C.simulateTrainingDrill(), null);
  }
  const { Career: C } = game();
  const state = signed(C);
  C.setTraining('rest');
  assert.equal(C.simulateTrainingDrill(), null);
  C.setTraining('shoot');
  state.p.injury = { name: 'Burkulma', weeks: 2 };
  assert.equal(C.simulateTrainingDrill(), null);
});
