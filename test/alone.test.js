import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { spaceHere } from '../public/desk/space.js';
import { newCompany, newTeam } from '../public/engine/company.js';
import { newSecret } from '../public/engine/vault.js';

const map = JSON.parse(readFileSync(new URL('../public/scenarios/signin.json', import.meta.url)));
const page = async () => new Response('The page could not be found', { status: 404 }); // what a place with only files says

function browser(ask = page) {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) };
  return { kept, storage, open: (secret = newSecret()) => spaceHere({ map, secret, server: 'https://espejo.example/', storage, ask }) };
}
const named = (name) => (all) => { all.name = name; };

test('where there is no server, a new space lives in the browser, and its key opens it again', async () => {
  const here = browser();
  const space = await here.open();
  await space.start(newCompany({ name: 'Ostrel Bank' }));
  assert.equal(space.alone, true);
  await space.change((all) => { all.teams.push(newTeam({ name: 'Nights', kind: 'desk', people: 9 })); });

  const again = await here.open(space.secret);
  await again.load();
  await again.refresh();
  assert.deepEqual([again.state.company.name, again.state.company.teams.map(({ name }) => name), again.alone], ['Ostrel Bank', ['Nights'], true]);
  assert.doesNotMatch([...here.kept.values()].join(), /Ostrel|Nights/, 'and nobody reads it there without the key');
});

test('two windows of a space without a server do not undo each other', async () => {
  const here = browser();
  const one = await here.open();
  await one.start(newCompany({ name: 'Ostrel Bank' }));
  const two = await here.open(one.secret);
  await two.load();
  await one.change(named('Ostrel'));
  await two.change((all) => { all.call = '4400'; });
  assert.deepEqual([two.state.company.name, two.state.company.call], ['Ostrel', '4400']);
  assert.equal(await one.again(), true);
  assert.equal(one.state.company.call, '4400');
});

test('a key from somewhere else opens nothing, and what was deleted is gone', async () => {
  const here = browser();
  await assert.rejects((await here.open()).load(), { message: 'nothing here' });
  const space = await here.open();
  await space.start(newCompany({ name: 'Ostrel Bank' }));
  await space.remove();
  assert.equal(space.alone, false);
  await assert.rejects((await here.open(space.secret)).load(), { message: 'nothing here' });
});

test('with a server, or without a connection, nothing stays in the browser', async () => {
  const good = browser(async () => Response.json({ version: 1 }, { status: 201 }));
  const space = await good.open();
  await space.start(newCompany({ name: 'Ostrel Bank' }));
  assert.equal(space.alone, false);
  for (const ask of [async () => { throw new TypeError('no network'); }, async () => new Response('Bad gateway', { status: 502 })]) {
    const here = browser(ask);
    await assert.rejects((await here.open()).start(newCompany({ name: 'Ostrel Bank' })), { message: 'offline' });
    assert.equal(here.kept.size, 0);
  }
});

test('when the browser is full, it says so and nothing changes', async () => {
  const here = browser();
  const space = await here.open();
  await space.start(newCompany({ name: 'Ostrel Bank' }));
  const write = here.storage.setItem;
  here.storage.setItem = (key, value) => { if (key === 'espejo.alone') throw new Error('QuotaExceededError'); write(key, value); };
  await assert.rejects(space.change(named('Ostrel')), /no room for more/);
  assert.equal(space.state.company.name, 'Ostrel Bank');
});
