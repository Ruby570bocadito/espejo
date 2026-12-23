// The company's name and number, its key, and the way out.

import { COPY, putBack, readCopy, teamsBetween } from '../engine/copy.js';
import { change, company, ctx } from './ctx.js';
import { forgetPage } from './page.js';
import { printKey } from './papers.js';
import { $, actions, big, chips, copy, date, field, head, input, listed, make, many, p, plain, save, say, section, small, sure } from './parts.js';
import { forgetRules } from './rules.js';
import { keep, keyLink, reason } from './start.js';
import { leave } from './app.js';

/* ---- somebody left ---- */

const keepNew = (renewed) => keep(`The old one opens nothing any more. Everybody who runs this with you needs the new key.${renewed ? ' Every team has a new link too: people have to join again with it.' : ''}`, renewed ? 'teams' : 'settings');

// On top of every section: a key that has changed and that nobody has kept yet, or one that was
// asked for and got no answer.
export function keyNews() {
  const { rekeyed } = ctx.space;
  if (rekeyed === 'done') return [make('p', 'sample', 'This space has a new key, and the old one opens nothing. ', plain('Keep it now', () => keepNew()))];
  if (rekeyed === 'asked') {
    return [make('p', 'sample', 'You asked for a new key and no answer came, so the old one may still open this space. ',
      plain('Try again', () => { ctx.go('settings'); $('another-key').scrollIntoView({ block: 'center' }); }), ' ',
      plain('Leave it as it is', async () => { await ctx.space.stay(); ctx.draw(); }))];
  }
  return [];
}

function anotherKey() {
  if (ctx.sample) return section('Somebody left?', p('A real space has a key here. You can change it: the old one opens nothing from that moment, and the teams’ phones go on as they were.'));
  if (ctx.space.rekeyed === 'done') return section('Somebody left?', p('Keep the new key first. Then you can change it again.'));
  const renew = Object.assign(make('input'), { type: 'checkbox' });
  renew.setAttribute('role', 'switch');
  const words = p('', 'problem');
  words.setAttribute('role', 'status');
  // Until the server answers, nobody can say which of the two keys is good. So it goes on asking.
  const go = sure('Change the key', 'The old one stops at once. Sure?', async () => {
    go.disabled = renew.disabled = true;
    node.classList.add('keeping');
    words.textContent = 'Changing it…';
    while (go.isConnected) {
      try {
        if (ctx.space.rekeyed !== 'done') await ctx.space.rekey(renew.checked);
        await ctx.space.share();
        await ctx.space.refresh().catch(() => {});
        if (go.isConnected) keepNew(renew.checked);
        return;
      } catch (error) {
        if (error.message !== 'offline') { words.textContent = reason(error); break; }
        words.textContent = ctx.space.rekeyed === 'done' ? 'The key has changed. The teams’ new links are waiting for a connection, so leave this open.' : 'There is no answer, so nobody can say yet whether it has changed. It keeps trying: leave this open.';
      }
      await new Promise((done) => { setTimeout(done, 4000); });
    }
    go.disabled = renew.disabled = false;
    node.classList.remove('keeping');
  }, 'answer');
  const calls = ctx.space.state.reports.length > 0 ? ' The strange calls that are still on your list go too.' : '';
  const node = section('Somebody left?', p('They still have the key. Change it, and the old one opens nothing from that moment, on any computer. The teams’ phones go on as they were.'),
    make('label', 'switch', make('span', '', 'New links for the teams too', make('small', '', `Whoever left has seen those as well. The teams’ numbers start again, and people have to join again.${calls}`)), renew),
    words, actions(go));
  node.id = 'another-key';
  return node;
}

/* ---- a copy, and putting it back ---- */

const contents = ({ book = [], campaigns, page, teams }) => listed([page ? 'a page' : 'no page', many(book.length, 'text'), many(teams.length, 'team'), many(campaigns.length, 'campaign')]);
const which = (title, teams) => (teams.length > 0 ? make('p', '', make('b', '', `${title}: `), `${listed([...teams.slice(0, 8).map(({ name }) => `“${name}”`), ...(teams.length > 8 ? [`${teams.length - 8} more`] : [])])}.`) : null);

