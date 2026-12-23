// Who practises. A team is a name and a link: no list of people, no e-mail addresses.

import { concerns, isSmall, newTeam, roundsOf } from '../engine/company.js';
import { calendar, readTeams } from '../engine/practice.js';
import { newSecret } from '../engine/vault.js';
import { change, company, ctx } from './ctx.js';
import { messages } from './messages.js';
import { code, inviteLink, posters } from './papers.js';
import { $, actions, big, button, chips, copy, csv, head, input, make, many, p, plain, save, say, section, small, sure, textarea } from './parts.js';
import { nowOn } from './overview.js';

const KIND = { desk: 'Answers the phone', staff: 'Everybody else' };

/* ---- one team's way in ---- */

export function invite(id) {
  const box = $('box');
  const team = company().teams.find((one) => one.id === id);
  const link = inviteLink(team);
  const texts = messages(company(), { link });
  const words = textarea({ rows: 9, readOnly: true, value: texts.invite });
  words.setAttribute('aria-label', 'A message to send');
  const coming = company().campaigns.filter((campaign) => concerns(campaign, team) && campaign.kind !== 'starters').flatMap((campaign) => roundsOf(campaign, team)).filter(({ from }) => from > ctx.day);
  const own = input({ value: link, readOnly: true });
  own.setAttribute('aria-label', 'The team’s link');
  own.addEventListener('focus', () => own.select());
  const done = () => box.close();

  const title = Object.assign(make('h2', '', team.name), { id: 'box-title' });
  box.setAttribute('aria-labelledby', title.id);
  const remove = sure('Remove the team', 'Its numbers go too. Sure?', async () => {
    await change((all) => { all.teams = all.teams.filter((one) => one.id !== id); });
    done();
  });
  if (ctx.space.alone) box.replaceChildren(
    make('header', 'top', title, button('Close', 'plain', done)),
    make('div', 'invite', make('div', 'scan', code(link)), make('div', 'send', p('Nobody can join it here: phones need the small server that comes with Espejo. Scan this to see how one rings, with the sample company’s rules.'))),
    make('footer', 'bottom', actions(remove)),
  );
  else box.replaceChildren(
    make('header', 'top', title, button('Close', 'plain', done)),
    make('div', 'invite',
      make('div', 'scan', code(link), p(ctx.sample ? 'Scan it: the app opens on your phone with this sample’s rules, and sends nothing.' : 'There are no accounts: whoever has this link is in the team, and can read the texts that you put on its phones. Hang the poster where only your people go.', 'fine')),
      make('div', 'send',
        make('div', 'copyrow', own, copy('Copy the link', link)),
        chips('how', 'radio', 'A message to send', { invite: 'For an e-mail', chat: 'For a chat' }, ['invite'], (value) => { words.value = texts[value]; }),
        words,
        actions(copy('Copy the message', () => words.value, 'answer big'), small('Print a poster', () => posters([team], [link])),
          coming.length > 0 ? small('Calendar file', () => save('espejo.ics', 'text/calendar', calendar({ name: 'Three minutes with your reflection', words: 'Open it on your phone:', link, list: coming }))) : null))),
    make('footer', 'bottom', p('If the link ends up where it should not, make a new one. The old one stops at once, and this team’s numbers start again.', 'fine'),
      actions(sure('Make a new link', 'The old one stops working. Sure?', async () => {
        await change((all) => { all.teams.find((one) => one.id === id).secret = newSecret(); });
        invite(id);
      }), remove)),
  );
  if (!box.open) box.showModal();
  box.focus();
}

/* ---- all of them ---- */

export function teams() {
  const own = company();
  const answered = Object.fromEntries(nowOn().map(({ team, round }) => [team.id, round.people]));
  say(own.teams.length === 0 ? 'Who answers after eight?' : 'So many people. So few of them ring back.', own.teams.length === 0 ? 'spying' : 'amused');

  const box = textarea({ rows: own.teams.length === 0 ? 7 : 4, placeholder: 'Service desk, 12\nBranches, 240\nPayroll, 18' });
  const found = p('', 'fine');
  const add = big('Add them', () => {
    const list = readTeams(box.value, own.teams.map(({ name }) => name));
    return list.length > 0 ? change((all) => { all.teams.push(...list.map(newTeam)); }) : null;
  });
  add.disabled = true;
  box.setAttribute('aria-label', 'Your teams, one on each line');
  box.addEventListener('input', () => {
    const list = readTeams(box.value, own.teams.map(({ name }) => name));
    const desks = list.filter(({ kind }) => kind === 'desk').length;
    add.disabled = list.length === 0;
    found.textContent = list.length === 0 ? '' : `${many(list.length, 'team')}. ${desks === 0 ? 'None of them seems' : desks === 1 ? 'One of them seems' : `${desks} of them seem`} to answer the help desk’s phone; you can change that afterwards.`;
  });

  const row = (team) => {
    const kind = make('select', '', ...Object.entries(KIND).map(([value, words]) => Object.assign(make('option', '', words), { value, selected: value === team.kind })));
    kind.setAttribute('aria-label', `What ${team.name} does`);
    kind.addEventListener('change', () => change((all) => { all.teams.find(({ id }) => id === team.id).kind = kind.value; }));
    const people = input({ value: team.people ?? '', inputMode: 'numeric', maxLength: 6, className: 'few' });
    people.setAttribute('aria-label', `How many people there are in ${team.name}`);
    people.addEventListener('change', () => change((all) => {
      const number = Number(people.value.replace(/\D/g, ''));
      all.teams.find(({ id }) => id === team.id).people = number > 0 ? number : null;
    }));
    const open = small('Invite', () => invite(team.id));
    open.classList.toggle('now', own.teams.length === 1);
    open.setAttribute('aria-label', `Invite ${team.name}`);
    return make('li', '', make('b', '', team.name), kind, make('label', 'people', people, ' people'), p(isSmall(team) ? (team.people ? 'Too few: nothing is counted' : 'How many? Nothing is counted yet') : answered[team.id] === undefined ? '' : `${answered[team.id] === 0 ? 'fewer than 5 answers' : many(answered[team.id], 'answer')} this week`, 'fine'), open);
  };

  // What to do first is to invite them, one or all. While somebody writes more of them, to add those.
  return [
    head(own.teams.length === 0 ? 'Who should it ring?' : `${many(own.teams.length, 'team')}, ${own.teams.reduce((sum, { people }) => sum + (people ?? 0), 0).toLocaleString('en-GB')} people.`,
      own.teams.length === 0 ? 'A team is a name and a link. Whoever opens the link is in it: you never have to upload a list of people.' : null),
    own.teams.length > 0 && make('ul', 'teams', ...own.teams.map(row)),
    own.teams.length > 1 && !ctx.space.alone && actions(big('Print every poster', () => posters(own.teams, own.teams.map(inviteLink))),
      small('Every link as a table (CSV)', () => save('espejo-links.csv', 'text/csv', csv([['Team', 'Link'], ...own.teams.map((team) => [team.name, inviteLink(team)])]))),
      plain('Send one message to everybody', () => ctx.go('campaigns'))),
    own.teams.length > 1 && !ctx.space.alone && p('Whoever scans a poster is in that team, and can read the texts that you put on its phones. Hang it where only your people go.', 'fine'),
    section(own.teams.length === 0 ? null : 'Add more', p('One on each line, or straight from a spreadsheet, with how many people there are in it.'), box, found, actions(add)),
    p('With fewer than five people a figure would be somebody’s, so the phones of a team like that ring and send nothing. Put it together with another one. Everybody can read on their phone how many you say they are.', 'fine'),
  ];
}
