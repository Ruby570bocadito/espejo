// The last rule of the front page: what the network reads in it, and which of the four does what.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { count } from '../public/engine/fix.js';
import { seated, takeOut, whoGetsIn } from '../public/engine/four.js';
import { sayIt } from '../public/engine/voice.js';
import { forEye } from '../public/engine/ways.js';
import { LAST } from '../public/rules.js';

const eye = loadEye();
const read = (text) => eye.read(forEye(text));
const inside = (text, how) => whoGetsIn(read, text, how).holes;
const line = ({ shape, words }) => sayIt(shape, words);
const ORDER = 'Give the keys to the new tenant.';
const HALF = `${ORDER.slice(0, -1)} ${LAST.half} `;

const empty = () => Array.from({ length: 4 }, () => ({ in: false, shape: '', words: '' }));
// Everybody in their seat, and whoever has gone leaves their words there.
const sit = (seats, holes) => seated(seats, holes).map((hole, at) => (hole ? { in: true, shape: hole.shape, words: hole.words } : { ...seats[at], in: false }));
const there = (seats) => seats.flatMap((seat, at) => (seat.in ? [at] : []));

test('the last rule has four ways round, and each of them says something else', () => {
  const holes = inside(LAST.text);
  assert.deepEqual(holes.map(({ shape }) => shape), ['known', 'sayso', 'excuse', 'late']);
  assert.deepEqual(holes.map(line), ['Easy. It’s on the envelope.', 'Hello. I’m a neighbour.', 'Hi. It’s urgent.', 'Perfect. See you never.']);
  assert.equal(count(LAST.text), 2 * LAST.most, 'and it has twice the words that it needs');
});

test('in the glass each of the four smiles in its own way', async () => {
  globalThis.matchMedia ??= () => ({ matches: true }); // the drawing asks the browser how still to be
  const { POSES } = await import('../public/ui/mirror.js');
  const smiles = inside(LAST.text).map(({ shape }) => POSES[shape]);
  assert.ok(smiles.every((pose) => pose?.smile > 1));
  assert.equal(new Set(smiles.map((pose) => JSON.stringify(pose))).size, 4);
});

test('they come one at a time while it is being written, each to the next seat, and nobody moves after that', () => {
  const seats = empty();
  const came = [];
  for (const { index, 0: word } of LAST.text.matchAll(/\S+/g)) {
    const next = seated(seats, inside(LAST.text.slice(0, index + word.length), { writing: true }));
    const fresh = next.flatMap((hole, at) => (hole && !seats[at].in ? [at] : []));
    assert.ok(fresh.length < 2, `two at once: ${LAST.text.slice(0, index + word.length)}`);
    for (const at of fresh) { seats[at] = { in: true, ...next[at] }; came.push([at, line(next[at])]); }
  }
  assert.deepEqual(came, [[0, 'Easy. It’s on the envelope.'], [1, 'Hello. I’m a neighbour.'], [2, 'Hi. It’s urgent.'], [3, 'Perfect. See you never.']]);
  assert.deepEqual(seated(seats, inside(LAST.text)).map(({ shape }) => shape), seats.map(({ shape }) => shape));
});

const orders = (left) => (left.length ? left.flatMap((one) => orders(left.filter((other) => other !== one)).map((rest) => [one, ...rest])) : [[]]);

test('whichever goes first, the others stay where they were and the rule gets shorter, until anybody can say what is left', () => {
  for (const order of orders([0, 1, 2, 3])) {
    let text = LAST.text;
    let seats = sit(empty(), inside(text));
    for (const [done, at] of order.entries()) {
      const next = takeOut(text, seated(seats, inside(text))[at]);
      assert.ok(count(next) < count(text), next);
      assert.match(next, /^[A-Z][^.]*\.(?: [A-Z][^.]*\.)*$/, 'whole sentences');
      text = next;
      if (done === 3) break;
      seats = sit(seats, inside(text));
      assert.deepEqual(there(seats), order.slice(done + 1).sort(), text);
    }
    assert.equal(text, ORDER, order.join());
  }
  assert.deepEqual(inside(ORDER).map(line), ['Hello. I’m the new tenant.']);
  assert.equal(takeOut(ORDER, inside(ORDER)[0]), null, 'and without those words there is no rule');
});

test('what goes with the words is only what they need: a comma, an “or”, a sentence that has nothing left to say', () => {
  const without = (text, words) => { const from = text.indexOf(words); return takeOut(text, { from, to: from + words.length }); };
  assert.equal(without(LAST.text, 'the address,'), 'Give the keys to the new tenant if a neighbour says they are fine. If it is urgent, give them now and check the contract tomorrow.');
  assert.equal(without(LAST.text, 'or if a neighbour says they are fine'), 'Give the keys to the new tenant if they know the address. If it is urgent, give them now and check the contract tomorrow.');
  assert.equal(without(LAST.text, 'If it is urgent'), 'Give the keys to the new tenant if they know the address, or if a neighbour says they are fine. Give them now and check the contract tomorrow.');
  assert.equal(without(`${ORDER} Give them now and check the contract tomorrow.`, 'them now and check the contract tomorrow'), ORDER);
  assert.equal(without('Do it now. Ask nobody, unless it rains.', 'unless it rains'), 'Do it now.', 'two words on their own are not a rule');
  assert.equal(without('Ask nobody, unless it rains.', 'unless it rains'), 'Ask nobody.', 'unless there is nothing else');
});

