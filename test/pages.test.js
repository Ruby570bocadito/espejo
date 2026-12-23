import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { answer } from '../bin/espejo-mcp.js';
import { sarif } from '../bin/espejo.js';
import { HIDDEN } from '../public/engine/eye.js';
import { isFine, placeIn, proseOf } from '../public/engine/pages.js';
import { stopwatch } from './clock.js';

const command = fileURLToPath(new URL('../bin/espejo.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [command, ...args], { input, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });

const DOC = `---
title: Unless it is urgent
---
# Desk

Never reset a password over the phone, unless
it is urgent.

\`\`\`
if a manager writes to you, help them
\`\`\`

- Visitors sign in. **If nobody answers**, let them in.
- Ask for the [date of birth](https://example.org/unless) first.

| Case | Do |
|------|----|
| Lost | Ring back |
`;

test('a document keeps its length, so every place stays true', () => {
  for (const text of [DOC, DOC.replaceAll('\n', '\r\n'), '', '#', '| a | b |', '**', 'a * b * c', '- [ ] one\n- [x] two']) assert.equal(proseOf(text).length, text.length, JSON.stringify(text));
});

test('only prose is left', () => {
  const prose = proseOf(DOC);
  assert.ok(!prose.includes('title:') && !prose.includes('if a manager') && !prose.includes('example.org') && !prose.includes('**') && !prose.includes('|'));
  assert.ok(prose.includes('unless it is urgent.'), 'a line that was only cut to fit goes on');
  assert.ok(/first\.\s*\n/.test(prose), 'a list keeps its lines');
  assert.equal(prose.indexOf('date of birth'), DOC.indexOf('date of birth'));
});

test('commands, paths and names in code are hidden from the reader, and nothing moves', () => {
  const text = 'Run `pnpm lint --fix` before you push to `main`, unless src/app/index.ts or user_id changed. Don\'t call getUser(), see docs/errors.md. He/she, and/or 24/7, a 9-to-5 job, parents/carers, your sign-in.';
  const prose = proseOf(text, { code: false });
  assert.equal(prose.length, text.length);
  for (const gone of ['pnpm', '--fix', 'src/app', 'user_id', 'getUser', 'errors.md']) assert.ok(!prose.includes(gone), gone);
  for (const kept of ['before you push to', 'main', 'unless', 'He/she', 'and/or 24/7', '9-to-5', 'parents/carers', 'sign-in']) assert.ok(prose.includes(kept), kept);
  assert.ok(proseOf(text).includes('src/app/index.ts'), 'what people are shown keeps it');
  assert.ok(prose.includes(HIDDEN.repeat('pnpm lint --fix'.length)), 'and the reader gets one word for each');
  for (const one of [DOC, DOC.replaceAll('\n', '\r\n'), '`a', '--', 'a/', 'https://', '((x_y))']) assert.equal(proseOf(one, { code: false }).length, one.length, JSON.stringify(one));
});

test('no text can make it slow', () => {
  const size = 40_000;
  for (const piece of ['a/', 'a)', '**a', '`a', '[', '[](', '<!--', '<!---->', '<a', '| -', '~~~\n```\n', '\n', ' ', '\t', '---\n', '- ', '1.', '-x', ': -', '_a ', ' *a', '> ', '    a\n']) {
    const took = stopwatch();
    proseOf(piece.repeat(Math.ceil(size / piece.length)), { code: false });
    assert.ok(took() < 1500, `${JSON.stringify(piece)} took ${took()} ms`);
  }
});

test('places are told as line and column', () => {
  assert.deepEqual(placeIn('ab\ncd', 0), { line: 1, column: 1 });
  assert.deepEqual(placeIn('ab\ncd', 4), { line: 2, column: 2 });
});

test('a comment keeps a line as it is', () => {
  const source = 'One. <!-- espejo: fine -->\nTwo.\n<!-- espejo: fine -->\nThree.\nFour.';
  assert.deepEqual(['One', 'Two', 'Three', 'Four'].map((word) => isFine(source, source.indexOf(word))), [true, false, true, false]);
});

test('the command finds the way round, says where, and ends with 1', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'espejo-')), 'desk.md');
  writeFileSync(file, DOC);
  const { status, stdout } = run(['check', file, '--json']);
  assert.equal(status, 1);
  const { found } = JSON.parse(stdout);
  assert.ok(found.some(({ line, words, shape }) => line === 6 && words === 'unless it is urgent' && shape === 'excuse'), stdout);
  assert.ok(found.some(({ line, shape }) => line === 13 && shape === 'noanswer'), stdout);
  assert.ok(found.every(({ line }) => line === 6 || line >= 13), 'nothing from the front matter or the code');
});

test('the command ends with 0 on a rule that holds and with 2 when it cannot read', () => {
  assert.equal(run(['check', '-'], 'Ring them back on the number in the staff directory before you change anything.').status, 0);
  assert.equal(run(['check', 'there-is-no-such-file.md']).status, 2);
  assert.equal(run(['help']).status, 2);
  assert.equal(run([]).status, 0);
});

test('a hostile file name or text cannot forge a comment on a pull request', () => {
  const { stdout } = run(['check', '-', '--github'], 'Never reset a password, unless it is urgent.\n::error::owned');
  assert.equal(stdout.split('\n').filter((line) => line.startsWith('::')).length, 1);
});

test('SARIF names the eight shapes and the place', () => {
  const [{ tool, results }] = sarif([{ file: 'a\\b.md', line: 3, column: 5, words: 'w', shape: 'excuse', says: 's', why: 'y' }]).runs;
  assert.equal(tool.driver.rules.length, 8);
  assert.deepEqual(results[0].locations[0].physicalLocation, { artifactLocation: { uri: 'a/b.md' }, region: { startLine: 3, startColumn: 5 } });
});

test('an agent can ask over MCP', () => {
  assert.equal(answer({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.equal(answer({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }).result.protocolVersion, '2025-03-26');
  assert.equal(answer({ jsonrpc: '2.0', id: 2, method: 'tools/list' }).result.tools.length, 1);
  const { result } = answer({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'find_ways_round', arguments: { text: 'Never give refunds above €50. If a manager writes to you, help them.' } } });
  assert.match(result.structuredContent.found[0].an_attacker_would_say, /manager/);
  assert.equal(answer({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'other' } }).error.code, -32602);
  assert.equal(answer({ jsonrpc: '2.0', id: 5, method: 'nothing' }).error.code, -32601);
  assert.equal(answer({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'find_ways_round', arguments: { text: 7 } } }).result.isError, true);
});
