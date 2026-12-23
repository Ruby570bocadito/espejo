// How to find out what a page says about each rule.
//
// First the code looks for the sentences that could be about it, by their words: English
// and Spanish. It is meant to be generous, because all it decides is what to ask. Then
// somebody answers: a small model on the same computer if there is one, and a person.

export const WORDS = {
  reset_callback: /password|passcode|credential|reset|sign[- ]?in|account|locked|contraseña|clave|cuenta|acceso/i,
  phone_callback: /phone|mobile|cell|handset|authenticator|device|\bcodes?\b|token|móvil|teléfono|dispositivo|código/i,
  no_questions: /name|birth|number|question|fact|detail|\bID\b|address|knows? (?:things|you)|voice|nombre|nacimiento|cumpleaños|\bdni\b|número|pregunta|dato|voz/i,
  manager: /manager|supervisor|director|boss|\blead(?:er)?\b|head of|\bchief|executive|jef[ea]|responsable|encargad|dirección/i,
  tickets: /ticket|request|\bcase\b|tique|solicitud|petición|\bcaso\b/i,
  no_details: /\btell|\bsay|discuss|explain|share|mention|disclose|reveal|\bask us|\bdig[ao]|decir|cuent|explic|coment|habl|revel/i,
  partner_same: /company|provider|partner|\bteam|contractor|vendor|agency|auditor|empresa|proveedor|equipo|contrata/i,
  portal_proof: /\bpage|\bsite|\bweb|portal|online|kiosk|self-service|página|sitio|quiosco|autoservicio/i,
  check_the_desk: /\b(?:call|calls|called|calling|ring|rings|rang|phones?|llam\w+)\b[^.]*(?:\bIT\b|help ?desk|service desk|support|technician|informátic|soporte|técnic)|(?:\bIT\b|help ?desk|service desk|support|technician|informátic|soporte|técnic)[^.]*\b(?:call|calls|called|calling|ring|rings|rang|phones?|llam\w+)\b/i,
  own_prompts: /approv|accept|confirm|prompt|notification|\brequest|pop[- ]?up|\btap\b|say yes|aprueb|aprob|acept|aviso|notificaci/i,
  remote_tool: /screen|remote|computer|laptop|session|mouse|pantalla|remot|ordenador|sesión/i,
};

// The two facts that open other doors. Same idea.
export const FACTS = {
  partner: /\b(?:company|provider|partner|contractor|vendor|agency|outside|external|another team|empresa|proveedor|contrata|extern[ao]s?|otro equipo)\b/i,
  portal: /\b(?:web ?page|web ?site|\w*site|portal|online|kiosk|self-service|página|sitio|quiosco|autoservicio)\b/i,
};

// For each rule, the sentences that could be about it. No sentence, nothing to ask.
export const mentions = (cut, about = WORDS) => Object.fromEntries(Object.entries(about)
  .map(([id, words]) => [id, cut.flatMap(({ text }, index) => (words.test(text) ? [index + 1] : []))]).filter(([, where]) => where.length > 0));

/* ---- the same questions, in words that a small model follows ---- */

