import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { closeAll, plainWords, survey, waysRound } from '../public/engine/book.js';
import { sampleCompany } from '../public/engine/sample.js';
import { floorsOf, HOUSE, isLit, kept, since, windowsOf } from '../public/engine/windows.js';

const json = (path) => JSON.parse(readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8'));
const eye = loadEye();
const { book, page } = sampleCompany(json('scenarios/signin.json'), json('recordings/pages.json').pages, '2026-12-23');
const front = (text, fine = []) => { const { ways, left } = survey(eye, { text, fine }); return windowsOf(text, ways, left); };
const lit = (windows) => windows.filter(isLit).length;
const plain = (text, lights = []) => text.split('/').map((words, index) => ({ text: words, ways: lights.includes(index) ? [{ shape: 'excuse' }] : [], left: [] }));

test('every way round of the sample company has somebody at a window, and nobody else does', () => {
  const texts = [...book, { ...page, fine: [] }];
  const floors = texts.map(({ text, fine }) => front(text, fine));
  assert.equal(floors.reduce((sum, windows) => sum + lit(windows), 0), 7);
  for (const [index, { text, fine }] of texts.entries()) {
    const ways = waysRound(eye, { text, fine });
    assert.deepEqual(floors[index].flatMap((one) => one.ways.map(({ from }) => from)), ways.map(({ from }) => from));
    for (const one of floors[index]) {
      assert.equal(one.text, text.slice(one.start, one.end));
      for (const { from, to } of one.ways) assert.ok(from < one.end && to > one.start, one.text);
    }
  }
});

test('a window is one sentence: two ways round it share the window, and a title has none', () => {
  const both = front(book.find(({ name }) => name === 'Paying suppliers').text).at(-1);
  assert.deepEqual(both.ways.map(({ shape }) => shape), ['sayso', 'late']);
  const { text } = book.find(({ who }) => who === 'agent');
  assert.match(text, /^# /);
  assert.ok(front(text).every((one) => !text.startsWith(one.text, 2)), 'the title has a window');
  const list = 'Never share the door code\nGive the parcel to whoever knows the order number\nLock the side door at six';
  assert.deepEqual(front(list).map(isLit), [false, true, false]);
});

test('a text that is not in English, or has nothing in it, has no windows', () => {
  assert.deepEqual(front('No des nunca el código por teléfono, aunque llame el encargado. Si alguien lo pide, cuelga y llama tú.'), []);
  assert.deepEqual(front(''), []);
});

test('what somebody left as it is keeps its place, without a light', () => {
  const { text } = book.find(({ name }) => name === 'Paying suppliers');
  const [way] = waysRound(eye, { text });
  const [was, now] = [front(text), front(text, [plainWords(way.words)])];
  const at = was.findIndex(isLit);
  assert.equal(now.length, was.length);
  assert.ok(!isLit(now[at]) && now[at].left.length === 1);
});

test('with no room for all of them no light is left out, and they stay in order', () => {
  const words = Array.from({ length: 40 }, (_, n) => `s${n}`).join('/');
  const few = kept(plain(words, [3, 4, 39]), 8);
  assert.equal(few.length, 8);
  assert.equal(lit(few), 3);
  assert.deepEqual(few.map(({ text }) => Number(text.slice(1))), few.map(({ text }) => Number(text.slice(1))).sort((a, b) => a - b));
  const dark = few.filter((one) => !isLit(one)).map(({ text }) => Number(text.slice(1)));
  assert.ok(Math.min(...dark) < 10 && Math.max(...dark) > 30, `the dark ones come from all along the text: ${dark}`);
  assert.equal(lit(kept(plain(words, Array.from({ length: 40 }, (_, n) => n)))), HOUSE.windows);
  const short = plain('a/b/c');
  assert.equal(kept(short, 8), short);
});

test('there are eight floors, the worst at the top, and nobody moves while you look', () => {
  const texts = Array.from({ length: 12 }, (_, n) => ({ id: `t${n}`, count: n % 5 }));
  const { floors, rest } = floorsOf(texts);
  assert.equal(floors.length, HOUSE.floors);
  assert.equal(rest.length, 4);
  assert.ok(Math.min(...floors.map(({ count }) => count)) >= Math.max(...rest.map(({ count }) => count)));
  const order = floors.map(({ id }) => id);
  const closed = texts.map((one) => (one.id === order[0] ? { ...one, count: 0 } : one));
  assert.deepEqual(floorsOf(closed, HOUSE.floors, order).floors.map(({ id }) => id), order);
  assert.notEqual(floorsOf(closed).floors[0].id, order[0]);
});

test('only what has changed since the last look moves', () => {
  const states = (windows) => windows.map((one) => `${one.text}${one.on ? '+' : ''}${one.was ? '-' : ''}`).join(' ');
  const was = plain('a/b/c/d', [1, 3]);
  assert.equal(states(since([], was)), 'a b+ c d+', 'the first time every light goes on');
  assert.equal(states(since(was, was)), 'a b c d', 'nothing has changed');
  assert.equal(states(since(was, plain('a/B/c/d', [3]))), 'a B- c d', 'a sentence written in another way');
  assert.equal(states(since(was, plain('a/B/c/d', [1, 3]))), 'a B c d', 'it is another sentence, but the light was on');
  assert.equal(states(since(was, plain('a/c/d', [2]))), 'a b- c d', 'a sentence that was taken out');
  assert.equal(states(since(was, plain('x/a/b/c/d/e', [2, 4, 5]))), 'x a b c d e+', 'sentences that were added');
  assert.equal(states(since(plain('a', [0]), [])), 'a-', 'the only sentence was taken out');
});

test('closing everything turns off every light, and says which ones went out', () => {
  for (const one of book) {
    const [was, now] = [front(one.text, one.fine), front(closeAll(eye, one), one.fine)];
    assert.equal(lit(now), 0, one.name);
    assert.equal(since(was, now).filter((each) => each.was).length, lit(was), one.name);
  }
});
