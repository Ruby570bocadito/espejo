// Then it says: what a rule tells you to do once somebody has said the line that gets them past it.
// A way round hangs on a few words that nobody has to prove: without them, what stays is what the
// rule really says. This only takes words out, never puts one in, and when what stays is not a
// whole sentence it says nothing.

import { capital, conditionOf, count, sentenceAt } from './fix.js';

const tidy = (words) => words.replace(/^[\s,;:()–—-]+|[\s,;:.!()–—-]+$/g, '').replace(/\s+/g, ' ');

// The part of a line that the mark is in: a semicolon, a colon or a dash starts another order.
function partOf(line, at, end) {
  let from = 0;
  let to = line.length;
  for (const { index, 0: cut } of line.matchAll(/[;:]\s+|\s[–—-]\s/g)) {
    if (index + cut.length <= at) from = index + cut.length;
    else if (index >= end && to === line.length) to = index;
  }
  return { line: line.slice(from, to), at: at - from, end: end - from };
}

/* ---- what goes ---- */

// Each of these gets a line, where the mark starts and ends in it, and its shape. It answers with
// the words that stay (`now`), or with nothing when the rule is not written like that. `except`
// says that they still have to lose their "never", and `rest` that they are what follows a comma.

// "Ring them on the number in the email before you pay": a check that anybody can pass, and what
// comes after it. A verb is known by the word that follows it.
const ALONE = 'pay|proceed|continue|approve|open|share|refund';
const OBJECT = 'the|an?|them|him|her|it|their|his|your|our|any|on|up|out|over|in|off|back|ahead|whatever|this|that|me|us';
const ORDER = `(?:${ALONE})|(?!(?:the|their|his|her|its|our|your|an?)\\b)(?:just |go )?[\\p{L}-]+ (?:${OBJECT})\\b[^]*|(?:I|we|you|they)(?: will| can| may|[’']ll) [^]+`;
const BEFORE_YOU = new RegExp(`^[^,;:]{0,40}?,? before (?:you|we|they) (${ORDER})$`, 'iu');
const AND_THEN = new RegExp(`^[^,;:]{0,40}?(?:,? and|,? then|,? and then) (${ORDER})$`, 'iu');
const TO = /^(to|before (?:you|we)) ([^,;:]+),\s*/i;
const REACHES = /^(?:send|ring|call|phone|email|text|ask|reply|write)\b/i;
function check(line, at, end, shape) {
  const after = line.slice(end).replace(/[\s.!]+$/, '');
  const next = BEFORE_YOU.exec(after) ?? (shape === 'theirs' || /^before \S+ing\b/i.test(line) ? null : AND_THEN.exec(after));
  if (next) return { now: next[1] };
  const to = TO.exec(line);
  // "To get paid, fill in your card number on their page" checks nothing.
  if (!to || at < to[0].length || (shape === 'theirs' && /^to$/i.test(to[1]) && !REACHES.test(line.slice(to[0].length)))) return null;
  return { now: to[2] };
}

// "Their staff number is enough to change it", "no answer means you can go ahead".
const ENOUGH = /^[^,;:]{0,30}?\b(?:(?:is|are) (?:usually |more than |good )?enough (?:for \S+ )?to|means?(?: that)?(?= (?:you|we) (?:can|may)\b)) ([^]+)$/i;
function enough(line, at, end) {
  const found = ENOUGH.exec(line.slice(end));
  return found ? { now: found[1] } : null;
}

// "Give them the key {and tell their manager afterwards}": what is done before anybody checks.
function late(line, at, end) {
  const joined = /^(?:and|then|but|with|while|pending)\b/i.test(line.slice(at)) || /(?:[,;:–—]|\b(?:and|then|but))\s*$/i.test(line.slice(0, at));
  const inside = /,?\s+(?:and|then|but)\s/i.exec(line.slice(at, end));
  if (!joined && !inside) return null;
  const now = line.slice(0, joined ? at : at + inside.index).replace(/[\s,;:–—-]*(?:\b(?:and|then|but)(?: then)?\s*)?$/i, '');
  return { now: partOf(now, now.length, now.length).line };
}

