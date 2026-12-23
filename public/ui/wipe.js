// A cloth on its desk, to wipe the smile off its face. Whoever presses a repair sees the cloth
// do it by itself; whoever takes it, with a finger or the mouse, does it by hand. The smile stays
// on the cloth, and the cloth goes on a washing line with the others. All of it is a picture: the
// button does the same and the faces at the top say how many are left.

import { make, still, wait } from './dom.js';
import { POSES } from './mirror.js';
import { REST, frame } from './person.js';
import { play, rubbing } from './sound.js';

const FULL = 1.5; // how far to rub: this many times across the place
const CLOTH = '<svg viewBox="0 0 72 56"><path class="linen" d="M7 13C19 6 30 11 40 8C51 5 62 7 67 14C69 27 63 39 66 48C54 54 44 47 33 51C22 55 12 49 5 52C2 39 9 28 7 13Z"/><path class="fold" d="M57 13C54 24 58 35 54 46M16 14C13 23 16 31 12 40"/><g class="print" transform="translate(36 25) scale(0.62)"><path class="lips"/><path class="gums"/></g></svg>';

// The very smile that was on its face.
function print(cloth, shape) {
  const { mouth, teeth } = frame({ ...REST, ...POSES[shape] });
  cloth.querySelector('.lips').setAttribute('d', mouth.d);
  cloth.querySelector('.gums').setAttribute('d', teeth.d);
}
const makeCloth = (tag) => { const node = make(tag, 'cloth'); node.innerHTML = CLOTH; return node; };

export function createWipe(night, who, { all, ready, rub, leave, done }) {
  const place = make('div', 'rub');
  const cloth = makeCloth('div');
  const line = make('ul', 'wash', ...Array.from({ length: all }, () => makeCloth('li')));
  // Where each one hangs once the last four are there too.
  [1, 3, 4, 6, 7, 9, 10, 12, 2, 5, 8, 11].forEach((at, index) => line.children[index]?.style.setProperty('--at', String(at)));
  for (const node of [place, cloth, line]) node.setAttribute('aria-hidden', 'true');
  who.append(place);
  night.append(line, cloth);
  let last = null; // where the hand was
  let gone = 0; // how much of the smile is off, from 0 to 1

  // It is as loud as it is quick.
  let was = 0;
  let when = 0;
  const sound = (x) => {
    const now = performance.now();
    if (now - when < 200) rubbing((x - was) / Math.max(4, now - when));
    was = x;
    when = now;
  };

  // With its middle over a point of the window, or back on the desk.
  const to = (x, y, turn = 0, size = 1) => {
    const box = night.getBoundingClientRect();
    cloth.style.transform = `translate(${x - box.left - cloth.offsetLeft - cloth.offsetWidth / 2}px, ${y - box.top - cloth.offsetTop - cloth.offsetHeight / 2}px) rotate(${turn}deg) scale(${size})`;
  };
  const rest = () => { cloth.classList.remove('held'); cloth.style.transform = ''; };
  const stain = (much) => cloth.style.setProperty('--print', String(much));

  for (const part of [place, cloth]) {
    part.addEventListener('pointerdown', (event) => {
      if (!ready() || event.button > 0) return;
      event.preventDefault();
      part.setPointerCapture(event.pointerId);
      last = event.clientX;
      gone = 0;
      cloth.classList.add('held');
      to(event.clientX, event.clientY);
    });
    part.addEventListener('pointermove', (event) => {
      if (last === null) return;
      const step = event.clientX - last;
      const box = place.getBoundingClientRect();
      last = event.clientX;
      to(event.clientX, event.clientY, step * 0.8);
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) return;
      gone = Math.min(1, gone + Math.abs(step) / box.width / FULL);
      stain(gone);
      sound(event.clientX);
      rub(gone, Math.max(-1, Math.min(1, step / 14)));
      if (gone === 1) { last = null; rest(); done(); }
    });
    for (const end of ['pointerup', 'pointercancel']) part.addEventListener(end, () => {
      if (last === null) return;
      last = null;
      rest();
      stain(0);
      if (gone > 0) leave();
    });
  }

  return {
    clean(shape) { cloth.classList.remove('gone'); rest(); stain(0); print(cloth, shape); },
    // By itself, at the pace the old words go. The last rule has four faces to wipe.
    alone(much, face = who) {
      stain(much);
      if (still.matches) return;
      const { left, top, width, height } = face.querySelector('[data-p="mouth"]').getBoundingClientRect();
      cloth.classList.add('held');
      const x = left + width / 2 + Math.sin(much * Math.PI * 3) * Math.max(width, 40) * 0.42;
      to(x, top + height / 2, Math.cos(much * Math.PI * 3) * 9);
      sound(x);
      if (much === 1) rest();
    },
    // On the line, next to the others.
    async hang(index, shape) {
      const node = line.children[index];
      if (node.classList.contains('hung')) return;
      for (const one of [node, cloth]) print(one, shape);
      stain(1);
      line.classList.add('any');
      const box = node.getBoundingClientRect();
      if (!box.width) return void node.classList.add('hung'); // no room for the line on a phone until the end
      cloth.classList.add('flies');
      to(box.left + box.width / 2, box.top + box.height / 2, 0, box.width / cloth.offsetWidth);
      await wait(460);
      play('peg');
      node.classList.add('hung');
      cloth.classList.add('gone');
      cloth.classList.remove('flies');
      stain(0);
      rest();
    },
    // Somebody has let it in again.
    take(index) { line.children[index].classList.remove('hung'); },
    wave() { [...line.children].forEach((node, index) => node.style.setProperty('--turn', String(index))); line.classList.add('wave'); },
  };
}
