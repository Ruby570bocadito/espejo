// What can be known about a sound without hearing it: there is none until somebody asks for it,
// each one ends, and nothing goes on once they have stopped listening.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// As much of the browser as it uses, and it remembers what it was told.
let desks = [];
let sources = [];
const dial = (value) => {
  let plan = [];
  const note = (kind) => (to, time) => { plan.push({ kind, to, time }); };
  return {
    get value() { return value; },
    get plan() { return plan; },
    // What it will be worth when everything planned has happened.
    get last() { return plan.at(-1)?.to ?? value; },
    setValueAtTime: note('set'), exponentialRampToValueAtTime: note('ramp'), setTargetAtTime: note('to'),
    cancelScheduledValues(from) { plan = plan.filter(({ time }) => time < from); },
  };
};
class Node {
  constructor(context, { gain = 1, frequency = 0 } = {}) { Object.assign(this, { context, gain: dial(gain), frequency: dial(frequency) }); }
  connect(next) { this.next = next; return next; }
}
class Source extends Node {
  constructor(...how) { super(...how); sources.push(this); }
  start(time = this.context.currentTime) { this.from = time; }
  stop(time) { this.to = time; }
}
Object.assign(globalThis, {
  AudioContext: class { constructor() { Object.assign(this, { currentTime: 0, sampleRate: 800, closed: false, destination: {} }); desks.push(this); } close() { this.closed = true; } },
  AudioBuffer: class { constructor({ length }) { this.data = new Float32Array(length); } getChannelData() { return this.data; } },
  GainNode: Node, BiquadFilterNode: Node, OscillatorNode: Source, AudioBufferSourceNode: Source,
});
const { SOUNDS, heard, hum, listen, makeHum, makeRub, play, rubbing } = await import('../public/ui/sound.js');
const moment = (ms) => new Promise((done) => { setTimeout(done, ms); });
const table = () => new Node({ currentTime: 0, sampleRate: 800 });

test('there is no sound, and nothing ready to make one, until somebody asks for it', () => {
  for (const name of Object.keys(SOUNDS)) play(name);
  hum(1);
  rubbing(1);
  assert.deepEqual([desks.length, sources.length, heard()], [0, 0, false]);
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const switches = page.match(/<button class="sound"[^>]*>/g);
  assert.equal(switches.length, 2, 'one for each width');
  for (const one of switches) assert.match(one, /aria-pressed="false"/);
});

test('whoever stops listening hears nothing else, and can start again', async () => {
  listen(true);
  listen(true);
  assert.deepEqual([desks.length, heard()], [1, true]);
  const before = sources.length;
  play('grin');
  assert.ok(sources.length > before);
  listen(false);
  assert.equal(heard(), false);
  const then = sources.length;
  play('grin');
  hum(1);
  assert.equal(sources.length, then);
  await moment(80);
  assert.equal(desks[0].closed, true);
  listen(true);
  assert.deepEqual([desks.length, desks[1].closed], [2, false]);
  listen(false);
  await moment(80);
});

test('each one is short, and ends by itself', () => {
  for (const [name, make] of Object.entries(SOUNDS)) {
    sources = [];
    make(table());
    assert.ok(sources.length > 0, name);
    for (const { from, to } of sources) assert.ok(to > from && to < 0.4, `${name}: from ${from} to ${to}`);
  }
});

test('the hum goes on only while somebody writes, and stops dead before the smile', () => {
  const out = table();
  sources = [];
  const set = makeHum(out);
  const level = sources[0].next.next.next.gain;
  set(0.3);
  const [now, later] = level.plan;
  assert.ok(now.to > 0 && now.time === 0);
  assert.ok(later.to === 0 && later.time > 1, 'whoever stops to think does it in silence');
  out.context.currentTime = 0.1;
  set(0.6);
  assert.ok(level.plan.at(-2).to > now.to, 'it grows');
  out.context.currentTime = 0.2;
  set(0);
  assert.deepEqual([level.last, level.plan.at(-1).time], [0, 0.2]);
});

test('the cloth is as loud as the hand is quick, and a hand that stops says nothing', () => {
  const out = table();
  sources = [];
  const set = makeRub(out);
  const level = sources[0].next.next.gain;
  const loud = (speed) => { set(speed); return level.plan.at(-2).to; };
  assert.ok(loud(1) > loud(0.2));
  assert.equal(loud(-1), loud(1), 'to one side and to the other');
  assert.equal(loud(50), loud(9), 'and never louder than that');
  assert.equal(level.last, 0);
  assert.ok(level.plan.at(-1).time < 0.2);
});
