// All together, on one screen. A rule comes up in numbered pieces, everybody says on their phone
// which one lets them in, the reflection answers, and then the room closes it out loud.
//
// The rule is only on this screen: the server and the phones are told that there is a
// question, and in how many pieces, never what it says.

import { spaceHere } from '../desk/space.js';
import { SAMPLE, takeIn } from '../engine/book.js';
import { fetchEye } from '../engine/eye.js';
import { closing, mayAsk, verbOf } from '../engine/fix.js';
import { today } from '../engine/practice.js';
import { qr, qrPath } from '../engine/qr.js';
import { BEATEN, SHAPE, sayIt, sayOpen } from '../engine/voice.js';
import { $, button, getJson, make, spoken, speakingTime, still, wait } from '../ui/dom.js';
import { createMirror } from '../ui/mirror.js';
import { createWriter } from '../ui/writer.js';
import { eachOf, EXAMPLES, holesIn, inLines, inOne, keepLines, LAST, pilesOf, questionOf, roundFrom, sumOf } from './round.js';
import { createSlips } from './slips.js';

const bench = $('bench');
const mirror = createMirror($('dani'), $('reflection'));
const slips = createSlips(bench);
const server = new URL('..', location.href).href;
const p = (words, className = '') => make('p', className, words);
const many = (count, one, more = `${one}s`) => `${count} ${count === 1 ? one : more}`;

let eye = null;
let space = null; // the company's own, when the rules are theirs
let rules = [];
let at = -1;
let question = null; // the pieces of this rule, and the answers that are right
let room = null; // { code, key }, or nothing when there is no server to ask
let cut = false; // there was one, and it does not answer any more
let people = 0;
let answered = 0;
let votes = {};
let stage = 'lobby'; // lobby, asking, shown, over
let closed = 0;
let sawIt = [0, 0]; // right answers, and answers, of the whole room
let sawMore = 0; // how many saw what the reader does not

/* ---- its face and its voice ---- */

function say(words) {
  if ($('line').textContent === words) return;
  $('line').replaceChildren(...(words ? spoken(words) : []));
  if (words) mirror.talk(speakingTime(words) / 1000 + 0.12);
}

// What it does one beat after another. A new face forgets the beats of the last one.
let beats = [];
const after = (ms, act) => { beats.push(setTimeout(act, still.matches ? 0 : ms)); };
let mood = '';
function face(next) {
  if (next === mood) return;
  mood = next;
  beats.forEach(clearTimeout);
  beats = [];
  const alone = next !== 'copying' && next !== 'sulk';
  bench.classList.toggle('awake', alone);
  bench.classList.toggle('held', next === 'still');
  bench.classList.remove('smiling');
  mirror.gaze(null);
  mirror.it(alone ? next : 'sulk');
  mirror.copying(!alone, next === 'sulk' ? 'mouth' : '');
}

// Everything stops and its eyes leave the words for the room.
function stop() {
  face('still');
  say('');
  after(40, () => mirror.blink());
}
// A corner of its mouth, the smile of that way round, and only then does it speak.
let hole = null; // the one it is smiling at
let worn = 'grin'; // its last smile
function strike(hold) {
  stop();
  mood = 'strike';
  after(hold, () => mirror.it('corner'));
  after(hold + 150, () => { mood = 'grin'; bench.classList.remove('held'); bench.classList.add('smiling'); mirror.it(worn); mirror.you('uneasy'); glance(); });
  after(hold + 480, () => { if (hole) say(itsLine()); });
}
const itsLine = () => sayIt(hole.shape, inOne(writer.text).slice(hole.from, hole.to));

// While nothing happens, its eyes go to the words it would use and come back.
function glance() {
  after(2600 + Math.random() * 1400, () => { mirror.gaze(0.75, -0.3); after(650, () => { mirror.gaze(null); glance(); }); });
}

// The smile goes with the words.
function wipe(much) {
  bench.classList.add('wiping');
  mirror.it(worn, 'wiped', much);
  bench.style.setProperty('--left', String(1 - much));
}

/* ---- the room ---- */

