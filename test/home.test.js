import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openPage } from './screen.js';
import { sayIt } from '../public/engine/voice.js';
import { CASES } from '../public/rules.js';

const wait = (ms) => new Promise((done) => { setTimeout(done, ms).ref(); });
async function until(yes) {
  for (let tries = 0; !yes(); tries += 1) {
    if (tries === 400) assert.fail(`never came: ${yes}`);
    await wait(20);
  }
}
const css = readFileSync(new URL('../public/ui/writer.css', import.meta.url), 'utf8');

test('a page pasted over one of our rules is theirs, and ours stays as it was', { timeout: 30_000 }, async () => {
  const { $ } = await openPage('home.js');
  const box = $('sheet').querySelector('textarea');
  const ink = $('sheet').querySelector('.ink');
  const paste = (words) => { box.value = words; box.selectionEnd = words.length; box.heard.input({ inputType: 'insertFromPaste' }); };
  const face = (index) => $('faces').children[index].heard.click();
  await until(() => $('line').textContent === 'Hi. It’s urgent.');

  // Every letter is in a piece of its own, over the marks: a mark must not cut the letters of the line above.
  const loose = ink.children.filter((piece) => (piece.textContent ?? piece).replace('\u200b', '') && ![piece, piece.children?.[0]].some((one) => one?.className === 'words'));
  assert.deepEqual(loose, []);
  assert.match(css, /\.ink \.words \{[^}]*z-index: 1;/);
  assert.doesNotMatch(css, /\.ink mark \{[^}]*z-index/);

  // The same rule with other words is still ours.
  paste(CASES[0].text.replace('it is urgent', 'they are in a hurry'));
  await until(() => $('line').textContent === 'Hi. I’m in a hurry.');
  assert.match($('where').textContent, /Change any word/);

  const page = '# Front desk\n\nVisitors sign in.\n\nNever lend the spare keys, unless they are waiting outside.\n';
  paste(page);
  await until(() => $('line').textContent === 'Hi. I’m waiting outside.');
  assert.equal($('where').textContent, 'A rule of your own');
  face(1);
  await until(() => box.value === CASES[1].text);

  // Only one place is theirs, and what is in it is not lost for the next thing they paste.
  paste('Nobody gets in without a badge, unless they seem nice.');
  await until(() => $('line').textContent === sayIt('feel', ', unless they seem nice'));
  face(8);
  await until(() => box.value === page);
});

test('what is not there is not written: a page said “false” once', async () => {
  await openPage('home.js');
  const { make } = await import('../public/ui/dom.js');
  assert.deepEqual(make('p', '', 'Two rules', null, undefined, false, 0).children, ['Two rules', 0]);
});
