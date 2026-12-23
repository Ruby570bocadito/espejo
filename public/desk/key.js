// Somebody left: another key for the space, and nobody loses it on the way.

import { ctx } from './ctx.js';
import { $, actions, make, p, plain, section, sure } from './parts.js';
import { keep, reason } from './start.js';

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

export function anotherKey() {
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
