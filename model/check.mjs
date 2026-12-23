// node check.mjs data/file.txt   reads marked rules, says what is wrong and counts what is there
import { readFileSync } from 'node:fs';

const IDS = ['excuse', 'sayso', 'known', 'theirs', 'feel', 'late', 'noanswer', 'behalf', 'ok'];
const words = (text) => text.toLowerCase().match(/[a-z0-9’']+/g) ?? [];
let bad = 0;
for (const file of process.argv.slice(2)) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const count = Object.fromEntries(IDS.map((id) => [id, 0]));
  const seen = new Map();
  const starts = new Map();
  let items = 0; let holes = 0; let sound = 0; let unless = 0; let marks = 0; let long = 0;
  const complain = (at, what) => { bad += 1; if (bad <= 40) console.log(`${file}:${at + 1}  ${what}`); };
  lines.forEach((line, at) => {
    if (!line.trim() || line.startsWith('#')) return;
    items += 1;
    const plain = line.replace(/\{(\w+):([^{}]*)\}/g, (all, id, inside) => {
      if (!IDS.includes(id)) complain(at, `there is no shape called "${id}"`);
      else count[id] += 1;
      if (!inside.trim()) complain(at, 'an empty mark');
      if (/\s$/.test(inside)) complain(at, `a mark ends in a space: "${inside}"`);
      if (id !== 'ok') { marks += 1; if (/^\W*unless/i.test(inside)) unless += 1; if (words(inside).length > 14) { long += 1; } }
      return inside;
    });
    if (/[{}]/.test(plain)) complain(at, 'a mark that does not close, or one inside another');
    if (/^\s*([-*•]|\d+[.)])\s*$/.test(plain)) complain(at, 'an empty line with a bullet');
    if (/\{(?!ok:)\w+:/.test(line)) holes += 1; else if (line.includes('{ok:')) sound += 1;
    const key = words(plain).join(' ');
    if (seen.has(key)) complain(at, `the same as line ${seen.get(key) + 1}`); else seen.set(key, at);
    const start = words(plain).slice(0, 4).join(' ');
    starts.set(start, (starts.get(start) ?? 0) + 1);
  });
  const often = [...starts].filter(([, n]) => n > 5).sort((a, b) => b[1] - a[1]).slice(0, 6);
  console.log(`${file}: ${items} items · ${holes} with a hole · ${sound} only with checks that hold · ${items - holes - sound} with no mark`);
  console.log('  ' + IDS.map((id) => `${id} ${count[id]}`).join(' · ') + ` · starting with "unless" ${unless} of ${marks} · longer than 14 words ${long}`);
  if (often.length) console.log('  starts repeated too often: ' + often.map(([start, n]) => `"${start}" ${n}`).join(', '));
}
if (bad) { console.log(`${bad} things to fix`); process.exitCode = 1; }
