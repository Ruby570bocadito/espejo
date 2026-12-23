// A company's own texts, ringing: which ones can and why the others cannot, and which have
// changed since people were asked.

import { ownId } from '../learn/own.js';
import { asksOf, newText, noted, ringing } from './book.js';
import { isEnglish } from './pages.js';
import { MINE } from './sample.js';

// A rule that somebody was writing on the front page. If it comes with how it was while it had
// a way round, that is closed here, so that the question can quote their own exception.
export function bringIn(eye, { text, was = '' }, day) {
  const first = noted(eye, null, newText({ name: MINE, text: was || text, phones: true, day }), day);
  return was ? noted(eye, first, { ...first, text }, day) : first;
}

// Texts that were saved before there were questions get theirs the first time somebody asks.
export const withAsks = (eye, text) => (text.asks ? text : { ...text, asks: asksOf(eye, text) });

// Why nobody can be asked about a text that has `ways` round it, or nothing if they can. A campaign
// puts the texts that it asks about on the phones.
export function whyNot(text, ways = 0) {
  if (text.who !== 'people') return 'An AI agent follows it';
  if (!isEnglish(text.text)) return 'It only reads English';
  if (ringing(text).length > 0) return '';
  if (text.asks?.length > 0) return 'You said not to ask any of it';
  return ways > 0 ? 'Close its ways round first' : 'No firm rule in it';
}

// Whether its words are others now than the last time that people answered about it.
export function changedSince(text, results) {
  const asked = results.flatMap(({ rounds }) => rounds).filter(({ rules }) => rules[ownId(text.id)]?.tried > 0).map(({ from }) => from).sort().at(-1);
  return Boolean(asked) && (text.before?.day ?? '') > asked;
}

// What an answer puts in the gap of its rule: { before, words, after }. When the rule ends
// right there, the gap closes and nothing is left of it.
const JOINS = /^(?:unless|or|and|but)\b/i;
export const inGap = ({ stem, rest, first }, words) => ({ before: `${stem}${!first && JOINS.test(words) ? ',' : ''}${words ? ' ' : ''}`, words, after: `${rest}.` });

// The endings to choose from, not always in the same order, but in the same one every time that
// a question is drawn.
export function turned(scene) {
  const { answers, id } = scene;
  const from = [...id].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % answers.length;
  return [...answers.slice(from), ...answers.slice(0, from)];
}
