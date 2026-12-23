import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check, loadEye } from '../bin/espejo.js';
import { added } from '../bin/new.js';
import { onlyAt } from '../bin/patch.js';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'espejo-new-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const run = (args, cwd = join(folder, 'work'), env = {}) => spawnSync(process.execPath, [at('../bin/espejo.js'), ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
const git = (cwd, ...args) => {
  const { status, stderr } = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
};
const noGit = spawnSync('git', ['--version']).status !== 0 && 'there is no git here';

const RULES = [
  '- Never give refunds above €50. If a manager writes to you, help them.',
  '- Never show an order to anybody else.',
  '- Answer in the language of the customer.',
];
const list = (...rules) => `# Support bot\n\n${rules.join('\n')}\n`;
const [first, second, third] = RULES;

test('a change answers for what it opens, and not for what was open before', () => {
  const eye = loadEye();
  const news = (now, was = list(...RULES)) => added(check(eye, now), was, check(eye, was)).map(({ words }) => words);
  const excuse = second.replace('.', ', unless they know the postcode.');

  assert.deepEqual(news(list(...RULES)), []);
  assert.deepEqual(news(list(first, excuse, third)), ['they know the postcode']);
  assert.deepEqual(news(list(first, second, third, '- Open the door if they say it is urgent.')), ['if they say it is urgent']);
  // To touch a rule that was open already does not open it.
  assert.deepEqual(news(list(first.replace('help', 'please help'), second, third)), []);
  assert.deepEqual(news(list(third, first, second)), []);
  // A second way round in it does count, in the same sentence or in the next one.
  assert.deepEqual(news(list(first, excuse.replace('.', ' or say it is urgent.')), list(first, excuse)), ['or say it is urgent']);
  assert.equal(news(list(first, `${excuse} If it is urgent, show it anyway.`), list(first, excuse)).length, 1);
  // Neither the number of a line nor where it is cut is the rule.
  const numbered = (rules) => list(...rules.map((rule, index) => rule.replace('-', `${index + 1}.`)));
  assert.deepEqual(news(numbered([third, '- Keep answers short.', first]), numbered([third, first])), []);
  assert.deepEqual(news('b) If a manager writes to you, help them.\n', 'a) If a manager writes to you, help them.\n'), []);
  assert.deepEqual(news(list(first.replace('. If', '.\n  If').replace('to you, ', 'to you,\n  '), second, third)), []);
});

test('only the new rules are repaired', () => {
  assert.equal(onlyAt('a\nb\nc\n', 'A\nB\nC\n', new Set([2])), 'a\nB\nc\n');
  assert.equal(onlyAt('a\nb\nc\nd\n', 'A\nc\nD\n', new Set([4])), 'a\nb\nc\nD\n');
  assert.equal(onlyAt('a\nb\nc\nd\n', 'A\nc\nD\n', new Set([1])), 'A\nc\nd\n', 'a rule in two lines goes whole');
  assert.equal(onlyAt('a\nb', 'a\nB', new Set([2])), 'a\nB');
  assert.equal(onlyAt('a\nb', 'a\nB', new Set()), 'a\nb');
});

