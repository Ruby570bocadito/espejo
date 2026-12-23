// A company seen from the street, at night: a floor for each text it follows, and a window for
// each sentence. A window is lit while somebody can get round its sentence. Nothing here draws.

import { cutPage, follow, reworded } from './page.js';
import { isEnglish, proseOf } from './pages.js';

export const HOUSE = { floors: 8, windows: 14, few: 8 }; // `few`: windows on a floor of a small screen

export const isLit = (one) => Boolean(one) && one.ways.length > 0;
const TITLE = /^[ \t]*#{1,6}[ \t]/;
const isTitle = (text, at) => TITLE.test(text.slice(text.lastIndexOf('\n', at - 1) + 1, at));

// The windows of a text, in order, with the ways round each sentence and the ones that somebody
// left as they are. A way round belongs to the sentence it starts in, even if it starts in the
// space before. A title is not a sentence, unless there is a way round it.
export function windowsOf(text, ways = [], left = []) {
  if (!isEnglish(text)) return [];
  const cut = cutPage(proseOf(text));
  const placeOf = ({ from }) => { const at = cut.findIndex(({ end }) => from < end); return at < 0 ? cut.length - 1 : at; };
  const inside = (list, index) => list.filter((one) => placeOf(one) === index);
  return cut.map((line, index) => ({ ...line, ways: inside(ways, index), left: inside(left, index) }))
    .filter((one) => one.ways.length + one.left.length > 0 || !isTitle(text, one.start));
}

// The same windows, and what has changed since somebody last looked at them: `on` if a light
// has just gone on, `was` with the ways round that have just been closed.
export function since(before, now) {
  const places = follow(before, now);
  const twins = before.map((_, index) => places.get(index + 1) ?? reworded(places, index + 1, now.length)); // from one, null if it is gone
  const next = now.map((one, index) => {
    const old = before[twins.indexOf(index + 1)];
    return isLit(one) ? { ...one, on: !isLit(old) } : isLit(old) ? { ...one, was: old.ways } : one;
  });
  // A sentence that was taken out keeps its window for a moment, to see its light go.
  for (const [index, one] of [...before.entries()].reverse()) {
    if (isLit(one) && !twins[index]) next.splice(twins.slice(0, index).findLast(Boolean) ?? 0, 0, { ...one, ways: [], left: [], was: one.ways });
  }
  return next;
}

// Which ones are drawn when there is no room for all. Those with something to see go first, and
// the dark ones come from all along the text, so that the lights stay more or less in their place.
export function kept(windows, most = HOUSE.windows) {
  if (windows.length <= most) return windows;
  const rank = (one) => (isLit(one) ? 0 : one.was ? 1 : one.left.length > 0 ? 2 : 3);
  const first = [0, 1, 2].flatMap((at) => windows.filter((one) => rank(one) === at)).slice(0, most);
  const dark = windows.filter((one) => rank(one) === 3);
  const room = most - first.length;
  const some = Array.from({ length: Math.min(room, dark.length) }, (_, n) => dark[Math.floor(((n + 0.5) * dark.length) / room)]);
  return windows.filter((one) => first.includes(one) || some.includes(one));
}

// The texts with most ways round have a floor, the worst at the top. The others are only told.
// The ones in `order` are being looked at: they stay where they are.
export function floorsOf(texts, most = HOUSE.floors, order = []) {
  const place = ({ id }) => (order.includes(id) ? order.indexOf(id) : order.length);
  const sorted = [...texts].sort((a, b) => place(a) - place(b) || b.count - a.count);
  return { floors: sorted.slice(0, most), rest: sorted.slice(most) };
}
