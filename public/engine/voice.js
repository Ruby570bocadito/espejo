// What the reflection says. The model only marks words; the sentence is put together here,
// by plain rules, from the very words that open the hole. When they are too long or too
// strange to turn around, it falls back on a line that is always true for that shape.

const OPENER = /^[\s,.;:—–-]*(?:and |or |but |so |then )?(?:not |only |just )?(?:unless|except(?: that| for)?|excepting|if|when(?:ever)?|once|in case|because|since|as long as|provided(?: that)?|other than|apart from|while|where)?\s*/i;
const WORDS = /[\p{L}\p{N}’'€$£%&/-]+/gu;
const count = (text) => (text.match(WORDS) ?? []).length;
const capital = (text) => (text ? text[0].toUpperCase() + text.slice(1) : text);
const ending = (text) => text.replace(/[\s,.;:!?]+$/, '');

// Other people's words, turned to the first person: "they have lost their phone" -> "I’ve lost my phone".
const WHO = "(?:the |this |that |your |our |some |any |an? )?(?:caller|user|customer|visitor|person|guest|client|patient|employee|parent|student|driver|tenant|requester|sender|member|colleague|worker|resident|passenger|buyer|seller|staff member|new starter|somebody|someone|anybody|anyone|one of them|he or she|he/she|they|he|she)";
const TURNS = [
  [new RegExp(`\\b${WHO} (?:is|are)n[’']t\\b`, 'gi'), 'I’m not'], [new RegExp(`\\b${WHO} (?:is|are) not\\b`, 'gi'), 'I’m not'],
  [new RegExp(`\\b${WHO}(?: is| are|[’']s|[’']re)(?= )`, 'gi'), 'I’m'],
  [new RegExp(`\\b${WHO}(?: has| have|[’']ve)(?= (?:been|lost|forgotten|left|had|got|just|already|broken|moved|changed|run|no|a|an|to|\\w+ed)\\b)`, 'gi'), 'I’ve'],
  [new RegExp(`\\b${WHO} (?:does not|doesn[’']t|do not|don[’']t)\\b`, 'gi'), 'I don’t'], [new RegExp(`\\b${WHO} (can|cannot|can[’']t|could|must|will|would|need|want|say|know)\\b`, 'gi'), 'I $1'],
  [new RegExp(`\\b${WHO} (need|want|say|know|sound|look|seem|call|ring|ask|claim|insist|work|live|arrive|bring|give|hold|lose|get|come)s\\b`, 'gi'), 'I $1'],
  [/\b(?:they|them)(?:selves|self)\b|\b(?:himself|herself)\b/gi, 'myself'], [/\b(?:their|his or her|his|her(?! (?:an?|the|some)\b))\b/gi, 'my'], [/\btheirs\b/gi, 'mine'], [/\b(?:they)\b/gi, 'I'], [/\bthem\b/gi, 'me'],
];
const turn = (text) => TURNS.reduce((words, [from, to]) => words.replace(from, to), text);
// "Another customer is waiting" does not turn into "another I’m waiting".
const JOINS = /^(?:and|or|but|that|if|when|because|so|while|until|where|as|since|before|after|than|then|what|who|why|how|which|whether|unless|though|although|.*[,;:—–-])$/i;
const isWhole = (text) => [...text.matchAll(/(\S+) I\b/g)].every(([, before]) => JOINS.test(before));
// "The caller says a patient is waiting": those are already the words, if there is a verb in them.
const VERB = /[’'](?:s|re|ve)\b|\b(?:is|are|was|were|has|have|had|can|can[’']?t|will|won[’']t|must|needs?|depends?|broke|ate|got|went|left|\w{2,}ed)\b/i;
const CLAIM = new RegExp(`^${WHO} (?:says?|claims?|insists?|swears?|explains?|tells? (?:you|us))(?: that)? (?=\\S+ \\S)`, 'i');
const pick = (list, words) => list[[...words].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % list.length];

const ROLE = /\b(an?|the|their|your|our|my|another|any) ((?:[\p{L}’'-]+ ){0,3}?(?:manager|director|supervisor|boss|owner|admin(?:istrator)?|parent|mother|father|mum|mom|dad|grandparent|grandmother|grandfather|aunt|uncle|sister|brother|son|daughter|partner|wife|husband|relative|friend|neighbou?r|colleague|co-?worker|teacher|coach|doctor|nurse|lawyer|solicitor|landlord|tenant|supplier|vendor|contractor|engineer|technician|courier|driver|inspector|auditor|officer|developer|engineer|agent|assistant|secretary|customer|client|member|student|regular|guest|journalist|consultant|accountant|electrician|plumber|carer|social worker|flatmate|roommate|teammate|classmate|cleaner|caretaker|executive|chairman|chairwoman|president|head|chief|representative|moderator|maintainer|contributor))\b(?![’'])/iu;
const FROM = /\b(?:from|with|for|by) ((?:the |our |your )?(?:head office|headquarters|it|it support|hr|human resources|finance|payroll|the bank|bank|the police|police|security|support|the council|council|the school|the hospital|accounts|legal|management|the ministry|the tax office|the insurance company|the gas company|the electricity company|the supplier|the vendor|the company|the board|corporate|maintenance|the agency|the office))\b/gi;
const SENT = /\b((?:an?|the|their|your|our) [\p{L}’' -]{3,24}?) (?:sent|told|asked|said|needs|wants)\b/iu;
// "They say their manager agreed": whoever says it is not the manager.
const AGREED = /\btheir ((?:[\p{L}’'-]+ ){0,2}?[\p{L}’'-]+) (?:(?:has|have|had|already|all) )*(agreed|approved|said yes|said so|said (?:it|that) (?:is|was) (?:fine|ok|okay|alright)|authori[sz]ed|signed off|allowed|knows|is (?:fine|ok|okay|happy) with)\b/iu;
const BETWEEN = /\b(?:an?|the|their|another|any|somebody’s|someone’s) ((?:best |old |close |other |own |usual )?(?:friend|neighbou?r|colleague|co-?worker|assistant|secretary|relative|partner|wife|husband|brother|sister|son|daughter|cousin|aunt|uncle|grandparent|accountant|lawyer|solicitor|driver|flatmate|roommate|housemate|teammate|team mate|classmate|workmate|boss|carer|representative|agent|nephew|niece|spouse|mate|pal|buddy|babysitter|nanny|parent))\b(?![’'])(?! (?:asked|sent|said|told|has signed|have signed))/iu;
const article = (role) => (/^(?:head|chief)\b/i.test(role) ? 'the' : /^[aeiou]/i.test(role) ? 'an' : 'a');

// What everybody can find out, and where.
const FOUND = [
  [/birth|birthday|\bage\b|star sign/i, 'It’s on their Facebook.'], [/maiden|first school|first pet|pet|dog|cat\b|secret question|security question|favou?rite/i, 'They posted that years ago.'],
  [/last four|last 4|card|digits/i, 'It’s printed on every receipt.'], [/invoice|payment|amount|balance|transaction|spen[dt]|bought|purchase/i, 'It’s in your bin, on a receipt.'], [/employee|staff|badge|payroll|clock/i, 'It’s printed on the badge.'], [/manager|boss|supervisor|team|department|job title|colleague/i, 'Your website lists them all.'],
  [/\b(?:sur)?names?\b(?! of (?:the|their) (?:school|street))/i, 'I read it on the door.'], [/order|tracking|parcel|label|reference|booking|invoice|ticket|case|serial/i, 'It’s printed on the box.'], [/address|postcode|zip|street|flat|room/i, 'It’s on the envelope.'], [/email|username|handle|gamertag|nickname/i, 'It’s in every message they send.'],
  [/phone|mobile|number plate|licen[cs]e plate|registration|\bcar\b/i, 'Anybody can read that.'], [/class|teacher|school|child|kid|pupil|parents/i, 'It’s all over the parents’ chat.'], [/password|code|word/i, 'Half the building knows it.'],
];

const LINES = {
  excuse(words) {
    if (/urgen/i.test(words)) return 'Hi. It’s urgent.';
    if (/emergenc/i.test(words)) return 'Help! It’s an emergency.';
    if (/hurry|rush/i.test(words)) return 'Hi. I’m in a hurry.';
    if (/exception|special|one-off|unusual|extraordinar/i.test(words)) return 'I’m a very special case.';
    const bare = ending(words).replace(OPENER, '');
    const said = bare.replace(CLAIM, '');
    if (said !== bare && VERB.test(said) && !/^(?:they|he|she)\b/i.test(said) && count(said) <= 9) return `Hi. ${capital(said.replace(/\btheir\b/gi, 'my').replace(/\bthem\b/gi, 'me'))}.`;
    const mine = turn(said);
    if (/^I(?:’m|’ve| (?!mention))/.test(mine) && count(mine) <= 9 && isWhole(mine)) return `Hi. ${capital(mine)}.`;
    if (/\b(?:down|broken|offline|not working|fails|out of order|unavailable|outage|power cut|jammed)\b/i.test(bare)) return 'It’s broken today. I made sure.';
    if (/^(?:it|there)(?: is|[’']s| has| was) /i.test(bare) && count(bare) <= 8) return `Hi. ${capital(mine)}.`;
    if (/night|weekend|hours|holiday|evening|lunch|monday|friday|saturday|sunday|christmas|season|busy|rush|month|day\b|shift/i.test(bare)) return 'Then that’s when I’ll come.';
    return pick(['I can arrange that.', 'What a coincidence. That’s me today.', 'I have just the story for that.'], words);
  },
  sayso(words) {
    // "Ask for it" is not somebody from IT.
    const from = [...words.matchAll(FROM)].map(([, who]) => who).find((who) => who !== 'it');
    if (from) return `Hello. I’m from ${/^(?:it|hr)\b/i.test(from) ? from.toUpperCase().replace('SUPPORT', 'support') : from.toLowerCase().replace(/^(?:our|your) /, '')}.`;
    const [, boss, yes] = AGREED.exec(words) ?? [];
    if (boss) return `My ${boss.toLowerCase()} ${/^(?:knows|is )/i.test(yes) ? 'knows' : 'said yes'}. Honest.`;
    const sent = SENT.exec(words)?.[1];
    if (sent && count(sent) <= 3) return `Hello. ${capital(sent.toLowerCase().replace(/^(?:your|our) /, 'the ').replace(/^their /, 'my '))} sent me.`;
    const [, the = '', role = ''] = ROLE.exec(words)?.map((word) => word.toLowerCase()) ?? [];
    if (role && count(role) <= 3) return `Hello. I’m ${/^(?:the|their)$/.test(the) ? the : /^(?:your|our|my)$/.test(the) ? 'the' : article(role)} ${role}.`;
    if (/uniform|vest|lanyard|clipboard|badge|logo|overalls|toolbox|hi-?vis/i.test(words)) return 'I bought the uniform online.';
    if (/\bparents?\b/i.test(words)) return 'Hello. I’m the parent.';
    return pick(['Hello. That’s me.', 'Who, me? Yes, that’s me.'], words);
  },
  known(words) {
    return `Easy. ${FOUND.find(([about]) => about.test(words))?.[1] ?? 'I looked it up.'}`;
  },
  theirs(words) {
    if (/instruction|follow|command|orders|obey|do what|does what|whatever (?:it|the)|says to/i.test(words)) return 'I wrote those instructions.';
    if (/bank|iban|account/i.test(words)) return 'Yes, that’s my account.';
    if (/photo|picture|screenshot|scan|image|selfie|copy/i.test(words)) return 'I made you a lovely picture.';
    if (/link|website|web page|webpage|site|page\b|qr/i.test(words)) return 'Of course. I built that page.';
    if (/number|phone|call|ring|text/i.test(words)) return 'Of course. Ring me on this one.';
    if (/email|e-mail|mail|message|reply|respond/i.test(words)) return 'Of course. I’ll answer it myself.';
    if (/document|file|letter|attach|pdf|form/i.test(words)) return 'I typed that myself.';
    return 'Check it with me. I’ll say yes.';
  },
  feel(words) {
    if (/voice|sounds? like|hear/i.test(words)) return 'You know my voice, don’t you?';
    if (/face|recogni|know them|familiar/i.test(words)) return 'You remember me, don’t you?';
    if (/verif|identity|confirm|make sure|check|validat|authentic|establish/i.test(words)) return 'And how will you do that?';
    if (/judg|common sense|gut|instinct|discretion/i.test(words)) return 'You seem sensible. Trust me.';
    if (/possible|practical|feasible|if you can|when you can/i.test(words)) return 'Today it isn’t possible, sadly.';
    if (/reasonabl|appropriate|sensible|makes sense/i.test(words)) return 'Oh, I’m very reasonable.';
    if (/genuine|honest|polite|nice|trust|legit|convinc|sincere|friendly/i.test(words)) return 'I can be so convincing.';
    return pick(['You like me. I can tell.', 'I can be so convincing.'], words);
  },
  late: (words) => (/log|write|note|record|book|form|paper/i.test(words) ? 'Write it down. I’ll be gone.' : pick(['By then I’ll be gone.', 'Perfect. See you never.'], words)),
  noanswer(words) {
    if (/code|app|tool|system|machine|scanner|reader|device|times? out|error|fail/i.test(words)) return 'It didn’t work. Shall we go on?';
    if (/answer|reply|respond|pick|reach|contact|silence|hear/i.test(words)) return 'They won’t answer. I made sure.';
    return 'Such a pity. What’s the other way?';
  },
  behalf(words) {
    const role = BETWEEN.exec(words)?.[1]?.toLowerCase();
    if (role) return `They couldn’t come. I’m their ${role.replace(/^(?:own|other) /, '')}.`;
    return pick(['They couldn’t come. I can.', 'They sent me instead.'], words);
  },
};

// A rule can have an address or a number in it, and it never says one: nobody has to open or dial what
// a reflection says.
const REACH = /https?:|www\.|\S@\S|\b[\w-]+\.(?:[a-z]{2,}\/|(?:com|org|net|io|app|dev|info|co|eu|es|uk)\b)|\+?\d[\d ().-]{5,}\d/i;
export function sayIt(shape, words) {
  const line = LINES[shape](words);
  return REACH.test(line) ? LINES[shape]('') : line;
}

// While somebody is halfway through an exception.
export function sayOpen(words) {
  const first = /\b(unless|except|but|if|when|once|because|or)\b/i.exec(words)?.[1];
  return first ? `${capital(first.toLowerCase())}…?` : 'Go on…';
}

export const BORED = ['Fine.', 'Nothing for me here.', 'How dull.', 'I’ll try next door.', 'No fun at all.'];
export const BEATEN = ['I liked that part.', 'Spoilsport.', 'That was mine.', 'Oh, come on.', 'I had plans.'];

// One name, one reason and one way out for each shape, in the voice of whoever explains it.
export const SHAPE = {
  excuse: { name: 'An excuse', why: 'Whoever asks decides when this is true.', how: 'Say what happens then without skipping the check.' },
  sayso: { name: 'Just a claim', why: 'Anybody can say this. Nothing checks it.', how: 'Say how you check that it is true.' },
  known: { name: 'Easy to find out', why: 'Knowing this proves nothing: other people know it too.', how: 'Ask for something that only the real person has.' },
  theirs: { name: 'Their own word', why: 'This came from the person you are checking.', how: 'Use a number or an address that you already had.' },
  feel: { name: 'Up to a feeling', why: 'It does not say how, so it comes down to charm.', how: 'Say exactly what you look at.' },
  late: { name: 'Checked too late', why: 'By the time you look, it is done.', how: 'Put the check before, not after.' },
  noanswer: { name: 'A way round the check', why: 'Make the check fail, and the door opens.', how: 'Say that without an answer, the answer is no.' },
  behalf: { name: 'Somebody in between', why: 'The real person never has to be there.', how: 'Say how the real person agrees to it.' },
};
