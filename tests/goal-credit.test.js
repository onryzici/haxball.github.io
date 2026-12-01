const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const ctx = vm.createContext({});
ctx.window = ctx;
for (const name of ['config', 'sim', 'rules']) {
  vm.runInContext(readFileSync(join(__dirname, '..', 'js', name + '.js'), 'utf8'), ctx);
}
const { C, Sim } = ctx.TP;

function match() {
  const sim = new Sim({ chars: [{}, {}], teams: [0, 1], scoreLimit: 0, kickoff: 0 });
  sim.phase = 'play';
  sim.freeze = 0;
  return sim;
}

function kickAtGoal(sim, side, kicker) {
  const dir = side === 0 ? 1 : -1;
  Object.assign(sim.ball, { x: dir * (C.FW - 40), y: 0 });
  Object.assign(kicker, { x: sim.ball.x - dir * (kicker.r + sim.ball.r + 2), y: 0, charge: 1 });
  sim.kick(kicker);
}

function nextGoal(sim) {
  for (let tick = 0; tick < 120; tick++) {
    sim.step([]);
    const goal = sim.events.find(e => e.k === 'goal');
    if (goal) return goal;
  }
  assert.fail('Expected the ball to cross the goal line');
}

for (const side of [0, 1]) {
  test(`a goal-bound shot deflected by team ${1 - side} belongs to the shooter`, () => {
    const sim = match();
    const shooter = sim.players[side], defender = sim.players[1 - side];
    kickAtGoal(sim, side, shooter);
    Object.assign(defender, { x: (side === 0 ? 1 : -1) * (C.FW - 12), y: 12 });

    const goal = nextGoal(sim);
    assert.equal(sim.lastToucher, defender.i);
    assert.equal(goal.team, side);
    assert.equal(goal.own, false);
    assert.equal(goal.pi, shooter.i);
  });
}

test('a defender who kicks the ball into their own goal still scores an own goal', () => {
  const sim = match();
  const [shooter, defender] = sim.players;
  kickAtGoal(sim, 0, shooter);
  Object.assign(sim.ball, { vx: 0, vy: 0 });
  shooter.x = 0;
  kickAtGoal(sim, 0, defender);

  const goal = nextGoal(sim);
  assert.equal(goal.team, 0);
  assert.equal(goal.own, true);
  assert.equal(goal.pi, defender.i);
});

test('a snapshot preserves the shooter after a deflection', () => {
  const sim = match();
  const [shooter, defender] = sim.players;
  kickAtGoal(sim, 0, shooter);
  Object.assign(defender, { x: C.FW - 12, y: 12 });
  for (let tick = 0; tick < 12 && sim.lastToucher !== defender.i; tick++) sim.step([]);
  assert.equal(sim.lastToucher, defender.i);
  assert.equal(sim.score[0], 0);

  const resumed = match();
  resumed.applySnapshot(JSON.parse(JSON.stringify(sim.snapshot())));
  const goal = nextGoal(resumed);
  assert.equal(goal.own, false);
  assert.equal(goal.pi, shooter.i);
});
