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
import { inPage, points, readers } from '../public/engine/exam.js';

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

// The counter has a number too. Of the rules that it is surest have a way round, as many as those
// whole smiles, how many do?
export const surest = (rules, many) => ({ all: many, right: rules.map(([text, open]) => [points(kit.counter, text), open]).sort(([one], [other]) => other - one).slice(0, many).filter(([, open]) => open).length });

// The harmless sentences that set the counter off on their own, and how both do inside a page without them.
const loud = calm.filter((one) => readers.counter(kit, [one]).length > 0);
const quiet = calm.filter((one) => !loud.includes(one));
const without = (rules) => Object.fromEntries(['espejo', 'counter'].map((name) => [name, rules.filter(([text, open], at) => readers[name](kit, inPage(text, at, quiet)).length > 0 === open).length]));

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
  const sets = { fresh: rules, ...(existsSync(here(exam)) && { exam: json(exam) }) };
  const each = (work) => Object.fromEntries(Object.entries(sets).map(([name, set]) => [name, work(set, name)]));
  const grins = each(smiles);
  return {
    bytes: bin.length, written: all.length, rules: rules.length, open: rules.filter(([, open]) => open).length, ...both,
    smiles: grins, surest: each((set, name) => surest(set, grins[name].whole.all)), calm: { all: calm.length, loud: loud.length, without: each(without) },
  };
}

if (import.meta.main ?? process.argv[1]?.endsWith('fresh.mjs')) {
  const result = trial();
  const share = (right) => `${((100 * right) / result.rules).toFixed(1)} %`;
  console.log(`${result.written} rules written, ${result.rules} where the three agree, ${result.open} of them with a way round`);
  for (const name of Object.keys(readers)) console.log(`${name.padEnd(8)} alone ${share(result[name].alone.right)}, missed ${result[name].alone.missed}, too many ${result[name].alone.extra} · inside a page ${share(result[name].page.right)}`);
  for (const [name, { whole, half }] of Object.entries(result.smiles)) console.log(`${name.padEnd(8)} the whole smile was right ${whole.right} of ${whole.all} times, the half one ${half.right} of ${half.all}, and the counter's ${whole.all} surest ${result.surest[name].right}`);
  for (const [name, { espejo, counter }] of Object.entries(result.calm.without)) console.log(`${name.padEnd(8)} inside a page, without the ${result.calm.loud} sentences that set the counter off: espejo ${espejo} right, counter ${counter}`);
  if (process.argv.includes('--keep')) writeFileSync(here('../public/recordings/reader-fresh.json'), `${JSON.stringify(result, null, 1)}\n`);
}
