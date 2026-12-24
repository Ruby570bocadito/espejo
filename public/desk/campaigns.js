// When it rings. A campaign takes its rules from the page or from the company's own texts, so
// there is nothing to write.

import { ringing } from '../engine/book.js';
import { concerns, endOf, isSmall, nameOf, newCampaign, pageState, roundsOf, twoCounts } from '../engine/company.js';
import { addDays, daysBetween, KINDS, mondayAfter } from '../engine/practice.js';
import { whyNot, withAsks } from '../engine/ring.js';
import { change, company, ctx } from './ctx.js';
import { dayIn, messages } from './messages.js';
import { about, actions, big, button, copy, date, field, head, input, listed, make, many, p, say, section, short, small, sure, textarea } from './parts.js';
import { book, countOf, eye, readSlowly } from './reading.js';

export const TITLES = {
  own: ['In your own words', 'Your own texts: it starts a rule and asks how it ends. Two weeks, and again a month later.'],
  page: ['New page, new habits', 'Four weeks. Every rule comes up at least once, the most useful ones first.'],
  after: ['What did not stick', 'Two weeks, and only about what people let slip.'],
  holidays: ['Before the holidays', 'One week, for when half the company is away and the other half is in a hurry.'],
  starters: ['New starters', 'Three weeks from the day somebody joins. It never ends.'],
  again: ['Every eight weeks', 'One week every eight, for almost a year. What people learn about this fades.'],
};

let picked = null; // the kind being set up
let asked = null; // and the text that somebody came with, if they did

export const forgetCampaign = () => { picked = null; asked = null; };
// To ring one text, from wherever it is on the screen.
export function ringText(id) {
  picked = 'own';
  asked = id;
  ctx.go('campaigns');
  document.querySelector('.main .setup')?.scrollIntoView({ block: 'start', behavior: 'instant' });
}

/* ---- all of them on one line of weeks ---- */

const mondayOf = (day) => (new Date(`${day}T12:00:00Z`).getUTCDay() === 1 ? day : addDays(mondayAfter(day), -7));

function timeline(list) {
  const now = mondayOf(ctx.day);
  const dated = list.filter(({ kind }) => kind !== 'starters');
  if (dated.length === 0) return null;
  const starts = dated.map(({ start }) => mondayOf(start)).sort();
  const from = starts[0] < addDays(now, -56) ? addDays(now, -56) : starts[0] < now ? starts[0] : now;
  const weeks = Array.from({ length: 16 }, (_, index) => addDays(from, index * 7));
  const top = make('li', 'weeks', make('span', 'name'), ...weeks.map((week, index) => {
    const month = date(week, { month: 'short' });
    return make('span', week === now ? 'now' : '', week === now ? 'now' : index === 0 || month !== date(addDays(week, -7), { month: 'short' }) ? month : '');
  }));
  const rows = dated.map((campaign) => {
    const rings = new Map([...new Set(Object.values(campaign.plans).flat().map(({ week }) => week))].map((week) => [mondayOf(addDays(campaign.start, week * 7)), week]));
    return make('li', '', make('span', 'name', campaign.name), ...weeks.map((week) => {
      const on = rings.has(week);
      const cell = make('span', on ? (week < now ? 'rang' : week === now ? 'rings' : 'will') : '');
      if (on) cell.title = `Week of ${date(week)}`;
      return cell;
    }));
  });
  const chart = make('ul', 'timeline', top, ...rows);
  chart.setAttribute('aria-hidden', 'true');
  return chart;
}

/* ---- one of them ---- */

const names = (rules) => listed(rules.map((id) => `\u201c${nameOf(company(), id)}\u201d`));

function weeksOf({ kind, plans }) {
  const row = (title, list) => (list.length === 0 ? null : make('div', '', p(title, 'why'), make('ol', 'weeklist', ...list.map(({ week, rules }) => make('li', '', make('span', '', `Week ${week + 1}`), make('span', '', names(rules)))))));
  if (kind === 'own') return make('div', 'plans', row('For everybody', plans.staff));
  return make('div', 'two plans', row('For whoever answers the phone', plans.desk), row('For everybody else', plans.staff));
}

