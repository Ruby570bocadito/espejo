// Espejo on a phone. Opens on the team's link, on today, or on the way in.

import { $, close, face, go, phone, setLanguage, setTabs } from './screen.js';
import { arrive, startScreen } from './start.js';
import { drawTabs, planReminders, settings, TABS } from './tabs.js';

setLanguage();
setTabs({ ...TABS, start: startScreen });
drawTabs();
$('settings').addEventListener('click', settings);
face.it('awake');
// A link can also be followed while the app is open in that window.
addEventListener('hashchange', () => { if (location.hash.length > 1) arrive(); });
await arrive();

// The plan may have changed since the last time, and an answer may still be waiting. If the
// company has taken its link back, its texts leave the screen too.
const THEIRS = ['today', 'practise', 'card', 'book', 'text', 'ends'];
async function catchUp() {
  const now = () => JSON.stringify([phone.state.team, phone.offline]);
  const [before, had] = [now(), Boolean(phone.state.team?.pack.rules)];
  await phone.refresh();
  planReminders();
  if (now() === before) return;
  const { screen } = $('app').dataset;
  if (had && phone.state.team?.gone && THEIRS.includes(screen)) close('today');
  else if (screen === 'today' || screen === 'card') go();
}
catchUp();
addEventListener('online', catchUp);
addEventListener('offline', catchUp);
document.addEventListener('visibilitychange', () => { if (!document.hidden) catchUp(); });

// The Android app carries its own pages and needs no copy of them.
if ('serviceWorker' in navigator && !window.EspejoPhone) navigator.serviceWorker.register('sw.js').catch(() => { /* it works without it */ });
