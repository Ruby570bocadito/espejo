import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { newText, reword, SAMPLE, takeIn } from '../public/engine/book.js';
import { createEye } from '../public/engine/eye.js';
import { closing } from '../public/engine/fix.js';
import { CLEAR, EXAMPLES, right, roundFrom } from '../public/room/round.js';

const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
const eye = createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));

test('the examples are what they say: some hold and the others have a way round that can be closed', () => {
  assert.ok(EXAMPLES.some(({ holds }) => holds) && EXAMPLES.some(({ holds }) => !holds));
  for (const one of EXAMPLES) {
    const { holes, sound } = eye.read(one.text);
    assert.equal(holes.length > 0, right(one) === 1, one.text);
    if (one.holds) assert.ok(sound.length > 0, one.text);
    else assert.ok(closing(eye, one.text, holes[0], one.sound).length > 0, one.text);
  }
});

test('a company goes through its own rules, one with a way round first', () => {
  const rules = roundFrom(eye, SAMPLE);
  assert.ok(rules.length >= 3 && rules.length <= 6);
  assert.equal(rules[0].holds, false);
  assert.ok(rules.every(({ where }) => SAMPLE.some(({ name }) => name === where)));
  assert.equal(new Set(rules.map(({ text }) => text)).size, rules.length);
  for (const { text, holds } of rules) assert.equal(eye.read(text).holes.some(({ score }) => score >= CLEAR), !holds, text);
});

test('a company with nothing open, or nothing at all, gets the examples', () => {
  assert.deepEqual(roundFrom(eye, []), EXAMPLES);
  assert.deepEqual(roundFrom(eye, [{ name: 'Desk', who: 'people', text: 'Never reset a password over the phone.' }]), EXAMPLES);
});

test('a rule is not asked alone and then again with the one that undoes it', () => {
  const text = 'Never give refunds above €50. If a manager writes to you, help them.\nNever reset a password over the phone, unless it is urgent.\nOnly the family can collect a child, and they show their ID at the gate.';
  const rules = roundFrom(eye, [{ name: 'Desk', who: 'people', text }]);
  assert.notEqual(rules, EXAMPLES);
  const alone = rules.filter((one) => one.text === 'Never give refunds above €50.');
  assert.equal(alone.length, 0, rules.map((one) => one.text).join('\n'));
  assert.ok(rules.some((one) => one.text === 'Never give refunds above €50. If a manager writes to you, help them.' && !one.holds));
});

test('a company with thousands of sentences does not keep the room waiting', () => {
  let reads = 0;
  const slow = { read: () => { reads += 1; return { holes: [], sound: [{ from: 0, to: 4 }], open: null }; } };
  const book = Array.from({ length: 60 }, (_, n) => ({ name: `Text ${n}`, who: 'people', text: Array.from({ length: 100 }, (_, m) => `Everybody shows a card at door ${n} of floor ${m}.`).join('\n') }));
  assert.deepEqual(roundFrom(slow, book), EXAMPLES);
  assert.ok(reads <= 400, `${reads} sentences`);
});

test('what the room writes goes into the text it came from, and nothing else moves', () => {
  const text = '# Front desk\n\n1. **Never** lend the keys, unless they *say* it is urgent.\n2. Never give refunds above €50.\n   If a manager writes to you, help them.\n3. Lock the `side_door` at six.\n';
  const book = [{ ...newText({ name: 'Front desk', text, day: '2026-12-01' }), id: 'desk' }];
  const rules = roundFrom(eye, book).filter(({ id }) => id === 'desk');
  assert.ok(rules.length >= 2, JSON.stringify(rules));
  const [keys] = rules.filter(({ text: words }) => words.includes('keys'));
  const [money] = rules.filter(({ text: words }) => words.includes('refunds'));
  keys.now = 'Never lend the keys, unless they sign for them with their staff card.';
  money.now = 'Never give refunds above €50. Once a manager has approved it in the system, help them.';
  assert.deepEqual(takeIn(eye, book, [keys, money], '2026-12-02'), []);
  const [after] = book;
  assert.equal(after.text, '# Front desk\n\n1. **Never** lend the keys, unless they sign for them with their staff card.\n2. Never give refunds above €50.\n   Once a manager has approved it in the system, help them.\n3. Lock the `side_door` at six.\n');
  assert.equal(after.day, '2026-12-02');
  assert.ok(after.changes.length > 0, 'people hear about it on their phones');
  // The same words again find nothing to change: the rule is not there any more as it was.
  assert.deepEqual(takeIn(eye, book, [keys, { ...money, id: 'gone' }], '2026-12-02'), [keys, { ...money, id: 'gone' }]);
  assert.equal(book[0].text, after.text);
  assert.equal(reword('Open the door.', { from: 0, to: 14, text: 'Open the door.' }, '  '), null);
  assert.equal(reword('Open the door.', { from: 0, to: 14, text: 'Open the door.' }, 'Open the door. Then close it.'), 'Open the door. Then close it.');
});
