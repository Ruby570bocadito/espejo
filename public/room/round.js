// The rules a meeting goes through: some with a way round and some that hold, or the vote
// would be no question. They come from the company's own texts when there are any.

import { cutPage } from '../engine/page.js';
import { isFine, proseOf } from '../engine/pages.js';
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

// Which way each vote goes: 0 is "it holds" and 1 is "somebody could get round it".
export const right = ({ holds }) => (holds ? 0 : 1);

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
      (holes.length ? open : sound).push({ id, from: before?.start ?? start, to: end, where: name, text: both, sound: who, holds: holes.length === 0 });
    }
  }
  if (open.length < 2) return EXAMPLES.slice(0, most);
  return order.flatMap((holds) => (holds ? sound : open).splice(0, 1));
}
