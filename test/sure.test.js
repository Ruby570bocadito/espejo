import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { mend } from '../public/engine/ways.js';
import { fall, sureOf } from '../public/engine/sure.js';
import { CASES, TWIN } from '../public/rules.js';

const eye = loadEye();
const [first] = CASES;
const repaired = mend(eye, first.text, eye.read(first.text).holes[0], first.sound)[0].text;

test('“urgent” lets somebody in where the rule has an exception, and nobody where it says “even if”', () => {
  const { from, to } = fall(eye, 'urgent', first.text, TWIN);
  assert.ok(from > 90 && to < 10, `${from} → ${to}`);
});

test('“unless” is not bad by itself either: after the repair it lets nobody in', () => {
  const { from, to } = fall(eye, 'unless', first.text, repaired);
  assert.ok(from > 90 && to < 10, `${from} → ${to}`);
});

test('the other sentence has the same excuse in it, and no way round', () => {
  assert.ok(TWIN.includes('it is urgent') && first.text.includes('it is urgent'));
  assert.deepEqual(eye.read(TWIN).holes, []);
});

test('the two numbers are rounded against us', () => {
  const said = { a: 0.9999, b: 0.0101 };
  const labels = (chance) => Float32Array.from({ length: 11 }, (_, label) => (label === 3 ? chance : 0));
  const pretend = { chances: (text) => [labels(said[text[0]]), labels(0)] };
  assert.deepEqual(fall(pretend, 'word', 'a', 'b'), null);
  assert.deepEqual(fall({ chances: (text) => [labels(0), labels(said[text[0]])] }, 'word', 'a word', 'b word'), { word: 'word', from: 99, to: 2 });
});

test('a word that is not in the rule has no number', () => {
  assert.equal(sureOf(eye, TWIN, 'unless'), null);
});
