// Every text that people or AI agents follow at this company. You change it here and the
// reflection reads along; the phones get the new words when you stop.

import { BOOK, closeAll, forEye, forPhones, inParts, isForAgents, newText, noted, readsAs, size, survey } from '../engine/book.js';
import { askedBy, concerns } from '../engine/company.js';
import { isEnglish, proseOf } from '../engine/pages.js';
import { isDue, leave, lookBack, lookedAt } from '../engine/register.js';
import { whyNot, withAsks } from '../engine/ring.js';
import { STARTERS } from '../engine/starters.js';
import { thenSays } from '../engine/then.js';
import { writeText } from '../engine/twin.js';
import { isWord, wordText } from '../engine/word.js';
import { createWriter } from '../ui/writer.js';
import { change, company, ctx } from './ctx.js';
import { actions, big, button, capital, chips, choices, copy, date, field, h1, head, input, inWords, listed, make, many, p, plain, save, say, section, small, still, sure, textarea, wipe } from './parts.js';
import { book, countOf, eye, forgetReads, isRead, leftIn, load, read, readAll, readSlowly, wake } from './reading.js';
import { before, leaving, expire, noteLine, when } from './register.js';
import { tryIt } from './ring.js';

let shown = null; // the text that is open
let adding = null; // what the form starts with, while it is open
let busy = null; // the line that says how far it has got with new files
let met = null; // the rule that came in the link, once somebody has been taken to it

const FACE = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="round" cx="16" cy="16" r="15"/><g class="eyes"><ellipse cx="11" cy="13" rx="2" ry="2.8"/><ellipse cx="21" cy="13" rx="2" ry="2.8"/></g><path class="lips" d="M8.5 19Q16 27.5 23.5 19"/></svg>';
export function smiles(count, most = 5) {
  const node = make('span', `smiles${count ? '' : ' none'}`);
  node.innerHTML = FACE.repeat(Math.max(1, Math.min(count, most)));
  return node;
}
export const rounds = (count) => (count === 1 ? 'way round' : 'ways round');
const WHO = { people: 'People follow it', agent: 'An AI agent follows it' };

// Saved without drawing the screen again: somebody may be in the middle of a word. With the
// text it started from, it stops if somebody else has changed it since.
export const put = (id, values, base) => ctx.space.change((own) => {
  const at = own.book.findIndex((one) => one.id === id);
  if (at < 0) throw new Error('Somebody took this text away. Copy what you wrote before you leave.');
  const { text } = own.book[at];
  if (base !== undefined && text !== base) throw Object.assign(new Error('Somebody else changed this text.'), { theirs: text });
  writeText(eye, own, at, values, ctx.day);
});

/* ---- all of them ---- */

// Word documents too: they are opened here, like everything else.
const textIn = async (file) => (isWord(file.name) ? wordText(new Uint8Array(await file.slice(0, 20_000_000).arrayBuffer())) : file.slice(0, 4 * BOOK.all).text());
async function addFiles(files) {
  const unread = [];
  const texts = await Promise.all([...files].map(async (file) => {
    const text = await textIn(file).catch(() => '');
    if (!text.trim() || text.includes('\0')) { unread.push(file.name); return null; }
    return { name: file.name.replace(/\.\w+$/, ''), who: isForAgents(file.name, text) ? 'agent' : 'people', text };
  }));
  await add(texts.filter(Boolean), unread);
}
let refused = ''; // what did not fit the last time, until the next click
async function add(texts, unread = []) {
  if (busy) return;
  let room = BOOK.all - book().reduce((sum, { text }) => sum + size(text), 0);
  let places = BOOK.texts - book().length;
  const fits = [];
  const left = [];
  busy = p('', 'lead');
  busy.setAttribute('role', 'status');
  adding = null;
  ctx.draw();
  await load();
  for (const [turn, whole] of texts.entries()) {
    const parts = inParts(whole);
    const large = size(whole.text);
    if (large > room || parts.length > places) { left.push(whole.name); continue; }
    room -= large;
    places -= parts.length;
    for (const one of parts) {
      busy.textContent = `${texts.length > 1 ? `${turn + 1} of ${texts.length}. ` : ''}${one.name}`;
      await eye.ahead(forEye(one.text));
      fits.push(noted(eye, null, newText({ ...one, day: ctx.day }), ctx.day));
    }
  }
  const here = busy;
  busy = null;
  refused = [
    unread.length > 0 ? `${unread.join(', ')}: there is no text in it that can be read. Word (.docx), Markdown and plain text can.` : '',
    left.length > 0 ? `There was no room for ${left.length === 1 ? `\u201c${left[0]}\u201d` : many(left.length, 'text')}. A space holds ${BOOK.texts} texts and about ${BOOK.all / 1000},000 characters.` : '',
  ].filter(Boolean).join(' ');
  if (fits.length > 0) await ctx.space.change((own) => { own.book = [...(own.book ?? []), ...fits]; });
  if (fits.length === 1 && !refused) shown = fits[0].id;
  if (here.isConnected) ctx.draw();
}

