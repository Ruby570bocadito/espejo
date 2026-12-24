// A team session: one big screen, everybody's phone, ten minutes. Rooms live in memory
// and are gone when it ends. Nothing in a room comes from the company: phones are told
// that there is a rule on the big screen, never what it says.

import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so no words by accident
const LIMITS = { rooms: 500, people: 400, minutes: 180, state: 2000, wait: 20_000 };
const CODE = /^[B-Z]{5}$/;

const answer = (status, body = null) => ({ status, body });
const no = (status, error) => answer(status, { error });

export function createRooms({ now = Date.now, wrong = () => false, fresh = () => false } = {}) {
  const rooms = new Map();

  const tidy = () => { for (const [code, room] of rooms) if (now() - room.touched > LIMITS.minutes * 60_000) close(code); };
  const wake = (room) => { for (const done of [...room.waiting]) done(); };
  function close(code) {
    const room = rooms.get(code);
    rooms.delete(code);
    if (room) { room.over = true; wake(room); }
  }

  const votes = ({ choices }) => {
    const count = {};
    for (const choice of choices.values()) count[choice] = (count[choice] ?? 0) + 1;
    return count;
  };
  // While a question is open the big screen only knows how many have answered. What they
  // answered comes all at once when it closes, so nobody sees a number move after a face.
  const view = (room, host) => ({ version: room.version, state: room.state, people: room.people.size, ...(host && { answered: room.choices.size, votes: room.state?.open ? null : votes(room) }) });

  // Answers at once if there is something new, or when there is, or after twenty seconds.
  async function look(room, seen, host) {
    if (seen === room.version && !room.over) {
      await new Promise((go) => {
        const done = () => { clearTimeout(timer); room.waiting.delete(done); go(); };
        const timer = setTimeout(done, LIMITS.wait);
        timer.unref?.();
        room.waiting.add(done);
      });
    }
    return room.over ? no(404, 'This session is over.') : answer(200, view(room, host));
  }

  return async function handle({ method, path, proof, body, seen, who }) {
    tidy();
    const [, code, what] = path.split('/').filter(Boolean);
    if (code === undefined) {
      if (method !== 'POST') return no(405, 'Not that way.');
      if (rooms.size >= LIMITS.rooms || fresh(who)) return no(429, 'Too many sessions from here. Try again later.');
      let name;
      do name = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(name));
      const key = randomBytes(24).toString('base64url');
      rooms.set(name, { key, state: null, step: 0, version: 1, people: new Set(), choices: new Map(), waiting: new Set(), touched: now(), over: false });
      return answer(201, { code: name, key });
    }

    const room = CODE.test(code) ? rooms.get(code) : null;
    if (!room) return wrong(who) ? no(429, 'Too many tries. Wait a few minutes.') : no(404, 'There is no session with that code.');
    const host = proof?.length === room.key.length && timingSafeEqual(Buffer.from(proof), Buffer.from(room.key));

    if (what === undefined && method === 'GET') return look(room, Number(seen), host);
    if (what === undefined && method === 'PUT') {
      if (!host) return no(403, 'Only the big screen can do that.');
      const state = body?.state;
      if (!state || typeof state !== 'object' || !Number.isInteger(state.step) || JSON.stringify(state).length > LIMITS.state) return no(400, 'That is not a step.');
      if (state.step !== room.step) room.choices.clear();
      Object.assign(room, { state, step: state.step, version: room.version + 1, touched: now() });
      wake(room);
      return answer(200, view(room, true));
    }
    if (what === undefined && method === 'DELETE') {
      if (!host) return no(403, 'Only the big screen can do that.');
      close(code);
      return answer(204);
    }
    if (what === 'votes' && method === 'POST') {
      const { step, who: phone, choice } = body ?? {};
      if (typeof phone !== 'string' || !/^[\w-]{16}$/.test(phone)) return no(400, 'That is not a vote.');
      if (!room.people.has(phone) && room.people.size >= LIMITS.people) return no(429, 'This session is full.');
      const news = !room.people.has(phone);
      room.people.add(phone);
      if (choice !== undefined) {
        if (step !== room.step || !room.state?.open || !Number.isInteger(choice) || choice < 0 || choice > 5) return no(409, 'That question is closed.');
        room.choices.set(phone, choice);
      }
      if (news || choice !== undefined) { room.version += 1; room.touched = now(); wake(room); }
      return answer(200, { version: room.version });
    }
    return no(404, 'Not found.');
  };
}
