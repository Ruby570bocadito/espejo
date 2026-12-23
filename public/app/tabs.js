// The four tabs, and the settings behind them.

import { calendar, onNow, pickExtra, today as day } from '../engine/practice.js';
import { CASES, DESK_RULES, RULES, STAFF_RULES } from '../learn/more.js';
import { isOwn } from '../learn/own.js';
import { HAPPENED, LANGUAGES, WANTED } from '../learn/words.js';
import { book, look, textOf, whole } from './book.js';
import { isHere, ruleRow, startCalls } from './call.js';
import { cases, changed, changes, hole, prompts, spot, startExtra, unseen, wholeRules } from './lessons.js';
import { sessionCode } from './session.js';
import { $, big, button, close, copyNote, doors, fill, go, h1, h2, language, make, open, p, phone, pick, plain, problem, say, setLanguage, show, status, t, tell, text, theirs } from './screen.js';
import { canSpeak } from './sound.js';

const team = () => phone.state.team;
// A company's own list and its texts that ring. If it has none yet, everything there is for that
// kind of work: there is always something to practise.
export function myRules() {
  const { kind, own, rules } = team()?.pack ?? {};
  const theirs = Object.keys({ ...rules, ...own });
  return theirs.length > 0 ? theirs : [...new Set([...STAFF_RULES, ...(kind === 'staff' ? [] : DESK_RULES)])];
}
const kept = (id) => phone.state.memory.rules?.[id]?.last;

function myDoors() {
  const all = myRules().map(kept);
  const count = (value) => all.filter((one) => one === value).length;
  doors(all.map((one) => (one === undefined ? '' : one ? 'kept' : 'ajar')));
  if (count(undefined) === all.length) return t('doorsNone', { all: all.length });
  if (count(false) > 0) return t('doorsSome', { n: count(false), all: all.length });
  return count(undefined) > 0 ? t('doorsLeft', { n: count(true), left: count(undefined) }) : t('doorsShut', { all: all.length });
}

/* ---- today ---- */

function today() {
  const { now, next } = phone.round();
  const [round] = now;
  const { pack, gone } = team() ?? {};
  const notice = pack?.notice ? make('div', 'paper', make('small', '', t('from', { company: pack.company })), theirs(p(pack.notice.text))) : null;
  const fresh = unseen().length === 0 ? null : way('changed', 'changedText', () => changed(unseen()));
  const note = myDoors();
  const warm = () => startCalls({ rules: warmUp() });

  // What there is to do comes first, so that no screen is too small for it.
  if (round) {
    say(t(`itCalls${phone.calls(round).scenes.length}`), 'awake');
    return show('today', { tabs: true, note, below: [
      make('div', '', p(t('weekOf', { n: round.number, all: round.of }), 'fine'), h1(t('week'))),
      big(t('ring'), () => startCalls({ rules: round.rules, round, after: () => extraOf(round) })),
      p(t('until', { day: text.date(round.to) }), 'fine'), notice, fresh,
      make('ul', 'list', ...round.rules.map((id) => make('li', '', ruleRow(id, kept(id))))), copyNote(),
    ] });
  }

  if (gone) {
    say(t('itIdle'), 'amused');
    return show('today', { tabs: true, note, below: [
      h1(t('goneTitle')), p(t('gone', { company: pack.company })), big(t('goneLink'), () => go('start')), plain(t('warmUp'), warm),
    ] });
  }

  const extra = extraLeft();
  say(t(extra || next ? 'itRest' : 'itIdle'), extra || next ? 'awake' : 'amused');
  if (next && phone.state.done.length === 0) say(t('itLater'), 'shrug');
  show('today', { tabs: true, note, below: [
    h1(!team() ? t('alone') : phone.state.done.length > 0 ? t('weekDone') : next ? t('firstOn', { day: text.date(next.from) }) : t('nothingOn')),
    next && phone.state.done.length > 0 ? p(t('nextOn', { day: text.date(next.from) })) : null,
    extra ? big(t('extraToday'), () => extraOf(extra)) : big(t('warmUp'), warm),
    notice, fresh, copyNote(),
  ] });
}

// The rules you have not tried, or keep worst, first.
function warmUp() {
  const score = (id) => { const { seen = 0, kept: good = 0 } = phone.state.memory.rules?.[id] ?? {}; return seen ? 1 + good / seen : 0; };
  return myRules().sort((a, b) => score(a) - score(b)).slice(0, 3);
}

// Something else for the week, the same for the whole team, once the calls are done.
const extraName = (round) => pickExtra(round, { cases: CASES, words: wholeRules().own ? 3 : 0 });
function extraLeft() {
  if (!team() || team().gone) return null;
  const { done } = onNow(team().pack.campaigns, day(), team().joined, phone.state.done);
  return done.find(({ id }) => !phone.state.extras.includes(id)) ?? null;
}
function extraOf(round) {
  const name = extraName(round);
  phone.set({ extras: [...phone.state.extras, round.id].slice(-200) });
  startExtra(name);
}

/* ---- practise ---- */

const way = (title, words, action) => {
  const row = button(t(title), 'way', action);
  row.append(make('small', '', t(words)));
  return row;
};

