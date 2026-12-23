import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { closedBy, moveById, openMoves, smallestSets, startFacts, waysIn } from '../public/engine/graph.js';

const dani = JSON.parse(readFileSync(new URL('../public/scenarios/dani.json', import.meta.url)));
const all = Object.keys(dani.clues);
const count = (habits = [], clues = all) => waysIn(dani, { clues, habits }).length;

test('the original post leaves 15 ways in', () => {
  assert.equal(count(), 15);
});

test('an empty post still leaves 6: posting less helps, but does not fix it', () => {
  assert.equal(count([], []), 6);
  assert.equal(count([], ['new', 'colleague']), 12);
});

test('every way in can be walked step by step and has no spare step', () => {
  const walk = (way) => {
    const facts = startFacts(dani, all);
    for (const id of way) {
      const move = moveById(dani, id);
      if (!move.needs.every((need) => facts.has(need))) return false;
      facts.add(move.gives);
    }
    return facts.has(dani.goal);
  };
  for (const way of waysIn(dani, { clues: all })) {
    assert.ok(walk(way), way.join(' > '));
    for (const id of way) assert.ok(!walk(way.filter((other) => other !== id)), `${id} is spare`);
  }
});

test('closing baits is not enough, closing the two keys is', () => {
  assert.equal(count(['outside_mail']), 12);
  assert.equal(count(['outside_mail', 'work_channels', 'online_contacts']), 6);
  assert.equal(count(['call_back']), 8);
  assert.equal(count(['call_back', 'own_prompts']), 0);
});

test('two habits is the minimum, and only one pair works', () => {
  const { size, sets, tried } = smallestSets(dani);
  assert.equal(size, 2);
  assert.deepEqual(sets, [['call_back', 'own_prompts']]);
  assert.equal(tried, 36);
});

test('with three habits every winning set contains both keys', () => {
  const habits = Object.keys(dani.habits);
  for (const a of habits) for (const b of habits) for (const c of habits) {
    if (new Set([a, b, c]).size < 3 || count([a, b, c]) > 0) continue;
    assert.ok([a, b, c].includes('call_back') && [a, b, c].includes('own_prompts'));
  }
});

test('closedBy says what each habit is worth', () => {
  assert.equal(closedBy(dani, 'call_back', { clues: all }), 7);
  assert.equal(closedBy(dani, 'own_prompts', { clues: all }), 8);
  assert.equal(closedBy(dani, 'outside_mail', { clues: all }), 3);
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

test('the scenario is well formed', () => {
  const facts = new Set([...dani.start, ...all.map((type) => `clue:${type}`), ...dani.moves.map((move) => move.gives)]);
  for (const move of dani.moves) {
    for (const need of move.needs) assert.ok(facts.has(need), `${move.id} needs ${need}`);
    if (move.habit) assert.ok(dani.habits[move.habit], move.habit);
  }
  for (const habit of Object.keys(dani.habits)) assert.ok(dani.moves.some((move) => move.habit === habit), habit);
  assert.equal(openMoves(dani, []).length, 13);
});
