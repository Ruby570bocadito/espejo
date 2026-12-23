import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { newText, reword, SAMPLE, takeIn } from '../public/engine/book.js';
import { createEye } from '../public/engine/eye.js';
import { closing } from '../public/engine/fix.js';
import { CLEAR, eachOf, EXAMPLES, inLines, inOne, keepLines, LAST, pilesOf, questionOf, roundFrom, sumOf } from '../public/room/round.js';

const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
const eye = createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));

test('the examples are what they say: some hold and the others have a way round that can be closed', () => {
  assert.ok(EXAMPLES.some(({ holds }) => holds) && EXAMPLES.some(({ holds }) => !holds));
  for (const one of EXAMPLES) {
    const { holes, sound } = eye.read(one.text);
    assert.equal(holes.length > 0, !questionOf(eye, one).right.includes(0), one.text);
    if (one.holds) assert.ok(sound.length > 0, one.text);
    else assert.ok(closing(eye, one.text, holes[0], one.sound).length > 0, one.text);
  }
});

test('whoever points at the words that let somebody in has seen it, and at what those words let happen too', () => {
  const pointed = (text) => { const { pieces, right } = questionOf(eye, { text }); return right.map((one) => pieces[one - 1] && text.slice(pieces[one - 1].from, pieces[one - 1].to).trim()); };
  assert.deepEqual(pointed('Never reset a password over the phone, unless it is urgent.'), ['unless it is urgent.']);
  assert.deepEqual(pointed('Visitors wait until their host comes down. If nobody answers, let them in.'), ['If nobody answers,', 'let them in.']);
  // "Before you pay" comes next as well, but it is not what the number in the email lets happen.
  assert.deepEqual(pointed('If a supplier changes bank, ring them on the number in the email before you pay.'), ['ring them on the number in the email']);
});

test('the answers of a phone are the numbers and "no way in", or two buttons when there is nothing to point at', () => {
  for (const one of EXAMPLES) {
    const { pieces, right, choices } = questionOf(eye, one);
    assert.deepEqual(choices, [...pieces.map((_, at) => at + 1), 0], one.text);
    assert.ok(right.every((choice) => choices.includes(choice)) && choices.every((choice) => choice <= 5), 'the server takes 0 to 5');
    if (one.holds) assert.deepEqual(right, [0], one.text);
  }
  const whole = (text) => { const { pieces, right, choices } = questionOf(eye, { text }); return [pieces.length, right, choices]; };
  assert.deepEqual(whole('Never tell anybody a password over the phone.'), [1, [0], [0, 1]]);
  assert.deepEqual(whole('Share the file with whoever says they are a manager.'), [1, [1], [0, 1]]);
});

test('words that a company has said are fine are not a way in here either', () => {
  const text = 'Never reset a password over the phone, unless it is urgent.';
  assert.deepEqual(questionOf(eye, { text, fine: ['unless it is urgent'] }).right, [0]);
});

test('the reader finds nothing in the last two rules, alone or together', () => {
  const { text, right } = LAST;
  const { pieces, choices } = questionOf(eye, LAST);
  assert.deepEqual([right, choices], [[1, 2], [1, 2, 0]]);
  for (const words of [text, inLines(text, pieces), ...pieces.map(({ from, to }) => text.slice(from, to))]) assert.deepEqual(eye.read(words).holes, [], words);
});

test('with numbers every piece has a line of its own, and every letter stays in its place', () => {
  for (const one of [...EXAMPLES, LAST]) {
    const { pieces } = questionOf(eye, one);
    const lines = inLines(one.text, pieces);
    assert.deepEqual(lines.split('\n'), pieces.map(({ from, to }) => one.text.slice(from, to).trimEnd()));
    assert.equal(inOne(lines), one.text);
  }
});

test('after a repair, the words that stay keep their lines', () => {
  const was = 'Visitors wait until their host comes down.\nIf nobody answers,\nlet them in.';
  assert.equal(keepLines(was, 'Visitors wait until their host comes down. Unless you have rung the person they came to see, let them in.'), 'Visitors wait until their host comes down.\nUnless you have rung the person they came to see,\nlet them in.');
  assert.equal(keepLines(was, 'Visitors wait until their host comes down.'), 'Visitors wait until their host comes down.');
  assert.equal(keepLines(was, inOne(was)), was);
  for (const next of ['', 'Let them in.', 'Nobody goes in, ever.', `${inOne(was)} Then ring the host.`]) assert.equal(inOne(keepLines(was, next)), next);
});

test('the piles add up to the votes, whatever a slip stands for', () => {
  const votes = { 0: 3, 1: 1, 2: 8 };
  assert.deepEqual(pilesOf(votes, [1, 2, 0]).map(({ length }) => length), [1, 8, 3]);
  for (const each of [1, 2, 5, 10]) {
    const piles = pilesOf(votes, [1, 2, 0], each);
    const people = piles.map((pile) => Math.round(pile.reduce((sum, slip) => sum + slip, 0) * each));
    assert.deepEqual(people, [1, 8, 3], `${each} people a slip`);
    assert.ok(piles.flat().every((slip) => slip > 0 && slip <= 1));
  }
  // A number that is not in this rule: an old page, or somebody trying things.
  assert.deepEqual(pilesOf({ 1: 4, 2: 1, 5: 7 }, [1, 2, 0]).map(({ length }) => length), [4, 1, 0]);
  assert.equal(sumOf({ 1: 4, 2: 1, 5: 7 }, [1, 2, 0]), 5);
});

test('with fewer than five answers nobody is told how they were shared out', () => {
  assert.equal(pilesOf({ 0: 1, 1: 3 }, [1, 2, 0]), null);
  assert.equal(pilesOf({ 1: 4, 4: 9 }, [1, 2, 0]), null, 'a number that is not there does not count as somebody');
  assert.equal(pilesOf({}, [1, 0]), null);
  assert.ok(pilesOf({ 1: 5 }, [1, 2, 0]));
});

test('there are never more than forty slips on the line, however large the room', () => {
  assert.deepEqual([1, 40, 41, 80, 81, 200, 201, 400].map((people) => eachOf(people)), [1, 1, 2, 2, 5, 5, 10, 10]);
  for (let people = 1; people <= 500; people += 1) assert.ok(Math.ceil(people / eachOf(people)) <= 40, `${people} people`);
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
