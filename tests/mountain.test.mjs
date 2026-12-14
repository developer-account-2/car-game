import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOUNTAIN_POINTS, terrain, mountainMedals } from '../src/modes/mountain.js';
import { TrackPath } from '../src/modes/track.js';

test('mountain road climbs from the sea cliff to the summit', () => {
  const P = new TrackPath(MOUNTAIN_POINTS, { closed: false, step: 2 });
  assert.ok(P.length > 2000 && P.length < 3200, `length ${P.length}`);
  const y0 = terrain(P.x[0], P.z[0]);
  const y1 = terrain(P.x[P.n - 1], P.z[P.n - 1]);
  assert.ok(y0 > 15, 'start is above the sea');
  assert.ok(y1 - y0 > 100, 'summit is well above the start');
  assert.ok(terrain(-80, -500) < 0, 'sea floor is under water');
  for (let i = 0; i < P.n; i += 25) assert.ok(Number.isFinite(terrain(P.x[i], P.z[i])));
});

test('mountain medals are ordered', () => {
  const m = mountainMedals(2400);
  assert.ok(m.gold < m.silver && m.silver < m.bronze);
});
