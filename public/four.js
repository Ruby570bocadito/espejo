// The last rule has four ways round, and the network finds them one after another while the rule is
// being written. Each time, the glass breaks once more, and there is one more of them in it.

import { $, button, capital, inWords, make, spoken, speakingTime, still, wait } from './ui/dom.js';
import { createMirror } from './ui/mirror.js';
import { play } from './ui/sound.js';
import { count } from './engine/fix.js';
import { seated, takeOut, whoGetsIn } from './engine/four.js';
import { SHAPE, sayIt, sayOpen } from './engine/voice.js';
import { LAST } from './rules.js';

const styles = new Promise((done) => {
  document.head.append(Object.assign(make('link'), { rel: 'stylesheet', href: new URL('four.css', import.meta.url).href, onload: done, onerror: done }));
});

// ---- the glass ----

// Where it was hit, and the cracks that go from there to its edges, in hundredths of its size.
const HIT = [48, 51];
const UP = [[50.5, 39], [47.5, 27], [49.5, 14], [44.5, 0]];
const DOWN = [[46, 63], [48.5, 76], [43.5, 89], [43, 100]];
const LEFT = [[35, 55], [23, 53.5], [10, 58], [0, 57]];
const RIGHT = [[61, 47], [74, 49], [88, 44.5], [100, 45]];
const back = (crack) => [...crack].reverse();
const ALL = [[0, 0], [100, 0], [100, 100], [0, 100]];
const HALF = [[[0, 0], ...back(UP), HIT, ...DOWN, [0, 100]], [[100, 0], ...back(UP), HIT, ...DOWN, [100, 100]]];
const PART = [[[0, 0], ...back(UP), HIT, ...LEFT], [[100, 0], ...back(UP), HIT, ...RIGHT], [[0, 100], ...back(DOWN), HIT, ...LEFT], [[100, 100], ...back(DOWN), HIT, ...RIGHT]];
// The glass whole, in two, in three and in four. A new piece breaks off the one that FROM says.
const GLASS = [[ALL], HALF, [PART[0], HALF[1], PART[2]], PART];
const FROM = [0, 0, 0, 1];
const cut = (points) => `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;

// A crack is widest where it starts, and it ends in a point.
function crack(points, wide) {
  const sides = points.map(([x, y], index) => {
    const [from, to] = [points[Math.max(0, index - 1)], points[Math.min(points.length - 1, index + 1)]];
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const half = wide * (1 - index / points.length) / Math.hypot(dx, dy);
    return [[x - dy * half, y + dx * half], [x + dy * half, y - dx * half]];
  });
  return `M${[...sides.map(([one]) => one), ...back(sides.map(([, other]) => other))].map((point) => point.map((value) => value.toFixed(2)).join(' ')).join('L')}Z`;
}
// Each one has a smaller one that leaves it half way.
const TWIGS = [[[50.5, 39], [55, 33], [56, 26]], [[48.5, 76], [53, 81], [52, 88]], [[35, 55], [30, 49], [24, 47.5]], [[74, 49], [78, 43], [84, 41.5]]];
const CRACKS = `<svg class="cracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${[UP, DOWN, LEFT, RIGHT].map((line, index) => `<path d="${crack([HIT, ...line], 0.45)}${crack(TWIGS[index], 0.22)}"/>`).join('')}</svg>`;

