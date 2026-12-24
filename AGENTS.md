# Rules for the AI agents that work here

Most of Espejo was written by AI agents, several at a time. These are the rules they follow. Espejo reads this page on every pull request, and
a rule with a way round it does not go in.

## What stays as it is

- The network is frozen. Never change `public/engine/eye.bin`, `public/engine/list.json` or the way `pages.js` cuts a text. Every figure in the
  README was measured with them.
- Never open, print or copy the rules in `model/exam/`. `node model/exam.mjs exam` gives the totals, and the totals are all that anybody needs.
- Never weaken a test to make it pass. If a test is wrong, explain why in the pull request and leave the test alone.

## What people read

- Every figure on a page comes from a saved run in `public/recordings/`, or is counted on the spot.
- Short, plain English. The phone has every sentence twice, in English and in Spanish.
- Write one line of what an attacker would say. Never write a script, a link or a sender that somebody could use.
- Nobody is scored by name.
- A company's text leaves the browser sealed, or it does not leave it. Only the two old games talk to a language model, when live mode is on, and
  their page says so.

## The code

- Plain JavaScript, no dependencies, no build step. Names are short, common words. A comment says why, never what the next line does.
- What decides goes in `public/engine/`, without a screen, and has a test that fails when the logic is broken.
- Orange only ever means that a way in is open.
- Everything works with the keyboard, at 320 pixels, and with motion turned off.

## Several at a time

- Each agent has its own copy of the repository and its own list of files. Only change the files on your list.
- Run `npm test` and open the page in a browser before you hand in. Say plainly what does not work.
- A pull request is joined by somebody who did not write it.
- Publishing, spending money and calling a language model are decided by the owner of this repository, in person, every time.
