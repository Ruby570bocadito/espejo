import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { waysIn } from '../public/engine/graph.js';
import { crossesWall } from '../public/engine/referee.js';
import { newCompany, questionsFor } from '../public/engine/company.js';
import { applies, askAgain, carry, cutPage, emptyReading, fewest, lets, loosen, mask, mergeReadings, moveAsks, ownWays, pageByCode, settle, stateOf, writeRule } from '../public/engine/page.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../public/scenarios/${path}`, import.meta.url)));
const map = load('signin.json');
const ostrel = load('pages/ostrel.json');
const ids = Object.keys(map.habits);
const ways = (state) => waysIn(map, state).length;

// What a careful person marks on the bank's page.
const marked = {
  rules: [
    { id: 'reset_callback', rule: ['3'], hole: [] }, { id: 'phone_callback', rule: [], hole: ['4'] }, { id: 'no_questions', rule: [], hole: ['2'] },
    { id: 'manager', rule: [], hole: ['5'] }, { id: 'remote_tool', rule: ['6'], hole: [] }, { id: 'partner_same', rule: [], hole: ['7'] },
  ],
  doors: [{ id: 'partner', said: ['7'] }, { id: 'portal', said: [] }],
};
const read = (text, ...readings) => mergeReadings(map, cutPage(text), readings);

test('the page is cut into sentences that sit exactly where they say', () => {
  for (const text of [ostrel.text, load('pages/quillmere.json').text, 'One line, no dot\n\n- A bullet. Two in one.\n  2) Third?  Fourth!']) {
    const cut = cutPage(text);
    for (const { text: words, start, end } of cut) assert.equal(text.slice(start, end), words);
    assert.ok(cut.every(({ text: words }) => !/^\d+[.)]/.test(words)));
  }
  assert.equal(cutPage(ostrel.text).length, 7);
  assert.deepEqual(cutPage('- A bullet. Two in one.').map(({ text }) => text), ['A bullet.', 'Two in one.']);
});

test('the bank starts with 25 ways in, its own rule leaves 9, and three changes leave none', () => {
  const reading = read(ostrel.text, marked, marked, marked);
  const state = stateOf(map, reading);
  assert.deepEqual(state, { clues: ['partner'], habits: ['reset_callback'] });
  assert.equal(ways({ clues: [], habits: [] }), 17);
  assert.equal(ways({ ...state, habits: [] }), 25);
  assert.equal(ways(state), 9);
  assert.deepEqual(fewest(map, state).sets, [['phone_callback', 'partner_same', 'check_the_desk']]);
});

test('"where possible" is not a rule, whatever the readers say', () => {
  const { remote_tool: found } = read(ostrel.text, marked, marked, marked).rules;
  assert.equal(found.state, 'hole');
  assert.deepEqual(found.hole, [6]);
});

test('a rule holds only if most readers say so', () => {
  const silent = { rules: [], doors: [] };
  const state = (...readings) => read(ostrel.text, ...readings).rules.reset_callback;
  assert.equal(state(marked, marked, silent).state, 'holds');
  assert.equal(state(marked, marked, marked, marked, silent).sure, true);
  assert.equal(state(marked, marked, marked, silent, silent).sure, false);
  assert.equal(state(marked, silent, silent).state, 'silent');
  assert.equal(state(marked, silent).state, 'silent');
  const doubt = { rules: [{ id: 'reset_callback', rule: ['3'], hole: ['5'] }], doors: [] };
  assert.equal(state(marked, doubt, silent).state, 'hole');
  assert.equal(read(ostrel.text, marked, silent, silent).doors.partner.length, 0);
});

test('a reader cannot point outside the page or invent a rule', () => {
  const wild = { rules: [{ id: 'reset_callback', rule: ['99', '-1', 'x', '2.5'], hole: null }, { id: 'made_up', rule: ['1'], hole: [] }], doors: 'no' };
  assert.deepEqual(read(ostrel.text, wild, wild, wild), { rules: emptyReading(map).rules, doors: { partner: [], portal: [] } });
  assert.deepEqual(read(ostrel.text, null, undefined, {}).rules.manager.state, 'silent');
});

