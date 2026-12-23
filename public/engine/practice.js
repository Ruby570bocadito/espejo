// From a page to people: which rules to practise, when, and what practice says about it.
//
// A written rule is not yet a followed rule. So there are two counts of the same thing:
// the ways in that the page leaves on paper, and the ways in that are left once a rule
// only counts when nearly everybody kept it, the last time their reflection rang.

import { waysIn } from './graph.js';

export const KEPT = 0.9; // nine in ten, or the rule is still open
export const GROUP = 5; // the server never shows fewer people than this

const DAY = 86_400_000;
export const toDay = (date) => date.toISOString().slice(0, 10);
export const addDays = (day, count) => toDay(new Date(Date.parse(`${day}T12:00:00Z`) + count * DAY));
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);
// The day it is here, not in Greenwich.
export const today = (now = new Date()) => toDay(new Date(now.getTime() - now.getTimezoneOffset() * 60_000));
export const mondayAfter = (day) => addDays(day, (8 - new Date(`${day}T12:00:00Z`).getUTCDay()) % 7 || 7);

/* ---- campaigns ---- */

// Weeks are counted from the start. "again" comes back every eight weeks, because what
// people learn about this fades within months.
export const KINDS = {
  page: { weeks: [0, 1, 2, 3] },
  holidays: { weeks: [0], rules: { desk: ['reset_callback', 'phone_callback', 'manager'], staff: ['check_the_desk', 'own_prompts'] } },
  starters: { weeks: [0, 1, 2], fromJoining: true },
  after: { weeks: [0, 1] },
  again: { weeks: [0, 8, 16, 24, 32, 40] },
  own: { weeks: [0, 1, 4, 5] }, // the company's own texts, and again a month later
};

// What each rule is worth: how many ways in come back if people do not keep this one.
export function worth(map, { clues, habits }, id) {
  if (!habits.includes(id)) return 0;
  return waysIn(map, { clues, habits: habits.filter((one) => one !== id) }).length - waysIn(map, { clues, habits }).length;
}

// The rules a team can practise: the ones its page says, for the work it does. The most
// useful first, and the ones that did not stick last time before any other.
export function rulesFor(map, state, allowed, weak = []) {
  const value = Object.fromEntries(allowed.map((id) => [id, worth(map, state, id)]));
  return allowed.filter((id) => state.habits.includes(id))
    .sort((a, b) => Number(weak.includes(b)) - Number(weak.includes(a)) || value[b] - value[a]);
}

// Two rules a week, or three if that is what it takes to ask about all of them. Once they
// have all come up, round again from the most useful one.
export function planWeeks(kind, rules) {
  if (rules.length === 0) return [];
  const { weeks } = KINDS[kind];
  const each = Math.min(rules.length, Math.max(2, Math.min(3, Math.ceil(rules.length / weeks.length))));
  return weeks.map((week, index) => ({ week, rules: Array.from({ length: each }, (_, i) => rules[(index * each + i) % rules.length]) }));
}

// The weeks of a campaign as dates. For new people it starts the day they join. A week keeps
// its number even if there is nothing left to ask in it: its text may have been taken away.
export function rounds(campaign, joined = null) {
  const start = KINDS[campaign.kind].fromJoining ? joined : campaign.start;
  if (!start) return [];
  return campaign.weeks.map(({ week, rules }, index) => ({
    id: `${campaign.id}.${index + 1}`, campaign: campaign.id, number: index + 1, of: campaign.weeks.length, rules,
    from: addDays(start, week * 7), to: addDays(start, week * 7 + 6),
  }));
}

// What is on today, and what comes next.
export function onNow(campaigns, day, joined, done = []) {
  const all = campaigns.flatMap((campaign) => rounds(campaign, joined)).filter(({ rules }) => rules.length > 0);
  return {
    now: all.filter(({ id, from, to }) => from <= day && day <= to && !done.includes(id)),
    done: all.filter(({ id, from, to }) => from <= day && day <= to && done.includes(id)),
    next: all.filter(({ from }) => from > day).sort((a, b) => a.from.localeCompare(b.from))[0] ?? null,
  };
}

/* ---- on the phone ---- */

const seeded = (text) => [...text].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 7);

// Three rings: this week's rules, and then the one this phone keeps worst. A scene that
// has not been heard for the longest time goes first.
export function pickScenes(scenes, rules, memory = {}, count = 3) {
  const heard = memory.heard ?? [];
  const last = (id) => heard.lastIndexOf(id);
  const slips = (id) => { const { seen = 0, kept = 0 } = memory.rules?.[id] ?? {}; return seen ? 1 - kept / seen : 0; };
  const known = Object.keys(memory.rules ?? {}).filter((id) => !rules.includes(id) && slips(id) > 0 && scenes.some(({ rule }) => rule === id)).sort((a, b) => slips(b) - slips(a));
  const wanted = [...rules, ...known, ...rules, ...rules].slice(0, count);
  const picked = [];
  for (const rule of wanted) {
    const free = scenes.filter((one) => one.rule === rule && !picked.includes(one)).sort((a, b) => last(a.id) - last(b.id));
    if (free.length > 0) picked.push(free[0]);
  }
  return picked;
}

