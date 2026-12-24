// A company's space: opened with its key, changed, and shared out to its teams' phones.
// There is no screen in this file, and nothing leaves it unlocked.

import { packFor, readResults } from '../engine/company.js';
import { fingerprint, newSecret, unlock } from '../engine/vault.js';
import { aloneIn } from './alone.js';

// The server that keeps the locked boxes. 409 is an answer too: it brings the newer one.
export const remote = (server, ask = (...request) => fetch(...request)) => async (vault, method, path, body) => {
  let response;
  try {
    response = await ask(`${server}api/spaces/${vault.id}${path}`, { method, headers: { Authorization: `Bearer ${vault.proof}`, ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
  } catch { throw new Error('offline'); }
  // It can be a proxy on the way there that says so.
  if (response.status === 413) throw new Error('This is more than the server lets through in one go. Whoever looks after it can raise that limit to 3 MB: docs/COMPANY.md says where.');
  const answer = response.status === 204 ? {} : await response.json().catch(() => null);
  // A copy of the pages without its server, or a server that is not answering just now.
  if (!answer) throw new Error(response.status < 500 || response.status === 501 ? 'nothing here' : 'offline');
  if (response.status === 404) throw Object.assign(new Error('closed'), { closed: true });
  if (!response.ok && response.status !== 409) throw new Error(answer.error ?? 'offline');
  return answer;
};

// A few at a time: a company can have two hundred teams.
async function each(list, work, lanes = 6) {
  const left = [...list];
  await Promise.all(Array.from({ length: lanes }, async () => { while (left.length > 0) await work(left.shift()); }));
}

const CLOSED = 'This key does not open the space any more. Somebody has changed it, or deleted everything: ask whoever runs this with you.';
const OLDER = 'The server has gone back to an older copy, and what is in this window is newer. In Settings, save a copy of it. Then load this page again and put that copy back.';

export async function createSpace({ map, secret, call, sent = new Map(), keys = null }) {
  let own = await unlock(secret);
  const vaults = new Map();
  const vaultOf = async ({ secret: one }) => vaults.get(one) ?? vaults.set(one, await unlock(one)).get(one);
  const state = { company: null, version: 0, results: [], reports: [], known: new Set() };
  let queue = Promise.resolve();
  const inTurn = (work) => { queue = queue.catch(() => {}).then(work); return queue; };

  // Once it has been open, "closed" is something that somebody has done since.
  const knock = (...request) => call(...request).catch((error) => {
    if (error.closed && state.company) error.message = CLOSED;
    throw error;
  });

  // What somebody else has saved. They may have written to the phones too. If it is older than what
  // is here, nobody has: an old file has been put back on the server, and nothing here goes for that.
  async function theirs({ box, version }, vault = own) {
    if (version < state.version) throw new Error(OLDER);
    Object.assign(state, { company: await vault.open(box), version });
    for (const id of sent.keys()) sent.set(id, '');
  }

  // Two people can have the same space open. If somebody else saved first, the same change is
  // made again on top of theirs.
  async function onTop(work, put) {
    for (let tries = 0; tries < 5; tries += 1) {
      const company = structuredClone(state.company);
      work(company);
      const { box, version } = await put(company, state.version);
      if (!box) { Object.assign(state, { company, version }); return; }
      await theirs({ box, version });
    }
    throw new Error('Somebody else is changing this too. Try again.');
  }

  /* ---- when the key changes ---- */

  function take(vault, key) {
    own = vault;
    secret = key;
    keys.take(key);
  }

  // The key opens nothing any more. If it was this browser that asked for another one, in this
  // window or in the next, it goes on with that one. If not, that was all.
  async function follow(error) {
    const mine = own;
    const key = error.closed && keys?.next(mine.id);
    if (!key) throw error;
    const vault = await unlock(key);
    const now = await knock(vault, 'GET', '');
    if (own !== mine) return;
    await theirs(now, vault);
    take(vault, key);
  }

  // Whatever was being done with the old key is done again, whole, with the new one.
  async function withKey(work) {
    const mine = own;
    try { return await work(); } catch (error) { if (own === mine) await follow(error); }
    return work();
  }
  const ask = (...request) => withKey(() => knock(own, ...request));

  /* ---- the phones ---- */

  // Every phone gets what its team needs and nothing else, and only when it has changed.
  async function share() {
    const { company, known } = state;
    const here = new Map();
    for (const team of company.teams) here.set((await vaultOf(team)).id, team);
    await each(here, async ([id, team]) => {
      const vault = await vaultOf(team);
      const pack = packFor(map, company, team);
      const print = await fingerprint(JSON.stringify(pack));
      if (sent.get(id) === print) return;
      const { error } = await knock(own, 'PUT', `/teams/${id}`, { print: await fingerprint(vault.proof), box: await vault.seal(pack) });
      if (error) throw new Error('There is room for 200 teams.');
      sent.set(id, print);
      known.add(id);
    });
    // A team that is gone, or that has a new link, leaves nothing behind. A link cannot be given
    // back, so first it looks whether the team is one that another window has just made.
    const gone = [...new Set([...known, ...sent.keys()])].filter((id) => !here.has(id));
    if (gone.length === 0) return;
    const now = await knock(own, 'GET', '');
    if (now.version !== state.version) { await theirs(now); await share(); return; }
    await each(gone, async (id) => {
      await call(own, 'DELETE', `/teams/${id}`).catch((error) => { if (error.message === 'offline') throw error; });
      sent.delete(id);
      known.delete(id);
    });
  }

  const change = (work) => inTurn(async () => {
    await withKey(() => onTop(work, async (company, version) => knock(own, 'PUT', '', { version, box: await own.seal(company) })));
    await withKey(share);
  });

  return {
    state,
    get secret() { return secret; },
    get id() { return own.id; },
    // "asked": it was asked for, and as far as anybody knows it has not changed. "done": it has,
    // and nobody has said yet that they have kept the new one.
    get rekeyed() { return keys?.isNew(secret) ? 'done' : keys?.next(own.id) ? 'asked' : null; },

    async start(company) {
      const put = async (version) => call(own, 'PUT', '', { version, box: await own.seal(company) });
      let made = await put(0);
      // The first try got there, and only its answer was lost: the space is there, and it is this one.
      if (made.box) made = await put(made.version);
      const { version, error } = made;
      if (error) throw new Error(error);
      Object.assign(state, { company, version });
    },

    async load() {
      const { box, version } = await ask('GET', '');
      Object.assign(state, { company: await own.open(box), version });
    },

    change,
    share: () => inTurn(() => withKey(share)),

    // Another key: everything goes under it in one step, and the old one opens nothing from then
    // on. The new one is written down before it is asked for. If the answer gets lost, trying
    // both says which is good, and asking again asks for the same one: it cannot change twice.
    // With `renew`, every team gets another link too.
    rekey: (renew = false) => inTurn(async () => {
      const mine = own;
      const key = keys.ask(mine.id);
      const vault = await unlock(key);
      const print = await fingerprint(vault.proof);
      const relink = ({ teams }) => { if (renew) for (const team of teams) team.secret = newSecret(); };
      try {
        await onTop(relink, async (company, version) => {
          const box = await vault.seal(company);
          keys.ask(mine.id, key);
          return knock(mine, 'PUT', '/key', { id: vault.id, print, version, box, renew });
        });
        take(vault, key);
        if (renew) { sent.clear(); state.known = new Set(); } // the server has taken the old ones back
      } catch (error) { if (own === mine) await follow(error); }
    }),
    // Not after all. One more save makes that request too old, in case it is still on its way.
    stay: () => change(() => {}).then(() => keys.forget(own.id)),
    kept: () => keys?.forget(secret),

    // Whether somebody has changed it since, in another window or in a meeting.
    again: () => inTurn(async () => {
      const { version: before } = state;
      const now = await ask('GET', '');
      if (now.version !== state.version) await theirs(now);
      return state.version !== before;
    }),

    async refresh() {
      const [{ teams }, { reports }] = await Promise.all([ask('GET', '/results'), ask('GET', '/reports')]);
      state.known = new Set(Object.keys(teams));
      const byId = new Map();
      for (const team of state.company.teams) byId.set((await vaultOf(team)).id, team);
      state.results = await readResults(state.company, teams);
      // Anybody with a team's link can write one of these, so it is only ever words.
      state.reports = (await Promise.all(reports.map(async ({ n, team, box }) => {
        try { return { n, team: byId.get(team), ...clean(await (await vaultOf(byId.get(team))).open(box)) }; } catch { return null; }
      }))).filter(Boolean);
    },

    async drop(n) {
      await ask('DELETE', `/reports/${n}`).catch((error) => { if (error.message === 'offline') throw error; });
      state.reports = state.reports.filter((one) => one.n !== n);
    },

    async remove() {
      await ask('DELETE', '');
      sent.clear();
    },
  };
}

/* ---- the space of whoever uses this browser ---- */

// It keeps the key, which phones have their copy and, from just before another key is asked for
// until somebody says that they have kept it, that one too, with the name of the space it is for.
const [KEY, NEXT, SENT] = ['espejo.desk', 'espejo.next', 'espejo.sent'];
const keysIn = (storage) => {
  const asked = () => new Map(JSON.parse(storage.getItem(NEXT) ?? '[]'));
  const write = (all) => (all.length > 0 ? storage.setItem(NEXT, JSON.stringify(all)) : storage.removeItem(NEXT));
  return {
    next: (id) => asked().get(id),
    isNew: (key) => [...asked().values()].includes(key),
    // The one that was asked for already, by another window perhaps, or a new one.
    ask(id, key = asked().get(id) ?? newSecret()) {
      try { write([...asked().set(id, key)]); } catch { throw new Error('This browser has no room to keep another key, so nothing has changed.'); }
      return key;
    },
    take: (key) => storage.setItem(KEY, key),
    // One of another space stays: it could be the only copy there is.
    forget: (...ours) => write([...asked()].filter((pair) => !pair.some((one) => ours.includes(one)))),
  };
};

export const forgetSent = () => localStorage.removeItem(SENT);
export async function spaceHere({ map, secret, server, storage = localStorage, ask }) {
  const sent = new Map(JSON.parse(storage.getItem(SENT) ?? '[]'));
  const keys = keysIn(storage);
  const alone = aloneIn(storage);
  const space = await createSpace({ map, secret, sent, keys, call: alone.orHere(remote(server, ask)) });
  for (const name of ['change', 'share']) {
    const work = space[name];
    space[name] = (...given) => work(...given).finally(() => storage.setItem(SENT, JSON.stringify([...sent])));
  }
  Object.defineProperty(space, 'alone', { get: () => alone.has(space.id) }); // there is no server behind it
  space.forget = () => {
    keys.forget(space.id, space.secret);
    for (const item of [KEY, SENT]) storage.removeItem(item);
  };
  return space;
}

const words = (value, most) => (typeof value === 'string' ? value.slice(0, most) : '');
const clean = ({ day, wanted, happened, more, reach }) => ({
  day: /^\d{4}-\d\d-\d\d$/.test(day) ? day : null, wanted: Array.isArray(wanted) ? wanted.map((one) => words(one, 20)).slice(0, 8) : [],
  happened: words(happened, 20), more: words(more, 800), reach: words(reach, 120),
});
