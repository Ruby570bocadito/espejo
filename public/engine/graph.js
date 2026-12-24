// Which ways in are open, on the map of a help desk.
//
// A map is a small attack graph. Every move needs some facts and gives one fact. A way in
// is a minimal set of moves that starts from what is public and ends at the goal. A habit,
// or a rule on a page, closes every move that carries its name. The same map always gives
// the same answer.

const join = (a, b) => [...a, ...b.filter((id) => !a.includes(id))];
const contains = (big, small) => small.every((id) => big.includes(id));

// Every minimal way in, each as a list of move ids in an order that works.
export function waysIn(scenario, { clues = [], habits = [] } = {}) {
  const start = new Set([...scenario.start, ...clues.map((clue) => `clue:${clue}`)]);
  const moves = scenario.moves.filter((move) => !habits.includes(move.habit));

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
