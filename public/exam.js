// The exam, sat in front of you: 490 little reflections that sleep until their rule is read. The
// wave is as fast as this computer reads, and every total is counted here.

import { inPage, readers, sureness, tally } from './engine/exam.js';
import { WIDE } from './engine/eye.js';
import { forEye } from './engine/ways.js';
import { marked } from './reads.js';
import { $, button, getJson, make, still } from './ui/dom.js';

const WHO = [['espejo', 'Espejo'], ['counter', 'Counting words'], ['list', 'A list of 80 words']];
const FILES = ['recordings/exam-rules.json', 'engine/calm.json', 'engine/list.json', 'engine/counter.json'];
const HOW = [[false, 'Each rule alone'], [true, 'Inside a page, among ten harmless sentences']];
// How each one goes about it: a rule alone, and inside a page.
const ABOUT = {
  espejo: ['', 'In a longer text it has to be surer before it grins.'],
  counter: ['It gives points to every word and pair of words, and adds them up. With a rule alone that does well. Now put it inside a page.', 'It reads each sentence apart, which suits it best, and one harmless sentence is enough to set it off.'],
  list: ['A program chose the 80 words and pairs of words that work best.', 'The same 80 words and pairs of words.'],
};
const some = (number, one, many) => `${number || 'no'} ${number === 1 ? one : many}`;

// What it did with a rule, and what it should have done.
function verdict(way, grins, saw, half) {
  const what = way ? 'This one has a way round' : 'This one holds';
  if (grins === undefined) return `${what}. It hasn’t read it yet.`;
  const smile = half ? 'gave half a smile' : 'grinned';
  const did = !grins ? 'stayed quiet' : saw ? `${smile} at “${saw.replace(/^[\s,;:]+|[\s.]+$/g, '')}”` : smile;
  if (grins === way) return `${what}, and it ${did}.`;
  return way ? `${what}. It should have grinned.` : `${what}. It should have stayed quiet, but it ${did}.`;
}

// A network in a worker of its own, to ask one thing after another. The first thing is its file. An
// old phone can run out of memory and leave one mute: after eight seconds nobody waits for it.
async function hire(file) {
  const worker = new Worker(new URL('engine/exam-worker.js', import.meta.url), { type: 'module' });
  let gone = false;
  const ask = (what) => new Promise((ok, no) => {
    if (gone) no();
    worker.onmessage = ({ data }) => ok(data);
    worker.onerror = no;
    setTimeout(no, 8000);
    worker.postMessage(what);
  }).catch((problem) => { gone = true; worker.terminate(); throw problem; });
  await ask(file);
  return ask;
}

