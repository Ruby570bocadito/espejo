// One person's game. It asks for a plan (recorded or live), lets the referee check it,
// shows it, and closes a step when you answer. Every number on screen is computed here,
// in your browser, by engine/graph.js.

import { moveById, waysIn, smallestSets } from './engine/graph.js';
import { checkClues, checkPlan, locate, planByCode } from './engine/referee.js';
import { icon } from './ui/icons.js';
import { $, asPost, askLive, button, capital, feed, getJson, inWords, less, live, make, mirror, newRun, reflectText, say, sendGhost, setPhase, showCount, slideFrom, stage, still, wait } from './ui/stage.js';

const [scenario, recording] = await Promise.all([getJson('scenarios/dani.json'), getJson('recordings/dani.json')]);
/* ---- the state of one game ---- */

const newGame = (post, isLive = false) => ({ post, live: isLive, clues: [], habits: [], closed: [], said: [] });
const typesOf = (game) => game.clues.map((clue) => clue.type);
const waysOf = (game, habits = game.habits) => waysIn(scenario, { clues: typesOf(game), habits }).length;

async function readPost(game) {
  const ask = () => getJson('api/live', asPost({ job: 'read', post: game.post }));
  const known = game.post === recording.post ? recording : null;
  const { clues } = game.live ? await ask().catch((error) => { if (known) return known; throw error; }) : known;
  return checkClues(scenario, game.post, clues).kept.sort((a, b) => a.start - b.start);
}

// Live if it can be, recorded if it was, and worked out by code if all else fails:
// a game never stops halfway. Recorded or live, every plan is checked again here.
const planFor = ({ post: text, live: isLive, clues, habits, said }) => feed(async (add) => {
  const state = { post: text, clues: clues.map((clue) => clue.type), habits };
  const started = performance.now();
  if (isLive) {
    try {
      for await (const piece of askLive({ job: 'plan', post: text, clues, habits, said })) {
        if (!piece.plan) add(piece);
        else if (checkPlan(scenario, state, piece.plan).ok) return add({ ...piece, by: 'model', seconds: (performance.now() - started) / 1000 });
      }
    } catch { /* the game goes on without it */ }
    add({ again: true });
  }
  const saved = text === recording.post && clues.length === recording.clues.length ? recording.nodes[habits.join('>')] : null;
  const plan = saved && checkPlan(scenario, state, saved).ok ? saved : planByCode(scenario, state);
  add({ line: plan.line });
  for (const step of plan.steps) add({ step });
  add({ plan, by: plan === saved ? 'recording' : 'code' });
});

/* ---- what the screen shows ---- */

