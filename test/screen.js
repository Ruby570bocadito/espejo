// As much of a browser as our pages need to run their own scripts here: a test can write in a box, press
// a button and see what was sent. It draws nothing, and what is missing breaks the page that uses it.

import { readFileSync } from 'node:fs';

const root = new URL('../public/', import.meta.url);
const HOME = 'http://localhost/';

// A page never stops blinking, and a test has to end.
for (const name of ['setTimeout', 'setInterval']) {
  const start = globalThis[name];
  globalThis[name] = (...given) => start(...given).unref();
}

const classes = (on = new Set()) => ({ add: (one) => on.add(one), remove: (one) => on.delete(one), contains: (one) => on.has(one), toggle: (one, yes = !on.has(one)) => (yes ? on.add(one) : on.delete(one)) });
class Piece {
  style = { setProperty() {}, removeProperty() {} };
  classList = classes();
  constructor(tag) { Object.assign(this, { tag, children: [], dataset: {}, heard: {}, inside: {}, innerHTML: '', value: '' }); }
  get textContent() { return this.children.map((one) => one.textContent ?? one).join(''); }
  set textContent(words) { this.children = [words]; }
  get lastChild() { return this.children.at(-1); }
  get parentElement() { return this.querySelector('..'); }
  append(...more) { this.children.push(...more); }
  prepend(...more) { this.children.unshift(...more); }
  replaceChildren(...more) { this.children = more; }
  addEventListener(name, work) { this.heard[name] = work; }
  querySelector(what) { return this.inside[what] ??= new Piece(what); }
  // The drawing looks for its own parts, each by its name.
  querySelectorAll() { return [...this.innerHTML.matchAll(/data-p="(\w+)"/g)].map(([, p]) => Object.assign(new Piece(), { dataset: { p } })); }
  getBoundingClientRect() { return {}; }
  cloneNode() { return new Piece(this.tag); }
  closest() { return this.parentElement; }
}
for (const name of ['setAttribute', 'getAttribute', 'removeAttribute', 'insertBefore', 'insertAdjacentHTML', 'remove', 'focus', 'click', 'contains', 'matches', 'toggleAttribute', 'scrollTo', 'setSelectionRange']) Piece.prototype[name] = () => {};
class Watch { observe() {} }

// The address changes without leaving the page, as it does in a browser.
const moveTo = (state, title, address) => { location.href = new URL(address ?? '', location).href; };

// What a page asks for comes from its files, and what it says to the server goes to `server`, if there is one.
export async function openPage(script, address = '', server = () => { throw new TypeError('no server'); }) {
  const pieces = new Map();
  const $ = (id) => pieces.get(id) ?? pieces.set(id, new Piece(id)).get(id);
  const sent = [];
  Object.assign(globalThis, {
    window: globalThis, location: new URL(address, HOME), history: { replaceState: moveTo, pushState: moveTo },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { documentElement: new Piece('html'), scrollingElement: new Piece('html'), getElementById: $, querySelector: $, querySelectorAll: (what) => [$(what)], createElement: (tag) => new Piece(tag), createElementNS: (_, tag) => new Piece(tag), createTreeWalker: () => ({ nextNode() {} }), addEventListener() {} },
    matchMedia: () => ({ matches: true, addEventListener() {} }), // less motion: nobody waits for any
    getComputedStyle: () => ({ getPropertyValue() {} }), NodeFilter: {}, ResizeObserver: Watch, IntersectionObserver: Watch,
    requestAnimationFrame() {}, addEventListener() {}, scrollTo() {}, visualViewport: { height: 800, scale: 1, addEventListener() {} }, WebSocket: undefined, EventSource: undefined,
    async fetch(url, options = {}) {
      const path = new URL(url, location).href.replace(root.href, '').replace(HOME, '');
      sent.push({ method: options.method ?? 'GET', path, body: options.body });
      return path.startsWith('api/') ? server(path, options) : new Response(readFileSync(new URL(path, root)));
    },
  });
  await import(new URL(script, root));

  const all = (piece) => [piece, ...piece.children.filter((one) => one instanceof Piece).flatMap(all)];
  // The first button that says one of these words, if there is any.
  function press(...words) {
    const node = [...pieces.values()].flatMap(all).find(({ heard, textContent }) => heard.click && words.includes(textContent));
    node?.heard.click({ target: node });
    return node;
  }
  return { $, press, sent };
}
