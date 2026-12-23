// Swap places: the mirror turns round and you are the reflection. Dani writes the rules, you look for
// the way in, and the network, which has read the same rule, says afterwards what it saw.

import { $, button, inWords, make, piece, speakingTime, spoken, still } from './ui/dom.js';
import { createMirror } from './ui/mirror.js';
import { BEATEN } from './engine/voice.js';
import { SWAP, TWO, cut, readLevel, timeOf, verdict } from './levels.js';

const ALL = [...SWAP, TWO];
const front = $('bench');
const wide = matchMedia('(min-width: 900px)');

// ---- what is the same on both sides of the glass ----

// What a face says and does, one beat after another.
export function acting(bench, line, mirror) {
  let beats = [];
  const after = (ms, act) => { beats.push(setTimeout(act, still.matches ? 0 : ms)); };
  const say = (text) => {
    if (line.textContent === text) return;
    line.replaceChildren(...(text ? spoken(text) : []));
    if (text) mirror.talk(speakingTime(text) / 1000 + 0.12);
  };
  return {
    after,
    say,
    stop() { beats.forEach(clearTimeout); beats = []; },
    calm() { bench.classList.remove('awake', 'smiling', 'held', 'wiping'); bench.style.removeProperty('--left'); },
    // It stays still, a corner of its mouth, and the smile. What it smiles at can change on the way:
    // somebody may be still writing.
    strike(what, late = 0, then = () => {}) {
      bench.classList.add('awake', 'held');
      mirror.it('still');
      after(late + 40, () => mirror.blink());
      after(late + 120, () => mirror.it('corner'));
      after(late + 270, () => { bench.classList.remove('held'); bench.classList.add('smiling'); mirror.it(what.shape); mirror.you(what.you ?? 'uneasy'); then(); });
      after(late + 600, () => say(what.says));
    },
  };
}

// "If" is never left alone at the end of a line: it would be too small for a finger.
const glue = (text) => text.replace(/(?<=[.,] )(\p{L}{1,2}) /gu, '$1\u00a0');
const SIZES = [60, 56, 52, 48, 44, 40, 37, 34, 31, 28, 26, 24, 22, 20, 18, 17];

// A rule in strips of paper that somebody can point at, as large as they fit on the sheet.
export function createStrips(sheet) {
  const words = make('p', 'pieces');
  const ghost = make('p', 'pieces ghost');
  let texts = [];
  let fitted = '';
  const now = () => [sheet.clientWidth, sheet.clientHeight, ...texts].join();
  const high = () => Math.max(...texts.map((one) => { ghost.textContent = one; return ghost.offsetHeight; }));
  function fit() {
    if (now() === fitted) return;
    const { style } = sheet.parentElement;
    style.removeProperty('--tall');
    const fits = SIZES.some((pixels) => {
      for (const one of [words, ghost]) one.style.setProperty('--size', `${pixels}px`);
      return high() <= sheet.clientHeight;
    });
    // On a small phone the longest ones do not fit, and there it is the page that grows.
    if (!fits) style.setProperty('--tall', `${high()}px`);
    ghost.textContent = '';
    fitted = now();
  }
  ghost.setAttribute('aria-hidden', 'true');
  sheet.append(words, ghost);
  new ResizeObserver(() => { if (texts.length) fit(); }).observe(sheet);
  return {
    words,
    // "now" is what will be written there later: with room for it, nothing changes size then.
    draw(text, pieces, pick, now = '') {
      texts = [glue(text), glue(now)];
      const nodes = pieces.map(({ from, to }, index) => {
        const node = piece(texts[0].slice(from, to).trim(), () => pick(index));
        node.style.setProperty('--at', `${index * 110}ms`);
        return node;
      });
      words.replaceChildren(...nodes.flatMap((node, index) => (index ? [' ', node] : [node])));
      fit();
      return nodes;
    },
    clear() { texts = []; fitted = ''; words.replaceChildren(); sheet.parentElement.style.removeProperty('--tall'); },
  };
}
// Once somebody has picked one they are only words, and the one they picked stays on its paper.
const settle = (nodes, picked) => nodes.forEach((node, index) => {
  node.removeAttribute('role');
  node.removeAttribute('tabindex');
  node.classList.toggle('mine', index === picked);
});

