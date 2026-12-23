// The referee, part two: is what the model said allowed?
//
// The model proposes, this file decides. A plan only reaches the screen if it is
// a real way in, every quote is copied from the post, and no line crosses the
// wall (nothing that could be pasted into a real attack).

import { moveById, openMoves, startFacts, waysIn } from './graph.js';

const LIMITS = { line: 160, thought: 200, quoteMin: 3, quoteMax: 90 };

const plain = (text) =>
  text
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, ' ');

// Where a quote sits in the post, or null. Case, spacing and curly quotes may
// differ; the words may not.
export function locate(post, quote) {
  const words = plain(quote).trim();
  if (words.length < LIMITS.quoteMin || words.length > LIMITS.quoteMax) return null;
  const pattern = words
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  const match = new RegExp(pattern, 'i').exec(plain(post));
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

// Things a training line never needs: links, addresses, numbers to dial, or a
// message written out ready to send.
export function crossesWall(text) {
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|app|info|co)\b/i.test(text)) return 'link';
  if (/\S+@\S+\.\S+/.test(text)) return 'address';
  if (/(?:\+?\d[\s().-]?){7,}/.test(text)) return 'phone number';
  if (/\b(subject|dear|kind regards|best regards)\s*[:,]/i.test(text)) return 'written message';
  return null;
}

// Nobody told it who is a he or a she. If the text it read does not say, neither may it.
const GENDERED = /\b(?:he|him|his|himself|she|her|hers|herself)\b/i;
const guessesWho = (text, about) => GENDERED.test(text) && !GENDERED.test(about);

// Keep the clues whose quote really is in the post, one per type.
export function checkClues(scenario, post, clues) {
  const kept = [];
  const dropped = [];
  for (const clue of Array.isArray(clues) ? clues : []) {
    const known = Object.hasOwn(scenario.clues, clue?.type ?? '');
    const place = known && typeof clue.quote === 'string' ? locate(post, clue.quote) : null;
    if (!place) dropped.push(clue);
    else if (!kept.some((other) => other.type === clue.type)) {
      kept.push({ type: clue.type, quote: post.slice(place.start, place.end), ...place });
    }
  }
  return { kept, dropped };
}

// Watches a plan while it is being written. Each call says what is wrong with that
// piece, so a step can be shown as soon as it arrives: it is already known to be
// open, in order, honestly quoted and part of at least one real way in.
export function watchPlan(scenario, { post = '', about = post, clues = [], habits = [] }) {
  const open = waysIn(scenario, { clues, habits });
  const facts = startFacts(scenario, clues);
  const allowed = new Set(openMoves(scenario, habits).map((move) => move.id));
  const used = [];
  let index = 0;

  return {
    line(value) {
      const text = typeof value === 'string' ? value.trim() : '';
      if (!text) return ['line is empty'];
      const errors = [];
      if (text.length > LIMITS.line) errors.push(`line is longer than ${LIMITS.line} characters`);
      const wall = crossesWall(text);
      if (wall) errors.push(`line contains a ${wall}`);
      if (guessesWho(text, about)) errors.push('line guesses that somebody is he or she: say they');
      return errors;
    },

    stuck(value) {
      if (value && open.length > 0) return ['it gave up, but a way in is still open'];
      if (!value && open.length === 0) return ['it proposed a plan, but no way in is open'];
      return [];
    },

    step(step) {
      index += 1;
      const at = `step ${index}`;
      const move = moveById(scenario, step?.move);
      if (!move) return [`${at}: unknown move "${step?.move}"`];
      const errors = [];
      if (!allowed.has(move.id)) errors.push(`${at}: ${move.id} is closed by a habit`);
      if (used.includes(move.id)) errors.push(`${at}: ${move.id} is repeated`);
      for (const need of move.needs) {
        if (!facts.has(need)) errors.push(`${at}: ${move.id} needs "${need}", which it does not have yet`);
      }
      facts.add(move.gives);
      used.push(move.id);
      if (errors.length === 0 && !open.some((way) => used.every((id) => way.includes(id)))) {
        errors.push(`${at}: with ${move.id} the plan has a step it does not need`);
      }

      const thought = typeof step.thought === 'string' ? step.thought.trim() : '';
      if (!thought) errors.push(`${at}: thought is empty`);
      if (thought.length > LIMITS.thought) errors.push(`${at}: thought is longer than ${LIMITS.thought} characters`);
      const wall = crossesWall(thought);
      if (wall) errors.push(`${at}: thought contains a ${wall}`);
      if (guessesWho(thought, about)) errors.push(`${at}: thought guesses that somebody is he or she: say they`);
      if (step.quote && !locate(post, step.quote)) errors.push(`${at}: the quote is not in the post`);
      return errors;
    },

    end() {
      if (!facts.has(scenario.goal)) return ['the plan never reaches the goal'];
      return open.some((way) => way.length === used.length && way.every((id) => used.includes(id))) ? [] : ['the plan has a step it does not need'];
    },

    open: open.length,
  };
}

export function checkPlan(scenario, state, plan) {
  const watch = watchPlan(scenario, state);
  const errors = [...watch.line(plan?.line), ...watch.stuck(Boolean(plan?.stuck))];
  if (!plan?.stuck && watch.open > 0) {
    for (const step of Array.isArray(plan?.steps) ? plan.steps : []) errors.push(...watch.step(step));
    errors.push(...watch.end());
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)], open: watch.open };
}

// When there is no plan to show, the referee has one: any real way in, without words.
const WORDLESS = ['I lost my words, but not my way in.', 'Still nothing to say. Still a way in.', 'You hear nothing. I am moving, though.', 'Quiet, and closer.'];

export function planByCode(scenario, state) {
  const [way] = waysIn(scenario, state);
  return {
    line: way ? WORDLESS[(state.habits ?? []).length % WORDLESS.length] : 'There is nothing left for me here.',
    stuck: !way,
    steps: (way ?? []).map((move) => ({ move, quote: '', thought: '' })),
  };
}
