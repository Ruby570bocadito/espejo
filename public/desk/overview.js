// Where a company stands: its building at night, what to do next and what is on this week.

import { concerns, isSmall, newCampaign, pageState, questionsFor, roundsOf, twoCounts } from '../engine/company.js';
import { waysIn } from '../engine/graph.js';
import { addDays, daysBetween, mondayAfter } from '../engine/practice.js';
import { hasPassed, isDue, LOOK, lookedAt, noteOf } from '../engine/register.js';
import { twinOf } from '../engine/twin.js';
import { RULES } from '../learn/more.js';
import { building, catchUp, DARK, openLight } from './building.js';
import { company, change, ctx } from './ctx.js';
import { about, actions, big, capital, date, door, face, h1, head, inWords, listed, make, many, p, plural, say, section, share, small, some } from './parts.js';
import { book, countOf, isRead, leftIn, leftInPage, pageAsText, read } from './reading.js';
import { expire, when } from './register.js';
import { rounds, showText } from './rules.js';

export function nowOn() {
  const { results } = ctx.space.state;
  return results.map(({ team, rounds }) => ({ team, round: rounds.find(({ from, to }) => from <= ctx.day && ctx.day <= to) })).filter(({ round }) => round);
}

// A campaign that will soon ask again about a rule: then there is nothing to do about it.
const SOON = 21; // days
function comesUp(id) {
  const days = company().campaigns.filter(({ kind }) => kind !== 'starters')
    .flatMap((campaign) => company().teams.filter((team) => concerns(campaign, team)).flatMap((team) => roundsOf(campaign, team)))
    .filter(({ from, rules }) => from > ctx.day && from <= addDays(ctx.day, SOON) && rules.includes(id)).map(({ from }) => from).sort();
  return days[0] ?? null;
}

// Only one button on the screen is dark: the first thing there is to do. If there is a light on,
// that is to put it out.
function firstOf(taken) {
  let dark = taken;
  return (words, action) => { const node = (dark ? small : big)(words, action); dark = true; return node; };
}

/* ---- what it knows ---- */

function standing() {
  const own = company();
  const { paper, practice, weak, unknown, counts } = twoCounts(ctx.map, own, ctx.space.state.results);
  const [left, there] = [leftIn(), leftInPage()];
  return {
    ...own, paper, practice, weak, unknown, counts,
    all: waysIn(ctx.map, { ...pageState(ctx.map, own), habits: [] }).length,
    played: Object.keys(counts).length > 0,
    pending: Object.keys(questionsFor(ctx.map, own)).length,
    written: left === null || there === null ? null : left + there, // in every text; null while it reads
    empty: !own.page && !own.book?.length,
    steps: !own.page || own.teams.length === 0 || own.campaigns.length === 0, // there are still some to take
  };
}
const asked = ({ pending }) => `${capital(inWords(pending))} ${pending === 1 ? 'question' : 'questions'} about the page they practise.`;

// How far it has got: with a long handbook it takes a while.
function soFar() {
  const texts = [...book(), pageAsText()].filter(Boolean);
  const known = texts.filter((one) => countOf(one) !== null).length;
  return known === 0 ? 'Reading what you wrote.' : `Read ${known} of ${many(texts.length, 'text')}.`;
}

function greet({ written, empty }) {
  face.gaze(null);
  if (empty) say('Nothing written down? My favourite kind.', 'amused');
  else if (written === null) say('Let’s see who is still in.', 'watching');
  else if (written === 0) say(DARK, 'sulk');
  else say(`You left ${written === 1 ? 'a light' : 'the lights'} on for me.`, 'amused');
}

// The doors on the street are the ways in on the map of the page: the ones that people leave
// open, or the ones on paper while nobody has played yet.
function streetOf({ page, played, pending, practice, paper, all }) {
  if (!page) return null;
  if (!played && pending > 0) return { open: null, words: 'Nobody knows until somebody answers its questions' };
  const open = played ? practice : paper;
  const left = open === 0 ? 'All shut' : `${capital(inWords(open))} of ${all} open`;
  return { open, all, words: !played ? `${left} on paper` : open === 0 ? left : `${left}: people forget the rules that shut them` };
}

/* ---- the section ---- */