// "If they are in a hurry, let them in", "At night, let them in": what comes after the comma.
const OPENS = /^(?:(?:and|but|or|so|yet) )?(?:only |even )?(?:unless|except|if|when(?:ever)?|where|once|while|because|since|given|should|as soon as|as long as|in|on|at|during|outside|before|after|for|with|without)\b/i;
const GOES_ON = /^(?:and|or|but|not|even|with|without|who|which|when|where|that|because|since|so|as|including|especially|such|for|in|on|at|to|by|of|from|if|unless|will|is|are|can|may|must|should)\b/i;
function opening(line, at, end, shape) {
  const commas = OPENS.test(line) ? [...line.matchAll(/,\s+/g)].map((comma) => ({ from: comma.index, to: comma.index + comma[0].length })) : [];
  if (commas.length === 0) return null;
  const first = at <= commas[0].from;
  const vague = /^(?:known|feel)$/.test(shape);
  if (!first && vague) return null; // the mark is the check, not what it lets through
  const comma = first ? commas.find(({ from }) => Math.abs(from - end) < 2) ?? commas.find(({ from }) => from > at) : commas.findLast(({ to }) => to <= at + 1);
  const now = line.slice(comma.to);
  return GOES_ON.test(now) ? null : { now, except: /^(?:unless|except)/i.test(line), rest: !vague };
}

