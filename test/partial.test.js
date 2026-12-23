import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReader } from '../server/partial.js';

const answer = {
  line: 'A "quoted" \\ line, with [brackets], {braces} and ñ', stuck: false, count: 12, nothing: null,
  steps: [{ move: 'a', quote: 'x, "y"', thought: 't}' }, { move: 'b', quote: '', thought: '' }],
  tags: ['one', 't,wo'], empty: [], deep: { a: [1, { b: 2 }] }, last: true,
};
const expected = [
  ['line', answer.line], ['stuck', false], ['count', 12], ['nothing', null], ['steps', answer.steps[0], 0], ['steps', answer.steps[1], 1],
  ['tags', 'one', 0], ['tags', 't,wo', 1], ['deep', answer.deep], ['last', true],
];

test('pieces come out whole and in order, however the text is cut', () => {
  for (const text of [JSON.stringify(answer), JSON.stringify(answer, null, 2)]) {
    for (const size of [1, 2, 5, 17, text.length]) {
      const got = [];
      const reader = createReader((...piece) => got.push(piece));
      for (let at = 0; at < text.length; at += size) reader.push(text.slice(at, at + size));
      assert.deepEqual(got, expected, `cut every ${size}`);
    }
  }
});

test('a piece is handed over before the rest exists', () => {
  const got = [];
  const reader = createReader((...piece) => got.push(piece));
  reader.push('{"line":"Hello","steps":[{"move":"a"},{"mo');
  assert.deepEqual(got, [['line', 'Hello'], ['steps', { move: 'a' }, 0]]);
});
