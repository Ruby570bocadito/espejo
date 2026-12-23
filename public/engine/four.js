// The last rule has several ways round at once, and each one has a face. What has to be known
// about that, and that has nothing to do with how it looks.

import { count, sentenceAt, without } from './fix.js';
import { piecesOf } from './pieces.js';

const ENDED = /[.!?]["”’)]?\s*$/;
const sure = ({ holes }, much) => holes.filter(({ score }) => score >= much);

// Who has a way in, once somebody has stopped writing. "once they show a letter" looks like the
// middle of something until it has its full stop, so it is read with one. In the middle of something
// the network is less sure of what it sees behind that stop, and then it only waits. A face needs more
// than a doubt: "if they show ID" has 0.49, and to smile at that would be a mistake of ours.
export function whoGetsIn(read, text, { writing = false } = {}) {
  const asIs = read(text);
  const whole = writing || !text.trim() || ENDED.test(text) ? asIs : read(`${text.trimEnd()}.`);
  const middle = asIs.open && (/\s$/.test(text) || sure(whole, 0.94).length === 0);
  const answer = middle ? asIs : whole;
  return { ...answer, holes: sure(answer, 0.5).map((hole) => ({ ...hole, to: Math.min(hole.to, text.length), words: text.slice(hole.from, hole.to) })) };
}

const wordsOf = (text) => text.toLowerCase().match(/[\p{L}\p{N}’'-]+/gu) ?? [];
// Half of the shorter one is enough: a mark can grow or shrink by a word while somebody writes.
function alike(one, other) {
  const [few, many] = [wordsOf(one), wordsOf(other)].sort((a, b) => a.length - b.length);
  return few.length > 0 && few.filter((word) => many.includes(word)).length * 2 > few.length;
}

// Which way round sits where. Whoever has a seat keeps it while the rest of the rule changes, also
// when the network gives the same words another name. A new one goes where one of its kind has
// been, or to a seat that nobody has used. "seats" says what each one had last and if it is still "in".
export function seated(seats, holes) {
  const next = seats.map(() => null);
  const left = [...holes];
  const sit = (fits) => seats.forEach((seat, index) => {
    const found = next[index] ? -1 : left.findIndex((hole) => fits(seat, hole));
    if (found >= 0) [next[index]] = left.splice(found, 1);
  });
  sit((seat, hole) => seat.in && seat.shape === hole.shape && alike(seat.words, hole.words));
  sit((seat, hole) => seat.in && alike(seat.words, hole.words));
  sit((seat, hole) => seat.shape === hole.shape);
  sit((seat) => !seat.shape);
  sit((seat) => !seat.in);
  sit(() => true);
  return next;
}

const STARTS_IT = /(?:^|[.!?\n]["”’)]?\s*)$/;
const CONDITION = /^(?:if|when|unless|once)\b/i;

// The rule without the words that let one of them in, or nothing if there is no rule left without them.
export function takeOut(text, hole) {
  const { from, to: end } = piecesOf(text, [hole], 40).find(({ open }) => open);
  const whole = STARTS_IT.test(text.slice(0, from)) && ENDED.test(text.slice(from, end));
  // The full stop belongs to what is left of the sentence.
  let to = whole ? end : from + text.slice(from, end).replace(/[.!?]?\s*$/, '').length;
  // "…, or if a neighbour says so" was the second condition, and now it is the first.
  if (CONDITION.test(text.slice(from, to))) to += /^[\s,]*(?:or|and) (?=(?:if|when|unless|once)\b)/i.exec(text.slice(to))?.[0].length ?? 0;
  const rest = without(text, from, to);
  // "Give them now." on its own only says again what the sentence before it says.
  const { from: start, to: stop } = sentenceAt(rest, Math.min(from, rest.length));
  const stub = count(rest.slice(start, stop)) < 4 && rest.slice(0, start).trim() !== '';
  const next = (stub ? without(rest, start, stop) : rest).trim();
  return next === '' ? null : next;
}
