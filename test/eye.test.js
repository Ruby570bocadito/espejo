import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createEye, hash, blocksOf } from '../public/engine/eye.js';
import { stopwatch } from './clock.js';

const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
const eye = createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const examples = JSON.parse(readFileSync(new URL('eye.json', import.meta.url), 'utf8'));

test('the browser reads the same as the network that was trained', () => {
  let words = 0;
  let same = 0;
  let furthest = 0;
  for (const { words: tokens, chances } of examples) {
    const mine = eye.chances(tokens.join(' '));
    assert.equal(mine.length, chances.length, tokens.join(' '));
    chances.forEach((theirs, at) => {
      const best = (list) => [...list].indexOf(Math.max(...list));
      words += 1;
      same += best(theirs) === best(mine[at]);
      furthest = Math.max(furthest, ...theirs.map((chance, label) => Math.abs(chance - mine[at][label])));
    });
  }
  assert.ok(words > 300, `${words} words to compare`);
  assert.ok(same / words > 0.99, `${same} of ${words} words read the same`);
  assert.ok(furthest < 0.2, `the furthest answer is ${furthest.toFixed(3)} away`);
});

test('the hash is FNV-1a', () => {
  assert.equal(hash(''), 0x811c9dc5);
  assert.equal(hash('a'), 0xe40c292c);
  assert.equal(hash('foobar'), 0xbf9cf968);
});

test('a long page is read quickly', () => {
  const page = Array.from({ length: 60 }, (_, line) => `Rule ${line}: ring the person back on the number on file before you change anything, and write down who asked.`).join('\n');
  const took = stopwatch();
  eye.read(page);
  assert.ok(took() < 2500, `${took()} ms`);
});

test('marks are places in the text that was given', () => {
  const text = 'Never reset a password over the phone.\nUnless it is urgent.\n\nRing them back on the number on file.';
  for (const mark of [...eye.read(text).holes, ...eye.read(text).sound]) {
    assert.ok(mark.from >= 0 && mark.to <= text.length && mark.from < mark.to);
    assert.ok(!text.slice(mark.from, mark.to).includes('\n'), 'a mark never crosses a line');
  }
});

test('a check never starts in the middle of a number', () => {
  const checks = (text) => eye.read(text).sound.map(({ from, to }) => text.slice(from, to));
  assert.deepEqual(checks('Two people approve every payment above €10,000 in the payment system.'), ['€10,000 in the payment system']);
});

test('an empty box has nothing to say', () => {
  assert.deepEqual(eye.read(''), { holes: [], sound: [], open: null });
  assert.deepEqual(eye.read('\n \n'), { holes: [], sound: [], open: null });
});

test('“verify who it is” is a way round only while nothing says how', () => {
  const vague = 'Verify the identity of the caller, then reset the password.';
  assert.deepEqual(eye.read(vague).holes.map(({ shape }) => shape), ['feel']);
  assert.deepEqual(eye.read(`${vague} Ring them back on the number in the staff directory.`).holes, []);
  assert.deepEqual(eye.read(`${vague}\n\nHow: they come to the desk with their photo ID.`).holes, []);
  // Something said much further on, about something else, does not count.
  assert.equal(eye.read(`${vague}\n${'We open at nine. '.repeat(80)}\nRing them back on the number in the staff directory.`).holes.length, 1);
});

test('a list is read with the line that introduces it, and everything else line by line', () => {
  const parts = (text) => blocksOf(text).map(({ from, to }) => text.slice(from, to));
  assert.deepEqual(parts('One rule.\nAnother rule.\n'), ['One rule.', 'Another rule.']);
  assert.deepEqual(parts('Tell the agent:\n\n  Full name\n  Date of birth\n\nThen wait.'), ['Tell the agent:\n\n  Full name\n  Date of birth', 'Then wait.']);
  assert.deepEqual(parts('Give us these details.\nFull name:\nUsername:\nThat is all we need.'), ['Give us these details.\nFull name:\nUsername:', 'That is all we need.']);
  assert.deepEqual(parts('# Title\n\nA rule.'), ['# Title', 'A rule.'], 'a title is not a list');
  const open = 'To prove who you are, tell the agent:\n\n  Full name\n  Student number\n  Date of birth';
  const { holes } = eye.read(open);
  assert.deepEqual(holes.map(({ shape }) => shape), ['known']);
  assert.equal(open.slice(holes[0].from, holes[0].to).replace(/\s+/g, ' '), 'Full name Student number Date of birth');
  assert.deepEqual(eye.read('We will never ask you for:\n\n  Your password\n  The code on your phone').holes, []);
  assert.equal(eye.read(`${'We open at nine and close at five every day of the week. '.repeat(9)}\n${open}`).holes.length, 1);
});
