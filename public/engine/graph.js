// The referee, part one: which ways in are open.
//
// A scenario is a small attack graph. Every move needs some facts and gives one
// fact. A way in is a minimal set of moves that starts from what is public and
// ends at the goal. A habit closes every move that carries its name.
//
// Nothing here calls a model. The same input always gives the same answer.

export const clueFact = (type) => `clue:${type}`;

export function startFacts(scenario, clueTypes = []) {
  return new Set([...scenario.start, ...clueTypes.map(clueFact)]);
}

export function openMoves(scenario, habits = []) {
  const closed = new Set(habits);
  return scenario.moves.filter((move) => !closed.has(move.habit));
}

export function moveById(scenario, id) {
  return scenario.moves.find((move) => move.id === id) ?? null;
}

const join = (a, b) => [...a, ...b.filter((id) => !a.includes(id))];
const contains = (big, small) => small.every((id) => big.includes(id));

// Every minimal way in, each as a list of move ids in an order that works.
export function waysIn(scenario, { clues = [], habits = [] } = {}) {
  const start = startFacts(scenario, clues);
  const moves = openMoves(scenario, habits);

  const waysTo = (fact, trail) => {
    if (start.has(fact)) return [[]];
    if (trail.has(fact)) return [];
    const next = new Set(trail).add(fact);
    const found = [];
    for (const move of moves) {
      if (move.gives !== fact) continue;
      let partial = [[]];
      for (const need of move.needs) {
        const ways = waysTo(need, next);
        partial = partial.flatMap((done) => ways.map((way) => join(done, way)));
      }
      for (const done of partial) found.push([...done, move.id]);
    }
    return found;
  };

  const all = waysTo(scenario.goal, new Set());
  const seen = new Set();
  const unique = all.filter((way) => {
    const key = [...way].sort().join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.filter(
    (way) => !unique.some((other) => other !== way && other.length < way.length && contains(way, other)),
  );
}

// How many of the ways in open right now would this habit close?
export function closedBy(scenario, habit, state = {}) {
  const habits = (state.habits ?? []).filter((id) => id !== habit);
  const before = waysIn(scenario, { ...state, habits }).length;
  const after = waysIn(scenario, { ...state, habits: [...habits, habit] }).length;
  return before - after;
}

function* combinations(items, size, from = 0) {
  if (size === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= items.length - size; i += 1) {
    for (const rest of combinations(items, size - 1, i + 1)) yield [items[i], ...rest];
  }
}

// The smallest sets of habits that leave no way in. It tries every combination,
// so the answer is exact, not a guess.
export function smallestSets(scenario, clues = Object.keys(scenario.clues)) {
  const habits = Object.keys(scenario.habits);
  for (let size = 0; size <= habits.length; size += 1) {
    const sets = [];
    let tried = 0;
    for (const set of combinations(habits, size)) {
      tried += 1;
      if (waysIn(scenario, { clues, habits: set }).length === 0) sets.push(set);
    }
    if (sets.length > 0) return { size, sets, tried };
  }
  return { size: Infinity, sets: [], tried: 0 };
}
