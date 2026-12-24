// What people practise: the page the help desk follows. It is read twice. Our own reader finds
// the sentences that whoever asks can get past. Which of the eleven rules it has comes from
// the AI in the browser, if there is one, or from a person, who always has the last word.

import { languageOf, pageState, questionsFor } from '../engine/company.js';
import { closeAll, survey } from '../engine/book.js';
import { waysIn } from '../engine/graph.js';
import { applies, carry, cutPage, emptyReading, fewest, moveAsks, newWords, PAGE, settle, writeRule } from '../engine/page.js';
import { proseOf } from '../engine/pages.js';
import { leave, lookBack } from '../engine/register.js';
import { thenSays } from '../engine/then.js';
import { twinOf, writePage } from '../engine/twin.js';
import { RULES } from '../learn/more.js';
import { change, company, ctx } from './ctx.js';
import { actions, big, button, capital, choices, copy, date, door, doors, h2, head, inWords, make, p, plain, plural, say, small, textarea } from './parts.js';
import { eye, isRead, load, pageAsText, readSlowly } from './reading.js';
import { leaving, expire, noteLine } from './register.js';
import { asItIs, rounds, wayRow } from './rules.js';
import * as reader from '../ui/reader.js';

let editing = false;
let undo = []; // pages before the last changes, while this window is open
let busy = null;

const DOORS = { partner: 'Somebody else answers the phone at times', portal: 'People get back in on a web page' };
const nameOf = (id) => RULES[id]?.name[0] ?? ctx.map.habits[id].short;
const ways = (page) => waysIn(ctx.map, pageState(ctx.map, { page })).length;

// Every change is saved as it is made, and the phones get the new sentences.
async function put(page) {
  const { page: before } = company();
  if (before) undo = [...undo, before].slice(-30);
  if (twinOf(company())) await load();
  return change((own) => {
    const history = [...(own.page?.history ?? [])];
    if (Object.keys(questionsFor(ctx.map, { page })).length === 0) {
      const now = ways(page);
      if (history.at(-1)?.day === ctx.day) history.pop();
      if (history.at(-1)?.ways !== now) history.push({ day: ctx.day, ways: now });
    }
    writePage(eye, own, { ...page, day: ctx.day, history: history.slice(-40) }, ctx.day);
    if (!before) own.language = languageOf(page.text);
  });
}

/* ---- writing it, and having it read ---- */

async function read(text, problem) {
  const cut = cutPage(text);
  if (text.trim().length < PAGE.min) { problem.textContent = 'Write a few sentences first.'; return; }
  if (cut.length > PAGE.sentences) { problem.textContent = `That is more than ${PAGE.sentences} sentences. Keep the part about locked accounts.`; return; }
  const old = company().page;
  const reading = old ? carry(old.reading, cutPage(old.text), cut) : emptyReading(ctx.map);
  // With nothing to read it, nobody knows yet what it says: that is not the same as silence.
  const byHand = { text, reading, said: old?.said ?? {}, fine: old?.fine ?? [], notes: old?.notes ?? {}, unread: true };
  editing = false;
  if ((await reader.ready()) !== 'yes' || languageOf(text) !== 'en') return put(byHand); // it never downloads one by itself

  const stop = new AbortController();
  busy = { done: 0, all: 1, stop };
  ctx.draw();
  try {
    const found = await reader.read(ctx.map, cut, { signal: stop.signal, step: (done, all) => { Object.assign(busy, { done, all }); showProgress(); } });
    await put({ ...byHand, unread: false, asks: found.asks, reading: old && !old.unread ? settle(old.reading, cutPage(old.text), found.reading, cut) : found.reading });
  } catch {
    await put(byHand);
  } finally {
    busy = null;
    ctx.draw();
  }
}

function showProgress() {
  const bar = document.getElementById('reading');
  if (bar && busy) bar.style.setProperty('--at', busy.done / busy.all);
}

