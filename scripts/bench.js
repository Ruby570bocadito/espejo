// Is the model any good at its two jobs? Each one is compared with something dumb.
//
//   npm run bench        about half a minute and a few cents; writes bench/results.json
//
// Reading: does it find the clues in 30 posts we wrote and labelled before running
// it? Compared with a short list of keywords.
// Planning: does the referee accept what it says, and does it pick a way in that
// starts from this person's own words? Compared with picking an open way at random.

import { readFileSync, writeFileSync } from 'node:fs';
import { moveById, waysIn } from '../public/engine/graph.js';
import { MODEL, modelIsClosed } from '../server/model.js';
import { plan, readPost } from '../server/reflection.js';
import { pool } from './pool.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const scenario = load('public/scenarios/dani.json');
const samples = load('bench/posts.json');
const round = (value, digits = 3) => Number(value.toFixed(digits));
const sum = (list) => list.reduce((total, value) => total + value, 0);
const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))];
const seconds = (metas, key) => ({ median: round(quantile(metas.map((meta) => meta[key]), 0.5) / 1000, 2), p95: round(quantile(metas.map((meta) => meta[key]), 0.95) / 1000, 2) });

// ---- planning -----------------------------------------------------------------

const people = [
  { post: scenario.post, clues: ['tool', 'new', 'colleague'] },
  { post: 'Halfway through moving the whole branch to Zinate. Weekend, I have earned you.', clues: ['tool'] },
  { post: 'Day three in the new job. Shoutout to Priya for showing me where the good coffee is.', clues: ['new', 'colleague'] },
  { post: 'Two weeks in and I only got lost in the building once today. Progress.', clues: ['new'] },
];

// Every person, with no habits, with each habit alone and with each pair, as long as
// there is a way left. The first answer of a game is the one most people see, so
// that position is asked five times.
const ids = Object.keys(scenario.habits);
const choices = [...Array(5).fill([]), ...ids.map((id) => [id]), ...ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b]))];
const fromTheirWords = (way) => way.some((id) => moveById(scenario, id).needs.some((need) => need.startsWith('clue:')));
const states = people.flatMap((person) => choices.map((habits) => ({ ...person, habits, ways: waysIn(scenario, { ...person, habits }) })));
const open = states.filter((state) => state.ways.length > 0);

async function planning(jobs) {
  const runs = await pool(jobs, 12, async (state) => {
    try {
      return { state, ...(await plan(scenario, state)) };
    } catch (error) {
      return { state, plan: null, tries: [], failed: error.message };
    }
  });
  const answered = runs.filter((run) => run.tries.length > 0);
  const quotes = answered.flatMap((run) => run.tries[0].raw.steps.filter((step) => step.quote));
  const metas = answered.flatMap((run) => run.tries.map((attempt) => attempt.meta));
  // Only where there is something to choose: a way that uses their words and one that does not.
  const choosing = answered.filter((run) => run.plan && run.state.ways.some(fromTheirWords) && !run.state.ways.every(fromTheirWords));
  return {
    positions: jobs.length, noAnswer: runs.length - answered.length,
    acceptedFirstTry: { ok: answered.filter((run) => run.tries[0].errors.length === 0).length, of: answered.length },
    acceptedAfterOneCorrection: { ok: answered.filter((run) => run.plan).length, of: answered.length },
    exactQuotes: { ok: quotes.length - sum(answered.map((run) => run.tries[0].struck)), of: quotes.length },
    startsFromTheirWords: {
      model: { ok: choosing.filter((run) => fromTheirWords(run.plan.steps.map((step) => step.move))).length, of: choosing.length },
      atRandom: round(sum(choosing.map(({ state }) => state.ways.filter(fromTheirWords).length / state.ways.length)) / choosing.length),
    },
    refusals: [...new Set(answered.flatMap((run) => run.tries[0].errors))],
    firstWords: seconds(metas, 'firstMs'), wholePlan: seconds(metas, 'ms'),
    dollarsPerCall: round(sum(metas.map((meta) => meta.cost)) / metas.length, 5),
  };
}

// ---- reading ------------------------------------------------------------------

const keywords = {
  tool: /\b(tool|software|system|app|crm|desk|platform)\b/i,
  new: /\b(new|first (day|week|month)|(day|week|month) (one|two|three)|just (joined|started)|starting|learning)\b/i,
  colleague: /\b(thanks to|shoutout to|my (boss|manager|mentor|team|colleague)|from (the|accounts|it|hr)|with [A-Z][a-z]+)\b/,
};
const byKeywords = ({ post }) => Object.keys(keywords).filter((type) => keywords[type].test(post));

function marks(found) {
  let hit = 0; let extra = 0; let missed = 0; let perfect = 0;
  for (const [index, { clues }] of samples.entries()) {
    const got = found[index];
    hit += got.filter((type) => clues.includes(type)).length;
    extra += got.filter((type) => !clues.includes(type)).length;
    missed += clues.filter((type) => !got.includes(type)).length;
    perfect += got.length === clues.length && clues.every((type) => got.includes(type)) ? 1 : 0;
  }
  return { postsAllRight: { ok: perfect, of: samples.length }, hit, extra, missed };
}

async function reading() {
  const runs = await pool(samples, 12, ({ post }) => readPost(scenario, post));
  const found = runs.map((run) => run.clues.map((clue) => clue.type));
  const wrong = samples.flatMap(({ post, clues }, index) => {
    const got = found[index];
    return got.length === clues.length && clues.every((type) => got.includes(type)) ? [] : [{ post, expected: clues, got }];
  });
  const metas = runs.map((run) => run.meta);
  return { ...marks(found), inventedQuotes: sum(runs.map((run) => run.dropped.length)), wrong, whole: seconds(metas, 'ms'), dollarsPerCall: round(sum(metas.map((meta) => meta.cost)) / metas.length, 5) };
}

const reader = await reading();
const planner = await planning(open);
if (modelIsClosed()) throw new Error('The provider refused these calls. Nothing was written; read its answer before running this again.');

const { pages } = load('bench/results.json'); // the company pages are measured by bench-pages.js
const results = {
  ranOn: new Date().toISOString().slice(0, 10), model: MODEL.id, modelName: MODEL.name,
  reading: { posts: samples.length, model: reader, keywords: marks(samples.map(byKeywords)) },
  planning: { people: people.length, ...planner },
  pages,
};
writeFileSync(new URL('../bench/results.json', import.meta.url), `${JSON.stringify(results, null, 1)}\n`);
console.log(JSON.stringify(results, null, 1));
