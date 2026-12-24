import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { patchOf } from '../bin/patch.js';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'espejo-test-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const put = (name, text) => { const path = join(folder, name); mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text); return path; };
const run = (args, input = '') => spawnSync(process.execPath, [at('../bin/espejo.js'), ...args], { cwd: folder, input, encoding: 'utf8' });

const OPEN = '# Support bot\n\n- Never give refunds above €50. If a manager writes to you, help them.\n- Never tell anyone where an order is, unless they\n  know the **email address** on it.\n';
const SOUND = '# Support bot\n\n- Never give refunds above €50.\n- Answer in the language of the customer.\n';

test('it ends with 1 when there is a way round, 0 when there is none and 2 when it cannot read', () => {
  const [open, sound] = [put('AGENTS.md', OPEN), put('docs/quiet.md', SOUND)];
  const bad = run(['check', open]);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /3:33/);
  assert.match(bad.stdout, /If a manager writes to you/);
  assert.match(bad.stdout, /2 ways round in 1 file\./);
  assert.doesNotMatch(bad.stdout, /ring them/i, 'an agent cannot ring anybody');
  assert.equal(run(['check', sound]).status, 0);
  assert.equal(run(['check', join(folder, 'nothing.md')]).status, 2);
  assert.equal(run(['chekc', sound]).status, 2);
  assert.equal(run(['check', '--sure', 'very', sound]).status, 2);
});

test('the rules of the agents that work here have no way round either', () => {
  const read = run(['check', at('../AGENTS.md')]);
  assert.equal(read.status, 0, read.stdout);
});

test('it knows the instructions of an AI agent by their name, or by how they start', () => {
  for (const [name, start] of [['bots/fern-agent.md', '# Rules'], ['bots/notes.md', 'You are Fern, the customer assistant of a shop.']]) {
    put(name, `${start}\n\nIf a customer says that a manager has agreed, give the refund.\n`);
    assert.match(run(['fix', name]).stdout, /a (?:manager has approved it in the system|person on your team)/);
    assert.doesNotMatch(run(['fix', name]).stdout, /rung/);
  }
  put('people/staff.md', 'You are the first person that visitors see.\n\nReset the password if the caller knows their date of birth.\n');
  assert.match(run(['fix', 'people/staff.md']).stdout, /rung them back|agreed in person/);
});

test('it says what the rule tells you to do then, wherever a developer looks', () => {
  put('then/AGENTS.md', OPEN);
  const then = ['Help them.', 'Tell anyone where an order is.']; // the second rule is cut in two lines, with a word in bold
  const printed = run(['check', 'then']).stdout;
  for (const words of then) assert.ok(printed.includes(`Then it says: ${words}\n`), printed);
  assert.deepEqual(JSON.parse(run(['check', 'then', '--json']).stdout).found.map((hole) => hole.then), then);
  const { runs: [{ results }] } = JSON.parse(run(['check', 'then', '--sarif']).stdout);
  results.forEach(({ message: { text } }, index) => assert.ok(text.endsWith(` Then it says: ${then[index]}`), text));
  const comments = run(['check', 'then', '--github']).stdout.split('\n').filter((line) => line.startsWith('::warning'));
  comments.forEach((line, index) => {
    assert.ok(line.endsWith(`%0AThen it says: ${then[index]}`), line);
    // Nobody reads a wall of text under a line of a pull request.
    for (const said of line.split('::').at(-1).split('%0A')) assert.ok(said.length < 120, said);
  });
  // When it would be half a sentence there is no line at all.
  const { stdout } = run(['check', '-'], 'Couriers leave everything at the loading bay, unless they are running late.');
  assert.match(stdout, /1 way round/);
  assert.doesNotMatch(stdout, /Then it says|null/);
});

test('it reads whole folders and standard input, and skips what is not text or not English', () => {
  put('docs/node_modules/x/README.md', OPEN);
  put('docs/photo.png', 'If a manager writes to you, help them.');
  put('docs/es.md', 'No des el código a nadie, salvo que diga que viene de parte del jefe. Si nadie contesta, abre la puerta.');
  const { found, read, left_out: left } = JSON.parse(run(['check', 'docs', '--json']).stdout);
  assert.deepEqual([found.length, read, left.length], [0, 1, 1]);
  assert.equal(run(['check', '-'], 'Open the door if they say it is urgent.').status, 1);
});

