const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function game() {
  const context = vm.createContext({
    document: { createElement: () => ({}), head: { appendChild() {} } },
    localStorage: { getItem() {}, setItem() {} },
  });
  context.window = context;
  for (const name of ['config', 'sim', 'career_data', 'career', 'drills']) {
    vm.runInContext(readFileSync(join(__dirname, '..', 'js', name + '.js'), 'utf8'), context);
  }
  context.TP.Icons = { paint() {} };
  context.TP.Career.newCareer({ name: 'Test' });
  return context.TP;
}

function drill(kind, focus) {
  const TP = game();
  TP.Career.setTraining(focus);
  const spec = TP.Career.trainingDrillSpec(kind);
  assert.equal(spec?.drill.kind, kind);
  TP.setField(spec.fmt);
  const sim = new TP.Sim({
    chars: Array.from({ length: spec.fmt + spec.drill.opponents }, () => ({})),
    teams: [...Array(spec.fmt).fill(0), ...Array(spec.drill.opponents).fill(1)],
    timeLimit: spec.time, drill: true, allowDraw: true,
  });
  let ended = false;
  const ctx = { sim, meIdx: 0, side: 0, data: {}, hud: { querySelector: () => ({}) }, R: { fx: { text() {} } },
    end: () => { ended = true; } };
  spec.setup(sim, ctx);
  const event = e => spec.hooks.onEvent?.(ctx, e);
  const tick = (inputs = []) => {
    sim.step(inputs);
    spec.hooks.onTick(ctx);
    for (const e of sim.events.splice(0)) event(e);
  };
  return { TP, spec, sim, ctx, tick, event, ended: () => ended };
}

test('new games follow the selected focus and practice preserves the weekly result', () => {
  const { Career } = game();
  assert.equal(Career.trainingDrillSpec('billiards').drill.kind, 'billiards');
  assert.equal(Career.trainingDrillSpec('giveGo'), null);
  Career.submitTrainingDrill({ drillScore: 4 });
  Career.setTraining('pass');
  assert.equal(Career.trainingDrillSpec(), null);
  assert.equal(Career.trainingDrillSpec('giveGo').drill.practice, true);
  assert.equal(Career.trainingDrillSpec('corridor').drill.practice, true);
  assert.equal(Career.state().p.trainBonus, 1.5);
});

test('billiards awards no points for shooting from the starting position', () => {
  const { ctx, tick } = drill('billiards', 'shoot');
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < 60; i++) tick([{ kick: true }]);
    for (let i = 0; i < 150; i++) tick();
  }
  assert.equal(ctx.data.drillScore, 0);
});

test('billiards rejects a direct goal', () => {
  const { ctx, event } = drill('billiards', 'shoot');
  event({ k: 'kick', pi: 0 });
  event({ k: 'goal', pi: 0, team: 0, y: -30 });
  assert.equal(ctx.data.drillScore, 0);
});

test('billiards can be completed by moving to the aim markers and charging shots', () => {
  const { TP, sim, ctx, tick, ended } = drill('billiards', 'shoot');
  const [player] = sim.players;
  const drag = 1 - TP.C.PLAYER_DAMP;
  const axis = (distance) => Math.abs(distance) > 0.75 ? Math.sign(distance) : 0;
  for (const score of [2, 4, 6, 8]) {
    const marker = sim.drillMarks.find(mark => mark.radius);
    for (let i = 0; i < 180; i++) {
      tick([{
        x: axis(marker.x - player.x - player.vx / drag),
        y: axis(marker.y - player.y - player.vy / drag),
        kick: true,
      }]);
    }
    for (let i = 0; i < 150 && ctx.data.drillScore < score; i++) tick();
    assert.equal(ctx.data.drillScore, score);
    for (let i = 0; i < 35 && !ended(); i++) tick();
  }
  assert.equal(ended(), true);
});

test('give-and-go awards only a completed pass back to the human in the open lane', () => {
  const { sim, ctx, tick } = drill('giveGo', 'pass');
  const [me] = sim.players;
  tick([{ pass: true }]);
  for (let i = 0; i < 65; i++) tick();
  assert.equal(ctx.data.drillScore, 0);
  Object.assign(me, { x: 164, y: 146, vx: 0, vy: 0 });
  for (let i = 0; i < 100 && !ctx.data.drillScore; i++) tick();
  assert.equal(ctx.data.drillScore, 2);
});

test('give-and-go starts the next attempt facing the teammate after looking back', () => {
  const { sim, tick } = drill('giveGo', 'pass');
  const [me, mate] = sim.players;
  tick([{ x: -1, pass: true }]);
  for (let i = 0; i < 125; i++) tick();

  const startX = me.x;
  tick([{ pass: true }]);
  for (let i = 0; i < 65; i++) tick();

  assert.equal(me.x, startX);
  assert.ok(Math.abs(sim.ball.x - mate.x) < 32);
});

test('corridor requires the ball to cross each gate with the player nearby', () => {
  const { sim, ctx, tick } = drill('corridor', 'pass');
  const [me] = sim.players;
  Object.assign(me, { x: -130, y: -55 });
  tick();
  assert.equal(ctx.data.drillScore, 0);
  Object.assign(sim.ball, { x: -135, y: -55, vx: 11, vy: 0 });
  Object.assign(me, { x: -165, y: -55 });
  tick();
  assert.equal(ctx.data.drillScore, 2);
});
