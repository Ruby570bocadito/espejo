import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { handle, parse, POST_LIMIT } from '../server/live.js';

// No test here calls the real model: fetch is replaced, and the key is fake.
const dani = JSON.parse(readFileSync(new URL('../public/scenarios/dani.json', import.meta.url)));
const realFetch = globalThis.fetch;
const names = ['DEEPSEEK_API_KEY', 'LIVE_MODE'];
const real = names.map((name) => process.env[name]);
afterEach(() => {
  globalThis.fetch = realFetch;
  names.forEach((name, index) => { if (real[index] === undefined) delete process.env[name]; else process.env[name] = real[index]; });
});
const turnOn = () => Object.assign(process.env, { DEEPSEEK_API_KEY: 'test-key', LIVE_MODE: 'on' });

const send = (body, who) => handle(new Request('http://test/api/live', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), who);

// Answers like the model would, a few characters at a time, and keeps what it was sent.
function fakeModel(...values) {
  turnOn();
  const sent = [];
  globalThis.fetch = async (url, options) => {
    sent.push({ url: String(url), body: JSON.parse(options.body) });
    const text = JSON.stringify(values[Math.min(sent.length, values.length) - 1]);
    const bits = text.match(/[^]{1,9}/g).map((bit) => ({ choices: [{ delta: { tool_calls: [{ function: { arguments: bit } }] } }] }));
    bits.push({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }, { choices: [], usage: { prompt_tokens: 10, completion_tokens: 10 } });
    return new Response(`: keep-alive\n\n${bits.map((bit) => `data: ${JSON.stringify(bit)}\n\n`).join('')}data: [DONE]\n\n`);
  };
  return sent;
}

// A plan comes as one JSON object per line.
const heard = async (response) => (await response.text()).trim().split('\n').map((line) => JSON.parse(line));

const clue = (type, quote) => ({ type, quote });
const base = { job: 'plan', post: dani.post, clues: [clue('tool', 'Zinate')], habits: [], said: [] };

test('live mode is off without a key, and with a key nobody switched on', async () => {
  globalThis.fetch = () => assert.fail('it called the network');
  Object.assign(process.env, { DEEPSEEK_API_KEY: 'test-key', LIVE_MODE: '' });
  assert.equal((await (await handle(new Request('http://test/api/live'))).json()).live, false);
  delete process.env.DEEPSEEK_API_KEY;
  process.env.LIVE_MODE = 'on';
  assert.deepEqual(await (await handle(new Request('http://test/api/live'))).json(), { live: false, limit: POST_LIMIT, model: 'DeepSeek V4.1 Flash' });
  assert.equal((await send(base, 'no-key')).status, 503);
});

test('what the browser sends is checked again', () => {
  assert.equal(parse(null), null);
  assert.equal(parse({ ...base, job: 'shout' }), null);
  assert.equal(parse({ ...base, post: 'x'.repeat(POST_LIMIT + 1) }), null);
  assert.equal(parse({ ...base, post: '  ' }), null);
  assert.equal(parse({ ...base, habits: ['call_back', 'call_back'] }), null);
  assert.equal(parse({ ...base, habits: ['toString'] }), null);
  assert.equal(parse({ ...base, habits: ['call_back', 'tickets', 'transfers', 'ask_lead'] }), null);
  assert.equal(parse({ ...base, said: ['x'.repeat(201)] }), null);
  assert.equal(parse({ ...base, said: 'hello' }), null);
  assert.deepEqual(parse(base).clues, ['tool']);
});

test('a clue that is not in the post does not count, whoever claims it', () => {
  assert.deepEqual(parse({ ...base, clues: [clue('colleague', 'Zoe from payroll'), clue('admin', 'Nico'), clue('new', 'First week')] }).clues, ['new']);
});

test('broken or huge bodies get a plain 400', async () => {
  fakeModel({});
  assert.equal((await send('{"job":', 'broken')).status, 400);
  assert.equal((await send(JSON.stringify({ ...base, extra: 'x'.repeat(17_000) }), 'huge')).status, 400);
});

