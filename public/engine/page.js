// A company's page: the one that says how somebody who is locked out gets back in.
//
// The model only points at sentences, by number, and it is asked five times. This file
// cuts the page into those sentences, counts the votes, and decides which rules hold.
// Nothing here calls a model, and the same reading always gives the same answer.

import { waysIn } from './graph.js';

export const PAGE = { min: 20, max: 3000, sentences: 60 };

const cutter = new Intl.Segmenter('en', { granularity: 'sentence' });
const LIST = /^\s*(?:\d+[.)]|[-*\u2022\u2013])?\s*/;

// Every sentence and where it sits. Numbers and bullets of a list are left out.
export function cutPage(text) {
  const sentences = [];
  let at = 0;
  for (const line of text.split('\n')) {
    const marker = LIST.exec(line)[0].length;
    for (const { segment, index } of cutter.segment(line.slice(marker))) {
      const words = segment.trim();
      if (!/\p{L}{2}/u.test(words)) continue;
      const start = at + marker + index + segment.indexOf(words);
      sentences.push({ text: words, start, end: start + words.length });
    }
    at += line.length + 1;
  }
  return sentences;
}

// Numbers to dial, addresses and links never need to leave the browser.
export const mask = (text) => text
  .replace(/(?:https?:\/\/|www\.)\S+/gi, '[link]')
  .replace(/\S+@\S+\.\w+/g, '[email]')
  .replace(/\+?\d[\d\s().\/-]{4,}\d/g, '[number]');

// "Where possible" is not a rule. The code is stricter than the model here.
const SOFT = /\b(?:where|wherever|when|whenever|if|as far as) (?:possible|practical|you can|there is time|time allows)\b|\b(?:usually|normally|generally|ideally|preferably)\b|\btry to\b|\bin most cases\b/i;

function judge({ rule, hole }, sentences) {
  if (hole.length > 0) return { state: 'hole', rule, hole };
  const soft = rule.filter((number) => SOFT.test(sentences[number - 1].text));
  if (soft.length > 0) return { state: 'hole', rule, hole: soft };
  return { state: rule.length > 0 ? 'holds' : 'silent', rule, hole };
}

