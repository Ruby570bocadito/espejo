// How does it end? One of the company's own rules, on paper and with a gap in it. The words
// that somebody chooses go into the gap one by one and stay there, marked: in orange the ones
// that let it in, underlined the ones that are really there.

import { ownId } from '../learn/own.js';
import { book, whole } from './book.js';
import { commaFor, ruleWith } from './phone.js';
import { here, make, openOver, p, phone, pick, plain, speakingTime, spoken, t, theirs, titleOf } from './screen.js';

const FADES = 180; // the last word, in ms
const LONG = 110; // letters: from here on it needs smaller ones on a small phone

export function ending(scene, again) {
  const { answers, rest, rule: id, stem } = scene;
  const { words: end } = answers.find(({ keeps }) => keeps);
  const last = stem.lastIndexOf(' ') + 1;
  const gap = make('span', 'gap');
  gap.setAttribute('role', 'img');
  gap.setAttribute('aria-label', t('gap'));
  const rule = theirs(p('', 'quote'), 'en'); // questions are only made of rules in English
  const paper = make('div', stem.length + rest.length > LONG ? 'long' : '', make('div', 'paper', make('small', '', titleOf(id)), rule));
  if (id === phone.state.team.linked) paper.append(p(t('cameInLink'), 'fine'));

  const text = book().find((one) => ownId(one.id) === id);
  const more = text && plain(t('wholeText'), () => openOver(here(), () => whole(text, t('backToCall'), ruleWith(scene, end))));

  return {
    screen: 'ends', top: paper, stays: paper, more,
    asks() {
      rule.className = 'quote';
      rule.replaceChildren(`${stem} `, gap, rest && `${rest}.`);
      return `${t(again ? 'itAnother' : rest ? 'itMost' : 'itBegins')} ${t(rest ? 'itWhatGoes' : 'itHowEnds')}`;
    },
    choice: ({ words }) => (words ? theirs(make('span', '', words), 'en') : t(rest ? 'nothingThere' : 'endsThere')),

    // The words go in, and the full stop after them. This is how long they take.
    put({ keeps, words }) {
      if (!words) { // it ends right there
        rule.replaceChildren(stem.slice(0, last), make('u', '', `${stem.slice(last)}${rest}.`));
        return 0;
      }
      const said = make(keeps ? 'u' : 's', '', ...spoken(words));
      if (!keeps) said.setAttribute('aria-hidden', 'true'); // what is left to read is the rule
      const [stop] = spoken('.');
      stop.style.setProperty('--at', `${speakingTime(words)}ms`);
      rule.replaceChildren(`${stem}${commaFor(scene, words)} `, said, rest ? `${rest}.` : stop);
      return speakingTime(words) + FADES;
    },
    mark() {
      for (const word of rule.querySelectorAll('.word')) word.classList.remove('word'); // they do not come in again
      rule.classList.add('marked');
    },
    smile: ({ smile }) => smile,
    back: ({ back }, first) => (back ? pick(back) : t(first && end ? 'itKnew' : 'itSwore')),

    // What let it in is crossed out, and what the rule really says takes its place.
    tells({ keeps }) {
      if (keeps) return [];
      rule.classList.add('struck');
      rule.firstChild.textContent = `${stem}${commaFor(scene, end)} `;
      if (end) rule.lastChild.before(' ', make('u', '', end));
      return [];
    },
  };
}
