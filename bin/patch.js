// What changed between two texts, written the way git writes it, so that it can be read by
// a person and applied with "git apply".

// Which lines stay: the longest run of lines that both texts share, in order.
function kept(a, b) {
  const wide = b.length + 1;
  const best = new Uint32Array((a.length + 1) * wide);
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) best[i * wide + j] = a[i] === b[j] ? best[(i + 1) * wide + j + 1] + 1 : Math.max(best[(i + 1) * wide + j], best[i * wide + j + 1]);
  const steps = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) { steps.push([' ', a[i]]); i += 1; j += 1; }
    else if (j >= b.length || (i < a.length && best[(i + 1) * wide + j] >= best[i * wide + j + 1])) { steps.push(['-', a[i]]); i += 1; }
    else { steps.push(['+', b[j]]); j += 1; }
  }
  return steps;
}

const lines = (text) => (text === '' ? [] : text.match(/[^\n]*\n|[^\n]+$/g));

// Every line of both texts, in order, with what happened to it: ' ', '-' or '+'.
function stepsOf(before, after) {
  const [a, b] = [lines(before), lines(after)];
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < Math.min(a.length, b.length) - head && a.at(-1 - tail) === b.at(-1 - tail)) tail += 1;
  const same = (list) => list.map((line) => [' ', line]);
  return [...same(a.slice(0, head)), ...kept(a.slice(head, a.length - tail), b.slice(head, b.length - tail)), ...same(tail ? a.slice(-tail) : [])];
}

// `after` with only the changes to these lines of `before`, counted from one. Lines that were
// changed one for one are taken one by one, and any other run of them whole or not at all.
export function onlyAt(before, after, wanted) {
  const out = [];
  let line = 1; // the first one of `old`
  let [old, now] = [[], []];
  for (const [sign, words] of [...stepsOf(before, after), [' ', '']]) {
    if (sign === '-') old.push(words);
    else if (sign === '+') now.push(words);
    else {
      const taken = old.map((_, at) => wanted.has(line + at));
      if (old.length === now.length) out.push(...old.map((was, at) => (taken[at] ? now[at] : was)));
      else out.push(...(taken.includes(true) ? now : old));
      out.push(words);
      line += old.length + 1;
      [old, now] = [[], []];
    }
  }
  return out.join('');
}

export function patchOf(name, before, after, around = 2) {
  if (before === after) return '';
  const steps = stepsOf(before, after);
  const path = name.replaceAll('\\', '/');
  let out = `--- a/${path}\n+++ b/${path}\n`;
  const near = steps.map((_, at) => steps.slice(Math.max(0, at - around), at + around + 1).some(([sign]) => sign !== ' '));
  let [left, right] = [1, 1]; // the line each side is at
  for (let at = 0; at < steps.length;) {
    if (!near[at]) { left += 1; right += 1; at += 1; continue; }
    let end = at;
    while (end < steps.length && near[end]) end += 1;
    const block = steps.slice(at, end);
    const size = (other) => block.filter(([sign]) => sign !== other).length;
    const place = (line, count) => `${count ? line : line - 1},${count}`;
    out += `@@ -${place(left, size('+'))} +${place(right, size('-'))} @@\n`;
    for (const [sign, line] of block) out += line.endsWith('\n') ? sign + line : `${sign}${line}\n\\ No newline at end of file\n`;
    left += size('+');
    right += size('-');
    at = end;
  }
  return out;
}
