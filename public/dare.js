// Dare somebody: you hide a way in, and your rule travels inside a link. Whoever opens it looks for it
// from the other side of the glass, shuts it in their own words, and can send it back. Nothing is kept
// anywhere, and nothing that a link says about its rule is believed.

import { button, inWords, make } from './ui/dom.js';
import { createMirror } from './ui/mirror.js';
import { createWriter } from './ui/writer.js';
import { isEnglish } from './engine/pages.js';
import { count, piecesOf } from './engine/pieces.js';
import { BEATEN, SHAPE, sayIt, sayOpen } from './engine/voice.js';
import { crossesWall } from './engine/wall.js';
import { HALVES, LONGEST, dareFromLink, dareToLink, judge, readLevel, travels } from './levels.js';
import { acting, ask, createStrips, draw, leave, network, offer, other, reveal, tell, turn, visit } from './swap.js';

const touch = matchMedia('(pointer: coarse)');

// ---- your side: a sheet, and a reflection that reads with you and will not tell ----

const title = Object.assign(make('h1'), { tabIndex: -1 });
const box = Object.assign(make('textarea'), { id: 'dare-rule', rows: 1, maxLength: LONGEST, spellcheck: false, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'Nobody touches my yoghurt, unless…' });
const where = Object.assign(make('label', 'where'), { htmlFor: box.id });
const sheet = make('div', 'sheet alone', make('div', 'page', make('div', 'ink'), box));
const help = Object.assign(make('div', 'help'), { tabIndex: -1 });
const line = make('p', 'line');
const me = make('div', 'who');
const it = make('div', 'who');
const bench = make('section', 'bench dare aside',
  make('div', 'day', make('div', 'bar', make('p', 'brand', 'Espejo'), button('Back to the rules', 'plain', () => leave())), title, where, sheet, help, me),
  make('div', 'night', make('div', 'bar'), line, it));
bench.setAttribute('aria-label', 'Dare somebody');
sheet.querySelector('.ink').setAttribute('aria-hidden', 'true');
for (const node of [help, line]) node.setAttribute('aria-live', 'polite');

const mirror = createMirror(me, it, 'YOU');
mirror.copying(false);
const { say, stop, calm, strike } = acting(bench, line, mirror);
const strips = createStrips(sheet);
const writer = createWriter(sheet, { change: typed });

let theirs = null; // the rule of somebody else that you are shutting
let here = null; // the piece that you say lets them in, when it did not see it
let smiling = false;
const smile = { shape: '', says: '' };

// A rule is one line, so Enter means that you are done.
function typed() {
  if (/\n/.test(writer.text)) writer.set(writer.text.replace(/\s*\n\s*/g, ' '));
  mirror.you('writing');
  look();
}
box.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  look(0);
  (help.querySelector('.main') ?? help).focus();
});

// Its face answers at once. What you can do next waits until you stop for a moment.
let resting = 0;
function look(ms = 420) {
  clearTimeout(resting);
  here = null;
  const { text } = writer;
  const { marks = [], open = null } = network.eye && isEnglish(text) ? readLevel(network.eye, { text }) : {};
  writer.mark([...marks.map((one) => ({ ...one, kind: 'hole' })), ...(open && !marks.length ? [{ ...open, kind: 'near' }] : [])]);
  face(text, marks, open);
  if (ms) resting = setTimeout(() => rest(text, marks, open), ms);
  else rest(text, marks, open);
}

let beaten = 0;
function face(text, [mark, more], open) {
  if (mark) {
    Object.assign(smile, { shape: mark.shape, says: more && !theirs ? 'Too easy. Leave one.' : sayIt(mark.shape, text.slice(mark.from, mark.to)) });
    if (bench.classList.contains('smiling')) mirror.it(smile.shape);
    else if (!smiling) { stop(); strike(smile); }
    smiling = true;
    return;
  }
  stop();
  calm();
  mirror.it(open ? 'perk' : smiling ? 'hurt' : 'amused');
  if (open) say(sayOpen(text.slice(open.from, open.to)));
  else if (smiling) { say(BEATEN[beaten % BEATEN.length]); beaten += 1; }
  smiling = false;
}

