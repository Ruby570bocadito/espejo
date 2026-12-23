// How does it end? A company's own rules, turned into questions for the people who follow
// them.
//
// The reader makes the questions and sits the exam before anybody else: it has to find a way
// round in the rule with every wrong ending, and none with the right one. What it is not sure
// about is not asked. This runs in the console; a phone gets the questions ready made.

import { ENDINGS, wrongly } from '../learn/own.js';
import { DOUBT } from './eye.js';
import { cutPage } from './page.js';
import { isEnglish, isFine, proseOf } from './pages.js';
import { plainWords } from './ways.js';

const EACH = 6; // questions that one text can give
const FLAT = 3; // and how many of them can end right there: with more, "no exceptions" is always right
const [SHORT, LONG] = [5, 40]; // words of a sentence that somebody can be asked about on a phone

const OPENS = '(?:unless|except(?: when| if| for)?|if|when|once|after|until|provided(?: that)?|as long as)';
const OPENER = new RegExp(`^(?:(?:but )?only )?${OPENS}\\b`, 'i');
const FIRST = new RegExp(`^(${OPENS}\\b[^,;:]{4,}), (?=\\S)`, 'i');
const LAST = new RegExp(`^(.{8,}?),? ((?:(?:but )?only )?${OPENS}\\b(?!.*\\b${OPENS}\\b)[^,;:]{4,})$`, 'i');
const NEVER = /^(?:(?!if|when|once|unless|where|in case)[\p{L}\u2019'-]+ ){0,5}?(?:never|nobody|no one|do not|don[\u2019']t|must not|may not|cannot|(?:is|are) (?:not|never))\b/iu;
// What an order sounds like. A sentence that only tells how things are can have a check in it
// too, and nobody has to know how that one ends.
const ORDER = /^(?:always|approve|ask|call|cancel|check|collect|confirm|get|give|go|hang|keep|leave|let|lock|look|make|pass|pay|post|put|refund|refuse|release|report|return|ring|send|show|sign|stop|take|tell|treat|use|verify|wait|write)\b|\b(?:only|must|needs?|requires?|required|never|not|nobody|nothing|until|unless|before|without|ha(?:ve|s) to|every|each|both|two|a second)\b|\b(?:is|are|gets?) (?:approved|checked|escorted|handed|kept|lent|locked|opened|paid|refused|released|returned|shown|signed)\b/i;
const TELLS = /\b(?:(?:you|we|they) (?:can|may|will)|can be|will be|automatically|responsible)\b/i;
// "It has to be in the system" says nothing on its own.
const HANGING = /^(?:it|its|they|their|them|he|she|his|her|this|that|these|those|then|also|otherwise|such|both|here|there|instead)\b/i;
// What undoes or completes the sentence before it: "Never send money. Once you have rung them, it is fine."
const GOES_ON = /^(?:if|once|when|unless|except|but|only|otherwise)\b/i;

const count = (words) => (words ? words.split(' ').length : 0);
// In one line, and without the number that it has in its list.
const tidy = (words) => words.replace(/\s+/g, ' ').trim().replace(/^\d{1,2}(?:\.\d{1,2})*[.)]? (?=\p{Lu})/u, '');
const bare = (words) => words.replace(/^[\s,;:(\u2014\u2013-]+|[\s,;:.!)]+$/g, '');
// What the console would show of a rule, sure or less sure: the same bar for both.
const shownOf = (holes) => holes.filter(({ score }) => score >= DOUBT);
const idOf = (rule) => [...plainWords(rule)].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 7).toString(36);

