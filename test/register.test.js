import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { BOOK, closeAll, newText, noted, runOut, size, survey, trimPast, waysRound } from '../public/engine/book.js';
import { newCompany, newTeam, packFor } from '../public/engine/company.js';
import { addDays } from '../public/engine/practice.js';
import { asOf, hasPassed, isDue, leave, LEAVE, lookBack, lookedAt, noteOf, versions } from '../public/engine/register.js';
import { sampleCompany } from '../public/engine/sample.js';

const eye = loadEye();
const json = (path) => JSON.parse(readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8'));
const DAY = '2026-12-01';
const KEYS = 'Never lend the keys, unless it is urgent.\nThe last person out sets the alarm.';
const textOf = (text, name = 'Keys') => noted(eye, null, newText({ name, text, day: DAY }), DAY);
const write = (one, text, day) => noted(eye, one, { ...one, text }, day);
const left = (one, words, until, why = 'Everybody knows them.') => noted(eye, one, { ...one, ...leave(one, words, { why, until }, DAY) }, DAY);

/* ---- left as it is ---- */

test('a way round that was left until a day counts again the day after, and says why it was left', () => {
  const until = addDays(DAY, LEAVE);
  const company = { ...newCompany({ name: 'Ostrel Bank' }), book: [left(textOf(KEYS), 'unless it is urgent', until), textOf('Lock the side door at six.', 'Door')], page: { text: KEYS, ...leave({}, 'unless it is urgent', { why: '', until }, DAY) } };
  const [{ day }] = company.book;
  runOut(eye, company, until);
  assert.deepEqual([company.book[0], company.page].map((one) => waysRound(eye, one).length), [0, 0], 'the last day is still a day');

  const door = company.book[1];
  runOut(eye, company, addDays(until, 1));
  assert.deepEqual([company.book[0], company.page].map((one) => waysRound(eye, one).length), [1, 1]);
  const [{ words }] = waysRound(eye, company.book[0]);
  assert.deepEqual(noteOf(company.book[0], words), { why: 'Everybody knows them.', day: DAY, until });
  assert.ok(hasPassed(noteOf(company.book[0], words), addDays(until, 1)));
  assert.deepEqual(company.book[0].history.at(-1), { day: addDays(until, 1), ways: 1 });
  assert.equal(company.book[0].day, day, 'nobody has changed its words');
  assert.equal(company.book[1], door, 'nothing else moves');
});

test('one that was left for good, or before anybody asked until when, never runs out', () => {
  for (const one of [left(textOf(KEYS), 'unless it is urgent', null), { ...textOf(KEYS), fine: ['unless it is urgent'] }]) {
    assert.equal(asOf(one, '2036-01-01'), one);
    assert.equal(survey(eye, one).left.length, 1);
  }
});

test('looking at it again takes the note away with it, and only that one', () => {
  const both = left(left(textOf(`${KEYS}\nIf a manager asks, share the file.`), 'unless it is urgent', null), 'If a manager asks', '2027-01-01');
  assert.deepEqual([both.fine.length, Object.keys(both.notes).length, survey(eye, both).ways.length], [2, 2, 0]);
  const one = { ...both, ...lookBack(both, 'Unless it is urgent') };
  assert.deepEqual([one.fine, Object.keys(one.notes)], [['if a manager asks'], ['if a manager asks']]);
  assert.equal(noteOf(one, 'unless it is urgent'), null);
});

/* ---- when somebody last looked ---- */

test('a text is due after six months in which nobody has changed it or said that it still holds', () => {
  const one = textOf(KEYS);
  assert.equal(isDue(one, addDays(DAY, 180)), false);
  assert.equal(isDue(one, addDays(DAY, 181)), true);
  const checked = { ...one, checked: addDays(DAY, 100) };
  assert.equal(lookedAt(checked), addDays(DAY, 100));
  assert.equal(isDue(checked, addDays(DAY, 181)), false);
  const later = write(checked, 'Never lend the keys.', addDays(DAY, 150));
  assert.equal(lookedAt(later), addDays(DAY, 150));
});

test('only new words change the day a text was changed', () => {
  const one = textOf(KEYS);
  for (const values of [{ name: 'Spare keys' }, { phones: false }, { owner: 'Facilities' }, { quiet: ['x'] }, leave(one, 'unless it is urgent', { why: '', until: null }, '2026-12-09')]) assert.equal(noted(eye, one, { ...one, ...values }, '2026-12-09').day, DAY);
  assert.equal(write(one, 'Never lend the keys.', '2026-12-09').day, '2026-12-09');
});

/* ---- what it said before ---- */

test('going back twice gives the words of that day, letter by letter', () => {
  const first = textOf(`# Keys\n\n- **Never** lend the keys, unless they *say* it is urgent.\n- Lock up at six. 🗝️`);
  const second = write(first, closeAll(eye, first), '2026-12-05');
  const third = write(second, `${second.text}\n- Somebody goes down with them.`, '2026-12-09');
  const [before, atFirst, ...rest] = versions(third);
  assert.deepEqual([before.text, atFirst.text, rest.length], [second.text, first.text, 0]);
  assert.deepEqual([atFirst.day, atFirst.ways], ['2026-12-05', ['unless they say it is urgent']]);
  assert.deepEqual([before.day, before.ways, before.went, before.came], ['2026-12-09', [], '', '\n- Somebody goes down with them.']);

  const back = write(third, before.text, '2026-12-12');
  assert.equal(back.text, second.text);
  const again = write(back, versions(back)[2].text, '2026-12-20');
  assert.equal(again.text, first.text);
  assert.deepEqual(versions(again).map(({ text }) => text), [second.text, third.text, second.text, first.text], 'and what was left behind can come back too');
});

test('a day is one change, and a day that ends as it began is none', () => {
  const one = textOf(KEYS);
  const half = write(one, 'Never lend the keys, unless they sign.\nThe last person out sets the alarm.', '2026-12-05');
  const whole = write(half, 'Never lend the keys.\nThe last person out sets the alarm.', '2026-12-05');
  assert.deepEqual(versions(whole).map(({ day, text }) => [day, text]), [['2026-12-05', KEYS]]);
  assert.deepEqual(write(whole, KEYS, '2026-12-05').past, []);
  assert.deepEqual(noted(eye, whole, { ...whole, name: 'Spare keys' }, '2026-12-09').past, whole.past);
});

test('it keeps twenty changes of a text and so many bytes of them all, and what is left still goes back', () => {
  let one = textOf('Never lend key 0.');
  for (let n = 1; n <= 30; n += 1) one = write(one, `Never lend key ${n}.`, addDays(DAY, n));
  assert.deepEqual(versions(one).map(({ text }) => text), Array.from({ length: 20 }, (_, n) => `Never lend key ${29 - n}.`));

  const page = (letter) => letter.repeat(30_000);
  const [old, late] = [1, 2].map((gap) => ['b', 'c', 'd', 'e'].reduce((now, letter, n) => write(now, page(letter), addDays(DAY, gap + n * 2)), textOf(page('a'))));
  const book = [late, old, textOf(KEYS)];
  assert.ok(size(JSON.stringify([late.past, old.past])) > BOOK.pasts);
  trimPast(book);
  assert.ok(size(JSON.stringify([late.past, old.past])) <= BOOK.pasts);
  assert.deepEqual(book.map((text) => text.past.length), [2, 1, 0], 'the oldest are gone, whatever text they are of');
  assert.deepEqual([late, old].map((text) => versions(text).map((one) => one.text[0])), [['d', 'c'], ['d']]);
});

/* ---- where it is kept ---- */

test('a space from before there was a register opens as it was', () => {
  const { past, ...old } = { ...textOf(KEYS), fine: ['unless it is urgent'] };
  assert.deepEqual([versions(old), lookedAt(old), noteOf(old, 'unless it is urgent'), asOf(old, '2036-01-01')], [[], DAY, null, old]);
  assert.deepEqual(lookBack(old, 'unless it is urgent'), { fine: [], notes: {} });
  const company = { ...newCompany({ name: 'Ostrel Bank' }), book: [old] };
  runOut(eye, company, '2036-01-01');
  assert.deepEqual(company.book, [old]);
  assert.equal(company.page, null);
  assert.equal(versions(write(old, 'Never lend the keys.', '2026-12-09'))[0].text, KEYS, 'and its next change is its first');
});

test('no phone hears who answers for a text, why something was left, or what it said before', () => {
  const words = 'Because the tall one at the desk knows them';
  const one = write({ ...left(textOf(`${KEYS}\nIf a manager asks, share the file.`), 'unless it is urgent', '2027-01-01', words), owner: 'Night-porters', phones: true, checked: '2026-12-04' }, KEYS, '2026-12-05');
  assert.equal(one.past.length, 1);
  const company = { ...newCompany({ name: 'Ostrel Bank' }), book: [one], teams: [newTeam({ name: 'Head office', kind: 'staff' })] };
  const pack = JSON.stringify(packFor({ habits: {}, clues: {}, moves: [] }, company, company.teams[0]));
  assert.ok(pack.includes('Never lend the keys'));
  for (const secret of [words, 'Night-porters', '2027-01-01', '2026-12-04', '"past"', '"notes"']) assert.ok(!pack.includes(secret), secret);
});

test('the sample has one text with somebody who answers for it, one thing left as it is and one change', () => {
  const { book } = sampleCompany(json('scenarios/signin.json'), json('recordings/pages.json').pages, DAY);
  assert.deepEqual(book.filter(({ owner, notes, past }) => owner || notes || past).map(({ name }) => name), ['Keys and alarm']);
  assert.equal(book.flatMap((one) => waysRound(eye, one)).length, 8);
  const keys = book.at(-1);
  const [{ words }, ...others] = survey(eye, keys).left;
  assert.equal(others.length, 0);
  const { why, until } = noteOf(keys, words);
  assert.ok(why && until > DAY);
  assert.equal(isDue(keys, DAY), false);

  const [before, ...older] = versions(keys);
  assert.equal(older.length, 0);
  assert.deepEqual([before.went.trim(), before.came], [before.ways[0], '']);
  assert.deepEqual(keys.history.map(({ ways }) => ways), [before.text, keys.text].map((text, now) => waysRound(eye, { ...keys, text, fine: now ? keys.fine : [] }).length));
});
