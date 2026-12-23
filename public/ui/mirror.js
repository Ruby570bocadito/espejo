// Two people, one drawing. "copy" is a number from 0 to 1: at 1 the reflection
// does exactly what Dani does, at 0 it has a mind of its own. Every number is a
// spring, so any pose can turn into any other.

import { REST, frame, person } from './person.js';

export const POSES = {
  // Dani
  calm: {},
  reading: { lookY: 0.5, nod: 0.5, smile: 0.4 },
  uneasy: { browL: 0.7, browR: 0.9, angleL: -13, angleR: 13, smile: -0.35, wide: 0.7, lookX: 0.8, lean: -0.5 },
  firm: { browL: -0.2, browR: -0.1, angleL: 7, angleR: -7, smile: 0.35, wide: 0.9, lean: 0.3, nod: 0.2 },
  relieved: { smile: 1, gap: 0.45, squint: 0.7, browL: 0.6, browR: 0.6, headY: -4 },
  caught: { browL: 1.1, browR: 1.1, angleL: -10, angleR: 10, open: 1.1, smile: -0.5, wide: 0.55, gap: 0.5, lean: -0.8 },
  // the reflection
  awake: { turn: 0, lookX: 0, lookY: 0, smile: 0.35, smirk: 0.5, open: 0.86, browL: 0.1, browR: 0.5 },
  spying: { turn: 0.75, lookX: 0.95, lookY: 0.3, lean: 0.9, headY: 4, smile: 0.4, smirk: 0.8, open: 0.8, squint: 0.35, browL: 0, browR: 0.5 },
  amused: { turn: 0.05, lookX: 0, lookY: 0.05, tilt: 5, smile: 0.7, smirk: 0.9, open: 0.72, squint: 0.35, browL: -0.1, browR: 0.9, angleR: 6 },
  shrug: { turn: 0.15, lookX: -0.5, lookY: -0.4, tilt: -9, shrug: 1, headY: 8, smile: -0.1, wide: 0.9, smirk: 0.4, browL: 1, browR: 1, open: 0.7 },
  hurt: { turn: 0.25, lookX: 0.1, lookY: 0.2, tilt: -4, lean: -0.7, smile: -0.7, wide: 0.75, gap: 0.12, browL: 0.7, browR: 0.6, angleL: -16, angleR: 16, squint: 0.3 },
  stuck: { turn: 0.35, lookX: 0.1, lookY: 0.7, nod: 0.8, headY: 7, smile: -0.35, wide: 0.7, open: 0.55, browL: 0.3, browR: 0.3, angleL: -9, angleR: 9 },
  // when it reads what you write: a raised eyebrow, a grin, and nothing to do
  perk: { turn: 0.3, lookX: 0.7, lookY: 0.1, lean: 0.3, headY: -7, tilt: 5, open: 1.08, smile: 0.25, smirk: 0.3, browL: 1.15, browR: 1.25, wide: 0.9 },
  grin: { turn: 0.12, lookX: 0.35, lookY: 0.1, lean: 0.5, headY: 9, tilt: 4, smile: 1.75, wide: 1.55, gap: 0.62, smirk: 0.3, open: 0.72, squint: 0.7, browL: 0.35, browR: 1, angleL: 7, angleR: -3 },
  watching: { turn: 0.35, lookX: 0.6, lookY: 0.1, smile: 0.2, smirk: 0.35, open: 0.9, browL: 0.15, browR: 0.35 },
  inside: { turn: 0, lookX: 0, lookY: 0.05, lean: 0.8, headY: 5, smile: 0.95, smirk: 0.4, open: 0.66, squint: 0.5, browL: -0.2, browR: -0.1, angleL: 6, angleR: -6 },
};

const SPRINGS = {
  shrug: [230, 17], lean: [120, 16], headX: [150, 15], headY: [190, 15], tilt: [150, 13], turn: [130, 17], nod: [190, 18],
  lookX: [260, 26], lookY: [260, 26], blink: [1500, 74], browL: [420, 24], browR: [420, 24],
};
const FACE = [480, 34];
const KEYS = Object.keys(REST);

const still = matchMedia('(prefers-reduced-motion: reduce)');

function partsOf(root) {
  const parts = {};
  for (const element of root.querySelectorAll('[data-p]')) parts[element.dataset.p] = element;
  return parts;
}

function actor() {
  const now = { ...REST };
  return { now, goal: { ...now }, speed: Object.fromEntries(KEYS.map((key) => [key, 0])), pose: 'calm' };
}

