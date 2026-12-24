// The exam, for whoever wants to sit it again: the page, its workers, the script that saves the
// totals and the tests. Three readers get the same rules, alone or in the middle of a page.

import { least } from './eye.js';
import { onList, terms } from './list.js';
import { isEnglish } from './pages.js';
import { forEye } from './ways.js';

// What the network points at. These are the steps of model/exam.mjs, and of every screen: only
// English, without its code, and as sure as the length of the text asks for.
export function look(eye, text) {
  if (!isEnglish(text)) return [];
  const prose = forEye(text);
  return eye.read(prose).holes.filter(({ score }) => score >= least(prose));
}

// How sure it is of what it is surest of, or 0 if it stays quiet.
export const sureness = (eye, text) => Math.max(0, ...look(eye, text).map(({ score }) => score));

// Points for every word and pair of words, added up: above zero, it says yes.
export const points = ({ bias, weights }, text) => [...terms(text)].reduce((sum, term) => sum + (Object.hasOwn(weights, term) ? weights[term] : 0), bias);
export const adds = (counter, text) => points(counter, text) > 0;

// A rule in the middle of ten harmless sentences, as a list. Its number decides which ten, so the
// page is always the same one.
export function inPage(text, number, calm) {
  const ten = Array.from({ length: 10 }, (_, at) => calm[(number * 7 + at * 3) % calm.length]);
  return [...ten.slice(0, 5), text, ...ten.slice(5)];
}

// What each reader grins at, in a text that comes in parts; if there is nothing, it stays quiet.
// The counter reads every part on its own, because one long sum would suit it worse.
export const readers = {
  espejo: ({ eye }, parts) => look(eye, parts.join(' ')),
  counter: ({ counter }, parts) => parts.filter((part) => adds(counter, part)),
  list: ({ list }, parts) => onList(list, parts.join(' ')),
};

// The totals of what has been read so far. A rule is [its words, whether it has a way round].
export function tally(rules, said) {
  const count = { read: 0, right: 0, missed: 0, extra: 0 };
  rules.forEach(([, open], at) => {
    if (said[at] === undefined) return;
    count.read += 1;
    count[said[at] === open ? 'right' : open ? 'missed' : 'extra'] += 1;
  });
  return count;
}
