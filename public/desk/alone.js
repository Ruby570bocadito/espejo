// A space with no server behind it. Where there are only pages, as in the copy that anybody can try,
// the locked box stays in this browser and gets the same answers as from the server. What is missing is
// everybody else: no phone can join it, and its key opens nothing on another computer.

const ALONE = 'espejo.alone'; // for each space, its box, its version and the names of its teams

export function aloneIn(storage) {
  const all = () => JSON.parse(storage.getItem(ALONE) ?? '{}');
  const has = (id) => Object.hasOwn(all(), id);
  function write(spaces) {
    try { storage.setItem(ALONE, JSON.stringify(spaces)); } catch { throw new Error('This browser has no room for more. Save a copy in Settings, or take a text away.'); }
  }

  function answer(id, method, path, body) {
    const spaces = all();
    const own = spaces[id] ?? { teams: [], version: 0 };
    const [, team] = /^\/teams\/(.+)$/.exec(path) ?? [];
    if (path === '/results') return { teams: Object.fromEntries(own.teams.map((one) => [one, { rounds: {}, reports: 0 }])) };
    if (path === '/reports') return { reports: [] };
    if (team) own.teams = [...own.teams.filter((one) => one !== team), ...(method === 'PUT' ? [team] : [])];
    else if (method === 'GET') return { box: own.box, version: own.version };
    else if (method === 'DELETE') delete spaces[id];
    // Another window saved first: it gets what that one wrote.
    else if (body.version !== own.version) return { box: own.box, version: own.version };
    else spaces[id] = { box: body.box, version: own.version + 1, teams: own.teams };
    write(spaces);
    return { version: spaces[id]?.version };
  }

  // Only a new space can start here. A key that opens nothing is still a key that opens nothing.
  const orHere = (far) => async (vault, method, path, body) => {
    const here = () => answer(vault.id, method, path, body);
    if (has(vault.id)) return here();
    try { return await far(vault, method, path, body); } catch (error) {
      if (error.message === 'nothing here' && method === 'PUT' && path === '' && body.version === 0) return here();
      throw error;
    }
  };
  return { has, orHere };
}
