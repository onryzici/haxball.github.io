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

test('week report exposes only new headlines and saves report notices to the inbox', () => {
  const { Career: C } = game();
  signed(C);
  const old = C._int.msg('news', 'Eski manşet');
  let current;
  C.use({ id: 'report-fixture', week(rep) {
    current = C._int.msg('news', 'Yeni manşet');
    rep.news.push('Haftalık gelişme');
  } });
  const rep = C.finishWeek(null);
  assert.ok(rep.headlines.includes(current.id));
  assert.ok(!rep.headlines.includes(old.id));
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

test('journey goals use existing career records and role evolution persists', () => {
  const { Career: C, CareerJourney: J } = game();
  const state = signed(C);
  state.cs.goals = 101;
  state.trophies.push({ kind: 'euro' });
  state.awards.push({ name: 'Altın Top' });
  assert.ok(J.legend().every(goal => goal.value >= goal.target));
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
