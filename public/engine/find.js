// Looks for words in what a company has written, on the phone of whoever is asking.

import { cutPage } from './page.js';
import { proseOf } from './pages.js';

const plainOf = (words) => words.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];

// Every sentence where all the words are, whole or just begun. The title counts too.
export function find(list, query) {
  const wanted = plainOf(query);
  if (wanted.length === 0) return [];
  return list.flatMap((one) => cutPage(proseOf(one.text)).filter(({ text }) => {
    const words = plainOf(`${one.name} ${text}`);
    return wanted.every((word) => words.some((other) => other.startsWith(word)));
  }).map(({ text }) => ({ one, text }))).slice(0, 30);
}
