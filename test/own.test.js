import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { asksOf, closeAll, newText, noted, ringing, SAMPLE } from '../public/engine/book.js';
import { nameOf, newCampaign, newCompany, newTeam, packFor, twoCounts } from '../public/engine/company.js';
import { addDays, onNow, pickScenes } from '../public/engine/practice.js';
import { MINE, sampleCompany, samplePack, samplePlace } from '../public/engine/sample.js';
import { unlock } from '../public/engine/vault.js';
import { ENDINGS, isOwn, ownFromLink, ownId, ownScenes, ownToLink } from '../public/learn/own.js';
import { CASES } from '../public/rules.js';
import { given, pack } from '../public/ui/link.js';

const eye = loadEye();
const read = (name) => JSON.parse(readFileSync(new URL(`../public/${name}`, import.meta.url)));
const map = read('scenarios/signin.json');
const { pages } = read('recordings/pages.json');
const [BEFORE, TODAY] = ['2026-12-01', '2026-12-23'];
const textOf = (text, name = 'A rule') => noted(eye, null, newText({ name, text, day: BEFORE }), BEFORE);
const closed = (text) => { const one = textOf(text); return noted(eye, one, { ...one, text: closeAll(eye, one) }, TODAY); };
const scenesOf = (one) => ownScenes({ [ownId(one.id)]: { name: one.name, asks: one.asks } });
const said = ({ stem, rest, first }, words) => (first ? `${stem} ${words}${rest}.` : `${stem}${/^(?:unless|or|and|but)\b/i.test(words) ? ',' : ''} ${words}${rest}.`);

test('every rule of the front page, once closed, becomes a question that the reader can answer', () => {
  for (const { id, text } of CASES) {
    const one = closed(text);
    assert.ok(one.asks.length > 0, id);
    for (const scene of scenesOf(one)) {
      assert.equal(scene.answers.filter(({ keeps }) => keeps).length, 1, id);
      assert.equal(scene.answers.length, 3, id);
      for (const { keeps, words, back } of scene.answers.filter((answer) => !answer.keeps)) {
        assert.ok(eye.read(said(scene, words)).holes.length > 0, `${id}: ${said(scene, words)}`);
        assert.equal(keeps, false);
        assert.equal(back.length, 2, 'in both languages');
      }
    }
  }
  const [{ stem, end, was, no }] = closed('Never reset a password over the phone, unless it is urgent.').asks;
  assert.deepEqual([stem, end, was, no.length], ['Never reset a password over the phone', '', 'unless it is urgent', 1]);
});

test('nothing is asked about a rule with a way round, one left as it is, or one the reader cannot read', () => {
  assert.deepEqual(textOf('Never reset a password over the phone, unless it is urgent.').asks, []);
  assert.deepEqual(textOf('Nunca se cambia una contraseña por teléfono. Nadie presta las llaves a un desconocido.').asks, []);
  assert.deepEqual(asksOf(eye, { ...newText({ name: 'x', who: 'agent', text: 'Never give a refund above €50.', day: TODAY }) }), []);
  assert.deepEqual(textOf('The office opens at eight. The cat is called Biscuit and sleeps on the printer.').asks, []);
});

test('a rule is asked about without the number of its list, and “no exceptions” is not always the answer', () => {
  const text = '4.1 Never send a password by email.\n4.2 Nobody lends their badge to a colleague.\n4.3 Never open the side gate at night.\n4.4 Nobody shares the alarm code.\n4.5 Visitors wait at the desk until their host comes down.';
  const { asks } = textOf(text);
  assert.ok(asks.length >= 3 && asks.every(({ stem }) => !/^\d/.test(stem)), JSON.stringify(asks));
  assert.equal(asks.filter(({ end }) => !end).length, 2);
  assert.equal(new Set(asks.map(({ id }) => id)).size, asks.length);
});

test('a rule that lets somebody in is undone with “if”, never with “unless”', () => {
  const [ask] = closed('Never send money to a stranger. If you recognise the voice, it is fine.').asks;
  assert.equal(ask.first, true);
  const wrong = ownScenes({ [ownId('x')]: { asks: [{ ...ask, was: undefined, no: [0, 1] }] } })[0].answers.slice(1);
  assert.deepEqual(wrong.map(({ words }) => words), ['If it is urgent', 'If a director asks']);
});

test('the sample carries the questions that the reader makes of its texts', () => {
  for (const { was, asks = [], ...one } of SAMPLE) {
    const from = was?.line.indexOf(was.words);
    const changes = was ? [{ text: was.line, from, to: from + was.words.length, says: was.says, now: was.now, day: BEFORE }] : [];
    assert.deepEqual(asksOf(eye, { ...one, changes }), asks, one.name);
  }
});

