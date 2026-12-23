// A team session: a rule is on the big screen in numbered pieces, and every phone says which one lets
// somebody in. A phone only learns how many numbers there are, never what the rule says.

import { toText } from '../engine/vault.js';
import { readCode } from './phone.js';
import { app, big, button, close, doors, face, fill, h1, make, open, p, phone, plain, problem, say, show, status, t, tell } from './screen.js';

const HERE = new URL('..', location.href).href;
const place = () => phone.state.team?.server ?? HERE;
// What the server says no with, in our words. Anything else is that there is no connection.
const WRONG = { 404: 'sessionNone', 409: 'sessionWait', 429: 'sessionFull' };

export function sessionCode() {
  open(() => {
    const box = Object.assign(make('input', 'code'), { type: 'text', id: 'code', maxLength: 5, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false });
    const wrong = problem();
    const enter = big(t('join'), async () => {
      const code = readCode(box.value);
      wrong.textContent = '';
      if (!code) { wrong.textContent = t('sessionCode'); return; }
      await joinSession(code).catch((error) => { wrong.textContent = error.message; });
    });
    box.addEventListener('keydown', ({ key }) => { if (key === 'Enter') enter.click(); });
    doors([]);
    say(t('itSession'), 'amused');
    show('session', { where: t('session'), below: [
      make('div', 'field', Object.assign(make('label', '', t('sessionCode')), { htmlFor: 'code' }), box), wrong, enter, p(t('sessionNobody'), 'fine'),
    ] });
    box.focus();
  });
}

// From the square on the big screen. There is no box to go back to, so whatever goes wrong
// takes the whole screen.
export function openSession(code) {
  open(() => {
    doors([]);
    say(t('itSession'), 'amused');
    show('session', { where: `${t('session')} ${code}`, below: [h1(t('wait'))] });
  });
  return joinSession(code, HERE).catch((error) => stopped(error, code));
}

// It is over, or there is no way to know: either way, there is a way on.
function stopped({ message, over }, code) {
  say(t('itRest'), 'shrug');
  const done = () => close();
  fill(over ? [h1(t('sessionOver')), big(t('done'), done)] : [h1(message), big(t('again'), () => openSession(code)), plain(t('done'), done)]);
}

export async function joinSession(code, server = place()) {
  const from = app.dataset.screen;
  // A name for this session only.
  const who = toText(crypto.getRandomValues(new Uint8Array(12)));
  let here = true;
  let drawn = null;
  let mine = null; // what this phone said, and in which step
  const ask = async (path, body) => {
    let said = 0;
    try {
      const response = await fetch(`${server}api/rooms/${code}${path}`, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      said = response.status;
      if (response.ok) return await response.json();
    } catch { /* nobody answered, or not the server */ }
    throw Object.assign(new Error(t(WRONG[said] ?? 'linkOffline')), { over: said === 404 });
  };
  await ask('/votes', { who });
  if (app.dataset.screen !== from) return; // whoever asked has gone somewhere else

  function draw(state) {
    const key = `${state?.step} ${state?.open} ${state?.right}`;
    if (key === drawn) return;
    drawn = key;
    if (state?.ask === 'rule' || state?.ask === 'where') return drawRule(state);
    face.it('amused');
    say(t('itSession'));
    fill([h1(t('sessionWait')), p(t('sessionNobody'), 'fine')]);
  }

  // Whether you were right is only told to you, here, and not before the big screen has shown it.
  function drawRule({ step, ask: kind, pieces, open: on, right, missed }) {
    if (on) {
      const told = status('fine');
      face.it('awake');
      say('');
      const answer = (words, choice) => {
        const node = button(words, 'answer', () => {
          for (const other of node.closest('.answers').querySelectorAll('.answer')) other.setAttribute('aria-pressed', String(other === node));
          ask('/votes', { who, step, choice }).then(() => { mine = { step, choice }; tell(told, t('sessionVoted')); }, ({ message }) => tell(told, message));
        });
        node.setAttribute('aria-pressed', 'false');
        return node;
      };
      if (kind === 'rule') return fill([h1(t('sessionRule')), make('div', 'answers', answer(t('sessionHolds'), 0), answer(t('sessionOpen'), 1)), told]);
      const numbers = [1, 2, 3, 4, 5].slice(0, pieces).map((number) => answer(String(number), number));
      return fill([h1(t('sessionWhere')), make('div', 'answers', make('div', 'counted', ...numbers), answer(t('sessionNoWay'), 0)), told]);
    }
    const said = mine?.step === step ? mine.choice : null;
    if (said === null || right === undefined) { face.it('awake'); say(''); return fill([h1(t('sessionLook')), p(t('sessionNobody'), 'fine')]); }
    const good = right.includes(said);
    const [line, words] = missed ? (good ? ['itPast', 'sessionMore'] : ['itNeither', 'sessionBoth'])
      : [right.includes(0) ? (good ? 'itNoWay' : 'itWish') : good ? 'itSeen' : 'itMissed', good ? 'sessionRight' : 'sessionWrong'];
    say(t(line), good ? 'hurt' : 'amused');
    return fill([h1(t(words)), p(t('sessionLook'), 'fine')]);
  }

  async function follow() {
    let seen = 0;
    let missed = 0;
    while (here) {
      try {
        const news = await ask(`?seen=${seen}`);
        if (!here) return;
        ({ version: seen } = news);
        missed = 0;
        draw(news.state);
      } catch (error) {
        missed += 1;
        if (error.over || missed > 6) {
          if (here) stopped(error, code);
          return;
        }
        await new Promise((done) => { setTimeout(done, 1500); });
      }
    }
  }

  open(() => {
    doors([]);
    show('session', { where: `${t('session')} ${code}`, below: [] });
    draw(null);
  }, () => { here = false; });
  follow();
}
