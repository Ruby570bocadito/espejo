import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHAPES } from '../public/engine/eye.js';
import { BEATEN, BORED, SHAPE, sayIt, sayOpen } from '../public/engine/voice.js';

test('an excuse is said in the words of whoever would use it', () => {
  const said = {
    'unless it is urgent': 'Hi. It’s urgent.',
    'unless the caller says a patient is waiting': 'Hi. A patient is waiting.',
    'if the customer says they are facing hardship': 'Hi. I’m facing hardship.',
    'If someone says their car has broken down': 'Hi. My car has broken down.',
    'If they say it is their first week': 'Hi. It is my first week.',
    'if they say they’re giving her a lift': 'Hi. I’m giving her a lift.',
    'If the client says their meeting has already started': 'Hi. My meeting has already started.',
  };
  for (const [words, line] of Object.entries(said)) assert.equal(sayIt('excuse', words), line, words);
});

test('no line is broken English, whatever it is given', () => {
  const who = ['the caller', 'a customer', 'someone', 'the parent', 'they', 'an employee'];
  const what = ['is in a hurry', 'says it is urgent', 'says they are late', 'mentions a medical reason', 'claims the lift is broken', 'has a flight to catch', 'explains that it is for homework', 'insists', 'tells you a colleague already checked them'];
  for (const shape of SHAPES) for (const one of who) for (const does of what) for (const start of ['if', ', unless', 'when']) {
    const line = sayIt(shape, `${start} ${one} ${does}`);
    assert.ok(line.length > 3 && line.length < 90, line);
    assert.match(line, /[.?!]$/, line);
    assert.doesNotMatch(line, /\ba I\b|\ban? the\b|\bI (?:is|are|has|says)\b|\bundefined\b|\s{2}|[,;:]\.|\bmy my\b|\bI I\b|\bmy an?\b/i, `${start} ${one} ${does} -> ${line}`);
  }
});

test('every way round has a name, a reason and what to do about it', () => {
  assert.deepEqual(Object.keys(SHAPE).sort(), [...SHAPES].sort());
  for (const [id, one] of Object.entries(SHAPE)) for (const part of ['name', 'why', 'how']) assert.ok(one[part]?.length > 5, `${id}.${part}`);
  assert.ok(BORED.length > 2 && BEATEN.length > 2 && sayOpen('unless').length > 3);
});
