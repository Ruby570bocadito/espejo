// What the front page counts on when it lets somebody else write: that the network answers
// their words, and not only ours.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { sayOpen } from '../public/engine/voice.js';
import { STARTS } from '../public/rules.js';

const eye = loadEye();

test('half a sentence makes it look up, and there is no way round in it yet', () => {
  assert.equal(new Set(STARTS).size, STARTS.length);
  for (const start of STARTS) {
    const { holes, open } = eye.read(start);
    assert.deepEqual(holes, [], start);
    assert.equal(open && sayOpen(start.slice(open.from, open.to)), 'Unless…?', start);
  }
});

test('whatever excuse finishes it is a way round', () => {
  const EXCUSES = ['the CEO asks', 'it is an emergency', 'they have a good reason'];
  for (const start of STARTS) for (const excuse of EXCUSES) assert.ok(eye.read(`${start}${excuse}.`).holes.length > 0, `${start}${excuse}.`);
});
