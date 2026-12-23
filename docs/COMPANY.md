# Put it to work in a company

You can stop after any of these steps. Each one is useful on its own.

## 1. One text, today

Open the page, press the **+** and paste the text your help desk follows. Nothing leaves the computer, so there is nobody to ask first.

From a terminal, a whole folder:

```
node bin/espejo.js check policies/ AGENTS.md      # where, and what an attacker would say
node bin/espejo.js fix policies/ | git apply      # the repairs, once you have read them
```

It reads Word (`.docx`), Markdown and plain text. `<!-- espejo: fine -->` on a line says that a person has looked at it and it stays.
`--sure 0.8` marks less, and misses more; `--sure 0.5` also shows what it is less sure of.

## 2. Every pull request

```yaml
# .github/workflows/espejo.yml
on: pull_request
permissions: { contents: read }
jobs:
  rules:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }       # the whole history, so that there is something to compare with
      - uses: OWNER/espejo@v1          # wherever you keep your copy
        with:
          new: ${{ github.base_ref }}  # only what this pull request adds
          paths: |                      # one on each line
            AGENTS.md
            policies
```

It comments on the line and puts the repairs in the summary of the run. With `new`, a pull request answers only for the ways round it opens,
and one line says how many were already there; without it, for all of them. A file that is not in that branch yet is new from top to bottom.
From a terminal, before you push, it is `node bin/espejo.js check policies --new main`.

It doesn't stop anything unless you add `fail: 'true'`: in long documents [it is wrong quite often](MODEL.md#on-real-documents), so see
first how it does with yours. It has no secrets to steal: it needs no key and connects to nothing.

## 3. A space for everybody

The console (`/desk/`) and the phones (`/app/`) need the small server in this repository.

```
DATA_DIR=/var/lib/espejo SPACES=1 HOST=0.0.0.0 TRUST_PROXY=1 node server/index.js
```

| | |
|---|---|
| `PORT`, `HOST` | Where it listens. Without `HOST` it only answers on the same computer. |
| `DATA_DIR` | Where it keeps its one file, `espejo.db`. |
| `SPACES` | How many companies may live there. Write `1` if it is only yours; without it, 20. |
| `TRUST_PROXY=1` | Only behind a proxy of yours. |

- **It needs HTTPS**, so put it behind the proxy you already have. Browsers will not lock a box, or install the app, on a page without it.
- **Copy `espejo.db`** together with the files next to it, with the server stopped, or use SQLite's own backup.
- **Keep the key.** It is made in the browser of whoever opens the space, and the server never has it. If you lose it, nobody can open the
  space for you, including us. *Settings* has a button that saves everything in one file.
- **Take a team's link back** and it opens nothing ever again, whoever has a copy.

What is in that file: locked boxes, fingerprints and counters. There is no name, no address and no hour in it.

## 4. People

1. Paste the texts into **Your rules**, or add the files, and close what you agree with. Choose which ones go on people's phones. A space
   holds 150 texts and about 600,000 characters; a longer handbook is kept in parts.
2. Add your **teams**. A team is a name and a link: you never upload a list of people. There is a poster with a square to scan, a message
   ready to send and a table with every link.
3. **Tell them first.** There is a text for that. It works better, and it is fair.
4. Start a **campaign**: two or three rules a week, three minutes on the phone. There are no push notifications, because they would need a
   list of everybody's devices. The app offers to put the days in each person's own calendar.
5. **Results** says which rules hold in real life. No figure appears until five people have answered, and there is no list of who.

## Ten minutes in a meeting

*Campaigns → Open the big screen.* One of your rules comes up in numbered pieces. Everybody says on their phone which one lets them in. The
reflection answers, and then the room closes it together, out loud. The last round is two rules that open each other. The reader does not see
that, and the screen says so: a person has the last word. At the end, what the room wrote goes back into your texts. The rules are only on
that screen: the server and the phones know that there is a question and how many pieces it has, and not what it says. Without a server, or
without phones, it works with hands.

## What to know before you say yes

- It misses things and it marks things that are fine. [How often](MODEL.md). A person decides.
- It reads English. The phone app speaks English and Spanish.
- Whoever holds the console's key could send made-up answers to work out a real one: the figure, not whose it was.
- Nobody has measured yet whether a company that uses it is robbed less.