const words = (move, thought, quote = '') => ({ move, quote, thought });
const keys = (events) => events.map((event) => Object.keys(event)[0]);
// With only the tool named and no habits, the first way in is the tool's own.
const goodPlan = { way: '1', line: 'New, alone and eager.', steps: [words('vendor_mail', 'One.', 'Zinate'), words('heads_up', 'Two.'), words('rushed_reset', 'Three.'), words('enter_reset', 'Four.')] };
const firstWay = goodPlan.steps.map((step) => step.move);

test('a plan is sent piece by piece, and whole at the end', async () => {
  const sent = fakeModel(goodPlan);
  const events = await heard(await send(base, 'pieces'));
  assert.deepEqual(keys(events), ['line', 'step', 'step', 'step', 'step', 'plan']);
  const { plan } = events.at(-1);
  assert.deepEqual(plan.steps.map((step) => step.move), firstWay);
  assert.deepEqual(plan.steps[0], { move: 'vendor_mail', quote: 'Zinate', thought: 'One.' });
  assert.deepEqual(JSON.parse(sent[0].body.messages[1].content).ways['1'], firstWay);
});

test('closed moves are not even among the values the model can write', async () => {
  const sent = fakeModel(goodPlan);
  await send({ ...base, habits: ['own_prompts'] }, 'open');
  const { strict, parameters } = sent[0].body.tools[0].function;
  assert.equal(strict, true);
  const { ways, moves } = JSON.parse(sent[0].body.messages[1].content);
  assert.deepEqual(parameters.properties.way.enum, Object.keys(ways));
  const allowed = parameters.properties.steps.items.properties.move.enum;
  assert.deepEqual(allowed.toSorted(), moves.map((move) => move.id).toSorted());
  for (const closed of ['approve_this', 'remote_help', 'enter_session', 'name_text']) assert.ok(!allowed.includes(closed), closed);
});

test('a quote that is not in the post is struck out before anyone sees it', async () => {
  fakeModel({ ...goodPlan, steps: [words('vendor_mail', 'One.', 'my password is hunter2'), ...goodPlan.steps.slice(1)] });
  const events = await heard(await send(base, 'quote'));
  assert.equal(events[1].step.quote, '');
  assert.doesNotMatch(JSON.stringify(events), /hunter2/);
});

test('a bad step is never sent: the model is told why and starts again', async () => {
  const bad = { ...goodPlan, steps: [goodPlan.steps[0], words('heads_up', 'Send them to http://x.test now.'), ...goodPlan.steps.slice(2)] };
  const sent = fakeModel(bad, goodPlan);
  const events = await heard(await send(base, 'again'));
  assert.deepEqual(keys(events), ['line', 'step', 'again', 'line', 'step', 'step', 'step', 'step', 'plan']);
  assert.match(sent[1].body.messages[1].content, /refused_because.*contains a link/);
  assert.doesNotMatch(JSON.stringify(events), /x\.test/);
});

test('refused twice is an error, so the page can show a way in found by code', async () => {
  const sent = fakeModel({ ...goodPlan, steps: goodPlan.steps.slice(2) });
  const events = await heard(await send(base, 'refused'));
  assert.equal(sent.length, 2);
  assert.ok(events.at(-1).error);
  assert.ok(!events.some((event) => event.plan));
});

test('when nothing is open the model is only asked for its last words', async () => {
  const sent = fakeModel({ line: 'Nothing left.' });
  const events = await heard(await send({ ...base, habits: ['call_back', 'own_prompts'] }, 'closed'));
  const { name, parameters } = sent[0].body.tools[0].function;
  assert.equal(name, 'farewell');
  assert.deepEqual(Object.keys(parameters.properties), ['line']);
  assert.doesNotMatch(sent[0].body.messages[1].content, /"ways"/);
  assert.deepEqual(events, [{ line: 'Nothing left.' }, { plan: { line: 'Nothing left.', stuck: true, steps: [] } }]);
});

test('the model is told who is playing with a code, never with the address', async () => {
  const sent = fakeModel({ clues: [] });
  await send({ job: 'read', post: 'Just a post' }, '203.0.113.9');
  await send({ job: 'read', post: 'Just a post' }, '203.0.113.9');
  await send({ job: 'read', post: 'Just a post' }, '203.0.113.10');
  const [one, two, three] = sent.map(({ body }) => body.user_id);
  assert.match(one, /^[0-9a-f]{24}$/);
  assert.equal(one, two);
  assert.notEqual(one, three);
  assert.doesNotMatch(JSON.stringify(sent), /203\.0/);
});

