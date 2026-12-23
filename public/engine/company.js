// What a company's space holds, and what each of its teams' phones is told.
//
// All of this runs in the company's own browser. The server only ever sees it locked, and
// a team's phones only get what that team needs: its rules, its plan and one notice.

import { DESK_RULES, RULES, STAFF_RULES } from '../learn/more.js';
import { isOwn, ownId } from '../learn/own.js';
import { changesForPhones, forPhones, ringing } from './book.js';
import { applies, cutPage, stateOf } from './page.js';
import { addDays, GROUP, inPractice, KINDS, planWeeks, rounds, rulesFor, sticks, tally } from './practice.js';
import { newSecret, unlock } from './vault.js';

export const newCompany = ({ name, call = '', language = 'en' }) => ({ v: 1, name, call, language, page: null, book: [], teams: [], campaigns: [], notice: null });
export const newTeam = ({ name, kind, people = null }) => ({ id: newSecret().slice(0, 8), secret: newSecret(), name, kind, people });
export const linkFor = (server, team) => `${server}app/#t=${team.secret}`;

// What the page says today: which rules hold, and how people can get back in.
export const pageState = (map, { page }) => (page ? stateOf(map, page.reading, page.said) : { clues: [], habits: [] });

// What only a person can answer yet: the sentences the reader was not sure about and, when
// nothing has read the page, every rule. Until then a count of the ways in would be a guess.
export function questionsFor(map, company) {
  const { page } = company;
  if (!page) return {};
  const { clues, habits } = pageState(map, company);
  const silent = page.unread ? Object.keys(map.habits).filter((id) => page.reading.rules[id].state === 'silent') : [];
  const asks = { ...Object.fromEntries(silent.map((id) => [id, []])), ...page.asks };
  return Object.fromEntries(Object.entries(asks).filter(([id]) => applies(map, id, clues) && !habits.includes(id) && !(id in (page.said ?? {}))));
}
export const allowed = ({ kind }) => (kind === 'desk' ? DESK_RULES : STAFF_RULES);

// The company's own words for a rule. Empty if somebody ticked it on a list: the phone
// then uses ours, in the language of whoever is holding it.
export function sentenceFor({ page }, id) {
  if (!page) return '';
  const cut = cutPage(page.text);
  return page.reading.rules[id].rule.map((n) => cut[n - 1]?.text).filter(Boolean).join(' ');
}

// What a rule is called: one of ours, or one of the company's own texts, even if it is gone.
export const nameOf = ({ book = [], campaigns = [] }, id) => RULES[id]?.name[0] ?? book.find((text) => ownId(text.id) === id)?.name
  ?? campaigns.find(({ names }) => names?.[id])?.names[id] ?? 'A text that is gone';

// The company's texts that can ring: people follow them, and there is something to ask.
export const canRing = (text) => text.who === 'people' && ringing(text).length > 0;
// The campaigns that ask about a text. They take it to the phones of their teams, and to no others,
// until somebody stops them.
export const askedBy = ({ campaigns }, text) => (canRing(text) ? campaigns.filter(({ names }) => names && ownId(text.id) in names) : []);

export function packFor(map, company, team) {
  const says = pageState(map, company).habits;
  const campaigns = company.campaigns.filter((campaign) => concerns(campaign, team));
  const asked = new Set(campaigns.flatMap(({ plans }) => plans[team.kind].flatMap(({ rules }) => rules)));
  const rung = (text) => asked.has(ownId(text.id)) && canRing(text);
  const book = (company.book ?? []).map((text) => (rung(text) ? { ...text, phones: true } : text));
  const own = Object.fromEntries(book.filter(rung).map((text) => [ownId(text.id), { name: text.name, asks: ringing(text) }]));
  return {
    v: 1, company: company.name, call: company.call, language: company.language, team: team.name, kind: team.kind, notice: company.notice,
    people: team.people, few: isSmall(team),
    rules: Object.fromEntries(allowed(team).filter((id) => says.includes(id)).map((id) => [id, sentenceFor(company, id)])),
    book: forPhones(book),
    changes: changesForPhones(book),
    own,
    campaigns: campaigns.map(({ id, name, kind, start, plans }) => ({ id, name, kind, start, weeks: plans[team.kind].map(({ week, rules }) => ({ week, rules: rules.filter((rule) => !isOwn(rule) || own[rule]) })) }))
      .filter(({ weeks }) => weeks.some(({ rules }) => rules.length > 0)),
  };
}