function card(campaign) {
  const { kind, start, id } = campaign;
  const end = endOf(campaign);
  const teams = company().teams.filter((team) => concerns(campaign, team));
  const rounds = teams.flatMap((team) => roundsOf(campaign, team));
  const now = rounds.find(({ from, to }) => from <= ctx.day && ctx.day <= to);
  const state = kind === 'starters' ? 'For whoever joins' : end < ctx.day ? 'Over' : start > ctx.day ? (daysBetween(ctx.day, start) === 1 ? 'Starts tomorrow' : `Starts on ${date(start, { weekday: 'long', day: 'numeric', month: 'long' })}`) : now ? `Ringing: week ${now.number} of ${now.of}` : 'Between two weeks';
  const more = make('details', '', make('summary', '', kind === 'own' ? 'Which texts, and when' : 'Which rules, and when'), weeksOf(campaign));
  const title = make('h2', '', campaign.name);
  return make('li', `paper campaign${end && end < ctx.day ? ' over' : ''}`,
    make('div', '', title, p(`${state}. ${kind === 'starters' ? '' : `${short(start)} to ${short(end)}. `}${campaign.teams === 'all' ? 'Every team' : listed(teams.map(({ name }) => name))}.`, 'fine')),
    about(title, sure(end && end < ctx.day ? 'Remove' : 'Stop it', `${end && end < ctx.day ? 'Its numbers stop showing' : 'It stops ringing'}${kind === 'own' ? ' and its texts leave their phones' : ''}. Sure?`, () => change((own) => { own.campaigns = own.campaigns.filter((one) => one.id !== id); }))),
    more);
}

/* ---- a new one ---- */

const MOST = 4; // texts in one campaign

// The company's texts, with how many questions each one has ready, or why it has none.
function choice(change) {
  const all = book().map((text) => ({ text, why: whyNot(text, countOf(text) ?? 0) }));
  const ready = all.filter(({ why }) => !why).sort((a, b) => countOf(a.text) - countOf(b.text)).map(({ text: { id } }) => id);
  const first = ready.includes(asked) ? [asked] : ready.slice(0, MOST);
  const boxes = all.map(({ text, why }) => Object.assign(make('input'), { type: 'checkbox', value: text.id, checked: first.includes(text.id), disabled: Boolean(why) }));
  const chosen = () => boxes.filter(({ checked }) => checked);
  const limit = () => { for (const [at, box] of boxes.entries()) box.disabled = Boolean(all[at].why) || (!box.checked && chosen().length >= MOST); };
  const rows = all.map(({ text, why }, at) => make('label', why ? 'cannot' : '', boxes[at], make('b', '', text.name), make('small', '', why || `${many(ringing(text).length, 'question')} ready${text.phones ? '' : '. It goes on the phones of these teams'}`)));
  for (const box of boxes) box.addEventListener('change', () => { limit(); change(); });
  limit();
  const node = make('fieldset', 'field', make('legend', '', 'Which texts'), make('div', 'picks', ...rows), p(`${all.length > MOST ? 'Four at most: two or three rules a week is what people keep. ' : ''}Whoever has the link of one of these teams can read these texts, until you stop the campaign.`, 'fine'));
  return { node, texts: () => chosen().map(({ value }) => value), none: ready.length === 0 };
}

// Texts that were saved before there were questions are read now, once.
async function askOld(old, node) {
  const found = new Map();
  for (const one of old) { await readSlowly(one); found.set(one.id, withAsks(eye, one)); }
  await change((own) => { for (const one of own.book) if (!one.asks && found.get(one.id)?.text === one.text) one.asks = found.get(one.id).asks; });
  if (node.isConnected) ctx.draw();
}