const numbers = (list, top) => [...new Set((Array.isArray(list) ? list : []).map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= top).sort((a, b) => a - b);

// The sentences most of these readers agree on, or all of them if they differ.
function common(lists) {
  const all = [...new Set(lists.flat())].sort((a, b) => a - b);
  const most = all.filter((n) => lists.filter((list) => list.includes(n)).length * 2 > lists.length);
  return most.length > 0 ? most : all;
}

// Several readings of the same page become one. A rule holds only if most readers
// say so and the sentence leaves no way round it. In doubt, it does not hold.
export function mergeReadings(map, sentences, readings) {
  const top = sentences.length;
  const rules = {};
  for (const id of Object.keys(map.habits)) {
    const votes = readings.map((reading) => {
      const found = reading?.rules?.find?.((one) => one?.id === id);
      return judge({ rule: numbers(found?.rule, top), hole: numbers(found?.hole, top) }, sentences);
    });
    const count = (state) => votes.filter((vote) => vote.state === state).length;
    const state = count('holds') * 2 > votes.length ? 'holds' : count('hole') > 0 && count('hole') >= count('silent') ? 'hole' : 'silent';
    const agree = votes.filter((vote) => vote.state === state);
    // A close vote is worth telling: more than one reader saw it the other way.
    const against = Math.min(count('holds'), votes.length - count('holds'));
    rules[id] = { state, rule: common(agree.map((vote) => vote.rule)), hole: common(agree.map((vote) => vote.hole)), sure: votes.length > 2 && against <= 1 };
  }
  const doors = {};
  for (const id of Object.keys(map.clues)) {
    const said = readings.map((reading) => numbers(reading?.doors?.find?.((one) => one?.id === id)?.said, top)).filter((list) => list.length > 0);
    doors[id] = said.length * 2 > readings.length ? common(said) : [];
  }
  return { rules, doors };
}

// The part of a reading the planner needs, rebuilt from whatever the browser sent.
export const cleanReading = (map, top, raw) => ({
  rules: Object.fromEntries(Object.keys(map.habits).map((id) => [id, { hole: numbers(raw?.rules?.[id]?.hole, top) }])),
  doors: Object.fromEntries(Object.keys(map.clues).map((id) => [id, numbers(raw?.doors?.[id], top)])),
});

export const emptyReading = (map) => ({
  rules: Object.fromEntries(Object.keys(map.habits).map((id) => [id, { state: 'silent', rule: [], hole: [], sure: true }])),
  doors: Object.fromEntries(Object.keys(map.clues).map((id) => [id, []])),
});

// What the attack map needs to know. A person can overrule the reading, both ways.
export function stateOf(map, reading, said = {}) {
  return {
    clues: Object.keys(map.clues).filter((id) => said[id] ?? reading.doors[id].length > 0),
    habits: Object.keys(map.habits).filter((id) => said[id] ?? reading.rules[id].state === 'holds'),
  };
}

// A rule about the web page means nothing where there is no web page.
export const applies = (map, id, clues) => map.moves.some((move) => move.habit === id && move.needs.every((need) => !need.startsWith('clue:') || clues.includes(need.slice(5))));

// The sentences that let this move happen. None means the page does not mention it.
export function lets(reading, move) {
  const hole = move.habit ? reading.rules[move.habit].hole : [];
  return hole.length > 0 ? hole : move.needs.filter((need) => need.startsWith('clue:')).flatMap((need) => reading.doors[need.slice(5)] ?? []);
}

// Where each sentence of the old page sits in the new one. One that changed has no place.
export function follow(before, after) {
  const free = new Map();
  after.forEach(({ text }, index) => free.set(text, [...(free.get(text) ?? []), index + 1]));
  const places = new Map();
  before.forEach(({ text }, index) => {
    const place = free.get(text)?.shift();
    if (place) places.set(index + 1, place);
  });
  return places;
}

// The new words that sit where a sentence was, if it was reworded and not taken out.
export function reworded(places, n, total) {
  let above = n - 1;
  while (above > 0 && !places.has(above)) above -= 1;
  const spot = (places.get(above) ?? 0) + n - above;
  return spot <= total && ![...places.values()].includes(spot) ? spot : null;
}

// The page changed. What was read in the sentences that are still there still stands,
// but this can only open a rule, never close one: a rule that lost any of its words no
// longer holds, and one that was undone does not start to hold because the sentence that
// undid it went away. Somebody has to read the page again for that. The same goes for the
// facts: reword the line that says who answers at night, and somebody still answers.
export function carry(reading, before, after) {
  const places = follow(before, after);
  const along = (list) => list.map((n) => places.get(n)).filter(Boolean).sort((a, b) => a - b);
  const still = (said) => {
    const kept = along(said);
    return kept.length > 0 ? kept : [...new Set(said.map((n) => reworded(places, n, after.length)).filter(Boolean))];
  };
  return {
    rules: Object.fromEntries(Object.entries(reading.rules).map(([id, found]) => {
      const now = { rule: along(found.rule), hole: along(found.hole) };
      const holds = found.state === 'holds' && now.rule.length === found.rule.length;
      return [id, { state: holds ? 'holds' : now.hole.length > 0 ? 'hole' : 'silent', ...now, sure: found.sure }];
    })),
    doors: Object.fromEntries(Object.entries(reading.doors).map(([id, said]) => [id, still(said)])),
  };
}

// The questions somebody still has to answer about some sentences go along with them.
export function moveAsks(asks, before, after) {
  const places = follow(before, after);
  return Object.fromEntries(Object.entries(asks).map(([id, said]) => [id, [...new Set(said.map((n) => places.get(n) ?? reworded(places, n, after.length)).filter(Boolean))]]));
}
// A sentence was reworded: whatever it said about a rule, a person has to say again.
export function askAgain(reading, before, after) {
  const places = follow(before, after);
  const asks = {};
  for (const [id, { rule, hole }] of Object.entries(reading.rules)) {
    const now = [...new Set([...rule, ...hole].filter((n) => !places.has(n)).map((n) => reworded(places, n, after.length)).filter(Boolean))];
    if (now.length > 0) asks[id] = now;
  }
  return asks;
}

// The text changed in one place. What is known about the other sentences still stands.
export function newWords(page, text, more = {}) {
  const [before, after] = [cutPage(page.text), cutPage(text)];
  return { ...page, text, reading: carry(page.reading, before, after), asks: { ...moveAsks(page.asks ?? {}, before, after), ...askAgain(page.reading, before, after) }, ...more };
}

// Read again after an edit. Only the sentences that changed may change the answer:
// anything else would be the readers changing their mind, not the page.
export function settle(old, before, fresh, after) {
  const places = follow(before, after);
  const kept = new Set(places.values());
  const same = (was, now) => was.every((n) => places.has(n)) && now.every((n) => kept.has(n));
  const carried = carry(old, before, after);
  const all = ({ rule, hole }) => [...rule, ...hole];
  return {
    rules: Object.fromEntries(Object.entries(fresh.rules).map(([id, found]) => [id, same(all(old.rules[id]), all(found)) ? carried.rules[id] : found])),
    doors: Object.fromEntries(Object.entries(fresh.doors).map(([id, said]) => [id, same(old.doors[id], said) ? carried.doors[id] : said])),
  };
}

// Put a rule into the page: in place of the sentence that undid it, or as a new line.
export function writeRule(map, text, reading, id) {
  const sentences = cutPage(text);
  const words = map.habits[id].text;
  const busy = new Set(Object.entries(reading.rules).filter(([other, { state }]) => other !== id && state === 'holds').flatMap(([, { rule }]) => rule));
  const old = reading.rules[id].hole.filter((n) => !busy.has(n));

  let page = text;
  for (const n of old.toReversed()) {
    const { start, end } = sentences[n - 1];
    page = page.slice(0, start) + (n === old[0] ? words : '') + page.slice(end).replace(n === old[0] ? /^/ : /^[ \t]+/, '');
  }
  if (old.length === 0) {
    const lines = page.trimEnd().split('\n');
    const above = lines.findLast((line) => line.trim()) ?? '';
    const [, space, number, dot, gap] = /^(\s*)(\d+)([.)])(\s*)/.exec(above) ?? [];
    const marker = number ? `${space}${Number(number) + 1}${dot}${gap}` : /^\s*[-*\u2022\u2013]\s*/.exec(above)?.[0] ?? '';
    page = [...(page.trim() ? lines : []), marker + words].join('\n');
  }
  page = tidy(page);

  const cut = cutPage(page);
  const fresh = cutPage(words).map((own) => cut.findLastIndex((sentence) => sentence.text === own.text) + 1);
  const carried = carry(reading, sentences, cut);
  return {
    text: page,
    fresh,
    reading: {
      rules: { ...carried.rules, [id]: { state: 'holds', rule: fresh, hole: [], sure: true } },
      // Replacing the sentence that says somebody else answers does not make them stop.
      doors: Object.fromEntries(Object.entries(carried.doors).map(([door, said]) => [door, said.length === 0 && reading.doors[door].length > 0 ? fresh : said])),
    },
    replaced: old,
  };
}

