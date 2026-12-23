// Where a company stands: its building at night, what to do next and what is on this week.

import { concerns, newCampaign, pageState, questionsFor, roundsOf, twoCounts } from '../engine/company.js';
import { waysIn } from '../engine/graph.js';
import { addDays, daysBetween, mondayAfter } from '../engine/practice.js';
import { RULES } from '../learn/more.js';
import { building, DARK, openFirst } from './building.js';
import { company, change, ctx } from './ctx.js';
import { about, actions, big, capital, date, door, doors, head, inWords, listed, make, many, p, plural, say, section, share, small, some } from './parts.js';
import { leftIn, leftInPage } from './reading.js';
import { rounds } from './rules.js';

const CHECK_AGAIN = 180; // days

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

export function count(title, number, all, words) {
  return make('div', 'count', p(title, 'why'), make('p', 'number', make('b', '', String(number)), ` ${plural(number)}`), doors(number, all), p(words, 'fine'));
}

// Only one button on the screen is dark: the first thing there is to do. If a light is on, that
// is the one that puts it out.
function firstOf(taken) {
  let dark = taken;
  return (words, action) => { const node = (dark ? small : big)(words, action); dark = true; return node; };
}

function step(done, title, words, action = null) {
  const name = make('h3', '', title);
  return make('li', `step${done ? ' done' : ''}`, door(false), make('div', '', name, p(words)), action && about(name, action));
}

