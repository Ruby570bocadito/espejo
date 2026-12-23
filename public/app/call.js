// It rings. Your reflection says who it is being and what it wants, and you choose. The
// first answer to each call is the one that counts, and it is kept at once; after that you
// may look for the right one.

import { pickScenes } from '../engine/practice.js';
import { PUSH, SCENES } from '../learn/scenes.js';
import { RULES } from '../learn/more.js';
import { app, big, button, close, doors, face, fill, h1, make, open, p, phone, pick, plain, rulePaper, say, show, status, t, wait } from './screen.js';
import { hush, ring } from './sound.js';

const shuffled = (list) => list.map((one) => [Math.random(), one]).sort(([a], [b]) => a - b).map(([, one]) => one);
const HELD = ['stuck', 'hurt', 'shrug'];
// The smile that goes with each way of pushing.
const SMILE = { hurry: 'excuse', kindness: 'behalf', boss: 'sayso', routine: 'known', tired: 'feel' };

// round is null when you practise on your own: then nothing is sent. A round that was left
// halfway goes on where it was.
export function startCalls({ rules, round = null, after = null }) {
  const half = round ? phone.calls(round) : { scenes: pickScenes(SCENES, rules, phone.state.memory), answers: [] };
  const { scenes } = half;
  const answers = [...half.answers];
  const states = () => [...answers.map(({ kept }) => (kept ? 'kept' : 'ajar')), ...scenes.slice(answers.length).map((_, index) => (index ? '' : 'now'))];

  function ringing() {
    const stop = ring(phone.state.sound);
    const leave = () => { stop(); hush(); app.classList.remove('hush', 'in'); };
    open(() => {
      doors([]);
      show('ring', { where: t('pretend'), note: t('ringing'), below: [big(t('pickUp'), () => { stop(); next(answers.length); }), plain(t('notNow'), () => close())] });
      face.it('awake');
      say(t('who'));
    }, leave);
  }

  function next(index) {
    const scene = scenes[index];
    if (!scene) return finish();
    const options = shuffled(scene.answers);
    doors(states());
    say(pick(scene.says), index === 0 ? 'awake' : 'spying');
    app.classList.remove('in');
    const buttons = options.map((option) => button(pick(option.say), 'answer', (event) => answer(index, option, event.currentTarget)));
    show('call', { where: t('call', { n: index + 1, all: scenes.length }), below: [p(t('whatDo'), 'fine'), make('div', 'answers', ...buttons)] });
  }

  async function answer(index, option, pressed) {
    const scene = scenes[index];
    const first = answers.length === index;
    const trick = t('trick', { what: pick(PUSH[scene.push]) });
    if (first) {
      const one = { rule: scene.rule, scene: scene.id, kept: option.keeps };
      answers.push(one);
      phone.practised([one], round);
    }
    // It is already kept. What follows is only told slowly: everything stops, then the door, then its face.
    const list = pressed.parentElement;
    const left = async (ms) => { await wait(ms); return !list.isConnected; }; // somebody may go in the middle
    list.inert = true;
    pressed.classList.add('said');
    app.classList.add('hush');
    face.it('still');
    if (await left(option.keeps ? 120 : 200)) return;
    doors(states().map((state) => (state === 'now' ? '' : state)));
    if (option.keeps) navigator.vibrate?.(18);
    if (await left(option.keeps ? 180 : 140)) return;
    if (!option.keeps) { app.classList.add('in'); face.it(SMILE[scene.push]); navigator.vibrate?.([60, 60, 60]); if (await left(340)) return; }
    list.inert = false;
    app.classList.remove('hush');
    pressed.classList.remove('said');
    say(pick(option.back), option.keeps ? HELD[index % HELD.length] : null);
    if (option.keeps) {
      const last = index === scenes.length - 1;
      fill([h1(t(first ? 'kept' : 'theOne')), p(pick(option.proof)), p(trick, 'fine'), big(t(last ? 'hangUp' : 'nextCall'), () => next(index + 1))]);
      return;
    }
    const wrong = [...pressed.parentElement.children];
    pressed.disabled = true;
    fill([
      h1(t('slipped')), p(trick), rulePaper(scene.rule, RULES),
      big(t('again'), () => {
        app.classList.remove('in');
        say(pick(scene.says), 'amused');
        fill([p(t('whatDo'), 'fine'), make('div', 'answers', ...wrong)]);
      }),
      round ? p(t('firstCounts'), 'fine') : null,
    ]);
  }

  function finish() {
    app.classList.remove('in');
    const slips = answers.filter(({ kept }) => !kept).length;
    const told = status('fine');
    if (round) phone.finish(round, answers).catch(() => 'later').then((how) => { told.textContent = t({ sent: 'sent', sample: 'sample', gone: 'sentGone' }[how] ?? 'sentLater'); });
    else told.textContent = t('sentNothing');
    face.it(slips === 0 ? 'shrug' : 'amused');
    say(t(slips === 0 ? 'itEnd0' : 'itEnd1'));
    show('end', { where: t('pretend'), below: [
      h1(t(`end${slips}`)),
      make('ul', 'list', ...[...new Set(answers.map(({ rule }) => rule))].map((id) => make('li', '', ruleRow(id, answers.every(({ rule, kept }) => rule !== id || kept))))),
      told,
      after ? big(t('extraToday'), () => after()) : null,
      after ? plain(t('done'), () => close('today')) : big(t('done'), () => close()),
    ] });
  }

  if (answers.length === scenes.length) open(finish);
  else ringing();
}

// A rule and its door: shut if you kept it the last time, ajar if you did not.
export function ruleRow(id, kept, action = null) {
  const state = kept === undefined ? 'doorNew' : kept ? 'doorShut' : 'doorOpen';
  const door = make('ul', 'doors', make('li', kept === false ? 'ajar' : ''));
  door.setAttribute('aria-hidden', 'true');
  const words = make('span', '', pick(RULES[id].name), make('small', '', t(state)));
  if (!action) return make('div', 'rule', door, words);
  const row = button('', 'rule', action);
  row.replaceChildren(door, words);
  return row;
}
