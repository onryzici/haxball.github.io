const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const ctx = vm.createContext({});
ctx.window = ctx;
for (const name of ['config', 'sim', 'rules', 'ability-demo']) {
  vm.runInContext(readFileSync(join(__dirname, '..', 'js', name + '.js'), 'utf8'), ctx);
}
const { TP } = ctx;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const speed = p => Math.hypot(p.vx, p.vy);

function run(key, cooldown = 0) {
  TP.setField(1);
  const demo = TP.createAbilityDemo(key, [TP.defaultChar(0), TP.defaultChar(1)]);
  const { sim } = demo;
  sim.players[0].cd[0] = cooldown;
  const frames = [];
  const events = [];
  function capture() {
    const [player, opponent] = sim.players;
    frames.push({
      player: { ...player }, opponent: { ...opponent, cd: opponent.cd.slice() },
      ball: { ...sim.ball }, hole: sim.holes[0] && { ...sim.holes[0] },
      armedMine: sim.mines.some(mine => mine.arm === 0), decoys: sim.decoys.length,
      lastToucher: sim.lastToucher,
    });
  }
  capture();
  for (let tick = 1; tick <= 240; tick++) {
    const finished = demo.step();
    for (const event of sim.events) events.push({ ...event, tick });
    sim.events.length = 0;
    capture();
    if (finished) break;
  }
  return { frames, events };
}

function play(key) {
  const { frames, events } = run(key);
  const activation = events.find(e => e.k === 'ab' && e.a === key && e.pi === 0);
  assert.ok(activation, key + ' should activate through the match engine');
  return {
    frames, activation, before: frames[activation.tick - 1], after: frames[activation.tick],
    then: frames.slice(activation.tick + 1), events,
    occurred: (type, player) => events.some(e => e.k === type && (player === undefined || e.pi === player)),
  };
}

const shotBy = (events, player) => events.find(e => ['kick', 'power', 'perfect', 'rocket'].includes(e.k) && e.pi === player);
const dribbling = frame => frame.lastToucher === 0 && frame.ball.vx > 1 && distance(frame.player, frame.ball) < 36;

function finishAttack(d) {
  const shot = shotBy(d.events, 0);
  const goal = d.events.find(e => e.k === 'goal' && e.team === 0 && e.pi === 0);
  assert.ok(shot && goal && goal.tick > shot.tick, 'the player should finish the chance with a shot and a goal');
  assert.ok(d.frames.slice(d.activation.tick + 1, shot.tick).some(dribbling), 'the player should control the ball before shooting');
  return shot.tick;
}

