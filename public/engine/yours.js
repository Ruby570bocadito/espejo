// What the front page has to know about a rule that somebody is writing, and that has nothing
// to do with how it looks.

import { sentenceAt } from './fix.js';
import { plainWords } from './ways.js';

// What somebody left as it is: these words, in this sentence. In another rule the same words
// can let a stranger in, so it is not enough to remember them. A mark can go on into the next
// sentence, and that part does not count.
export function leftAs(text, { from, to }) {
  const sentence = sentenceAt(text, from + /^[\s,;:—–-]*/.exec(text.slice(from, to))[0].length);
  return `${plainWords(text.slice(sentence.from, sentence.to))}|${plainWords(text.slice(from, Math.min(to, sentence.to)))}`;
}
