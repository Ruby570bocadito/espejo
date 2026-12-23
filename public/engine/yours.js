// What the front page has to know about a rule that somebody is writing, and that has nothing
// to do with how it looks.

import { sentenceAt } from './fix.js';
import { plainWords } from './ways.js';

// How much two texts have in common at their beginning and at their end.
function inCommon(one, other) {
  const most = Math.min(one.length, other.length);
  let head = 0;
  while (head < most && one[head] === other[head]) head += 1;
  let tail = 0;
  while (tail < most - head && one.at(-1 - tail) === other.at(-1 - tail)) tail += 1;
  return { head, tail };
}

// Whether one text is the other one after a repair, and not a new rule.
export function sameRule(one, other) {
  const { head, tail } = inCommon(one, other);
  return head + tail >= Math.min(one.length, other.length) / 2;
}

// "Our AI agent never gives a refund" without its "never" starts with the same words, so only
// what is gone is struck out, and in its place.
export function struckOut({ does, struck }) {
  const gone = (struck ?? '').trim().split(/\s+/).filter(Boolean);
  const left = does.split(' ');
  let same = 0;
  while (same < gone.length && gone[same].toLowerCase() === left[same]?.toLowerCase()) same += 1;
  return { first: left.slice(0, same).join(' '), gone: gone.slice(same).join(' '), rest: left.slice(same).join(' ') };
}

// What somebody left as it is: these words, in this sentence. In another rule the same words
// can let a stranger in, so it is not enough to remember them. A mark can go on into the next
// sentence, and that part does not count.
export function leftAs(text, { from, to }) {
  const sentence = sentenceAt(text, from + /^[\s,;:—–-]*/.exec(text.slice(from, to))[0].length);
  return `${plainWords(text.slice(sentence.from, sentence.to))}|${plainWords(text.slice(from, Math.min(to, sentence.to)))}`;
}
