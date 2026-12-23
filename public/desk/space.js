// A company's space: opened with its key, changed, and shared out to its teams' phones.
// There is no screen in this file, and nothing leaves it unlocked.

import { packFor, readResults } from '../engine/company.js';
import { fingerprint, unlock } from '../engine/vault.js';

// The server that keeps the locked boxes. 409 is an answer too: it brings the newer one.
export const remote = (server, ask = (...request) => fetch(...request)) => async (vault, method, path, body) => {
  let response;
  try {
    response = await ask(`${server}api/spaces/${vault.id}${path}`, { method, headers: { Authorization: `Bearer ${vault.proof}`, ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
  } catch { throw new Error('offline'); }
  const answer = response.status === 204 ? {} : await response.json().catch(() => null);
  if (!answer) throw new Error('nothing here'); // a copy of the pages without its server
  if (!response.ok && response.status !== 409) throw new Error(response.status === 404 ? 'closed' : answer.error ?? 'offline');
  return answer;
};

// A few at a time: a company can have two hundred teams.
async function each(list, work, lanes = 6) {
  const left = [...list];
  await Promise.all(Array.from({ length: lanes }, async () => { while (left.length > 0) await work(left.shift()); }));
}

export async function createSpace({ map, secret, call, sent = new Map() }) {
  const own = await unlock(secret);
  const vaults = new Map();
  const vaultOf = async ({ secret: one }) => vaults.get(one) ?? vaults.set(one, await unlock(one)).get(one);
  const state = { company: null, version: 0, results: [], reports: [], known: new Set() };
  let queue = Promise.resolve();

  // Every phone gets what its team needs and nothing else, and only when it has changed.
  async function share() {
    const { company } = state;
    const here = new Map();
    for (const team of company.teams) here.set((await vaultOf(team)).id, team);
    await each(here, async ([id, team]) => {
      const vault = await vaultOf(team);
      const pack = packFor(map, company, team);
      const print = await fingerprint(JSON.stringify(pack));
      if (sent.get(id) === print) return;
      const { error } = await call(own, 'PUT', `/teams/${id}`, { print: await fingerprint(vault.proof), box: await vault.seal(pack) });
      if (error) throw new Error('There is room for 200 teams.');
      sent.set(id, print);
      state.known.add(id);
    });
    // A team that is gone, or that has a new link, leaves nothing behind.
    await each([...new Set([...state.known, ...sent.keys()])].filter((id) => !here.has(id)), async (id) => {
      await call(own, 'DELETE', `/teams/${id}`).catch((error) => { if (error.message === 'offline') throw error; });
      sent.delete(id);
      state.known.delete(id);
    });
  }

  return {
    state,
    secret,
    id: own.id,

    async start(company) {
      const { version, error } = await call(own, 'PUT', '', { version: 0, box: await own.seal(company) });
      if (error) throw new Error(error);
      Object.assign(state, { company, version });
    },

    async load() {
      const { box, version } = await call(own, 'GET', '');
      Object.assign(state, { company: await own.open(box), version });
    },

    // Two people can have the same space open. If somebody else saved first, the same
    // change is made again on top of theirs.
    change(work) {
      queue = queue.catch(() => {}).then(async () => {
        for (let tries = 0; tries < 5; tries += 1) {
          const next = structuredClone(state.company);
          work(next);
          const { box, version } = await call(own, 'PUT', '', { version: state.version, box: await own.seal(next) });
          if (!box) {
            Object.assign(state, { company: next, version });
            return share();
          }
          Object.assign(state, { company: await own.open(box), version });
          for (const id of sent.keys()) sent.set(id, ''); // they may have written to the phones too
        }
        throw new Error('Somebody else is changing this too. Try again.');
      });
      return queue;
    },

    share,

    // Whether somebody has changed it since, in another window or in a meeting.
    again() {
      queue = queue.catch(() => {}).then(async () => {
        const { box, version } = await call(own, 'GET', '');
        if (version === state.version) return false;
        Object.assign(state, { company: await own.open(box), version });
        return true;
      });
      return queue;
    },

    async refresh() {
      const [{ teams }, { reports }] = await Promise.all([call(own, 'GET', '/results'), call(own, 'GET', '/reports')]);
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
      await call(own, 'DELETE', `/reports/${n}`).catch((error) => { if (error.message === 'offline') throw error; });
      state.reports = state.reports.filter((one) => one.n !== n);
    },

    async remove() {
      await call(own, 'DELETE', '');
      sent.clear();
    },
  };
}

// The space of whoever uses this browser. It remembers which phones have their copy.
const SENT = 'espejo.sent';
export const forgetSent = () => localStorage.removeItem(SENT);
export async function spaceHere({ map, secret, server }) {
  const sent = new Map(JSON.parse(localStorage.getItem(SENT) ?? '[]'));
  const space = await createSpace({ map, secret, sent, call: remote(server) });
  const { change } = space;
  space.change = (work) => change(work).finally(() => localStorage.setItem(SENT, JSON.stringify([...sent])));
  return space;
}

const words = (value, most) => (typeof value === 'string' ? value.slice(0, most) : '');
const clean = ({ day, wanted, happened, more, reach }) => ({
  day: /^\d{4}-\d\d-\d\d$/.test(day) ? day : null, wanted: Array.isArray(wanted) ? wanted.map((one) => words(one, 20)).slice(0, 8) : [],
  happened: words(happened, 20), more: words(more, 800), reach: words(reach, 120),
});
