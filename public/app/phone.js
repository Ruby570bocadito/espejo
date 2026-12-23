// What this phone knows, and the little it sends. There is no screen in this file.
//
// Everything is kept in the browser's own storage: the team's link, what you have
// practised and what is still waiting to be sent.

import { find } from '../engine/find.js';
import { marksOf, onNow, pickScenes, remember, today } from '../engine/practice.js';
import { isSecret, newSecret, unlock } from '../engine/vault.js';
import { RULES } from '../learn/more.js';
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

export function createPhone({ storage = localStorage, ask = (...request) => fetch(...request), now = () => today() } = {}) {
  const fresh = () => ({ key: newSecret(), language: null, sound: false, met: false, team: null, memory: {}, done: [], extras: [], round: null, waiting: [] });
  let state = { ...fresh(), ...JSON.parse(storage.getItem(PLACE) ?? '{}') };
  let offline = false; // whether what is on the screen is only the copy this phone keeps
  const save = (values) => {
    state = { ...state, ...values };
    storage.setItem(PLACE, JSON.stringify(state));
  };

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
    save({ team: { server, secret, joined: same ? state.team.joined : now(), read: now(), pack, gone: false }, ...(!same && { done: [], extras: [], round: null, waiting: [] }) });
    offline = false;
  }

  // The company has taken the link back. Its texts go from this phone, with whatever was
  // waiting to be sent to it. What you have learnt stays: that is yours.
  function taken() {
    const { server, pack } = state.team;
    save({ team: { server, gone: true, pack: { company: pack.company, team: pack.team, kind: pack.kind, language: pack.language } }, done: [], extras: [], round: null, seen: [], waiting: [] });
  }

  // The sample company, to look around: it lives on this phone and nothing is ever sent.
  function joinSample(pack) {
    save({ team: { sample: true, joined: pack.campaigns.map(({ start }) => start).sort()[0] ?? now(), pack, gone: false }, done: [], extras: [], round: null, waiting: [], seen: [] });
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

    round() {
      const { team: own, done } = state;
      return own && !own.gone ? onNow(own.pack.campaigns, now(), own.joined, done) : { now: [], done: [], next: null };
    },

    // The calls of a round, and the first answer to each as far as it got. They come back the
    // same after going back or closing the app: nobody gets to answer first twice.
    calls(round) {
      const known = (id) => SCENES.find((one) => one.id === id);
      if (state.round?.id !== round.id || !state.round.scenes.every(known)) {
        save({ round: { id: round.id, scenes: pickScenes(SCENES, round.rules, state.memory).map(({ id }) => id), answers: [] } });
      }
      return { scenes: state.round.scenes.map(known), answers: state.round.answers };
    },

    // Called as soon as an answer is given. On your own it only changes what this phone
    // remembers.
    practised(answers, round = null) {
      const open = round && state.round?.id === round.id ? state.round : null;
      const first = answers.filter(({ scene }) => !open?.answers.some((one) => one.scene === scene));
      save({ memory: remember(state.memory, first), ...(open && { round: { ...open, answers: [...open.answers, ...first] } }) });
    },

    async finish(round, answers) {
      if (state.team.gone) return 'gone';
      if (state.team.sample) { save({ done: [...state.done, round.id].slice(-200), round: null }); return 'sample'; }
      const [own, mine] = await Promise.all([team(), unlock(state.key)]);
      // Another name in every round, so that nobody can follow one phone through the weeks.
      const body = {
        round: await own.vault.label(round.id),
        who: await mine.label(round.id),
        marks: await Promise.all(marksOf(round, answers).map((mark) => own.vault.label(`${round.id} ${mark}`))),
      };
      save({ done: [...state.done, round.id].slice(-200), round: null, waiting: [...state.waiting, { path: '/answers', body }] });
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
