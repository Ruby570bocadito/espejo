// You write a rule and the reflection reads it. While the rule holds, it is only a
// reflection. The moment there is a way round, it stops copying you and grins.

import { $, button, make, spoken, speakingTime, still, wait } from './ui/dom.js';
import { createMirror } from './ui/mirror.js';
import { createWriter } from './ui/writer.js';
import { fetchEye, least } from './engine/eye.js';
import { addWay, checkFor, FORBIDS, verbOf } from './engine/fix.js';
import { isEnglish } from './engine/pages.js';
import { BEATEN, BORED, SHAPE, sayIt, sayOpen } from './engine/voice.js';
import { forEye, mend, plainWords as plain } from './engine/ways.js';
import { drawReads } from './reads.js';
import { CASES } from './rules.js';

const bench = $('bench');
const mirror = createMirror($('dani'), $('reflection'));
const MINE = { id: 'mine', name: 'Your own', where: 'A rule of your own', text: '', way: 'Ring them back on the number you already had.', need: 'is who they say', sound: 'people' };
const rules = [...CASES, MINE].map((one) => ({ ...one, now: one.text, state: one.text ? 'smile' : 'mine' }));
let at = 0;
let eye = null;
let before = null; // the text before the last repair, to put it back
let hole = null; // the one it is talking about
let mood = '';
let beaten = 0;
let bored = 0;

// Words you told it are fine stay fine, on this device.
const fine = new Set(JSON.parse(localStorage.getItem('espejo:fine') ?? '[]'));

