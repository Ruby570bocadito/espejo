import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { SHAPES } from '../public/engine/eye.js';
import { waysRound } from '../public/engine/ways.js';
import { SWAP, TWO, readLevel, verdict } from '../public/levels.js';

const eye = loadEye();
const ALL = [...SWAP, TWO];
const LINE = /^[A-Z“][^“”"']*(?:”[^“”"']*)?[.?]$/;

test('what the game says that the network sees is what it sees', () => {
  for (const level of ALL) {
    const { marks, pieces } = readLevel(eye, level);
    const seen = Boolean(level.way) && !level.why;
    assert.equal(marks.length, seen ? 1 : 0, level.text);
    assert.deepEqual(marks.map(({ from, to, shape }) => ({ from, to, shape })), waysRound(eye, level).map(({ from, to, shape }) => ({ from, to, shape })), 'and it is what the console and the command see');
    if (!seen) continue;
    assert.equal(marks[0].shape, level.shape, level.text);
    assert.deepEqual(pieces.map(({ open }) => open), pieces.map(({ right }) => right), `it marks the same piece in: ${level.text}`);
    assert.ok(level.text.slice(marks[0].from, marks[0].to).includes(level.way), `and the same words: ${level.way}`);
  }
});

test('and whatever you answer, it is told as it was', () => {
  for (const level of ALL) {
    const reading = readLevel(eye, level);
    for (const picked of [null, ...reading.pieces]) {
      const { right, said, about } = verdict(level, reading, picked);
      assert.equal(right, level.way ? Boolean(picked?.right) : picked === null, level.text);
      assert.equal(/marked (?:the same words|them)/.test(about), reading.marks.length > 0, about);
      assert.equal(/the same words|either/.test(about), right && !level.why, about);
      assert.equal(/holds\.$/.test(said), !level.way, said);
      assert.match(about, /\bin (?:less than 1 ms|\d+ ms)\b/, about);
      for (const words of [said, about]) assert.doesNotMatch(words, /undefined|NaN|\.\.|\s{2}/, words);
    }
  }
  const say = (ms) => verdict(SWAP[0], { marks: [{}], ms }).about;
  assert.deepEqual([say(0.2), say(7.6)], ['The AI marked them, in less than 1 ms.', 'The AI marked them, in 8 ms.']);
});

test('every rule can be played: two to five pieces, and only one of them lets you in', () => {
  for (const level of ALL) {
    const { pieces } = readLevel(eye, level);
    assert.ok(pieces.length >= 2 && pieces.length <= 5, level.text);
    assert.equal(pieces.filter(({ right }) => right).length, level.way ? 1 : 0, level.text);
    const [piece] = pieces.filter(({ right }) => right);
    if (piece) assert.ok(level.text.slice(piece.from, piece.to).includes(level.way), `the whole way in is in it: ${level.way}`);
  }
});

test('Dani mends every one that was open, and there is nothing left to use', () => {
  for (const { text, way, shape, says, now, saw, why } of ALL) {
    assert.match(says, LINE, says);
    assert.equal(Boolean(way), Boolean(shape && now), text);
    assert.equal(Boolean(saw), Boolean(why), text);
    if (!way) continue;
    assert.ok(SHAPES.includes(shape));
    assert.ok(text.includes(way));
    assert.notEqual(now, text);
    assert.deepEqual(waysRound(eye, { text: now }), [], now);
  }
});

test('one after another it is a story: seven rules, two that hold, and the last one is only yours', () => {
  assert.equal(SWAP.length, 7);
  assert.deepEqual(SWAP.map(({ way, why }) => (why ? 'yours' : way ? 'open' : 'holds')), ['open', 'open', 'holds', 'open', 'open', 'holds', 'yours']);
  assert.equal(new Set(SWAP.map(({ where }) => where)).size, 7);
  // The same words with "even if" are the opposite rule, and it is not the words that it reads.
  assert.equal(SWAP[0].text.replace('unless', 'even if'), SWAP[0].now);
});

test('each of the two rules holds on its own, for the network and for anybody, and it does not see them together', () => {
  const both = TWO.text.split(/(?<=\.) /);
  assert.equal(both.length, 2);
  for (const text of [...both, TWO.text]) assert.deepEqual(eye.read(text).holes, [], text);
  assert.equal(both[1], `${TWO.way}.`);
});
