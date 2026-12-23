// A rule can travel in a link, in the part after the # that browsers never send to a server.

import { crossesWall } from '../engine/wall.js';

export const MOST = 1500; // characters

export const pack = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text.slice(0, MOST)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

// Anybody can make a link: what does not open is nothing, and what opens is only ever words.
export function unpack(packed) {
  try {
    const bytes = Uint8Array.from(atob((packed ?? '').replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).slice(0, MOST);
  } catch { return ''; }
}

// Somebody else's words, before they get our biggest letters: nothing to open, dial or answer, and
// no letters that cannot be seen or that pile up over ours, because one of those could hide in them.
export function given(packed) {
  const text = unpack(packed).replace(/\s+/g, ' ').replace(/\p{C}|(?<=\p{M})\p{M}/gu, '').trim();
  return crossesWall(text) ? '' : text;
}
