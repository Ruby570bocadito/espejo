import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { leftAs } from '../public/engine/yours.js';

const eye = loadEye();
const holeIn = (text) => eye.read(text).holes[0];

test('what somebody leaves as it is stays fine in that sentence, wherever it is written', () => {
  const rule = 'Never deploy on a Friday, unless the CEO asks.';
  const longer = `We are a small team. ${rule} Have a good weekend.`;
  assert.equal(leftAs(rule, holeIn(rule)), leftAs(longer, holeIn(longer)));
});

test('the same words in another sentence are not fine', () => {
  const [one, other] = ['Never deploy on a Friday, unless the CEO asks.', 'Never pay in cash, unless the CEO asks.'];
  assert.ok(holeIn(one) && holeIn(other));
  assert.notEqual(leftAs(one, holeIn(one)), leftAs(other, holeIn(other)));
});

test('a list from before, with only the words, keeps nothing quiet', () => {
  const rule = 'Never reset a password over the phone, unless it is urgent.';
  assert.ok(!['unless it is urgent', rule.toLowerCase()].includes(leftAs(rule, holeIn(rule))));
});
