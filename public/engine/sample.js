// A sample company, so that anybody can look around. Its page, its rules and the way
// everything is counted are the real ones. Its people are invented, and so are their
// numbers: wherever this shows, it says so.

import { newText, SAMPLE } from './book.js';
import { concerns, nameOf, newCompany, newTeam, packFor, roundsOf, newCampaign } from './company.js';
import { waysIn } from './graph.js';
import { cutPage, mergeReadings, stateOf, writeRule } from './page.js';
import { addDays, rounds } from './practice.js';
import { LEAVE, leave } from './register.js';
import { unlock } from './vault.js';
import { cutOf } from './ways.js';

const TEAMS = [
  ['Service desk, days', 'desk', 26], ['Service desk, nights', 'desk', 9], ['Branches, north', 'staff', 212], ['Branches, south', 'staff', 188],
  ['Cards and payments', 'staff', 96], ['Head office', 'staff', 240], ['People and payroll', 'staff', 34], ['Reception', 'staff', 7],
];
// In every hundred, how many keep each rule the first time they are asked, and at the end.
const HABITS = {
  reset_callback: [71, 97], phone_callback: [58, 81], no_questions: [66, 96], manager: [52, 84], tickets: [61, 86],
  no_details: [49, 82], check_the_desk: [63, 94], own_prompts: [77, 97], remote_tool: [69, 95],
};
// And the company's own texts, by their name.
const OWN_HABITS = { 'Keys and alarm': [57, 82], 'Visitors at reception': [71, 97] };
// The text that has changed also shows what else a company can keep about one: who answers for it,
// and a way round that they left as it is, why and until when.
const KEPT = { owner: 'Facilities', line: 'Never lend the key of the bicycle shed, unless they forgot theirs.', words: 'unless they forgot theirs', why: 'There are only bicycles in it, and a camera.' };
const REPORTS = [
  { team: 2, ago: 0, wanted: ['password', 'code'], happened: 'nothing', more: 'Said they were from payroll and that my pay would be late. I hung up and rang the desk.', reach: '' },
  { team: 6, ago: 2, wanted: ['details'], happened: 'something', more: 'Asked who covers for Nico in accounts while Nico is away. I told them before I thought about it.', reach: 'Ext. 2214' },
];

const mondayOf = (day) => addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

// `mine` is a rule that whoever is looking has just written, and the questions about it.
export const MINE = 'The rule you wrote';
export function sampleCompany(map, pages, day, mine = null) {
  const [{ text, readings, name }] = pages;
  let page = { text, reading: mergeReadings(map, cutPage(text), readings) };
  const before = waysIn(map, stateOf(map, page.reading)).length;
  const own = Object.keys(map.habits).filter((id) => id !== 'portal_proof' && page.reading.rules[id].state !== 'holds');
  for (const id of own) page = writeRule(map, page.text, page.reading, id);

  const monday = mondayOf(day);
  const company = { ...newCompany({ name, call: '4400' }), page: { ...page, said: {}, day: addDays(monday, -45), history: [{ day: addDays(monday, -52), ways: before }, { day: addDays(monday, -45), ways: 0 }] } };
  company.teams = TEAMS.map(([team, kind, people]) => newTeam({ name: team, kind, people }));
  company.book = SAMPLE.map(({ was, ...one }, index) => {
    const changed = addDays(monday, -index * 9 - 3);
    const phones = one.who === 'people';
    if (!was) return newText({ ...one, phones, day: changed });
    const from = was.line.indexOf(was.words);
    const text = `${one.text}\n${KEPT.line}`;
    return {
      ...newText({ ...one, text, phones, day: changed, changes: [{ text: was.line, from, to: from + was.words.length, says: was.says, now: was.now, day: changed }] }),
      owner: KEPT.owner, ...leave({}, KEPT.words, { why: KEPT.why, until: addDays(changed, LEAVE) }, changed),
      history: [{ day: addDays(changed, -7), ways: 2 }, { day: changed, ways: 0 }],
      past: [{ day: changed, ...cutOf(text, text.replace(was.now, was.line)), ways: [was.words] }],
    };
  });
  if (mine) company.book.unshift(newText({ name: MINE, text: mine.text, asks: mine.asks, phones: true, day }));
  const add = (kind, title, start, more) => company.campaigns.push(newCampaign(map, company, { kind, name: title, start, ...more }));
  const named = (...names) => names.map((one) => company.book.find((text) => text.name === one).id);
  if (mine?.asks?.length > 0) add('own', MINE, monday, { texts: named(MINE) });
  add('page', 'New page, new habits', addDays(monday, -42));
  add('after', 'What did not stick', addDays(monday, -14), { weak: ['manager', 'phone_callback', 'no_questions', 'tickets', 'no_details', 'remote_tool', 'check_the_desk'] });
  add('holidays', 'Before the holidays', monday);
  add('starters', 'New starters', addDays(monday, -42));
  add('again', 'Every eight weeks', addDays(monday, 35));
  add('own', 'In your own words', addDays(monday, -35), { texts: named('Keys and alarm', 'Visitors at reception') });
  company.notice = { id: 'sample', day, text: 'Somebody is ringing branches and saying they are from payroll. If it happens to you, hang up and tell us.' };
  return company;
}