// The sentences that keep somebody out, each with where it could be cut: { whole, stem, end,
// rest, first, was }. With no `end`, the rule has no exception. `first`: the condition opens a
// sentence of its own, after the rule it completes. `was`: how it ended until it was closed.
function rulesIn(eye, { text, changes = [] }) {
  const { holes, sound } = eye.read(proseOf(text, { code: false }));
  const open = shownOf(holes);
  const prose = proseOf(text);
  const lines = cutPage(prose).map((line) => ({ ...line, text: tidy(line.text) }));
  return lines.flatMap((line, at) => {
    const on = ({ from, to }) => from < line.end && line.start < to;
    const words = line.text.replace(/[.!]+$/, '');
    if (count(words) < SHORT || count(words) > LONG || !/^[\p{Lu}\d"\u201c]/u.test(words) || /[?:]$/.test(words) || HANGING.test(words) || open.some(on) || isFine(text, line.start)) return [];
    const checks = sound.filter(on).map(({ from, to }) => tidy(prose.slice(Math.max(from, line.start), Math.min(to, line.end))).replace(/[.!]+$/, ''));
    const checked = (part) => checks.some((check) => part.includes(check) || check.includes(part));
    const old = changes.find(({ now }) => now && tidy(now) === line.text);
    const was = old ? bare(old.text.slice(old.from, old.to)) : '';
    const past = OPENER.test(was) ? { was } : {};
    const rank = old ? 0 : 1; // what was closed lately is what people have to learn

    const opening = FIRST.exec(words)?.[1];
    if (opening && checked(opening)) {
      const before = lines[at - 1]?.text;
      if (!before || !NEVER.test(before) || count(before) > LONG) return [];
      return [{ rank, whole: `${before} ${line.text}`, stem: before, end: opening, rest: words.slice(opening.length), first: true, ...past }];
    }
    const [, stem, end] = opening ? [] : LAST.exec(words) ?? [];
    if (end && checked(end)) return [{ rank, whole: line.text, stem, end, ...past }];
    const never = !opening && NEVER.test(words);
    if (/\b(?:unless|except)\b/i.test(words) || (checks.length === 0 && !never)) return [];
    if (!old && !never && (!ORDER.test(words) || TELLS.test(words))) return [];
    const next = lines[at + 1];
    if (next && GOES_ON.test(next.text) && !prose.slice(line.end, next.start).includes('\n')) return [];
    return [{ rank: old ? 0 : 2, whole: line.text, stem: words, end: '', ...past }];
  }).sort((one, other) => one.rank - other.rank);
}

// What changed between a rule and the same rule once it was closed, as a gap that opens where
// a phrase starts: "ring them … before you pay", and not "ring them on the number … before".
const SMALL = /^(?:the|an?|your|their|our|number|address|on|to|at|by|with|from|of|in)$/i;
export function gapOf({ text, from, to, now }) {
  const [old, next] = [text, now].map((words) => bare(tidy(words)).split(' '));
  const same = (one, other) => one !== undefined && plainWords(one) === plainWords(other ?? '');
  let head = 0;
  while (head < old.length && same(old[head], next[head])) head += 1;
  let tail = 0;
  while (tail < Math.min(old.length, next.length) - head && same(old.at(-1 - tail), next.at(-1 - tail))) tail += 1;
  while (head > 0 && SMALL.test(old[head - 1])) head -= 1;
  const part = (words) => bare(words.slice(head, words.length - tail).join(' '));
  const [was, end] = [part(old), part(next)];
  if (head < 3 || count(was) < 2 || count(was) > 14 || count(end) > 14 || !plainWords(was).includes(plainWords(text.slice(from, to)))) return null;
  return { whole: tidy(now), stem: bare(next.slice(0, head).join(' ')), end, rest: tail ? ` ${next.slice(next.length - tail).join(' ')}` : '', was };
}

// The rule with other words in the gap, as it would be written.
const JOINS = /^(?:unless|or|and|but)\b/i;
const written = ({ stem, rest = '', first }, words) => (first ? `${bare(stem)}. ${words}${rest}.` : `${bare(stem)}${JOINS.test(words) ? ',' : ''} ${words}${rest}.`);

// Up to six questions: { id, stem, end, rest?, first?, was?, no }. `no` are the wrong endings,
// by their number in ENDINGS.
export function asksOf(eye, one) {
  const { text, who, changes = [] } = one;
  if (who !== 'people' || !isEnglish(text)) return [];
  const holesIn = (words) => shownOf(eye.read(words).holes);
  const falls = (ask, words) => holesIn(written(ask, words)).some(({ to }) => to > bare(ask.stem).length + 1);
  const found = [];
  const add = (ask, shape = null) => {
    const id = idOf(ask.whole);
    if (found.length >= EACH || found.some((other) => other.id === id) || (!ask.end && found.filter(({ end }) => !end).length >= FLAT - (found.some(({ end }) => end) ? 1 : 0)) || holesIn(ask.whole).length > 0) return;
    if (ask.was && !falls(ask, ask.was)) delete ask.was;
    const fits = ENDINGS.map((ending, at) => ({ ...ending, at })).filter((ending) => (ending.shape ? ending.shape === shape && OPENER.test(ending.words) === OPENER.test(ask.was ?? '') : ask.first || !ask.rest)
      && !ending.not?.test(ask.whole) && (ending.only?.test(ask.whole) ?? true) && plainWords(ending.words) !== plainWords(ask.was ?? '') && falls(ask, wrongly(ask, ending.words)));
    // Not the same two every time: each question starts one further on.
    const plain = fits.filter((ending) => !ending.shape);
    const turned = plain.map((_, index) => plain[(index + found.length) % plain.length]);
    const no = [...fits.filter((ending) => ending.shape), ...turned].slice(0, ask.was ? 1 : 2).map(({ at }) => at);
    if (no.length + (ask.was ? 1 : 0) < 2) return;
    found.push({ id, stem: ask.stem, end: ask.end, ...(ask.rest && { rest: ask.rest }), ...(ask.first && { first: true }), ...(ask.was && { was: ask.was }), no });
  };
  // What was closed lately goes first, with the words that it had.
  const squeezed = tidy(text);
  for (const change of [...changes].reverse()) {
    const gap = change.now && squeezed.includes(tidy(change.now)) ? gapOf(change) : null;
    if (gap) add(gap, holesIn(change.text).find(({ to }) => to > change.from)?.shape);
  }
  for (const rule of rulesIn(eye, one)) add(rule);
  return found;
}

// The ones that ring: all of them, but those that somebody said not to ask.
export const ringing = ({ asks = [], quiet = [] }) => asks.filter(({ id }) => !quiet.includes(id));