function practise() {
  const note = myDoors();
  say(t('itPractise'), 'spying');
  show('practise', { tabs: true, note, below: [
    h1(t('ways')),
    make('div', 'list',
      way('prompts', 'promptsText', prompts), way('spot', 'spotText', () => spot()), way('hole', 'holeText', hole),
      changes().length > 0 ? way('changed', 'changedText', () => changed()) : '',
      way('cases', 'casesText', () => cases()), way('session', 'sessionText', () => sessionCode()), ...longStory()),
    h2(t('yourRules')), p(t('yourRulesText'), 'fine'),
    make('ul', 'list', ...myRules().map((id) => make('li', '', ruleRow(id, kept(id), () => ringAbout(id))))),
  ] });
}

// It rings about one of your rules. What the company has changed in it since you last answered
// comes first.
function ringAbout(id) {
  if (!isHere({ rule: id })) { go(); return; }
  const ring = () => startCalls({ rules: [id] });
  const fresh = phone.news(id);
  if (fresh.length === 0) { ring(); return; }
  open(() => {
    doors([]);
    say(t('itNews'), 'uneasy');
    whole(textOf(id) ?? { title: pick(RULES[id].name), text: team().pack.rules[id] }, { fresh, foot: big(t('ring'), ring) });
  });
}

// Dani's week is a page of its own, and the phone keeps no copy of it: it is worth asking
// before going, because without a connection there is nothing to come back from.
function longStory() {
  const told = status('why');
  const link = Object.assign(make('a', 'way', t('long'), make('small', '', t('longText'))), { href: '../dani.html' });
  link.addEventListener('click', async (event) => {
    event.preventDefault();
    const { ok } = await fetch(link.href, { method: 'HEAD' }).catch(() => ({ ok: false }));
    if (ok) location.assign(link.href);
    else tell(told, t('longOffline'));
  });
  return [link, told];
}

/* ---- the card ---- */

const dial = (number) => {
  const node = make('a', 'tel', t('deskCall'), make('b', '', number));
  node.href = `tel:${number.replace(/[^\d+*#]/g, '')}`;
  return node;
};

function card() {
  const number = team()?.pack.call;
  doors([]);
  say(t('itCard'), 'hurt');
  show('card', { tabs: true, below: [
    h1(t('cardTitle')),
    number ? dial(number) : p(t('deskNone')),
    book().length > 0 ? way('bookTitle', 'bookText', () => look()) : null,
    make('ul', 'list', ...myRules().filter((id) => !isOwn(id)).map((id) => make('li', 'paper', make('small', '', pick(RULES[id].when)), p(pick(RULES[id].then), 'why')))), copyNote(),
  ] });
}

/* ---- a strange call ---- */

function choices(name, type, title, options) {
  const chips = Object.entries(options).map(([value, words]) => make('label', '', Object.assign(make('input'), { type, name, value }), pick(words)));
  return make('fieldset', 'field', make('legend', '', t(title)), make('div', 'chips', ...chips));
}
function field(id, title, node) {
  const label = Object.assign(make('label', '', t(title)), { htmlFor: id });
  return make('div', 'field', label, Object.assign(node, { id }));
}

function strange() {
  doors([]);
  say(t('itStrange'), 'uneasy');
  if (!team() || team().gone) return show('strange', { tabs: true, below: [h1(t('strangeTitle')), p(t('strangeAlone'))] });

  const wanted = choices('wanted', 'checkbox', 'strangeWanted', WANTED);
  const happened = choices('happened', 'radio', 'strangeWhat', HAPPENED);
  const more = Object.assign(make('textarea'), { maxLength: 800, rows: 3, spellcheck: false }); // some browsers send what they check
  const reach = Object.assign(make('input'), { type: 'text', maxLength: 120, autocomplete: 'tel' });
  const wrong = problem();
  happened.addEventListener('change', () => { wrong.textContent = ''; });
  const chosen = (group) => [...group.querySelectorAll(':checked')].map(({ value }) => value);

  const send = big(t('strangeSend'), async () => {
    const [what] = chosen(happened);
    if (!what) { wrong.textContent = t('strangePick'); return; }
    send.disabled = true;
    send.textContent = t('wait');
    const number = team().pack.call; // it goes with the rest if the link is not good any more
    const how = await phone.report({ day: day(), wanted: chosen(wanted), happened: what, more: more.value.trim(), reach: reach.value.trim() }).catch(() => 'later');
    const lost = how === 'gone';
    say(t(lost ? 'itIdle' : 'itStrangeSent'), lost ? 'amused' : 'hurt');
    const ring = number && (what !== 'nothing' || lost) ? dial(number) : null;
    fill([
      h1(t({ sent: 'strangeSent', sample: 'strangeSample', gone: 'strangeGone' }[how] ?? 'strangeLater')),
      what === 'nothing' || lost ? null : p(t('strangeNow')),
      ring, (ring ? plain : big)(t('done'), () => go('today')),
    ]);
  });
  show('strange', { tabs: true, below: [
    h1(t('strangeTitle')), p(t('strangeText')), wanted, happened,
    field('more', 'strangeMore', more), field('reach', 'strangeReach', reach), wrong, send, p(t('strangeLocked'), 'fine'),
  ] });
}

