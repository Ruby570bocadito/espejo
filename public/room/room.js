// All together, on one screen. A rule comes up, everybody says on their phone whether it
// holds, the reflection answers, and then the room closes it out loud.
//
// The rule is only on this screen: the server and the phones are told that there is a
// question, never what it says.

import { spaceHere } from '../desk/space.js';
import { SAMPLE, takeIn } from '../engine/book.js';
import { fetchEye } from '../engine/eye.js';
import { closing, FORBIDS, verbOf } from '../engine/fix.js';
import { today } from '../engine/practice.js';
import { qr, qrPath } from '../engine/qr.js';
import { BEATEN, SHAPE, sayIt, sayOpen } from '../engine/voice.js';
import { $, button, getJson, make, spoken, speakingTime } from '../ui/dom.js';
import { createMirror } from '../ui/mirror.js';
import { createWriter } from '../ui/writer.js';
import { EXAMPLES, right, roundFrom } from './round.js';

const bench = $('bench');
const mirror = createMirror($('dani'), $('reflection'));
const server = new URL('..', location.href).href;
const p = (words, className = '') => make('p', className, words);
const many = (count, one, more = `${one}s`) => `${count} ${count === 1 ? one : more}`;

let eye = null;
let space = null; // the company's own, when the rules are theirs
let rules = [];
let at = -1;
let room = null; // { code, key }, or nothing when there is no server to ask
let people = 0;
let answered = 0;
let votes = {};
let stage = 'lobby'; // lobby, asking, shown, over
let closed = 0;
let sawIt = [0, 0]; // right answers, and answers, of the whole room

/* ---- its face and its voice ---- */

function say(words) {
  if ($('line').textContent === words) return;
  $('line').replaceChildren(...(words ? spoken(words) : []));
  if (words) mirror.talk(speakingTime(words) / 1000 + 0.12);
}
// With no pose of its own it is only a reflection.
function face(pose = null) {
  bench.classList.toggle('smiling', pose === 'grin');
  bench.classList.toggle('awake', pose !== null);
  mirror.copying(pose === null);
  if (pose) mirror.it(pose);
}

/* ---- the room ---- */

