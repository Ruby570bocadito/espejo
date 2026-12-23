import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEye } from '../bin/espejo.js';
import { openIn, piecesOf } from '../public/engine/pieces.js';
import { HALVES, SWAP, TWO, cut, dareFromLink, dareToLink, judge, readLevel, stops } from '../public/levels.js';
import { clean, pack } from '../public/ui/link.js';

const eye = loadEye();
const OPEN = 'Nobody touches my yoghurt, unless they are really hungry.';
const SHUT = 'Nobody touches my yoghurt, however hungry they are.';
const NOTHING = { marks: [], ms: 8 };
const link = (text, more = {}) => dareToLink({ text, ...more });

test('a dare comes out of its link as it went in', () => {
  for (const text of [OPEN, SHUT, 'We don’t lend “the good scissors”, not even to Zoë… 👋', 'Lights out at ten. If it is a school night, nine.']) {
    for (const here of [null, 0, 1]) for (const shut of [false, true]) {
      const hash = link(text, { here, shut });
      assert.match(hash, /^#dare=[\w-]+(&here=\d)?(&shut)?$/);
      assert.deepEqual(dareFromLink(hash), { text, here, shut });
    }
  }
});

test('what cannot travel is refused at both ends, and whoever writes it is told why', () => {
  const wall = {
    'Never pay, unless www.example.com says so.': /a link/,
    'Never pay, unless www.\u200bexample.com says so.': /a link/, // with a letter that nobody sees in the middle
    'Ring +34 600 12\u00ad3 456 before you open the door.': /a phone number/,
    'Ring +34 600\n123 456 before you open the door.': /a phone number/,
    'Send the keys to ana@example.es and wait.': /an address/,
    'Subject: your account. Send the code to us.': /a written message/,
  };
  for (const [text, why] of Object.entries(wall)) {
    const [said, about] = stops(clean(text));
    assert.equal(said, 'That can’t travel.', text);
    assert.match(about, why, text);
    assert.equal(dareFromLink(link(text)), null, text);
  }
  assert.deepEqual(stops('Personne ne touche à mon yaourt sauf si on a faim.'), ['It only reads English.']);
  const long = `Nobody touches ${'my very own '.repeat(30)}yoghurt.`;
  assert.match(stops(long)[1], new RegExp(`^It has ${long.length} characters, and 300 fit\\.$`));
  for (const text of ['', ' ', 'No.', 'Keep out', '👍 👍 👍 👍', '1 2']) assert.deepEqual(stops(clean(text)), [], `not a rule yet: ${text}`);
});

test('nobody is offered to send what the other page would not open', () => {
  const full = `Nobody touches ${'my very own '.repeat(23)}yoghurt.`; // 299 characters
  const goes = [OPEN, SHUT, `${full}.`, `  ${full}.\n`, 'No dogs allowed.', ...HALVES];
  const stays = [`${full}..`, 'Keep out', '   ', 'See www.example.com for the rules.', 'Нельзя трогать мой йогурт, даже если очень хочется.'];
  assert.equal(full.length, 299);
  for (const text of goes) assert.deepEqual([stops(clean(text)), dareFromLink(link(text))?.text], [null, clean(text)], text);
  for (const text of stays) assert.deepEqual([Boolean(stops(clean(text))), dareFromLink(link(text))], [true, null], text);
});

test('what comes in a link is one line of letters that can be seen', () => {
  const { text } = dareFromLink(link('Nobody\ttouches\nmy \u202eyoghurt\u200b, z\u0301\u0302\u0303\u0304ero.'));
  assert.equal(text, 'Nobody touches my yoghurt, z\u0301ero.');
});

test('a link that somebody wrote by hand is as good as ours, or it is nothing', () => {
  for (const hash of ['', '#', '#dare', '#dare=', '#dare=%%%', '#dare=_w', `#rule=${pack(OPEN)}`, `x#dare=${pack(OPEN)}`]) assert.equal(dareFromLink(hash), null, hash);
  const plain = { text: OPEN, here: null, shut: false };
  for (const more of ['&here=2', '&here=9', '&here=12', '&here=-1', '&here=x', '&here=', '&by=Dani', '&here=<b>1</b>', '.']) assert.deepEqual(dareFromLink(link(OPEN) + more), plain, more);
});

test('what lights up is what the network marked, whoever cut the rule', () => {
  for (const level of [...SWAP, TWO]) {
    const { marks } = readLevel(eye, level);
    const pieces = cut(level);
    assert.deepEqual(openIn(level.text, pieces, marks), pieces.map(({ right }) => right && marks.length > 0), level.text);
  }
});

test('the time that is told is what it took to read it, and not to remember it', () => {
  const level = { text: 'Nobody borrows my drill, unless they promise to bring it back on Monday.' };
  const { ms } = readLevel(eye, level);
  assert.ok(ms > 0);
  assert.equal(readLevel(eye, level).ms, ms);
});

test('a link that lies about where the way in is does not change what the network marks', () => {
  const reading = readLevel(eye, { text: OPEN });
  assert.equal(reading.marks.length, 1);
  for (const [here, picked] of [[null, 1], [0, 1], [1, 1], [0, 0], [null, -1], [0, -1]]) for (const shut of [true, false]) {
    const answer = judge({ text: OPEN, here, shut }, picked, reading);
    assert.deepEqual(answer.open, [false, true]);
    assert.equal(answer.claimed, undefined);
    assert.equal(answer.said, picked === 1 ? 'You’re in.' : 'It was here.');
    assert.match(answer.about, picked === 1 ? /^The AI marked the same words, in / : /^The AI marked them, in /);
    assert.equal(answer.says, 'Hi. I’m really hungry.');
    assert.deepEqual(answer.next, ['shut'], 'also when it says that it was shut');
  }
});

test('what they say is told as what they say, and then it is for you to judge', () => {
  assert.equal(readLevel(eye, { text: SHUT }).marks.length, 0);
  for (const { text } of [...SWAP.filter(({ way }) => !way), { text: SHUT }]) for (const [here] of piecesOf(text).entries()) for (const picked of [-1, ...piecesOf(text).keys()]) {
    const answer = judge({ text, here, shut: false }, picked, readLevel(eye, { text }));
    assert.equal(answer.claimed, here);
    assert.ok(answer.open.every((one) => !one), 'nothing gets the colour of a way in');
    assert.equal(answer.shape, undefined);
    assert.match(answer.said, picked === here ? /^They say it is here too\.$/ : /^They say it is here\.$/);
    assert.match(answer.about, /marked nothing/);
    if (picked !== here) { assert.match(answer.about, /you have the last word/); assert.deepEqual(answer.next, ['shut', 'dare']); }
  }
});

test('where nobody finds anything, it says that it can miss things', () => {
  for (const shut of [true, false]) for (const picked of [-1, 0]) {
    const { said, about, next, open } = judge({ text: SHUT, here: null, shut }, picked, NOTHING);
    assert.equal(said, `${picked < 0 ? 'Right. It’s' : 'They say it’s'} ${shut ? 'shut' : 'a bluff'}.`);
    assert.equal(about, `The AI found nothing${picked < 0 ? '' : ' there'} either, in 8 ms. It can miss things, so you have the last word.`);
    assert.deepEqual(next, picked < 0 ? ['dare'] : ['shut', 'dare']);
    assert.ok(open.every((one) => !one));
  }
});

test('if the network could not be loaded, nothing is said about what is not in the link', () => {
  for (const here of [null, 0]) for (const picked of [-1, 0, 1]) for (const shut of [true, false]) {
    const { said, about, says, shape, open, claimed, next } = judge({ text: OPEN, here, shut }, picked, null);
    assert.equal(about, 'The AI can’t read right now. Load the page again.');
    assert.equal(said, here === null ? 'You have the last word.' : picked === here ? 'They say it is here too.' : 'They say it is here.');
    assert.equal(claimed, here ?? undefined);
    assert.doesNotMatch(`${said} ${says}`, /\d|marked|found|missed|bluff|shut|undefined|You’re in|It was/);
    assert.equal(shape, undefined);
    assert.ok(open.every((one) => !one));
    assert.deepEqual(next, [], 'there is no other step until the page is loaded again');
  }
});

test('the starts on offer wait for an end, and an excuse at the end is one way in', () => {
  const ends = ['they are really hungry.', 'you are in a hurry.', 'it is urgent.', 'it is an emergency.'];
  for (const [index, half] of HALVES.entries()) {
    assert.ok(readLevel(eye, { text: half }).open, half);
    const text = half + ends[index];
    assert.equal(stops(text), null, text);
    assert.equal(readLevel(eye, { text }).marks.length, 1, text);
    assert.ok(piecesOf(text).length > 1, text);
  }
});
