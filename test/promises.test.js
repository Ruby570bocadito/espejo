// What the documents promise about what is kept, what is sent and what is shown. Each test uses the real
// thing and looks at what comes out of it. The promises that are not here have their test next to the code
// that keeps them.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createPhone, readLink } from '../public/app/phone.js';
import { spaceHere } from '../public/desk/space.js';
import { newText } from '../public/engine/book.js';
import { linkFor, newCampaign, newCompany, newTeam } from '../public/engine/company.js';
import { samplePack } from '../public/engine/sample.js';
import { isSecret, newSecret, unlock } from '../public/engine/vault.js';
import { WORDS } from '../public/learn/words.js';
import { createEspejo } from '../server/index.js';
import { openStore } from '../server/store.js';
import { openPage } from './screen.js';

const { fetch } = globalThis; // the pages get another one
const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const read = (path) => JSON.parse(readFileSync(at(path)));
const map = read('public/scenarios/signin.json');
const day = '2027-01-05';
const folder = mkdtempSync(join(tmpdir(), 'espejo-promises-'));
const until = async (ready) => { for (let tries = 0; !ready(); tries += 1) { assert.ok(tries < 1000, `still waiting: ${ready}`); await wait(10); } };

/* ---- a company, over a real connection and with a real file ---- */

// What only the company and its people may read, and the keys as they are made.
const secrets = ['Ostrel Bank', '+44 20 7946 0000', 'Night desk', 'Never lend the spare keys', 'The board meets on Monday', 'A man in a grey van'];
const ADDRESS = '203.0.113.9'; // where all of them ring from
const sent = [];
const heard = [];
const ask = async (url, { method, headers, body }) => {
  sent.push({ method, url, headers, body });
  const answer = await fetch(url, { method, body, headers: { ...headers, 'X-Forwarded-For': ADDRESS } });
  heard.push(await answer.clone().text());
  return answer;
};
const shelf = (kept = new Map()) => ({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) });

let store; let server; let here; let space; let team; let pack; let round;
before(async () => {
  store = openStore(join(folder, 'espejo.db'));
  server = createEspejo({ store, trust: true });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  here = `http://127.0.0.1:${server.address().port}/`;

  const company = newCompany({ name: 'Ostrel Bank', call: '+44 20 7946 0000' });
  const asks = [{ id: 'k1', stem: 'Never lend the spare keys', end: '', no: [0, 1] }];
  company.book = [newText({ name: 'Keys', text: 'Never lend the spare keys.', phones: true, day, asks }), newText({ name: 'Board', text: 'The board meets on Monday.', day })];
  company.teams = [newTeam({ name: 'Night desk', kind: 'desk', people: 6 })];
  company.campaigns = [newCampaign(map, company, { kind: 'own', name: 'In your own words', start: day, texts: [company.book[0].id] })];
  [team] = company.teams;
  space = await spaceHere({ map, secret: newSecret(), server: here, storage: shelf(), ask });
  secrets.push(space.secret, team.secret);
  await space.start(company);
  await space.share();

  // Six people. Two of them keep the rule, and the others let it slip, half of them with one ending
  // and half with the other.
  for (let person = 0; person < 6; person += 1) {
    const phone = createPhone({ storage: shelf(), ask, now: () => day });
    await phone.join(readLink(linkFor(here, team)));
    ({ now: [round] } = phone.round());
    const [{ id, rule, answers }] = phone.calls(round).scenes;
    const { keeps, words } = person > 3 ? answers.find((one) => one.keeps) : answers.filter((one) => !one.keeps)[person % 2];
    await phone.finish(round, [{ rule, scene: id, kept: keeps, words }]);
    if (person === 0) await phone.report({ day, wanted: ['code'], happened: 'nothing', more: 'A man in a grey van', reach: '' });
    secrets.push(phone.state.key);
    ({ pack } = phone.state.team);
  }
  await space.refresh();
  await space.rekey();
  secrets.push(space.secret);
});
after(async () => {
  server.closeAllConnections();
  await new Promise((done) => { server.close(done); });
  store.close();
  rmSync(folder, { recursive: true, force: true });
});
const answersSent = () => sent.filter(({ url }) => url.endsWith('/answers')).map(({ body }) => JSON.parse(body));

