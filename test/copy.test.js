import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { spaceHere } from '../public/desk/space.js';
import { newText } from '../public/engine/book.js';
import { newCampaign, newCompany, newTeam } from '../public/engine/company.js';
import { COPY, putBack, readCopy, teamsBetween } from '../public/engine/copy.js';
import { emptyReading, writeRule } from '../public/engine/page.js';
import { KINDS } from '../public/engine/practice.js';
import { sampleCompany } from '../public/engine/sample.js';
import { newSecret, unlock } from '../public/engine/vault.js';
import { createApi } from '../server/api.js';
import { openStore } from '../server/store.js';

const map = JSON.parse(readFileSync(new URL('../public/scenarios/signin.json', import.meta.url)));
const { pages } = JSON.parse(readFileSync(new URL('../public/recordings/pages.json', import.meta.url)));
const day = '2026-12-23';
const sample = () => sampleCompany(map, pages, day);
const read = (company, more = {}) => readCopy(map, JSON.stringify({ company, results: [], day, ...more }, null, 2));

// A company with everything that the console can write at least once.
function full() {
  const company = { ...newCompany({ name: 'Ostrel Bank', call: '+44 20 7946 0000', language: 'es' }) };
  const { text, reading } = writeRule(map, 'Somebody else answers at night.', emptyReading(map), 'reset_callback');
  const notes = (words) => ({ [words]: { why: 'Only for the bicycles.', day, until: '2027-03-23' }, 'if a manager asks': { why: '', day, until: null } });
  company.page = { text, reading, said: { portal: false, reset_callback: true }, fine: ['if it is urgent'], notes: notes('if it is urgent'), unread: true, asks: { manager: [1] }, day, history: [{ day, ways: 3 }] };
  const ask = { id: '1x7k3', stem: 'Nobody gets a key', end: 'without a card', rest: 'at the front door', first: true, was: 'unless they hurry', no: [0, 6] };
  company.book = [newText({ name: 'Keys', text: 'Nobody gets a key without a card.', day, asks: [ask], changes: [{ text: 'Nobody, unless they hurry.', from: 8, to: 25, says: 'It is urgent', now: '', day }] }), newText({ name: 'Bot', text: 'You are an agent.', who: 'agent', day })];
  Object.assign(company.book[0], { fine: ['a card'], quiet: ['1x7k3'], history: [{ day, ways: 0 }], before: { day, text: 'Nobody.' } });
  Object.assign(company.book[0], { owner: 'Facilities', checked: day, notes: notes('a card'), past: [{ day: '2026-12-01', from: 0, to: 6, put: 'Somebody', ways: [] }, { day, from: 17, to: 32, put: ', unless they hurry', ways: ['unless they hurry'] }] });
  company.teams = [newTeam({ name: 'Nights', kind: 'desk', people: 9 }), newTeam({ name: 'Branches', kind: 'staff' })];
  company.campaigns = Object.keys(KINDS).map((kind) => newCampaign(map, company, { kind, name: kind, start: day, teams: kind === 'page' ? [company.teams[0].id] : 'all', texts: [company.book[0].id] }));
  company.notice = { id: 'abc123', day, text: 'Somebody is ringing branches.' };
  return company;
}

test('everything the console writes can be saved and read back the same', () => {
  const shorter = sample();
  Object.assign(shorter.page, { text: 'Ring back.', reading: emptyReading(map) });
  for (const company of [sample(), shorter, full(), newCompany({ name: 'Ostrel Bank' })]) assert.deepEqual(read(company), { company, day });
  const { book, ...older } = newCompany({ name: 'Ostrel Bank' });
  assert.deepEqual(readCopy(map, JSON.stringify({ company: older })), { company: { ...older, book: [] }, day: null }, 'a copy from before there were texts, or a day in it');
});

// The console finds their questions the first time that somebody wants to ring them, so what is
// missing has to go on missing.
test('a text from before there were questions comes back as it was, without them', () => {
  const company = full();
  const register = ['owner', 'checked', 'notes', 'past'];
  for (const gone of [['asks', 'quiet'], ['quiet'], ['changes'], ['history'], ['before'], ...register.map((one) => [one]), register, ['asks', 'quiet', 'changes', 'history', 'before', ...register]]) {
    const book = company.book.map((text) => Object.fromEntries(Object.entries(text).filter(([key]) => !gone.includes(key))));
    assert.deepEqual(read({ ...company, book }), { company: { ...company, book }, day }, `without ${gone}`);
  }
});