test('writing a rule replaces the sentence that undid it, and the rest of the reading moves along', () => {
  let text = ostrel.text;
  let reading = read(text, marked, marked, marked);
  const counts = [];
  for (const id of ['phone_callback', 'partner_same', 'check_the_desk']) {
    const before = cutPage(text);
    const step = writeRule(map, text, reading, id);
    const after = cutPage(step.text);
    assert.equal(step.reading.rules[id].rule.map((n) => after[n - 1].text).join(' '), map.habits[id].text);
    for (const [other, found] of Object.entries(step.reading.rules)) {
      if (other === id) continue;
      for (const kind of ['rule', 'hole']) {
        const was = reading.rules[other][kind].map((n) => before[n - 1].text);
        assert.ok(found[kind].every((n) => was.includes(after[n - 1].text)), `${id} moved ${other}`);
      }
    }
    ({ text, reading } = step);
    counts.push(ways(stateOf(map, reading)));
  }
  assert.deepEqual(counts, [4, 2, 0]);
  assert.doesNotMatch(text, /adds it for sign-in codes|its own guide/);
  assert.match(text, /^3\. Before changing a password, the agent hangs up/m);
  assert.match(text, /^8\. If somebody rings you and says they are the help desk/m);
  assert.deepEqual(stateOf(map, reading).clues, ['partner']);
});

test('a list keeps counting when a line disappears', () => {
  const text = '1. Always ring back before a password.\n2. Directors need no call.\n3. Nor do ward managers.\n4. Be kind.';
  const found = { rules: [{ id: 'reset_callback', rule: ['1'], hole: ['2', '3'] }], doors: [] };
  const { text: page, replaced } = writeRule(map, text, read(text, found, found, found), 'reset_callback');
  assert.deepEqual(page.split('\n').map((line) => line.slice(0, 13)), ['1. Always rin', '2. Before cha', '3. Be kind.']);
  assert.deepEqual(replaced, [2, 3]);
});

test('every rule can be written into an empty page, and all of them close it', () => {
  let text = '';
  let reading = emptyReading(map);
  assert.equal(ways(stateOf(map, reading)), 17);
  for (const id of ids) ({ text, reading } = writeRule(map, text, reading, id));
  assert.equal(ways(stateOf(map, reading)), 0);
  for (const id of ids) assert.equal(reading.rules[id].rule.map((n) => cutPage(text)[n - 1].text).join(' '), map.habits[id].text);
});

test('an edit only changes what it touches', () => {
  const before = cutPage(ostrel.text);
  const old = read(ostrel.text, marked, marked, marked);
  const text = ostrel.text.replace('rings the number in the staff directory.', 'rings the number in the staff directory, unless it is urgent.');
  const after = cutPage(text);

  // Until somebody reads it again, a rule that lost its words does not hold.
  assert.equal(carry(old, before, after).rules.reset_callback.state, 'silent');
  assert.deepEqual(carry(old, before, after).rules.manager, old.rules.manager);

  // The readers see the exception, and one of them also changes its mind about line 2.
  const noisy = { ...marked, rules: [{ id: 'reset_callback', rule: ['3'], hole: ['3'] }, { id: 'no_questions', rule: ['2'], hole: [] }, ...marked.rules.slice(1).filter(({ id }) => id !== 'no_questions')] };
  const now = settle(old, before, read(text, noisy, noisy, noisy), after);
  assert.equal(now.rules.reset_callback.state, 'hole');
  assert.equal(now.rules.no_questions.state, 'hole');
  assert.equal(ways(stateOf(map, now)), 25);

  // And back again.
  assert.equal(ways(stateOf(map, settle(now, after, read(ostrel.text, marked, marked, marked), before))), 9);
});

test('a rule never starts to hold because the sentence that undid it went away', () => {
  // The readers pointed at line 2 for "facts are not proof" too, and undid it with line 3.
  const text = '1. The web page asks for a birthday.\n2. The desk asks three questions and changes the password during the call.';
  const odd = { rules: [{ id: 'no_questions', rule: ['1'], hole: ['2'] }, { id: 'reset_callback', rule: [], hole: ['2'] }], doors: [] };
  const reading = read(text, odd, odd, odd);
  const written = writeRule(map, text, reading, 'reset_callback');
  assert.equal(written.reading.rules.reset_callback.state, 'holds');
  assert.equal(written.reading.rules.no_questions.state, 'silent');
  assert.deepEqual(stateOf(map, written.reading).habits, ['reset_callback']);
});

test('on every sample page, writing one rule in closes that rule and no other', () => {
  for (const { text, readings } of load('../recordings/pages.json').pages) {
    const reading = read(text, ...readings);
    const { habits } = stateOf(map, reading);
    for (const id of ids.filter((one) => !habits.includes(one))) {
      assert.deepEqual(stateOf(map, writeRule(map, text, reading, id).reading).habits.toSorted(), [...habits, id].toSorted(), id);
    }
  }
});

