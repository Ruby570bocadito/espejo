// What this phone knows, and the little it sends. There is no screen in this file.
//
// Everything is kept in the browser's own storage: the team's link, what you have
// practised and what is still waiting to be sent.

import { find } from '../engine/find.js';
import { cutPage } from '../engine/page.js';
import { proseOf } from '../engine/pages.js';
import { addDays, marksOf, onNow, pickScenes, remember, rounds, today } from '../engine/practice.js';
import { isSecret, newSecret, unlock } from '../engine/vault.js';
import { EXCEPTION_REPLIES, EXCEPTIONS, RULES } from '../learn/more.js';
import { isOwn, ownId, ownScenes } from '../learn/own.js';
import { SCENES } from '../learn/scenes.js';

const PLACE = 'espejo.phone';
const LOCAL = /^(localhost|127\.0\.0\.1)$/;

// A team's link, on its own or in the middle of a pasted message.
export function readLink(text) {
  const [, page, secret] = /(https?:\/\/[^\s#]+)#t=([\w-]+)/.exec(text ?? '') ?? [];
  if (!isSecret(secret) || !URL.canParse(page)) return null;
  const url = new URL(page);
  if (url.protocol === 'http:' && !LOCAL.test(url.hostname)) return null;
  return { server: new URL('..', url).href, secret };
}
// A whole link, and yet no phone can use it: without https there is nothing to open the box with.
export const isBare = (text) => /\bhttp:\/\/[^\s#]+#t=[\w-]{22}/.test(text ?? '') && !readLink(text);
export const readCode = (text) => /^[B-Z]{5}$/.exec((text ?? '').trim().toUpperCase())?.[0] ?? null;

// The first screen has one box, and people put in it what they were given: either of the two.
export function readEntry(text) {
  const link = readLink(text);
  return { link, code: link ? null : readCode(text), half: /[/#:]/.test(text ?? '') };
}

// Looks for words in everything the company has written: the rule behind each call, whole,
// and every sentence of its texts. A rule is also found by its name in the phone's language.
export function search(pack, query, pick) {
  const rules = Object.entries(pack?.rules ?? {}).map(([id, own]) => {
    const { name, when, then } = RULES[id];
    return { id, title: pick(name), name: [name, when, then].map(pick).join(' '), text: own || pick(then), own: Boolean(own) };
  });
  return { rules: rules.filter((one) => find([one], query).length > 0), texts: find(pack?.book ?? [], query) };
}

// One of the company's rules with some words in its gap, as somebody would write it: what adds
// something to a rule goes after a comma.
const ADDS = /^(?:unless|or|and|but)\b/i;
export const commaFor = ({ first }, words) => (!first && ADDS.test(words) ? ',' : '');
export const ruleWith = (scene, words) => `${scene.stem}${commaFor(scene, words)}${words && ` ${words}`}${scene.rest}.`;

// A good rule and the ways to spoil it with a few kind words. Each way says how the rule would
// read, and its `parts`: what goes before the words, the words, what they took the place of, if
// anything, and the rest. Ours, and those of the company's page, only get one more exception.
export function spoilRule(rule, language) {
  const cut = /\.(?=\s|$)/.exec(rule)?.index ?? rule.length;
  const [before, after] = [rule.slice(0, cut), rule.slice(cut)];
  return { rule, language, ways: EXCEPTIONS[language].map((words, at) => ({ text: `${before}${words}${after}`, parts: [before, words, '', after], back: EXCEPTION_REPLIES[at] })) };
}
// The rules of its texts come with their wrong endings. They are only made in English.
export function spoilOwn(scene) {
  const { words: end } = scene.answers.find(({ keeps }) => keeps);
  const before = `${scene.stem}${commaFor(scene, end)} `;
  return {
    rule: ruleWith(scene, end), language: 'en', lately: scene.lately,
    ways: scene.answers.filter(({ keeps }) => !keeps).map(({ words, back }) => ({ text: ruleWith(scene, words), parts: [before, words, end, `${scene.rest}.`], back })),
  };
}

// A text as the phone shows it: its lines, without their Markdown.
export const linesOf = (text) => text.split('\n').map((line) => proseOf(line).replace(/\s+/g, ' ').trim()).filter(Boolean);
const sentencesOf = (text) => cutPage(linesOf(text).join('\n')).map((one) => one.text);
// A sentence as a short number: enough to know it when it comes back, and not to read it.
const printOf = (words) => [...words].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 7).toString(36);

// Where some whole sentences are in the lines of their text.
export const placesOf = (lines, sentences) => lines.flatMap((words, line) => cutPage(words).filter(({ text }) => sentences.includes(text)).map(({ start, end }) => ({ line, from: start, to: end })));

// Where a rule is in the lines of its text. How it starts is enough if the text goes on to
// another line in the middle of it.
export function placeOf(lines, rule) {
  const words = [rule, rule.slice(0, 30)].find((some) => some && lines.some((line) => line.includes(some)));
  if (!words) return null;
  const line = lines.findIndex((one) => one.includes(words));
  const from = lines[line].indexOf(words);
  return { line, from, to: from + rule.length };
}

export function createPhone({ storage = localStorage, ask = (...request) => fetch(...request), now = () => today() } = {}) {
  const fresh = () => ({ key: newSecret(), language: null, sound: false, met: false, team: null, memory: {}, said: {}, done: [], extras: [], round: null, waiting: [] });
  let state = { ...fresh(), ...JSON.parse(storage.getItem(PLACE) ?? '{}') };
  let offline = false; // whether what is on the screen is only the copy this phone keeps
  const save = (values) => {
    state = { ...state, ...values };
    storage.setItem(PLACE, JSON.stringify(state));
  };

  // Everything that can ring here: our own scenes, and the rules of the company's texts. An app
  // that is older than the console may not know some endings, and one alone is no question.
  const scenes = () => [...SCENES, ...ownScenes(state.team?.pack.own).filter(({ answers }) => answers.length > 1)];
  // The company's plan without what there is nothing to ask about: a text may have changed since
  // it was made, or gone. A week that is left with no rule does not ring.
  function plan() {
    if (!state.team || state.team.gone) return [];
    const asked = new Set(scenes().map(({ rule }) => rule));
    return state.team.pack.campaigns.map((one) => ({ ...one, weeks: one.weeks.map(({ week, rules }) => ({ week, rules: rules.filter((rule) => asked.has(rule)) })) }));
  }

  // What the company has written about a rule: one of its texts, or its own words for one of ours.
  function written(rule) {
    const { book = [], rules = {} } = state.team?.pack ?? {};
    return (isOwn(rule) ? book.find(({ id }) => ownId(id) === rule)?.text : rules[rule]) ?? '';
  }

  // "gone" is an answer; "offline" is the lack of one, and worth another try later. Only this
  // server says no in its own words: a 404 from something on the way there says nothing.
  async function call({ server, proof }, path, body) {
    let response;
    try {
      response = await ask(`${server}api/teams/${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${proof}`, ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
    } catch { throw new Error('offline'); }
    if (response.status === 404) throw new Error((await response.json().catch(() => null))?.error ? 'gone' : 'lost');
    if (!response.ok) throw new Error(response.status === 400 ? 'refused' : 'offline');
    return response.status === 204 ? null : response.json();
  }

  async function team({ server, secret } = state.team) {
    const vault = await unlock(secret);
    return { vault, call: (path, body) => call({ server, proof: vault.proof }, `${vault.id}${path}`, body) };
  }

  // What a link opens, before anything on this phone changes.
  async function look({ server, secret }) {
    const own = await team({ server, secret });
    const { box } = await own.call('');
    return own.vault.open(box);
  }

  async function join({ server, secret }) {
    const pack = await look({ server, secret });
    const same = state.team?.secret === secret;
    if (!same) await send().catch(() => {}); // what is still waiting belongs to the team it was written for
    save({ team: { server, secret, joined: same ? state.team.joined : now(), read: now(), pack, gone: false }, ...(!same && { said: {}, done: [], extras: [], round: null, waiting: [] }) });
    offline = false;
  }

  // The company has taken the link back. Its texts go from this phone, with whatever was
  // waiting to be sent to it. What you have learnt stays: that is yours.
  function taken() {
    const { server, pack } = state.team;
    save({ team: { server, gone: true, pack: { company: pack.company, team: pack.team, kind: pack.kind, language: pack.language } }, said: {}, done: [], extras: [], round: null, seen: [], waiting: [] });
  }

  // The sample company, to look around: it lives on this phone and nothing is ever sent. `linked`
  // is the rule that came in the link, if one did.
  function joinSample(pack, linked = null) {
    save({ team: { sample: true, linked, joined: pack.campaigns.map(({ start }) => start).sort()[0] ?? now(), pack, gone: false }, said: {}, done: [], extras: [], round: null, waiting: [], seen: [] });
  }

  // Sent in order, one by one, and only taken off the list once the server has them.
  async function send() {
    if (!state.team || state.team.sample || state.waiting.length === 0) return 'sent';
    const own = await team();
    while (state.waiting.length > 0) {
      const [{ path, body }] = state.waiting;
      try { await own.call(path, body); } catch (error) {
        if (error.message === 'gone') { taken(); return 'gone'; }
        if (error.message !== 'refused') return 'later';
      }
      save({ waiting: state.waiting.slice(1) });
    }
    return 'sent';
  }

  return {
    get state() { return state; },
    get offline() { return offline; },
    set: save,
    look,
    join,
    joinSample,
    send,

    // The company may have changed its plan since the last time, or taken the link back.
    async refresh() {
      if (!state.team || state.team.sample) return;
      if (state.team.gone) { taken(); return; }
      try {
        await join(state.team);
        await send();
      } catch (error) {
        offline = error.message !== 'gone';
        if (!offline) taken();
      }
    },

    round: () => onNow(plan(), now(), state.team?.joined, state.done),
    coming: () => plan().flatMap((one) => rounds(one, state.team.joined)).filter(({ from, rules }) => from > now() && rules.length > 0),

    // The calls of a round, and the first answer to each as far as it got. They come back the
    // same after going back or closing the app: nobody gets to answer first twice. If a text has
    // changed meanwhile, what was answered stays, and only what is gone is picked again.
    calls(round) {
      const { linked } = state.team;
      const all = scenes().filter(({ rule }) => !round.rules.includes(linked) || rule === linked); // whoever wrote it comes to hear that one
      const known = (id) => all.find((one) => one.id === id);
      const { scenes: before, answers } = state.round?.id === round.id && state.round.answers.length > 0 ? state.round : { scenes: [], answers: [] };
      const kept = [...answers.map(({ rule, scene }) => known(scene) ?? { id: scene, rule }), ...before.slice(answers.length).map(known).filter(Boolean)];
      const free = all.filter((one) => !kept.includes(one));
      const times = (rule, list) => list.filter((one) => one.rule === rule).length;
      const rules = round.rules.filter((rule) => times(rule, free) > 0).sort((a, b) => times(a, kept) - times(b, kept));
      const list = [...kept, ...pickScenes(free, rules, state.memory, (before.length || 3) - kept.length)];
      save({ round: { id: round.id, scenes: list.map(({ id }) => id), answers } });
      return { scenes: list, answers };
    },
    // The rules of the company's texts, and which of them were finished here last week.
    ownRules() {
      const rang = plan().flatMap((one) => rounds(one, state.team.joined)).filter(({ id, to }) => state.done.includes(id) && to < now() && now() <= addDays(to, 7)).flatMap(({ rules }) => rules);
      return scenes().filter(({ rule }) => isOwn(rule)).map((one) => ({ ...one, lately: rang.includes(one.rule) && (state.memory.heard ?? []).includes(one.id) }));
    },
    // The sentences that the company has written about a rule since you last answered.
    news(rule) {
      const before = state.said[rule];
      return before ? sentencesOf(written(rule)).filter((one) => !before.includes(printOf(one))) : [];
    },
    // On your own, about whichever rules you like.
    practice: (rules) => ({ scenes: pickScenes(scenes(), rules, state.memory), answers: [] }),

    // Called as soon as an answer is given. On your own it only changes what this phone
    // remembers.
    practised(answers, round = null) {
      const open = round && state.round?.id === round.id ? state.round : null;
      const first = answers.filter(({ scene }) => !open?.answers.some((one) => one.scene === scene));
      const said = Object.fromEntries(first.map(({ rule }) => [rule, sentencesOf(written(rule)).map(printOf)]));
      save({ memory: remember(state.memory, first), said: { ...state.said, ...said }, ...(open && { round: { ...open, answers: [...open.answers, ...first] } }) });
    },

    async finish(round, answers) {
      if (state.team.gone) return 'gone';
      const marks = marksOf(round, answers);
      const done = { done: [...state.done, round.id].slice(-200), round: null };
      if (state.team.sample) { save(done); return 'sample'; }
      if (state.team.pack.few) { save(done); return 'few'; } // with so few, a total would be somebody's
      if (marks.length === 0) { save(done); return 'nothing'; } // it would count as one more person
      const [own, mine] = await Promise.all([team(), unlock(state.key)]);
      // Another name in every round, so that nobody can follow one phone through the weeks.
      const body = {
        round: await own.vault.label(round.id),
        who: await mine.label(round.id),
        marks: await Promise.all(marks.map((mark) => own.vault.label(`${round.id} ${mark}`))),
      };
      save({ ...done, waiting: [...state.waiting, { path: '/answers', body }] });
      return send();
    },

    async report(value) {
      if (state.team.gone) return 'gone';
      if (state.team.sample) return 'sample';
      const { vault } = await team();
      save({ waiting: [...state.waiting, { path: '/reports', body: { box: await vault.seal(value) } }] });
      return send();
    },

    forget() {
      storage.removeItem(PLACE);
      state = fresh();
    },
  };
}