/* ---- settings ---- */

const toggle = (title, words, on, change) => {
  const box = Object.assign(make('input'), { type: 'checkbox', checked: on });
  box.setAttribute('role', 'switch');
  box.addEventListener('change', () => change(box.checked));
  return make('label', 'switch', make('span', '', t(title), words && make('small', '', t(words))), box);
};

export function privacy() {
  const { few, people } = team()?.pack ?? {};
  const told = few ? ['leavesFew'] : ['leaves1', 'leaves2', ...(people ? ['leavesSize'] : []), 'leaves3', 'leaves4'];
  return make('details', 'paper', make('summary', '', t('leaves')), ...told.map((name) => p(t(name, { n: people }), 'fine')));
}

const coming = () => (team()?.sample ? [] : phone.coming());

function saveCalendar() {
  const file = calendar({ name: t('reminder'), words: t('reminderText'), link: `${team().server}app/`, list: coming() });
  const link = Object.assign(make('a'), { href: URL.createObjectURL(new Blob([file], { type: 'text/calendar' })), download: 'espejo.ics' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

// On Android the app itself can remind you; in a browser, your calendar can.
export function planReminders() {
  const native = window.EspejoPhone;
  if (!native || !phone.state.remind) return;
  native.remind(JSON.stringify(coming().slice(0, 60).map(({ id, from }) => ({ id, at: new Date(`${from}T09:00:00`).getTime(), title: t('reminder'), text: t('reminderText') }))));
}
function reminders() {
  const native = window.EspejoPhone;
  if (coming().length === 0) return null;
  if (!native) return way('calendar', 'calendarText', saveCalendar);
  if (native.reminders() === 'off') return p(t('remindOff'), 'fine');
  return toggle('remind', 'remindOn', Boolean(phone.state.remind) && native.reminders() === 'on', (on) => {
    phone.set({ remind: on });
    if (!on) return native.remind('[]');
    if (native.reminders() === 'ask') native.askReminders();
    planReminders();
  });
}
addEventListener('reminders', () => { planReminders(); settings(); });

let installer = null;
addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); installer = event; });
const standalone = () => Boolean(window.EspejoPhone) || matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function install() {
  if (standalone()) return null;
  if (installer) return way('install', 'installText', () => { installer.prompt(); installer = null; });
  return /iPhone|iPad/.test(navigator.userAgent) ? make('div', 'paper', p(t('install'), 'why'), p(t('installApple'), 'fine')) : null;
}

export function settings() {
  open(() => {
    doors([]);
    say(t('itHello'), 'awake');
    const chips = make('fieldset', 'field', make('legend', '', t('language')), make('div', 'chips', ...LANGUAGES.map((value) => {
      const box = Object.assign(make('input'), { type: 'radio', name: 'language', value, checked: value === language() });
      box.addEventListener('change', () => { setLanguage(value); drawTabs(); settings(); document.querySelector('[name="language"]:checked').focus({ preventScroll: true }); });
      return make('label', '', box, { en: 'English', es: 'Español' }[value]);
    })));
    const forget = plain(t('leave'), () => {
      const asked = Object.assign(p(t('leaveWhat')), { tabIndex: -1 });
      forget.replaceWith(asked, big(t('leaveSure'), () => { phone.forget(); setLanguage(); drawTabs(); close('start'); }), plain(t('leaveNo'), () => close()));
      asked.focus();
    });
    show('settings', { where: t('settings'), below: [
      chips,
      canSpeak(text.language) ? toggle('sound', 'soundText', phone.state.sound, (on) => { phone.set({ sound: on }); if (on) say(t('itHello')); }) : null,
      reminders(), install(), privacy(), way('otherTeam', 'otherTeamText', () => close('start')), forget,
    ] });
  });
}

/* ---- the bar at the bottom ---- */

const ICONS = {
  today: 'M3 4.6L8.2 2L11 8L8.1 10.4C9.3 13 11 14.7 13.6 15.9L16 13L22 15.8L19.4 21C9.6 21.6 2.4 14.4 3 4.6Z',
  practise: 'M4 2H20V22H4ZM12 4.4V19.6H17.6V4.4Z',
  card: 'M2 4H22V20H2ZM4.6 8V10.4H12V8ZM4.6 13.6V16H16V13.6Z',
  strange: 'M2 3H22V17H12L6 22V17H2ZM10.8 5.6V10.8H13.2V5.6ZM10.8 12.4V14.6H13.2V12.4Z',
};
export const TABS = { today, practise, card, strange };

export function drawTabs() {
  $('tabs').replaceChildren(...Object.keys(TABS).map((name) => {
    const node = button('', 'tab', () => go(name));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', ICONS[name]);
    path.setAttribute('fill-rule', 'evenodd');
    svg.append(path);
    node.append(svg, t(name));
    node.dataset.tab = name;
    return node;
  }));
  $('face').classList.toggle('ears', team()?.pack.kind === 'staff');
}