// On a phone there is only room for the reflection, and it copies nobody.
export function createMirror(left, right, badge = 'DANI') {
  if (left) left.innerHTML = person('you', badge);
  right.innerHTML = person('it', badge);
  const screens = [left && partsOf(left), partsOf(right)];
  const you = actor();
  const it = actor();
  const copy = { now: left ? 1 : 0, speed: 0, goal: left ? 1 : 0 };
  let look = [0, 0];
  let gaze = null; // where the reflection looks when it has something to read
  let talking = 0; // seconds of speech left
  let running = 0;
  let last = 0;

  const aim = () => {
    Object.assign(you.goal, REST, POSES[you.pose]);
    you.goal.lookX += look[0] * 0.45;
    you.goal.lookY += look[1] * 0.7;
    you.goal.turn += look[0] * 0.12;
    you.goal.nod += look[1] * 0.4;
    Object.assign(it.goal, REST, POSES[it.pose]);
    if (gaze) Object.assign(it.goal, { lookX: gaze[0], lookY: gaze[1], turn: it.goal.turn + gaze[0] * 0.18, nod: it.goal.nod + gaze[1] * 0.3 });
  };

  const write = () => {
    const mixed = {};
    for (const key of KEYS) mixed[key] = it.now[key] + (you.now[key] - it.now[key]) * copy.now;
    for (const [index, values] of [you.now, mixed].entries()) {
      if (!screens[index]) continue;
      for (const [name, attributes] of Object.entries(frame(values))) {
        for (const [attribute, value] of Object.entries(attributes)) screens[index][name].setAttribute(attribute, value);
      }
    }
  };

  const settle = (thing, key, goal, [pull, drag], dt) => {
    const speed = thing.speed[key] + (pull * (goal - thing.now[key]) - drag * thing.speed[key]) * dt;
    thing.speed[key] = speed;
    thing.now[key] += speed * dt;
    if (Math.abs(goal - thing.now[key]) > 0.002 || Math.abs(speed) > 0.01) return true;
    thing.now[key] = goal;
    thing.speed[key] = 0;
    return false;
  };

  // Two uneven beats, so the mouth never looks like a metronome.
  const talk = (dt) => {
    talking -= dt;
    const beat = Math.sin(talking * 21) * 0.6 + Math.sin(talking * 33 + 1) * 0.4;
    it.goal.gap = talking > 0 ? Math.max(0, beat) * 0.62 : (POSES[it.pose].gap ?? REST.gap);
    it.goal.nod = (POSES[it.pose].nod ?? REST.nod) + (talking > 0 ? Math.sin(talking * 5) * 0.12 : 0);
  };

  const step = (dt) => {
    let moving = talking > 0;
    if (moving) talk(dt);
    for (const one of [you, it]) for (const key of KEYS) moving = settle(one, key, one.goal[key], SPRINGS[key] ?? FACE, dt) || moving;
    const box = { now: { c: copy.now }, speed: { c: copy.speed } };
    moving = settle(box, 'c', copy.goal, [70, 17], dt) || moving;
    copy.now = box.now.c;
    copy.speed = box.speed.c;
    return moving;
  };

  const tick = (time) => {
    const dt = Math.min(0.05, last ? (time - last) / 1000 : 1 / 60);
    last = time;
    let moving = false;
    const slices = Math.ceil(dt / 0.006);
    for (let i = 0; i < slices; i += 1) moving = step(dt / slices) || moving;
    write();
    running = moving ? requestAnimationFrame(tick) : 0;
  };

  const go = () => {
    aim();
    if (still.matches || document.hidden) {
      for (const one of [you, it]) for (const key of KEYS) { one.now[key] = one.goal[key]; one.speed[key] = 0; }
      Object.assign(copy, { now: copy.goal, speed: 0 });
      write();
    } else if (!running) {
      last = 0;
      running = requestAnimationFrame(tick);
    }
  };

  // Dani blinks like anyone. The reflection only blinks when it is copying.
  const blink = () => {
    if (!still.matches && !document.hidden) {
      you.now.blink = 1;
      if (!running) go();
    }
    setTimeout(blink, 2600 + Math.random() * 3200);
  };
  setTimeout(blink, 1800);

  aim();
  write();
  return {
    you(pose) { you.pose = pose; go(); },
    it(pose) { it.pose = pose; go(); },
    copying(yes) { copy.goal = yes ? 1 : 0; go(); },
    look(x, y) { look = [x, y]; go(); },
    gaze(x, y) { gaze = x === null ? null : [x, y]; go(); },
    talk(seconds) { talking = still.matches ? 0 : seconds; go(); },
    poses: Object.keys(POSES),
  };
}
