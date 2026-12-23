# Espejo

**Write a rule. Then wipe the smile off its face.**

"Never reset a password over the phone, unless it is urgent." Whoever rings only needs the second half of that sentence. Espejo
(Spanish for *mirror*) reads a rule while you write it. As long as it holds, your reflection only copies you. The moment there is a way
round, it stops copying, grins, and says what it would say to you: *"Hi. It's urgent."*

Close the way round and the smile goes. But if nobody can get in any more, it isn't finished: the honest person on your side of the
mirror needs a way that works.

![A split screen. On the left, by day, Dani and the rule "Never reset a password over the phone, unless it is urgent", with the exception lit up in orange and a button to take it out. On the right, by night, Dani's reflection has grown and grins, saying "Hi. It's urgent."](docs/smile.png)

## Eight ways round

| What somebody writes | | What it hears |
|---|---|---|
| Never reset a password by phone, **unless it is urgent**. | An excuse | "Hi. It's urgent." |
| **If a manager asks**, share the file. | Just a claim | "Hello. I'm a manager." |
| The child goes with whoever **knows the name of the teacher**. | Easy to find out | "It's all over the parents' chat." |
| If a supplier changes bank, ring **the number in the email**. | Their own word | "Of course. Ring me on this one." |
| **If you recognise the voice**, it is fine. | Up to a feeling | "You know my voice, don't you?" |
| Give admin rights now, **and tell their manager afterwards**. | Checked too late | "By then I'll be gone." |
| **If nobody answers**, let them in. | A way round the check | "They won't answer. I made sure." |
| Only for the patient, **or a friend can pick them up**. | Somebody in between | "They couldn't come. I'm their friend." |

They are the same for a help desk, a school gate, an AI agent and a family. Companies using Okta, Twitter, Retool and hospitals in the
US lost to one of these; each case is on the page, with its source.

## Where it reads

- **The page** (`public/`). Eight rules to fix, and then one of your own.
- **Your browser** (`extension/`). Press its button and it sits on the corner of the box you are writing in: a wiki, a ticket, a
  prompt. It asks for no site in advance.
- **Your repository** (`bin/espejo.js`, `action.yml`). `espejo check AGENTS.md docs/` gives the line, the words, what an attacker
  would say and what to write instead. On GitHub it leaves comments, and stops the merge only if you ask. `espejo fix` writes the
  repairs as a patch that `git apply` takes. SARIF and JSON too.
- **Your AI agent** (`bin/espejo-mcp.js`). An agent can check its own instructions, or a policy somebody pasted, over MCP.
- **Your company** (`public/desk/`, `public/app/`). A console with every text people and agents follow, Word files too, how many ways
  round each one has left, and one click to close what it can. People carry the rules on their phones, look them up while the stranger waits, and get a
  twenty-second lesson when one changes. The reflection also rings them now and then to see which rules hold. The company sees totals,
  never who slipped.
- **Your next meeting** (`public/room/`). One of your rules on the big screen, everybody votes on their phone, and the room closes it
  out loud.

In all of them **the text stays on your computer**. There is no key, no account and no server behind the reader.

## What reads it

A small network of our own, trained from nothing in a few minutes on a laptop's processor. Nobody else's model is inside, and nothing
was downloaded to make it.

- **It learned from** 7,883 rules, each with the exact words that open or close it marked, and from sentences put together by code. Many
  come in pairs with nearly the same words and the opposite meaning, so that "urgent" on its own teaches it nothing.
- **It sees** pieces of words, 59 groups of meanings, and the whole sentence in both directions (a two-layer recurrent network). For
  every word it answers: part of a way round, and which; part of a check that holds; an exception somebody hasn't finished writing; or
  nothing.
- **It runs** in plain JavaScript, in 4.0 MB, faster than you type. The same file works in the page, the extension and the
  command. A test compares its answers with the ones it gave where it was trained.
- **It doesn't write.** What the reflection says and what you could write instead are put together by code, from your own words, and
  read again before you see them.

490 new rules, about half of them with a way round. Other AI agents wrote them, each one playing different people, without seeing what
it had learned from.

| | Right | Ways round it caught | Sound rules it grinned at |
|---|---|---|---|
| A list of 80 words | 73.1% | 71.2% | 25.2% |
| Counting words | 88.0% | 84.3% | 8.7% |
| **Espejo** | 93.9% | 91.9% | 4.3% |

The first version only drew with the word counter. What changed that is in [docs/MODEL.md](docs/MODEL.md).

A whole document is harder. We gave it 50 real ones that it had not learned from, 39,000 words
([four times, and why](docs/MODEL.md#on-real-documents)). It left 28 of the 38 sound ones alone; the word counter, 5. In 5 of the 7 that had a
way round it marked something, and in 2 it was the right place. So it tells you where to look, and a person decides.

## Why

- In a trial with more than 19,500 hospital employees, phishing training made people
  [only 2% less likely to click](https://today.ucsd.edu/story/cybersecurity-training-programs-dont-prevent-employees-from-falling-for-phishing-scams).
  A rule can be fixed in a minute, for everybody.
- Fake business emails cost the victims who told the FBI
  [$3.05 billion in 2025](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf).
- After the attacks on British retailers in 2025, the UK's cyber agency told companies to
  [review how their help desk checks who is asking](https://www.ncsc.gov.uk/blog-post/incidents-impacting-retailers).
- AI agents follow written rules to the letter, and strangers write to them all day.

## What it is not

- **It misses things.** The table says how often. No smile means that it found nothing, not that there is nothing.
- It reads a few sentences at a time, so it doesn't see two rules that contradict each other. It knows whether a rule can be got round,
  not whether it is a good rule.
- It reads English only, and says so when a text is in another language.
- The rules it learned from, and the ones in the exam, were written with the help of an AI. People write in stranger ways.
- Nobody has measured yet whether a company that uses it is robbed less.

## Safe by design

Dani, Ostrel Bank and every rule here are invented. It says what an attacker would say in one line, and never writes a script, a link
or a sender. Texts can only be read by whoever has the company's key: the server keeps a locked box and counts answers without knowing
what it is counting. Nobody is scored by name.

## Run it

You need Node 22.13 or newer. There is nothing to install.

```
npm start                              # http://localhost:4180
node bin/espejo.js check AGENTS.md     # any rules you have
node bin/espejo.js fix AGENTS.md       # what to write instead, as a patch
npm test                               # no network, no key
```

How to put it in a company, step by step: [docs/COMPANY.md](docs/COMPANY.md). To train the reader again you need Python with PyTorch:
`cd model && python train.py`.

## The rest of the house

Before it read any rule, Espejo read one: the page a help desk follows when somebody is locked out. That part is still here, with
Dani's story and an attack graph that counts every way in: [docs/GAMES.md](docs/GAMES.md). How everything fits together:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Credits

Everything here was made during ForgeHacks, December 2026. AI coding tools helped write the code, the marked rules and the texts. The
two earlier games use DeepSeek V4.1 Flash when they are live. Dani was drawn in code for this project. Typeface:
[Geologica](https://github.com/googlefonts/geologica), under the [SIL Open Font License](public/fonts/OFL.txt). Technique numbers in the
games are from [MITRE ATT&CK](https://attack.mitre.org/). © 2026 The MITRE Corporation. This work is reproduced and distributed with
the permission of The MITRE Corporation. Code under the [MIT License](LICENSE).