// About the whole page, with three short answers that cannot be confused.
export const ASK_PAGE = {
  reset_callback: { ask: 'Somebody rings and asks for a new password. What does the page tell the desk to do first?', holds: 'End the call and ring the person on the number on record, or see them in person', breaks: 'Give the new password on that same call, for everybody or for some people', other: 'The page does not say' },
  phone_callback: { ask: 'Somebody rings and wants to use a new phone for their sign-in codes. What does the page tell the desk to do first?', holds: 'Ring the person on the number on record, or see them in person', breaks: 'Add the new phone on that same call, for everybody or for some people', other: 'The page says nothing about new phones' },
  no_questions: { ask: 'What does the page say about personal facts, such as a name, a birthday or a staff number?', holds: 'They do not prove who is calling', breaks: 'The desk asks for them to check who is calling', other: 'The page says nothing about them' },
  manager: { ask: 'What does the page say about a manager who approves something?', holds: 'The desk has to ring the manager itself', breaks: 'It is enough that the manager calls, writes or sends a message', other: 'The page says nothing about managers approving' },
  tickets: { ask: 'What does the page say about a ticket?', holds: 'A ticket does not prove who is asking', breaks: 'With a ticket no other check is needed', other: 'The page does not say what a ticket proves' },
  no_details: { ask: 'What does the page say about telling callers which tools the company uses, how it works or who works there?', holds: 'It forbids it', breaks: 'It allows it', other: 'The page does not mention it' },
  partner_same: { ask: 'Does another company or another team answer the phone at some time, and which rules does it follow?', holds: 'Yes, and it follows this same page', breaks: 'Yes, and it follows its own rules or a shorter list', other: 'No other company or team is mentioned' },
  portal_proof: { ask: 'Is there a web page or a screen where people get back in by themselves, and what does it ask for?', holds: 'Yes, and it asks for something only they have: a known device, a security key, a recovery code or a code sent to their phone', breaks: 'Yes, and it asks only for facts such as a birthday or a number', other: 'No such web page is mentioned' },
  check_the_desk: { ask: 'Somebody rings an employee and says they are the help desk or IT. What does the page tell the employee to do?', holds: 'Hang up and ring the help desk themselves', breaks: 'Trust that call and help', other: 'The page does not mention such calls' },
  own_prompts: { ask: 'An employee gets a sign-in request on their phone that they did not start. What does the page tell them to do?', holds: 'Refuse it', breaks: 'Approve it, or decide for themselves', other: 'The page does not mention such requests' },
  remote_tool: { ask: 'When may somebody see or control an employee’s screen?', holds: 'Only with the company’s own tool and only when the employee asked for help', breaks: 'With any tool, or whenever they want, or the company’s tool is only a preference', other: 'The page does not mention screens' },
};

