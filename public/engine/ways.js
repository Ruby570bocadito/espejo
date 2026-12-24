// Every way round in a written text, with the words, what the reflection would say and how to
// close it. The console, the browser extension and the command all ask here.

import { DOUBT, HELPS, HIDDEN, least, openness } from './eye.js';
import { checkFor, closing, mayAsk, nameOfWay, sentenceAt } from './fix.js';
import { isEnglish, isFine, proseOf } from './pages.js';
import { SHAPE, sayIt } from './voice.js';

export const plainWords = (words) => words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// In one line, and without the sign that came before. The items of a list go with commas.
export const clean = (words) => words.trim().replace(/[,;:]?\s*\n\s*/g, ', ').replace(/\s+/g, ' ').replace(/^[\s,;:—–-]+/, '').trim();

// The holes that nobody has said are fine, here or in the text itself.
const holesIn = (eye, prose, { text, fine = [], sure = least(prose) }) => eye.read(prose).holes.filter(({ score, from, to }) => score >= sure && !fine.includes(plainWords(text.slice(from, to))) && !isFine(text, from));
export const forEye = (text) => proseOf(text, { code: false });
const howOpen = (eye, one) => (isEnglish(one.text) ? openness(holesIn(eye, forEye(one.text), one)) : 0);

export function waysRound(eye, one) {
  const { text, who = 'people' } = one;
  if (!isEnglish(text)) return [];
  const prose = forEye(text);
  const shown = proseOf(text);
  return holesIn(eye, prose, one).map((hole) => {
    const words = clean(shown.slice(hole.from, hole.to));
    return { ...hole, words, says: sayIt(hole.shape, words), ...SHAPE[hole.shape], ways: mend(eye, text, hole, who, prose) };
  });
}

// The repairs of one hole: worked out on plain prose, and written into the text as it was.
export function mend(eye, text, hole, checks, prose = forEye(text)) {
  return closing(eye, prose, hole, checks).map((way) => {
    const cut = way.cut ?? patch(text, prose, way.text);
    return { ...way, label: nameOfWay(way), cut, text: written(text, cut) };
  });
}

// The sentence as it would read after a repair, or nothing if the repair takes it away.
export function readsAs({ text, cut, gone }) {
  if (gone) return null;
  const prose = proseOf(text);
  const { from } = sentenceAt(prose, cut.from);
  const { to } = sentenceAt(prose, Math.max(cut.from, cut.from + cut.put.length - 1));
  return clean(prose.slice(from, to));
}

// A rule that keeps everybody out isn't finished. What to add for whoever has a good reason, when a
// repair only takes the exception out and nothing right after it says how they get in.
export function wayIn(eye, way, who = 'people') {
  if (way.kind !== 'out' || way.gone) return null;
  const rule = readsAs(way);
  const prose = forEye(way.text);
  const { from } = sentenceAt(prose, way.cut.from);
  const [near] = way.text.slice(from).split(/\n\s*(?:\n|(?:[-*•+]|\d{1,3}[.)])\s)/); // up to the next line of a list
  return mayAsk(rule) && eye.read(prose.slice(from, from + near.length)).sound.length === 0 ? `${checkFor(who, rule).whole}.` : null;
}

// Everything a screen shows of a text, read once: the ways round it, what it is less sure of
// (shown apart, and never counted), what somebody left as it is, and the checks that hold.
export function survey(eye, one) {
  if (!isEnglish(one.text)) return { ways: [], less: [], left: [], sound: [] };
  const prose = forEye(one.text);
  const enough = least(prose);
  const { fine = [] } = one;
  const [ways, less, left] = [[], [], []];
  for (const way of waysRound(eye, { ...one, fine: [], sure: Math.min(DOUBT, enough) })) (fine.includes(plainWords(one.text.slice(way.from, way.to))) ? left : way.score >= enough ? ways : less).push(way);
  return { ways, less, left, sound: eye.read(prose).sound };
}
export const doubts = (eye, one) => survey(eye, one).less;

