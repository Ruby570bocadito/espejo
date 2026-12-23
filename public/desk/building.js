// The company as its reflection sees it: at night, from the street. A floor for each text, a
// window for each sentence. Where there is a light there is a way round, and somebody in it.

import { survey } from '../engine/book.js';
import { isEnglish, proseOf } from '../engine/pages.js';
import { leave, lookBack, noteOf } from '../engine/register.js';
import { thenSays } from '../engine/then.js';
import { twinOf, writePage, writeText } from '../engine/twin.js';
import { floorsOf, HOUSE, isLit, kept, since, windowsOf } from '../engine/windows.js';
import { POSES } from '../ui/mirror.js';
import { person, REST, stand } from '../ui/person.js';
import { company, ctx } from './ctx.js';
import { putPage } from './page.js';
import { $, actions, button, capital, doors, face, inWords, make, p, plain, say, some, still, wait } from './parts.js';
import { book, countOf, eye, isRead, load, pageAsText, read, readSlowly } from './reading.js';
import { leaving, noteLine, when } from './register.js';
import { asItIs, put, rounds, showText, wayRow } from './rules.js';

export const DARK = 'Not a light on. I hate this street.';
const PAGE = 'page'; // what the help desk follows has a floor too, right above its doors
const [APART, DOWN, MOST] = [55, 380, 1200]; // ms between one light and the next, for a blind to move, and until the last one starts
const seen = new WeakMap(); // for each space, its windows as somebody last saw them
let outside = new Map(); // and the sample's, before anybody went in
let last = null; // the last light that was put out from here, to be able to go back
let quiet = 0; // until then, a window under the mouse says nothing
let order = []; // the floors that are on the screen, from top to bottom
let next = 0; // when the next light can go on or off

/* ---- the drawing ---- */

// Whoever is in there is the reflection, with the smile of that way round.
let guests = 0;
function guest({ shape }) {
  const node = make('span', 'guest');
  node.innerHTML = person(`guest${guests += 1}`, '');
  stand(node, { ...REST, ...POSES[shape] });
  node.firstElementChild.setAttribute('viewBox', '62 24 296 336');
  return node;
}

// What people leave behind in an office: a desk, a plant, shelves, a chair, drawers, boxes, or
// nothing. A sentence always gets the same, until somebody changes it. And there is a cat.
const THINGS = [
  'M1 25H39V28H36V40H33V28H7V40H4V28H1ZM12 11H28V22H21V25H19V22H12Z',
  'M15 30H25L23.5 40H16.5ZM19 30C18 20 9 19 6 12C14 12 18 17 19 22C18 12 21 5 28 2C30 10 26 16 21 22C25 18 30 17 34 19C31 25 25 26 21 30Z',
  'M6 2H34V40H31V38H9V40H6ZM9 5V13H31V5ZM9 16V24H31V16ZM9 27V35H31V27ZM11 7H14V13H11ZM15 8H17V13H15ZM24 18H27V24H24ZM20 17H23V24H20ZM12 29H15V35H12Z',
  '',
  'M12 6H25V22H12ZM10 24H27V27H20V34L27 40H11L18 34V27H10Z',
  'M8 16H32V40H8ZM11 19V26H29V19ZM11 29V37H29V29ZM17 21H23V23H17ZM17 31H23V33H17Z',
  'M5 22H21V40H5ZM23 28H37V40H23ZM8 11H19V21H8Z',
];
const CAT = 'M12 40C11 31 13 27 16 25L15 17L19 19.5H23L27 17L26 25C30 28 31 33 30 40ZM30 40C37 38 36 29 34 28C33 30 34 35 29 37Z';
function things(words) {
  const chance = [...words].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 7);
  const node = make('span', chance % 2 ? 'things right' : 'things');
  const one = chance >>> 3;
  const all = words.length < 24 ? [] : [one % 13 === 0 ? CAT : THINGS[one % THINGS.length], words.length > 60 ? THINGS[(one + 2) % THINGS.length] : ''];
  node.innerHTML = all.filter(Boolean).map((shape) => `<svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMax"><path fill-rule="evenodd" d="${shape}"/></svg>`).join('');
  return node;
}
const ROOF = '<svg class="mast" viewBox="0 0 70 70" aria-hidden="true"><path d="M33 70V22H37V70ZM35 24L20 6H26L35 16L44 6H50ZM12 50H20V70H12ZM10 46H22V50H10Z"/></svg><svg class="tank" viewBox="0 0 70 70" aria-hidden="true"><path d="M12 24L35 8L58 24V52H12ZM16 52H20V70H16ZM50 52H54V70H50ZM20 58H50V61H20Z"/></svg>';

/* ---- pressing a light ---- */