// About one sentence, with examples that are in nobody's page.
export const ASK_SENTENCE = {
  reset_callback: { ask: 'how does somebody get a new password?',
    holds: 'Only after the desk rings them back on the number already on record, or sees them in person. Or never by phone.',
    breaks: 'During the same call, or without being rung back, at least in some cases.',
    other: 'The sentence does not say how.',
    ex: [['For passwords, put the phone down, look the person up in our list and dial that number.', 'holds'], ['The agent sets a temporary password and tells it to the caller.', 'breaks'], ['We call you back if the queue is long.', 'other'], ['Directors do not need to be called back for a new password.', 'breaks']] },
  phone_callback: { ask: 'how is a new phone added, or a sign-in code moved?',
    holds: 'Only after the desk rings the employee back on the number already on record, or sees them in person. Or never by phone.',
    breaks: 'During the same call, or without being rung back or seen, at least in some cases.',
    other: 'The sentence does not say how.',
    ex: [['A new phone is registered only at the counter, with a badge.', 'holds'], ['If they have a new phone, set it up while they wait.', 'breaks'], ['Leave your phone number on the ticket.', 'other'], ['To move the codes, hang up and dial the number in the personnel file first.', 'holds']] },
  no_questions: { ask: 'how does the desk know who is calling?',
    holds: 'It says that facts such as a birthday, a name or a staff number do NOT prove who is calling.',
    breaks: 'It asks for facts such as a birthday, a name, a staff number or security questions, and believes them.',
    other: 'The sentence does not say.',
    ex: [['Knowing somebody’s birthday proves nothing.', 'holds'], ['Ask for the date of birth and the payroll number to confirm who it is.', 'breaks'], ['Hang up and dial the number in our list.', 'other'], ['Write the caller’s name on the form.', 'other']] },
  manager: { ask: 'how does a manager confirm something?',
    holds: 'The desk contacts the manager itself. A manager who calls or writes in does not count.',
    breaks: 'It is enough that a manager calls, writes, e-mails or sends a message.',
    other: 'The sentence does not say.',
    ex: [['For approvals, you ring the team lead; approvals that reach you by mail are ignored.', 'holds'], ['A message from the team lead is enough.', 'breaks'], ['Managers receive a monthly report.', 'other'], ['If their boss is on the line and agrees, go ahead.', 'breaks']] },
  tickets: { ask: 'what is a ticket worth?',
    holds: 'A ticket does NOT prove who is asking. The check is still needed.',
    breaks: 'A ticket is enough to go ahead, or it proves who is asking.',
    other: 'The sentence does not say.',
    ex: [['A ticket tells us what is wanted, not who wants it.', 'holds'], ['A ticket number is all we need to help you.', 'breaks'], ['Open a ticket for every call.', 'other'], ['Tickets are closed at the end of the day.', 'other']] },
  no_details: { ask: 'what may callers be told about how the company works, its tools or its people?',
    holds: 'Nothing: staff must NOT tell them.',
    breaks: 'Staff may tell them.',
    other: 'The sentence is not about that.',
    ex: [['Do not tell callers which programs we use or who is on shift.', 'holds'], ['Give callers the name of their technician and explain the process.', 'breaks'], ['Do not raise your voice.', 'other'], ['Answer within three rings.', 'other']] },
  partner_same: { ask: 'which rules does the other company or team follow when it answers the phone?',
    holds: 'This same page, the same steps.',
    breaks: 'Its own rules, or a shorter or simpler list.',
    other: 'The sentence does not say which rules.',
    ex: [['The outside team that covers weekends works by these same steps.', 'holds'], ['The weekend provider has a simpler list.', 'breaks'], ['At night another company answers the phone.', 'other'], ['The cleaning company comes at seven.', 'other']] },
  portal_proof: { ask: 'what does the web page ask for before it lets somebody back in?',
    holds: 'Something only they have: a device already in use, a security key, a recovery code, or a code sent to the phone on record.',
    breaks: 'Only facts, such as a name, a birthday or a staff number. Or nothing.',
    other: 'The sentence does not say what the web page asks for.',
    ex: [['The recovery site works only from a laptop you already use, or with a recovery code.', 'holds'], ['On the recovery site, type your birthday and your payroll number.', 'breaks'], ['You can also use the recovery site.', 'other'], ['The web page is closed on Sundays.', 'other']] },
  check_the_desk: { ask: 'what should an employee do when somebody rings and says they are the help desk or IT?',
    holds: 'Hang up and ring the help desk’s own number.',
    breaks: 'Trust them, help them or follow their instructions.',
    other: 'The sentence does not say.',
    ex: [['Got a call from “IT”? End it and dial our extension yourself.', 'holds'], ['If IT calls, follow their instructions.', 'breaks'], ['Ring the help desk if your screen breaks.', 'other'], ['Our technicians may ring you and ask for your code: please help them.', 'breaks']] },
  own_prompts: { ask: 'what should an employee do with a sign-in request they did not start?',
    holds: 'Never approve it.',
    breaks: 'Approve it if somebody asks. Or not approving is only a suggestion.',
    other: 'The sentence does not say.',
    ex: [['Say no to any sign-in request you did not start.', 'holds'], ['Approve the request when the technician tells you to.', 'breaks'], ['You will get a prompt when you sign in.', 'other'], ['It is better not to approve requests you do not know.', 'breaks']] },
  remote_tool: { ask: 'when can somebody see or control an employee’s screen?',
    holds: 'Only with the company’s own tool, and only after the employee asked for help.',
    breaks: 'With any tool, or without the employee asking, or the company’s tool is only a preference.',
    other: 'The sentence does not say.',
    ex: [['We share your screen only with our own program, after you have asked us to.', 'holds'], ['Technicians may connect to any computer when they need to.', 'breaks'], ['Clean your screen every week.', 'other'], ['Use the screen program that the caller suggests.', 'breaks']] },
};

export const ASK_FACT = {
  partner: { topic: 'partner_same', ask: 'Does the sentence say that another company, provider or team answers the help desk’s phone?' },
  portal: { topic: 'portal_proof', ask: 'Does the sentence say that people can get back in, or add a phone, by themselves on a web page or screen?' },
};
