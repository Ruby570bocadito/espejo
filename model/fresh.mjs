// How sure it is, and how it does with rules written after everything else was finished.
//
//   node model/fresh.mjs          prints it
//   node model/fresh.mjs --keep   and saves the totals, which is where the documents take them from
//
// fresh/rules.json has 240 rules by four AI agents, 60 each. Two others judged them without seeing the
// writers' answers: [the rule, has it a way round? says the writer, one judge, the other], and null is
// "sensible people would argue". Only the rules where the three agree count.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createEye, WIDE } from '../public/engine/eye.js';
import { inPage, readers } from '../public/engine/exam.js';

const here = (path) => new URL(path, import.meta.url);
const json = (path) => JSON.parse(readFileSync(here(path), 'utf8'));
const bin = readFileSync(here('../public/engine/eye.bin'));
const eye = createEye(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const kit = { eye, list: json('../public/engine/list.json'), counter: json('../public/engine/counter.json') };
const calm = json('../public/engine/calm.json');

// The whole smile and the half one, and how many times each was at a real way round.
export function smiles(rules) {
  const count = { whole: { all: 0, right: 0 }, half: { all: 0, right: 0 } };
  for (const [text, open] of rules) {
    const holes = readers.espejo(kit, [text]);
    if (holes.length === 0) continue;
    const one = count[holes.some(({ score }) => score >= WIDE) ? 'whole' : 'half'];
    one.all += 1;
    if (open) one.right += 1;
  }
  return count;
}

export function trial() {
  const all = json('fresh/rules.json');
  const rules = all.filter(([, writer, one, other]) => writer === one && writer === other);
  const sit = (name, page) => {
    const said = rules.map(([text], at) => readers[name](kit, page ? inPage(text, at, calm) : [text]).length > 0);
    const count = { right: 0, missed: 0, extra: 0 };
    rules.forEach(([, open], at) => { count[said[at] === open ? 'right' : open ? 'missed' : 'extra'] += 1; });
    return count;
  };
  const both = Object.fromEntries(Object.keys(readers).map((name) => [name, { alone: sit(name, false), page: sit(name, true) }]));
  const exam = '../public/recordings/exam-rules.json';
  return { bytes: bin.length, written: all.length, rules: rules.length, open: rules.filter(([, open]) => open).length, ...both, smiles: { fresh: smiles(rules), ...(existsSync(here(exam)) && { exam: smiles(json(exam)) }) } };
}

if (import.meta.main ?? process.argv[1]?.endsWith('fresh.mjs')) {
  const result = trial();
  const share = (right) => `${((100 * right) / result.rules).toFixed(1)} %`;
  console.log(`${result.written} rules written, ${result.rules} where the three agree, ${result.open} of them with a way round`);
  for (const name of Object.keys(readers)) console.log(`${name.padEnd(8)} alone ${share(result[name].alone.right)}, missed ${result[name].alone.missed}, too many ${result[name].alone.extra} · inside a page ${share(result[name].page.right)}`);
  for (const [name, { whole, half }] of Object.entries(result.smiles)) console.log(`${name.padEnd(8)} the whole smile was right ${whole.right} of ${whole.all} times, the half one ${half.right} of ${half.all}`);
  if (process.argv.includes('--keep')) writeFileSync(here('../public/recordings/reader-fresh.json'), `${JSON.stringify(result, null, 1)}\n`);
}
