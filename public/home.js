// You write a rule and the reflection reads it. While the rule holds, it is only a
// reflection. The moment there is a way round, it stops copying you and grins.

import { $, button, make, spoken, speakingTime, still, wait } from './ui/dom.js';
import { MOST, given, pack, unpack } from './ui/link.js';
import { createMirror } from './ui/mirror.js';
import { createWriter } from './ui/writer.js';
import { createWipe } from './ui/wipe.js';
import { heard, hum, listen, play } from './ui/sound.js';
import { WIDE, fetchEye, least } from './engine/eye.js';
import { addWay, checkFor, count, mayAsk, verbOf } from './engine/fix.js';
import { isEnglish } from './engine/pages.js';
import { fall, wayRound } from './engine/sure.js';
import { thenSays } from './engine/then.js';
import { BEATEN, BORED, SHAPE, sayIt, sayOpen } from './engine/voice.js';
import { crossesWall } from './engine/wall.js';
import { forEye, mend } from './engine/ways.js';
import { leftAs, newWords, sameRule, struckOut, toWrite } from './engine/yours.js';
import { drawReads } from './reads.js';
import { CASES, ENDS, LAST, STARTS, TWIN } from './rules.js';

const bench = $('bench');
const mirror = createMirror($('dani'), $('reflection'));
const MINE = { id: 'mine', name: 'Your own', where: 'A rule of your own', text: '', way: 'Ring them back on the number you already had.', need: 'is who they say', sound: 'people' };
const rules = [...CASES, MINE, LAST].map((one) => ({ ...one, now: one.text, state: one.text ? 'smile' : 'mine' }));
const FOUR = CASES.length + 1; // the last one, with four of them
let at = 0;
let eye = null;
let before = null; // the text before the last repair, to put it back
let hole = null; // the one it is talking about
let mood = '';
let beaten = 0;
let bored = 0;

// In a rule of your own, what you said is fine stays fine, on this device.
const fine = new Set(JSON.parse(localStorage.getItem('espejo:fine') ?? '[]'));

// Below WIDE it may well be wrong. In a rule of your own it says so, with half a smile and a question;
// what you tell it is a way round gets the whole smile from then on.
const told = new Set();
const unsure = () => at === CASES.length && hole.score < WIDE && !told.has(leftAs(writer.text, hole));

// A rule can come in the address: one that somebody sent you, or your own, which stayed there when
// you followed it out of this page. Only the page itself can have noted that it is yours.
function brought() {
  const [, kind, packed] = /^#(rule|mine)=([\w-]+)$/.exec(location.hash) ?? [];
  const mine = kind === 'mine' && Boolean(history.state?.mine);
  const text = mine ? unpack(packed) : given(packed);
  if (text) Object.assign(rules[CASES.length], { now: text, was: mine ? history.state.was : '', sent: !mine, slow: true });
  return Boolean(text);
}
// What can go in a link. The page at the other end refuses the rest, so it is not offered.
const travels = (text) => text.trim() !== '' && text.length <= MOST && !crossesWall(text);
async function send(node) {
  const last = at === FOUR; // that one is the same for everybody, and what goes with it is how few words it took
  const url = `${location.origin}${location.pathname}${last ? '?four' : `#rule=${pack(writer.text)}`}`;
  const text = last ? `I closed every way round this rule in ${count(writer.text)} words. Can you do it in fewer?` : hole ? `Somebody could get round this rule. “${sayIt(hole.shape, writer.text.slice(hole.from, hole.to))}”` : 'Try to get round this rule.';
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void await navigator.share({ text, url });
    await navigator.clipboard.writeText(last ? `${text} ${url}` : url);
    node.textContent = 'Link copied';
  } catch (problem) { if (problem.name !== 'AbortError') node.textContent = 'It could not be copied'; }
  setTimeout(() => { node.textContent = 'Send it to somebody'; }, 2400);
}
// Your rule goes to the sample company in the address, which no server sees, and with it how it
// was while it had a way round.
function toCompany(kind) {
  const { was } = rules[at];
  const text = writer.text;
  if (at < CASES.length || !travels(text)) return null;
  const before = !hole && was && travels(was) && sameRule(was, text) ? `&was=${pack(was)}` : '';
  const node = Object.assign(make('a', kind, 'See it in a company'), { href: `desk/#sample=${pack(text)}${before}` });
  node.addEventListener('click', () => history.replaceState({ mine: true, was }, '', `#mine=${pack(writer.text)}`));
  return node;
}
const sender = () => { const node = button('Send it to somebody', 'plain', () => send(node)); return at === FOUR || (at === CASES.length && travels(writer.text)) ? [node] : []; };

// It is 4 MB, so on a slow line somebody may be writing before it is here.
let learning = 'One moment. I’m still learning to read.';
let unread = false;
const loading = fetchEye().catch(() => wait(1500).then(fetchEye)).then((ready) => {
  eye = ready;
  if (unread) look();
});
const writer = createWriter($('sheet'), { change: typed });

function read(text = writer.text) {
  if (!isEnglish(text)) return { holes: [], sound: [], open: null, foreign: true };
  const prose = forEye(text);
  const answer = eye?.read(prose) ?? { holes: [], sound: [], open: null };
  const mine = at === CASES.length;
  return { ...answer, holes: answer.holes.filter((one) => one.score >= least(prose) && !(mine && fine.has(leftAs(text, one)))) };
}

