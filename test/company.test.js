import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fingerprint, isSecret, newSecret, toBytes, toText, unlock } from '../public/engine/vault.js';
import { createApi, createLimiter } from '../server/api.js';
import { createRooms } from '../server/rooms.js';
import { GROUP, LIMITS, openStore } from '../server/store.js';

const never = () => false;

// A small company with its browser and its phones, talking to a real store in memory.
async function company({ store = openStore(), api = createApi(store, { wrong: never, fresh: never }) } = {}) {
  const space = await unlock(newSecret());
  const call = (method, path, { proof = space.proof, body, who = 'office' } = {}) => api({ method, path, proof, body, who });
  await call('PUT', `/spaces/${space.id}`, { body: { version: 0, box: await space.seal({ name: 'Ostrel' }) } });
  return {
    store, api, space, call,
    async team(pack = { team: 'Night desk' }) {
      const secret = newSecret();
      const keys = await unlock(secret);
      const saved = await call('PUT', `/spaces/${space.id}/teams/${keys.id}`, { body: { print: await fingerprint(keys.proof), box: await keys.seal(pack) } });
      assert.equal(saved.status, 204);
      return { secret, keys, say: (path, body, proof = keys.proof) => api({ method: body ? 'POST' : 'GET', path: `/teams/${keys.id}${path}`, proof, body, who: 'phone' }) };
    },
  };
}

const answerOf = async (team, round, marks, phone = newSecret()) => ({ round: await team.keys.label(round), who: (await (await unlock(phone)).label(`${team.keys.id} ${round}`)), marks: await Promise.all(marks.map((mark) => team.keys.label(`${round} ${mark}`))) });

test('a secret opens the same box anywhere, and nothing else does', async () => {
  const secret = newSecret();
  assert.ok(isSecret(secret));
  assert.deepEqual(toText(toBytes(secret)), secret);
  const [here, there, other] = await Promise.all([unlock(secret), unlock(secret), unlock(newSecret())]);
  const box = await here.seal({ page: 'Ring back first. ñ €' });
  assert.deepEqual(await there.open(box), { page: 'Ring back first. ñ €' });
  assert.equal(here.id, there.id);
  assert.notEqual(here.id, other.id);
  await assert.rejects(other.open(box));
  await assert.rejects(here.open(box.slice(0, -2) + (box.endsWith('AA') ? 'BB' : 'AA')), 'a box that was touched does not open');
  await assert.rejects(unlock('short'));
  assert.notEqual(await here.seal({ a: 1 }), await here.seal({ a: 1 }), 'the same words never look the same twice');
});

test('on a page without https it says why nothing opens', async () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const secret = newSecret();
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues: () => {} } });
  try { await assert.rejects(unlock(secret), /^Error: insecure$/); } finally { Object.defineProperty(globalThis, 'crypto', real); }
});

test('the server never holds a word, a key or a proof', async () => {
  const { store, space, team } = await company();
  const { keys, secret, say } = await team({ company: 'Ostrel Bank', words: 'Ring back first.' });
  await say('/reports', { box: await keys.seal({ said: 'Somebody asked for a code' }) });
  const kept = JSON.stringify([store.space(space.id), store.team(keys.id), store.reports(space.id), store.results(space.id)]);
  for (const word of ['Ostrel', 'Ring back', 'code', secret, space.proof, keys.proof]) assert.ok(!kept.includes(word), word);
});

test('only the right link opens a space, and a wrong one learns nothing', async () => {
  const { api, space, call } = await company();
  const stranger = await unlock(newSecret());
  const there = await call('GET', `/spaces/${space.id}`, { proof: stranger.proof });
  const nowhere = await call('GET', `/spaces/${stranger.id}`, { proof: stranger.proof });
  assert.deepEqual(there, nowhere);
  assert.equal(there.status, 404);
  for (const [method, path] of [['DELETE', ''], ['PUT', ''], ['GET', '/results'], ['GET', '/reports'], ['PUT', `/teams/${stranger.id}`]]) {
    assert.equal((await call(method, `/spaces/${space.id}${path}`, { proof: stranger.proof, body: { version: 1, box: 'x'.repeat(40) } })).status, 404, `${method} ${path}`);
  }
  assert.equal((await api({ method: 'GET', path: '/spaces/../../etc', proof: space.proof, who: 'x' })).status, 404);
  assert.equal((await call('GET', `/spaces/${space.id}`)).status, 200);
});