// ---- the same bench, seen from the other side ----

const line = make('p', 'line');
const player = make('div', 'who');
const writer = make('div', 'who');
const title = Object.assign(make('h1'), { tabIndex: -1 });
const where = Object.assign(make('p', 'where'), { id: 'swap-where' });
const sheet = Object.assign(make('div', 'sheet'), { tabIndex: -1 });
const strips = createStrips(sheet);
const help = Object.assign(make('div', 'help'), { tabIndex: -1 });
const home = button('', 'plain', () => leave());
export const other = make('section', 'bench swapped aside',
  make('div', 'night', make('div', 'bar', home), line, player),
  make('div', 'day', make('div', 'bar', make('p', 'brand', 'Espejo')), title, where, sheet, help, writer));
other.setAttribute('aria-label', 'You are the reflection');
line.setAttribute('aria-live', 'polite');
strips.words.id = 'swap-words';
sheet.setAttribute('role', 'group');
sheet.setAttribute('aria-labelledby', where.id);
sheet.setAttribute('aria-describedby', strips.words.id);

// In the drawing "you" is whoever writes the rule and "it" is the reflection, and that is who you are now.
const mirror = createMirror(writer, player);
mirror.copying(false);
player.querySelector('.badge text').textContent = 'YOU';
const { after, say, stop, calm, strike } = acting(other, line, mirror);

// Your eyes go to the words you touch. Your face likes all of them the same, so it gives nothing away.
function lookAt(node) {
  mirror.it('watching', 'tempted', node ? 0.6 : 0);
  if (!node) return mirror.gaze(null);
  const box = other.getBoundingClientRect();
  const { left, top } = node.getClientRects()[0];
  if (wide.matches) mirror.gaze(0.2 + 1.4 * ((left - box.left) / box.width - 0.5), (top - box.top) / box.height - 0.3);
  else mirror.gaze(1.4 * (left - box.left) / box.width - 0.8, 0.7);
}

// ---- one rule ----

let nodes = [];
let run = 0; // goes up when a rule is over, so that nothing comes late for it
function clear() {
  run += 1;
  stop();
}

// You pick the strip that lets you in, or none. "pick" gets its number, or -1, and a way of knowing if
// you are still at this rule. "from" is the badge of whoever wrote it.
export function ask({ heading, place, text, now, hello, from = 'DANI', back = 'Back to my side' }, pieces, pick) {
  clear();
  calm();
  told = null;
  const mine = run;
  let picked = null;
  const choose = (index) => {
    if (picked !== null) return;
    picked = index;
    settle(nodes, index);
    mirror.gaze(null);
    line.replaceChildren();
    pick(index, () => mine === run);
  };
  title.textContent = heading;
  where.textContent = place;
  home.textContent = back;
  writer.querySelector('.badge text').textContent = from;
  nodes = strips.draw(text, pieces, choose, now);
  for (const node of nodes) {
    for (const event of ['pointerenter', 'focus']) node.addEventListener(event, () => { if (picked === null) lookAt(node); });
    node.addEventListener('pointerleave', () => { if (picked === null) lookAt(null); });
  }
  mirror.you('calm');
  lookAt(null);
  line.replaceChildren();
  say(hello);
  help.replaceChildren(make('p', '', 'Pick the words that let you in.'), make('div', 'fixes', button('No way in', 'answer', () => choose(-1))));
}

// What there was. The strips that let you in light up and you smile, or you stay where you are.
export function reveal({ open, shape, says, claimed = -1, pose = 'stuck' }, late, then) {
  nodes.forEach((node, index) => {
    node.classList.toggle('in', open[index]);
    node.classList.toggle('theirs', index === claimed);
    if (open[index] || index === claimed) node.id = `swap-way-${index}`;
    node.style.setProperty('--wait', `${late}ms`);
  });
  if (shape) return strike({ shape, says }, late, then);
  mirror.it(pose);
  mirror.you('proud');
  after(160, then);
  after(300, () => say(says));
}