function setUp() {
  const own = company();
  const { weak } = twoCounts(ctx.map, own, ctx.space.state.results);
  const name = input({ value: TITLES[picked][0], maxLength: 60 });
  const start = Object.assign(make('input'), { type: 'date', value: mondayAfter(ctx.day), min: ctx.day });
  const some = own.teams.map((team) => {
    const box = Object.assign(make('input'), { type: 'checkbox', value: team.id, checked: true });
    box.addEventListener('change', () => preview());
    return make('label', '', box, team.name);
  });
  const who = make('fieldset', 'field', make('legend', '', 'Who'), make('div', 'chips', ...some));
  const plan = make('div', 'preview');
  const old = picked === 'own' ? book().filter(({ asks }) => !asks) : [];
  if (old.length > 0) {
    const node = make('section', 'part sheet setup', make('h2', '', TITLES.own[0]), p('It is reading your texts, to see what it can ask.'));
    askOld(old, node);
    return node;
  }
  const texts = picked === 'own' ? choice(() => preview()) : null;
  const chosen = () => { const ids = [...who.querySelectorAll(':checked')].map(({ value }) => value); return ids.length === own.teams.length ? 'all' : ids; };
  const build = () => newCampaign(ctx.map, own, { kind: picked, name: name.value.trim() || TITLES[picked][0], start: start.value || mondayAfter(ctx.day), teams: chosen(), weak: picked === 'after' ? weak : [], texts: texts?.texts() });
  const go = big('Start it', () => {
    const campaign = build();
    forgetCampaign();
    return change((all) => { all.campaigns.push(campaign); });
  });
  function preview() {
    const campaign = build();
    const teams = own.teams.filter((team) => concerns(campaign, team));
    const people = teams.reduce((sum, { people: count }) => sum + (count ?? 0), 0);
    const few = teams.filter(isSmall);
    const times = Math.max(campaign.plans.desk.length, campaign.plans.staff.length);
    go.disabled = teams.length === 0 || times === 0;
    const nothing = !texts ? 'Your page has no rule that these teams can practise yet.' : texts.none ? 'None of your texts has a question ready yet.' : 'Choose at least one text.';
    plan.replaceChildren(p(times === 0 ? nothing : `${people ? `${people.toLocaleString('en-GB')} people` : many(teams.length, 'team')}, three minutes a week, ${times === 1 ? 'once' : `${times} times`}.`), few.length > 0 && times > 0 ? p(`${listed(few.map(({ name }) => name))} ${few.length === 1 ? 'is' : 'are'} not counted: fewer than five people, or nobody has said how many.`, 'fine') : null, times === 0 ? null : weeksOf(campaign));
  }
  start.addEventListener('change', preview);
  preview();
  return make('section', 'part sheet setup', make('h2', '', TITLES[picked][0]), p(TITLES[picked][1]),
    texts?.node ?? null, field('Its name', name), KINDS[picked].fromJoining ? null : field('It starts on', start), own.teams.length > 1 ? who : null, plan,
    actions(go, button('Not now', 'plain', () => { forgetCampaign(); ctx.draw(); })));
}

export function campaigns() {
  const own = company();
  const { habits } = pageState(ctx.map, own);
  const written = book().length > 0 || habits.length > 0;
  say('Tell them I’m coming. I don’t mind.', 'awake');
  if (!written) return [head('First the rules, then the people.', 'A campaign takes its rules from your own texts, or from the page your help desk follows, and its people from your teams.'), actions(big('Add a text', () => ctx.go('rules')), small('Put the help desk’s page in', () => ctx.go('page')))];
  if (own.teams.length === 0) return [head('Now the people.', 'You have rules to practise. It rings on the phones of your teams.'), actions(big('Add your teams', () => ctx.go('teams')))];
  const { weak } = twoCounts(ctx.map, own, ctx.space.state.results);
  const order = (campaign) => (campaign.kind === 'starters' ? 1 : endOf(campaign) < ctx.day ? 2 : 0);
  const list = [...own.campaigns].sort((a, b) => order(a) - order(b) || a.start.localeCompare(b.start));
  const coming = list.filter((one) => order(one) === 0 && one.start > ctx.day)[0];
  const texts = messages(own, { start: dayIn(own.language, coming?.start ?? mondayAfter(ctx.day)) });
  const message = (picked ?? coming?.kind) === 'own' ? texts.own : texts.first;
  const first = textarea({ rows: 10, readOnly: true, value: message });
  first.setAttribute('aria-label', 'What to tell people before it starts');

  return [
    head(list.length === 0 ? 'When should it ring?' : 'When it rings.', 'Two or three rules a week, from your own texts or from the page your help desk follows. Every phone picks the calls it has heard least.'),
    list.length > 0 && make('div', 'scroll', timeline(own.campaigns)),
    list.length > 0 && make('ul', 'list', ...list.map(card)),
    picked ? setUp() : section(list.length === 0 ? null : 'Start another one', make('div', 'kinds', ...Object.entries(TITLES).filter(([kind]) => (kind === 'own' ? book().length > 0 : habits.length > 0 && (kind !== 'after' || weak.length > 0))).map(([kind, [title, words]]) => {
      const row = button(title, 'way', () => { picked = kind; ctx.draw(); });
      row.append(make('small', '', words));
      return row;
    }))),
    section('Tell them first', p('People take it better, and learn more, when they know it is coming and why. Send this before the first call.'), first, actions(copy('Copy it', message, picked ? 'answer' : 'answer big'))),
    section('All together, on one screen', p('Ten minutes in a meeting. One of your rules comes up, everybody says on their phone where they would get in, and then you close it together.'), actions(small('Open the big screen', () => window.open(`../room/${ctx.sample ? '#sample' : '#own'}`, '_blank', 'noopener')))),
  ];
}