test('the server’s file has locked boxes, fingerprints and counters, and nobody’s words, key, address or hour', async (t) => {
  const proofs = await Promise.all(secrets.filter(isSecret).map(async (one) => (await unlock(one)).proof));
  for (const name of readdirSync(folder)) {
    const bytes = readFileSync(join(folder, name), 'latin1');
    for (const one of [...secrets, ...proofs, ADDRESS]) assert.ok(!bytes.includes(one), `“${one}” is in ${name}`);
  }
  const db = new DatabaseSync(join(folder, 'espejo.db'), { readOnly: true });
  t.after(() => db.close());
  for (const { name } of db.prepare('SELECT name FROM sqlite_schema WHERE type = \'table\' AND name NOT LIKE \'sqlite_%\'').all()) {
    const rows = db.prepare(`SELECT * FROM ${name}`).all();
    assert.ok(rows.length > 0, `nothing went into ${name}`);
    // A label, a name made at random, a fingerprint or a box. A day has five figures, and an hour would have more.
    for (const [column, value] of rows.flatMap(Object.entries)) assert.ok(typeof value === 'number' ? value < 100_000 : /^(?:[\w-]{16}|[\w-]{22}|[\w-]{43}|[\w-]{60,})$/.test(value), `${name}.${column}: ${value}`);
  }
});

test('what leaves the console and the phones is locked, and no key ever leaves', () => {
  assert.ok(sent.length > 15);
  for (const { method, url, headers, body } of sent) for (const one of secrets) assert.ok(!`${url} ${JSON.stringify(headers)} ${body}`.includes(one), `“${one}” is in ${method} ${url}`);
});

test('what somebody tells about a strange call is locked before it leaves their phone', async () => {
  const { body } = sent.find(({ method, url }) => method === 'POST' && url.endsWith('/reports'));
  const { box, ...more } = JSON.parse(body);
  assert.deepEqual(more, {});
  assert.equal((await (await unlock(team.secret)).open(box)).more, 'A man in a grey van');
  assert.equal(space.state.reports[0].more, 'A man in a grey van', 'and the company can read it');
});

test('an answer says which rules were kept, and not who, on what, when, nor which ending they picked', async () => {
  const vault = await unlock(team.secret);
  const [rule] = Object.keys(pack.own);
  for (const [person, { who, ...said }] of answersSent().entries()) {
    assert.match(who, /^[\w-]{16}$/);
    // As many marks for whoever kept it as for whoever did not: only the key can tell them apart.
    assert.deepEqual(said, { round: await vault.label(round.id), marks: await Promise.all(['tried', person > 3 ? 'kept' : 'slipped'].map((what) => vault.label(`${round.id} ${what} ${rule}`))) });
  }
});

test('a company hears about five people at once, and never which phone was whose', () => {
  const [{ people, rules }] = space.state.results[0].rounds;
  assert.deepEqual([people, Object.values(rules)], [5, [{ tried: 5, kept: 1 }]], 'the sixth waits for four more');
  const names = answersSent().map(({ who }) => who);
  assert.equal(new Set(names).size, 6);
  for (const one of names) assert.ok(!heard.join().includes(one));
});

test('a team’s link opens the texts that were chosen for phones, and nothing else of the company’s', async () => {
  assert.deepEqual(pack.book.map(({ name }) => name), ['Keys']);
  assert.doesNotMatch(JSON.stringify(pack), /Board|Monday/);
  const { id, proof } = await unlock(team.secret);
  const closed = ['', '/results', '/reports'].flatMap((what) => ['GET', 'PUT', 'DELETE'].map((method) => [method, `spaces/${space.id}${what}`]));
  for (const [method, path] of [...closed, ['PUT', `teams/${id}`], ['DELETE', `teams/${id}`], ['GET', `teams/${id}/answers`], ['GET', `teams/${id}/reports`]]) {
    assert.equal((await fetch(`${here}api/${path}`, { method, headers: { Authorization: `Bearer ${proof}` } })).status, 404, `${method} ${path}`);
  }
});

