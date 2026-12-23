import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { spaceHere } from '../public/desk/space.js';
import { newCompany, newTeam } from '../public/engine/company.js';
import { fingerprint, newSecret, unlock } from '../public/engine/vault.js';
import { createApi, createLimiter } from '../server/api.js';
import { createRooms } from '../server/rooms.js';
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
  const { all, as, next, old, store, teams, wish } = await company();
  const theirs = await old.seal({ name: 'Ostrel', call: '4400' });
  assert.equal((await as(old, 'PUT', '', { version: 1, box: theirs })).status, 200);
  const late = await as(old, 'PUT', '/key', await wish());
  assert.deepEqual([late.status, late.body.box, late.body.version], [409, theirs, 2]);
  assert.equal(store.moveSpace(old.id, await wish()), false, 'the store looks too, in the same step');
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
  for (const bad of [null, 7, 'x', [], {}, boxless, { ...good, id: '../../etc' }, { ...good, id: undefined }, { ...good, id: [good.id] }, { ...good, print: good.print.slice(1) }, { ...good, print: [good.print] }, { ...good, version: -1 }, { ...good, version: '1' },
    { ...good, box: 'short' }, { ...good, box: `${box}<b>` }, { ...good, box: 'x'.repeat(2_200_001) }, { ...good, renew: 'no' }, { ...good, renew: undefined }]) assert.equal((await as(old, 'PUT', '/key', bad)).status, 400, JSON.stringify(bad)?.slice(0, 60));
  for (const [method, path] of [['GET', '/key'], ['DELETE', '/key'], ['POST', '/key'], ['PUT', '/key/more']]) assert.equal((await as(old, method, path, good)).status, 404, `${method} ${path}`);
  assert.equal((await as(old, 'GET', '')).body.version, 1);
  assert.equal((await as(next, 'GET', '')).status, 404);
});

test('a list with a text in it is not a text, for any of the things a phone or a console sends', async () => {
  const { as, old, teams: [{ keys, say }] } = await company();
  const [label, print, box] = [await keys.label('one'), await fingerprint(keys.proof), await keys.seal({})];
  for (const bad of [{ print: [print], box }, { print, box: [box] }]) assert.equal((await as(old, 'PUT', `/teams/${keys.id}`, bad)).status, 400);
  for (const bad of [{ round: [label], who: label, marks: [] }, { round: label, who: [label], marks: [] }, { round: label, who: label, marks: [[label]] }]) assert.equal((await say('/answers', bad)).status, 400);
  assert.equal((await say('/answers', { round: label, who: label, marks: [label] })).status, 200);
  const rooms = createRooms();
  const { code } = (await rooms({ method: 'POST', path: '/rooms', who: 'x' })).body;
  const vote = async (who) => (await rooms({ method: 'POST', path: `/rooms/${code}/votes`, body: { who }, who: 'x' })).status;
  assert.deepEqual([await vote([label]), await vote(label)], [400, 200]);
});

/* ---- the browser ---- */

const map = JSON.parse(readFileSync(new URL('../public/scenarios/signin.json', import.meta.url)));
const rejects = async (work, words) => assert.rejects(work, (error) => { assert.match(error.message, words); return true; });

