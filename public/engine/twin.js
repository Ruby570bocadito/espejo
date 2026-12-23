// The page that people practise is often one of the company's texts too. Whoever mends it in one
// place has mended it in both, so this is the only way to write either of them.

import { noted, trimPast } from './book.js';
import { newWords, PAGE } from './page.js';

export const twinOf = ({ book = [], page }) => (page && book.find(({ text }) => text === page.text)) || null;

export function writePage(eye, own, page, day) {
  const twin = twinOf(own);
  own.page = page;
  if (!twin) return;
  own.book[own.book.indexOf(twin)] = noted(eye, twin, { ...twin, text: page.text, fine: page.fine ?? [], notes: page.notes ?? {} }, day);
  trimPast(own.book);
}

export function writeText(eye, own, at, values, day) {
  const { [at]: old } = own.book;
  const next = noted(eye, old, { ...old, ...values }, day);
  // A page is short. If the text grows out of it, each one goes its own way.
  if (twinOf(own) === old && next.text.length <= PAGE.max) {
    const page = next.text === old.text ? own.page : { ...newWords(own.page, next.text), day };
    own.page = { ...page, fine: next.fine ?? [], notes: next.notes ?? {} };
  }
  own.book[at] = next;
  trimPast(own.book);
}