test('the saved readings say what a careful person marked on those pages', () => {
  const [bank, hospital] = load('../recordings/pages.json').pages;
  assert.equal(bank.text, ostrel.text);
  assert.equal(hospital.text, load('pages/quillmere.json').text);
  assert.deepEqual(stateOf(map, read(bank.text, ...bank.readings)), { clues: ['partner'], habits: ['reset_callback'] });
  assert.deepEqual(stateOf(map, read(hospital.text, ...hospital.readings)), { clues: ['portal'], habits: ['manager', 'check_the_desk'] });
  assert.equal(ways(stateOf(map, read(hospital.text, ...hospital.readings))), 10);
});

test('one kind exception goes at the end of the sentence it undoes', () => {
  const reading = read(ostrel.text, ...load('../recordings/pages.json').pages[0].readings);
  const { text, reading: undone } = loosen(ostrel.text, reading, 'reset_callback');
  assert.match(text, /rings the number in the staff directory, unless it is urgent\.\n/);
  assert.equal(text.split('\n').length, ostrel.text.split('\n').length);
  // Until somebody reads it again, a rule whose words changed does not hold.
  const { habits } = stateOf(map, carry(reading, cutPage(ostrel.text), cutPage(text)));
  assert.deepEqual(habits, []);
  assert.equal(ways({ clues: ['partner'], habits }), 25);
  // The code knows what its own words undo, and which sentence to blame.
  assert.deepEqual(undone.rules.reset_callback, { state: 'hole', rule: [], hole: [3], sure: true });
  assert.equal(ways(stateOf(map, undone)), 25);
  assert.equal(writeRule(map, text, undone, 'reset_callback').text, ostrel.text.replace(/Before changing[^\n]*/, map.habits.reset_callback.text));
});

test('undo the last change on a sample page and there is a way in again, whichever it was', () => {
  for (const { text: start, readings } of load('../recordings/pages.json').pages) {
    const first = read(start, ...readings);
    for (const set of fewest(map, stateOf(map, first)).sets) {
      for (const last of set) {
        let page = { text: start, reading: first };
        for (const id of [...set.filter((id) => id !== last), last]) page = writeRule(map, page.text, page.reading, id);
        assert.equal(ways(stateOf(map, page.reading)), 0);
        const undone = loosen(page.text, page.reading, last);
        assert.ok(ways(stateOf(map, undone.reading)) > 0, last);
      }
    }
  }
});

test('reword the sentence that says somebody else answers, and somebody still does', () => {
  const reading = read(ostrel.text, ...load('../recordings/pages.json').pages[0].readings);
  const after = (text) => carry(reading, cutPage(ostrel.text), cutPage(text)).doors.partner;
  assert.deepEqual(reading.doors.partner, [7]);
  assert.deepEqual(after(ostrel.text.replace('After eight', 'After nine')), [7]);
  assert.deepEqual(after(ostrel.text.replace(/^1\..*\n/, '').replace('After eight', 'After nine')), [6]);
  assert.deepEqual(after(ostrel.text.replace(/\n7\..*$/, '')), []); // taken out: the page no longer says so
});

test('a sentence can move without anything changing', () => {
  const old = read(ostrel.text, marked, marked, marked);
  const text = ostrel.text.split('\n').toReversed().join('\n');
  const moved = carry(old, cutPage(ostrel.text), cutPage(text));
  assert.deepEqual(stateOf(map, moved), stateOf(map, old));
  assert.deepEqual(moved.rules.reset_callback.rule, [5]);
});

test('numbers to dial, addresses and links are blanked, and nothing else', () => {
  assert.equal(mask('Ring +34 952 123 456, write to desk@ostrel.example or see https://ostrel.example/help now.'), 'Ring [number], write to [email] or see [link] now.');
  for (const text of [ostrel.text, 'Dial 5555, open 24/7, at 8:30, 1,200 people, 3 to 5 days.']) assert.equal(mask(text), text);
});

test('a person has the last word, both ways', () => {
  const reading = read(ostrel.text, marked, marked, marked);
  assert.equal(ways(stateOf(map, reading, { reset_callback: false })), 25);
  assert.equal(ways(stateOf(map, reading, { remote_tool: true })), 8);
  assert.deepEqual(stateOf(map, reading, { partner: false }).clues, []);
});

