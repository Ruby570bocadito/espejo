// It rings. Your reflection says who it is being and what it wants, and you choose. The
// first answer to each call is the one that counts, and it is kept at once; after that you
// may look for the right one.

import { RULES } from '../learn/more.js';
import { isOwn } from '../learn/own.js';
import { PUSH } from '../learn/scenes.js';
import { ending } from './ending.js';
import { app, big, button, close, doors, face, fill, h1, make, open, p, phone, pick, plain, rulePaper, say, show, status, t, titleOf, wait } from './screen.js';
import { hush, ring } from './sound.js';

const shuffled = (list) => list.map((one) => [Math.random(), one]).sort(([a], [b]) => a - b).map(([, one]) => one);
const HELD = ['stuck', 'hurt', 'shrug'];
// The smile that goes with each way of pushing.
const SMILE = { hurry: 'excuse', kindness: 'behalf', boss: 'sayso', routine: 'known', tired: 'feel' };

// There are two kinds of call, and both are told with the same names. This is one of our own
// scenes; ending.js is one of the company's own rules, on paper.
function told({ push, rule, says }) {
  const trick = t('trick', { what: pick(PUSH[push]) });
  return {
    screen: 'call', top: p(t('whatDo'), 'fine'),
    asks: () => pick(says),
    choice: (option) => pick(option.say),
    put: () => 0, mark() {},
    smile: () => SMILE[push],
    back: ({ back }) => pick(back),
    tells: ({ keeps, proof }) => (keeps ? [p(pick(proof)), p(trick, 'fine')] : [p(trick), rulePaper(rule, RULES)]),
  };
}
// The texts of the company may go from this phone at any moment, and their names with them.
export const isHere = ({ rule }) => !isOwn(rule) || Boolean(phone.state.team?.pack.own?.[rule]);

// round is null when you practise on your own: then nothing is sent. A round that was left
// halfway goes on where it was. Whoever comes in from a link goes back to where it was.
export function startCalls({ rules, round = null, after = null, fromLink = false }) {
  const { scenes, answers: before } = round ? phone.calls(round) : phone.practice(rules);
  const answers = [...before];
  const states = () => [...answers.map(({ kept }) => (kept ? 'kept' : 'ajar')), ...scenes.slice(answers.length).map((_, index) => (index ? '' : 'now'))];

  function ringing() {
    const stop = ring(phone.state.sound);
    const leave = () => { stop(); hush(); app.classList.remove('hush', 'in'); };
    open(() => {
      doors([]);
      show('ring', { where: t('pretend'), note: t('ringing'), below: [big(t('pickUp'), () => { stop(); next(answers.length); }), plain(t('notNow'), () => close())] });
      face.it('awake');
      say(t('who'));
    }, leave, !fromLink);
  }

  function next(index) {
    while (scenes[index] && !isHere(scenes[index])) scenes.splice(index, 1);
    const scene = scenes[index];
    if (!scene) return finish();
    const way = (isOwn(scene.rule) ? ending : told)(scene, index > 0 && isOwn(scenes[index - 1].rule));
    doors(states());
    say(way.asks(), index === 0 ? 'awake' : 'spying');
    app.classList.remove('in');
    const list = make('div', 'answers', ...shuffled(scene.answers).map((option) => button(way.choice(option), 'answer', (event) => answer(index, way, option, event.currentTarget))));
    list.setAttribute('role', 'group');
    list.setAttribute('aria-labelledby', 'line');
    show(way.screen, { where: t('call', { n: index + 1, all: scenes.length }), below: [way.top, list] });
  }

  async function answer(index, way, option, pressed) {
    const scene = scenes[index];
    const first = answers.length === index;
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
    if (await left(Math.max(option.keeps ? 120 : 200, way.put(option)))) return;
    way.mark();
    doors(states().map((state) => (state === 'now' ? '' : state)));
    if (option.keeps) navigator.vibrate?.(18);
    if (await left(option.keeps ? 180 : 140)) return;
    if (!option.keeps) { app.classList.add('in'); face.it(way.smile(option)); navigator.vibrate?.([60, 60, 60]); if (await left(340)) return; }
    list.inert = false;
    app.classList.remove('hush');
    pressed.classList.remove('said');
    say(way.back(option, first), option.keeps ? HELD[index % HELD.length] : null);
    if (option.keeps) {
      const last = index === scenes.length - 1;
      fill([way.stays, h1(t(first ? 'kept' : 'theOne')), ...way.tells(option), big(t(last ? 'hangUp' : 'nextCall'), () => next(index + 1)), way.more]);
      return;
    }
    pressed.disabled = true;
    fill([
      way.stays, h1(t('slipped')), ...way.tells(option),
      big(t('again'), () => {
        app.classList.remove('in');
        say(way.asks(), 'amused');
        fill([way.top, list]);
      }),
      way.more, round ? p(t('firstCounts'), 'fine') : null,
    ]);
  }

  function finish() {
    app.classList.remove('in');
    const slips = answers.filter(({ kept }) => !kept).length;
    const told = status('fine');
    if (round) phone.finish(round, answers).catch(() => 'later').then((how) => { told.textContent = t({ sent: 'sent', sample: 'sample', nothing: 'sentNothing', few: 'sentFew', gone: 'sentGone' }[how] ?? 'sentLater'); });
    else told.textContent = t('sentNothing');
    face.it(slips === 0 ? 'shrug' : 'amused');
    say(t(slips === 0 ? 'itEnd0' : 'itEnd1'));
    show('end', { where: t('pretend'), below: [
      h1(t(`end${slips}`)),
      make('ul', 'list', ...[...new Set(answers.filter(isHere).map(({ rule }) => rule))].map((id) => make('li', '', ruleRow(id, answers.every(({ rule, kept }) => rule !== id || kept))))),
      told,
      after ? big(t('extraToday'), () => after()) : null,
      (after ? plain : big)(t(fromLink ? 'seeRest' : 'done'), () => close((after || fromLink) && 'today')),
    ] });
  }

  if (answers.length === scenes.length) open(finish, null, !fromLink);
  else ringing();
}

// A rule and its door: shut if you kept it the last time, ajar if you did not. If the company
// has changed its words since then, it says so.
export function ruleRow(id, kept, action = null) {
  const state = phone.news(id).length > 0 ? 'doorChanged' : kept === undefined ? 'doorNew' : kept ? 'doorShut' : 'doorOpen';
  const door = make('ul', 'doors', make('li', kept === false ? 'ajar' : ''));
  door.setAttribute('aria-hidden', 'true');
  const words = make('span', '', isOwn(id) ? titleOf(id) : pick(RULES[id].name), make('small', '', t(state)));
  if (!action) return make('div', 'rule', door, words);
  const row = button('', 'rule', action);
  row.replaceChildren(door, words);
  return row;
}