// A server and the browsers that use it. The connection of each one can be cut before the server
// hears anything, or when it has done its work and before anybody hears the answer.
function office() {
  const store = openStore();
  const api = createApi(store, { wrong: never, fresh: never });
  const browser = () => {
    const kept = new Map();
    const here = { kept, seen: [], cut: () => null, full: false };
    const storage = {
      getItem: (name) => kept.get(name) ?? null,
      setItem: (name, value) => { if (here.full) throw new Error('QuotaExceededError'); kept.set(name, value); },
      removeItem: (name) => { kept.delete(name); },
    };
    const ask = async (url, { method, headers, body }) => {
      const path = new URL(url).pathname.slice('/api'.length);
      const what = `${method} ${path.split('/').slice(3).join('/')}`.trim();
      const cut = await here.cut(what);
      if (cut === 'before') throw new TypeError('Failed to fetch');
      here.seen.push({ what, url, body: body ?? '' });
      const { status, body: answer } = await api({ method, path, proof: headers.Authorization.slice(7), body: body ? JSON.parse(body) : null, who: 'office' });
      if (cut === 'after') throw new TypeError('Failed to fetch');
      return { status, ok: status < 300, json: async () => { if (answer === null) throw new SyntaxError('empty'); return answer; } };
    };
    here.window = (secret) => spaceHere({ map, secret, server: 'https://espejo.example/', storage, ask });
    // What the console does when it opens.
    here.open = async (secret = kept.get('espejo.desk')) => {
      const space = await here.window(secret);
      await space.load();
      await space.refresh();
      kept.set('espejo.desk', space.secret);
      await space.share();
      return space;
    };
    return here;
  };
  // The first browser of a company with two teams.
  const company = async () => {
    const here = browser();
    const space = await here.window(newSecret());
    await space.start(newCompany({ name: 'Ostrel Bank' }));
    here.kept.set('espejo.desk', space.secret);
    await space.change(({ teams }) => { teams.push(newTeam({ name: 'Nights', kind: 'desk', people: 9 }), newTeam({ name: 'Branches', kind: 'staff', people: 40 })); });
    return { here, space, first: space.secret };
  };
  const phone = async (secret) => { const keys = await unlock(secret); return (await api({ method: 'GET', path: `/teams/${keys.id}`, proof: keys.proof, who: 'phone' })).status; };
  return { api, browser, company, phone, store };
}
const linksOf = ({ state }) => state.company.teams.map(({ secret }) => secret);
const cutOn = (wanted, when, times = 1) => { let left = times; return (what) => (what === wanted && left > 0 ? (left -= 1, when) : null); };

test('the key changes in this browser, in its other window, and nowhere else', async () => {
  const { browser, company, phone } = office();
  const { here, space, first } = await company();
  const [window, other] = [await here.open(), await browser().open(first)];
  const links = linksOf(space);
  here.seen.length = 0;
  await space.rekey();
  await space.share();
  assert.deepEqual([space.secret === first, here.kept.get('espejo.desk') === space.secret, space.rekeyed], [false, true, 'done']);
  assert.deepEqual(here.seen.map(({ what }) => what), ['PUT key'], 'not one phone has anything new to fetch');
  assert.deepEqual([linksOf(space), await phone(links[0])], [links, 200]);

  await window.change((own) => { own.call = '4400'; });
  assert.deepEqual([window.secret, window.state.company.call], [space.secret, '4400']);
  for (const work of [() => other.refresh(), () => other.again(), () => other.change(() => {}), () => other.remove()]) await rejects(work, /^This key does not open the space any more/);
  await rejects(() => browser().open(first), /^closed$/);
  assert.equal((await browser().open(space.secret)).state.company.call, '4400', 'whoever gets the new one goes on where they were');

  space.kept();
  assert.deepEqual([space.rekeyed, window.rekeyed, [...here.kept.keys()].sort()], [null, null, ['espejo.desk', 'espejo.sent']]);
});

test('cut off before the server hears it, the old key is still the good one', async () => {
  const { browser, company, store } = office();
  const { here, space, first } = await company();
  here.cut = cutOn('PUT key', 'before');
  await rejects(() => space.rekey(), /^offline$/);
  assert.deepEqual([space.secret, here.kept.get('espejo.desk'), space.rekeyed], [first, first, 'asked']);
  const [, asked] = JSON.parse(here.kept.get('espejo.next'))[0];

  const later = await here.open();
  assert.deepEqual([later.secret, later.rekeyed], [first, 'asked'], 'it opens as always, and says that nothing has changed');
  await browser().open(first);
  await later.rekey();
  assert.deepEqual([later.secret, later.rekeyed], [asked, 'done'], 'the second time it asks for the same one');
  assert.equal(store.space((await unlock(first)).id), undefined);
});

test('cut off when the server has done it, the next time it opens it finds the good one', async () => {
  for (const renew of [false, true]) {
    const { company, phone } = office();
    const { here, space, first } = await company();
    const links = linksOf(space);
    here.cut = cutOn('PUT key', 'after');
    await rejects(() => space.rekey(renew), /^offline$/);
    assert.equal(here.kept.get('espejo.desk'), first, 'nobody has said yes yet');

    const later = await here.open();
    assert.deepEqual([later.secret === first, later.rekeyed, here.kept.get('espejo.desk')], [false, 'done', later.secret]);
    assert.deepEqual([later.state.company.name, linksOf(later).length], ['Ostrel Bank', 2]);
    assert.equal(linksOf(later).some((link) => links.includes(link)), !renew);
    for (const link of linksOf(later)) assert.equal(await phone(link), 200);
    for (const link of links) assert.equal(await phone(link), renew ? 404 : 200);
  }
});

