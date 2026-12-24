import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { adds, inPage, look, readers, sureness, tally } from '../public/engine/exam.js';
import { createEye, WIDE } from '../public/engine/eye.js';
import { smiles, trial } from '../model/fresh.mjs';

const place = (path) => new URL(`../${path}`, import.meta.url);
const json = (path) => JSON.parse(readFileSync(place(path), 'utf8'));
const bin = readFileSync(place('public/engine/eye.bin'));
const eye = createEye(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
const [calm, list, counter] = ['calm', 'list', 'counter'].map((name) => json(`public/engine/${name}.json`));
const kit = { eye, list, counter };
const exam = json('public/recordings/reader-exam.json');

test('inside a page a rule is in the middle of ten harmless sentences, all different, and always the same ten', () => {
  for (let number = 0; number < 490; number += 1) {
    const parts = inPage('Ask for a badge.', number, calm);
    assert.equal(parts.length, 11);
    assert.equal(parts[5], 'Ask for a badge.');
    assert.equal(new Set(parts).size, 11, `rule ${number} has a sentence twice`);
    assert.deepEqual(parts, inPage('Ask for a badge.', number, calm));
  }
});

test('the forty sentences are harmless for the network, and it never learned from them', () => {
  assert.equal(new Set(calm).size, 40);
  const folder = place('model/data/');
  const learned = readdirSync(folder).filter((name) => name.endsWith('.txt')).map((name) => readFileSync(new URL(name, folder), 'utf8').replace(/\{\w+:([^{}]*)\}/g, '$1').toLowerCase()).join('\n');
  for (const words of calm) {
    assert.deepEqual(look(eye, words), [], words);
    assert.ok(!learned.includes(words.toLowerCase()), `it learned from: ${words}`);
  }
});

test('docs/MODEL.md says how many of the forty set off the other two on their own', () => {
  const [byCounter, byList] = ['counter', 'list'].map((name) => calm.filter((words) => readers[name](kit, [words]).length > 0).length);
  assert.deepEqual([byCounter, byList], [4, 0]);
  assert.match(readFileSync(place('docs/MODEL.md'), 'utf8').replace(/\s+/g, ' '), /Four of the forty set the counter off on their own/);
});

test('in a longer text the network has to be surer, and the counter still reads one sentence at a time', () => {
  const rule = 'Never reset a password over the phone, unless it is urgent.';
  const parts = inPage(rule, 1, calm);
  assert.ok(readers.espejo(kit, parts).every(({ score }) => score >= 0.5));
  assert.deepEqual(readers.counter(kit, parts), parts.filter((part) => adds(counter, part)));
  assert.ok(readers.counter(kit, parts).includes(rule));
  assert.deepEqual(look(eye, 'Nunca cambies una contraseña por teléfono, salvo que sea urgente.'), [], 'it only reads English');
});

test('the totals tell a way round that was missed from a rule that holds and set it off', () => {
  const rules = [['a', true], ['b', true], ['c', false], ['d', false], ['e', true]];
  assert.deepEqual(tally(rules, [true, false, false, true]), { read: 4, right: 2, missed: 1, extra: 1 });
  assert.deepEqual(tally(rules, []), { read: 0, right: 0, missed: 0, extra: 0 });
});

test('the word counter of the page is the very one that sat the exam', () => {
  assert.deepEqual(counter, json('model/runs/counter.json'));
});

test('the script that packs the rules says how many there are, and not a word of any', () => {
  const folder = mkdtempSync(join(tmpdir(), 'espejo-exam-'));
  try {
    mkdirSync(join(folder, 'in'));
    writeFileSync(join(folder, 'in', 'zoo.txt'), '# invented for this test\nPenguins need a ticket{excuse:, unless they waddle fast}.\r\nZebras queue {ok:like everybody else}.\n\n');
    writeFileSync(join(folder, 'in', 'farm.txt'), 'Goats show their badge.\n{sayso:Whoever says they are the farmer} gets the {known:tractor}.\n');
    const said = execFileSync(process.execPath, [fileURLToPath(place('scripts/pack-exam.js')), join(folder, 'in'), join(folder, 'out')], { encoding: 'utf8' });
    assert.match(said, /^4 rules, 2 with a way round\./);
    assert.doesNotMatch(said, /penguin|zebra|goat|farmer|tractor|waddle/i);
    assert.deepEqual(JSON.parse(readFileSync(join(folder, 'out/recordings/exam-rules.json'), 'utf8')), [
      ['Whoever says they are the farmer gets the tractor.', true, [[0, 32], [42, 49]]],
      ['Penguins need a ticket, unless they waddle fast.', true, [[22, 47]]],
      ['Goats show their badge.', false],
      ['Zebras queue like everybody else.', false],
    ]);
    assert.equal(JSON.parse(readFileSync(join(folder, 'out/recordings/reader-page.json'), 'utf8')).espejo.read, 4);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('what the front page says about the exam is what the exam wrote down', () => {
  const page = readFileSync(place('public/index.html'), 'utf8').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  const wrong = (share) => Math.round(exam.items * (1 - share));
  const mistakes = [...exam.before, { espejo: exam.espejo.right }].map((time) => wrong(time.espejo));
  const [low, high] = exam.espejo.range;
  assert.equal(mistakes.length, 3);
  for (const words of [`This is its exam: ${exam.items} rules`, `Three, each time after learning from more rules: ${mistakes[0]} mistakes, then ${mistakes[1]}, then ${mistakes[2]}.`, `another ${exam.items} rules like these, expect between ${wrong(high)} and ${wrong(low)} mistakes`, `${exam.learned.toLocaleString('en-US')} other rules`, `${(exam.bytes / 1e6).toFixed(1)} MB`]) assert.ok(page.includes(words), words);
});

const packed = 'public/recordings/exam-rules.json';
test('the page adds up to what the exam wrote down', { skip: !existsSync(place(packed)) && `${packed} is not here yet: run node scripts/pack-exam.js` }, () => {
  const rules = json(packed);
  const open = rules.filter(([, way]) => way).length;
  assert.deepEqual([rules.length, open], [exam.items, exam.open]);
  const saved = json('public/recordings/reader-page.json');
  assert.equal(saved.bytes, exam.bytes, 'the pages were read by another version of the network: run node scripts/pack-exam.js');
  const alone = {};
  for (const [name, read] of Object.entries(readers)) {
    const sit = (parts) => tally(rules, rules.map(([text], at) => read(kit, parts(text, at)).length > 0));
    alone[name] = sit((text) => [text]);
    const { right, caught, falseSmiles } = exam[name];
    assert.deepEqual(alone[name], { read: exam.items, right: Math.round(right * exam.items), missed: Math.round((1 - caught) * open), extra: Math.round(falseSmiles * (exam.items - open)) }, name);
    assert.deepEqual(sit((text, at) => inPage(text, at, calm)), saved[name], `${name}, inside a page`);
  }
  // What docs/MODEL.md says of a page, in words.
  assert.ok(saved.counter.extra > (exam.items - open) / 2, 'the counter finds something in most pages');
  assert.ok(saved.espejo.missed > alone.espejo.missed, 'the network misses more inside a page');
  assert.ok(saved.espejo.right > saved.counter.right, 'and it is still the one that is right more often');
});

test('the rules written afterwards give what was saved, and the documents and the page say it', () => {
  const saved = json('public/recordings/reader-fresh.json');
  // The exam itself is not in every copy of this folder: then only the rules written afterwards are compared.
  const split = ({ smiles: grins, surest: top, calm: { without, ...rest }, ...more }) => [{ ...more, calm: rest }, { grins, top, without }];
  const [[now, said], [rest, { grins: kept, top, without }]] = [trial(), saved].map(split);
  assert.deepEqual(now, rest);
  for (const [name, one] of Object.entries(said)) for (const set of Object.keys(one)) assert.deepEqual(one[set], { grins: kept, top, without }[name][set], `${name}, ${set}`);
  const plain = (path) => readFileSync(place(path), 'utf8').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  const [model, readme, page] = ['docs/MODEL.md', 'README.md', 'public/index.html'].map(plain);
  const share = ({ right }) => `${((100 * right) / rest.rules).toFixed(1)}%`;
  for (const [name, start] of [['list', 'A list of 80 words'], ['counter', 'Counting words'], ['espejo', '**Espejo**']]) assert.ok(model.includes(`| ${start} | ${share(rest[name].alone)} | ${share(rest[name].page)} |`), name);
  const { exam: once, fresh } = kept;
  assert.ok(model.includes(`| The exam | ${once.whole.right} of ${once.whole.all} times | ${once.half.right} of ${once.half.all} |`));
  assert.ok(model.includes(`| New rules, below | ${fresh.whole.right} of ${fresh.whole.all} | ${fresh.half.right} of ${fresh.half.all} |`));
  const [mine, counter] = ['espejo', 'counter'].map((name) => rest[name].alone.missed + rest[name].alone.extra);
  assert.ok(model.includes(`it made ${mine} mistakes and the counter ${counter}`));
  // What sets it apart, and what doesn't.
  assert.ok(model.includes(`${top.exam.right} of ${top.exam.all} were right in the exam, and ${top.fresh.right} of ${top.fresh.all} with the new rules`));
  const part = (right, of) => `${((100 * right) / of).toFixed(1)}%`;
  assert.equal(rest.calm.loud, 4);
  assert.ok(model.includes(`what it does alone, ${part(without.exam.counter, exam.items)}, and Espejo gets ${part(without.exam.espejo, exam.items)}; with the harder rules, ${part(without.fresh.counter, rest.rules)} and ${part(without.fresh.espejo, rest.rules)}`));
  assert.ok(page.includes(`${mine} mistakes in ${rest.rules}, and counting words made ${counter}`));
  assert.ok(readme.includes(`the whole smile came out ${once.whole.all} times and was right every time. The other ${once.half.all} were halves`));
  assert.ok(readme.includes(`On ${rest.rules} of them, each one alone, Espejo got ${share(rest.espejo.alone)} and counting words ${share(rest.counter.alone)}`));
  assert.equal(once.whole.right, once.whole.all);
  assert.equal(once.half.all - once.half.right, Math.round(exam.espejo.falseSmiles * (exam.items - exam.open)));
});

test('the whole smile is for what it is sure of', () => {
  assert.ok(sureness(eye, 'Never reset a password over the phone, unless it is urgent.') >= WIDE);
  const half = sureness(eye, 'The assistant may suggest a refund, but only a person in finance can send it.');
  assert.ok(half > 0 && half < WIDE);
  assert.equal(sureness(eye, 'The kitchen closes at ten.'), 0);
  assert.deepEqual(smiles([['Never reset a password over the phone, unless it is urgent.', true], ['The kitchen closes at ten.', false]]), { whole: { all: 1, right: 1 }, half: { all: 0, right: 0 } });
});
