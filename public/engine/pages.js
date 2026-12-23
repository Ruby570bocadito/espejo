// A written document (Markdown or plain text) as the eye wants it: whole sentences, with
// everything that is not prose blanked out. Nothing moves, so a mark found here is at the
// same place in the document.

// The letter that eye.js reads as "it". It is written here too because phones carry this
// file and not the reader; a test checks that both say the same.
const HIDDEN = '\uA66E';

const blank = (words) => words.replace(/[^\n]/g, ' ');

// Commands, paths, addresses and the names of things in code say nothing about who gets in,
// and to a reader of rules they are noise.
const FILE = /\.(?:c|cc|cfg|cjs|conf|cpp|cs|css|csv|env|go|h|html|ini|java|js|json|jsonc|jsx|kt|lock|md|mdc|mdx|mjs|php|proto|py|rb|rs|scss|sh|snap|sql|svg|swift|toml|ts|tsx|txt|vue|xml|yaml|yml)$/i;
const isCode = (word) => /^(?:https?:|www\.|--?[a-z]|[~$@]\w|\.{0,2}\/)|::|\w\(|[={}<>\\]|\w_\w|\w@\w|^[a-z]{2,}[A-Z]/.test(word) || FILE.test(word) || (word.includes('/') && /[._\d*@-]|\/$/.test(word) && !/^\d+\/\d+$/.test(word));
const cover = (words) => HIDDEN.repeat(words.length);
// Word by word, and nothing that long is a word, so that no text can make this slow.
const hideCode = (text) => text.replace(/[^\s“”"‘’,;|]+/g, (chunk) => {
  if (chunk.length > 100) return cover(chunk);
  const start = /^[([{'*]*/.exec(chunk)[0].length;
  const end = Math.max(start, chunk.length - /[)\]}'.:!?*]*$/.exec(chunk.slice(start))[0].length);
  const word = chunk.slice(start, end);
  return isCode(word) ? chunk.slice(0, start) + cover(word) + chunk.slice(end) : chunk;
});

function withoutComments(text) {
  const parts = [];
  let at = 0;
  for (let from = text.indexOf('<!--'); from >= 0; from = text.indexOf('<!--', at)) {
    const to = text.indexOf('-->', from);
    if (to < 0) break;
    parts.push(text.slice(at, from), blank(text.slice(from, to + 3)));
    at = to + 3;
  }
  return parts.join('') + text.slice(at);
}

export function proseOf(source, { code = true } = {}) {
  let text = source;
  const hide = (pattern) => { text = text.replace(pattern, blank); };
  hide(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/); // front matter
  hide(/^([ \t]*)(```|~~~)[\s\S]*?^[ \t]*\2[^\n]*$/gm); // code blocks
  text = withoutComments(text);
  hide(/^(?: {4}|\t)(?![-*+]|\d+[.)])[^\n]*$/gm); // indented code
  text = text.replace(/^[ \t:|-]+$/gm, (line) => (line.includes('---') ? blank(line) : line)); // rules and the line under a table's head
  hide(/^[ \t]*(?:#{1,6}[ \t]|>+[ \t]?|[-*+•][ \t]+(?:\[[ xX]\][ \t])?|\d+[.)][ \t]+)/gm); // what starts a line
  hide(/<\/?[a-z][^<>\n]*>/gi);
  text = text.replace(/!?\[([^\]\n]{0,400})\](\([^)\n]{0,2000}\)|\[[^\]\n]{0,400}\])/g, (all, words, target) => ` ${words}${blank(` ${target}`)}`.slice(0, all.length).padEnd(all.length));
  text = text.replace(/`[^`\n]*`/g, (words) => ` ${code || /^`[A-Za-z]+`$/.test(words) ? words.slice(1, -1) : cover(words.slice(1, -1))} `);
  text = text.replace(/(\*\*|__|~~)(?=\S)([^\n]*?\S)\1/g, (_, mark, words) => `  ${words}  `).replace(/(^|\s)([*_])(?=\S)([^\n*_]*?\S)\2(?=[\s.,;:!?)]|$)/gm, '$1 $3 ');
  if (!code) text = hideCode(text);
  return joined(text.replace(/\|/g, '\n'), source);
}

// Lines that were only cut to fit the page are put back together. A paragraph in which every
// line starts with a capital letter and none is left hanging was not cut: somebody wrote one
// rule on each line, with no full stop and no dash. Two lines can be that by chance, so they
// also have to be short, and to end where a sentence can ("let them in", but not "the desk in").
const CUT = /(?:[-,;]|\b(?:an?|the|and|or|but|if|when|unless|their|your|our))$/i;
const HANGS = /\b(?:to|of|by|for|from|with|(?<!\b(?:them|him|her|it|you|us|me|people|any(?:one|body)|some(?:one|body)|every(?:one|body)|signs?|signed|logs?|logged|comes?|go(?:es)?|gets?|walks?) )(?:in|on)|at|as|that|than|is|are|be|not|who)$/i;
const CAPITAL = /^[ \t]*[*_“"(]*\p{Lu}/u;
const oneOnEach = (lines) => lines.every((line, at) => CAPITAL.test(line) && (at === lines.length - 1 || !CUT.test(line.trim())))
  && (lines.length > 2 || (lines[0].trimEnd().length < 60 && !HANGS.test(lines[0].trim())));
function joined(text, source) {
  const starts = /^[ \t]*(?:#{1,6}[ \t]|>|[-*+•][ \t]|\d+[.)][ \t]|\||```|~~~|<|$)/;
  const lines = source.split('\n');
  const goesOn = (line) => line + 1 < lines.length && lines[line].trim() !== '' && !/^#{1,6}[ \t]/.test(lines[line].trim()) && !/[|:]$/.test(lines[line].trim()) && !starts.test(lines[line + 1]);
  let at = 0;
  let out = text;
  let last = -1; // where this paragraph ends
  let apart = false;
  for (let line = 0; line < lines.length - 1; line += 1) {
    if (line > last) {
      last = line;
      while (goesOn(last)) last += 1;
      apart = oneOnEach(lines.slice(line, last + 1));
    }
    at += lines[line].length;
    if (goesOn(line) && !apart) out = `${out.slice(0, at)} ${out.slice(at + 1)}`;
    at += 1;
  }
  return out.replaceAll('\r', ' ');
}

// Where a place in the text is, as people say it: line and column, both from one.
export function placeIn(source, index) {
  const before = source.slice(0, index);
  const line = before.split('\n').length;
  return { line, column: index - before.lastIndexOf('\n') };
}

// "espejo: fine" in a comment on the same line, or on the line above, keeps the eye out.
export function isFine(source, index) {
  const lines = source.split('\n');
  const { line } = placeIn(source, index);
  return /espejo:\s*fine/i.test(lines[line - 1] ?? '') || /^\s*(?:<!--|#|\/\/|\[\/\/\]:).*espejo:\s*fine/i.test(lines[line - 2] ?? '');
}

// The eye only learned English. Better to say so than to call a Spanish page safe.
const OURS = new Set('the to of and or for if is are be you your it they them their with by not never unless when who any anyone only at from can must may will have has before after that this we our without until nobody'.split(' '));
const THEIRS = new Set('el la los las un una de del que si para por con sin y o es se al le les des du et ou est pour avec dans ne pas une der die das und oder wenn nicht ist mit den dem ein eine il lo gli di che per non sono os um uma na em ao het een van niet met als voor'.split(' '));
export function isEnglish(text) {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters > 0 && (text.match(/\p{Script=Latin}/gu)?.length ?? 0) / letters < 0.7) return false;
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const count = (set) => words.filter((word) => set.has(word)).length;
  const foreign = count(THEIRS);
  return foreign < 2 || foreign <= count(OURS);
}
