// The console: one space, its sections, and whoever holds the key.

import { bringIn } from '../engine/ring.js';
import { sampleCompany, samplePlace } from '../engine/sample.js';
import { newSecret } from '../engine/vault.js';
import { given, unpack } from '../ui/link.js';
import { calls } from './calls.js';
import { campaigns, forgetCampaign } from './campaigns.js';
import { company, ctx } from './ctx.js';
import { keyNews } from './key.js';
import { overview } from './overview.js';
import { forgetPage, page } from './page.js';
import { $, actions, button, forgetDoors, head, make, many, p, plain, say } from './parts.js';
import { eye, load, readSlowly } from './reading.js';
import { results } from './results.js';
import { allRules, forgetRules, rules, showText } from './rules.js';
import { settings } from './settings.js';
import { createSpace, forgetSent, spaceHere } from './space.js';
import { readKey, reason, start } from './start.js';
import { teams } from './teams.js';

const VIEWS = { today: overview, rules, page, teams, campaigns, results, calls, settings };
// Four things to choose from. The ones about practising come out when somebody goes in there.
const MENU = { today: 'Today', rules: 'Your rules', practice: 'Practise it', settings: 'Settings' };
const PRACTICE = { page: 'What to practise', teams: 'Teams', campaigns: 'Campaigns', results: 'Results', calls: 'Strange calls' };
const KEY = 'espejo.desk';
let view = 'today';

/* ---- drawing ---- */

function menu() {
  const inside = Object.hasOwn(PRACTICE, view);
  const item = ([id, title], kind = 'item') => {
    const node = button(title, kind, () => { if (id === 'rules') allRules(); go(id === 'practice' ? 'page' : id); });
    const { length } = ctx.space.state.reports;
    if (length > 0 && id === (inside ? 'calls' : 'practice')) node.append(make('b', '', id === 'calls' ? String(length) : many(length, 'call')));
    if (id === view) node.setAttribute('aria-current', 'page');
    if (id === 'practice') node.setAttribute('aria-expanded', String(inside));
    return node;
  };
  $('menu').replaceChildren(...Object.entries(MENU).flatMap((one) => [item(one), ...(one[0] === 'practice' && inside ? Object.entries(PRACTICE).map((each) => item(each, 'item inner')) : [])]));
  $('company').textContent = company().name;
}

// On a phone the menu and the wide tables slide sideways: start where today is, in what the
// names on the left leave free.
const centre = (box, node, names = 0) => { if (box && node) box.scrollLeft = node.offsetLeft - box.offsetLeft - (box.clientWidth + names - node.offsetWidth) / 2; };

function draw() {
  if (!ctx.space) return;
  menu();
  const nodes = VIEWS[view]().filter(Boolean);
  if (ctx.sample) {
    const theirs = ctx.mine && view === 'rules';
    nodes.unshift(make('p', 'sample', `A sample company. ${theirs ? 'Your rule came in the link; it was not sent to anybody.' : 'The page and the counting are real; the people and their numbers are invented.'} `,
      theirs ? plain('See its window', () => go('today')) : null, plain('Open your own', () => leave())));
  } else if (ctx.space.alone && !['rules', 'settings'].includes(view)) {
    nodes.unshift(make('p', 'sample', 'Here your space stays locked in this browser, and other phones can’t join it. With the server that comes with Espejo, they can. ',
      Object.assign(make('a', '', 'See how one rings'), { href: '../app/#demo=staff' })));
  }
  $('main').replaceChildren(...keyNews(), ...nodes);
  centre($('menu'), $('menu').querySelector('[aria-current]'));
  centre($('main').querySelector('.scroll:has(.timeline)'), $('main').querySelector('.weeks .now'), $('main').querySelector('.weeks .name')?.offsetWidth);
}

export function go(id = view) {
  view = VIEWS[id] ? id : 'today';
  if (location.hash !== `#${view}`) history.pushState(null, '', `#${view}`);
  draw();
  scrollTo({ top: 0, behavior: 'instant' });
  $('main').focus({ preventScroll: true });
}
Object.assign(ctx, { draw, go });
// Where the sample opens: on the rule that somebody brought (`ctx.mine`), or on its first page.
function home() {
  if (ctx.mine) showText(ctx.mine);
  return ctx.mine ? 'rules' : 'today';
}
addEventListener('popstate', () => {
  const id = location.hash.slice(1);
  if (!ctx.space || !(VIEWS[id] || (ctx.sample && isSample(id)))) return;
  view = VIEWS[id] ? id : home();
  draw();
});

// Anything that could not be saved says so, on top of what you were doing.
addEventListener('unhandledrejection', ({ reason: error }) => {
  const words = make('p', 'problem banner', `That was not saved. ${error instanceof Error ? reason(error) : ''}`);
  words.setAttribute('role', 'alert');
  $('main').querySelector('.banner')?.remove();
  $('main').prepend(words);
});

/* ---- opening and closing ---- */

