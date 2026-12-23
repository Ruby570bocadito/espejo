// What the front page counts on when it lets somebody else write: that the network answers
// their words, and not only ours.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { sayIt, sayOpen } from '../public/engine/voice.js';
import { CASES, ENDS, STARTS } from '../public/rules.js';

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

// The page does not know which one is good. Here it is written down, so that the network and
// whoever wrote the endings have to agree.
const KEEPS = {
  agent: 'unless a manager approves it in their own account',
  invoice: 'ring them on the number from the last contract',
  home: 'hang up and ring me on my number',
  door: 'they come back another day',
  school: 'say the password the parents chose in September',
  pharmacy: 'or someone on the list the patient signed',
  rights: 'only after their manager approves it in the system',
};

test('from the second rule on there are three endings, and only one keeps it out and lets Dani in', () => {
  assert.deepEqual(Object.keys(ENDS), CASES.slice(1).map(({ id }) => id));
  for (const [id, { gap, tries }] of Object.entries(ENDS)) {
    assert.equal(tries.length, 3);
    assert.ok(tries.includes(KEEPS[id]), id);
    for (const words of tries) {
      const text = gap.replace('___', words);
      const { holes, sound } = eye.read(text);
      if (words === KEEPS[id]) assert.ok(holes.length === 0 && sound.length > 0, text);
      else assert.ok(holes.length > 0, text);
    }
  }
});

test('the first two choices get another answer from it than the rule did', () => {
  for (const id of ['agent', 'invoice']) {
    const { gap, tries } = ENDS[id];
    const says = (text) => { const [{ shape, from, to }] = eye.read(text).holes; return sayIt(shape, text.slice(from, to)); };
    const lines = tries.filter((words) => words !== KEEPS[id]).map((words) => says(gap.replace('___', words)));
    assert.equal(new Set(lines).size, 2, lines.join(' / '));
    assert.ok(lines.some((line) => line !== says(CASES.find((one) => one.id === id).text)));
  }
});
