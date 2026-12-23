import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOST, pack, unpack } from '../public/ui/link.js';

test('a rule comes out of a link as it went in, in letters that an address takes', () => {
  for (const text of ['Never reset a password over the phone, unless it is urgent.', 'Nunca des la contraseña. “Ni” a tu jefe… 👋', 'One.\nTwo.', '']) {
    assert.match(pack(text), /^[\w-]*$/);
    assert.equal(unpack(pack(text)), text);
  }
});

test('a link that somebody broke, or wrote by hand, is no rule', () => {
  for (const link of [undefined, null, '%%%', 'a', '_w', pack('Never.').slice(1)]) assert.equal(typeof unpack(link), 'string');
  assert.equal(unpack('_w'), '', 'half a letter is nothing');
  assert.equal(unpack(undefined), '');
});

test('a link carries a rule, not a book', () => {
  assert.equal(unpack(pack('a'.repeat(5000))).length, MOST);
});
