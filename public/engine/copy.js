// A saved copy of a company's space, to put it back. The file can come from anybody, so nothing
// in it is believed: each value is of the kind and the size that this app writes, in the place
// where it writes it, or the whole file is refused.

import { RULES } from '../learn/more.js';
import { ENDINGS } from '../learn/own.js';
import { BOOK, plainWords, size } from './book.js';
import { newCompany } from './company.js';
import { cutPage, PAGE } from './page.js';
import { KINDS, toDay } from './practice.js';
import { newSecret } from './vault.js';

export const COPY = { file: 20_000_000, company: 1_640_000 }; // in bytes: with its totals, and what fits in a locked box

/* ---- what a value can be ---- */

const string = (most, pattern = /^/) => (value) => typeof value === 'string' && value.length <= most && pattern.test(value);
const number = (most, least = 0) => (value) => Number.isInteger(value) && value >= least && value <= most;
const flag = (value) => typeof value === 'boolean';
const none = (value) => value === null;
const one = (...values) => (value) => values.includes(value);
const either = (...kinds) => (value) => kinds.some((is) => is(value));
const list = (most, is) => (value) => Array.isArray(value) && value.length <= most && value.every(is);
const object = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const table = (name, is) => (value) => object(value) && Object.entries(value).every(([key, what]) => name(key) && is(what));
// Everything that is needed, perhaps what is not, and not one thing more.
function thing(needed, more = {}) {
  const kinds = new Map(Object.entries({ ...needed, ...more }));
  return (value) => object(value) && Object.keys(needed).every((key) => Object.hasOwn(value, key)) && Object.entries(value).every(([key, what]) => kinds.get(key)?.(what));
}
const among = (all) => (key) => Object.hasOwn(all, key);
const day = (value) => string(10, /^20\d\d-\d\d-\d\d$/)(value) && !Number.isNaN(Date.parse(value)) && toDay(new Date(value)) === value;
const apart = (all) => new Set(all.map(({ id }) => id)).size === all.length;

/* ---- what a company is made of ---- */

const id = (length) => string(length, new RegExp(`^[\\w-]{${length}}$`));
const name = string(255, /\S/);
const words = string(2 * BOOK.each); // a text that was full, and then mended
const past = list(40, thing({ day, ways: number(10_000) }));
const place = number(2 * BOOK.each);
const notes = table((key) => words(key) && plainWords(key) === key, thing({ why: string(140), day, until: either(none, day) }));

// The oldest texts have no questions, or no past: the console does without them. But nobody can
// have said not to ask what is not there, and what a text said before has to fit in it.
const book = thing({ id: id(8), name, text: words, who: one('people', 'agent'), fine: list(1000, words), phones: flag, day }, {
  history: past, before: either(none, thing({ day, text: words })),
  changes: list(BOOK.changes, thing({ text: words, from: place, to: place, says: words, now: words, day })),
  asks: list(20, thing({ id: string(8, /^\w+$/), stem: words, end: words, no: list(ENDINGS.length, number(ENDINGS.length - 1)) }, { rest: words, first: flag, was: words })),
  quiet: list(1000, string(8, /^\w+$/)),
  owner: string(60), checked: day, notes, past: list(BOOK.past, thing({ day, from: place, to: place, put: words, ways: list(1000, words) })),
});
function goesBack({ text, past: cuts = [] }) {
  let long = text.length;
  return [...cuts].reverse().every(({ from, to, put }) => { const fits = from <= to && to <= long; long += from - to + put.length; return fits; });
}
const books = list(BOOK.texts, (value) => book(value) && Boolean(value.asks || !value.quiet) && goesBack(value));

const teams = list(200, thing({ id: id(8), secret: id(22), name, kind: one('desk', 'staff'), people: either(none, number(999_999, 1)) }));

const own = string(12, /^own:[\w-]{8}$/);
const weeks = list(6, thing({ week: number(60), rules: list(10, either(among(RULES), own)) }));
const campaigns = list(1000, thing({ id: id(6), kind: among(KINDS), name, start: day, teams: either(one('all'), list(200, id(8))), plans: thing({ desk: weeks, staff: weeks }) }, { names: table(own, name) }));

// Every rule that the map knows has to be there, and no sentence that the text does not have.
// `fresh` and `replaced` are what the last rule that was written in did to the text of that day.
function pageOf(map) {
  const each = (all, is) => thing(Object.fromEntries(Object.keys(all).map((key) => [key, is])));
  const known = either(among(map.habits), among(map.clues));
  return (value) => {
    if (!object(value) || !string(2 * PAGE.max)(value.text)) return false;
    const lines = list(PAGE.sentences * 2, number(cutPage(value.text).length, 1));
    const once = list(PAGE.sentences * 2, number(PAGE.max));
    return thing({
      text: words, day, said: table(known, flag),
      reading: thing({ rules: each(map.habits, thing({ state: one('holds', 'hole', 'silent'), rule: lines, hole: lines, sure: flag })), doors: each(map.clues, lines) }),
    }, { fine: list(1000, words), notes, unread: flag, asks: table(known, lines), history: past, fresh: once, replaced: once })(value);
  };
}

/* ---- the file ---- */

// What is in the file: a company, and the day that it was saved. Null if it is not a copy.
export function readCopy(map, file) {
  let copy;
  try { copy = JSON.parse(file); } catch { return null; }
  const company = thing({ v: one(1), name: string(60, /\S/), call: string(30), language: one('en', 'es'), page: either(none, pageOf(map)), teams, campaigns, notice: either(none, thing({ id: id(6), day, text: string(280, /\S/) })) }, { book: books });
  if (!thing({ company }, { results: () => true, day })(copy)) return null;
  const { company: { book = [], ...rest } } = copy;
  if (![book, rest.teams, rest.campaigns].every(apart) || size(JSON.stringify(copy.company)) > COPY.company) return null;
  return { company: { ...rest, book }, day: copy.day ?? null };
}

// Which teams of the copy are here now, which ones would come back and which ones would go.
export function teamsBetween(now, copy) {
  const isIn = (company) => ({ id: which }) => company.teams.some((team) => team.id === which);
  return { stay: copy.teams.filter(isIn(now)), back: copy.teams.filter((team) => !isIn(now)(team)), go: now.teams.filter((team) => !isIn(copy)(team)) };
}

// The company as the copy has it. No link is ever taken from the file: whoever wrote it would
// know them. And what is on every phone's first page is about today, not about that day.
export function putBack(now, copy) {
  const links = new Map(now.teams.map(({ id: which, secret }) => [which, secret]));
  return { ...newCompany(copy), ...copy, notice: now.notice, teams: copy.teams.map((team) => ({ ...team, secret: links.get(team.id) ?? newSecret() })) };
}
