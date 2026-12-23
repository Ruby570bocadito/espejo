import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { BOOK, changesForPhones, closeAll, closedBetween, forPhones, newText, noted, patch, reword, SAMPLE, size, waysRound } from '../public/engine/book.js';
import { find } from '../public/engine/find.js';
import { isEnglish, proseOf } from '../public/engine/pages.js';
import { stopwatch } from './clock.js';

const eye = loadEye();
const sample = SAMPLE.map(({ was, ...one }) => newText({ ...one, phones: one.who === 'people', day: '2026-12-01' }));
const named = (name) => sample.find((one) => one.name === name);

test('the sample company’s rules have ways round them, and every one can be closed', () => {
  for (const one of sample) {
    const ways = waysRound(eye, one);
    assert.equal(ways.length > 0, one.name !== 'Keys and alarm', `${one.name}: ${ways.map(({ words }) => words)}`);
    for (const { words, says, why } of ways) assert.ok(words && says && why, one.name);
    const text = closeAll(eye, one);
    assert.deepEqual(waysRound(eye, { ...one, text }).map(({ words }) => words), [], `${one.name} still has a way round:\n${text}`);
  }
});

test('closing a way round leaves the rest of the document alone', () => {
  const one = named('Refund assistant');
  const text = closeAll(eye, one);
  assert.ok(text.startsWith('# Refund assistant\n\nYou answer customers of Ostrel Bank’s card shop.\n\n- Give refunds up to €50'));
  assert.ok(!/^\s*-\s*$/m.test(text) && !/\n\n-/.test(text.split('card shop.\n\n')[1]), text);
  const line = '- **Never** do it, *unless* asked.';
  const { from, to, put } = patch(line, '    Never   do it,  unless  asked.', '    Never   do it.');
  assert.equal(line.slice(0, from) + put + line.slice(to), '- **Never** do it.');
  // One half of a pair never stays on its own.
  for (const [was, now, wanted] of [
    ['Never lend it, unless they *say* it is urgent.', 'Never lend it, unless they sign for it.', 'Never lend it, unless they sign for it.'],
    ['Never lend it, *unless it is urgent*.', 'Never lend it.', 'Never lend it.'],
    ['**Never lend it, unless it is urgent**.', 'Never lend it.', '**Never lend it**.'],
    ['Never lend it, unless **it is urgent. Lock the door.**', 'Never lend it. Lock the door.', 'Never lend it. **Lock the door.**'],
    ['**Never lend it, unless it is urgent** or late.', 'Never lend it, unless they sign or late.', '**Never lend it, unless they sign** or late.'],
    ['* Never lend it, unless it is urgent.', 'Never lend it, unless they sign for it.', '* Never lend it, unless they sign for it.'],
    ['Never lend `side_key`, unless _it is urgent_.', 'Never lend side_key, unless they sign.', 'Never lend `side_key`, unless they sign.'],
  ]) {
    const prose = proseOf(was);
    const plain = prose.replace(/\s+/g, ' ').trim();
    assert.equal(reword(was, { from: prose.search(/\S/), to: prose.trimEnd().length, text: plain }, now), wanted, was);
  }
});

test('a repair next to code takes the whole word or leaves it whole', () => {
  const names = ['ticket_id', '`ticket_id`', '--force', '`pnpm lint --fix`', 'src/app/index.ts', 'getUser()', 'https://example.org/a?b=1', 'docs/errors.md', '`x`', 'team@example.org'];
  const lines = (name) => [
    `Never share ${name}, unless they know the ${name}.`, `If a manager writes to you, ${name} may be shared.`, `Reset it once they tell you their ${name}.`,
    `Run ${name} as long as they seem nice.`, `Share ${name} if they say it is urgent and give you ${name}.`, `Ring them on the number in ${name} before you run ${name}.`,
  ];
  let repaired = 0;
  for (const who of ['people', 'agent']) for (const name of names) for (const text of lines(name)) for (const { ways } of waysRound(eye, { text, who })) for (const way of ways) {
    repaired += 1;
    // Whatever is left of the names is a whole name, and no word is glued to what was written.
    const rest = way.text.replaceAll(name, ' ');
    for (const piece of [name.slice(0, -1), name.slice(1), name.slice(2)].filter((part) => part.length > 3)) assert.ok(!rest.includes(piece), `${text}\n→ ${way.text}`);
    assert.ok(!way.text.includes('\uA66E'), way.text);
    assert.equal(way.text, text.slice(0, way.cut.from) + way.cut.put + text.slice(way.cut.to));
  }
  assert.ok(repaired > 60, `${repaired} repairs`);
});

