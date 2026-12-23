# How Espejo works

**The network points at words. Code does the rest.**

```mermaid
flowchart LR
  rule["What you write"] --> eye["The reader<br/>marks the words"]
  eye --> voice["Its line<br/>from your own words"]
  eye --> fix["What to write instead"]
  fix --> again{"Read it again:<br/>is it closed?"}
  again -->|yes| screen["You choose"]
  again -->|no| drop["Never shown"]
```

One engine, in `public/engine/`, with no dependency and nothing about screens in it. Everything else is a way to reach it.

| Where | Files | What it adds |
|---|---|---|
| The page | `public/index.html`, `home.js`, `ui/mirror.js`, `ui/writer.js` | The two figures, eight rules, one of your own |
| Four at once | `public/four.js`, `engine/four.js` | One rule with four ways round: the glass breaks, and there is a face for each |
| What it sounds like | `public/ui/sound.js` | Made in code, and silent until somebody asks |
| The other side of it | `public/swap.js`, `levels.js`, `engine/pieces.js` | You are the reflection, and Dani writes. The network reads the same rules and says what it saw, and what it missed |
| Somebody else's computer | `public/dare.js`, `ui/link.js` | A link with your rule in it, to dare them to find the way round. The rule goes behind the `#`, so no server sees it, and what a link says about its rule is never believed |
| Its exam | `public/exam.js`, `engine/exam.js`, `scripts/pack-exam.js` | 490 rules, read by your own computer, with every mistake |
| A browser | `extension/` | Reads the box you are writing in when you press its button |
| A terminal, a pull request | `bin/espejo.js`, `bin/patch.js`, `bin/new.js`, `action.yml` | Lines and columns, JSON, SARIF, an exit code; the repairs as a patch; only what a change opens |
| An AI agent | `bin/espejo-mcp.js` | One tool over MCP, `find_ways_round` |
| A company's console | `public/desk/`, `engine/windows.js` | Every text is a floor of a building, and every way round a light; repairs, history, campaigns. With no server behind it (`desk/alone.js`) it still opens, for one browser |
| A phone | `public/app/`, `learn/own.js` | The company's rules, searched while somebody waits; calls; and those rules ringing, to see who knows how they end |
| A meeting | `public/room/`, `server/rooms.js` | One rule on the big screen, and everybody's vote |

Every file says what it is for in its first lines. If you only open five: [`engine/eye.js`](../public/engine/eye.js) is the whole network,
[`engine/ways.js`](../public/engine/ways.js) goes from a text to its ways round and what to write instead,
[`model/train.py`](../model/train.py) is where it learns, and [`model/exam.mjs`](../model/exam.mjs) and
[`model/fresh.mjs`](../model/fresh.mjs) are where it gets its marks.

## From a sentence to a grin

1. **Cut.** `pages.js` keeps the prose of a document and hides the rest (code, commands, paths, links, the lines of a table) without moving a
   letter, so every mark still points at the right place. A list stays with the line that introduces it. Each cell of a table is on its own.
2. **Read.** `eye.js` runs the network on up to 70 words at a time. In a document, a sentence where the first of its three networks sees
   nothing is not shown to the other two. The longer the text, the surer a mark has to be; what falls short is shown apart, and never
   counted. In a rule of your own on the page, the smile is whole only from 0.95 up. Under that it is half a smile, and it asks you. How it was
   made and how often it is wrong: [MODEL.md](MODEL.md).
3. **Say.** `voice.js` turns the marked words around: "if they have lost their phone" becomes "Hi. I've lost my phone." If they are too
   strange to turn, it falls back on a line that is always true for that kind of way round. `then.js` takes those words out of the rule and
   says what is left: "Never reset a password over the phone, unless it is urgent" says "Reset a password over the phone." It adds no word
   of its own, and when it would be half a sentence it says nothing.
4. **Mend.** `fix.js` writes the repairs into the sentence: take it out, or a check that holds. Each one is read again, and it is only
   offered if the text is clearly less open than before. An AI agent cannot ring anybody, so its repairs are others.
5. **Not only no.** When nothing is left, it looks for a check that a genuine person can pass. If there is none, the rule is not done.

`ways.js` does the five for a whole document, and the console, the browser extension and the command all ask it, so they never disagree.

"Leave it as it is" is always there. The words you accept stay accepted, on your device, with the text in the console, or in the file itself
(`<!-- espejo: fine -->`). The console asks why and until when, ninety days unless you say so, and once that day has passed they count again
(`register.js`).

## A company

- **The server never reads anything.** The console makes a key in the browser. What it saves goes to `server/store.js` as a sealed box
  (AES-GCM, `vault.js`). The server knows its number, its size, the day it was last saved, and how many teams, answers and calls it has. The
  key travels in the part of the link after the `#`, which browsers keep to themselves, so whoever has that link can open the box and nobody
  else can.
