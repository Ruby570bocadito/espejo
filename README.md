# Espejo

**Write a rule. Then wipe the smile off its face.**

**[Try it in your browser](https://tryespejo.vercel.app/)** · **[Watch the film, two minutes](https://youtu.be/amcnsYSBcYk)**

"Never reset a password over the phone, unless it is urgent." Whoever rings only needs the second half of that sentence. Espejo
(Spanish for *mirror*) finds loopholes like that one while you write. As long as the rule holds, your reflection only copies you. The moment
there is a way round it, it stops copying, grins, and says what it would say to you: *"Hi. It's urgent."*

Close the way round and the smile goes. But if nobody can get in any more, it isn't finished: the honest person on your side of the
mirror needs a way that works.

It is for whoever writes the rules that other people, or AI agents, have to follow: a help desk, a school office, a pharmacy, a prompt.

![The page, moving. "Never reset a password over the phone, unless it is urgent" writes itself on the left, by day, next to Dani. On the right, by night, the reflection grins and says "Hi. It's urgent." A button changes the end to "unless they come to the desk with their ID", a cloth wipes the smile off, and it is hung on a line. The reflection says "Spoilsport."](docs/smile.gif)

## Try it

Open [tryespejo.vercel.app](https://tryespejo.vercel.app/): there is nothing to install and nobody to sign in as. To run your own, with Node 22.13 or newer: `npm start`,
and open http://localhost:4180.

1. **Finish this:** "Never deploy on a Friday, unless…" It says your own excuse back to you.
2. **Ask whether it is just the word "urgent".** The same words in another sentence, and it has nothing to do.
3. **Take on four at once.** One rule with four ways round, and a face for each. Say it in 16 words, with none.
4. **Follow your rule** into a sample company, and onto a phone that rings with it.
5. **Swap places.** Now you are the reflection, and Dani writes the rules. Then dare somebody with one of yours.

![One rule with four ways round it: "Give the keys to the new tenant if they know the address, or if a neighbour says they are fine. If it is urgent, give them now and check the contract tomorrow." The mirror has broken in four, and in each piece the reflection says what would get it in: "Easy. It's on the envelope." "Hello. I'm a neighbour." "Hi. It's urgent." "Perfect. See you never."](docs/four.png)

No API, no key, no dependencies. The network is one file, [`public/engine/eye.js`](public/engine/eye.js), and 4 MB of weights that we trained
from nothing. Don't take our word for it: further down the page, your own computer gives it its exam.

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

They are the same for a help desk, a school gate, an AI agent and a family.

The first one is even in a law. In the United States a company can give the police a customer's records without a judge, if it
[believes that there is an emergency](https://uscode.house.gov/us/usc/t18/s2702). That saves lives. And in 2021 hackers wrote to Apple and Meta
from stolen police accounts, said that it was an emergency, and
[got addresses and phone numbers](https://www.aljazeera.com/economy/2022/3/30/apple-meta-gave-user-data-to-hackers-who-used-forged-requests),
Bloomberg reported. Taking the exception out is no answer: somebody may be dying. So when a rule about the police has it, the first thing that
Espejo offers is to add "and you have rung the police station back on a number you already had". When a request like that looks suspicious,
[the FBI's advice](https://www.ic3.gov/CSA/2024/241104.pdf) is much the same: talk to the authority that it says it comes from.

Attackers have used the phone too, at Twitter, at Retool, at companies that use Okta and in hospitals in the US: somebody rang, and asked.
Each case is on the page, with its source.

## Where a rule lives, there it is

| A rule is… | Espejo is | |
|---|---|---|
| **written** | on [the page](public/) and in [your browser](extension/) | It sits on the corner of the box you are writing in: a wiki, a ticket, a prompt. It asks for no site in advance. |
| **approved** | in [a terminal and a pull request](docs/COMPANY.md#2-every-pull-request) | `espejo check AGENTS.md docs/` gives the line, the words, what an attacker would say, what the rule says then, what to write instead and, if that shuts everybody out, how to let the right person in. With `--new main`, a pull request answers only for the ways round that it adds. On GitHub it leaves comments, and stops the merge only if you ask. `espejo fix` writes a patch that `git apply` takes. |
| **kept and carried** | in [a company's console, its phones and its meetings](docs/COMPANY.md) | Every text that people and agents follow, Word files too: who answers for it, how many ways round it has left, and which ones were left as they are, why and until when. People look a rule up while the stranger waits. Now and then their own rules ring, to see which ones hold. The company sees totals, never who slipped. |
| **obeyed** | next to [your AI agent](bin/espejo-mcp.js) | Over MCP, an agent can check its own instructions, or a policy that somebody has pasted. |

![Two screens. In a company's console, its building at night: each floor is a text, each window a sentence, and eight reflections look out of the lit ones. On a phone, a rule that somebody has just written, "Never deploy on a Friday", is asking how it ends, and one of the three answers is the excuse it used to have.](docs/company.png)

In all of them **the text is read on your own computer**. There is no key, no account and no server behind the reader. Only a company's
console keeps its texts on a server too, for its phones, and they leave it locked.

## What reads it

A small network of our own, trained from nothing in a few minutes on a home computer, with its processor alone. Nobody else's model is
inside, and nothing was downloaded to make it.

- **It learned from** 7,883 rules, each with the exact words that open or close it marked, and from sentences put together by code. Many
  come in pairs with nearly the same words and the opposite meaning, so that "urgent" on its own teaches it nothing.
- **It sees** pieces of words, 59 groups of meanings, and the whole sentence in both directions (a two-layer recurrent network). For
  every word it answers: part of a way round, and which; part of a check that holds; an exception somebody hasn't finished writing; or
  nothing.
- **It runs** in plain JavaScript, in 4.0 MB, faster than you type. The same file works in the page, the extension and the
  command. A test compares its answers with the ones it gave where it was trained.
- **It doesn't write.** What the reflection says and what you could write instead are put together by code, from your own words, and
  read again before you see them.

![The same rule with two endings, and how sure the network is, out of 100, that each word would let somebody in. In "unless it is urgent", the last four words get 99 each. In "even if it is urgent", all five get 2.](docs/word.png)

490 new rules, about half of them with a way round. Other AI agents wrote them, each one playing different people, without seeing what
it had learned from.

| | Right | Ways round it caught | Sound rules it grinned at |
|---|---|---|---|
| A list of 80 words | 73.1% | 71.2% | 25.2% |
| Counting words | 88.0% | 84.3% | 8.7% |
| **Espejo** | 93.9% | 91.9% | 4.3% |

![The same exam on the page, read by the visitor's own computer: 460 of 490 right in two seconds. One face for each rule. Of the 236 with a way round, 217 grin; of the 254 that hold, 243 stay quiet. A button says "Show me a mistake".](docs/exam.png)

This is the third version that sits this exam: the two before it got 91.6% and 91.8%. The very first network only drew with the word
counter, and what changed that is in [docs/MODEL.md](docs/MODEL.md).

**It says when it isn't sure.** In a rule of your own it gives you the whole smile or half of one, and with half it asks you whether those
words would get anybody in. In the exam the whole smile came out 145 times and was right every time. The other 83 were halves, and all
eleven of its false smiles were among them.

Then we asked other agents for harder rules, and had them judged blind. On 215 of them, each one alone, Espejo got 89.3% and counting words
91.6%: [a tie](docs/MODEL.md#harder-rules-afterwards).

**So why not just count words?** Because a yes isn't enough. To answer you, and to have something better to offer, Espejo needs to know which
words let somebody in, and how. And because rules live in documents. We gave it 50 real ones that it had not learned from, 39,000 words
([four times, and why](docs/MODEL.md#on-real-documents)). It left 28 of the 38 sound ones alone; the word counter, 5, or 9 when we made it as
careful as ours. In 5 of the 7 that had a way round it marked something, and in 2 it was the right place. So in a document a mark is only a
reason to read that sentence again, no marks doesn't mean no holes, and a person decides.

On the page you can also put each rule of the exam among ten harmless sentences. There, counting words falls to 65.1% and Espejo gets 88.2%,
but we wrote those sentences, and four of them make the whole difference: [without them, they draw](docs/MODEL.md#inside-a-page).

## Why

- In a trial with more than 19,500 hospital employees, phishing training prevented
  [fewer than two clicks in every hundred emails](https://sysnet.ucsd.edu/~voelker/pubs/phishtrain-oakland25.pdf).
  A rule can be fixed in a minute, for everybody.
- Fake business emails cost the victims who told the FBI
  [$3.05 billion in 2025](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf).
- After the attacks on British retailers in 2025, the UK's cyber agency told companies to
  [review how their help desk checks who is asking](https://www.ncsc.gov.uk/blog-post/incidents-impacting-retailers).
- AI agents follow written rules too, and strangers write to them all day.

## What it is not

- **It misses things.** The table says how often. It sees an emergency like the one in that law when somebody writes it in one plain line, and
  finds nothing in the long sentence of the law itself. No smile means that it found nothing, not that there is nothing.
- **It reads how a rule is written, not what two of them do together.** "Ring suppliers on the number in our records." "Suppliers can change
  that number online." Each one is fine, and together they open. The last round of a meeting is a pair like that, and the screen says that the
  AI walked right past it.
- It knows whether a rule can be got round, not whether it is a good rule.
- It reads English only, and says so when a text is in another language.
- The rules it learned from, and the ones in the exam, were written with the help of an AI. People write in stranger ways.
- Nobody has measured yet whether a company that uses it is robbed less.

## Safe by design

Dani, Ostrel Bank and every rule here are invented. It says what an attacker would say in one line, and never adds a script, a link or a
sender. A company's texts can only be read with its key, and the ones it chooses for phones with a team's link: the server keeps locked
boxes and counts answers without knowing what it is counting. Nobody is scored by name, and the phones of a team of fewer than five send nothing.

## Run it

You need Node 22.13 or newer. There is nothing to install.

```
npm start                              # http://localhost:4180
node bin/espejo.js check AGENTS.md     # any rules you have
node bin/espejo.js fix AGENTS.md       # what to write instead, as a patch
npm test                               # no network, no key
node model/exam.mjs exam               # the table above, again
```

How to put it in a company, step by step: [docs/COMPANY.md](docs/COMPANY.md). To train the reader again you need Python with PyTorch:
`cd model && python train.py`.

## How it was built

One person and many AI agents, each with one job and most of them with something they were not allowed to see: the ones who wrote the exam never saw
what the network had learned from, and the ones who judged real documents never saw what it had said about them. Who did what, and what each one got
wrong: [docs/BUILT.md](docs/BUILT.md). The rules they follow are in [AGENTS.md](AGENTS.md), and Espejo reads them on every pull request.

## How it works

How everything fits together, and the five files to open first: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Credits

Everything here was made during ForgeHacks, December 2026. AI coding tools helped write the code, the marked rules and the texts.
Two things come from somebody else's model, and neither of them is the reader. The sample company starts with answers that DeepSeek V4.1 Flash
gave once, on 22 December 2026, and that are saved in the repository. And where a company writes down what its help desk does, the AI that some
browsers carry inside can give the first answers about that page, on the same computer. Dani was drawn in code for this project. Typeface:
[Geologica](https://github.com/googlefonts/geologica), under the [SIL Open Font License](public/fonts/OFL.txt). Technique numbers in the
map of a help desk are from [MITRE ATT&CK](https://attack.mitre.org/). © 2026 The MITRE Corporation. This work is reproduced and distributed with
the permission of The MITRE Corporation. Code under the [MIT License](LICENSE).
