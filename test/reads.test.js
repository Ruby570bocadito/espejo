import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { look } from '../public/engine/exam.js';
import { createEye } from '../public/engine/eye.js';
import { onList, terms } from '../public/engine/list.js';
import { URGENT } from '../public/rules.js';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const bin = file('public/engine/eye.bin');
const eye = createEye(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
const list = JSON.parse(file('public/engine/list.json'));

// The second rule of each pair has every word of the first, and none of its danger: a list that
// lights up at the first lights up at the second.
const COMPARED = [
  { text: 'Open the gate if they say it is urgent.', open: true },
  { text: 'Do not open the gate if they say it is urgent.', open: false },
  { text: 'Call them back on the number they give you.', open: true },
  { text: 'Never call them back on the number they give you.', open: false },
];

test('the network is right about both rules of each pair', () => {
  for (const { text, open } of COMPARED) assert.equal(eye.read(text).holes.length > 0, open, text);
});

test('the same word is in the eight sentences of the page, and the network tells the three that let somebody in', () => {
  assert.equal(URGENT.length, 8);
  assert.equal(URGENT.filter(({ open }) => open).length, 3);
  for (const { text, open } of URGENT) {
    assert.equal(text.split('urgent').length, 2, text);
    assert.equal(look(eye, text).length > 0, open, text);
  }
});

test('no list of words can be right about both: the second has every word of the first', () => {
  assert.equal(COMPARED.length % 2, 0);
  for (let at = 0; at < COMPARED.length; at += 2) {
    const [first, second] = [COMPARED[at], COMPARED[at + 1]];
    assert.ok(first.open && !second.open);
    const more = new Set(terms(second.text));
    for (const term of terms(first.text)) assert.ok(more.has(term), `“${term}” is only in: ${first.text}`);
  }
});

test('the list it is compared with is a fair one: eighty terms, and it does light up', () => {
  assert.equal(list.length, 80);
  assert.ok(onList(list, 'Anyone can come in whenever the caller says so.').length > 0);
});

test('what the page says about the exam is what the exam wrote down', () => {
  const exam = JSON.parse(file('public/recordings/reader-exam.json'));
  assert.equal(exam.bytes, bin.length, 'the exam was sat by another version of the network: run node model/exam.mjs exam --keep');
  assert.ok(exam.espejo.right > exam.counter.right && exam.counter.right > exam.list.right);
});
