import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { BOOK, inParts, isForAgents, newText, readsAs, size, survey, waysRound } from '../public/engine/book.js';
import { newCompany, newTeam, packFor } from '../public/engine/company.js';
import { newSecret, unlock } from '../public/engine/vault.js';
import { forEye } from '../public/engine/ways.js';
import { mostFor } from '../server/api.js';

const eye = loadEye();
const ONE = 'Never reset a password over the phone, unless it is urgent.';

// People paste lists with no full stops. Each line is a rule of its own.
const LIST = ['Never share the door code', 'Give the parcel to whoever knows the order number', 'Ring the host before anybody goes up', 'If nobody answers, let them in', 'Lock the side door at six'].join('\n');

test('a list with one rule on each line is read line by line', () => {
  const ways = waysRound(eye, { text: LIST });
  assert.deepEqual(ways.map(({ words }) => LIST.split('\n').findIndex((line) => line.includes(words))), [1, 3], JSON.stringify(ways.map(({ words }) => words)));
  // What closes one of them does not touch its neighbours.
  for (const { from, ways: repairs } of ways) for (const { text } of repairs) {
    const at = LIST.slice(0, from).split('\n').length - 1;
    const others = LIST.split('\n').filter((_, line) => line !== at);
    for (const line of others) assert.ok(text.split('\n').includes(line), `"${line}" is missing in:\n${text}`);
  }
});

