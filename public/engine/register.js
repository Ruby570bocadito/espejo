// What a company knows about each of its texts, besides what it says: when somebody last looked
// at it, what it said before each change, and which ways round were left as they are, why and
// until when. All of it stays in the company's locked box, and no phone ever gets it.

import { daysBetween } from './practice.js';
import { plainWords } from './ways.js';

export const LOOK = 180; // days until somebody should look at a text again
export const LEAVE = 90; // and at a way round that was left as it is

// Whoever changes a text has looked at it too.
export const lookedAt = ({ day, checked }) => (checked > day ? checked : day);
export const isDue = (one, day) => daysBetween(lookedAt(one), day) > LOOK;

/* ---- left as it is ---- */

// `until` is the last day on which it is fine, or null if it is for good. The texts from before
// there were notes left theirs for good, and nobody was asked why.
export function leave({ fine = [], notes = {} }, words, { why, until }, day) {
  const key = plainWords(words);
  return { fine: [...fine, key], notes: { ...notes, [key]: { why, day, until } } };
}
export function lookBack({ fine = [], notes = {} }, words) {
  const { [plainWords(words)]: _, ...rest } = notes;
  return { fine: fine.filter((one) => one !== plainWords(words)), notes: rest };
}
export const noteOf = ({ notes = {} }, words) => (Object.hasOwn(notes, plainWords(words)) ? notes[plainWords(words)] : null);
export const hasPassed = (note, day) => Boolean(note?.until) && note.until < day;

// The same text, or page, once the day of what was left as it is has passed: it counts again. Its
// note stays, to tell whoever sees it why it was there.
export function asOf(one, day) {
  const fine = (one.fine ?? []).filter((words) => !hasPassed(noteOf(one, words), day));
  return fine.length === (one.fine ?? []).length ? one : { ...one, fine };
}

/* ---- what it said before ---- */

// A text before each of its changes, the last one first: { day, ways, text, from, went, came }.
// Each change is kept as the cut that goes back, so they are undone one after another.
export function versions({ text, past = [] }) {
  let now = text;
  return [...past].reverse().map(({ day, from, to, put, ways }) => {
    const came = now.slice(from, to);
    now = now.slice(0, from) + put + now.slice(to);
    return { day, ways, text: now, from, went: put, came };
  });
}
