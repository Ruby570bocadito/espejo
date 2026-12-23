// Dare somebody: you hide a way in, and your rule travels inside a link. Whoever opens it looks for it
// from the other side of the glass, shuts it in their own words, and can send it back. Nothing is kept
// anywhere, and nothing that a link says about its rule is believed.

import { button, inWords, make, still } from './ui/dom.js';
import { clean } from './ui/link.js';
import { createMirror } from './ui/mirror.js';
import { createWriter } from './ui/writer.js';
import { isEnglish } from './engine/pages.js';
import { count, piecesOf } from './engine/pieces.js';
import { BEATEN, SHAPE, sayIt, sayOpen } from './engine/voice.js';
import { HALVES, dareFromLink, dareToLink, judge, readLevel, stops } from './levels.js';
import { acting, ask, createStrips, draw, leave, network, offer, other, reveal, tell, turn, visit } from './swap.js';

const touch = matchMedia('(pointer: coarse)');

// ---- your side: a sheet, and a reflection that reads with you ----

const title = Object.assign(make('h1'), { tabIndex: -1 });
const box = Object.assign(make('textarea'), { id: 'dare-rule', rows: 1, maxLength: 1500, spellcheck: false, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'Nobody touches my yoghurt, unless…' });
const where = Object.assign(make('label', 'where'), { htmlFor: box.id });
const sheet = make('div', 'sheet', make('div', 'page', make('div', 'ink'), box));
const help = Object.assign(make('div', 'help'), { tabIndex: -1 });
const exit = button('', 'plain', () => leave());
const line = make('p', 'line');
const me = make('div', 'who');
const it = make('div', 'who');
const bench = make('section', 'bench dare aside',
  make('div', 'day', make('div', 'bar', make('p', 'brand', 'Espejo'), exit), title, where, sheet, help, me),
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

function typed() {
  // A rule is one line, also when it is pasted.
  if (/\n/.test(writer.text)) writer.set(writer.text.replace(/\s*\n\s*/g, ' '));
  // Its eyes go where you are writing.
  const { left, top } = writer.placeOf(writer.caret);
  const all = bench.getBoundingClientRect();
  mirror.gaze(0.95 - 0.6 * Math.min(1, (left - all.left) / (all.width / 2)), (top - all.top) / all.height - 0.45);
  mirror.you('writing');
  look();
}
// So Enter means that you are done, and on a phone the keyboard goes: it is where the buttons are.
box.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  look(true);
  box.blur();
  (help.querySelector('.main') ?? help).focus();
});

// Its face answers at once. What you can do next waits until you stop, and longer if it sees
// nothing: you may be only half way.
let resting = 0;
function look(now = false) {
  clearTimeout(resting);
  here = null;
  const { text } = writer;
  const { marks = [], open = null } = network.eye && isEnglish(text) ? readLevel(network.eye, { text }) : {};
  writer.mark([...marks.map((one) => ({ ...one, kind: 'hole' })), ...(open && !marks.length ? [{ ...open, kind: 'near' }] : [])]);
  face(text, marks, open);
  if (now) rest(text, marks, open);
  else resting = setTimeout(() => rest(text, marks, open), marks.length || !text.trim() ? 420 : 1100);
}

let smiling = false;
let beaten = 0;
const smile = {}; // the one it has or is about to have
function face(text, [mark, more], open) {
  if (mark) {
    const easy = more && !theirs;
    Object.assign(smile, { shape: mark.shape, says: easy ? 'Too easy. Leave one.' : sayIt(mark.shape, text.slice(mark.from, mark.to)), you: easy || theirs ? 'uneasy' : 'proud' });
    mirror.gaze(null);
    if (bench.classList.contains('smiling')) mirror.it(smile.shape);
    else if (!smiling) { stop(); strike(smile); }
    smiling = true;
    return;
  }
  stop();
  calm();
  mirror.it(open ? 'perk' : theirs?.seen ? 'hurt' : 'amused');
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
  mirror.gaze(null);
  mirror.you(marks.length ? smile.you : 'calm');
  if (bench.classList.contains('smiling')) say(smile.says);
  if (!theirs && (!text.trim() || HALVES.includes(text))) return helps(...starts(text));
  const why = stops(clean(text));
  if (why) return helps(...(why.length ? [said(...why)] : []));
  if (!network.eye) { say(network.lost ? 'I can’t read right now. Load the page again.' : 'One moment. I’m still learning to read.'); return helps(); }
  if (open && !marks.length) return helps(); // half written
  return helps(...(theirs ? shutting(text, marks) : hiding(marks)));
}

// ---- you hide one ----

function starts(text) {
  if (!text) say('Hide one for me. I won’t tell.');
  const half = HALVES[(HALVES.indexOf(text) + 1) % HALVES.length];
  const begin = button(text ? 'Another start' : 'Start one for me', 'answer', () => {
    sheet.classList.add('alone'); // the caret waits at the end of it
    writer.set(half);
    look(true);
    box.focus();
    box.setSelectionRange(half.length, half.length);
  });
  return [make('p', '', text ? 'How does it end? That is where they will look.' : 'Leave a way in, or leave none and let them look for it.'), next(begin)];
}

function hiding(marks) {
  if (marks.length > 1) return [said('Too easy. Leave one.', `It sees ${inWords(marks.length)} ways in.`)];
  if (marks.length) return [said('One way in. Will they see it?'), next(...sending('Dare somebody'))];
  say('I don’t see one. Is that the trick?');
  return [said('It finds no way in.', 'It can miss things, so you have the last word.'), next(...sending('It’s a bluff', button('There is one', 'answer', point)))];
}

