import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createPhone, readCode, readEntry, readLink, search } from '../public/app/phone.js';
import { newText } from '../public/engine/book.js';
import { linkFor, newCampaign, newCompany, newTeam, packFor, readResults, sentenceFor, twoCounts } from '../public/engine/company.js';
import { cutPage, mergeReadings } from '../public/engine/page.js';
import { marksOf } from '../public/engine/practice.js';
import { fingerprint, newSecret, unlock } from '../public/engine/vault.js';
import { createApi } from '../server/api.js';
import { openStore } from '../server/store.js';

const map = JSON.parse(readFileSync(new URL('../public/scenarios/signin.json', import.meta.url)));
const TEXT = 'Before a new password, hang up and ring the number in our list. Before a new phone, ring the number in our list too. If somebody rings and says they are from IT, hang up and ring us. Never approve a sign-in you did not start.';
const RULES = ['reset_callback', 'phone_callback', 'check_the_desk', 'own_prompts'];

// A page, a company with two teams, and the server it lives on.
async function world() {
  const cut = cutPage(TEXT);
  const reading = mergeReadings(map, cut, Array(5).fill({ rules: RULES.map((id, index) => ({ id, rule: [index + 1], hole: [] })), doors: [] }));
  const company = { ...newCompany({ name: 'Ostrel Bank', call: '4400' }), page: { text: TEXT, reading, said: {} } };
  company.teams = [newTeam({ name: 'Nights', kind: 'desk', people: 6 }), newTeam({ name: 'Branches', kind: 'staff', people: 40 })];
  company.campaigns = [newCampaign(map, company, { kind: 'page', name: 'New page', start: '2027-01-04' })];

  const store = openStore();
  const api = createApi(store);
  const space = await unlock(newSecret());
  const as = (vault, method, path, body = null) => api({ method, path, proof: vault.proof, body, who: 'console' });
  assert.equal((await as(space, 'PUT', `/spaces/${space.id}`, { version: 0, box: await space.seal(company) })).status, 201);
  const publish = async () => {
    for (const team of company.teams) {
      const vault = await unlock(team.secret);
      assert.equal((await as(space, 'PUT', `/spaces/${space.id}/teams/${vault.id}`, { print: await fingerprint(vault.proof), box: await vault.seal(packFor(map, company, team)) })).status, 204);
    }
  };
  await publish();
  let online = true;
  const ask = async (url, { method, headers, body }) => {
    if (!online) throw new TypeError('no network');
    if (online === 'somebody else') return { status: 404, ok: false, json: async () => { throw new SyntaxError('a page, not an answer'); } };
    const { status, body: answer } = await api({ method, path: new URL(url).pathname.slice('/api'.length), proof: headers.Authorization.slice(7), body: body ? JSON.parse(body) : null, who: 'phone' });
    return { status, ok: status < 300, json: async () => answer };
  };
  return {
    company, publish, store,
    results: async () => readResults(company, (await as(space, 'GET', `/spaces/${space.id}/results`)).body.teams),
    reports: async () => (await as(space, 'GET', `/spaces/${space.id}/reports`)).body.reports,
    drop: async (team) => as(space, 'DELETE', `/spaces/${space.id}/teams/${(await unlock(team.secret)).id}`),
    network(on) { online = on; },
    // The same "kept" is the same phone, closed and opened again.
    phone(day = '2027-01-05', kept = new Map()) {
      return createPhone({ storage: { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) }, ask, now: () => day });
    },
  };
}
const answer = (rules, kept) => rules.map((rule) => ({ rule, kept, scene: `scene-${rule}` }));

