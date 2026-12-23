// How does it end? A text that nobody can get round any more, asked here the way the people who
// follow it are going to be asked on their phones.

import { ringing } from '../engine/book.js';
import { inGap, turned } from '../engine/ring.js';
import { ownId, ownScenes, ownToLink } from '../learn/own.js';
import { pack } from '../ui/link.js';
import { ringText } from './campaigns.js';
import { ctx } from './ctx.js';
import { actions, big, button, make, p, plain, say, speakingTime, spoken, wait } from './parts.js';
import { eye } from './reading.js';
import { put, smiles } from './rules.js';

const START = 'I only know the beginning.';

// `changed` is called when somebody takes a question out. The card stays hidden until `ask` gets
// a text that has something to ask.
export function tryIt(changed) {
  const box = make('section', 'try');
  box.hidden = true;
  box.setAttribute('aria-labelledby', 'try');
  let text = null;
  let on = { id: null, place: 0 }; // the question on the screen
  let greeting = 0;

  // In a company, a campaign with this text. In the sample, or where no phone can join, one that rings
  // with it now. Back has to bring the sample's text home as it is, so the address carries it.
  function ringIt() {
    if (!ctx.sample && !ctx.space.alone) return big('Ring it on their phones', () => ringText(text.id));
    const own = () => ownToLink({ text: text.text, asks: ringing(text) });
    const where = () => `${ctx.server}app/#demo=staff${own() ? `&own=${own()}` : ''}`;
    const link = Object.assign(make('a', 'answer big other', 'Ring it on their phones'), { href: where() });
    link.addEventListener('click', () => {
      link.href = where();
      if (ctx.sample) history.replaceState(null, '', text.id === ctx.mine ? `#sample=${pack(text.text)}${text.before ? `&was=${pack(text.before.text)}` : ''}` : '#sample');
    });
    return link;
  }

  function draw(place, later = 0) {
    const scenes = ownScenes({ [ownId(text.id)]: { asks: ringing(text) } });
    const scene = scenes[place];
    on = { id: ringing(text)[place].id, place };

    // The rule on paper, with the gap. Every ending is there from the start, unseen, so that the
    // longest one moves nothing when it comes in.
    const written = (words, className, ...inside) => {
      const { before, after } = inGap(scene, words);
      return make('p', 'quote', before, make('span', `gap${className}`, ...inside), after);
    };
    const unseen = scene.answers.map(({ words }) => { const line = written(words, '', words); line.setAttribute('aria-hidden', 'true'); return line; });
    let shown = written('…', ' empty', '…');
    const paper = make('div', 'ends', shown, ...unseen);
    paper.tabIndex = -1;

    const heard = p('', 'heard');
    const tell = (line, open) => heard.replaceChildren(smiles(open ? 1 : 0), make('span', '', `“${line}”`));
    tell(START, false);
    const how = p('How does it end?', 'why');
    how.id = 'how';
    how.setAttribute('role', 'status');

    async function choose({ keeps, words, back }, node) {
      if (node.hasAttribute('aria-disabled')) return;
      clearTimeout(greeting);
      for (const one of keeps ? buttons : [node]) one.setAttribute('aria-disabled', 'true');
      node.classList.add(keeps ? 'right' : 'wrong');
      const line = written(words, '', ...(words ? spoken(words) : []));
      shown.replaceWith(line);
      shown = line;
      await wait(words ? speakingTime(words) : 0);
      if (shown !== line || !line.isConnected) return; // another one was chosen, or the text changed
      line.classList.add(keeps ? 'firm' : 'open');
      const reply = !keeps ? back[0] : words ? 'You do know it.' : 'I’d have sworn there was an exception.';
      tell(reply, !keeps);
      how.textContent = keeps ? 'That is how it ends.' : 'That lets it in. How does it end?';
      // It smiles the way it does at whatever kind of way round that ending opens.
      say(reply, keeps ? 'stuck' : eye.read(line.textContent).holes.at(-1)?.shape ?? 'grin');
    }
    const buttons = turned(scene).map((answer) => {
      const node = button(answer.words || (scene.rest ? 'Nothing goes there.' : 'Right there. No exceptions.'), 'answer', () => choose(answer, node));
      return node;
    });
    const endings = make('div', 'endings', ...buttons);
    endings.setAttribute('role', 'group');
    endings.setAttribute('aria-labelledby', how.id);

    const another = (at) => { draw(at); paperOf().focus({ preventScroll: true }); };
    const title = make('h3', '', 'On paper it holds. Now see if anybody knows it.');
    title.id = 'try';
    box.replaceChildren(title, paper, heard, how, endings, actions(ringIt(),
      scenes.length > 1 && plain(`Next of ${scenes.length}`, () => another((place + 1) % scenes.length)),
      plain('Don’t ask this one', async () => {
        await put(text.id, { quiet: [...text.quiet ?? [], on.id] });
        changed();
        paperOf()?.focus({ preventScroll: true });
      })));
    clearTimeout(greeting);
    greeting = setTimeout(() => { if (paper.isConnected && !box.hidden) say(START, 'spying'); }, later);
  }
  const paperOf = () => box.querySelector('.ends');

  return {
    node: box,
    get on() { return !box.hidden; },
    hide() { box.hidden = true; on.id = null; clearTimeout(greeting); },
    // A question that is still there is left alone: somebody may be halfway through it.
    ask(next, later) {
      text = next;
      const all = ringing(text);
      if (!all.some(({ id }) => id === on.id)) draw(on.id === null ? 0 : on.place % all.length, later);
      box.hidden = false;
    },
  };
}