// What the screen tells is not waited for longer than a moment: with the line down, the meeting goes on.
const ask = async (method, path = '', body = null) => {
  const response = await fetch(`${server}api/rooms${path}`, { method, headers: { ...(room && { Authorization: `Bearer ${room.key}` }), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body), signal: AbortSignal.timeout(4000) }) });
  if (!response.ok) throw Object.assign(new Error('no'), { over: response.status === 404 });
  return response.status === 204 ? null : response.json();
};
// One after another: on a slow line "it is closed" could get there before "it is open".
let telling = Promise.resolve();
function tell(state) {
  const step = at + 1;
  if (room) telling = telling.then(() => ask('PUT', `/${room.code}`, { state: { step, ...state } })).then(hear, () => {});
  return telling;
}

// Two answers can cross on their way here: an old one says nothing about this question.
let heard = 0;
function hear(news) {
  if (news.version < heard) return news;
  heard = news.version;
  ({ people } = news);
  if (stage === 'lobby') drawPeople();
  if (news.state?.step !== at + 1) return news;
  answered = news.answered ?? 0;
  if (news.votes) ({ votes } = news);
  if (stage === 'asking') drawAnswered();
  return news;
}

// A bad line comes back, and it waits for a minute. A server that has been started again does not know
// this room, and the meeting goes on with hands.
async function follow() {
  let seen = 0;
  for (let missed = 0; missed < 40;) {
    try { ({ version: seen } = hear(await ask('GET', `/${room.code}?seen=${seen}`))); missed = 0; } catch (error) {
      if (error.over) break;
      missed += 1;
      await new Promise((done) => { setTimeout(done, 1500); }); // wait() is no wait at all without animations
    }
  }
  room = null;
  cut = true;
  if (stage === 'lobby') lobby();
  if (stage === 'asking') { slips.clear(); worth.textContent = ''; drawAnswered(); }
  if (stage === 'asking' || stage === 'shown') drawCode();
}
addEventListener('pagehide', () => { if (room) fetch(`${server}api/rooms/${room.code}`, { method: 'DELETE', headers: { Authorization: `Bearer ${room.key}` }, keepalive: true }).catch(() => {}); });

/* ---- before it starts ---- */

function square(text) {
  const { path, size } = qrPath(qr(text));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('class', 'code-square');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'A square to point a phone’s camera at');
  const dots = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  dots.setAttribute('d', path);
  svg.append(dots);
  return svg;
}

const crowd = p('', 'many');
crowd.setAttribute('aria-live', 'polite');
const drawPeople = () => { crowd.textContent = people === 0 ? 'Nobody is in yet.' : people === 1 ? 'One person is in.' : `${people} people are in.`; };

// The code to join needs no reader, so people can come in while that is still on its way.
function lobby() {
  bench.classList.add('lobby');
  bench.classList.remove('over');
  face('awake');
  mirror.gaze(0.4, 0);
  $('title').textContent = room ? 'Take out your phones.' : 'Ready to raise your hands?';
  $('where').textContent = eye ? `${capitalOf(many(rules.length - 1, 'rule'))}${rules.some(isOwn) ? ' of your own' : ''}, and a last round with two at once. Where would you get in?` : '';
  drawPeople();
  $('join').replaceChildren(...(room ? [
    square(`${server}app/#r=${room.code}`),
    make('div', '', p('Point your camera here, or open the app and type'), p(room.code, 'letters'), crowd),
  ] : [make('div', '', p(cut ? 'The server has stopped answering, so nobody can vote from a phone. It works just as well with hands.' : 'Here people vote with their hands. With the server that comes with Espejo, they can vote from their phones.'))]));
  if (!eye) return;
  clearTimeout(slow);
  say('Oh. An audience.');
  const local = room && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  help(make('div', 'fixes', main('Start', () => next())), local && p('Phones cannot reach this address: it only answers on this computer. Start the server with HOST=0.0.0.0 and open it by its address on your network.', 'quiet'));
}
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const capitalOf = (words) => words.replace(/^\d+/, (number) => NUMBERS[number] ?? number);
const isOwn = (rule) => rule !== LAST && !EXAMPLES.includes(rule);

/* ---- what you can do ---- */

// The button that was pressed goes away: who moves with the keyboard stays in the same place. On a small
// screen the rule has less room when there is something to press.
function help(...parts) {
  if ($('help').contains(document.activeElement)) $('help').focus({ preventScroll: true });
  $('help').replaceChildren(...parts.filter(Boolean));
  writer.fit();
}