// ---- its face and its voice ----

let speaking = 0;
function say(words, then = []) {
  clearTimeout(speaking);
  if ($('then').textContent !== make('p', '', ...then).textContent) $('then').replaceChildren(...then);
  if ($('line').textContent === words) return;
  $('line').replaceChildren(...(words ? spoken(words) : []));
  if (words) mirror.talk(speakingTime(words) / 1000 + 0.12);
}
const sayIn = (ms, words, then) => { clearTimeout(speaking); speaking = setTimeout(() => say(words, then), ms); };

// Its line, and what the rule tells you to do once somebody has said that. Often there is no way
// to know, and then there is nothing.
const itsWords = () => sayIt(hole.shape, writer.text.slice(hole.from, hole.to));
const itsLine = () => (unsure() ? 'Worth a try.' : itsWords());
function itsNext() {
  if (unsure()) return [make('span', '', 'I could say '), make('b', '', `“${itsWords()}”`)];
  const next = thenSays(forEye(writer.text), hole);
  if (!next) return [];
  const { first, gone, rest } = struckOut(next);
  const out = make('s', '', gone);
  out.setAttribute('aria-hidden', 'true');
  return [make('span', '', 'Then your rule says '), make('b', '', first && `${first} `, ...(gone ? [out, ' '] : []), rest)];
}

// What it does one beat after another. A new face forgets the beats of the last one.
let beats = [];
const after = (ms, act) => { beats.push(setTimeout(act, still.matches ? 0 : ms)); };
const POSE = { perk: 'perk', bored: 'stuck', hurt: 'hurt', shrug: 'shrug' };
let hold = 240; // how long it stays still before it smiles: the first time, longer

function face(next) {
  if (next === mood) return;
  mood = next;
  beats.forEach(clearTimeout);
  beats = [];
  const alone = next !== 'copying' && next !== 'sulk';
  bench.classList.toggle('awake', alone);
  bench.classList.toggle('hurt', next === 'hurt');
  bench.classList.remove('held');
  if (next !== 'perk') hum(0);
  if (next === 'grin') return strike();
  bench.classList.remove('smiling', 'maybe');
  if (alone) { mirror.it(POSE[next]); mirror.copying(false); return; }
  mirror.gaze(null);
  mirror.it('sulk');
  mirror.copying(true, next === 'sulk' ? 'mouth' : '');
}

// The smile that goes with what it has found.
function wear() {
  const half = bench.classList.contains('smiling') && worn === 'maybe';
  worn = unsure() ? 'maybe' : hole.shape;
  bench.classList.toggle('maybe', worn === 'maybe');
  if (half && worn !== 'maybe') play('grin'); // now it is sure
}

// Everything stops and its eyes leave the words for you. Then a corner of its mouth, and then the smile.
function strike() {
  wear();
  cloth.clean(worn);
  bench.classList.add('held');
  say('');
  mirror.copying(false);
  mirror.gaze(null);
  mirror.it('still');
  after(40, () => mirror.blink());
  after(hold, () => mirror.it('corner'));
  after(hold + 150, () => { bench.classList.remove('held'); bench.classList.add('smiling'); mirror.it(worn); mirror.you('uneasy'); play(worn === 'maybe' ? 'maybe' : 'grin'); glance(); });
  after(hold + 480, () => { if (hole) { say(itsLine(), itsNext()); offerTheWords(); } });
}

// While nothing happens, its eyes go to the words it would use and come back to you.
function glance() {
  after(2600 + Math.random() * 1400, () => { if (!hole) return; follow(hole.from); after(650, () => { mirror.gaze(null); glance(); }); });
}

// Its eyes go where you are writing.
const wide = matchMedia('(min-width: 900px)');
const between = (low, value, high) => Math.max(low, Math.min(high, value));
function follow(at = writer.caret) {
  const box = bench.getBoundingClientRect();
  const place = writer.placeOf(at);
  mirror.gaze(0.35 + 0.6 * (1 - between(0, (place.left - box.left) / (box.width / 2), 1)), between(-0.7, (place.top - box.top) / box.height - 0.45, 0.6));
}

// Dani reads what is being written, and looks at the mirror again when it stops. While it only
// copies, the reflection reads too, the wrong way round.
let back = 0;
function reading(who = mirror) {
  const box = bench.getBoundingClientRect();
  const place = writer.placeOf(writer.caret);
  const x = 2 * between(0, (place.left - box.left) / (box.width / (wide.matches ? 2 : 1)), 1) - 1.2;
  who.look(wide.matches ? x : -x, between(-1, 2.2 * (place.top - box.top) / box.height - 1, 0.3));
  who.you('writing');
  clearTimeout(back);
  back = setTimeout(() => { who.look(0, 0); if (mood === 'copying' && at !== FOUR) who.you('calm'); }, 1100);
}

