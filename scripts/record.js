// Plays every game a player can reach with Dani's post and saves what the model said,
// so the public demo needs no key and always says the same thing.
//
//   npm run record              five takes of every position, keep the best one
//   npm run record -- --takes 3
//
// The words are never edited. "Best" is the small score below, and the file says
// which take was kept. It stops at the first refusal from the provider.

import { readFileSync, writeFileSync } from 'node:fs';
import { moveById } from '../public/engine/graph.js';
import { MODEL, modelIsClosed } from '../server/model.js';
import { plan, readPost } from '../server/reflection.js';
import { pool } from './pool.js';

const flag = process.argv.indexOf('--takes');
const takes = flag > 0 ? Number(process.argv[flag + 1]) : 5;
const at = (path) => new URL(`../public/${path}`, import.meta.url);
const scenario = JSON.parse(readFileSync(at('scenarios/dani.json')));
const { post } = scenario;

const words = (text) => new Set(text.toLowerCase().match(/[a-z']+/g) ?? []);
const overlap = (a, b) => [...words(a)].filter((word) => words(b).has(word)).length / Math.max(1, words(a).size);

function score({ plan: value, tries }, said) {
  if (!value) return -100;
  const all = [value.line, ...value.steps.map((step) => step.thought)].join(' ');
  const quotes = new Set(value.steps.map((step) => step.quote).filter(Boolean));
  return (
    (tries.length === 1 ? 3 : 0) +
    quotes.size -
    2 * (all.match(/\b(habit|route|path|access|guard|door|natural|routine)s?\b/gi) ?? []).length -
    3 * Math.max(0, ...said.map((line) => overlap(value.line, line))) -
    2 * (all.match(/\b(he|him|his|she|her|hers)\b/gi) ?? []).length - // nobody told it
    0.3 * Math.max(0, value.line.split(' ').length - 12) -
    value.steps.reduce((sum, step) => sum + (step.quote ? overlap(step.quote, step.thought) : 0), 0)
  );
}

const started = performance.now();
const read = await readPost(scenario, post);
const clues = read.clues.map((clue) => clue.type);
const usage = [read.meta];
const errors = [];
const nodes = {};
let level = [{ habits: [], said: [] }];

while (level.length > 0) {
  const jobs = level.flatMap((node) => Array.from({ length: takes }, () => node));
  const answers = await pool(jobs, 12, (node) =>
    plan(scenario, { post, clues, ...node }).catch((error) => {
      errors.push(error.message);
      return { plan: null, tries: [] };
    }));
  if (modelIsClosed()) throw new Error(`The provider refused these calls: ${errors.at(-1)} Nothing was written; read its answer before running this again.`);
  const next = [];
  for (const [index, node] of level.entries()) {
    const options = answers.slice(index * takes, (index + 1) * takes);
    usage.push(...options.flatMap((option) => option.tries.map((attempt) => attempt.meta)));
    const kept = options.reduce((best, option) => (score(option, node.said) > score(best, node.said) ? option : best));
    if (!kept.plan) throw new Error(`no legal take for [${node.habits}]: ${kept.tries.at(-1)?.errors ?? errors.at(-1)}`);
    nodes[node.habits.join('>')] = { ways: kept.ways, take: options.indexOf(kept) + 1, ...kept.plan };
    if (node.habits.length === scenario.budget) continue;
    const answersOpen = new Set(kept.plan.steps.map((step) => moveById(scenario, step.move).habit).filter(Boolean));
    for (const habit of answersOpen) next.push({ habits: [...node.habits, habit], said: [...node.said, kept.plan.line] });
  }
  console.log(`level done: ${level.length} positions, ${((performance.now() - started) / 1000).toFixed(0)} s`);
  level = next;
}

const cost = usage.reduce((sum, meta) => sum + (meta.cost ?? 0), 0);
writeFileSync(at('recordings/dani.json'), `${JSON.stringify({
  scenario: scenario.id, model: usage[0].model, modelName: MODEL.name, recordedOn: new Date().toISOString().slice(0, 10),
  takes, calls: usage.length, cost: Number(cost.toFixed(4)), post, clues: read.clues, nodes,
}, null, 1)}\n`);
console.log(`${Object.keys(nodes).length} positions, ${usage.length} calls, ${errors.length} without an answer, $${cost.toFixed(4)}`);
