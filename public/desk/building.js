// The company as its reflection sees it: at night, from the street. A floor for each text, a
// window for each sentence. Where there is a light there is a way round, and somebody in it.

import { survey } from '../engine/book.js';
import { isEnglish, proseOf } from '../engine/pages.js';
import { leave, lookBack, noteOf } from '../engine/register.js';
import { thenSays } from '../engine/then.js';
import { floorsOf, HOUSE, isLit, kept, since, windowsOf } from '../engine/windows.js';
import { POSES } from '../ui/mirror.js';
import { person, REST, stand } from '../ui/person.js';
import { company, ctx } from './ctx.js';
import { putPage } from './page.js';
import { $, actions, button, capital, doors, face, inWords, make, p, plain, say, some, still } from './parts.js';
import { book, countOf, eye, isRead, leftIn, leftInPage, pageAsText, read, readSlowly, wake } from './reading.js';
import { leaving, noteLine, when } from './register.js';
import { asItIs, put, rounds, showText, wayRow } from './rules.js';

export const DARK = 'Not a light on. I hate this street.';
const PAGE = 'page'; // what the help desk follows has a floor too, right above its doors
const APART = 55; // ms between one light and the next
const seen = new WeakMap(); // for each space, its windows as somebody last saw them
let last = null; // the last light that was put out from here, to be able to go back
let quiet = 0; // until then, a window under the mouse says nothing
let order = []; // the floors that are on the screen, from top to bottom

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

const lights = () => [...$('main').querySelectorAll('button.lit')];
export const openFirst = () => { const [node] = lights(); node.focus(); node.click(); };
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
    if (id === PAGE) own.page = old;
    else own.book[at] = old;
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
function lookAt(node) {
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
  const node = lit || left.length > 0 ? button('', `pane ${lit ? 'lit' : 'blind'}`, () => open(floor, one, node)) : make('i', `pane${was ? ' lit was' : ''}`);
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
  const { one, name, count } = floor;
  const ready = isRead(one);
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
  return make('li', `floor${one.who === 'agent' ? ' agent' : ''}${windows.length === 0 ? ' wall' : ''}`,
    make('div', 'who', button(name, 'name', floor.open), make('small', '', words), one.who === 'agent' ? make('small', '', 'An AI agent follows it') : null), panes);
}

/* ---- all of it ---- */

// What has changed since the last look changes in front of whoever is looking, one by one.
function move(house, floors, mine) {
  const moving = [...house.querySelectorAll('.shut, .was')];
  for (const [index, node] of moving.entries()) node.style.setProperty('--wait', `${Math.min(index * APART, 1200)}ms`);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!house.isConnected) return;
    for (const node of moving) node.classList.toggle('shut');
    for (const { id, look } of floors) if (look) mine.set(id, look);
  }));
}

// Everything is dark until it has read what is on the screen. Then it draws once.
async function readAhead(house, floors) {
  const unread = floors.filter(({ one }) => !isRead(one));
  if (unread.length === 0) { if (leftIn() === null) wake(house); return; }
  for (const { one } of unread) await readSlowly(one);
  if (house.isConnected) ctx.draw();
}

const textFloor = (one) => ({ id: one.id, one, name: one.name, count: countOf(one) ?? 0, open: () => { showText(one.id); ctx.go('rules'); }, save: (values) => put(one.id, values, one.text) });
const pageFloor = (one) => ({ id: PAGE, one, name: 'Help desk page', count: leftInPage() ?? 0, open: () => ctx.go('page'), save: putPage });

function roofOf(legend) {
  const sign = p(company().name, 'sign');
  sign.style.setProperty('--letters', company().name.length);
  sign.setAttribute('aria-hidden', 'true');
  const roof = make('div', 'roof', p(legend, 'legend'), sign);
  roof.insertAdjacentHTML('beforeend', ROOF);
  return roof;
}
const streetOf = ({ open, all, words }) => make('li', 'floor street',
  make('div', 'who', make('b', '', 'The doors'), make('small', '', words)), make('div', 'panes', open === null ? null : doors(open, all, 'street')));

// A text that was here before and has changed since is read at once, before anything is counted:
// only a sentence or two are new, and its floor does not go dark for a moment.
export function catchUp() {
  const mine = seen.get(ctx.space);
  if (!eye || !mine) return;
  for (const { id, one } of [...book().map(textFloor), pageAsText() && pageFloor(pageAsText())].filter(Boolean)) if (mine.has(id)) read(one);
}

// `street` is how many of the page's ways in are open, out of how many, and what to say about
// them; null without a page. `rest` is what it goes back to when nobody is at a window.
export function building(street, rest) {
  const page = pageAsText();
  const looking = $('main').querySelector('.house') !== null;
  const { floors, rest: others } = floorsOf(book().map(textFloor), HOUSE.floors - (page ? 1 : 0), looking ? order : []);
  if (page) floors.push(pageFloor(page));
  if (!seen.has(ctx.space)) seen.set(ctx.space, new Map());
  const mine = seen.get(ctx.space);
  const ready = floors.every(({ one }) => isRead(one));
  const lit = floors.some(({ count }) => count > 0);
  order = ready && leftIn() !== null ? floors.map(({ id }) => id) : []; // nobody has a place until all are counted

  const front = make('ul', 'floors', ...floors.map((floor) => floorOf(floor, mine.get(floor.id) ?? [])), street && streetOf(street));
  const house = make('section', 'night house', make('div', 'block', roofOf(ready && !lit ? 'A light would be a way round.' : 'Every light is a way round. Press it to put it out.'), front), make('i', 'pavement'));
  house.setAttribute('aria-label', 'Your company at night');
  const leave = () => { if (!$('box').open && performance.now() > quiet) { face.gaze(null); rest(); } };
  front.addEventListener('pointerleave', leave);
  front.addEventListener('focusout', ({ relatedTarget }) => { if (relatedTarget && !front.contains(relatedTarget)) leave(); });
  move(house, floors, mine);
  readAhead(house, floors);

  const more = others.reduce((sum, { count }) => sum + count, 0);
  return {
    house,
    lit: ready && lit,
    undo: last?.space === ctx.space && textNow(last.id)?.text === last.text ? plain('Undo', goBack) : null,
    others: others.length === 0 ? null : make('p', '', `${capital(some(others.length, 'more text', 'more texts'))}${more > 0 ? `, with ${inWords(more)} ${rounds(more)}` : ''}. `, button('See them in Your rules', 'plain inline', () => ctx.go('rules'))),
  };
}