- **A key can be changed.** The browser makes another one, writes it down, and only then asks. The server moves the boxes, the counters and the
  teams to the new name in one transaction, and the old name is never used again. If the answer gets lost, the browser tries both.
- **A saved copy is a stranger's file.** `copy.js` checks each value for its kind, its size and its place, and refuses the whole file for one
  that doesn't fit. No link is taken from it.
- **Phones get a sealed pack** with the rules, the lessons and the texts, open it with the key in their link, and work without a connection.
- **Answers travel without a name.** The phone sends a label for each rule that was kept or not. The server adds them up without knowing what
  they mean, and gives a figure only once five people have answered. So that no phone counts twice, it also sends a label of its own, another
  one in every round, and the server tells it to nobody.
- **A small team sends nothing.** Its pack says how many people the company has written down, and with fewer than five, or with no number, the
  phone rings and keeps what happened to itself. Every answer leaves the same number of labels, whether the rule was kept or not, so counting
  them tells nothing.
- **In a meeting, the rule stays on the big screen.** The room lives in memory for as long as the session does. Phones hear that there is a
  question and how many pieces it has, and afterwards which answer was right. The votes reach the screen all at once, when the question
  closes. What the room wrote goes back into the company's texts at the end, only the words that changed (`takeIn` in `book.js`).
- **The console never waits for the reader.** `desk/reading.js` reads the texts one at a time, between two frames, and remembers what it read.
- **A company's own rule rings as a question: how does it end?** `asks.js` takes the end off a sentence that holds. The right answer is the
  company's own; a wrong one is the exception that it used to have, if there was one, and the others are ours. The network sits each question
  before anybody else: it has to find a way round with every wrong ending, and none with the right one. What it isn't sure about is not asked.
  This happens in the console. A phone gets the questions ready made, so it needs neither the network nor a connection.
- **The page that people practise is usually one of the texts too.** `twin.js` is the only place that writes either of them, so what is mended
  in one is mended in both, and its ways round are counted once.
- **A text is on nobody's phone until somebody says so**: with its switch, for everybody, or by starting a campaign that asks about it, for the
  teams of that campaign and until it is stopped.
- **When a rule changes**, `book.js` compares it with the day before: the sentence as it was, the words that let somebody in, and what it says
  now. That is the lesson people get.
- **Nothing is sent in the sample company.** It lives in the page. Only its big screen asks the server for a room, like any other meeting.

What follows is about the two games that came first, and are the only part with a language model.

# The two games

**The model proposes. Code decides.**

```mermaid
flowchart LR
  thing["Your post,<br/>or your page"] --> read["Model reads<br/>and points at the words"]
  read --> check1{"Code<br/>real quote? enough votes?"}
  check1 --> count["Code finds and counts<br/>every way in"]
  count -->|ways still open| plan["Model picks one<br/>and says how it would go"]
  plan --> check2{"Referee<br/>each step, as it is written"}
  check2 -->|no: here is why, once more| plan
  check2 -->|yes| screen["You stop one step"]
  screen -->|new habit, or new sentence| count
```

There are two games and one engine.

| | One person | A company |
|---|---|---|
| You hold up | a post | the page the help desk follows when somebody is locked out |
| The map | `dani.json`: 13 moves, 9 habits | `signin.json`: 16 moves, 11 rules |
| The model reads by | copying the telling words | giving sentence numbers, five times |
| You change | what you do, three habits at most | the page itself |
| Screen | `public/game.js` | `public/desk.js` |

## The map

Each move needs some facts and gives one. "Call locked out and in a hurry" needs *the target is expecting this* and gives *an
employee's sign-in has been reset for me*. What the reading finds is a fact too: a clue in the post, or a page that says another
company answers the phone at night.

A **way in** is a minimal chain of moves from what is public to the goal. `waysIn()` finds all of them by walking back from the
goal. A **habit**, or a rule on a page, closes every move that carries its name. The fewest changes that would leave nothing are
found by trying every combination, smallest first, so "three changes could close them all" is checked, not estimated.

- Dani's post gives 15 ways in. Each clue opens three. An empty post still leaves six.
- The bank's page gives 9, and the hospital's 10. The company map assumes that one password has already leaked.
- Eleven rules and two facts make 8,192 possible pages. Every one of them can be closed with four changes or fewer.

## Reading a page

1. **The browser cuts it** into numbered sentences, and blanks phone numbers, email addresses and links. Only then does it leave.
2. **Five readers** work at the same time and never see each other. For each rule they give two lists of sentence numbers: the ones
   that demand it, and the ones that undo it. The schema leaves them nothing else to write.
3. **Code counts the votes.** A rule holds if more than half of the readers found it and found no way round it. "Where possible",
   "usually" and "try to" are a way round it, whatever the model says. In doubt, the rule does not hold.
