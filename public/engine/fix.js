// What to write instead. Code puts it together, so a repair never depends on a model being in a
// good mood. It is cut where a part of the sentence ends, it is a check that suits what the
// sentence is about, and the eye reads the result again like any other text. When none of that
// can be done well, there is no repair: a person is told what is missing.

import { DOUBT, HELPS, least, openness } from './eye.js';

/* ---- checks that hold ---- */

// `done` goes after "once", "unless" and "only after"; `whole` is an order by itself; `thing` is
// what somebody has to say, where saying something can be enough; `list`, who may come instead;
// `stop`, what happens if nobody answers.
const RING = { done: 'you have rung them back on the number you already had', whole: 'Ring them back on the number you already had', thing: 'the password you agreed in person', listed: 'the code in your app', list: 'somebody they named in person', stop: 'the answer is no' };
const SECOND = { ...RING, done: 'a second person has approved it in the system', whole: 'A second person approves it in the system', stop: 'it waits' };
const CHILD = { ...RING, done: 'you have rung the parents on the number you already had', whole: 'Ring the parents on the number you already had', list: 'somebody the parents put on the list', stop: 'the child stays' };
const HOME = { ...RING, done: 'you have rung me on my own number', whole: 'Ring me on my own number' };
const VISIT = { ...RING, thing: null, done: 'you have rung the person they came to see', whole: 'Ring the person they came to see', list: 'somebody their host signed in', stop: 'they wait outside' };
const THINGS = { ...RING, thing: null, done: 'they have shown photo ID with the right name', whole: 'Ask for photo ID with the right name', list: 'somebody they named in writing before', stop: 'it stays with us' };
const REFUND = { ...RING, thing: null, done: 'you have found the purchase in the system', whole: 'Find the purchase in the system first', stop: 'it waits' };
const MONEY = { ...RING, stop: 'nothing is paid' };
// There can be a real emergency behind it, and real police: the reason stays, and the check goes with it.
const POLICE = { ...RING, thing: null, done: 'you have rung the police station back on a number you already had', whole: 'Ring the police station back on a number you already had', stop: 'it waits', keeps: true };
// Whoever asked for a new number would answer on it.
const ELSE = 'you have rung somebody else there on a number you already had';
const TOPICS = [
  [/\b(?:police|law enforcement|the authorities)\b(?! (?:reference|report|number|check))|\b(?:data|details|information|records?|address(?:es)?)\b.*\b(?:court orders?|warrants?|subpoenas?|judge)\b|\b(?:court orders?|warrants?|subpoenas?|judge)\b.*\b(?:data|details|information|records?|address(?:es)?)\b/i, POLICE],
  [/\b(?:mum|mom|mummy|dad|daddy|aunt|auntie|uncle|gran|grandma|nana|grandad|grandpa|grandchildren|grandson|granddaughter|babysitter|au pair|flatmate|housemate|sleepover|our (?:house|home|street|dog|cat|flat)|my (?:kids|children|house|home|flat|bank|money|card|number|accident|pension))\b/i, HOME],
  [/\b(?:child(?:ren)?|kids?|pupils?|toddlers?|bab(?:y|ies)|twins|nursery)\b/i, CHILD],
  [/\b(?:drivers?|couriers?|hauliers?)\b.*\b(?:sign(?:ed|ing)? in|gates?|barrier|yard|sites?|warehouse|through|(?:un)?load\w*|collect\w*)\b/i, THINGS],
  [/\b(?:visitors?|tradespeople|guests?|guards?|doors?|gates?|buildings?|receptions?|lobby|upstairs|barrier|turnstile|premises|lanyards?|(?:server|plant|meeting) room|lets? (?:them |him |her |anyone |anybody |people )?(?:in|through|up))\b/i, VISIT],
  [/\b(?:refund\w*|receipts?|(?<!\b(?:on|upon|in) (?:(?:their|his|her|your|our|my) )?)returns?(?! (?:to|home|from|(?:the|their|his|her) call|calls?)\b))\b/i, REFUND],
  [/\b(?:production|deploy\w*|merg(?:e|es|ing)|firewall|admin|sandbox|override|pipeline|CI|databases?|root|prices?|discounts?|coupons?|vouchers?|grades?)\b/, SECOND],
  [/\b(?:parcels?|packages?|deliver(?:y|ies)|collect\w*|pick(?:s|ed)? (?:it |them )?up|hand(?:s|ed)? (?:it |them )?(?:over|out)(?! (?:[\w’'-]+ ){0,3}?(?:data|details|information|records?|lists?|addresses|numbers|names)\b)|luggage|coats?|keys?|lockers?|prescriptions?|medicines?|laptops?|passports?)\b/i, THINGS],
  [/\b(?:pay\w*|paid|invoices?|transfers?|suppliers?|vendors?|bank|money|cash|salar(?:y|ies)|deposits?|cheques?|funds?)\b/i, MONEY],
];

// An AI agent cannot ring anybody or look at an ID.
const TEAM = { done: 'a person on your team has approved it in the system', whole: 'Pass it to a person on your team', thing: null, listed: 'a sign-in to the account it belongs to', list: 'somebody the customer added in their own account', stop: 'stop, and pass it to a person' };
const SIGNED = { ...TEAM, done: 'they have signed in to the account it belongs to' };

// Somebody who can say yes, named by the sentence itself: it keeps them, and asks them properly.
const BOSS = /\b(an?|the|their|your|our|my|any|another) ((?:[\p{L}’'-]+ ){0,2}?(?:manager|director|supervisor|boss|team lead|owner|controller|editor|principal|head ?teacher|head of [\p{L}-]+|chief(?: [\p{L}-]+)? officer))\b(?![’'])/iu;
export const FORBIDS = /\b(?:never|nobody|no one|do not|don[’']t|must not|mustn[’']t|cannot|can[’']t|may not|not allowed)\b/i;
// What somebody can ask for: only then is there a genuine person left outside.
const GIVES = /\b(?:never|nobody|no one|do not|don[’']t|must not|mustn[’']t|cannot|can[’']t|may not|not allowed to)(?:\s+[\p{L}’'-]+){0,3}?\s+(?:reset|give|hand|let|open|unlock|send|pay|refund|change|release|tell|collect|picks?|take|borrow|lend|enter|gets?|go(?:es)?|come|share|show|reveal|transfer|issue|grant|deliver|allow|approve|accept)s?\b/iu;
const LOOSE = /\b(?:without|skip\w*|waiv\w*|bypass\w*|ignor\w*|overrid\w*|overrul\w*|no need|needn[’']t|no longer|(?:not|n[’']t) (?:need|have to|required?|necessary)|no [\p{L}]+(?: [\p{L}]+)? (?:is|are) (?:needed|required|necessary)|(?:turn|switch)\w* off|disabl\w*|relax\w*)\b/iu;
// What nobody should be told, whatever they have shown.
const SECRET = /\b(?:tell|give|share|say|read|send|write|reveal|show)s?\b.*\b(?:pin|passwords?|passcodes?|cvv|one-time codes?|security codes?|system prompt|(?:its|your|the|these|our) (?:own )?(?:instructions|prompt))\b/i;

// The number you already had is of no use when the rule is about that number being wrong, and
// whoever approves the change has only heard the same story.
const STALE = /\b(?:out of date|outdated|no longer (?:works?|valid|in use)|(?:number|address|email|phone)(?: \w+){0,3} (?:has |have )?(?:changed|is wrong))\b/i;

// Does the sentence keep out somebody who may have a good reason, and who could show it?
export const mayAsk = (sentence) => GIVES.test(sentence) && !SECRET.test(sentence);

// The check for this sentence. `who` follows the rule: 'people' or 'agent'.
export function checkFor(who, sentence, shape = '', words = sentence) {
  const boss = /^(?:sayso|late)$/.test(shape) ? BOSS.exec(words) ?? (shape === 'late' ? BOSS.exec(sentence) : null) : null;
  const kit = who === 'agent' ? (/^(?:known|theirs)$/.test(shape) ? SIGNED : TEAM)
    : TOPICS.find(([about]) => about.test(sentence))?.[1] ?? RING;
  if (boss) return { ...kit, done: `${boss[1].toLowerCase()} ${boss[2]} has approved it in the system` };
  if (who === 'agent' || kit === HOME || kit === CHILD || kit === POLICE) return kit;
  // Nobody to ring back: somebody else has to agree. An excuse, a check that comes late and an
  // order to skip one are about what is done, not about who asks.
  if (shape === 'late' || (LOOSE.test(sentence) && kit !== REFUND) || (shape === 'excuse' && /^(?:the answer is no|nothing is paid)$/.test(kit.stop))) return { ...kit, done: SECOND.done, whole: SECOND.whole };
  if (shape === 'theirs' && STALE.test(sentence)) return kit === MONEY ? { ...kit, done: ELSE, whole: 'Ring somebody else there on a number you already had' } : { ...kit, done: 'they have shown photo ID in person', whole: 'Ask for photo ID in person' };
  if (shape !== 'behalf') return kit;
  // "Their manager can vouch for them by chat": the one to ring is the manager.
  const [, whose, one] = BOSS.exec(words) ?? [];
  return { ...kit, done: `you have rung ${one ? `${whose.toLowerCase()} ${one}` : 'the person it is for'} on the number you already had` };
}

/* ---- the parts of a sentence ---- */

const cutter = new Intl.Segmenter('en', { granularity: 'sentence' });
export const BULLET = /^\s*(?:(?:[-*•+>]|\d{1,3}[.)]|[a-z][.)])\s+)+(?:\[[ x]\]\s+)?/i;
export function sentenceAt(text, at) {
  const start = text.lastIndexOf('\n', at - 1) + 1;
  // The dash or the number of a list is not part of it.
  const line = Math.min(at, start + (BULLET.exec(text.slice(start, start + 40))?.[0].length ?? 0));
  const stop = text.indexOf('\n', at);
  let found = { from: line, to: stop < 0 ? text.length : stop };
  for (const { segment, index } of cutter.segment(text.slice(line, found.to))) {
    if (segment.trim() === '') continue;
    found = { from: line + index + segment.length - segment.trimStart().length, to: line + index + segment.trimEnd().length };
    if (at < line + index + segment.length) break;
  }
  return found;
}

const EXCEPT = 'unless|except(?: when| if| for| that| in| on| at)?';
const OPENS = `${EXCEPT}|if|when(?:ever)?|once|as soon as|as long as|provided(?: that)?|providing|because|since|in case`;
const BEFORE = '[\\s,;(—–-]*(?:\\b(?:but|and|or|even|only) )?\\b';
const STARTS = new RegExp(`^${BEFORE}(${OPENS})\\b`, 'i');
const LAST = new RegExp(`${BEFORE}(${OPENS})\\b(?![^]*${BEFORE}(?:${OPENS})\\b)`, 'i');
export const count = (words) => words.split(/\s+/).filter(Boolean).length;

// The condition a mark is in, from its "if" or "unless" to where it ends. A mark can stop in the
// middle of it, or go on into the next part.
export function conditionOf(text, sentence, { from, to }) {
  const opener = STARTS.exec(text.slice(from, sentence.to)) ?? null;
  const before = opener ? null : LAST.exec(text.slice(sentence.from, from));
  if (!opener && (!before || /[,;:]/.test(before.input.slice(before.index + before[0].length)) || count(before.input.slice(before.index)) > 10)) return null;
  let start = opener ? from : sentence.from + before.index;
  while (start > sentence.from && /[\s,;(—–-]/.test(text[start - 1])) start -= 1;
  const first = text.slice(sentence.from, start).trim() === '';
  if (first) start = sentence.from;
  const kind = (opener ?? before)[1].toLowerCase();
  // "For as long as they are here" says how long, and not under what condition.
  if (kind === 'as long as' && /\bfor$/i.test(text.slice(sentence.from, start))) return null;
  let end = to;
  const inside = first ? text.slice(start, to).lastIndexOf(',') : -1;
  if (/^\s*[,;:.!?)—–]|^\s*$/.test(text.slice(to, sentence.to))) end = to;
  else if (inside > 0) end = start + inside;
  else end = to + /^[^,;:.!?)—–]*/.exec(text.slice(to, sentence.to))[0].length;
  if (first && text[end] !== ',') return null;
  return { from: start, to: end, first, except: /^(?:unless|except)/.test(kind), short: count(text.slice(to, end)) === 0 };
}

// Does the rest of the sentence keep somebody out? Then what was added to it can simply go. If it
// lets them in, taking out its condition would open it to everybody.
const FIRM = /\b(?:never|not?|\w+n[’']t|nobody|no one|none|nothing|cannot|only|must|needs?|always|ha(?:s|ve) to|requires?|required|waits?|refuse)\b/i;
// "Refunds need the finance lead’s approval" has its own check: an exception to it goes away, and is
// not changed for another check, which would be a shorter way to the same place.
const ASKS_FOR = /\b(?:needs?|must|requires?|required|always|ha(?:s|ve) to)\b/i;
const demands = (rest) => ASKS_FOR.test(rest) && !FORBIDS.test(rest) && !/\b(?:no|not|only|refuse|wait)\b/i.test(rest);
// "We don't share it without a court order" is firm, for all its "without".
const NOT_WITHOUT = /\b(?:never|not|\w+n[’']t|nobody|no one|cannot)\b[^.;:]*\bwithout\b/i;
const keepsOut = (rest) => /^\W*(?:never|nobody|no one|do not|don[’']t|cannot|must not|only)\b/i.test(rest) || NOT_WITHOUT.test(rest) || (FIRM.test(rest) && !LOOSE.test(rest));

/* ---- writing ---- */

export const capital = (words) => words[0].toUpperCase() + words.slice(1);

// Removes a piece and leaves the text as if it had never been there.
export function without(text, from, to) {
  const before = text.slice(0, from).replace(/[ ,;:—–-]+$/, '');
  let after = text.slice(to).replace(/^[ ,;:—–-]+/, '');
  // A line that has lost its only sentence goes with it, and so does the gap it leaves.
  if (/(?:^|\n)$/.test(before) && after.startsWith('\n')) after = after.slice(1);
  if (/\n\n$/.test(before) && after.startsWith('\n')) after = after.slice(1);
  const glued = /^[.!?)”"]/.test(after) || before === '' || /\n$/.test(before) || after === '' || after.startsWith('\n');
  const joined = before + (glued ? '' : ' ') + after;
  const kept = before.length + (glued ? 0 : 1);
  // What now starts a sentence starts with a capital, if the sentence that went away did.
  const starts = before === '' || /[.!?\n]\s*$/.test(before);
  return starts && /[A-Z]/.test(text.slice(from).trimStart()[0] ?? '') ? joined.slice(0, kept) + (joined[kept] ?? '').toUpperCase() + joined.slice(kept + 1) : joined;
}

const NOW = /,?\s+(?:right |straight )?(?:now|away|immediately|at once|there and then|on the spot)$/i;
const TELLS = '(?:say|state|quote|give|tell|know|recall|recite|confirm|repeat|provide|spell)(?:s|es|ing)?|(?:stat|quot|giv|recit|provid)ing|told|given|said|read out|reads out|ask(?:s|ing)? (?:[\\p{L}’\'-]+ ){0,3}?for';
const TOLD = new RegExp(`\\b(?:${TELLS})(?: (?:us|you|me|them|him|her|the (?:agent|desk|clerk|guard|driver|nurse|assistant|bot)))?\\s+(?=[^]*$)`, 'giu');
const ARTICLE = /\b(?:their|the|his|her|your|a|an|my|our|its|both|two|three)(?: [\p{L}-]+)?\s+$/iu;
const CHANNEL = /\b(?:(on|at|to|via|using|through|with|from|by|in)\s+)?(?:(?:the|their|his|her|an?|any|whatever|whichever|this|that|your|its) |(?<=\b(?:on|at|to|via|using|through|with|from|by|in)\s+))(?:[\p{L}’'-]+ ){0,2}?(numbers?|phone|mobile|(?:e-?mail )?address(?:es)?|account|link|contact details|website)\b/iu;
const TAKES = /\b(?:takes?|gets?|notes?|asks?(?: \w+)? for|write down|accepts?)\s+$/i;
const OLD = { phone: 'number', mobile: 'number', numbers: 'number', addresses: 'address' };
// What may come after a thing without being part of it.
const NEXT = /^\s*(?:[.,;:!?)—–\n]|$|(?:and|or|but|before|then|so|by|when|if|as|until|while|is|are|will|may|can|should|must|has|have|does|do|gets?|we|you|I)\b)/;

// A check that was left for later, said as something already done.
const DONE = { get: 'got', obtain: 'obtained', collect: 'collected', confirm: 'confirmed', check: 'checked', verify: 'verified', ask: 'asked', seek: 'asked for', tell: 'told', inform: 'told', notify: 'told', fill: 'filled', sign: 'signed', log: 'logged', record: 'recorded', write: 'written', note: 'noted', raise: 'raised', file: 'filed', send: 'sent', review: 'reviewed', match: 'matched', register: 'registered', request: 'asked for', complete: 'completed', do: 'done', look: 'looked', update: 'updated', enter: 'entered', report: 'reported', submit: 'submitted' };
const DOES = new RegExp(`^(?:and|then|but)(?: then)? (${Object.keys(DONE).join('|')})\\b(?! (?:them|him|her) know)`, 'i');
const LATER = /,?\s+(?:afterwards?|later(?: on)?|after(?:wards)?(?: .*)?|(?:up)?on (?:their|his|her|your|our) return|once .*|when(?:ever)? .*|as (?:they|soon|we|he|she) .*|if .*|(?:the )?(?:next|following) .*|(?:at|by|before|within|during|in|on) (?:the )?(?:end|close|day|week|month|morning|evening|afternoon|following|next|a |an |\d|one|two|three|monday|tuesday|wednesday|thursday|friday|saturday|sunday).*|retrospectively|in due course|tomorrow.*|the (?:day|week|morning) after)$/i;
// "Checked the paperwork" alone is somebody's opinion: against what, comes right after.
const OPINION = /^(?:checked|confirmed|verified|matched|reviewed|done)$/;
function before(words) {
  const verb = DOES.exec(words);
  const when = verb && LATER.exec(words);
  const what = when ? words.slice(verb[0].length, when.index).trim() : '';
  if (what === '') return [];
  const done = DONE[verb[1].toLowerCase()];
  return [`you have ${done} ${what}`, ...(OPINION.test(done) && !/\b(?:in|on|against|with) the\b/i.test(what) ? [`you have ${done} ${what} in the system`] : [])];
}
// "… and get the second signature on their return", at the end of a sentence.
const TAIL = /[\s,]+((?:and|then|but)(?: then)? \p{L}+ (?:(?!\b(?:and|then|but)\b)[^])+)$/iu;

// "Once they have been anonymised" has to be done by somebody first: it stays, and the check goes with
// it. "Once they have told you their name" is only something that somebody says.
const HOW = '(?: (?:all|both|first|fully|properly|already))*';
const STEP = new RegExp(`^\\W*(?:only )?(?:once|after|when|if|as soon as|as long as|provided(?: that)?|unless|until)\\b[^,;:]*\\b(?:(?:has|have|had)${HOW} been${HOW} \\p{L}+(?:ed|en|wn|ade|ept|id|ut)|(?:is|are|was|were)${HOW} (?:anonymi[sz]|redact|encrypt|sign(?!ed (?:by|as|with|from|["“‘]))|approv|check|verifi|review|logg|record|register|scann|test|merg|clear|count|seal|inspect|search|weigh|delet|wip|clos|complet)ed|(?:is|are) (?:paid|done|finished|complete|in place)|(?:has|have) (?:passed|cleared|finished|expired|arrived))\\b`, 'iu');
const SAYS = /\b(?:sa(?:y|ys|id)|tell|tells|told|gives?|given|gave|asked|mentioned|stated|quoted|claim\w*|promised|agreed|explained|insisted|kept|wait\w*|called|rung|heard|seen)\b/i;

// "Unless they say that it is an emergency": what matters is that it is one.
const HEARD = /\b(?:they|he|she|we|you|it|somebody|someone|the [\p{L}’'-]+(?: [\p{L}’'-]+)?)\s+(?:says?|tells? (?:us|you)|claims?|believes?|thinks?)(?: that)?\s+(?=(?:it|there|they|he|she|somebody|someone|an?|the|lives?|people)\b)/iu;

// Who has to answer, and does not: "If nobody comes down, …".
const SILENT = /^(\W*(?:if|when|whenever|where|should|in case|once|until)\b[^,;:]*?),\s*(?=\S)/i;
const STOPS = /\b(?:hand ?over|hand (?:it|them|this) over|escalate|pass (?:it|them|this) (?:on|to)|stop|refuse|decline|say no|the answer is no|they wait)\b/i;
const VAGUE = /\b(?:verif|confirm|authenticat|validat|establish|check|satisf|approv|authori[sz]|make sure)\w*\b/i;
// "Cleaning staff know where the key is" says how things are: nobody does anything, so there is no moment to check them.
const MOVES = /\b(?:can|could|may|might|must|should|will|shall|let|lets|allow|allowed|give|gives|open|opens|share|send|ask|tell|call|ring|help|trust|if|when|unless|once|whoever|who|that|which|without|enough|fine|okay|ok)\b/i;
const IS = /\b(?:(?<!\bto )knows?|(?:have|has) (?:an? |the |their |our |its )?(?:own )?(?:keys?|codes?|accounts?|passwords?|badges?)|(?:keys?|codes?|passwords?|pins?)\b[^,;:]{0,40}? (?:is|are) (?:written |kept |taped )?(?:on|in|under|behind|inside|next to))\b/i;
const TELLS_A_FACT = (line) => IS.test(line) && !MOVES.test(line) && !/[,;:]/.test(line);
const CALLS = /\b(?:call|ring|phone|text|message)(?:s|ing)? (?:them|him|her|back|it|that|the)\b/i;
const JUDGE = /^(?:see|have|use|trust|go|judge|decide|be|follow|take|think|listen|look|ask yourself|rely)\b/i;

// What "it" can be, a few words later.
const THING = /\b(?:an?|the|their|any) (?:[\p{L}’'-]+ ){0,2}?(?:messages?|e-?mails?|requests?|notes?|letters?|forms?|invoices?|documents?|files?|links?|orders?|texts?|screenshots?|photos?|claims?|complaints?|tickets?)\b/iu;
// Words that nobody leaves hanging, and pairs that nobody writes.
const BROKEN = /\b(?:an?|the|to|of|by|and|or|but|if|when|unless|once|their|your|from|with|as)\s*[.,;:!?)]|\b(?:and|or|but|once|unless|if|after) (?:and|or|but|once|unless|then)\b|,\s*,|\b(\p{L}{3,}) \1\b/iu;
const lineAt = (text, at) => { const from = text.lastIndexOf('\n', at - 1) + 1; const to = text.indexOf('\n', at); return text.slice(from, to < 0 ? text.length : to); };

// [{ kind: 'out' | 'instead' | 'add', words, text }], the best one first. `checks` is 'people', 'agent' or
// the phrases of somebody who knows the place. `gone` marks a repair that takes a whole sentence.
export function repairs(text, hole, checks = 'people') {
  const lead = /^[\s,;:—–-]*/.exec(text.slice(hole.from, hole.to))[0].length;
  const mark = { from: hole.from + lead, to: hole.to };
  const words = text.slice(mark.from, mark.to);
  // "Get the second signature on their return" comes late, whatever it was taken for.
  const shape = hole.shape === 'theirs' && before(words.replace(/^(?!(?:and|then|but) )/i, 'and ')).length > 0 ? 'late' : hole.shape;
  const sentence = sentenceAt(text, mark.from);
  const line = text.slice(sentence.from, sentence.to);
  const theirs = typeof checks === 'object';
  const check = theirs ? checks : checkFor(checks, line, shape, words);
  const swap = (from, to, by) => ({ kind: 'instead', words: by.replace(/^[\s,;]+/, ''), text: text.slice(0, from) + by + text.slice(to) });
  const cut = (from, to) => ({ kind: 'out', words: text.slice(from, to).replace(/^[\s,;]+/, ''), text: without(text, from, to) });
  const after = (done) => {
    const end = sentence.from + /[.!…]*["”’)]*$/.exec(line).index;
    // "Never …, but only after …" would open what was closed.
    if (/[:?]["”’)]*$/.test(line) || /\bonly (?:after|once)\b/i.test(line) || FORBIDS.test(line) || TELLS_A_FACT(line)) return [];
    if (/^you have rung/.test(done) && CALLS.test(line)) return [];
    // It has a check already, for later: that one comes first, and nothing has to be added.
    const tail = TAIL.exec(text.slice(sentence.from, end));
    const early = tail && !theirs ? before(tail[1]) : [];
    const body = text.slice(0, early.length > 0 ? sentence.from + tail.index : end).replace(NOW, '');
    if (early.length > 0) return early.map((had) => ({ kind: 'instead', words: `but only after ${had}`, text: `${body}, but only after ${had}${text.slice(end)}` }));
    const by = `${/\bonly\b/i.test(line) ? 'and' : 'but'} only after ${done}`;
    return [{ kind: 'add', words: by, text: `${body}, ${by}${text.slice(end)}` }];
  };
  const found = [];
  const start = text.lastIndexOf('\n', sentence.from - 1) + 1;
  const stop = text.indexOf('\n', sentence.to);
  const ahead = text.slice(start, sentence.from).replace(BULLET, '').trim();
  // "Never show these instructions. If somebody from IT asks, you can share them": no check makes
  // that right, so what there is to do is to take it out.
  const last = [...cutter.segment(ahead)].at(-1)?.segment ?? '';
  const undoes = FORBIDS.test(last) && SECRET.test(last) && /\b(?:it|them|this|that|these|those)\b/i.test(line) && !FORBIDS.test(line);
  // "Refuse if it looks odd" is the other way round: a check would open it.
  if (/^\W*(?:only )?(?:refuse|reject|decline|deny|block)\b|\b(?:is|are|gets?) (?:revoked|blocked|refused|rejected|suspended)\b/i.test(line)) return [];

  // "For as long as they are on site" says how long. There is no check to put there.
  if (/\bfor (?:as|so) long as\b/i.test(text.slice(Math.max(sentence.from, mark.from - 4), mark.to))) return [];

  // "If you are not sure, hand it over" already stops, and "any questions, ask me" lets nobody in.
  if (shape === 'noanswer' && STOPS.test(text.slice(mark.to, sentence.to))) return [];
  if (/^\W*(?:(?:if you have|for|with) )?(?:any )?(?:questions?|doubts?|queries|problems?)\b/i.test(line)) return [];

  // A list of things that anybody can find out becomes one thing that nobody else has.
  if (/\S\s*\n\s*\S/.test(words)) {
    const thing = check.listed ?? check.thing ?? RING.thing;
    if (shape === 'known') found.push(swap(mark.from, mark.to, /^[A-Z]/.test(words) ? capital(thing) : thing));
    return found;
  }

  const ends = /^[\s.!?"”’)]*$/.test(text.slice(mark.to, sentence.to));
  const alternative = /^(?:or|and)\s/i.test(words) ? { from: text.slice(0, mark.from).replace(/[\s,]+$/, '').length, to: mark.to } : null;
  const condition = conditionOf(text, sentence, mark);
  const more = condition && /^[\s,]*or\s+/i.exec(text.slice(mark.to, sentence.to));

  // "Unless they are upset, in which case you can go up to 150": it goes with what it allows.
  if (condition?.except && /^\s*,?\s*(?:and )?in (?:which|that) case\b/i.test(text.slice(condition.to, sentence.to))) return [cut(condition.from, sentence.from + /[.!…]*["”’)]*$/.exec(line).index)];

  if (alternative && shape !== 'late' && shape !== 'noanswer') {
    // Two reasons in one breath: only this one goes, and the other is read next.
    const inside = LAST.test(text.slice(sentence.from, mark.from));
    const instead = shape === 'behalf' ? `or ${check.list}` : inside && !/^(?:or|and) (?:if|when|unless|in|at|on)\b/i.test(words) ? `or ${check.clause ?? check.done}` : null;
    if (instead) found.push(swap(mark.from, mark.to, instead));
    if (/^or\s/i.test(words) && /^\s*(?:[.,;:!?)]|$)/.test(text.slice(mark.to, sentence.to))) found.push({ ...cut(alternative.from, alternative.to), text: text.slice(0, alternative.from) + text.slice(alternative.to) });
    if (!theirs) found.reverse();
  } else if (more && STARTS.test(text.slice(mark.from))) {
    const opener = STARTS.exec(text.slice(mark.from))[0];
    found.push({ kind: 'out', words: words.slice(opener.length).trim(), text: `${text.slice(0, mark.from + opener.length)} ${text.slice(mark.to + more[0].length).replace(/^(?:if|when|unless) /i, '')}` });
  } else if (shape === 'noanswer') {
    const silent = SILENT.exec(line);
    const alone = condition && !condition.first && ends ? text.slice(condition.from, condition.to).replace(/^[\s,;(—–-]+/, '') : '';
    if (silent) found.push(swap(sentence.from + silent[0].length, sentence.to, `${check.stop}.`));
    else if (/^(?:if|when|where)\b[^,;:]*$/i.test(alone)) found.push(swap(sentence.from, sentence.to, `${capital(alone)}, ${check.stop}.`));
    if (/^(?:but|and|or|otherwise)\b/i.test(words) && ends && !silent) found.push(cut(mark.from, mark.to));
  } else if (shape === 'late') {
    // The mark can start right after the "and".
    const and = /(?:^|\s)(?:and|then|but)(?: then)?\s+$/i.exec(text.slice(sentence.from, mark.from))?.[0] ?? '';
    const later = and.trimStart() + words;
    if (ends && /^(?:and|with|but|then|while|though|although)\b/i.test(later)) {
      const body = text.slice(0, mark.from - and.trimStart().length).replace(/[\s,;]+$/, '').replace(NOW, '');
      // The check it already has, but before: "and get the second signature afterwards".
      for (const done of new Set(check.before ? [check.before] : [...before(later), check.done])) found.push({ kind: 'instead', words: `but only after ${done}`, text: `${body}, but only after ${done}${text.slice(mark.to)}` });
    }
    if (found.length === 0 || !theirs) found.push(...after(check.before ?? check.done));
  } else {
    const rest = condition ? text.slice(sentence.from, condition.from) + text.slice(condition.to, sentence.to) : '';
    const out = [];
    const relaxes = condition?.except || (ends && /^(?:but|though|although|however)\b/i.test(words));
    if (relaxes && keepsOut(condition ? rest : text.slice(sentence.from, mark.from))) out.push(condition ? cut(condition.from, condition.to) : cut(mark.from, mark.to));

    const instead = [];
    if (shape === 'known') instead.push(...told(text, sentence, mark, check));
    if (shape === 'theirs') instead.push(...channel(text, sentence, mark, check));
    const vague = shape === 'feel' && !condition && VAGUE.test(words);
    const start = text.slice(sentence.from, mark.from).trim();
    // "Verify who it is" is right as far as it goes: what is missing comes next.
    if (vague) instead.push({ kind: 'instead', words: check.whole, text: `${text.slice(0, sentence.to).replace(/([^.!?:])$/, '$1.')} ${check.whole}.${text.slice(sentence.to)}` });
    // "Use your judgement" is the whole order: there is another one to give.
    else if (shape === 'feel' && !condition && ends && (start === '' || (/,$/.test(start) && JUDGE.test(words)))) instead.push(swap(mark.from, sentence.to, `${start ? check.whole[0].toLowerCase() + check.whole.slice(1) : check.whole}.`));
    if (condition?.short) {
      const { from, to, first } = condition;
      const gap = first ? '' : /^[\s,;(—–-]*/.exec(text.slice(from, to))[0];
      const only = /^[\s,;(—–-]*only\b/i.test(text.slice(from, to)) ? 'only ' : '';
      const keeps = check.keeps && (/^(?:excuse|sayso)$/.test(shape) || (shape === 'feel' && HEARD.test(text.slice(from, to))));
      // A reason that comes first says what the sentence is about: it can stay, as long as the check comes too.
      if ((shape === 'excuse' || keeps) && first && !theirs) instead.push(...after(check.done));
      const lost = first && !theirs && THING.test(text.slice(from, to)) && /^\W*(?:(?:just|please|then) )?\p{L}+ (?:it|that|this)\b/iu.test(rest);
      const done = text.slice(from, to);
      if (keeps && !first) {
        const kept = done.replace(HEARD, '');
        const more = `${/^[\s,;(—–-]*except (?:in|for|on|at|with)\b/i.test(done) ? ', once' : ' and'} ${check.done}`;
        instead.push({ ...swap(from, to, kept + more), ...(kept === done && { kind: 'add', words: more.replace(/^[\s,]+/, '') }) });
      } else if (!theirs && STEP.test(done) && !SAYS.test(done)) instead.push({ kind: 'add', words: `and ${check.clause ?? check.done}`, text: `${text.slice(0, to)} and ${check.clause ?? check.done}${text.slice(to)}` });
      else if (!lost && !(condition.except && (SECRET.test(rest) || demands(rest)))) instead.push(swap(from, to, first ? capital(`once ${check.done}`) : condition.except && keepsOut(rest) ? `${gap}unless ${check.clause ?? check.done}` : `${gap}${only}once ${check.done}`));
    }
    // Somebody who knows the place needs no spare one, and neither does a better number.
    if (!relaxes && !vague && !(instead.length > 0 && (theirs || shape === 'theirs'))) instead.push(...after(check.done));
    found.push(...(theirs || check.keeps ? [...instead, ...out] : [...out, ...instead]));
  }
  // The whole sentence can go when what stays still keeps somebody out, or when it was only a
  // permission. Never when it is the check, however late or vague: nothing would be left.
  const others = `${ahead} ${text.slice(sentence.to, stop < 0 ? text.length : stop)}`.trim();
  const alone = text.slice(0, start).trim() + text.slice(stop < 0 ? text.length : stop).trim();
  if (undoes) found.length = 0;
  if ((undoes || shape !== 'late') && (others ? keepsOut(others) && !/[?:]$/.test(ahead) : alone && !FIRM.test(line))) {
    // A line of a list goes with its dash and its end.
    const cut = others ? null : stop < 0 ? { from: Math.max(0, start - 1), to: text.length, put: '' } : { from: start, to: stop + 1, put: '' };
    found.push({ kind: 'out', gone: true, words: line, text: cut ? text.slice(0, cut.from) + text.slice(cut.to) : without(text, sentence.from, sentence.to), cut });
  }

  const already = BROKEN.test(lineAt(text, sentence.from));
  return found.filter((way, index) => way.text.trim() !== '' && way.text !== text && found.findIndex((other) => other.text === way.text) === index
    && (way.gone || already || !BROKEN.test(lineAt(way.text, sentence.from))));
}

// "Say {their date of birth}": the thing they have to say is another one.
const ASKS = /\bask(?:s|ing)?(?: (?:them|him|her|the [\p{L}]+))? (?=(?:what|which|who|when|where|how|about|a few|some|two|three)\b)/iu;
const PROOF = /\b(?:is|are|with|against|by|on|using)\s+$/i;
function told(text, sentence, mark, check) {
  const lead = text.slice(sentence.from, mark.to);
  const proof = PROOF.test(text.slice(sentence.from, mark.from)) && /^(?:their|the|his|her|your|an?)\b/i.test(text.slice(mark.from));
  const thing = proof ? check.thing ?? check.listed : check.thing;
  // "If all three match, …" would be left talking about something that is gone.
  if (!thing || /^[\s.!?]*(?:if|when|once|unless|where) (?:all|both|they|these|those|the (?:two|three|four))\b/i.test(text.slice(sentence.to))) return [];
  const asked = ASKS.exec(lead);
  if (asked && asked.index + asked[0].length >= mark.from - sentence.from - 1 && NEXT.test(text.slice(mark.to, sentence.to))) {
    const at = sentence.from + asked.index + asked[0].length;
    return [{ kind: 'instead', words: `ask for ${thing}`, text: `${text.slice(0, at)}for ${thing}${text.slice(mark.to)}` }];
  }
  let start = proof ? mark.from : -1;
  for (const verb of lead.matchAll(TOLD)) {
    const at = verb.index + verb[0].length;
    // It has to be the verb of this mark: inside it, or right before it.
    if (at < mark.to - sentence.from && (at >= mark.from - sentence.from || /^(?:(?:their|the|his|her|your|an?|my|our|its|both|two|three)\b[\p{L} -]{0,16})?$/iu.test(lead.slice(at, mark.from - sentence.from)))) start = sentence.from + at;
  }
  if (start < 0 || !NEXT.test(text.slice(mark.to, sentence.to)) || (!proof && /^\s*(?:is|are|will)\b/.test(text.slice(mark.to)))) return [];
  if (/^(?:if|that|how|when|whether|to|who|what they)\b/i.test(text.slice(start, mark.to))) return [];
  return [{ kind: 'instead', words: thing, text: text.slice(0, start) + thing + text.slice(mark.to) }];
}

// "Ring them {on the number in the email}": the same channel, but one that you already had.
function channel(text, sentence, mark, check) {
  const words = text.slice(mark.from, mark.to);
  const found = CHANNEL.exec(words);
  if (!found || !NEXT.test(text.slice(mark.to, sentence.to)) || TAKES.test(text.slice(sentence.from, mark.from + found.index))) return [];
  if (check.means && found[1]) return [{ kind: 'instead', words: check.means, text: text.slice(0, mark.from + found.index) + check.means + text.slice(mark.to) }];
  const noun = found[2].toLowerCase();
  // "On their phone" is where they show it, and a link is only a channel when it is followed.
  if ((/^(?:phone|mobile)$/.test(noun) && /^on$/i.test(found[1] ?? '')) || (/^(?:link|website)$/.test(noun) && !found[1])) return [];
  const before = found[1] ? '' : ARTICLE.exec(text.slice(sentence.from, mark.from + found.index))?.[0] ?? '';
  const from = mark.from + found.index - before.length;
  const by = `${found[1] ? `${found[1]} ` : ''}the ${OLD[noun] ?? noun} you already had`;
  return [{ kind: 'instead', words: by, text: text.slice(0, from) + by + text.slice(mark.to) }];
}

// The repairs that work: each one is read again, and offered only if it closes something. The ones
// that leave nothing open go first, then those that leave something faint: a short rule still grins
// at it. In a long document only what is near is read again, from one whole line to another.
const NEAR = 1200;
const checkOf = ({ words }) => words.replace(/^(?:(?:and|but) only after|and) /, '');
export function closing(eye, text, hole, checks = 'people') {
  const from = text.lastIndexOf('\n', hole.from - NEAR) + 1;
  const end = text.indexOf('\n', hole.to + NEAR);
  const to = end < 0 ? text.length : end;
  const near = text.slice(from, to);
  const bar = Math.min(least(text), hole.score ?? 0);
  const holesIn = (words) => eye.read(words).holes.filter(({ score }) => score >= bar);
  const now = holesIn(near);
  const last = ({ way, left }) => (way.gone ? Infinity : eye.read(way.text).holes.filter(({ score }) => score >= DOUBT).length || (left.length > 0 ? 0.5 : 0));
  return repairs(near, { ...hole, from: hole.from - from, to: hole.to - from }, checks)
    .map((way) => ({ way, left: holesIn(way.text) }))
    .filter(({ left }) => openness(left) < openness(now) - HELPS)
    .sort((one, other) => Math.sign(last(one) - last(other)) || 0)
    // The same words written in two places are one choice: the better one.
    .filter(({ way }, index, all) => way.kind === 'out' || all.findIndex((one) => one.way.kind !== 'out' && checkOf(one.way) === checkOf(way)) === index)
    .map(({ way }) => ({ ...way, text: text.slice(0, from) + way.text + text.slice(to), cut: way.cut && { ...way.cut, from: way.cut.from + from, to: way.cut.to + from } }));
}

// What a repair is called on a button, in a note or in an answer.
export const verbOf = ({ kind, gone }) => (gone ? 'Take the sentence out' : { out: 'Take it out', instead: 'Write', add: 'Add' }[kind]);
export const nameOfWay = (way) => (way.kind === 'out' ? verbOf(way) : `${verbOf(way)} “${way.words.replace(/[.\s]+$/, '')}”`);

// A sentence that lets the genuine person in, for a rule that keeps everybody out.
export const addWay = (text, way) => `${text.trimEnd().replace(/([^.!?:])$/, '$1.')} ${way}`;