export async function enter(secret, fresh = null) {
  const space = await spaceHere({ map: ctx.map, secret, server: ctx.server });
  if (fresh) await space.start(fresh);
  else await space.load();
  localStorage.setItem(KEY, space.secret); // another one, if it was changing when this was closed
  await space.refresh();
  Object.assign(ctx, { space, sample: false });
  $('console').dataset.open = 'yes';
  view = 'today';
  menu();
  // A change that did not reach the phones last time reaches them now.
  if (!fresh) await space.share().catch(() => {});
}

// With `rule`, it is one more of the company's texts, and the first thing on the screen.
export async function openSample(rule = null, own = sampleCompany(ctx.map, ctx.pages, ctx.day, rule)) {
  if (rule) own.book[0] = { ...rule, id: own.book[0].id };
  const space = await createSpace({ map: ctx.map, secret: newSecret(), call: await samplePlace(own, ctx.day) });
  await space.start(own);
  await space.refresh();
  Object.assign(ctx, { space, sample: true, mine: rule && own.book[0].id });
  $('console').dataset.open = 'yes';
  view = home();
  if (!rule && location.hash !== '#sample') history.replaceState(null, '', '#sample');
  draw();
  $('main').focus({ preventScroll: true });
}

export function leave() {
  const theirs = ctx.sample && localStorage.getItem(KEY); // out of the sample and into the one they have
  if (!ctx.sample) { localStorage.removeItem(KEY); forgetSent(); }
  Object.assign(ctx, { space: null, sample: false, mine: null });
  forgetPage(); forgetRules(); forgetCampaign(); forgetDoors();
  history.replaceState(null, '', location.pathname);
  if (theirs) location.reload();
  else welcome();
}

function welcome(problem) {
  delete $('console').dataset.open;
  $('menu').replaceChildren();
  $('company').textContent = '';
  $('main').replaceChildren(...start(problem).filter(Boolean));
}

// Browsers give a page nothing to lock with unless its address is a secure one.
function noLock() {
  say('A door with no lock. How kind.', 'amused');
  $('main').replaceChildren(head('Open Espejo on a secure address.', 'What you write here is locked in your browser before it goes anywhere, and a browser only does that on an address that starts with https, or on the same computer that Espejo runs on (http://localhost).'));
}

/* ---- the first thing ---- */

const isSample = (words) => /^sample\b/.test(words);
// Anybody can make a link: what does not open, or has something to dial in it, is no rule. The
// one that comes through stays in the address, so that Back and a second look find it there.
const ruleIn = (packed) => (given(packed) ? unpack(packed).trim() : '');
async function brought() {
  const words = new URLSearchParams(location.hash.slice(1));
  const text = ruleIn(words.get('sample'));
  if (!text) return null;
  $('main').replaceChildren(head('Reading it.'));
  await load();
  const rule = bringIn(eye, { text, was: ruleIn(words.get('was')) }, ctx.day);
  await readSlowly(rule);
  return rule;
}

const [, key] = /^#k=(.+)$/.exec(location.hash) ?? [];
const wanted = location.hash.slice(1);
if (key) history.replaceState(null, '', location.pathname); // it does not stay where people can read it
const mine = localStorage.getItem(KEY);
const secret = key ? readKey(`#k=${key}`) : mine;

// Somebody could send a link to a space of their own, and wait for you to write in it.
const another = (from) => new Promise((done) => {
  say('Whose key is that?', 'spying');
  $('main').replaceChildren(
    head('This link opens another space.', 'You already have one in this browser. If you did not expect this link, stay in yours: whoever sent it could read what you write in theirs.'),
    actions(button('Stay in mine', 'answer big', () => done(mine)), plain('Open the other one', () => { forgetSent(); done(from); })),
    p('Before you change, make sure you have kept your own key. It is under Settings.', 'fine'),
  );
});

if (!globalThis.crypto?.subtle) noLock();
else if (isSample(wanted)) await openSample(await brought().catch(() => null));
else if (key && !secret) welcome('That is not a whole key.');
else if (secret) {
  try {
    await enter(key && mine && mine !== secret ? await another(secret) : secret);
    go(VIEWS[wanted] ? wanted : 'today');
  } catch (error) {
    welcome(reason(error));
  }
} else welcome();

// People answer while this is open. Look again when somebody comes back to it.
const busy = () => !ctx.space || ctx.sample || document.hidden || $('box').open || $('main').querySelector('.keeping') || document.activeElement?.matches('input, textarea, select');
const shown = ({ state, rekeyed }) => JSON.stringify([state.results, state.reports, rekeyed]);
async function lookAgain() {
  if (busy()) return;
  const before = shown(ctx.space);
  // Somebody has changed the key: what is on the screen goes too.
  await ctx.space.refresh().catch((error) => { if (error.closed) location.reload(); });
  if (!busy() && shown(ctx.space) !== before) draw();
}
setInterval(lookAgain, 20_000);
document.addEventListener('visibilitychange', async () => {
  if (busy()) return;
  if (await ctx.space.again().catch(() => false) && !busy()) draw();
  lookAgain();
});
$('box').addEventListener('click', ({ target }) => { if (target === $('box')) $('box').close(); });