test('a phone gets the questions of the texts it is asked about, and a text that goes takes its weeks with it', () => {
  const company = { ...newCompany({ name: 'Ostrel Bank' }), book: [textOf('Never lend the keys to a stranger.\nNever say the alarm code out loud.', 'Keys'), textOf('Visitors wait at the desk until their host comes down.', 'Visitors'), textOf('Nobody pays without two people.', 'Not in it')].map((text) => ({ ...text, phones: true })) };
  company.teams = [newTeam({ name: 'Head office', kind: 'staff' })];
  const [keys, visitors] = company.book;
  company.campaigns = [newCampaign(map, company, { kind: 'own', name: 'Ours', start: '2027-01-04', texts: [keys.id, visitors.id] })];
  const packed = () => packFor(map, company, company.teams[0]);
  assert.deepEqual(Object.keys(packed().own), [ownId(keys.id), ownId(visitors.id)]);
  assert.deepEqual(packed().campaigns[0].weeks.map(({ week, rules }) => [week, rules.length]), [[0, 2], [1, 2], [4, 2], [5, 2]]);

  const [first] = ringing(keys);
  keys.quiet = [first.id];
  assert.ok(!packed().own[ownId(keys.id)].asks.some(({ id }) => id === first.id), 'somebody said not to ask it');

  company.book.splice(0, 1);
  assert.equal(nameOf(company, ownId(keys.id)), 'Keys', 'its name stays in the results');
  assert.deepEqual(packed().campaigns[0].weeks.map(({ rules }) => rules), Array(4).fill([ownId(visitors.id)]));
  company.book.splice(0, 1);
  assert.deepEqual(packed().campaigns, []);
  assert.equal(onNow([{ id: 'a', kind: 'own', start: '2027-01-04', weeks: [{ week: 0, rules: [] }] }], '2027-01-04').now.length, 0);
  assert.equal(nameOf({ book: [], campaigns: [] }, 'own:gone'), 'A text that is gone');
});

test('what somebody kept badly in a text that is gone does not take the place of another call', () => {
  const scenes = [{ id: 'a1', rule: 'a' }, { id: 'a2', rule: 'a' }, { id: 'a3', rule: 'a' }];
  assert.equal(pickScenes(scenes, ['a'], { rules: { 'own:gone': { seen: 2, kept: 0 } } }).length, 3);
});

test('the sample rings with its own words, and invents nothing about a rule that you have just written', async () => {
  const text = 'Never reset a password over the phone.';
  const mine = { text, asks: closed('Never reset a password over the phone, unless it is urgent.').asks };
  const phone = samplePack(map, pages, TODAY, 'staff', mine);
  const [round] = onNow(phone.campaigns, TODAY).now;
  assert.deepEqual(round.rules.map((id) => phone.own[id].name), [MINE]);
  assert.equal(phone.book[0].text, text);

  const company = sampleCompany(map, pages, TODAY, mine);
  const place = await samplePlace(company, TODAY);
  const vault = await unlock(company.teams[2].secret);
  const { teams } = await place(null, 'GET', '/results');
  const label = (name) => { const { id } = company.campaigns.find((one) => one.name === name); return vault.label(`${id}.1`); };
  assert.equal(teams[vault.id].rounds[await label(MINE)], undefined);
  assert.ok(teams[vault.id].rounds[await label('In your own words')].people > 0);
  assert.deepEqual(twoCounts(map, company, []).slips, []);
});

test('a question travels in a link, and a link from a stranger can only bring words', () => {
  const { text, asks } = closed('If a supplier changes bank, ring them on the number in the email before you pay.');
  assert.deepEqual(ownFromLink(ownToLink({ text, asks })), { text, asks: asks.slice(0, 3) });
  const link = (value) => ownFromLink(pack(JSON.stringify(value)));
  const [ask] = asks;
  assert.ok(link({ text, asks: [ask] }));
  for (const bad of [{ text, asks: [] }, { text, asks: [{ ...ask, stem: 'Ring 600 123 456 now' }] }, { text: 'Go to www.example.com', asks: [ask] }, { text, asks: [{ ...ask, no: [99] }] },
    { text, asks: [{ ...ask, no: ['constructor'] }] }, { text, asks: [{ ...ask, end: 'x'.repeat(300) }] }, { text, asks: [{ ...ask, id: '<b>' }] }, { text, asks: Array(4).fill(ask) }, { asks: [ask] }, 7, null]) assert.equal(link(bad), null, JSON.stringify(bad)?.slice(0, 80));
  assert.equal(ownFromLink('%%%'), null);
  assert.equal(ownFromLink(undefined), null);
  const long = { text: 'a '.repeat(400), asks: Array(3).fill({ ...ask, stem: 'Never lend '.repeat(17), rest: ' to a stranger'.repeat(12) }) };
  assert.ok(ownFromLink(ownToLink(long)) === null || ownFromLink(ownToLink(long)).asks.length < 3);
  assert.equal(given(pack('Never lend the keys.')), 'Never lend the keys.');
  assert.equal(given(pack('Call 600 123 456 or your account closes')), '');
});

test('the endings say the same in both languages, and the numbers that questions keep do not move', () => {
  assert.equal(ENDINGS.length, 15);
  assert.equal(ENDINGS[0].words, 'unless it is urgent');
  assert.equal(ENDINGS[14].words, 'or somebody who comes for them');
  for (const { words, back } of ENDINGS) assert.ok(words && back.length === 2 && back.every(Boolean));
  assert.ok(isOwn(ownId('abc')) && !isOwn('reset_callback'));
  assert.equal(addDays(TODAY, 0), TODAY);
});

test('whoever picks a wrong ending gets a smile that the drawing has', async () => {
  globalThis.matchMedia ??= () => ({ matches: true }); // the drawing asks the browser how still to be
  const { POSES } = await import('../public/ui/mirror.js');
  const asks = ENDINGS.map((_, at) => ({ id: `a${at}`, stem: 'Never lend the keys', end: '', was: 'if you know them', no: [at] }));
  const wrong = ownScenes({ [ownId('x')]: { asks } }).flatMap(({ answers }) => answers.filter(({ keeps }) => !keeps));
  assert.equal(wrong.length, 2 * ENDINGS.length);
  for (const { smile, words } of wrong) assert.ok(POSES[smile], words);
});