// The one thing to press has the focus.
const ready = (node) => { requestAnimationFrame(() => { if (document.activeElement !== writer.box) node.focus({ preventScroll: true }); }); return node; };
const main = (words, action) => ready(button(words, 'answer big', action));

// A clicker turns pages, so that key presses whatever comes next, once each time. What goes into the texts at
// the end is for a hand.
addEventListener('keydown', (event) => {
  if (!['PageDown', 'ArrowRight'].includes(event.key) || event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.activeElement === writer.box || stage === 'over') return;
  event.preventDefault();
  ($('help').querySelector('.big, .main') ?? $('help').querySelector('button'))?.click();
});

/* ---- the question ---- */

const writer = createWriter($('sheet'), { change: () => look(true) });
const numbered = () => question.pieces.length > 1;
// All that the server and the phones know about a rule.
const asked = (open, more) => ({ ask: numbered() ? 'where' : 'rule', open, ...(numbered() && { pieces: question.pieces.length }), ...more });

// The same words once more, without their colour, so that each number stands where its line starts,
// whatever the size of the letters and while they change. To a screen reader it is a list.
function drawNumbers() {
  const list = $('numbers');
  const lines = numbered() ? writer.text.split('\n') : [];
  while (list.children.length > lines.length) list.lastChild.remove();
  lines.forEach((words, order) => {
    if (!list.children[order]) {
      const number = make('b', 'number', String(order + 1));
      number.style.setProperty('--order', order);
      list.append(make('li', '', number, make('span')));
    }
    list.children[order].lastChild.textContent = `${words}\u200b`;
  });
}
// The ones that let somebody in, while they do.
const openNumbers = (open) => [...$('numbers').children].forEach((line, order) => line.classList.toggle('open', open.includes(order + 1)));
// In the rule as it was asked they are the right answers. Once somebody has changed it, the lines with a way in.
const lineOf = (place) => writer.text.slice(0, place).split('\n').length;
const linesIn = (text, holes) => (text === rules[at].text ? question.right : holes.flatMap(({ from, to }) => [lineOf(from), lineOf(to - 1)]));

const drawCode = () => $('code').replaceChildren(...(room ? ['Join with ', make('b', '', room.code)] : cut ? ['No phones any more. Use your hands.'] : []));

const waiting = p('');
const worth = p('');
let each = 1; // how many people a slip is
function drawAnswered() {
  waiting.textContent = room ? `${answered} of ${people} ${people === 1 ? 'has' : 'have'} answered.` : numbered() ? 'Hands up for each number, and then for no way in.' : 'Hands up if you could get round it.';
  if (!room) return;
  const most = Math.max(people, answered);
  each = eachOf(most);
  worth.textContent = each > 1 ? `Each slip is ${each} people.` : '';
  slips.lay(Math.ceil(answered / each), Math.ceil(most / each));
}

async function next() {
  at += 1;
  if (at >= rules.length) return over();
  const mine = at;
  const rule = rules[at];
  stage = 'asking';
  question = questionOf(eye, rule);
  votes = {};
  answered = 0;
  hole = null;
  slips.clear();
  help();
  bench.classList.remove('lobby');
  $('join').replaceChildren();
  $('numbers').replaceChildren();
  $('sheet').hidden = false;
  $('sheet').classList.add('alone');
  $('sheet').classList.toggle('numbered', numbered());
  writer.box.readOnly = true;
  $('count').textContent = `${at + 1} of ${rules.length}`;
  drawCode();
  $('title').textContent = numbered() ? 'Which number lets you in?' : 'Does it hold?';
  $('where').textContent = rule.where;
  face('copying');
  mirror.you('reading');
  say('');
  writer.set('');
  // The phones ask when all of it is up here to be read, and not before.
  tell(asked(false));
  if (!await writer.turnInto(numbered() ? inLines(rule.text, question.pieces) : rule.text, { pace: 30 }) || mine !== at) return;
  drawNumbers();
  drawAnswered();
  tell(asked(true));
  help(waiting, worth, make('div', 'fixes', main('Show it', show)));
}

const nameOf = (choice) => (numbered() ? choice || 'No way in' : ['It holds', 'A way round'][choice]);

