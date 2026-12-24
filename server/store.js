// What this server keeps, and all it keeps: locked boxes, fingerprints and counters.
//
// It is one SQLite file, through the database that comes with Node. There is no column
// for a company's name, a person, an address or a time of day, because the best way not
// to lose something is not to have it.

import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const TABLES = `
  CREATE TABLE IF NOT EXISTS spaces (id TEXT PRIMARY KEY, proof TEXT NOT NULL, box TEXT NOT NULL, version INTEGER NOT NULL, day INTEGER NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY, space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE, proof TEXT NOT NULL, box TEXT NOT NULL) STRICT;
  CREATE INDEX IF NOT EXISTS teams_of ON teams (space);
  CREATE TABLE IF NOT EXISTS rounds (team TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE, round TEXT NOT NULL, shown INTEGER NOT NULL DEFAULT 0, waiting INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (team, round)) STRICT, WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS marks (team TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE, round TEXT NOT NULL, mark TEXT NOT NULL, shown INTEGER NOT NULL DEFAULT 0, waiting INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (team, round, mark)) STRICT, WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS answered (team TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE, round TEXT NOT NULL, who TEXT NOT NULL, PRIMARY KEY (team, round, who)) STRICT, WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS gone (id TEXT PRIMARY KEY) STRICT, WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS reports (n INTEGER PRIMARY KEY AUTOINCREMENT, team TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE, box TEXT NOT NULL, day INTEGER NOT NULL) STRICT;
`;

// Where its file is, for whoever starts the server and for whoever makes a copy.
export const FILE = 'espejo.db';
export const folder = () => process.env.DATA_DIR ?? fileURLToPath(new URL('../data/', import.meta.url));

export const GROUP = 5; // nobody's answer is ever shown without four others
// Ten years of weekly rounds.
export const LIMITS = { spaces: 20, teams: 200, rounds: 520, marks: 120, people: 5000, reports: 300, spaceDays: 400, reportDays: 90 };

