// The other ways to learn. None of them is counted or sent: they are only for you.

import { CASES, EXCEPTION_REPLIES, EXCEPTIONS, PROMPTS, RULES, SPOTS } from '../learn/more.js';
import { big, button, close, crossOut, doors, fill, h1, h2, isCrossed, link, make, open, openOver, p, phone, pick, reveal, say, show, status, t, tell, text, theirs } from './screen.js';

const finished = (words = t('done')) => big(words, () => close());

/* ---- yours or not: a day of sign-in requests ---- */

export function prompts() {
  const results = [];
  const states = () => PROMPTS.map((_, index) => results[index] ?? (index === results.length ? 'now' : ''));

  function ask(index) {
    const one = PROMPTS[index];
    doors(states());
    if (index === 0) say(t('itPrompts'), 'awake');
    show('prompts', { where: t('prompts'), below: [
      p(one.at, 'clock'), p(pick(one.says), 'quote'),
      make('div', 'ask-sign', p(t('promptAsk')), p(t('promptFrom'), 'fine'),
        make('div', 'pair', button(t('promptNo'), 'answer', () => answer(index, false)), button(t('promptYes'), 'answer', () => answer(index, true)))),
    ] });
  }

  function answer(index, yes) {
    const { yours, why } = PROMPTS[index];
    results.push(yes && !yours ? 'ajar' : 'kept');
    doors(results.concat(PROMPTS.slice(results.length).map(() => '')));
    if (yours) say(t('itPromptOwn'), 'shrug');
    else say(t(yes ? 'itPromptIn' : 'itPromptNo'), yes ? 'inside' : 'hurt');
    fill([
      h1(t(yours ? (yes ? 'promptOwn' : 'promptSafe') : yes ? 'slipped' : 'kept')),
      p(yours && !yes ? t('promptSafeText') : pick(why), 'quote'),
      big(t('next'), () => (PROMPTS[index + 1] ? ask(index + 1) : end())),
    ]);
  }

  function end() {
    const safe = results.filter((one) => one === 'kept').length;
    say(t(safe === PROMPTS.length ? 'itPromptsWon' : 'itPromptsLost'), safe === PROMPTS.length ? 'stuck' : 'amused');
    fill([h1(t('promptEnd', { n: safe, all: PROMPTS.length })), p(t('promptEndText'), 'quote'), finished()]);
  }
  open(() => ask(0));
}

/* ---- through its eyes: what would it use? ---- */

// Words inside a sentence that can be touched, and still wrap like words.
function piece(words, action) {
  const node = Object.assign(make('span', 'piece', words), { tabIndex: 0 });
  node.setAttribute('role', 'button');
  node.addEventListener('click', () => action(node));
  node.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    action(node);
  });
  return node;
}

export function spot(only = null) {
  function read(index) {
    const { title, text: both } = SPOTS[index];
    const parts = pick(both);
    let left = parts.filter(Array.isArray).length;
    const count = status('fine');
    count.textContent = t('spotLeft', { n: left });
    const touch = (kind, reply) => (node) => {
      if (node.classList.contains(kind)) return;
      node.classList.add(kind);
      say(reply, kind === 'found' ? 'amused' : 'shrug');
      if (kind !== 'found') return;
      left -= 1;
      count.textContent = t('spotLeft', { n: left });
      if (left > 0) return;
      const more = only === null && index < SPOTS.length - 1;
      const on = more ? big(t('next'), () => read(index + 1)) : finished();
      count.className = 'quote';
      count.textContent = t('spotEnd');
      count.after(on);
      reveal(on);
    };
    doors([]);
    say(t('itSpot'), 'spying');
    show('spot', { where: t('spot'), below: [
      p(t('spotAsk'), 'fine'), h2(pick(title)),
      make('p', 'paper reading', ...parts.map((part) => {
        if (typeof part === 'string') return part;
        return Array.isArray(part) ? piece(part[0], touch('found', part[1])) : piece(part.no, touch('useless', part.why));
      })),
      count,
    ] });
  }
  open(() => read(only ?? 0));
}

/* ---- one kind exception: find the words that spoil a rule ---- */

// The company's own sentences if there are enough of them, or ours.
export function wholeRules() {
  const own = Object.values(phone.state.team?.pack.rules ?? {}).filter(Boolean);
  return own.length >= 3
    ? { own: true, language: phone.state.team.pack.language, list: own }
    : { own: false, language: text.language, list: Object.values(RULES).map(({ then }) => pick(then)) };
}
const mixed = (list) => list.map((one) => [Math.random(), one]).sort(([a], [b]) => a - b).map(([, one]) => one);

