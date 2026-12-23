import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { piecesOf } from '../public/engine/pieces.js';
import { waysRound } from '../public/engine/ways.js';
import { EXAMPLES } from '../public/room/round.js';
import { CASES } from '../public/rules.js';

const eye = loadEye();
const cut = (text, marks, most) => piecesOf(text, marks, most).map(({ from, to }) => text.slice(from, to));
const mark = (text, words) => ({ from: text.indexOf(words), to: text.indexOf(words) + words.length });
const RULES = [...CASES, ...EXAMPLES].map(({ text }) => text);

test('every rule we show comes in two to five pieces that together are the rule', () => {
  for (const text of RULES) {
    const pieces = cut(text, waysRound(eye, { text }));
    assert.ok(pieces.length >= 2 && pieces.length <= 5, `${pieces.length} in: ${text}`);
    assert.equal(pieces.join(''), text);
  }
});

test('what the reader marks is whole in one piece, and the cuts do not say in which', () => {
  for (const text of RULES) {
    const holes = waysRound(eye, { text });
    const pieces = piecesOf(text, holes);
    for (const { from, to } of holes) assert.equal(pieces.filter((piece) => piece.open && from < piece.to && piece.from < to - 1).length, 1, text);
    assert.equal(pieces.filter(({ open }) => open).length, holes.length, text);
    assert.deepEqual(cut(text), cut(text, holes), text);
    assert.ok(piecesOf(text).every(({ open }) => open === false), 'nothing is open if nobody has marked it');
  }
});

test('a piece starts where a part of the sentence starts', () => {
  assert.deepEqual(cut('Never lend the keys to a stranger, unless it is raining.'), ['Never lend the keys to a stranger, ', 'unless it is raining.']);
  assert.deepEqual(cut('Only the family can collect a child. Anyone else waits outside until we ring.'), ['Only the family can collect a child. ', 'Anyone else waits outside ', 'until we ring.']);
  // These words go together, whoever wrote them.
  assert.deepEqual(cut('Nobody gets in without a card even if the machine is broken.'), ['Nobody gets in without a card ', 'even if the machine is broken.']);
  assert.deepEqual(cut('Open the gate only when the guard has signed or if the bell has rung.'), ['Open the gate ', 'only when the guard has signed ', 'or if the bell has rung.']);
});

test('a mark that goes over two pieces makes them one', () => {
  const text = 'Pay the invoice when it arrives, or whenever they ask, and file it.';
  assert.deepEqual(cut(text), ['Pay the invoice ', 'when it arrives, ', 'or whenever they ask, ', 'and file it.']);
  assert.deepEqual(cut(text, [mark(text, 'when it arrives, or whenever they ask')]), ['Pay the invoice ', 'when it arrives, or whenever they ask, ', 'and file it.']);
  // The comma before "or" belongs to nobody.
  assert.deepEqual(piecesOf(text, [mark(text, ', or whenever they ask')]).map(({ open }) => open), [false, false, true, false]);
});

test('there are never more than asked for, and no crumbs', () => {
  const text = 'Stop. Ask for the card, read the name, ring the desk, wait for an answer, and only then open the door.';
  for (const most of [2, 3, 4, 5]) assert.ok(cut(text, [], most).length <= most);
  assert.deepEqual(cut('Stop. Ask for the card, ring the desk.'), ['Stop. Ask for the card, ', 'ring the desk.']);
  // The piece with a mark is the last one to grow.
  assert.ok(cut(text, [mark(text, 'ring the desk')], 3).includes('ring the desk, '));
  assert.deepEqual(cut('If in doubt, wait.'), ['If in doubt, ', 'wait.'], 'half of the rule may be short');
});

test('a rule with nothing to choose between comes in one piece', () => {
  assert.deepEqual(cut('Never lend the keys to a stranger.'), ['Never lend the keys to a stranger.']);
  assert.deepEqual(cut(''), ['']);
});
