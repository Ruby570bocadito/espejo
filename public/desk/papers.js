// What comes out of the printer: posters, the key, and the report.

import { survey } from '../engine/book.js';
import { concerns, endOf, linkFor, nameOf, pageState, questionsFor, roundsOf, twoCounts } from '../engine/company.js';
import { cutPage } from '../engine/page.js';
import { isEnglish } from '../engine/pages.js';
import { KEPT, tally } from '../engine/practice.js';
import { qr, qrPath } from '../engine/qr.js';
import { lookedAt } from '../engine/register.js';
import { changedSince } from '../engine/ring.js';
import { DESK_RULES } from '../learn/more.js';
import { isOwn, ownId } from '../learn/own.js';
import { POSES } from '../ui/mirror.js';
import { person, REST, stand } from '../ui/person.js';
import { company, ctx } from './ctx.js';
import { messages } from './messages.js';
import { $, capital, date, h1, h2, inWords, make, many, p, share, some } from './parts.js';
import { book, eye, leftIn, leftInPage, pageAsText, read, readAll } from './reading.js';
import { noteLine } from './register.js';
import { rounds } from './rules.js';

const YEAR = { day: 'numeric', month: 'long', year: 'numeric' };

export function out(kind, ...nodes) {
  $('print').className = `print ${kind}`;
  $('print').replaceChildren(...nodes);
  print();
}

export function code(text) {
  const { path, size } = qrPath(qr(text));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('class', 'code-square');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'A square to point a phone’s camera at');
  const dots = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  dots.setAttribute('d', path);
  svg.append(dots);
  return svg;
}

export function posters(teams, links) {
  const { call, name } = company();
  const { poster } = messages(company());
  out('posters', ...teams.map((team, index) => {
    const night = make('div', 'night half');
    night.innerHTML = person(`poster${index}`, '');
    stand(night, { ...REST, ...POSES.grin });
    return make('section', 'poster', night, make('div', 'day half',
      h1(poster.title), p(poster.lead, 'lead'), make('div', 'scan', code(links[index]), make('div', '', p(poster.step, 'why'), p(`${name}: ${team.name}`), p(`${poster.opens} ${new URL(links[index]).host}`, 'fine'))),
      p(poster.call, 'why'), call ? p(call, 'number') : null));
  }));
}

export function printKey(secret) {
  const link = `${ctx.server}desk/#k=${secret}`;
  out('key-page', h1(`Espejo: the key of ${company().name}`), p('Whoever has this gets in, and without it nobody does. There is nobody to ask for another one. Keep it where you keep what you cannot lose, and not next to a screen.'), code(link), p(link, 'key'), p(`Printed on ${date(ctx.day, YEAR)}.`));
}

const table = (names, rows) => make('table', '', make('thead', '', make('tr', '', ...names.map((name) => make('th', '', name)))), make('tbody', '', ...rows.map((row) => make('tr', '', ...row.map((cell) => make('td', '', cell))))));

// What was done about each text, for whoever asks to see it: who answers for it, when somebody
// last looked, the ways round it then and now, and what was left as it is. It only tells.
function evidence() {
  const { page } = company();
  const whole = (day) => date(day, { ...YEAR, month: 'short' });
  const all = book().map((one) => ({ ...one, owner: capital(one.owner || 'nobody yet') }));
  if (page) all.push({ ...pageAsText(), day: page.day, name: 'The page people practise', owner: '\u2013' });
  const node = table(['Text', 'Who answers for it', 'Last looked at', 'Ways round it', 'Left as it is, and why'], all.map((one) => {
    const [ways, [first]] = [read(one).length, one.history ?? []];
    const left = one.fine.length > 0 ? survey(eye, one).left : [];
    return [
      make('span', '', one.name, one.who === 'agent' ? make('small', '', 'An AI agent follows it') : null), one.owner, whole(lookedAt(one)),
      !isEnglish(one.text) ? 'It only reads English' : first && first.ways !== ways ? `${first.ways} on ${whole(first.day)}, ${ways || 'none'} now` : String(ways || 'None found'),
      make('span', '', ...left.map((way) => p(`\u201c${capital(way.words)}\u201d. ${noteLine(one, way, whole) ?? 'Nobody said why, nor until when.'}`))),
    ];
  }));
  node.className = 'register';
  return node;
}

