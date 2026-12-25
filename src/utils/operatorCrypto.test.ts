import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeOperatorAccessKey,
  isValidOperatorUsername,
  normalizeOperatorUsername,
} from './operatorCrypto.ts';

test('normalizeOperatorUsername normalizes accents, spaces, and case', () => {
  assert.equal(normalizeOperatorUsername('  Carlos Pérez  '), 'carlos.perez');
  assert.equal(normalizeOperatorUsername('María_López-01!'), 'maria_lopez-01');
  assert.equal(normalizeOperatorUsername(''), '');
});

test('isValidOperatorUsername enforces 3-64 safe characters', () => {
  assert.equal(isValidOperatorUsername('carlos.vera'), true);
  assert.equal(isValidOperatorUsername('op_1'), true);
  assert.equal(isValidOperatorUsername('ab'), false);
  assert.equal(isValidOperatorUsername('bad user'), false);
  assert.equal(isValidOperatorUsername('bad@user'), false);
});

test('computeOperatorAccessKey produces deterministic 64-char SHA-256 hex digest', async () => {
  const key1 = await computeOperatorAccessKey('Carlos.Vera', 'ISS2026');
  const key2 = await computeOperatorAccessKey('  carlos.vera ', 'ISS2026 ');
  const keyDifferentPass = await computeOperatorAccessKey('carlos.vera', 'ISS2027');
  const keyDifferentUser = await computeOperatorAccessKey('ana.lopez', 'ISS2026');

  assert.match(key1, /^[a-f0-9]{64}$/);
  assert.equal(key1, key2);
  assert.notEqual(key1, keyDifferentPass);
  assert.notEqual(key1, keyDifferentUser);
});