// The texts to start from, without the ones that the company has already.
const starters = () => STARTERS.filter(({ name }) => !book().some((one) => one.name === name));
const isStarter = (value, key) => !value.trim() || STARTERS.some((one) => one[key] === value);
function form() {
  const name = input({ value: adding.name ?? '', maxLength: 60, placeholder: 'Visitors at reception' });
  const box = textarea({ value: adding.text ?? '', rows: 10, maxLength: BOOK.all, placeholder: 'Paste it here. Markdown is fine.' });
  let who = adding.who ?? 'people';
  const whose = chips('who', 'radio', 'Who follows it?', { people: 'People', agent: 'An AI agent' }, [who], (value) => { who = value; });
  const problem = p('', 'problem');
  problem.setAttribute('role', 'alert');
  const holds = () => say('Nothing in it for me. Do change something.', 'stuck');
  if (adding.text) holds(); else say('Read it to me slowly.', 'watching');
  // What somebody has written themselves is never lost with one click.
  const start = (one) => sure(one.name, 'It replaces what you wrote. Sure?', () => {
    if (isStarter(name.value, 'name')) name.value = one.name;
    ({ who } = one);
    whose.querySelector(`[value=${who}]`).checked = true;
    box.value = one.text;
    problem.textContent = '';
    box.focus({ preventScroll: true });
    box.setSelectionRange(0, 0);
    box.scrollTop = 0;
    holds();
  }, 'plain', () => !isStarter(box.value, 'text'));
  return [
    head('Add a text.', 'Whatever somebody follows when a stranger asks: a policy, a checklist, a runbook, the instructions of an AI agent.'),
    make('div', 'sheet form', field('What is it called?', name), whose, field('The text', box),
      starters().length > 0 ? make('div', 'starters', make('p', '', make('b', '', 'Start from one that holds.'), ' Change it until it is yours.'), ...starters().map(start)) : null, problem,
      actions(big('Read it', () => {
        if (!box.value.trim()) { problem.textContent = 'Paste the text first.'; return; }
        return add([{ name: name.value.trim() || 'No name yet', who, text: box.value }]);
      }), plain('Leave it', () => { adding = null; ctx.draw(); }))),
  ];
}