test('a whole link without https opens nothing, and says why', { timeout: 20_000 }, async () => {
  const { $, sent: asked } = await openPage('app/app.js', `http://192.168.1.20:4180/app/#t=${team.secret}`);
  await until(() => $('wrong').textContent);
  assert.ok(WORDS.linkInsecure.includes($('wrong').textContent), $('wrong').textContent);
  assert.equal(location.href, 'http://192.168.1.20:4180/app/', 'and the secret does not stay in the address');
  assert.deepEqual(asked, []);
});

/* ---- where nothing is sent ---- */

test('what you write on the page stays on your computer', { timeout: 20_000 }, async () => {
  const { $, sent: asked } = await openPage('home.js');
  await until(() => $('line').textContent === 'Hi. It’s urgent.');
  const box = $('sheet').querySelector('textarea');
  box.value = 'Never lend the spare keys, unless they are waiting outside.';
  box.selectionEnd = box.value.length;
  box.heard.input({ inputType: 'insertText' });
  await until(() => $('line').textContent === 'Hi. I’m waiting outside.');
  assert.deepEqual(asked, [{ method: 'GET', path: 'engine/eye.bin', body: undefined }], 'only the network itself is asked for');
  // And no page may talk to anybody but the place it came from.
  const [{ value: policy }] = read('vercel.json').headers[0].headers;
  assert.deepEqual([...new Set(policy.split(/;\s*/).flatMap((one) => one.split(' ').slice(1)))].sort(), ['\'none\'', '\'self\'']);
});

