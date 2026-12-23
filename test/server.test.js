import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { after, before, test } from 'node:test';
import { createEspejo } from '../server/index.js';
import { openStore } from '../server/store.js';

let server;
let port;
before(async () => {
  server = createEspejo({ store: openStore() });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  ({ port } = server.address());
});
after(() => { server.closeAllConnections(); server.close(); });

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