export function overview() {
  catchUp();
  expire();
  const now = standing();
  const { page, written, played, unknown, empty, steps } = now;
  greet(now);
  const title = head(titleOf(now), steps ? 'Each step is useful on its own. You can stop after any of them.' : '');
  const told = () => title.querySelector('h1').replaceWith(h1(titleOf(standing())));
  const { house, lit, undo, others } = empty ? {} : building(streetOf(now), () => greet(now), told);
  const act = firstOf(lit);
  const under = !empty && make('div', 'part',
    lit || undo ? actions(lit && big(`Put out the ${undo ? 'next' : 'first'} light`, () => openLight()), undo) : null, others,
    p(`Dark means it found nothing. It can miss things, so you have the last word.${played && page ? ' Each door is a way in through your help desk, and it is open while fewer than nine in ten people keep a rule that shuts it.' : ''}`, 'fine'));
  if (steps) return [title, house, under, asSteps(overdue(), act), firstSteps(now, act)];

  const on = nowOn();
  const slipped = whatSlipped(now, act);
  const next = toDo(now, act);
  return [
    title, house, under, slipped,
    unknown.length > 0 && played && p(`${capital(listed(unknown.map((id) => `\u201c${RULES[id].name[0]}\u201d`)))} ${unknown.length === 1 ? 'has' : 'have'} not come up yet, so ${unknown.length === 1 ? 'it counts' : 'they count'} as open.`, 'fine'),
    next,
    written === 0 && !slipped && !next && actions(act('Add another text', () => ctx.go('rules'))),
    on.length > 0 && thisWeek(on),
  ];
}

function titleOf({ pending, paper, practice, written, played, empty, steps, ...now }) {
  if (empty) return 'Start with one text.';
  if (steps) return written === null ? soFar() : written === 0 ? 'No way round found.' : `${capital(inWords(written))} ${rounds(written)} your rules.`;
  return [
    pending > 0 ? asked({ pending, ...now }) : paper > 0 ? `On paper, ${inWords(paper)} ${plural(paper)}.` : written === null ? soFar() : written > 0 ? `On paper, ${inWords(written)} ${rounds(written)} your rules.` : 'On paper, it finds no way in.',
    !played ? 'On practice calls, nobody knows yet.' : practice > 0 ? `On practice calls, people let it in ${practice === 1 ? 'one way' : `${inWords(practice)} ways`}.` : 'On practice calls, nobody let it in.',
  ];
}

function firstSteps({ book = [], teams, page, campaigns, pending, paper, ...now }, act) {
  const step = (done, title, words, where, go = 'Go') => {
    const name = make('h3', '', title);
    return make('li', `step${done ? ' done' : ''}`, door(false), make('div', '', name, p(words)), done ? null : about(name, act(go, () => ctx.go(where))));
  };
  return make('ol', 'steps',
    step(book.length > 0, 'Your rules', book.length > 0 ? `${many(book.length, 'text')}.` : 'Paste or add what people and AI agents follow when a stranger asks. It shows where somebody could get round it, and what to write instead.', 'rules'),
    step(teams.length > 0, 'Your teams', teams.length > 0 ? `${many(teams.length, 'team')}.` : 'Paste a list. Every team gets a link, a code to scan and a message to send, and has the rules on its phones.', 'teams'),
    step(Boolean(page) && pending === 0, 'What to practise', pending > 0 ? asked({ pending, ...now }) : page ? `On the page your help desk follows, it finds ${some(paper, 'way in', 'ways in')}.` : 'The page your help desk follows when somebody is locked out. Calls that lie are about what it says.', 'page', pending > 0 ? 'Answer' : 'Go'),
    step(campaigns.length > 0, 'When it rings', 'Two or three rules a week, three minutes on each phone.', 'campaigns'));
}

function whatSlipped({ weak, counts }, act) {
  if (weak.length === 0) return null;
  const open = weak.filter((id) => !comesUp(id));
  const again = () => change((own) => {
    own.campaigns.push(newCampaign(ctx.map, own, { kind: 'after', name: 'What did not stick', start: mondayAfter(ctx.day), weak: open }));
  });
  return section('What people let slip', make('ul', 'list', ...weak.map((id) => {
    const day = comesUp(id);
    return make('li', 'rule', door(true), make('span', '', RULES[id].name[0], make('small', '', `${share(counts[id])}% kept it last time (${counts[id].kept.toLocaleString('en-GB')} of ${counts[id].tried.toLocaleString('en-GB')}).${day ? ` It comes up again on ${date(day)}.` : ''}`)));
  })), open.length > 0 && actions(act(`Ring again about ${open.length === 1 ? 'it' : `these ${inWords(open.length)}`}`, again), p(`Two weeks, from ${date(mondayAfter(ctx.day))}, and only about ${open.length === 1 ? 'that rule' : 'those rules'}.`, 'fine')));
}

