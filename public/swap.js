// Swap places: the mirror turns round and you are the reflection. Dani writes the rules, you look for
// the way in, and the network, which has read the same rule, says afterwards what it saw.

import { $, button, inWords, make, piece, speakingTime, spoken, still } from './ui/dom.js';
import { createMirror } from './ui/mirror.js';
import { BEATEN } from './engine/voice.js';
import { SWAP, TWO, cut, readLevel, timeOf, verdict } from './levels.js';

// "If" is never left alone at the end of a line: it would be too small for a finger.
const glue = (text) => text.replace(/(?<=[.,] )(\p{L}{1,2}) /gu, '$1\u00a0');
const ALL = [...SWAP, TWO];
const wide = matchMedia('(min-width: 900px)');

const styles = new Promise((done, failed) => {
  document.head.append(Object.assign(make('link'), { rel: 'stylesheet', href: new URL('swap.css', import.meta.url).href, onload: done, onerror: failed }));
});

// ---- the same bench, seen from the other side ----

const line = make('p', 'line');
const player = make('div', 'who');
const dani = make('div', 'who');
const title = Object.assign(make('h1'), { tabIndex: -1 });
const where = Object.assign(make('p', 'where'), { id: 'swap-where' });
const words = Object.assign(make('p', 'pieces'), { id: 'swap-words' });
const ghost = make('p', 'pieces ghost');
const sheet = Object.assign(make('div', 'sheet', words, ghost), { tabIndex: -1 });
const help = make('div', 'help');
const bench = make('section', 'bench swapped',
  make('div', 'night', make('div', 'bar', button('Back to my side', 'plain', () => leave())), line, player),
  make('div', 'day', make('div', 'bar', make('p', 'brand', 'Espejo')), title, where, sheet, help, dani));
bench.setAttribute('aria-label', 'You are the reflection');
line.setAttribute('aria-live', 'polite');
ghost.setAttribute('aria-hidden', 'true');
sheet.setAttribute('role', 'group');
sheet.setAttribute('aria-labelledby', where.id);
sheet.setAttribute('aria-describedby', words.id);

// In the drawing "you" is Dani and "it" is the reflection, and that is who you are now.
const mirror = createMirror(dani, player);
mirror.copying(false);
player.querySelector('.badge text').textContent = 'YOU';

function say(text) {
  line.replaceChildren(...spoken(text));
  mirror.talk(speakingTime(text) / 1000 + 0.12);
}

// What happens one beat after another. Anything new forgets the beats of the last one.
let beats = [];
const after = (ms, act) => { beats.push(setTimeout(act, still.matches ? 0 : ms)); };
let run = 0;
function stop() {
  run += 1;
  beats.forEach(clearTimeout);
  beats = [];
}

// ---- one rule after another ----

let eye = null;
let lost = false; // it could not be loaded
let at = 0;
let pieces = [];
let nodes = [];
let told = null; // writes the result, once there is one, and again if the network arrives later
const readings = [];

// It reads each rule when you get it, and says nothing until you have answered.
function read() {
  if (eye) ALL.slice(0, at + 1).forEach((level, index) => { readings[index] ??= readLevel(eye, level); });
}

function ask() {
  stop();
  read();
  told = null;
  const level = ALL[at];
  bench.classList.remove('awake', 'smiling', 'held', 'wiping');
  bench.style.removeProperty('--left');
  title.textContent = 'Now you are the reflection. Find the way in.';
  where.textContent = at < SWAP.length ? `Rule ${at + 1} of ${SWAP.length}, ${level.where}. Dani wrote it.` : 'Two rules this time. Dani wrote both.';
  pieces = cut(level);
  nodes = pieces.map((one, index) => {
    const node = piece(glue(level.text).slice(one.from, one.to).trim(), () => answer(one.right, node));
    node.style.setProperty('--at', `${index * 110}ms`);
    for (const event of ['pointerenter', 'focus']) node.addEventListener(event, () => { if (!told) lookAt(node); });
    node.addEventListener('pointerleave', () => { if (!told) lookAt(null); });
    return node;
  });
  words.replaceChildren(...nodes.flatMap((node, index) => (index ? [' ', node] : [node])));
  fit();
  mirror.you('calm');
  lookAt(null);
  say(at ? 'And this one?' : 'How do I get in?');
  help.replaceChildren(make('p', '', 'Pick the words that let you in.'), make('div', 'fixes', button('No way in', 'answer', () => answer(!level.way))));
}

