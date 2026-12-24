// The company side of the server: spaces, teams, answers and reports.
//
// Everything that arrives here was locked in somebody's browser. This file checks who may
// touch which box, how big it is and how often, and never what it says: it cannot know.

import { timingSafeEqual } from 'node:crypto';
import { fingerprint } from '../public/engine/vault.js';

// A pattern alone would take a list with a text in it for a text.
const text = (pattern) => (value) => typeof value === 'string' && pattern.test(value);
const isName = text(/^[\w-]{22}$/);
const isLabel = text(/^[\w-]{16}$/);
const isPrint = text(/^[\w-]{43}$/);
const SIZE = { space: 2_200_000, team: 320_000, report: 6_000 };
// The most that is read before knowing who sends it: a whole space for the console, and very
// little for the phones and the meetings.
export const mostFor = (path) => (path.startsWith('/spaces/') ? SIZE.space + 2_000 : 10_000);

const answer = (status, body = null) => ({ status, body });
const no = (status, error) => answer(status, { error });
const isBox = (value, max) => typeof value === 'string' && value.length <= max && value.length > 20 && /^[\w-]+$/.test(value);
const isNumber = (value) => Number.isSafeInteger(value) && value >= 0;

// Slows down whoever guesses or fills the disk. A whole office can sit behind one
// address, so people who bring the right proof are not counted.
export function createLimiter({ most, minutes, now = Date.now }) {
  const seen = new Map();
  return (who) => {
    const since = now() - minutes * 60_000;
    if (seen.size > 5000) for (const [key, times] of seen) if (times.at(-1) < since) seen.delete(key);
    const times = (seen.get(who) ?? []).filter((time) => time > since);
    if (times.length >= most) return true;
    seen.set(who, [...times, now()]);
    return false;
  };
}

export function createApi(store, { wrong = createLimiter({ most: 40, minutes: 10 }), fresh = createLimiter({ most: 30, minutes: 60 }) } = {}) {
  const fits = (print, own) => Boolean(print && own) && timingSafeEqual(Buffer.from(print), Buffer.from(own.proof));

  // The same answer for "it does not exist" and "it is not yours".
  const refused = (who, said = { error: 'Nothing here opens with that link.' }) => (wrong(who) ? no(429, 'Too many tries. Wait a few minutes.') : answer(404, said));

  function space(method, id, rest, { print, body, who }) {
    const own = store.space(id);
    if (!own) {
      if (method !== 'PUT' || rest.length > 0 || body?.version !== 0) return refused(who);
      if (!print || !isBox(body.box, SIZE.space)) return no(400, 'That is not a space.');
      if (store.isFull()) return no(507, 'This server has no room for another company. Whoever runs it can make some.');
      if (fresh(who)) return no(429, 'Too many new spaces from here. Try again in an hour.');
      return store.addSpace(id, print, body.box) ? answer(201, { version: 1 }) : refused(who);
    }
    if (!fits(print, own)) return refused(who);

    const late = () => answer(409, { error: 'Somebody else saved it first.', box: own.box, version: own.version });
    const [what, name] = rest;
    if (what === undefined) {
      if (method === 'GET') { store.opened(id); return answer(200, { box: own.box, version: own.version }); }
      if (method === 'DELETE') return store.dropSpace(id) ? answer(204) : refused(who);
      if (method !== 'PUT') return no(405, 'Not that way.');
      if (!isBox(body?.box, SIZE.space) || !isNumber(body.version)) return no(400, 'That is not a space.');
      return store.saveSpace(id, body.box, body.version) ? answer(200, { version: body.version + 1 }) : late();
    }
    // Another key. Whoever tries names with it hears the same as with a link that opens nothing.
    if (what === 'key' && method === 'PUT' && !name) {
      if (!isName(body?.id) || !isPrint(body.print) || !isBox(body.box, SIZE.space) || !isNumber(body.version) || typeof body.renew !== 'boolean') return no(400, 'That is not a key.');
      if (body.version !== own.version) return late();
      return store.moveSpace(id, body) ? answer(200, { version: body.version + 1 }) : refused(who);
    }
    if (what === 'results' && method === 'GET') return answer(200, { teams: store.results(id) });
    if (what === 'reports' && method === 'GET' && !name) return answer(200, { reports: store.reports(id) });
    if (what === 'reports' && method === 'DELETE' && isNumber(Number(name))) return store.dropReport(id, Number(name)) ? answer(204) : no(404, 'It is not there any more.');
    if (what === 'teams' && isName(name)) {
      if (method === 'DELETE') return store.dropTeam(id, name) ? answer(204) : no(404, 'It is not there any more.');
      if (method === 'PUT') {
        if (!isBox(body?.box, SIZE.team) || !isPrint(body.print)) return no(400, 'That is not a team.');
        return store.saveTeam(id, name, body.print, body.box) ? answer(204) : no(409, 'That team cannot be saved.');
      }
    }
    return no(404, 'Not found.');
  }

  function team(method, id, [what], { print, body, who }) {
    const own = store.team(id);
    // Only a link that was taken back is told so, and then its phone forgets everything. To any other the
    // answer has no words, and the phone waits: this could be yesterday's file, or the wrong folder.
    if (!fits(print, own)) return store.isGone(id) ? refused(who) : refused(who, null);
    if (what === undefined && method === 'GET') return answer(200, { box: own.box });
    if (what === 'answers' && method === 'POST') {
      const { round, who: phone, marks } = body ?? {};
      if (!isLabel(round) || !isLabel(phone) || !Array.isArray(marks) || marks.length > 40 || !marks.every(isLabel)) return no(400, 'That is not an answer.');
      // What will never fit is not worth another try, and whatever the phone has to say next is behind it.
      try { return answer(200, { result: store.addAnswer(id, round, phone, marks) }); } catch (problem) {
        if (problem.message !== 'full') throw problem;
        return no(400, 'This team has no room for that.');
      }
    }
    if (what === 'reports' && method === 'POST') {
      if (!isBox(body?.box, SIZE.report)) return no(400, 'That is not a report.');
      return store.addReport(id, body.box) ? answer(204) : no(507, 'There are too many reports waiting. Ring the help desk.');
    }
    return no(404, 'Not found.');
  }

  return async function handle({ method, path, proof, body, who }) {
    const [kind, id, ...rest] = path.split('/').filter(Boolean);
    if (!isName(id)) return no(404, 'Not found.');
    // The proof is worked out before anything is looked up: a name that nobody has takes as long
    // as one that somebody has, and nothing can change between looking and doing.
    const print = isPrint(proof) ? await fingerprint(proof) : null;
    if (kind === 'spaces') return space(method, id, rest, { print, body, who });
    if (kind === 'teams') return team(method, id, rest, { print, body, who });
    return no(404, 'Not found.');
  };
}