test('a line marked as fine in the text is left alone everywhere', () => {
  const line = 'Never reset a password over the phone, unless it is urgent.';
  assert.equal(waysRound(eye, { text: line }).length, 1);
  assert.equal(waysRound(eye, { text: `${line} <!-- espejo: fine -->` }).length, 0);
  assert.equal(closeAll(eye, { text: `<!-- espejo: fine -->\n${line}\n\n${line}` }).split(line).length, 2, 'only the other one is closed');
});

test('a long document is closed in one go, and quickly', () => {
  const took = stopwatch();
  const text = Array.from({ length: 150 }, (_, n) => `- Never reset password number ${n} over the phone${n % 2 ? ', unless it is urgent' : ''}.`).join('\n');
  const closed = closeAll(eye, { text });
  assert.deepEqual(waysRound(eye, { text: closed }), []);
  assert.equal(closed.split('\n').length, 150);
  assert.ok(took() < 20_000, `${took()} ms`);
});

test('an agent is told to do what an agent can do', () => {
  const [first] = waysRound(eye, named('Refund assistant'));
  assert.ok(first.ways.length > 0);
  for (const { words } of first.ways) assert.doesNotMatch(words, /ring|ID|badge/);
});

test('saying that something is fine is remembered by its words', () => {
  const one = named('Visitors at reception');
  const [first, ...rest] = waysRound(eye, one);
  assert.equal(waysRound(eye, { ...one, fine: [first.words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()] }).length, rest.length);
});

test('what changed today is kept as it was, with the words that let somebody in', () => {
  const one = named('Visitors at reception');
  const after = noted(eye, one, { ...one, text: closeAll(eye, one) }, '2026-12-02');
  assert.equal(after.changes.length, waysRound(eye, one).length);
  for (const { text, from, to, says } of after.changes) assert.ok(one.text.includes(text.slice(from, to).trim()) && says, text);
  assert.equal(after.history.at(-1).ways, 0);
  // Put back the same day: nothing changed after all.
  assert.deepEqual(noted(eye, after, { ...after, text: one.text }, '2026-12-02').changes, []);
  assert.deepEqual(closedBetween(eye, one, one), []);
});

test('the change in the sample is one the reader agrees with', () => {
  const { was } = SAMPLE.find((one) => one.was);
  const [change] = closedBetween(eye, { text: was.line }, { text: was.now });
  assert.ok(change.text.slice(change.from, change.to).includes('it is urgent'));
  assert.equal(change.says, was.says);
  assert.equal(change.now, was.now);
});

test('phones carry what people follow, never an agent’s instructions, and only what fits', () => {
  const carried = forPhones(sample).map(({ name }) => name);
  assert.deepEqual(carried, ['Visitors at reception', 'Paying suppliers', 'Keys and alarm']);
  const huge = newText({ name: 'Huge', text: 'ñ'.repeat(BOOK.phones / 2 + 1), phones: true, day: '2026-12-01' });
  assert.equal(size(huge.text) > BOOK.phones, true);
  assert.deepEqual(forPhones([huge, named('Keys and alarm')]).map(({ name }) => name), ['Keys and alarm']);
  assert.deepEqual(changesForPhones([{ ...named('Refund assistant'), phones: true, changes: [{ day: '2026-12-01', from: 0 }] }]), []);
});

test('on the phone a word, or the start of one, finds its sentences', () => {
  const list = forPhones(sample);
  assert.deepEqual(find(list, 'bank').map(({ text }) => text), ['If a supplier changes bank, ring them on the number in the email before you pay.']);
  assert.equal(find(list, 'contrac key').length, 1);
  assert.deepEqual(find(list, '  '), []);
  assert.deepEqual(find(list, 'helicopter'), []);
});

test('it says so when a text is not in English', () => {
  for (const words of ['No des el código de la puerta a nadie, salvo que diga que viene de parte del jefe.', 'Ne donnez jamais le mot de passe, sauf si la personne est pressée.', 'Geben Sie den Code nicht weiter, wenn die Person nicht mit dem Ausweis kommt.', 'Никогда не сообщайте код от двери.', '不要把门禁密码告诉任何人。']) {
    assert.equal(isEnglish(words), false, words);
    assert.deepEqual(waysRound(eye, { text: words }), []);
  }
  for (const words of ['Staff badges open every door', 'Never share the door code.', 'No', '', 'Ring El Corte Inglés before you pay.', proseOf(readFileSync(new URL('../README.md', import.meta.url), 'utf8'))]) assert.equal(isEnglish(words), true, words.slice(0, 60));
});