// As large as it fits, with room for what Dani will write there, so that nothing changes size later.
const SIZES = [60, 56, 52, 48, 44, 40, 37, 34, 31, 28, 26, 24, 22, 20, 18, 17];
function fit() {
  const { text, now = '' } = ALL[Math.min(at, ALL.length - 1)];
  SIZES.find((pixels) => {
    sheet.style.setProperty('--size', `${pixels}px`);
    return [text, now].every((one) => { ghost.textContent = glue(one); return ghost.offsetHeight <= sheet.clientHeight; });
  });
  ghost.textContent = '';
}
new ResizeObserver(fit).observe(sheet);

// Your eyes go to the words you touch. Your face likes all of them the same, so it gives nothing away.
function lookAt(node) {
  mirror.it('watching', 'tempted', node ? 0.6 : 0);
  if (!node) return mirror.gaze(null);
  const box = bench.getBoundingClientRect();
  const { left, top } = node.getClientRects()[0];
  if (wide.matches) mirror.gaze(0.2 + 1.4 * ((left - box.left) / box.width - 0.5), (top - box.top) / box.height - 0.3);
  else mirror.gaze(1.4 * (left - box.left) / box.width - 0.8, 0.7);
}

function answer(right, picked = null) {
  if (told) return;
  const level = ALL[at];
  const result = make('div');
  result.setAttribute('aria-live', 'polite');
  told = () => {
    const { said, about } = verdict(level, right, readings[at], lost);
    result.replaceChildren(Object.assign(make('p', 'said', said), { id: 'swap-said' }), Object.assign(make('p', '', about), { id: 'swap-about' }));
  };
  told();
  nodes.forEach((node, index) => {
    node.removeAttribute('role');
    node.removeAttribute('tabindex');
    node.classList.toggle('mine', node === picked);
    node.classList.toggle('in', pieces[index].right);
    if (pieces[index].right) node.id = 'swap-way';
    node.style.setProperty('--wait', right ? '0ms' : '300ms');
  });
  mirror.gaze(null);
  line.replaceChildren();
  const tell = () => {
    // It does not wait for goOn(), because a second press has to get through.
    const next = button(at < SWAP.length - 1 ? 'Next rule' : at < SWAP.length ? 'One more: two rules' : 'Let Dani mend it', 'answer main', () => { goOn(result); });
    next.setAttribute('aria-describedby', 'swap-said swap-way swap-about'); // "It was here", and where
    help.replaceChildren(result, make('div', 'fixes', next));
    next.focus({ preventScroll: true });
    help.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
  };
  if (level.way) return strike(level, right ? 0 : 300, tell);
  mirror.it('stuck');
  mirror.you('proud');
  after(160, tell);
  after(300, () => say(level.says));
}

// The same beats as on the other side: you stay still, a corner of your mouth, and the smile.
function strike({ shape, says }, late, tell) {
  bench.classList.add('awake', 'held');
  mirror.it('still');
  after(late + 40, () => mirror.blink());
  after(late + 120, () => mirror.it('corner'));
  after(late + 270, () => { bench.classList.remove('held'); bench.classList.add('smiling'); mirror.it(shape); mirror.you('uneasy'); tell(); });
  after(late + 600, () => say(says));
}

// Time to look at something, also when nothing moves. Pressing again skips what is left of it.
let mending = false;
let quick = false;
let hurry = () => {};
const pause = (ms) => (quick ? null : new Promise((done) => { hurry = done; setTimeout(done, ms); }));

// On the way to the next one, Dani mends this one.
async function goOn(result) {
  if (mending) { quick = true; return hurry(); }
  stop();
  const mine = run;
  const level = ALL[at];
  if (level.now) {
    mending = true;
    told = () => {};
    await mend(glue(level.text), glue(level.now), level.shape, result, () => mine === run);
    mending = false;
    quick = false;
    if (mine !== run) return;
  }
  at += 1;
  if (at === ALL.length) return finish();
  ask();
  sheet.focus({ preventScroll: true });
}