const said = (words, ...more) => make('div', '', make('p', 'said', words), ...more.map((one) => make('p', '', one)));
const next = (...buttons) => make('div', 'fixes', make('div', 'actions', ...buttons));
let shown = '';
function helps(...parts) {
  const key = parts.map((one) => one.textContent).join('|');
  if (key === shown) return;
  shown = key;
  if (help.contains(document.activeElement)) help.focus({ preventScroll: true }); // the button that was pressed goes away
  help.replaceChildren(...parts);
}

function rest(text, marks, open) {
  const wall = crossesWall(text);
  if (smiling && bench.classList.contains('smiling')) say(smile.says);
  mirror.you(marks.length && !theirs ? 'proud' : 'calm');
  if (!text.trim() || HALVES.includes(text)) { if (!text && !theirs) say('Hide one for me. I won’t tell.'); return helps(...starts(text)); }
  if (wall) return helps(said('That can’t travel.', `There is ${/^a/.test(wall) ? 'an' : 'a'} ${wall} in it, and a dare never carries anything to open, ring or answer.`));
  if (!isEnglish(text)) { say('I only read English.'); return helps(); }
  if (!network.eye) { say(network.lost ? 'I can’t read right now. Load the page again.' : 'One moment. I’m still learning to read.'); return helps(); }
  if (!travels(text) || (open && !marks.length)) return helps(); // half written
  return helps(...(theirs ? shutting(text, marks) : hiding(marks)));
}

// ---- you hide one ----

function starts(text) {
  if (theirs) return [];
  const half = HALVES[(HALVES.indexOf(text) + 1) % HALVES.length];
  const begin = button(text ? 'Another start' : 'Start one for me', 'answer', () => { writer.set(half); sheet.classList.add('alone'); look(0); box.focus(); box.setSelectionRange(half.length, half.length); });
  return [make('p', '', text ? 'How does it end? That is where they will look.' : 'Leave a way in, or leave none and let them look for it.'), next(begin)];
}

function hiding(marks) {
  if (marks.length > 1) return [said('Too easy. Leave one.', `It sees ${inWords(marks.length)} ways in.`)];
  if (marks.length) return [said('One way in. Will they see it?'), next(...daring())];
  say('I don’t see one. Is that the trick?');
  return [said('It finds no way in.', 'It can miss things, so you have the last word.'), next(...daring('It’s a bluff'), button('There is one', 'answer', point))];
}

// It did not see it, so you point at it. Whoever gets it is told that you say so, and not that we do.
function point() {
  const { text } = dareFromLink(dareToLink({ text: writer.text }));
  const pieces = piecesOf(text);
  const change = make('p', 'quiet', button('Change the rule', 'plain', () => { write(); look(0); box.focus(); }));
  const pick = (index) => {
    here = index;
    nodes.forEach((node, at) => { node.classList.toggle('theirs', at === index); node.setAttribute('aria-pressed', String(at === index)); });
    say('I missed that one.');
    helps(said('The AI missed that one. Will they?'), next(...daring()), change);
  };
  sheet.classList.add('pointing');
  const nodes = strips.draw(text, pieces, pick);
  helps(said('Tap the words that let them in.'), change);
  if (pieces.length === 1) pick(0);
  nodes[0].focus({ preventScroll: true });
}
function write() {
  sheet.classList.remove('pointing');
  strips.clear();
  writer.fit();
}

// ---- it goes in a link ----

const shares = () => Boolean(navigator.share) && touch.matches;
const daring = (words = 'Dare somebody') => [button(words, 'answer main', () => send()), ...(shares() ? [button('Copy the link', 'answer', () => send(true))] : [])];

async function send(copy = !shares()) {
  const dare = { ...dareFromLink(dareToLink({ text: writer.text })), here, shut: Boolean(theirs) };
  const url = `${location.origin}${location.pathname}${dareToLink(dare)}`;
  let went = copy ? 'Copied. Now paste it in a chat.' : 'Off it goes.';
  let byHand = [];
  try {
    if (copy) await navigator.clipboard.writeText(url);
    else await navigator.share({ text: theirs ? `I shut it in ${size(dare.text)}. Still a way in?` : 'I hid a way in for you. Or maybe not.', url });
  } catch (problem) {
    if (problem.name === 'AbortError') return;
    went = 'Copy it from here.';
    byHand = [Object.assign(make('input', 'link'), { value: url, readOnly: true, ariaLabel: 'The link', onfocus: ({ target }) => target.select() })];
  }
  say('I won’t tell.');
  mirror.you('proud');
  const see = button('See what they get', 'answer main', () => visit(other, () => { arrive(dareFromLink(dareToLink(dare)), true); }));
  helps(said(went, 'The rule is inside the link, and nowhere else. We never get it.'), ...byHand, next(see, button('Copy the link', 'answer', () => send(true))));
  see.focus({ preventScroll: true });
}

