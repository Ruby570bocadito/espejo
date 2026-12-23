// The live part: your own post, or your company's page, read and answered by a model.
// The same handler runs on this machine and on Vercel. Nothing you write is
// stored or logged, and the model key never leaves the server.

import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cleanReading, PAGE } from '../public/engine/page.js';
import { checkClues } from '../public/engine/referee.js';
import { planPage, READERS, readPage } from './desk.js';
import { hasKey, MODEL, modelIsClosed } from './model.js';
import { plan, readPost } from './reflection.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../public/scenarios/${name}.json`, import.meta.url)));
const scenario = load('dani');
const map = load('signin');

export const POST_LIMIT = 600;
const PER_PERSON = { calls: 240, minutes: 10 };
const PER_DAY = Number(process.env.LIVE_CALLS_PER_DAY || 3000);

// Counted in memory: each running copy of the server keeps its own tally, so
// this slows abuse down but is not an exact limit.
const recent = new Map();
let today = { date: '', calls: 0 };

function tooMany(who, calls = 1, now = Date.now()) {
  const date = new Date(now).toISOString().slice(0, 10);
  if (today.date !== date) today = { date, calls: 0 };
  const since = now - PER_PERSON.minutes * 60_000;
  for (const [key, times] of recent) if (times.at(-1) < since) recent.delete(key);
  const times = (recent.get(who) ?? []).filter((time) => time > since);
  if (times.length + calls > PER_PERSON.calls || today.calls + calls > PER_DAY) return true;
  recent.set(who, [...times, ...Array(calls).fill(now)]);
  today.calls += calls;
  return false;
}

// The model's provider asks for a way to tell players apart, so that one person's
// abuse is not everybody's. It gets a code that means nothing outside this process.
const salt = randomBytes(16);
const alias = (who) => createHmac('sha256', salt).update(who).digest('hex').slice(0, 24);

// Off unless its owner switches it on, and off again if the provider says no.
export const liveIsOn = () => process.env.LIVE_MODE === 'on' && hasKey() && !modelIsClosed();

const reply = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// One JSON object per line, each sent as soon as it is known.
function stream(work) {
  let open = true;
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      await work((event) => { if (open) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); });
      if (open) controller.close();
    },
    cancel() { open = false; },
  });
  return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
}

const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isList = (value, max, good) => Array.isArray(value) && value.length <= max && value.every(good);
const areFrom = (ids, known) => isList(ids, Object.keys(known).length, (id) => typeof id === 'string' && Object.hasOwn(known, id)) && new Set(ids).size === ids.length;

// Everything that comes from the browser is checked again here.
export function parse(body) {
  if (body?.job === 'read-page' || body?.job === 'plan-page') return parsePage(body);
  if (!isText(body?.post, POST_LIMIT) || body.post.trim().length < 3) return null;
  const { post } = body;
  if (body.job === 'read') return { job: 'read', post };
  if (body.job !== 'plan') return null;
  const { habits = [], said = [] } = body;
  if (!areFrom(habits, scenario.habits) || habits.length > scenario.budget || !isList(said, scenario.budget, (line) => isText(line, 200))) return null;
  return { job: 'plan', post, habits, said, clues: checkClues(scenario, post, body.clues).kept.map((clue) => clue.type) };
}

// A page comes as its sentences, already cut, with numbers to dial and addresses blanked.
function parsePage({ job, page, reading, clues = [], habits = [], said = [], change = null }) {
  if (!isList(page, PAGE.sentences, (one) => isText(one, PAGE.max) && one.trim() !== '') || page.join('').length > PAGE.max) return null;
  if (job === 'read-page') return page.length > 0 ? { job, page } : null;
  if (!areFrom(clues, map.clues) || !areFrom(habits, map.habits) || !isList(said, 40, (line) => isText(line, 200))) return null;
  if (change !== null) {
    const { added, shut = [], opened = [], before } = change;
    if ((added !== undefined && !Object.hasOwn(map.habits, String(added))) || !areFrom(shut, map.habits) || !areFrom(opened, map.habits) || !Number.isInteger(before)) return null;
    change = { added, shut, opened, before };
  }
  return { job, page, clues, habits, said: said.slice(-8), change, reading: cleanReading(map, page.length, reading) };
}

const cost = { 'read-page': READERS };

export async function handle(request, who = 'someone') {
  if (request.method === 'GET') return reply(200, { live: liveIsOn(), limit: POST_LIMIT, model: MODEL.name });
  if (request.method !== 'POST') return reply(405, { error: 'Use GET or POST.' });
  if (!liveIsOn()) return reply(503, { error: 'Live mode is off here. Dani\u2019s game still works.' });

  const text = await request.text();
  let body = null;
  if (text.length <= 16_000) try { body = JSON.parse(text); } catch { /* handled below */ }
  const job = parse(body);
  if (!job) return reply(400, { error: /-page$/.test(body?.job) ? `A page can have up to ${PAGE.max} characters and ${PAGE.sentences} sentences.` : `Write between 3 and ${POST_LIMIT} characters.` });
  if (tooMany(who, cost[job.job])) return reply(429, { error: 'That is a lot of reflections. Try again in a few minutes.' });

  const player = alias(who);
  const quiet = (error) => {
    console.error('live call failed:', error.name, error.status ?? ''); // its message could quote what somebody wrote
    return { error: 'The reflection did not answer.' };
  };

  if (job.job === 'read' || job.job === 'read-page') {
    try {
      return reply(200, job.job === 'read'
        ? { clues: (await readPost(scenario, job.post, { player })).clues }
        : { readings: (await readPage(map, job.page, { player })).readings });
    } catch (error) {
      return reply(502, quiet(error));
    }
  }
  return stream(async (send) => {
    try {
      const options = { player, onEvent: send };
      const { plan: whole } = job.job === 'plan' ? await plan(scenario, job, options) : await planPage(map, job, options);
      send(whole ? { plan: whole } : { error: 'The referee refused it twice.' });
    } catch (error) {
      send(quiet(error));
    }
  });
}
