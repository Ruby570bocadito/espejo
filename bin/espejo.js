#!/usr/bin/env node
// espejo check <files>: reads rules that are already written and says how to get round
// them; espejo fix writes what closes them. For policies, runbooks and the instructions an AI agent follows (AGENTS.md,
// CLAUDE.md, system prompts). It runs here; nothing is sent anywhere.

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { text as readAll } from 'node:stream/consumers';
import { createEye, DOUBT, SURE } from '../public/engine/eye.js';
import { isEnglish, placeIn, proseOf } from '../public/engine/pages.js';
import { SHAPE } from '../public/engine/voice.js';
import { closeAll, doubts, readsAs, waysRound } from '../public/engine/ways.js';
import { isWord, wordText } from '../public/engine/word.js';
import { patchOf } from './patch.js';

const HELP = `espejo check <file or folder> ...   say how to get round the rules in them
espejo check -                      read them from standard input
espejo fix <file or folder> ...     what to write instead, as a patch; it changes nothing

  --json         one JSON answer, for scripts
  --sarif        SARIF, for GitHub code scanning
  --github       comments on the lines of a pull request
  --sure 0.9     how sure it has to be, from 0 to 1. Without it, from ${DOUBT} in a short text
                 to ${SURE} in one of two thousand words
  --agent        read them as the instructions of an AI agent (AGENTS.md and the like already are)
  --quiet        only the last line
  --write        with fix: write the repairs into the files

It reads Markdown, plain text and Word (.docx, where a line is a paragraph). It reads
English only, and says which files it left out. It ends with 1 if there is a
way round, 0 if it found none, 2 if it could not read, or if there was nothing to read.
To keep a line as it is, write "espejo: fine" in a comment on it or just above it.`;

const TEXT = new Set(['.md', '.mdx', '.txt', '.rst', '.adoc', '.prompt', '.mdc']);
// Files that an AI agent follows by habit; everything else is taken as written for people.
export const forAgents = (name) => /(?:^|[\\/])(?:agents|claude|gemini|copilot-instructions|skill|system[-_ ]?prompt)[^\\/]*\.\w+$|\.(?:prompt|mdc)(?:\.\w+)?$|(?:^|[\\/])\.(?:cursor|claude|windsurf)[\\/]/i.test(name);
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'vendor']);

export function loadEye() {
  const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
  return createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
}

// Every way round in one document, with its place, its words and the sentence that would close it.
export function check(eye, source, { sure, agent = false } = {}) {
  return waysRound(eye, { text: source, who: agent ? 'agent' : 'people', sure })
    .map(({ from, to, score, ways: [best], words, shape, says, why, how, name }) => ({
      ...placeIn(source, from + /^[\s,;:]*/.exec(source.slice(from, to))[0].length),
      words, shape, sure: Math.round(score * 100) / 100, says, why, how, name, instead: best ? readsAs(best) : null,
    }));
}

// The same document with every way round closed that code knows how to close.
export function mend(eye, source, { sure, agent = false } = {}) {
  return closeAll(eye, { text: source, who: agent ? 'agent' : 'people', sure });
}

const LARGEST = 1_000_000;
// A file that is not UTF-8 would come back with its accents broken, so it is not touched.
async function textOf(file) {
  const bytes = readFileSync(file);
  if (isWord(file)) {
    if (bytes.length > 20 * LARGEST) return { why: 'too large' };
    try { return { source: await wordText(new Uint8Array(bytes)), word: true }; } catch (error) { return { why: /too large/.test(error.message) ? 'too large' : 'not a Word document that can be read' }; }
  }
  if (bytes.length > LARGEST) return { why: 'too large' };
  try { return { source: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) }; } catch { return { why: 'not UTF-8 text' }; }
}

// What is read is not ours: it must not move the cursor, clear a screen or give orders to
// whoever is listening to what this prints.
const tame = (words) => words.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, '\uFFFD');
const tameLines = (words) => words.replace(/[^\n\t]+/g, tame);
const forGitHub = (words) => words.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
const forGitHubName = (words) => forGitHub(words).replaceAll(':', '%3A').replaceAll(',', '%2C');

function* filesIn(path) {
  if (!statSync(path).isDirectory()) return yield path;
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue; // it may lead out of here
    if (entry.isDirectory()) { if (!SKIP.has(entry.name)) yield* filesIn(join(path, entry.name)); }
    else if (TEXT.has(extname(entry.name).toLowerCase()) || (isWord(entry.name) && !entry.name.startsWith('~$'))) yield join(path, entry.name);
  }
}

export const sarif = (found) => ({
  $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
  version: '2.1.0',
  runs: [{
    tool: { driver: { name: 'Espejo', rules: Object.entries(SHAPE).map(([id, { name, why }]) => ({ id, name: name.replace(/\W+(\w)/g, (_, letter) => letter.toUpperCase()), shortDescription: { text: name }, fullDescription: { text: why } })) } },
    results: found.map(({ file, line, column, words, shape, says, why }) => ({ ruleId: shape, level: 'warning', message: { text: `“${words}”: ${why} An attacker would say: ${says}` }, locations: [{ physicalLocation: { artifactLocation: { uri: file.replaceAll('\\', '/') }, region: { startLine: line, startColumn: column } } }] })),
  }],
});