export function overview() {
  const { page, teams, campaigns, book = [] } = company();
  const { results, reports } = ctx.space.state;
  const { paper, practice, weak, unknown, counts } = twoCounts(ctx.map, company(), results);
  const all = waysIn(ctx.map, { ...pageState(ctx.map, company()), habits: [] }).length;
  const played = Object.keys(counts).length > 0;
  const pending = Object.keys(questionsFor(ctx.map, company())).length;
  const asked = `${capital(inWords(pending))} ${pending === 1 ? 'question' : 'questions'} about the page they practise.`;

  // What is written, in every text and on the page that is practised. Null while it reads.
  const [left, leftThere] = [leftIn(), leftInPage()];
  const written = left === null || leftThere === null ? null : left + leftThere;
  const nothing = book.length === 0 && !page;
  const rest = () => {
    if (nothing) say('Nothing written down? My favourite kind.', 'amused');
    else if (written === null) say('Let’s see who is still in.', 'watching');
    else if (written === 0) say(DARK, 'sulk');
    else say(`You left ${written === 1 ? 'a light' : 'the lights'} on for me.`, 'amused');
  };
  rest();

  // The doors on the street are the ways in on the map of the page: the ones that people leave
  // open, or the ones on paper while nobody has played yet.
  const waysLeft = (count) => `${count === 0 ? 'No' : capital(inWords(count))} ${plural(count)}`;
  const street = !page ? null
    : played ? { open: practice, all, words: practice === 0 ? 'Nobody has got in' : `${waysLeft(practice)} that people still leave open` }
      : pending > 0 ? { open: null, words: 'Nobody knows until somebody answers its questions' }
        : { open: paper, all, words: `${waysLeft(paper)} on paper` };
  const { house, lit, undo, others } = nothing ? {} : building(street, rest);
  const act = firstOf(lit);
  const under = nothing ? null : make('div', 'part under',
    lit || undo ? actions(lit ? big(`Put out the ${undo ? 'next' : 'first'} light`, openFirst) : null, undo) : null,
    others,
    p(`Dark means it found nothing. It can miss things, so you have the last word.${played && page ? ' The doors count only the rules that nine in ten people keep.' : ''}`, 'fine'));

  if (!page || teams.length === 0 || campaigns.length === 0) {
    return [
      head(nothing ? 'Start with one text.' : written === null ? 'Reading what you wrote.' : written === 0 ? 'No way round found.' : `${capital(inWords(written))} ${rounds(written)} your rules.`, 'Each step is useful on its own. You can stop after any of them.'),
      house, under,
      make('ol', 'steps',
        step(book.length > 0, 'Your rules', book.length > 0 ? `${many(book.length, 'text')}.` : 'Paste or add what people and AI agents follow when a stranger asks. It shows where somebody could get round it, and what to write instead.', book.length > 0 ? null : act('Go', () => ctx.go('rules'))),
        step(teams.length > 0, 'Your teams', teams.length > 0 ? `${many(teams.length, 'team')}.` : 'Paste a list. Every team gets a link, a code to scan and a message to send, and has the rules on its phones.', teams.length > 0 ? null : act('Go', () => ctx.go('teams'))),
        step(Boolean(page) && pending === 0, 'What to practise', pending > 0 ? asked : page ? `The page your help desk follows leaves ${some(paper, 'way in', 'ways in')}.` : 'The page your help desk follows when somebody is locked out. Calls that lie are about what it says.', page && pending === 0 ? null : act(pending > 0 ? 'Answer' : 'Go', () => ctx.go('page'))),
        step(campaigns.length > 0, 'When it rings', 'Two or three rules a week, three minutes on each phone.', campaigns.length > 0 ? null : act('Go', () => ctx.go('campaigns')))),
    ];
  }

  const title = [
    pending > 0 ? asked : paper > 0 ? `On paper, ${inWords(paper)} ${plural(paper)}.` : written === null ? 'Reading what you wrote.' : written > 0 ? `On paper, ${inWords(written)} ${rounds(written)} your rules.` : 'On paper, it finds no way in.',
    !played ? 'In practice, nobody knows yet.' : practice > 0 ? `In practice, ${inWords(practice)} ${plural(practice)} ${practice === 1 ? 'is' : 'are'} still open.` : 'In practice, nobody has got in.',
  ];
  const open = weak.filter((id) => !comesUp(id));
  const slipped = weak.length > 0 && section('What people let slip', make('ul', 'list', ...weak.map((id) => {
    const day = comesUp(id);
    return make('li', 'rule', door(true), make('span', '', RULES[id].name[0], make('small', '', `${share(counts[id])}% kept it last time (${counts[id].kept.toLocaleString('en-GB')} of ${counts[id].tried.toLocaleString('en-GB')}).${day ? ` It comes up again on ${date(day)}.` : ''}`)));
  })), open.length > 0 && actions(act(`Ring again about ${open.length === 1 ? 'it' : `these ${inWords(open.length)}`}`, () => change((own) => {
    own.campaigns.push(newCampaign(ctx.map, own, { kind: 'after', name: 'What did not stick', start: mondayAfter(ctx.day), weak: open }));
  })), p(`Two weeks, from ${date(mondayAfter(ctx.day))}, and only about ${open.length === 1 ? 'that rule' : 'those rules'}.`, 'fine')));

  const next = [];
  if (pending > 0) next.push([asked, 'Answer', () => ctx.go('page')]);
  else if (paper > 0) next.push([`The page they practise still leaves ${inWords(paper)} ${plural(paper)}.`, 'See the page', () => ctx.go('page')]);
  if (reports.length > 0) next.push([`${capital(inWords(reports.length))} strange ${reports.length === 1 ? 'call' : 'calls'} to read.`, 'Read them', () => ctx.go('calls')]);
  if (daysBetween(page.day, ctx.day) > CHECK_AGAIN) next.push(['It has been six months since anybody checked the page.', 'Check it again', () => ctx.go('page')]);
  const todo = next.length > 0 && section('To do', make('ul', 'steps', ...next.map(([words, label, action]) => make('li', 'step', make('div', '', p(words)), act(label, action)))));

  const on = nowOn();
  const calm = !lit && !slipped && !todo; // nothing to do: there may be a text that nobody has read yet
  return [
    head(title), house, under,
    calm && written !== null && actions(act('Add another text', () => ctx.go('rules'))),
    slipped,
    unknown.length > 0 && played && p(`${capital(listed(unknown.map((id) => `\u201c${RULES[id].name[0]}\u201d`)))} ${unknown.length === 1 ? 'has' : 'have'} not come up yet, so ${unknown.length === 1 ? 'it counts' : 'they count'} as open.`, 'fine'),
    todo,
    on.length > 0 && thisWeek(on),
  ];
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
      return make('li', '', make('span', 'name', team.name), bar, make('span', 'figure', done === 0 ? 'fewer than 5' : team.people ? `${done} of ${team.people}` : String(done)));
    })));
}
export const lastDay = (round) => addDays(round.from, 6);