test('a link is found inside a message, and anything less than a whole one is refused', () => {
  const team = newTeam({ name: 'Nights', kind: 'desk' });
  const link = linkFor('https://espejo.example/', team);
  assert.deepEqual(readLink(`Hello! Open ${link} on your phone.`), { server: 'https://espejo.example/', secret: team.secret });
  assert.deepEqual(readLink('https://intranet.example/tools/espejo/app/#t=' + team.secret).server, 'https://intranet.example/tools/espejo/');
  assert.equal(readLink(link.slice(0, -1)), null);
  assert.equal(readLink(link.replace('https:', 'http:')), null, 'not without encryption');
  assert.ok(readLink(link.replace('https://espejo.example', 'http://localhost:4180')), 'except on this same computer');
  for (const text of ['', null, 'hello', 'https://espejo.example/app/', 'javascript:alert(1)#t=' + team.secret]) assert.equal(readLink(text), null);
  assert.equal(readCode(' bcdfg '), 'BCDFG');
  assert.equal(readCode('BCDF'), null);
});

test('the first box takes a link or the five letters of a meeting', () => {
  const team = newTeam({ name: 'Nights', kind: 'desk' });
  const link = linkFor('https://espejo.example/', team);
  assert.deepEqual([readEntry(`Open ${link} today`).link.secret, readEntry(link).code], [team.secret, null]);
  assert.deepEqual(readEntry(' bcdfg '), { link: null, code: 'BCDFG', half: false });
  assert.deepEqual(readEntry(link.slice(0, -1)), { link: null, code: null, half: true }, 'somebody has cut it');
  for (const text of ['', undefined, 'BCDF', 'BCDFGH', 'the link']) assert.deepEqual(readEntry(text), { link: null, code: null, half: false });
  assert.equal(readEntry(`https://#t=${team.secret}`).link, null, 'and nothing that is not an address breaks it');
});

test('each team gets its own rules in the company’s own words, and nothing about the others', async () => {
  const { company } = await world();
  const [desk, staff] = company.teams.map((team) => packFor(map, company, team));
  assert.deepEqual(Object.keys(desk.rules).sort(), [...RULES].sort());
  assert.deepEqual(Object.keys(staff.rules).sort(), ['check_the_desk', 'own_prompts']);
  assert.equal(desk.rules.check_the_desk, sentenceFor(company, 'check_the_desk'));
  assert.match(desk.rules.check_the_desk, /^If somebody rings/);
  assert.ok(!JSON.stringify(staff).includes('Nights') && !JSON.stringify(staff).includes(company.teams[1].secret));
  assert.ok(!('page' in staff), 'the whole page never travels to a phone');
});

test('from the link to the company’s numbers, five phones later', async () => {
  const { company, phone, results } = await world();
  const [nights] = company.teams;
  const before = twoCounts(map, company, await results());
  assert.equal(before.paper, 0);
  assert.ok(before.practice > 0, 'a rule nobody has practised is not followed yet');

  for (let n = 1; n <= 5; n += 1) {
    const one = phone();
    await one.join(readLink(linkFor('https://espejo.example/', nights)));
    const { now: [round] } = one.round();
    assert.equal(one.state.team.pack.team, 'Nights');
    assert.equal(await one.finish(round, answer(round.rules, n > 1)), 'sent');
    assert.equal(one.round().now.length, 0, 'the same round does not ring twice');
    const [{ rounds: [first] }] = await results();
    assert.equal(first.people, n < 5 ? 0 : 5, 'nothing shows until there are five');
  }
  const [{ rounds: [first] }] = await results();
  for (const rule of Object.keys(first.rules)) assert.deepEqual(first.rules[rule], { tried: 5, kept: 4 });
  const after = twoCounts(map, company, await results());
  assert.equal(after.weak.length, 2, 'four in five is not enough');
});

test('the same phone cannot be followed from one week to the next, nor count twice', async () => {
  const { company, phone, store } = await world();
  const one = phone();
  const seen = [];
  const { addAnswer } = store;
  store.addAnswer = (team, round, who, marks) => { seen.push({ round, who, marks }); return addAnswer(team, round, who, marks); };
  await one.join(readLink(linkFor('https://espejo.example/', company.teams[0])));
  const [first, second] = [{ id: `${company.campaigns[0].id}.1`, rules: ['reset_callback'] }, { id: `${company.campaigns[0].id}.2`, rules: ['reset_callback'] }];
  await one.finish(first, answer(['reset_callback'], true));
  await one.finish(second, answer(['reset_callback'], true));
  await one.finish(second, answer(['reset_callback'], false));
  assert.notEqual(seen[0].who, seen[1].who);
  assert.equal(seen[1].who, seen[2].who);
  assert.equal(new Set([...seen[0].marks, ...seen[1].marks]).size, 4, 'and the same rule looks different every week');
});

