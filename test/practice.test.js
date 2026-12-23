import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { waysIn } from '../public/engine/graph.js';
import { addDays, calendar, inPractice, KINDS, marksOf, mondayAfter, onNow, pickExtra, pickScenes, planWeeks, readTeams, remember, rounds, rulesFor, sticks, tally, tamed, today, worth } from '../public/engine/practice.js';
import { qr } from '../public/engine/qr.js';
import { crossesWall } from '../public/engine/referee.js';
import { CASES, DESK_RULES, EXCEPTION_REPLIES, EXCEPTIONS, PROMPTS, RULES, SPOTS, STAFF_RULES } from '../public/learn/more.js';
import { SCENES, scenesFor } from '../public/learn/scenes.js';
import { LANGUAGES, speaker, WORDS } from '../public/learn/words.js';

const map = JSON.parse(readFileSync(new URL('../public/scenarios/signin.json', import.meta.url)));
const everything = { clues: ['partner', 'portal'], habits: Object.keys(map.habits) };

test('days are days, in every month and wherever you are', () => {
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(mondayAfter('2026-12-22'), '2026-12-28');
  assert.equal(mondayAfter('2026-12-28'), '2027-01-04', 'a Monday gives the next one');
  assert.equal(mondayAfter('2026-12-27'), '2026-12-28');
  assert.match(today(), /^\d{4}-\d\d-\d\d$/);
});

test('a rule is worth the ways in that come back without it', () => {
  assert.equal(waysIn(map, everything).length, 0);
  assert.ok(worth(map, everything, 'check_the_desk') >= 0);
  const alone = { clues: [], habits: ['reset_callback', 'phone_callback', 'check_the_desk'] };
  assert.equal(waysIn(map, alone).length, 0);
  for (const id of ['phone_callback', 'check_the_desk']) assert.ok(worth(map, alone, id) > 0, id);
  assert.equal(worth(map, alone, 'tickets'), 0, 'the page does not say it, so nobody can practise it');
});

test('a campaign asks for what the page says, the most useful first, and what did not stick before anything', () => {
  const state = { clues: [], habits: ['reset_callback', 'phone_callback', 'check_the_desk', 'own_prompts'] };
  assert.deepEqual(rulesFor(map, state, STAFF_RULES).sort(), ['check_the_desk', 'own_prompts']);
  assert.equal(rulesFor(map, state, DESK_RULES, ['own_prompts'])[0], 'own_prompts');
  assert.ok(!rulesFor(map, state, DESK_RULES).includes('tickets'));
  assert.deepEqual(planWeeks('page', []), []);
  for (const kind of Object.keys(KINDS)) for (const count of [1, 2, 3, 9]) {
    const weeks = planWeeks(kind, DESK_RULES.slice(0, count));
    assert.equal(weeks.length, KINDS[kind].weeks.length);
    for (const { rules } of weeks) assert.ok(rules.length > 0 && rules.length <= 3 && new Set(rules).size === rules.length);
  }
  for (const kind of ['page', 'starters', 'again']) assert.equal(new Set(planWeeks(kind, DESK_RULES).flatMap(({ rules }) => rules)).size, DESK_RULES.length, `${kind} asks about every rule`);
  assert.deepEqual(planWeeks('page', STAFF_RULES).map(({ rules }) => rules.length), [2, 2, 2, 2]);
});

test('the phone knows what is on today, what is done and what comes next', () => {
  const page = { id: 'c1', kind: 'page', start: '2026-12-28', weeks: planWeeks('page', ['reset_callback', 'phone_callback', 'manager']) };
  const fresh = { id: 'c2', kind: 'starters', weeks: planWeeks('starters', ['check_the_desk']) };
  assert.deepEqual(rounds(page).map(({ from, to }) => [from, to])[1], ['2027-01-04', '2027-01-10']);
  assert.deepEqual(rounds(fresh), [], 'no dates until somebody joins');
  assert.equal(onNow([page], '2026-12-27', '2026-12-20').now.length, 0);
  assert.equal(onNow([page], '2026-12-27', '2026-12-20').next.id, 'c1.1');
  assert.equal(onNow([page], '2027-01-03', '2026-12-20').now[0].id, 'c1.1');
  assert.equal(onNow([page], '2027-01-04', '2026-12-20').now[0].id, 'c1.2');
  assert.deepEqual(onNow([page, fresh], '2027-01-04', '2027-01-03', ['c1.2']).now.map(({ id }) => id), ['c2.1']);
  assert.equal(onNow([page], '2027-02-01', '2026-12-20').next, null);
});

test('three rings: this week’s rules, then the one you keep worst, and no scene twice', () => {
  const memory = { rules: { tickets: { seen: 2, kept: 0 }, manager: { seen: 2, kept: 2 } }, heard: ['reset-payroll'] };
  const picked = pickScenes(SCENES, ['reset_callback', 'phone_callback'], memory);
  assert.deepEqual(picked.map(({ rule }) => rule), ['reset_callback', 'phone_callback', 'tickets']);
  assert.notEqual(picked[0].id, 'reset-payroll', 'it has just been heard');
  assert.equal(new Set(pickScenes(SCENES, ['own_prompts']).map(({ id }) => id)).size, 3);
});