// The same extra for the whole team in the same week, so that they can talk about it.
export function pickExtra(round, { cases, words }) {
  const own = cases.find((one) => round.rules.includes(one.rule));
  const choices = [round.rules.includes('own_prompts') && 'prompts', own && `case:${own.id}`, words >= 3 && 'hole', 'spot'].filter(Boolean);
  return choices[seeded(round.id) % choices.length];
}

// What this phone remembers. Only the first answer to a scene counts: after that, you
// have been told.
export function remember(memory, answers) {
  const rules = structuredClone(memory.rules ?? {});
  for (const { rule, kept } of answers) {
    const before = rules[rule] ?? { seen: 0, kept: 0 };
    rules[rule] = { seen: before.seen + 1, kept: before.kept + (kept ? 1 : 0), last: kept };
  }
  return { ...memory, rules, heard: [...(memory.heard ?? []), ...answers.map(({ scene }) => scene).filter(Boolean)].slice(-60) };
}

// How much your reflection copies you: the share of your rules you kept last time.
export const tamed = (memory, rules) => (rules.length === 0 ? 0 : rules.filter((id) => memory.rules?.[id]?.last).length / rules.length);

// What leaves the phone: for each rule of the week, that it came up and whether it was
// kept. A rule that came up twice was kept only if it was kept both times. Whatever somebody
// did, they leave as many marks behind: how many there are says nothing.
export function marksOf(round, answers) {
  return round.rules.flatMap((rule) => {
    const own = answers.filter((answer) => answer.rule === rule);
    if (own.length === 0) return [];
    return [`tried ${rule}`, `${own.every(({ kept }) => kept) ? 'kept' : 'slipped'} ${rule}`];
  });
}

/* ---- in the console ---- */

// Adds up what the teams' phones have sent, keeping only the last time each team was
// asked about each rule, or the first. It can only add what the server already shows.
export function tally(teams, which = 'last') {
  const total = {};
  const way = which === 'first' ? -1 : 1;
  for (const { rounds: played } of teams) {
    const latest = {};
    for (const { from, rules } of [...played].sort((a, b) => way * a.from.localeCompare(b.from))) {
      for (const [rule, { tried, kept }] of Object.entries(rules)) if (tried > 0) latest[rule] = { tried, kept, from };
    }
    for (const [rule, { tried, kept }] of Object.entries(latest)) {
      total[rule] = { tried: (total[rule]?.tried ?? 0) + tried, kept: (total[rule]?.kept ?? 0) + kept };
    }
  }
  return total;
}

export const sticks = (one) => Boolean(one) && one.tried >= GROUP && one.kept / one.tried >= KEPT;

// The same page, twice. A rule nobody can practise, such as what a web page asks for,
// counts in practice as it does on paper.
export function inPractice(map, state, practised, counts) {
  const followed = state.habits.filter((id) => !practised.includes(id) || sticks(counts[id]));
  return {
    paper: waysIn(map, state).length,
    practice: waysIn(map, { ...state, habits: followed }).length,
    followed,
    weak: state.habits.filter((id) => practised.includes(id) && counts[id] && !sticks(counts[id])).sort((a, b) => counts[a].kept / counts[a].tried - counts[b].kept / counts[b].tried),
    unknown: state.habits.filter((id) => practised.includes(id) && !counts[id]),
  };
}

/* ---- getting it out there ---- */

// Teams pasted from anywhere: a name, and if there is more, how many people there are and
// whether they answer the help desk's phone.
export function readTeams(text, known = []) {
  const taken = new Set(known.map((name) => name.toLowerCase()));
  return text.split(/\r?\n/).flatMap((line) => {
    const cells = line.split(/[\t;,|]/).map((cell) => cell.trim().replace(/^"|"$/g, '')).filter(Boolean);
    const [name, ...rest] = cells;
    if (!name || !/\p{L}/u.test(name) || /^(team|equipo|name|nombre|department|departamento)$/i.test(name)) return [];
    if (taken.has(name.toLowerCase())) return [];
    taken.add(name.toLowerCase());
    const people = rest.map(Number).find((value) => Number.isInteger(value) && value > 0 && value < 100_000) ?? null;
    const desk = rest.some((cell) => /desk|soporte|support|phone|teléfono/i.test(cell)) || /help ?desk|service desk|soporte/i.test(name);
    return [{ name: name.slice(0, 60), people, kind: desk ? 'desk' : 'staff' }];
  });
}

const fold = (line) => {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 74) return line;
  const parts = [];
  let part = '';
  let size = 0;
  for (const letter of line) {
    const length = new TextEncoder().encode(letter).length;
    if (size + length > 73) { parts.push(part); part = ''; size = 0; }
    part += letter;
    size += length;
  }
  return [...parts, part].join('\r\n ');
};
const plain = (text) => text.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');

// A calendar file: ten minutes at nine, the first day of each round, wherever you are.
export function calendar({ name, words, link, list, stamp = new Date() }) {
  const at = (day, time) => `${day.replaceAll('-', '')}T${time}`;
  const now = `${stamp.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Espejo//Practice//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...list.flatMap(({ id, from }) => ['BEGIN:VEVENT', `UID:${id}@espejo`, `DTSTAMP:${now}`, `DTSTART:${at(from, '090000')}`, `DTEND:${at(from, '091000')}`,
      `SUMMARY:${plain(name)}`, `DESCRIPTION:${plain(`${words}\n${link}`)}`, `URL:${link}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${plain(name)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']),
    'END:VCALENDAR', ''].map(fold).join('\r\n');
}