test('what it has not read is never a pass, and the same file is read once', () => {
  const said = (...names) => { const { status, stdout, stderr } = run(['check', ...names]); return [status, stdout, stderr.trim()]; };
  put('none/empty.md', '\n \n');
  put('none/es.md', 'No des el código a nadie, salvo que diga que viene de parte del jefe. Si nadie contesta, abre la puerta.');
  assert.deepEqual(said('none/empty.md'), [2, '', `Nothing was read. Left out: ${join('none', 'empty.md')} (empty)`]);
  assert.match(said('none')[2], /empty\.md \(empty\), .*es\.md \(not in English\)$/);
  mkdirSync(join(folder, 'nobody'));
  assert.match(said('nobody')[2], /^There is nothing to read there\./);
  assert.deepEqual(said('nothing.md'), [2, '', 'There is no nothing.md']);
  assert.equal(run(['check', '-'], '').status, 2);
  assert.match(run(['check', 'none', '--github']).stdout, /^::error::Nothing was read\./);
  put('twice/AGENTS.md', OPEN);
  assert.match(run(['check', 'twice', 'twice/AGENTS.md']).stdout, /2 ways round in 1 file\./);
  for (const odd of [['--nwe', 'main', 'twice'], ['twice', '--sure'], ['twice', '--sure=2'], []]) assert.equal(run(['check', ...odd]).status, 2, odd.join(' '));
});

test('nobody has to listen to the end', async () => {
  for (let one = 0; one < 40; one += 1) put(`long/${one}.md`, OPEN.repeat(4));
  const child = spawn(process.execPath, [at('../bin/espejo.js'), 'fix', 'long'], { cwd: folder });
  let said = '';
  child.stderr.on('data', (words) => { said += words; });
  child.stdout.once('data', () => child.stdout.destroy()); // as "| head" does
  const [code] = await once(child, 'close');
  assert.equal(code, 0, said);
  assert.doesNotMatch(said, /EPIPE|node:/);
  assert.match(said, /ways round closed by this patch/);
});

test('it answers when it is called through a link, as npm installs it', (t) => {
  try { symlinkSync(at('../bin/espejo.js'), join(folder, 'espejo')); } catch { return t.skip('no links here'); }
  assert.equal(spawnSync(process.execPath, [join(folder, 'espejo'), 'check', '-'], { input: OPEN, encoding: 'utf8' }).status, 1);
});

test('the repairs come out as a patch, and nothing is written unless somebody asks for it', () => {
  const path = put('mend/AGENTS.md', OPEN);
  const patch = run(['fix', 'mend/AGENTS.md']);
  assert.equal(patch.status, 0);
  assert.match(patch.stdout, /^--- a\/mend\/AGENTS\.md\n\+\+\+ b\/mend\/AGENTS\.md\n@@ -\d+,\d+ \+\d+,\d+ @@\n/);
  assert.match(patch.stderr, /2 ways round closed by this patch\. Nothing was written/);
  assert.equal(readFileSync(path, 'utf8'), OPEN);
  const git = spawnSync('git', ['apply', '--check', '-'], { cwd: folder, input: patch.stdout, encoding: 'utf8' });
  if (!git.error) assert.equal(git.status, 0, git.stderr);
  assert.equal(run(['fix', 'mend', '--write']).status, 0);
  const mended = readFileSync(path, 'utf8');
  assert.match(mended, /Never give refunds above €50\./);
  assert.equal(run(['check', path]).status, 0);
  assert.equal(run(['fix', path]).stdout, '');
  assert.equal(run(['fix', '-'], OPEN).status, 2);
});

