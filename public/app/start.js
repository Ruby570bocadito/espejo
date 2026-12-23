// Getting in: a team's link, the five letters of a meeting, or on your own.

import { today } from '../engine/practice.js';
import { ownFromLink, ownId } from '../learn/own.js';
import { getJson } from '../ui/dom.js';
import { startCalls } from './call.js';
import { isBare, readCode, readEntry, readLink } from './phone.js';
import { $, big, doors, face, go, h1, make, p, phone, plain, problem, say, show, t } from './screen.js';
import { joinSession, openSession } from './session.js';
import { drawTabs, planReminders, privacy } from './tabs.js';

const whyNot = ({ message }) => t({ offline: 'linkOffline', insecure: 'linkInsecure' }[message] ?? 'linkGone');

export function startScreen() {
  const box = Object.assign(make('input'), { type: 'text', id: 'link', autocomplete: 'off', autocapitalize: 'none', enterKeyHint: 'go', spellcheck: false });
  const wrong = Object.assign(problem(), { id: 'wrong' });
  const enter = big(t('join'), async () => {
    const { code, half, link } = readEntry(box.value);
    wrong.textContent = '';
    // The Android app carries its own pages: until it has a team, it knows of no server.
    if (code && window.EspejoPhone && !phone.state.team?.server) { wrong.textContent = t('codeNoPlace'); return; }
    if (!code && !link) { wrong.textContent = t(isBare(box.value) ? 'linkInsecure' : half ? 'linkBroken' : 'codeOrLink'); return; }
    enter.textContent = t('wait');
    try { await (link ? joinTeam(link) : joinSession(code)); } catch (error) { wrong.textContent = link ? whyNot(error) : error.message; }
    enter.textContent = t('join');
  });
  box.addEventListener('keydown', ({ key }) => { if (key === 'Enter') enter.click(); });
  const { gone, sample } = phone.state.team ?? {};
  const alone = () => { phone.set({ met: true, ...(gone && { team: null }) }); drawTabs(); go('today'); };
  doors([]);
  say(t('itHello'), 'awake');
  show('start', { where: 'Espejo', below: [
    h1(t('joinTitle')), p(t('joinText')),
    make('div', 'field', Object.assign(make('label', 'fine', t('joinLabel')), { htmlFor: 'link' }), box),
    wrong, enter, plain(t(phone.state.team && !gone && !sample ? 'otherKeep' : 'joinAlone'), alone),
  ] });
}

function startAgain(words) {
  go('start');
  $('wrong').textContent = words;
}

// A link can come from anybody. If this phone is already in a team, it does not leave it
// without being told: whoever changed your team would also change the number you ring.
export async function joinTeam(link) {
  const mine = phone.state.team;
  if (mine && !mine.sample && !mine.gone && mine.secret !== link.secret) return ask(mine, link, await phone.look(link));
  await phone.join(link);
  drawTabs();
  welcome();
}

function ask(mine, link, pack) {
  const place = (server) => new URL(server).host;
  doors([]);
  say(t('itOther'), 'amused');
  const wrong = problem();
  const change = plain(t('otherGo'), () => phone.join(link).then(() => { drawTabs(); welcome(); }, (error) => { wrong.textContent = whyNot(error); }));
  show('start', { where: mine.pack.team, below: [
    h1(t('otherTitle')), p(t('otherText', { team: mine.pack.team, company: mine.pack.company, place: place(mine.server), newTeam: pack.team, newCompany: pack.company, newPlace: place(link.server) })),
    wrong, big(t('otherKeep'), () => { drawTabs(); go('today'); }), change,
  ] });
}

// The company in the console's sample, so that anybody can hold its app in their hand. Whoever
// has just written a rule there comes to hear it ring, and it does so at once.
async function trySample(kind, mine) {
  if (phone.state.team && !phone.state.team.sample) return go('today'); // never over a real team
  const [{ samplePack }, map, recorded] = await Promise.all([import('../engine/sample.js'), getJson('../scenarios/signin.json'), getJson('../recordings/pages.json')]);
  const pack = samplePack(map, recorded.pages, today(), kind === 'desk' ? 'desk' : 'staff', mine);
  phone.joinSample(pack, mine && ownId(pack.book[0].id));
  drawTabs();
  if (!mine) return welcome();
  phone.set({ met: true });
  const [round] = phone.round().now;
  startCalls({ rules: round.rules, round, fromLink: true });
}

function welcome() {
  const { pack, sample } = phone.state.team;
  doors([]);
  face.it('awake');
  say(t('itHello'));
  show('start', { where: pack.team, below: [
    h1(t('welcomeTitle', { company: pack.company })), p(t('welcomeText')), sample ? p(t('sample'), 'fine') : null,
    big(t('welcomeGo'), () => { phone.set({ met: true }); planReminders(); go('today'); }), privacy(),
  ] });
}

// What the address says when the app opens, or when somebody follows another link while it is
// open: a team's link, a session's code, or nothing. The secret does not stay in the address,
// where somebody could read it over a shoulder.
export async function arrive() {
  const here = location.href;
  const words = new URLSearchParams(location.hash.slice(1));
  const link = readLink(words.get('l') ?? (words.has('t') ? here : ''));
  const code = readCode(words.get('r'));
  history.replaceState(null, '', location.pathname);
  try {
    if (words.has('demo')) return await trySample(words.get('demo'), ownFromLink(words.get('own')));
    if (link) return await joinTeam(link);
  } catch (error) { return startAgain(link ? whyNot(error) : t('linkOffline')); }
  if (words.has('t') || words.has('l')) return startAgain(t([words.get('l'), here].some(isBare) ? 'linkInsecure' : 'linkBroken'));
  if (words.has('r') && !code) return startAgain(t('codeOrLink'));
  if (!phone.state.met && phone.state.team && !code) return welcome();
  go(phone.state.met || phone.state.team ? 'today' : 'start');
  return code ? openSession(code) : null;
}
