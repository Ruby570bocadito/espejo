// A copy of everything the server keeps, in one file, while it goes on working:
//
//   node server/copy.js /backup/espejo.db        DATA_DIR says where the data is, as for the server
//
// The file is locked like the first one. How to put it back is in docs/COMPANY.md.

import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { FILE, folder } from './store.js';

const leave = (words) => { console.error(words); process.exit(1); };
const [, , to] = process.argv;
const from = join(folder(), FILE);
if (!to) leave('Where to? For example: node server/copy.js /backup/espejo.db');
if (!existsSync(from)) leave(`There is no ${FILE} in ${folder()}. DATA_DIR says where it is.`);
if (existsSync(to)) leave(`${to} is there already, and it stays as it is. Give this copy another name.`);

process.umask(0o077); // for whoever makes it, and nobody else
try {
  // It does not copy what is in the files next to it, or was deleted: it writes a whole new one.
  const db = new DatabaseSync(from, { readOnly: true });
  db.exec('PRAGMA busy_timeout = 3000');
  db.prepare('VACUUM INTO ?').run(to);
  db.close();
  const copy = new DatabaseSync(to, { readOnly: true });
  const { spaces, teams } = copy.prepare('SELECT (SELECT count(*) FROM spaces) AS spaces, (SELECT count(*) FROM teams) AS teams').get();
  copy.close();
  console.log(`${to}: ${spaces} space${spaces === 1 ? '' : 's'} and ${teams} team${teams === 1 ? '' : 's'}`);
} catch (problem) {
  rmSync(to, { force: true }); // half a copy is worse than none
  leave(`That did not work: ${problem.message}`);
}
