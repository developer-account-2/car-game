import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BotRun, BOTS, OfflineDragNet, validName } from '../src/net/dragNet.js';
import { DragSlip, STRIP } from '../src/modes/drag.js';

test('bots run the quarter mile close to their target ET', () => {
  for (const b of BOTS) {
    const r = new BotRun(b, () => 0.5);
    let t = 0;
    while (r.at(t).d < STRIP.quarter && t < 60) t += 0.001;
    assert.ok(Math.abs(t - (b.et + r.reaction)) < 0.05, `${b.name}: ${t.toFixed(2)}`);
  }
});

test('drag slip: jump start, reaction, splits and trap', () => {
  const s = new DragSlip();
  s.update(-0.2, 0, 0, 0.8);
  assert.ok(s.jump);
  s.reset();
  let d = 0;
  let v = 0;
  for (let t = 0; t < 20; t += 0.01) {
    const thr = t > 0.25 ? 1 : 0;
    if (thr) v += 8 * 0.01;
    d += v * 0.01;
    s.update(t, d, v, thr);
  }
  assert.ok(Math.abs(s.rt - 0.25) < 0.02);
  assert.ok(s.sixty < s.eighth && s.eighth < s.et);
  assert.ok(s.trap > 200 && s.trap < 330);
});

test('names: 3-16 letters, digits or underscore', async () => {
  assert.ok(validName('Sufi_99'));
  assert.ok(!validName('ab'));
  assert.ok(!validName('bad name'));
  const mem = new Map();
  const net = new OfflineDragNet({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  await net.setName('Racer1');
  assert.equal(mem.get('solacebay.drag.name'), 'Racer1');
  assert.equal((await net.search('legend')).length, 1);
  await assert.rejects(net.setName('x'));
});