test('the whole team gets the same extra in the same week', () => {
  const round = { id: 'c1.1', rules: ['own_prompts', 'check_the_desk'] };
  const extra = pickExtra(round, { cases: CASES, words: 4 });
  assert.equal(extra, pickExtra(round, { cases: CASES, words: 4 }));
  const all = new Set(Array.from({ length: 60 }, (_, i) => pickExtra({ ...round, id: `c${i}.1` }, { cases: CASES, words: 4 })));
  assert.deepEqual([...all].sort(), ['case:twitter', 'hole', 'prompts', 'spot'].sort());
  assert.ok(!Array.from({ length: 60 }, (_, i) => pickExtra({ ...round, id: `c${i}.1` }, { cases: CASES, words: 1 })).includes('hole'), 'it needs a few of the company’s own sentences');
});

test('only the first answers leave the phone, and as little as possible', () => {
  const round = { id: 'c1.1', rules: ['reset_callback', 'manager', 'tickets'] };
  const answers = [{ rule: 'reset_callback', kept: true }, { rule: 'manager', kept: true }, { rule: 'manager', kept: false }, { rule: 'own_prompts', kept: false }];
  assert.deepEqual(marksOf(round, answers), ['tried reset_callback', 'kept reset_callback', 'tried manager', 'slipped manager']);
  const memory = remember(remember({}, [{ rule: 'manager', kept: false, scene: 'boss-line' }]), [{ rule: 'manager', kept: true, scene: 'boss-chat' }]);
  assert.deepEqual(memory.rules.manager, { seen: 2, kept: 1, last: true });
  assert.deepEqual(memory.heard, ['boss-line', 'boss-chat']);
  assert.equal(tamed(memory, ['manager', 'tickets']), 0.5);
});

test('on paper and in practice are the same count, with what people do in place of what is written', () => {
  const state = { clues: ['portal'], habits: ['reset_callback', 'phone_callback', 'portal_proof', 'check_the_desk'] };
  const nobody = inPractice(map, state, DESK_RULES, {});
  assert.equal(nobody.paper, 0);
  assert.deepEqual(nobody.followed, ['portal_proof'], 'what a web page asks for needs no practice');
  assert.ok(nobody.practice > 0);
  const counts = { reset_callback: { tried: 10, kept: 10 }, phone_callback: { tried: 10, kept: 8 }, check_the_desk: { tried: 20, kept: 18 } };
  const some = inPractice(map, state, DESK_RULES, counts);
  assert.deepEqual(some.weak, ['phone_callback']);
  assert.ok(some.practice > 0 && some.practice < nobody.practice);
  assert.equal(inPractice(map, state, DESK_RULES, { ...counts, phone_callback: { tried: 10, kept: 9 } }).practice, 0);
  assert.ok(!sticks({ tried: 4, kept: 4 }), 'four people are not enough');
});

test('only the last time a team was asked counts', () => {
  const night = { rounds: [{ from: '2027-01-11', rules: { manager: { tried: 5, kept: 5 } } }, { from: '2027-01-04', rules: { manager: { tried: 5, kept: 1 }, tickets: { tried: 5, kept: 2 } } }] };
  const day = { rounds: [{ from: '2027-01-04', rules: { manager: { tried: 10, kept: 8 } } }] };
  assert.deepEqual(tally([night, day]), { manager: { tried: 15, kept: 13 }, tickets: { tried: 5, kept: 2 } });
});

test('teams come in from any list, once each', () => {
  const list = readTeams('Team,People,Work\nHelp desk nights, 12\nPayroll;8\n"Branches"\t140\tanswers the phone\n\npayroll, 9\n12\nSales', ['sales']);
  assert.deepEqual(list, [
    { name: 'Help desk nights', people: 12, kind: 'desk' }, { name: 'Payroll', people: 8, kind: 'staff' }, { name: 'Branches', people: 140, kind: 'desk' },
  ]);
});

test('the calendar file is one that calendars open', () => {
  const file = calendar({ name: 'Three minutes, with your reflection', words: 'On your phone; no account.\nYour team’s link:', link: `https://espejo.example/app/#t=${'x'.repeat(22)}`, list: rounds({ id: 'c1', kind: 'page', start: '2026-12-28', weeks: planWeeks('page', ['manager']) }), stamp: new Date('2026-12-22T10:00:00Z') });
  const lines = file.split('\r\n');
  assert.equal(lines.filter((line) => line === 'BEGIN:VEVENT').length, 4);
  assert.ok(lines.every((line) => new TextEncoder().encode(line).length <= 75), 'no line is longer than 75 bytes');
  assert.ok(lines.includes('DTSTART:20261228T090000') && lines.includes('DTSTAMP:20261222T100000Z'));
  const whole = file.replaceAll('\r\n ', '');
  assert.ok(whole.includes('SUMMARY:Three minutes\\, with your reflection'));
  assert.ok(whole.includes('no account.\\nYour team’s link:'));
  assert.ok(!/[^\r]\n/.test(file));
});

