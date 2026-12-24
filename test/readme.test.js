import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createEye } from '../public/engine/eye.js';
import { waysIn } from '../public/engine/graph.js';
import { cutPage, fewest, mergeReadings, stateOf } from '../public/engine/page.js';
import { wayRound } from '../public/engine/sure.js';
import { TWIN } from '../public/rules.js';
import { waysRound } from '../public/engine/ways.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const works = read('docs/ARCHITECTURE.md').replace(/\s+/g, ' ');
const map = JSON.parse(read('public/scenarios/signin.json'));
const recorded = JSON.parse(read('public/recordings/pages.json'));
const exam = JSON.parse(read('public/recordings/reader-exam.json'));
const count = (number) => number.toLocaleString('en-US');
const says = (text) => assert.ok(works.includes(text), `docs/ARCHITECTURE.md should say: ${text}`);

test('every count about the page of a help desk is what the code finds', () => {
  const [bank] = recorded.pages;
  const state = stateOf(map, mergeReadings(map, cutPage(bank.text), bank.readings));
  const { size, sets, tried } = fewest(map, state);
  assert.deepEqual([waysIn(map, state).length, size, sets.length], [9, 3, 1]);
  says(`Of the ${tried} sets of three`);
  says(`${map.moves.length} moves and ${Object.keys(map.habits).length} rules`);
  const official = Object.values(map.habits).filter(({ source }) => source).length;
  assert.equal(official, 8);
  says('Eight of the eleven');
  says(`(${recorded.modelName}, on ${new Date(recorded.recordedOn).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })})`);
});

test('the README and the page about the reader say what the exam wrote down', () => {
  const share = (value) => `${(100 * value).toFixed(1)}%`;
  const [readme, model] = [read('README.md').replace(/\s+/g, ' '), read('docs/MODEL.md').replace(/\s+/g, ' ')];
  for (const [name, start] of [['list', 'A list of 80 words'], ['counter', 'Counting words'], ['espejo', '**Espejo**']]) {
    const { right, range: [low, high], caught, falseSmiles } = exam[name];
    assert.ok(readme.includes(`| ${start} | ${share(right)} | ${share(caught)} | ${share(falseSmiles)} |`), `README: ${name}`);
    assert.ok(model.includes(`| ${start} | ${share(right)} | ${share(low)} to ${share(high)} | ${share(caught)} | ${share(falseSmiles)} |`), `MODEL: ${name}`);
  }
  const head = new Uint8Array(readFileSync(new URL('../public/engine/eye.bin', import.meta.url)));
  const { learned } = JSON.parse(new TextDecoder().decode(head.subarray(4, 4 + new DataView(head.buffer).getUint32(0, true))));
  for (const page of [readme, model]) {
    assert.ok(page.includes(`${count(learned)} rules`), `learned from ${learned}`);
    assert.ok(page.includes(`${(exam.bytes / 1e6).toFixed(1)} MB`), 'size');
    assert.ok(page.includes(`${exam.items} rules`) || page.includes(`${exam.items} new rules`), 'items');
  }
  const { espejo: mine, counter, list, open, sound, bytes, before } = JSON.parse(read('public/recordings/reader-documents.json'));
  assert.equal(bytes, exam.bytes, 'the documents were read by another version of the network');
  assert.ok(readme.replaceAll('\n', ' ').includes(`left ${sound - mine.soundMarked} of the ${sound} sound ones alone; the word counter, ${sound - counter.soundMarked}, or ${sound - counter.asCareful.soundMarked} when we made it as careful as ours. In ${mine.openMarked} of the ${open} that had a way round it marked something, and in ${mine.rightPlace} it was the right place`));
  for (const [name, one] of [['A list of 80 words', list], ['Counting words', counter], ['**Espejo**', mine]]) assert.ok(model.includes(`| ${name} | ${one.openMarked} | ${one.soundMarked} | ${one.marksInSound} |`), `documents: ${name}`);
  const { asCareful, asQuiet } = counter;
  assert.equal(asQuiet.soundMarked, mine.soundMarked);
  assert.ok(model.includes(`in ${asCareful.soundMarked} of the ${sound} sound ones, and in ${asCareful.openMarked} of the ${open}`));
  assert.ok(model.includes(`as few sound ones as Espejo, ${asQuiet.soundMarked}, it marked something in ${asQuiet.openMarked} of the ${open}, and Espejo in ${mine.openMarked}`));
  // Every time it read them is told, not only the last one.
  for (const { openMarked, soundMarked, marksInSound, rightPlace } of before) {
    const words = `${openMarked}, ${soundMarked} and ${marksInSound}, and ${rightPlace} in the right place`;
    assert.ok(model.includes(words), words);
  }
  assert.doesNotMatch(readme + model, /EXAM[A-Z]/, 'a number is still missing');
});

test('what the README says that it offers for the emergency in that law is what it offers first', () => {
  const [, offered] = /the first thing that Espejo offers is to add "([^"]+)"/.exec(read('README.md').replace(/\s+/g, ' '));
  const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
  const eye = createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  const [{ says, ways }] = waysRound(eye, { text: 'We only hand over customer data with a court order, unless it is an emergency.' });
  assert.equal(says, 'Help! It’s an emergency.');
  assert.equal(ways[0].text, `We only hand over customer data with a court order, unless it is an emergency ${offered}.`);
});

test('the picture of one rule with two endings has the numbers of the network', () => {
  const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
  const eye = createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  // The last words, without the full stop, and rounded against us as in the picture.
  const last = (text, words, round) => eye.chances(text).slice(-1 - words, -1).map((labels) => round(100 * wayRound(labels)));
  assert.deepEqual(last(TWIN.replace('even if', 'unless'), 4, Math.floor), [99, 99, 99, 99]);
  assert.deepEqual(last(TWIN, 5, Math.ceil), [2, 2, 2, 2, 2]);
});

const inPage = 'public/recordings/reader-page.json';
test('the README says how they do inside a page, as it was saved', { skip: !existsSync(new URL(`../${inPage}`, import.meta.url)) && 'node scripts/pack-exam.js has not run here' }, () => {
  const { espejo, counter, bytes } = JSON.parse(read(inPage));
  const share = ({ right, read: of }) => `${((100 * right) / of).toFixed(1)}%`;
  assert.equal(bytes, exam.bytes, 'it was another version of the network');
  const readme = read('README.md').replace(/\s+/g, ' ');
  assert.ok(readme.includes(`counting words falls to ${share(counter)}`), share(counter));
  assert.ok(readme.includes(`Espejo gets ${share(espejo)}`), share(espejo));
});
