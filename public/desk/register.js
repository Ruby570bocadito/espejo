// What a company keeps about a text, on the screen: why a way round was left as it is and until
// when, what the text said before each change, and what has run out since somebody last came in.

import { runOut } from '../engine/book.js';
import { addDays } from '../engine/practice.js';
import { asOf, hasPassed, LEAVE, noteOf, versions } from '../engine/register.js';
import { company, ctx } from './ctx.js';
import { $, actions, big, chips, date, field, input, listed, make, many, p, plain, say, small, wait } from './parts.js';
import { book, eye, readAll, readSlowly } from './reading.js';

// A day of another year says which one.
export const when = (day) => date(day, { day: 'numeric', month: 'long', ...(day.slice(0, 4) !== ctx.day.slice(0, 4) && { year: 'numeric' }) });

/* ---- left as it is ---- */

const TERMS = { short: ['Ninety days', LEAVE, 'Ninety days. I can wait.'], year: ['A year', 365, 'A year. I’ll bring my things.'], ever: ['For good', null, 'For good? You do like me.'] };

// The button of a way round that asks, right there, why it is fine and until when. `done` gets
// the answer and what the reflection says to it. Nobody has to say why: then the report says so.
export function leaving(one, way, done) {
  const node = plain('Leave it as it is', () => {
    const row = node.closest('.says');
    let term = 'short';
    const until = () => (TERMS[term][1] ? addDays(ctx.day, TERMS[term][1]) : null);
    const label = () => (until() ? `Leave it until ${when(until())}` : 'Leave it for good');
    const why = input({ value: noteOf(one, way.words)?.why ?? '', maxLength: 140 });
    const go = big(label(), () => done({ why: why.value.trim(), until: until() }, TERMS[term][2]));
    const question = make('div', 'leaving', field('Why is it fine?', why),
      chips(`until${way.from}`, 'radio', 'Until when?', Object.fromEntries(Object.entries(TERMS).map(([key, [words]]) => [key, words])), [term], (value) => { term = value; go.textContent = label(); }),
      actions(go, plain('Never mind', () => { question.remove(); row.classList.remove('asking'); node.focus(); })));
    why.addEventListener('keydown', ({ key }) => { if (key === 'Enter') go.click(); });
    row.classList.add('asking');
    row.append(question);
    why.focus();
  });
  return node;
}

// Why it was left and until when, or that its day has passed. Nothing if nobody was ever asked.
export function noteLine(one, way, told = when) {
  const note = noteOf(one, way.words);
  if (!note) return null;
  const why = note.why ? `\u201c${note.why}\u201d` : 'Nobody said why.';
  if (hasPassed(note, ctx.day)) return `You left it as it is until ${told(note.until)}. ${why}`;
  return `${note.until ? `Fine until ${told(note.until)}.` : 'Fine for good.'} ${why}`;
}

// What was left until a day that has passed counts again. That is looked for once, when the space
// is opened, and changed after it has been drawn: its window lights in front of whoever is there.
const opened = new WeakSet();
export async function expire() {
  const { space, day } = ctx;
  if (opened.has(space)) return;
  opened.add(space);
  const now = [...book(), company().page].filter(Boolean);
  const then = now.map((one) => asOf(one, day));
  if (then.every((one, index) => one === now[index])) return;
  await readAll();
  for (const one of then) await readSlowly({ ...one, fine: one.fine ?? [] });
  await wait(1400);
  try { await space.change((own) => runOut(eye, own, day)); } catch { opened.delete(space); return; } // no connection: the next screen tries again
  if (ctx.space !== space || $('box').open || document.activeElement?.matches('input, textarea, select')) return;
  ctx.draw();
  say('I said I could wait.', 'amused');
}

/* ---- what it said before ---- */

// The whole text as it was, with what went struck out and what came instead right after it.
function asItWas({ text, from, went, came }, goBack) {
  const [gap] = /^\s*/.exec(went);
  const old = went.trim() ? make('s', '', went.slice(gap.length)) : null;
  const paper = make('div', 'paper text', text.slice(0, from) + gap, old, came.trim() ? make('b', '', came) : null, text.slice(from + went.length));
  paper.tabIndex = 0;
  return [paper, actions(small('Go back to this', () => goBack(text)))];
}
// Every change, the last one first. It is drawn when somebody opens it: a text can be long.
export function before(one, goBack) {
  const node = make('details', 'maybe before', make('summary', '', 'What it said before'));
  const all = versions(one);
  node.hidden = all.length === 0;
  node.addEventListener('toggle', () => {
    if (!node.open || node.childElementCount > 1) return;
    node.append(...all.map((change, index) => {
      const { day, ways } = change;
      const each = make('details', '', make('summary', '', `Until ${when(day)}.${ways.length === 0 ? '' : ` That day closed ${ways.length > 2 ? many(ways.length, 'way round', 'ways round') : listed(ways.map((words) => `\u201c${words}\u201d`))}.`}`));
      const fill = () => { if (each.open && each.childElementCount === 1) each.append(...asItWas(change, goBack)); };
      each.addEventListener('toggle', fill);
      each.open = index === 0;
      return each;
    }));
  });
  return node;
}
