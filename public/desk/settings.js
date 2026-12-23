// The company's name and number, its key, and the way out.

import { change, company, ctx } from './ctx.js';
import { printKey } from './papers.js';
import { actions, big, chips, copy, field, head, input, make, p, save, say, section, small, sure } from './parts.js';
import { keyLink } from './start.js';
import { leave } from './app.js';

export function settings() {
  const own = company();
  say('Lose that key and I can’t help you. Nobody can.', 'spying');
  const name = input({ value: own.name, maxLength: 60 });
  const call = input({ value: own.call, maxLength: 30, inputMode: 'tel' });
  const problem = p('', 'problem');
  problem.setAttribute('role', 'alert');
  // Another language draws the section again: what is written and not saved yet goes with it.
  const typed = (all) => { all.name = name.value.trim() || all.name; all.call = call.value.trim(); };
  const key = Object.assign(input({ value: '\u2022'.repeat(22), readOnly: true }), { className: 'key' });
  key.setAttribute('aria-label', 'Your key');
  return [
    head('Settings'),
    make('section', 'part opening', field('Your company', name), field('Your help desk’s number', call, 'It is on everybody’s card, one tap away.'),
      chips('language', 'radio', 'The language of your page and your messages', { en: 'English', es: 'Español' }, [own.language], (value) => change((all) => { typed(all); all.language = value; })),
      problem, actions(big('Save', () => {
        if (name.value.trim()) return change(typed);
        problem.textContent = 'Your company needs a name.';
        return name.focus();
      })),
      p('Every phone shows Espejo in English or Spanish, whatever its owner chose. Only your own page and messages stay in the language you write them in.', 'fine')),
    ctx.sample ? null : section('Your key', p('Whoever has it can see and change everything here. Give it only to the people who run this with you.'), key,
      actions(small('Show it', () => { key.value = keyLink(ctx.space.secret); }), copy('Copy it', keyLink(ctx.space.secret)), small('Print it', () => printKey(ctx.space.secret)))),
    section('Your data', p('One file with everything in this space: the page, the teams, the campaigns and the totals.'),
      actions(small('Download it', () => save('espejo-space.json', 'application/json', JSON.stringify({ company: own, results: ctx.space.state.results }, null, 2))))),
    section('Leaving', p(ctx.sample ? 'The sample only lives in this window.' : 'Close it on this computer and the space stays where it is: your key opens it again. Delete it, and every locked box goes from the server at once, with every team’s link.'),
      actions(small(ctx.sample ? 'Leave the sample' : 'Close it on this computer', () => leave()), ctx.sample ? null : sure('Delete everything', 'For good, for everybody. Sure?', async () => { await ctx.space.remove(); leave(); }))),
  ];
}
