import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createPhone, isBare, linesOf, placeOf, placesOf, readCode, readEntry, readLink, ruleWith, search, spoilOwn, spoilRule } from '../public/app/phone.js';
import { newText, SAMPLE } from '../public/engine/book.js';
import { askedBy, linkFor, newCampaign, newCompany, newTeam, packFor, readResults, sentenceFor, twoCounts } from '../public/engine/company.js';
import { cutPage, mergeReadings } from '../public/engine/page.js';
import { marksOf } from '../public/engine/practice.js';
import { MINE, samplePack } from '../public/engine/sample.js';
import { fingerprint, newSecret, unlock } from '../public/engine/vault.js';
import { RULES as OURS } from '../public/learn/more.js';
import { ownId, ownScenes } from '../public/learn/own.js';
import { WORDS } from '../public/learn/words.js';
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
const asking = (...ids) => ids.map((id) => ({ id, stem: `Rule ${id}`, end: '', no: [0, 1] }));

test('a link is found inside a message, and anything less than a whole one is refused', () => {
  const team = newTeam({ name: 'Nights', kind: 'desk' });
  const link = linkFor('https://espejo.example/', team);
  assert.deepEqual(readLink(`Hello! Open ${link} on your phone.`), { server: 'https://espejo.example/', secret: team.secret });
  assert.deepEqual(readLink('https://intranet.example/tools/espejo/app/#t=' + team.secret).server, 'https://intranet.example/tools/espejo/');
  assert.equal(readLink(link.slice(0, -1)), null);
  assert.equal(readLink(link.replace('https:', 'http:')), null, 'not without encryption');
  assert.ok(readLink(link.replace('https://espejo.example', 'http://localhost:4180')), 'except on this same computer');
  for (const text of ['', null, 'hello', 'https://espejo.example/app/', 'javascript:alert(1)#t=' + team.secret]) assert.equal(readLink(text), null);
  assert.ok(isBare(link.replace('https:', 'http:')) && !isBare(link) && !isBare(link.slice(0, -1)), 'and it says why');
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
  nights.people = 4;
  const [{ rounds: [small] }] = await results();
  assert.equal(small.people, 0, 'in a team of four, the figures are somebody’s');
  assert.ok(Object.values(small.rules).every(({ tried }) => tried === 0));
});

test('the phones of a team that is too small, or that does not say how many they are, send nothing', async () => {
  const { company, phone, publish, results } = await world();
  const [nights] = company.teams;
  const sent = async (people) => {
    nights.people = people;
    await publish();
    const one = phone();
    await one.join(readLink(linkFor('https://espejo.example/', nights)));
    const { now: [round] } = one.round();
    const how = await one.finish(round, answer(round.rules, true));
    assert.deepEqual([one.state.waiting, one.round().now], [[], []], 'it rang all the same, and only once');
    return how;
  };
  for (const people of [null, 1, 4]) for (let n = 0; n < 5; n += 1) assert.equal(await sent(people), 'few');
  assert.equal(await sent(5), 'sent');
  // Five more than there should be, and they would show if any of them had left its phone.
  for (let n = 0; n < 3; n += 1) await sent(5);
  assert.equal((await results())[0].rounds[0].people, 0);
  await sent(5);
  assert.equal((await results())[0].rounds[0].people, 5);
});

