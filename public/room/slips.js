// One slip of paper for every answer. They fall on the line between day and night, and nobody knows
// what they say until the question closes: then they part into piles. When the room shuts the way in
// they go back, and shut the line like strips of tape. Each one is only given its place here: how it
// gets there is in room.css.

import { make, wait } from '../ui/dom.js';

const [FLIGHT, APART] = [420, 14]; // ms, as in room.css

const give = (node, values) => { for (const [name, value] of Object.entries(values)) node.style.setProperty(`--${name}`, value); return node; };

export function createSlips(bench) {
  const all = make('div', 'slips');
  // What the piles say is also told in words, next to them.
  all.setAttribute('aria-hidden', 'true');
  bench.append(all);
  const slips = () => [...all.querySelectorAll('.slip')];
  // Nobody puts a paper down quite straight.
  const loose = (most, unit) => `${((Math.random() * 2 - 1) * most).toFixed(2)}${unit}`;
  const add = (at, more, kind = 'slip') => all.append(give(make('i', kind), { at, turn: loose(6, 'deg'), slide: loose(0.35, 'vw'), ...more }));

  return {
    // So many on the line, out of so many that could come.
    lay(count, most) {
      give(all, { most: Math.max(count, most, 1) });
      const here = slips();
      for (const slip of here.slice(count)) slip.remove();
      for (let at = here.length; at < count; at += 1) add(at, { wait: `${(at - here.length) * 60}ms` });
    },

    // They are dealt like cards, one to each pile and round again: who answered first is not something
    // that anybody can follow. "Off" is how far a pile is from the last one, and that one stands a bit apart.
    async part(piles, words) {
      const deal = [];
      for (let up = 0; piles.some(({ parts }) => up < parts.length); up += 1) piles.forEach(({ parts }, pile) => { if (up < parts.length) deal.push({ pile, up, part: parts[up] }); });
      const off = (pile) => (pile === piles.length - 1 ? 0 : piles.length - 1 - pile + 0.7);
      // The last slip of a pile can be a part of one, and then there are more of them than on the line.
      for (let at = slips().length; at < deal.length; at += 1) add(at, {}, 'slip torn');
      const here = slips();
      for (const slip of here.splice(deal.length)) slip.remove();
      here.reverse().forEach((slip, first) => { const { pile, up, part } = deal[first]; give(slip, { first, up, part, off: off(pile) }); });
      all.append(...piles.map(({ parts, name, count, kind }, pile) => give(
        make('div', `pile ${kind}`, make('b', typeof name === 'number' ? 'number' : 'name', String(name)), make('span', '', String(count))),
        { off: off(pile), up: parts.reduce((sum, part) => sum + part, 0) },
      )));
      all.classList.toggle('words', words);
      give(all, { last: `${deal.length * APART + FLIGHT}ms`, all: deal.length });
      void all.offsetWidth; // where they come from has to be drawn before they leave
      all.classList.add('parted');
      await wait(FLIGHT + APART * deal.length);
    },

    // Now that it has been told, the right one shows.
    tell() { all.classList.add('told'); },

    // Only what has parted can go back, and it parts again if somebody opens the rule again.
    back() {
      if (!all.classList.contains('parted')) return;
      all.classList.remove('parted', 'told');
      all.classList.add('shut');
    },
    again() {
      if (!all.classList.contains('shut')) return;
      all.classList.remove('shut');
      all.classList.add('parted', 'told');
    },

    clear() { all.className = 'slips'; all.replaceChildren(); },
  };
}