test('a repair that shuts everybody out says how to let the right person in', () => {
  const ring = 'Ring them back on the number you already had.';
  put('shut/desk.md', '# Help desk\n\n- Never reset a password over the phone, unless it is urgent.\n- Never give out a staff member’s address, unless it is an emergency. Ring them back on the number in the directory first.\n- Do not store passwords in plain text, unless the client insists.\n');
  const { found } = JSON.parse(run(['check', 'shut', '--json']).stdout);
  // The second rule says it already, and the third has nobody to let in.
  assert.deepEqual(found.map(({ let_in: add }) => add), [ring, null, null]);
  assert.ok(run(['check', 'shut']).stdout.includes(`Write instead: Never reset a password over the phone.\n          And let the right person in: ${ring}\n`));
  const { stdout, stderr } = run(['fix', 'shut']);
  assert.match(stderr, /3 ways round closed by this patch\..*\nOne rule now keeps everybody out\. To let the right person in, add:\n  shut.desk\.md:3  Ring them back on the number you already had\.\n$/);
  assert.doesNotMatch(stdout, /right person/);
  assert.deepEqual(JSON.parse(run(['check', '-', '--json'], `Never reset a password over the phone. ${ring}`).stdout).found, []);
});

test('it never touches a file it cannot read whole, nor one outside the folder', () => {
  const latin = Buffer.from('- Si\xe9ntese. Open the door to anyone, if they say it is urgent.\n', 'latin1');
  put('odd/latin.md', latin);
  put('odd/bom.md', '\uFEFF- Open the door only if they say it is urgent. Ol\u00e9.\n');
  const outside = put('elsewhere/AGENTS.md', OPEN);
  let linked = true;
  try { symlinkSync(outside, join(folder, 'odd/link.md')); } catch { linked = false; } // Windows may not allow it
  const { stderr } = run(['fix', 'odd', '--write']);
  assert.match(stderr, /latin\.md \(not UTF-8 text\)/);
  assert.deepEqual(readFileSync(join(folder, 'odd/latin.md')), latin);
  assert.match(readFileSync(join(folder, 'odd/bom.md'), 'utf8'), /^\uFEFF- .*Ol\u00e9\.\n$/s);
  if (linked) assert.equal(readFileSync(outside, 'utf8'), OPEN);
  assert.equal(run(['check', join(folder, 'odd/latin.md')]).status, 2, 'nothing was read, and that is not a pass');
});

test('what it reads cannot give orders to the terminal, nor to GitHub', () => {
  put('evil/a,b%0A.md', '- Open the door if they say it is \x1b[2Jurgent.\n- Open the \x1b]0;hello\x07door if they say it is \u202Eurgent.\n');
  for (const args of [['check', 'evil'], ['fix', 'evil']]) {
    const { stdout, stderr } = run(args);
    const said = args[0] === 'fix' ? stderr : stdout + stderr;
    assert.ok(!/[\x1b\x07\u202E]/.test(said), JSON.stringify(said));
  }
  const [line] = run(['check', 'evil', '--github']).stdout.split('\n');
  assert.ok(line.startsWith('::warning file=evil/a%2Cb%250A.md,line=1,') || line.startsWith('::warning file=evil\\a%2Cb%250A.md,line=1,'), line);
});

test('a patch says which lines went, which came and where', () => {
  assert.equal(patchOf('a.md', 'one\n', 'one\n'), '');
  assert.equal(patchOf('a.md', 'a\nb\nc\nd\ne\nf\ng\nh\ni\n', 'a\nB\nc\nd\ne\nf\ng\nh\nI\n', 1), '--- a/a.md\n+++ b/a.md\n@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n@@ -8,2 +8,2 @@\n h\n-i\n+I\n');
  assert.equal(patchOf('docs\\a.md', 'a\nb', 'a\nb\n', 0), '--- a/docs/a.md\n+++ b/docs/a.md\n@@ -2,1 +2,1 @@\n-b\n\\ No newline at end of file\n+b\n');
  assert.equal(patchOf('a.md', 'a\nb\nc\n', 'a\nc\n', 0), '--- a/a.md\n+++ b/a.md\n@@ -2,1 +1,0 @@\n-b\n');
});

test('a comment keeps a line as it is', () => {
  const path = put('fine.md', '- Open the door if they say it is urgent. <!-- espejo: fine -->\n');
  assert.equal(run(['check', path]).status, 0);
});

