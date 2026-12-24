import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { waysIn } from '../public/engine/graph.js';

const map = JSON.parse(readFileSync(new URL('../public/scenarios/signin.json', import.meta.url)));
const clues = Object.keys(map.clues);

test('every way in can be walked step by step and has no spare step', () => {
  const walk = (way) => {
    const facts = new Set([...map.start, ...clues.map((clue) => `clue:${clue}`)]);
    for (const id of way) {
      const { needs, gives } = map.moves.find((move) => move.id === id);
      if (!needs.every((need) => facts.has(need))) return false;
      facts.add(gives);
    }
    return facts.has(map.goal);
  };
  const ways = waysIn(map, { clues });
  assert.ok(ways.length > 20);
  for (const way of ways) {
    assert.ok(walk(way), way.join(' > '));
    for (const id of way) assert.ok(!walk(way.filter((other) => other !== id)), `${id} is spare`);
  }
});

test('one more rule never opens a way in', () => {
  const rules = Object.keys(map.habits);
  for (const habits of [[], ['reset_callback'], ['manager', 'check_the_desk']]) {
    const before = waysIn(map, { clues, habits }).length;
    for (const rule of rules) assert.ok(waysIn(map, { clues, habits: [...habits, rule] }).length <= before, rule);
  }
  assert.equal(waysIn(map, { clues, habits: rules }).length, 0);
});

test('a move can need two facts, and loops do not hang', () => {
  const tiny = {
    start: ['a'], goal: 'z', clues: {}, habits: { h: {} },
    moves: [
      { id: 'ab', needs: ['a'], gives: 'b' }, { id: 'ac', needs: ['a'], gives: 'c', habit: 'h' },
      { id: 'bc', needs: ['b', 'c'], gives: 'z' }, { id: 'cb', needs: ['c'], gives: 'b' },
      { id: 'zb', needs: ['z'], gives: 'b' },
    ],
  };
  assert.deepEqual(waysIn(tiny).map((way) => way.join('>')).sort(), ['ab>ac>bc', 'ac>cb>bc']);
  assert.equal(waysIn(tiny, { habits: ['h'] }).length, 0);
});
