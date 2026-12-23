// Where a company stands: the same page counted twice, what is on this week and what to
// do next.

import { concerns, newCampaign, pageState, questionsFor, roundsOf, twoCounts } from '../engine/company.js';
import { waysIn } from '../engine/graph.js';
import { addDays, daysBetween, mondayAfter } from '../engine/practice.js';
import { RULES } from '../learn/more.js';
import { company, change, ctx } from './ctx.js';
import { about, actions, big, capital, date, door, doors, head, inWords, listed, make, many, p, plural, say, section, share, small, some } from './parts.js';
import { leftIn, leftInPage, wake } from './reading.js';
import { rounds, smiles } from './rules.js';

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

// A step that is done can still have something to do.
function step(done, title, words, where, go = 'Go') {
  const name = make('h3', '', title);
  return make('li', `step${done ? ' done' : ''}`, door(false), make('div', '', name, p(words)), done && go === 'Go' ? null : about(name, small(go, () => ctx.go(where))));
}

export function overview() {
  const { page, teams, campaigns } = company();
  const { results, reports } = ctx.space.state;
  const state = pageState(ctx.map, company());
  const { paper, practice, weak, unknown, counts } = twoCounts(ctx.map, company(), results);
  const all = waysIn(ctx.map, { ...state, habits: [] }).length;
  const played = Object.keys(counts).length > 0;

  const left = leftIn();
  const pending = Object.keys(questionsFor(ctx.map, company())).length;
  const asked = `${capital(inWords(pending))} ${pending === 1 ? 'question' : 'questions'} about the page they practise.`;
  if (!page || teams.length === 0 || campaigns.length === 0) {
    const texts = company().book?.length ?? 0;
    say(texts === 0 ? 'Nothing written down? My favourite kind.' : left > 0 ? 'I can work with this.' : 'Nobody has heard my voice yet.', 'amused');
    const first = head(texts === 0 ? 'Start with one text.' : left === null ? 'Your rules.' : left === 0 ? 'No way round your rules.' : `${capital(inWords(left))} ${left === 1 ? 'way' : 'ways'} round your rules.`, 'Each step is useful on its own. You can stop after any of them.');
    if (left === null) wake(first);
    return [
      first,
      make('ol', 'steps',
        step(texts > 0, 'Your rules', texts > 0 ? `${many(texts, 'text')}.${left > 0 ? ' Close what you agree with.' : ''}` : 'Paste or add what people and AI agents follow when a stranger asks. It shows where somebody could get round it, and what to write instead.', 'rules', left > 0 ? 'Close them' : 'Go'),
        step(teams.length > 0, 'Your teams', teams.length > 0 ? `${many(teams.length, 'team')}.` : 'Paste a list. Every team gets a link, a code to scan and a message to send, and has the rules on its phones.', 'teams'),
        step(Boolean(page) && pending === 0, 'What to practise', pending > 0 ? asked : page ? `The page your help desk follows leaves ${some(paper, 'way in', 'ways in')}.` : 'The page your help desk follows when somebody is locked out. Calls that lie are about what it says.', 'page', pending > 0 ? 'Answer' : 'Go'),
        step(campaigns.length > 0, 'When it rings', 'Two or three rules a week, three minutes on each phone.', 'campaigns')),
    ];
  }

  // What is written, in every text and on the page that is practised. Null while it reads.
  const written = left === null || leftInPage() === null ? null : left + leftInPage();
  const clean = paper === 0 && pending === 0 && !written;
  say(!played ? 'Give me a few days.' : practice === 0 ? 'They all ring back now. It’s very rude.' : clean ? 'On paper I’m finished. In practice, I’m busy.' : 'You left me the page and the people.', !played ? 'awake' : practice === 0 ? 'stuck' : 'amused');
  const title = [
    pending > 0 ? asked : paper > 0 ? `On paper, ${inWords(paper)} ${plural(paper)}.` : written > 0 ? `On paper, ${inWords(written)} ${rounds(written)} your rules.` : 'On paper, it finds no way in.',
    !played ? 'In practice, nobody knows yet.' : practice > 0 ? `In practice, ${inWords(practice)} ${plural(practice)} ${practice === 1 ? 'is' : 'are'} still open.` : 'In practice, nobody has got in.',
  ];

  const open = weak.filter((id) => !comesUp(id));
  const next = [];
  if (pending > 0) next.push([asked, 'Answer', () => ctx.go('page')]);
  else if (paper > 0) next.push([`The page they practise still leaves ${inWords(paper)} ${plural(paper)}.`, 'See the page', () => ctx.go('page')]);
  else if (leftInPage() > 0) next.push([`${capital(inWords(leftInPage()))} ${rounds(leftInPage())} the words of the page they practise.`, 'See the page', () => ctx.go('page')]);
  if (left > 0) next.push([`${capital(inWords(left))} ${rounds(left)} your rules.`, 'See them', () => ctx.go('rules')]);
  if (reports.length > 0) next.push([`${capital(inWords(reports.length))} strange ${reports.length === 1 ? 'call' : 'calls'} to read.`, 'Read them', () => ctx.go('calls')]);
  if (page && daysBetween(page.day, ctx.day) > CHECK_AGAIN) next.push(['It has been six months since anybody checked the page.', 'Check it again', () => ctx.go('page')]);

  const on = nowOn();
  const heading = head(title);
  if (written === null) wake(heading);
  return [
    heading,
    make('div', 'two',
      written === null ? null : make('div', 'count', p('In what you wrote', 'why'), make('p', 'number', make('b', '', String(written)), ` ${rounds(written)}`), smiles(written, 10), p('Sentences that whoever asks could get past, in every text.', 'fine')),
      pending > 0 ? make('div', 'count', p('On the page they practise', 'why'), p('Nobody knows until somebody answers its questions.')) : count('On the page they practise', paper, all, 'If everybody does what it says.'),
      played ? count('In practice', practice, all, 'Counting only the rules that nine in ten people keep.') : make('div', 'count', p('In practice', 'why'), p('The first totals show once five people of a team have answered.'))),

    weak.length > 0 && section(`What people let slip`, make('ul', 'list', ...weak.map((id) => {
      const day = comesUp(id);
      return make('li', 'rule', door(true), make('span', '', RULES[id].name[0], make('small', '', `${share(counts[id])}% kept it last time (${counts[id].kept.toLocaleString('en-GB')} of ${counts[id].tried.toLocaleString('en-GB')}).${day ? ` It comes up again on ${date(day)}.` : ''}`)));
    })), open.length > 0 && actions(big(`Ring again about ${open.length === 1 ? 'it' : `these ${inWords(open.length)}`}`, () => change((own) => {
      own.campaigns.push(newCampaign(ctx.map, own, { kind: 'after', name: 'What did not stick', start: mondayAfter(ctx.day), weak: open }));
    })), p(`Two weeks, from ${date(mondayAfter(ctx.day))}, and only about ${open.length === 1 ? 'that rule' : 'those rules'}.`, 'fine'))),

    unknown.length > 0 && played && p(`${capital(listed(unknown.map((id) => `\u201c${RULES[id].name[0]}\u201d`)))} ${unknown.length === 1 ? 'has' : 'have'} not come up yet, so ${unknown.length === 1 ? 'it counts' : 'they count'} as open.`, 'fine'),
    next.length > 0 && section('To do', make('ul', 'steps', ...next.map(([words, label, action]) => make('li', 'step', make('div', '', p(words)), small(label, action))))),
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
