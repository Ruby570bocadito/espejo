import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createEspejo } from '../server/index.js';
import { openStore } from '../server/store.js';

let server;
let port;
before(async () => {
  server = createEspejo({ store: openStore() });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  ({ port } = server.address());
});
const folder = mkdtempSync(join(tmpdir(), 'espejo-server-'));
after(() => { server.closeAllConnections(); server.close(); rmSync(folder, { recursive: true, force: true }); });

// Straight to the socket: fetch() would tidy the address up before sending it.
const raw = (text) => new Promise((done, fail) => {
  let said = '';
  const socket = connect(port, '127.0.0.1', () => socket.write(text));
  socket.on('data', (chunk) => { said += chunk; }).on('end', () => done(said)).on('error', fail);
});
const ask = async (path, method = 'GET') => (await raw(`${method} ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`));
const status = async (path, method) => Number(/^HTTP\/1\.1 (\d+)/.exec(await ask(path, method))?.[1]);

test('no address can stop it', async () => {
  for (const path of ['//', '///', '//[', 'http://', '/%', '/%ff%fe', '/\\\\', '/api/%', '/api/rooms//', '/api/spaces/%2e%2e']) {
    const answer = await status(path);
    assert.ok(answer >= 300 && answer < 500, `${path} gave ${answer}`);
  }
  assert.equal(await status('/'), 200);
});