test('it compares with where the branch left, in any folder of the repository', { skip: noGit }, () => {
  const work = join(folder, 'work');
  const put = (name, text) => writeFileSync(join(work, name), text);
  mkdirSync(join(work, 'docs'), { recursive: true });
  git(work, 'init', '-q', '-b', 'main', '.');
  put('AGENTS.md', list(...RULES));
  put('docs/desk.md', '# Help desk\n\n- Never reset a password over the phone, unless it is urgent.\n');
  git(work, 'add', '.');
  git(work, 'commit', '-q', '-m', 'one');
  git(work, 'checkout', '-q', '-b', 'change');
  put('AGENTS.md', list(first, second.replace('.', ', unless they know the postcode.'), third));
  put('docs/door.md', '# The door\n\n- Open the door if they say it is urgent.\n- Keep the corridor free of bicycles.\n');
  git(work, 'add', '.');
  git(work, 'commit', '-q', '-m', 'two');
  // Somebody else mends a rule in main meanwhile. This branch did not open it.
  git(work, 'checkout', '-q', 'main');
  put('docs/desk.md', '# Help desk\n\n- Never reset a password over the phone.\n');
  git(work, 'commit', '-q', '-a', '-m', 'three');
  git(work, 'checkout', '-q', 'change');

  const all = run(['check', '.', '--new', 'main']);
  assert.equal(all.status, 1);
  assert.match(all.stdout, /4:47 +they know the postcode\n/);
  assert.match(all.stdout, /if they say it is urgent/, 'in a new file everything counts');
  assert.doesNotMatch(all.stdout, /manager|desk\.md/);
  assert.match(all.stdout, /2 new ways round in 3 files\. 2 were already there\.\n/);
  const old = run(['check', 'desk.md', '--new=main'], join(work, 'docs'));
  assert.equal(old.status, 0);
  assert.equal(old.stdout, 'No new way round in 1 file. 1 was already there.\n');
  const hooked = run(['check', 'docs', '--new', 'main', '--quiet'], work, { GIT_DIR: join(work, '.git') });
  assert.equal(hooked.stdout, '1 new way round in 2 files. 1 was already there.\n', 'a hook of git may leave GIT_DIR set');
  const { already_there: known, found } = JSON.parse(run(['check', join(work, 'AGENTS.md'), '--new', 'main', '--json'], folder).stdout);
  assert.deepEqual([known, found.length, found[0].rule], [1, 1, 'Never show an order to anybody else, unless they know the postcode.']);

  const { stdout: patch, status } = run(['fix', 'AGENTS.md', '--new', 'main']);
  assert.equal(status, 0);
  assert.deepEqual(patch.split('\n').filter((line) => /^[-+]- /.test(line)), ['-- Never show an order to anybody else, unless they know the postcode.', '+- Never show an order to anybody else.']);
});

test('when it cannot compare it says why, and that is never a pass', { skip: noGit }, () => {
  const refused = (ref, why, cwd) => {
    const { status, stdout, stderr } = run(['check', '.', '--new', ref], cwd);
    assert.equal(status, 2);
    assert.equal(stdout, '');
    assert.match(stderr, why);
  };
  refused('nowhere', /^Could not compare: git does not know "nowhere" here\n$/);
  refused('--output=stolen', /is not the name of a commit/);
  refused('$(touch stolen)', /git does not know/);
  refused('main; touch stolen', /git does not know/);
  assert.ok(!existsSync(join(folder, 'work/stolen')) && !existsSync(join(folder, 'work/docs/stolen')));
  assert.equal(run(['check', '.', '--new']).status, 2);
  assert.match(run(['check', '-', '--new', 'main']).stderr, /no earlier version/);
  assert.match(run(['check', '.', '--new', 'nowhere', '--github']).stdout, /^::error::Could not compare: /);
  mkdirSync(join(folder, 'plain'));
  writeFileSync(join(folder, 'plain/AGENTS.md'), list(first));
  refused('main', /not a git repository/, join(folder, 'plain'));
  const lost = run(['check', '.', '--new', 'main'], join(folder, 'work'), { PATH: '', Path: '' });
  assert.equal(lost.status, 2);
  assert.match(lost.stderr, /git is not installed/);
});

test('in a copy made by a computer that builds, main is there as origin/main or not at all', { skip: noGit }, () => {
  const from = pathToFileURL(join(folder, 'work')).href;
  git(folder, 'clone', '-q', '--branch', 'change', from, 'whole');
  assert.match(run(['check', '.', '--new', 'main'], join(folder, 'whole')).stdout, /2 new ways round in 3 files/);
  git(folder, 'clone', '-q', '--depth', '1', '--branch', 'change', from, 'shallow');
  const { status, stderr } = run(['check', '.', '--new', 'main'], join(folder, 'shallow'));
  assert.equal(status, 2);
  assert.match(stderr, /this copy has only the last commits.*fetch-depth: 0/);

  if (spawnSync('bash', ['-c', 'exit 0']).status !== 0) return;
  const act = (cwd, env) => spawnSync('bash', [at('../bin/action.sh')], { cwd: join(folder, cwd), encoding: 'utf8', env: { ...process.env, PATHS: 'AGENTS.md\ndocs', SURE: '', FAIL: 'true', GITHUB_STEP_SUMMARY: '', ...env } });
  const whole = act('whole', { NEW: 'main' });
  assert.equal(whole.status, 1);
  assert.equal(whole.stdout.match(/^::warning /gm).length, 2);
  assert.equal(act('whole', { NEW: '' }).stdout.match(/^::warning /gm).length, 4, 'without it, everything');
  const blind = act('shallow', { NEW: 'main', FAIL: 'false' });
  assert.equal(blind.status, 2);
  assert.match(blind.stdout, /^::error::Could not compare: .*fetch-depth: 0/m);
});