// Everything here is a total the server already shows. There is no name in it.
export async function report() {
  await readAll();
  const { results } = ctx.space.state;
  const own = company();
  const { paper, practice, unknown, counts } = twoCounts(ctx.map, own, results);
  const first = tally(results, 'first');
  const played = own.campaigns.filter(({ kind, start }) => kind !== 'starters' && start <= ctx.day);
  const asked = own.teams.filter((team) => played.some((campaign) => concerns(campaign, team))).reduce((sum, { people }) => sum + (people ?? 0), 0);
  const { habits } = pageState(ctx.map, own);
  const rules = DESK_RULES.filter((id) => habits.includes(id));
  const texts = Object.keys(counts).filter(isOwn).map((id) => ({ id, text: book().find((one) => ownId(one.id) === id) }));
  const kept = (id) => [first[id] ? `${share(first[id])}% of ${first[id].tried.toLocaleString('en-GB')}` : 'Not yet', counts[id] ? `${share(counts[id])}% of ${counts[id].tried.toLocaleString('en-GB')}` : 'Not yet'];
  const pending = Object.keys(questionsFor(ctx.map, own)).length;
  const written = leftIn() + leftInPage();
  const onPage = pending > 0 ? `The page that is practised has not been checked: ${many(pending, 'question')} about it ${pending === 1 ? 'has' : 'have'} no answer yet.` : `If everybody does what the page they practise says, the AI finds ${some(paper, 'way in', 'ways in')} for somebody who pretends to be locked out. Counting only the rules that nine in ten people keep, ${inWords(practice)}.${unknown.length > 0 ? ` ${capital(many(unknown.length, 'rule'))} that nobody has been asked about yet ${unknown.length === 1 ? 'counts' : 'count'} as not kept.` : ''} It can miss things.`;

  out('report',
    h1(`${own.name}: practising against calls that lie`),
    p(`${ctx.sample ? 'A sample company. Its people and its numbers are invented. ' : ''}Made with Espejo on ${date(ctx.day, YEAR)}.`),
    own.page ? p(onPage, 'why') : '',
    p(`In ${many(book().length + (own.page ? 1 : 0), 'written text')}, ${written === 0 ? 'it finds no sentence that whoever asks could get past' : `${inWords(written)} ${rounds(written)}: sentences that whoever asks could get past`}.`),

    ...book().length > 0 || own.page ? [h2('What is written, and who answers for it'), evidence(), p('Somebody looked at a text the last time that they changed it, or said that it still holds. The reader judges one sentence at a time and can miss things.')] : [],

    h2('What was practised'),
    table(['Campaign', 'When', 'People asked', 'Answers a week'], played.map((campaign) => {
      const teams = own.teams.filter((team) => concerns(campaign, team));
      const weeks = Math.max(...Object.values(campaign.plans).map((weeks_) => weeks_.length));
      const answers = results.flatMap(({ rounds }) => rounds.filter((round) => round.campaign === campaign.id && round.from <= ctx.day)).reduce((sum, { people }) => sum + people, 0);
      const began = Math.max(1, ...teams.map((team) => roundsOf(campaign, team).filter(({ from }) => from <= ctx.day).length));
      return [campaign.name, `${date(campaign.start, YEAR)} to ${date(endOf(campaign), YEAR)}, ${many(weeks, 'week')}`, teams.reduce((sum, { people }) => sum + (people ?? 0), 0).toLocaleString('en-GB'), Math.round(answers / began).toLocaleString('en-GB')];
    })),

    ...rules.length > 0 ? [h2('What people keep'), table(['Rule', 'First time it rang', 'Last time', ''], rules.map((id) => [
      nameOf(own, id), ...kept(id), !counts[id] ? 'Has not come up yet' : counts[id].kept / counts[id].tried >= KEPT ? 'Kept' : 'Still open',
    ]))] : [],

    ...texts.length > 0 ? [h2('Your own texts'), p('The phone starts a rule and asks how it ends.'), table(['Text', 'First time it rang', 'Last time', ''], texts.map(({ id, text }) => [
      nameOf(own, id), ...kept(id), `${counts[id].kept / counts[id].tried >= KEPT ? 'Known' : 'Not known yet'}${!text ? '. The text is gone' : changedSince(text, results) ? '. The text has changed since' : ''}`,
    ]))] : [],

    ...own.page ? [h2('The page people follow'), p(`Last checked on ${date(own.page.day, YEAR)}.`), make('ol', '', ...cutPage(own.page.text).map(({ text }) => make('li', '', text)))] : [],

    h2('How this was counted'),
    p('Everybody practises on their own phone, with calls that say they are pretend. Only the first answer to each call counts. The answers of a team stay hidden until five people have given them, and no name, device or time is stored.'),
    p('A rule counts as kept, and a text as known, when nine in ten people got it right the last time it rang. That line is ours. The company’s own texts are counted whole, never question by question, because a single question could rest on one person. The ways in are counted by code, on a map of attack steps taken from public advisories: they are not a measure of this company’s systems.'),
    p('It does not show who took part, and it does not prove that somebody will do the same on a bad day. Anybody with a team’s link can answer.'),

    h2('What it can help to document'),
    p(`Regular awareness and training for ${asked > 0 ? `the ${asked.toLocaleString('en-GB')} people that a campaign has rung so far` : 'staff'}, and whether it worked: NIS2, articles 20(2) and 21(2)(g); DORA, article 13(6); the Spanish ENS, measures mp.per.3 and mp.per.4; NIST CSF 2.0, PR.AT-01 and PR.AT-02. It is a record to go with others. It does not make anybody compliant.`),
  );
}

export const inviteLink = (team) => (ctx.sample || ctx.space.alone ? `${ctx.server}app/#demo=${team.kind}` : linkFor(ctx.server, team));