const ANY = 'button.pane'; // a light, or a window that somebody left as it is
const lights = (which = 'button.lit') => [...$('main').querySelectorAll(which)];
export const openLight = (place = 0, which = undefined) => { const node = lights(which)[place]; node.focus(); node.click(); };
const textNow = (id) => (id === PAGE ? company().page : book().find((one) => one.id === id));

// The whole sentence, with the words that let somebody in.
function quote({ text, start, ways }) {
  const parts = [];
  let at = 0;
  for (const { from, to } of ways) {
    const [first, end] = [from, to].map((place) => Math.max(at, Math.min(text.length, place - start)));
    parts.push(text.slice(at, first), make('mark', 'weak', text.slice(first, end)));
    at = end;
  }
  return make('p', 'quote', ...parts, text.slice(at));
}

// First it is read and saved. Then the box goes, and the light goes out in front of you.
async function save(floor, values, line, node, pose = 'hurt') {
  const place = lights().indexOf(node);
  const old = textNow(floor.id);
  try {
    await readSlowly({ ...floor.one, ...values });
    await floor.save(values);
    last = { space: ctx.space, id: floor.id, old, text: textNow(floor.id).text };
  } finally { $('box').close(); ctx.draw(); }
  const left = lights();
  quiet = performance.now() + 1500;
  (left[Math.min(Math.max(0, place), left.length - 1)] ?? $('main')).focus({ preventScroll: true });
  $('main').querySelector('.was')?.scrollIntoView({ block: 'nearest' });
  face.gaze(null);
  if (left.length > 0) say(line, pose);
  else say(DARK, 'hurt');
}

// The text as it was, unless somebody has changed it since.
async function goBack() {
  const { id, old, text } = last;
  last = null;
  await ctx.space.change((own) => {
    const at = own.book.findIndex((one) => one.id === id);
    if ((id === PAGE ? own.page : own.book[at])?.text !== text) throw new Error('Somebody else changed this text.');
    if (id === PAGE) writePage(eye, own, old, ctx.day);
    else { writeText(eye, own, at, { text: old.text, fine: old.fine, notes: old.notes }, ctx.day); own.book[at] = old; }
  });
  ctx.draw();
  say('I’d left my coat in there.', 'amused');
}

function open(floor, one, node) {
  const box = $('box');
  const asked = (way) => leaving(floor.one, way, (answer, line) => save(floor, leave(floor.one, way.words, answer, ctx.day), line, node, 'amused'));
  const again = (way) => plain('Look at it again', () => save(floor, lookBack(floor.one, way.words), 'I never left.', node, 'amused'));
  const title = Object.assign(make('h2', '', floor.name), { id: 'box-title' });
  const asis = asItIs(floor.one, one.left, again);
  asis.open = !isLit(one);
  box.setAttribute('aria-labelledby', title.id);
  box.replaceChildren(
    make('header', 'top', title, button('Close', 'plain', () => box.close())),
    quote(one),
    make('ul', 'rules', ...one.ways.map((way) => wayRow({ ...way, then: thenSays(proseOf(floor.one.text), way), note: noteLine(floor.one, way) }, ({ text }) => save(floor, { text }, 'I was comfortable in there.', node), asked(way)))),
    asis,
    make('footer', 'bottom', actions(plain('See the whole text', () => { box.close(); floor.open(); }))),
  );
  box.showModal();
  box.focus();
}

/* ---- a floor and its windows ---- */

// Its eyes go to where you are. Its drawing is flipped, so its left is your right.
export function lookAt(node) {
  const [from, to] = [$('face'), node].map((one) => { const { left, top, width, height } = one.getBoundingClientRect(); return [left + width / 2, top + height / 2]; });
  const [x, y] = [0, 1].map((side) => Math.max(-1, Math.min(1, (to[side] - from[side]) / 400)));
  face.gaze(-x, y);
}

// As wide as its sentence is long, so that every floor has the shape of its text.
function pane(floor, one) {
  const { text, ways, was, on, left } = one;
  const words = text.replace(/\s+/g, ' ').trim();
  const lit = isLit(one);
  const until = left[0] && noteOf(floor.one, left[0].words)?.until;
  const node = lit || left.length > 0 ? button('', `pane ${lit ? 'lit' : 'blind'}`, () => (floor.press ? floor.press(node) : open(floor, one, node))) : make('i', `pane${was ? ' lit was' : ''}`);
  node.style.setProperty('--wide', Math.sqrt(words.length).toFixed(2));
  node.classList.toggle('shut', Boolean(on));
  const room = left.length === 0 && floor.one.who === 'people' ? things(words) : null;
  if (lit || was) node.append(make('span', 'light', room, ...(was ?? ways).map(guest)));
  else if (room) node.append(room);
  node.append(make('span', 'slip', words));
  if (node.localName === 'i') { node.setAttribute('aria-hidden', 'true'); return node; }
  node.setAttribute('aria-label', `“${words}” ${lit ? `${capital(inWords(ways.length))} ${rounds(ways.length)} it.` : 'You left it as it is.'}`);
  const look = () => {
    if (performance.now() < quiet) return;
    lookAt(node);
    if (lit) say(ways[0].says, ways[0].shape);
    else say(until ? `I can stay until ${when(until)}.` : 'You said I could stay.', 'amused');
  };
  node.addEventListener('pointerenter', look);
  node.addEventListener('focus', look);
  return node;
}

