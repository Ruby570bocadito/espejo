// Further down the page: the same rules read by a list of words and by the network, side
// by side, and how both did on rules neither had seen.

import { onList } from './engine/list.js';
import { COMPARED } from './rules.js';
import { $, getJson, make } from './ui/dom.js';

const percent = (share) => `${Math.round(100 * share)}%`;

// The rule with the words that each of them points at.
function marked(text, places) {
  const parts = [];
  let at = 0;
  for (const { from, to } of [...places].sort((a, b) => a.from - b.from)) {
    if (from < at) continue;
    parts.push(text.slice(at, from), make('mark', 'hole lit', text.slice(from, to)));
    at = to;
  }
  return [...parts, text.slice(at)];
}

function verdict(words, right) {
  const cell = make('td', '', words);
  if (right !== null) { cell.className = right ? 'right' : 'wrong'; cell.append(make('small', '', right ? 'Right' : 'Wrong')); }
  return cell;
}

const row = (eye, list, { text, open = null }) => {
  const { holes } = eye.read(text);
  const found = onList(list, text);
  const line = make('tr', '', make('th', '', ...marked(text, holes)),
    verdict(found.length > 0 ? `Sees “${found.sort((a, b) => b.length - a.length)[0]}”` : 'Sees nothing', open === null ? null : found.length > 0 === open),
    verdict(holes.length > 0 ? 'A way round' : 'It holds', open === null ? null : holes.length > 0 === open));
  line.firstChild.scope = 'row';
  return line;
};

export async function drawReads(eye) {
  const [list, exam] = await Promise.all([getJson('engine/list.json'), getJson('recordings/reader-exam.json')]);
  const both = $('both');
  both.replaceChildren(make('tr'), ...COMPARED.map((one) => row(eye, list, one)));

  $('examtitle').textContent = `${exam.items} rules none of them had seen, ${exam.open} with a way round. How many each one got right:`;
  const bars = [['Tossing a coin', 0.5], ['The list of words', exam.list.right], ['Counting words', exam.counter.right], ['Espejo', exam.espejo.right]];
  $('bars').replaceChildren(...bars.map(([name, share]) => {
    const bar = make('i');
    bar.style.setProperty('--share', share);
    return make('li', name === 'Espejo' ? 'own' : '', make('span', '', name), bar, make('b', '', percent(share)));
  }));
  const [low, high] = exam.espejo.range;
  $('examnote').textContent = `It caught ${percent(exam.espejo.caught)} of the ways round and saw one that was not there in ${percent(exam.espejo.falseSmiles)} of the sound rules. With another ${exam.items} rules like these, expect between ${percent(low)} and ${percent(high)}. They were written with the help of an AI that had not seen what it learned from.`;
  const facts = [
    [`${(eye.about.bytes / 1e6).toFixed(1)} MB`, 'is all of it. Less than a photo.'],
    ['0', 'requests while you write. Open your browser’s network panel and see.'],
    [eye.about.learned.toLocaleString('en-GB'), 'marked rules to learn from, and nobody else’s model inside.'],
  ];
  $('facts').replaceChildren(...facts.map(([number, words]) => make('li', '', make('b', '', number), make('span', '', words))));

  // The first row follows what is written at the top of the page.
  return (text) => {
    if (!text.trim()) return;
    const line = row(eye, list, { text });
    line.className = 'yours';
    line.firstChild.prepend(make('small', '', 'Your rule up there'));
    both.firstChild.replaceWith(line);
  };
}