// ---- you shut theirs ----

const size = (text) => `${count(text)} ${count(text) === 1 ? 'word' : 'words'}`;

function shutting(text, marks) {
  if (marks.length) { const { name, why, how } = SHAPE[marks[0].shape]; return [said(name, `${why} ${how}`)]; }
  if (text === theirs.text) return [said('It doesn’t see this one. You do.', 'Change the words that let you in.')];
  const back = button('Send it back', 'answer main', () => send());
  const copy = shares() ? [button('Copy the link', 'answer', () => send(true))] : [];
  return [theirs.seen ? said(`Shut in ${size(text)}.`) : said(`${size(text)}. Is it shut?`, 'It never saw that one, so you have the last word.'), next(back, ...copy)];
}

// ---- the steps ----

function open(heading, place, text) {
  write();
  title.textContent = heading;
  where.textContent = place;
  stop();
  calm();
  smiling = false;
  shown = '';
  help.replaceChildren();
  writer.set(text);
  sheet.classList.toggle('alone', !text);
  mirror.it('amused');
  mirror.you('calm');
  look(0);
  // On a phone the keyboard would hide everything else.
  (touch.matches ? title : box).focus({ preventScroll: true });
}

function hide({ refused = false, again = false } = {}) {
  const text = theirs || again ? '' : writer.text;
  theirs = null;
  open(refused ? 'We don’t show that one.' : 'Hide a way in. Then dare somebody to find it.',
    refused ? 'It was broken, or it had something in it to open, ring or answer. Write one yourself?' : 'Any rule of yours: the fridge, the car, the office.', text);
}

function shut(dare, seen) {
  theirs = { ...dare, seen };
  open('Now shut it, in your own words.', 'Somebody sent you this rule. Change any word.', dare.text);
}

// ---- their side ----

function arrive(dare, own = false) {
  const steps = {
    shut: ['Now shut it', 'There is one. Shut it', (seen) => turn(bench, () => shut(dare, seen))],
    dare: ['Now dare them back', 'It holds. Dare them back', () => turn(bench, () => hide({ again: true }))],
  };
  ask({
    heading: dare.shut ? 'They shut it. Still a way in?' : 'Somebody hid a way in for you. Or maybe not.',
    place: 'Somebody sent you this. We didn’t write it.',
    text: dare.text,
    hello: 'How do I get in?',
    from: '?',
    back: own ? 'Back to my side' : 'What is this?',
  }, piecesOf(dare.text), async (picked, there) => {
    if (!network.eye && !network.lost) { tell('One moment.', 'The AI is still learning to read.'); offer(); }
    await network.ready;
    if (!there()) return;
    const verdict = judge(dare, picked, network.eye && readLevel(network.eye, dare));
    tell(verdict.said, verdict.about);
    // If it is for you to say, there are two answers and neither is the dark one.
    const buttons = own ? [button('Back to my side', 'answer main', () => leave())] : verdict.next.map((step) => {
      const [only, either, go] = steps[step];
      return button(verdict.next.length > 1 ? either : only, verdict.next.length > 1 ? 'answer' : 'answer main', () => go(Boolean(verdict.shape)));
    });
    reveal({ ...verdict, pose: verdict.claimed === undefined ? 'stuck' : 'amused' }, verdict.open[picked] ? 0 : 300, () => offer(...buttons));
  });
  other.querySelector('h1').focus({ preventScroll: true });
}

// ---- where it starts ----

export async function prepare(loading) {
  await draw(loading);
  if (bench.isConnected) return;
  other.after(bench);
  network.ready.then(() => { if (!bench.classList.contains('aside')) look(0); });
}

// From the address: a dare that somebody sent you, or the first step of yours.
export async function start(loading) {
  await prepare(loading);
  const dare = dareFromLink(location.hash);
  if (dare) return visit(other, () => arrive(dare));
  return visit(bench, () => hide({ refused: location.hash.startsWith('#dare=') }));
}

// From the end of the game, when you have just been told that you have the last word.
export async function hideOne() {
  await prepare();
  await turn(bench, () => hide());
}