// What it comes to, which can be told again when the network arrives, and what you can do next.
const result = make('div');
result.setAttribute('aria-live', 'polite');
const known = (id, node) => Object.assign(node, { id });
export const tell = (said, about) => result.replaceChildren(known('swap-said', make('p', 'said', said)), known('swap-about', make('p', '', about)));
export function offer(...buttons) {
  // "It was here", and where.
  const about = ['swap-said', ...nodes.map(({ id }) => id).filter(Boolean), 'swap-about'].join(' ');
  for (const one of buttons) one.setAttribute('aria-describedby', about);
  help.replaceChildren(result, make('div', 'fixes', make('div', 'actions', ...buttons)));
  (buttons[0] ?? help).focus({ preventScroll: true });
  help.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
}

// ---- Dani's rules, one after another ----

// The reader, when it is here, or "lost" if it is not coming. "ready" waits for one or the other.
export const network = { eye: null, lost: false, ready: null };
let at = 0;
let told = null; // writes the result, once there is one, and again if the network arrives later
const readings = [];

// It reads each rule when you get it, and says nothing until you have answered.
function read() {
  if (network.eye) ALL.slice(0, at + 1).forEach((level, index) => { readings[index] ??= readLevel(network.eye, level); });
}

function play() {
  read();
  const level = ALL[at];
  const pieces = cut(level);
  ask({
    ...level,
    heading: 'Now you are the reflection. Find the way in.',
    place: at < SWAP.length ? `Rule ${at + 1} of ${SWAP.length}, ${level.where}. Dani wrote it.` : 'Two rules this time. Dani wrote both.',
    hello: at ? 'And this one?' : 'How do I get in?',
  }, pieces, (picked, here) => {
    const right = picked < 0 ? !level.way : pieces[picked].right;
    told = () => { const { said, about } = verdict(level, right, readings[at], network.lost); if (here()) tell(said, about); };
    told();
    const words = at < SWAP.length - 1 ? 'Next rule' : at < SWAP.length ? 'One more: two rules' : 'Let Dani mend it';
    // It does not wait for goOn(), because a second press has to get through.
    reveal({ ...level, open: pieces.map((one) => one.right) }, right ? 0 : 300, () => offer(button(words, 'answer main', () => { goOn(pieces); })));
  });
}

// Time to look at something, also when nothing moves. Pressing again skips what is left of it.
let mending = false;
let quick = false;
let hurry = () => {};
const pause = (ms) => (quick ? null : new Promise((done) => { hurry = done; setTimeout(done, ms); }));

// On the way to the next one, Dani mends this one.
async function goOn(pieces) {
  if (mending) { quick = true; return hurry(); }
  clear();
  const mine = run;
  const level = ALL[at];
  if (level.now) {
    mending = true;
    told = () => {};
    await mend(glue(level.text), glue(level.now), level.shape, pieces.findIndex(({ right }) => right), () => mine === run);
    mending = false;
    quick = false;
    if (mine !== run) return;
  }
  at += 1;
  if (at === ALL.length) return finish();
  play();
  sheet.focus({ preventScroll: true });
}