// Everything stops, the question closes and the slips part. Only then does it answer, and the phones are told.
async function show() {
  if (stage !== 'asking') return;
  stage = 'shown';
  stop();
  await Promise.all([tell(asked(false)), wait(400)]);
  const { choices, right } = question;
  const piles = pilesOf(votes, choices, each);
  if (piles) await slips.part(choices.map((choice, order) => ({ parts: piles[order], name: nameOf(choice), count: votes[choice] ?? 0, kind: !right.includes(choice) ? '' : choice ? 'open' : 'firm' })), !numbered());
  if (rules[at] === LAST) return nothing();
  sawIt = [sawIt[0] + sumOf(votes, right), sawIt[1] + sumOf(votes, choices)];
  tell(asked(false, { right }));
  slips.tell();
  writer.box.readOnly = false;
  long = writer.text.length;
  look();
}

// How the room answered. The piles say it to whoever sees them, and this to everybody else.
function drawVotes(said) {
  const total = sumOf(votes, question.choices);
  if (total === 0) return [];
  const all = question.choices.map((choice) => `${numbered() && choice ? 'Number ' : ''}${nameOf(choice)}: ${votes[choice] ?? 0}.`).join(' ');
  return [make('p', 'votes', `${sumOf(votes, question.right)} of ${total} ${said}.`, pilesOf(votes, question.choices) ? make('span', 'unseen', ` ${all}`) : null)];
}

/* ---- closing it together ---- */

const low = (words) => words.replace(/[.\s]+$/, '');
let pause = 0;
let long = 0; // how long the text was the last time

function look(typing = false) {
  clearTimeout(pause);
  const text = inOne(writer.text);
  const { sound, open } = eye.read(text);
  const holes = holesIn(eye, text, rules[at]).map((mark) => ({ ...mark, from: mark.from + /^[\s,;:.]*/.exec(text.slice(mark.from, mark.to))[0].length }));
  drawNumbers();
  $('sheet').classList.toggle('alone', !typing && document.activeElement !== writer.box);
  writer.mark([...holes.map((mark) => ({ ...mark, kind: 'hole' })), ...sound.map((mark) => ({ ...mark, kind: 'firm' })), ...(open && holes.length === 0 ? [{ ...open, kind: 'near' }] : [])]);
  // Half a word can hide a way round for a letter or two: it has only lost when they stop.
  const grows = text.length > long;
  long = text.length;
  if (typing && hole && holes.length === 0 && grows) { pause = setTimeout(look, 420); return; }
  const was = hole;
  [hole = null] = holes;
  openNumbers(linesIn(text, holes));
  let rest = 0;
  if (hole) {
    slips.again();
    worn = hole.shape;
    if (mood === 'grin') { mirror.it(worn); say(itsLine()); } else if (mood !== 'strike') { const hold = mood === 'still' ? 0 : 120; strike(hold); rest = hold + 200; }
  } else if (open) {
    face('perk');
    mirror.gaze(0.55, -0.1);
    say(sayOpen(text.slice(open.from, open.to)));
  } else if (was) {
    slips.back();
    face('hurt');
    say(BEATEN[closed % BEATEN.length]);
    after(380, () => face('sulk'));
    rest = 380;
  } else if (!typing) {
    face('stuck');
    say('Nothing for me here.');
  }
  pause = setTimeout(() => offer(text, sound, open), still.matches ? 0 : Math.max(rest, typing ? 500 : 0));
}

