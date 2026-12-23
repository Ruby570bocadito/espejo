// What it sounds like. Every sound is made here, in code, and there is none until somebody asks.
// Low is the room, glass is the reflection, wood is a door or a peg.

let desk = null;
const noises = new WeakMap();

function noise(at) {
  if (!noises.has(at)) {
    const data = new AudioBuffer({ length: at.sampleRate, sampleRate: at.sampleRate });
    data.getChannelData(0).forEach((_, index, list) => { list[index] = Math.random() * 2 - 1; });
    noises.set(at, data);
  }
  return new AudioBufferSourceNode(at, { buffer: noises.get(at), loop: true });
}

// One strike: it starts at once and dies away in "long" seconds.
function strike(out, { from, to = from, loud, long, type = 'sine', wait = 0, filter = null, q = 0.7 }) {
  const { context: at } = out;
  const start = at.currentTime + wait;
  const source = from ? new OscillatorNode(at, { type, frequency: from }) : noise(at);
  if (from && to !== from) source.frequency.exponentialRampToValueAtTime(to, start + long);
  const gain = new GainNode(at, { gain: 0 });
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
  if (filter) source.connect(new BiquadFilterNode(at, { type: filter[0], frequency: filter[1], Q: q })).connect(gain); else source.connect(gain);
  gain.connect(out);
  source.start(start);
  source.stop(start + long + 0.02);
}

const glass = (out, wait) => {
  for (const [from, loud, long] of [[2090, 0.07, 0.11], [3410, 0.035, 0.07], [5230, 0.016, 0.045]]) strike(out, { from, loud, long, wait });
  strike(out, { loud: 0.05, long: 0.012, wait, filter: ['highpass', 3000] });
};

export const SOUNDS = {
  // It is not sure: one tap.
  maybe(out) { glass(out, 0); },
  // It taps on the glass, twice, and comes closer.
  grin(out) { glass(out, 0); glass(out, 0.13); strike(out, { from: 132, to: 60, loud: 0.2, long: 0.26, wait: 0.02 }); },
  // The door shuts, and the latch after it.
  shut(out) {
    strike(out, { from: 118, to: 68, loud: 0.24, long: 0.14 });
    strike(out, { loud: 0.2, long: 0.06, filter: ['lowpass', 520] });
    strike(out, { loud: 0.05, long: 0.014, wait: 0.034, filter: ['highpass', 2600] });
  },
  // It pushes the door and the door holds.
  holds(out) { for (const wait of [0, 0.085]) strike(out, { loud: 0.14, long: 0.045, wait, filter: ['lowpass', 420] }); SOUNDS.shut(out); },
  peg(out) { strike(out, { from: 1240, type: 'triangle', loud: 0.09, long: 0.035 }); strike(out, { from: 2480, type: 'triangle', loud: 0.04, long: 0.018, wait: 0.012 }); },
  // One of the four has a way in: the glass breaks once more.
  crack(out) {
    glass(out, 0);
    for (const [wait, loud] of [[0.004, 0.13], [0.031, 0.06], [0.052, 0.085], [0.088, 0.04], [0.137, 0.022]]) strike(out, { loud, long: 0.018, wait, filter: ['highpass', 2400] });
  },
  // One more answer has arrived: a little higher each time, up to an octave.
  tick(out, count = 0) { strike(out, { from: 880 * 2 ** (Math.min(count, 12) / 12), type: 'triangle', loud: 0.05, long: 0.05 }); },
};

// The hum under a sentence that is still open. It grows while the sentence does, and stops dead before
// it smiles. The low tones are for headphones; a small loudspeaker can only play the last one.
export function makeHum(out) {
  const { context: at } = out;
  const loud = new GainNode(at, { gain: 0 });
  const soft = new BiquadFilterNode(at, { type: 'lowpass', frequency: 640, Q: 0.4 });
  for (const [frequency, part] of [[98, 1], [98.7, 1], [147, 1], [392.5, 0.5]]) {
    const tone = new OscillatorNode(at, { type: 'triangle', frequency });
    tone.connect(new GainNode(at, { gain: part })).connect(soft);
    tone.start();
  }
  soft.connect(loud).connect(out);
  return (much) => {
    const now = at.currentTime;
    loud.gain.cancelScheduledValues(now);
    loud.gain.setTargetAtTime(much * 0.055, now, much ? 0.09 : 0.01);
    if (much) loud.gain.setTargetAtTime(0, now + 1.6, 0.7); // whoever stops to think does it in silence
  };
}

// The cloth: as loud as the hand is quick.
export function makeRub(out) {
  const { context: at } = out;
  const loud = new GainNode(at, { gain: 0 });
  const cloth = new BiquadFilterNode(at, { type: 'bandpass', frequency: 1500, Q: 0.8 });
  const source = noise(at);
  source.connect(cloth).connect(loud).connect(out);
  source.start();
  // speed: pixels in a millisecond, and its sign says which way. A hand that stops says nothing.
  return (speed) => {
    const now = at.currentTime;
    loud.gain.cancelScheduledValues(now);
    loud.gain.setTargetAtTime(Math.min(0.11, Math.abs(speed) * 0.07), now, 0.02);
    loud.gain.setTargetAtTime(0, now + 0.07, 0.025);
    cloth.frequency.setTargetAtTime(speed > 0 ? 1750 : 1350, now, 0.03);
  };
}

export const heard = () => desk !== null;
// From a click, or the browser would not let it.
export function listen(yes) {
  if (yes === heard()) return;
  if (!yes) {
    const { out } = desk;
    desk = null;
    out.gain.setTargetAtTime(0, out.context.currentTime, 0.006); // cut short it would click
    setTimeout(() => out.context.close(), 40);
    return;
  }
  const at = new AudioContext();
  const out = new GainNode(at, { gain: 1.4 });
  out.connect(at.destination);
  desk = { out, hum: makeHum(out), rub: makeRub(out) };
}
export const play = (name, value) => { if (desk) SOUNDS[name](desk.out, value); };
export const hum = (much) => desk?.hum(much);
export const rubbing = (speed) => desk?.rub(speed);
