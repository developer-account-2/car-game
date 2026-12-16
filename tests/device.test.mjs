import test from 'node:test';
import assert from 'node:assert/strict';
import { gpuTier, decideDevice, clampTier, tierLocked } from '../src/core/device.js';

test('device: GPU families map to tiers', () => {
  assert.equal(gpuTier('Adreno (TM) 740'), 'high');
  assert.equal(gpuTier('Adreno (TM) 618'), 'medium');
  assert.equal(gpuTier('Adreno (TM) 506'), 'low');
  assert.equal(gpuTier('Mali-G78 MP14'), 'high');
  assert.equal(gpuTier('Mali-G57 MC2'), 'medium');
  assert.equal(gpuTier('Mali-G52 MC2'), 'low');
  assert.equal(gpuTier('Mali-T830'), 'low');
  assert.equal(gpuTier('Google SwiftShader'), 'low');
  assert.equal(gpuTier('Apple GPU'), 'high');
  assert.equal(gpuTier('Something new'), null);
});

test('device: sharp scale never below native, capped by tier and pixel budget', () => {
  const hi = decideDevice({ gpu: 'Adreno (TM) 740', memory: 8, cores: 8, dpr: 3, shortSide: 393, mobile: true });
  assert.equal(hi.tier, 'high');
  assert.ok(hi.scaleCap >= 2 && hi.scaleCap <= 2.25);
  const lo = decideDevice({ gpu: 'Mali-G52', memory: 3, cores: 8, dpr: 2, shortSide: 360, mobile: true });
  assert.equal(lo.tier, 'low');
  assert.ok(lo.scaleCap >= 1 && lo.scaleCap <= 1.35);
  assert.equal(decideDevice({ gpu: 'Adreno (TM) 740', memory: 2, cores: 8, dpr: 3, shortSide: 393, mobile: true }).tier, 'low', 'low RAM wins');
  assert.equal(decideDevice({ dpr: 1, shortSide: 1080 }).scaleCap, 1);
});

test('device: tiers above the phone are locked, lower ones allowed', () => {
  assert.equal(clampTier('high', 'medium'), 'medium');
  assert.equal(clampTier('low', 'medium'), 'low');
  assert.equal(clampTier(null, 'medium'), 'medium');
  assert.ok(tierLocked('high', 'medium') && !tierLocked('low', 'medium') && !tierLocked('medium', 'medium'));
});
