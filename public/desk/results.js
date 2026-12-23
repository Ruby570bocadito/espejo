// What stuck and what did not, rule by rule and team by team.

import { isSmall, nameOf, pageState, twoCounts } from '../engine/company.js';
import { GROUP, KEPT, tally } from '../engine/practice.js';
import { changedSince } from '../engine/ring.js';
import { DESK_RULES, STAFF_RULES } from '../learn/more.js';
import { isOwn, ownId } from '../learn/own.js';
import { ringText } from './campaigns.js';
import { company, ctx } from './ctx.js';
import { report } from './papers.js';
import { about, actions, big, csv, door, head, make, p, plain, say, save, section, share, small } from './parts.js';
import { book } from './reading.js';
import { showText, smiles } from './rules.js';

let chosen = 'all';
const people = (count) => count.toLocaleString('en-GB');

const textOf = (id) => book().find((text) => ownId(text.id) === id);

// Before and after, on one line from 0 to 100, against nine in ten. A rule of the page has a
// door, because a way in goes through it; a text of their own, the smile of a way round.
function chart(rules, first, last) {
  const rows = rules.map((id) => {
    const text = isOwn(id) && textOf(id);
    const [from, to] = [share(first[id]), share(last[id])];
    const open = last[id].kept / last[id].tried < KEPT;
    const once = first[id].tried === last[id].tried && from === to;
    const line = make('span', 'track', make('i', 'line90'), make('i', 'path'), once ? null : make('i', 'dot was'), make('i', 'dot is'),
      make('span', 'tip', make('b', '', `${to}%`), ` the last time, ${people(last[id].kept)} of ${people(last[id].tried)}`, once ? null : make('br'), once ? null : make('b', '', `${from}%`), once ? null : ` the first time, ${people(first[id].kept)} of ${people(first[id].tried)}`));
    line.style.setProperty('--from', from);
    line.style.setProperty('--to', to);
    line.tabIndex = 0;
    line.setAttribute('role', 'img');
    line.setAttribute('aria-label', once ? `${to}% kept it, ${last[id].kept} of ${last[id].tried}` : `From ${from}% the first time to ${to}% the last time`);
    return make('li', '', isOwn(id) ? smiles(open ? 1 : 0) : door(open), make('span', 'name', nameOf(company(), id), text && changedSince(text, ctx.space.state.results) ? make('small', '', 'The text has changed since.') : null), line, make('span', 'figure', once ? '' : `${from} \u2192 `, make('b', '', `${to}%`)));
  });
  const axis = make('li', 'axis', make('span'), make('span', 'name'), make('span', 'track', ...[0, 50, 100].map((at) => { const tick = make('span', 'tick', `${at}%`); tick.style.setProperty('--tick', at); return tick; }), make('span', 'tick goal', 'nine in ten')), make('span'));
  return make('ul', 'dumbbells', axis, ...rows);
}

const legend = () => make('p', 'key-line', make('span', '', make('i', 'dot was'), 'the first time'), make('span', '', make('i', 'dot is'), 'the last time'));

// The company's own texts, whole: a figure for each question could rest on one person.
function ownTexts(rules, first, last, alone) {
  const open = rules.filter((id) => last[id].kept / last[id].tried < KEPT && textOf(id));
  const again = open.map((id) => {
    const text = textOf(id);
    const name = make('b', '', text.name);
    const see = small('See the text', () => { showText(text.id); ctx.go('rules'); });
    return make('li', '', name, about(name, see), about(name, plain('Ring it again', () => ringText(text.id))));
  });
  return make('section', 'part sheet', make('h2', '', 'Your own texts'), p('How many knew how the rules in each text end, at the first try.'), alone ? legend() : null, chart(rules, first, last),
    open.length > 0 ? p('If people can’t tell how a rule ends, look at the rule first.', 'why') : null, open.length > 0 ? make('ul', 'again', ...again) : null);
}

