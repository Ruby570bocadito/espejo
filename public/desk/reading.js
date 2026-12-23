// What the reader says about each text of a company. It is asked from several sections, and
// a company can have hundreds of pages: what it has read is kept, and the rest is read
// behind, a little at a time.

import { BOOK, forEye, waysRound } from '../engine/book.js';
import { fetchEye } from '../engine/eye.js';
import { twinOf } from '../engine/twin.js';
import { company, ctx } from './ctx.js';

export let eye = null;
let opening = null;
const reads = new Map();

export const load = () => { opening ??= fetchEye().then((ready) => { eye = ready; }, (error) => { opening = null; throw error; }); return opening; }; // the next one to ask tries again
export const book = () => (ctx.space ? company().book ?? [] : []);
// The page that is practised is read like any other text.
export const pageAsText = ({ page } = company()) => (page ? { text: page.text, fine: page.fine ?? [], notes: page.notes, who: 'people' } : null);

const keyOf = (one) => `${one.text}\n${one.fine.join('|')}`;
export const isRead = (one) => reads.has(keyOf(one));
export function read(one) {
  const key = keyOf(one);
  if (!reads.has(key)) { if (reads.size > 3 * BOOK.texts) reads.clear(); reads.set(key, waysRound(eye, one)); }
  return reads.get(key);
}
export const readSlowly = async (one) => { await load(); if (!isRead(one)) await eye.ahead(forEye(one.text)); return read(one); };

// A text shows the count it had when it was last changed, and is read again in case the
// reader is a newer one. Null while nobody knows.
export const countOf = (one) => reads.get(keyOf(one))?.length ?? one.history?.at(-1)?.ways ?? null;
const sum = (counts) => counts.reduce((all, count) => (all === null || count === null ? null : all + count), 0);
export const leftIn = (list = book()) => sum(list.map(countOf));
// If the page is one of the texts too, it is already counted with them.
export const leftInPage = () => { const page = pageAsText(); return page && !twinOf(company()) ? reads.get(keyOf(page))?.length ?? null : 0; };

const everything = () => [...book(), pageAsText()].filter(Boolean);
const counts = () => [...book().map(countOf), leftInPage()].join();
let working = null;
export const readAll = () => {
  working ??= (async () => { for (const one of everything()) await readSlowly(one); })().finally(() => { working = null; });
  return working;
};
export const allRead = () => everything().every(isRead);
// Draws again when it knows more, if what was waiting is still on the screen.
export function wake(node) {
  const before = counts();
  readAll().then(() => { if (node.isConnected && counts() !== before) ctx.draw(); });
}
export const forgetReads = () => reads.clear();