test('two open windows cannot undo each other', async () => {
  const { space, call } = await company();
  const save = async (version, name) => call('PUT', `/spaces/${space.id}`, { body: { version, box: await space.seal({ name }) } });
  assert.deepEqual((await save(1, 'first')).body, { version: 2 });
  const late = await save(1, 'second');
  assert.equal(late.status, 409);
  assert.deepEqual(await space.open(late.body.box), { name: 'first' });
  assert.equal(late.body.version, 2);
});

test('a team opens with its own link, not with another team’s or the company’s', async () => {
  const { space, team } = await company();
  const [night, day] = [await team({ team: 'Night' }), await team({ team: 'Day' })];
  assert.deepEqual(await night.keys.open((await night.say('')).body.box), { team: 'Night' });
  assert.deepEqual(await night.say('', null, day.keys.proof), { status: 404, body: null });
  assert.deepEqual(await night.say('', null, space.proof), { status: 404, body: null });
});

test('a team cannot be taken over by another company', async () => {
  const store = openStore();
  const [mine, theirs] = [await company({ store }), await company({ store })];
  const night = await mine.team({ team: 'Night' });
  const stolen = await theirs.call('PUT', `/spaces/${theirs.space.id}/teams/${night.keys.id}`, { body: { print: await fingerprint(theirs.space.proof), box: 'x'.repeat(40) } });
  assert.equal(stolen.status, 409);
  assert.equal((await theirs.call('DELETE', `/spaces/${theirs.space.id}/teams/${night.keys.id}`)).status, 404);
  assert.equal((await night.say('')).status, 200);
});

test('a link that was taken back opens nothing ever again', async () => {
  const store = openStore();
  const [mine, theirs] = [await company({ store }), await company({ store })];
  const [night, day] = [await mine.team({ team: 'Night' }), await mine.team({ team: 'Day' })];
  const take = async (id) => (await theirs.call('PUT', `/spaces/${theirs.space.id}/teams/${id}`, { body: { print: await fingerprint(theirs.space.proof), box: 'x'.repeat(40) } })).status;
  assert.equal((await mine.call('DELETE', `/spaces/${mine.space.id}/teams/${night.keys.id}`)).status, 204);
  assert.equal(await take(night.keys.id), 409);
  assert.equal((await mine.call('DELETE', `/spaces/${mine.space.id}`)).status, 204);
  assert.equal(await take(day.keys.id), 409, 'nor when the whole company has gone');
});

test('a server has room for as many companies as whoever runs it says', async () => {
  const store = openStore(':memory:', { spaces: 1 });
  const { api, space, call } = await company({ store });
  const late = await unlock(newSecret());
  const open = async () => (await api({ method: 'PUT', path: `/spaces/${late.id}`, proof: late.proof, who: 'x', body: { version: 0, box: await late.seal({ name: 'Second' }) } })).status;
  assert.equal(await open(), 507);
  await call('DELETE', `/spaces/${space.id}`);
  assert.equal(await open(), 201);
});

