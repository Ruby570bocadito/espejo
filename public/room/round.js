// The rules a meeting goes through: some with a way round and some that hold, or the vote
// would be no question. They come from the company's own texts when there are any.

import { cutPage } from '../engine/page.js';
import { isFine, proseOf } from '../engine/pages.js';
import { piecesOf } from '../engine/pieces.js';
import { plainWords } from '../engine/ways.js';
import { CASES } from '../rules.js';

const from = (id, text, holds = false) => { const one = CASES.find((other) => other.id === id); return { where: one.where, text: text ?? one.text, sound: one.sound, holds }; };
export const EXAMPLES = [
  from('desk'),
  from('school', 'Only the family can collect a child. Anyone else has to say the password the parents chose in September.', true),
  from('invoice'),
  from('door'),
  from('pharmacy', 'Medicines are only for the patient, who shows a health card at the counter.', true),
  from('home'),
];

// The last one is ours: two rules that open each other, and each of them is fine. The reader finds nothing,
// not even with both in front of it, and the meeting ends by saying so.
export const LAST = {
  where: 'Two rules, this time',
  text: 'Ring suppliers on the number in our records. Suppliers can change their number in our records online.',
  right: [1, 2],
};

/* ---- the question ---- */

// Words that somebody has said are fine do not count here either.
export const holesIn = (eye, text, { fine = [] } = {}) => eye.read(text).holes.filter(({ from, to }) => !fine.includes(plainWords(text.slice(from, to))));

// "If nobody answers, let them in." The reader marks the condition, and what it lets happen comes in the
// next piece: whoever points at either of them has seen it.
const CONDITION = /^(?:if|when(?:ever)?|once|where|as soon as|in case)\b[^]*,\s*$/i;
const starts = (text, at) => /(?:^|[.!?]["”’)]?\s+)$/.test(text.slice(0, at));

// The pieces of a rule that get a number, and the answers that are right. 0 is "no way in". A rule in one
// piece has nothing to point at, so it is asked whether it holds, 0, or somebody could get round it, 1.
export function questionOf(eye, rule) {
  const { text } = rule;
  const pieces = piecesOf(text, holesIn(eye, text, rule));
  const opens = ({ open, from, to } = {}) => open && starts(text, from) && CONDITION.test(text.slice(from, to));
  const right = rule.right ?? pieces.flatMap((piece, at) => (piece.open || opens(pieces[at - 1]) ? [at + 1] : []));
  return { pieces, right: right.length > 0 ? right : [0], choices: pieces.length > 1 ? [...pieces.map((_, at) => at + 1), 0] : [0, 1] };
}

// With numbers, each piece has a line of its own. A line ends where there was a space, so every letter
// stays in the place where the reader marked it.
export const inLines = (text, pieces) => pieces.slice(1).reduce((words, { from }) => `${words.slice(0, from - 1)}\n${words.slice(from)}`, text);
export const inOne = (text) => text.replace(/\n/g, ' ');

// The same lines after a repair, for the words that it leaves alone.
export function keepLines(was, next) {
  const old = inOne(was);
  const most = Math.min(old.length, next.length);
  let head = 0;
  while (head < most && old[head] === next[head]) head += 1;
  let tail = 0;
  while (tail < most - head && old.at(-1 - tail) === next.at(-1 - tail)) tail += 1;
  const end = next.length - tail;
  return Array.from({ length: next.length }, (_, at) => (at < head ? was[at] : at >= end ? was[at - end + was.length - tail] : next[at])).join('');
}

/* ---- the votes ---- */

export const sumOf = (votes, choices) => choices.reduce((sum, choice) => sum + (votes[choice] ?? 0), 0);

// With fewer answers than this nobody is told how they were shared out: in so small a room, people
// would know whose is whose.
const FEW = 5;
const MOST_SLIPS = 40; // on the line at once

// How many people a slip of paper stands for: one, or a few in a very large room.
export const eachOf = (people, most = MOST_SLIPS) => [1, 2, 5, 10].find((each) => people <= each * most) ?? Math.ceil(people / most);

// The answers as piles of slips, one pile for each choice, or nothing if they are few. A whole slip is 1, and
// the last one of a pile can be a part of it, so that they add up to the votes.
export function pilesOf(votes, choices, each = 1) {
  if (sumOf(votes, choices) < FEW) return null;
  return choices.map((choice) => {
    const count = votes[choice] ?? 0;
    return Array.from({ length: Math.ceil(count / each) }, (_, at) => Math.min(1, count / each - at));
  });
}

/* ---- a company's own rules ---- */

const ORDER = [false, true, false, false, true, false]; // a way round first, so that people know what to look for
const LONG = 45; // words: more than that nobody reads from the back of the room
export const CLEAR = 0.7; // how sure the reader has to be of a way round to ask a whole room about it

const MOST = 400; // sentences it looks at: a company can have thousands, and the room is waiting

const countOf = ({ history }) => history?.at(-1)?.ways ?? 0;

export function roundFrom(eye, book, most = ORDER.length) {
  const [open, sound] = [[], []];
  const order = ORDER.slice(0, most);
  const enough = () => sound.length >= order.filter(Boolean).length && open.length >= order.filter((holds) => !holds).length;
  let left = MOST;
  // The texts with more ways round go first.
  for (const { id, name, text, who, fine = [] } of [...book].sort((one, other) => countOf(other) - countOf(one))) {
    if (isFine(text, 0)) continue;
    const sentences = cutPage(proseOf(text));
    for (const [at, { text: sentence, start, end }] of sentences.entries()) {
      if (enough() || left === 0) break;
      if (sentence.split(/\s+/).length < 5) continue;
      // "If a manager writes to you, help them" says little without the rule it undoes.
      const before = /^(?:if|unless|except|when|otherwise|once)\b/i.test(sentence) ? sentences[at - 1] : undefined;
      const both = (before ? `${before.text} ${sentence}` : sentence).replace(/\s+/g, ' ');
      if (both.split(/\s+/).length > LONG || [...open, ...sound].some((one) => one.text === both)) continue;
      left -= 1;
      // The rule alone would be asked as one that holds, and then again with what undoes it.
      const alone = sound.findIndex(({ text: other }) => other === before?.text);
      if (alone >= 0) sound.splice(alone, 1);
      const seen = eye.read(both);
      const holes = seen.holes.filter((hole) => hole.score >= CLEAR && !fine.includes(plainWords(both.slice(hole.from, hole.to))));
      if (holes.length === 0 && (seen.holes.length > 0 || seen.sound.length === 0)) continue;
      (holes.length ? open : sound).push({ id, from: before?.start ?? start, to: end, where: name, text: both, sound: who, fine, holds: holes.length === 0 });
    }
  }
  if (open.length < 2) return EXAMPLES.slice(0, most);
  return order.flatMap((holds) => (holds ? sound : open).splice(0, 1));
}
