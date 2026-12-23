import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { newText, noted, waysRound } from '../public/engine/book.js';
import { newCompany } from '../public/engine/company.js';
import { emptyReading, PAGE } from '../public/engine/page.js';
import { twinOf, writePage, writeText } from '../public/engine/twin.js';

const eye = loadEye();
const map = JSON.parse(readFileSync(new URL('../public/scenarios/signin.json', import.meta.url)));
const [YESTERDAY, TODAY] = ['2027-01-04', '2027-01-05'];
const TEXT = 'Ring the person back on the number in the directory. Reset the password at once if it is urgent.';
const CLOSED = 'Ring the person back on the number in the directory.';

// A company that practises one of its own texts, and has another one.
function company() {
  const own = newCompany({ name: 'Ostrel Bank' });
  own.book = [TEXT, 'Nobody lends their badge.'].map((text) => noted(eye, null, newText({ name: text.slice(0, 12), text, day: YESTERDAY }), YESTERDAY));
  own.page = { text: TEXT, reading: { ...emptyReading(map), rules: { ...emptyReading(map).rules, reset_callback: { state: 'holds', rule: [1], hole: [], sure: true } } }, said: {}, fine: [], day: YESTERDAY };
  return own;
}

test('what is mended in a text is mended in the page that people practise, and the other way round', () => {
  const one = company();
  writeText(eye, one, 0, { text: CLOSED }, TODAY);
  assert.equal(one.page.text, CLOSED);
  assert.equal(one.page.day, TODAY);
  assert.equal(one.page.reading.rules.reset_callback.state, 'holds', 'what was known about the other sentence stands');

  const other = company();
  writePage(eye, other, { ...other.page, text: CLOSED }, TODAY);
  const [text, badge] = other.book;
  assert.equal(text.text, CLOSED);
  assert.equal(waysRound(eye, text).length, 0);
  assert.deepEqual(text.history.map(({ ways }) => ways), [1, 0]);
  assert.equal(badge.text, 'Nobody lends their badge.');
});

test('what somebody left as it is in one of them is left in both', () => {
  const own = company();
  const [{ words }] = waysRound(eye, own.book[0]);
  writeText(eye, own, 0, { fine: [words.toLowerCase()], notes: {} }, TODAY);
  assert.deepEqual(own.page.fine, own.book[0].fine);
  assert.equal(own.page.day, YESTERDAY, 'nobody has changed a word of it');
});

test('two texts that are not the same go their own way, and so does one that is too long for a page', () => {
  const own = company();
  writeText(eye, own, 1, { text: 'Nobody lends their badge, ever.' }, TODAY);
  assert.equal(own.page.text, TEXT);
  assert.equal(twinOf(own), own.book[0]);
  writeText(eye, own, 0, { text: `${CLOSED} ${'Nobody does that. '.repeat(PAGE.max / 17)}` }, TODAY);
  assert.equal(own.page.text, TEXT);
  assert.equal(twinOf(own), null);
  assert.equal(twinOf(newCompany({ name: 'New' })), null);
});
