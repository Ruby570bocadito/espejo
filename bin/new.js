// What a change opens: the ways round that a text did not have in another commit. The one who
// changes a file answers for the ones they add, and not for all that were there before.

import { spawnSync } from 'node:child_process';
import { basename, dirname } from 'node:path';
import { BULLET } from '../public/engine/fix.js';
import { proseOf } from '../public/engine/pages.js';

/* ---- the text as it was ---- */

// A list of arguments and no shell: a name is only ever a name. The repository is the one the
// folder is in, and not the one that a hook of git may leave written in these two.
const env = { ...process.env, GIT_DIR: undefined, GIT_WORK_TREE: undefined };
const git = (folder, ...args) => spawnSync('git', args, { cwd: folder, env, maxBuffer: 50_000_000, windowsHide: true });
const lineOf = (bytes) => bytes.toString().trim().split('\n')[0].replace(/^fatal: /, '');
const cannot = (why) => Object.assign(new Error(`Could not compare: ${why}`), { told: true });

// The commit to compare with: where this work left `ref`, so that what others have done there since
// is not taken for its own. On a computer that builds, "main" may only be there as "origin/main".
export function commitAt(ref, folder) {
  if (ref.startsWith('-')) throw cannot(`"${ref}" is not the name of a commit`);
  let tip = null;
  for (const name of [ref, `origin/${ref}`]) {
    const { status, stdout, stderr, error } = git(folder, 'rev-parse', '--verify', '--quiet', `${name}^{commit}`);
    if (error) throw cannot(error.code === 'ENOENT' ? 'git is not installed' : error.message);
    if (status > 1) throw cannot(lineOf(stderr));
    if (status === 0) { tip = lineOf(stdout); break; }
  }
  if (!tip) {
    const shallow = lineOf(git(folder, 'rev-parse', '--is-shallow-repository').stdout) === 'true';
    throw cannot(`git does not know "${ref}" here${shallow ? ', because this copy has only the last commits. In GitHub Actions, give actions/checkout "fetch-depth: 0"' : ''}`);
  }
  const { status, stdout } = git(folder, 'merge-base', tip, 'HEAD');
  return status === 0 ? lineOf(stdout) : tip;
}

// The bytes of a file in that commit, or null if it was not there.
export function fileAt(commit, file) {
  const [folder, name] = [dirname(file), `./${basename(file)}`];
  const { status, stdout, stderr } = git(folder, 'cat-file', 'blob', `${commit}:${name}`);
  if (status === 0) return stdout;
  const there = git(folder, 'ls-tree', commit, '--', name);
  if (there.status !== 0 || there.stdout.length > 0) throw cannot(`git cannot say how ${file} was (${lineOf(stderr)})`);
  return null;
}

/* ---- what is new in it ---- */

const cutter = new Intl.Segmenter('en', { granularity: 'sentence' });
export const plain = (words) => words.trim().replace(/\s+/g, ' ');
const rulesOf = (text) => proseOf(text).split('\n').flatMap((line) => [...cutter.segment(line.replace(BULLET, ''))].map(({ segment }) => plain(segment))).filter(Boolean);
const wordsOf = (rule) => new Set(rule.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
function alike(some, others) {
  const both = [...some].filter((word) => others.has(word)).length;
  return both / (some.size + others.size - both || 1);
}

// Sentences are compared, not the words marked in them: to correct a typo in a rule that was already
// open does not open it, and to add an excuse to it does. `found` and `before` are what is open now
// and what was open in the text as it `was`.
const SAME = 0.5;
export function added(found, was, before) {
  const old = [...new Set(rulesOf(was))].map((rule) => ({ rule, words: wordsOf(rule) }));
  const known = new Set(old.map(({ rule }) => rule));
  const touched = new Map(); // the sentences that are not as they were, and what is open in each
  for (const hole of found) {
    const rule = rulesOf(hole.rule).filter((one) => !known.has(one)).join(' ');
    if (rule) touched.set(rule, [...(touched.get(rule) ?? []), hole]);
  }
  const fresh = new Set();
  for (const [rule, holes] of touched) {
    const words = wordsOf(rule);
    const near = old.map((one) => ({ ...one, share: alike(words, one.words) })).reduce((best, one) => (one.share > best.share ? one : best), { share: 0 });
    const shapes = near.share < SAME ? [] : before.filter((hole) => rulesOf(hole.rule).includes(near.rule)).map(({ shape }) => shape);
    // One for one: first the ways round of the same kind, then the others.
    const others = holes.filter(({ shape }) => {
      const at = shapes.indexOf(shape);
      if (at >= 0) shapes.splice(at, 1);
      return at < 0;
    });
    for (const hole of others.slice(shapes.length)) fresh.add(hole);
  }
  return found.filter((hole) => fresh.has(hole));
}