function floorOf(floor, before) {
  const { one, name } = floor;
  const ready = isRead(one);
  const count = countOf(one) ?? 0;
  const all = windowsOf(one.text, ready ? read(one) : [], ready && one.fine.length > 0 ? survey(eye, one).left : []);
  const windows = kept(ready && !still.matches ? since(before, all) : all);
  const few = kept(windows, HOUSE.few);
  const drawn = windows.reduce((sum, { ways }) => sum + ways.length, 0);
  const words = !isEnglish(one.text) ? 'It only reads English' : !ready ? 'Still reading' : count === 0 ? 'Nothing found' : `${count} ${rounds(count)}${drawn < count ? `, ${drawn} of them here` : ''}`;
  if (ready) floor.look = all;
  const panes = make('div', 'panes', ...windows.map((each, index) => {
    const node = pane(floor, each);
    node.classList.toggle('far', !isLit(each) && !few.includes(each)); // not on a small screen
    node.classList.toggle('end', 2 * index >= windows.length); // its sentence opens towards the middle
    return node;
  }));
  floor.node = make('li', `floor${one.who === 'agent' ? ' agent' : ''}${windows.length === 0 ? ' wall' : ''}`,
    make('div', 'who', button(name, 'name', floor.open), make('small', '', words), one.who === 'agent' ? make('small', '', 'An AI agent follows it') : null), panes);
  return floor.node;
}

/* ---- all of it ---- */

// One after another, and after the ones that are already on their way.
function inTurn(windows) {
  const now = performance.now();
  for (const node of windows) {
    next = Math.max(next, now);
    node.style.setProperty('--wait', `${next - now}ms`);
    next = Math.min(next + APART, now + MOST);
  }
}

// What has changed since the last look changes in front of whoever is looking.
function move(floors, mine) {
  const now = floors.map(({ id, node, look }) => ({ id, node, look }));
  return new Promise((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      done();
      const here = now.filter(({ node }) => node.isConnected);
      const moving = here.flatMap(({ node }) => [...node.querySelectorAll('.shut, .was')]);
      inTurn(moving);
      for (const node of moving) node.classList.toggle('shut');
      for (const { id, look } of here) if (look) mine.set(id, look);
    }));
  });
}

// The same floor, now that somebody has read it.
function lightUp(floor, mine) {
  const { node } = floor;
  const here = node.contains(document.activeElement);
  node.replaceWith(floorOf(floor, mine.get(floor.id) ?? []));
  if (here) floor.node.querySelector('.name').focus({ preventScroll: true });
  return move([floor], mine);
}

// A floor is dark until it has been read, and then its lights go on. What is on the screen goes
// first, and the rest after it: until then nobody can tell which ones are the worst.
async function readAhead({ house, floors, mine, told, pause }) {
  const dark = floors.filter(({ one }) => !isRead(one));
  const unread = dark.length > 0 ? dark : book().filter((one) => countOf(one) === null).map((one) => ({ one }));
  if (unread.length === 0) return;
  try { await Promise.all([load(), wait(pause)]); } catch {
    for (const { node } of dark) node.querySelector('small').textContent = 'Not read';
    house.querySelector('.legend').textContent = 'The AI that reads them did not load. Open this page again.';
    return;
  }
  let moved = null;
  for (const floor of unread) {
    await readSlowly(floor.one);
    if (!house.isConnected) return;
    if (floor.node) moved = lightUp(floor, mine);
    told();
  }
  await moved;
  await wait(next + DOWN - performance.now());
  if ($('box').open) await new Promise((done) => { $('box').addEventListener('close', done, { once: true }); });
  if (!house.isConnected) return;
  if (dark.length === 0) order = []; // all of them are counted now: the worst go to the top
  ctx.draw();
}

const textFloor = (one) => ({ id: one.id, one, name: one.name, count: countOf(one) ?? 0, open: () => { showText(one.id); ctx.go('rules'); }, save: (values) => put(one.id, values, one.text) });
const pageFloor = (one, name = 'Help desk page') => ({ id: PAGE, one, name, count: countOf(one) ?? 0, open: () => ctx.go('page'), save: putPage });

