// Reads the two sample pages and saves what the readers said, so that those pages open
// at once and need no key. Each page is read five times over, and the reading that came
// out most often is the one kept. Nobody edits it.
//
//   npm run record:pages

import { readFileSync, writeFileSync } from 'node:fs';
import { cutPage, mergeReadings, stateOf } from '../public/engine/page.js';
import { readPage } from '../server/desk.js';
import { MODEL } from '../server/model.js';

const TAKES = 5;
const at = (path) => new URL(`../public/${path}`, import.meta.url);
const map = JSON.parse(readFileSync(at('scenarios/signin.json')));

const pages = await Promise.all(['ostrel', 'quillmere'].map(async (id) => {
  const page = JSON.parse(readFileSync(at(`scenarios/pages/${id}.json`)));
  const cut = cutPage(page.text);
  const takes = await Promise.all(Array.from({ length: TAKES }, () => readPage(map, cut.map(({ text }) => text))));
  const answers = takes.map(({ readings }) => {
    const merged = mergeReadings(map, cut, readings);
    return JSON.stringify([stateOf(map, merged), Object.values(merged.rules).map(({ state }) => state)]);
  });
  const times = answers.map((answer) => answers.filter((other) => other === answer).length);
  const kept = times.indexOf(Math.max(...times));
  console.log(id, `kept the answer ${times[kept]} of ${TAKES} takes agreed on:`, answers[kept]);
  return { ...page, sameAnswer: times[kept], readings: takes[kept].readings };
}));

writeFileSync(at('recordings/pages.json'), `${JSON.stringify({ map: map.id, model: MODEL.id, modelName: MODEL.name, recordedOn: new Date().toISOString().slice(0, 10), takes: TAKES, pages })}\n`);
