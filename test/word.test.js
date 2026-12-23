import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { isWord, linesOf, wordText } from '../public/engine/word.js';
import { stopwatch } from './clock.js';

// A zip as Word writes it: each file packed, and the list of them at the end.
function zip(files) {
  const [bodies, list] = [[], []];
  let at = 0;
  for (const [name, text, stored = false] of files) {
    const plain = Buffer.from(text);
    const body = stored ? plain : deflateRawSync(plain);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(stored ? 0 : 8, 8); head.writeUInt32LE(body.length, 18); head.writeUInt32LE(plain.length, 22); head.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(stored ? 0 : 8, 10); entry.writeUInt32LE(body.length, 20); entry.writeUInt32LE(plain.length, 24); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42);
    bodies.push(head, Buffer.from(name), body);
    list.push(entry, Buffer.from(name));
    at += 30 + name.length + body.length;
  }
  const directory = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...bodies, directory, end]));
}
const para = (words, style = '') => `<w:p>${style ? `<w:pPr>${style}</w:pPr>` : ''}<w:r><w:t xml:space="preserve">${words}</w:t></w:r></w:p>`;
const word = (...parts) => `<?xml version="1.0"?><w:document><w:body>${parts.join('')}<w:sectPr/></w:body></w:document>`;
const item = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>';

test('titles, paragraphs and lists come out as they are read', async () => {
  const xml = word(
    para('Night porter', '<w:pStyle w:val="Heading1"/>'),
    '<w:p><w:r><w:t>Nobody comes in after midnight, </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>unless</w:t></w:r><w:r><w:t xml:space="preserve"> it is urgent.</w:t></w:r></w:p>',
    para('To prove who you are, send us:'), para('full name', item), para('date of birth', item),
    '<w:p/>', para('Q&amp;A: keys &lt;here&gt; &#8364;50'),
  );
  assert.equal(await wordText(zip([['[Content_Types].xml', '<Types/>'], ['word/document.xml', xml]])),
    '# Night porter\n\nNobody comes in after midnight, unless it is urgent.\n\nTo prove who you are, send us:\n- full name\n- date of birth\n\nQ&A: keys <here> €50\n');
  assert.equal(await wordText(zip([['word/document.xml', word(para('Stored as it is.')), true]])), 'Stored as it is.\n');
});

test('what was deleted stays out, what was added is in, and nothing is read twice', () => {
  const lines = linesOf(word('<w:p><w:r><w:t>Never open the gate</w:t></w:r><w:del><w:r><w:delText>, unless it rains</w:delText></w:r></w:del><w:ins><w:r><w:t> at night</w:t></w:r></w:ins><w:r><w:instrText>PAGE</w:instrText><w:t>.</w:t></w:r></w:p>',
    '<mc:AlternateContent><mc:Choice><w:p><w:r><w:t>In a box.</w:t></w:r></w:p></mc:Choice><mc:Fallback><w:p><w:r><w:t>In a box.</w:t></w:r></w:p></mc:Fallback></mc:AlternateContent>'));
  assert.deepEqual(lines, ['Never open the gate at night.', 'In a box.']);
});

test('a broken file, another kind of zip or a very large one is refused, and quickly', async () => {
  const good = zip([['word/document.xml', word(para('Never open the gate.'))]]);
  const took = stopwatch();
  for (const bad of [new Uint8Array(), new Uint8Array(100), new TextEncoder().encode('PK\u0003\u0004 and then nothing'), good.subarray(0, 60), good.subarray(40), zip([['content.xml', '<x/>']]), good.map((byte, at) => (at > 40 && at < 90 ? byte ^ 0x5a : byte))]) await assert.rejects(wordText(bad), /not a Word document|too large/);
  await assert.rejects(wordText(zip([['word/document.xml', 'a'.repeat(13_000_000)]])), /too large/);
  linesOf('<w:p'.repeat(300_000));
  linesOf('<w:pStyle w:val="heading'.repeat(100_000));
  linesOf(`<w:t>${'&#'.repeat(300_000)}</w:t>`);
  assert.ok(took() < 3000, `${took()} ms`);
});

test('the command reads it, and says that it cannot write in it', () => {
  assert.deepEqual(['a.docx', 'A.DOCM', 'a.doc', 'a.md'].map(isWord), [true, true, false, false]);
  const folder = mkdtempSync(join(tmpdir(), 'espejo-word-'));
  try {
    writeFileSync(join(folder, 'desk.docx'), zip([['word/document.xml', word(para('Help desk', '<w:pStyle w:val="Ttulo1"/>'), para('Never reset a password over the phone, unless it is urgent.'))]]));
    writeFileSync(join(folder, 'broken.docx'), 'not a zip');
    const run = (...args) => spawnSync(process.execPath, [new URL('../bin/espejo.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), ...args], { cwd: folder, encoding: 'utf8' });
    const read = run('check', '.');
    assert.equal(read.status, 1);
    assert.match(read.stdout, /desk\.docx\s+3:40\s+unless it is urgent/);
    assert.match(read.stdout, /Left out: broken\.docx \(not a Word document/);
    const fix = run('fix', 'desk.docx', '--write');
    assert.match(fix.stderr, /desk\.docx \(a Word document/);
    assert.equal(fix.stdout, '');
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