function write() {
  const { page } = company();
  const box = textarea({ rows: 14, maxLength: PAGE.max, value: page?.text ?? '', placeholder: 'Paste it here, or write it as you would tell a new colleague.' });
  box.setAttribute('aria-label', 'The page your help desk follows when somebody is locked out');
  const problem = p('', 'problem');
  problem.setAttribute('role', 'alert');
  const how = p('', 'fine');
  // It may already be among the texts of "Your rules".
  const known = page ? [] : (company().book ?? []).filter(({ who, text }) => who === 'people' && text.length <= PAGE.max);
  const from = known.length === 0 ? null : make('div', 'actions', p('One of yours:', 'fine'), ...known.slice(0, 8).map(({ name, text }) => plain(name, () => { box.value = text; box.focus(); box.setSelectionRange(0, 0); box.scrollTop = 0; })));
  const tell = (state) => {
    how.textContent = {
      yes: 'It is read on this computer, by the AI that comes with your browser. The text goes nowhere else.',
      later: 'Our reader looks for sentences that somebody could get past, on this computer. Then it asks you whether the page has eleven rules. Your browser has an AI that can answer most of that for you, if you let it download it first: several gigabytes, once.',
      no: 'Our reader looks for sentences that somebody could get past, on this computer. Then it asks you whether the page has eleven rules. In Chrome on a computer, the AI of the browser can answer most of that for you.',
    }[state];
    fetching.hidden = state !== 'later';
  };
  const fetching = plain('Download it', async () => {
    fetching.disabled = true;
    try { await reader.fetchIt((part) => { fetching.textContent = `Downloading: ${Math.floor(100 * part)}%`; }); } catch { problem.textContent = 'The browser could not download it. It works without it too.'; }
    fetching.disabled = false;
    fetching.textContent = 'Download it';
    tell(await reader.ready());
  });
  fetching.hidden = true;
  reader.ready().then(tell);
  return [
    head(page ? 'Change the page.' : 'What does your help desk do when somebody is locked out?', 'The part about lost passwords, new phones and who may ask for them. Leave out names.'),
    from, box, problem, actions(big(page ? 'Read it again' : 'Read it', () => read(box.value, problem)), page ? plain('Leave it as it was', () => { editing = false; ctx.draw(); }) : plain('We don’t have one: start from ours', () => starter())), how, fetching,
  ];
}

// Eleven sentences that close everything, for whoever has nothing yet.
function starter() {
  let page = { text: '1. If you are locked out, ring the help desk. Whoever picks up that phone does this.', reading: null };
  page.reading = emptyReading(ctx.map);
  for (const id of Object.keys(ctx.map.habits)) page = writeRule(ctx.map, page.text, page.reading, id);
  put({ text: page.text, reading: page.reading, said: {}, fine: [] });
}

/* ---- what it says ---- */

// Orange for what lets somebody in, a line under what stops them. A way round can sit inside
// a sentence that is a rule, so the text is cut wherever one of them starts or ends.
function drawText(page, { habits, clues }, holes) {
  const { reading, text } = page;
  const open = new Set(Object.keys(reading.rules).filter((id) => !habits.includes(id)).flatMap((id) => reading.rules[id].hole).concat(waysIn(ctx.map, { habits, clues }).length > 0 ? Object.values(reading.doors).flat() : []));
  const firm = new Set(habits.flatMap((id) => reading.rules[id].rule));
  const marks = [
    ...holes.map(({ from, to }) => ({ from, to, kind: 'weak' })),
    ...cutPage(text).map(({ start, end }, index) => ({ from: start, to: end, kind: open.has(index + 1) ? 'weak' : firm.has(index + 1) ? 'firm' : '' })),
  ].filter(({ kind }) => kind);
  const edges = [...new Set([0, text.length, ...marks.flatMap(({ from, to }) => [from, to])])].sort((one, other) => one - other);
  const parts = [];
  for (const [index, from] of edges.slice(0, -1).entries()) {
    const to = edges[index + 1];
    const over = marks.filter((mark) => mark.from <= from && mark.to >= to).map(({ kind }) => kind);
    const kind = over.includes('weak') ? 'weak' : over[0] ?? '';
    if (parts.at(-1)?.kind === kind) parts.at(-1).words += text.slice(from, to);
    else parts.push({ kind, words: text.slice(from, to) });
  }
  return make('div', 'paper text', ...parts.map(({ kind, words }) => (kind ? make('mark', kind, words) : words)));
}

const linesOf = (page, numbers) => { const cut = cutPage(page.text); return numbers.map((n) => cut[n - 1]?.text).filter(Boolean); };