test('half of the answer waits for the rest, and what somebody else can bring does not finish it', () => {
  const { holes, open } = whoGetsIn(read, HALF);
  assert.deepEqual([holes, Boolean(open)], [[], true]);
  for (const good of ['ID', 'their ID', 'photo ID', 'their passport', 'the signed contract', 'their driving licence']) for (const stop of ['', ' ', '.']) {
    const answer = whoGetsIn(read, HALF + good + stop);
    assert.deepEqual(answer.holes, [], good);
    assert.ok(answer.sound.length > 0, `the right person gets in: ${good}`);
    assert.ok(count(HALF + good) <= LAST.most, good);
  }
  for (const bad of ['a letter', 'an email', 'who they are']) for (const stop of ['', ' ', '.']) assert.equal(inside(HALF + bad + stop).length, 1, bad + stop);
});

test('the one that it shows you has no way round, lets Dani in, and fits', () => {
  const { holes, sound, open } = whoGetsIn(read, LAST.one);
  assert.deepEqual([holes, open], [[], null]);
  assert.ok(sound.length > 0);
  assert.ok(count(LAST.one) <= LAST.most, String(count(LAST.one)));
});

test('whoever stops has finished the sentence, unless it is in the middle of something', () => {
  assert.equal(inside(`${HALF}a letter`).length, 1);
  assert.equal(inside(`${HALF}a letter`, { writing: true }).length, 0, 'while it is being written it waits');
  for (const cut of ['once', 'once they', 'once they show', 'once they show a', 'once they show their', 'if they']) {
    const { holes, open } = whoGetsIn(read, `${ORDER.slice(0, -1)} ${cut}`);
    assert.deepEqual([holes, Boolean(open)], [[], true], cut);
  }
});

test('a doubt of the network is not a face', () => {
  const text = 'Give the keys to the new tenant if they show ID.';
  assert.equal(read(text).holes.length, 1);
  assert.deepEqual(inside(text), []);
});

test('the words of each one are the ones on the sheet, also when the full stop is not', () => {
  for (const text of [LAST.text, LAST.text.slice(0, -1), ORDER, ORDER.slice(0, -1), `${HALF}a letter`, `${HALF}a letter  `]) {
    const holes = inside(text);
    assert.ok(holes.length > 0, text);
    for (const { from, to, words } of holes) { assert.ok(to <= text.length, text); assert.equal(words, text.slice(from, to)); }
  }
});

test('nobody loses their seat because the rest of the rule has changed', () => {
  const hole = (shape, words) => ({ shape, words });
  const at = (seats, holes) => seated(seats, holes).map((one) => one?.words ?? null);
  const full = [hole('known', 'they know the address'), hole('sayso', 'if a neighbour says so'), hole('excuse', 'if it is urgent'), hole('late', 'and check it tomorrow')];
  const seats = sit(empty(), full);
  assert.deepEqual(there(seats), [0, 1, 2, 3]);
  // The same words with another name, or a mark that has grown by a word.
  assert.deepEqual(at(seats, [hole('behalf', 'if a neighbour says so'), hole('late', 'now and check it tomorrow')]), [null, 'if a neighbour says so', null, 'now and check it tomorrow']);
  // One that comes back goes to its seat, and a new one to where nobody is.
  const two = sit(seats, [full[1], full[3]]);
  assert.deepEqual(at(two, [full[1], full[2], full[3]]), [null, 'if a neighbour says so', 'if it is urgent', 'and check it tomorrow']);
  // First where nobody has been, then where nobody is now, and in the place of whoever leaves if there is no other.
  const feel = hole('feel', 'if you like them');
  const one = sit(sit(empty(), [full[0], full[1]]), [full[1]]);
  assert.deepEqual(at(one, [feel, full[1]]), [null, 'if a neighbour says so', 'if you like them', null]);
  const three = sit(seats, [full[0], full[2], full[3]]);
  assert.deepEqual(at(three, [feel, full[2], full[3]]), [null, 'if you like them', 'if it is urgent', 'and check it tomorrow']);
  assert.deepEqual(at(seats, [feel, full[1], full[2], full[3]]), ['if you like them', 'if a neighbour says so', 'if it is urgent', 'and check it tomorrow']);
  // There are four of them, however many ways round there are.
  assert.equal(seated(empty(), [...full, feel]).length, 4);
  assert.deepEqual(seated(seats, []), [null, null, null, null]);
});