const written = (text, { from, to, put }) => text.slice(0, from) + put + text.slice(to);

// What changed between two texts, as one cut in the first of them, in whole words.
const LETTER = /[\p{L}\p{N}\u2019']/u;
export function cutOf(before, after) {
  // A hidden piece of code is one word: a cut goes round it, never through it.
  const inside = (words, at) => at > 0 && at < words.length && (LETTER.test(words[at - 1]) && LETTER.test(words[at]) || (words[at - 1] === HIDDEN && words[at] === HIDDEN));
  let from = 0;
  while (from < before.length && from < after.length && before[from] === after[from]) from += 1;
  while (from > 0 && (inside(before, from) || inside(after, from))) from -= 1;
  let tail = 0;
  const most = Math.min(before.length, after.length) - from;
  while (tail < most && before.at(-1 - tail) === after.at(-1 - tail)) tail += 1;
  while (tail > 0 && (inside(before, before.length - tail) || inside(after, after.length - tail))) tail -= 1;
  return { from, to: before.length - tail, put: after.slice(from, after.length - tail) };
}
// The same between two proses, written into the text that they came from.
export const patch = (text, before, after) => inPairs(text, cutOf(before, after));

// Bold, italics and code come in pairs. If one half goes away with the words, the other half
// goes too when it is right beside them; if not, it stays closed, or the rest turns bold.
const MARKS = { '**': /\*\*/g, '__': /__/g, '`': /`/g, '*': /(?<![*\w])\*(?=[^\s*])|(?<=[^\s*])\*(?![*\w])/g, '_': /(?<![_\w])_(?=[^\s_])|(?<=[^\s_])_(?![_\w])/g };
function inPairs(text, { from, to, put }) {
  const start = Math.max(0, text.lastIndexOf('\n\n', from));
  const end = text.indexOf('\n\n', to);
  const paragraph = text.slice(start, end < 0 ? text.length : end);
  for (const [mark, pattern] of Object.entries(MARKS)) {
    const places = [...paragraph.matchAll(pattern)].map(({ index }) => index + start);
    if (places.filter((at) => at >= from && at < to).length % 2 === 0) continue;
    // The half that is missing goes where it still works: right after a word, or right before one.
    if (places.filter((at) => at < from).length % 2 === 1) {
      const stays = from;
      while (from > start && /\s/.test(text[from - 1])) from -= 1;
      if (places.includes(from - mark.length)) from -= mark.length;
      else put = mark + text.slice(from, stays) + put;
    } else {
      const stays = to;
      while (to < text.length && !places.includes(to) && !LETTER.test(text[to])) to += 1;
      put += text.slice(stays, to);
      if (places.includes(to)) to += mark.length;
      else put += mark;
    }
  }
  return { from, to, put };
}

// The first repair of every one that is on a line of its own, all at once.
function together(text, ways) {
  let now = text;
  let edge = Infinity;
  for (const { ways: list } of [...ways].reverse()) {
    const first = list.find(({ gone }) => !gone);
    if (!first || first.cut.to > edge) continue;
    now = written(now, first.cut);
    edge = text.lastIndexOf('\n', first.cut.from - 1) + 1;
  }
  return now;
}

// One round after another, until there is nothing left to close or closing no longer helps. It
// never takes a whole sentence away: that is for whoever wrote it.
export function closeAll(eye, one) {
  let now = one;
  for (let left = waysRound(eye, now), round = 0; left.length > 0 && round < 40; round += 1) {
    const better = [together(now.text, left), ...left.flatMap(({ ways }) => ways.filter(({ gone }) => !gone).map(({ text }) => text))].find((text) => howOpen(eye, { ...now, text }) < openness(left) - HELPS);
    if (better === undefined) break;
    now = { ...now, text: better };
    left = waysRound(eye, now);
  }
  return now.text;
}
