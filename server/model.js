// A small client for DeepSeek's chat API. The answer is held to a JSON schema and
// read while it is being written, so the page can show each part as it comes.
// The referee still checks everything: a schema says what fits, not what is true.
//
// Docs: https://api-docs.deepseek.com/guides/tool_calls (strict mode)
//       https://api-docs.deepseek.com/guides/thinking_mode

import { createReader } from './partial.js';

const ENDPOINT = 'https://api.deepseek.com/beta/chat/completions';
export const MODEL = { id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash' };

// Dollars per million tokens, off-peak; double from 01:00 to 04:00 and from 06:00
// to 10:00 UTC, Monday to Friday.
// https://api-docs.deepseek.com/quick_start/pricing (read on 22 Dec 2026)
const PRICE = { input: 0.15, cached: 0.003, output: 0.6 };

export const hasKey = () => Boolean(process.env.DEEPSEEK_API_KEY);

export class ModelError extends Error {
  constructor(message, { status = 0, retryable = false, refused = false } = {}) {
    super(message);
    this.name = 'ModelError';
    this.status = status;
    this.retryable = retryable;
    this.refused = refused;
  }
}

function costOf(usage) {
  if (!usage) return 0;
  const cached = usage.prompt_cache_hit_tokens ?? usage.prompt_tokens_details?.cached_tokens ?? 0;
  const fresh = (usage.prompt_tokens ?? 0) - cached;
  return (fresh * PRICE.input + cached * PRICE.cached + (usage.completion_tokens ?? 0) * PRICE.output) / 1e6;
}

const bodyFor = ({ model, effort, rules, data, name, schema, maxTokens, player }) => ({
  model,
  max_tokens: maxTokens,
  ...(effort === 'none' ? { thinking: { type: 'disabled' } } : { thinking: { type: 'enabled' }, reasoning_effort: effort }),
  ...(player && { user_id: player }),
  messages: [{ role: 'system', content: rules }, { role: 'user', content: JSON.stringify(data) }],
  tools: [{ type: 'function', function: { name, description: 'Give your answer.', strict: true, parameters: schema } }],
  tool_choice: { type: 'function', function: { name } },
  stream: true,
  stream_options: { include_usage: true },
});

// Server-sent events, one parsed "data:" line at a time.
async function* events(stream) {
  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of stream) {
    rest += decoder.decode(chunk, { stream: true });
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const line of lines) {
      const text = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (text && text !== '[DONE]') yield JSON.parse(text);
    }
  }
}

async function once({ key, timeoutMs, onPart = () => {}, ...rest }) {
  const started = performance.now();
  const since = () => Math.round(performance.now() - started);
  const lost = (error) => (error instanceof ModelError
    ? error
    : new ModelError(error.name === 'TimeoutError' ? 'the model took too long' : 'the model could not be reached'));

  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'User-Agent': 'espejo/0.2' },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify(bodyFor(rest)),
    });
  } catch (error) {
    throw lost(error);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ModelError(body?.error?.message ?? `the model answered ${response.status}`, {
      status: response.status,
      retryable: [429, 500, 503].includes(response.status),
      refused: response.status >= 400 && response.status < 500 && response.status !== 429,
    });
  }

  let text = '';
  let usage = null;
  let finish = null;
  let firstMs = null;
  let { model } = rest;
  const reader = createReader(onPart);
  try {
    for await (const event of events(response.body)) {
      if (event.error) throw new ModelError(event.error.message ?? 'the model stopped halfway');
      model = event.model ?? model;
      usage = event.usage ?? usage;
      const choice = event.choices?.[0];
      finish = choice?.finish_reason ?? finish;
      const more = choice?.delta?.tool_calls?.[0]?.function?.arguments;
      if (!more) continue;
      firstMs ??= since();
      text += more;
      reader.push(more);
    }
  } catch (error) {
    throw lost(error);
  }

  let value;
  try {
    value = JSON.parse(text);
  } catch {
    if (finish === 'content_filter') throw new ModelError('the model refused', { refused: true });
    throw new ModelError(`the answer was not complete (finish: ${finish})`);
  }
  return {
    value,
    meta: {
      model, effort: rest.effort, ms: since(), firstMs,
      tokens: { input: usage?.prompt_tokens ?? 0, output: usage?.completion_tokens ?? 0 },
      cost: costOf(usage),
    },
  };
}

// A provider that says no is not asked again. One 401, 402 or 403, or three
// refusals of any other kind, and every later call stops here, off the network.
let refusals = 0;
let closedBy = null;

export const modelIsClosed = () => closedBy !== null;

function remember(error) {
  if (!error.refused) return;
  refusals += [401, 402, 403].includes(error.status) ? 3 : 1;
  if (refusals >= 3) closedBy = error;
}

// onPart hears about each finished piece of the answer: (field, value, index).
export async function askModel(request) {
  const options = { key: process.env.DEEPSEEK_API_KEY, model: MODEL.id, effort: 'none', maxTokens: 1500, timeoutMs: 25000, ...request };
  if (!options.key) throw new ModelError('DEEPSEEK_API_KEY is not set');
  for (let attempt = 0; ; attempt += 1) {
    if (closedBy) throw closedBy;
    try {
      return await once(options);
    } catch (error) {
      remember(error);
      if (!error.retryable || attempt > 0) throw error;
      await new Promise((resolve) => setTimeout(resolve, 600 + Math.random() * 600));
    }
  }
}