// "Let them in if they are in a hurry", "… by saying a name", "… while it rains": what comes before.
const BY_SAYING = /\s+(?:(?:by|on|after) (?:giving|quoting|naming|stating|saying|telling|reading|reciting|confirming|hearing|showing)|after (?:they|he|she|you|(?:the|an?) \p{L}+))\b[^,;:]*$/iu;
const WHILE = /^(?:during|while|where|so long as)\b/i;
const AT_NIGHT = /^(?:for|in|on|at|over|outside)\b/i;
function conditionIn(line, at, end, shape) {
  const found = conditionOf(line, { from: 0, to: line.length }, { from: at, to: end });
  if (found || !/^\W*$/.test(line.slice(end))) return found;
  const saying = BY_SAYING.exec(line.slice(0, end));
  if (saying && saying.index <= at) return { from: saying.index, to: end };
  const words = line.slice(at);
  return /\s$/.test(line.slice(0, at)) && (WHILE.test(words) || (shape === 'excuse' && AT_NIGHT.test(words))) ? { from: at, to: end } : null;
}
// "Anyone who knows {when it opened}" has no condition in it.
const ASKS = /(?<!\bwhat(?:ever)? [^,;]*)\b(?:knows?|remembers?|says?|tells?|asks?|sees?|checks?|confirms?|decides?|guess|roughly|exactly|depends?|grateful)\s+$/i;
const DOES = /^\s+(?:can|may|will|must|should|is|are|gets?|goes|has|have)\b/i;
function condition(line, at, end, shape) {
  const found = conditionIn(line, at, end, shape);
  if (!found || found.first) return null;
  const from = found.from + /^[\s,;(–—-]*/.exec(line.slice(found.from))[0].length;
  const words = line.slice(from);
  const now = line.slice(0, from);
  // It has its own consequence: "…, but if nobody answers, let them in".
  if (/^(?:but|and|yet)\b/i.test(words) || /\b(?:but|and|yet)\s+$/i.test(now)) return opening(words, Math.max(0, at - from), end - from, shape);
  if (ASKS.test(now) || /^when [^,;]*\bwill\b|\b(?:just|then) \p{L}/iu.test(words)) return null;
  if (shape === 'late' && !/^(?:if|as long as|provid)/i.test(words)) return null;
  // "Do not tell anybody my PIN except the bank" does not let anybody know it.
  if (/^except (?!when|if|that)/i.test(words) && /\bany/i.test(now)) return null;
  // "Coaches, {if a match overruns}, can …": the sentence goes on after it.
  const after = line.slice(found.to).replace(/^,/, '');
  return { now: now.replace(/[\s,]+(?:only|even)?\s*$/i, '') + (DOES.test(after) ? after : ''), except: found.except };
}

// "Open the door to anybody {who says they are from IT}": who they say they are goes, and they stay.
const BODY = '(?:any|some|every)(?:one|body)|people';
const NAMES = new RegExp(`(?:\\b(?:${BODY})|(?:^|\\b(?:to|for|with|from|by|an?|the|any|another|every|our|your|their) )(?:[\\p{L}’'-]+ ){0,2}[\\p{L}’'-]+)$`, 'iu');
const NO_NAME = /\b(?:those|ones?|whoever|decides?|confirms?|checks?|asks?|knows?|sees?|says?|tells?|judges?|about|out|sure|of|on|to|for|is|are|and|or)$|\b(?:until|that|if|when|whether|where|because|than|what(?:ever)?|which(?:ever)?|whoever|apart from)(?: [\p{L}’'-]+){1,4}$/iu;
const WHO = new RegExp(`\\s+(?:(?:who|whose|claiming|saying|calling|introducing|describing|identifying|wearing|asking|quoting)\\b|(?<=\\b(?:${BODY})\\s+)(?:with|in|from|at)\\b|(?<=\\bany (?:(?!who\\b)[\\p{L}-]+ ){1,4})that\\b)`, 'giu');
const JOINS = 'and|or|but|though|although|yet';
const CLAUSE = new RegExp(`^[^]*, (?:${JOINS}|so) `, 'i');
function somebody(line, at, end, shape) {
  const found = [...line.slice(0, end).matchAll(WHO)].filter(({ index }) => !/[,;:]/.test(line.slice(index, Math.max(index, at))));
  const who = found.find(({ index }) => index >= at - 1) ?? found.at(-1);
  const person = who ? line.slice(0, who.index).replace(CLAUSE, '') : '';
  if (!NAMES.test(person) || NO_NAME.test(person) || (shape === 'behalf' && /whose/i.test(who[0]))) return null;
  // The mark can end with the verb of the sentence.
  const verb = /\s+(?:can|may|will|must|should|is|are|gets?)$/i.exec(line.slice(0, end));
  const after = line.slice(verb ? verb.index : end);
  if (person.replace(NAMES, '').trim() === '') return DOES.test(after) ? { now: person + after } : null;
  if (/^\s+(?:(?:in|up|through|inside)\W*$|as )/i.test(after)) return { now: person + after };
  return /^\W*$|^, (?:and|then) (?![^]*\b(?:only|unless|if|once)\b)/i.test(after) ? { now: person } : null;
}

// "…, {or a friend can pick them up}": the mark says it by itself.
const JOINED = new RegExp(`(?<=,\\s*)(?:(?:${JOINS})\\s+)?$`, 'i');
const ITSELF = new RegExp(`^(?:${JOINS}) ((?!so\\b|then\\b|who\\b)(?:[^\\s,;:]+ ){1,6}?(?:can|may|will) [^]+)$`, 'i');
function itself(line, at) {
  const joined = JOINED.exec(line.slice(0, at));
  const found = joined && ITSELF.exec(joined[0] + line.slice(at));
  return found ? { now: found[1] } : null;
}

const CHECK = [check, opening, condition, somebody, enough, itself];
const ROUTES = { known: CHECK, theirs: CHECK, feel: CHECK, late: [late, condition] };
const OTHERS = [opening, condition, itself, somebody, enough];

/* ---- what stays ---- */

// The words that say no, and what stays of them. "Keys are not lent" is still about the keys;
// "Staff must not open it" is an order to open it.
const SAYS_NO = [
  [/^((?:[^\s,;:]+ ){1,6}?(?:is|are|was|were|has|have|gets?|(?:may|can)(?= ?not be\b)))(?: ?not| never|n[’']t) /iu, '$1 '],
  [/^((?:[^\s,;:]+ ){1,6}?)never(?: ever)? (?=[\p{L}-]*[^\Ws]s\b)/iu, '$1'],
  [/^(?:[^\s,;:]+ ){0,6}?(?:(?:do|does|did|must|may|should|can|will|shall|could|would) (?:not|never)|cannot|(?:do|does|did|mus|should|ca|wo|could|would)n[’']t|(?:nobody|no one) (?:may|can|must|should|will))(?: ever)? (?!be\b)(?=\p{L})/iu, ''],
  [/^(?:[^\s,;:]+ ){0,6}?never(?:,? ever,?)? (?!be\b)(?=\p{L})/iu, ''],
  [/^no (?=(?:[^\s,;:]+ ){0,3}?[\p{L}-]+s (?:are|can|may|will)\b)/iu, ''],
];

// Better nothing than half a sentence, one that still says no, or one that asks for a check: without
// its condition a check closes more, not less.
const LONG = 16;
const ONE_WORD = new RegExp(`^(?:${ALONE})$`, 'i');
const NO = /\b(?:never|not|nobody|no one|none|nothing|neither|cannot|no|\w+n[’']t)\b/i;
const HANGS = /(?<!-)\b(?:the|an?|of|by|at|and|or|but|if|when|as|than|are|be|their|its|your|our|my|even|only|before|after|until|while|any)$/i;
const NO_VERB = /^(?!.* (?:is|are|can|may|will|must|should|has|have)\b)(?:an?|the|their|your|our|any|another|every|one|two|three|some|those)(?: [\p{L}’'-]+){1,3}(?<!\w[^\Ws]s|ed)$/iu;
const NO_SUBJECT = /^[\p{L}-]{2,}[^\Ws]s (?:the|an?|it|them|him|her|you|me|us|its|their|your|our|any|each|every)\b/iu;
const CHECKS = /^(?:please |just |always |also )*(?:ask|check|confirm|verif|authenticat|validat|identif|make sure|be sure|scan|see|query|question|find out|decide|judge|look|refuse|reject|decline|deny|block|satisfy)\w*\b|\bproves?\b|\bmust be \w+ed\b/i;
const CHECKED = /\b(?:is|are|be|gets?) (?:queried|questioned|checked|verified|confirmed|refused|rejected|declined|denied|blocked|locked|suspended|revoked|reviewed|recorded|logged|sealed)\b/i;
const JUDGES = /\b(?:trust|use|exercise|go (?:with|by)|rely on) (?:your|their|common|good|some|discretion)\b/i;
function isWhole(now, rest) {
  if (count(now) > LONG || /[?:]/.test(now) || NO.test(now)) return false;
  if (count(now) < 2) return ONE_WORD.test(now);
  if (OPENS.test(now) && !/,|\b(?:can|may|will)\b/i.test(now)) return false;
  if (HANGS.test(now) || NO_VERB.test(now) || NO_SUBJECT.test(now)) return false;
  const order = OPENS.test(now) ? now.replace(/^[^,]*, /, '') : now;
  return rest || ![CHECKS, CHECKED, JUDGES].some((asks) => asks.test(order));
}

// { does, struck }, or null. `struck` is how the sentence began, up to the word that said no, when
// that is what had to go.
export function thenSays(text, hole) {
  const from = hole.from + /^[\s,;:—–-]*/.exec(text.slice(hole.from, hole.to))[0].length;
  const sentence = sentenceAt(text, from);
  const whole = text.slice(sentence.from, sentence.to);
  if (whole.length > 500 || /\?\W*$/.test(whole)) return null;
  const mark = { line: whole, at: from - sentence.from, end: Math.min(whole.length, hole.to - sentence.from) };
  const { line, at, end } = hole.shape === 'late' ? mark : partOf(whole, mark.at, mark.end);
  for (const route of ROUTES[hole.shape] ?? OTHERS) {
    const found = route(line, at, end, hole.shape);
    if (!found) continue;
    let now = tidy(found.now).replace(/^(?:and|but|so|then|yet|or) /i, '').replace(/^((?:\p{L}+ )?)only |\bonly (?=(?:to|for|with|from) )/iu, '$1');
    const no = found.except ? SAYS_NO.find(([words]) => words.test(now)) : null;
    if (found.except && !no) return null;
    const struck = no ? no[0].exec(now)[0].trim() : null;
    if (no) now = now.replace(...no);
    if (count(now) > LONG && OPENS.test(now)) now = now.replace(/^[^,]*, /, '');
    return isWhole(now, found.rest) ? { does: `${capital(now)}.`, struck } : null;
  }
  return null;
}
