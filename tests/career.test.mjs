import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, CareerRun, unlocked, totalStars } from '../src/gameplay/career.js';

test('career has 12 ordered levels with star goals', () => {
  assert.equal(LEVELS.length, 12);
  LEVELS.forEach((l, i) => {
    assert.equal(l.id, i + 1);
    assert.equal(l.stars.length, 2);
    assert.equal(l.hint.length, 2);
  });
});

test('levels unlock in order and stars add up', () => {
  assert.ok(unlocked({}, 1));
  assert.ok(!unlocked({}, 2));
  assert.ok(unlocked({ 1: 1 }, 2));
  assert.equal(totalStars({ 1: 3, 2: 2 }), 5);
});

test('rules: crash, red light and speeding fail the run', () => {
  const p = { speed: 0 };
  const crash = new CareerRun(LEVELS.find((l) => l.rules.noCrash));
  assert.ok(crash.update(0.1, p, { impact: 5 }, { t: 1 }).fail);
  const red = new CareerRun(LEVELS.find((l) => l.rules.noRed));
  assert.ok(red.update(0.1, p, { impact: 0, ranRed: true }, { t: 1 }).fail);
  const sp = new CareerRun(LEVELS.find((l) => l.rules.speedLimit === 60));
  let out = null;
  let warns = 0;
  for (let i = 0; i < 400 && !(out && out.fail); i++) {
    out = sp.update(0.05, { speed: 100 / 3.6 }, { impact: 0 }, { t: i * 0.05 });
    if (out && out.warn) warns++;
  }
  assert.equal(warns, 2);
  assert.ok(out && out.fail);
});

test('stars from results; reward only for new stars', () => {
  const run = new CareerRun(LEVELS[1]); // taxi, comfort goals
  const job = { t: 60, offer: {} };
  assert.equal(run.score({ success: true, comfort: 95, job }), 3);
  assert.equal(run.score({ success: true, comfort: 75, job }), 2);
  assert.equal(run.score({ success: false, job }), 0);
  assert.ok(run.reward(3, 0) > run.reward(3, 2));
  assert.equal(run.reward(2, 3), 0);
});
