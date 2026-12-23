import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { asksOf, isForAgents, survey } from '../public/engine/book.js';
import { STARTERS } from '../public/engine/starters.js';

const eye = loadEye();

test('no text to start from has a way round, nor anything the reader is less sure of', () => {
  assert.equal(new Set(STARTERS.map(({ name }) => name)).size, 6);
  for (const one of STARTERS) {
    const { ways, less, sound } = survey(eye, one);
    assert.deepEqual([...ways, ...less].map(({ words }) => words), [], one.name);
    assert.ok(sound.length > 0, `${one.name} has nothing that holds`);
  }
});

test('the five that people follow can be asked about, and the sixth is for an AI agent', () => {
  for (const one of STARTERS.filter(({ who }) => who === 'people')) assert.ok(asksOf(eye, one).length >= 3, one.name);
  assert.deepEqual(STARTERS.filter(({ who }) => who === 'agent').map(({ name }) => name), ['An assistant that talks to customers']);
  for (const { name, text, who } of STARTERS) assert.equal(isForAgents(name, text), who === 'agent', name);
});