test('a campaign takes its texts to the phones of its teams and to no others, and they leave with it', async () => {
  const { company, phone, publish } = await world();
  const [nights, branches] = company.teams;
  company.book = [newText({ name: 'Keys', text: 'Nobody lends the keys.', day: '2027-01-04', asks: asking('k1') }), newText({ name: 'Doors', text: 'Nobody holds the door.', phones: true, day: '2027-01-04' })];
  company.campaigns = [newCampaign(map, company, { kind: 'own', name: 'Ours', start: '2027-01-04', teams: [branches.id], texts: [company.book[0].id] })];
  await publish();
  const [one, other] = [phone(), phone()];
  await one.join(readLink(linkFor('https://espejo.example/', branches)));
  await other.join(readLink(linkFor('https://espejo.example/', nights)));
  const names = ({ state }) => state.team.pack.book.map(({ name }) => name);
  assert.deepEqual([names(one), names(other)], [['Keys', 'Doors'], ['Doors']]);
  assert.deepEqual([one.round().now.length, other.round().now.length], [1, 0]);
  assert.ok(!JSON.stringify(other.state.team.pack).includes('keys'));
  assert.deepEqual(askedBy(company, company.book[0]).map(({ name }) => name), ['Ours'], 'and the console can say who put it there');
  assert.deepEqual(askedBy(company, company.book[1]), []);

  company.campaigns = [];
  await publish();
  await one.refresh();
  assert.deepEqual(names(one), ['Doors'], 'the phone keeps no copy');
  assert.ok(!JSON.stringify(one.state).includes('lends the keys'));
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

// Three texts with their questions, and a campaign about them. Every pair of endings is wrong.
async function ownWorld(texts, day = '2027-01-05') {
  const all = await world();
  const { company, phone, publish } = all;
  company.book = Object.entries(texts).map(([name, asks]) => newText({ name, text: `${name}.`, phones: true, day: '2027-01-04', asks }));
  company.campaigns = [newCampaign(map, company, { kind: 'own', name: 'Ours', start: '2027-01-04', texts: company.book.map(({ id }) => id) })];
  await publish();
  const kept = new Map();
  const one = phone(day, kept);
  await one.join(readLink(linkFor('https://espejo.example/', company.teams[1])));
  return { ...all, one, kept, ids: company.book.map(({ id }) => ownId(id)) };
}
const said = ({ id, rule }, good = true) => ({ rule, kept: good, scene: id });

test('the company’s own rules ring like the others, and its results can tell them apart', async () => {
  const { company, ids: [keys, visitors], phone, results } = await ownWorld({ Keys: asking('k1', 'k2'), Visitors: asking('v1') });
  for (let n = 1; n <= 5; n += 1) {
    const one = phone();
    await one.join(readLink(linkFor('https://espejo.example/', company.teams[1])));
    one.set({ memory: { rules: { own_prompts: { seen: 2, kept: 0 } } } });
    const { now: [round] } = one.round();
    const { scenes } = one.calls(round);
    assert.deepEqual(scenes.map(({ rule }) => rule), [keys, visitors, 'own_prompts'], 'and then the one that this phone keeps worst');
    assert.deepEqual([scenes[0].stem, scenes[0].answers.length], ['Rule k1', 3]);
    const answers = scenes.map((scene) => said(scene, scene.rule !== keys || n > 2));
    for (const each of answers) one.practised([each], round);
    assert.equal(await one.finish(round, answers), 'sent');
    assert.equal(one.state.memory.rules[keys].last, n > 2);
  }
  const { rounds: [first] } = (await results())[1];
  assert.deepEqual(first.rules, { [keys]: { tried: 5, kept: 3 }, [visitors]: { tried: 5, kept: 5 } });
  assert.deepEqual(twoCounts(map, company, await results()).slips, [keys]);
});

test('if a text changes in the middle of the week, the answers given stay and only what is gone is picked again', async () => {
  const { company, one, publish, ids: [keys, visitors] } = await ownWorld({ Keys: asking('k1', 'k2'), Visitors: asking('v1', 'v2') });
  const { now: [round] } = one.round();
  const names = () => one.calls(round).scenes.map(({ id }) => id.split(':').at(-1));
  assert.deepEqual(names(), ['k1', 'v1', 'k2']);
  one.practised([said({ id: `${keys}:k1`, rule: keys }, false)], round);

  company.book[0].asks = asking('k2', 'k3');
  company.book[1].asks = asking('v3', 'v2');
  await publish();
  await one.refresh();
  assert.deepEqual(names(), ['k1', 'k2', 'v3'], 'about the same rule, and what was still there does not move');
  assert.deepEqual(one.calls(round).answers, [said({ id: `${keys}:k1`, rule: keys }, false)]);
  assert.deepEqual(names(), ['k1', 'k2', 'v3'], 'and it stays picked');

  company.book[1].asks = asking('v2');
  company.book[0].asks = asking('k4');
  await publish();
  await one.refresh();
  assert.deepEqual(names(), ['k1', 'v2', 'k4']);
  const all = one.calls(round).scenes.map((scene, index) => said(scene, index > 0));
  assert.deepEqual(marksOf(round, all), [`tried ${keys}`, `slipped ${keys}`, `tried ${visitors}`, `kept ${visitors}`]);
});

test('a text taken away takes its calls with it, and when nothing is left to ask nothing rings and nothing is sent', async () => {
  const { company, one, publish, ids: [keys, visitors] } = await ownWorld({ Keys: asking('k1', 'k2'), Visitors: asking('v1') });
  const { now: [round] } = one.round();
  one.practised([said(one.calls(round).scenes[0])], round);
  assert.equal(one.coming().length, 3);

  company.book.splice(0, 1);
  await publish();
  await one.refresh();
  const { now: [left] } = one.round();
  assert.deepEqual(left.rules, [visitors]);
  const { scenes, answers } = one.calls(left);
  assert.deepEqual(scenes.map(({ rule }) => rule), [keys, visitors], 'there is nothing to put in the place of the third');
  assert.deepEqual(marksOf(left, [...answers, said(scenes[1])]), [`tried ${visitors}`, `kept ${visitors}`]);

  company.book = [];
  await publish();
  await one.refresh();
  assert.deepEqual([one.round().now, one.round().next, one.coming()], [[], null, []]);
  assert.equal(await one.finish(left, answers), 'nothing', 'an empty answer would count as one more person');
  assert.equal(one.state.waiting.length, 0);
});

test('the rules that somebody finished last week are known the week after, and only then', async () => {
  const { company, kept, one, phone, publish } = await ownWorld({ Keys: asking('k1', 'k2', 'k3'), Visitors: asking('v1') });
  const lately = (day) => phone(day, kept).ownRules().filter((rule) => rule.lately).map(({ id }) => id.split(':').at(-1));
  assert.deepEqual(one.ownRules().map(({ id }) => id.split(':').at(-1)), ['k1', 'k2', 'k3', 'v1']);
  const { now: [round] } = one.round();
  const answers = one.calls(round).scenes.map((scene) => said(scene));
  one.practised(answers.slice(0, 1), round);
  assert.deepEqual(lately('2027-01-12'), [], 'whoever leaves in the middle has not finished it');
  one.practised(answers, round);
  await one.finish(round, answers);
  assert.deepEqual(lately('2027-01-10'), [], 'it is still the same week');
  for (const day of ['2027-01-11', '2027-01-17']) assert.deepEqual(lately(day), ['k1', 'k2', 'v1'], 'not the one that has never rung');
  assert.deepEqual(lately('2027-01-18'), [], 'that was two weeks ago');

  company.book[0].asks = asking('k2', 'k4');
  await publish();
  await one.refresh();
  assert.deepEqual(lately('2027-01-11'), ['k2', 'v1'], 'and a rule with other words is another one');
  assert.deepEqual(phone().ownRules(), [], 'on your own there are none');
});

test('a rule spoilt with a few kind words still has the good one in it', () => {
  const check = ({ rule, ways }) => {
    assert.ok(ways.length > 0);
    for (const { back, parts: [before, words, end, after], text } of ways) {
      assert.ok(words && text.includes(words) && text !== rule, text);
      assert.equal(end ? `${before}${end}${after}` : `${before.trimEnd()}${after}`, rule);
      assert.equal(back.length, 2);
    }
  };
  for (const { then } of Object.values(OURS)) then.forEach((rule, index) => check(spoilRule(rule, ['en', 'es'][index])));
  const [first] = spoilRule('Hang up. Ring them back', 'en').ways;
  assert.equal(first.text, 'Hang up, unless it is urgent. Ring them back');
  assert.equal(spoilRule('Hang up', 'en').ways[0].text, 'Hang up, unless it is urgent');

  for (const { asks = [], text } of SAMPLE) {
    for (const scene of ownScenes({ [ownId('text')]: { asks } })) {
      const spoilt = spoilOwn(scene);
      check(spoilt);
      assert.ok(text.replace(/\s+/g, ' ').includes(spoilt.rule), spoilt.rule);
    }
  }
  const [visitors] = ownScenes({ [ownId('text')]: { asks: [{ id: 'v1', stem: 'Visitors wait', end: 'until their host comes', no: [0] }] } });
  assert.deepEqual(spoilOwn(visitors).ways.map(({ parts, text }) => [text, parts]), [['Visitors wait, unless it is urgent.', ['Visitors wait ', 'unless it is urgent', 'until their host comes', '.']]]);
});

test('when the company changes a text, the phone knows what is new until its owner answers again', async () => {
  const { company, kept, one, phone, publish, ids: [keys, visitors] } = await ownWorld({ Keys: asking('k1'), Visitors: asking('v1') });
  const change = async (at, text) => { company.book[at].text = text; await publish(); await one.refresh(); };
  await change(0, '# Keys\n\n- Keys are *not* lent. Never.\n- The last one out sets the alarm.');
  assert.deepEqual(one.news(keys), [], 'nobody has asked about it here yet');
  one.practised([said({ id: `${keys}:k1`, rule: keys })]);
  assert.deepEqual(one.news(keys), []);
  await change(0, '# Keys\n\n1. The last one out  sets the alarm.\n2. Keys are not lent.');
  assert.deepEqual(one.news(keys), [], 'the same words in another order or another shape are not new');

  await change(0, '# Keys\n\nKeys are not lent. They ring the bell. The last one out sets the alarm.\nKeys are signed for.');
  assert.deepEqual(one.news(keys), ['They ring the bell.', 'Keys are signed for.']);
  assert.deepEqual(phone('2027-01-05', kept).news(keys), one.news(keys), 'after closing the app too');
  const lines = linesOf(company.book[0].text);
  assert.deepEqual(placesOf(lines, one.news(keys)).map(({ line, from, to }) => [line, lines[line].slice(from, to)]), [[1, 'They ring the bell.'], [2, 'Keys are signed for.']]);
  one.practised([said({ id: `${visitors}:v1`, rule: visitors })]);
  await change(1, 'Visitors. They sign in.');
  assert.deepEqual([one.news(visitors), one.news(keys).length], [['They sign in.'], 2], 'each text on its own');
  assert.doesNotMatch(kept.get('espejo.phone'), /Never\./, 'and what a text used to say is not kept');
  one.practised([said({ id: `${keys}:k1`, rule: keys }, false)]);
  assert.deepEqual(one.news(keys), []);

  // The rules of the help desk's page too, in the company's own words.
  one.practised(answer(['check_the_desk', 'own_prompts'], true));
  company.page = { ...company.page, text: TEXT.replace('hang up and ring us', 'hang up and ring 4400') };
  await publish();
  await one.refresh();
  assert.deepEqual([one.news('check_the_desk'), one.news('own_prompts')], [['If somebody rings and says they are from IT, hang up and ring 4400.'], []]);

  company.book.shift();
  await publish();
  await one.refresh();
  assert.deepEqual(one.news(keys), [], 'a text that is gone has nothing new');
  const [other] = company.teams;
  await one.join(readLink(linkFor('https://espejo.example/', other)));
  assert.deepEqual(one.news('check_the_desk'), [], 'nor does another team');
});

test('an older app does not ask a question whose endings it does not know', async () => {
  const [ask] = asking('k1');
  const { one, ids: [, visitors] } = await ownWorld({ Keys: [{ ...ask, no: [98, 99] }], Visitors: [{ ...ask, no: [0, 99] }] });
  const { now: [round] } = one.round();
  assert.deepEqual(round.rules, [visitors]);
  assert.deepEqual(one.calls(round).scenes.map(({ answers }) => answers.length), [2]);
});

test('with the right words in its gap, a rule on the phone is the one in the company’s text', () => {
  const asked = SAMPLE.filter(({ asks }) => asks?.length > 0);
  assert.ok(asked.length > 1);
  for (const { asks, name, text } of asked) {
    for (const scene of ownScenes({ [ownId(name)]: { asks } })) {
      const { words } = scene.answers.find(({ keeps }) => keeps);
      assert.ok(text.replace(/\s+/g, ' ').includes(ruleWith(scene, words)), ruleWith(scene, words));
    }
  }
  const [rule, start] = [{ stem: 'Keys are not lent', rest: '' }, { stem: 'Never send money.', rest: ', it is fine', first: true }];
  assert.equal(ruleWith(rule, ''), 'Keys are not lent.');
  assert.equal(ruleWith(rule, 'unless it is urgent'), 'Keys are not lent, unless it is urgent.');
  assert.equal(ruleWith(rule, 'until you have asked'), 'Keys are not lent until you have asked.');
  assert.equal(ruleWith(start, 'Unless they are in a hurry'), 'Never send money. Unless they are in a hurry, it is fine.');
});

test('a rule is found in its text, and not another one that starts the same', () => {
  const lines = ['Doors', 'If somebody rings and says they are from payroll, hang up.', 'First: if somebody rings and says they are from IT, hang up. Always.'];
  const marked = (rule) => { const { line, from, to } = placeOf(lines, rule); return [line, lines[line].slice(from, to)]; };
  assert.deepEqual(marked('if somebody rings and says they are from IT, hang up.'), [2, 'if somebody rings and says they are from IT, hang up.']);
  assert.deepEqual(marked('If somebody rings and says they are from payroll, hang up.'), [1, lines[1]]);
  assert.deepEqual(marked('If somebody rings and says they are from payroll, hang up. If they ring again, tell us.'), [1, lines[1]], 'the rest is in another line');
  for (const rule of ['', 'Never lend the keys.']) assert.equal(placeOf(lines, rule), null);
});

test('whoever follows the link to a rule they have just written hears that one, and only that one', () => {
  const { pages } = JSON.parse(readFileSync(new URL('../public/recordings/pages.json', import.meta.url)));
  const packed = (mine) => samplePack(map, pages, '2027-01-05', 'staff', mine);
  const one = createPhone({ storage: { getItem: () => null, setItem() {} }, now: () => '2027-01-05' });
  one.set({ memory: { rules: { own_prompts: { seen: 3, kept: 0 } } } });
  for (const count of [1, 2, 3]) {
    const pack = packed({ text: 'Rule k1.', asks: asking('k1', 'k2', 'k3').slice(0, count) });
    const mine = ownId(pack.book[0].id);
    one.joinSample(pack, mine);
    const { now: [round] } = one.round();
    assert.deepEqual(one.calls(round).scenes.map(({ rule }) => rule), Array(count).fill(mine), 'not the one this phone keeps worst');
    assert.equal(pack.own[mine].name, MINE);
  }
  assert.equal(WORDS.mine[0], MINE, 'the phone says it in its own language');

  one.joinSample(packed());
  const { now: [round] } = one.round();
  assert.ok(one.calls(round).scenes.length > 0 && !one.state.team.linked);
});

test('a link taken back takes the company’s texts off the phone, and a bad connection takes nothing', async () => {
  const { company, drop, network, phone, publish } = await world();
  company.book = [newText({ name: 'Paying suppliers', text: 'A new account number is checked by phone.', who: 'people', phones: true, day: '2027-01-04' })];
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
  assert.deepEqual([one.state.team.gone, one.state.team.pack.company, one.state.waiting, one.state.said], [true, 'Ostrel Bank', [], {}]);
  assert.equal(one.state.memory.rules.own_prompts.kept, 1, 'what you learnt is yours');
  assert.equal(await one.finish(round, answer(round.rules, true)), 'gone');
  await one.refresh();
  assert.ok(phone('2027-01-05', kept).state.team.gone, 'and it stays that way');
});

// A typing mistake in DATA_DIR, or yesterday's copy: it used to answer that the company had taken the link back.
test('a server that has never heard of a team does not take it off its phones', async () => {
  const { company, drop, phone, store } = await world();
  const one = phone();
  await one.join(readLink(linkFor('https://espejo.example/', company.teams[0])));
  const before = store.team;
  store.team = () => undefined; // the wrong folder
  await one.refresh();
  assert.ok(one.offline && !one.state.team.gone);
  assert.equal(await one.report({ happened: 'something' }), 'later');
  store.team = before; // and the right one
  await one.refresh();
  assert.deepEqual([one.offline, one.state.team.gone, one.state.waiting], [false, false, []]);
  await drop(company.teams[0]);
  await one.refresh();
  assert.ok(one.state.team.gone, 'when it has been taken back, it goes');
});

test('a search looks in the rules of the calls and in the texts, in the phone’s language', async () => {
  const { company } = await world();
  company.book = [newText({ name: 'Visitors at reception', text: 'Everybody signs in. Nobody goes past reception alone.', who: 'people', phones: true, day: '2027-01-04' })];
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