function byTeam(results, rules) {
  const cells = results.map(({ team, rounds }) => {
    const counts = tally([{ rounds }]);
    return { team, counts, started: rounds.some(({ from }) => from <= ctx.day) };
  });
  const top = make('tr', '', make('th', '', 'Team'), ...rules.map((id) => make('th', '', nameOf(company(), id))));
  const rows = cells.map(({ team, counts, started }) => {
    const name = make('th', '', team.name, isSmall(team) ? make('small', '', team.people ? 'too few: not counted' : 'nobody has said how many') : started && Object.keys(counts).length === 0 ? make('small', '', `fewer than ${GROUP} so far`) : null);
    name.scope = 'row';
    return make('tr', '', name, ...rules.map((id) => {
      if (!counts[id]) return make('td', 'none', (team.kind === 'desk' ? DESK_RULES : STAFF_RULES).includes(id) ? '\u2013' : '');
      const open = counts[id].kept / counts[id].tried < KEPT;
      const cell = make('td', open ? 'open' : '', open ? door(true) : null, `${share(counts[id])}%`);
      cell.title = `${counts[id].kept} of ${counts[id].tried}`;
      return cell;
    }));
  });
  const scroll = make('div', 'scroll', make('table', 'grid', make('thead', '', top), make('tbody', '', ...rows)));
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', 'Every team and every rule');
  return scroll;
}

function everything() {
  const names = Object.fromEntries(company().campaigns.map(({ id, name }) => [id, name]));
  return csv([['Team', 'Answers the phone', 'People', 'Campaign', 'Week', 'From', 'To', 'Answered', 'Rule', 'Asked', 'Kept it the first time'],
    ...ctx.space.state.results.flatMap(({ team, rounds }) => rounds.filter(({ people: shown }) => shown > 0).flatMap((round) => Object.entries(round.rules).map(([id, { tried, kept }]) => [
      team.name, team.kind === 'desk' ? 'yes' : 'no', team.people ?? '', names[round.campaign], round.number, round.from, round.to, round.people, nameOf(company(), id), tried, kept])))]);
}

export function results() {
  const all = ctx.space.state.results;
  if (!all.some(({ team }) => team.id === chosen)) chosen = 'all';
  const some = chosen === 'all' ? all : all.filter(({ team }) => team.id === chosen);
  const [first, last] = [tally(some, 'first'), tally(some)];
  const { habits } = pageState(ctx.map, company());
  const sorted = Object.keys(last).sort((a, b) => last[a].kept / last[a].tried - last[b].kept / last[b].tried);
  const [rules, own] = [sorted.filter((id) => !isOwn(id)), sorted.filter(isOwn)];
  say('Numbers, not names. Pity.', 'shrug');

  if (Object.keys(tally(all)).length === 0) {
    return [head('Nothing to show yet.', `The first totals appear once five people of a team have answered. Until then, not even you can see them.${all.length > 0 && all.every(({ team }) => isSmall(team)) ? ' Teams of fewer than five, and those that do not say how many they are, are not counted.' : ''}`), all.length === 0 ? actions(big('Add your teams', () => ctx.go('teams'))) : null];
  }
  const who = make('select', '', ...[['all', 'Every team'], ...all.map(({ team }) => [team.id, team.name])].map(([value, words]) => Object.assign(make('option', '', words), { value, selected: value === chosen })));
  who.setAttribute('aria-label', 'Which team');
  who.addEventListener('change', () => { chosen = who.value; ctx.draw(); });
  const { weak, slips } = twoCounts(ctx.map, company(), all);
  const played = DESK_RULES.filter((id) => habits.includes(id) || last[id]);
  return [
    head('What stuck, and what did not.', `How many kept each rule at the first try. ${rules.length > 0 ? 'A rule is shut when nine in ten keep it' : 'People know a text when nine in ten get it right'} the last time it rings.${rules.length > 0 && weak.length + slips.length === 0 ? ' Today, they all are.' : ''}`),
    make('div', 'filters', who, small('Print the report', report)),
    rules.length > 0 ? make('section', 'part sheet', legend(), chart(rules, first, last))
      : own.length === 0 ? p('This team has not reached five answers yet.') : null,
    own.length > 0 ? ownTexts(own, first, last, rules.length === 0) : null,
    chosen === 'all' && played.length > 0 ? section('Team by team', byTeam(all, played), p('Each figure is the last time that rule rang in that team. A dash means that it has not come up, or that fewer than five people have answered. Where there is nothing, that rule is not theirs to keep.', 'fine')) : null,
    section('To take with you', actions(big('Print the report', report), small('Everything as a table (CSV)', () => save('espejo-results.csv', 'text/csv', everything()))),
      p('The report says what was practised, what stuck, and what these numbers do not show. It can go with your NIS2, DORA, ENS or ISO 27001 papers. It does not make anybody compliant.', 'fine')),
  ];
}
