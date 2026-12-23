// The small reflection that sits on the corner of the box you are writing in. It lives in
// a closed shadow root, so the page cannot style it, and it only touches your text when
// you press one of its buttons.

import { createMirror } from '../../public/ui/mirror.js';

const STYLE = `
  :host { all: initial; }
  * { box-sizing: border-box; margin: 0; }
  .it { position: fixed; z-index: 2147483647; top: 0; left: 0; font: 400 15px/1.42 system-ui, -apple-system, "Segoe UI", sans-serif; color: #e9f4ee; }
  .head { display: block; width: 60px; height: 60px; padding: 0; overflow: hidden; border: 0; border-radius: 50%; background: #0c2b26; cursor: pointer; transition: transform 420ms cubic-bezier(0.3, 1.5, 0.45, 1), box-shadow 300ms; }
  .head:focus-visible, button:focus-visible { outline: 3px solid #ff8552; outline-offset: 2px; }
  .smiling .head { transform: scale(1.28); box-shadow: 0 0 0 3px #ff8552; }
  .perking .head { transform: scale(1.1); }
  .face { display: block; width: 92px; margin: -9px 0 0 -18px; transform: scaleX(-1); }
  .face svg { display: block; width: 100%; height: auto; overflow: visible; }
  .window, .desk, .phone, .badge { display: none; }
  .nose, .strap, .band, .boom { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .nose { stroke: #245247; stroke-width: 7; } .strap { stroke: #4f9c89; stroke-width: 8; } .band { stroke: #051614; stroke-width: 14; } .boom { stroke: #051614; stroke-width: 7; }
  .mouth { fill: #051614; stroke: #051614; stroke-width: 6.5; stroke-linejoin: round; }
  .teeth, .white, .glint { fill: #e9f4ee; } .skin { fill: #3a7a6b; } .skin2, .lid { fill: #2e6557; } .hair { fill: #051614; } .shine { fill: #12332d; }
  .cloth { fill: #1f5449; } .cloth2 { fill: #19463d; } .gear { fill: #051614; } .gear2 { fill: #2e6557; } .iris { fill: #ff8552; } .pupil { fill: #051614; }
  .bubble { position: absolute; right: 74px; bottom: 6px; width: max-content; max-width: 270px; padding: 9px 14px; border: 0; border-radius: 3px; background: #0c2b26; color: #e9f4ee; font: 700 17px/1.25 system-ui, -apple-system, "Segoe UI", sans-serif; text-align: left; cursor: pointer; }
  .below .bubble { top: 6px; bottom: auto; }
  .card { position: absolute; right: 0; bottom: 78px; width: 320px; max-width: calc(100vw - 24px); padding: 16px; border-radius: 14px; background: #d9eadf; color: #0c2b26; box-shadow: 0 10px 34px rgb(5 22 20 / 0.32); }
  .below .card { top: 78px; bottom: auto; }
  .card h2 { font: 700 17px/1.25 inherit; font-size: 17px; }
  .card mark { padding: 1px 4px; border-radius: 4px; background: #ff8552; color: inherit; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  .card p { margin-top: 6px; }
  .card .ways { display: grid; gap: 6px; margin-top: 12px; }
  .card button { min-height: 44px; padding: 9px 14px; border: 0; border-radius: 12px; background: #fafdfb; color: inherit; font: 600 15px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; text-align: left; cursor: pointer; }
  .card button.main { background: #0c2b26; color: #fafdfb; }
  .card .quiet { display: flex; justify-content: space-between; margin-top: 4px; }
  .card .quiet button { padding: 6px 0; background: none; font-weight: 400; text-decoration: underline; text-underline-offset: 3px; }
  [hidden] { display: none !important; }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;

const make = (tag, className, ...children) => { const node = document.createElement(tag); if (className) node.className = className; node.append(...children); return node; };
const press = (text, className, action) => { const node = make('button', className, text); node.type = 'button'; node.addEventListener('click', action); return node; };

const isBox = (node) => node instanceof HTMLTextAreaElement || (node instanceof HTMLInputElement && /^(?:text|search|)$/.test(node.type)) || node?.isContentEditable;
const secret = (node) => node.autocomplete === 'one-time-code' || /^(?:cc-|current-password|new-password)/.test(node.autocomplete ?? '');
function boxAt(node) {
  let box = node;
  while (box?.shadowRoot?.activeElement) box = box.shadowRoot.activeElement;
  if (!isBox(box) || secret(box)) return null;
  while (box.isContentEditable && box.parentElement?.isContentEditable) box = box.parentElement;
  return box;
}

// The words in a page's own editor, and where each of them lives.
function wordsOf(box) {
  if ('value' in box) return { text: box.value };
  let text = '';
  const pieces = [];
  const block = (node) => /^(?:block|list-item|flex|grid|table-row)$/.test(getComputedStyle(node).display);
  (function walk(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) { pieces.push({ node: child, at: text.length }); text += child.data; }
      else if (child.nodeName === 'BR') text += '\n';
      else if (child.nodeType === Node.ELEMENT_NODE) { const own = block(child); if (own && text && !text.endsWith('\n')) text += '\n'; walk(child); if (own && !text.endsWith('\n')) text += '\n'; }
    }
  }(box));
  return { text, pieces };
}

function rangeOf(box, { pieces }, from, to) {
  const place = (index) => { const piece = pieces.findLast(({ at }) => at <= index); return [piece.node, Math.min(index - piece.at, piece.node.length)]; };
  const range = document.createRange();
  range.setStart(...place(from));
  range.setEnd(...place(to));
  return range;
}

// Changes the words as if you had typed them, so that the page notices and Ctrl+Z works.
function write(box, words, from, to, by) {
  box.focus();
  if ('value' in box) box.setSelectionRange(from, to);
  else { const picked = getSelection(); picked.removeAllRanges(); picked.addRange(rangeOf(box, words, from, to)); }
  if (!document.execCommand(by ? 'insertText' : 'delete', false, by)) { if ('value' in box) { box.setRangeText(by, from, to, 'end'); box.dispatchEvent(new InputEvent('input', { bubbles: true })); } }
}

function difference(old, next) {
  let head = 0;
  while (head < old.length && head < next.length && old[head] === next[head]) head += 1;
  let tail = 0;
  while (tail < Math.min(old.length, next.length) - head && old.at(-1 - tail) === next.at(-1 - tail)) tail += 1;
  return { from: head, to: old.length - tail, by: next.slice(head, next.length - tail) };
}

export function wake() {
  const host = document.createElement('espejo-reflection');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  root.adoptedStyleSheets = [sheet];
  const face = make('span', 'face');
  const head = press('', 'head', () => (card.hidden ? open() : shut()));
  head.setAttribute('aria-label', 'Espejo');
  head.append(face);
  const bubble = press('', 'bubble', () => (holes.length ? open() : null));
  bubble.hidden = true;
  const card = make('div', 'card');
  card.hidden = true;
  const it = make('div', 'it', bubble, card, head);
  it.hidden = true;
  root.append(it);
  document.documentElement.append(host);
  const mirror = createMirror(null, face, '');

  let box = null;
  let words = { text: '' };
  let holes = [];
  let which = 0;
  let mood = '';
  let asked = 0;
  let timer = 0;
  let quiet = 0;

  function say(line, ms = 0) {
    clearTimeout(quiet);
    bubble.textContent = line;
    bubble.hidden = !line || !card.hidden;
    if (line) mirror.talk(Math.min(1.4, line.length * 0.05));
    if (ms) quiet = setTimeout(() => { bubble.hidden = true; }, ms);
  }

  function feel(next) {
    if (mood === next) return;
    mood = next;
    it.classList.toggle('smiling', next === 'grin');
    it.classList.toggle('perking', next === 'perk');
    mirror.it({ grin: 'grin', perk: 'perk', hurt: 'hurt', calm: 'watching' }[next]);
  }

  function place() {
    if (!box) return;
    const area = box.getBoundingClientRect();
    it.hidden = area.width === 0 || area.bottom < 0 || area.top > innerHeight;
    const x = Math.min(innerWidth, area.right) - 72;
    const y = Math.min(innerHeight, area.bottom) - 72;
    it.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
    it.classList.toggle('below', y < 330);
  }

  function shut() { card.hidden = true; if (holes.length) say(holes[which].says); }

  function open() {
    const hole = holes[which];
    if (!hole) return;
    bubble.hidden = true;
    const ways = hole.ways.map((way, index) => press(way.label, index ? '' : 'main', () => {
      const { from, to, by } = difference(words.text, way.text);
      card.hidden = true;
      write(box, words, from, to, by);
    }));
    const more = make('div', 'quiet', press('Leave it as it is', '', () => { chrome.runtime.sendMessage({ kind: 'fine', words: hole.words }).then(() => { card.hidden = true; read(); }); }));
    if (holes.length > 1) more.append(press(`Next of ${holes.length}`, '', () => { which = (which + 1) % holes.length; open(); }));
    card.replaceChildren(make('h2', '', `“${hole.says}”`), make('p', '', make('mark', '', hole.words)), make('p', '', `${hole.name}. ${hole.why}${ways.length ? '' : ` ${hole.how}`}`), make('div', 'ways', ...ways), more);
    card.hidden = false;
  }

  async function read() {
    if (!box) return;
    words = wordsOf(box);
    asked += 1;
    const mine = asked;
    const answer = await chrome.runtime.sendMessage({ kind: 'read', text: words.text }).catch(() => null);
    if (!answer || mine !== asked) return;
    const had = holes.length;
    holes = answer.holes;
    which = Math.min(which, Math.max(0, holes.length - 1));
    place();
    if (answer.foreign) { card.hidden = true; feel('calm'); say('I only read English.', 2600); }
    else if (holes.length) { feel('grin'); if (card.hidden) say(holes[which].says); else open(); }
    else if (answer.open) { card.hidden = true; feel('perk'); say(answer.open); }
    else if (had) { card.hidden = true; feel('hurt'); say('I liked that part.', 1800); }
    else { feel('calm'); if (!quiet) say(''); }
  }

  const soon = () => { clearTimeout(timer); timer = setTimeout(read, 90); };
  function attend(next) {
    if (!next || next === box) return;
    box = next;
    holes = [];
    which = 0;
    card.hidden = true;
    say('');
    place();
    read();
  }

  document.addEventListener('focusin', (event) => { if (event.target !== host) attend(boxAt(event.target)); }, true);
  document.addEventListener('input', (event) => { const now = boxAt(event.target); if (now && now !== box) attend(now); if (box) soon(); }, true);
  addEventListener('scroll', place, { capture: true, passive: true });
  addEventListener('resize', place);
  new ResizeObserver(place).observe(document.documentElement);

  const first = boxAt(document.activeElement) ?? [...document.querySelectorAll('textarea, [contenteditable=""], [contenteditable="true"]')].map(boxAt).find((one) => one && one.getClientRects().length);
  if (first) attend(first);
  return { read, stop() { host.remove(); box = null; } };
}

// Pressing the button again sends it away.
if (globalThis.espejoHere) { globalThis.espejoHere.stop(); globalThis.espejoHere = null; } else globalThis.espejoHere = wake();
