const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function game(gap) {
  const handlers = new Map();
  const ctx = vm.createContext({ addEventListener: (name, handler) => handlers.set(name, handler) });
  ctx.window = ctx;
  for (const name of ['config', 'input', 'sim', 'rules']) {
    vm.runInContext(readFileSync(join(__dirname, '..', 'js', name + '.js'), 'utf8'), ctx);
  }
  const { C, Input, Sim } = ctx.TP;
  const sim = new Sim({ chars: [{}, {}, {}], teams: [0, 0, 1], kickoff: 0 });
  sim.phase = 'play';
  sim.freeze = 0;
  const [player, teammate, opponent] = sim.players;
  Object.assign(player, { x: -(player.r + sim.ball.r + C.KICK_RANGE + gap), y: 0 });
  Object.assign(teammate, { x: 90, y: 0 });
  Object.assign(opponent, { x: 200, y: 100 });
  return { C, Input, sim, player, handlers };
}

const passes = sim => sim.events.filter(event => event.manualPass);

test('a pass pressed just outside kick range fires when the player reaches the ball', () => {
  const { sim } = game(2);
  sim.step([{ x: 1, pass: true }]);
  assert.equal(passes(sim).length, 0);
  for (let i = 0; i < 8; i++) sim.step([{ x: 1 }]);
  assert.equal(passes(sim).length, 1);
});

test('a pass pressed just before a career moment unfreezes fires once', () => {
  const { sim } = game(-3);
  sim.freeze = 7;
  for (let i = 0; i < 6; i++) sim.step([{ pass: true }]);
  assert.equal(passes(sim).length, 0);
  for (let i = 0; i < 9; i++) sim.step([{ pass: true }]);
  assert.equal(passes(sim).length, 1);
});

test('a Q tap pressed and released between frames reaches the next simulation step', () => {
  const { Input, sim, handlers } = game(-3);
  handlers.get('keydown')({ code: 'KeyQ' });
  handlers.get('keyup')({ code: 'KeyQ' });
  sim.step([Input.read('solo')]);
  assert.equal(passes(sim).length, 1);
  assert.equal(Input.read('solo').pass, false);
});

test('a buffered pass expires if the player never reached the ball in time', () => {
  const { C, sim, player } = game(60);
  sim.step([{ pass: true }]);
  for (let i = 0; i < C.KICK_BUFFER; i++) sim.step([]);
  player.x = -(player.r + sim.ball.r);
  sim.step([]);
  assert.equal(passes(sim).length, 0);
});

test('a stationary player can pass across their body without being pushed backward', () => {
  const { sim, player } = game(-3);
  const teammate = sim.players[1];
  teammate.x = -145;
  player.faceX = -1;
  const x = player.x;

  sim.step([{ pass: true }]);
  const snapshot = sim.snapshot();
  for (let i = 0; i < 45; i++) sim.step([]);

  assert.equal(player.x, x);
  assert.ok(sim.events.some(event => event.k === 'passresult' && event.receiver === teammate.i && event.complete));

  const restored = game(-3).sim;
  restored.applySnapshot(snapshot);
  for (let i = 0; i < 45; i++) restored.step([]);
  assert.equal(restored.players[0].x, x);
});
