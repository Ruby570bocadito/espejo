// The way in: a new space, a key you already have, or a company to look around in.

import { newCompany } from '../engine/company.js';
import { waysIn } from '../engine/graph.js';
import { isSecret, newSecret } from '../engine/vault.js';
import { ctx } from './ctx.js';
import { printKey } from './papers.js';
import { count } from './overview.js';
import { actions, big, button, copy, face, field, h2, head, input, make, p, plain, say, small } from './parts.js';
import { enter, openSample } from './app.js';

export const readKey = (text) => {
  const found = /(?:#k=|^\s*)([\w-]{22})\s*$/.exec(text ?? '')?.[1];
  return isSecret(found) ? found : null;
};
export const keyLink = (secret) => `${ctx.server}desk/#k=${secret}`;

const WHY = {
  offline: 'There is no connection right now.',
  closed: 'That key does not open anything here. If somebody has changed it, ask them for the new one.',
  'nothing here': 'This copy of Espejo has no server behind it, so it cannot keep a space. Look around the sample, or run your own: one command, on your own machine.',
};
export const reason = (error) => WHY[error.message] ?? error.message;

export function start(problem = '') {
  say('I read your page before you did.', 'awake');
  const all = waysIn(ctx.map, { clues: ['partner'], habits: [] }).length; // the sample's page
  const name = input({ maxLength: 60, autocomplete: 'organization' });
  const call = input({ maxLength: 30, inputMode: 'tel', autocomplete: 'off' });
  const wrong = p(problem, 'problem');
  wrong.setAttribute('role', 'alert');
  const go = button('Open a space', 'answer', async () => {
    if (!name.value.trim()) { wrong.textContent = 'What is your company called?'; name.focus(); return; }
    go.disabled = true;
    wrong.textContent = '';
    try {
      const secret = newSecret();
      await enter(secret, newCompany({ name: name.value.trim(), call: call.value.trim() }));
      keep();
    } catch (error) {
      go.disabled = false;
      wrong.textContent = reason(error);
    }
  });
  const form = make('div', 'opening',
    field('Your company', name), field('Your help desk’s number', call, 'If you like. People find it on their card, one tap away.'),
    wrong, actions(go));
  form.addEventListener('keydown', ({ key, target }) => { if (key === 'Enter' && target.matches('input')) go.click(); });

  const key = plain('I already have a key', () => {
    const box = input({ placeholder: 'https://…/desk/#k=…' });
    const open = async () => {
      const secret = readKey(box.value);
      if (!secret) { wrong.textContent = 'That is not a whole key.'; return; }
      await enter(secret).then(() => ctx.go('today'), (error) => { wrong.textContent = reason(error); });
    };
    box.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.stopPropagation(); open(); } });
    key.replaceWith(make('div', 'opening', field('Your key', box), actions(small('Open it', open))));
    box.focus();
  });
  return [
    head('A written rule is not yet a followed rule.', 'Put in the texts your people follow. It finds the sentences that somebody could get round, you close them, and they ring on everybody’s phone, three minutes a week. You see which rules hold, and never who let one slip.'),
    make('div', 'doorway',
      make('div', 'opening', h2('Open your own'), form, key, p('There is no account and no password. Everything you write is locked in this browser, with a key that only you have. The server keeps the locked box.', 'fine')),
      make('section', 'sheet', h2('Or look around first'), p('Ostrel Bank fixed its page. Then 812 people started to practise it.'),
        count('On the page they practise', 0, all, 'If everybody does what it says.'), count('In practice', 4, all, 'Counting only the rules that nine in ten people keep.'),
        actions(big('Open the sample', () => openSample())), p('The page and the counting are real. The people and their numbers are invented.', 'fine'))),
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
