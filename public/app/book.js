// What your company has written down, in your pocket: look for a word while somebody waits.

import { proseOf } from '../engine/pages.js';
import { $, button, close, copyNote, doors, h2, make, open, openOver, p, phone, pick, plain, say, show, t, theirs, titleOf } from './screen.js';
import { ownId } from '../learn/own.js';
import { search } from './phone.js';

export const book = () => phone.state.team?.pack.book ?? [];

const nameOf = ({ id, name }) => titleOf(ownId(id), name);

// A text as it was written, without its Markdown. If somebody comes to see one of its rules, it
// opens there: the first words are enough if the text cuts its lines.
export function whole(one, back = t('bookFind'), rule = '') {
  const lines = one.text.split('\n').map((line) => proseOf(line).replace(/\s+/g, ' ').trim()).filter(Boolean);
  const start = rule && ([rule, rule.slice(0, 30)].find((words) => lines.some((line) => line.includes(words))) ?? '');
  const at = start ? lines.findIndex((line) => line.includes(start)) : -1;
  const from = lines[at]?.indexOf(start);
  const paper = theirs(make('div', 'paper reading-text', ...lines.map((line, index) => (index === at ? make('p', '', line.slice(0, from), make('u', '', line.slice(from, from + rule.length)), line.slice(from + rule.length)) : p(line)))));
  show('text', { where: t('bookTitle'), below: [copyNote(), make('h1', '', nameOf(one)), paper, plain(back, () => close())] });
  paper.querySelector('u')?.scrollIntoView({ block: 'center' });
}

export function look(query = '') {
  open(() => {
    const results = make('div', 'list');
    results.setAttribute('aria-live', 'polite');
    const box = Object.assign(make('input'), { type: 'text', id: 'find', value: query, autocomplete: 'off', enterKeyHint: 'search' });
    const again = () => look(box.value);
    const row = (one, words, small) => { const node = theirs(button(words, 'way', () => openOver(again, () => whole(one)))); if (small) node.append(make('small', '', small)); return node; };
    const rule = ({ own, text, title }) => make('div', 'paper', make('small', '', t('bookRule', { name: title })), own ? theirs(p(text, 'why')) : p(text, 'why'));
    const all = () => [h2(t('bookAll')), ...book().map((one) => row(one, nameOf(one)))];
    let mood = null;
    const draw = () => {
      const asked = box.value.trim().length > 1;
      const { rules, texts } = asked ? search(phone.state.team.pack, box.value, pick) : { rules: [], texts: [] };
      const found = [...rules.map(rule), ...texts.map(({ one, text }) => row(one, text, nameOf(one)))];
      results.replaceChildren(...(asked && found.length === 0 ? [p(t('bookNone'), 'why')] : found), ...(found.length === 0 ? all() : []));
      // What it says goes with what is under it, and it only speaks when that changes.
      const now = !asked ? 'itBook' : found.length > 0 ? 'itBookFound' : 'itBookNone';
      if (now !== mood) say(t(now), { itBook: 'uneasy', itBookFound: 'hurt', itBookNone: 'amused' }[now]);
      mood = now;
    };
    box.addEventListener('input', draw);
    doors([]);
    draw();
    show('book', { where: t('bookTitle'), below: [make('div', 'field', Object.assign(make('label', '', t('bookFind')), { htmlFor: 'find' }), box), results, copyNote()] });
    if (!query) $('find').focus({ preventScroll: true });
  });
}
