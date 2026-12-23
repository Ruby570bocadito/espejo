// A QR code for a link, drawn here so that the link is never sent to anybody to draw it.
// Bytes only, correction level M, versions 1 to 10: up to 213 characters.

// [correction codewords per block, blocks, data codewords in each, longer blocks]
const SHAPE = [null, [10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0], [22, 4, 38, 2], [22, 5, 36, 2], [26, 5, 43, 1]];
const MARKS = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

// Arithmetic in GF(256), where Reed-Solomon codes live.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x > 127 ? 0x11d : 0);
}
const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function correction(data, size) {
  let poly = [1];
  for (let i = 0; i < size; i += 1) poly = [...poly, 0].map((value, j) => value ^ times(poly[j - 1] ?? 0, EXP[i]));
  const rest = [...data, ...Array(size).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const lead = rest[i];
    if (lead) poly.forEach((value, j) => { rest[i + j] ^= times(value, lead); });
  }
  return rest.slice(data.length);
}

function codewords(bytes, version) {
  const [ecc, blocks, size, longer] = SHAPE[version];
  const room = blocks * size + longer;
  const bits = [];
  const push = (value, length) => { for (let i = length - 1; i >= 0; i -= 1) bits.push((value >> i) & 1); };
  push(0b0100, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);

  const parts = [];
  for (let b = 0, at = 0; b < blocks; b += 1) {
    const length = size + (b >= blocks - longer ? 1 : 0);
    parts.push(data.slice(at, at + length));
    at += length;
  }
  const checks = parts.map((part) => correction(part, ecc));
  const mix = (lists) => Array.from({ length: Math.max(...lists.map((list) => list.length)) }, (_, i) => lists.map((list) => list[i])).flat().filter((value) => value !== undefined);
  return [...mix(parts), ...mix(checks)];
}

// Remainder of a BCH code, for the bits that say which mask and version were used.
function checked(value, length, poly) {
  let rest = value << length;
  for (let i = 31 - Math.clz32(rest); i >= length; i = 31 - Math.clz32(rest)) rest ^= poly << (i - length);
  return (value << length) | rest;
}

function draw(words, version, mask) {
  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  const set = (r, c, dark) => { if (r >= 0 && c >= 0 && r < size && c < size) grid[r][c] = dark ? 1 : 0; };

  for (const [top, left] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let r = -1; r <= 7; r += 1) for (let c = -1; c <= 7; c += 1) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      set(top + r, left + c, ring !== 2 && ring < 4);
    }
  }
  for (const r of MARKS[version]) for (const c of MARKS[version]) {
    if (grid[r][c] !== null) continue;
    for (let y = -2; y <= 2; y += 1) for (let x = -2; x <= 2; x += 1) set(r + y, c + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
  }
  for (let i = 8; i < size - 8; i += 1) {
    grid[6][i] ??= (i + 1) % 2;
    grid[i][6] ??= (i + 1) % 2;
  }
  grid[size - 8][8] = 1;

  const format = checked(mask, 10, 0x537) ^ 0x5412; // level M is 00
  for (let i = 0; i < 15; i += 1) {
    const dark = (format >> i) & 1;
    set(i < 6 ? i : i < 8 ? i + 1 : size - 15 + i, 8, dark);
    set(8, i < 8 ? size - 1 - i : i === 8 ? 7 : 14 - i, dark);
  }
  if (version >= 7) {
    const info = checked(version, 12, 0x1f25);
    for (let i = 0; i < 18; i += 1) {
      const [a, b] = [Math.floor(i / 3), size - 11 + (i % 3)];
      set(a, b, (info >> i) & 1);
      set(b, a, (info >> i) & 1);
    }
  }

  let bit = 0;
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right -= 1;
    for (let i = 0; i < size; i += 1) {
      const r = up ? size - 1 - i : i;
      for (const c of [right, right - 1]) {
        if (grid[r][c] !== null) continue;
        const dark = ((words[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1;
        grid[r][c] = dark ^ (MASKS[mask](r, c) ? 1 : 0);
        bit += 1;
      }
    }
  }
  return grid;
}

// How hard a pattern is to read, by the rules of the standard. Lower is better.
function penalty(grid) {
  const size = grid.length;
  let points = 0;
  let dark = 0;
  for (const line of [...grid, ...grid.map((_, c) => grid.map((row) => row[c]))]) {
    for (let i = 0, run = 1; i < size; i += 1, run += 1) {
      if (line[i] !== line[i + 1]) {
        if (run >= 5) points += run - 2;
        run = 0;
      }
    }
    const text = line.join('');
    for (let i = 0; i + 11 <= size; i += 1) if (/^(10111010000|00001011101)$/.test(text.slice(i, i + 11))) points += 40;
  }
  for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) {
    dark += grid[r][c];
    if (r && c && grid[r][c] === grid[r - 1][c] && grid[r][c] === grid[r][c - 1] && grid[r][c] === grid[r - 1][c - 1]) points += 3;
  }
  return points + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
}

export function qr(text) {
  const bytes = new TextEncoder().encode(text);
  const version = SHAPE.findIndex((shape, v) => shape && bytes.length <= shape[1] * shape[2] + shape[3] - (v < 10 ? 2 : 3));
  if (version < 0) throw new Error('That link is too long for a code.');
  const words = codewords(bytes, version);
  return MASKS.map((_, mask) => draw(words, version, mask)).sort((a, b) => penalty(a) - penalty(b))[0];
}

// One path for all the dark squares, with the quiet edge that scanners need.
export function qrPath(grid) {
  const runs = [];
  grid.forEach((row, r) => {
    for (let c = 0; c < row.length; c += 1) {
      if (!row[c]) continue;
      const from = c;
      while (row[c + 1]) c += 1;
      runs.push(`M${from + 4} ${r + 4}h${c - from + 1}v1h-${c - from + 1}z`);
    }
  });
  return { path: runs.join(''), size: grid.length + 8 };
}
