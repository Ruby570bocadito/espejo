import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

// The files inside the zip, which has no compression.
function inside(zip) {
  const found = new Map();
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50;) {
    const size = zip.readUInt32LE(at + 18);
    const name = zip.toString('utf8', at + 30, at + 30 + zip.readUInt16LE(at + 26));
    const start = at + 30 + name.length + zip.readUInt16LE(at + 28);
    found.set(name, zip.subarray(start, start + size));
    at = start + size;
  }
  return found;
}
const zip = inside(file('public/get/espejo-extension.zip'));

test('the extension people download has the same engine as the page', () => {
  for (const [name, data] of zip) if (name.startsWith('engine/')) assert.ok(data.equals(file(`public/${name}`)), `${name} is old: run npm run extension`);
  assert.ok(zip.get('worker.js').equals(file('extension/worker.js')), 'worker.js is old: run npm run extension');
});

test('every file it asks for is inside', () => {
  for (const [name, data] of zip) {
    if (!name.endsWith('.js')) continue;
    for (const [, path] of data.toString('utf8').matchAll(/^import .* from '(.+?)';/gm)) assert.ok(zip.has(new URL(path, `file:///${name}`).pathname.slice(1)), `${name} asks for ${path}`);
  }
});

test('it asks for no site and cannot call anybody', () => {
  const manifest = JSON.parse(zip.get('manifest.json'));
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
  for (const [name, data] of zip) if (name.endsWith('.js')) assert.doesNotMatch(data.toString('utf8'), /https?:\/\/(?!www\.w3\.org)|XMLHttpRequest|WebSocket|sendBeacon/, name);
});
