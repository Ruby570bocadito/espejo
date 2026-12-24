// The few helpers every page uses. Nothing here knows about any page.

export const $ = (id) => document.getElementById(id);
export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const wait = (ms) => new Promise((done) => { setTimeout(done, still.matches ? 0 : ms); });

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const inWords = (number) => WORDS[number] ?? String(number);
export const capital = (text) => text[0].toUpperCase() + text.slice(1);
export const plural = (number) => (number === 1 ? 'way in' : 'ways in');

export function make(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function button(text, className, action) {
  const node = make('button', className, text);
  node.type = 'button';
  // While it is still doing what you asked, a second click asks for nothing.
  let doing = false;
  node.addEventListener('click', (event) => {
    if (doing) return;
    const work = action(event);
    if (typeof work?.finally !== 'function') return;
    doing = true;
    work.finally(() => { doing = false; });
  });
  return node;
}

// Words inside a sentence that can be touched, and still wrap like words.
export function piece(words, action) {
  const node = Object.assign(make('span', 'piece', words), { tabIndex: 0 });
  node.setAttribute('role', 'button');
  node.addEventListener('click', () => action(node));
  node.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    action(node);
  });
  return node;
}

export const link = (href, text, className = '') => Object.assign(make('a', className, text), { href, target: '_blank', rel: 'noreferrer' });

export async function getJson(path, options) {
  const response = await fetch(path, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? 'Something did not load. Try again.');
  return body;
}

// The reflection's words come one by one.
export function spoken(text) {
  return text.split(' ').flatMap((word, index) => {
    const node = make('span', 'word', word);
    node.style.setProperty('--at', `${index * 62}ms`);
    return index ? [' ', node] : [node];
  });
}
export const speakingTime = (text) => text.split(' ').length * 62;

// One door per way in: those left ajar shine through.
export function drawDoors(list, open, all = open) {
  while (list.children.length < all) list.append(make('li'));
  const were = list.querySelectorAll('.ajar').length;
  [...list.children].forEach((door, index) => {
    const order = open > were ? index - were : were - 1 - index;
    door.style.setProperty('--wait', `${Math.max(0, order) * 55}ms`);
    door.classList.toggle('ajar', index < open);
  });
}
