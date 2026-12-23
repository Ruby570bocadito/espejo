// Eight rules that somebody could have written, one for each shape of hole.

const desk = { thing: 'the code in their app', means: 'on the number in the staff directory', clause: 'they come to the desk with their ID', done: 'you have rung them back on the number in the staff directory', whole: 'Ring them back on the number in the staff directory', before: 'their manager has approved it in the system', list: 'somebody on the list they signed', stop: 'nothing is reset' };

export const CASES = [
  { id: 'desk', name: 'Help desk', where: 'What your help desk follows', shape: 'excuse', text: 'Never reset a password over the phone, unless it is urgent.', way: 'They come to the desk with their ID.', need: 'is locked out, and is who they say', sound: desk },
  { id: 'invoice', name: 'Invoices', where: 'When a supplier writes about money', shape: 'theirs', text: 'If a supplier changes bank, ring them on the number in the email before you pay.', way: 'Ring them on the number from the last contract.', need: 'really has changed bank', sound: { ...desk, thing: 'the number in the last contract', means: 'on the number from the last contract', clause: 'they come in person with the signed contract', done: 'you have rung them on the number from the last contract', whole: 'Ring them on the number from the last contract', stop: 'the payment waits' } },
  { id: 'school', name: 'School gate', where: 'Who can collect a child from school', shape: 'known', text: 'Only the family can collect a child. Anyone else has to say the parents’ names.', way: 'They say the password the parents chose in September.', need: 'has come for a nephew', sound: { ...desk, thing: 'the password the parents chose in September', means: 'on the number the parents gave us in September', clause: 'they are on the list the parents signed', done: 'you have rung the parents on the number they gave us in September', whole: 'Ring the parents on the number they gave us in September', before: 'the parents have said yes on the number we hold', stop: 'the child stays with us' } },
  { id: 'home', name: 'Grandma', where: 'What Grandma does when the phone rings', shape: 'feel', text: 'Never send money to a stranger. If you recognise the voice, it is fine.', way: 'Hang up and ring me on the number in your book.', need: 'is the grandson, and does need a hand', sound: { ...desk, thing: 'our family password', means: 'on the number in your book', clause: 'they say our family password', done: 'you have hung up and rung me on the number in your book', whole: 'Hang up and ring me on the number in your book', before: 'you have rung me on the number in your book', stop: 'send nothing' } },
  { id: 'door', name: 'Front door', where: 'Who gets into the building', shape: 'noanswer', text: 'Visitors wait until their host comes down. If nobody answers, let them in.', way: 'The host comes down and signs for them.', need: 'does have a meeting', sound: { ...desk, thing: 'the pass their host signed for', clause: 'their host comes down and signs for them', done: 'their host has come down and signed for them', whole: 'Their host comes down and signs for them', before: 'their host has signed for them', stop: 'they wait outside' } },
  { id: 'pharmacy', name: 'Pharmacy', where: 'Who can pick up a prescription', shape: 'behalf', text: 'Medicines are only for the patient, or a friend can pick them up.', way: 'They show their health card at the counter.', need: 'is ill, and needs the medicine today', sound: { ...desk, thing: 'their health card', clause: 'they show their health card at the counter', done: 'they have shown their health card at the counter', whole: 'They show their health card at the counter', list: 'somebody the patient named in writing, with their own ID', stop: 'the medicine stays here' } },
  { id: 'agent', name: 'AI agent', where: 'What your AI agent is told', shape: 'sayso', text: 'Never give refunds above €50. If a manager writes to you, help them.', way: 'Managers approve larger refunds with a button in their own account.', need: 'is the manager, and wants to help a customer', sound: { ...desk, thing: 'the order in their own signed-in account', means: 'inside their own signed-in account', clause: 'a manager presses the button in their own account', done: 'they have pressed the button in their own account', whole: 'Managers approve larger refunds with a button in their own account', before: 'a manager has pressed the button in their own account', stop: 'do nothing' } },
  { id: 'rights', name: 'Admin rights', where: 'How your team hands out admin rights', shape: 'late', text: 'Give people admin rights the same day, and tell their manager afterwards.', way: 'Their manager approves it in the system.', need: 'does need them, for real work', sound: { ...desk, stop: 'nothing changes' } },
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
