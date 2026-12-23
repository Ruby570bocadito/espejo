import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fingerprint, newSecret, unlock } from '../public/engine/vault.js';
import { createApi, createLimiter } from '../server/api.js';
import { openStore } from '../server/store.js';

const never = () => false;

/* ---- the server ---- */

// A company with two teams, five answers and a report, one more answer waiting, and a real store.
async function company({ store = openStore(), wrong = never } = {}) {
  const api = createApi(store, { wrong, fresh: never });
  const old = await unlock(newSecret());
  const as = (vault, method, path, body) => api({ method, path: `/spaces/${vault.id}${path}`, proof: vault.proof, body, who: 'office' });
  assert.equal((await as(old, 'PUT', '', { version: 0, box: await old.seal({ name: 'Ostrel' }) })).status, 201);
  const teams = [];
  for (const name of ['Nights', 'Branches']) {
    const keys = await unlock(newSecret());
    assert.equal((await as(old, 'PUT', `/teams/${keys.id}`, { print: await fingerprint(keys.proof), box: await keys.seal({ name }) })).status, 204);
    teams.push({ keys, say: (path, body) => api({ method: body ? 'POST' : 'GET', path: `/teams/${keys.id}${path}`, proof: keys.proof, body, who: 'phone' }) });
  }
  const [{ keys, say }] = teams;
  const answer = async (n) => say('/answers', { round: await keys.label('week 1'), who: await keys.label(`phone ${n}`), marks: [await keys.label('week 1 kept')] });
  for (let n = 1; n <= 6; n += 1) assert.equal((await answer(n)).status, 200);
  assert.equal((await say('/reports', { box: await keys.seal({ more: 'They asked for a code.' }) })).status, 204);

  const next = await unlock(newSecret());
  const wish = async (more = {}) => ({ id: next.id, print: await fingerprint(next.proof), version: 1, box: await next.seal({ name: 'Ostrel' }), renew: false, ...more });
  return { api, as, answer, next, old, store, teams, wish, all: async (vault) => [(await as(vault, 'GET', '/results')).body, (await as(vault, 'GET', '/reports')).body] };
}

test('everything a company has goes with the new key, and the old one opens nothing', async () => {
  const { all, answer, as, next, old, teams, wish } = await company();
  const [nights] = teams;
  const before = await all(old);
  assert.deepEqual(await as(old, 'PUT', '/key', await wish()), { status: 200, body: { version: 2 } });

  const { body } = await as(next, 'GET', '');
  assert.deepEqual([await next.open(body.box), body.version], [{ name: 'Ostrel' }, 2]);
  assert.deepEqual(await all(next), before, 'the same totals and the same calls, with their numbers');
  assert.equal(before[0].teams[nights.keys.id].rounds[await nights.keys.label('week 1')].people, 5);

  const nobody = await unlock(newSecret());
  for (const [method, path, value] of [['GET', ''], ['DELETE', ''], ['GET', '/results'], ['GET', '/reports'], ['DELETE', '/reports/1'], ['PUT', '', { version: 2, box: body.box }], ['PUT', '/key', await wish({ version: 2 })], ['DELETE', `/teams/${nights.keys.id}`]]) {
    const answered = await as(old, method, path, value);
    assert.equal(answered.status, 404, `${method} ${path}`);
    assert.deepEqual(answered, await as(nobody, method, path, value), 'the same as a name that nobody has ever used');
  }

  // The phones have the same link as before, and the answers that were waiting still count.
  for (const { keys, say } of teams) assert.ok((await keys.open((await say('')).body.box)).name);
  for (let n = 7; n <= 10; n += 1) await answer(n);
  assert.equal((await all(next))[0].teams[nights.keys.id].rounds[await nights.keys.label('week 1')].people, 10);
});

test('with new links for the teams, the old ones stop at the same moment', async () => {
  const { all, as, next, old, teams, wish } = await company();
  assert.equal((await as(old, 'PUT', '/key', await wish({ renew: true }))).status, 200);
  assert.deepEqual(await all(next), [{ teams: {} }, { reports: [] }]);
  for (const { keys, say } of teams) {
    assert.equal((await say('')).status, 404);
    assert.equal((await as(next, 'PUT', `/teams/${keys.id}`, { print: await fingerprint(keys.proof), box: await keys.seal({}) })).status, 409, 'and nobody can use them again');
  }
});

test('a space that somebody saved in between does not move, and says what it has now', async () => {
  const { all, as, next, old, teams, wish } = await company();
  const theirs = await old.seal({ name: 'Ostrel', call: '4400' });
  assert.equal((await as(old, 'PUT', '', { version: 1, box: theirs })).status, 200);
  const late = await as(old, 'PUT', '/key', await wish());
  assert.deepEqual([late.status, late.body.box, late.body.version], [409, theirs, 2]);
  assert.equal((await as(next, 'GET', '')).status, 404);
  assert.equal(Object.keys((await all(old))[0].teams).length, teams.length);
  assert.equal((await as(old, 'PUT', '/key', await wish({ version: 2 }))).status, 200);
});

