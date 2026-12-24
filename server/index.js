// The whole of Espejo in one process: the pages in public/ and the company side, with its one
// file of data. The security headers are the ones that the static copy sends, read from vercel.json.
//
//   node server/index.js             http://localhost:4180, data in ./data/espejo.db
//   PORT, HOST, DATA_DIR             where it listens and where it keeps its file
//   TRUST_PROXY=1                    behind a proxy that sets X-Forwarded-For
//   SPACES=1                         how many companies may live here (20)

import { mkdirSync, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { createApi, createLimiter, mostFor } from './api.js';
import { createRooms } from './rooms.js';

const root = new URL('../public/', import.meta.url);
const headers = Object.fromEntries(
  JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url))).headers[0].headers.map(({ key, value }) => [key, value]),
);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const squeeze = promisify(gzip);
const squeezable = new Set(['.html', '.css', '.js', '.json', '.webmanifest', '.svg', '.txt', '.bin']);

// The phone app can also run outside the browser, as an Android app that carries its own
// pages. What it asks for proves itself with the team's link, and there are no cookies
// here, so any page may ask.
const open = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' };

const whoIs = (req, trust) => (trust ? req.headers['x-forwarded-for']?.split(',').at(-1).trim() : null) || req.socket.remoteAddress;

// What is too large is not kept, but it is heard to the end: whoever uses the same connection next
// would find it deaf.
async function read(req, most) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= most) chunks.push(chunk);
    else chunks.length = 0;
  }
  return size > most ? null : Buffer.concat(chunks);
}

export function createEspejo({ store, trust = false }) {
  const squeezed = new Map();
  const wrong = createLimiter({ most: 40, minutes: 10 });
  const api = createApi(store, { wrong });
  const rooms = createRooms({ wrong, fresh: createLimiter({ most: 60, minutes: 60 }) });

  async function company(req, res, url) {
    const path = url.pathname.slice('/api'.length);
    const shared = /^\/(teams|rooms)\//.test(path) ? open : {};
    if (req.method === 'OPTIONS') return void res.writeHead(204, { ...headers, ...shared }).end();
    const raw = await read(req, mostFor(path));
    if (!raw) return void res.writeHead(413, { ...headers, ...shared }).end();
    let body = null;
    if (raw.length > 0) try { body = JSON.parse(raw); } catch { return void res.writeHead(400, { ...headers, ...shared }).end(); }
    const proof = /^Bearer ([\w-]{20,64})$/.exec(req.headers.authorization ?? '')?.[1];
    const work = path.startsWith('/rooms') ? rooms : api;
    const answer = await work({ method: req.method, path, proof, body, seen: url.searchParams.get('seen'), who: whoIs(req, trust) });
    res.writeHead(answer.status, { ...headers, ...shared, 'Content-Type': types['.json'], 'Cache-Control': 'no-store' }).end(answer.body ? JSON.stringify(answer.body) : undefined);
  }

  // A browser that already has a page asks if it is still the same one, and only hears yes: the
  // network alone is four megabytes. The rest is squeezed, once for each version of a file.
  async function file(req, res, { pathname }) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405, { ...headers, Allow: 'GET, HEAD' }).end();
    try {
      // URL() has already folded any "..", so the path cannot leave public/. An address that
      // is not well written throws here, and gets the same answer as one that is not there.
      const target = new URL(`.${decodeURIComponent(pathname)}${pathname.endsWith('/') ? 'index.html' : ''}`, root);
      if (!target.href.startsWith(root.href)) throw new Error('outside');
      const info = await stat(target);
      // A folder without its last slash would break every relative path in the page.
      if (info.isDirectory()) return void res.writeHead(308, { ...headers, Location: `${pathname}/` }).end();
      const kind = extname(target.pathname);
      const tag = `W/"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`;
      const about = { ...headers, 'Content-Type': types[kind] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: tag, Vary: 'Accept-Encoding' };
      if (req.headers['if-none-match']?.includes(tag)) return void res.writeHead(304, about).end();
      if (!squeezable.has(kind) || !/\bgzip\b/.test(req.headers['accept-encoding'])) return void res.writeHead(200, about).end(await readFile(target));
      if (squeezed.get(target.href)?.tag !== tag) squeezed.set(target.href, { tag, content: await squeeze(await readFile(target)) });
      res.writeHead(200, { ...about, 'Content-Encoding': 'gzip' }).end(squeezed.get(target.href).content);
    } catch (error) {
      // Not there is one thing, and not to be read just now is another.
      if (error.code && !/^(?:ENOENT|ENOTDIR|ENAMETOOLONG|ERR_INVALID)/.test(error.code)) throw error;
      const page = /\btext\/html\b/.test(req.headers.accept); // somebody is looking
      res.writeHead(404, { ...headers, 'Content-Type': types[page ? '.html' : '.txt'], Vary: 'Accept' }).end(page ? await readFile(new URL('404.html', root)) : 'Not found');
    }
  }

  const server = createServer((req, res) => {
    if (!URL.canParse(req.url, 'http://localhost')) return void res.writeHead(400, headers).end(); // "GET //" is no address
    const url = new URL(req.url, 'http://localhost');
    const work = url.pathname.startsWith('/api/') ? company(req, res, url) : file(req, res, url);
    work.catch((error) => {
      console.error('request failed:', error.name, error.message);
      if (!res.headersSent) res.writeHead(500, headers).end();
    });
  });
  // A proxy keeps its connections open for a while and uses them again (Caddy, two minutes). If
  // this side hangs up first, now and then an answer would be lost on the way.
  if (trust) server.keepAliveTimeout = 125_000;
  return server;
}