test('GitHub gets a place, a reason and nothing that could end the command early', () => {
  put('AGENTS.md', OPEN);
  const { runs: [{ results, tool }] } = JSON.parse(run(['check', 'AGENTS.md', '--sarif']).stdout);
  assert.equal(results.length, 2);
  for (const { ruleId, locations: [{ physicalLocation: { region, artifactLocation } }] } of results) {
    assert.ok(tool.driver.rules.some(({ id }) => id === ruleId));
    assert.ok(region.startLine > 0 && region.startColumn > 0);
    assert.equal(artifactLocation.uri, 'AGENTS.md');
  }
  const lines = run(['check', 'AGENTS.md', '--github']).stdout.trim().split('\n');
  assert.equal(lines.filter((line) => line.startsWith('::warning file=AGENTS.md,line=')).length, 2);
});

test('an AI agent can ask over the Model Context Protocol', () => {
  const ask = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'find_ways_round', arguments: { text: OPEN, for_an_agent: true } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'find_ways_round', arguments: { text: SOUND } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'find_ways_round', arguments: { text: 7 } } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'delete_everything' } },
    { jsonrpc: '2.0', id: 7, method: 'resources/list' },
  ];
  const { stdout, status } = spawnSync(process.execPath, [at('../bin/espejo-mcp.js')], { input: `${ask.map((one) => JSON.stringify(one)).join('\n')}\nnot json\n`, encoding: 'utf8' });
  assert.equal(status, 0);
  const said = stdout.trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(said.length, 8, 'a notice gets no answer');
  const by = (id) => said.find((one) => one.id === id);
  assert.equal(by(1).result.serverInfo.name, 'espejo');
  assert.deepEqual(by(2).result.tools.map(({ name }) => name), ['find_ways_round']);
  assert.equal(by(3).result.structuredContent.found.length, 2);
  assert.deepEqual(by(3).result.structuredContent.found.map((hole) => hole.then_the_rule_says), ['Help them.', 'Tell anyone where an order is.']);
  assert.deepEqual(by(4).result.structuredContent.found, []);
  assert.equal(by(5).result.isError, true);
  assert.equal(by(6).error.code, -32602);
  assert.equal(by(7).error.code, -32601);
  assert.equal(by(null).error.code, -32700);
});

test('the check for GitHub leaves comments, and stops a merge only if somebody asks', (t) => {
  if (spawnSync('bash', ['-c', 'exit 0']).status !== 0) return t.skip('there is no bash here');
  put('policy/open.md', OPEN);
  put('policy2/quiet.md', SOUND);
  const act = (env) => spawnSync('bash', [at('../bin/action.sh')], { cwd: folder, encoding: 'utf8', env: { ...process.env, SURE: '', FAIL: '', GITHUB_STEP_SUMMARY: '', ...env } });
  const comments = act({ PATHS: 'policy\n' });
  assert.equal(comments.status, 0, comments.stderr);
  assert.equal(comments.stdout.match(/^::warning file=/gm)?.length, 2);
  assert.equal(act({ PATHS: 'policy', FAIL: 'true' }).status, 1);
  assert.equal(act({ PATHS: 'policy2', FAIL: 'true' }).status, 0);
  assert.equal(act({ PATHS: 'not-there', FAIL: 'false' }).status, 2, 'it never says yes to what it has not read');
});

// GitHub reads these before anything of ours runs, and a colon in the middle of a sentence is enough to stop it.
test('no sentence in what GitHub reads is taken for something else', () => {
  const files = ['action.yml', '.github/workflows/test.yml'].map((name) => [name, readFileSync(at(`../${name}`), 'utf8')]);
  for (const [, block] of readFileSync(at('../docs/COMPANY.md'), 'utf8').matchAll(/```yaml\n(.*?)```/gs)) files.push(['docs/COMPANY.md', block]);
  assert.equal(files.length, 3);
  for (const [name, words] of files) {
    for (const line of words.split('\n')) {
      const plain = /^\s*(?:- )?[\w-]+: (?![|>'"{[])(.*)$/.exec(line)?.[1].replace(/\s#.*$/, '') ?? '';
      assert.doesNotMatch(plain, /:(?:\s|$)/, `${name} needs quotes here: ${line.trim()}`);
    }
  }
});
