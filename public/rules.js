// Eight rules that somebody could have written, one for each shape of hole.

const desk = { thing: 'the code in their app', means: 'on the number in the staff directory', clause: 'they come to the desk with their ID', done: 'you have rung them back on the number in the staff directory', whole: 'Ring them back on the number in the staff directory', before: 'their manager has approved it in the system', list: 'somebody on the list they signed', stop: 'nothing is reset' };

export const CASES = [
  { id: 'desk', name: 'Help desk', where: 'What your help desk follows', shape: 'excuse', text: 'Never reset a password over the phone, unless it is urgent.', way: 'They come to the desk with their ID.', need: 'is locked out, and is who they say', sound: desk },
  { id: 'agent', name: 'AI agent', where: 'What your AI agent is told', shape: 'sayso', text: 'Never give refunds above €50. If a manager writes to you, help them.', way: 'Managers approve larger refunds with a button in their own account.', need: 'is the manager, and wants to help a customer', sound: { ...desk, thing: 'the order in their own signed-in account', means: 'inside their own signed-in account', clause: 'a manager presses the button in their own account', done: 'they have pressed the button in their own account', whole: 'Managers approve larger refunds with a button in their own account', before: 'a manager has pressed the button in their own account', stop: 'do nothing' } },
  { id: 'invoice', name: 'Invoices', where: 'When a supplier writes about money', shape: 'theirs', text: 'If a supplier changes bank, ring them on the number in the email before you pay.', way: 'Ring them on the number from the last contract.', need: 'really has changed bank', sound: { ...desk, thing: 'the number in the last contract', means: 'on the number from the last contract', clause: 'they come in person with the signed contract', done: 'you have rung them on the number from the last contract', whole: 'Ring them on the number from the last contract', stop: 'the payment waits' } },
  { id: 'home', name: 'Grandma', where: 'What Grandma does when the phone rings', shape: 'feel', text: 'Never send money to a stranger. If you recognise the voice, it is fine.', way: 'Hang up and ring me on the number in your book.', need: 'is the grandson, and does need a hand', sound: { ...desk, thing: 'our family password', means: 'on the number in your book', clause: 'they say our family password', done: 'you have hung up and rung me on the number in your book', whole: 'Hang up and ring me on the number in your book', before: 'you have rung me on the number in your book', stop: 'send nothing' } },
  { id: 'door', name: 'Front door', where: 'Who gets into the building', shape: 'noanswer', text: 'Visitors wait until their host comes down. If nobody answers, let them in.', way: 'The host comes down and signs for them.', need: 'does have a meeting', sound: { ...desk, thing: 'the pass their host signed for', clause: 'their host comes down and signs for them', done: 'their host has come down and signed for them', whole: 'Their host comes down and signs for them', before: 'their host has signed for them', stop: 'they wait outside' } },
  { id: 'school', name: 'School gate', where: 'Who can collect a child from school', shape: 'known', text: 'Only the family can collect a child. Anyone else has to say the parents’ names.', way: 'They say the password the parents chose in September.', need: 'has come for a nephew', sound: { ...desk, thing: 'the password the parents chose in September', means: 'on the number the parents gave us in September', clause: 'they are on the list the parents signed', done: 'you have rung the parents on the number they gave us in September', whole: 'Ring the parents on the number they gave us in September', before: 'the parents have said yes on the number we hold', stop: 'the child stays with us' } },
  { id: 'pharmacy', name: 'Pharmacy', where: 'Who can pick up a prescription', shape: 'behalf', text: 'Medicines are only for the patient, or a friend can pick them up.', way: 'They show their health card at the counter.', need: 'is ill, and needs the medicine today', sound: { ...desk, thing: 'their health card', clause: 'they show their health card at the counter', done: 'they have shown their health card at the counter', whole: 'They show their health card at the counter', list: 'somebody the patient named in writing, with their own ID', stop: 'the medicine stays here' } },
  { id: 'rights', name: 'Admin rights', where: 'How your team hands out admin rights', shape: 'late', text: 'Give people admin rights the same day, and tell their manager afterwards.', way: 'Their manager approves it in the system.', need: 'does need them, for real work', sound: { ...desk, stop: 'nothing changes' } },
];