// What there is now, what the copy brings, and what happens to each team. Nothing has changed yet.
function compare(found, leaveIt) {
  const now = company();
  const seen = JSON.stringify(now);
  const { stay, back, go } = teamsBetween(now, found.company);
  const wrong = p('', 'problem');
  wrong.setAttribute('role', 'alert');
  const put = sure('Put it back', 'It takes the place of everything here. Sure?', async () => {
    put.disabled = true;
    try {
      await ctx.space.change((all) => {
        if (JSON.stringify(all) !== seen) throw new Error('This space has changed in the meantime. Choose the file again to see what there is now.');
        Object.assign(all, putBack(all, found.company));
      });
    } catch (error) {
      wrong.textContent = reason(error);
      put.disabled = false;
      return;
    }
    forgetPage(); forgetRules();
    await ctx.space.refresh().catch(() => {});
    ctx.go(back.length > 0 ? 'teams' : 'today');
  }, 'answer big');
  const node = make('div', 'sheet part keeping',
    make('h3', '', `A copy of ${found.company.name}${found.day ? `, saved on ${date(found.day, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.`),
    found.company.name === now.name ? null : p(`That is not the company that is open here, which is ${now.name}.`, 'problem'),
    make('p', '', make('b', '', 'Here now: '), `${contents(now)}.`), make('p', '', make('b', '', 'In the copy: '), `${contents(found.company)}.`),
    which('These teams keep their link and their numbers', stay), which('These come back with a new link, and people have to join again', back), which('These are not in the copy, so they go, with their link and their numbers', go),
    p('The totals in the file do not come back: numbers only ever come from the phones. Whatever is here now and is not in the copy goes, so save a copy of this first if you may want it.'),
    wrong, actions(put, plain('Leave it', leaveIt)));
  node.tabIndex = -1;
  return node;
}

function yourData() {
  const wrong = p('', 'problem');
  wrong.setAttribute('role', 'alert');
  const files = Object.assign(make('input'), { type: 'file', accept: '.json,application/json', hidden: true });
  const bring = small('Put a copy back', () => files.click());
  const node = section('Your data', p('One file with everything in this space: the page, the texts, the teams, the campaigns and the totals. This file has every team’s link in it. Keep it like the key.'),
    wrong, actions(small('Save a copy', () => {
      const text = JSON.stringify({ day: ctx.day, company: company(), results: ctx.space.state.results }, null, 2);
      save(`espejo-copy-${ctx.day}.json`, 'application/json', text);
      wrong.textContent = readCopy(ctx.map, text) ? '' : 'The file is saved, but something in it is not as it should be, and it could not be put back.';
    }), bring), files);
  files.addEventListener('change', async () => {
    const [file] = files.files;
    if (!file) return;
    const found = file.size <= COPY.file ? readCopy(ctx.map, await file.text().catch(() => '')) : null;
    files.value = ''; // so that the same file can be chosen again
    node.querySelector('.sheet')?.remove();
    wrong.textContent = found ? '' : 'That is not a copy that Espejo saved, or somebody has changed it. Nothing here is different.';
    if (!found) return;
    const sheet = compare(found, () => { sheet.remove(); bring.focus(); });
    node.append(sheet);
    sheet.focus();
  });
  return node;
}

/* ---- the section ---- */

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
  const wait = p('', 'problem');
  wait.setAttribute('role', 'alert');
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
      actions(small('Show it', () => { key.value = keyLink(ctx.space.secret); }), copy('Copy it', () => keyLink(ctx.space.secret)), small('Print it', () => printKey(ctx.space.secret)))),
    anotherKey(),
    yourData(),
    section('Leaving', p(ctx.sample ? 'The sample only lives in this window.' : 'Close it on this computer and the space stays where it is: your key opens it again. Delete it, and every locked box goes from the server at once, with every team’s link.'),
      wait, actions(small(ctx.sample ? 'Leave the sample' : 'Close it on this computer', () => {
        if (!ctx.space.rekeyed) return leave();
        wait.textContent = 'There is a new key that nobody has kept, and this computer has the only copy. See to it first.';
        return null;
      }), ctx.sample ? null : sure('Delete everything', 'For good, for everybody. Sure?', async () => { await ctx.space.remove(); leave(); }))),
  ];
}