// There is no API behind it. Whoever adds one has to write its address somewhere, and it comes out here.
test('the code knows nobody’s address but the sources that it links to', () => {
  const files = ['public', 'server', 'bin', 'extension'].flatMap((folder) => readdirSync(at(folder), { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile() && /\.(?:js|html|json|webmanifest)$/.test(entry.name) && !/[\\/]extension[\\/]build/.test(entry.parentPath));
  assert.ok(files.length > 90);
  // Its own code can be linked once it is published, and so can its own address, for the picture that goes with a link.
  const texts = files.map(({ parentPath, name }) => readFileSync(join(parentPath, name), 'utf8').replace(/https:\/\/github\.com\/[\w-]+\/espejo"/g, ''));
  const [, own] = /<meta property="og:url" content="https:\/\/([\w.-]+)\/">/.exec(readFileSync(join(at('public'), 'index.html'), 'utf8')) ?? [];
  const hosts = new Set(texts.flatMap((text) => [...text.matchAll(/\b(?:https?|wss?):\/\/([\w.-]+)/g)].map(([, host]) => host)));
  const sources = ['pages.nist.gov', 'retool.com', 'sec.okta.com', 'sysnet.ucsd.edu', 'www.aha.org', 'www.aljazeera.com', 'www.cisa.gov', 'www.dfs.ny.gov', 'www.ic3.gov', 'www.sec.gov'];
  const names = ['www.w3.org', 'json.schemastore.org', 'nodejs.org']; // two formats, and where to get a newer Node
  assert.deepEqual([...hosts].filter((host) => !['localhost', '127.0.0.1', own].includes(host)).sort(), [...sources, ...names].sort());
});

test('no key is written anywhere in the project, and none is asked for', () => {
  const files = readdirSync(at('.'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:m?js|json|html|css|md|yml)$/.test(entry.name) && !/node_modules|[\\/]\.git(?:[\\/]|$)|[\\/]data(?:[\\/]|$)/.test(entry.parentPath));
  for (const file of files) {
    const text = readFileSync(join(file.parentPath, file.name), 'utf8');
    assert.doesNotMatch(text, /_API_KEY\b[ \t]*[=:]|Bearer [A-Za-z0-9_-]{16,}|\b(?:oc_)?sk[-_][A-Za-z0-9_-]{16,}/, file.name);
  }
});

test('the command, its repairs and the agent’s tool read without ever trying to connect', () => {
  // Whatever tries ends there and then, with a 9.
  const cut = encodeURIComponent('import net from "node:net"; net.Socket.prototype.connect = () => process.exit(9);');
  const run = (args, input = '') => spawnSync(process.execPath, args, { input, encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: `--import=data:text/javascript,${cut}` } });
  assert.equal(run(['-e', 'fetch("http://127.0.0.1/")']).status, 9);
  const file = join(folder, 'rules.md');
  writeFileSync(file, 'Never lend the spare keys, unless they are waiting outside.\n');
  const question = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'find_ways_round', arguments: { text: readFileSync(file, 'utf8') } } };
  for (const [ends, said, args, input] of [
    [1, /Hi\. I’m waiting outside\./, ['bin/espejo.js', 'check', file]],
    [0, /^-Never lend the spare keys, unless they are waiting outside\.$/m, ['bin/espejo.js', 'fix', file]],
    [0, /Hi\. I’m waiting outside\./, ['bin/espejo-mcp.js'], JSON.stringify(question)],
  ]) {
    const { status, stdout, stderr } = run([at(args[0]), ...args.slice(1)], input);
    assert.match(stdout, said, stderr);
    assert.equal(status, ends, `${args.slice(0, 2).join(' ')} ended with ${status}`);
  }
});

// The console on the sample company, opened once.
let sample;
const desk = () => (sample ??= openPage('desk/app.js', 'desk/#sample'));

test('nothing is sent in the sample company, from the console or from a phone', async () => {
  const { press, sent: asked } = await desk();
  press('Settings');
  press('Save');
  await wait(50);
  assert.deepEqual(asked.filter(({ method, path }) => method !== 'GET' || path.startsWith('api/')), []);

  const phone = createPhone({ storage: shelf(), now: () => day, ask: () => assert.fail('it sent something') });
  phone.joinSample(samplePack(map, read('public/recordings/pages.json').pages, day, 'desk'));
  const { now: [first] } = phone.round();
  assert.equal(await phone.finish(first, first.rules.map((rule) => ({ rule, kept: true }))), 'sample');
  assert.equal(await phone.report({ more: 'A man in a grey van' }), 'sample');
  await phone.refresh();
  assert.equal(await phone.send(), 'sent');
});

test('whoever saves a copy reads there that every team’s link is in it, and it is', async (t) => {
  const { $, press } = await desk();
  let file;
  t.mock.method(URL, 'createObjectURL', (one) => { file = one; });
  press('Settings');
  const [place] = $('main').children.filter((one) => one?.textContent.includes('Save a copy'));
  assert.match(place.textContent, /This file has every team’s link in it\. Keep it like the key\./);
  press('Save a copy');
  const { teams } = JSON.parse(await file.text()).company;
  assert.ok(teams.length > 2 && teams.every(({ secret }) => isSecret(secret)));
});

test('in a meeting the rule stays on the big screen: what leaves it is numbers', { timeout: 30_000 }, async () => {
  const { $, press, sent: asked } = await openPage('room/room.js', 'room/#sample', (path, options) => fetch(here + path, options));
  await until(() => { press('Start', 'Show it', 'Show how', 'Next rule', 'How did we do?'); return $('title').textContent === 'That was it.'; });
  const told = asked.filter(({ path }) => path.startsWith('api/')).map(({ path, body }) => `${path.replace(/[B-Z]{5}/, '')} ${body ?? ''}`).join('\n');
  assert.ok(told.split('\n').length > 20);
  assert.deepEqual([...new Set(told.match(/\p{L}+/gu))].filter((word) => !['api', 'rooms', 'seen', 'state', 'step', 'ask', 'where', 'rule', 'open', 'pieces', 'right', 'missed', 'true', 'false'].includes(word)), []);
});

/* ---- the program ---- */

test('without HOST the server only answers on its own computer, and it keeps one file where it was told', async (t) => {
  const port = await new Promise((done) => { const free = createServer().listen(0, '127.0.0.1', () => { const { port: one } = free.address(); free.close(() => done(one)); }); });
  const { HOST, SPACES, TRUST_PROXY, ...env } = process.env;
  const DATA_DIR = join(folder, 'data');
  const child = spawn(process.execPath, [at('server/index.js')], { env: { ...env, PORT: port, DATA_DIR } });
  t.after(() => { child.kill(); return once(child, 'close'); });
  const [line] = await once(child.stdout, 'data');
  assert.match(String(line), new RegExp(`http://localhost:${port}`));
  const answers = (host) => fetch(`http://${host}:${port}/`, { signal: AbortSignal.timeout(2000) }).then(({ ok }) => ok, () => false);
  assert.deepEqual([await answers('127.0.0.1'), await answers('127.0.0.2')], [true, false]);
  assert.ok(readdirSync(DATA_DIR).every((name) => name.startsWith('espejo.db')));
});