function roofOf(legend) {
  const sign = make('p', 'sign');
  sign.setAttribute('aria-hidden', 'true');
  const roof = make('div', 'roof', p(legend, 'legend'), sign);
  roof.insertAdjacentHTML('beforeend', ROOF);
  return roof;
}
function paint(house, name) {
  const sign = house.querySelector('.sign');
  sign.textContent = name;
  sign.style.setProperty('--letters', name.length);
  house.setAttribute('aria-label', `${name} at night`);
}
const streetOf = ({ open, all, words }) => make('li', 'floor street',
  make('div', 'who', make('b', '', 'The doors'), make('small', '', words)), make('div', 'panes', open === null ? null : doors(open, all, 'street')));

// `rest` is what it goes back to when nobody is at a window, and `told` is what it calls every
// time that it has read one more text. It stays dark for `pause` ms at least.
function putUp({ name, legend, floors, street = null, mine, rest, told, pause = 0 }) {
  const front = make('ul', 'floors', ...floors.map((floor) => floorOf(floor, mine.get(floor.id) ?? [])), street && streetOf(street));
  const house = make('section', 'night house', make('div', 'block', roofOf(legend), front), make('i', 'pavement'));
  paint(house, name);
  const leave = () => { if (!$('box').open && performance.now() > quiet) rest(); };
  front.addEventListener('pointerleave', leave);
  front.addEventListener('focusout', ({ relatedTarget }) => { if (relatedTarget && !front.contains(relatedTarget)) leave(); });
  move(floors, mine);
  readAhead({ house, floors, mine, told, pause });
  return house;
}

// A text that was here before and has changed since is read at once, before anything is counted:
// only a sentence or two are new, and its floor does not go dark for a moment.
export function catchUp() {
  const mine = seen.get(ctx.space);
  if (!eye || !mine) return;
  for (const { id, one } of [...book().map(textFloor), pageAsText() && pageFloor(pageAsText())].filter(Boolean)) if (mine.has(id)) read(one);
}

// The company that is open. `street` is how many of the page's ways in are open, out of how
// many, and what to say about them; null without a page.
export function building(street, rest, told) {
  const page = pageAsText();
  const twin = twinOf(company()); // the page is one of the texts too: one floor is enough
  const looking = $('main').querySelector('.house') !== null;
  const { floors, rest: others } = floorsOf(book().filter((one) => one !== twin).map(textFloor), HOUSE.floors - (page ? 1 : 0), looking ? order : []);
  if (page) floors.push(pageFloor(page, twin?.name));
  if (!seen.has(ctx.space)) seen.set(ctx.space, ctx.sample ? outside : new Map());
  const ready = floors.every(({ one }) => isRead(one));
  const lit = floors.some(({ count }) => count > 0);
  order = floors.map(({ id }) => id);

  const more = others.reduce((sum, { count }) => sum + count, 0);
  return {
    house: putUp({
      name: company().name, legend: ready && !lit ? 'A light would be a way round.' : 'Every light is a way round. Press it to put it out.',
      floors, street, mine: seen.get(ctx.space), rest, told,
    }),
    lit: ready && lit,
    undo: last?.space === ctx.space && textNow(last.id)?.text === last.text ? plain('Undo', goBack) : null,
    others: others.length === 0 ? null : make('p', '', `${capital(some(others.length, 'more text', 'more texts'))}${more > 0 ? `, with ${inWords(more)} ${rounds(more)}` : ''}. `, button('See them in Your rules', 'plain inline', () => ctx.go('rules'))),
  };
}

/* ---- from outside ---- */

const LEGEND = 'A floor for each text.\nA window for each sentence.\nPress a light.';

// The sample company's, before anybody goes in. What they press is inside, so `goIn` opens it
// first, and then the same thing is pressed there.
export function fromOutside(own, goIn, rest, told) {
  outside = new Map();
  const floors = [...own.book.map(textFloor), pageFloor(pageAsText(own))].map((floor) => ({
    ...floor,
    open: () => goIn().then(floor.open),
    press: (node) => { const place = lights(ANY).indexOf(node); return goIn().then(() => openLight(place, ANY)); },
  }));
  order = floors.map(({ id }) => id);
  const house = putUp({ name: own.name, legend: LEGEND, floors, mine: outside, rest, told, pause: 800 });
  house.classList.add('outside');
  return house;
}

// With the name of another company on its roof it is a new building: nothing is written there
// yet, so there is not a light on.
export function nameIt(house, name, blank) {
  paint(house, name);
  if (house.classList.contains('blank') === blank) return;
  inTurn(house.querySelectorAll('.lit'));
  house.classList.toggle('blank', blank);
  house.querySelector('.floors').inert = blank;
  house.querySelector('.legend').textContent = blank ? 'Nothing written yet.' : LEGEND;
}