test('trying again in the same window does not change it twice', async () => {
  const { company } = office();
  const { here, space } = await company();
  for (const when of ['after', 'before', 'after']) {
    here.cut = cutOn('PUT key', when);
    await rejects(() => space.rekey(true), /^offline$/);
  }
  const [[, asked]] = JSON.parse(here.kept.get('espejo.next'));
  await space.rekey(true);
  assert.deepEqual([space.secret, space.rekeyed, space.state.version], [asked, 'done', 3]);
  await space.change((own) => { own.call = '4400'; });
  assert.equal(space.state.version, 4);
});

test('nothing is asked for if the new key cannot be written down first', async () => {
  const { company } = office();
  const { here, space, first } = await company();
  here.full = true;
  here.seen.length = 0;
  await rejects(() => space.rekey(), /no room to keep another key, so nothing has changed/);
  assert.deepEqual([here.seen, space.secret, space.rekeyed], [[], first, null]);
});

test('what somebody saved while the key was changing goes under the new one too', async () => {
  const { browser, company } = office();
  const { here, space, first } = await company();
  const other = await browser().open(first);
  await other.change((own) => { own.call = '4400'; });
  let saves = 3;
  here.cut = async (what) => { if (what === 'PUT key' && saves > 0) { saves -= 1; await other.change((own) => { own.page = null; own.name = `Ostrel ${saves}`; }); } return null; };
  await space.rekey();
  assert.deepEqual([space.state.company.call, space.state.company.name], ['4400', 'Ostrel 0']);
  await rejects(() => other.change(() => {}), /does not open the space any more/);

  // And somebody who does not stop is not raced for ever.
  saves = 99;
  const second = await browser().open(space.secret);
  here.cut = async (what) => { if (what === 'PUT key') await second.change((own) => { own.call += '1'; }); return null; };
  const before = space.secret;
  space.kept();
  await rejects(() => space.rekey(), /^Somebody else is changing this too/);
  assert.deepEqual([space.secret, space.rekeyed], [before, 'asked']);
});

test('a change on its way when the key changes is made again on what is there now', async () => {
  const { company } = office();
  const { here, space } = await company();
  const window = await here.open();
  await space.change((own) => { own.call = '4400'; });
  await space.rekey(true);
  await space.share();
  await space.change(({ teams }) => { teams.push(newTeam({ name: 'Weekend', kind: 'desk' })); });
  await window.change((own) => { own.name = 'Ostrel'; });
  await space.again();
  const { call, name, teams } = space.state.company;
  assert.deepEqual([call, name, teams.map((team) => team.name)], ['4400', 'Ostrel', ['Nights', 'Branches', 'Weekend']]);
  assert.equal(window.secret, space.secret);
});

test('two windows that change it at once end up with the same key', async () => {
  const { company } = office();
  const { here, space } = await company();
  const window = await here.open();
  await Promise.all([space.rekey(), window.rekey()]);
  assert.equal(space.secret, window.secret);
  assert.equal(here.kept.get('espejo.desk'), space.secret);
  await space.again();
  assert.equal(space.state.version, window.state.version);
});

test('if somebody else changed it first, nothing of theirs is touched', async () => {
  const { browser, company } = office();
  const { space, first } = await company();
  const there = browser();
  const other = await there.open(first);
  await other.rekey();
  await rejects(() => space.rekey(), /does not open the space any more/);
  assert.equal((await browser().open(other.secret)).state.company.name, 'Ostrel Bank');
});