function withRule(page, id) {
  const { text, reading } = writeRule(ctx.map, page.text, page.reading, id);
  const { [id]: _, ...said } = page.said;
  const { [id]: __, ...asks } = moveAsks(page.asks ?? {}, cutPage(page.text), cutPage(text));
  return { ...page, text, reading, said, asks };
}
// From a window of the building: one of its sentences written in another way, or left as it is.
export const putPage = ({ text, ...left }) => { const { page: now } = company(); return put(text === undefined ? { ...now, ...left } : newWords(now, text)); };
const answered = (page, id) => { const { [id]: _, ...asks } = page.asks ?? {}; return asks; };

function ruleRow(id, page, holds) {
  const { rule, hole } = page.reading.rules[id];
  const lines = linesOf(page, holds ? rule : hole);
  const about = lines.length > 0 ? make('q', '', lines.join(' ')) : holds ? 'You said that it does. There is no sentence for people to read yet.' : page.said[id] === false ? 'You said that it doesn’t say this.' : 'It says nothing about this.';
  const quoted = holds && lines.length > 0;
  const title = make('h3', '', nameOf(id));
  return make('li', `says ${quoted ? 'quoted' : holds ? 'told' : 'missing'}`, door(!holds), make('div', '', title, p(about)),
    choices(title, quoted ? null : (holds ? plain : small)('Write it in', () => put(withRule(page, id))), button(holds ? 'It doesn’t say this' : 'It does say it', 'plain', () => put({ ...page, said: { ...page.said, [id]: !holds } }))));
}

// About one of its sentences when there is one to show, or about the whole page.
function question(id, page, numbers) {
  const lines = linesOf(page, numbers);
  const settleIt = (yes) => {
    if (lines.length === 0) return put({ ...page, said: { ...page.said, [id]: yes }, asks: answered(page, id) });
    const reading = structuredClone(page.reading);
    reading.rules[id] = yes ? { state: 'holds', rule: numbers, hole: [], sure: true } : { ...reading.rules[id], state: 'silent', rule: [] };
    return put({ ...page, reading, said: yes || !page.unread ? page.said : { ...page.said, [id]: false }, asks: answered(page, id) });
  };
  const title = make('h3', '', lines.length > 0 ? `Does this say it? “${nameOf(id)}”` : nameOf(id));
  return make('li', 'says asked', make('div', '', title, p(lines.length > 0 ? make('q', '', lines.join(' ')) : ctx.map.habits[id].text)),
    choices(title, small('Yes, always', () => settleIt(true)), small('No, or not always', () => settleIt(false))));
}