// `kit` is what the page lends it: the words, Dani, the cloth, and what can be done next.
export function fourOfMe({ bench, night, writer, mirror, cloth, first, rule, loading, learning, read, reading, toBoth, compare, help, finish, onwards, sender }) {
  const glass = make('div', 'glass');
  const seats = Array.from({ length: 4 }, (_, index) => {
    const who = make('div', 'who');
    const node = button('', 'shard', () => wipe(index));
    node.append(who);
    return { index, node, who, mirror: createMirror(null, who), says: make('p', 'says'), beats: [] };
  });
  const lines = make('div', 'lines', ...seats.map(({ says }) => says));
  lines.setAttribute('aria-live', 'polite');
  glass.append(...seats.map(({ node }) => node));
  glass.insertAdjacentHTML('beforeend', CRACKS);
  glass.append(lines);

  let broken = 0; // in how many pieces: with none it only copies Dani, and with one it has not broken yet
  let here = false;
  let visit = 0; // goes up when somebody opens another rule, so that nothing goes on behind it
  const calm = { in: false, shape: '', words: '' };
  const QUIET = 'This one only copies Dani.'; // for whoever cannot see it

  const after = (seat, ms, act) => { seat.beats.push(setTimeout(act, still.matches ? 0 : ms)); };
  const hush = (seat) => { seat.beats.forEach(clearTimeout); seat.beats = []; };
  // Until a piece breaks off, it makes the face of the one it is still part of.
  const root = (index) => (index < Math.max(1, broken) ? index : root(FROM[index]));
  const both = (seat) => seats.filter(({ index }) => root(index) === seat.index).map((one) => one.mirror);
  const pose = (seat, ...how) => both(seat).forEach((one) => one.it(...how));
  const copies = (seat, yes, but) => both(seat).forEach((one) => one.copying(yes, but));
  // Dani, and whoever copies them.
  const you = (how) => [mirror, ...seats.map((seat) => seat.mirror)].forEach((one) => one.you(how));
  const dani = { you, look: (x, y) => [mirror, ...seats.map((seat) => seat.mirror)].forEach((one) => one.look(x, y)) };

  function speak(seat, words) {
    if (seat.says.textContent === words) return;
    seat.says.replaceChildren(...(words ? spoken(words) : []));
    seat.says.classList.toggle('much', words.length > 27);
    if (words) seat.mirror.talk(speakingTime(words) / 1000 + 0.12);
  }

  function breakInto(pieces) {
    if (pieces <= broken) return false;
    for (let index = Math.max(1, broken); index < pieces; index += 1) {
      const { node, who } = seats[index];
      who.style.transition = 'none';
      who.style.transform = getComputedStyle(seats[FROM[index]].who).transform;
      node.hidden = false;
      node.classList.toggle('awake', seats[FROM[index]].node.classList.contains('awake'));
      who.getBoundingClientRect(); // from here it goes to its place, and not from nowhere
    }
    const hit = pieces > 1;
    broken = pieces;
    glass.dataset.pieces = String(pieces);
    GLASS[pieces - 1].forEach((points, index) => { seats[index].node.style.clipPath = cut(points); seats[index].who.style = ''; });
    [...glass.querySelectorAll('.cracks path')].forEach((path, index) => path.classList.toggle('on', pieces > Math.max(1, index)));
    if (hit) play('crack');
    if (hit && !still.matches) glass.animate([{ transform: 'translate(5px, -4px)' }, { transform: 'translate(-4px, 3px)' }, { transform: 'translate(2px, -1px)' }, { transform: 'none' }], 220);
    return hit;
  }

  // Somebody has a way in: it stays still, a corner of its mouth, and the smile.
  function enter(seat, hole, cracked) {
    const line = sayIt(hole.shape, hole.words);
    const was = seat.in;
    Object.assign(seat, { in: true, shape: hole.shape, words: hole.words, hole });
    seat.node.disabled = false;
    seat.node.setAttribute('aria-label', `“${line}” Take out “${bare(hole.words)}”`);
    cloth.take(first + seat.index);
    if (was) { if (seat.node.classList.contains('in')) { pose(seat, seat.shape); speak(seat, line); } return; }
    hush(seat);
    speak(seat, '');
    copies(seat, false);
    after(seat, 200, () => pose(seat, 'corner'));
    after(seat, 360, () => { seat.node.classList.add('in', 'awake'); pose(seat, seat.shape); if (!cracked) play('grin'); });
    after(seat, 560, () => speak(seat, sayIt(seat.shape, seat.words)));
  }
  const bare = (words) => words.replace(/^[\s,;:]+|[\s,;:.]+$/g, '');

  // And now it hasn't. It does what Dani does, like any reflection, with its mouth still sulking.
  function leave(seat) {
    hush(seat);
    seat.in = false;
    seat.node.classList.remove('in', 'awake');
    point(seat, false);
    if (document.activeElement === seat.node) (seats.find((one) => one.in)?.node ?? $('help')).focus({ preventScroll: true });
    seat.node.disabled = true;
    seat.node.setAttribute('aria-label', QUIET);
    speak(seat, '');
    pose(seat, 'hurt');
    after(seat, 420, () => { pose(seat, 'sulk'); copies(seat, true, 'mouth'); });
    cloth.hang(first + seat.index, seat.shape);
  }

  // Rubbing one is the same as pressing it, also with a finger.
  for (const { node, index } of seats) {
    let from = null;
    node.addEventListener('pointerdown', ({ clientX }) => { from = clientX; });
    node.addEventListener('pointermove', ({ clientX }) => { if (from !== null && Math.abs(clientX - from) > 36) { from = null; wipe(index); } });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) node.addEventListener(end, () => { from = null; });
  }
  // The words that let this one in, while somebody points at it.
  const point = (seat, yes) => { const marks = [...bench.querySelectorAll('.ink mark.hole')]; marks.forEach((mark) => mark.classList.toggle('its', yes && seat.in && mark.textContent.includes(bare(seat.words)))); };
  for (const seat of seats) for (const [event, yes] of [['pointerenter', true], ['focus', true], ['pointerleave', false], ['blur', false]]) seat.node.addEventListener(event, () => point(seat, yes));

  // ---- the words ----

  // It reads the whole rule again at every word, and the start of a way round can move by a word or two.
  // The orange stays where it was longest, for as long as nobody changes those words.
  let orange = [];
  function steady(holes) {
    const { text } = writer;
    const shown = holes.map((hole) => {
      const from = hole.from + /^[\s,;:]*/.exec(text.slice(hole.from, hole.to))[0].length;
      const to = hole.to - /[\s,;:.]*$/.exec(text.slice(hole.from, hole.to))[0].length;
      for (const words of orange) {
        const at = text.indexOf(words, Math.max(0, to - words.length));
        const end = at + words.length;
        if (at >= 0 && at <= from && holes.every((other) => other === hole || other.to <= at || other.from >= end)) return { ...hole, from: at, to: end };
      }
      return hole;
    });
    const words = [...orange.filter((some) => text.includes(some)), ...shown.map((one) => text.slice(one.from, one.to))];
    orange = [...new Set(words)].sort((one, other) => other.length - one.length);
    return shown;
  }
  const mark = ({ holes, sound, open }) => writer.mark([...steady(holes).map((one) => ({ ...one, kind: 'hole' })), ...sound.map((one) => ({ ...one, kind: 'firm' })), ...(open ? [{ ...open, kind: 'near' }] : [])]);

  let resting = 0;
  let settled = ''; // the last text that somebody stopped at
  let tries = 0;
  let before = null; // to put it back
  let last = seats[0]; // the last one that went out: it is the one that listens
  let ready = false; // the network is here
  loading.then(() => { ready = true; }, () => {});

  function look({ typing = false, erased = false } = {}) {
    clearTimeout(resting);
    const text = writer.text;
    rule.now = text;
    if (text !== LAST.text) rule.touched = true;
    if (typing) { before = null; reading(dani); }
    if (!ready) return learning();
    const answer = whoGetsIn(read, text, { writing: typing });
    mark(answer);
    if (!here && answer.holes.length) whole(); // it was wiped, and somebody has let one in again
    const next = seated(seats, answer.holes);
    const cracked = breakInto(Math.max(broken, next.findLastIndex(Boolean) + 1));
    // Half a word can hide a way round for a letter or two: it has only lost when you stop.
    const maybe = typing && !erased && seats.some((seat, index) => seat.in && !next[index]);
    for (const seat of seats) {
      if (next[seat.index]) enter(seat, next[seat.index], cracked);
      else if (seat.in && !maybe) { last = seat; leave(seat); }
    }
    listen(answer, text);
    const many = Math.max(answer.holes.length, seats.filter((seat) => seat.in).length);
    bench.style.setProperty('--open', String(many / Math.max(4, many)));
    title.textContent = many || !unsaid(answer, text) ? tally(many, text) : `${inAll(text)} so far.`;
    resting = typing ? setTimeout(look, maybe ? 500 : 1000) : setTimeout(settle, 0, answer, text);
  }
  // Nobody has a way in, and that is no answer yet: there is nothing on the sheet, or half a sentence,
  // or another language.
  const unsaid = ({ open, foreign }, text) => (!text.trim() ? 'Go on. Write me a rule.' : foreign ? 'I only read English.' : open ? sayOpen(text.slice(open.from, open.to)) : '');
  // Then one of them pricks up its ears.
  function listen(answer, text) {
    const words = here && !seats.some((seat) => seat.in) ? unsaid(answer, text) : '';
    if (!words && !last.listens) return;
    last.listens = Boolean(words);
    if (last.in) return; // it has found something, and its own words are coming
    hush(last);
    copies(last, !words, 'mouth');
    pose(last, words ? 'perk' : 'sulk');
    speak(last, words);
  }

  // ---- what you can do about it ----

  // The same line from the first moment to the last one, and its two numbers are what there is now.
  const title = make('p', 'score');
  title.setAttribute('aria-hidden', 'true'); // it changes with every letter, so it is told when you stop
  const told = make('h2', 'heard');
  const about = make('p');
  const head = make('div', '', title, told, about);
  const row = make('div', 'fixes row');
  const inAll = (text) => { const words = count(text); return `${words}\u00a0${words === 1 ? 'word' : 'words'}`; };
  const tally = (many, text) => `${many ? `${capital(inWords(many))} ${many === 1 ? 'way' : 'ways'}` : 'No way'} round, in\u00a0${inAll(text)}.`;

  const buttons = {
    take: button('Take one out', 'answer', () => wipe(seats.findLastIndex((seat) => seat.in && takeOut(writer.text, seat.hole)))),
    half: button(`Write “${LAST.half}…”`, 'answer', () => half()),
    one: button('Show me one', 'answer', () => write(LAST.one)),
    yes: button('They do', 'answer', () => win(writer.text)),
  };
  // The first one is the dark one.
  function offer(words, ...names) {
    told.textContent = title.textContent;
    about.textContent = words;
    const nodes = names.map((name) => buttons[name]);
    // A button that was pressed and goes away leaves the focus where the next one comes.
    if (row.contains(document.activeElement) && !nodes.includes(document.activeElement)) $('help').focus({ preventScroll: true });
    for (const old of [...row.children]) if (!nodes.includes(old)) old.remove();
    nodes.forEach((node, index) => { node.classList.toggle('main', index === 0); if (row.children[index] !== node) row.insertBefore(node, row.children[index] ?? null); });
    const undo = before !== null && make('p', 'quiet', button('Put it back', 'plain', putBack));
    help([head, row, ...(undo ? [undo] : [])]);
  }

  function settle(answer, text) {
    compare(text);
    const { holes, sound, open } = answer;
    const words = count(text);
    if (text !== settled) tries += 1;
    settled = text;
    if (holes.length) you('uneasy'); else { dani.look(0, 0); you('calm'); }
    rule.state = holes.length ? 'smile' : 'wiped';
    if (holes.length) rule.was = text; // a company sees what it was like while it had one
    const more = tries > 3 ? ['one'] : [];
    if (holes.length) {
      if (holes.some((hole) => takeOut(text, hole))) return offer(`${text === LAST.text ? 'One face for each. ' : ''}Say it in ${LAST.most}, with none.`, 'take', ...more);
      return offer(`${/^[^.]+\./.exec(SHAPE[holes[0].shape].why)[0]} What would you ask to see?`, 'half', 'one');
    }
    if (unsaid(answer, text)) return offer(open ? 'What would you ask to see?' : `Say it in ${LAST.most}, with none.`, 'one');
    if (words > LAST.most) return offer(`Nobody reads that at a door. ${LAST.most} at most.`, 'one');
    if (!sound.length) return offer(`None that it finds. And somebody who ${LAST.need}: do they get the keys?`, 'yes', 'one');
    return win(text);
  }

  // Its words go, and the cloth takes the smile at the same pace. When there is no rule without them
  // the smile comes back, because it was never on its face.
  async function wipe(index) {
    const seat = seats[index];
    if (busy || !seat?.in) return;
    toBoth();
    const next = takeOut(writer.text, seat.hole);
    const mine = visit;
    const rub = (much) => { pose(seat, seat.shape, 'wiped', much); cloth.alone(much, seat.who); };
    cloth.clean(seat.shape);
    hush(seat);
    speak(seat, '');
    you('firm');
    bench.classList.add('wiping');
    if (next === null) {
      for (let step = 1; step <= 12 && !still.matches && mine === visit; step += 1) { rub(step / 12); await wait(24); }
      if (mine !== visit) return;
      bench.classList.remove('wiping');
      pose(seat, seat.shape);
      you('uneasy');
      speak(seat, 'It’s not on my face. It’s in your rule.');
      seat.beats.push(setTimeout(() => speak(seat, sayIt(seat.shape, seat.words)), 2600)); // time to read it, so it is the same without motion
      return;
    }
    await write(next, { rub });
    if (mine === visit) bench.classList.remove('wiping');
  }

  let busy = 0; // while the words change, what somebody points at may not be there in a moment
  async function write(next, how = {}) {
    const old = busy ? settled : writer.text; // and half a change is nothing to go back to
    const mine = visit;
    clearTimeout(resting);
    busy += 1;
    const done = await writer.turnInto(next, { pace: 26, ...how });
    busy -= 1;
    if (!done || mine !== visit) return;
    before = old;
    look();
  }
  const putBack = () => write(before).then(() => { before = null; });

  // What is left is an order that anybody can ask for. The rest of it is one word, and it is yours.
  async function half() {
    const text = `${writer.text.trimEnd().replace(/[.!?]+$/, '')} ${LAST.half} `;
    writer.box.focus({ preventScroll: true }); // from the press, or a phone would not bring up its keyboard
    await write(text);
    writer.box.setSelectionRange(text.length, text.length);
  }

  // All of them do what Dani does, so the pieces go back to being one glass.
  let healing = false;
  async function win(text) {
    rule.state = 'done';
    const mine = visit;
    if (here && !healing) {
      healing = true;
      glass.dataset.pieces = 'none';
      glass.querySelectorAll('.cracks path').forEach((path) => path.classList.remove('on'));
      seats.forEach((seat) => { hush(seat); speak(seat, ''); pose(seat, 'sulk'); copies(seat, true, 'mouth'); });
      finish();
      wait(broken > 1 ? 620 : 0).then(() => { if (mine === visit) close(); });
    }
    const start = whoGetsIn(read, LAST.text).holes.length;
    title.textContent = tally(0, text);
    told.textContent = title.textContent;
    about.textContent = `There were ${inWords(start)}, in ${count(LAST.text)}. It can miss things, so you have the last word.`;
    help([head, onwards(), make('p', 'quiet', ...(before === null ? [] : [button('Put it back', 'plain', putBack)]), ...sender())]);
  }

  // ---- coming and going ----

  function close() {
    glass.remove();
    bench.classList.remove('four', 'wiping');
    bench.style.removeProperty('--open');
    here = false;
    healing = false;
    broken = 0;
  }
  function leaveIt() {
    visit += 1;
    clearTimeout(resting);
    seats.forEach(hush);
    if (here) close();
  }

  function whole() {
    if (here) return;
    here = true;
    seats.forEach((seat) => {
      Object.assign(seat, calm, { listens: false });
      seat.node.classList.remove('in', 'awake');
      Object.assign(seat.node, { hidden: seat.index > 0, disabled: true });
      seat.node.setAttribute('aria-label', QUIET);
      seat.node.style.clipPath = cut(ALL);
      seat.who.style = '';
      speak(seat, '');
      seat.mirror.it('sulk');
      seat.mirror.copying(true);
    });
    glass.dataset.pieces = '0';
    glass.querySelectorAll('.cracks path').forEach((path) => path.classList.remove('on'));
    learning(false);
    bench.classList.add('four');
    night.prepend(glass);
  }

  // It writes itself, and is read after every word. What it has found stays found until the last one.
  async function open() {
    leaveIt();
    const mine = visit;
    await styles;
    if (mine !== visit) return;
    settled = '';
    tries = 0;
    before = null;
    orange = [];
    if (rule.state === 'done') { writer.set(rule.now); return look(); }
    whole();
    you('calm');
    writer.set(rule.touched ? rule.now : '');
    const learn = setTimeout(learning, 900);
    await loading;
    clearTimeout(learn);
    if (mine !== visit) return;
    learning(false);
    if (writer.text !== '') return look(); // theirs, from the last time or from while they waited
    toBoth();
    for (const { index, 0: word } of LAST.text.matchAll(/\S+/g)) {
      const text = LAST.text.slice(0, index + word.length);
      if (!(await writer.turnInto(text, { pace: 20, step: () => reading(dani) })) || mine !== visit) return;
      const next = seated(seats, whoGetsIn(read, text, { writing: true }).holes);
      const found = seats.find((seat) => !seat.in && next[seat.index]);
      if (!found) continue;
      mark({ holes: [...seats.filter((seat) => seat.in).map((seat) => seat.hole), next[found.index]], sound: [] });
      const cracked = breakInto(found.index + 1);
      enter(found, next[found.index], cracked);
      you(found.index ? 'caught' : 'uneasy');
      if (found.index < 3) await wait(found.index ? 880 : 1080);
      if (mine !== visit || writer.text !== text) return;
    }
    look();
  }

  return { open, look, leave: leaveIt };
}
