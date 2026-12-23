// The stage both games are played on: the two halves, the reflection's voice, the
// count of ways in, and the line to the server.

import { $, drawDoors, make, plural, speakingTime, spoken, still } from './dom.js';
import { createMirror } from './mirror.js';

export * from './dom.js';
export const stage = document.querySelector('.stage');
const ghost = $('ghost');

// Whether a model answers behind this copy of the page, and its name.
export const live = { on: false, model: 'The model' };
export const asPost = (job) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(job) });

// The live answer comes line by line, while it is still being written.
export async function* askLive(job, signal) {
  const response = await fetch('api/live', { ...asPost(job), signal });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? 'no answer');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const lines = (rest + value).split('\n');
    rest = lines.pop();
    for (const line of lines) {
      const event = JSON.parse(line);
      if (event.error) throw new Error(event.error);
      yield event;
    }
  }
}

export const mirror = createMirror($('dani'), $('reflection'));

// Goes up with every new game or page, so that an old answer cannot land in a new one.
let run = 0;
export function newRun() {
  run += 1;
  const mine = run;
  return () => mine !== run;
}

export function setPhase(phase) {
  stage.dataset.phase = phase;
}

// The other half holds a flipped copy of yours, for as long as it copies you.
export function reflectText() {
  const copy = $('mine').cloneNode(true);
  copy.removeAttribute('id');
  for (const node of copy.querySelectorAll('[id]')) node.removeAttribute('id');
  $('copy').replaceChildren(copy);
}

export function showCount(ways) {
  $('count').textContent = String(ways);
  $('unit').textContent = plural(ways);
  $('count').parentElement.classList.toggle('none', ways === 0);
  drawDoors($('doors'), ways);
}

// A note from the page appears at once. The reflection's own words come one by one,
// and its mouth moves until the last of them is out.
export function say(text, isNote = false) {
  $('line').classList.toggle('note', isNote);
  if (isNote) {
    $('line').textContent = text;
    return 0;
  }
  $('line').replaceChildren(...spoken(text));
  const ms = speakingTime(text);
  mirror.talk(ms / 1000 + 0.15);
  return ms;
}

// A plan reaches the screen as a feed: its line, each step, then the whole thing.
// A recording has the pieces all at once; the model writes them as you watch.
// Reading starts straight away, even if nobody is looking at the feed yet.
export function feed(write) {
  const pieces = [];
  let over = false;
  let wake = () => {};
  const add = (piece) => { pieces.push(piece); wake(); };
  write(add).finally(() => { over = true; wake(); });
  return {
    async* [Symbol.asyncIterator]() {
      for (let index = 0; ;) {
        if (index < pieces.length) yield pieces[index++];
        else if (over) return;
        else await new Promise((done) => { wake = done; });
      }
    },
  };
}

// The cursor that used to copy yours now goes where it wants.
export function sendGhost(target) {
  if (!target) return ghost.classList.remove('here');
  const box = stage.getBoundingClientRect();
  const place = target.getClientRects()[0];
  ghost.classList.add('here', 'flying');
  ghost.style.transform = `translate(${place.left - box.left + 16}px, ${place.bottom - box.top - 6}px) scaleX(-1)`;
}

export const less = (number) => make('span', 'less', make('b', '', `−${number}`), plural(number));

export function slideFrom(node, from, ms = 620) {
  if (still.matches) return;
  const to = node.getBoundingClientRect();
  node.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' });
}


export function followPointer() {
  const clamp = (value) => Math.max(-1, Math.min(1, value));
  stage.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const box = stage.getBoundingClientRect();
    const face = $('dani').getBoundingClientRect();
    mirror.look(clamp((event.clientX - face.left - face.width * 0.55) / 480), clamp((event.clientY - face.top - face.height * 0.42) / 380));
    if (stage.classList.contains('awake')) return;
    const x = event.clientX - box.left;
    ghost.classList.remove('flying');
    ghost.classList.toggle('here', x < box.width / 2);
    ghost.style.transform = `translate(${box.width - x}px, ${event.clientY - box.top}px) scaleX(-1)`;
  });
  stage.addEventListener('pointerleave', () => {
    if (!stage.classList.contains('awake')) sendGhost(null);
  });
}
