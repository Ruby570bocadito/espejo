import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { closeAll, newText, noted, ringing, SAMPLE, waysRound } from '../public/engine/book.js';
import { bringIn, changedSince, inGap, turned, whyNot, withAsks } from '../public/engine/ring.js';
import { MINE } from '../public/engine/sample.js';
import { ownId, ownScenes } from '../public/learn/own.js';

const eye = loadEye();
const [DAY, NEXT] = ['2026-12-23', '2026-12-28'];
const FRIDAY = 'Never deploy on a Friday, unless the client is waiting.';
const scenesOf = ({ id, asks }) => ownScenes({ [ownId(id)]: { asks } });

test('a rule from the front page keeps the exception that it had, and the first question says it back', () => {
  const rule = bringIn(eye, { text: 'Never deploy on a Friday.', was: FRIDAY }, DAY);
  assert.equal(rule.name, MINE);
  assert.equal(rule.text, 'Never deploy on a Friday.');
  assert.equal(rule.before.text, FRIDAY);
  assert.equal(rule.asks[0].was, 'unless the client is waiting');
  const alone = bringIn(eye, { text: 'Never deploy on a Friday.' }, DAY);
  assert.equal(alone.before, null);
  assert.equal(alone.asks.length, 1, 'closed from the start, there is a question all the same');
  assert.equal(bringIn(eye, { text: FRIDAY }, DAY).text, FRIDAY, 'and with its way round still there, it comes as it is');
});

test('a text says why it cannot ring, and says nothing when it can', () => {
  const [visitors, , agent] = SAMPLE.map((one) => newText({ ...one, day: DAY }));
  assert.equal(whyNot(visitors, 2), '', 'its other rules can be asked while it has ways round');
  assert.match(whyNot(agent, 3), /AI agent/);
  assert.equal(visitors.phones, false, 'nobody has put it on the phones yet: a campaign does');
  assert.match(whyNot({ ...visitors, text: 'Nunca des la contraseña a nadie por teléfono, salvo que sea urgente.' }), /English/);
  assert.match(whyNot({ ...visitors, quiet: visitors.asks.map(({ id }) => id) }), /You said/);
  const open = noted(eye, null, newText({ name: 'One', text: FRIDAY, day: DAY }), DAY);
  assert.match(whyNot(open, waysRound(eye, open).length), /Close its ways round/);
  const loose = noted(eye, null, newText({ name: 'Two', text: 'Lights go off at ten.', day: DAY }), DAY);
  assert.match(whyNot(loose, 0), /No firm rule/);
});

test('a text saved before there were questions gets the same ones as today, and keeps the ones it has', () => {
  const { asks, ...old } = noted(eye, null, newText({ ...SAMPLE[3], asks: [], day: DAY }), DAY);
  assert.ok(asks.length > 1);
  assert.deepEqual(withAsks(eye, old).asks, asks);
  const none = { ...old, asks: [] };
  assert.equal(withAsks(eye, none), none, 'nothing to ask is an answer too');
});

test('a text has changed since only if its words are newer than the last answers', () => {
  const text = { ...newText({ ...SAMPLE[3], day: DAY }), id: 'keys' };
  const round = (from, tried) => ({ from, rules: { [ownId('keys')]: { tried, kept: tried } } });
  const results = [{ rounds: [round('2026-11-23', 40), round('2026-12-21', 35)] }, { rounds: [round('2026-12-28', 0)] }];
  assert.equal(changedSince(text, results), false, 'it has never changed');
  assert.equal(changedSince({ ...text, before: { day: '2026-12-01', text: '' } }, results), false, 'people have been asked about these words');
  assert.equal(changedSince({ ...text, before: { day: DAY, text: '' } }, results), true, 'a week that nobody has answered does not count');
  assert.equal(changedSince({ ...text, before: { day: DAY, text: '' } }, []), false, 'nobody has been asked');
});

test('every ending goes into the gap as it would be written, and the right one gives the rule back', () => {
  for (const one of SAMPLE.filter(({ who }) => who === 'people')) {
    const start = newText({ ...one, day: DAY });
    const text = noted(eye, start, { ...start, text: closeAll(eye, start) }, NEXT);
    const squeezed = text.text.replace(/\s+/g, ' ');
    for (const scene of scenesOf(text)) {
      for (const { keeps, words } of scene.answers) {
        const gap = inGap(scene, words);
        const written = `${gap.before}${gap.words}${gap.after}`;
        assert.doesNotMatch(written, / {2}| [.,]|\.\./, written);
        assert.equal(squeezed.includes(written.replace(/\.$/, '')) && keeps, keeps, written);
        assert.equal(waysRound(eye, { text: written }).length > 0, !keeps, written);
      }
    }
  }
});

test('the right ending is not always in the same place, and stays where it was the last time', () => {
  const places = new Set();
  for (const one of SAMPLE.filter(({ who }) => who === 'people')) {
    for (const scene of scenesOf({ ...newText({ ...one, day: DAY }), id: one.name })) {
      const list = turned(scene);
      assert.deepEqual(new Set(list), new Set(scene.answers));
      assert.deepEqual(turned(scene), list);
      places.add(list.findIndex(({ keeps }) => keeps));
    }
  }
  assert.ok(places.size > 1);
});

test('what somebody said not to ask does not come back when the text is read again', () => {
  const text = noted(eye, null, newText({ ...SAMPLE[3], asks: [], day: DAY }), DAY);
  const [first, ...others] = text.asks;
  const again = noted(eye, text, { ...text, quiet: [first.id] }, NEXT);
  assert.deepEqual(ringing(again), others);
});