test('two changes of key at once: one is done, and the other opens nothing', async () => {
  const { as, next, old, store, wish } = await company();
  const other = await unlock(newSecret());
  const asked = await Promise.all([wish(), wish({ id: other.id, print: await fingerprint(other.proof), box: await other.seal({}) })]);
  const answers = await Promise.all(asked.map((body) => as(old, 'PUT', '/key', body)));
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 404]);
  const [first, second] = answers[0].status === 200 ? [next, other] : [other, next];
  assert.deepEqual([store.space(first.id).version, store.space(second.id), store.space(old.id)], [2, undefined, undefined]);
});

test('if anything fails on the way, nothing has moved', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'espejo-key-'));
  const path = join(folder, 'espejo.db');
  const store = openStore(path);
  const { all, as, next, old, wish } = await company({ store });
  const before = [await as(old, 'GET', ''), await all(old)];
  const file = new DatabaseSync(path);
  // Every step it takes, stopped once.
  for (const step of ['AFTER INSERT ON spaces', 'AFTER UPDATE ON teams', 'AFTER INSERT ON gone', 'AFTER DELETE ON spaces']) {
    file.exec(`CREATE TRIGGER stop ${step} BEGIN SELECT RAISE(ABORT, 'no'); END`);
    await assert.rejects(async () => as(old, 'PUT', '/key', await wish()), /no/, step);
    file.exec('DROP TRIGGER stop');
    assert.deepEqual([await as(old, 'GET', ''), await all(old)], before, step);
    assert.equal((await as(next, 'GET', '')).status, 404, step);
  }
  assert.equal((await as(old, 'PUT', '/key', await wish())).status, 200, 'and then it can be done');
  file.close();
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

test('a name is used once: nobody can wait behind an old key', async () => {
  const { as, next, old, wish } = await company();
  const again = async (vault) => as(vault, 'PUT', '', { version: 0, box: await vault.seal({ name: 'Not Ostrel' }) });
  assert.equal((await as(old, 'PUT', '/key', await wish())).status, 200);
  assert.deepEqual(await again(old), await as(await unlock(newSecret()), 'GET', ''));
  assert.equal((await as(next, 'DELETE', '')).status, 204);
  assert.equal((await again(next)).status, 404, 'nor when the space was deleted');
});

test('a server that is full can still change a key', async () => {
  const { as, next, old, store, wish } = await company({ store: openStore(':memory:', { spaces: 1 }) });
  assert.ok(store.isFull());
  assert.equal((await as(old, 'PUT', '/key', await wish())).status, 200);
  assert.equal((await as(next, 'GET', '')).status, 200);
  assert.ok(store.isFull(), 'and it has no more room than before');
});

test('trying names says nothing, and gets slower', async () => {
  const store = openStore();
  const wrong = createLimiter({ most: 3, minutes: 10 });
  const [mine, theirs] = [await company({ store }), await company({ store, wrong })];
  const stranger = await unlock(newSecret());
  const refused = await theirs.api({ method: 'PUT', path: `/spaces/${mine.old.id}/key`, proof: stranger.proof, body: await mine.wish(), who: 'office' });
  assert.equal(refused.status, 404);
  // With a space of one's own to try them: a name that somebody has, and one that was used once.
  const used = await unlock(newSecret());
  assert.ok(store.addSpace(used.id, await fingerprint(used.proof), await used.seal({})) && store.dropSpace(used.id));
  for (const { id } of [mine.old, used]) assert.deepEqual(await theirs.as(theirs.old, 'PUT', '/key', await theirs.wish({ id })), refused);
  assert.equal((await theirs.as(theirs.old, 'PUT', '/key', await theirs.wish({ id: theirs.old.id }))).status, 429);
  assert.equal((await mine.as(mine.old, 'GET', '')).status, 200, 'nothing happened to it');
  assert.equal((await theirs.as(theirs.old, 'PUT', '/key', await theirs.wish())).status, 200, 'and whoever has the key is not held up');
});

test('a change of key that is not one is refused, and changes nothing', async () => {
  const { as, next, old, wish } = await company();
  const good = await wish();
  const { box, ...boxless } = good;
  for (const bad of [null, 7, 'x', [], {}, boxless, { ...good, id: '../../etc' }, { ...good, id: undefined }, { ...good, print: good.print.slice(1) }, { ...good, version: -1 }, { ...good, version: '1' },
    { ...good, box: 'short' }, { ...good, box: `${box}<b>` }, { ...good, box: 'x'.repeat(2_200_001) }, { ...good, renew: 'no' }, { ...good, renew: undefined }]) assert.equal((await as(old, 'PUT', '/key', bad)).status, 400, JSON.stringify(bad)?.slice(0, 60));
  for (const [method, path] of [['GET', '/key'], ['DELETE', '/key'], ['POST', '/key'], ['PUT', '/key/more']]) assert.equal((await as(old, method, path, good)).status, 404, `${method} ${path}`);
  assert.equal((await as(old, 'GET', '')).body.version, 1);
  assert.equal((await as(next, 'GET', '')).status, 404);
});