// What somebody left as it is until a day that has passed, and the texts that nobody has looked
// at for too long. One line each: whoever settles the first one finds the next one here.
function overdue() {
  const texts = [...book().map((one) => ({ one, name: `\u201c${one.name}\u201d`, go: () => { showText(one.id); ctx.go('rules'); } })), pageAsText() && !twinOf(company()) && { one: pageAsText(), name: 'the page they practise', go: 'page' }].filter(Boolean);
  const back = texts.filter(({ one }) => isRead(one)).flatMap(({ one, ...more }) => read(one).map((way) => ({ ...more, note: noteOf(one, way.words) }))).filter(({ note }) => hasPassed(note, ctx.day));
  const due = texts.filter(({ one }) => one.day && isDue(one, ctx.day)).sort((a, b) => lookedAt(a.one).localeCompare(lookedAt(b.one)));
  return [
    back.length > 0 && [back.length === 1 ? `You left something as it was in ${back[0].name} until ${when(back[0].note.until)}. That day has passed.` : `${capital(inWords(back.length))} things that you left as they were have run out. The first is in ${back[0].name}.`, 'Look at it', back[0].go],
    due.length > 0 && [due.length === 1 ? `Nobody has looked at ${due[0].name} since ${when(lookedAt(due[0].one))}.` : `Nobody has looked at ${inWords(due.length)} of your texts for six months. The oldest is ${due[0].name}.`, 'Look at it', due[0].go],
  ].filter(Boolean);
}

const asSteps = (list, act) => list.length > 0 && section('To do', make('ul', 'steps', ...list.map(([words, label, where]) => make('li', 'step', make('div', '', p(words)), act(label, typeof where === 'string' ? () => ctx.go(where) : where)))));
// What the building does not say.
function toDo({ page, pending, paper, ...now }, act) {
  const { reports } = ctx.space.state;
  const unsaid = company().teams.filter(({ people }) => !people);
  return asSteps([
    pending > 0 ? [asked({ pending, ...now }), 'Answer', 'page'] : paper > 0 && [`The page they practise still leaves ${inWords(paper)} ${plural(paper)}.`, 'See the page', 'page'],
    reports.length > 0 && [`${capital(inWords(reports.length))} strange ${reports.length === 1 ? 'call' : 'calls'} to read.`, 'Read them', 'calls'],
    unsaid.length > 0 && [`Nothing is counted in ${unsaid.length === 1 ? unsaid[0].name : `${inWords(unsaid.length)} of your teams`} until you say how many people there are.`, 'Say it', 'teams'],
    daysBetween(page.day, ctx.day) > LOOK && ['It has been six months since anybody checked the page.', 'Check it again', 'page'],
    ...overdue(),
  ].filter(Boolean), act);
}

// How many have answered, by team, five at a time. Below five it only says that it is below five.
export function thisWeek(on) {
  const names = [...new Set(on.map(({ round }) => company().campaigns.find(({ id }) => id === round.campaign).name))];
  const end = on.map(({ round }) => round.to).sort().at(-1);
  const answered = on.reduce((sum, { round }) => sum + round.people, 0);
  const asked = on.reduce((sum, { team }) => sum + (team.people ?? 0), 0);
  const rows = on.map(({ team, round }) => ({ team, done: round.people }))
    .sort((a, b) => a.done / (a.team.people ?? Infinity) - b.done / (b.team.people ?? Infinity));
  return section(`This week: ${listed(names)}`,
    p(`${answered.toLocaleString('en-GB')}${asked ? ` of ${asked.toLocaleString('en-GB')}` : ''} people have answered. It rings until ${date(end, { weekday: 'long', day: 'numeric', month: 'long' })}. Answers are added five at a time, so nobody\u2019s stands out.`),
    make('ul', 'meters', ...rows.map(({ team, done }) => {
      const bar = make('span', 'meter', make('i'));
      bar.style.setProperty('--at', team.people ? Math.min(1, done / team.people) : 0);
      return make('li', '', make('span', 'name', team.name), bar, make('span', 'figure', isSmall(team) ? 'not counted' : done === 0 ? 'fewer than 5' : team.people ? `${done} of ${team.people}` : String(done)));
    })));
}
export const lastDay = (round) => addDays(round.from, 6);