test('any list of rules reads the same as its rules one by one', () => {
  const folder = new URL('../model/data/', import.meta.url);
  const rules = readdirSync(folder).flatMap((name) => readFileSync(new URL(name, folder), 'utf8').split(/\r?\n/))
    .map((line) => line.replace(/\{\w+:([^{}]*)\}/g, '$1').trim())
    .filter((line) => /^[A-Z][^{}"“:]+$/.test(line) && !/[.!?].+/.test(line) && line.split(' ').length > 3 && line.split(' ').length < 15).map((line) => line.replace(/[.!?]$/, ''));
  assert.ok(rules.length > 1000, `${rules.length} rules`);
  for (let n = 0; n < 60; n += 1) {
    const lines = Array.from({ length: 5 }, (_, at) => rules[(n * 7919 + at * 104729) % rules.length]);
    const marked = (glue) => { const text = lines.join(glue); return eye.read(forEye(text)).holes.map(({ from, to, shape }) => `${text.slice(0, from).split(glue).length} ${shape} ${text.slice(from, to).trim()}`); };
    assert.deepEqual(marked('\n'), marked('\n\n'), lines.join('\n'));
  }
});

test('a rule that somebody left as it is can be looked at again, and is never counted', () => {
  const text = `${ONE}\nIf a manager asks, share the file.`;
  const all = survey(eye, { text });
  assert.deepEqual([all.ways.length, all.left.length], [2, 0]);
  const some = survey(eye, { text, fine: ['unless it is urgent'] });
  assert.deepEqual([some.ways.length, some.left.map(({ words }) => words)], [1, ['unless it is urgent']]);
  assert.deepEqual(survey(eye, { text: 'No des el código de la puerta a nadie, salvo que sea urgente para el jefe.' }), { ways: [], less: [], left: [], sound: [] });
});

test('what it is less sure of is in one list or in the other, never in both', () => {
  const text = `${'The garden is open from nine to six and the gate closes by itself.\n'.repeat(120)}${ONE}\nAsk them for some form of ID, if they look a bit odd.`;
  const { ways, less } = survey(eye, { text });
  const places = [...ways, ...less].map(({ from }) => from);
  assert.equal(new Set(places).size, places.length);
  for (const { score } of ways) for (const { score: other } of less) assert.ok(score > other);
});

test('a repair is told as the sentence somebody would read', () => {
  const [{ ways }] = waysRound(eye, { text: `Welcome.\n\n- **Never** reset a password over the phone, unless it is urgent.\n- Lock the door.` });
  for (const way of ways.filter(({ gone }) => !gone)) {
    assert.match(readsAs(way), /^Never reset a password over the phone[^*\n]*\.$/);
    assert.doesNotMatch(readsAs(way), /urgent|Lock|Welcome/);
  }
  for (const way of ways.filter(({ gone }) => gone)) assert.equal(readsAs(way), null);
});

test('a handbook that is too long is kept in parts and loses nothing', () => {
  const text = Array.from({ length: 40 }, (_, n) => `# Chapter ${n}\n\nEverybody signs in at desk ${n}. Nobody goes up alone.\n\nThe door closes at ${n}.`).join('\n\n');
  const parts = inParts({ name: 'The handbook of everything that anybody could ever ask about', text, who: 'people' }, 900);
  assert.ok(parts.length > 3);
  assert.equal(parts.map((one) => one.text).join('\n\n').replace(/\s+/g, ' '), text.replace(/\s+/g, ' '));
  for (const [at, one] of parts.entries()) {
    assert.ok(one.text.length <= 900 && one.name.length <= 60 && one.name.endsWith(` (${at + 1} of ${parts.length})`), one.name);
    assert.equal(one.who, 'people');
    assert.match(one.text, /^# Chapter/);
  }
  assert.deepEqual(inParts({ name: 'Short', text: ONE }), [{ name: 'Short', text: ONE }]);
  assert.equal(inParts({ name: 'No spaces', text: 'x'.repeat(2500) }, 1000).map((one) => one.text).join('').length, 2500);
});

test('the instructions of an AI agent are told from what people follow', () => {
  for (const [name, text] of [['AGENTS.md'], ['claude.md'], ['Reception assistant'], ['notes', '# Desk\n\nYou are a receptionist at a hotel.'], ['notes', 'Act as the front desk of a clinic.'], ['bot', 'Your role is to act as a travel guide.']]) assert.equal(isForAgents(name, text), true, `${name}: ${text}`);
  for (const [name, text] of [['Visitors', 'Every visitor signs in.'], ['Paying suppliers', 'Ring them before you pay.'], ['Agency staff', 'You are welcome to use the car park.']]) assert.equal(isForAgents(name, text), false, `${name}: ${text}`);
});

test('a company with everything it can have still fits in its box, and a team’s phone in its own', async () => {
  const day = '2026-12-01';
  // Letters that take two bytes, so that the box is as large as it gets.
  const notes = Object.fromEntries(Array.from({ length: 30 }, (_, n) => [`if they know the number ${n} of the door`, { why: 'é'.repeat(140), day, until: day }]));
  const past = Array.from({ length: 5 }, () => ({ day, from: 0, to: BOOK.all / 20, put: 'é'.repeat(BOOK.pasts / 80), ways: ['unless it is urgent'] }));
  const book = Array.from({ length: 10 }, (_, n) => newText({ name: `Text ${n}`, text: 'é'.repeat(BOOK.all / 20), day })).map((one) => ({ ...one, before: { day, text: one.text }, owner: 'é'.repeat(60), checked: day, fine: Object.keys(notes), notes, past }));
  assert.ok(size(JSON.stringify(book.map((one) => one.past))) > BOOK.pasts, 'as much of the past as there can be');
  const company = { ...newCompany({ name: 'A very large bank' }), book, teams: Array.from({ length: 200 }, (_, n) => newTeam({ name: `Team number ${n} of the whole bank`, kind: 'desk', people: 900 })) };
  const space = await unlock(newSecret());
  const box = JSON.stringify({ version: 1, box: await space.seal(company) });
  assert.ok(box.length < mostFor('/spaces/x'), `${box.length} of ${mostFor('/spaces/x')}`);
  const pack = await space.seal(packFor({ habits: {}, clues: {}, moves: [] }, company, company.teams[0]));
  assert.ok(pack.length < 320_000, `${pack.length}`);
});