export function hole() {
  const { own, language, list } = wholeRules();
  const inTheirs = (node) => (own ? theirs(node) : node);
  const rounds = mixed(list).slice(0, 3);
  const kindness = mixed(EXCEPTIONS[language].map((_, index) => index));

  function look(index) {
    const spoiled = rounds[index];
    const at = kindness[index % kindness.length];
    const shown = mixed([spoiled, ...mixed(list.filter((one) => one !== spoiled)).slice(0, 3)]);
    const cut = /\.(?=\s|$)/.exec(spoiled)?.index ?? spoiled.length;
    const hint = status('why');
    doors([]);
    say(t('itHole'), 'awake');
    show('hole', { where: t('hole'), below: [
      p(t(own ? 'holeAskPage' : 'holeAsk')), hint,
      make('div', 'answers', ...shown.map((sentence) => {
        const words = sentence === spoiled ? spoiled.slice(0, cut) + EXCEPTIONS[language][at] + spoiled.slice(cut) : sentence;
        return inTheirs(button(words, 'suspect', ({ currentTarget }) => {
          if (sentence !== spoiled) {
            currentTarget.classList.add('whole');
            tell(hint, t('holeWrong'));
            return;
          }
          currentTarget.replaceChildren(spoiled.slice(0, cut), make('s', '', EXCEPTIONS[language][at]), spoiled.slice(cut));
          say(pick(EXCEPTION_REPLIES[at]), 'hurt');
          const last = index === rounds.length - 1;
          fill([currentTarget, last ? p(t('holeEnd'), 'quote') : null, last ? finished() : big(t('next'), () => look(index + 1))]);
        }));
      })),
    ] });
  }
  open(() => look(0));
}

/* ---- a rule that changed: the words that let it in until the other day ---- */

export const changes = () => phone.state.team?.pack.changes ?? [];
export const unseen = () => changes().filter(({ id }) => !(phone.state.seen ?? []).includes(id));

// A sentence in phrases, so that there is something to touch.
const phrases = (words) => words.split(/(?<=[,;:]\s)|(?=\b(?:unless|except|if|when|once|until|and|or|but|as long as|after|before|with)\s)/i).filter((one) => one.trim());

export function changed(list = changes()) {
  function look(index) {
    const { id, name, day, text: line, from, to, says, now } = list[index];
    const hint = status('why');
    const title = theirs(h2(name));
    const paper = theirs(make('p', 'paper reading'));
    const words = line.slice(from, to).trim();
    const start = from + line.slice(from, to).indexOf(words);
    const wrong = (node) => { node.classList.add('useless'); tell(hint, t('changedNot')); };
    const found = (node) => {
      node.classList.add('found');
      // The company's console wrote that line, and it only speaks English.
      say(text.language === 'en' ? says : t('itChangedFound'), 'hurt');
      phone.set({ seen: [...new Set([...(phone.state.seen ?? []), id])].slice(-60) });
      const more = index < list.length - 1;
      fill([title, paper, now ? p(t('changedNow'), 'fine') : null, now ? theirs(p(now, 'quote')) : p(t('changedGone'), 'why'), more ? big(t('next'), () => look(index + 1)) : finished()]);
      for (const one of paper.children) one.tabIndex = -1;
    };
    paper.append(...phrases(line.slice(0, start)).map((one) => piece(one, wrong)), piece(words, found), ...phrases(line.slice(start + words.length)).map((one) => (/\p{L}/u.test(one) ? piece(one, wrong) : one)));
    doors([]);
    say(t('itChanged'), 'uneasy');
    show('changed', { where: t('changed'), below: [title, p(t('changedAsk', { day: text.date(day) })), paper, hint] });
  }
  open(() => look(0));
}

/* ---- it happened ---- */

export function cases(only = null) {
  function list() {
    doors([]);
    say(t('itCases'), 'amused');
    show('cases', { where: t('cases'), below: [make('div', 'list', ...CASES.map((one) => {
      const row = button(pick(one.who), 'way', () => openOver(list, () => story(one)));
      row.append(make('small', '', pick(one.when)));
      return row;
    }))] });
  }

  function story(one) {
    const said = status('why');
    const more = make('div', 'list');
    const options = [...one.answers].sort((a, b) => pick(a.say).localeCompare(pick(b.say)));
    doors([]);
    show('case', { where: pick(one.when), below: [
      h1(pick(one.who)), ...one.tells.map((words) => p(pick(words))), h2(pick(one.ask)),
      make('div', 'answers', ...options.map((option) => button(pick(option.say), 'answer', ({ currentTarget }) => {
        if (isCrossed(currentTarget)) return;
        tell(said, pick(option.back), option.right ? more : said);
        say(t(option.right ? 'itCaseRight' : 'itCaseWrong'), option.right ? 'stuck' : 'inside');
        if (!option.right) { crossOut(currentTarget); return; }
        for (const other of currentTarget.parentElement.children) if (other !== currentTarget) crossOut(other);
        more.replaceChildren(make('p', 'fine', `${t('source')}: `, link(one.source.url, pick(one.source.name))), finished());
      }))),
      said, more,
    ] });
  }
  const chosen = CASES.find(({ id }) => id === only);
  open(() => (chosen ? story(chosen) : list()));
}

// What the whole team gets in the same week, on top of the calls.
export function startExtra(name) {
  const [what, which] = name.split(':');
  if (what === 'case') cases(which);
  else if (what === 'spot') spot(phone.state.extras.length % SPOTS.length);
  else ({ prompts, hole })[what]();
}