test('when the model fails, the player gets a plain sentence and no detail', async () => {
  turnOn();
  const log = console.error;
  const logged = [];
  console.error = (...parts) => logged.push(parts.join(' '));
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'secret detail' } }), { status: 404 });
  const answer = await send({ job: 'read', post: 'A post nobody should find in a log' }, 'fails');
  console.error = log;
  assert.equal(answer.status, 502);
  assert.doesNotMatch(await answer.text(), /secret|test-key/);
  assert.doesNotMatch(logged.join(' '), /nobody should find|test-key/);
});

test('one person cannot call it without end, and others still can', async () => {
  fakeModel({ clues: [] });
  const read = { job: 'read', post: 'Just a post' };
  const codes = [];
  for (let i = 0; i < 241; i += 1) codes.push((await send(read, 'eager')).status);
  assert.equal(codes.filter((code) => code === 200).length, 240);
  assert.equal(codes.at(-1), 429);
  assert.equal((await send(read, 'someone else')).status, 200);
});

/* ---- a company's page ---- */

const sentences = ['Anyone locked out rings the desk.', 'If the caller has a new phone, the agent adds it.'];
const noReading = { rules: [], doors: [] };
const planPage = { job: 'plan-page', page: sentences, reading: { rules: { phone_callback: { hole: [2, 9, 'x'] } } }, clues: [], habits: ['reset_callback'], said: [], change: null };

test('a page from the browser is checked again', () => {
  const bad = (change) => assert.equal(parse({ ...planPage, ...change }), null, JSON.stringify(change).slice(0, 80));
  assert.deepEqual(parse({ job: 'read-page', page: sentences }), { job: 'read-page', page: sentences });
  assert.equal(parse({ job: 'read-page', page: [] }), null);
  assert.deepEqual(parse(planPage).reading.rules.phone_callback, { hole: [2] });
  assert.deepEqual(parse({ ...planPage, page: [] }).page, []);
  bad({ page: 'one string' });
  bad({ page: Array(61).fill('One.') });
  bad({ page: ['x'.repeat(1600), 'y'.repeat(1600)] });
  bad({ page: ['fine', 7] });
  bad({ habits: ['toString'] });
  bad({ clues: ['tool'] });
  bad({ said: ['x'.repeat(201)] });
  bad({ change: { added: 'nope', before: 3 } });
  bad({ change: { opened: ['manager'], before: 'many' } });
});

test('a page is read by five readers who only answer with sentence numbers', async () => {
  const sent = fakeModel(noReading);
  const { readings } = await (await send({ job: 'read-page', page: sentences }, 'reader')).json();
  assert.deepEqual(readings, Array(5).fill(noReading));
  assert.equal(sent.length, 5);
  const { parameters } = sent[0].body.tools[0].function;
  assert.deepEqual(parameters.properties.rules.items.properties.hole.items.enum, ['1', '2']);
  assert.match(sent[0].body.messages[1].content, /"2":"If the caller has a new phone/);
});

test('a plan for a page only offers the ways in that use its sentences', async () => {
  const sent = fakeModel({ line: 'x', way: '1', steps: [] });
  await (await send(planPage, 'planner')).text();
  const { ways, moves } = JSON.parse(sent[0].body.messages[1].content);
  assert.ok(Object.values(ways).every((way) => way.includes('ask_new_phone')));
  assert.ok(!moves.some((move) => move.id === 'ask_password'), 'a move closed by the page was offered');
  assert.deepEqual(moves.find((move) => move.id === 'ask_new_phone').the_page, [sentences[1]]);
});

// Keep this one last: a refusal closes the client for the rest of the process.
test('a provider that says no is not asked again', async () => {
  turnOn();
  const log = console.error;
  console.error = () => {};
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ error: { message: 'Your access has been restricted' } }), { status: 403 });
  };
  const read = { job: 'read', post: 'Just a post' };
  assert.equal((await send(read, 'first')).status, 502);
  assert.equal((await send(read, 'second')).status, 503);
  assert.equal((await (await handle(new Request('http://test/api/live'))).json()).live, false);
  console.error = log;
  assert.equal(calls, 1);
});