// By its name, by its folder or through a link: however it is called, it starts. The first Node 22
// cannot say it by itself.
const called = () => { try { return createRequire(import.meta.url).resolve(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };

if (import.meta.main ?? called()) {
  const { PORT = 4180, HOST = '127.0.0.1', TRUST_PROXY, SPACES } = process.env;
  // An older Node has no SQLite, and its own words for that would help nobody.
  const { FILE, folder, LIMITS, openStore } = await import('./store.js').catch((problem) => {
    if (problem.code !== 'ERR_UNKNOWN_BUILTIN_MODULE') throw problem;
    console.error(`Espejo needs Node 22.13 or newer, and this one is ${process.versions.node}. The newest is at https://nodejs.org`);
    process.exit(1);
  });
  const leave = (words) => { console.error(words); process.exit(1); };
  const data = folder();
  let store;
  try {
    mkdirSync(data, { recursive: true });
    store = openStore(join(data, FILE), { spaces: Number(SPACES) || undefined });
  } catch (problem) { leave(`Espejo cannot keep its file in ${data}: ${problem.message}. DATA_DIR says where.`); }
  // Once a day, and not before the first hour: a computer that has just started can have the wrong date.
  const sweep = () => {
    try {
      const gone = store.sweep();
      if (gone > 0) console.log(`Nobody had opened ${gone === 1 ? 'a space' : `${gone} spaces`} for ${LIMITS.spaceDays} days: deleted.`);
    } catch (problem) { console.error('sweep failed:', problem.message); }
  };
  setTimeout(() => { sweep(); setInterval(sweep, 86_400_000).unref(); }, 3_600_000).unref();

  const server = createEspejo({ store, trust: TRUST_PROXY === '1' });
  const other = Number(PORT) + 1;
  server.on('error', (problem) => leave(problem.code !== 'EADDRINUSE' ? `Espejo cannot listen on ${HOST}:${PORT}: ${problem.message}`
    : `Port ${PORT} is taken, perhaps by another Espejo. To use the next one: ${process.platform === 'win32' ? `$env:PORT = ${other}; npm start` : `PORT=${other} npm start`}`));
  // With another folder it would start just as well, and nobody would know why there is nothing in it.
  const { spaces, teams } = store.count();
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  server.listen(Number(PORT), HOST, () => console.log(`http://localhost:${server.address().port}\n${many(spaces, 'space')} and ${many(teams, 'team')} in ${data}`));

  // Stopped in the ordinary way, it finishes what it was doing and leaves all its data in one file.
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
    server.close(() => store.close());
    setTimeout(() => server.closeAllConnections(), 1000).unref();
  });
}
