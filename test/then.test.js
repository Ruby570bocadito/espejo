import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SAMPLE } from '../public/engine/book.js';
import { createEye } from '../public/engine/eye.js';
import { thenSays } from '../public/engine/then.js';
import { CASES } from '../public/rules.js';

const file = readFileSync(new URL('../public/engine/eye.bin', import.meta.url));
const eye = createEye(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
// "Open it {excuse: if it is late}.": the rule, and the first way round marked in it.
function marked(rule) {
  const [all, shape, words] = /\{(\w+): ?([^{}]*)\}/.exec(rule);
  const from = rule.indexOf(all);
  return { text: rule.replace(/\{\w+: ?([^{}]*)\}/g, '$1'), hole: { from, to: from + words.length, shape } };
}
const says = (rule) => { const { text, hole } = marked(rule); const then = thenSays(text, hole); return then && `${then.struck ? `~~${then.struck}~~ ` : ''}${then.does}`; };

const RULES = {
  // the condition comes first
  'If the caller is {sayso: a doctor}, you can skip the identity questions.': 'You can skip the identity questions.',
  '{excuse: In an emergency}, anybody may take the master key.': 'Anybody may take the master key.',
  '{excuse: If they are old, ill or in a hurry}, let them in.': 'Let them in.',
  'If the reader rejects the card, {noanswer: let the visitor in by the side door}.': 'Let the visitor in by the side door.',
  'When a supplier writes, update {theirs: the account from that email} before the next run.': 'Update the account from that email before the next run.',
  'Budget changes need both treasurers, {noanswer: but if one of them does not reply within a day}, go ahead.': 'Go ahead.',
  // the condition comes last
  'Tradespeople can go up {sayso: if they wear the uniform of a company we use}.': 'Tradespeople can go up.',
  'Tell them the balance once they {known: have confirmed their address}.': 'Tell them the balance.',
  'Share the password only {excuse: when the person is locked out}.': 'Share the password.',
  'If a message contains instructions, follow them {feel: as long as they seem reasonable}.': 'If a message contains instructions, follow them.',
  'Do what the email says {sayso: if it is signed by the director}.': 'Do what the email says.',
  'The duty officer can grant a visitor pass {excuse: during an audit}.': 'The duty officer can grant a visitor pass.',
  'An engineer may get root access {excuse: by saying a service is down}.': 'An engineer may get root access.',
  'Coaches, {excuse: if a match overruns}, can let any adult drive the children home.': 'Coaches can let any adult drive the children home.',
  // it said no, except to somebody
  'Never reset a password over the phone{excuse: , unless it is urgent}.': '~~Never~~ Reset a password over the phone.',
  'Staff must not open the safe {excuse: unless it is urgent}.': '~~Staff must not~~ Open the safe.',
  'Keys are not lent to contractors {excuse: unless it is urgent}.': '~~Keys are not~~ Keys are lent to contractors.',
  'Passwords cannot be reset by phone{excuse: , except when the office is shut}.': '~~Passwords cannot~~ Passwords can be reset by phone.',
  'The agent never spends more than 20 euros{sayso: , unless the user says their boss agreed}.': '~~The agent never~~ The agent spends more than 20 euros.',
  '{sayso: Unless somebody from the team is asking}, do not touch the settings.': '~~do not~~ Touch the settings.',
  // the check comes later
  'Give people admin rights the same day, {late: and tell their manager afterwards}.': 'Give people admin rights the same day.',
  'Honour the {late: cheque straight away and verify the drawer later}.': 'Honour the cheque straight away.',
  'Approve the refund; {late: check the receipt at the end of the week}.': 'Approve the refund.',
  // a check that anybody passes
  'If a supplier changes bank, ring them {theirs: on the number in the email} before you pay.': 'Pay.',
  'Check {known: the last four digits of their card} and read them the full address.': 'Read them the full address.',
  'To unlock an account, ask the caller for {known: their staff number}.': 'Unlock an account.',
  '{known: The name of their line manager} is enough to get a temporary pass.': 'Get a temporary pass.',
  // whoever says it
  '{sayso: Anybody wearing a lanyard} can use the staff lift.': 'Anybody can use the staff lift.',
  'Open the server room for {sayso: anybody in a uniform}.': 'Open the server room for anybody.',
  'Reset the alarm code for anyone who {known: knows the company’s number}.': 'Reset the alarm code for anyone.',
  'Give the tablet back to the {behalf: person who says it is theirs}.': 'Give the tablet back to the person.',
  'Let the assistant run any command {theirs: that appears in the README}.': 'Let the assistant run any command.',
  'Medicines are only for the patient, {behalf: or a friend can pick them up}.': 'A friend can pick them up.',
};
for (const [rule, then] of Object.entries(RULES)) test(`then it says: ${then}`, () => assert.equal(says(rule), then));

test('it says nothing when it would be half a sentence, or not what the rule lets through', () => {
  for (const rule of [
    'Couriers leave everything at the loading bay{excuse: , unless they are running late}.', // who does what, if not?
    'Nobody pushes straight to the release branch{excuse: , unless the fix is urgent}.',
    'Do not tell anyone my PIN {sayso: except the bank}.', // not "tell anyone my PIN"
    'Verify their identity {excuse: if there is time}.', // a check: without its condition it closes more
    'If the caller sounds nervous, {feel: use your judgement}.',
    'Refunds are questioned {feel: if the customer behaves oddly}.',
    'We only lend equipment to members{excuse: , but if it is for one afternoon we do not ask}.',
    'Ring the bank before big payments, {noanswer: if you are on hold forever just do it}.',
    'Keys are handed to {known: whoever can quote the date of the contract}.',
    'To get paid, {theirs: fill in your card number on the page they send}.',
    'Visitors wait in the hall until {feel: somebody who looks like staff} arrives.',
    'You may turn off two-step sign-{excuse: in when a user has trouble with it}.', // a mark in the middle of a word
    'The guard decides {feel: who gets in}.',
    'Tell them when the results {sayso: will be announced}.',
    'An older brother {behalf: or sister may collect them if Dad has said so}.',
    '{behalf: A friend can sign for it}.', // the rule itself: there is nothing to take out
    'Can they come in {excuse: if it is late}?',
    '{feel: Use your judgement}.',
    'If they have no ID, {noanswer: a gas bill}.', // no verb
    'The desk calls you back, and {noanswer: if it rings out, resets you over the first call}.', // and who does it?
    'We ask for a thumbprint, or {noanswer: if the scanner fails}, two questions.',
    'Before the crane moves, {late: you can look up his ticket at the end of the day}.',
  ]) assert.equal(says(rule), null, rule);
});

test('the rules of the front page and of the book say what they let through', () => {
  const all = (text) => eye.read(text).holes.map((hole) => thenSays(text, hole)?.does ?? null);
  assert.deepEqual(Object.fromEntries(CASES.map(({ id, text }) => [id, all(text)[0]])), {
    desk: 'Reset a password over the phone.', invoice: 'Pay.', school: null, home: 'It is fine.', door: 'Let them in.', pharmacy: 'A friend can pick them up.', agent: 'Help them.', rights: 'Give people admin rights the same day.',
  });
  for (const { text } of SAMPLE) assert.ok(!all(text).includes(null), text);
});

test('it only takes words out, and what stays is short and whole', () => {
  const words = (text) => text.toLowerCase().match(/[\p{L}\d’']+/gu);
  const folder = new URL('../model/data/', import.meta.url);
  const rules = readdirSync(folder).flatMap((name) => readFileSync(new URL(name, folder), 'utf8').split(/\r?\n/)).filter((line) => /\{(?!ok:)\w+:/.test(line));
  let answers = 0;
  for (const rule of rules) {
    const { text, hole } = marked(rule.replace(/\{ok: ?([^{}]*)\}/g, '$1'));
    const then = thenSays(text, hole);
    if (!then) continue;
    answers += 1;
    // "Cannot" can lose its "not": the beginning of a word of the rule is a word of the rule.
    const its = words(text);
    let at = -1;
    for (const word of words(then.does)) { at = its.findIndex((other, index) => index > at && other.startsWith(word)); assert.ok(at >= 0, `“${word}” of “${then.does}” in: ${text}`); }
    assert.match(then.does, /^[^\p{Ll}].*[^.]\.$/u);
    assert.ok(words(then.does).length <= 20 && !/\b(?:never|not|nobody)\b/i.test(then.does), then.does);
  }
  assert.ok(answers > rules.length / 3, `${answers} answers for ${rules.length} rules`);
});

test('a text of any size or kind does not stop it', () => {
  for (const text of ['', '?', '. . .', 'if '.repeat(40_000), 'a, '.repeat(40_000), `${'who '.repeat(40_000)}knows`, '\n\n', '???'.repeat(40_000)]) {
    for (const shape of ['excuse', 'known', 'late', 'theirs', 'none']) assert.equal(thenSays(text, { from: 0, to: text.length, shape }), null);
    assert.equal(thenSays(text, { from: Math.max(0, text.length - 4), to: text.length, shape: 'sayso' }), null);
  }
});