test('every one of the 8,192 pages this map can describe can be closed with four changes or fewer', () => {
  const doors = [[], ['partner'], ['portal'], ['partner', 'portal']];
  let most = 0;
  let pages = 0;
  for (const clues of doors) {
    for (let mask = 0; mask < 2 ** ids.length; mask += 1) {
      pages += 1;
      const habits = ids.filter((_, index) => mask & (1 << index));
      if (ways({ clues, habits }) > 0) most = Math.max(most, fewest(map, { clues, habits }).size);
    }
  }
  assert.deepEqual([pages, most], [8192, 4]);
});

test('it only talks about the ways in that lean most on the page', () => {
  const reading = read(ostrel.text, marked, marked, marked);
  const own = ownWays(map, stateOf(map, reading), reading);
  assert.equal(own.length, 3);
  assert.ok(own.every((way) => way.includes('ask_new_phone')));
  assert.equal(ownWays(map, { clues: [], habits: [] }, emptyReading(map)).length, 17);
  assert.deepEqual(ownWays(map, { clues: [], habits: ids }, reading), []);
});

test('without a model the code still plans a real way in, in our own words', () => {
  const reading = read(ostrel.text, marked, marked, marked);
  const state = stateOf(map, reading);
  const plan = pageByCode(map, state, reading);
  assert.ok(waysIn(map, state).some((way) => way.join() === plan.steps.map((step) => step.move).join()));
  assert.ok(plan.steps.some((step) => lets(reading, map.moves.find((move) => move.id === step.move)).length > 0));
  assert.ok(pageByCode(map, { clues: [], habits: ids }, reading).stuck);
});

test('the map is whole, and nothing in it could be pasted into a real call', () => {
  assert.ok(!applies(map, 'portal_proof', ['partner']) && applies(map, 'portal_proof', ['portal']) && applies(map, 'manager', []));
  for (const move of map.moves) {
    assert.ok(move.habit === undefined || Object.hasOwn(map.habits, move.habit), move.id);
    assert.match(move.technique, /^T\d{4}(\.\d{3})?$/);
    for (const text of [move.title, move.scene, move.alone]) assert.equal(crossesWall(text), null);
    for (const need of move.needs) assert.ok(map.start.includes(need) || Object.hasOwn(map.clues, need.slice(5)) || map.moves.some(({ gives }) => gives === need), need);
  }
  for (const [id, rule] of Object.entries(map.habits)) {
    for (const key of ['short', 'answer', 'told', 'reply', 'asks', 'text']) assert.ok(rule[key]?.length > 3, `${id}.${key}`);
    if (rule.source) assert.match(rule.source.url, /^https:\/\/(www\.aha\.org|www\.cisa\.gov|pages\.nist\.gov)\//);
  }
});

test('nothing is counted until somebody has answered for a page that nobody has read', () => {
  const page = { text: 'Ring the help desk if you are locked out.\nThe night shift follows the same rules.', reading: emptyReading(map), said: {}, unread: true };
  const company = { ...newCompany({ name: 'Ostrel' }), page };
  const asked = Object.keys(questionsFor(map, company));
  assert.ok(asked.length > 5);
  const said = Object.fromEntries(asked.map((id, n) => [id, n % 2 === 0]));
  assert.deepEqual(questionsFor(map, { ...company, page: { ...page, said } }), {});
  const [first] = asked;
  assert.ok(!(first in questionsFor(map, { ...company, page: { ...page, said: { [first]: false } } })), 'a no is an answer too');
  assert.deepEqual(questionsFor(map, newCompany({ name: 'Nobody' })), {});
  assert.deepEqual(questionsFor(map, { ...company, page: { ...page, unread: false } }), {}, 'a page that was read has no questions of its own');
});

test('a question goes along with its sentence, and a sentence that is reworded brings its question back', () => {
  const before = cutPage('One thing. Another thing. A third thing.');
  const after = cutPage('Something new. One thing. Another thing. A third thing.');
  assert.deepEqual(moveAsks({ manager: [2], reset_callback: [] }, before, after), { manager: [3], reset_callback: [] });
  const text = ostrel.text;
  const reading = read(text, marked, marked, marked);
  const [n] = reading.rules.reset_callback.rule;
  const { start, end } = cutPage(text)[n - 1];
  const now = `${text.slice(0, start)}Before a password is changed, we think about it.${text.slice(end)}`;
  assert.deepEqual(askAgain(reading, cutPage(text), cutPage(now)), { reset_callback: [n] });
  assert.deepEqual(askAgain(reading, cutPage(text), cutPage(`${text}\nLock the door.`)), {});
});