const cannot = (one) => !isEnglish(one.text);
// Somebody may find a text on a phone that they never put there: a campaign did.
function rungIn(one) {
  const asking = askedBy(company(), one);
  const teams = company().teams.filter((team) => asking.some((campaign) => concerns(campaign, team)));
  return teams.length > 0 && p(`${listed(asking.map(({ name }) => `\u201c${name}\u201d`))} ${asking.length === 1 ? 'has' : 'have'} it on the phones of ${teams.length === company().teams.length ? 'every team' : listed(teams.map(({ name }) => name))} until you stop it.`, 'fine');
}
const followed = ({ who, owner }) => `${WHO[who]}.${owner ? ` ${capital(owner)} answers for it.` : ''}`;
function list() {
  const texts = book().map((one) => ({ one, ways: countOf(one) })).sort((a, b) => b.ways - a.ways);
  const problem = p(refused, 'problem');
  problem.setAttribute('role', 'alert');
  refused = '';
  if (!book().every(isRead)) wake(problem);
  const all = leftIn();
  if (all === null) return [head('Your rules.', 'The reader is waking up.'), problem];
  const carried = new Set(forPhones(book()).map(({ id }) => id));
  const onPhones = (one) => (one.who !== 'people' ? '' : !one.phones ? (askedBy(company(), one).length > 0 ? ', and a campaign has it on its phones' : '') : carried.has(one.id) ? ', and it is on their phones' : ', and there is no room for it on their phones');
  const files = Object.assign(make('input'), { type: 'file', multiple: true, accept: '.docx,.docm,.dotx,.md,.txt,.mdx,.prompt,text/plain,text/markdown', hidden: true });
  files.addEventListener('change', () => addFiles(files.files));
  const buttons = actions(big('Add a text', () => { adding = {}; ctx.draw(); }), small('Add files', () => files.click()), files, all > 0 ? null : texts.length ? small('Save a report', report) : null);
  if (texts.length === 0) {
    say('What nobody writes down, I love.', 'amused');
    return [head('What do people follow here?', 'Policies, checklists, the instructions of your AI agents. It reads them on this computer and shows where somebody could get round them.'), buttons,
      section('Start from one that holds', p('Change it until it is yours.'), make('div', 'kinds', ...STARTERS.map((one) => {
        const row = button(one.name, 'way', () => { adding = one; ctx.draw(); scrollTo({ top: 0, behavior: 'instant' }); });
        row.append(make('small', '', one.text.split('\n').find((line) => line.endsWith('.'))));
        return row;
      })))];
  }
  say(all === 0 ? 'I have nothing to do here.' : all > 4 ? 'So many ways. So little time.' : `Just ${inWords(all)}. That will do.`, all === 0 ? 'stuck' : 'grin');
  return [
    head(all === 0 ? 'No way round found.' : `${capital(inWords(all))} ${rounds(all)} your rules.`, `${many(texts.length, 'text')}, read on this computer. It judges one sentence at a time and can miss things, so a person has the last word.`),
    problem, buttons,
    make('ul', 'texts', ...texts.map(({ one, ways }) => {
      const row = button('', 'textrow', () => { shown = one.id; ctx.draw(); scrollTo({ top: 0 }); });
      const first = one.history?.[0]?.ways ?? ways;
      row.append(smiles(ways), make('span', 'name', make('b', '', one.name), make('small', '', `${WHO[one.who]}${onPhones(one)}${isDue(one, ctx.day) ? `. Nobody has looked at it since ${when(lookedAt(one))}` : ''}`)), make('span', 'figure', cannot(one) ? 'Not in English' : ways ? `${ways} ${rounds(ways)}` : 'None found', first > ways ? make('small', '', `it was ${first}`) : null));
      return make('li', '', row);
    })),
    all > 0 ? actions(small('Save a report', report)) : null,
  ];
}

// What to hand over to whoever owns each text.
async function report() {
  await readAll();
  const lines = book().flatMap((one) => {
    const { ways, left } = survey(eye, one);
    return [`## ${one.name}`, '', `${followed(one)} Last looked at on ${when(lookedAt(one))}. ${ways.length ? `${ways.length} ${rounds(ways.length)}.` : 'No way round found.'}${one.history?.[0]?.ways > ways.length ? ` It was ${one.history[0].ways} on ${date(one.history[0].day)}.` : ''}`, '',
      ...ways.flatMap(({ words, says, why, how, ways: [best] }) => [`- “${words}”`, `  ${why} Somebody would say: ${says}`, `  ${best && !best.gone ? `Write instead: ${readsAs(best)}` : how}`]),
      ...left.map((way) => `- “${way.words}” is left as it is. ${noteLine(one, way) ?? ''}`.trimEnd()), ''];
  });
  save(`rules-${ctx.day}.md`, 'text/markdown', [`# ${company().name}: ways round our rules`, '', `Read by Espejo on ${date(ctx.day, { day: 'numeric', month: 'long', year: 'numeric' })}. It judges one sentence at a time and can miss things.`, '', ...lines].join('\n'));
}

/* ---- one of them ---- */

// One way round, with what the reflection would say, what the text says then (`thenSays`, if
// whoever calls can tell), why, what to write instead, and why somebody left it as it is.
export function wayRow({ words, says, name, why, how, ways, then = null, note = null }, turn, ...more) {
  const title = make('h3', '', `“${says}”`);
  const struck = then?.struck ? make('s', '', then.struck.trim()) : null;
  struck?.setAttribute('aria-hidden', 'true');
  return make('li', 'says missing', smiles(1),
    make('div', '', title, p(make('mark', 'weak', words)), then && make('p', 'then', 'Then this text says: ', struck, struck && ' ', make('b', '', then.does)), p(`${name}. ${why}${ways.length ? '' : ` ${how}`}`), note && p(note, 'note')),
    choices(title, ...ways.map((repair, index) => (index ? plain : small)(repair.label, () => turn(repair))), ...more));
}