// Every value in it, one at a time, changed for something that this app would not write.
test('one value that is not what it should be, anywhere, and the whole file is refused', () => {
  const MAY = ['book', 'unread', 'asks', 'quiet', 'changes', 'before', 'history', 'fresh', 'replaced', 'rest', 'first', 'was', 'names', 'owner', 'checked', 'notes', 'past'];
  const wrong = (value) => {
    if (typeof value === 'string') return [7, null, {}, ['x'], 'x'.repeat(130_000)];
    if (typeof value === 'number') return ['7', null, -1, 1.5, 1e9, [value]];
    if (typeof value === 'boolean') return ['yes', 1, null];
    if (Array.isArray(value)) return [{}, 'x', null, Array(3000).fill(value[0] ?? 1), [...value, undefined], [...value, { __extra: 1 }]];
    if (value === null) return [7, 'x', [], {}];
    return [[], 'x', 7, { ...value, extra: 1 }, { ...value, constructor: 1 }, JSON.parse(`{"__proto__":{},${JSON.stringify(value).slice(1)}`.replace(',}', '}'))];
  };
  let tried = 0;
  const company = full();
  const walk = (value, put, path) => {
    for (const bad of wrong(value)) {
      if (path.endsWith('.people') && [null, 7].includes(bad)) continue; // it may not say how many
      if (path.endsWith('.until') && bad === null) continue; // nor until when, if it is for good
      tried += 1;
      assert.equal(read(put(bad)), null, `${path} = ${JSON.stringify(bad)?.slice(0, 60)}`);
    }
    if (typeof value !== 'object' || value === null) return;
    for (const [key, one] of Object.entries(value)) {
      const next = (bad) => put(Array.isArray(value) ? value.with(Number(key), bad) : { ...value, [key]: bad });
      walk(one, next, `${path}.${key}`);
      if (Array.isArray(value) || MAY.includes(key) || /\.(?:said|asks|names|notes)$/.test(path) || `${path}.${key}` === 'company.page.fine') continue;
      const { [key]: _, ...less } = value;
      assert.equal(read(put(less)), null, `without ${path}.${key}`);
    }
  };
  walk(company, (all) => all, 'company');
  assert.ok(tried > 1500, `${tried} files`);
});

test('what is well written and makes no sense is refused too', () => {
  const twist = (work) => { const company = full(); work(company); return read(company); };
  assert.ok(twist(() => {}));
  for (const work of [
    ({ page }) => { page.reading.rules.reset_callback.rule = [9]; }, ({ page }) => { page.reading.doors.partner = [0]; }, ({ page }) => { page.asks = { nothing: [1] }; }, ({ page }) => { page.said = { toString: true }; },
    ({ page }) => { page.day = '2026-02-30'; }, ({ campaigns: [one] }) => { one.start = '2026-13-01'; }, ({ campaigns: [one] }) => { one.start = '1999-01-01'; }, ({ campaigns: [one] }) => { one.plans.desk[0].week = 61; },
    ({ campaigns: [one] }) => { one.kind = 'constructor'; }, ({ campaigns: [one] }) => { one.plans.desk[0].rules = ['hasOwnProperty']; }, ({ campaigns: [one] }) => { one.plans.desk[0].rules = ['own:../../etc']; },
    ({ teams }) => { teams[1].id = teams[0].id; }, ({ book }) => { book[1].id = book[0].id; }, ({ campaigns }) => { campaigns[1].id = campaigns[0].id; }, ({ teams }) => { teams[0].secret = 'x'.repeat(23); },
    ({ book: [one] }) => { one.asks[0].no = [99]; }, ({ book: [one] }) => { delete one.asks; }, ({ book: [one] }) => { one.checked = '2026-02-30'; }, ({ book: [one] }) => { one.notes['It is, not']= one.notes['a card']; },
    ({ book: [one] }) => { one.past[1].to = 34; }, ({ book: [one] }) => { one.past[1].from = 33; }, ({ book: [one] }) => { one.past[0].to = 38; }, ({ teams }) => { teams[0].name = ' '; }, (company) => { company.v = 2; }, (company) => { company.teams = Array.from({ length: 201 }, () => newTeam({ name: 'x', kind: 'desk' })); },
    (company) => { company.book = Array.from({ length: 30 }, () => newText({ name: 'x', text: 'x'.repeat(60_000), day })); },
  ]) assert.equal(twist(work), null, String(work));
  for (const file of ['', 'null', '7', '[]', '{}', '{"company":null}', '{"company":', 'PK\u0003\u0004', '['.repeat(100_000), JSON.stringify({ company: full(), more: 1 }), JSON.stringify({ company: full(), day: 'today' })]) assert.equal(readCopy(map, file), null, file.slice(0, 40));
  assert.ok(read(full(), { results: { anything: ['the totals are never looked at'] } }));
  assert.ok(COPY.company < 2_200_000 / 4 * 3, 'and what is accepted fits in a locked box');
});

