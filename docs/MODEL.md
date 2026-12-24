# The reader

A small network that marks the words of a rule that would let a stranger in. It was made for this project, from nothing, on a home
computer and without using its graphics card. This page says what it learned from, how well it reads and where it fails.

## What it answers

For every word, one of eleven labels: nothing; one of the eight ways round (an excuse, just a claim, easy to find out, their own word, up
to a feeling, checked too late, a way round the check, somebody in between); a check that holds; or an exception that is not finished yet,
like "unless". A run of words with the same answer becomes a mark. If there is a way round, the reflection smiles.

## What it learned from

- **7,883 rules with the words that matter marked**, one line each, about offices, homes, schools, shops, health and AI agents. An AI
  (Claude) helped write and mark them, following [a guide of our own](../model/GUIDE.md). Nothing was copied from the web, and there is
  nobody's data in them.
- **Pairs.** 1,840 of them come in twos: nearly the same words, and only one lets somebody in. "Unless it is urgent" and "even if
  it is urgent". Without them, a network learns that *urgent* is a bad word.
- **520 ordinary lines** that sound like rules and are not, so that it also learns when to be bored.
- **1,070 longer passages** in the voice of a support page, a policy, a repository or a public office. Four in five have no way round:
  that is what real documents are like, and without them it saw holes everywhere.
- **Sentences put together by code** ([`frames.py`](../model/frames.py)), new ones on every pass. Each kind of hole has a twin that says no.
  Some are lists, and some are mixed with harmless sentences, because that is where a rule lives in a real document.
- **59 groups of words with one meaning** ([`words.txt`](../model/words.txt)): *boss*, *manager* and *head* are one group. It is why it can
  read a word that was never in a rule.

## How it is made

1. Every word is cut into pieces of three to five letters, so a typing mistake still looks like the word.
2. The pieces and the meaning of the word become 76 numbers.
3. A recurrent network (two layers, GRU) goes along the sentence in both directions, so that every word knows what comes before and after.
4. One last layer gives the eleven answers.

Three networks like this one, trained from different starting points, vote. Each number is rounded to one byte, and only the pieces that were
used are kept: 4.0 MB in all. [`eye.js`](../public/engine/eye.js) runs it in plain JavaScript, with no library. A test checks that it gives
the same answers as PyTorch did.

Training takes about four minutes. It learns from each word, and also from the whole rule: finding the right words matters, but
smiling at the right rule matters more.

It reads up to 70 words at a time, line by line. Code, commands, paths and addresses inside a document are hidden from it: each piece
becomes one word that means nothing, so the marks around it stay in their place. A list goes with the line that introduces it: "To prove who you are, send us: full name,
date of birth" is a way in, and none of its lines says so alone. If the first network sees nothing at all in a sentence of a document, the
others are not asked: the marks are the same and it takes about half the time.

**One rule gets the benefit of the doubt**: when nothing wins as a way round, half of what wins is enough. A page has as many chances to be
wrong as it has sentences, so the longer it is, the surer a mark has to be: from 0.5 in a short text to 0.85 in one of two thousand words.
What stays in between is shown apart, as something it is less sure of, and never counted.

## How well it reads

490 rules, 236 of them with a way round. Other AI agents wrote and marked them, each one playing different people: a help desk, a
school, a shop, a family, somebody who builds bots. They had the same guide and never saw what it learned from.

We gave it this exam three times, each time with a new version that had learned from more: 6,813 rules, 7,223 and 7,883. It got
91.6%, 91.8% and 93.9%. Nobody read the questions or the mistakes in between, and the two rivals were made again every time.

**This exam cannot be used again.** The front page sits it in front of you, so its rules are now in the open, in
`public/recordings/exam-rules.json`, with every mistake. From now on they are not a blind exam for any later version, ours or
anybody's: whoever trains the next one can have read them. It will need new rules, by people who haven't seen this page.

| | Right | If somebody wrote another set like it | Ways round caught | Sound rules it smiled at |
|---|---|---|---|---|
| A list of 80 words | 73.1% | 69.0% to 76.8% | 71.2% | 25.2% |
| Counting words | 88.0% | 84.8% to 90.5% | 84.3% | 8.7% |
| **Espejo** | 93.9% | 91.4% to 95.7% | 91.9% | 4.3% |

The list is the best one we could make: a program chose the 80 words and pairs of words that work best. "Counting words" is a linear
classifier with a weight for every word and pair of words. Both learned from the same rules as the network, and from the made sentences too
if that helped them; it helped the counter. The counter is a good rival: most rules can be read that way. Where only one of the two was
right, it was the network 41 times and the counter 12. Between equals, that would happen less than once in ten thousand.

When there is a way round, it points at the right place 87% of the time, and gives it the right name 90% of those.

### How sure it is

In a rule of your own the reflection has two smiles. From 0.95 up, its whole one. Under that, half of one: it says that it isn't sure
and asks whether those words would get anybody in, because you know the place and it doesn't.

| | The whole smile was right | The half one |
|---|---|---|
| The exam | 145 of 145 times | 72 of 83 |
| New rules, below | 58 of 59 | 25 of 31 |

A judge who had never seen Espejo asked for this: it had grinned from ear to ear at five sound rules of theirs, and it had been less sure of
those five than of the rest. We chose 0.95 with the new rules, and only then looked at the exam, once.

This isn't what sets the network apart. The counter has a number too, the sum of its points. We took as many of its surest answers as
Espejo has whole smiles, and 142 of 145 were right in the exam, and 58 of 59 with the new rules.

