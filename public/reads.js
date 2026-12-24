// Further down the page: the same word in eight sentences, read while you look at them, and under
// them the rule that is written up there. The exam comes after, and nothing of it is loaded until
// somebody gets near.

import { look } from './engine/exam.js';
import { sentenceAt } from './engine/fix.js';
import { isEnglish } from './engine/pages.js';
import { URGENT } from './rules.js';
import { $, make, wait } from './ui/dom.js';

// A little reflection: asleep, awake ("up") or grinning. Two discs, so that its colour changes
// with nothing but opacity.
const FACE = make('i', 'one');
FACE.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="round" cx="16" cy="16" r="15"/><circle class="lit" cx="16" cy="16" r="15"/><g class="eyes"><ellipse cx="11" cy="13" rx="2" ry="2.8"/><ellipse cx="21" cy="13" rx="2" ry="2.8"/></g><path class="lips" d="M8.5 19Q16 27.5 23.5 19"/></svg>';
export const face = () => FACE.cloneNode(true);

// The words from one place to another, with the ones that let somebody in marked.
export function marked(text, places, from = 0, to = text.length) {
  const parts = [];
  let at = from;
  for (const place of [...places].sort((a, b) => a.from - b.from)) {
    const [start, end] = [Math.max(at, place.from), Math.min(to, place.to)];
    if (start >= end) continue;
    parts.push(text.slice(at, start), make('mark', '', text.slice(start, end)));
    at = end;
  }
  return [...parts, text.slice(at, to)];
}

function line(className, holes, ...parts) {
  const one = face();
  one.classList.toggle('grin', holes.length > 0);
  one.setAttribute('role', 'img');
  one.setAttribute('aria-label', holes.length > 0 ? 'It grins' : 'It stays quiet');
  return make('li', className, ...parts, one);
}

// One under another by the word they share.
function sharing(eye, text) {
  const holes = look(eye, text);
  const at = text.indexOf('urgent');
  const part = (className, from, to) => make('span', className, ...marked(text, holes, from, to));
  return line('', holes, part('left', 0, at), part('word', at, at + 6), part('right', at + 6, text.length));
}

// What is written at the top of the page. While that is still one of the eight there is nothing new
// to show, and of a long text only the sentence it is looking at.
function yours(eye, text) {
  if (URGENT.some((one) => one.text === text.trim())) return make('li', 'yours', make('p', 'hint', 'Write a rule of your own at the top of the page, and it will be the next line.'));
  const holes = look(eye, text);
  const { from, to } = text.length > 200 ? sentenceAt(text, holes[0]?.from ?? 0) : { from: 0, to: text.length };
  return line('yours', holes, make('p', '', make('small', '', 'Your rule up there'), from > 0 ? '… ' : '', ...marked(text, holes, from, to), to < text.length ? ' …' : ''));
}

const seen = (node, act, options) => {
  const watch = new IntersectionObserver((entries) => { if (entries.at(-1).isIntersecting) { watch.disconnect(); act(); } }, options);
  watch.observe(node);
};

// All of this is a long way down. It goes one sentence at a time, so that whoever is writing up there
// never has to wait for it.
export async function drawReads(eye) {
  const same = $('same');
  const lines = [];
  for (const { text } of URGENT) { await wait(0); lines.push(sharing(eye, text)); }
  same.replaceChildren(...lines);
  [...same.children].forEach((one, turn) => one.style.setProperty('--turn', turn));
  seen(same, () => same.classList.add('awake'), { threshold: 0.3 });
  seen($('exam'), () => import('./exam.js').then(({ sitExam }) => sitExam(eye)).catch(() => $('exam').remove()), { rootMargin: '50% 0px' });

  return (text) => {
    same.querySelector('.yours')?.remove();
    if (text.trim() && isEnglish(text)) same.append(yours(eye, text));
  };
}
