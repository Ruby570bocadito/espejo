// The eye that reads a rule while it is being written and marks the words that would
// let a stranger in. A small neural network of our own, trained from nothing in model/:
// letters in, one label per word out. It runs wherever JavaScript runs, on its own, in a
// few milliseconds, and the text never leaves the machine.

export const SHAPES = ['excuse', 'sayso', 'known', 'theirs', 'feel', 'late', 'noanswer', 'behalf'];
// A piece of code in the middle of a sentence arrives as a run of this letter, one for each it
// had, and is read as "it": what it says does not matter, and every place stays where it was.
export const HIDDEN = '\uA66E';
export const TOKEN = /[A-Za-zÀ-ɏ]+(?:['’][A-Za-zÀ-ɏ]+)*|[0-9]+|\uA66E+|[^\sA-Za-zÀ-ɏ0-9]/g;
const OK = 9;
const OPEN = 10;
const LONG = 70; // words in one reading; a longer paragraph is read in pieces
// One rule gets the benefit of the doubt: when nothing in it wins as a way round, three words
// together with half of what wins are enough. A page has as many chances to be wrong as it has sentences, so the
// longer it is, the surer a mark has to be; what is left out is told apart. All of it was
// chosen on rules and pages that are in no exam.
const LEAN = 0.5;
export const DOUBT = 0.5;
export const SURE = 0.85;
// In one rule, from here up it is nearly always right. Under it, it can be wrong about as often as
// not, and it says so: half a smile, and a question for whoever knows the place.
export const WIDE = 0.95;
const [SHORT, FULL] = [100, 2000]; // words
export const isPage = (text) => text.length > 300 || text.split('\n', 40).filter((line) => line.trim()).length > 2;
export function least(text) {
  if (!isPage(text)) return 0;
  const words = (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;
  return DOUBT + (SURE - DOUBT) * Math.min(1, Math.max(0, Math.log(words / SHORT) / Math.log(FULL / SHORT)));
}
// How open a text is, to tell whether a repair helps. Closing one way round may let a fainter
// one be seen, and that is still better than before.
export const openness = (holes) => holes.reduce((sum, { score }) => sum + score, 0);
export const HELPS = 0.25;

const bytes = new TextEncoder();
export function hash(text) {
  let h = 0x811c9dc5;
  for (const byte of bytes.encode(text)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  return h;
}

// The word itself and its pieces of three to five letters, so that a word nobody
// taught it, or one with a typing mistake, still looks like something.
function pieces(token, buckets) {
  const word = token.toLowerCase().replaceAll('’', "'").replace(/[0-9]/g, '0').slice(0, 24);
  const framed = `<${word}>`;
  const found = [hash(`=${word}`) % buckets];
  for (const n of [3, 4, 5]) for (let at = 0; n < framed.length && at + n <= framed.length; at += 1) found.push(hash(framed.slice(at, at + n)) % buckets);
  return found;
}

// What the word means, as numbers: boss, manager and head are one meaning. A word that is
// not in the list is tried again without its ending.
const ENDINGS = ["'s", 's', 'es', 'ed', 'd', 'ing', 'ly', 'er', 'ers'];
function kinds(token, meanings) {
  const word = token.toLowerCase().replaceAll('’', "'");
  if (meanings.has(word)) return meanings.get(word);
  for (const ending of ENDINGS) {
    const stem = word.slice(0, -ending.length);
    if (!word.endsWith(ending) || stem.length <= 2) continue;
    for (const form of [stem, `${stem}e`]) if (meanings.has(form)) return meanings.get(form);
  }
  return [];
}

function look(token) {
  const first = token[0];
  const lower = token.toLowerCase();
  return [first !== first.toLowerCase(), token.length > 1 && token !== lower && token === token.toUpperCase(), /[0-9]/.test(first), !/[\p{L}\p{N}]/u.test(first)].map(Number);
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

// A table of weights times a vector, plus a bias. Two rows go at once, which is a good deal
// faster than one after another, and nearly all the time of a reading goes here.
function times(weights, vector, bias, from, out) {
  const size = vector.length;
  const even = size - (size % 2);
  for (let row = 0; row < out.length; row += 2) {
    let one = row * size;
    let two = one + size;
    let a = 0; let b = 0; let c = 0; let d = 0;
    for (let i = 0; i < even; i += 2, one += 2, two += 2) {
      const x = vector[i];
      const y = vector[i + 1];
      a += weights[one] * x;
      b += weights[one + 1] * y;
      c += weights[two] * x;
      d += weights[two + 1] * y;
    }
    if (even < size) { a += weights[one] * vector[even]; c += weights[two] * vector[even]; }
    out[row] = a + b + bias[from + row];
    out[row + 1] = c + d + bias[from + row + 1];
  }
}

// One direction of one layer of the network (a GRU).
function pass({ input, state, bias, hidden }, rows, backwards, out, offset) {
  let h = new Float32Array(hidden);
  const gates = new Float32Array(3 * hidden);
  const old = new Float32Array(3 * hidden);
  for (let step = 0; step < rows.length; step += 1) {
    const at = backwards ? rows.length - 1 - step : step;
    times(input, rows[at], bias, 0, gates);
    times(state, h, bias, 3 * hidden, old);
    const next = new Float32Array(hidden);
    for (let i = 0; i < hidden; i += 1) {
      const reset = sigmoid(gates[i] + old[i]);
      const keep = sigmoid(gates[hidden + i] + old[hidden + i]);
      next[i] = (1 - keep) * Math.tanh(gates[2 * hidden + i] + reset * old[2 * hidden + i]) + keep * h[i];
    }
    h = next;
    out[at].set(h, offset);
  }
}

// The file: the length of its header, the header (JSON) and the numbers, one byte each.
function unpack(buffer) {
  const length = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  let at = 4 + length;
  const read = ({ count, scale }) => {
    const small = new Int8Array(buffer, at, count);
    at += count;
    return { small, scale };
  };
  // A plain loop: Float32Array.from() does the same, and takes fifteen times longer on a million numbers.
  const wide = (part) => {
    const { small, scale } = read(part);
    const numbers = new Float32Array(small.length);
    for (let i = 0; i < small.length; i += 1) numbers[i] = small[i] * scale;
    return numbers;
  };
  const nets = head.nets.map((net) => {
    const rows = new Map();
    const ids = new Uint8Array(buffer, at, net.rows * 2);
    at += net.rows * 2;
    for (let i = 0; i < net.rows; i += 1) rows.set(ids[2 * i] + 256 * ids[2 * i + 1], i);
    const words = read(net.words);
    const senses = wide(net.kinds);
    const layers = net.layers.map((ways) => ways.map((part) => ({ hidden: net.hidden, input: wide(part.input), state: wide(part.state), bias: wide(part.bias) })));
    return { ...net, rows, words, senses, layers, out: wide(net.out), last: wide(net.last), seen: new Map() };
  });
  const meanings = new Map();
  head.meanings.forEach((words, number) => { for (const word of words.split(' ')) if (word) meanings.set(word, [...(meanings.get(word) ?? []), number]); });
  return { ...head, meanings, nets };
}

// One word as the network sees it: its pieces, its meanings and its shape.
function see(net, { buckets, meanings }, token) {
  if (net.seen.has(token)) return net.seen.get(token);
  const found = pieces(token, buckets);
  const sum = new Float32Array(net.size + net.sense + 4);
  for (const piece of found) {
    const row = net.rows.get(piece);
    if (row === undefined) continue;
    for (let i = 0, w = row * net.size; i < net.size; i += 1, w += 1) sum[i] += net.words.small[w];
  }
  const scale = net.words.scale / Math.sqrt(found.length);
  for (let i = 0; i < net.size; i += 1) sum[i] *= scale;
  for (const kind of kinds(token, meanings)) for (let i = 0; i < net.sense; i += 1) sum[net.size + i] += net.senses[kind * net.sense + i];
  sum.set(look(token), net.size + net.sense);
  if (net.seen.size > 5000) net.seen.clear();
  net.seen.set(token, sum);
  return sum;
}

// With `soon`, a sentence where the first network sees nothing at all is not shown to the
// others: that is most of a long document.
const NOTHING = 0.2;
function guess(model, tokens, soon = false) {
  let total = tokens.map(() => new Float32Array(model.labels));
  for (const [turn, net] of model.nets.entries()) {
    if (soon && turn === 1 && total.every((p) => p[0] * model.nets.length > 1 - NOTHING)) { total = total.map((p) => p.map((value) => value * model.nets.length)); break; }
    let rows = tokens.map((token) => see(net, model, token));
    for (const [forth, back] of net.layers) {
      const out = rows.map(() => new Float32Array(2 * net.hidden));
      pass(forth, rows, false, out, 0);
      pass(back, rows, true, out, net.hidden);
      rows = out;
    }
    rows.forEach((row, at) => {
      const scores = Array.from({ length: model.labels }, (_, label) => { let sum = net.last[label]; for (let i = 0; i < row.length; i += 1) sum += net.out[label * row.length + i] * row[i]; return sum; });
      const top = Math.max(...scores);
      const powers = scores.map((score) => Math.exp(score - top));
      const all = powers.reduce((a, b) => a + b);
      powers.forEach((power, label) => { total[at][label] += power / all / model.nets.length; });
    });
  }
  return total;
}

// Runs of words where one kind of reading wins. Two words of doubt in the middle do not
// break a run.
function runs(tokens, chance, wins, weigh) {
  const found = [];
  tokens.forEach((token, at) => {
    if (!wins(chance[at])) return;
    const last = found.at(-1);
    if (last && at - last.to <= 2 && chance.slice(last.to, at + 1).every((p) => weigh(p) > 0.15)) last.to = at;
    else found.push({ from: at, to: at });
  });
  return found.filter(({ from, to }) => tokens.slice(from, to + 1).some(({ text }) => /[\p{L}\p{N}]/u.test(text[0])))
    .map(({ from, to }) => ({ from, to, score: Math.max(...chance.slice(from, to + 1).map(weigh)) }));
}

// "Unless they are from the council or they seem nice" is two ways round, not one: a run is
// cut at an "or" when each side of it is mostly of another kind.
const named = (chance, from, to) => {
  const votes = SHAPES.map((_, shape) => { let sum = 0; for (let at = from; at <= to; at += 1) sum += chance[at][shape + 1]; return sum / (to - from + 1); });
  const share = Math.max(...votes);
  return { shape: SHAPES[votes.indexOf(share)], share };
};
function parted(tokens, chance, run) {
  for (let at = run.from + 3; at <= run.to - 2; at += 1) {
    if (!/^(?:or|and)$/i.test(tokens[at].text)) continue;
    const [one, other] = [named(chance, run.from, at - 1), named(chance, at, run.to)];
    if (one.shape !== other.shape && one.share > 0.35 && other.share > 0.35) return [{ ...run, to: at - 1, shape: one.shape }, { ...run, from: at, shape: other.shape }];
  }
  return [{ ...run, shape: named(chance, run.from, run.to).shape }];
}

// The network is sure about the middle of a hole and less about its first word. When a mark
// starts one to three words before the "if" or "unless" that opens the condition, in the
// middle of a clause, the condition is what it means: "hand in {late work if they ask}".
const OPENER = /[\s,]*\b(?:unless|except|if|when|whenever|as long as|provided|as soon as)\b/i;
function settle(text, mark) {
  const words = text.slice(mark.from, mark.to);
  const found = OPENER.exec(words);
  if (!found || found.index === 0) return mark;
  const lead = words.slice(0, found.index);
  if (/[.!?;:,]|^\s*(?:and|or|but|only|even|not|with|without|from|to|for|by|their|his|her|a|an|any|anyone|somebody|someone|whoever)\b/i.test(lead) || lead.trim().split(/\s+/).length > 3) return mark;
  if (!/[\p{L}\p{N}’']\s*$/u.test(text.slice(0, mark.from))) return mark;
  return { ...mark, from: mark.from + found.index };
}

// "€10,000" is several words for the model, and a check that starts at its last ones takes all of it.
const wholeNumber = (text, mark) => (/^[.,]?\d/.test(text.slice(mark.from)) ? { ...mark, from: mark.from - (/\p{Sc}?\d[\d.,]*$/u.exec(text.slice(0, mark.from))?.[0].length ?? 0) } : mark);

// "Verify who it is" is a way round when nothing says how. A page often says it right after,
// in the same line or a little further on, so that is looked at before the mark is kept.
const WHO = /\b(?:verif|confirm|authenticat|validat|establish|prov|check|sure|satisf)\w*\b.*\b(?:identit\w*|who|genuine|really|right person)\b/is;
function explained(text, { from, to, shape }, sound) {
  if (shape !== 'feel' || !WHO.test(text.slice(from, to))) return false;
  return sound.some((one) => {
    const between = one.from >= to ? text.slice(to, one.from) : text.slice(one.to, from);
    return one.from >= to ? between.length < 400 && between.split('\n').length <= 4 : !between.includes('\n');
  });
}

// In a browser, the file is next to this one.
export const fetchEye = async () => createEye(await (await fetch(new URL('eye.bin', import.meta.url))).arrayBuffer());

const hole = (p) => { let sum = 0; for (let i = 1; i <= 8; i += 1) sum += p[i]; return sum; };

export function createEye(buffer) {
  const model = unpack(buffer);
  const known = new Map();

  function readPiece(text, page) {
    const tokens = [...text.matchAll(TOKEN)].map((match) => ({ text: match[0][0] === HIDDEN ? 'it' : match[0], from: match.index, to: match.index + match[0].length }));
    if (tokens.length === 0) return { holes: [], sound: [], open: null };
    const chance = guess(model, tokens.map((token) => token.text), page);
    const place = ({ from, to, score }) => ({ from: tokens[from].from, to: tokens[to].to, score });
    const winning = (share) => runs(tokens, chance, (p) => hole(p) > share * Math.max(p[0], p[OK], p[OPEN]), hole);
    const clear = winning(1);
    const several = ({ from, to }) => tokens.slice(from, to + 1).filter(({ text: word }) => /[\p{L}\p{N}]/u.test(word)).length > 2;
    const holes = (clear.length > 0 || page ? clear : winning(LEAN).filter(several)).flatMap((run) => parted(tokens, chance, run)).map((run) => settle(text, { ...place(run), shape: run.shape }));
    // Saying that the honest person gets in is a promise, so one doubtful word is not enough.
    const sound = runs(tokens, chance, (p) => p[OK] > Math.max(p[0], p[OPEN], hole(p)), (p) => p[OK]).filter(({ from, to, score }) => to > from && score >= 0.6).map((run) => wholeNumber(text, place(run)));
    const open = runs(tokens, chance, (p) => p[OPEN] > Math.max(p[0], p[OK], hole(p)), (p) => p[OPEN]).map(place).at(-1) ?? null;
    return { holes, sound, open: open && open.to >= tokens.at(-1).from ? open : null };
  }

  function readOnce(text, page) {
    const key = `${page ? 'page' : 'rule'} ${text}`;
    if (!known.has(key)) {
      if (known.size > 20_000) known.clear();
      known.set(key, readPiece(text, page));
    }
    return known.get(key);
  }

  // Short lines one under another can be a list ("send us: / full name / date of birth") or a
  // rule in each. Only what somebody has to know is ever a list, so when a hole of another
  // kind goes over the end of a line, each line is read on its own.
  function piecesIn(text, page) {
    return piecesOf(text).flatMap((piece) => {
      if (!piece.text.includes('\n') || readOnce(piece.text, page).holes.every(({ from, to, shape }) => shape === 'known' || !piece.text.slice(from, to).trim().includes('\n'))) return [piece];
      return [...piece.text.matchAll(/[^\n]+/g)].filter(([line]) => line.trim() !== '').map((line) => ({ text: line[0], at: piece.at + line.index }));
    });
  }

  // The answer says where each hole is, in characters.
  function read(text) {
    const answer = { holes: [], sound: [], open: null };
    const page = isPage(text);
    for (const piece of piecesIn(text, page)) {
      const { holes, sound, open } = readOnce(piece.text, page);
      const move = (mark) => ({ ...mark, from: mark.from + piece.at, to: mark.to + piece.at });
      answer.holes.push(...holes.map(move));
      answer.sound.push(...sound.map(move));
      if (open) answer.open = move(open);
    }
    answer.holes = answer.holes.filter((mark) => !explained(text, mark, answer.sound));
    return answer;
  }

  // The same reading with a rest every few milliseconds, so that a long text does not freeze
  // the page it is in. What it has read stays known, and read() then answers at once.
  async function ahead(text, rest = () => new Promise((next) => { setTimeout(next); })) {
    const page = isPage(text);
    let since = performance.now();
    for (const piece of piecesOf(text)) {
      readOnce(piece.text, page);
      if (performance.now() - since < 16) continue;
      await rest();
      since = performance.now();
    }
  }

  return { read, ahead, chances: (text) => guess(model, text.match(TOKEN) ?? []), about: { version: model.version, trained: model.trained, learned: model.learned, bytes: buffer.byteLength } };
}

const count = (text) => (text.match(TOKEN) ?? []).length;

// A line that says what to do is a rule, not a thing in a list.
const RULE = /\b(?:is|are|can|may|must|should|will|do|does|never|always|only|not|if|unless|until|whoever|anyone|anybody|nobody|gives?|lets?|asks?|calls?|rings?|keeps?|stays?|go|goes|takes?|leaves?|opens?|closes?|sends?|tells?|checks?|waits?|pays?|refunds?)\b/i;

// Every line is read on its own, except a list, which is read with the line that introduces
// it. "To prove who you are, send us: / full name / date of birth" is a way in, and none of
// its lines says so alone.
export function blocksOf(text) {
  const lines = [...text.matchAll(/[^\n]+/g)].map((line) => ({ from: line.index, to: line.index + line[0].length, words: count(line[0]), stops: /[.!?]["”’)\s]*$/.test(line[0]), opens: /:\s*$/.test(line[0]), rule: RULE.test(line[0]) })).filter(({ words }) => words > 0);
  const blocks = [];
  for (let at = 0; at < lines.length; at += 1) {
    const intro = lines[at];
    let last = at;
    let words = 0;
    while (intro.words >= 3 && last + 1 < lines.length) {
      const next = lines[last + 1];
      const gap = text.slice(lines[last].to, next.from).split('\n').length - 1;
      if (next.words > (intro.opens ? 12 : 6) || ((next.stops || next.rule) && !intro.opens) || gap > (intro.opens && last === at ? 2 : 1) || words + next.words > 45) break;
      words += next.words;
      last += 1;
    }
    const list = last - at >= (intro.opens ? 1 : 2);
    blocks.push(list ? { from: intro.from, to: lines[last].to, items: words } : { from: intro.from, to: intro.to, items: 0 });
    if (list) at = last;
  }
  return blocks;
}

const piecesOf = (text) => blocksOf(text).flatMap(({ from, to, items }) => cutLong(text.slice(from, to), items).map((piece) => ({ ...piece, at: from + piece.at })));

function cutLong(text, items = 0) {
  if (count(text) <= LONG) return [{ at: 0, text }];
  const found = [];
  let start = 0;
  let words = 0;
  const sentences = [...text.matchAll(/[^.!?]+(?:[.!?]+["”')]*\s*|$)/g)];
  // The list stays with the last sentence before it.
  if (items && sentences.length > 1 && count(sentences.at(-1)[0]) <= items) { const tail = sentences.pop(); sentences.at(-1)[0] += tail[0]; }
  for (const sentence of sentences) {
    const more = count(sentence[0]);
    if (words > 0 && words + more > LONG) { found.push({ at: start, text: text.slice(start, sentence.index) }); start = sentence.index; words = 0; }
    words += more;
  }
  found.push({ at: start, text: text.slice(start) });
  return found;
}