const outcomes = {
  roket: d => assert.ok(d.occurred('rocket', 0) && d.occurred('burn', 1)),
  atilma: d => assert.ok(d.after.player.dash > 0 && d.then.some(f => f.opponent.fly > 0)),
  sok: d => {
    assert.ok(d.after.opponent.fly > 0);
    assert.ok(speed(d.after.ball) > speed(d.before.ball) + 2);
  },
  miknatis: d => {
    const gap = distance(d.before.player, d.before.ball);
    assert.ok(gap >= 100 && gap < 180, 'the loose ball starts away from the player');
    assert.ok(!d.events.some(e => ['kick', 'power', 'perfect'].includes(e.k)));
    assert.ok(d.then.some(f => f.player.magnet > 0 && distance(f.player, f.ball) < gap - 65));
    assert.ok(d.then.some(f => f.player.magnet > 0 && f.player.vx > 0.6 && distance(f.player, f.ball) < 45));
  },
  dev: d => {
    const shot = shotBy(d.events, 1);
    assert.ok(shot && shot.tick < d.activation.tick);
    assert.ok(d.then.some(f => f.player.r > 25 && f.lastToucher === 0), 'the giant should block the shot');
    assert.ok(!d.occurred('goal'));
    assert.ok(run('dev', 240).events.some(e => e.k === 'goal' && e.team === 1));
  },
  buz: d => {
    assert.ok(d.before.opponent.charge > 0);
    assert.equal(d.activation.hit, 1);
    assert.ok(d.after.opponent.slow > 0 && d.after.opponent.charge === 0);
    assert.ok(d.then.some(f => f.opponent.slow > 0 && dribbling(f) && f.ball.x > d.before.ball.x + 40));
    finishAttack(d);
  },
  isinlan: d => {
    assert.ok(distance(d.before.player, d.before.ball) > 200);
    assert.ok(distance(d.after.player, d.after.ball) < 38);
    assert.ok(d.occurred('kick', 0));
  },
  kalkan: d => {
    const shot = shotBy(d.events, 1);
    const save = d.events.find(e => e.k === 'shieldhit');
    assert.ok(shot && shot.tick < d.activation.tick);
    assert.ok(d.frames[0].player.vx < -2 && d.frames[0].opponent.vx < -2);
    assert.ok(d.frames[0].opponent.x < d.frames[0].player.x);
    assert.ok(shot.x + TP.C.FW >= 200, 'the shot should come from farther out');
    assert.ok(d.frames[shot.tick].player.x > d.frames[shot.tick].opponent.x);
    assert.ok(d.frames[shot.tick].player.vx < -1 && d.before.ball.vx < -4);
    assert.ok(save && save.tick - d.activation.tick <= 5 && !d.occurred('goal'));
    assert.ok(run('kalkan', 240).events.some(e => e.k === 'goal' && e.team === 1));
  },
  eldiven: d => assert.ok(d.occurred('catch', 0) && d.occurred('kick', 0)),
  hayalet: d => {
    assert.ok(d.then.some(f => f.player.ghost > 0 && f.armedMine && distance(f.player, f.opponent) < 16));
    assert.ok(!d.occurred('mine', 0));
  },
  turbo: d => {
    assert.ok(d.before.player.stamina < 0.8 && d.after.player.stamina === 1);
    assert.ok(d.then.some(f => f.player.sprinting && f.player.stamina === 1 && f.player.x - f.opponent.x > 40));
    const shot = shotBy(d.events, 0);
    assert.ok(shot && shot.tick > d.activation.tick && d.occurred('goal', 0));
    assert.ok(d.then.some(f => f.player.turbo > 0 && dribbling(f)));
  },
  ters: d => {
    assert.ok(d.before.opponent.vx < -1 && d.after.opponent.inv > 0);
    assert.ok(d.then.some(f => f.opponent.inv > 0 && f.opponent.ix > 0 && f.opponent.vx > 1));
    assert.ok(d.then.some(f => f.opponent.inv > 0 && f.opponent.vx > 1 && dribbling(f) && f.ball.x > d.before.ball.x + 40));
    const shootingFrame = d.frames[finishAttack(d) - 1];
    assert.ok(distance(shootingFrame.player, shootingFrame.opponent) > 40);
  },
  bomba: d => assert.ok(d.occurred('boom') && d.then.some(f => f.opponent.fly > 0 && f.player.fly === 0)),
  mayin: d => assert.ok(d.occurred('mine', 1) && !d.occurred('mine', 0)),
  cagir: d => {
    assert.ok(d.before.ball.vx > 0 && d.after.ball.vx < -3);
    assert.ok(d.then.some(f => distance(f.player, f.ball) < 36));
  },
  karadelik: d => {
    const { hole } = d.after;
    assert.ok(hole);
    assert.ok(d.then.some(f => distance(hole, f.ball) < 50));
    assert.ok(d.then.some(f => distance(hole, f.opponent) < 50));
  },
  yerdegis: d => {
    assert.ok(distance(d.after.player, d.before.opponent) < 8);
    assert.ok(distance(d.after.opponent, d.before.player) < 8);
    assert.ok(distance(d.after.player, d.after.ball) < 35);
  },
  zaman: d => {
    assert.ok(d.before.opponent.vx < -1);
    assert.ok(d.then.some(f => f.opponent.frz > 30 && speed(f.opponent) === 0 && speed(f.player) > 1));
    assert.ok(d.then.some(f => f.opponent.frz > 0 && dribbling(f) && f.ball.x > d.before.ball.x + 40));
    finishAttack(d);
    assert.ok(d.frames[d.events.find(e => e.k === 'goal').tick].opponent.frz > 3);
  },
  sahte: d => {
    assert.ok(d.before.ball.vx > 3);
    assert.equal(d.after.decoys, 3);
  },
  devtop: d => {
    assert.ok(d.then.some(f => f.ball.r > 22 && f.ball.vx > 3));
    assert.ok(d.occurred('goal', 0));
  },
  portal: d => {
    assert.ok(d.occurred('kick', 0) && d.occurred('portal'));
    assert.ok(d.events.some(e => e.k === 'portal' && e.x - e.fx > 150));
  },
  yag: d => assert.ok(d.then.some(f => f.opponent.oiled && f.opponent.iy > 0 && f.opponent.vx < -1)),
  hava: d => {
    assert.ok(d.occurred('meteor') && d.then.some(f => f.opponent.fly > 0 && dribbling(f)));
    assert.ok(!d.events.some(e => e.k === 'goal' && e.team === 1));
    finishAttack(d);
  },
  cal: d => {
    assert.equal(d.activation.st, 'roket');
    assert.ok(d.after.opponent.cd[0] > 0 && d.after.player.rocket > 0);
    const shot = shotBy(d.events, 0);
    assert.ok(shot && shot.k === 'rocket');
    assert.equal(shot.tick - d.activation.tick, 30);
  },
  kanca: d => {
    const gap = distance(d.before.player, d.before.opponent);
    assert.ok(gap > 160 && d.activation.hit === 1);
    assert.ok(d.then.some(f => distance(f.player, f.opponent) < gap - 90));
  },
};

for (const key of TP.ABILITY_KEYS) {
  test(`${TP.ABILITIES[key].name} preview demonstrates the ability's effect`, () => outcomes[key](play(key)));
}
