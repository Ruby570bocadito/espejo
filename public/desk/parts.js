// What every section of the console is made of.

import { $, button, drawDoors, inWords, make, speakingTime, spoken, still } from '../ui/dom.js';
import { SHAPE } from '../engine/voice.js';
import { createMirror } from '../ui/mirror.js';

export * from '../ui/dom.js';
export const face = createMirror(null, $('face'), '');
export const p = (words, className = '') => make('p', className, words);
// A list is a title of several sentences, each on a line of its own.
export const h1 = (words) => (Array.isArray(words) ? make('h1', '', ...words.flatMap((one, index) => [index ? ' ' : null, make('span', '', one)])) : make('h1', '', words));
export const h2 = (words) => make('h2', '', words);
export const head = (title, lead) => make('header', 'head', h1(title), lead ? p(lead, 'lead') : null);
export const section = (title, ...nodes) => make('section', 'part', title ? h2(title) : null, ...nodes.filter(Boolean));
export const actions = (...nodes) => make('div', 'actions', ...nodes.filter(Boolean));
export const big = (words, action) => button(words, 'answer big', action);
export const small = (words, action) => button(words, 'answer', action);
export const plain = (words, action) => button(words, 'plain', action);

// Its eyes only light up while there is a way round, with any of its eight smiles.
const lights = (pose) => $('console').classList.toggle('awake', pose === 'grin' || pose in SHAPE);
// And the smile goes with the words that it came from, while they are being rubbed out.
export function wipe(smile, much) {
  face.it(smile, 'wiped', much);
  if (much === 1) lights('wiped');
}

let spokenLine = '';
export function say(line, pose) {
  if (pose) { face.it(pose); lights(pose); }
  if (line === spokenLine) return;
  spokenLine = line;
  $('line').replaceChildren(...spoken(line));
  face.talk(speakingTime(line) / 1000 + 0.15);
}

// With a `place`, the doors start as they were there the last time, and then they open or shut in
// front of you one after another. The number beside them, if there is one, goes along.
const last = new Map();
export const forgetDoors = () => last.clear();
export function doors(open, all, place = null) {
  const list = make('ul', 'doors');
  list.setAttribute('aria-hidden', 'true');
  const were = still.matches ? open : last.get(place) ?? open;
  drawDoors(list, were, all);
  if (were === open) {
    if (place) last.set(place, open);
    return list;
  }
  const count = (value) => { const node = list.closest('.count')?.querySelector('.number b'); if (node) node.textContent = value; };
  queueMicrotask(() => count(were)); // it is on the screen by then, and nobody has seen it yet
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!list.isConnected) return;
    last.set(place, open);
    drawDoors(list, open, all);
    for (let step = 1; step <= Math.abs(open - were); step += 1) setTimeout(() => count(were + Math.sign(open - were) * step), step * 55);
  }));
  return list;
}
// One rule's door: shut, ajar, or not known yet.
export function door(ajar) {
  const list = make('ul', 'doors one', make('li', ajar ? 'ajar' : ''));
  list.setAttribute('aria-hidden', 'true');
  return list;
}

const named = (node) => { node.id ||= `f${(named.count = (named.count ?? 0) + 1)}`; return node.id; };
// "Go" and "Take it out" are on many buttons: each of them also says what it is about.
export function about(title, node) {
  node.setAttribute('aria-describedby', named(title));
  return node;
}
export function choices(title, ...nodes) {
  const box = make('div', 'choices', ...nodes.filter(Boolean));
  box.setAttribute('role', 'group');
  box.setAttribute('aria-labelledby', named(title));
  return box;
}

export function field(title, node, hint = '') {
  named(node);
  const label = Object.assign(make('label', '', title), { htmlFor: node.id });
  return make('div', 'field', label, node, hint ? p(hint, 'fine') : null);
}
export const input = (values = {}) => Object.assign(make('input'), { type: 'text', autocomplete: 'off', spellcheck: false, ...values });
export const textarea = (values = {}) => Object.assign(make('textarea'), { autocomplete: 'off', spellcheck: false, ...values });

export function chips(name, type, title, options, chosen = [], change = () => {}) {
  const all = Object.entries(options).map(([value, words]) => {
    const box = Object.assign(make('input'), { type, name, value, checked: chosen.includes(value) });
    box.addEventListener('change', () => change(value, box.checked));
    return make('label', '', box, words);
  });
  return make('fieldset', 'field', make('legend', '', title), make('div', 'chips', ...all));
}

// A second click, instead of a window that asks whether you are sure. With `when`, only while
// there is something to lose.
export function sure(words, again, action, className = 'plain', when = () => true) {
  const node = button(words, className, () => {
    if (node.dataset.asked || !when()) return action();
    node.dataset.asked = 'yes';
    node.textContent = again;
    setTimeout(() => { delete node.dataset.asked; node.textContent = words; }, 5000);
    return null;
  });
  return node;
}

export function copy(words, text, className = 'answer') {
  const node = button(words, className, async () => {
    const done = await navigator.clipboard.writeText(typeof text === 'function' ? text() : text).then(() => 'Copied', () => 'Your browser said no');
    node.textContent = done;
    setTimeout(() => { node.textContent = words; }, 1800);
  });
  return node;
}

export function save(name, type, text) {
  const link = Object.assign(make('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
// A cell that starts like a formula would run in the spreadsheet of whoever opens it.
const cell = (value) => { const text = String(value ?? ''); return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`; };
export const csv = (rows) => `\ufeff${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;

export const share = ({ tried, kept }) => (tried > 0 ? Math.floor((100 * kept) / tried) : null);
export const date = (day, options = { day: 'numeric', month: 'long' }) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', options);
export const short = (day) => date(day, { day: 'numeric', month: 'short' });
export const many = (count, one, more = `${one}s`) => `${count.toLocaleString('en-GB')} ${count === 1 ? one : more}`;
// "no way in", "one way in", "two ways in".
export const some = (count, one, more) => `${count === 0 ? 'no' : inWords(count)} ${count === 1 || count === 0 ? one : more}`;
export const listed = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
