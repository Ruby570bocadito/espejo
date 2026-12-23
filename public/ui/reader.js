// The first pass over a page, by the AI that some browsers carry inside. The page never
// leaves the computer, and what comes out is a proposal: the code decides what is clear
// enough to believe, and a person answers the rest.

import { emptyReading } from '../engine/page.js';
import { ASK_FACT, ASK_PAGE, ASK_SENTENCE, FACTS, mentions } from '../engine/questions.js';

const LANGUAGES = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
const SYSTEM = 'You read a company’s written instructions for its help desk. You answer only from what is written, never from what would be sensible. You answer with one option.';
const LIMIT = 10_000; // one answer takes about a third of a second; this is for when it hangs
const TRIES = 4;
const LETTERS = ['A', 'B', 'C'];
// The same three answers in three orders, so that a taste for the first one shows.
const ORDERS = [['holds', 'breaks', 'other'], ['other', 'holds', 'breaks'], ['breaks', 'other', 'holds']];

// 'yes', 'later' (it would have to be downloaded first) or 'no'.
export async function ready() {
  try {
    const state = await globalThis.LanguageModel?.availability(LANGUAGES);
    return { available: 'yes', downloadable: 'later', downloading: 'later' }[state] ?? 'no';
  } catch {
    return 'no';
  }
}

// Several gigabytes, so only when somebody asks for it.
export async function fetchIt(step) {
  const session = await LanguageModel.create({ ...LANGUAGES, monitor: (load) => load.addEventListener('downloadprogress', ({ loaded }) => step(loaded)) });
  session.destroy();
}

const wait = (ms) => new Promise((go) => { setTimeout(go, ms); });

// One conversation that has read something. Every question starts from there again, so
// no answer is influenced by the one before.
function listener(start, signal) {
  let session = null;
  const drop = () => { session?.destroy(); session = null; };
  const ask = async (text, options) => {
    for (let tries = 1; ; tries += 1) {
      signal?.throwIfAborted();
      let timer;
      let copy;
      const stop = new AbortController();
      try {
        session ??= await LanguageModel.create({ ...LANGUAGES, initialPrompts: start });
        copy = await session.clone();
        const late = new Promise((_, no) => { timer = setTimeout(() => { stop.abort(); no(new Error('slow')); }, LIMIT); });
        const answer = JSON.parse(await Promise.race([late, copy.prompt(text, { signal: stop.signal, responseConstraint: { type: 'string', enum: options } })]));
        if (options.includes(answer)) return answer;
        throw new Error('something else');
      } catch (error) {
        // The first words of a session fail now and then. A new one does not.
        drop();
        if (tries === TRIES) throw error;
        await wait(700);
      } finally {
        clearTimeout(timer);
        copy?.destroy();
      }
    }
  };
  return { ask, drop };
}

const choices = (words, order) => order.map((label, index) => `${LETTERS[index]}. ${words[label]}`).join('\n');

// What the page as a whole says about a rule, asked three times.
async function askPage({ ask }, id) {
  const votes = { holds: 0, breaks: 0, other: 0 };
  for (const [index, order] of ORDERS.entries()) {
    votes[order[LETTERS.indexOf(await ask(`${ASK_PAGE[id].ask}\n${choices(ASK_PAGE[id], order)}\n\nAnswer with the letter.`, LETTERS))]] += 1;
    if (index === 1 && votes.other === 2) break;
  }
  return votes;
}

// What one sentence says about it, next to the one before.
async function askSentence({ ask }, id, cut, n) {
  const words = ASK_SENTENCE[id];
  const order = ORDERS[(n - 1) % 3];
  const examples = words.ex.map(([sentence, label]) => `Sentence: ${sentence}\nAnswer: ${LETTERS[order.indexOf(label)]}`).join('\n');
  const answer = await ask(`Question: according to the sentence, ${words.ask}\n${choices(words, order)}\n\nExamples:\n${examples}\n\n${before(cut, n)}Sentence: ${cut[n - 1].text}\nAnswer:`, LETTERS);
  return order[LETTERS.indexOf(answer)];
}
const before = (cut, n) => (n > 1 ? `Sentence before: ${cut[n - 2].text}\n` : '');

// Believed without asking anybody: most of the votes, a sentence that says it, and none
// that takes it back. Anything less is a question for a person, or nothing at all.
export function weigh(votes, said) {
  const list = Object.values(said);
  if (votes.holds >= 2 && list.includes('holds') && !list.includes('breaks')) return 'holds';
  return votes.holds >= 1 || list.includes('holds') ? 'ask' : 'no';
}

const where = (said, label) => Object.keys(said).filter((n) => said[n] === label).map(Number);

export async function read(map, cut, { signal, step = () => {} } = {}) {
  const about = mentions(cut);
  const facts = mentions(cut, FACTS);
  const reading = emptyReading(map);
  const asks = {};
  const seen = {};
  const system = { role: 'system', content: SYSTEM };
  const onPage = listener([system, { role: 'user', content: `This is the page:\n${cut.map(({ text }, index) => `${index + 1}. ${text}`).join('\n')}` }], signal);
  const alone = listener([system], signal);
  const todo = Object.keys(about).length + Object.keys(facts).length;
  let done = 0;
  try {
    for (const [id, sentences] of Object.entries(about)) {
      const votes = await askPage(onPage, id);
      const said = {};
      if (votes.other < 2) for (const n of sentences.slice(0, 5)) said[n] = await askSentence(alone, id, cut, n);
      const verdict = weigh(votes, said);
      const [rule, hole] = [where(said, 'holds'), where(said, 'breaks')];
      seen[id] = { votes, said };
      if (verdict === 'holds') reading.rules[id] = { state: 'holds', rule, hole: [], sure: true };
      else if (verdict === 'ask') asks[id] = rule.length > 0 ? rule : sentences;
      else if (hole.length > 0) reading.rules[id] = { state: 'hole', rule: [], hole, sure: true };
      done += 1;
      step(done, todo);
    }
    for (const [id, sentences] of Object.entries(facts)) {
      for (const n of sentences) if (await alone.ask(`${before(cut, n)}Sentence: ${cut[n - 1].text}\n\n${ASK_FACT[id].ask}`, ['yes', 'no']) === 'yes') reading.doors[id].push(n);
      done += 1;
      step(done, todo);
    }
    return { reading, asks, seen };
  } finally {
    onPage.drop();
    alone.drop();
  }
}
