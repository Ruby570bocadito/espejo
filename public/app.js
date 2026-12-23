// Two ways to use the same mirror: one person's post (game.js) and a company's page
// (desk.js, loaded when somebody asks for it). The address says which one: #page.

import * as game from './game.js';
import { $, followPointer, getJson, live, reflectText, stage } from './ui/stage.js';

const asked = getJson('api/live').then((answer) => {
  Object.assign(live, { on: answer.live, model: answer.model ?? live.model });
  $('own').hidden = !live.on;
}).catch(() => { /* no server behind this copy of the page: everything recorded still works */ });

async function show(first) {
  const company = location.hash === '#page';
  stage.dataset.game = company ? 'page' : 'person';
  $('person').hidden = company;
  $('desk').hidden = !company;
  if (company) {
    const [desk] = await Promise.all([import('./desk.js'), asked]);
    if (location.hash === '#page') desk.open();
  } else if (first) reflectText();
  else game.home();
}

followPointer();
addEventListener('hashchange', () => show(false));
show(true);
asked.then(() => { if (stage.dataset.game === 'person' && stage.dataset.phase === 'intro') reflectText(); });
