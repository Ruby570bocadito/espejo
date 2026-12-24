// The whole of Espejo in one process: the pages in public/, the live reader, and the
// company side with its one file of data. The security headers are the same ones the
// static copy sends; they are read from vercel.json.
//
//   node server/index.js             http://localhost:4180, data in ./data/espejo.db
//   PORT, HOST, DATA_DIR             where it listens and where it keeps its file
//   TRUST_PROXY=1                    behind a proxy that sets X-Forwarded-For
//   SPACES=1                         how many companies may live here (20)

import { mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi, createLimiter, mostFor } from './api.js';
import { handle, liveIsOn } from './live.js';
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

// The phone app can also run outside the browser, as an Android app that carries its own
// pages. What it asks for proves itself with the team's link, and there are no cookies
// here, so any page may ask.
const open = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' };

const whoIs = (req, trust) => (trust ? req.headers['x-forwarded-for']?.split(',').at(-1).trim() : null) || req.socket.remoteAddress;

async function read(req, most) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > most) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createEspejo({ store, trust = false }) {
  const wrong = createLimiter({ most: 40, minutes: 10 });
  const api = createApi(store, { wrong });
  const rooms = createRooms({ wrong, fresh: createLimiter({ most: 60, minutes: 60 }) });

  async function live(req, res) {
    const body = await read(req, 20_000);
    if (!body) return void res.writeHead(413).end();
    const answer = await handle(new Request('http://localhost/api/live', { method: req.method, body: req.method === 'POST' ? body : undefined }), whoIs(req, trust));
    res.writeHead(answer.status, { ...headers, ...Object.fromEntries(answer.headers) });
    for await (const chunk of answer.body) res.write(chunk);
    res.end();
  }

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

  async function file(res, { pathname }) {
    try {
      // URL() has already folded any "..", so the path cannot leave public/. An address that
      // is not well written throws here, and gets the same answer as one that is not there.
      const target = new URL(`.${decodeURIComponent(pathname)}${pathname.endsWith('/') ? 'index.html' : ''}`, root);
      if (!target.href.startsWith(root.href)) throw new Error('outside');
      const content = await readFile(target);
      res.writeHead(200, { ...headers, 'Content-Type': types[extname(target.pathname)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(content);
    } catch (error) {
      // A folder without its last slash would break every relative path in the page.
      if (error.code === 'EISDIR') res.writeHead(308, { ...headers, Location: `${pathname}/` }).end();
      // Not there is one thing, and not to be read just now is another.
      else if (error.code && !/^(?:ENOENT|ENOTDIR|ENAMETOOLONG|ERR_INVALID)/.test(error.code)) throw error;
      else res.writeHead(404, { ...headers, 'Content-Type': types['.txt'] }).end('Not found');
    }
  }

  return createServer((req, res) => {
    if (!URL.canParse(req.url, 'http://localhost')) return void res.writeHead(400, headers).end(); // "GET //" is no address
    const url = new URL(req.url, 'http://localhost');
    const work = url.pathname === '/api/live' ? live(req, res) : url.pathname.startsWith('/api/') ? company(req, res, url) : file(res, url);
    work.catch((error) => {
      console.error('request failed:', error.name, error.message);
      if (!res.headersSent) res.writeHead(500, headers).end();
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { PORT = 4180, HOST = '127.0.0.1', DATA_DIR = fileURLToPath(new URL('../data/', import.meta.url)), TRUST_PROXY, SPACES } = process.env;
  // An older Node has no SQLite, and its own words for that would help nobody.
  const { openStore } = await import('./store.js').catch((problem) => {
    if (problem.code !== 'ERR_UNKNOWN_BUILTIN_MODULE') throw problem;
    console.error(`Espejo needs Node 22.13 or newer, and this one is ${process.versions.node}. The newest is at https://nodejs.org`);
    process.exit(1);
  });
  mkdirSync(DATA_DIR, { recursive: true });
  const store = openStore(join(DATA_DIR, 'espejo.db'), { spaces: Number(SPACES) || undefined });
  store.sweep();
  setInterval(() => store.sweep(), 86_400_000).unref();
  createEspejo({ store, trust: TRUST_PROXY === '1' }).listen(Number(PORT), HOST, () => console.log(`http://localhost:${PORT}  (live mode ${liveIsOn() ? 'on' : 'off'})`));
}