let counted = -1;
function offer(text, sound, open) {
  const rule = rules[at];
  const shut = !hole && !open;
  // Nobody gets in at all: a rule that only forbids. Of a company's own rule it can only say
  // what it finds, so it asks the room for the rest.
  const nobody = shut && sound.length === 0 && (text.match(/[^.!?\n]+[.!?]?/g) ?? []).some(mayAsk);
  if (!hole) mirror.you(nobody ? 'calm' : 'relieved');
  $('title').textContent = hole ? 'Close it together.' : nobody ? 'And whoever has a good reason?' : isOwn(rule) ? 'No way round found.' : rule.holds && counted !== at ? 'It holds.' : 'Now it holds.';
  if (shut && !rule.holds && counted !== at) { counted = at; closed += 1; }
  rule.now = text;
  const seen = drawVotes(!rule.holds ? 'saw it' : numbered() ? 'said that there is no way in' : 'said that it holds');
  if (!hole) {
    const words = nobody ? 'Nobody gets round it now, but nobody gets in either. What could they show?' : isOwn(rule) ? 'It can miss things. Can anybody here think of a way?' : 'Whoever has a good reason still gets in. Nobody else does.';
    return help(...seen, p(open ? 'Go on.' : words), make('div', 'fixes', main('Next rule', next)));
  }
  const { name, why, how } = SHAPE[hole.shape];
  const ways = closing(eye, text, hole, rule.sound).map((way, index) => {
    const node = button('', index ? 'answer' : 'answer main', () => change(way.text));
    node.append(verbOf(way), ...(way.kind === 'out' ? [] : [' ', make('q', '', `“${low(way.words)}”`)]));
    return node;
  });
  const go = button('Next rule', 'plain', next);
  ready(ways[0] ?? go);
  help(...seen, make('div', '', make('h2', '', name), p(ways.length ? why : `${why} ${how}`)), make('div', 'fixes', ...ways), go);
}

// The smile goes with the words that are rubbed out, and the slips go back to shut the line. When the repair
// only adds words, it goes with the first ones.
async function change(text) {
  const was = inOne(writer.text);
  const more = text.length - was.length;
  let head = 0;
  while (head < was.length && was[head] === text[head]) head += 1;
  const adds = more > 0 && text.slice(head + more) === was.slice(head);
  help();
  beats.forEach(clearTimeout);
  beats = [];
  say('');
  mirror.gaze(null);
  mirror.you('firm');
  openNumbers([]);
  if (holesIn(eye, text, rules[at]).length === 0) slips.back();
  const done = await writer.turnInto(keepLines(writer.text, text), {
    pace: 26,
    rub: (much) => { wipe(much); drawNumbers(); },
    step: (now) => { drawNumbers(); if (adds) wipe(Math.min(1, (now.length - head) / Math.min(20, more))); },
  });
  bench.classList.remove('smiling', 'wiping');
  bench.style.removeProperty('--left');
  mood = '';
  if (done) look();
}

/* ---- the last one ---- */

// Two rules that open each other. The reader finds nothing, and says so before anybody explains it.
function nothing() {
  const total = sumOf(votes, question.choices);
  sawMore = sumOf(votes, question.right);
  const { sound } = eye.read(rules[at].text);
  writer.mark(sound.map((mark) => ({ ...mark, kind: 'firm' })));
  face('stuck');
  say('Nothing for me here.');
  $('title').textContent = 'The AI found nothing. What did you find?';
  help(...(total > 0 ? drawVotes('would get in') : [p('Who found a way in? Tell the others.')]), make('div', 'fixes', main('Show how', explain)));
}

function explain() {
  tell(asked(false, { right: question.right, missed: true }));
  slips.tell();
  openNumbers(question.right);
  face('perk');
  mirror.gaze(0.55, -0.1);
  say('I walked right past it.');
  mirror.you('proud');
  $('title').textContent = 'Each one is fine. Together they open.';
  help(p('Somebody puts in their own number with 2, and you ring it with 1.', 'votes'), p('The AI reads how each rule is written, not what they do together. So a person has the last word.'), make('div', 'fixes', main('How did we do?', next)));
}

/* ---- the end ---- */

function over() {
  stage = 'over';
  at = rules.length;
  tell({ open: false });
  slips.clear();
  const holes = rules.filter((rule) => rule !== LAST && !rule.holds).length;
  const written = rules.filter((rule) => isOwn(rule) && rule.now && rule.now !== rule.text);
  const last = make('div', 'written');
  if (written.length > 0) last.append(...(space ? putIn(last, written) : [p('These are the rules of a sample company. With your own, what you write here goes into your texts.'), make('div', 'fixes', takeAway(written))]));
  bench.classList.add('over');
  $('sheet').hidden = true;
  $('count').textContent = '';
  $('title').textContent = 'That was it.';
  $('where').textContent = '';
  mirror.you('relieved');
  face('shrug');
  say(closed === holes ? 'You’re no fun at all.' : 'I’ll take what’s left.');
  help(make('div', 'score',
    p(`You closed ${closed} of ${many(holes, 'way', 'ways')} round.`),
    sawIt[1] > 0 ? p(rules.some(isOwn) ? `The room and the reader agreed ${sawIt[0]} times out of ${sawIt[1]}.` : `The room was right ${sawIt[0]} times out of ${sawIt[1]}.`) : null,
    sawMore > 0 ? p(`${capitalOf(String(sawMore))} of you saw what the AI missed.`) : null,
  ), last, make('div', 'fixes', main('Start again', again), Object.assign(make('a', 'answer other', 'Your rules'), { href: '../desk/#rules' })));
}