test('nobody’s answer is shown without four others, and never one at a time', async () => {
  const { store, space, team } = await company();
  const night = await team();
  const kept = await night.keys.label('week 1 kept');
  const round = await night.keys.label('week 1');
  const seen = () => store.results(space.id)[night.keys.id].rounds[round] ?? { people: 0, marks: {} };
  for (let person = 1; person <= 12; person += 1) {
    assert.equal((await night.say('/answers', await answerOf(night, 'week 1', person % 2 ? ['kept'] : []))).body.result, 'counted');
    const shown = Math.floor(person / GROUP) * GROUP;
    assert.equal(seen().people, shown);
    assert.deepEqual(Object.keys(seen()).sort(), ['marks', 'people'], 'and it does not say that somebody is waiting');
    assert.equal(Object.keys(store.results(space.id)[night.keys.id].rounds).length, person < GROUP ? 0 : 1, 'nor that somebody has started');
    assert.equal(seen().marks[kept] ?? 0, Math.ceil(shown / 2), `after ${person}`);
  }
});

test('a phone counts once per round, and its name changes every round', async () => {
  const { team } = await company();
  const night = await team();
  const phone = newSecret();
  const first = await answerOf(night, 'week 1', ['kept'], phone);
  assert.equal((await night.say('/answers', first)).body.result, 'counted');
  assert.equal((await night.say('/answers', first)).body.result, 'again');
  const second = await answerOf(night, 'week 2', ['kept'], phone);
  assert.notEqual(first.who, second.who);
  assert.equal((await night.say('/answers', second)).body.result, 'counted');
  assert.equal((await night.say('/answers', { ...first, marks: Array(41).fill(first.who) })).status, 400);
  assert.equal((await night.say('/answers', { ...first, who: 'Dani' })).status, 400);
});

test('a report reaches the help desk and can be put away', async () => {
  const { space, call, team } = await company();
  const night = await team();
  assert.equal((await night.say('/reports', { box: await night.keys.seal({ asked: 'code' }) })).status, 204);
  const [report] = (await call('GET', `/spaces/${space.id}/reports`)).body.reports;
  assert.deepEqual(await night.keys.open(report.box), { asked: 'code' });
  assert.equal((await call('GET', `/spaces/${space.id}/results`)).body.teams[night.keys.id].reports, 1);
  assert.equal((await call('DELETE', `/spaces/${space.id}/reports/${report.n}`)).status, 204);
  assert.equal((await call('GET', `/spaces/${space.id}/reports`)).body.reports.length, 0);
});

test('deleting a space leaves nothing behind', async () => {
  const { store, space, call, team } = await company();
  const night = await team();
  await night.say('/answers', await answerOf(night, 'week 1', ['kept']));
  await night.say('/reports', { box: await night.keys.seal({ asked: 'code' }) });
  assert.equal((await call('DELETE', `/spaces/${space.id}`)).status, 204);
  assert.equal(store.space(space.id), undefined);
  assert.equal(store.team(night.keys.id), undefined);
  assert.deepEqual([store.results(space.id), store.reports(space.id)], [{}, []]);
});

test('a space that nobody opens for over a year goes by itself, and opening it is enough to keep it', async () => {
  let day = 0;
  const { store, space, call } = await company({ store: openStore(':memory:', { today: () => day }) });
  day = LIMITS.spaceDays;
  assert.equal(store.sweep(), 0);
  assert.equal((await call('GET', `/spaces/${space.id}`)).status, 200);
  day += LIMITS.spaceDays;
  assert.equal(store.sweep(), 0, 'somebody has looked at it since');
  day += 1;
  assert.equal(store.sweep(), 1);
  assert.equal(store.space(space.id), undefined);
});

test('a team with no room for another round says so, and does not say that it broke', async () => {
  const { team } = await company();
  const night = await team();
  const phone = newSecret();
  const round = async (n) => (await night.say('/answers', await answerOf(night, `week ${n}`, ['kept'], phone))).status;
  for (let n = 1; n <= LIMITS.rounds; n += 1) assert.equal(await round(n), 200);
  assert.equal(await round(LIMITS.rounds + 1), 400, 'an answer that will never fit is not worth another try');
  assert.equal(await round(1), 200);
});