test('with new links, the old ones open nothing and the other window does not take the new ones back', async () => {
  const { company, phone } = office();
  const { here, space } = await company();
  const window = await here.open();
  const links = linksOf(space);
  here.seen.length = 0;
  await space.rekey(true);
  await space.share();
  assert.deepEqual(here.seen.map(({ what }) => what.split('/')[0]), ['PUT key', 'PUT teams', 'PUT teams'], 'the server took the old ones back by itself');
  await window.refresh();
  await window.share();
  await window.change((own) => { own.call = '4400'; });
  const now = linksOf(space);
  assert.deepEqual(linksOf(window), now);
  for (const link of links) assert.equal(await phone(link), 404);
  for (const link of now) assert.equal(await phone(link), 200);
});

test('a team that another window has just made is not taken for one that is gone', async () => {
  const { browser, company, phone } = office();
  const { first, space } = await company();
  const other = await browser().window(first);
  await other.load(); // two teams…
  await space.change(({ teams }) => { teams.push(newTeam({ name: 'Weekend', kind: 'desk' })); });
  await other.refresh(); // …and three
  await other.share();
  assert.equal(await phone(linksOf(space)[2]), 200);
  await other.change(({ teams }) => { teams.splice(2, 1); });
  assert.equal(await phone(linksOf(space)[2]), 404, 'and one that is gone still is');
});

test('changing one’s mind leaves the old key, whatever was still on its way', async () => {
  const { api, company } = office();
  const { here, space, first } = await company();
  let late;
  here.cut = (what) => { if (what === 'PUT key') late = true; return late && what === 'PUT key' ? 'before' : null; };
  await rejects(() => space.rekey(), /^offline$/);
  const old = await unlock(first);
  const next = await unlock(JSON.parse(here.kept.get('espejo.next'))[0][1]);
  const request = { id: next.id, print: await fingerprint(next.proof), version: space.state.version, box: await next.seal(space.state.company), renew: false };
  await space.stay();
  assert.deepEqual([space.rekeyed, space.secret, here.kept.has('espejo.next')], [null, first, false]);
  assert.equal((await api({ method: 'PUT', path: `/spaces/${old.id}/key`, proof: old.proof, body: request, who: 'office' })).status, 409);

  // If it had changed after all, that is what it says, and the new key is not lost.
  here.cut = cutOn('PUT key', 'after');
  await rejects(() => space.rekey(), /^offline$/);
  await space.stay();
  assert.deepEqual([space.rekeyed, space.secret === first], ['done', false]);
});

test('a window that changes its mind does not lose the key that another one is asking for', async () => {
  const { company } = office();
  const { here, space } = await company();
  const window = await here.open();
  let tries = 0;
  here.cut = async (what) => {
    if (what !== 'PUT key') return null;
    tries += 1;
    if (tries === 1) await window.stay();
    return tries === 2 ? 'after' : null;
  };
  await rejects(() => space.rekey(), /^offline$/);
  const later = await here.open();
  assert.deepEqual([later.state.company.name, later.rekeyed], ['Ostrel Bank', 'done']);
});

test('a computer that forgets a space forgets its keys, and never the only copy of another one', async () => {
  const { browser, company } = office();
  const { here, space, first } = await company();
  const other = await browser().window(newSecret());
  await other.start(newCompany({ name: 'Another' }));
  here.cut = cutOn('PUT key', 'after');
  await rejects(() => space.rekey(), /^offline$/);
  const theirs = await here.open(other.secret);
  await theirs.rekey();
  theirs.forget();
  assert.deepEqual([...here.kept.keys()], ['espejo.next']);
  const back = await here.open(first);
  assert.deepEqual([back.state.company.name, back.rekeyed], ['Ostrel Bank', 'done']);
  back.forget();
  assert.deepEqual([...here.kept.keys()], []);
});

test('no key and no proof reaches the server, an address or a message', async () => {
  const { company, store } = office();
  const { here, space, first } = await company();
  const words = [];
  here.cut = cutOn('PUT key', 'before');
  await space.rekey(true).catch((error) => words.push(error.message));
  await space.rekey(true);
  await space.share();
  const old = await here.window(first);
  await old.load();
  space.kept();
  await (await here.window(first)).load().catch((error) => words.push(error.message));
  assert.equal(words.length, 2);
  const said = JSON.stringify([words, here.seen, store.space(space.id)]);
  for (const one of [first, space.secret, ...linksOf(space)]) for (const secret of [one, (await unlock(one)).proof]) assert.ok(!said.includes(secret));
});
