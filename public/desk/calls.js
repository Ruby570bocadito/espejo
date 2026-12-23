// The strange calls that people have reported. They are written by whoever has a team's
// link, so they are shown as words and nothing else.

import { HAPPENED, WANTED } from '../learn/words.js';
import { newSecret } from '../engine/vault.js';
import { change, company, ctx } from './ctx.js';
import { messages } from './messages.js';
import { actions, big, date, head, inWords, capital, make, p, say, section, small, sure, textarea } from './parts.js';

const words = (list, key) => list[key]?.[0] ?? null;

export function notice() {
  const now = company().notice;
  const box = textarea({ rows: 3, maxLength: 280, value: now?.text ?? messages(company()).notice });
  box.setAttribute('aria-label', 'A notice for every phone');
  return section(now ? 'On every phone since ' + date(now.day) : 'Warn everybody',
    p('It sits at the top of every phone until you take it down. People see it the next time they open Espejo.'), box,
    actions(big(now ? 'Change it' : 'Put it on every phone', () => box.value.trim() && change((own) => { own.notice = { id: newSecret().slice(0, 6), day: ctx.day, text: box.value.trim() }; })),
      now ? small('Take it down', () => change((own) => { own.notice = null; })) : null));
}

export function calls() {
  const { reports } = ctx.space.state;
  say(reports.length > 0 ? 'Somebody has been telling on me.' : 'Quiet, isn’t it? I like quiet.', reports.length > 0 ? 'uneasy' : 'amused');
  return [
    head(reports.length === 0 ? 'No strange calls.' : `${capital(inWords(reports.length))} strange ${reports.length === 1 ? 'call' : 'calls'}.`, 'People send these from their phone, without a name unless they leave one. If somebody gave something away, ring them first and thank them: the next one only gets reported if this one went well.'),
    reports.length > 0 && make('ul', 'reports', ...reports.map((one) => make('li', `paper${one.happened === 'something' ? ' urgent' : ''}`,
      make('small', '', [one.day && date(one.day), one.team.name].filter(Boolean).join(', ')),
      p([words(HAPPENED, one.happened) ? `\u201c${words(HAPPENED, one.happened)}.\u201d` : 'It doesn’t say what happened.', one.wanted.map((key) => words(WANTED, key)?.toLowerCase()).filter(Boolean).length > 0 ? ` They wanted: ${one.wanted.map((key) => words(WANTED, key)?.toLowerCase()).filter(Boolean).join('; ')}.` : ''].join(''), 'why'),
      one.more ? p(one.more) : null, one.reach ? p(`Reach them: ${one.reach}`) : null,
      sure('Done with it', 'Delete it for good?', async () => { await ctx.space.drop(one.n); ctx.draw(); })))),
    notice(),
  ];
}
