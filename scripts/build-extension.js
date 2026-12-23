// Puts the extension together in extension/build/: the same engine and the same drawing
// as the page, in the form a browser extension needs, and one file to hand out.
//
//   npm run extension

import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';

const root = new URL('../', import.meta.url);
const from = (path) => new URL(path, root);
const build = from('extension/build/');
rmSync(build, { recursive: true, force: true });
for (const folder of ['', 'engine/', 'icons/']) mkdirSync(new URL(folder, build), { recursive: true });

// A page's own scripts cannot be modules, so the three files of the creature become one.
const bare = (path) => readFileSync(from(path), 'utf8').replace(/^import .*;\r?\n/gm, '').replace(/^export (?=const|function|async)/gm, '');
const creature = `(() => {\n${['public/ui/person.js', 'public/ui/mirror.js', 'extension/src/creature.js'].map(bare).join('\n')}\n})();\n`;
writeFileSync(new URL('creature.js', build), creature);

// The pieces of the engine that its worker asks for, and the ones that they ask for.
const engine = new Set();
(function follow(code) {
  for (const [, name] of code.matchAll(/^import .* from '\.\/(?:engine\/)?([\w-]+\.js)';/gm)) if (!engine.has(name)) { engine.add(name); follow(readFileSync(from(`public/engine/${name}`), 'utf8')); }
}(readFileSync(from('extension/worker.js'), 'utf8')));
for (const name of [...engine, 'eye.bin']) copyFileSync(from(`public/engine/${name}`), new URL(`engine/${name}`, build));
for (const name of ['manifest.json', 'worker.js']) copyFileSync(from(`extension/${name}`), new URL(name, build));
for (const name of ['16', '48', '128']) copyFileSync(from(`extension/icons/${name}.png`), new URL(`icons/${name}.png`, build));

// A zip with the files as they are, without compression: enough for a browser and for a shop.
const files = ['manifest.json', 'worker.js', 'creature.js', ...[...engine, 'eye.bin'].sort().map((name) => `engine/${name}`), 'icons/16.png', 'icons/48.png', 'icons/128.png'];
const parts = [];
const index = [];
let at = 0;
for (const name of files) {
  const data = readFileSync(new URL(name, build));
  const title = Buffer.from(name);
  const head = Buffer.alloc(26);
  head.writeUInt16LE(20, 0);
  head.writeUInt16LE(0x5d97, 8); // 23 December 2026, so that the same files give the same zip
  head.writeUInt32LE(crc32(data), 10);
  head.writeUInt32LE(data.length, 14);
  head.writeUInt32LE(data.length, 18);
  head.writeUInt16LE(title.length, 22);
  parts.push(Buffer.from('PK\x03\x04', 'latin1'), head, title, data);
  const place = Buffer.alloc(14);
  place.writeUInt32LE(at, 10);
  index.push(Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 0]), head, place, title);
  at += 30 + title.length + data.length;
}
const list = Buffer.concat(index);
const end = Buffer.alloc(18);
end.writeUInt16LE(files.length, 4);
end.writeUInt16LE(files.length, 6);
end.writeUInt32LE(list.length, 8);
end.writeUInt32LE(at, 12);
mkdirSync(from('public/get/'), { recursive: true });
writeFileSync(from('public/get/espejo-extension.zip'), Buffer.concat([...parts, list, Buffer.from('PK\x05\x06', 'latin1'), end]));
console.log(`extension/build/ and public/get/espejo-extension.zip, ${Math.round((at + list.length) / 1024)} KB`);