const ask = async (method, path = '', body = null) => {
  const response = await fetch(`${server}api/rooms${path}`, { method, headers: { ...(room && { Authorization: `Bearer ${room.key}` }), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
  if (!response.ok) throw Object.assign(new Error('no'), { over: response.status === 404 });
  return response.status === 204 ? null : response.json();
};
const tell = (state) => (room ? ask('PUT', `/${room.code}`, { state: { step: at + 1, ...state } }).then(hear, () => {}) : Promise.resolve());

function hear(news) {
  ({ people } = news);
  answered = news.answered ?? 0;
  if (news.votes) ({ votes } = news);
  if (stage === 'lobby') drawPeople();
  if (stage === 'asking') drawAnswered();
  return news;
}

async function follow() {
  let seen = 0;
  for (let missed = 0; room && missed < 8;) {
    try { ({ version: seen } = hear(await ask('GET', `/${room.code}?seen=${seen}`))); missed = 0; } catch (error) {
      if (error.over) { room = null; return; }
      missed += 1;
      await new Promise((done) => { setTimeout(done, 1500); });
    }
  }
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

function lobby() {
  bench.classList.add('lobby');
  face('awake');
  mirror.gaze(0.4, 0);
  say('Oh. An audience.');
  $('title').textContent = room ? 'Take out your phones.' : 'Ready to raise your hands?';
  $('where').textContent = `${capitalOf(many(rules.length, 'rule'))}${rules === EXAMPLES ? '' : ' of your own'}. Does each one hold, or could somebody get round it?`;
  drawPeople();
  $('join').replaceChildren(...(room ? [
    square(`${server}app/#r=${room.code}`),
    make('div', '', p('Point your camera here, or open the app and type'), p(room.code, 'letters'), crowd),
  ] : [make('div', '', p('This copy of Espejo has no server behind it, so nobody can vote from a phone. It works just as well with hands.'))]));
  const local = room && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  $('help').replaceChildren(make('div', 'fixes', main('Start', () => next())), ...(local ? [p('Phones cannot reach this address: it only answers on this computer. Start the server with HOST=0.0.0.0 and open it by its address on your network.', 'quiet')] : []));
}
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const capitalOf = (words) => words.replace(/^\d+/, (number) => NUMBERS[number] ?? number);

// The one thing to press has the focus, so that a clicker works too.
const ready = (node) => { requestAnimationFrame(() => { if (document.activeElement !== writer.box) node.focus({ preventScroll: true }); }); return node; };
const main = (words, action) => ready(button(words, 'answer big', action));

/* ---- the question ---- */

const writer = createWriter($('sheet'), { change: () => look(true) });
const waiting = p('');
const drawAnswered = () => { waiting.textContent = room ? `${answered} of ${people} ${people === 1 ? 'has' : 'have'} answered.` : 'Hands up if you could get round it.'; };

async function next() {
  at += 1;
  if (at >= rules.length) return over();
  stage = 'asking';
  votes = {};
  answered = 0;
  bench.classList.remove('lobby');
  $('join').replaceChildren();
  $('sheet').hidden = false;
  $('sheet').classList.add('alone');
  writer.box.readOnly = true;
  $('count').textContent = `${at + 1} of ${rules.length}`;
  $('code').replaceChildren(...(room ? ['Join with ', make('b', '', room.code)] : []));
  $('title').textContent = 'Does it hold?';
  $('where').textContent = rules[at].where;
  $('help').replaceChildren();
  mirror.gaze(null);
  mirror.you('reading');
  face();
  say('');
  writer.set('');
  const mine = at;
  await tell({ ask: 'rule', open: true });
  if (!await writer.turnInto(rules[at].text, { pace: 30 }) || mine !== at) return;
  drawAnswered();
  $('help').replaceChildren(waiting, make('div', 'fixes', main('Show it', show)));
}

async function show() {
  stage = 'shown';
  await tell({ ask: 'rule', open: false, right: right(rules[at]) });
  const total = (votes[0] ?? 0) + (votes[1] ?? 0);
  sawIt = [sawIt[0] + (votes[right(rules[at])] ?? 0), sawIt[1] + total];
  writer.box.readOnly = false;
  look();
}

function drawVotes() {
  const total = (votes[0] ?? 0) + (votes[1] ?? 0);
  return total === 0 ? [] : [p(`${votes[right(rules[at])] ?? 0} of ${total} ${rules[at].holds ? 'said that it holds' : 'saw it'}.`, 'votes')];
}

/* ---- closing it together ---- */

const low = (words) => words.replace(/[.\s]+$/, '');
let was = null;
let pause = 0;

function look(typing = false) {
  clearTimeout(pause);
  $('sheet').classList.toggle('alone', !typing && document.activeElement !== writer.box);
  const { text } = writer;
  const read = eye.read(text);
  const { holes } = read;
  const [hole] = holes;
  writer.mark([...holes.map((mark) => ({ ...mark, kind: 'hole' })), ...read.sound.map((mark) => ({ ...mark, kind: 'firm' })), ...(read.open && !hole ? [{ ...read.open, kind: 'near' }] : [])]);
  mirror.gaze(0.55, -0.1);
  if (hole) { face('grin'); say(sayIt(hole.shape, text.slice(hole.from, hole.to))); }
  else if (read.open) { face('perk'); say(sayOpen(text.slice(read.open.from, read.open.to))); }
  else if (was) { face('hurt'); say(BEATEN[closed % BEATEN.length]); }
  else if (!typing) { face('stuck'); say('Nothing for me here.'); }
  was = hole ?? null;
  pause = setTimeout(() => offer(text, hole, read), typing ? 500 : 0);
}

let counted = -1;
const isOwn = (rule) => !EXAMPLES.includes(rule);
function offer(text, hole, { sound, open }) {
  const rule = rules[at];
  const shut = !hole && !open;
  // Nobody gets in at all: a rule that only forbids. Of a company's own rule it can only say
  // what it finds, so it asks the room for the rest.
  const nobody = shut && sound.length === 0 && FORBIDS.test(text);
  mirror.you(hole ? 'uneasy' : nobody ? 'calm' : 'relieved');
  $('title').textContent = hole ? 'Close it together.' : nobody ? 'And whoever has a good reason?' : isOwn(rule) ? 'No way round found.' : rule.holds && counted !== at ? 'It holds.' : 'Now it holds.';
  if (shut && !rule.holds && counted !== at) { counted = at; closed += 1; }
  if (text !== rule.text) rule.now = text;
  const last = at === rules.length - 1;
  const onwards = last ? 'How did we do?' : 'Next rule';
  if (!hole) {
    const words = nobody ? 'Nobody gets round it now, but nobody gets in either. What could they show?' : isOwn(rule) ? 'It can miss things. Can anybody here think of a way?' : 'Whoever has a good reason still gets in. Nobody else does.';
    return void $('help').replaceChildren(...drawVotes(), p(open ? 'Go on.' : words), make('div', 'fixes', main(onwards, next)));
  }
  const { name, why, how } = SHAPE[hole.shape];
  const ways = closing(eye, text, hole, rules[at].sound).map((way, index) => {
    const node = button('', index ? 'answer' : 'answer main', () => change(way.text));
    node.append(verbOf(way), ...(way.kind === 'out' ? [] : [' ', make('q', '', `“${low(way.words)}”`)]));
    return node;
  });
  const go = button(onwards, 'plain', next);
  ready(ways[0] ?? go);
  $('help').replaceChildren(...drawVotes(), make('div', '', make('h2', '', name), p(ways.length ? why : `${why} ${how}`)), make('div', 'fixes', ...ways), go);
}

async function change(text) {
  $('help').replaceChildren();
  face('hurt');
  if (await writer.turnInto(text, { pace: 26 })) look();
}

/* ---- the end ---- */

function over() {
  stage = 'over';
  at = rules.length;
  tell({ open: false });
  const holes = rules.filter(({ holds }) => !holds).length;
  const written = rules.filter((rule) => isOwn(rule) && rule.now && rule.now !== rule.text);
  const last = make('div', 'written');
  if (written.length > 0) last.append(...(space ? putIn(last, written) : [p('These are the rules of a sample company. With your own, what you write here goes into your texts.'), make('div', 'fixes', takeAway(written))]));
  $('sheet').hidden = true;
  $('count').textContent = '';
  $('title').textContent = 'That was it.';
  $('where').textContent = '';
  mirror.you('relieved');
  face('shrug');
  say(closed === holes ? 'You’re no fun at all.' : 'I’ll take what’s left.');
  $('help').replaceChildren(make('div', 'score',
    p(`You closed ${closed} of ${many(holes, 'way', 'ways')} round.`),
    sawIt[1] > 0 ? p(rules.some(isOwn) ? `The room and the reader agreed ${sawIt[0]} times out of ${sawIt[1]}.` : `The room was right ${sawIt[0]} times out of ${sawIt[1]}.`) : null,
  ), last,
  make('div', 'fixes', main('Start again', () => { at = -1; closed = 0; counted = -1; sawIt = [0, 0]; stage = 'lobby'; for (const rule of rules) delete rule.now; if (space) rules = roundFrom(eye, space.state.company.book ?? []); $('code').textContent = ''; lobby(); tell({ open: false }); }), Object.assign(make('a', 'answer other', 'Your rules'), { href: '../desk/#rules' })));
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

const [reader, book] = await Promise.all([fetchEye(), ownBook().catch(() => [])]);
eye = reader;
rules = roundFrom(eye, book);
if (rules.every((one) => EXAMPLES.includes(one))) rules = EXAMPLES;
try { room = await ask('POST'); } catch { room = null; }
lobby();
if (room) follow();
