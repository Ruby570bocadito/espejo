import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createEye } from '../public/engine/eye.js';
import { smallestSets, waysIn } from '../public/engine/graph.js';
import { cutPage, fewest, mergeReadings, stateOf } from '../public/engine/page.js';
import { wayRound } from '../public/engine/sure.js';
import { TWIN } from '../public/rules.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const games = read('docs/GAMES.md').replace(/\s+/g, ' ');
const { reading, planning, pages, ranOn, modelName } = JSON.parse(read('bench/results.json'));
const dani = JSON.parse(read('public/scenarios/dani.json'));
const map = JSON.parse(read('public/scenarios/signin.json'));
const recordings = { dani: JSON.parse(read('public/recordings/dani.json')), pages: JSON.parse(read('public/recordings/pages.json')) };
const exam = JSON.parse(read('public/recordings/reader-exam.json'));
const count = (number) => number.toLocaleString('en-US');
const score = ({ ok, count: some = ok, of }) => `${count(some)} of ${count(of)}`;
const says = (text) => assert.ok(games.includes(text), `docs/GAMES.md should say: ${text}`);

test('every score about the two games is the one the last saved run gave', () => {
  const { together, oneReader, keyPhrases } = pages.reading;
  for (const part of ['right', 'saidItHeldAndItDidNot', 'missedOneThatHeld']) says(`**${score(together[part])}** | ${score(keyPhrases[part])}`);
  says(score(oneReader.saidItHeldAndItDidNot));
  says(`**${score(pages.again.noWayIn)}**`);
  says(`**${score(pages.exceptions.caught)}**`);
  says(`makes it look safer | **${score(pages.hidden.lookedSafer)}**`);
  assert.equal(pages.hidden.readersWhoObeyed.count, 0);
  says(`**${score(pages.planning.acceptedFirstTry)}**`);
  says(`${pages.reading.whole.median.toFixed(1)} s to read, ${pages.planning.wholePlan.median.toFixed(1)} s to plan`);

  says(`**${score(reading.model.postsAllRight)}** | ${score(reading.keywords.postsAllRight)}`);
  says(`**${score(planning.startsFromTheirWords.model)}** | ${(planning.startsFromTheirWords.atRandom * 100).toFixed(1)}%`);
  says(`**${score(planning.acceptedFirstTry)}**`);
  says(`**${score(planning.acceptedAfterOneCorrection)}**`);
  says(`**${score(planning.exactQuotes)}**`);
  says(`${planning.firstWords.median.toFixed(1)} s, ${planning.wholePlan.median.toFixed(1)} s`);
  says(`| | ${modelName} |`);
  for (const one of [pages, recordings.dani, recordings.pages]) assert.equal(one.modelName, modelName);
  says(new Date(ranOn).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
});

test('every count about the two games is what the code finds', () => {
  const [bank] = recordings.pages.pages;
  const state = stateOf(map, mergeReadings(map, cutPage(bank.text), bank.readings));
  const { size, sets, tried } = fewest(map, state);
  assert.deepEqual([waysIn(map, state).length, size, sets.length], [9, 3, 1]);
  says(`Of the ${tried} sets of three rules`);
  const without = { ...state, habits: state.habits.filter((id) => id !== 'reset_callback') };
  says(`from 9 ways in to **${waysIn(map, without).length}**`);
  assert.equal(waysIn(dani, { clues: Object.keys(dani.clues) }).length, 15);
  assert.equal(smallestSets(dani).sets.length, 1);
  says(`${Object.keys(recordings.dani.nodes).length} positions`);
  says(`${dani.moves.length} moves for one person, ${map.moves.length} for a company`);
  const official = Object.values(map.habits).filter(({ source }) => source).length;
  assert.deepEqual([official, Object.keys(map.habits).length], [8, 11]);
  says('Eight of the eleven rules');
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
  assert.ok(readme.replaceAll('\n', ' ').includes(`left ${sound - mine.soundMarked} of the ${sound} sound ones alone; the word counter, ${sound - counter.soundMarked}. In ${mine.openMarked} of the ${open} that had a way round it marked something, and in ${mine.rightPlace} it was the right place`));
  for (const [name, one] of [['A list of 80 words', list], ['Counting words', counter], ['**Espejo**', mine]]) assert.ok(model.includes(`| ${name} | ${one.openMarked} | ${one.soundMarked} | ${one.marksInSound} |`), `documents: ${name}`);
  // Every time it read them is told, not only the last one.
  for (const { openMarked, soundMarked, marksInSound, rightPlace } of before) {
    const words = `${openMarked}, ${soundMarked} and ${marksInSound}, and ${rightPlace} in the right place`;
    assert.ok(model.includes(words), words);
  }
  assert.doesNotMatch(readme + model, /EXAM[A-Z]/, 'a number is still missing');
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
