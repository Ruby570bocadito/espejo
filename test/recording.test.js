import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { moveById, waysIn } from '../public/engine/graph.js';
import { checkClues, checkPlan } from '../public/engine/referee.js';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8');
const dani = JSON.parse(read('public/scenarios/dani.json'));
const recording = JSON.parse(read('public/recordings/dani.json'));
const clues = recording.clues.map((clue) => clue.type);
const habitsOf = (key) => key.split('>').filter(Boolean);
const endings = () => Object.keys(recording.nodes).filter((key) => habitsOf(key).length === dani.budget || recording.nodes[key].ways === 0);

test('the recording belongs to this post, and its clues are in it', () => {
  assert.equal(recording.post, dani.post);
  assert.equal(checkClues(dani, dani.post, recording.clues).dropped.length, 0);
  assert.equal(clues.length, 3);
});

test('every recorded plan still passes the referee', () => {
  for (const [key, node] of Object.entries(recording.nodes)) {
    const state = { post: dani.post, clues, habits: habitsOf(key) };
    assert.deepEqual(checkPlan(dani, state, node).errors, [], key || '(start)');
    assert.equal(node.ways, waysIn(dani, state).length, key || '(start)');
  }
});

test('every answer a player can give leads to a recorded position', () => {
  const walk = (key) => {
    const node = recording.nodes[key];
    assert.ok(node, `missing: ${key}`);
    const habits = habitsOf(key);
    if (habits.length === dani.budget || node.stuck) return;
    const answers = new Set(node.steps.map((step) => moveById(dani, step.move).habit).filter(Boolean));
    assert.ok(answers.size >= 2, `only one answer at ${key || '(start)'}`);
    for (const habit of answers) walk([...habits, habit].join('>'));
  };
  walk('');
});

test('it can be won and it can be lost', () => {
  const won = endings().filter((key) => recording.nodes[key].ways === 0).length;
  assert.ok(won >= 3 && won < endings().length, `${won} of ${endings().length}`);
});

test('the page carries no inline code or styles, so the strict policy can stay', () => {
  const page = read('public/dani.html');
  assert.doesNotMatch(page, /<script(?![^>]*\bsrc=)[^>]*>|<style|\sstyle=|\son[a-z]+=/i);
  const policy = JSON.parse(read('vercel.json')).headers[0].headers.find(({ key }) => key === 'Content-Security-Policy').value;
  assert.doesNotMatch(policy, /unsafe|\*|data:/);
});

test('the post on the page is the post in the scenario', () => {
  assert.ok(read('public/dani.html').includes(`<p id="post">${dani.post}</p>`));
});

test('no key is written anywhere in the project', () => {
  const files = readdirSync(at('.'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(js|json|html|css|md|example)$/.test(entry.name) && !/node_modules|\.git[\\/]/.test(entry.parentPath));
  for (const file of files) {
    const text = readFileSync(`${file.parentPath}/${file.name}`, 'utf8');
    assert.doesNotMatch(text, /_API_KEY[ \t]*[=:][ \t]*['"]?[A-Za-z0-9_-]{16,}|Bearer [A-Za-z0-9_-]{16,}|\b(oc_)?sk[-_][A-Za-z0-9_-]{16,}/, file.name);
  }
});