function review() {
  const { page } = company();
  const state = pageState(ctx.map, company());
  const words = survey(eye, pageAsText());
  const round = words.ways.length;
  const open = ways(page);
  const all = waysIn(ctx.map, { ...state, habits: [] }).length;
  const asks = questionsFor(ctx.map, company());
  const pending = Object.keys(asks);
  const useful = Object.keys(ctx.map.habits).filter((id) => applies(ctx.map, id, state.clues) && !pending.includes(id));
  const missing = useful.filter((id) => !state.habits.includes(id));
  const holding = useful.filter((id) => state.habits.includes(id));
  const { size, sets: [set] } = open > 0 ? fewest(ctx.map, state) : { size: 0, sets: [[]] };
  if (pending.length > 0) say('Say no. Go on.', 'amused');
  else if (open === 0 && round === 0) say('I’ve read it four times. There’s nothing in it for me.', 'stuck');
  else say(open > 6 ? 'I like this page. Don’t touch it.' : round > 0 ? words.ways[0].says : 'Nearly. I only need one.', round > 0 && open <= 6 ? 'grin' : 'amused');

  const undoOne = undo.length === 0 ? null : plain('Undo', () => { const last = undo.pop(); return change((own) => writePage(eye, own, last, ctx.day)); });
  const asked = (way) => leaving(page, way, async (answer, line) => {
    const left = leave(page, way.words, answer, ctx.day);
    await readSlowly({ ...pageAsText(), ...left });
    await put({ ...page, ...left });
    say(line, 'amused');
  });
  const again = (way) => plain('Look at it again', () => put({ ...page, ...lookBack(page, way.words) }));
  const tick = (id) => {
    const box = Object.assign(make('input'), { type: 'checkbox', checked: state.clues.includes(id) });
    box.addEventListener('change', () => put({ ...page, said: { ...page.said, [id]: box.checked } }));
    return make('label', '', box, DOORS[id]);
  };
  const paper = make('div', 'said', drawText(page, state, words.ways),
    make('p', 'fine', make('mark', 'weak', 'Orange'), ' lets somebody in. ', make('mark', 'firm', 'Underlined'), ' stops them.'),
    actions(small('Change the text', () => { editing = true; ctx.draw(); }), copy('Copy it', page.text), pending.length > 0 ? undoOne : null),
    make('fieldset', 'field', make('legend', '', 'How it works at your company'), make('div', 'chips', ...Object.keys(DOORS).map(tick))));
  const past = [round > 0 && h2(`${capital(inWords(round))} ${rounds(round)} its words`), round > 0 && make('ul', 'rules', ...words.ways.map((way) => wayRow({ ...way, then: thenSays(proseOf(page.text), way), note: noteLine(page, way) }, ({ text }) => put(newWords(page, text)), asked(way)))), asItIs(page, words.left, again)].filter(Boolean);
  if (pending.length > 0) {
    return [
      head(pending.length === 1 ? 'One question first.' : `${capital(inWords(pending.length))} questions first.`, page.unread ? 'Nobody has read the page for these rules yet, so nobody knows. Does it say them, with no exception? You answer, and then it counts.' : 'It is not sure what these sentences mean. You have the last word, and then it counts.'),
      make('div', 'pageview', paper, make('div', 'part', make('ul', 'rules', ...pending.map((id) => question(id, page, asks[id]))), ...past)),
    ];
  }
  const [first] = page.history ?? [];
  const before = first && first.ways > open ? ` On ${date(first.day)} this page left ${inWords(first.ways)} ${plural(first.ways)}.` : '';
  const canClose = words.ways.some(({ ways: list }) => list.some(({ gone }) => !gone));
  return [
    open > 0 ? head(`Your page leaves ${inWords(open)} ${plural(open)}.`, `${capital(inWords(size))} ${size === 1 ? 'sentence' : 'sentences'} would close ${open === 1 ? 'it' : 'every one of them'}. Fewer would not do: our code tried every smaller set.`)
      : round > 0 ? head(`${capital(inWords(round))} ${rounds(round)} its words.`, `It has every rule it needs.${before} But whoever asks can get past ${round === 1 ? 'one of its sentences' : 'some of its sentences'}.`)
        : head('It finds no way in.', `Now people have to follow it.${before}`),
    doors(open, all, 'page'),
    actions(open > 0 ? big(`Write ${size === 1 ? 'it' : `those ${inWords(size)}`} in`, () => put(set.reduce(withRule, page)))
      : round > 0 ? canClose && big('Close what it can', () => put(newWords(page, closeAll(eye, pageAsText()))))
        : big('Choose who practises it', () => ctx.go(company().teams.length > 0 ? 'campaigns' : 'teams')), undoOne),
    make('div', 'pageview', paper, make('div', 'part', ...past,
      missing.length > 0 && h2(`${capital(inWords(missing.length))} ${missing.length === 1 ? 'thing' : 'things'} it still has to say`), missing.length > 0 && make('ul', 'rules', ...missing.map((id) => ruleRow(id, page, false))),
      // What it says already is there for whoever doubts it, and out of the way of the rest.
      holding.length > 0 && make('details', 'maybe', make('summary', '', holding.length === 1 ? 'The one thing it says already' : `The ${inWords(holding.length)} things it says already`), make('ul', 'rules', ...holding.map((id) => ruleRow(id, page, true)))))),
    p('It assumes that one of your passwords has already leaked. The steps come from public advisories, not from your systems, so this does not measure your risk.', 'fine'),
  ];
}

export function page() {
  expire();
  if (busy) {
    const bar = make('div', 'reading', make('i'));
    bar.id = 'reading';
    bar.style.setProperty('--at', busy.done / busy.all);
    say('Read it to me slowly.', 'spying');
    return [head('It is reading your page.', 'On this computer, one sentence at a time. It takes about as long as you would.'), bar, actions(plain('Tick a list instead', () => busy?.stop.abort()))];
  }
  if (!company().page || editing) {
    say(company().page ? 'Go on. Add “unless it’s urgent”.' : 'No page yet? My favourite kind.', 'amused');
    return write();
  }
  const text = pageAsText();
  if (isRead(text)) return review();
  const title = head('Reading it.');
  readSlowly(text).then(() => { if (title.isConnected) ctx.draw(); });
  return [title];
}
export const forgetPage = () => { editing = false; undo = []; busy = null; };