// It did not see it, so you point at it. Whoever gets it is told that you say so, and not that we do.
function point() {
  const text = clean(writer.text);
  const change = make('p', 'quiet', button('Change the rule', 'plain', () => { write(); look(true); box.focus(); }));
  const pick = (index) => {
    here = index;
    nodes.forEach((node, at) => { node.classList.toggle('theirs', at === index); node.setAttribute('aria-pressed', String(at === index)); });
    say('I missed that one.');
    helps(said('The AI missed that one. Will they?'), next(...sending('Dare somebody')), change);
    help.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
  };
  sheet.classList.add('pointing');
  const nodes = strips.draw(text, piecesOf(text), pick);
  helps(said('Tap the words that let them in.'), change);
  if (nodes.length === 1) pick(0);
  nodes[0].focus({ preventScroll: true });
}
function write() {
  sheet.classList.remove('pointing');
  strips.clear();
  writer.fit();
}

// ---- it goes in a link ----

const shares = () => Boolean(navigator.share) && touch.matches;
const sending = (words, ...more) => [button(words, 'answer main', () => send()), ...more, ...(shares() ? [button('Copy the link', 'answer', () => send(true))] : [])];
const size = (text) => `${count(text)} ${count(text) === 1 ? 'word' : 'words'}`;

async function send(copy = !shares()) {
  const dare = { text: clean(writer.text), here, shut: Boolean(theirs) };
  if (stops(dare.text)) return look(true); // the button was there from before the last word
  const link = dareToLink(dare);
  const url = `${location.origin}${location.pathname}${link}`;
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
  write(); // what they pointed at is in the link, and the sheet is there to change it
  say('I won’t tell.');
  mirror.you('proud');
  const see = button('See what they get', 'answer main', () => visit(other, () => arrive(dareFromLink(link), true)));
  helps(said(went, 'The rule travels inside the link. We never get it.'), ...byHand, next(see, button('Copy the link', 'answer', () => send(true))));
  (byHand[0] ?? see).focus({ preventScroll: true });
}

// ---- you shut theirs ----

const bare = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ');

function shutting(text, marks) {
  if (marks.length) { const { name, why, how } = SHAPE[marks[0].shape]; return [said(name, `${why} ${how}`)]; }
  if (bare(text) === bare(theirs.text)) {
    say('So there is a way in?');
    return [theirs.seen ? said('Those are the same words.', 'Change the ones that let you in.') : said('It doesn’t see this one. You do.', 'Change the words that let you in.')];
  }
  mirror.you('proud');
  if (!theirs.seen) say('If you say so.');
  return [
    theirs.seen ? said(`Shut in ${size(text)}.`) : said(`${size(text)}. Is it shut?`, 'It never saw that one, so you have the last word.'),
    next(...sending('Send it back')),
  ];
}

// ---- the steps ----

function open(heading, place, text, out) {
  title.textContent = heading;
  where.textContent = place;
  exit.textContent = out;
  stop();
  calm();
  line.replaceChildren();
  help.replaceChildren();
  shown = '';
  smiling = false;
  sheet.classList.remove('alone');
  writer.set(text);
  write();
  look(true);
  // On a phone the keyboard would hide everything else.
  (touch.matches ? title : box).focus({ preventScroll: true });
}

// Whoever came through a link has not seen the rules yet.
const NEW = 'What is this?';
function hide(text, { refused = false, out = NEW } = {}) {
  theirs = null;
  open(refused ? 'We don’t show that one.' : 'Hide a way in. Then dare somebody to find it.',
    refused ? 'It was broken, or it had something in it to open, ring or answer. Write one yourself?' : 'Any rule of yours: the fridge, the car, the office.', text, out);
}
// What you had written before you left is still there.
const hideMine = () => hide(theirs ? '' : writer.text, { out: 'Back to the rules' });

function shut(dare, seen) {
  theirs = { ...dare, seen };
  open('Now shut it, in your own words.', 'Somebody sent you this rule. Change any word.', dare.text, NEW);
}

// ---- their side ----

function arrive(dare, own = false) {
  const steps = {
    shut: ['Now shut it', 'There is one. Shut it', (seen) => turn(bench, () => shut(dare, seen))],
    dare: ['Now dare them back', 'It holds. Dare them back', () => turn(bench, () => hide(''))],
  };
  ask({
    heading: dare.shut ? 'They shut it. Still a way in?' : 'Somebody hid a way in for you. Or maybe not.',
    place: 'Somebody sent you this. We didn’t write it.',
    text: dare.text,
    hello: 'How do I get in?',
    from: 'WHO?',
    back: own ? 'Back to my side' : NEW,
  }, piecesOf(dare.text), async (picked, there) => {
    if (!network.eye && !network.lost) { tell('One moment.', 'The AI is still learning to read.'); offer(); }
    await network.ready;
    if (!there()) return;
    const verdict = judge(dare, picked, network.eye && readLevel(network.eye, dare));
    tell(verdict.said, verdict.about);
    // If it is for you to say, there are two answers and neither is the dark one.
    const both = verdict.next.length > 1;
    const buttons = own ? [button('Back to my side', 'answer main', () => leave())] : verdict.next.map((step) => {
      const [only, either, go] = steps[step];
      return button(both ? either : only, both ? 'answer' : 'answer main', () => go(Boolean(verdict.shape)));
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
  network.ready.then(() => { if (!bench.classList.contains('aside')) look(true); });
}

// From the address: a dare that somebody sent you, or the first step of yours.
export async function start(loading) {
  await prepare(loading);
  const dare = dareFromLink(location.hash);
  if (dare) return visit(other, () => arrive(dare));
  return visit(bench, () => (location.hash.startsWith('#dare=') ? hide('', { refused: true }) : hideMine()));
}

// From the end of the game, when you have just been told that you have the last word.
export async function hideOne() {
  await prepare();
  await turn(bench, hideMine);
}