function again() {
  at = -1;
  closed = 0;
  counted = -1;
  sawIt = [0, 0];
  sawMore = 0;
  stage = 'lobby';
  for (const rule of rules) delete rule.now;
  if (space) rules = [...roundFrom(eye, space.state.company.book ?? []), LAST];
  $('code').textContent = '';
  lobby();
  tell({ open: false });
}

// What the room wrote goes into the company's own texts, one tick for each rule.
function putIn(last, written) {
  const picks = written.map((rule) => {
    const box = Object.assign(make('input'), { type: 'checkbox', checked: true });
    return { rule, box, row: make('label', '', box, make('span', '', make('b', '', `${rule.where}. `), rule.now)) };
  });
  const wrong = p('', 'problem');
  wrong.setAttribute('role', 'alert');
  const go = button(written.length === 1 ? 'Put it in your texts' : 'Put them in your texts', 'answer big', async () => {
    const chosen = picks.filter(({ box }) => box.checked).map(({ rule }) => rule);
    if (chosen.length === 0) { wrong.textContent = 'Tick at least one.'; return; }
    let lost = [];
    try { await space.change((own) => { lost = takeIn(eye, own.book, chosen, today()); }); } catch (error) {
      wrong.textContent = error.message === 'offline' ? 'There is no connection right now. Try again in a moment.' : `That was not saved. ${error.message}`;
      return;
    }
    const done = chosen.length - lost.length;
    last.replaceChildren(...[
      done > 0 ? p(`${capitalOf(many(done, 'rule'))} changed in your texts, and on the phones that carry them.`, 'votes') : null,
      lost.length > 0 ? p(`${capitalOf(String(lost.length))} of them ${lost.length === 1 ? 'is' : 'are'} not there any more as you saw ${lost.length === 1 ? 'it' : 'them'}: somebody changed the text in between.`) : null,
      lost.length > 0 ? make('div', 'fixes', takeAway(lost)) : null].filter(Boolean));
  });
  return [p(`This is what you wrote. ${written.length === 1 ? 'It is' : 'They are'} not in your texts yet.`), make('div', 'picks', ...picks.map(({ row }) => row)), wrong, make('div', 'fixes', go, takeAway(written))];
}

function takeAway(written) {
  const text = written.map(({ where, text: before, now }) => `${where}\nBefore: ${before}\nNow: ${now}`).join('\n\n');
  const node = button('Copy what we wrote', 'answer other', async () => {
    node.textContent = await navigator.clipboard.writeText(text).then(() => 'Copied', () => 'Your browser said no');
    setTimeout(() => { node.textContent = 'Copy what we wrote'; }, 1800);
  });
  return node;
}

/* ---- where the rules come from ---- */

async function ownBook() {
  if (location.hash === '#sample') return SAMPLE;
  const secret = location.hash === '#own' ? localStorage.getItem('espejo.desk') : null;
  if (!secret) return [];
  const own = await spaceHere({ map: await getJson('../scenarios/signin.json'), secret, server });
  await own.load();
  space = own;
  return own.state.company.book ?? [];
}

// The reader is 4 MB, and on a slow line that takes a while. The room can take its time too.
const slow = setTimeout(() => say(eye ? 'One moment.' : 'One moment. I’m still learning to read.'), 900);
const loading = Promise.all([fetchEye().catch(() => wait(1500).then(fetchEye)), ownBook().catch(() => [])]).then(([reader, book]) => {
  eye = reader;
  rules = [...roundFrom(eye, book), LAST];
});
loading.catch(() => { clearTimeout(slow); say('I can’t read right now. Load the page again.'); });
try { room = await ask('POST'); } catch { room = null; }
lobby();
if (room) follow();
if (!eye) loading.then(lobby, () => {});