test('without a connection it waits, and is sent once there is one', async () => {
  const { company, network, phone, reports, results } = await world();
  const one = phone();
  await one.join(readLink(linkFor('https://espejo.example/', company.teams[0])));
  const { now: [round] } = one.round();
  network(false);
  assert.equal(await one.finish(round, answer(round.rules, true)), 'later');
  assert.equal(await one.report({ happened: 'something', more: 'They asked for a code.' }), 'later');
  assert.equal(one.state.waiting.length, 2);
  await one.refresh();
  assert.ok(!one.state.team.gone, 'no connection is not the same as no team');
  network(true);
  await one.refresh();
  assert.equal(one.state.waiting.length, 0);
  assert.equal((await results())[0].rounds[0].people, 0);
  const [{ box }] = await reports();
  assert.ok(!box.includes('code'));
  assert.equal((await (await unlock(company.teams[0].secret)).open(box)).more, 'They asked for a code.');
});

test('a changed plan reaches the phone, and a closed team lets it go on alone', async () => {
  const { company, drop, phone, publish } = await world();
  const one = phone('2027-01-05');
  await one.join(readLink(linkFor('https://espejo.example/', company.teams[1])));
  one.practised(answer(['own_prompts'], true));
  company.notice = { id: 'n', day: '2027-01-05', text: 'Somebody is ringing branches today.' };
  await publish();
  await one.refresh();
  assert.equal(one.state.team.pack.notice.text, 'Somebody is ringing branches today.');
  assert.equal(one.state.team.joined, '2027-01-05');
  await drop(company.teams[1]);
  await one.refresh();
  assert.ok(one.state.team.gone);
  assert.deepEqual(one.round(), { now: [], done: [], next: null });
  assert.equal(one.state.memory.rules.own_prompts.kept, 1, 'what you learnt is yours');
  await assert.rejects(one.join(readLink(linkFor('https://espejo.example/', company.teams[1]))), /gone/);
  one.forget();
  assert.deepEqual([one.state.team, one.state.memory], [null, {}]);
});

test('the first answer to a call is the one that counts, after going back or closing the app too', async () => {
  const { company, network, phone } = await world();
  const kept = new Map();
  const before = phone('2027-01-05', kept);
  await before.join(readLink(linkFor('https://espejo.example/', company.teams[0])));
  const { now: [round] } = before.round();
  const { answers, scenes } = before.calls(round);
  assert.deepEqual(answers, []);
  const say = ({ id, rule }, good) => ({ rule, kept: good, scene: id });
  before.practised([say(scenes[0], false)], round);

  const after = phone('2027-01-05', kept);
  assert.deepEqual(after.calls(round), { scenes, answers: [say(scenes[0], false)] }, 'the same calls, as far as it got');
  after.practised([say(scenes[0], true)], round);
  for (const scene of scenes.slice(1)) after.practised([say(scene, true)], round);
  const all = after.calls(round).answers;
  assert.deepEqual(all, scenes.map((scene, index) => say(scene, index > 0)));
  const { rule } = scenes[0];
  assert.equal(after.state.memory.rules[rule].seen, scenes.filter((one) => one.rule === rule).length, 'nor does the phone count it twice');
  assert.ok(marksOf(round, all).includes(`tried ${rule}`) && !marksOf(round, all).includes(`kept ${rule}`));

  network(false);
  await after.finish(round, all);
  assert.equal(after.state.round, null);
  const vault = await unlock(company.teams[0].secret);
  const [{ body: { marks } }] = after.state.waiting;
  assert.ok(!marks.includes(await vault.label(`${round.id} kept ${rule}`)), 'and that is what the company adds up');
});

