import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createSpace, remote } from '../public/desk/space.js';
import { languageOf, newCampaign, newCompany, newTeam, sentenceFor, twoCounts } from '../public/engine/company.js';
import { mergeReadings, writeRule } from '../public/engine/page.js';
import { addDays } from '../public/engine/practice.js';
import { sampleCompany, samplePack, samplePlace } from '../public/engine/sample.js';
import { newSecret, unlock } from '../public/engine/vault.js';
import { createApi } from '../server/api.js';
import { openStore } from '../server/store.js';

const map = JSON.parse(readFileSync(new URL('../public/scenarios/signin.json', import.meta.url)));
const { pages } = JSON.parse(readFileSync(new URL('../public/recordings/pages.json', import.meta.url)));

function server() {
  const store = openStore();
  const api = createApi(store);
  const seen = [];
  const ask = async (url, { method, headers, body }) => {
    const path = new URL(url).pathname.slice('/api'.length);
    seen.push(`${method} ${path.split('/').slice(3, 4)}`.trim());
    const { status, body: answer } = await api({ method, path, proof: headers.Authorization.slice(7), body: body ? JSON.parse(body) : null, who: 'console' });
    return { status, ok: status < 300, json: async () => { if (answer === null) throw new SyntaxError('empty'); return answer; } };
  };
  return { store, seen, open: (secret, sent) => createSpace({ map, secret, sent, call: remote('https://espejo.example/', ask) }) };
}
const pageWith = (ids) => {
  let page = { text: '', reading: mergeReadings(map, [], []) };
  for (const id of ids) page = writeRule(map, page.text, page.reading, id);
  return { ...page, said: {} };
};

test('a space opens with its key and with nothing else', async () => {
  const { open, store } = server();
  const secret = newSecret();
  const mine = await open(secret);
  await mine.start(newCompany({ name: 'Ostrel Bank' }));
  const again = await open(secret);
  await again.load();
  assert.equal(again.state.company.name, 'Ostrel Bank');
  assert.ok(!store.space(mine.id).box.includes('Ostrel'));
  await assert.rejects((await open(newSecret())).load(), /closed/);
});

test('two windows open at once do not undo each other', async () => {
  const { open } = server();
  const secret = newSecret();
  const one = await open(secret);
  await one.start(newCompany({ name: 'Ostrel Bank' }));
  const two = await open(secret);
  await two.load();
  await Promise.all([
    one.change((company) => { company.teams.push(newTeam({ name: 'Nights', kind: 'desk' })); }),
    one.change((company) => { company.call = '4400'; }),
    two.change((company) => { company.teams.push(newTeam({ name: 'Branches', kind: 'staff' })); }),
  ]);
  await one.load();
  assert.deepEqual(one.state.company.teams.map(({ name }) => name).sort(), ['Branches', 'Nights']);
  assert.equal(one.state.company.call, '4400');
});

test('when an old file is put back on the server, a window that has something newer does not lose it', async () => {
  const { open, store } = server();
  const secret = newSecret();
  const one = await open(secret);
  await one.start(newCompany({ name: 'Ostrel Bank' }));
  const yesterday = store.space(one.id);
  await one.change((company) => { company.call = '4400'; });
  store.space = () => yesterday;
  store.saveSpace = () => false;
  await assert.rejects(one.change((company) => { company.name = 'Ostrel'; }), /gone back to an older copy.*save a copy/);
  await assert.rejects(one.again(), /older copy/);
  assert.equal(one.state.company.call, '4400');
});

test('if only the answer gets lost, opening a space again opens the same one', async () => {
  const { store } = server();
  const api = createApi(store);
  let line = false;
  const ask = async (url, { method, headers, body }) => {
    const { status, body: answer } = await api({ method, path: new URL(url).pathname.slice('/api'.length), proof: headers.Authorization.slice(7), body: JSON.parse(body), who: 'console' });
    if (!line) throw new TypeError('the line went down');
    return { status, ok: status < 300, json: async () => answer };
  };
  const secret = newSecret();
  const open = () => createSpace({ map, secret, call: remote('https://espejo.example/', ask) });
  await assert.rejects((await open()).start(newCompany({ name: 'Ostrel Bnak' })), /offline/);
  line = true;
  const mine = await open();
  await mine.start(newCompany({ name: 'Ostrel Bank' }));
  await mine.change((company) => { company.call = '4400'; });
  assert.deepEqual([store.count().spaces, mine.state.version, mine.state.company.name], [1, 3, 'Ostrel Bank']);
});

test('what is too large for the server, or for a proxy on the way, is not taken for a copy without a server', async () => {
  const call = remote('https://espejo.example/', async () => ({ status: 413, ok: false, json: async () => { throw new SyntaxError('a page of nginx'); } }));
  const space = await createSpace({ map, secret: newSecret(), call });
  await assert.rejects(space.start(newCompany({ name: 'Ostrel Bank' })), /more than the server lets through/);
});

