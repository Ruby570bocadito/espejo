// What every part of the app draws on: the reflection above, your answers below.

import { drawDoors, $, button, make, speakingTime, spoken, still } from '../ui/dom.js';
import { createMirror } from '../ui/mirror.js';
import { LANGUAGES, speaker } from '../learn/words.js';
import { createPhone } from './phone.js';
import { speak } from './sound.js';

export * from '../ui/dom.js';
export const app = $('app');
export const phone = createPhone();
export const face = createMirror(null, $('face'), '');

const native = navigator.languages.map((one) => one.slice(0, 2)).find((one) => LANGUAGES.includes(one));
export const language = () => phone.state.language ?? native ?? phone.state.team?.pack.language ?? 'en';
export let text = speaker(language());
export const t = (name, values) => text.words(name, values);
export const pick = (pair) => text.pick(pair);

export function setLanguage(value) {
  if (value) phone.set({ language: value });
  text = speaker(language());
  document.documentElement.lang = text.language;
  document.title = t('title');
  for (const [id, name] of [['close', 'close'], ['settings', 'settings']]) $(id).setAttribute('aria-label', t(name));
}

// The first word of a sentence, if it is short, does not stay behind at the end of a row.
function tied(words) {
  for (let at = words.length - 3; at > 0; at -= 2) {
    if (/[.?!]$/.test(words[at - 2].textContent) && words[at].textContent.length < 6) words.splice(at, 3, make('span', 'tied', ...words.slice(at, at + 3)));
  }
  return words;
}

export function say(line, pose) {
  $('line').replaceChildren(...tied(spoken(line)));
  if (pose) face.it(pose);
  face.talk(speakingTime(line) / 1000 + 0.15);
  if (phone.state.sound) speak(line, text.language, (seconds) => face.talk(seconds));
}

// Doors: how many are ajar out of how many, or one by one: 'now', 'kept', 'ajar' or ''.
export function doors(open, all) {
  const list = $('doors');
  if (Array.isArray(open)) {
    while (list.children.length < open.length) list.append(make('li'));
    while (list.children.length > open.length) list.lastChild.remove();
    open.forEach((state, index) => { list.children[index].className = state; });
  } else {
    while (list.children.length > (all ?? 0)) list.lastChild.remove();
    for (const door of list.children) door.classList.remove('now', 'kept');
    drawDoors(list, open ?? 0, all ?? 0);
  }
}

// Where you have to answer, everything is seen at once.
const ASKS = ['call', 'ends', 'prompts'];

export function show(screen, { where = null, tabs = false, note = '', below = [] }) {
  app.dataset.screen = screen;
  app.toggleAttribute('data-asks', ASKS.includes(screen));
  app.toggleAttribute('data-tabs', tabs);
  $('close').hidden = tabs || screen === 'start';
  $('settings').hidden = !tabs && screen !== 'start';
  $('where').textContent = where ?? phone.state.team?.pack.team ?? 'Espejo';
  $('note').textContent = note;
  fill(below);
}

export function fill(nodes) {
  const below = $('below');
  const next = nodes.filter(Boolean);
  // What was on top and stays there is not taken out and put back: whatever moves in it would
  // start again.
  if (next[0] === below.firstElementChild) {
    while (below.lastChild !== next[0]) below.lastChild.remove();
    below.append(...next.slice(1));
  } else below.replaceChildren(...next);
  below.scrollTop = 0;
  document.scrollingElement.scrollTop = 0; // with little height it is the page that scrolls
  below.focus({ preventScroll: true });
}

export const p = (words, className = '') => make('p', className, words);
export const h1 = (words) => make('h1', '', words);
export const h2 = (words) => make('h2', '', words);
export const big = (words, action) => button(words, 'answer big', action);
export const plain = (words, action) => button(words, 'plain', action);

// What the company wrote stays in its own language, whatever the phone speaks.
export function theirs(node, language = phone.state.team.pack.language ?? 'en') {
  node.lang = language;
  return node;
}

// What one of its texts is called. The rule that came in a link has no name but ours.
export function titleOf(id, name = phone.state.team.pack.own[id].name) {
  return id === phone.state.team.linked ? theirs(make('span', '', t('mine')), text.language) : theirs(make('span', '', name));
}

// The company's own sentence for a rule, or ours if it has none.
export function rulePaper(id, rules) {
  const own = phone.state.team?.pack.rules?.[id];
  return make('div', 'paper', make('small', '', t(own ? 'pageSays' : 'ruleSays')), own ? theirs(p(own, 'quote')) : p(pick(rules[id].then), 'quote'));
}

// Without a connection, what the company wrote is only the copy this phone keeps.
export function copyNote() {
  const { read, sample } = phone.state.team ?? {};
  return phone.offline && read && !sample ? p(t('copy', { day: text.date(read) }), 'fine') : null;
}

/* ---- so that nobody misses it ---- */

// What appears under the edge of the screen comes up into view.
export const reveal = (node) => node.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });

// Lines that a screen reader says by itself when they change: at once if something went
// wrong. The same words again are said again, because the line is empty for a moment.
const spokenLine = (role) => (className = '') => {
  const node = p('', className);
  node.setAttribute('role', role);
  return node;
};
export const status = spokenLine('status');
export const problem = () => spokenLine('alert')('problem');
export function tell(node, words, last = node) {
  node.textContent = '';
  setTimeout(() => { node.textContent = words; reveal(last); }, 40);
}

// Crossed out, and it does nothing more, but the focus stays where it was.
export const crossOut = (node) => node.setAttribute('aria-disabled', 'true');
export const isCrossed = (node) => node.getAttribute('aria-disabled') === 'true';

/* ---- where you are ---- */

// The four tabs sit under everything, and the first screen for whoever is new. A call or a
// lesson opens on top of them, and the phone's own back button closes it.
const screens = {};
let tab = 'today';
let leaving = null;
let under = null; // what to draw again when the second thing on top closes
const depth = () => Number(history.state?.inside ?? 0);

export function setTabs(all) {
  Object.assign(screens, all);
}
export function go(name = tab) {
  leaving?.();
  leaving = null;
  under = null;
  tab = name;
  for (const one of $('tabs').children) {
    if (one.dataset.tab === name) one.setAttribute('aria-current', 'page');
    else one.removeAttribute('aria-current');
  }
  screens[name]();
}
// Whatever a link opens has nothing under it: from there, going back is going back to the link.
export function open(draw, whenLeft = null, over = true) {
  leaving?.();
  leaving = whenLeft;
  if (over && depth() === 0) history.pushState({ inside: 1 }, '');
  draw();
}
// A text on top of a search, a story on top of their list: going back shows that again.
export function openOver(again, draw) {
  under = { again, at: depth() };
  history.pushState({ inside: depth() + 1 }, '');
  app.classList.remove('in'); // it leans back while somebody reads
  draw();
}
// The screen there is now, to come back to it as it was.
export function here() {
  const [{ className, dataset: { screen } }, where, below] = [app, $('where').textContent, [...$('below').children]];
  return () => { app.className = className; show(screen, { where, below }); };
}
// Goes back one step, or all the way to one of the tabs.
export function close(name) {
  if (name) { tab = name; under = null; }
  if (depth() === 0) go();
  else history.go(name ? -depth() : -1);
}
addEventListener('popstate', () => {
  const was = under;
  under = null;
  if (was?.at === depth()) was.again();
  else if (screens[tab]) go();
});
$('close').addEventListener('click', () => close());