test('a link taken back takes the company’s texts off the phone, and a bad connection takes nothing', async () => {
  const { company, drop, network, phone, publish } = await world();
  company.book = [newText({ name: 'Paying suppliers', text: 'A new account number is checked by phone.', who: 'people', day: '2027-01-04' })];
  company.notice = { id: 'n', day: '2027-01-05', text: 'Somebody is ringing branches today.' };
  await publish();
  const kept = new Map();
  const one = phone('2027-01-05', kept);
  const link = readLink(linkFor('https://espejo.example/', company.teams[0]));
  await one.join(link);
  const { now: [round] } = one.round();
  one.practised(answer(['own_prompts'], true));
  const texts = /password|suppliers|branches|4400/;
  assert.match([...kept.values()].join(), texts);

  for (const how of [false, 'somebody else']) {
    network(how);
    await one.refresh();
    assert.ok(one.offline && !one.state.team.gone, 'that is not an answer from the company');
    assert.match([...kept.values()].join(), texts);
  }
  network(true);
  await one.refresh();
  assert.ok(!one.offline);

  await drop(company.teams[0]);
  assert.equal(await one.report({ happened: 'something' }), 'gone', 'it can find out while sending');
  assert.doesNotMatch([...kept.values()].join(), texts);
  assert.ok(!kept.get('espejo.phone').includes(link.secret), 'nor the key that opened them');
  assert.deepEqual([one.state.team.gone, one.state.team.pack.company, one.state.waiting], [true, 'Ostrel Bank', []]);
  assert.equal(one.state.memory.rules.own_prompts.kept, 1, 'what you learnt is yours');
  assert.equal(await one.finish(round, answer(round.rules, true)), 'gone');
  await one.refresh();
  assert.ok(phone('2027-01-05', kept).state.team.gone, 'and it stays that way');
});

test('a search looks in the rules of the calls and in the texts, in the phone’s language', async () => {
  const { company } = await world();
  company.book = [newText({ name: 'Visitors at reception', text: 'Everybody signs in. Nobody goes past reception alone.', who: 'people', day: '2027-01-04' })];
  const pack = packFor(map, company, company.teams[0]);
  const [english, spanish] = [0, 1].map((which) => (pair) => pair[which]);
  const { rules: [own, ...others], texts } = search(pack, 'approve', english);
  assert.deepEqual([own.id, own.text, own.own, others.length, texts.length], ['own_prompts', sentenceFor(company, 'own_prompts'), true, 0, 0]);
  assert.ok(search(pack, 'contraseña', spanish).rules.some(({ id }) => id === 'reset_callback'), 'the company writes in English');
  assert.deepEqual(search(pack, 'past recep', english).texts.map(({ text }) => text), ['Nobody goes past reception alone.']);
  for (const query of ['', 'zebra']) assert.deepEqual(search(pack, query, english), { rules: [], texts: [] });
  assert.deepEqual(search(undefined, 'approve', english), { rules: [], texts: [] });
});

test('whoever starts gets the same weeks from the day they join', async () => {
  const { company, phone, publish } = await world();
  company.campaigns = [newCampaign(map, company, { kind: 'starters', name: 'New starters', start: '2026-12-22' })];
  await publish();
  const late = phone('2027-03-10');
  await late.join(readLink(linkFor('https://espejo.example/', company.teams[0])));
  assert.equal(late.round().now[0].id, `${company.campaigns[0].id}.1`);
  assert.equal(late.round().next.from, '2027-03-17');
});

test('the copy a phone keeps for later has every file the app needs', () => {
  const at = new URL('../public/app/', import.meta.url);
  const kept = new Set([...readFileSync(new URL('sw.js', at), 'utf8').matchAll(/'((?:\.\.\/)?[\w./-]+\.js)'/g)].map(([, file]) => new URL(file, at).href));
  const needed = new Set();
  const follow = (file) => {
    if (needed.has(file.href)) return;
    needed.add(file.href);
    for (const [, next] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)[^;]*?from '(\.[^']+)'|^import '(\.[^']+)'/gm)) follow(new URL(next, file));
  };
  follow(new URL('app.js', at));
  assert.deepEqual([...needed].filter((file) => !kept.has(file)), []);
});
