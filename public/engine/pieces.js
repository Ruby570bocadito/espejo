// A rule in pieces that somebody can point at, two to five of them. One piece on its own means
// that there is nothing to point at: ask something else.

// Where a part of a sentence starts. "Even if", "only when" or "or if" are never pulled apart.
const STARTS = /(?<=[.!?]["”’)]?)\s+|(?<=[,;:])\s+|(?<!\b(?:even|not|only|and|or|but))\s+(?=(?:(?:not )?even if|(?:only )?(?:if|when|once|after|before)|unless|except|whenever|until|while|because|or|and|but)\s)/gi;
export const count = (words) => (words.match(/[\p{L}\p{N}’'€$£%-]+/gu) ?? []).length;

// The mark ", unless it is urgent" starts at "unless".
const trimmed = (text, marks) => marks.map(({ from, to }) => ({ from: from + /^[\s,;:.]*/.exec(text.slice(from, to))[0].length, to: from + text.slice(from, to).trimEnd().length }));
const touches = (marks) => (piece) => marks.some(({ from, to }) => from < piece.to && piece.from < to);
// Which pieces have a mark in them, for a rule that was cut before anybody had read it.
export const openIn = (text, pieces, marks) => pieces.map(touches(trimmed(text, marks)));

// A mark of the reader is never cut in two, and nothing in the cuts gives away which piece has it:
// that is "open", for when somebody has answered.
export function piecesOf(text, marks = [], most = 5) {
  const held = trimmed(text, marks);
  const starts = [0, ...[...text.matchAll(STARTS)].map((found) => found.index + found[0].length)];
  const pieces = starts.map((from, at) => ({ from, to: starts[at + 1] ?? text.length }));
  const join = (at) => pieces.splice(at, 2, { from: pieces[at].from, to: pieces[at + 1].to });
  const words = ({ from, to }) => count(text.slice(from, to));
  const open = touches(held);
  for (let at = pieces.length - 2; at >= 0; at -= 1) if (held.some(({ from, to }) => from < pieces[at + 1].from && pieces[at + 1].from < to)) join(at);
  while (pieces.length > 1) {
    // One or two words alone are too little to point at, unless they are half of the rule.
    const small = pieces.length > 2 ? pieces.findIndex((one) => words(one) < 3) : -1;
    if (small < 0 && pieces.length <= most) break;
    // Two neighbours without a mark go first, and then the shortest pair.
    const [pair] = pieces.slice(1).map((one, at) => ({ at, size: words(pieces[at]) + words(one), cost: Number(open(pieces[at])) + Number(open(one)) }))
      .filter(({ at }) => small < 0 || at === small || at + 1 === small).sort((a, b) => a.cost - b.cost || a.size - b.size);
    join(pair.at);
  }
  return pieces.map((piece) => ({ ...piece, open: open(piece) }));
}