test('a phone’s copy is only written when something in it has changed, and a team that goes is gone', async () => {
  const { open, seen, store } = server();
  const sent = new Map();
  const space = await open(newSecret(), sent);
  await space.start({ ...newCompany({ name: 'Ostrel Bank' }), page: pageWith(['check_the_desk', 'reset_callback']) });
  const [desk, staff] = [newTeam({ name: 'Nights', kind: 'desk' }), newTeam({ name: 'Branches', kind: 'staff' })];
  await space.change((company) => { company.teams.push(desk, staff); });
  const puts = () => seen.filter((one) => one === 'PUT teams').length;
  assert.equal(puts(), 2);
  await space.change((company) => { company.teams[1].people = 40; });
  assert.equal(puts(), 3, 'how many they are is told to their phones: with fewer than five they send nothing');
  await space.change((company) => { company.teams[1].kind = 'staff'; });
  assert.equal(puts(), 3);
  await space.change((company) => { company.teams[1].name = 'All branches'; });
  assert.equal(puts(), 4);
  await space.share();
  assert.equal(puts(), 4);

  // A new link: the old one stops working at once.
  const old = await unlock(staff.secret);
  assert.ok(store.team(old.id));
  await space.change((company) => { company.teams[1].secret = newSecret(); });
  assert.equal(store.team(old.id), undefined);
  await space.change((company) => { company.teams.splice(0, 2); });
  assert.deepEqual(store.results(space.id), {});
  assert.equal(sent.size, 0);

  await space.remove();
  assert.equal(store.space(space.id), undefined);
});

test('a report that nobody could have written does not break the list', async () => {
  const { open, store } = server();
  const space = await open(newSecret());
  await space.start(newCompany({ name: 'Ostrel Bank' }));
  await space.change((company) => { company.teams.push(newTeam({ name: 'Nights', kind: 'desk' })); });
  const vault = await unlock(space.state.company.teams[0].secret);
  store.addReport(vault.id, await vault.seal({ day: '<b>', wanted: 'x', happened: ['y'], more: 'z'.repeat(3000) }));
  store.addReport(vault.id, await vault.seal({ day: '2026-12-22', wanted: ['code'], happened: 'nothing', more: '', reach: '' }));
  store.addReport(vault.id, 'x'.repeat(60));
  await space.refresh();
  assert.equal(space.state.reports.length, 2);
  assert.deepEqual(space.state.reports[1], { n: 1, team: space.state.company.teams[0], day: null, wanted: [], happened: '', more: 'z'.repeat(800), reach: '' });
  await space.drop(1);
  await space.refresh();
  assert.deepEqual(space.state.reports.map(({ n }) => n), [2]);
});

test('a campaign for what did not stick asks for that and for nothing else', () => {
  const company = { ...newCompany({ name: 'Ostrel Bank' }), page: pageWith(Object.keys(map.habits)) };
  const { plans } = newCampaign(map, company, { kind: 'after', name: 'Again', start: '2027-01-04', weak: ['manager', 'own_prompts'] });
  assert.deepEqual(plans.desk.map(({ rules }) => [...rules].sort()), [['manager', 'own_prompts'], ['manager', 'own_prompts']]);
  assert.deepEqual(plans.staff.map(({ rules }) => rules), [['own_prompts'], ['own_prompts']]);
  const holidays = newCampaign(map, company, { kind: 'holidays', name: 'Holidays', start: '2027-12-20' });
  assert.deepEqual([...holidays.plans.desk[0].rules].sort(), ['manager', 'phone_callback', 'reset_callback']);
  assert.deepEqual([...holidays.plans.staff[0].rules].sort(), ['check_the_desk', 'own_prompts']);
});

test('the language of a page is found out from its words', () => {
  assert.equal(languageOf(pages[0].text), 'en');
  assert.equal(languageOf('Quien se quede fuera llama a soporte. Antes de cambiar la contraseña, se cuelga y se llama al número de la lista.'), 'es');
  assert.equal(languageOf(''), 'en');
});

test('the sample company gives the same numbers whatever day it is, all of them possible', async () => {
  for (let index = 0; index < 8; index += 1) {
    const day = addDays('2026-12-22', index * 6);
    const company = sampleCompany(map, pages, day);
    const space = await createSpace({ map, secret: newSecret(), call: await samplePlace(company, day) });
    await space.start(company);
    await space.refresh();
    const { paper, practice, weak, unknown } = twoCounts(map, company, space.state.results);
    assert.deepEqual([company.page.history[0].ways, paper, practice, weak.length, unknown.length], [9, 0, 4, 4, 0], day);
    for (const { team, rounds } of space.state.results) {
      for (const { people, rules } of rounds) {
        assert.ok(people <= team.people && people % 5 === 0);
        for (const { tried, kept } of Object.values(rules)) assert.ok(kept <= tried && tried === people);
      }
    }
    assert.equal(space.state.reports.length, 2);
  }
  const company = sampleCompany(map, pages, '2026-12-22');
  for (const id of Object.keys(map.habits).filter((one) => one !== 'portal_proof')) assert.ok(sentenceFor(company, id).length > 20, id);
  assert.ok(samplePack(map, pages, '2026-12-22', 'staff').campaigns.length === 6);
});