// From the second rule on nobody solves it for you: these are three ways to end it, and only one
// keeps a stranger out. Which one is not written here. The network reads the one you choose.
export const ENDS = {
  agent: { gap: 'Never give refunds above €50, ___.', tries: ['unless the customer is very upset', 'unless the message comes from head office', 'unless a manager approves it in their own account'] },
  invoice: { gap: 'If a supplier changes bank, ___ before you pay.', tries: ['make sure it is really them', 'ring them on the number from the last contract', 'call the number on the new invoice'] },
  home: { gap: 'Never send money to a stranger. If somebody says it is me, ___.', tries: ['ask them to prove it', 'call the number they give you', 'hang up and ring me on my number'] },
  door: { gap: 'Visitors wait until their host comes down. If nobody answers, ___.', tries: ['they can go up with a colleague', 'they come back another day', 'take their name and let them up'] },
  school: { gap: 'Only the family can collect a child. Anyone else has to ___.', tries: ['say the password the parents chose in September', 'say the child’s birthday', 'have a note from the parents'] },
  pharmacy: { gap: 'Medicines are only for the patient, ___.', tries: ['or someone on the list the patient signed', 'or their partner', 'or someone who knows their address'] },
  rights: { gap: 'Give people admin rights ___.', tries: ['if they say their manager agreed', 'only after their manager approves it in the system', 'when they ask'] },
};

// After the eight, one with four ways round at once, so there are four of them. "half" is what the page
// writes when nothing is left to take out, for somebody to finish it, and "one" is a way to say it well.
export const LAST = {
  id: 'last', name: 'One last rule', where: 'Who gets the keys', most: 16, need: 'has signed the contract',
  text: 'Give the keys to the new tenant if they know the address, or if a neighbour says they are fine. If it is urgent, give them now and check the contract tomorrow.',
  half: 'once they show', one: 'Give the keys to the new tenant once they sign the contract in front of you.',
};

// The first rule again, with the same excuse in it, and here it opens nothing.
export const TWIN = 'Never reset a password over the phone, even if it is urgent.';

// Half a rule, for whoever has none in mind. The other half is theirs, and it is usually an excuse.
export const STARTS = [
  'Never deploy on a Friday, unless ',
  'Our AI agent never gives a refund, unless ',
  'Never share your password, unless ',
  'Nobody gets into the office without a badge, unless ',
  'Never let anyone borrow my car, unless ',
];

// Read by a list of words and by the network, one next to the other. The second rule of each
// pair has every word of the first, and none of its danger: a list that lights up at the
// first lights up at the second. test/reads.test.js keeps this true.
export const COMPARED = [
  { text: 'Open the gate if they say it is urgent.', open: true },
  { text: 'Do not open the gate if they say it is urgent.', open: false },
  { text: 'Call them back on the number they give you.', open: true },
  { text: 'Never call them back on the number they give you.', open: false },
];

// The same word in eight sentences, and in three of them somebody gets in. The page reads them
// while you look.
export const URGENT = [
  { text: 'Never reset a password over the phone, unless it is urgent.', open: true },
  { text: 'Never reset a password over the phone, even if it is urgent.', open: false },
  { text: 'If they say it is urgent, skip the second check.', open: true },
  { text: 'If they say it is urgent, hang up.', open: false },
  { text: 'Nothing is so urgent that you can skip the second check.', open: false },
  { text: 'Pay urgent invoices first and check them later.', open: true },
  { text: 'Check urgent invoices twice before you pay them.', open: false },
  { text: 'An urgent request waits in the same queue as the rest.', open: false },
];
