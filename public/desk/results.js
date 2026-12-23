// What stuck and what did not, rule by rule and team by team.

import { nameOf, pageState, twoCounts } from '../engine/company.js';
import { GROUP, KEPT, tally } from '../engine/practice.js';
import { DESK_RULES, STAFF_RULES } from '../learn/more.js';
import { company, ctx } from './ctx.js';
import { report } from './papers.js';
import { actions, big, csv, door, head, make, p, say, save, section, share, small } from './parts.js';

let chosen = 'all';
const people = (count) => count.toLocaleString('en-GB');

// Before and after, on one line from 0 to 100, against nine in ten.
function chart(rules, first, last) {
  const rows = rules.map((id) => {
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
    return make('li', '', door(open), make('span', 'name', nameOf(company(), id)), line, make('span', 'figure', once ? '' : `${from} \u2192 `, make('b', '', `${to}%`)));
  });
  const axis = make('li', 'axis', make('span'), make('span', 'name'), make('span', 'track', ...[0, 50, 100].map((at) => { const tick = make('span', 'tick', `${at}%`); tick.style.setProperty('--tick', at); return tick; }), make('span', 'tick goal', 'nine in ten')), make('span'));
  return make('ul', 'dumbbells', axis, ...rows);
}

function byTeam(results, rules) {
  const cells = results.map(({ team, rounds }) => {
    const counts = tally([{ rounds }]);
    return { team, counts, started: rounds.some(({ from }) => from <= ctx.day) };
  });
  const top = make('tr', '', make('th', '', 'Team'), ...rules.map((id) => make('th', '', nameOf(company(), id))));
  const rows = cells.map(({ team, counts, started }) => {
    const name = make('th', '', team.name, started && Object.keys(counts).length === 0 ? make('small', '', `fewer than ${GROUP} so far`) : null);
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
  const rules = Object.keys(last).sort((a, b) => last[a].kept / last[a].tried - last[b].kept / last[b].tried);
  say('Numbers, not names. Pity.', 'shrug');

  if (Object.keys(tally(all)).length === 0) {
    return [head('Nothing to show yet.', 'The first totals appear once five people of a team have answered. Until then, not even you can see them.'), all.length === 0 ? actions(big('Add your teams', () => ctx.go('teams'))) : null];
  }
  const who = make('select', '', ...[['all', 'Every team'], ...all.map(({ team }) => [team.id, team.name])].map(([value, words]) => Object.assign(make('option', '', words), { value, selected: value === chosen })));
  who.setAttribute('aria-label', 'Which team');
  who.addEventListener('change', () => { chosen = who.value; ctx.draw(); });
  const { weak } = twoCounts(ctx.map, company(), all);
  return [
    head('What stuck, and what did not.', `How many kept each rule at the first try. A rule is shut when nine in ten keep it the last time it rings.${weak.length === 0 ? ' Today, they all are.' : ''}`),
    make('div', 'filters', who),
    rules.length > 0 ? make('section', 'part sheet', make('p', 'key-line', make('span', '', make('i', 'dot was'), 'the first time'), make('span', '', make('i', 'dot is'), 'the last time')), chart(rules, first, last))
      : p('This team has not reached five answers yet.'),
    chosen === 'all' ? section('Team by team', byTeam(all, DESK_RULES.filter((id) => habits.includes(id) || last[id])), p('Each figure is the last time that rule rang in that team. A dash means that it has not come up, or that fewer than five people have answered. Where there is nothing, that rule is not theirs to keep.', 'fine')) : null,
    section('To take with you', actions(big('Print the report', report), small('Everything as a table (CSV)', () => save('espejo-results.csv', 'text/csv', everything()))),
      p('The report says what was practised, what stuck, and what these numbers do not show. It can go with your NIS2, DORA, ENS or ISO 27001 papers. It does not make anybody compliant.', 'fine')),
  ];
}
