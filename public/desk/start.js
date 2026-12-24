// The way in: a new space, a key you already have, or a company to look around in.

import { newCompany } from '../engine/company.js';
import { sampleCompany } from '../engine/sample.js';
import { isSecret, newSecret } from '../engine/vault.js';
import { fromOutside, lookAt, nameIt } from './building.js';
import { ctx } from './ctx.js';
import { printKey } from './papers.js';
import { $, actions, big, button, copy, face, field, h2, head, input, make, p, plain, say, small } from './parts.js';
import { enter, openSample } from './app.js';

export const readKey = (text) => {
  const found = /(?:#k=|^\s*)([\w-]{22})\s*$/.exec(text ?? '')?.[1];
  return isSecret(found) ? found : null;
};
export const keyLink = (secret) => `${ctx.server}desk/#k=${secret}`;

const WHY = {
  insecure: 'Your browser only locks things on a secure address. Open Espejo with https, or as localhost on the computer that has it.',
  offline: 'There is no connection right now.',
  closed: 'That key does not open anything here. If somebody has changed it, ask them for the new one.',
  'nothing here': 'This copy of Espejo has no server behind it, so a key from somewhere else opens nothing here. You can open a space of your own: it stays in this browser.',
};
export const reason = (error) => WHY[error.message] ?? error.message;

// A space of their own: all it needs is a name, and from then on it has a key.
function opener(name, call, tell) {
  const secret = newSecret(); // the same one if they have to try again
  const go = small('Open a space', async () => {
    const theirs = name.value.trim();
    tell(theirs ? '' : 'What is your company called?');
    if (!theirs) { name.focus(); return; }
    go.disabled = true;
    try {
      await enter(secret, newCompany({ name: theirs, call: call.value.trim() }));
      face.gaze(null);
      // A key that opens nothing anywhere else is not worth keeping.
      if (ctx.space.alone) ctx.go('today');
      else keep();
    } catch (error) {
      go.disabled = false;
      tell(reason(error));
    }
  });
  return go;
}

function askKey(tell) {
  const node = plain('I already have a key', () => {
    const box = input({ placeholder: 'https://…/desk/#k=…' });
    const open = async () => {
      const secret = readKey(box.value);
      tell(secret ? '' : 'That is not a whole key.');
      if (secret) await enter(secret).then(() => ctx.go('today'), (error) => tell(reason(error)));
    };
    box.addEventListener('keydown', ({ key }) => { if (key === 'Enter') open(); });
    node.replaceWith(make('div', 'opening', field('Your key', box), actions(small('Open it', open))));
    box.focus();
  });
  return node;
}

// The street at night. The building is the sample's until somebody writes the name of theirs.
export function start(problem = '') {
  const back = $('main').querySelector('.sample') !== null; // they were in the sample, and asked for this
  const own = sampleCompany(ctx.map, ctx.pages, ctx.day);
  const goIn = () => openSample(null, own);
  const name = input({ maxLength: 60, autocomplete: 'organization' });
  const call = input({ maxLength: 30, inputMode: 'tel' });
  const typed = () => name.value.trim();
  const wrong = p(problem, 'problem');
  wrong.setAttribute('role', 'alert');
  const tell = (words) => { wrong.textContent = words; if (words) wrong.scrollIntoView({ block: 'nearest' }); };

  // Its eyes are on the building, or on the name that somebody is writing on it.
  const rest = () => {
    if (typed()) say('Nice name. I’ll say I work there.', 'amused');
    else if (house.querySelector('.lit')) say('They left the lights on for me.', 'grin');
    else say('Wait for it.', 'watching');
    lookAt(typed() ? house.querySelector('.sign') : house);
  };
  const house = fromOutside(own, goIn, rest, () => { if (!house.querySelector('.lit:is(:hover, :focus)')) rest(); });
  house.querySelector('.block').prepend(head('Every light is a way round a rule.', 'Put in the texts your people follow, and put out the lights. Then the rules ring on everybody’s phone, three minutes a week. You see which ones hold, never who let one slip.'));

  const sample = big('Open the sample', goIn);
  const go = opener(name, call, tell);
  const form = make('div', 'form',
    field('Your company', name), field('Your help desk’s number', call, 'If you like. People find it on their card, one tap away.'),
    actions(go), wrong);
  form.addEventListener('keydown', ({ key, target }) => { if (key === 'Enter' && target.matches('input')) go.click(); });
  // The dark button is the one that opens the building that is on the street. On a small screen
  // an empty one is lower, and the box stays where it was under somebody's finger.
  name.addEventListener('input', () => {
    const theirs = typed() !== '';
    const { top } = name.getBoundingClientRect();
    tell('');
    nameIt(house, typed() || own.name, theirs);
    sample.classList.toggle('big', !theirs);
    go.classList.toggle('big', theirs);
    scrollBy({ top: name.getBoundingClientRect().top - top, behavior: 'instant' });
    rest();
  });

  queueMicrotask(() => {
    rest();
    if (back) name.focus();
    else if (problem) wrong.scrollIntoView({ block: 'center' });
  });
  return [
    house,
    make('div', 'doorway',
      make('div', 'around', actions(sample), p('The lights are real: a small AI reads the texts in your browser. The people and their numbers are invented.', 'fine')),
      make('div', 'opening', h2('Open your own'), form, askKey(tell), p('There is no account and no password. Everything you write is locked in this browser, with a key that only you have. Only the locked box ever leaves it.', 'fine'))),
  ];
}

// The one thing that has to be kept: the first key, or the one that has taken its place.
export function keep(note = '', next = 'today') {
  const { secret } = ctx.space;
  face.it('spying');
  say('Lose it and I can’t help you. Nobody can.');
  const link = Object.assign(input({ value: keyLink(secret), readOnly: true }), { className: 'key' });
  link.addEventListener('focus', () => link.select());
  link.setAttribute('aria-label', 'Your key');
  const main = document.getElementById('main');
  main.replaceChildren(
    head('Keep this key.', 'It opens your space from any computer. There is no password to reset and no help desk to trick: whoever has the key gets in, and without it nobody does. Not even us.'),
    ...(note ? [p(note)] : []),
    make('div', 'opening keeping', link, actions(copy('Copy it', keyLink(secret)), button('Print it', 'answer', () => printKey(secret)))),
    actions(big('I have kept it', () => { ctx.space.kept(); ctx.go(next); })),
    p('A password manager is a good place for it.', 'fine'),
  );
  scrollTo({ top: 0, behavior: 'instant' });
  main.focus({ preventScroll: true });
}
