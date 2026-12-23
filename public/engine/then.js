// Then your rule says: what a rule tells you to do once somebody has said the line that gets
// them past it. It is read out of the rule's own words, by code, and when that cannot be done
// well there is nothing: silence beats half a sentence.

import { sentenceAt } from './fix.js';

const tidy = (s) => s.replace(/^[\s,;:—–-]+/, '').replace(/[\s,;:.!?—–-]+$/, '').replace(/\s+/g, ' ');
const capital = (s) => s[0].toUpperCase() + s.slice(1);
const count = (s) => s.split(/\s+/).filter(Boolean).length;
const OPENERS = '(?:unless|except(?: when| if| for| that| to| in| on| at| by| during)?|apart from|if|when(?:ever)?|once|as soon as|as long as|provided(?: that)?|providing|because|since|in case)';
// "If X, do Y" and "In an emergency, do Y": everything up to the comma goes.
const LEAD = new RegExp(`^\\W*(?:but |and |so )?(?:only |even )?(?:${OPENERS}\\b|in |during |on |at |after |outside |for |with |without )[^,;:]*,\\s*(?:then )?`, 'i');
const INNER = new RegExp(`(?:^|[\\s,;:(—–-])(?:but |and |or |only |even )*(${OPENERS})\\b`, 'gi');
const EXCEPT = /^(?:unless|except|apart from)/i;
const NO = /\b(?:never|not|nobody|no one|none|nothing|neither|cannot|no|\w+n[’']t)\b/i;
// The words that say no, and what stays when they go.
const SAYS_NO = [
  [/^(?:please |always )?(?:never|do not|don[’']t)(?: ever)? (?=[a-z])/i, ''],
  [/^((?:[\p{L}’'-]+ ){1,5}?)(?:must|should|may|can|will|shall) (?:never|not)(?: ever)? (?=[a-z])/iu, '$1may '],
  [/^((?:[\p{L}’'-]+ ){1,5}?)(?:cannot|can[’']t|mustn[’']t|shouldn[’']t|won[’']t) (?=[a-z])/iu, '$1may '],
  [/^((?:[\p{L}’'-]+ ){1,5}?)(do|does|did|is|are) (?:never|not)(?: ever)? (?=[a-z])/iu, '$1$2 '],
  [/^((?:[\p{L}’'-]+ ){1,5}?)(do|does|did|is|are)n[’']t (?=[a-z])/iu, '$1$2 '],
  [/^((?:[\p{L}’'-]+ ){1,5}?)never (?=[a-z])/iu, '$1'],
];
const TALKS = /^(?:please |then )?(?:you|we|i|staff|the (?:agent|assistant|bot|desk|help desk|guard|(?:night )?nurse|clerk|librarian|caretaker|receptionist|driver|cashier|operator|night desk|front desk)|reception|our (?:agent|assistant|staff|bot)|agents|guards) (?:may|can|must|should|will|has to|have to|are allowed to|is allowed to) (?=[a-z])/i;
const TO_WHOM = /[\s,]+(?:for|to|with|from) (?:any(?:one|body)|some(?:one|body)|every(?:one|body)|who(?:m)?ever|(?:the|a|an|any|another|those|people|customers?|callers?|guests?)\b[^,;:]*)[^]*$/i;

// Better nothing than half a sentence.
const HANGS = /\b(?:the|an?|of|to|for|from|with|by|at|on|in|into|and|or|but|if|when|that|which|who|whose|was|were|is|are|be|been|has|have|had|goes?|going|even|only|also|than|as|their|his|her|its|your|our|my|any|some|every|no|not|can|may|will|must|should|asks?|asking|says?|gives?|needs?|callers?)$/i;
const EMPTY = /^(?:(?:please )?(?:be|you are|you work|you act|they are|it is|he is|she is|there is|note|log|write|record|file|mention|tell|ask|thank|keep a)\b)/i;
const VERBLESS = /^(?:the |an? |our |your |their )?(?:[\p{L}’'-]+ ){0,3}[\p{L}’'-]+$/iu;
const DOES = /\b(?:is|are|can|may|will|must|should|do|does|gets?|gives?|goes|has|have|means?|counts?|sends?|pays?|opens?|closes?|admits?|lets?|resets?|leaves?|starts?|takes?|hands?|shows?|shares?|tells?|lends?|carr(?:y|ies)|accepts?|answers?|passes)\b|\w{2,}(?:ed|es)\b/i;
const ORDER = /^(?:please )?(?:accept|act|add|allow|answer|apply|approve|book|bring|buzz|call|cancel|carry|change|charge|clear|close|collect|confirm|continue|copy|create|credit|delete|deliver|deploy|disable|discuss|do|drop|email|enrol|enter|extend|fetch|fill|fix|follow|forward|give|go|grant|hand|help|hold|honou?r|ignore|install|issue|keep|leave|lend|let|lift|link|load|lock|make|mark|merge|move|mute|open|order|override|park|pass|pay|post|prescribe|print|proceed|process|publish|push|put|raise|read|refund|register|release|remove|renew|replace|reset|restore|return|ring|run|say|sell|send|set|share|ship|show|sign|skip|switch|swap|take|text|top|tow|transfer|trust|turn|unblock|unlock|update|upgrade|use|wait|waive|wave|wire)\b/i;
function whole(now, by) {
  const words = count(now);
  if (/^(?:proceed|continue|go ahead)$/i.test(now)) return true;
  // "Let them in", "carry on" and "whatever they need" end well.
  const ends = /\b(?:(?:let|show|buzz|invite|bring|take|sign|log|check|badge|wave)s?\b[^,]{0,30} (?:in|on)|(?:go|carry|move|get|log|sign) (?:on|in|by)|they (?:need|ask|say|want)|they ask for|it (?:asks?|says?)(?: for)?)$/i.test(now);
  if (/^(?:pay|refund|approve|open|share)$/i.test(now)) return true;
  if (by !== 'exception' && /\b(?:revoked?|blocked?|stop(?:ped)?|cancel(?:led)?|refused?|den(?:y|ied)|locked?|removed?)\b/i.test(now) && /\b(?:whenever|if) (?:some|any)/i.test(now)) return false;
  if (words < 2 || words > 16 || (HANGS.test(now) && !ends) || /[:]/.test(now)) return false;
  if ((by === 'after' || by === 'whom' || by === 'subject') && EMPTY.test(now)) return false;
  if (/^(?:you (?:are|work|act)|they are|please be)\b/i.test(now) || new RegExp(`^${OPENERS}\\b`, 'i').test(now)) return false;
  return ORDER.test(now) || (DOES.test(now) && !(VERBLESS.test(now) && !DOES.test(now)));
}

export function thenSays(text, hole) {
  const { from, to } = sentenceAt(text, hole.from + /^[\s,;:—–-]*/.exec(text.slice(hole.from, hole.to))[0].length);
  let line = text.slice(from, to);
  let [at, end] = [Math.max(0, hole.from - from), Math.min(line.length, hole.to - from)];
  // What is on the other side of a semicolon is another order, unless it is the late check.
  const semi = line.lastIndexOf(';', at);
  if (semi > 0 && hole.shape !== 'late') { const cut = semi + 1 + /^\s*/.exec(line.slice(semi + 1))[0].length; line = line.slice(cut); at = Math.max(0, at - cut); end -= cut; }
  const stop = line.indexOf(';', end); if (stop > 0) line = line.slice(0, stop);
  if (/[?]\W*$/.test(line)) return null;
  const finish = (rest, by, { undoes = false } = {}) => {
    let now = tidy(rest).replace(/^(?:then|and|but|so) /i, '');
    // "If somebody asks for a code, give it (only if you trust them)": the first condition goes too.
    const lead = LEAD.exec(now); if (lead && count(now.slice(lead[0].length)) >= 2) now = now.slice(lead[0].length);
    let struck = null;
    if (undoes) {
      const no = SAYS_NO.find(([what]) => what.test(now)); if (!no) return null; // an exception to an order: nothing is sure
      struck = no[0].exec(now)[0]; now = now.replace(no[0], no[1]);
    } else if (NO.test(now.replace(/\bno (?:need|questions)\b/gi, ''))) return null; // it still says no
    else now = now.replace(TALKS, '');
    now = now.replace(/^((?:[\p{L}’'-]+ ){1,4})only (?=[a-z]+s? )/iu, '$1');
    if (!whole(now, by)) return null;
    return { does: `${capital(now)}.`, by, struck };
  };
  const lead = LEAD.exec(line);
  if (lead && end <= lead[0].length + 1) { const how = /^\W*(?:unless|except)/i.test(lead[0]) ? { undoes: true } : {}; return finish(line.slice(lead[0].length), 'first', how); }
  if (hole.shape === 'late') return at > 0 ? finish(line.slice(0, at).replace(/[\s,;]*\b(?:and|then|but|with)\s*$/i, ''), 'late') : null;
  // The condition that the mark is in, or starts.
  const inner = [...line.matchAll(INNER)].map((m) => ({ at: m.index + m[0].length - m[1].length, start: m.index, kind: m[1] })).filter((m) => m.at <= Math.max(at + 6, at) && m.start < end).at(-1);
  if (inner && inner.start > 0 && !/[;:]/.test(line.slice(inner.start + 1, at))) {
    const after = /^[^,;:]*,\s*(?!(?:and|or|but|then|with|even|not)\b)(?=[a-z])/i.exec(line.slice(inner.at));
    // "…, but if nobody replies, go ahead"
    if (after && inner.at + after[0].length >= end && !EXCEPT.test(inner.kind)) return finish(line.slice(inner.at + after[0].length), 'middle');
    const undoes = EXCEPT.test(inner.kind);
    return finish(line.slice(0, inner.start), undoes ? 'exception' : 'last', { undoes });
  }
  // "…, or a friend can pick them up": the marked words are the answer.
  const own = /^\W*(?:and |or |but )?((?:an?|any|another|the|their|somebody|someone|one of|friends|relatives|neighbours|colleagues)\b[^,;:]*? (?:can|may) (?!be\b)[a-z][^]*)$/i.exec(line.slice(at, end));
  if (own && hole.shape === 'behalf' && /^\W*$/.test(line.slice(end))) return finish(own[1], 'mark');
  // "Give them the code and carry on": what comes after what they said.
  const more = /^\s*,?\s*(?:and|then)(?: (?:you|we|then))? ((?!their\b|the\b|an?\b|his\b|her\b|its\b|our\b)[a-z][^]*)$/i.exec(line.slice(end)) ?? /^\s+(?:before|and then) (?:you|we) ([a-z][^]*)$/i.exec(line.slice(end));
  if (more && !/\bwhat(?:ever)?\b/i.test(line.slice(at, end))) return finish(more[1], 'after');
  // "Open it for anybody in a uniform": whoever it is for goes.
  const whom = TO_WHOM.exec(line.slice(0, end));
  if (whom && whom.index > 0 && whom.index <= at + 2 && whom.index + whom[0].length >= at && !/[,;:]/.test(line.slice(at, end))) { const r = finish(line.slice(0, whom.index), 'whom'); if (r) return r; }
  // "Anybody with a badge can use the lift."
  const can = /^\s*(?:can|may|will|could) ([a-z][^]*)$/i.exec(line.slice(end));
  if (can && at <= 2) return finish(can[1], 'subject');
  return null;
}