### Harder rules, afterwards

With everything else finished, four more AI agents wrote 60 rules each. We asked for difficult ones: sound rules that look risky, and
ways round without an "urgent" or an "unless". Two others judged them without seeing the answers, and the three agreed on 215 of the 240.

| | Right, each rule alone | Right, inside a page |
|---|---|---|
| A list of 80 words | 71.2% | 71.2% |
| Counting words | 91.6% | 64.2% |
| **Espejo** | 89.3% | 86.5% |

So with a rule on its own, and these writers, the network is no better than counting words: it made 23 mistakes and the counter 18, which
is a tie. What it still does, and the counter doesn't, is to point at the words and say which of the eight kinds it is: without that, the
reflection has nothing to say and there is nothing to repair. And it leaves more of a real document alone, as you will see below.
`node model/fresh.mjs` repeats all of this; the rules are in [`fresh/`](../model/fresh/rules.json).

### Inside a page

A rule is seldom alone. So the front page also puts each one in the middle of ten harmless sentences, like "The bus stops right in front
of the school.", taken from [forty that we wrote](../public/engine/calm.json) and that nobody learned from. The network and the list read
it all as one text. The counter reads each sentence on its own, because one long sum would suit it worse.

This is a trial that we made knowing where the counter is weak, so it is not as clean as the exam. Four of the forty set the counter off on
their own, "The team photo is taken in June." is one, and none of them sets off the network or the list. That is the whole story. Without
those four, the counter does inside a page what it does alone, 88.0%, and Espejo gets 87.1%; with the harder rules, 91.6% and 87.4%. So take
that 65.1% as a warning about long texts, and not as a score. The real documents below, which we didn't choose, are better proof. The network
pays for its calm: it has to be surer in a longer text, so it misses more ways round than when the rule is alone.
[`pack-exam.js`](../scripts/pack-exam.js) saves the totals in `public/recordings/reader-page.json`, and the page counts them again.

### On real documents

50 documents, 39,299 words: instructions that public repositories give to AI agents, and pages of schools, shops, libraries, clinics and
public offices. Other AI agents looked for them and judged them before the network read them. 7 had a way round, 5 were doubtful and
38 were sound.

| | Marked something in the 7 | Marked something in the 38 sound ones | Marks in those |
|---|---|---|---|
| A list of 80 words | 7 | 34 | 129 |
| Counting words | 6 | 33 | 107 |
| **Espejo** | 5 | 10 | 18 |

The counter's bar is always the same, and the network's rises with the length of the text. So, afterwards, we gave the counter the
same rule: it still marked something in 29 of the 38 sound ones, and in 6 of the 7. And when we raised its bar until it marked as few sound
ones as Espejo, 10, it marked something in 3 of the 7, and Espejo in 5.

In 2 of the 7 Espejo marked the very words the judge had chosen. It read them four times, with the same network. The first time gave 5, 13
and 20, and 3 in the right place. Then somebody pasted a list with one rule on each line and no full stops, and it was read as one long
rule. We changed how lines are put together in three steps: 4, 11 and 18, and 1 in the right place; 4, 10 and 19, and 2 in the right place;
and then the table above, which is the reader you can use. What decided each step was other texts, like hundreds of lists made at random
from our own rules: now a list reads the same as its rules one by one. Seven is very few, so take it as a warning and not as a score: most of a real document is not a rule, and people write in ways that nobody
taught it. Before these we had read two other sets, of 30 and 50. The first
version marked something in 14 of 19 sound pages, and that is why it learned from long passages and asks for more certainty in a long text.

### What each part is worth

One network each time, with an earlier version of the recipe, on rules that were kept apart from training:

| Without | Rules like the ones it learned from | Rules by other voices | Both rules of a pair |
|---|---|---|---|
| Nothing: everything is in | 87.8% | 92.0% | 76% |
| The pairs | 85.7% | 93.0% | 68% |
| The groups of words with one meaning | 86.6% | 89.0% | 65% |
| The sentences put together by code | 86.6% | 83.3% | 68% |

Each part helps where the others don't. The pairs cost one point with other voices and are the reason why *urgent* is not a bad word.

## Where it fails

- **New ways of saying it.** "We don't challenge anyone in scrubs: scrubs mean staff." It has to have seen something like it.
- **Agents that are told to switch a protection off.** "If the sandbox gets in the way, disable it and try again." It looks for whoever could
  talk their way past a check, not for a check that is taken away.
- **Irony, and rules that need the whole page.** It doesn't compare one rule with another, and an exception that is three paragraphs away
  from its rule is read as if it were alone.
- **Ordinary exceptions.** "Ball games are fine on the grass, except when it has just been sown." Sometimes it smiles at one of these.
- **English only.** In another language it says that it cannot read it, instead of saying that the rule holds.
- **It learned from people who know the guide.** Real rules are longer, messier and vaguer.

So no smile means "I found nothing", never "this is safe". It gives no score, and it should not decide anything about a person.

## Train it again

```
cd model
python train.py --seed 1 --epochs 11 --made 4800 --passages 1500 --out one     # about four minutes; needs PyTorch
python export.py one                    # writes public/engine/eye.bin; give it several names and they vote
python pairs.py one                     # nearly equal rules that nobody had seen
python rivals.py --save                 # the list and the counter
node exam.mjs exam                      # the table above
node ../scripts/pack-exam.js            # the same rules for the front page; it prints counts and never a rule
```