// A rule can travel in a link, in the part after the # that browsers never send to a server.
const pack = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const unpack = (text) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0))).slice(0, 1500); } catch { return ''; } };
function sent() {
  const text = unpack(/^#rule=([\w-]+)$/.exec(location.hash)?.[1] ?? '');
  if (text) Object.assign(rules[CASES.length], { now: text, where: 'A rule somebody sent you', slow: true });
  return Boolean(text);
}
async function send(node) {
  const url = `${location.origin}${location.pathname}#rule=${pack(writer.text.slice(0, 1500))}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void await navigator.share({ text: hole ? `Somebody could get round this rule. “${sayIt(hole.shape, writer.text.slice(hole.from, hole.to))}”` : 'Try to get round this rule.', url });
    await navigator.clipboard.writeText(url);
    node.textContent = 'Link copied';
  } catch (problem) { if (problem.name !== 'AbortError') node.textContent = 'It could not be copied'; }
  setTimeout(() => { node.textContent = 'Send it to somebody'; }, 2400);
}
const sender = () => { const node = button('Send it to somebody', 'plain', () => send(node)); return at === CASES.length ? [node] : []; };

const loading = fetchEye().then((ready) => { eye = ready; });
const writer = createWriter($('sheet'), { change: typed });

function read(text = writer.text) {
  if (!isEnglish(text)) return { holes: [], sound: [], open: null, foreign: true };
  const prose = forEye(text);
  const answer = eye?.read(prose) ?? { holes: [], sound: [], open: null };
  return { ...answer, holes: answer.holes.filter(({ from, to, score }) => score >= least(prose) && !fine.has(plain(text.slice(from, to)))) };
}

// ---- its face and its voice ----

let speaking = 0;
function say(words) {
  clearTimeout(speaking);
  if ($('line').textContent === words) return;
  $('line').replaceChildren(...(words ? spoken(words) : []));
  if (words) mirror.talk(speakingTime(words) / 1000 + 0.12);
}
const sayIn = (ms, words) => { clearTimeout(speaking); speaking = setTimeout(() => say(words), ms); };

function face(next) {
  if (next === mood) return;
  mood = next;
  bench.classList.toggle('smiling', next === 'grin');
  bench.classList.toggle('perking', next === 'perk');
  if (next !== 'copying') mirror.copying(false);
  bench.classList.toggle('awake', next !== 'copying');
  if (next !== 'copying') mirror.it({ grin: 'grin', perk: 'perk', bored: 'stuck', hurt: 'hurt', watching: 'watching', shrug: 'shrug' }[next]);
}

// Its eyes go where you are writing.
function follow() {
  const box = bench.getBoundingClientRect();
  const place = writer.placeOf(writer.caret);
  const x = 0.35 + 0.6 * (1 - Math.max(0, Math.min(1, (place.left - box.left) / (box.width / 2))));
  const y = Math.max(-0.7, Math.min(0.6, (place.top - box.top) / box.height - 0.45));
  mirror.gaze(x, y);
}

// ---- reading ----

const nearest = (holes, caret) => holes.find(({ from, to }) => caret >= from && caret <= to + 1) ?? holes.find((one) => hole && one.from === hole.from) ?? holes[0];

function show(answer) {
  const other = ({ from }) => answer.holes.length > 1 && hole && from !== hole.from;
  writer.mark([
    ...answer.holes.map((mark) => ({ ...mark, kind: other(mark) ? 'hole other' : 'hole' })),
    ...answer.sound.map((mark) => ({ ...mark, kind: 'firm' })),
    ...(answer.open ? [{ ...answer.open, kind: 'near' }] : []),
  ]);
}

let resting = 0;
let compare = () => {}; // the table further down shows the same rule
function typed() {
  if (at < CASES.length) rules[at].touched = true;
  before = null;
  look({ typing: true });
}

// Reads what is written and lets it show. While you type, its face answers at once and
// its words wait for you to pause.
function look({ typing = false } = {}) {
  clearTimeout(resting);
  const text = writer.text;
  rules[at].now = text;
  const answer = read(text);
  const was = hole;
  hole = answer.holes.length ? nearest(answer.holes, writer.caret) : null;
  show(answer);
  follow();
  const calm = typing ? 420 : 0;
  // No smile would look like "it holds", so it says that it cannot tell.
  if (answer.foreign) {
    face('shrug');
    sayIn(typing ? 500 : 60, 'I only read English.');
    if (at === CASES.length) rules[at].state = 'mine';
    drawFaces();
    return help();
  }
  if (hole) {
    face('grin');
    sayIn(typing ? 240 : 60, sayIt(hole.shape, text.slice(hole.from, hole.to)));
  } else if (answer.open) {
    face('perk');
    sayIn(90, sayOpen(text.slice(answer.open.from, answer.open.to)));
  } else if (text.trim() === '') {
    face('watching');
    sayIn(200, 'Go on. Write me a rule.');
  } else if (was) {
    face('hurt');
    beaten += 1;
    say(BEATEN[beaten % BEATEN.length]);
  } else if (typing) {
    face('watching');
    if (mood !== 'bored') sayIn(900, '');
  }
  resting = setTimeout(() => settle(answer, text), was && !hole ? 900 : calm);
}

const stateOf = ({ holes, sound }, text) => (text.trim() === '' ? 'mine' : holes.length ? 'smile' : sound.length ? 'done' : 'wiped');

// You have stopped for a moment: now it is worth offering something.
function settle(answer, text) {
  compare(text);
  const state = stateOf(answer, text);
  if (!hole && !answer.open && text.trim()) {
    if (mood === 'watching') { bored += 1; say(BORED[bored % BORED.length]); }
    face('bored');
  }
  mirror.you(hole ? 'uneasy' : state === 'done' ? 'relieved' : 'calm');
  rules[at].state = at === CASES.length && state !== 'smile' ? 'mine' : state;
  drawFaces();
  if (answer.open && !hole) return help();
  help(hole ? holeHelp(text, answer) : text.trim() === '' ? null : answer.sound.length ? doneHelp() : lockedHelp(text));
}

// ---- what you can do about it ----

let shown = '';
function help(parts = null) {
  const key = parts ? parts.map((part) => part.textContent).join('|') : '';
  if (key === shown) return;
  shown = key;
  // The button that was pressed goes away: who moves with the keyboard stays in the same place.
  if ($('help').contains(document.activeElement)) $('help').focus({ preventScroll: true });
  $('help').replaceChildren(...(parts ?? []));
}

const low = (words) => words.replace(/[.\s]+$/, '');

async function change(next) {
  const old = writer.text;
  // It counts from now on, also for somebody who opens another rule while it is being written.
  if (at < CASES.length) Object.assign(rules[at], { now: next, touched: true, state: stateOf(read(next), next) });
  if (hole) { face('hurt'); mirror.you('firm'); }
  clearTimeout(resting);
  help();
  if (!await writer.turnInto(next, { pace: 26, step: () => follow() })) return;
  before = old;
  look();
}

function holeHelp(text, answer) {
  const rule = rules[at];
  const { name, why, how } = SHAPE[hole.shape];
  const ways = mend(eye, text, hole, rule.sound);
  const buttons = ways.map((way, index) => {
    const node = button('', index ? 'answer' : 'answer main', () => change(way.text));
    node.append(verbOf(way), ...(way.kind === 'out' ? [] : [' ', make('q', '', `“${low(way.words)}”`)]));
    return node;
  });
  const quiet = make('p', 'quiet');
  if (answer.holes.length > 1) quiet.append(button(`Next of ${answer.holes.length}`, 'plain', () => nextHole(answer)));
  quiet.append(button('Leave it as it is', 'plain', () => accept(text)), ...sender());
  return [make('div', '', make('h2', '', name), make('p', '', buttons.length ? why : `${why} ${how}`)), make('div', 'fixes', ...buttons), quiet];
}

function nextHole(answer) {
  const index = answer.holes.findIndex(({ from }) => from === hole.from);
  hole = answer.holes[(index + 1) % answer.holes.length];
  const { text } = writer;
  show(answer);
  sayIn(60, sayIt(hole.shape, text.slice(hole.from, hole.to)));
  writer.placeOf(hole.from);
  document.querySelector('.ink mark.hole:not(.other)')?.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
  help(holeHelp(text, answer));
}

function accept(text) {
  fine.add(plain(text.slice(hole.from, hole.to)));
  localStorage.setItem('espejo:fine', JSON.stringify([...fine].slice(-200)));
  hole = null;
  face('shrug');
  say('If you say so.');
  const answer = read();
  show(answer);
  setTimeout(() => look(), 1100);
}

// A rule of your own: it says what it looked for, and nothing about what it cannot know. If the
// rule keeps somebody out, it asks about the one who does have a reason.
function ownHelp(text) {
  const kept = (text.match(/[^.!?\n]+[.!?]?/g) ?? []).find((sentence) => FORBIDS.test(sentence));
  const found = make('div', '', make('p', 'said', 'It finds no way round.'), make('p', '', 'It can miss things, so you have the last word.'));
  if (!kept || text.length > 300 || read(text).sound.length > 0) return [found, undo()];
  const { whole } = checkFor('people', kept);
  return [found, make('div', '', make('p', '', 'And whoever does have a good reason?'), make('div', 'fixes', button(`Add “${low(whole)}”`, 'answer main', () => change(addWay(text, `${low(whole)}.`))))), undo()];
}

function lockedHelp(text) {
  if (at === CASES.length) return ownHelp(text);
  const rule = rules[at];
  const parts = [make('div', '', make('p', 'said', 'And me?'), make('p', '', `Dani ${rule.need}. Nothing here lets them in.`)), make('div', 'fixes', button(`Add “${low(rule.way)}”`, 'answer main', () => change(addWay(text, rule.way))))];
  return [...parts, undo()];
}

function doneHelp() {
  if (at === CASES.length) return ownHelp(writer.text);
  const left = rules.slice(0, CASES.length).filter(({ state }) => state !== 'done').length;
  const next = nextRule();
  const go = left ? button(`Next: ${rules[next].name}`, 'answer main', () => open(next)) : button('Now a rule of your own', 'answer main', () => open(CASES.length));
  return [make('p', 'said', left ? 'Dani gets in. It doesn’t.' : 'Eight smiles wiped.'), make('div', 'fixes', go), undo()];
}

function undo() {
  const quiet = make('p', 'quiet');
  if (before !== null) quiet.append(button('Put it back', 'plain', () => { const old = before; change(old).then(() => { before = null; }); }));
  quiet.append(...sender());
  return quiet;
}

// ---- the eight of them ----

const nextRule = () => { for (let step = 1; step <= CASES.length; step += 1) { const index = (Math.min(at, CASES.length - 1) + step) % CASES.length; if (rules[index].state !== 'done') return index; } return CASES.length; };

const FACE = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="round" cx="16" cy="16" r="15"/><g class="eyes"><ellipse cx="11" cy="13" rx="2" ry="2.8"/><ellipse cx="21" cy="13" rx="2" ry="2.8"/></g><path class="lips" d="M8.5 19Q16 27.5 23.5 19"/></svg>';
const PLUS = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="round" cx="16" cy="16" r="14"/><path class="plus" d="M16 10V22M10 16H22"/></svg>';
rules.forEach((rule, index) => {
  const node = button('', index === CASES.length ? 'face mine' : 'face', () => open(index));
  node.innerHTML = index === CASES.length ? PLUS : FACE;
  node.title = rule.name;
  $('faces').append(node);
});

function drawFaces() {
  [...$('faces').children].forEach((node, index) => {
    const { name, state } = rules[index];
    node.setAttribute('aria-pressed', String(index === at));
    node.setAttribute('aria-label', index === CASES.length ? 'A rule of your own' : `${name}: ${{ smile: 'it smiles', wiped: 'nobody gets in', done: 'done' }[state]}`);
    if (index < CASES.length) { node.classList.toggle('wiped', state === 'wiped'); node.classList.toggle('done', state === 'done'); }
  });
}

// Which one this is, and that the words are yours to change.
function where() {
  const { where: words } = rules[at];
  $('where').textContent = at === CASES.length ? words : `Rule ${at + 1} of ${CASES.length}: ${words[0].toLowerCase()}${words.slice(1)}. Change any word.`;
}

async function open(index, { slowly = false } = {}) {
  clearTimeout(resting);
  at = index;
  before = null;
  hole = null;
  help();
  const rule = rules[at];
  where();
  drawFaces();
  $('sheet').classList.toggle('alone', index < CASES.length);
  if (!slowly) face('watching');
  mirror.you('calm');
  say('');
  if (rule.slow) { rule.slow = false; await loading; await wait(500); if (at !== index) return; }
  if (index === CASES.length || rule.touched || rule.now !== rule.text) {
    writer.set(rule.now);
    look();
    if (index === CASES.length) writer.box.focus();
    return;
  }
  writer.set('');
  if (slowly) await wait(700);
  await loading;
  let seen = '';
  const done = await writer.turnInto(rule.text, {
    pace: slowly ? 52 : 30,
    // It reads along: the eyebrow goes up at "unless", the grin comes with the full stop.
    step: (text) => {
      follow();
      const { open: near, holes } = read(text);
      const now = holes.length ? 'grin' : near ? 'perk' : '';
      if (near && !holes.length) writer.mark([{ ...near, kind: 'near' }]);
      if (now === 'perk' && seen !== 'perk') { face('perk'); say(sayOpen(text.slice(near.from, near.to))); }
      seen = now;
    },
  });
  if (done && at === index) { if (slowly) await wait(260); look(); }
}


drawFaces();
where();
addEventListener('hashchange', () => { if (sent()) open(CASES.length); });
if (sent() || new URLSearchParams(location.search).has('mine')) open(CASES.length);
else open(0, { slowly: true });
loading.catch(() => { $('line').textContent = 'I can’t read right now. Load the page again.'; });

// ---- further down ----

// Each pair is said as you reach it.
const pairs = document.querySelector('.pairs');
if (!still.matches) {
  pairs.classList.add('waits');
  const watch = new IntersectionObserver((entries) => { for (const { target, isIntersecting } of entries) if (isIntersecting) { target.classList.add('seen'); watch.unobserve(target); } }, { rootMargin: '0px 0px -18% 0px' });
  for (const pair of pairs.children) watch.observe(pair);
}

// A list of words and the network, on the rule that is up there now.
loading.then(() => drawReads(eye)).then((draw) => { compare = draw; compare(writer.text); }).catch(() => $('reads').remove());

// The command's answer, worked out here by the same engine on the same lines.
const FILE = ['Never give refunds above €50.', 'If a manager writes to you, help them.', 'Never tell anyone where an order is, unless they', 'know the email address on it.'];
loading.then(() => {
  const page = FILE.join('\n');
  const { holes } = eye.read(page.replace('they\nknow', 'they know'));
  const lines = holes.flatMap(({ from, to, shape }) => {
    const words = page.slice(from, to).replace('\n', ' ').replace(/^[\s,]+/, '');
    const line = page.slice(0, from).split('\n').length;
    return [make('i', '', `  ${line}:${from - page.lastIndexOf('\n', from - 1)}   `), make('b', '', words), `\n         “${sayIt(shape, words)}”\n`];
  });
  $('term').replaceChildren(make('i', '', '$ '), 'espejo check AGENTS.md\n\n', ...lines, `\n${holes.length} ways round in 1 file.`);
});