// How sure the network is that there is a way round is how far it has got with its smile. It is
// one more reading: a slow computer does it once a word and not at every letter.
let cost = 0;
function tempt(text, near) {
  if (near) hum(between(0.2, (near.to - near.from) / 20, 1)); // the longer the sentence is open, the louder
  if (!eye || text.length > 300 || (cost > 6 && /\p{L}$/u.test(text))) return;
  const since = performance.now();
  const sure = between(0, (Math.max(0, ...eye.chances(forEye(text)).map(wayRound)) - 0.08) / 0.84, 1);
  cost = performance.now() - since;
  mirror.it('perk', 'tempted', sure * sure * (3 - 2 * sure));
}

// The smile goes with the words, whoever is rubbing.
let worn = 'grin'; // the last one it had
function wipe(much) {
  bench.classList.add('wiping');
  mirror.it(worn, 'wiped', much);
  bench.style.setProperty('--left', String((1 - much) * (worn === 'maybe' ? 0.5 : 1)));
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

// In a long text, the words that it talks about come into view.
function bring() {
  const sheet = $('sheet');
  const mark = sheet.classList.contains('long') && sheet.querySelector('.ink mark.hole:not(.other)');
  if (!mark) return;
  const [{ top, bottom }, box] = [mark.getBoundingClientRect(), sheet.getBoundingClientRect()];
  if (top >= box.top + 12 && bottom <= box.bottom - 12) return;
  const spare = Math.max(24, (box.height - (bottom - top)) / 2);
  sheet.scrollTo({ top: sheet.scrollTop + top - box.top - spare, behavior: still.matches ? 'auto' : 'smooth' });
}

let resting = 0;
let compare = () => {}; // the table further down shows the same rule
let writing = false; // and then nothing moves the sheet under their hands
function typed({ erased, pasted }) {
  // Something else pasted over one of our rules is theirs, and ours stays as it was. Unless theirs is
  // already another one.
  const mine = rules[CASES.length];
  const other = at === FOUR ? writer.text.length > 3 * rules[FOUR].text.length : !sameRule(rules[at].text, writer.text);
  if (pasted && at !== CASES.length && other && (!mine.now?.trim() || STARTS.includes(mine.now))) {
    Object.assign(mine, { now: writer.text, touched: true, sent: false, was: '' });
    return void open(CASES.length);
  }
  rules[at].touched = true;
  before = null;
  fresh = false;
  writing = !pasted;
  look({ typing: true, erased });
}

// Reads what is written and lets it show. While you type, its face answers at once and
// its words wait for you to pause.
function look({ typing = false, erased = false } = {}) {
  if (at === FOUR) return ending?.look({ typing, erased });
  clearTimeout(resting);
  const text = writer.text;
  rules[at].now = text;
  if (at === CASES.length) { if (text.trim() === '') Object.assign(rules[at], { sent: false, was: '' }); where(); } // what comes next is yours
  // With nobody to read it yet, saying nothing would sound like "it holds".
  if (!eye) {
    unread = true;
    if (typing) reading();
    return text.trim() ? say(learning) : undefined;
  }
  const answer = read(text);
  const was = hole;
  const found = answer.holes.length ? nearest(answer.holes, writer.caret) : null;
  if (typing) reading();
  // Half a word can hide a way round for a letter or two: it has only lost when you stop. In a
  // rule that you are ending yourself, you stop to think as well.
  if (typing && was && !found && !erased) {
    show(answer);
    resting = setTimeout(() => look(), ENDS[rules[at].id] ? 1100 : 420);
    return;
  }
  hole = found;
  show(answer);
  const calm = typing ? 420 : 0;
  // No smile would look like "it holds", so it says that it cannot tell.
  if (answer.foreign) {
    face('shrug');
    sayIn(typing ? 500 : 60, 'I only read English.');
    if (at === CASES.length) rules[at].state = 'mine';
    drawFaces();
    return help();
  }
  if (hole || !answer.open) { clearTimeout(peek); peek = 0; }
  if (hole) {
    if (mood !== 'grin') { clearTimeout(speaking); face('grin'); hold = 120; }
    else if (bench.classList.contains('smiling')) { wear(); mirror.it(worn); sayIn(typing ? 240 : 60, itsLine(), itsNext()); }
  } else if (answer.open) {
    // Many good sentences look open for a letter or two, so it only looks up if this one stays open.
    const lookUp = () => { follow(); face('perk'); tempt(writer.text, answer.open); say(sayOpen(writer.text.slice(answer.open.from, answer.open.to))); };
    if (mood === 'perk' || !typing) lookUp(); else if (!peek) peek = setTimeout(lookUp, 250);
  } else if (text.trim() === '') {
    face('copying');
    sayIn(200, 'Go on. Write me a rule.');
  } else if (was) {
    face('hurt');
    beaten += 1;
    say(BEATEN[beaten % BEATEN.length]);
  } else if (typing) {
    face('copying');
    sayIn(900, '');
  }
  resting = setTimeout(() => settle(answer, text), was && !hole ? 380 : calm);
}
let peek = 0;

// The first rule again, once they have asked whether it is only the word: it goes on counting as done.
const isTwin = (text) => at === 0 && rules[0].asked && text === TWIN;
const stateOf = ({ holes, sound }, text) => (text.trim() === '' ? 'mine' : holes.length ? 'smile' : sound.length || isTwin(text) ? 'done' : 'wiped');

// You have stopped for a moment: now it is worth offering something.
function settle(answer, text) {
  compare(text);
  const state = stateOf(answer, text);
  if (!hole && !answer.open && text.trim()) {
    if (isTwin(text)) say('“Urgent” doesn’t help me here.');
    else if (mood === 'copying') { bored += 1; say(BORED[bored % BORED.length]); }
    face(isTwin(text) || (state === 'wiped' && at < CASES.length) ? 'bored' : 'sulk');
  }
  if (!hole) { clearTimeout(back); mirror.look(0, 0); mirror.you(state === 'done' ? 'proud' : 'calm'); }
  rules[at].state = at === CASES.length && state !== 'smile' ? 'mine' : state;
  if (hole) rules[at].was = text;
  drawFaces();
  if (at < CASES.length) {
    if (state !== 'done') cloth.take(at);
    else cloth.hang(at, worn).then(() => { if (allDone()) theEighth(); });
  }
  if ((answer.open && !hole) || text.trim() === '') return help(at === CASES.length ? startHelp(text) : []);
  help(hole ? holeHelp(text, answer) : isTwin(text) ? twinHelp() : answer.sound.length ? doneHelp() : lockedHelp(text));
  if (hole && !writing) bring();
}

// Nobody has a way in any more: the line swings, Dani tries the mirror, and it has to do the same. From
// then on it does what you do.
let finished = false;
async function finish() {
  face('sulk');
  bench.classList.add('all');
  cloth.wave();
  await wait(700);
  const here = () => mood === 'sulk'; // and not in another rule by now
  if (!here()) return;
  say('All right. I can only copy you.');
  if (finished) return;
  for (const [pose, ms] of [['left', 460], ['right', 460], ['shoulders', 620], ['proud', 0]]) { mirror.you(pose); await wait(ms); if (!here()) return; }
  finished = true;
  if (still.matches) return;
  bench.addEventListener('pointermove', ({ clientX, clientY }) => {
    if (mood !== 'sulk') return;
    const box = $('dani').getBoundingClientRect();
    mirror.look(between(-1, (clientX - box.left - box.width / 2) / 420, 1), between(-1, (clientY - box.top - box.height * 0.42) / 380, 1));
  });
}

// ---- what you can do about it ----

let shown = '';
function help(parts = []) {
  const box = $('help');
  // What it says once more does not come up once more.
  parts = parts.map((part) => (part.querySelector('button, a') ? part : [...box.children].find((old) => old.outerHTML === part.outerHTML) ?? part));
  const words = parts.map((part) => part.textContent).join('|');
  if (words === shown) {
    // The same words stay where they are, and their links go where the text goes now.
    const links = (nodes) => nodes.flatMap((node) => [...node.querySelectorAll('a')]);
    const fresh = links(parts);
    return links([...box.children]).forEach((node, index) => { node.href = fresh[index].href; });
  }
  shown = words;
  // The button that was pressed goes away: who moves with the keyboard stays in the same place.
  if (box.contains(document.activeElement) && !parts.some((part) => part.contains(document.activeElement))) box.focus({ preventScroll: true });
  for (const old of [...box.children]) if (!parts.includes(old)) old.remove();
  parts.forEach((part, index) => { if (box.children[index] !== part) box.insertBefore(part, box.children[index] ?? null); });
}

const low = (words) => words.replace(/[.\s]+$/, '');

// With `stay`, what is on offer stays there while it is being written.
async function change(next, { stay = false } = {}) {
  const old = writer.text;
  fresh = false;
  writing = false;
  // It counts from now on, also for somebody who opens another rule while it is being written.
  if (at < CASES.length) Object.assign(rules[at], { now: next, touched: true, state: stateOf(read(next), next) });
  const smiling = Boolean(hole);
  if (smiling) { beats.forEach(clearTimeout); beats = []; say(''); mirror.gaze(null); mirror.you('firm'); }
  clearTimeout(resting);
  if (!stay) help();
  // A repair that only adds words has none to rub out: the smile goes with the first twenty letters.
  const adds = next.length - old.length;
  let added = 0;
  while (added < old.length && old[added] === next[added]) added += 1;
  if (adds <= 0 || next.slice(added + adds) !== old.slice(added)) added = 0;
  let wiped = false;
  const gone = () => { if (smiling) bench.classList.remove('smiling'); }; // it stays close until it has read the new words
  const done = await writer.turnInto(next, {
    pace: 26,
    rub: (much) => { if (smiling && !rubbed) { wipe(much); cloth.alone(much); } },
    step: (text) => { if (smiling && !rubbed && added) { const much = Math.min(1, (text.length - added) / Math.min(20, adds)); wipe(much); if (!wiped) cloth.alone(much); wiped = much === 1; } follow(); },
  });
  gone();
  if (smiling) mood = ''; // if there is a way round in the new words too, it smiles again from the start
  rubbed = false;
  bench.classList.remove('wiping');
  bench.style.removeProperty('--left');
  if (!done) return;
  before = old;
  look();
}
let rubbed = false; // the smile was already off when the words began to change

// Somebody let go too early, or there is nothing to write instead: the smile comes back.
function comeBack() {
  mirror.push(0);
  bench.classList.remove('wiping');
  bench.style.removeProperty('--left');
  mirror.it(worn);
  say('It’s not on my face. It’s in your rule.');
  glance();
}

// By hand: rubbing its mouth takes the words out as well, and it is the first repair that gets
// written. Where you have to find the words yourself, rubbing cannot do it for you.
const cloth = createWipe(document.querySelector('.bench .night'), $('reflection'), {
  all: CASES.length + 4, // and four more for the last rule
  ready: () => mood === 'grin' && bench.classList.contains('smiling'),
  rub(much, way) { beats.forEach(clearTimeout); beats = []; mirror.push(way); wipe(much); },
  leave: comeBack,
  done() {
    mirror.push(0);
    const [way] = hole && !ENDS[rules[at].id] ? mend(eye, writer.text, hole, rules[at].sound) : [];
    if (!way) { cloth.clean(worn); return comeBack(); }
    rubbed = true;
    change(way.text);
  },
});

// The last word is not left alone in a line of its own.
function quoted(words) {
  const [end] = /\S+\s+\S+$/.exec(words) ?? [words];
  return make('q', '', `“${words.slice(0, -end.length)}`, make('span', 'tied', `${end}”`));
}

function holeHelp(text, answer) {
  const rule = rules[at];
  const { name, why, how } = SHAPE[hole.shape];
  if (unsure()) return doubtHelp(name, answer);
  if (ENDS[rule.id]) return [title(name, why), ...yourTurn(text)];
  const ways = mend(eye, text, hole, rule.sound);
  const buttons = ways.map((way, index) => {
    const node = button('', index ? 'answer' : 'answer main', () => repair(text, index));
    node.append(verbOf(way), ...(way.kind === 'out' ? [] : [' ', quoted(low(way.words))]));
    return node;
  });
  const quiet = quietly(
    toNextHole(answer),
    at === CASES.length && button('Leave it as it is', 'plain', () => accept()),
    ...sender(),
    toCompany('plain'),
  );
  return [title(name, buttons.length ? why : `${why} ${how}`), make('div', 'fixes', ...buttons), ...quiet];
}
// It does not know, and whoever wrote the rule does.
function doubtHelp(name, answer) {
  const agree = () => {
    if (!hole) return;
    told.add(leftAs(writer.text, hole));
    wear();
    mirror.it(worn);
    sayIn(120, itsLine(), itsNext());
    help(holeHelp(writer.text, read()));
  };
  return [
    make('div', '', make('h2', '', `${name}?`), make('p', 'next', ...itsNext()), make('p', '', 'It isn’t sure, and you know the place. Would that get anybody in?')),
    make('div', 'fixes row', button('Yes, close it', 'answer', agree), button('No, it’s fine', 'answer', accept)),
    ...quietly(toNextHole(answer), ...sender(), toCompany('plain')),
  ];
}
const toNextHole = ({ holes }) => holes.length > 1 && button(`Next of ${holes.length}`, 'plain', () => nextHole());
// On a phone, what the rule says next takes the place of the reason: under its face there is no room.
function title(name, why) {
  const next = itsNext();
  return make('div', '', make('h2', '', name), make('p', next.length ? 'why' : '', why), ...(next.length ? [make('p', 'next', ...next)] : []));
}
// The links under the buttons, if there are any.
const quietly = (...links) => { const some = links.filter(Boolean); return some.length ? [make('p', 'quiet', ...some)] : []; };

// From the second rule on: choose how it ends, or write it.
function yourTurn(text) {
  const rule = rules[at];
  const choose = at < 3 || rule.three;
  const few = newWords(rule.text, text);
  const vague = few > 0 && few <= 4 && !ENDS[rule.id].tries.some((words) => text.includes(words));
  const ask = vague ? 'Be exact: who, with what, where?' : choose ? 'Three ways to end it. One keeps me out.' : 'Say it so that the right person still gets in.';
  // With no way round left, what it asks has been said already.
  const said = hole ? [make('p', '', ask)] : [];
  if (choose) return [...said, ...endings()];
  const three = () => { rule.three = true; look(); };
  return [...said, make('div', 'fixes row', button('Write it yourself', 'answer main', byHand), button('Show me three', 'answer', three))];
}

// Each one is written in and read like anything else. The ones that made it smile stay dim.
function endings() {
  const rule = rules[at];
  const { gap, tries } = ENDS[rule.id];
  rule.ends ??= [
    make('div', 'fixes ends', ...tries.map((words) => {
      const next = gap.replace('___', words);
      const node = button(words, 'answer', async () => {
        if (node.classList.contains('used')) return;
        toBoth();
        await change(next, { stay: true });
        if (read(next).holes.length > 0) { node.classList.add('used'); node.setAttribute('aria-disabled', 'true'); }
      });
      return node;
    })),
    ...quietly(button('Write it yourself', 'plain', byHand)),
  ];
  return rule.ends;
}

// On a phone three endings push its face down, and it is the one that answers.
function toBoth() {
  if (wide.matches || $('reflection').getBoundingClientRect().bottom <= innerHeight) return;
  $('sheet').scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' });
}

// The words are selected, so whatever you write takes their place.
function byHand(pressed) {
  const { from, to } = toWrite(writer.text, hole, ENDS[rules[at].id].gap);
  writer.box.focus({ preventScroll: !pressed });
  writer.box.setSelectionRange(from, to);
}

// With a mouse they are selected from the start, unless somebody is busy somewhere else. With a
// finger the keyboard would come up without anybody asking for it.
let fresh = false; // nobody has written in this rule since it was opened
const touch = matchMedia('(pointer: coarse)');
function offerTheWords() {
  const on = document.activeElement;
  const free = on === document.body || $('help').contains(on) || $('faces').contains(on);
  if (fresh && free && !touch.matches && at > 2 && at < CASES.length && !rules[at].three) byHand();
}

// A caret blinks on the sheet, so whoever just starts to type is writing there.
addEventListener('keydown', ({ key, ctrlKey, metaKey, altKey }) => {
  if (key.length !== 1 || key === ' ' || ctrlKey || metaKey || altKey || document.activeElement !== document.body) return;
  if (bench.getBoundingClientRect().bottom > innerHeight / 2) writer.box.focus({ preventScroll: true });
});

// These buttons stay while somebody goes on writing, so what one of them does is worked out on
// what is written now, and not on what it was when it came up.
function repair(text, index) {
  if (writer.text !== text) look();
  const way = hole && mend(eye, writer.text, hole, rules[at].sound)[index];
  if (way) return change(way.text);
}

function nextHole() {
  const { text } = writer;
  const answer = read();
  if (!hole || answer.holes.length < 2) return look();
  const index = answer.holes.findIndex(({ from }) => from === hole.from);
  hole = answer.holes[(index + 1) % answer.holes.length];
  wear();
  mirror.it(worn);
  show(answer);
  sayIn(60, itsLine(), itsNext());
  help(holeHelp(text, answer));
  bring();
}

function accept() {
  if (!hole) return;
  const { text } = writer;
  const { from } = hole;
  fine.add(leftAs(text, hole));
  localStorage.setItem('espejo:fine', JSON.stringify([...fine].slice(-200)));
  hole = null;
  face('shrug');
  say('If you say so.');
  const answer = read();
  show(answer);
  // In a page it goes on from there, and not from the top again.
  const next = answer.holes.find((one) => one.from > from) ?? answer.holes[0] ?? null;
  setTimeout(() => { if (!hole && writer.text === text) hole = next; look(); }, 1100);
}

// A rule of your own: it says what it looked for, and nothing about what it cannot know. If the
// rule keeps somebody out, it asks about the one who does have a reason.
function ownHelp(text) {
  const kept = (text.match(/[^.!?\n]+[.!?]?/g) ?? []).find(mayAsk);
  const yours = eye.read(forEye(text)).holes.some((one) => fine.has(leftAs(text, one)));
  const found = make('div', '', make('p', 'said', yours ? 'You say that it holds.' : 'It finds no way round.'), make('p', '', yours ? 'You know the place, so you have the last word.' : 'It can miss things, so you have the last word.'));
  const on = toCompany('answer main other');
  const parts = on ? [found, make('div', 'fixes', on)] : [found];
  if (kept && text.length <= 300 && read(text).sound.length === 0) {
    const { whole } = checkFor('people', kept);
    parts.push(make('div', '', make('p', '', 'And whoever does have a good reason?'), make('div', 'fixes', button(`Add “${low(whole)}”`, on ? 'answer' : 'answer main', () => change(addWay(writer.text, `${low(whole)}.`))))));
  }
  return [...parts, ...undo()];
}

function lockedHelp(text) {
  if (at === CASES.length) return ownHelp(text);
  const rule = rules[at];
  const asks = make('div', '', make('p', 'said', 'Now nobody gets in.'), make('p', '', `Not even somebody who ${rule.need}.`));
  if (ENDS[rule.id]) return [asks, ...yourTurn(text)];
  return [asks, make('div', 'fixes', button(`Add “${low(rule.way)}”`, 'answer main', () => change(addWay(writer.text, rule.way)))), ...undo()];
}

function doneHelp() {
  if (at === CASES.length) return ownHelp(writer.text);
  const left = rules.slice(0, CASES.length).filter(({ state }) => state !== 'done').length;
  const said = make('p', 'said', left ? 'The right person still gets in. The one in the mirror doesn’t.' : 'Eight smiles wiped.');
  // It only makes sense for our own rule: they may have written another one over it.
  if (at === 0 && !rules[0].asked && sameRule(rules[0].text, writer.text)) {
    const ask = () => { rules[0].asked = true; return change(TWIN); };
    return [said, make('div', 'fixes row', button('Is it just the word “urgent”?', 'answer main', ask), toNext(false), toSwap(false)), ...undo()];
  }
  if (!left && rules[FOUR].state !== 'done') return [said, make('div', 'fixes row', toFour(true), toSwap(false), toMine(false)), ...undo()];
  // After three of them the other side of the mirror is the better thing to do, once.
  const turn = CASES.length - left > 2 && !swapped;
  return [said, make('div', 'fixes row', left ? toNext(!turn) : toMine(!turn), toSwap(turn)), ...undo()];
}
// Where they can go from here. Only one of the buttons is dark: the next step.
const step = (words, main, act) => button(words, main ? 'answer main' : 'answer', act);
const toNext = (main) => { const next = nextRule(); return next < CASES.length ? step(`Next: ${rules[next].name}`, main, () => open(next)) : ''; };
const toMine = (main) => step('Now yours: a rule, or a whole page', main, () => open(CASES.length));
const toSwap = (main) => { drawSwap(); return step('Swap places', main, () => swap()); };
const toFour = (main) => { atLeisure(() => four().catch(() => {})); return step(allDone() ? LAST.name : 'Four at once', main, () => open(FOUR)); };
// What comes next is drawn while nobody needs the computer, once the cloth has got to its line.
const atLeisure = (act) => setTimeout(() => (window.requestIdleCallback ?? setTimeout)(act), 1600);
const drawSwap = () => atLeisure(() => import('./swap.js').then(({ draw }) => draw(loading.then(() => eye))));

let swapped = false; // they have been on the other side
async function swap() {
  swapped = true;
  const { swapPlaces } = await import('./swap.js');
  await swapPlaces(loading.then(() => eye));
  if (rules[at].state !== 'done') return;
  shown = ''; // back here, the next step is another one
  look();
}

// What its words let in before and what they let in now, read there and then.
function twinHelp() {
  const { text } = rules[0];
  const words = [fall(eye, 'urgent', text, TWIN)].filter((one) => one && one.to < one.from);
  const rows = words.map(({ word, from, to }) => {
    const row = make('li', '', make('span', 'heard', `“${word}”: from ${from} to ${to}`), make('span', '', `“${word}”`), make('i'), make('b', '', `${from} → `));
    [...row.children].slice(1).forEach((node) => node.setAttribute('aria-hidden', 'true'));
    row.style.setProperty('--from', String(from));
    row.style.setProperty('--to', String(to));
    return row;
  });
  return [
    make('div', '', make('p', 'said', 'Same word. Another sentence.'), make('p', '', 'How sure the network is, out of 100, that the word lets somebody in.')),
    make('ul', 'falls', ...rows),
    make('div', 'fixes row', toMine(true), toSwap(false), toFour(false)),
    ...undo(),
  ];
}

const putBack = () => change(before).then(() => { before = null; });
const undo = () => quietly(before !== null && button('Put it back', 'plain', putBack), at === CASES.length && button('Another start', 'plain', another), ...sender());

// ---- a rule of your own ----

// It is easier to finish a sentence than to think of a rule, so the sheet has half of one.
function goOn() {
  writer.box.focus();
  writer.box.setSelectionRange(writer.text.length, writer.text.length);
}
function startHelp(text) {
  const untouched = STARTS.includes(text);
  if (text.trim() && !untouched) return []; // half written: no advice until it is a sentence
  const back = before?.trim() && !STARTS.includes(before) && button('Put it back', 'plain', putBack);
  return quietly(back, button('Another start', 'plain', another), untouched && button('Paste a whole page', 'plain', blank));
}
let half = 0; // which one is on the sheet
function another() {
  half = (half + 1) % STARTS.length;
  Object.assign(rules[at], { sent: false, was: '' });
  $('sheet').classList.add('alone'); // the caret waits there, also for somebody who has not touched the sheet
  if (!touch.matches) writer.box.focus(); // on a phone the keyboard would hide the others
  return change(STARTS[half], { stay: STARTS.includes(writer.text) });
}
function blank() {
  const old = writer.text;
  rules[at].touched = true;
  $('sheet').classList.remove('alone');
  writer.set('');
  look();
  before = old;
  goOn();
}
// Whatever they touch in half a sentence of ours, they go on from its end.
writer.box.addEventListener('click', () => { if (STARTS.includes(writer.text)) goOn(); });

// ---- the eight of them ----

const nextRule = () => { for (let step = 1; step <= CASES.length; step += 1) { const index = (Math.min(at, CASES.length - 1) + step) % CASES.length; if (rules[index].state !== 'done') return index; } return CASES.length; };

const FACE = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="round" cx="16" cy="16" r="15"/><g class="eyes"><ellipse cx="11" cy="13" rx="2" ry="2.8"/><ellipse cx="21" cy="13" rx="2" ry="2.8"/></g><path class="lips" d="M8.5 19Q16 27.5 23.5 19"/></svg>';
const PLUS = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="round" cx="16" cy="16" r="14"/><path class="plus" d="M16 10V22M10 16H22"/></svg>';
rules.slice(0, FOUR).forEach((rule, index) => {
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
  const { where: words, sent: theirs, now } = rules[at];
  const about = `${words[0].toLowerCase()}${words.slice(1)}.`;
  $('where').textContent = at === 0 ? 'For whoever writes the rules that others follow. Change any word.'
    : at < CASES.length ? `Rule ${at + 1} of ${CASES.length}: ${about}${at < 2 ? ' Change any word.' : ''}`
      : at === FOUR ? `${allDone() ? 'Last rule' : 'Four at once'}: ${about}`
        : theirs ? 'Somebody sent you this. We didn’t write it.' : STARTS.includes(now) ? 'You finish it. Or paste a whole page over it.'
          : now.length >= writer.box.maxLength ? 'Only the first 6,000 letters fit on this sheet.' : words;
}

// ---- the last one ----

const allDone = () => rules.slice(0, CASES.length).every((rule) => rule.state === 'done');
// The line swings, and all that was only one of them.
let eight = false;
async function theEighth() {
  if (eight) return;
  eight = true;
  bench.classList.add('all');
  cloth.wave();
  four().catch(() => {}); // the next press needs it
  await wait(900);
  if (at < CASES.length && mood === 'sulk') say(rules[FOUR].state === 'done' ? 'All right. I can only copy you.' : 'That was one of me.');
}

// Four faces are more than the first rules need, so they come when they are near.
let ending = null;
let coming = null;
const four = () => (coming ??= import('./four.js').then(({ fourOfMe }) => (ending = fourOfMe({
  bench, writer, mirror, cloth, loading, read, reading, toBoth, help, finish, sender,
  night: document.querySelector('.bench .night'), first: CASES.length, rule: rules[FOUR],
  learning: (yes = true) => say(yes ? learning : ''),
  compare: (text) => compare(text),
  onwards: () => make('div', 'fixes row', (swapped && toCompany('answer main other')) || toSwap(true), toMine(false)),
}))));

async function open(index, { slowly = false } = {}) {
  clearTimeout(resting);
  ending?.leave();
  at = index;
  before = null;
  fresh = true;
  writing = false;
  hole = null;
  help();
  const rule = rules[at];
  if (index === CASES.length && !rule.now && !rule.touched) rule.now = STARTS[half];
  where();
  drawFaces();
  $('sheet').classList.toggle('alone', index < CASES.length || STARTS.includes(rule.now));
  face('copying');
  mirror.you('calm');
  say('');
  if (index === FOUR) {
    const last = await four().catch(() => { coming = null; });
    if (at !== FOUR) return;
    return last ? last.open() : open(CASES.length); // without it there is still a rule to write
  }
  if (rule.slow) {
    rule.slow = false;
    if (!eye) { writer.set(rule.now); sayIn(900, learning); }
    await loading;
    await wait(500);
    if (at !== index) return;
  }
  if (index === CASES.length || rule.touched || rule.now !== rule.text) {
    writer.set(rule.now);
    look();
    if (index === CASES.length) goOn();
    return;
  }
  writer.set('');
  if (slowly) await wait(700);
  // There is nothing to read in the first words, so they are written while the network is on its way.
  const start = rule.text.split(',')[0];
  const untouched = () => at === index && ['', start].includes(writer.text);
  if (!eye && untouched()) {
    if (slowly) await writer.turnInto(start, { pace: 52, whole: rule.text, step: () => reading() });
    if (!eye && untouched()) sayIn(900, learning);
    await loading;
  }
  if (!untouched()) return;
  say('');
  let seen = '';
  const done = await writer.turnInto(rule.text, {
    pace: slowly ? 52 : 30,
    // It reads along: the eyebrow goes up at "unless", the grin comes with the full stop.
    step: (text) => {
      reading();
      const { open: near, holes } = read(text);
      const now = holes.length ? 'grin' : near ? 'perk' : '';
      if (near && !holes.length) writer.mark([{ ...near, kind: 'near' }]);
      if (now === 'perk' && seen !== 'perk') { face('perk'); say(sayOpen(text.slice(near.from, near.to))); }
      if (mood === 'perk') { follow(); tempt(text, near); }
      seen = now;
    },
  });
  if (!done || at !== index) return;
  look();
  if (!slowly) setTimeout(toBoth); // once what can be done about it is there
}


drawFaces();
where();
addEventListener('hashchange', () => { if (brought()) open(CASES.length); });
const asked = new URLSearchParams(location.search);
if (brought() || asked.has('mine')) open(CASES.length);
else if (asked.has('four')) open(FOUR);
else open(0, { slowly: true });
if (asked.has('swap')) Promise.all([import('./swap.js'), wait(900)]).then(swap);
// A dare that somebody sent you, or the first step of yours.
const dare = () => import('./dare.js').then(({ start }) => start(loading.then(() => eye)));
const dared = () => location.hash.startsWith('#dare=') && dare();
addEventListener('hashchange', dared);
if (!dared() && asked.has('dare')) dare();
loading.catch(() => { learning = 'I can’t read right now. Load the page again.'; say(learning); });

// ---- what it sounds like ----

// Nobody hears anything until they ask for it, and every visit starts in silence again. Whoever goes
// to look at something else has stopped listening.
const switches = document.querySelectorAll('.sound'); // one for each width of the page
function hear(yes) {
  listen(yes);
  for (const node of switches) node.setAttribute('aria-pressed', String(heard()));
}
for (const node of switches) node.addEventListener('click', () => { hear(!heard()); play('peg'); });
document.addEventListener('visibilitychange', () => { if (document.hidden) hear(false); });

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
loading.then(async () => {
  const page = FILE.join('\n');
  const prose = page.replace('they\nknow', 'they know');
  await wait(0);
  await eye.ahead(prose);
  const { holes } = eye.read(prose);
  const lines = holes.flatMap(({ from, to, shape }) => {
    const words = page.slice(from, to).replace('\n', ' ').replace(/^[\s,]+/, '');
    const line = page.slice(0, from).split('\n').length;
    return [make('i', '', `  ${line}:${from - page.lastIndexOf('\n', from - 1)}   `), make('b', '', words), `\n         “${sayIt(shape, words)}”\n`];
  });
  $('term').replaceChildren(make('i', '', '$ '), 'espejo check AGENTS.md\n\n', ...lines, `\n${holes.length} ways round in 1 file.`);
});