// They rub out what let you in, and the smile goes with it. Then they write what was missing.
async function mend(text, now, shape, hole, going) {
  const { words } = strips;
  let head = 0;
  while (text[head] === now[head]) head += 1;
  let tail = 0;
  while (tail < Math.min(text.length, now.length) - head && text.at(-1 - tail) === now.at(-1 - tail)) tail += 1;
  if (!/\p{L}/u.test(text.slice(text.length - tail))) tail = 0; // a full stop on its own goes with the words
  const old = text.length - tail;
  const start = text.indexOf(nodes[hole].textContent);
  result.replaceChildren(make('p', 'said', 'Dani mends it.', make('span', 'unseen', ` They write “${now.slice(head, now.length - tail).replace(/^\P{L}+|\P{L}+$/gu, '')}”.`)));
  mirror.you('firm');
  line.replaceChildren();
  other.classList.add('wiping');
  const steps = still.matches ? 0 : 16;
  for (let step = 1; step <= steps; step += 1) {
    const end = old - Math.round((old - head) * step / steps);
    const less = text.slice(0, end) + text.slice(old);
    const place = (index) => (index <= end ? index : Math.max(end, index - old + end));
    const from = place(start);
    const to = place(start + nodes[hole].textContent.length);
    words.replaceChildren(less.slice(0, from), make('span', 'piece in', less.slice(from, to)), less.slice(to));
    mirror.it(shape, 'wiped', step / steps);
    other.style.setProperty('--left', String(1 - step / steps));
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
  calm();
  mirror.it('hurt');
  mirror.you('proud');
  say(BEATEN[at % BEATEN.length]);
  await pause(1300);
}

// The end. What the network missed is said with its own numbers, or not at all.
function finish() {
  clear();
  where.textContent = 'All of them hold now.';
  mirror.it('amused');
  mirror.you('relieved');
  say('That’s why you have the last word.');
  told = () => {
    const missed = readings.filter(({ marks }, index) => ALL[index].way && !marks.length).length;
    const ms = readings.reduce((sum, one) => sum + one.ms, 0);
    title.textContent = network.eye ? `The AI read all ${inWords(ALL.length)} in ${timeOf(ms)}, and missed ${inWords(missed)}.` : 'You did it on your own. The AI has not read any of them.';
  };
  told();
  const dare = button('Dare somebody', 'answer', () => import('./dare.js').then(({ hideOne }) => hideOne()));
  help.replaceChildren(make('p', '', 'It reads words. You know what they mean.'), make('div', 'fixes', make('div', 'actions', button('Back to my side', 'answer main', () => leave()), dare)));
  title.focus({ preventScroll: true });
  after(2400, () => import('./dare.js').then(({ prepare }) => prepare())); // drawn while they read this
}

// ---- the turn ----

const GO = { duration: 280, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'forwards' };
const COME = { duration: 460, easing: 'cubic-bezier(0.1, 0.7, 0.25, 1)' };

let here = front;
let turns = Promise.resolve(); // one after another, however fast somebody presses

// The glass turns until only its edge can be seen, and there everything changes sides. Between two
// sheets on the same side there is nothing to turn.
export function turn(to, change) {
  turns = turns.then(async () => {
    const from = here;
    const way = (to === other) - (from === other);
    const moves = way !== 0 && !still.matches;
    const angle = (degrees) => ({ transform: `perspective(1800px) rotate${wide.matches ? 'Y' : 'X'}(${degrees * way}deg)` });
    if (from === other) { clear(); hurry(); }
    document.body.classList.toggle('turning', moves);
    const going = moves ? from.animate([angle(0), angle(90)], GO) : null;
    await going?.finished;
    here = to;
    from.classList.add('aside');
    to.classList.remove('aside');
    scrollTo(0, 0);
    change();
    going?.cancel();
    if (moves) await to.animate([angle(-90), angle(0)], COME).finished;
    document.body.classList.remove('turning');
  });
  return turns;
}

// Every way out goes through the browser's history, so that the phone's own Back is one of them.
const exits = [];
let leaving = false;
export function leave() {
  if (leaving || !exits.length) return;
  leaving = true;
  history.back();
}
addEventListener('popstate', () => { leaving = false; exits.pop()?.(); });
addEventListener('keydown', ({ key }) => { if (key === 'Escape') leave(); });

// Another bench in front of the one you are at. It ends when you are back, and everything is as you left it.
export async function visit(to, change) {
  await turns;
  const under = here;
  const focused = document.activeElement;
  const scrolled = scrollY;
  history.pushState(null, '');
  const left = new Promise((done) => { exits.push(done); });
  await turn(to, change);
  await left;
  await turn(under, () => scrollTo(0, scrolled));
  (under.contains(focused) ? focused : under.querySelector('.help')).focus({ preventScroll: true });
}

// It waits behind the page with everything in its place, and with the first rule read, so that at the
// edge there is little left to do.
const styles = new Promise((done, failed) => {
  document.head.append(Object.assign(make('link'), { rel: 'stylesheet', href: new URL('swap.css', import.meta.url).href, onload: done, onerror: failed }));
});
let drawn = null;
export function draw(loading) {
  const reader = Promise.resolve(loading).catch(() => null);
  drawn ??= styles.then(() => {
    front.after(other);
    play();
    network.ready = reader.then((eye) => { Object.assign(network, { eye, lost: !eye }); read(); told?.(); });
  });
  return drawn;
}

export async function swapPlaces(loading) {
  await draw(loading);
  await visit(other, () => {
    if (told && at < ALL.length) at += 1; // you had answered that one
    at %= ALL.length; // and after the last one it starts again
    play();
    title.focus({ preventScroll: true });
  });
}
