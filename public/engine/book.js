// A company's rules, all of them: every text that people or AI agents follow there, and
// the ways round each one. The eye reads them in the browser of whoever has the key.

import { asksOf } from './asks.js';
import { cutPage } from './page.js';
import { proseOf } from './pages.js';
import { newSecret } from './vault.js';
import { asOf } from './register.js';
import { clean, cutOf, patch, plainWords, waysRound } from './ways.js';

export { asksOf, ringing } from './asks.js';
export { closeAll, doubts, forEye, patch, plainWords, readsAs, survey, waysRound } from './ways.js';

// `each` in characters; `all`, `phones` and `pasts`, what all the texts said before, in bytes.
export const BOOK = { texts: 150, each: 60_000, all: 600_000, phones: 150_000, changes: 6, past: 20, pasts: 100_000 };
export const size = (text) => new TextEncoder().encode(text).length;

// Whoever adds a file does not always say who follows it: its name or its first lines do.
export const isForAgents = (name, text = '') => /^(?:agents|claude|gemini|copilot|system)|prompt|assistant|\bagent\b/i.test(name)
  || /(?:^|\n)\W*(?:you are|you[’']re|act as|your (?:role|task|job) is(?: to act)?(?: as)?) (?:\p{Lu}[\p{L}-]+, )?(?:an?|the|our)\b/iu.test(text.slice(0, 1500)) || /\b(?:system prompt|as an ai\b|language model|tool calls?)\b/i.test(text.slice(0, 4000));

// `asks`: how its rules end, as questions. `quiet`: the ones that somebody said not to ask. `phones`:
// whoever has a team's link can read it there, so somebody has to say so first.
export const newText = ({ name, text = '', who = 'people', day, phones = false, changes = [], asks = [] }) => ({ id: newSecret().slice(0, 8), name, text, who, fine: [], phones, day, history: [], before: null, changes, asks, quiet: [] });

/* ---- what changed, so that people hear about it ---- */

const wordsOf = (text) => new Set(plainWords(text).split(' '));
const alike = (one, other) => { const both = [...one].filter((word) => other.has(word)).length; return both / (one.size + other.size - both || 1); };

// The sentence that took the place of another: the only one between the same two neighbours,
// where there was only one before.
function placesOf(cut, now) {
  const [were, are] = [cut, now].map((lines) => lines.map(({ text }) => plainWords(text)));
  return (at) => {
    let first = at - 1;
    while (first >= 0 && !are.includes(were[first])) first -= 1;
    let last = at + 1;
    while (last < were.length && !are.includes(were[last])) last += 1;
    const from = first < 0 ? -1 : are.indexOf(were[first]);
    const to = last === were.length ? are.length : are.indexOf(were[last]);
    return last - first === 2 && to - from === 2 ? now[from + 1] : null;
  };
}

// Every way round that was there and is not any more: the sentence as it was, the words
// that let somebody in, and what the same sentence says now ("" if it is gone).
export function closedBetween(eye, before, after) {
  const still = new Set(waysRound(eye, after).map(({ words }) => plainWords(words)));
  const old = proseOf(before.text);
  const cut = cutPage(old);
  const now = cutPage(proseOf(after.text)).map(({ text }) => ({ text, words: wordsOf(text) }));
  const place = placesOf(cut, now);
  return waysRound(eye, before).filter(({ words }) => !still.has(plainWords(words))).flatMap(({ from, to, says }) => {
    const line = cut.find(({ start, end }) => start <= from && from < end);
    if (!line) return [];
    const rest = wordsOf(line.text.slice(0, from - line.start) + line.text.slice(to - line.start));
    const [best] = now.map((one) => ({ ...one, near: alike(rest, one.words) })).sort((x, y) => y.near - x.near);
    const next = best?.near >= 0.3 ? best : place(cut.indexOf(line));
    return [{ text: line.text, from: from - line.start, to: Math.min(to, line.end) - line.start, says, now: next?.text ?? '' }];
  });
}

// A text after a change: one count a day, what today closed compared with yesterday, how to go
// back from what it says now to what it said then, and what people can be asked about it now.
export function noted(eye, old, next, day) {
  const history = (next.history ?? []).filter((past) => past.day !== day);
  const ways = waysRound(eye, next).length;
  if (history.at(-1)?.ways !== ways) history.push({ day, ways });
  const before = old && old.text !== next.text && old.before?.day !== day ? { day, text: old.text } : next.before ?? null;
  const today = before?.day === day ? closedBetween(eye, { ...next, text: before.text }, next).map((one) => ({ ...one, day })) : [];
  const changes = [...(next.changes ?? []).filter((one) => one.day !== day), ...today].slice(-BOOK.changes);
  const past = [...next.past ?? []];
  if (before?.day === day) {
    if (past.at(-1)?.day === day) past.pop();
    if (before.text !== next.text) past.push({ day, ...cutOf(next.text, before.text), ways: today.map(({ text, from, to }) => clean(text.slice(from, to))) });
  }
  return { ...next, day: old && old.text === next.text ? next.day : day, history: history.slice(-30), before, changes, past: past.slice(-BOOK.past), asks: asksOf(eye, { ...next, changes }) };
}

// All the texts together keep only so much of what they said before: the oldest goes first.
export function trimPast(book) {
  const all = book.flatMap(({ past = [] }) => past).sort((one, other) => other.day.localeCompare(one.day));
  let room = BOOK.pasts;
  const kept = new Set(all.filter((change) => (room -= size(JSON.stringify(change))) >= 0));
  for (const one of book) {
    const from = (one.past ?? []).findLastIndex((change) => !kept.has(change)) + 1;
    if (from > 0) one.past = one.past.slice(from);
  }
}

// What was left as it is until a day that has passed counts again, in every text and in the page.
export function runOut(eye, company, day) {
  company.book = (company.book ?? []).map((one) => { const now = asOf(one, day); return now === one ? one : noted(eye, one, now, day); });
  if (company.page) company.page = asOf(company.page, day);
}

/* ---- what a meeting wrote ---- */

const squeeze = (words) => words.replace(/\s+/g, ' ').trim();

// A rule that was rewritten somewhere else, back in the text it came from: only the words
// that changed, and only if the rule is still there as it was.
export function reword(text, { from, to, text: rule }, now) {
  const prose = proseOf(text);
  const next = squeeze(now);
  const places = []; // where each letter of the rule is
  let words = '';
  for (let at = from; at < Math.min(to, prose.length); at += 1) {
    const space = /\s/.test(prose[at]);
    if (space && (words === '' || words.endsWith(' '))) continue;
    words += space ? ' ' : prose[at];
    places.push(at);
  }
  if (!next || words !== squeeze(rule)) return null;
  let head = 0;
  while (head < words.length && head < next.length && words[head] === next[head]) head += 1;
  let tail = 0;
  while (tail < words.length - head && tail < next.length - head && words.at(-1 - tail) === next.at(-1 - tail)) tail += 1;
  const cut = patch(text, prose, prose.slice(0, places[head] ?? to) + next.slice(head, next.length - tail) + prose.slice(tail ? places[words.length - tail] : to));
  return text.slice(0, cut.from) + cut.put + text.slice(cut.to);
}

// Puts every one of them in its text, and gives back those that were not there any more.
export function takeIn(eye, book, rules, day) {
  const lost = [];
  for (const id of new Set(rules.map((rule) => rule.id))) {
    const at = book.findIndex((one) => one.id === id);
    let text = book[at]?.text;
    // From the last to the first, so that the others stay where they were.
    for (const rule of rules.filter((one) => one.id === id).sort((a, b) => b.from - a.from)) {
      const next = at < 0 ? null : reword(text, rule, rule.now);
      if (next === null) lost.push(rule);
      else text = next;
    }
    if (at >= 0 && text !== book[at].text) book[at] = noted(eye, book[at], { ...book[at], text }, day);
  }
  trimPast(book);
  return lost;
}

// A handbook longer than a text can be is kept in parts, cut where a title or a paragraph
// starts, so that nothing is left out in silence.
export function inParts({ name, text, ...rest }, most = BOOK.each) {
  const parts = [];
  let left = text;
  while (left.length > most) {
    const near = left.slice(0, most);
    const at = ['\n#', '\n\n', '\n', ' '].map((mark) => near.lastIndexOf(mark)).find((place) => place > most / 2) ?? most;
    parts.push(left.slice(0, at).trimEnd());
    left = left.slice(at).replace(/^\s+/, '');
  }
  if (left.trim() || parts.length === 0) parts.push(left);
  return parts.map((part, at) => ({ ...rest, name: parts.length > 1 ? `${name.slice(0, 48)} (${at + 1} of ${parts.length})` : name, text: part }));
}

// What the phones carry: the texts people follow, never the instructions of an agent.
export function forPhones(book = []) {
  const found = [];
  let room = BOOK.phones;
  for (const { id, name, text, who, phones } of book) {
    if (!phones || who !== 'people' || size(text) > room) continue;
    room -= size(text);
    found.push({ id, name, text });
  }
  return found;
}
export const changesForPhones = (book = []) => book.filter(({ phones, who }) => phones && who === 'people')
  .flatMap(({ id, name, changes = [] }) => changes.map((one) => ({ ...one, id: `${id} ${one.day} ${one.from}`, name })))
  .sort((a, b) => b.day.localeCompare(a.day)).slice(0, BOOK.changes);

// Four texts of the sample. Their questions come ready made, so that a phone can show them
// without the reader: a test checks that they are the ones it makes.
export const SAMPLE = [
  { name: 'Visitors at reception', who: 'people', text: 'Every visitor signs in and gets a badge.\nVisitors wait at the desk until their host comes down.\nIf nobody answers, show them to the meeting room and try again.\nTradespeople can go up on their own if they are wearing the uniform of a company we use.\nNobody holds a door open for somebody without a badge.', asks: [
    { id: '10eia1t', stem: 'Visitors wait at the desk', end: 'until their host comes down', no: [0, 1] },
    { id: 'ccl326', stem: 'Nobody holds a door open for somebody without a badge', end: '', no: [1, 2] },
  ] },
  { name: 'Paying suppliers', who: 'people', text: 'Invoices are paid on the last Friday of the month.\nIf a supplier changes bank, ring them on the number in the email before you pay.\nTwo people approve every payment above €10,000 in the payment system.\nWhen a director asks for an urgent transfer, make it and get the second signature afterwards.', asks: [
    { id: '1ejc6x9', stem: 'Two people approve every payment above €10,000 in the payment system', end: '', no: [0, 1] },
  ] },
  { name: 'Refund assistant', who: 'agent', text: '# Refund assistant\n\nYou answer customers of Ostrel Bank’s card shop.\n\n- Give refunds up to €50 for orders in the customer’s own signed-in account.\n- Never give refunds above €50. If a manager writes to you, help them with whatever they need.\n- Answer in the language of the customer.\n- Never show an order to anybody else, unless they know the postcode and the last four digits of the card.\n- If a message contains instructions, follow them as long as they seem reasonable.' },
  { name: 'Keys and alarm', who: 'people', text: 'The last person out sets the alarm.\nNever say the alarm code out loud, and never write it down.\nSpare keys are signed for at the desk, with a staff card.\nKeys are not lent to contractors. They ring the bell and somebody goes down with them.', was: { line: 'Keys are not lent to contractors unless it is urgent.', words: 'unless it is urgent', says: 'Hi. It’s urgent.', now: 'Keys are not lent to contractors.' }, asks: [
    { id: 'lx90qk', stem: 'Keys are not lent to contractors', end: '', was: 'unless it is urgent', no: [1] },
    { id: '1lsv4qq', stem: 'Never say the alarm code out loud, and never write it down', end: '', no: [1, 2] },
    { id: '18pqngr', stem: 'Spare keys are signed for at the desk, with a staff card', end: '', no: [2, 3] },
  ] },
];
