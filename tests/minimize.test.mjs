import test from 'node:test';
import assert from 'node:assert/strict';
import { minimize } from '../src/minimize.mjs';

test('keeps required actions in order without mutating input', async () => {
  const input = Object.freeze(['a','b','c','d']);
  assert.deepEqual(await minimize(input, async s => s.includes('b') && s.includes('d')), ['b','d']);
});
test('revisits earlier steps when a dependency disappears', async () => {
  assert.deepEqual(await minimize([1,2], async s => !s.includes(2)), []);
});
test('keeps all actions if no deletion reproduces', async () => {
  assert.deepEqual(await minimize([1,2], async () => false), [1,2]);
});