// Every rule falls the same way: somebody adds an exception to be kind. These words are
// our own, so the code knows what they undo without anybody reading the page again.
export function loosen(text, reading, id) {
  const sentences = cutPage(text);
  const [n] = reading.rules[id].rule;
  const { end } = sentences[n - 1];
  const page = `${text.slice(0, end).replace(/[.!]?$/, ', unless it is urgent.')}${text.slice(end)}`;
  const { rules, doors } = carry(reading, sentences, cutPage(page));
  for (const [other, { state, rule }] of Object.entries(reading.rules)) {
    if (state === 'holds' && rule.includes(n)) rules[other] = { state: 'hole', rule: [], hole: [n], sure: true };
  }
  return { text: page, reading: { rules, doors } };
}

// Lines left empty go, and a numbered list counts on without a gap.
function tidy(page) {
  let count = null;
  return page.split('\n').filter((line) => !/^\s*(?:\d+[.)]|[-*\u2022\u2013])\s*$/.test(line)).map((line) => {
    const item = /^(\s*)(\d+)([.)])/.exec(line);
    if (!item) return line;
    count = count === null ? Number(item[2]) : count + 1;
    return `${item[1]}${count}${item[3]}${line.slice(item[0].length)}`;
  }).join('\n');
}

// The fewest rules that would close the page as it stands now. It tries every set of
// that size, so the answer is exact.
export function fewest(map, { clues, habits }) {
  const free = Object.keys(map.habits).filter((id) => !habits.includes(id) && applies(map, id, clues));
  for (let size = 0; size <= free.length; size += 1) {
    const sets = [];
    let tried = 0;
    const pick = (from, chosen) => {
      if (chosen.length === size) {
        tried += 1;
        if (waysIn(map, { clues, habits: [...habits, ...chosen] }).length === 0) sets.push(chosen);
        return;
      }
      for (let i = from; i < free.length; i += 1) pick(i + 1, [...chosen, free[i]]);
    };
    pick(0, []);
    if (sets.length > 0) return { size, sets, tried };
  }
  return { size: Infinity, sets: [], tried: 0 };
}

// The ways in that lean most on the page's own sentences. Those teach the most, because
// the company wrote them, so they are the only ones worth talking about.
export function ownWays(map, state, reading) {
  const ways = waysIn(map, state);
  const byId = Object.fromEntries(map.moves.map((move) => [move.id, move]));
  const leans = ways.map((way) => new Set(way.flatMap((id) => lets(reading, byId[id]))).size);
  return ways.filter((_, index) => leans[index] === Math.max(...leans));
}

// Without a model there is still a mirror: the shortest of those ways, told in our words.
export function pageByCode(map, state, reading, change = {}) {
  const [way = []] = ownWays(map, state, reading).toSorted((a, b) => a.length - b.length);
  const line = way.length === 0 ? 'I have nothing left. I can only copy you now.'
    : change?.added ? map.habits[change.added].reply
      : change?.worse ? 'Thank you. That lets me back in.'
        : change ? 'You changed something. So did I.'
          : 'Somebody follows this page to the letter. So will I.';
  return { line, stuck: way.length === 0, steps: way.map((id) => ({ move: id, quote: '', thought: byIdThought(map, id) })) };
}

const byIdThought = (map, id) => map.moves.find((move) => move.id === id).alone;