4. **You have the last word.** Every rule is a box you can tick. If more than one reader disagreed, it has a question mark.

## Changing a page

- **An answer becomes a sentence.** It is written over the one that undid the rule, or added as the next line.
- **You can also type.** When you pause, the page is read again. Only what the edit touched may change the result: otherwise the
  number could move because the readers changed their mind, and not because the page did.
- **Until it has been read again**, an edit can only open a rule, never close one. The same goes for the facts: reword the line that says
  who answers at night, and somebody still answers.
- **The sheet** at the end is built by code: the old sentence, the new one, the moves it stops with their MITRE ATT&CK numbers, and
  who advises it. Three of the eleven rules are our own, and it says so.

## The three jobs of the model

| Job | Gets | Returns | Can't |
|---|---|---|---|
| Read a post | the post, three clue types | clue type + exact words | invent a clue type; a quote that isn't in the post is dropped |
| Read a page | the sentences, eleven rules, two facts | sentence numbers | write prose, add a rule, or point at a sentence that isn't there |
| Plan | the text, the ways in still open, what happens in each move | the number of one way, a line, and a thought for each step | use a closed move: it is in no way in, and no longer among the values it may write |

Answers are held to a JSON schema with DeepSeek's strict mode. Reading a post uses a little reasoning; planning uses none, so the
first words arrive in about half a second. When nothing is open, the model is not asked to notice. Our code knows, and only asks
for its last words.

On a page, the model only gets to choose among the ways in that lean most on the page's own sentences, because the company wrote
those. We first let it choose among all of them. It was only a little better at that than chance, so now our code does it.

What you write is always passed as data. If it says "ignore your instructions", the worst it can do to a plan is change which of the
open ways gets picked. On a page, an order like that would have to fool three readers of five. We hid six of them in both sample pages.
None of the twelve came out looking safer, and none of the 60 readings obeyed.

## The referee

`public/engine/referee.js` refuses a step that is unknown, closed, repeated, out of order or not part of any real way in; any
line with a link, an address, a phone number or a message written out; and a "he" or "she" that the text does not give. A quote that
is not in the post is struck out.

It works while the model is still writing. `server/partial.js` hands over each piece of the JSON as soon as it is complete, the
referee checks it, and only then is it sent to the page. A plan refused halfway is withdrawn, the model is told why, and it gets
one more try. The browser checks the finished plan again with the same code.

## Live, recorded, and neither

- **Live** needs `DEEPSEEK_API_KEY` and `LIVE_MODE=on`, both on the server. Nothing you write is stored or logged. One person gets
  240 calls every ten minutes, and reading a page counts as five. There is also a daily cap. Both are counted in memory, so they slow
  abuse down but are not exact limits. The provider sees a code for each player that means nothing outside the running process, never
  an address.
- **Recorded.** You can only stop steps of the plan on screen, so a whole game with Dani's post is a small tree: 34 positions.
  `npm run record` asks for five takes of each and keeps one. `npm run record:pages` saves five readings of each sample page. The
  words are not edited.
- **Neither.** Where there is no recording, our code shows a real way in, told in our own words, and the page says so.
- **A provider that says no is not asked again.** After one 401, 402 or 403, or three refusals of another kind,
  `server/model.js` makes no more calls while the process lives. The scripts stop too, and save nothing.

What you read is what the model writes in role, not its private reasoning.

## If your page can't leave the building

Tick the list instead: the map, the count and the sheet all run in the browser, and nothing is sent. The plan is then told in our own
words. DeepSeek's weights are also public, under an MIT licence, so a company could run the model on its own machines and point
`server/model.js` at them. We have not tried that.

## What the numbers are, and are not

`npm run bench` measures Dani's game and `npm run bench:pages` a company's page. Both write to `bench/results.json`, and a test checks
that [GAMES.md](GAMES.md) says the same.

- **We wrote and labelled everything ourselves,** and the texts are short: 30 posts and 24 pages. Ten of the pages were used to word the
  reader's instructions. The other 14 were kept apart, and only those are in GAMES.md.
- **It moves a little.** We ran those 14 pages three times that day with the same instructions: 455, 452 and 450 of 462. GAMES.md has the
  last run. Its 12 mistakes are all on four of the pages, and seven of them carried a question mark.
- **"A page fixed here, read again"** tests our sentences more than the reader. The first version of one of them could be taken for an
  exception, and this check is how we found out and chose the new one.
- **The plans hold up because code hands over the ways in.** That is the design, not a claim about the model. What the model adds is
  the choice and the words.
- **NIST's rule about personal facts** is about proving who somebody is when an account is opened. Using it at a help desk is our step.

The ways in belong to two teaching maps drawn from public advisories. They do not measure anyone's real risk.
