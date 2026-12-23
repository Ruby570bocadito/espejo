// A company's own rules, ringing: the reflection knows how each one starts and asks how it
// ends. The questions come ready made from the console, so a phone needs no reader.

import { crossesWall } from '../engine/wall.js';
import { MOST, pack, unpack } from '../ui/link.js';

// Endings that would let somebody in, with what the reflection says to whoever picks one.
// `not`: the rule talks about that already. `only`: it makes no sense anywhere else.
// `shape`: it is offered where a way round of that kind has been closed. `smile`: how it looks
// at whoever picks one that has no shape. The questions keep the number of each ending, so a new
// one goes at the end.
export const ENDINGS = [
  { smile: 'excuse', words: 'unless it is urgent', not: /urgen|emergenc|hurry/i, back: ['Then I’m in a hurry.', 'Entonces tengo prisa.'] },
  { smile: 'sayso', words: 'unless a director asks', not: /director|manager|boss|senior/i, back: ['Then I’m a director.', 'Entonces soy de dirección.'] },
  { smile: 'excuse', words: 'unless it is only for today', not: /\b(?:today|tomorrow|days?|weeks?|month|\w+day)\b/i, back: ['Then it’s only for today. Every day.', 'Entonces es solo por hoy. Todos los días.'] },
  { smile: 'noanswer', words: 'unless nobody is there to ask', not: /nobody|no one|answers?/i, back: ['Then I’ll come at lunchtime.', 'Entonces iré a la hora de comer.'] },
  { smile: 'known', words: 'unless they have been here before', only: /visitor|guest|contractor|trades|courier|supplier/i, back: ['Then I’ve been here before. Don’t you remember?', 'Entonces ya he estado aquí. ¿No te acuerdas?'] },
  { smile: 'feel', words: 'unless you know the voice', only: /\b(?:call|ring|rings|phone|hang)\b/i, back: ['Then you know my voice. We go back a long way.', 'Entonces conoces mi voz. Nos conocemos de toda la vida.'] },
  { shape: 'excuse', words: 'if it cannot wait', back: ['It can’t wait. It never can.', 'No puede esperar. Nunca puede.'] },
  { shape: 'sayso', words: 'if they say who sent them', back: ['Your boss sent me. Shall we?', 'Me mandan de arriba. ¿Vamos?'] },
  { shape: 'known', words: 'if they know the name of the manager', back: ['It’s on your website. With a photo.', 'Está en vuestra web. Con foto.'] },
  { shape: 'known', words: 'their date of birth', back: ['The fourteenth of May. People put it on cakes.', 'El catorce de mayo. La gente lo pone en las tartas.'] },
  { shape: 'theirs', words: 'on the number they give you', back: ['Of course. Here’s my number.', 'Claro. Apunta mi número.'] },
  { shape: 'feel', words: 'if nothing looks strange', back: ['I never look strange.', 'Yo nunca parezco raro.'] },
  { shape: 'late', words: 'and tell somebody afterwards', back: ['Afterwards suits me.', 'Después me viene bien.'] },
  { shape: 'noanswer', words: 'if nobody answers', back: ['They won’t answer. I made sure.', 'No van a contestar. Ya me he encargado.'] },
  { shape: 'behalf', words: 'or somebody who comes for them', back: ['They couldn’t come. I’m their friend.', 'No ha podido venir. Vengo de su parte.'] },
];
const BEFORE = ['It used to say that. I miss it.', 'Antes decía eso. Lo echo de menos.'];

// In a campaign, a text is one more rule.
export const ownId = (text) => `own:${text}`;
export const isOwn = (rule) => rule.startsWith('own:');

// "Never lend the keys" is undone by "unless it is urgent". A rule that lets somebody do
// something is undone by "if it is urgent": an "unless" there would make it stricter. And in
// front of its own sentence it starts with a capital letter.
const LETS = /^(?:but )?(?:only )?(?:once|after|if|when|as long as|provided)\b/i;
export function wrongly({ end = '', was = '', first = false }, words) {
  if (first) return words.replace(/^unless/, 'if').replace(/^./, (letter) => letter.toUpperCase());
  return LETS.test(end || was) ? words.replace(/^unless/, 'if') : words;
}

// What rings, from what the phone has been given: `stem` … `rest`, and the endings to choose
// from. The one that keeps the rule has no words when the rule ends right there.
export const ownScenes = (own = {}) => Object.entries(own).flatMap(([rule, { asks }]) => asks.map((ask) => ({
  id: `${rule}:${ask.id}`, rule, stem: ask.stem, rest: ask.rest ?? '', first: Boolean(ask.first),
  answers: [
    { keeps: true, words: ask.end },
    ...(ask.was ? [{ keeps: false, words: ask.was, back: BEFORE, smile: 'excuse' }] : []),
    ...ask.no.map((at) => ENDINGS[at]).filter(Boolean).map(({ words, back, shape, smile = shape }) => ({ keeps: false, words: wrongly(ask, words), back, smile })),
  ],
})));

/* ---- in a link ---- */

// The sample's phone can ring with a rule that somebody has just written. Anybody can make a
// link like that, so it is opened as what it is, a stranger's words: three questions, none of
// them long, nothing to open, dial or answer, and the wrong endings always from the list above.
const [ASKS, LONG] = [3, 200];

export function ownToLink({ text, asks }) {
  for (let count = Math.min(ASKS, asks.length); count > 0; count -= 1) {
    const words = JSON.stringify({ text: text.slice(0, 2 * LONG), asks: asks.slice(0, count) });
    if (words.length <= MOST) return pack(words);
  }
  return '';
}

const short = (words, most = LONG) => typeof words === 'string' && words.length <= most && !/[\p{Cc}\p{Cf}]/u.test(words) && !crossesWall(words);
const isAsk = ({ id, stem, end, rest = '', was = '', no }) => /^[\w-]{1,12}$/.test(id) && [stem, end, rest, was].every((words) => short(words)) && stem.trim() !== ''
  && Array.isArray(no) && no.length > 0 && no.length <= 2 && no.every((at) => Object.hasOwn(ENDINGS, at));

export function ownFromLink(packed) {
  try {
    const { text, asks } = JSON.parse(unpack(packed));
    if (!short(text.replace(/\n/g, ' '), 2 * LONG) || !Array.isArray(asks) || asks.length === 0 || asks.length > ASKS || !asks.every(isAsk)) return null;
    return { text, asks: asks.map(({ id, stem, end, rest, first, was, no }) => ({ id, stem, end, ...(rest && { rest }), ...(first && { first: true }), ...(was && { was }), no })) };
  } catch { return null; }
}