export async function sitExam(eye) {
  const [exam, calm, list, counter] = await Promise.all(FILES.map((path) => getJson(path)));
  const rules = [true, false].flatMap((way) => exam.filter(([, open]) => open === way));
  const half = rules.filter(([, open]) => open).length;
  const kit = { eye, list, counter };
  const parts = (at, page) => (page ? inPage(rules[at][0], at, calm) : [rules[at][0]]);

  // Up to four, and one processor less than there are, so that the page keeps its own.
  const file = fetch('engine/eye.bin').then((answer) => answer.arrayBuffer());
  const team = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency ?? 2) - 1)) }, () => file.then(hire).catch(() => null));

  const walls = $('walls');
  const [open, sound] = walls.querySelectorAll('.wall');
  const faces = rules.map((_, at) => Object.assign(make('i', 'little'), { id: `rule-${at}` }));
  faces.forEach((one) => one.setAttribute('role', 'option'));
  open.append(...faces.slice(0, half));
  sound.append(...faces.slice(half));
  // Both halves at once: the first of each, the second of each.
  const order = rules.flatMap((_, turn) => [turn < half ? turn : -1, half + turn]).filter((at) => at >= 0 && at < rules.length);

  // What each reader has said, alone and inside a page. The network has to read; the other two
  // answer at once.
  const kept = new Map();
  let [who, page] = ['espejo', false];
  let shown = sitting(who);
  function sitting(name) {
    const key = `${name} ${page}`;
    if (!kept.has(key)) kept.set(key, name === 'espejo' ? { page, left: [...order], said: [], half: [], ms: 0 } : { page, left: [], half: [], said: rules.map((_, at) => readers[name](kit, parts(at, page)).length > 0) });
    return kept.get(key);
  }

  function put(at) {
    faces[at].classList.toggle('up', shown.said[at] !== undefined);
    faces[at].classList.toggle('grin', shown.said[at] === true);
    faces[at].classList.toggle('half', shown.half[at] === true);
    faces[at].setAttribute('aria-label', shown.half[at] ? 'Half a smile' : { true: 'It grins', false: 'It is quiet' }[shown.said[at]] ?? 'Not read yet');
  }
  rules.forEach((_, at) => put(at));
  walls.removeAttribute('aria-busy');

  // With a rule alone it also says how sure it is: the whole smile, or half of one.
  function smiles({ said, half }) {
    const whole = order.filter((at) => said[at] && !half[at]);
    const right = whole.filter((at) => rules[at][1]).length;
    return [make('b', '', `It was sure ${whole.length} times, and right ${right === whole.length ? 'every time' : `${right} times`}.`), ` The ${order.filter((at) => half[at]).length} half smiles are the ones it would ask you about.`];
  }

  // A screen reader waits for the end: a number that changes a hundred times is only noise.
  const soFar = make('span', '', 'right so far.');
  soFar.setAttribute('aria-hidden', 'true');
  function count() {
    const { read, right } = tally(rules, shown.said);
    $('count').textContent = read ? `${right} of ${read}` : '';
    soFar.hidden = !read;
  }

  // The mistakes in the order in which they are read, so that both kinds come up.
  const mistakes = () => order.filter((at) => shown.said[at] !== undefined && shown.said[at] !== rules[at][1]);
  const slip = button('Show me a mistake', 'answer', () => { const wrong = mistakes(); pick(wrong[(wrong.indexOf(picked) + 1) % wrong.length]); reveal($('case')); });
  slip.disabled = true;
  $('slip').append(slip);
  const reveal = (node) => node.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });

  function draw() {
    faces.forEach((_, at) => put(at));
    count();
    const { read, right, missed, extra } = tally(rules, shown.said);
    const done = read === rules.length;
    const time = shown.ms ? `, read in ${(shown.ms / 1000).toFixed(1)} seconds on this computer` : '';
    $('told').replaceChildren(...(done ? [
      make('span', 'unseen', `${right} of ${rules.length} `), `right${time}. `,
      make('b', '', `${some(missed + extra, 'mistake', 'mistakes')}: `), `it missed ${some(missed, 'way round', 'ways round')} and grinned at ${some(extra, 'rule that holds', 'rules that hold')}. `, ...(who === 'espejo' && !page ? smiles(shown) : [ABOUT[who][Number(page)]]),
    ] : [soFar]));
    const [caught, quiet] = [half - missed, rules.length - half - extra];
    walls.querySelectorAll('p span').forEach((node, turn) => { node.textContent = done ? `${[caught, quiet][turn]} of ${[half, rules.length - half][turn]} do.` : ''; });
    // The three side by side, once there is something to compare them with.
    names.forEach((node, turn) => {
      const name = WHO[turn][0];
      const other = done && tally(rules, sitting(name).said);
      node.lastChild.textContent = !done ? '' : other.read < rules.length ? 'not read yet' : some(rules.length - other.right, 'mistake', 'mistakes');
    });
    slip.disabled = !done || missed + extra === 0;
    tell();
  }

  // What the workers leave unread, this page reads a little at a time.
  const here = async ([text]) => {
    await new Promise((next) => { setTimeout(next); });
    await eye.ahead(forEye(text));
    return [sureness(eye, text)];
  };
  async function read(one) {
    let since = 0;
    let finish;
    const finished = new Promise((done) => { finish = done; });
    const lane = async (ask, many) => {
      while (ask && one === shown && one.left.length > 0) {
        since ||= performance.now();
        const next = one.left.splice(0, many);
        const said = await ask(next.map((at) => parts(at, one.page).join(' '))).catch(() => null);
        if (!said) { one.left.unshift(...next); return; }
        next.forEach((at, turn) => { one.said[at] = said[turn] > 0; one.half[at] = !one.page && said[turn] > 0 && said[turn] < WIDE; });
        if (tally(rules, one.said).read === rules.length) finish();
        if (one !== shown) return;
        if (!still.matches) next.forEach(put);
        count();
      }
    };
    // With everything read, nobody waits for a worker that is still on its way.
    await Promise.race([finished, Promise.all(team.map(async (ready) => lane(await ready, 5))).then(() => lane(here, 1))]);
    if (since) one.ms += performance.now() - since;
    if (one === shown) draw();
  }

  // One reading at a time: whoever leaves one half way finds it where it was.
  let reading = Promise.resolve();
  function show() {
    shown = sitting(who);
    draw();
    const one = shown;
    if (one.left.length > 0) reading = reading.then(() => read(one));
  }

  // The rule of one face, in large letters, and what it should have done.
  let picked = -1;
  function pick(at) {
    if (picked >= 0) faces[picked].removeAttribute('aria-selected');
    picked = at;
    faces[at].setAttribute('aria-selected', 'true');
    walls.setAttribute('aria-activedescendant', faces[at].id);
    tell();
  }
  function tell() {
    slip.textContent = 'Show me a mistake';
    if (picked < 0) return;
    const [text, way, places = []] = rules[picked];
    const grins = shown.said[picked];
    const wrong = mistakes();
    const which = wrong.indexOf(picked) + 1;
    if (which) slip.textContent = 'Next mistake';
    const around = parts(picked, page);
    const all = around.join(' ');
    // A place in the text for the network, words for the other two. If it is the whole rule there is
    // nothing to point at.
    const saw = grins ? readers[who](kit, around).map((one) => (one.to ? all.slice(one.from, one.to) : one)) : [];
    $('case').replaceChildren(
      make('p', '', which ? `Mistake ${which} of ${wrong.length}. ` : '', make('b', '', verdict(way, grins, saw.includes(text) ? '' : saw[0], shown.half[picked]))),
      make('p', 'rule', ...marked(text, places.map(([from, to]) => ({ from, to })))),
    );
    $('around').textContent = page ? `Around it: ${around.filter((words) => words !== text).join(' ')}` : '';
  }
  walls.addEventListener('click', ({ target }) => {
    const one = target.closest('.little');
    if (one) { pick(faces.indexOf(one)); reveal($('case')); }
  });
  walls.addEventListener('keydown', (event) => {
    const row = getComputedStyle(open).gridTemplateColumns.split(' ').length;
    const to = { ArrowRight: picked + 1, ArrowLeft: picked - 1, ArrowDown: picked < 0 ? 0 : picked + row, ArrowUp: picked - row, Home: 0, End: rules.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    pick(Math.max(0, Math.min(rules.length - 1, to)));
    reveal(faces[picked]);
  });

  const tabs = (place, options, choose) => {
    const nodes = options.map(([value, words]) => button(words, 'tab', () => { choose(value); press(value); show(); }));
    const press = (now) => nodes.forEach((node, turn) => node.setAttribute('aria-pressed', String(options[turn][0] === now)));
    press(options[0][0]);
    $(place).append(...nodes);
    return nodes;
  };
  const names = tabs('exam-who', WHO, (value) => { who = value; });
  names.forEach((node) => node.append(' ', make('small')));
  tabs('exam-how', HOW, (value) => { page = value; });

  // It starts by itself with half of the wall in view, or when the wall fills half of the screen.
  const watch = new IntersectionObserver((entries) => {
    const { intersectionRatio, intersectionRect } = entries.at(-1);
    if (intersectionRatio < 0.5 && intersectionRect.height < innerHeight / 2) return;
    watch.disconnect();
    show();
  }, { threshold: Array.from({ length: 11 }, (_, step) => step / 20) });
  watch.observe(walls);
}
