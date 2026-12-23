// How well it reads rules it has never seen, next to a list of words and a word counter.
//
//   node exam.mjs tune          the rules used to choose between versions
//   node exam.mjs exam --keep   the rules nobody looked at: once, at the end
//
// It measures what people really use: the engine in public/engine, with its own file.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createEye, least, SHAPES } from '../public/engine/eye.js';
import { onList, terms } from '../public/engine/list.js';
import { isEnglish } from '../public/engine/pages.js';
import { forEye } from '../public/engine/ways.js';

const here = (path) => new URL(path, import.meta.url);
const [folder = 'tune', ...flags] = process.argv.slice(2);
const bin = readFileSync(here('../public/engine/eye.bin'));
const eye = createEye(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const list = JSON.parse(readFileSync(here('../public/engine/list.json')));
const counter = JSON.parse(readFileSync(here('runs/counter.json')));

function parse(line) {
  const marks = [];
  let text = '';
  let at = 0;
  for (const found of line.matchAll(/\{(\w+):([^{}]*)\}/g)) {
    text += line.slice(at, found.index);
    marks.push({ from: text.length, to: text.length + found[2].length, shape: found[1] });
    text += found[2];
    at = found.index + found[0].length;
  }
  return { text: text + line.slice(at), holes: marks.filter(({ shape }) => shape !== 'ok') };
}

const words = (text, { from, to }) => new Set([...text.matchAll(/[\p{L}\p{N}]+/gu)].filter(({ index }) => index >= from && index < to).map(({ index }) => index));
const shared = (a, b) => { const both = [...a].filter((one) => b.has(one)).length; return both / (a.size + b.size - both || 1); };
const round = (value) => Math.round(value * 1000) / 1000;
// What the share would be if the same people wrote another set like this one, 95 times in 100.
function range(right, all) {
  const [p, z] = [right / all, 1.96];
  const middle = p + (z * z) / (2 * all);
  const spread = z * Math.sqrt((p * (1 - p)) / all + (z * z) / (4 * all * all));
  return [middle - spread, middle + spread].map((value) => round(value / (1 + (z * z) / all)));
}

function mark(items, smiles) {
  const count = { caught: 0, missed: 0, falseAlarm: 0, quiet: 0 };
  const said = items.map((item) => smiles(item.text));
  items.forEach(({ holes }, index) => { count[holes.length ? (said[index] ? 'caught' : 'missed') : said[index] ? 'falseAlarm' : 'quiet'] += 1; });
  const right = count.caught + count.quiet;
  return { right: round(right / items.length), range: range(right, items.length), caught: round(count.caught / (count.caught + count.missed || 1)), falseSmiles: round(count.falseAlarm / (count.falseAlarm + count.quiet || 1)) };
}

const files = readdirSync(here(`${folder}/`)).filter((name) => name.endsWith('.txt')).sort();
const items = files.flatMap((name) => readFileSync(here(`${folder}/${name}`), 'utf8').split(/\r?\n/).filter((line) => line.trim() && !line.startsWith('#')).map((line) => ({ file: name, ...parse(line) })));
const started = performance.now();
// The same steps as on the page: if it is English, without its code, and as sure as its length asks for.
function look(text) {
  const prose = forEye(text);
  return isEnglish(text) ? eye.read(prose).holes.filter(({ score }) => score >= least(prose)) : [];
}
const reads = new Map(items.map(({ text }) => [text, look(text)]));
const seconds = (performance.now() - started) / 1000;

const counts = (text) => counter.bias + [...terms(text)].reduce((sum, term) => sum + (counter.weights[term] ?? 0), 0) > 0;
const result = {
  items: items.length,
  open: items.filter(({ holes }) => holes.length > 0).length,
  list: mark(items, (text) => onList(list, text).length > 0),
  counter: mark(items, counts),
  espejo: mark(items, (text) => reads.get(text).length > 0),
};
// The rules where only one of the two was right, and how often a coin would be as lopsided.
const only = [0, 0];
for (const { text, holes } of items) {
  const [one, other] = [reads.get(text).length > 0 === holes.length > 0, counts(text) === holes.length > 0];
  if (one !== other) only[one ? 0 : 1] += 1;
}
const all = only[0] + only[1];
let ways = 1; let tail = 0;
for (let k = 0; k <= Math.min(...only); k += 1) { tail += ways; ways = (ways * (all - k)) / (k + 1); }
result.only = { espejo: only[0], counter: only[1], chance: Number(Math.min(1, (2 * tail) / 2 ** all).toPrecision(2)) };
// Of the holes it should point at: how many it touches, how well, and with the right name.
let marks = 0; let touched = 0; let close = 0; let named = 0;
const shapes = Object.fromEntries(SHAPES.map((shape) => [shape, [0, 0]]));
for (const { text, holes } of items) {
  for (const hole of holes) {
    marks += 1;
    const near = reads.get(text).map((one) => ({ ...one, near: shared(words(text, hole), words(text, one)) })).sort((a, b) => b.near - a.near)[0];
    if (shapes[hole.shape]) shapes[hole.shape][1] += 1;
    if (!(near?.near > 0)) continue;
    touched += 1;
    if (shapes[hole.shape]) shapes[hole.shape][0] += 1;
    if (near.near >= 0.5) close += 1;
    if (near.shape === hole.shape) named += 1;
  }
}
Object.assign(result, { marks: { all: marks, touched: round(touched / marks), close: round(close / marks), named: round(named / Math.max(1, touched)) }, shapes: Object.fromEntries(Object.entries(shapes).map(([shape, [found, all]]) => [shape, all ? round(found / all) : null])), bytes: statSync(here('../public/engine/eye.bin')).size, words: items.reduce((sum, { text }) => sum + text.split(/\s+/).length, 0) });

const line = (name, { right, range: [low, high], caught, falseSmiles }) => `${name.padEnd(8)} right ${(100 * right).toFixed(1)} % (${(100 * low).toFixed(1)} to ${(100 * high).toFixed(1)}) · caught ${(100 * caught).toFixed(1)} · false smiles ${(100 * falseSmiles).toFixed(1)}`;
console.log(`${folder}: ${result.items} rules, ${result.open} with a way round, read in ${seconds.toFixed(1)} s`);
for (const name of ['list', 'counter', 'espejo']) console.log(line(name, result[name]));
console.log('only one of them right', JSON.stringify(result.only));
console.log('marks', JSON.stringify(result.marks), '\nfound by shape', JSON.stringify(result.shapes));
if (flags.includes('--wrong')) for (const { text, holes } of items) if ((holes.length > 0) !== (reads.get(text).length > 0)) console.log(`${holes.length ? 'MISSED ' : 'FALSE  '} ${text}${holes.length ? '' : `   [${reads.get(text).map(({ from, to, shape, score }) => `${shape} ${score.toFixed(2)}: ${text.slice(from, to)}`).join(' | ')}]`}`);
// The page and the two documents take their numbers from here, so nobody copies one by hand.
if (flags.includes('--keep')) {
  // An exam that is sat again says so: what came out the times before stays in the file.
  const path = here(`../public/recordings/reader-${folder}.json`);
  const old = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
  const short = ({ learned, list: a, counter: b, espejo: c }) => ({ learned, list: a.right, counter: b.right, espejo: c.right });
  const before = old && old.bytes !== result.bytes ? [...(old.before ?? []), short(old)] : old?.before ?? [];
  writeFileSync(path, `${JSON.stringify({ ...result, learned: eye.about.learned, before }, null, 1)}\n`);
  const share = (value) => `${(100 * value).toFixed(1)}%`;
  if (folder === 'exam') for (const path of ['../README.md', '../docs/MODEL.md']) {
    let page = readFileSync(here(path), 'utf8');
    for (const [name, start] of [['list', '| A list of 80 words |'], ['counter', '| Counting words |'], ['espejo', '| **Espejo** |']]) {
      const { right, range: [low, high], caught, falseSmiles } = result[name];
      const cells = path.endsWith('MODEL.md') ? [share(right), `${share(low)} to ${share(high)}`, share(caught), share(falseSmiles)] : [share(right), share(caught), share(falseSmiles)];
      page = page.replace(new RegExp(`^${start.replace(/[|*]/g, '\\$&')}.*$`, 'm'), () => `${start} ${cells.join(' | ')} |`);
    }
    writeFileSync(here(path), page);
  }
}
