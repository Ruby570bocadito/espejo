// Puts the exam in the page, for whoever wants to sit it again: its rules, the word counter that
// sat it, and how the three readers do when each rule is in the middle of a page. It prints
// counts and never a rule, so whoever runs it still has not read them.
//
//   node scripts/pack-exam.js
//   node scripts/pack-exam.js <folder with .txt> <folder to write in>     to try it

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inPage, readers, tally } from '../public/engine/exam.js';
import { createEye } from '../public/engine/eye.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const [from = 'model/exam', to = 'public'] = process.argv.slice(2);
const file = (path) => readFileSync(resolve(root, path));
const json = (path) => JSON.parse(file(path));
function save(path, words) {
  const place = resolve(root, to, path);
  mkdirSync(dirname(place), { recursive: true });
  writeFileSync(place, `${words}\n`);
}

// The same lines and the same marks as model/exam.mjs. What stays is the rule, if there is a way
// round it, and where.
function parse(line) {
  const places = [];
  let text = '';
  let at = 0;
  for (const { 0: all, 1: shape, 2: words, index } of line.matchAll(/\{(\w+):([^{}]*)\}/g)) {
    text += line.slice(at, index);
    if (shape !== 'ok') places.push([text.length, text.length + words.length]);
    text += words;
    at = index + all.length;
  }
  text += line.slice(at);
  return places.length > 0 ? [text, true, places] : [text, false];
}

const files = readdirSync(resolve(root, from)).filter((name) => name.endsWith('.txt')).sort();
const all = files.flatMap((name) => file(resolve(root, from, name)).toString('utf8').split(/\r?\n/).filter((line) => line.trim() && !line.startsWith('#')).map(parse));
const rules = [...all.filter(([, open]) => open), ...all.filter(([, open]) => !open)];
save('recordings/exam-rules.json', `[\n${rules.map((rule) => JSON.stringify(rule)).join(',\n')}\n]`);

// The very same weights: a rival with less in it would not be the one that sat the exam.
const counter = json('model/runs/counter.json');
save('engine/counter.json', JSON.stringify(counter));

const bin = file('public/engine/eye.bin');
const kit = { eye: createEye(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)), counter, list: json('public/engine/list.json') };
const calm = json('public/engine/calm.json');
const sit = (parts) => Object.fromEntries(Object.entries(readers).map(([name, read]) => [name, tally(rules, rules.map(([text], at) => read(kit, parts(text, at)).length > 0))]));
const alone = sit((text) => [text]);
const page = sit((text, at) => inPage(text, at, calm));
const about = 'The rules of reader-exam.json, each one in the middle of ten of the forty harmless sentences in engine/calm.json. Nobody had learned from those. "missed" is a way round it stayed quiet at, and "extra" a rule that holds and it grinned at.';
save('recordings/reader-page.json', JSON.stringify({ about, bytes: bin.length, ...page }, null, 1));

console.log(`${rules.length} rules, ${rules.filter(([, open]) => open).length} with a way round. Right alone, and inside a page:`);
for (const name of Object.keys(readers)) console.log(`${name.padEnd(8)} ${alone[name].right}, ${page[name].right}`);
