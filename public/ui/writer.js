// The sheet you write on. A plain textarea does the writing; under it, the same words in
// the same places carry the marks. The two are always one text.

import { make, still, wait } from './dom.js';

const SIZES = [1, 0.86, 0.74, 0.63, 0.53, 0.44, 0.36, 0.3, 0.25];
const LEAST = 17; // pixels: smaller than this and the sheet scrolls instead

export function createWriter(sheet, { change }) {
  const box = sheet.querySelector('textarea');
  const ink = sheet.querySelector('.ink');
  let marks = [];
  let drawn = new Map();
  let writing = 0; // goes up with every change made by code, so that a new one stops the old
  let was = 0; // how long the text was when its marks were put

  // Marks that were already there keep their element, and so their highlight does not start again.
  function draw(text = box.value, caret = null) {
    const nodes = [];
    const kept = new Map();
    let at = 0;
    const plain = (to) => {
      if (caret !== null && caret >= at && caret < to) { nodes.push(text.slice(at, caret), make('i', 'caret')); at = caret; caret = null; }
      if (to > at) nodes.push(text.slice(at, to));
      at = to;
    };
    for (const { kind, from, to } of marks) {
      if (from < at || to > text.length) continue;
      plain(from);
      const key = `${kind}:${from}`;
      const node = drawn.get(key) ?? make('mark', kind);
      node.textContent = text.slice(from, to);
      kept.set(key, node);
      nodes.push(node);
      at = to;
    }
    plain(text.length);
    if (caret !== null) nodes.push(make('i', 'caret'));
    // An empty sheet is as tall as what it asks for, or the end of that would not be seen.
    else if (text === '') nodes.push(make('span', 'asks', box.placeholder));
    ink.replaceChildren(...nodes, '​');
    for (const [key, node] of kept) if (!drawn.has(key)) requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('lit')));
    drawn = kept;
  }

  // What you type takes along the marks that come after it, until somebody reads it again.
  function move() {
    const more = box.value.length - was;
    const at = box.selectionEnd - Math.max(0, more);
    const to = (place, stays) => (place < at || (stays && place === at) ? place : Math.max(at, place + more));
    const kept = new Map();
    marks = marks.flatMap((mark) => {
      const moved = { ...mark, from: to(mark.from), to: to(mark.to, true) };
      if (moved.to <= moved.from) return [];
      const node = drawn.get(`${mark.kind}:${mark.from}`);
      if (node) kept.set(`${mark.kind}:${moved.from}`, node);
      return [moved];
    });
    drawn = kept;
    was = box.value.length;
  }

  // As large as it fits.
  function fit() {
    const most = parseFloat(getComputedStyle(sheet).getPropertyValue('--most')) || 60;
    const size = SIZES.map((part) => part * most).find((pixels) => {
      if (pixels < LEAST) return true;
      sheet.style.setProperty('--size', `${pixels}px`);
      return ink.offsetHeight <= sheet.clientHeight;
    });
    const small = size === undefined || size < LEAST;
    sheet.style.setProperty('--size', `${small ? LEAST : size}px`);
    sheet.classList.toggle('long', small);
  }

  function placeOf(index) {
    const walk = document.createTreeWalker(ink, NodeFilter.SHOW_TEXT);
    let left = index;
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (left <= node.length) {
        const range = document.createRange();
        range.setStart(node, left);
        range.collapse(true);
        return range.getClientRects()[0] ?? node.parentElement.getBoundingClientRect();
      }
      left -= node.length;
    }
    return ink.getBoundingClientRect();
  }

  box.addEventListener('input', ({ inputType }) => { writing += 1; sheet.classList.remove('alone'); move(); draw(); fit(); change({ erased: /^delete/.test(inputType) }); });
  // Marked words that are selected say so themselves: the browser paints its selection under them.
  document.addEventListener('selectionchange', () => {
    for (const { kind, from, to } of marks) {
      const start = from + /^[\s,;:—–-]*/.exec(box.value.slice(from, to))[0].length;
      drawn.get(`${kind}:${from}`)?.classList.toggle('chosen', box.selectionStart <= start && box.selectionEnd >= to);
    }
  });
  sheet.addEventListener('pointerdown', (event) => {
    if (event.target === box) return;
    event.preventDefault();
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  });
  new ResizeObserver(() => fit()).observe(sheet);

  const writer = {
    box,
    get text() { return box.value; },
    get caret() { return document.activeElement === box ? box.selectionEnd : box.value.length; },
    placeOf,
    fit,
    mark(list) { marks = [...list].sort((a, b) => a.from - b.from); was = box.value.length; draw(box.value, sheet.classList.contains('alone') ? box.value.length : null); },
    set(text) { writing += 1; box.value = text; marks = []; draw(text, sheet.classList.contains('alone') ? text.length : null); fit(); },
    stop() { writing += 1; },
    // Turns what is written into another text in front of you: rubs out what changes, writes what is new.
    async turnInto(next, { pace = 24, step = () => {}, rub = () => {} } = {}) {
      writing += 1;
      const mine = writing;
      const old = box.value;
      let head = 0;
      while (head < old.length && head < next.length && old[head] === next[head]) head += 1;
      let tail = 0;
      while (tail < old.length - head && tail < next.length - head && old.at(-1 - tail) === next.at(-1 - tail)) tail += 1;
      const rest = old.slice(old.length - tail);
      const show = (text, caret) => { box.value = text; marks = marks.filter(({ from }) => from < caret).map((mark) => ({ ...mark, to: Math.min(mark.to, caret) })); draw(text, caret); fit(); };
      if (!still.matches) {
        const gone = old.length - tail - head;
        const bite = Math.max(1, Math.ceil(gone / 34)); // never more than a second of rubbing out
        for (let end = old.length - tail; end > head; end = Math.max(head, end - bite)) {
          show(old.slice(0, end) + rest, end);
          rub(1 - Math.max(0, end - bite - head) / gone);
          await wait(20);
          if (mine !== writing) return false;
        }
        const added = next.length - tail - head;
        const quick = Math.min(pace, 2200 / Math.max(1, added));
        for (let end = head; end < next.length - tail; end += 1) {
          const letter = next[end];
          show(next.slice(0, end + 1) + rest, end + 1);
          step(next.slice(0, end + 1));
          await wait(quick * (letter === ' ' ? 1.5 : /[.,]/.test(letter) ? 4 : 0.6 + Math.random() * 0.8));
          if (mine !== writing) return false;
        }
      }
      box.value = next;
      draw(next, sheet.classList.contains('alone') ? next.length : null);
      fit();
      return true;
    },
  };
  return writer;
}
