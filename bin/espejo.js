#!/usr/bin/env node
// espejo check <files>: reads rules that are already written and says how to get round them;
// espejo fix writes what closes them. For policies, runbooks and the instructions an AI agent
// follows (AGENTS.md, CLAUDE.md, system prompts). It runs here; nothing is sent anywhere.

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { text as readAll } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { createEye, DOUBT, SURE } from '../public/engine/eye.js';
import { sentenceAt } from '../public/engine/fix.js';
import { isEnglish, placeIn, proseOf } from '../public/engine/pages.js';
import { thenSays } from '../public/engine/then.js';
import { SHAPE } from '../public/engine/voice.js';
import { closeAll, doubts, readsAs, wayIn, waysRound } from '../public/engine/ways.js';
import { isWord, wordText } from '../public/engine/word.js';
import { added, commitAt, fileAt, plain } from './new.js';
import { onlyAt, patchOf } from './patch.js';

const HELP = `espejo check <file or folder> ...   say how to get round the rules in them
espejo check -                      read them from standard input
espejo fix <file or folder> ...     what to write instead, as a patch; it changes nothing

  --new main     only the ways round that are not in main yet (any branch, tag or commit)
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
// Files that an AI agent follows by habit, or that start by telling it what it is; everything else is
// taken as written for people.
const TOLD = /(?:^|\n)\W*(?:you are|you[’']re|act as)\b[^.\n]{0,80}\b(?:assistant|agent|(?:chat)?bot|copilot|ai|model)\b/i;
export const forAgents = (name, text = '') => TOLD.test(text.slice(0, 600)) || /(?:^|[\\/])(?:agents|claude|gemini|copilot-instructions|skill|system[-_ ]?prompt)[^\\/]*\.\w+$|\.(?:prompt|mdc)(?:\.\w+)?$|(?:^|[\\/])\.(?:cursor|claude|windsurf)[\\/]|[-_ ](?:agent|assistant|bot)\.\w+$/i.test(name);
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'vendor']);

export function loadEye() {
  const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
  return createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
}

// Every way round in one document: its place, its words, the rule they are in, what that rule says
// once they are said, the sentence that would close it and, if that shuts everybody out, how to let
// the right person in.
export function check(eye, source, { sure, agent = false } = {}) {
  const prose = proseOf(source);
  const ruleOf = (from, to) => { // it may run into the next sentence
    const [start, end] = [sentenceAt(prose, from).from, sentenceAt(prose, to - 1).to];
    return { rule: plain(prose.slice(start, end)), lines: [placeIn(source, start).line, placeIn(source, end).line] };
  };
  return waysRound(eye, { text: source, who: agent ? 'agent' : 'people', sure })
    .map(({ from, to, score, ways: [best], words, shape, says, why, how, name }) => ({
      ...placeIn(source, from + /^[\s,;:]*/.exec(source.slice(from, to))[0].length),
      words, ...ruleOf(from + /^[\s,;:—–-]*/.exec(prose.slice(from, to))[0].length, to), shape, sure: Math.round(score * 100) / 100, says, then: thenSays(prose, { from, to, shape })?.does ?? null, why, how, name, instead: best ? readsAs(best) : null, let_in: best ? wayIn(eye, best, agent ? 'agent' : 'people') : null,
    }));
}

// The same document with every way round closed that code knows how to close.
export function mend(eye, source, { sure, agent = false } = {}) {
  return closeAll(eye, { text: source, who: agent ? 'agent' : 'people', sure });
}

const LARGEST = 1_000_000;
// A file that is not UTF-8 would come back with its accents broken, so it is not touched.
async function textIn(bytes, file) {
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

// What a comment on a line says, one thing in each line.
const comment = ({ words, why, says, then }) => [`“${tame(words)}” ${why}`, `An attacker would say: ${tame(says)}`, ...(then ? [`Then it says: ${tame(then)}`] : [])];

export const sarif = (found) => ({
  $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
  version: '2.1.0',
  runs: [{
    tool: { driver: { name: 'Espejo', rules: Object.entries(SHAPE).map(([id, { name, why }]) => ({ id, name: name.replace(/\W+(\w)/g, (_, letter) => letter.toUpperCase()), shortDescription: { text: name }, fullDescription: { text: why } })) } },
    results: found.map((hole) => ({ ruleId: hole.shape, level: 'warning', message: { text: comment(hole).join(' ') }, locations: [{ physicalLocation: { artifactLocation: { uri: hole.file.replaceAll('\\', '/') }, region: { startLine: hole.line, startColumn: hole.column } } }] })),
  }],
});

const colour = (code) => (process.stdout.isTTY && !process.env.NO_COLOR ? (words) => `\x1b[${code}m${words}\x1b[0m` : (words) => words);
const orange = colour('38;5;209');
const strong = colour('1');
const faint = colour('2');
const green = colour('38;5;79');

const FLAGS = ['--new', '--sure', '--json', '--sarif', '--github', '--agent', '--quiet', '--write', '--help'];
// "--sure 0.9" and "--sure=0.9" are the same.
function read(args) {
  const flags = new Map();
  const paths = [];
  for (let at = 0; at < args.length; at += 1) {
    const [, flag, value] = /^(--[^=]*)(?:=([^]*))?$/.exec(args[at] === '-h' ? '--help' : args[at]) ?? [];
    if (!flag) paths.push(args[at]);
    else flags.set(flag, value ?? (flag === '--new' || flag === '--sure' ? args[(at += 1)] ?? '' : ''));
  }
  return { flags, paths };
}

// What is wrong with an order, in one line, or nothing.
function wrong(what, { flags, paths }) {
  const odd = [...flags.keys()].find((flag) => !FLAGS.includes(flag));
  if (odd) return `There is no ${odd}`;
  if (!['check', 'fix'].includes(what)) return what ? `There is no "${what}": it is "check" or "fix"` : 'Say what to do: "check" or "fix"';
  if (paths.length === 0) return `Say which files or folders: espejo ${what} AGENTS.md docs`;
  const sure = flags.has('--sure') ? Number(flags.get('--sure') || NaN) : 1;
  if (!(sure >= 0 && sure <= 1)) return '--sure takes a number from 0 to 1, such as 0.9';
  if (flags.has('--new') && !flags.get('--new')) return '--new takes the branch, tag or commit to compare with: --new main';
  if (paths.includes('-') && (what === 'fix' || flags.has('--new'))) return `What comes in by standard input has no ${what === 'fix' ? 'file to repair' : 'earlier version'}`;
  return null;
}

async function main(args) {
  const { flags, paths } = read(args);
  const what = paths.shift();
  if (flags.has('--help') || args.length === 0) { console.log(HELP); return 0; }
  const fail = (why) => {
    if (flags.has('--github')) console.log(`::error::${forGitHub(tame(why))}`);
    else console.error(tame(why));
    return 2;
  };
  const problem = wrong(what, { flags, paths });
  if (problem) return fail(`${problem}. "espejo --help" lists what it can do.`);
  const sure = flags.has('--sure') ? Number(flags.get('--sure')) : undefined;
  // Whoever was listening may have had enough ("| head"). What is left is still done, and counted.
  process.stdout.on('error', (error) => { if (!['EPIPE', 'ERR_STREAM_DESTROYED'].includes(error.code)) throw error; });
  const eye = loadEye();
  const seen = new Set();
  const found = [];
  const left = []; // what was not read, and why
  const shut = []; // the rules that a repair leaves with no way in
  let done = 0;
  let closed = 0;
  let doubtful = 0;
  let known = 0; // with --new, how many were already there
  try {
    for (const path of paths) {
      const commit = flags.has('--new') ? commitAt(flags.get('--new'), statSync(path).isDirectory() ? path : dirname(path)) : null;
      // With --new, only what this change opens. In a file that was not there, everything.
      const opened = async (file, holes, how) => {
        const bytes = commit && holes.length > 0 ? fileAt(commit, file) : null;
        const { source: was } = bytes ? await textIn(bytes, file) : {};
        return was === undefined ? holes : added(holes, was, check(eye, was, how));
      };
      for (const file of path === '-' ? ['-'] : filesIn(path)) {
        if (seen.has(resolve(file))) continue;
        seen.add(resolve(file));
        const { source, why, word } = file === '-' ? { source: await readAll(process.stdin) } : await textIn(readFileSync(file), file);
        const name = file === '-' ? 'standard input' : relative('.', file) || file;
        if (why || !source.trim() || !isEnglish(proseOf(source))) { left.push(`${name} (${why ?? (source.trim() ? 'not in English' : 'empty')})`); continue; }
        if (word && what === 'fix') { left.push(`${name} (a Word document: "check" says what to write, and you write it)`); continue; }
        done += 1;
        const how = { sure, agent: flags.has('--agent') || forAgents(name, source) };
        const all = check(eye, source, how);
        const holes = await opened(file, all, how);
        known += all.length - holes.length;
        if (what === 'fix') {
          const mended = holes.length > 0 ? mend(eye, source, how) : source;
          const lines = holes.flatMap(({ lines: [first, last] }) => Array.from({ length: last - first + 1 }, (_, at) => first + at));
          const better = commit ? onlyAt(source, mended, new Set(lines)) : mended;
          if (better !== source) {
            closed += check(eye, source, how).length - check(eye, better, how).length;
            for (const { line, let_in: add } of holes) if (add && !shut.some((one) => one.file === name && one.line === line)) shut.push({ file: name, line, add });
            if (flags.has('--write')) writeFileSync(file, better);
            else process.stdout.write((process.stdout.isTTY ? tameLines : String)(patchOf(name, source, better)).replace(/^([-+]).*$/gm, (line, sign) => (/^(?:---|\+\+\+) /.test(line) ? strong(line) : sign === '-' ? orange(line) : green(line))));
          }
          found.push(...(await opened(file, check(eye, better, how), how)).map((hole) => ({ file: name, ...hole })));
          continue;
        }
        found.push(...holes.map((hole) => ({ file: name, ...hole })));
        if (sure === undefined && !commit) doubtful += doubts(eye, { text: source }).length;
      }
    }
  } catch (error) {
    return fail(error.told ? error.message : error.code === 'ENOENT' ? `There is no ${relative('.', error.path)}` : `Could not read it: ${error.message}`);
  }
  if (done === 0 && !flags.has('--json') && !flags.has('--sarif')) return fail(left.length > 0 ? `Nothing was read. Left out: ${left.join(', ')}` : 'There is nothing to read there. In a folder it looks for Markdown, plain text and Word.');

  // The patch goes out alone, so that it can be piped; what is left to say goes to the other channel.
  if (what === 'fix') {
    const many = (count) => (count === 1 ? '1 way round' : `${count} ways round`);
    console.error(`${closed ? `${many(closed)} ${flags.has('--write') ? 'closed' : 'closed by this patch. Nothing was written: add --write'}.` : 'Nothing to close.'}${found.length ? ` ${many(found.length)} left for you:` : ''}`);
    for (const hole of found) console.error(`  ${tame(hole.file)}:${hole.line}:${hole.column}  ${tame(hole.words)}\n      ${hole.how}`);
    if (shut.length > 0) console.error(`${shut.length === 1 ? 'One rule now keeps' : `${shut.length} rules now keep`} everybody out. To let the right person in, add:`);
    for (const { file, line, add } of shut) console.error(`  ${tame(file)}:${line}  ${add}`);
    if (left.length > 0) console.error(`Left out: ${tame(left.join(', '))}`);
    return found.length ? 1 : done ? 0 : 2;
  }

  if (flags.has('--json')) console.log(JSON.stringify({ read: done, left_out: left, ...(flags.has('--new') ? { already_there: known } : { less_sure: doubtful }), found }, null, 2));
  else if (flags.has('--sarif')) console.log(JSON.stringify(sarif(found), null, 2));
  else {
    let last = '';
    for (const hole of flags.has('--quiet') ? [] : found) {
      if (flags.has('--github')) {
        console.log(`::warning file=${forGitHubName(hole.file)},line=${hole.line},col=${hole.column},title=${forGitHubName(hole.name)}::${forGitHub(comment(hole).join('\n'))}`);
        continue;
      }
      if (hole.file !== last) console.log(`\n${strong(tame(hole.file))}`);
      last = hole.file;
      const more = [`“${tame(hole.says)}”  ${faint(hole.why)}`, hole.then && `${faint('Then it says:')} ${tame(hole.then)}`, hole.instead ? `${faint('Write instead:')} ${tame(hole.instead)}` : faint(hole.how), hole.let_in && `${faint('And let the right person in:')} ${hole.let_in}`];
      console.log(`  ${faint(`${hole.line}:${hole.column}`.padEnd(7))} ${orange(tame(hole.words))}${more.filter(Boolean).map((line) => `\n          ${line}`).join('')}`);
    }
    const kind = flags.has('--new') ? 'new ' : '';
    const total = found.length === 0 ? `No ${kind}way round${kind ? '' : ' found'}` : found.length === 1 ? `1 ${kind}way round` : `${found.length} ${kind}ways round`;
    const there = known === 0 ? '' : known === 1 ? ' 1 was already there.' : ` ${known} were already there.`;
    console.log(`${found.length && !flags.has('--quiet') ? '\n' : ''}${total} in ${done === 1 ? '1 file' : `${done} files`}.${there}${process.stdout.isTTY ? `  ${found.length ? orange(':)') : ':|'}` : ''}`);
    if (doubtful > 0) console.log(faint(`It is less sure of ${doubtful === 1 ? 'one more' : `${doubtful} more`}: --sure ${DOUBT}`));
    if (left.length > 0) console.log(faint(`Left out: ${tame(left.join(', '))}`));
  }
  return found.length ? 1 : done ? 0 : 2;
}

// Called by its own name, or through the link that npm makes. The first Node 22 cannot say it by itself.
const called = () => { try { return createRequire(import.meta.url).resolve(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (import.meta.main ?? called()) process.exitCode = await main(process.argv.slice(2));
