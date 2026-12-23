// The words of a Word document, taken out here, so that nobody has to copy them by hand or
// send the file anywhere. A .docx is a zip, and what people read is in word/document.xml.

const MOST = 12_000_000; // letters, once it is open: a small zip can hold a very large text
const NO = 'This is not a Word document that can be read.';

export const isWord = (name) => /\.(?:docx|docm|dotx)$/i.test(name);

// One file out of a zip. Every place is checked by DataView, which throws past the end.
async function unzip(bytes, name) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 65_600 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const [long, extra, note] = [28, 30, 32].map((place) => view.getUint16(at + place, true));
    if (new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + long)) !== name) { at += 46 + long + extra + note; continue; }
    const [how, packed, place] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint32(at + 42, true)];
    const start = place + 30 + view.getUint16(place + 26, true) + view.getUint16(place + 28, true);
    const body = bytes.subarray(start, start + packed);
    return how === 0 ? body : how === 8 ? inflate(body) : null;
  }
  return null;
}

async function inflate(body) {
  const parts = [];
  let size = 0;
  for await (const part of new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'))) {
    size += part.length;
    if (size > MOST) throw new Error('too large');
    parts.push(part);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
const letters = (words) => words.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,4}));/gi, (all, ten, sixteen, name) => {
  if (name) return NAMED[name] ?? all;
  const code = ten ? Number(ten) : parseInt(sixteen, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
});

// One paragraph, one line. What was deleted with "track changes" on is not in <w:t>, so it
// is left out, and what was added is in. A fallback repeats a box that was already read.
export function linesOf(xml) {
  const lines = [];
  let [line, mark, words, again] = ['', '', false, 0];
  for (const piece of xml.split('<')) {
    const close = piece.indexOf('>');
    if (close < 0) continue;
    const tag = /^\/?[\w:]+/.exec(piece)?.[0];
    const alone = piece[close - 1] === '/';
    if (tag === 'mc:Fallback' && !alone) again += 1;
    else if (tag === '/mc:Fallback') again -= 1;
    if (again > 0) continue;
    if (tag === 'w:t') words = !alone;
    else if (tag === '/w:t') words = false;
    else if (tag === 'w:tab') line += ' ';
    else if (tag === 'w:br' || tag === 'w:cr') line += '\n';
    else if (tag === 'w:numPr') mark ||= '- ';
    else if (tag === 'w:pStyle') { const level = /w:val="(?:heading|t[ií]?tu?lo?)\s?(\d?)"/i.exec(piece.slice(0, close)); if (level) mark = `${'#'.repeat(Number(level[1]) || 1)} `; }
    else if (tag === '/w:p') { if (line.trim()) lines.push(mark + letters(line).trim()); line = ''; mark = ''; }
    if (words) line += piece.slice(close + 1);
  }
  if (line.trim()) lines.push(mark + letters(line).trim());
  return lines;
}

export async function wordText(bytes) {
  let xml;
  try { xml = await unzip(bytes, 'word/document.xml'); } catch (error) { throw new Error(error.message === 'too large' ? 'This document is too large.' : NO); }
  if (!xml || xml.length > MOST) throw new Error(NO);
  let text = '';
  let before = '';
  for (const line of linesOf(new TextDecoder().decode(xml))) {
    const kind = line.startsWith('- ') ? 'item' : line.startsWith('#') ? 'title' : 'words';
    text += text === '' ? '' : kind === 'item' && before === 'item' ? '\n' : kind === 'item' && text.endsWith(':') ? '\n' : '\n\n';
    text += line;
    before = kind;
  }
  return `${text}\n`;
}
