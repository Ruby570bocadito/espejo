// node read.mjs "a rule" ["another" ...]   or a file of rules with --file
import { readFileSync } from 'node:fs';
import { createEye } from '../public/engine/eye.js';

const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
const eye = createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const args = process.argv.slice(2);
const texts = args[0] === '--file' ? readFileSync(args[1], 'utf8').split(/\r?\n/).filter(Boolean) : args;
for (const text of texts) {
  const { holes, sound, open } = eye.read(text);
  const marks = [...holes.map((mark) => ({ ...mark, name: `${mark.shape} ${Math.round(mark.score * 100)}` })), ...sound.map((mark) => ({ ...mark, name: 'ok' })), ...(open ? [{ ...open, name: 'open' }] : [])].sort((a, b) => b.from - a.from);
  console.log(marks.reduce((out, { from, to, name }) => `${out.slice(0, from)}{${name}: ${out.slice(from, to)}}${out.slice(to)}`, text));
}