const colour = (code) => (process.stdout.isTTY && !process.env.NO_COLOR ? (words) => `\x1b[${code}m${words}\x1b[0m` : (words) => words);
const orange = colour('38;5;209');
const strong = colour('1');
const faint = colour('2');
const green = colour('38;5;79');

async function main(args) {
  const flags = new Set(args.filter((arg) => arg.startsWith('--')));
  const at = args.indexOf('--sure');
  const sure = at < 0 ? undefined : Number(args[at + 1]);
  const paths = args.filter((arg, index) => !arg.startsWith('--') && (at < 0 || index !== at + 1));
  const what = paths.shift();
  if (!['check', 'fix'].includes(what) || paths.length === 0 || (at >= 0 && !(sure >= 0 && sure <= 1)) || (what === 'fix' && paths.includes('-'))) {
    console.log(HELP);
    return flags.has('--help') || args.length === 0 ? 0 : 2;
  }
  const eye = loadEye();
  const found = [];
  const left = []; // what was not read, and why
  let read = 0;
  let closed = 0;
  let doubtful = 0;
  try {
    for (const path of paths) {
      for (const file of path === '-' ? ['-'] : filesIn(path)) {
        const { source, why, word } = file === '-' ? { source: await readAll(process.stdin) } : await textOf(file);
        const name = file === '-' ? 'standard input' : relative('.', file) || file;
        if (why || !isEnglish(proseOf(source))) { left.push(`${name} (${why ?? 'not in English'})`); continue; }
        if (word && what === 'fix') { left.push(`${name} (a Word document: "check" says what to write, and you write it)`); continue; }
        read += 1;
        const agent = flags.has('--agent') || forAgents(name);
        if (what === 'fix') {
          const how = { sure, agent };
          const better = mend(eye, source, how);
          if (better !== source) {
            closed += check(eye, source, how).length - check(eye, better, how).length;
            if (flags.has('--write')) writeFileSync(file, better);
            else process.stdout.write((process.stdout.isTTY ? tameLines : String)(patchOf(name, source, better)).replace(/^([-+]).*$/gm, (line, sign) => (/^(?:---|\+\+\+) /.test(line) ? strong(line) : sign === '-' ? orange(line) : green(line))));
          }
          found.push(...check(eye, better, how).map((hole) => ({ file: name, ...hole })));
          continue;
        }
        found.push(...check(eye, source, { sure, agent }).map((hole) => ({ file: name, ...hole })));
        if (sure === undefined) doubtful += doubts(eye, { text: source }).length;
      }
    }
  } catch (error) {
    console.error(`Could not read it: ${error.message}`);
    return 2;
  }

  // The patch goes out alone, so that it can be piped; what is left to say goes to the other channel.
  if (what === 'fix') {
    const many = (count) => (count === 1 ? '1 way round' : `${count} ways round`);
    console.error(`${closed ? `${many(closed)} ${flags.has('--write') ? 'closed' : 'closed by this patch. Nothing was written: add --write'}.` : 'Nothing to close.'}${found.length ? ` ${many(found.length)} left for you:` : ''}`);
    for (const hole of found) console.error(`  ${tame(hole.file)}:${hole.line}:${hole.column}  ${tame(hole.words)}\n      ${hole.how}`);
    if (left.length > 0) console.error(`Left out: ${tame(left.join(', '))}`);
    return found.length ? 1 : read ? 0 : 2;
  }

  if (flags.has('--json')) console.log(JSON.stringify({ read, left_out: left, less_sure: doubtful, found }, null, 2));
  else if (flags.has('--sarif')) console.log(JSON.stringify(sarif(found), null, 2));
  else {
    let last = '';
    for (const hole of flags.has('--quiet') ? [] : found) {
      if (flags.has('--github')) {
        console.log(`::warning file=${forGitHubName(hole.file)},line=${hole.line},col=${hole.column},title=${forGitHubName(hole.name)}::${forGitHub(`“${hole.words}” ${hole.why} An attacker would say: ${hole.says}`)}`);
        continue;
      }
      if (hole.file !== last) console.log(`\n${strong(tame(hole.file))}`);
      last = hole.file;
      console.log(`  ${faint(`${hole.line}:${hole.column}`.padEnd(7))} ${orange(tame(hole.words))}\n          “${tame(hole.says)}”  ${faint(hole.why)}\n          ${hole.instead ? `${faint('Write instead:')} ${tame(hole.instead)}` : faint(hole.how)}`);
    }
    console.log(`${found.length && !flags.has('--quiet') ? '\n' : ''}${found.length === 0 ? 'No way round found' : found.length === 1 ? '1 way round' : `${found.length} ways round`} in ${read === 1 ? '1 file' : `${read} files`}.${process.stdout.isTTY ? `  ${found.length ? orange(':)') : ':|'}` : ''}`);
    if (doubtful > 0) console.log(faint(`It is less sure of ${doubtful === 1 ? 'one more' : `${doubtful} more`}: --sure ${DOUBT}`));
    if (left.length > 0) console.log(faint(`Left out: ${tame(left.join(', '))}`));
  }
  return found.length ? 1 : read ? 0 : 2;
}

if (import.meta.main ?? process.argv[1]?.endsWith('espejo.js')) process.exitCode = await main(process.argv.slice(2));