test('nothing outside the public folder can be read', async () => {
  for (const path of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/package.json', '/..%5cpackage.json', '/engine/..%2f..%2fpackage.json', '/%252e%252e/package.json', '/C:/Windows/win.ini', '/engine/%00']) assert.ok([308, 400, 404].includes(await status(path)), path);
});

test('every answer carries the same locks as the published page', async () => {
  for (const path of ['/', '/nothing', '/api/spaces/x']) {
    const said = await ask(path);
    assert.match(said, /content-security-policy: default-src 'none'/i, path);
    assert.match(said, /x-content-type-options: nosniff/i, path);
  }
});

test('only a company’s own space may send something large', async () => {
  const send = async (path, size) => (await fetch(`http://127.0.0.1:${port}/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ box: 'x'.repeat(size) }) })).status;
  for (const path of [`/teams/${'a'.repeat(22)}/answers`, '/rooms', '/nothing']) {
    assert.equal(await send(path, 10_100), 413, path);
    assert.notEqual(await send(path, 100), 413, path);
  }
  assert.notEqual(await send(`/spaces/${'a'.repeat(22)}`, 100_000), 413);
  assert.equal(await send(`/spaces/${'a'.repeat(22)}`, 2_300_000), 413);
});

// It used to stop listening halfway, and whatever came next on that connection was lost six seconds later.
test('after something too large, the next one on the same connection is heard', async () => {
  const both = await raw(`POST /api/rooms HTTP/1.1\r\nHost: localhost\r\nContent-Length: 900000\r\n\r\n${'x'.repeat(900_000)}HEAD / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
  assert.deepEqual(both.match(/^HTTP\/1\.1 \d+/gm), ['HTTP/1.1 413', 'HTTP/1.1 200']);
});

test('a browser that has a page only hears that it is still the same, and the rest goes squeezed', async () => {
  const get = (path, headers) => fetch(`http://127.0.0.1:${port}${path}`, { headers });
  for (const path of ['/', '/engine/eye.bin', '/card.png']) {
    const first = await get(path);
    assert.equal(first.headers.get('content-encoding'), path === '/card.png' ? null : 'gzip', path);
    assert.deepEqual(Buffer.from(await first.arrayBuffer()), readFileSync(new URL(`../public${path === '/' ? '/index.html' : path}`, import.meta.url)));
    const again = await get(path, { 'If-None-Match': first.headers.get('etag') });
    assert.equal(again.status, 304, path);
    assert.equal((await again.arrayBuffer()).byteLength, 0);
    assert.equal((await get(path, { 'If-None-Match': 'W/"another-one"' })).status, 200, path);
  }
  assert.doesNotMatch(await ask('/base.css'), /content-encoding/i, 'whoever cannot open it gets it as it is');
});

test('an address that is not there says so with a page to whoever is looking, and in two words to a program', async () => {
  for (const path of ['/nothing', '/desk/nothing/at/all', '/%ff']) {
    const [page, words] = await Promise.all([{ Accept: 'text/html,*/*' }, {}].map((headers) => fetch(`http://127.0.0.1:${port}${path}`, { headers })));
    assert.deepEqual([page.status, words.status], [404, 404], path);
    assert.match(await page.text(), /<h1>There is no page at this address\.<\/h1>/);
    assert.equal(await words.text(), 'Not found');
  }
});

test('a page is only for reading', async () => {
  for (const method of ['POST', 'PUT', 'DELETE']) assert.match(await ask('/', method), /^HTTP\/1\.1 405[\s\S]*allow: GET, HEAD/i);
  assert.equal(await status('/', 'HEAD'), 200);
});

const command = [fileURLToPath(new URL('../server/index.js', import.meta.url))];
const env = (more) => ({ ...process.env, HOST: '127.0.0.1', PORT: '0', DATA_DIR: folder, ...more });

test('when it cannot start it says why, in words', () => {
  writeFileSync(join(folder, 'a-file'), '');
  for (const [more, why] of [[{ PORT: String(port) }, new RegExp(`^Port ${port} is taken.*${port + 1}`, 'm')], [{ DATA_DIR: join(folder, 'a-file') }, /^Espejo cannot keep its file in .*a-file.*DATA_DIR/m]]) {
    const { status: code, stderr } = spawnSync(process.execPath, command, { env: env(more), encoding: 'utf8', timeout: 20_000 });
    assert.equal(code, 1);
    assert.match(stderr, why);
    assert.doesNotMatch(stderr, /^\s+at /m, 'and not with a list of files');
  }
});

test('stopped in the ordinary way, it leaves all its data in one file', { skip: process.platform === 'win32' && 'Windows has no such signal' }, async () => {
  const data = join(folder, 'data');
  const child = spawn(process.execPath, command, { env: env({ DATA_DIR: data }), stdio: ['ignore', 'pipe', 'inherit'] });
  const [address, what] = String((await once(child.stdout, 'data'))[0]).trim().split('\n');
  assert.equal(what, `0 spaces and 0 teams in ${data}`);
  const saved = await fetch(`${address}/api/spaces/${'a'.repeat(22)}`, { method: 'PUT', headers: { Authorization: `Bearer ${'b'.repeat(43)}` }, body: JSON.stringify({ version: 0, box: 'c'.repeat(40) }) });
  assert.equal(saved.status, 201);
  child.kill('SIGTERM');
  assert.deepEqual(await once(child, 'exit'), [0, null]);
  assert.deepEqual(readdirSync(data), ['espejo.db']);
  const store = openStore(join(data, 'espejo.db'));
  assert.equal(store.space('a'.repeat(22)).box, 'c'.repeat(40));
  store.close();
});

test('a copy is made in one file while it works, and never on top of another', () => {
  const data = join(folder, 'copied');
  mkdirSync(data);
  const store = openStore(join(data, 'espejo.db'));
  store.addSpace('a'.repeat(22), 'b'.repeat(43), 'c'.repeat(40));
  store.saveTeam('a'.repeat(22), 'd'.repeat(22), 'e'.repeat(43), 'f'.repeat(40));
  const copy = (...to) => spawnSync(process.execPath, [fileURLToPath(new URL('../server/copy.js', import.meta.url)), ...to], { env: env({ DATA_DIR: data }), encoding: 'utf8', timeout: 20_000 });
  const to = join(folder, 'copy.db');
  const { status: code, stdout } = copy(to);
  assert.deepEqual([code, stdout.trim()], [0, `${to}: 1 space and 1 team`]);
  store.saveSpace('a'.repeat(22), 'g'.repeat(40), 1);
  store.close();
  for (const wrong of [[to], [], [join(folder, 'nowhere', 'copy.db')]]) assert.equal(copy(...wrong).status, 1);
  const back = openStore(to);
  assert.deepEqual({ ...back.space('a'.repeat(22)) }, { proof: 'b'.repeat(43), box: 'c'.repeat(40), version: 1 });
  assert.equal(back.team('d'.repeat(22)).box, 'f'.repeat(40));
  back.close();
  assert.ok(!readdirSync(folder).includes('nowhere'));
});

// With "node server", or through a link, it used to end without a word.
test('it starts by its name, by its folder and through a link', async () => {
  const [name] = command;
  const link = join(folder, 'link');
  symlinkSync(dirname(name), link, 'junction');
  for (const how of [name, dirname(name), join(link, 'index.js')]) {
    const child = spawn(process.execPath, [how], { env: env({ DATA_DIR: join(folder, 'started') }), stdio: ['ignore', 'pipe', 'inherit'] });
    const [said] = await Promise.race([once(child.stdout, 'data'), once(child, 'exit')]);
    assert.match(String(said), /^http:\/\/localhost:\d+/, how);
    child.kill();
    await once(child, 'exit');
  }
});