// Paint the post with the phrases that matter marked. Phrases that overlap
// share one mark.
function markPost(post, ranges) {
  const merged = [];
  for (const range of ranges.toSorted((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && range.start < last.end) {
      last.end = Math.max(last.end, range.end);
      last.of.push(range.of);
    } else merged.push({ ...range, of: [range.of] });
  }
  const parts = [];
  let at = 0;
  for (const { start, end, of } of merged) {
    const mark = make('mark', '', post.slice(start, end));
    mark.dataset.of = of.join(' ');
    parts.push(post.slice(at, start), mark);
    at = end;
  }
  $('post').replaceChildren(...parts, post.slice(at));
}

const markOf = (id) => [...$('post').querySelectorAll('mark')].find((mark) => mark.dataset.of.split(' ').includes(String(id)));

async function light(id, pause) {
  const mark = markOf(id);
  if (!mark) return;
  sendGhost(mark);
  await wait(pause);
  mark.classList.add('lit');
}

function sourceNote({ by, seconds }) {
  const checked = 'Our code checked every step and counted the ways in.';
  if (by === 'model') return `Written live by ${live.model} in ${seconds.toFixed(1)} seconds. ${checked}`;
  if (by === 'code') return `${live.on ? `${live.model} had nothing we could show, so our` : 'Our'} own code picked this way in.`;
  const day = new Date(recording.recordedOn).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return `Words by ${recording.modelName}, recorded on ${day}: ${inWords(recording.takes)} takes, one kept, nothing rewritten. ${checked}`;
}

const ASKS = [
  ['Stop it at one step.', 'Your answer becomes a habit, and it stays.'],
  ['Stop it again.', 'You have two answers left.'],
  ['Last answer.', 'After this one it comes in, if it still can.'],
];

function stepRow(step, index, onAnswer) {
  const move = moveById(scenario, step.move);
  const habit = scenario.habits[move.habit];
  const words = make('p', '', step.quote ? make('q', '', step.quote) : null, step.quote ? ' ' : null, step.thought);
  const row = make('li', 'step', icon(move.channel), make('div', '', make('h3', '', move.title), words));
  if (onAnswer) {
    row.append(habit ? button(habit.answer, 'answer', (event) => onAnswer(move.habit, row, event.currentTarget)) : make('p', 'late', 'Too late to stop it here.'));
  }
  // Not while it is still talking: the pointer may just be resting there.
  const point = (on) => {
    if (on && row.parentElement?.classList.contains('coming')) return;
    const mark = markOf(index);
    stage.classList.toggle('pointing', on && Boolean(mark));
    mark?.classList.toggle('on', on);
  };
  row.addEventListener('pointerenter', () => point(true));
  row.addEventListener('pointerleave', () => point(false));
  row.addEventListener('focusin', () => point(true));
  row.addEventListener('focusout', () => point(false));
  return row;
}

// Where the quotes of these steps sit in the post, each tagged with its step.
const quoted = (game, steps) => steps.flatMap((step, index) => {
  const place = step.quote ? locate(game.post, step.quote) : null;
  return place ? [{ ...place, of: index }] : [];
});

function showHabits(game) {
  const slots = Array.from({ length: scenario.budget }, (_, index) => {
    const habit = scenario.habits[game.habits[index]];
    if (!habit) return make('li', 'slot');
    return make('li', 'slot full', make('h3', '', habit.short), make('p', '', habit.text), less(game.closed[index]));
  });
  $('habits').replaceChildren(make('h2', '', make('b', '', 'Your habits.'), ' Three at most. Nobody keeps twenty at midnight.'), make('ol', 'slots', ...slots));
}

/* ---- the game itself ---- */

async function begin(game, { quick = false } = {}) {
  const gone = newRun();
  const reading = readPost(game);
  reading.catch(() => {});

  // It stops copying you.
  stage.classList.add('awake');
  mirror.copying(false);
  mirror.it('awake');
  mirror.you('uneasy');
  sendGhost(null);
  setPhase('waking');
  await wait(quick ? 0 : 1300);
  if (gone()) return;

  const before = $('mine').querySelector('.post').getBoundingClientRect();
  markPost(game.post, []);
  $('plan').replaceChildren();
  $('source').textContent = '';
  $('result').hidden = true;
  $('write').hidden = true;
  $('mine').querySelector('.post').hidden = false;
  $('theirs').hidden = false;
  $('habits').hidden = false;
  $('source').hidden = false;
  showHabits(game);
  showCount(waysOf(game));
  say(game.live ? 'Reading your post.' : 'Before it reads a word:', true);
  setPhase('reading');
  scrollTo({ top: 0, behavior: 'instant' });
  if (before.width) slideFrom($('mine').querySelector('.post'), before, 760);
  $('plan').focus({ preventScroll: true });
  mirror.it('spying');

  try {
    const clues = await reading;
    if (gone()) return;
    markPost(game.post, clues.map(({ type, start, end }) => ({ start, end, of: type })));
    const planning = planFor({ ...game, clues });
    if (quick) game.clues = clues;
    else {
      await wait(1100);
      // Every clue you gave away opens more ways in.
      for (const clue of clues) {
        await light(clue.type, 380);
        if (gone()) return;
        game.clues.push(clue);
        say(scenario.told[clue.type], true);
        showCount(waysOf(game));
        await wait(1250);
        if (gone()) return;
      }
      if (clues.length === 0) {
        say('Your post gives nothing away. It still has the phone.', true);
        await wait(1800);
      }
    }
    game.start = waysOf(game);
    showCount(game.start);
    if (!gone()) await present(game, planning, gone);
  } catch (error) {
    if (!gone()) fail(game, error);
  }
}

// It thinks out loud: its line, then the steps, one after another, each lighting up
// the words it leans on. You can answer once the whole plan has been checked.
async function present(game, coming, gone) {
  const ways = waysOf(game);
  const last = game.habits.length === scenario.budget;
  const list = make('ol', 'steps coming');
  const [bold, rest] = ASKS[Math.min(game.habits.length, ASKS.length - 1)];
  const steps = [];
  let whole = null;

  for await (const piece of coming) {
    if (gone()) return;
    if (piece.line) {
      stage.classList.remove('landing');
      if (ways > 0) mirror.it(ways > 6 ? 'amused' : 'awake');
      const ms = say(piece.line);
      if (ways > 0 && !last) {
        setPhase('play');
        mirror.you('uneasy');
        $('plan').replaceChildren(make('p', 'ask', make('b', '', bold), ` ${rest}`), list);
      }
      await wait(Math.min(ms, 900));
    } else if (piece.step) {
      steps.push(piece.step);
      if (last) continue;
      list.append(stepRow(piece.step, steps.length - 1, (habit, row, from) => answer(game, habit, row, from, gone)));
      const before = steps.length - 1;
      markPost(game.post, quoted(game, steps));
      for (let index = 0; index < before; index += 1) markOf(index)?.classList.add('lit');
      await light(before, 240);
      await wait(180);
    } else if (piece.again) {
      steps.length = 0;
      list.replaceChildren();
      if (!last) markPost(game.post, []);
      say('Our code sent that plan back. It is writing another.', true);
      await wait(700);
    } else if (piece.plan) whole = piece;
  }
  if (gone() || !whole) return;

  game.said.push(whole.plan.line);
  game.plan = whole.plan;
  $('source').textContent = sourceNote(whole);
  if (ways === 0) {
    await wait(2600);
    if (!gone()) finish(game);
    return;
  }
  if (last) {
    await wait(1500);
    if (!gone()) finish(game);
    return;
  }
  list.classList.remove('coming');
  $('plan').focus({ preventScroll: true });
  await wait(500);
  if (!gone() && game.plan === whole.plan) sendGhost(null);
}

async function answer(game, habit, row, from, gone) {
  const start = from.getBoundingClientRect();
  const before = waysOf(game);
  game.habits.push(habit);
  const after = waysOf(game);
  game.closed.push(before - after);
  game.plan = null;

  // The step is cut, and your answer lands with your habits.
  for (const other of $('plan').querySelectorAll('button')) other.disabled = true;
  row.classList.add('cut');
  row.parentElement.classList.add('gone');
  stage.classList.remove('pointing');
  for (const mark of $('post').querySelectorAll('mark')) mark.classList.remove('lit', 'on');
  sendGhost(null);
  showHabits(game);
  stage.classList.add('landing');
  slideFrom($('habits').querySelectorAll('.slot')[game.habits.length - 1], start);
  showCount(after);
  scrollTo({ top: 0, behavior: still.matches ? 'instant' : 'smooth' });
  mirror.you('firm');
  mirror.it(after === 0 ? 'stuck' : (before - after) / before >= 0.4 ? 'hurt' : 'shrug');
  $('source').textContent = '';
  const coming = planFor(game);
  await wait(640);
  if (gone()) return;
  // Silence would look like a crash: if the next words are not here yet, say so.
  let heard = false;
  const patience = setTimeout(() => { if (!heard && !gone()) say('Looking for another way.', true); }, 380);
  const listening = (async function* () { for await (const piece of coming) { heard = true; yield piece; } }());
  try {
    await present(game, listening, gone);
  } finally {
    clearTimeout(patience);
  }
}

// The fewest of your own answers that are enough on their own.
function enough(game) {
  const { habits } = game;
  let best = habits;
  for (let mask = 0; mask < 2 ** habits.length; mask += 1) {
    const some = habits.filter((_, index) => mask & (1 << index));
    if (some.length < best.length && waysOf(game, some) === 0) best = some;
  }
  return best;
}

const named = (habits) => habits.map((id) => `“${scenario.habits[id].short}”`).join(' and ');

function finish(game) {
  const left = waysOf(game);
  const won = left === 0;
  const total = game.closed.reduce((sum, number) => sum + number, 0);
  const without = waysIn(scenario, { clues: [], habits: [] }).length;

  const closed = make('ul', 'closed', ...game.habits.map((id, index) => {
    const { short, source } = scenario.habits[id];
    const link = source ? make('a', '', source.name) : null;
    if (link) Object.assign(link, { href: source.url, rel: 'noreferrer', target: '_blank' });
    return make('li', '', make('div', '', short, link), less(game.closed[index]));
  }));

  const text = [];
  if (won) {
    const key = enough(game);
    text.push(key.length < game.habits.length
      ? `${capital(inWords(key.length))} were enough: ${named(key)}. The bait can change every night. Those decisions don’t.`
      : 'You wasted none. Drop any of them and it is back inside.');
    text.push(`With an empty post it would still have had ${without} ways in. What you do matters more than what you post.`);
  } else {
    const { size, sets, tried } = smallestSets(scenario, typesOf(game));
    text.push(`The smallest fix is ${inWords(size)} habits: ${named(sets[0])}. ${sets.length === 1 ? `Our code tried all ${tried} pairs, and only that one leaves it nothing.` : `Our code tried all ${tried} pairs, and ${inWords(sets.length)} of them leave it nothing.`}`);
  }

  const again = () => begin(newGame(game.post, game.live), { quick: true });
  $('result').replaceChildren(
    make('h2', '', won ? 'Now it can only copy you.' : 'It got in.'),
    make('p', 'lead', won
      ? `${capital(inWords(game.habits.length))} answers took it from ${game.start} ways in to none.`
      : `Your answers closed ${total} of its ${game.start} ways in. It only needed one.`),
    closed,
    ...text.map((line) => make('p', '', line)),
    make('p', 'actions', button(won ? 'Play again' : 'Try again', 'answer big', again), live.on ? button(game.live ? 'Write another post' : 'Use my own post', 'plain', write) : null),
    make('p', 'next', 'That was one person. ', button('Now test a whole company’s page', 'plain inline', () => { location.hash = '#page'; })),
  );
  $('result').hidden = false;
  $('habits').hidden = true;
  sendGhost(null);

  if (won) {
    $('source').hidden = true;
    $('theirs').hidden = true;
    $('mine').querySelector('.post').hidden = true;
    stage.classList.remove('awake');
    setPhase('won');
    mirror.you('relieved');
    mirror.copying(true);
    reflectText();
  } else {
    setPhase('lost');
    mirror.you('caught');
    mirror.it('inside');
    markPost(game.post, quoted(game, game.plan.steps));
    for (const mark of $('post').querySelectorAll('mark')) mark.classList.add('lit');
    $('plan').replaceChildren(
      make('p', 'ask', make('b', '', 'This is how it got in.'), ' You had no answers left.'),
      make('ol', 'steps enter', ...game.plan.steps.map((step, index) => stepRow(step, index, null))),
    );
  }
  scrollTo({ top: 0, behavior: 'instant' });
  $('result').focus({ preventScroll: true });
}

// Only reading a post of your own can fail. A plan always comes, from somewhere.
function fail(game, error) {
  say('The reflection went quiet.', true);
  $('plan').replaceChildren(
    make('p', 'ask', error.message),
    make('p', 'actions', button('Try again', 'answer', () => begin(newGame(game.post, game.live), { quick: true })), button('Play Dani’s game', 'plain', () => home())),
  );
}

/* ---- before the game ---- */

function calm() {
  newRun();
  stage.classList.remove('awake', 'pointing', 'landing');
  sendGhost(null);
  setPhase('intro');
  $('theirs').hidden = true;
  $('habits').hidden = true;
  $('source').hidden = true;
  $('result').hidden = true;
  mirror.copying(true);
  scrollTo({ top: 0, behavior: 'instant' });
}

export function home() {
  calm();
  $('write').hidden = true;
  $('lead').hidden = false;
  $('start').hidden = false;
  $('mine').querySelector('.post').hidden = false;
  markPost(scenario.post, []);
  mirror.you('calm');
  reflectText();
  $('look').focus({ preventScroll: true });
}

function write() {
  calm();
  $('write').hidden = false;
  $('lead').hidden = true;
  $('start').hidden = true;
  $('mine').querySelector('.post').hidden = true;
  $('problem').textContent = '';
  mirror.you('reading');
  reflectText();
  $('text').focus({ preventScroll: true });
}

$('look').addEventListener('click', () => begin(newGame(scenario.post, live.on)));
$('own').addEventListener('click', write);
$('back').addEventListener('click', () => home());
$('text').addEventListener('input', () => {
  const twin = $('copy').querySelector('textarea');
  if (twin) twin.value = $('text').value;
});
$('write').addEventListener('submit', (event) => {
  event.preventDefault();
  const post = $('text').value.trim();
  if (post.length < 3) {
    $('problem').textContent = 'Write a few words first.';
    return;
  }
  begin(newGame(post, true));
});
