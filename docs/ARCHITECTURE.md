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

## The page a help desk follows

What people practise starts from one page: what a help desk does when somebody is locked out. There the question is not only whether a
sentence has a way round, but whether the page as a whole leaves one. So there is a map.

- **The map** (`public/scenarios/signin.json`) has 16 moves and 11 rules. A move needs some facts and gives one: "call locked out and in a
  hurry" gives *an employee's sign-in has been reset for me*. Eight of the eleven rules are what a public body advises, and three are our own.
- **A way in** is a chain of moves, with none to spare, from what anybody can know to the inside. `graph.js` finds all of them by walking back from
  the goal, and a rule that the page has closes every move with its name. It assumes that one password has already leaked.
- **The fewest rules that would close them all** are found by trying every set, smallest first, so the number is checked and not estimated.
  Of the 84 sets of three that the page in the sample could add, one leaves no way in. Of the 8,192 pages that this map can describe,
  every one can be closed with four rules or fewer, and a test goes through them.
- **Which rules a page has** is for a person to say, with a yes or a no to each question. In Chrome on a computer, the AI that the browser
  carries inside can answer most of them first, and the page stays on that computer (`ui/reader.js`). It is asked three times, in three
  orders, and what isn't clear goes to the person anyway.
- **An answer becomes a sentence.** It is written over the one that undid the rule, or added as the next line. When somebody rewords a sentence,
  that can only open a rule and never close one, until a person has read it again.
- **In the sample company the answers were there already.** They are five readings of its page by a language model
  (DeepSeek V4.1 Flash, on 22 December 2026), from the game that came before the smile, and all it could do was point at sentences by
  number. They are saved in `public/recordings/pages.json`. Nothing here calls it, or any other: a test looks for addresses in the code.

The ways in belong to a teaching map drawn from public advisories. They do not measure anyone's real risk.