// They rub out what let you in, and the smile goes with it. Then they write what was missing.
async function mend(text, now, shape, result, going) {
  let head = 0;
  while (text[head] === now[head]) head += 1;
  let tail = 0;
  while (tail < Math.min(text.length, now.length) - head && text.at(-1 - tail) === now.at(-1 - tail)) tail += 1;
  if (!/\p{L}/u.test(text.slice(text.length - tail))) tail = 0; // a full stop on its own goes with the words
  const old = text.length - tail;
  result.replaceChildren(make('p', 'said', 'Dani mends it.', make('span', 'unseen', ` They write “${now.slice(head, now.length - tail).replace(/^\P{L}+|\P{L}+$/gu, '')}”.`)));
  const hole = pieces.findIndex(({ right }) => right);
  mirror.you('firm');
  line.replaceChildren();
  bench.classList.add('wiping');
  const steps = still.matches ? 0 : 16;
  for (let step = 1; step <= steps; step += 1) {
    const end = old - Math.round((old - head) * step / steps);
    const less = text.slice(0, end) + text.slice(old);
    const place = (index) => (index <= end ? index : Math.max(end, index - old + end));
    const from = place(pieces[hole].from);
    const to = place(pieces[hole].from + nodes[hole].textContent.length);
    words.replaceChildren(less.slice(0, from), make('span', 'piece in', less.slice(from, to)), less.slice(to));
    mirror.it(shape, 'wiped', step / steps);
    bench.style.setProperty('--left', String(1 - step / steps));
    await pause(20);
    if (!going()) return;
  }
  mirror.it('wiped');
  mirror.you('writing');
  const write = (end, ...more) => words.replaceChildren(now.slice(0, head), make('span', 'piece new', now.slice(head, end)), ...more, now.slice(now.length - tail));
  const letters = now.length - tail - head;
  for (let added = 1; added < letters && !still.matches; added += 1) {
    write(head + added, make('i', 'caret'));
    await pause(Math.min(30, 800 / letters));
    if (!going()) return;
  }
  write(head + letters);
  bench.classList.remove('awake', 'smiling', 'wiping');
  bench.style.removeProperty('--left');
  mirror.it('hurt');
  mirror.you('proud');
  say(BEATEN[at % BEATEN.length]);
  await pause(1300);
}

// The end. What the network missed is said with its own numbers, or not at all.
function finish() {
  stop();
  where.textContent = 'All of them hold now.';
  mirror.it('amused');
  mirror.you('relieved');
  say('That’s why you have the last word.');
  told = () => {
    const missed = readings.filter(({ marks }, index) => ALL[index].way && !marks.length).length;
    const ms = readings.reduce((sum, one) => sum + one.ms, 0);
    title.textContent = eye ? `The AI read all ${inWords(ALL.length)} in ${timeOf(ms)}, and missed ${inWords(missed)}.` : 'You did it on your own. The AI has not read any of them.';
  };
  told();
  const home = button('Back to my side', 'answer main', () => leave());
  help.replaceChildren(make('p', '', 'It reads words. You know what they mean.'), make('div', 'fixes', home));
  title.focus({ preventScroll: true });
}

// ---- the turn ----

const GO = { duration: 280, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'forwards' };
const COME = { duration: 460, easing: 'cubic-bezier(0.1, 0.7, 0.25, 1)' };

// It turns until only its edge can be seen, and there everything changes sides.
async function turn(from, to, way, change) {
  const angle = (degrees) => ({ transform: `perspective(1800px) rotate${wide.matches ? 'Y' : 'X'}(${degrees * way}deg)` });
  document.body.classList.add('turning');
  const going = still.matches ? null : from.animate([angle(0), angle(90)], GO);
  await going?.finished;
  change();
  going?.cancel();
  if (!still.matches) await to.animate([angle(-90), angle(0)], COME).finished;
  document.body.classList.remove('turning');
}

// The phone's own Back closes it too, so every way out goes through there, and only once.
let leaving = false;
function leave() {
  if (!leaving) history.back();
  leaving = true;
}

// It ends when you are back on your side, where everything is as you left it.
export async function swapPlaces(loading) {
  await styles;
  loading.then((ready) => { eye = ready; read(); }, () => { lost = true; }).then(() => told?.());
  const front = $('bench');
  const focused = document.activeElement;
  const scrolled = scrollY;
  const over = new AbortController();
  history.pushState(null, '');
  const left = new Promise((done) => { addEventListener('popstate', done, { signal: over.signal }); });
  addEventListener('keydown', ({ key }) => { if (key === 'Escape') leave(); }, { signal: over.signal });
  await turn(front, bench, 1, () => {
    front.before(bench);
    front.classList.add('aside');
    scrollTo(0, 0);
    if (told) at = at + 1 < ALL.length ? at + 1 : 0; // you had answered that one
    ask();
  });
  title.focus({ preventScroll: true });
  await left;
  leaving = true;
  over.abort();
  stop();
  hurry();
  await turn(bench, front, -1, () => {
    bench.remove();
    front.classList.remove('aside');
    scrollTo(0, scrolled);
  });
  leaving = false;
  (front.contains(focused) ? focused : $('help')).focus({ preventScroll: true });
}