export function openStore(path = ':memory:', { today = () => Math.floor(Date.now() / 86_400_000), spaces = LIMITS.spaces } = {}) {
  const db = new DatabaseSync(path);
  // Somebody else may be reading the file, to make a copy of it: wait for them a little.
  db.exec('PRAGMA busy_timeout = 3000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;');
  db.exec(TABLES);

  const known = new Map();
  const sql = (text) => known.get(text) ?? known.set(text, db.prepare(text)).get(text);
  const one = (text, ...values) => sql(text).get(...values);
  const all = (text, ...values) => sql(text).all(...values);
  const run = (text, ...values) => sql(text).run(...values).changes;
  function together(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const answer = work();
      db.exec('COMMIT');
      return answer;
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch { /* a full disk has undone it already, and what matters is why */ }
      throw error;
    }
  }

  // What was deleted stays in the file next to this one until it is written over. This writes it over now.
  const forgotten = (done) => {
    if (done) db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return done;
  };

  // A name that was used once is never used again: whoever kept an old key could wait behind it
  // for somebody who still has the old link.
  const isGone = (id) => one('SELECT id FROM gone WHERE id = ?', id) !== undefined;
  const add = (id, proof, box, version) => !isGone(id) && run('INSERT INTO spaces (id, proof, box, version, day) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', id, proof, box, version, today()) === 1;
  const bury = (id) => {
    run('INSERT INTO gone (id) SELECT id FROM teams WHERE space = ? UNION SELECT id FROM spaces WHERE id = ? ON CONFLICT DO NOTHING', id, id);
    return run('DELETE FROM spaces WHERE id = ?', id) === 1;
  };

  return {
    count: () => one('SELECT (SELECT count(*) FROM spaces) AS spaces, (SELECT count(*) FROM teams) AS teams'),
    isGone,

    space: (id) => one('SELECT proof, box, version FROM spaces WHERE id = ?', id),
    isFull: () => one('SELECT count(*) AS n FROM spaces').n >= spaces,
    addSpace: (id, proof, box) => add(id, proof, box, 1),
    // Looking at it is using it, and once a day is enough to know. With a full disk it cannot be written
    // down, and that is no reason not to let them read.
    opened(id) { try { run('UPDATE spaces SET day = ? WHERE id = ? AND day < ?', today(), id, today()); } catch { /* another day */ } },
    // Only if nobody saved in between: two open windows must not undo each other.
    saveSpace: (id, box, version) => run('UPDATE spaces SET box = ?, version = version + 1, day = ? WHERE id = ? AND version = ?', box, today(), id, version) === 1,
    // Another key: the space goes to another name with its teams and all they have, or nothing
    // moves. With `renew` the teams stay behind, and their links go with the old name.
    moveSpace: (old, { id, print, box, version, renew }) => forgotten(together(() => {
      if (one('SELECT version FROM spaces WHERE id = ?', old)?.version !== version || !add(id, print, box, version + 1)) return false;
      if (!renew) run('UPDATE teams SET space = ? WHERE space = ?', id, old);
      return bury(old);
    })),
    dropSpace: (id) => forgotten(together(() => bury(id))),

    team: (id) => one('SELECT space, proof, box FROM teams WHERE id = ?', id),
    saveTeam: (space, id, proof, box) => together(() => {
      const old = one('SELECT space FROM teams WHERE id = ?', id);
      if (old && old.space !== space) return false;
      if (isGone(id)) return false;
      if (!old && one('SELECT count(*) AS n FROM teams WHERE space = ?', space).n >= LIMITS.teams) return false;
      return run('INSERT INTO teams (id, space, proof, box) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET proof = excluded.proof, box = excluded.box', id, space, proof, box) === 1;
    }),
    // A link that was taken back opens nothing ever again, whoever has a copy of it.
    dropTeam: (space, id) => forgotten(together(() => {
      if (run('DELETE FROM teams WHERE id = ? AND space = ?', id, space) !== 1) return false;
      run('INSERT INTO gone (id) VALUES (?) ON CONFLICT DO NOTHING', id);
      return true;
    })),

    // One phone, one answer per round. Answers wait until there are five of them and are
    // then added all at once, so watching the numbers never tells you what one person did.
    addAnswer: (team, round, who, marks) => together(() => {
      if (run('INSERT INTO answered (team, round, who) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', team, round, who) === 0) return 'again';
      if (one('SELECT count(*) AS n FROM answered WHERE team = ? AND round = ?', team, round).n > LIMITS.people) throw new Error('full');
      run('INSERT INTO rounds (team, round, waiting) VALUES (?, ?, 1) ON CONFLICT (team, round) DO UPDATE SET waiting = waiting + 1', team, round);
      for (const mark of new Set(marks)) run('INSERT INTO marks (team, round, mark, waiting) VALUES (?, ?, ?, 1) ON CONFLICT (team, round, mark) DO UPDATE SET waiting = waiting + 1', team, round, mark);
      if (one('SELECT count(*) AS n FROM rounds WHERE team = ?', team).n > LIMITS.rounds || one('SELECT count(*) AS n FROM marks WHERE team = ? AND round = ?', team, round).n > LIMITS.marks) throw new Error('full');
      if (one('SELECT waiting FROM rounds WHERE team = ? AND round = ?', team, round).waiting >= GROUP) {
        run('UPDATE rounds SET shown = shown + waiting, waiting = 0 WHERE team = ? AND round = ?', team, round);
        run('UPDATE marks SET shown = shown + waiting, waiting = 0 WHERE team = ? AND round = ?', team, round);
      }
      return 'counted';
    }),

    // Only what has been shown. That somebody is waiting is not told either: with a number
    // that goes up by one, whoever watches it would know that one person has just answered.
    results(space) {
      const teams = Object.fromEntries(all('SELECT id FROM teams WHERE space = ?', space).map(({ id }) => [id, { rounds: {}, reports: 0 }]));
      for (const { team, round, shown } of all('SELECT r.* FROM rounds r JOIN teams t ON t.id = r.team WHERE t.space = ? AND r.shown > 0', space)) teams[team].rounds[round] = { people: shown, marks: {} };
      for (const { team, round, mark, shown } of all('SELECT m.team, m.round, m.mark, m.shown FROM marks m JOIN teams t ON t.id = m.team WHERE t.space = ? AND m.shown > 0', space)) teams[team].rounds[round].marks[mark] = shown;
      for (const { team, n } of all('SELECT p.team, count(*) AS n FROM reports p JOIN teams t ON t.id = p.team WHERE t.space = ? GROUP BY p.team', space)) teams[team].reports = n;
      return teams;
    },

    addReport: (team, box) => together(() => {
      if (one('SELECT count(*) AS n FROM reports WHERE team = ?', team).n >= LIMITS.reports) return false;
      return run('INSERT INTO reports (team, box, day) VALUES (?, ?, ?)', team, box, today()) === 1;
    }),
    reports: (space) => all('SELECT p.n, p.team, p.box, p.day FROM reports p JOIN teams t ON t.id = p.team WHERE t.space = ? ORDER BY p.n DESC', space),
    dropReport: (space, n) => forgotten(run('DELETE FROM reports WHERE n = ? AND team IN (SELECT id FROM teams WHERE space = ?)', n, space) === 1),

    // Spaces nobody has opened in over a year go, with everything in them.
    sweep() {
      const [calls, gone] = together(() => [run('DELETE FROM reports WHERE day < ?', today() - LIMITS.reportDays),
        all('SELECT id FROM spaces WHERE day < ?', today() - LIMITS.spaceDays).filter(({ id }) => bury(id)).length]);
      forgotten(calls + gone > 0);
      return gone;
    },
    close: () => db.close(),
  };
}
