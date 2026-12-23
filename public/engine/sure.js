// How sure the network is that one word of a rule lets somebody in. It comes out of the same
// reading as the marks, there and then.

import { TOKEN } from './eye.js';

// Labels 1 to 8 are the eight ways round.
export const wayRound = (labels) => labels.slice(1, 9).reduce((sum, chance) => sum + chance, 0);

// From 0 to 1, or nothing if the word is not in the rule.
export function sureOf(eye, text, word) {
  const at = (text.match(TOKEN) ?? []).findIndex((token) => token.toLowerCase() === word);
  return at < 0 ? null : wayRound(eye.chances(text)[at]);
}

// The same word in two rules, out of 100. It is rounded against us: the first number down and
// the second one up.
export function fall(eye, word, before, after) {
  const [one, other] = [before, after].map((text) => sureOf(eye, text, word));
  return one === null || other === null ? null : { word, from: Math.floor(one * 100), to: Math.ceil(other * 100) };
}