// The people who answer the phone and everybody else get a plan each, from the same page. The
// company's own texts are the same for both, four at most, and keep their names here.
const OWN_TEXTS = 4;
export function newCampaign(map, company, { kind, name, start, teams = 'all', weak = [], texts = [] }) {
  if (kind === 'own') {
    const rules = texts.slice(0, OWN_TEXTS).map(ownId);
    const weeks = planWeeks('own', rules);
    return { id: newSecret().slice(0, 6), kind, name, start, teams, names: Object.fromEntries(rules.map((id) => [id, nameOf(company, id)])), plans: { desk: weeks, staff: weeks } };
  }
  const state = pageState(map, company);
  const plan = (who, rules) => planWeeks(kind, rulesFor(map, state, rules, weak).filter((id) => {
    if (kind === 'after' && weak.length > 0) return weak.includes(id);
    return KINDS[kind].rules?.[who].includes(id) ?? true;
  }));
  return { id: newSecret().slice(0, 6), kind, name, start, teams, plans: { desk: plan('desk', DESK_RULES), staff: plan('staff', STAFF_RULES) } };
}

// The last day anything in a campaign rings. Null if it never ends.
export const endOf = ({ kind, start, plans }) => (kind === 'starters' ? null : addDays(start, Math.max(...Object.values(plans).flat().map(({ week }) => week)) * 7 + 6));

export const roundsOf = (campaign, { kind }) => rounds({ ...campaign, weeks: campaign.plans[kind] }, campaign.start);
export const concerns = ({ teams }, { id }) => teams === 'all' || teams.includes(id);

// The figures of three people are somebody's, however many times the link was opened. A team that
// does not say how many they are could be one of those, so until it does its phones send nothing.
export const isSmall = ({ people }) => !(people >= GROUP);

// The server counts labels. Only somebody with the company's key knows what they mean.
export async function readResults(company, raw) {
  return Promise.all(company.teams.map(async (team) => {
    const vault = await unlock(team.secret);
    const { rounds: seen = {}, reports = 0 } = raw[vault.id] ?? {};
    const counted = isSmall(team) ? {} : seen;
    const played = company.campaigns.filter((campaign) => concerns(campaign, team))
      .flatMap((campaign) => roundsOf(campaign, team));
    return {
      team, reports,
      rounds: await Promise.all(played.map(async (round) => {
        const { people = 0, marks = {} } = counted[await vault.label(round.id)] ?? {};
        const count = async (rule, what) => marks[await vault.label(`${round.id} ${what} ${rule}`)] ?? 0;
        const rules = await Promise.all(round.rules.map(async (rule) => [rule, { tried: await count(rule, 'tried'), kept: await count(rule, 'kept') }]));
        return { ...round, people, rules: Object.fromEntries(rules) };
      })),
    };
  }));
}

// The same page counted twice: as it is written, and as people keep it. The company's own texts
// open no way in by themselves, so they are counted apart: `slips` are the ones that fewer than
// nine in ten know, the worst first.
export function twoCounts(map, company, results) {
  const counts = tally(results);
  const slips = (company.book ?? []).map(({ id }) => ownId(id)).filter((id) => counts[id] && !sticks(counts[id])).sort((a, b) => counts[a].kept / counts[a].tried - counts[b].kept / counts[b].tried);
  return { counts, slips, ...inPractice(map, pageState(map, company), DESK_RULES, counts) };
}

// English or Spanish? Enough to talk to people in the language of their own page.
export function languageOf(text) {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const count = (list) => words.filter((word) => list.includes(word)).length;
  return count(['el', 'la', 'los', 'de', 'que', 'una', 'para', 'con', 'se', 'al', 'del', 'por']) > count(['the', 'a', 'of', 'to', 'and', 'for', 'with', 'is', 'on', 'in', 'if']) ? 'es' : 'en';
}
