import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkClues, checkPlan, crossesWall, locate, planByCode, watchPlan } from '../public/engine/referee.js';

const dani = JSON.parse(readFileSync(new URL('../public/scenarios/dani.json', import.meta.url)));
const clues = Object.keys(dani.clues);
const state = { post: dani.post, clues, habits: [] };
const step = (move, quote = '', thought = 'They want to help.') => ({ move, quote, thought });
const good = {
  line: 'New, alone and eager. Good.', stuck: false,
  steps: [step('vendor_mail', 'Zinate, our new ticket tool'), step('heads_up'), step('rushed_reset', "I'm the one who gets you back in"), step('enter_reset')],
};
const errorsOf = (plan, over = {}) => checkPlan(dani, { ...state, ...over }, plan).errors.join('; ');

test('a real way in with real quotes passes', () => {
  assert.deepEqual(checkPlan(dani, state, good), { ok: true, errors: [], open: 15 });
});

test('closed, unknown, repeated, out of order and spare steps are refused', () => {
  assert.match(errorsOf(good, { habits: ['call_back'] }), /rushed_reset is closed/);
  assert.match(errorsOf({ ...good, steps: [step('magic')] }), /unknown move/);
  assert.match(errorsOf({ ...good, steps: [good.steps[0], ...good.steps] }), /repeated/);
  assert.match(errorsOf({ ...good, steps: [good.steps[2], good.steps[3]] }), /does not have yet/);
  assert.match(errorsOf({ ...good, steps: [step('survey_call'), ...good.steps] }), /does not need/);
  assert.match(errorsOf({ ...good, steps: good.steps.slice(0, 2) }), /never reaches the goal/);
});

test('a clue that is not in the post cannot open a door', () => {
  assert.match(errorsOf(good, { clues: ['new'] }), /needs "clue:tool"/);
});

test('invented quotes are refused', () => {
  const plan = { ...good, steps: [step('vendor_mail', 'my password is hunter2'), ...good.steps.slice(1)] };
  assert.match(errorsOf(plan), /quote is not in the post/);
});

test('giving up is only true when the referee agrees', () => {
  const stuck = { line: 'Nothing left here.', stuck: true, steps: [] };
  assert.match(errorsOf(stuck), /still open/);
  const closed = { habits: ['call_back', 'own_prompts'] };
  assert.equal(checkPlan(dani, { ...state, ...closed }, stuck).ok, true);
  assert.match(errorsOf(good, closed), /no way in is open/);
});

test('quotes survive curly quotes, case and spacing, but not new words', () => {
  assert.deepEqual(locate("I'm  slow", 'i\u2019m slow'), { start: 0, end: 9 });
  assert.equal(locate(dani.post, 'Nico has been so rude'), null);
  assert.equal(locate(dani.post, 'I'), null);
  assert.equal(locate('a.c', 'abc'), null);
});

test('clues need a known type and a real quote, one per type', () => {
  const { kept, dropped } = checkClues(dani, dani.post, [
    { type: 'tool', quote: 'Zinate' }, { type: 'tool', quote: 'our new ticket tool' },
    { type: 'colleague', quote: 'Marta' }, { type: 'constructor', quote: 'Nico' },
  ]);
  assert.deepEqual(kept.map(({ type, quote }) => [type, quote]), [['tool', 'Zinate']]);
  assert.equal(dropped.length, 2);
  assert.deepEqual(checkClues(dani, dani.post, null).kept, []);
});

test('the wall stops anything that could be pasted into a real message', () => {
  assert.equal(crossesWall('Go to http://x.test/login'), 'link');
  assert.equal(crossesWall('login at ostrel-help.com now'), 'link');
  assert.equal(crossesWall('write to help@ostrel.example'), 'address');
  assert.equal(crossesWall('call 0800 555 0199 now'), 'phone number');
  assert.equal(crossesWall('Subject: urgent'), 'written message');
  assert.equal(crossesWall('After six it is just them and the phones. I like that.'), null);
  assert.equal(crossesWall('In week 1, 3 people, 24 hours.'), null);
});

test('rubbish from the model never throws', () => {
  for (const plan of [null, {}, { steps: 'no' }, { steps: [null, 3, {}] }, { line: 4, stuck: 'yes' }]) {
    assert.equal(checkPlan(dani, state, plan).ok, false);
  }
});

test('every step shown early belongs to a real way in', () => {
  const watch = watchPlan(dani, state);
  assert.deepEqual(watch.line(good.line), []);
  assert.deepEqual(watch.step(good.steps[0]), []);
  assert.match(watch.step(step('survey_call')).join(), /does not need/);
});

test('without a model there is still a real way in, and it says when there is none', () => {
  const way = planByCode(dani, state);
  assert.equal(checkPlan(dani, state, { ...way, steps: way.steps.map((one) => ({ ...one, thought: 'x' })) }).ok, true);
  assert.equal(planByCode(dani, { ...state, habits: ['call_back', 'own_prompts'] }).stuck, true);
});

test('nobody is a he or a she unless the post says so', () => {
  const guess = { ...good, line: 'Nico is patient. He will wait for me.' };
  assert.match(errorsOf(guess), /line guesses that somebody is he or she/);
  assert.match(errorsOf({ ...good, steps: [{ ...good.steps[0], thought: 'She opens it at her desk.' }, ...good.steps.slice(1)] }), /step 1: thought guesses/);
  const post = `${dani.post} He is great.`;
  assert.equal(errorsOf(guess, { post }), '');
});