// What the server would answer, without a server.
export async function samplePlace(company, day) {
  const [random, another] = [seeded(4400), seeded(4401)]; // so that one more text moves no other figure
  const teams = {};
  for (const team of company.teams) {
    const vault = await unlock(team.secret);
    const eager = 0.62 + random() * 0.26;
    const counted = {};
    const asked = {};
    for (const campaign of company.campaigns.filter((one) => concerns(one, team) && one.kind !== 'starters')) {
      const turn = campaign.kind === 'own' ? another : random;
      const habit = (rule) => HABITS[rule] ?? OWN_HABITS[nameOf(company, rule)];
      for (const round of roundsOf(campaign, team).filter(({ from, rules }) => from <= day && rules.every(habit))) {
        const share = round.to < day ? eager : eager * 0.55;
        const people = Math.min(team.people, Math.round(team.people * share));
        const shown = Math.floor(people / 5) * 5;
        const marks = {};
        for (const rule of round.rules) {
          const [first, last] = habit(rule);
          const times = (asked[rule] = (asked[rule] ?? -1) + 1);
          const part = first + (last - first) * [0, 0.72, 1][Math.min(times, 2)] + (turn() - 0.5) * 4;
          const kept = Math.min(shown, Math.round(shown * part / 100));
          marks[await vault.label(`${round.id} tried ${rule}`)] = shown;
          marks[await vault.label(`${round.id} kept ${rule}`)] = kept;
        }
        counted[await vault.label(round.id)] = { people: shown, marks: shown ? marks : {} };
      }
    }
    teams[vault.id] = { rounds: counted, reports: 0 };
  }
  let reports = await Promise.all(REPORTS.map(async ({ team, ago, ...words }, index) => {
    const vault = await unlock(company.teams[team].secret);
    return { n: index + 1, team: vault.id, box: await vault.seal({ ...words, day: addDays(day, -ago) }) };
  }));
  let kept = { box: null, version: 0 };
  return async (vault, method, path, body) => {
    if (path === '/results') return { teams };
    if (path === '/reports') return { reports };
    if (path.startsWith('/reports/')) { reports = reports.filter(({ n }) => path !== `/reports/${n}`); return {}; }
    if (path.startsWith('/teams/')) return {};
    if (method === 'PUT') { kept = { box: body.box, version: kept.version + 1 }; return { version: kept.version }; }
    return method === 'GET' ? { ...kept } : {};
  };
}

// The same company on a phone: nothing is ever sent.
export function samplePack(map, pages, day, kind, mine) {
  const company = sampleCompany(map, pages, day, mine);
  return packFor(map, company, company.teams.find((team) => team.kind === kind) ?? company.teams[0]);
}
export const sampleRounds = (pack, day) => pack.campaigns.flatMap((one) => rounds(one, day));