test('a code has its three corners, its size and nothing missing', () => {
  for (const length of [5, 60, 120, 213]) {
    const grid = qr('x'.repeat(length));
    assert.equal((grid.length - 17) % 4, 0);
    assert.ok(grid.every((row) => row.length === grid.length && row.every((cell) => cell === 0 || cell === 1)));
    const ring = grid[0].slice(0, 7).join('') + grid[6].slice(0, 7).join('') + grid[grid.length - 7].slice(0, 7).join('') + grid[0].slice(-7).join('');
    assert.equal(ring, '1111111'.repeat(4));
  }
  assert.throws(() => qr('x'.repeat(214)));
});

/* ---- the lessons themselves ---- */

const strings = (value) => (typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(strings) : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);

test('every scene has one answer that keeps the rule and two that do not', () => {
  for (const { id, rule, answers, push, says } of SCENES) {
    assert.ok(RULES[rule], `${id}: ${rule}`);
    assert.deepEqual(answers.map(({ keeps }) => keeps), [true, false, false], id);
    assert.ok(answers[0].proof, `${id} says what you find out`);
    assert.ok(push && says.length === 2);
    for (const { say, back } of answers) for (const text of [say, back]) assert.ok(text.length === 2 && text.every((one) => one.trim() && one.length <= 140), id);
  }
  for (const rule of Object.keys(RULES)) assert.equal(scenesFor(rule).length, 3, rule);
  assert.equal(new Set(SCENES.map(({ id }) => id)).size, SCENES.length);
});

test('no lesson could be used on somebody: no links, numbers to dial or written messages', () => {
  const said = [...SCENES, ...PROMPTS, ...SPOTS, ...EXCEPTION_REPLIES, ...Object.values(RULES), ...CASES.map(({ source, ...rest }) => rest)].flatMap(strings);
  assert.ok(said.length > 500);
  for (const text of said) assert.equal(crossesWall(text), null, text);
});

test('both languages say the same number of things', () => {
  for (const { id, text: [english, spanish] } of SPOTS) {
    const shape = (list) => [list.filter(Array.isArray).length, list.filter((one) => one.no).length];
    assert.deepEqual(shape(english), shape(spanish), id);
    assert.ok(shape(english)[0] >= 3, id);
  }
  assert.equal(EXCEPTIONS.en.length, EXCEPTIONS.es.length);
  assert.equal(EXCEPTION_REPLIES.length, EXCEPTIONS.en.length);
  for (const { answers, id, source } of CASES) {
    assert.equal(answers.filter(({ right }) => right).length, 1, id);
    assert.match(source.url, /^https:\/\//);
  }
  assert.ok(PROMPTS.filter(({ yours }) => yours).length >= 3 && PROMPTS.filter(({ yours }) => !yours).length >= 5);
});

test('one is not said like many, and no sentence is left half filled', () => {
  const [english, spanish] = LANGUAGES.map((one) => speaker(one).words);
  assert.deepEqual([english('doorsLeft', { n: 1, left: 3 }), english('doorsLeft', { n: 2, left: 1 })], ['You keep 1, and there are 3 I haven’t tried yet.', 'You keep 2, and there is 1 I haven’t tried yet.']);
  assert.deepEqual([spanish('doorsShut', { all: 1 }), spanish('doorsShut', { all: 4 })], ['Cumples tu única regla. Solo puedo copiarte.', 'Las cumples todas. Solo puedo copiarte.']);
  assert.deepEqual([spanish('spotLeft', { n: 1 }), spanish('spotLeft', { n: 3 })], ['Queda 1', 'Quedan 3']);
  assert.deepEqual(LANGUAGES.map((one) => speaker(one).date('2026-12-28')), ['Monday 28 December', 'lunes 28 de diciembre']);
  assert.match(english('doorsNone', { all: 1 }), /^You have 1 rule\. /);
  assert.match(english('doorsNone', { all: 4 }), /^You have 4 rules\. /);
  for (const [name, both] of Object.entries(WORDS)) {
    const [first, second] = both.map((words) => new Set([...words.matchAll(/\{(\w+)/g)].map(([, key]) => key)));
    assert.deepEqual([...first].sort(), [...second].sort(), `${name} says the same in both`);
    for (const say of [english, spanish]) for (const n of [1, 2]) assert.doesNotMatch(say(name, Object.fromEntries([...first].map((key) => [key, n]))), /[{}|]|undefined/, name);
  }
});

test('the phone teaches the same rules the page is checked for', () => {
  for (const id of Object.keys(RULES)) assert.ok(map.habits[id], id);
  assert.deepEqual(Object.keys(map.habits).filter((id) => !RULES[id]).sort(), ['partner_same', 'portal_proof'], 'these two are not something a person does');
});
