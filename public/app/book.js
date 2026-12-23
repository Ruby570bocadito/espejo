// What your company has written down, in your pocket: look for a word while somebody waits.

import { ownId } from '../learn/own.js';
import { linesOf, placeOf, placesOf, search } from './phone.js';
import { $, button, close, copyNote, doors, h2, make, open, openOver, p, phone, pick, plain, say, show, t, theirs, titleOf } from './screen.js';

export const book = () => phone.state.team?.pack.book ?? [];

// The text that a rule comes from.
export const textOf = (rule) => book().find(({ id }) => ownId(id) === rule);
const nameOf = ({ id, name }) => titleOf(ownId(id), name);

// A text as it was written, without its Markdown. Whoever comes to see one of its rules, or its
// new sentences, finds them marked, and in view.
export function whole(one, { rule = '', fresh = [], foot = plain(t('bookFind'), () => close()) } = {}) {
  const lines = linesOf(one.text);
  const places = rule ? [placeOf(lines, rule)].filter(Boolean) : placesOf(lines, fresh);
  const drawn = (line, at) => {
    let done = 0;
    const parts = places.filter((place) => place.line === at).flatMap(({ from, to }) => {
      const before = line.slice(done, from);
      done = to;
      return [before, make(rule ? 'u' : 'ins', '', line.slice(from, to))];
    });
    return make('p', '', ...parts, line.slice(done));
  };
  const paper = theirs(make('div', 'paper reading-text', ...lines.map(drawn)));
  show('text', { where: t('bookTitle'), below: [copyNote(), make('h1', '', one.title ?? nameOf(one)), paper, foot] });
  paper.querySelector('u, ins')?.scrollIntoView({ block: 'center' });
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
