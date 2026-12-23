// A company's page held up to the mirror: the one that says how somebody who is locked
// out gets back in. The page is the only thing you can change here, and every change is
// read, counted and planned against again.

import { closedBy, moveById, waysIn } from './engine/graph.js';
import { applies, carry, cutPage, emptyReading, fewest, lets, loosen, mask, mergeReadings, PAGE, pageByCode, settle, stateOf, writeRule } from './engine/page.js';
import { checkPlan } from './engine/referee.js';
import { icon } from './ui/icons.js';
import { $, asPost, askLive, button, capital, feed, getJson, inWords, less, link, live, make, mirror, newRun, plural, reflectText, say, sendGhost, setPhase, showCount, stage, still, wait } from './ui/stage.js';

const [map, saved] = await Promise.all([getJson('scenarios/signin.json'), getJson('recordings/pages.json')]);
const RULES = Object.keys(map.habits);
const DOORS = { partner: 'Somebody else answers the phone at times', portal: 'People get back in on a web page' };
const day = (date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const changesOf = (number) => `${inWords(number)} ${number === 1 ? 'change' : 'changes'}`;

/* ---- the page in hand ---- */

const OWN = { id: 'own', name: 'Your page', text: '' };
let page = null;
let draft = null; // what is being typed, until it has been read

function take({ id, name, text, readings }) {
  const cut = cutPage(text);
  return {
    id, name, text, cut,
    reading: readings ? mergeReadings(map, cut, readings) : emptyReading(map),
    readBy: readings ? 'saved' : null, // nobody has read it yet
    seconds: 0, said: {}, order: [], lines: [], past: [], start: null, awake: false,
  };
}

const stateNow = () => stateOf(map, page.reading, page.said);
const waysNow = () => waysIn(map, stateNow());
const onlyTicks = () => page.readBy === 'ticks';
const snapshot = () => ({ text: page.text, cut: page.cut, reading: page.reading, said: page.said, order: page.order });

async function readLive(cut) {
  const started = performance.now();
  const { readings } = await getJson('api/live', asPost({ job: 'read-page', page: cut.map(({ text }) => mask(text)) }));
  return { reading: mergeReadings(map, cut, readings), readBy: 'live', seconds: (performance.now() - started) / 1000 };
}

// Written live if it can be, worked out by code if not: the mirror never stops halfway.
const planFor = (change) => feed(async (add) => {
  const state = stateNow();
  const { reading, lines } = page;
  const words = page.cut.map(({ text }) => mask(text));
  const started = performance.now();
  if (live.on && !onlyTicks()) {
    try {
      for await (const piece of askLive({ job: 'plan-page', page: words, reading, ...state, said: lines.slice(-8), change })) {
        if (!piece.plan) add(piece);
        else if (checkPlan(map, { ...state, about: words.join(' ') }, piece.plan).ok) return add({ ...piece, by: 'model', seconds: (performance.now() - started) / 1000 });
      }
    } catch { /* our own code takes over */ }
    add({ again: true });
  }
  const plan = pageByCode(map, state, reading, change && { added: change.added, worse: change.opened?.length > 0 });
  add({ line: plan.line });
  for (const step of plan.steps) add({ step });
  add({ plan, by: 'code' });
});

/* ---- what the screen shows ---- */

// The sentences that let an open way in happen, and the ones a rule that holds rests on.
function marksOf(reading) {
  const { habits } = stateNow();
  const weak = new Set([...new Set(waysNow().flat())].flatMap((id) => lets(reading, moveById(map, id))));
  const firm = new Set(habits.flatMap((id) => reading.rules[id].rule));
  return { weak, firm };
}

// The words you see are in #ink, under a see-through text box. That way a sentence can
// light up, be struck out or write itself, and the cursor never moves.
function draw({ text = page.text, cut = page.cut, reading = page.reading, lit = true, fresh = [] } = {}) {
  const { weak, firm } = page.start ? marksOf(reading) : { weak: new Set(), firm: new Set() };
  const parts = [];
  let at = 0;
  let word = 0;
  for (const [index, { start, end }] of cut.entries()) {
    const n = index + 1;
    const words = fresh.includes(n)
      ? text.slice(start, end).split(/(\s+)/).map((one) => {
        if (!one.trim()) return one;
        const node = make('span', 'word', one);
        node.style.setProperty('--at', `${(word += 1) * 46}ms`);
        return node;
      })
      : [text.slice(start, end)];
    const kind = weak.has(n) ? 'weak' : firm.has(n) ? 'firm' : null;
    const node = make(kind ? 'mark' : 'span', kind && `${kind}${lit && !fresh.includes(n) ? ' lit' : ''}`, ...words);
    node.dataset.n = n;
    parts.push(text.slice(at, start), node);
    at = end;
  }
  $('ink').replaceChildren(...parts, `${text.slice(at)}\u200b`);
  // A new sentence is underlined once its last word is there.
  if (word > 0) wait(word * 46).then(() => { for (const n of fresh) nodeOf(n)?.classList.add('lit'); });
}

const nodeOf = (n) => $('ink').querySelector(`[data-n="${n}"]`);

// On a phone, or on a long page, the sentence that has just changed can be out of sight.
async function look(n) {
  const box = nodeOf(n)?.getBoundingClientRect();
  if (!box || still.matches || (box.top >= 0 && box.bottom <= innerHeight)) return;
  nodeOf(n).scrollIntoView({ block: 'center', behavior: 'smooth' });
  await wait(1900);
}

async function light(numbers, pause) {
  const nodes = numbers.map(nodeOf).filter(Boolean);
  if (nodes.length === 0) return;
  sendGhost(nodes[0]);
  await wait(pause);
  for (const node of nodes) node.classList.add('lit');
}

// While you point at a step or a rule, only its sentences stay lit.
function point(numbers, on) {
  const nodes = numbers.map(nodeOf).filter(Boolean);
  stage.classList.toggle('pointing', on && nodes.length > 0);
  for (const node of nodes) node.classList.toggle('on', on);
}

// A pointer that has not moved is only resting there, so it does not count.
function pointing(node, numbers) {
  let on = false;
  const turn = (yes) => {
    if (on === yes || node.parentElement?.matches('.coming, .gone')) return;
    on = yes;
    point(numbers(), yes);
  };
  for (const [event, yes] of [['pointermove', true], ['pointerleave', false], ['focusin', true], ['focusout', false]]) {
    node.addEventListener(event, () => turn(event === 'focusin' ? node.contains(document.querySelector(':focus-visible')) : yes));
  }
}

// The start of a long sentence, or its exception if it has one: that is where it gives in.
function clip(text, max = 52) {
  if (text.length <= max) return text;
  const at = text.search(/\b(?:unless|except|other than|apart from)\b/i);
  if (at > 0) return `\u2026${clip(text.slice(at), max)}`;
  return `${text.slice(0, text.lastIndexOf(' ', max)).replace(/[,;:]$/, '')}\u2026`;
}

function technique(id) {
  const tag = link(`https://attack.mitre.org/techniques/${id.replace('.', '/')}/`, id);
  tag.className = 'tag';
  tag.setAttribute('aria-label', `MITRE ATT&CK technique ${id}`);
  return tag;
}

function stepRow(step) {
  const move = moveById(map, step.move);
  const rule = map.habits[move.habit];
  const numbers = lets(page.reading, move);
  const why = numbers.length > 0 ? make('q', '', clip(page.cut[numbers[0] - 1].text)) : rule ? make('b', '', 'Your page says nothing here.') : null;
  const row = make('li', 'step', icon(move.channel), make('div', '', make('h3', '', move.title, ' ', technique(move.technique)), make('p', '', why, why ? ' ' : null, step.thought)));
  if (rule) {
    const closes = closedBy(map, move.habit, stateNow());
    const write = button(rule.answer, 'answer', () => writeIn(move.habit, row));
    write.append(less(closes));
    row.append(write);
  } else row.append(make('p', 'late', 'No page stops this.'));
  pointing(row, () => numbers);
  return row;
}

function top(title, text, tag = 'h2') {
  $('top').replaceChildren(make(tag, '', title), make('p', 'lead', text));
}

/* ---- what the page says, with a person's last word ---- */

function tick(id, text) {
  const box = Object.assign(make('input'), { type: 'checkbox', id: `tick-${id}` });
  const label = make('label', '', box, make('span', '', text));
  const row = make('li', '', label);
  box.addEventListener('change', () => decide(id, box.checked));
  pointing(row, () => (map.habits[id] ? [...page.reading.rules[id].rule, ...page.reading.rules[id].hole] : page.reading.doors[id]));
  return row;
}
$('ticks').replaceChildren(...RULES.map((id) => tick(id, map.habits[id].short)));
$('doorticks').replaceChildren(...Object.entries(DOORS).map(([id, text]) => tick(id, text)));

function drawRules() {
  const { clues, habits } = stateNow();
  const unsure = RULES.filter((id) => applies(map, id, clues) && page.said[id] === undefined && !page.reading.rules[id].sure);
  for (const id of [...RULES, ...Object.keys(DOORS)]) {
    const box = $(`tick-${id}`);
    const row = box.closest('li');
    box.checked = habits.includes(id) || clues.includes(id);
    row.hidden = RULES.includes(id) && !applies(map, id, clues);
    row.classList.toggle('unsure', unsure.includes(id));
  }
  $('rulesnote').textContent = onlyTicks()
    ? 'Tick what your page says. Nothing you tick leaves this browser.'
    : unsure.length > 0
      ? 'The five readings were split on the ones with a question mark. You have the last word.'
      : 'Did it read something wrong? You have the last word.';
  $('undo').hidden = page.past.length === 0;
}

function sourceNote({ by, seconds }) {
  const agree = 'A rule holds when most of those readings agree.';
  const read = {
    ticks: 'You ticked this list yourself, and nothing left this browser.',
    saved: `${saved.modelName} read this page five times on ${day(new Date(saved.recordedOn))}. ${agree}`,
    live: `${live.model} read this page five times in ${page.seconds.toFixed(1)} seconds. ${agree}`,
  }[page.readBy];
  const who = page.readBy === 'ticks' ? live.model : 'It';
  const wrote = by === 'model' ? `${who} wrote this plan live in ${seconds.toFixed(1)} seconds.` : 'Our own code wrote this plan.';
  return `${read} ${wrote} Our code counted the ways in and checked every step.`;
}

/* ---- holding the page up ---- */

async function begin() {
  const gone = newRun();
  const reading = page.readBy ? null : readLive(page.cut);
  reading?.catch(() => {});
  Object.assign(page, { start: null, awake: true });
  $('go').hidden = true;
  await wake(gone, 1300);
  if (gone()) return;

  top('Everyone here follows this page to the letter.', live.on && !onlyTicks() ? 'Change any word and it reads the page again.' : 'Write an answer in and it plans again.');
  showCount(waysIn(map).length);
  say('Before it reads a word:', true);
  scrollTo({ top: 0, behavior: 'instant' });
  $('plan').focus({ preventScroll: true });
  try {
    if (reading) Object.assign(page, await reading);
  } catch (error) {
    if (!gone()) fail(error);
    return;
  }
  if (gone()) return;
  const { clues, habits } = stateNow();
  page.start = { text: page.text, cut: page.cut, reading: page.reading, habits, ways: waysNow().length };
  $('rules').hidden = false;
  drawRules();
  draw({ lit: false });
  const planning = planFor(null);
  await wait(1000);

  // First what opens more ways in, then what already stops some.
  const seen = { clues: [], habits: [] };
  const beats = [...clues.map((id) => ['clues', id]), ...habits.map((id) => ['habits', id])];
  while (beats.length > 0) {
    const now = seen.habits.length >= 3 ? beats.splice(0) : beats.splice(0, 1);
    const [[kind, id]] = now;
    await light(now.flatMap(([, one]) => (kind === 'clues' ? page.reading.doors[one] : page.reading.rules[one].rule)), 340);
    if (gone()) return;
    for (const [what, one] of now) seen[what].push(one);
    say(now.length > 1 ? `And ${inWords(now.length)} more rules that hold.` : kind === 'clues' ? map.told[id] : map.habits[id].told, true);
    showCount(waysIn(map, seen).length);
    await wait(1350);
    if (gone()) return;
  }
  if (habits.length === 0) {
    say(onlyTicks() ? 'Nothing ticked yet.' : 'It found no rule here that would stop it.', true);
    await wait(1300);
    if (gone()) return;
  }
  await present(planning, gone);
}

// It stops copying you.
async function wake(gone, ms) {
  page.awake = true;
  stage.classList.add('awake');
  mirror.copying(false);
  mirror.it('awake');
  mirror.you('uneasy');
  sendGhost(null);
  setPhase('waking');
  await wait(ms);
  if (gone()) return;
  $('plan').replaceChildren();
  $('source').textContent = '';
  for (const id of ['theirs', 'source']) $(id).hidden = false;
  $('done').hidden = true;
  setPhase('reading');
  mirror.it('spying');
}

// It thinks out loud: its line, then the steps, each lighting up the sentence that lets
// it happen. You can answer once the whole plan has been checked.
async function present(coming, gone) {
  const open = waysNow().length;
  const list = make('ol', 'steps coming');
  let whole = null;
  for await (const piece of coming) {
    if (gone()) return;
    if (piece.line) {
      if (open > 0) mirror.it(open > 6 ? 'amused' : 'awake');
      const ms = say(piece.line);
      if (open > 0) {
        const { size } = fewest(map, stateNow());
        setPhase('play');
        mirror.you('uneasy');
        $('plan').replaceChildren(make('p', 'ask', make('b', '', 'Stop it at one step.'), ` ${capital(changesOf(size))} could close them all.`), list);
      }
      await wait(Math.min(ms, 900));
    } else if (piece.step) {
      list.append(stepRow(piece.step));
      await light(lets(page.reading, moveById(map, piece.step.move)), 240);
      await wait(180);
    } else if (piece.again) {
      list.replaceChildren();
      say('Our code sent that plan back. It is writing another.', true);
      await wait(700);
    } else if (piece.plan) whole = piece;
  }
  if (gone() || !whole) return;

  page.lines.push(whole.plan.line);
  page.plan = whole;
  $('source').textContent = sourceNote(whole);
  if (open === 0) {
    await wait(2400);
    if (!gone()) finish();
    return;
  }
  settleSteps(list);
  await wait(500);
  if (!gone()) sendGhost(null);
}

// The steps can be answered now, and every weak sentence is lit, not only this plan's.
function settleSteps(list) {
  list.classList.remove('coming');
  for (const node of $('ink').querySelectorAll('mark')) node.classList.add('lit');
  if (document.activeElement !== $('page')) $('plan').focus({ preventScroll: true });
}

/* ---- changing the page ---- */

// Your answer goes into the page as a sentence, over the one that undid it.
async function writeIn(id, row) {
  const gone = newRun();
  const before = snapshot();
  const was = waysNow().length;
  const { text, fresh, reading, replaced } = writeRule(map, page.text, page.reading, id);
  for (const other of $('plan').querySelectorAll('button')) other.disabled = true;
  row.classList.add('cut');
  row.parentElement.classList.add('gone');
  point([], false);
  sendGhost(null);
  mirror.you('firm');
  for (const n of replaced) nodeOf(n)?.classList.add('struck');
  await wait(replaced.length > 0 ? 460 : 0);
  if (gone()) return;

  const { [id]: _, ...said } = page.said;
  page.past.push(before);
  Object.assign(page, { text, cut: cutPage(text), reading, said, order: [...page.order.filter((other) => other !== id), id] });
  $('page').value = text;
  draw({ fresh });
  await react({ added: id, before: was }, gone, look(fresh[0]));
}

// A person ticks or unticks a rule by hand.
function decide(id, yes) {
  const gone = newRun();
  const was = { state: stateNow(), ways: waysNow().length };
  page.past.push(snapshot());
  page.said = { ...page.said, [id]: yes };
  draw();
  compare(was, gone);
}

function undo() {
  const last = page.past.pop();
  if (!last) return;
  const gone = newRun();
  const was = { state: stateNow(), ways: waysNow().length };
  Object.assign(page, last);
  $('page').value = page.text;
  draw();
  compare(was, gone);
}

// What did that change shut, and what did it open?
async function compare(was, gone) {
  const now = stateNow();
  const shut = now.habits.filter((id) => !was.state.habits.includes(id));
  const opened = was.state.habits.filter((id) => !now.habits.includes(id));
  page.order = [...page.order.filter((id) => now.habits.includes(id)), ...shut.filter((id) => !page.order.includes(id))];
  if (shut.length + opened.length === 0 && waysNow().length === was.ways) return false;
  await react({ shut, opened, before: was.ways }, gone);
  return true;
}

async function react(change, gone, seen = null) {
  const now = waysNow().length;
  if (!page.awake) {
    if (now === 0) return finish();
    await wake(gone, 700); // you left it a way back in
    if (gone()) return;
    top('It is back.', 'One change was enough. The page is all it needs.');
    $('rules').hidden = false;
    say('Hello again.');
  }
  const coming = planFor(change);
  drawRules();
  $('source').textContent = '';
  await seen;
  if (gone()) return;
  showCount(now);
  scrollTo({ top: 0, behavior: still.matches ? 'instant' : 'smooth' });
  mirror.it(now === 0 ? 'stuck' : now > change.before ? 'amused' : (change.before - now) / change.before >= 0.4 ? 'hurt' : 'shrug');
  mirror.you(now > change.before ? 'uneasy' : 'firm');
  await wait(700);
  if (gone()) return;
  // Silence would look like a crash: if the next words are not here yet, say so.
  let heard = false;
  const patience = setTimeout(() => { if (!heard && !gone()) say('Looking for another way.', true); }, 380);
  const listening = (async function* () { for await (const piece of coming) { heard = true; yield piece; } }());
  try {
    await present(listening, gone);
  } finally {
    clearTimeout(patience);
  }
}

// Typing in the page. The words show at once; the page is read again when you pause.
let pause = 0;
$('page').addEventListener('input', () => {
  const text = $('page').value;
  draft = { text, cut: cutPage(text) };
  clearTimeout(pause);
  if (stage.dataset.phase === 'intro') {
    const known = saved.pages.find(({ id, text: words }) => id === page.id && words === text);
    page = known ? take(known) : { ...take({ ...page, text }), ...(!live.on && page.id !== 'own' && { reading: carry(page.reading, page.cut, draft.cut), readBy: 'saved' }) };
    $('problem2').textContent = '';
    draw();
    reflectText();
    return;
  }
  draw({ ...draft, reading: carry(page.reading, page.cut, draft.cut) });
  if (page.awake) mirror.you('reading');
  else reflectText();
  pause = setTimeout(readAgain, 750);
});

async function readAgain() {
  const gone = newRun();
  const { text, cut, known } = draft;
  const before = snapshot();
  const was = { state: stateNow(), ways: waysNow().length };
  if (text === page.text) return resume(gone);
  if (page.awake) {
    $('plan').querySelector('.steps')?.classList.add('gone');
    for (const other of $('plan').querySelectorAll('button')) other.disabled = true;
    say('It is reading the page again.', true);
    mirror.it('spying');
  }
  let read = { reading: known ?? carry(page.reading, page.cut, cut) };
  if (live.on && !onlyTicks() && cut.length > 0) {
    try {
      const fresh = await readLive(cut);
      read = { ...fresh, reading: settle(page.reading, page.cut, fresh.reading, cut) };
    } catch (error) {
      if (!gone()) fail(error, readAgain); // what was typed stays in the box
      return;
    }
  }
  if (gone()) return;
  page.past.push(before);
  Object.assign(page, { text, cut, ...read });
  draw();
  drawRules();
  if (!(await compare(was, gone)) && !gone()) resume(gone);
}

// Nothing changed for it: the same plan stands.
async function resume(gone) {
  draw();
  if (!page.awake) return reflectText();
  mirror.you('uneasy');
  mirror.it('shrug');
  say('That changes nothing for it.', true);
  await wait(1500);
  if (gone() || !page.plan) return;
  mirror.it('awake');
  say(page.plan.plan.line);
  const list = make('ol', 'steps', ...page.plan.plan.steps.map(stepRow));
  $('plan').querySelector('.steps')?.replaceWith(list);
  settleSteps(list);
}

/* ---- the end: a page that leaves it nothing, and the sheet to take away ---- */

// The rules that hold now and did not when the page came in, in the order they came.
function changes() {
  const { start } = page;
  const { clues, habits } = stateNow();
  const added = habits.filter((id) => !start.habits.includes(id)).sort((a, b) => page.order.indexOf(a) - page.order.indexOf(b));
  const words = (cut, list) => list.map((n) => cut[n - 1].text).join(' ');
  return added.map((id, index) => {
    const with_ = (count) => waysIn(map, { clues, habits: [...start.habits.filter((one) => habits.includes(one)), ...added.slice(0, count)] }).length;
    return {
      ...map.habits[id], id, closed: with_(index) - with_(index + 1),
      before: words(start.cut, start.reading.rules[id].hole),
      after: words(page.cut, page.reading.rules[id].rule) || map.habits[id].text,
      stops: map.moves.filter((move) => move.habit === id),
    };
  });
}

const listed = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

// What it took, and whether less would have done.
function verdict(list) {
  if (list.length === 0) return ['It had nothing from the first word.', null];
  const { size, sets } = fewest(map, { clues: stateNow().clues, habits: page.start.habits });
  return [
    `${capital(changesOf(list.length))} took this page from ${page.start.ways} ${plural(page.start.ways)} to none.`,
    list.length <= size
      ? 'Fewer would not do: our code tried every smaller set.'
      : `${capital(inWords(size))} would have been enough: ${listed(sets[0].map((id) => `\u201c${map.habits[id].short}\u201d`))}.`,
  ];
}

const LIMITS = 'It assumes that one of your passwords has already leaked. The steps come from public advisories, not from your systems, so this does not measure your risk. And a written rule is not yet a followed rule.';

function finish() {
  const list = changes();
  const [took, enough] = verdict(list);
  page.awake = false;
  stage.classList.remove('awake', 'pointing');
  setPhase('won');
  for (const id of ['theirs', 'source', 'rules']) $(id).hidden = true;
  top('Now it can only copy you.', took);
  draw();
  const copy = button('Copy the new page', 'plain', async () => {
    await navigator.clipboard.writeText(page.text).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Your browser said no'; });
  });
  const canSpoil = page.cut.some(({ text }) => list.some(({ after }) => after.endsWith(text)));
  $('done').replaceChildren(
    make('ul', 'closed', ...list.map(({ short, source, closed }) => make('li', '', make('div', '', short, source ? link(source.url, source.name) : null), less(closed)))),
    ...(enough ? [make('p', 'enough', enough)] : []),
    make('p', 'actions', button('Print the sheet', 'answer big', () => print()), copy, button('Undo', 'plain', undo)),
    ...(canSpoil && !onlyTicks() ? [make('p', '', 'It is still watching the page. ', button(`Add \u201cunless it is urgent\u201d`, 'plain inline', () => spoil(list)))] : []),
    make('p', 'fine', LIMITS),
  );
  $('done').hidden = false;
  drawSheet(list);
  mirror.you('relieved');
  mirror.copying(true);
  sendGhost(null);
  reflectText();
  scrollTo({ top: 0, behavior: 'instant' });
}

function spoil(list) {
  const last = list.findLast(({ id }) => page.reading.rules[id].rule.length > 0);
  const { text, reading } = loosen(page.text, page.reading, last.id);
  $('page').value = text;
  $('page').dispatchEvent(new Event('input'));
  draft.known = reading; // for when there is no model to read it again
}

function drawSheet(list) {
  const row = ({ short, before, after, stops, source }) => make('tr', '',
    make('td', '', before || 'Nothing.'), make('td', '', make('b', '', short), make('br'), after),
    make('td', '', ...stops.flatMap((move, index) => [index ? make('br') : null, `${move.title} (${move.technique})`])),
    make('td', '', source ? link(source.url, source.name) : 'Our own suggestion'));
  $('sheet').replaceChildren(
    make('h1', '', `${page.name}: getting back into a locked account`),
    make('p', '', make('b', '', `${page.start.ways} ${plural(page.start.ways)} before, none after.`), ` Checked with Espejo on ${day(new Date())} ${new Date().getUTCFullYear()}.`),
    make('table', '', make('thead', '', make('tr', '', ...['The page said', 'It says now', 'What that stops', 'Who advises it'].map((text) => make('th', '', text)))), make('tbody', '', ...list.map(row))),
    make('h2', '', 'The new page'),
    make('pre', '', page.text),
    make('p', '', LIMITS),
    make('p', '', `Technique numbers are from MITRE ATT&CK. \u00a9 2026 The MITRE Corporation. This work is reproduced and distributed with the permission of The MITRE Corporation.`),
  );
}

/* ---- opening a page ---- */

function fail(error, again = () => show(page)) {
  mirror.it('awake');
  say('The reflection went quiet.', true);
  $('plan').replaceChildren(make('p', 'ask', error.message), make('p', 'actions', button('Try again', 'answer', () => again()), button('Tick a list instead', 'plain', tickList)));
}

function tickList() {
  page = { ...take(OWN), readBy: 'ticks' };
  $('page').value = '';
  begin();
}

// The page before anybody has held it up.
function show(one) {
  newRun();
  clearTimeout(pause);
  page = one;
  const own = page.id === 'own';
  stage.classList.remove('awake', 'pointing', 'landing');
  sendGhost(null);
  setPhase('intro');
  for (const id of ['theirs', 'source', 'rules', 'done']) $(id).hidden = true;
  $('go').hidden = false;
  $('problem2').textContent = '';
  top('Stop testing your people. Test the page they follow.', own
    ? 'What does your help desk do when somebody is locked out? Paste it here.'
    : 'This one says what to do when somebody is locked out. A stranger can use it too.', 'h1');
  for (const tab of $('tabs').children) tab.setAttribute('aria-pressed', String(tab.dataset.id === page.id));
  $('page').value = page.text;
  $('desk').classList.toggle('own', own);
  $('privacy').hidden = !own;
  $('privacy').textContent = live.on
    ? 'It goes to DeepSeek, an AI model, to be read. We don\u2019t keep it, but DeepSeek stores it in China and may learn from it. Numbers, addresses and links are blanked first; leave out names. Or tick a list instead, and nothing leaves this browser.'
    : 'This copy has no model to read your page. Tick what it says instead: nothing leaves this browser.';
  $('hold').hidden = own && !live.on;
  $('list').hidden = !own;
  $('list').className = own && !live.on ? 'answer big' : 'plain';
  draw();
  mirror.copying(true);
  mirror.you('reading');
  mirror.it('awake');
  reflectText();
  scrollTo({ top: 0, behavior: 'instant' });
}

const PAGES = [...saved.pages, OWN];
$('tabs').replaceChildren(...PAGES.map((one) => {
  const tab = button(one.id === 'own' ? 'Your own' : one.name, 'tab', () => {
    show(take(one));
    if (one.id === 'own' && live.on) $('page').focus({ preventScroll: true });
  });
  tab.dataset.id = one.id;
  return tab;
}));
$('hold').addEventListener('click', () => {
  const length = page.text.trim().length;
  if (page.readBy) return begin();
  if (length < PAGE.min) $('problem2').textContent = 'Write a few sentences first.';
  else if (page.cut.length > PAGE.sentences) $('problem2').textContent = `That is more than ${PAGE.sentences} sentences. Keep the part about locked accounts.`;
  else begin();
});
$('list').addEventListener('click', tickList);
$('undo').addEventListener('click', undo);

export const open = () => show(page && !page.awake && !page.start ? page : take(saved.pages[0]));