test('guessing gets slower, and an office behind one address does not', async () => {
  let now = 0;
  const wrong = createLimiter({ most: 3, minutes: 10, now: () => now });
  const { space, call } = await company({ api: undefined, store: undefined });
  const { api } = await company({ api: createApi(openStore(), { wrong, fresh: never }) });
  const guess = async () => (await api({ method: 'GET', path: `/spaces/${space.id}`, proof: space.proof, who: 'one' })).status;
  assert.deepEqual([await guess(), await guess(), await guess(), await guess()], [404, 404, 404, 429]);
  now = 11 * 60_000;
  assert.equal(await guess(), 404);
  for (let i = 0; i < 60; i += 1) assert.equal((await call('GET', `/spaces/${space.id}`)).status, 200);
});

test('a room tells every phone that there is a question and counts one vote each', async () => {
  const rooms = createRooms();
  const ask = (method, path, more = {}) => rooms({ method, path: `/rooms${path}`, who: 'x', ...more });
  const { code, key } = (await ask('POST', '')).body;
  assert.match(code, /^[B-Z]{5}$/);
  const phones = ['a', 'b', 'c'].map((letter) => letter.repeat(16));
  assert.equal((await ask('PUT', `/${code}`, { body: { state: { step: 1, ask: 'rule', open: true } } })).status, 403);
  assert.equal((await ask('PUT', `/${code}`, { proof: key, body: { state: { step: 1, ask: 'rule', open: true } } })).status, 200);
  for (const [index, phone] of phones.entries()) assert.equal((await ask('POST', `/${code}/votes`, { body: { step: 1, who: phone, choice: index === 0 ? 0 : 1 } })).status, 200);
  await ask('POST', `/${code}/votes`, { body: { step: 1, who: phones[0], choice: 1 } }); // changed their mind
  const host = (await ask('GET', `/${code}`, { proof: key })).body;
  assert.deepEqual([host.people, host.answered, host.votes], [3, 3, null], 'while it is open, only how many');
  assert.equal((await ask('GET', `/${code}`)).body.votes, undefined, 'phones do not see the votes');
  assert.deepEqual((await ask('PUT', `/${code}`, { proof: key, body: { state: { step: 1, ask: 'rule', open: false } } })).body.votes, { 1: 3 });
  assert.equal((await ask('POST', `/${code}/votes`, { body: { step: 1, who: phones[0], choice: 0 } })).status, 409);
  await ask('PUT', `/${code}`, { proof: key, body: { state: { step: 2, ask: 'rule', open: true } } });
  assert.deepEqual((await ask('GET', `/${code}`, { proof: key })).body.answered, 0, 'a new question starts from nothing');
});

test('a phone hears about the next question as soon as it is there', async () => {
  const rooms = createRooms();
  const ask = (method, path, more = {}) => rooms({ method, path: `/rooms${path}`, who: 'x', ...more });
  const { code, key } = (await ask('POST', '')).body;
  const { version } = (await ask('GET', `/${code}`)).body;
  const waiting = ask('GET', `/${code}`, { seen: String(version) });
  await ask('PUT', `/${code}`, { proof: key, body: { state: { step: 1, open: true } } });
  assert.equal((await waiting).body.state.step, 1);
  const last = ask('GET', `/${code}`, { seen: String((await ask('GET', `/${code}`)).body.version) });
  assert.equal((await ask('DELETE', `/${code}`, { proof: key })).status, 204);
  assert.equal((await last).status, 404);
});

test('what is deleted does not stay in the file next to the database', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'espejo-gone-'));
  const store = openStore(join(folder, 'espejo.db'));
  try {
    const { space, call, team } = await company({ store });
    const { keys, say } = await team();
    const box = await keys.seal({ said: 'A man in a grey van' });
    await say('/reports', { box });
    const kept = () => readdirSync(folder).some((name) => readFileSync(join(folder, name), 'latin1').includes(box));
    assert.ok(kept());
    assert.equal((await call('DELETE', `/spaces/${space.id}`)).status, 204);
    assert.ok(!kept(), 'the locked box is still there');
  } finally {
    store.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