// What somebody looked at in a text and left as it is, to be able to change their mind.
export function asItIs(one, left, again) {
  const node = make('details', 'maybe', make('summary', '', `You left ${inWords(left.length)} as ${left.length === 1 ? 'it is' : 'they are'}`), make('ul', 'rules', ...left.map((way) => wayRow({ ...way, ways: [], note: noteLine(one, way) }, null, again(way)))));
  node.hidden = left.length === 0;
  return node;
}

// What is not saved yet stays in this tab, so that loading the page again loses nothing.
const DRAFT = 'espejo.draft.';
const drafts = {
  get(id) { try { return JSON.parse(sessionStorage.getItem(DRAFT + id)); } catch { return null; } },
  set(id, draft) { try { sessionStorage.setItem(DRAFT + id, JSON.stringify(draft)); } catch { /* no room in this tab: it is saved in a moment anyway */ } },
  drop(id) { sessionStorage.removeItem(DRAFT + id); },
  dropAll() { for (const key of Object.keys(sessionStorage)) if (key.startsWith(DRAFT)) sessionStorage.removeItem(key); },
};

function single(one) {
  const draft = drafts.get(one.id);
  let base = draft?.base ?? one.text; // what the company has, as far as this window knows
  const sheet = make('div', 'sheet long writing', make('div', 'page', Object.assign(make('div', 'ink')), Object.assign(textarea({ value: draft?.text ?? one.text, maxLength: BOOK.each }), { rows: 1 })));
  sheet.querySelector('.ink').setAttribute('aria-hidden', 'true');
  sheet.querySelector('textarea').setAttribute('aria-label', one.name);
  const title = make('h2', '', '');
  const holes = make('ul', 'rules');
  const trying = tryIt(() => onward());
  const next = make('div', 'actions');
  const maybe = make('details', 'maybe');
  let asis = asItIs(one, []);
  let once = before(one, goBack);
  const tools = make('div', 'actions');
  const kept = p('', 'fine kept');
  kept.setAttribute('role', 'status');
  const past = []; // the text before each repair, to go back one at a time
  let parting = 0; // how long it takes to say goodbye to a way round, before it asks anything
  let smile = null; // the one that it has on, if there is a way round
  let timer = 0;
  const now = () => ({ ...one, text: writer.text });

  /* ---- keeping it ---- */

  async function keep() {
    clearTimeout(timer);
    const { text } = writer;
    if (text === base) { drafts.drop(one.id); onward(); return; }
    kept.textContent = 'Saving…';
    try {
      await put(one.id, { text }, base);
      base = text;
      one.text = text;
      remember();
      if (writer.text !== text) return;
      drafts.drop(one.id);
      kept.textContent = 'Saved.';
      onward();
    } catch (error) {
      if (error.theirs !== undefined) return clash(error.theirs);
      const again = error.message === 'offline';
      kept.textContent = again ? 'Not saved yet: there is no connection. It keeps trying, so leave this open.' : `Not saved. ${error.message}`;
      if (again && sheet.isConnected) timer = setTimeout(keep, 4000);
    }
  }
  // Two people had it open. Nobody's words are lost without asking.
  function clash(theirs) {
    kept.replaceChildren('Somebody else changed this text while you had it open. ',
      plain('Show me theirs', () => { past.push(writer.text); base = theirs; writer.set(theirs); drafts.drop(one.id); look(); kept.textContent = 'These are their words. Undo brings yours back.'; }), ' ',
      plain('Keep mine', () => { base = theirs; return keep(); }));
  }
  // What it said before changes with it. Whoever is reading that goes on reading it.
  function remember() {
    const { day, past } = book().find(({ id }) => id === one.id);
    Object.assign(one, { day, past });
    const node = before(one, goBack);
    const here = once.contains(document.activeElement);
    node.open = once.open;
    once.replaceWith(node);
    once = node;
    if (here) node.firstChild.focus({ preventScroll: true });
  }
  const soonKept = () => { clearTimeout(timer); drafts.set(one.id, { base, text: writer.text }); kept.textContent = ''; timer = setTimeout(keep, 1200); };

  /* ---- reading it ---- */

  const decide = (values) => { Object.assign(one, values); look(); return put(one.id, values).then(onward); };
  const asked = (way) => leaving(one, way, (answer, line) => {
    parting = 1500;
    const kept = decide(leave(one, way.words, answer, ctx.day));
    say(line, smile ?? 'amused');
    return kept;
  });
  const lookAtIt = (way) => plain('Look at it again', () => decide(lookBack(one, way.words)));
  function look() {
    if (!sheet.isConnected) return;
    const { ways, less, left, sound } = survey(eye, now());
    writer.mark([...ways.map(({ from, to }) => ({ from, to, kind: 'hole' })), ...sound.filter(({ from, to }) => !ways.some((way) => way.from < to && from < way.to)).map(({ from, to }) => ({ from, to, kind: 'firm' }))]);
    title.textContent = cannot(now()) ? 'It only reads English' : ways.length ? `${capital(inWords(ways.length))} ${rounds(ways.length)} it` : 'No way round found';
    smile = ways[0]?.shape ?? null;
    if (renew) renew.hidden = smile !== null; // it does not hold while somebody can get round it
    if (smile || cannot(now())) { trying.hide(); next.replaceChildren(); }
    if (!trying.on) say(cannot(now()) ? 'Lovely. I can’t read a word of it.' : smile ? ways[0].says : past.length ? 'I liked that part.' : 'Fine.', smile ?? 'stuck');
    const prose = proseOf(writer.text);
    const row = (way) => wayRow({ ...way, then: thenSays(prose, way), note: noteLine(one, way) }, ({ text }) => turn(text, way === ways[0]), asked(way));
    holes.replaceChildren(...ways.map(row));
    holes.querySelector('.choices .answer')?.classList.add('now'); // one thing to do first
    maybe.hidden = less.length === 0;
    maybe.replaceChildren(make('summary', '', `It is less sure about ${less.length === 1 ? 'one more' : `${inWords(less.length)} more`}`), make('ul', 'rules', ...less.map(row)));
    const list = asItIs(one, left, lookAtIt);
    list.open = asis.open;
    asis.replaceWith(list);
    asis = list;
    tools.classList.toggle('changed', past.length > 0);
    tools.replaceChildren(...[ways.length > 1 && ways.some(({ ways: list }) => list.some(({ gone }) => !gone)) ? small('Close what it can', () => turn(closeAll(eye, now()), true)) : null, past.length ? plain('Undo', back) : null, copy('Copy it', () => writer.text), plain('Save as a file', () => save(`${one.name.replace(/[^\p{L}\p{N} _-]+/gu, '')}.md`, 'text/markdown', writer.text))].filter(Boolean));
  }
  // The smile goes with the words that it came from.
  async function turn(text, wipes) {
    const worn = wipes && smile;
    past.push(writer.text);
    parting = 1500;
    await writer.turnInto(text, { pace: 12, ...(worn && { rub: (much) => wipe(worn, much) }) });
    look();
    soonKept();
    return keep();
  }
  async function back() { await writer.turnInto(past.pop(), { pace: 12 }); look(); soonKept(); return keep(); }
  // What it said some other day, written again on the same sheet.
  function goBack(text) {
    sheet.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'instant' : 'smooth' });
    return turn(text);
  }

  /* ---- when it holds ---- */

  // Its first question or, if there is nothing to ask, the next text that somebody can get round.
  function onward() {
    const saved = book().find(({ id }) => id === one.id);
    if (!sheet.isConnected || !saved || smile || writer.text !== saved.text) return;
    const text = withAsks(eye, saved);
    if (!whyNot(text)) {
      next.replaceChildren();
      trying.ask(text, parting);
      return;
    }
    trying.hide();
    if (leftIn() === null) { readAll().then(onward); return; } // which one is next, it still has to read
    const [open] = book().filter((other) => other.id !== one.id && countOf(other) > 0).sort((a, b) => countOf(b) - countOf(a));
    const go = async (id) => { await keep(); shown = id; ctx.draw(); scrollTo({ top: 0 }); };
    next.replaceChildren(...[open ? big(`Next: ${open.name}`, () => go(open.id)) : big('Back to your rules', () => go(null)),
      text.who === 'people' && text.quiet?.length > 0 && text.asks.length > 0 ? plain('Ask its questions again', () => put(one.id, { quiet: [] }).then(onward)) : null].filter(Boolean));
  }

  // In a very long text it waits until your hands stop.
  let soon = 0;
  const writer = createWriter(sheet, { change: () => {
    clearTimeout(soon);
    if (writer.text.length < 15_000) look();
    else soon = setTimeout(look, 160);
    soonKept();
  } });
  // On a small screen, the rule that somebody brought and what comes next are in view at once.
  function meet() {
    if (one.id !== ctx.mine || one.id === met) return;
    met = one.id;
    const { bottom } = (trying.on ? trying.node : holes).getBoundingClientRect();
    if (matchMedia('(max-width: 1080px)').matches && scrollY === 0 && bottom > innerHeight) heading.scrollIntoView({ behavior: still.matches ? 'instant' : 'smooth' });
  }
  requestAnimationFrame(() => { look(); if (draft) keep(); else onward(); meet(); });

  /* ---- what it is ---- */

  const standing = () => `${followed(one)}${one.id === ctx.mine ? '' : ` Last changed on ${when(one.day)}${one.checked > one.day ? `, and looked at on ${when(one.checked)}` : ''}.${isDue(one, ctx.day) ? ' Nobody has looked at it since.' : ''}`}`;
  const heading = head(one.name, standing());
  const retell = (values) => { Object.assign(one, values); heading.querySelector('.lead').textContent = standing(); return put(one.id, values); };
  const name = input({ value: one.name, maxLength: 60 });
  name.addEventListener('change', () => {
    const words = name.value.trim();
    if (!words) { name.value = one.name; return; }
    one.name = words;
    heading.querySelector('h1').textContent = words;
    put(one.id, { name: words });
  });
  const phones = Object.assign(make('input'), { type: 'checkbox', checked: one.phones });
  phones.setAttribute('role', 'switch');
  phones.addEventListener('change', () => put(one.id, { phones: phones.checked }).then(onward));
  const who = chips('who', 'radio', 'Who follows it?', { people: 'People', agent: 'An AI agent' }, [one.who], async (value) => { await keep(); await put(one.id, { who: value, phones: false }); ctx.draw(); });
  const owner = input({ value: one.owner ?? '', maxLength: 60 });
  owner.addEventListener('change', () => retell({ owner: owner.value.trim() }));
  // Somebody read it again and nothing had to change. It is in front only when it is due.
  const due = isDue(one, ctx.day);
  const holds = small('Still holds', async () => {
    await retell({ checked: ctx.day });
    holds.textContent = 'Looked at today';
    holds.disabled = true;
    say('You read it again. All of it?', 'stuck');
  });
  const renew = lookedAt(one) === ctx.day ? null : due ? holds : actions(holds, p('You have read it again, and nothing has to change.', 'fine'));
  return [
    heading,
    actions(plain('All your rules', async () => { await keep(); shown = null; ctx.draw(); }), due && renew),
    make('div', 'pageview', make('div', 'said', sheet, tools, kept, make('p', 'fine', make('mark', 'weak', 'Orange'), ' is a way round. ', make('mark', 'firm', 'Underlined'), ' is a check that somebody has to pass. It can miss things: you have the last word.')),
      make('div', 'part reads', title, holes, trying.node, next, maybe, asis,
        cannot(one) ? p('The reader learned English only, so it cannot say anything about this text. People can still carry it on their phones.', 'fine') : null,
        one.who === 'people' ? make('label', 'switch', make('span', '', 'Carry it on their phones', make('small', '', 'So that people can look it up while a stranger is waiting. Whoever has a team’s link can read it too.')), phones) : null,
        one.phones ? null : rungIn(one),
        once,
        make('details', 'maybe', make('summary', '', 'Its name, and who follows it or answers for it'), field('What is it called?', name), who, field('Who answers for it?', owner, 'A role, like “Facilities”, and never a person’s name.'), due ? null : renew,
          actions(sure('Take this text away', 'Yes, take it away', () => { shown = null; drafts.drop(one.id); return change((own) => { own.book = own.book.filter(({ id }) => id !== one.id); }); }))))),
  ];
}

export function rules() {
  expire();
  if (busy) return [make('header', 'head', h1('Reading.'), busy)];
  if (adding) return form();
  const one = book().find(({ id }) => id === shown);
  if (!one) return list();
  if (isRead(one)) return single(structuredClone(one));
  const title = head(one.name, 'Reading it.');
  readSlowly(one).then(() => { if (title.isConnected) ctx.draw(); });
  return [title];
}
// Which text to open, from anywhere else in the console.
export const showText = (id) => { shown = id; adding = null; };
// Back to the list, from the menu.
export const allRules = () => { shown = null; adding = null; };
export const forgetRules = () => { allRules(); busy = null; forgetReads(); drafts.dropAll(); };