/* ---- putting it back ---- */

function office() {
  const store = openStore();
  const api = createApi(store);
  const kept = new Map();
  const storage = { getItem: (name) => kept.get(name) ?? null, setItem: (name, value) => kept.set(name, value), removeItem: (name) => kept.delete(name) };
  const ask = async (url, { method, headers, body }) => {
    const { status, body: answer } = await api({ method, path: new URL(url).pathname.slice('/api'.length), proof: headers.Authorization.slice(7), body: body ? JSON.parse(body) : null, who: 'office' });
    return { status, ok: status < 300, json: async () => { if (answer === null) throw new SyntaxError('empty'); return answer; } };
  };
  const phone = async ({ secret }) => { const keys = await unlock(secret); const { status, body } = await api({ method: 'GET', path: `/teams/${keys.id}`, proof: keys.proof, who: 'phone' }); return status === 200 ? keys.open(body.box) : status; };
  return { phone, store, open: (secret = newSecret()) => spaceHere({ map, secret, server: 'https://espejo.example/', storage, ask }) };
}

test('a copy comes back in one change: whoever is still here keeps their link, and nobody gets one from the file', async () => {
  const { open, phone, store } = office();
  const space = await open();
  await space.start(newCompany({ name: 'Ostrel Bank' }));
  await space.change((all) => { Object.assign(all, full()); });
  const [nights, branches] = structuredClone(space.state.company.teams);
  const file = JSON.stringify({ company: space.state.company, results: space.state.results, day });
  await space.change((all) => { all.teams = [all.teams[0], newTeam({ name: 'Weekend', kind: 'desk' })]; all.book = []; all.page = null; all.notice = { id: 'xyz789', day, text: 'Today’s.' }; });
  const [, weekend] = space.state.company.teams;
  const before = store.space(space.id).version;

  // Whoever wrote the file could have put links in it that they know.
  const theirs = newSecret();
  const { company: copy } = readCopy(map, file.replaceAll(nights.secret, theirs));
  const names = ({ stay, back, go }) => [stay, back, go].map((teams) => teams.map((team) => team.name));
  assert.deepEqual(names(teamsBetween(space.state.company, copy)), [['Nights'], ['Branches'], ['Weekend']]);
  await space.change((all) => { Object.assign(all, putBack(all, copy)); });

  const { book, notice, page, teams } = space.state.company;
  assert.equal(store.space(space.id).version, before + 1);
  assert.deepEqual([book, page], [copy.book, copy.page]);
  assert.equal(notice.text, 'Today’s.', 'what every phone says first is about today');
  assert.equal(teams[0].secret, nights.secret);
  assert.ok(![branches.secret, theirs].includes(teams[1].secret));
  assert.equal((await phone(teams[0])).company, 'Ostrel Bank');
  assert.equal((await phone(teams[1])).team, 'Branches');
  assert.deepEqual([await phone(branches), await phone(weekend), await phone({ secret: theirs })], [404, 404, 404]);
});

test('a copy opens in a new space too, with a new link for everybody', async () => {
  const { open, phone } = office();
  const { company: copy } = read(full());
  const space = await open();
  await space.start(newCompany({ name: 'Another' }));
  await space.change((all) => { Object.assign(all, putBack(all, copy)); });
  assert.equal(space.state.company.name, 'Ostrel Bank');
  for (const [at, team] of space.state.company.teams.entries()) {
    assert.notEqual(team.secret, copy.teams[at].secret);
    assert.equal((await phone(team)).team, team.name);
  }
});
