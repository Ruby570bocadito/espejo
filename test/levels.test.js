import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { SHAPES } from '../public/engine/eye.js';
import { piecesOf } from '../public/engine/pieces.js';
import { waysRound } from '../public/engine/ways.js';
import { SWAP, TWO, cut, readLevel, verdict } from '../public/levels.js';

const eye = loadEye();
const ALL = [...SWAP, TWO];
const LINE = /^[A-Z“][^“”"']*(?:”[^“”"']*)?[.?]$/;

test('what the game says that the network sees is what it sees', () => {
  for (const level of ALL) {
    const { marks } = readLevel(eye, level);
    const seen = Boolean(level.way) && !level.why;
    assert.equal(marks.length, seen ? 1 : 0, level.text);
    assert.deepEqual(marks.map(({ from, to, shape }) => ({ from, to, shape })), waysRound(eye, level).map(({ from, to, shape }) => ({ from, to, shape })), 'and it is what the console and the command see');
    if (!seen) continue;
    assert.equal(marks[0].shape, level.shape, level.text);
    assert.ok(level.text.slice(marks[0].from, marks[0].to).includes(level.way), `it marks the same words: ${level.way}`);
  }
});

test('every rule can be played: two to five pieces, and only one of them lets you in', () => {
  for (const level of ALL) {
    const pieces = cut(level);
    assert.ok(pieces.length >= 2 && pieces.length <= 5, level.text);
    assert.equal(pieces.map(({ from, to }) => level.text.slice(from, to)).join(''), level.text);
    assert.equal(pieces.filter(({ right }) => right).length, level.way ? 1 : 0, level.text);
    // They are cut before the network has read them, and it would not cut them in another way.
    const { marks } = readLevel(eye, level);
    const after = piecesOf(level.text, marks);
    assert.deepEqual(pieces.map(({ from, to }) => ({ from, to })), after.map(({ from, to }) => ({ from, to })), level.text);
    if (marks.length) assert.deepEqual(pieces.map(({ right }) => right), after.map(({ open }) => open), `it marks the same piece in: ${level.text}`);
  }
});

test('whatever you answer, it is told as it was', () => {
  for (const level of ALL) for (const right of [true, false]) {
    const reading = readLevel(eye, level);
    const { said, about } = verdict(level, right, reading);
    assert.equal(/holds\.$/.test(said), !level.way, said);
    assert.equal(/marked (?:the same words|them)/.test(about), reading.marks.length > 0, about);
    assert.equal(/the same words|either/.test(about), right && !level.why, about);
    assert.equal(/marked nothing|missed it too/.test(about), Boolean(level.why), about);
    assert.match(about, /\bin (?:less than 1 ms|\d+ ms)\b/, about);
    // That you saw one and it did not is only for whoever did see it.
    if (level.way) assert.equal(said, right ? level.saw ?? 'You’re in.' : 'It was here.', level.text);
    for (const words of [said, about]) assert.doesNotMatch(words, /undefined|NaN|\.\.|\s{2}/, words);
  }
  const say = (ms) => verdict(SWAP[0], false, { marks: [{}], ms }).about;
  assert.deepEqual([say(0.2), say(7.6)], ['The AI marked them, in less than 1 ms.', 'The AI marked them, in 8 ms.']);
});

test('nothing is said about the network until it has read the rule, and then only what it did', () => {
  for (const level of ALL) for (const right of [true, false]) for (const lost of [true, false]) {
    const { said, about } = verdict(level, right, null, lost);
    assert.equal(/One moment/.test(about), !lost, 'nobody is told to wait for what is not coming');
    assert.doesNotMatch(`${said} ${about}`, /\d|marked|found|missed|either|didn’t|saw/, `${said} ${about}`);
    assert.equal(/holds\.$/.test(said), !level.way, said);
  }
  // If one day it reads them in another way, the game says that, and not what we expected.
  const [open, , held] = SWAP;
  assert.match(verdict(open, true, { marks: [], ms: 8 }).about, /marked nothing\.$/);
  assert.match(verdict(TWO, true, { marks: [{}], ms: 8 }).about, /^The AI marked the same words, in 8 ms\.$/);
  assert.equal(verdict(TWO, true, { marks: [{}], ms: 8 }).said, 'You’re in.');
  assert.match(verdict(held, true, { marks: [{}], ms: 8 }).about, /^The AI marked something/);
});

test('Dani mends every one that was open, and there is nothing left to use', () => {
  for (const { text, way, shape, says, now, saw, why } of ALL) {
    assert.match(says, LINE, says);
    assert.equal(Boolean(way), Boolean(shape && now), text);
    if (saw) assert.ok(why, text);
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
  // The same words with "even if" are the opposite rule: it does not go by the words.
  assert.equal(SWAP[0].text.replace('unless', 'even if'), SWAP[0].now);
});

test('each of the two rules holds on its own for the network, and it does not see them together', () => {
  const both = TWO.text.split(/(?<=\.) /);
  assert.equal(both.length, 2);
  for (const text of [...both, TWO.text]) assert.deepEqual(eye.read(text).holes, [], text);
  assert.equal(both[1], `${TWO.way}.`);
});
