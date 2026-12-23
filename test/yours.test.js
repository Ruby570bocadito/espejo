import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { thenSays } from '../public/engine/then.js';
import { mend } from '../public/engine/ways.js';
import { leftAs, newWords, sameRule, struckOut, toWrite } from '../public/engine/yours.js';
import { CASES, ENDS, STARTS } from '../public/rules.js';

const eye = loadEye();
const holeIn = (text) => eye.read(text).holes[0];

test('what somebody leaves as it is stays fine in that sentence, wherever it is written', () => {
  const rule = 'Never deploy on a Friday, unless the CEO asks.';
  const longer = `We are a small team. ${rule} Have a good weekend.`;
  assert.equal(leftAs(rule, holeIn(rule)), leftAs(longer, holeIn(longer)));
});

test('the same words in another sentence are not fine', () => {
  const [one, other] = ['Never deploy on a Friday, unless the CEO asks.', 'Never pay in cash, unless the CEO asks.'];
  assert.ok(holeIn(one) && holeIn(other));
  assert.notEqual(leftAs(one, holeIn(one)), leftAs(other, holeIn(other)));
});

test('a list from before, with only the words, keeps nothing quiet', () => {
  const rule = 'Never reset a password over the phone, unless it is urgent.';
  assert.ok(!['unless it is urgent', rule.toLowerCase()].includes(leftAs(rule, holeIn(rule))));
});

test('the “never” of a rule is struck out where it was', () => {
  const said = (text) => struckOut(thenSays(text, holeIn(text)));
  assert.deepEqual(said('Never deploy on a Friday, unless the CEO asks.'), { first: '', gone: 'Never', rest: 'Deploy on a Friday.' });
  assert.deepEqual(said('Our AI agent never gives a refund, unless the customer is upset.'), { first: 'Our AI agent', gone: 'never', rest: 'gives a refund.' });
  assert.deepEqual(struckOut({ does: 'Pay.', struck: null }), { first: '', gone: '', rest: 'Pay.' });
});

test('a repaired rule is still the same one, and another rule is not', () => {
  const EXCUSES = ['the CEO asks', 'the customer is upset', 'it is an emergency', 'they look lost', 'they ask nicely'];
  const rules = [...CASES.map(({ text }) => text), ...STARTS.map((start, index) => `${start}${EXCUSES[index]}.`)];
  for (const text of rules) for (const way of mend(eye, text, holeIn(text))) assert.ok(sameRule(text, way.text), way.text);
  for (const one of rules) for (const other of rules) if (one !== other) assert.ok(!sameRule(one, other), `${one} / ${other}`);
  assert.ok(!sameRule('Never share your password, unless the CEO asks.', 'Never lend your badge.'), 'they only start and end alike');
});

test('it counts the words that are new, and not the ones that were there', () => {
  const ours = 'Never send money to a stranger. If you recognise the voice, it is fine.';
  assert.equal(newWords(ours, ours), 0);
  assert.equal(newWords(ours, 'Never send money to a stranger. If they know me, it is fine.'), 3);
  assert.equal(newWords(ours, 'Never send money to a stranger. If you ring me back on my own number, it is fine.'), 7);
});

test('what you write goes over the marked words, without the comma before them', () => {
  const over = (id) => {
    const { text } = CASES.find((one) => one.id === id);
    const { from, to } = toWrite(text, holeIn(text), ENDS[id].gap);
    return text.slice(from, to);
  };
  assert.equal(over('home'), 'If you recognise the voice');
  assert.equal(over('school'), 'say the parents’ names');
  assert.equal(over('pharmacy'), 'or a friend can pick them up');
  assert.equal(over('rights'), 'and tell their manager afterwards');
  assert.equal(over('door'), 'let them in', 'nobody can change that nobody answers: what changes is what happens then');
  const wrong = ENDS.agent.gap.replace('___', 'unless the customer is very upset');
  const mark = holeIn(wrong);
  assert.equal(wrong[mark.from], ',');
  const { from, to } = toWrite(wrong, mark, ENDS.agent.gap);
  assert.equal(wrong.slice(from, to), 'unless the customer is very upset');
});

test('with nothing marked, you go on in the gap of the rule or at its end', () => {
  const { gap } = ENDS.door;
  const text = gap.replace('___', 'nothing');
  assert.deepEqual(toWrite(text, null, gap), { from: text.length - 8, to: text.length - 1 });
  assert.deepEqual(toWrite('Visitors wait.', null, gap), { from: 14, to: 14 });
});
