// Asking for a plan, in the one way this project does it: our code hands over the
// ways in, the model picks one by its number and gives the words, and the referee
// checks every piece before anyone sees it.

import { checkPlan, locate, watchPlan } from '../public/engine/referee.js';
import { askModel } from './model.js';

// What there is to choose from. A closed move is in no way in, so it is not here.
export function choices(scenario, ways, describe) {
  if (ways.length === 0) return {};
  const useful = new Set(ways.flat());
  return {
    moves: scenario.moves.filter((move) => useful.has(move.id)).map(describe),
    ways: Object.fromEntries(ways.map((way, index) => [index + 1, way])),
  };
}

const text = (words) => ({ type: 'string', description: `At most ${words} words.` });
const record = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });

const planSchema = (ways, quotes) => record({
  way: { type: 'string', enum: ways.map((_, index) => String(index + 1)) },
  line: text(12),
  steps: { type: 'array', items: record({ move: { type: 'string', enum: [...new Set(ways.flat())] }, ...(quotes && { quote: { type: 'string' } }), thought: text(18) }) },
});

// If the referee refuses the plan, say why and ask once more. A null plan means it was
// refused twice: the caller shows a way in worked out by code.
//
// onEvent hears the plan while it is being written, piece by piece, and only the
// pieces the referee has already accepted: { line }, { step }, or { again: true }
// when a plan is refused halfway and the model has to start over.
export async function propose(scenario, state, ways, { rules, data, quotes = false }, { onEvent = () => {}, ...options } = {}) {
  const over = ways.length === 0;
  const { post = '', about = post } = state; // about: what the model has read about these people
  // A quote that is not in the post is struck out before anyone sees it.
  const clean = ({ move, quote = '', thought }) => ({ move, quote: quote && locate(post, quote) ? quote : '', thought });

  const tries = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const watch = watchPlan(scenario, { ...state, post, about });
    let good = true;
    const onPart = (field, value) => {
      if (!good || !['line', 'steps'].includes(field)) return;
      const piece = field === 'line' ? value : clean(value);
      good = (field === 'line' ? watch.line(piece) : watch.step(piece)).length === 0;
      if (good) onEvent(field === 'line' ? { line: piece } : { step: piece });
    };
    const { value: raw, meta } = await askModel({
      ...options,
      onPart,
      name: over ? 'farewell' : 'plan',
      rules,
      data: attempt === 0 ? data : { ...data, your_last_answer: tries[0].raw, refused_because: tries[0].errors },
      schema: over ? record({ line: text(12) }) : planSchema(ways, quotes),
    });
    const steps = (raw.steps ?? []).map(clean);
    const value = { line: raw.line, stuck: over, steps };
    const { ok, errors } = checkPlan(scenario, { ...state, post, about }, value);
    tries.push({ raw, value, meta, errors, struck: steps.filter((step, index) => raw.steps[index].quote && !step.quote).length });
    if (ok) break;
    if (attempt === 0) onEvent({ again: true });
  }
  const last = tries.at(-1);
  return { plan: last.errors.length === 0 ? last.value : null, ways: ways.length, tries };
}
