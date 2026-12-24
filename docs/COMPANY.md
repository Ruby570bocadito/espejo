# Put it to work in a company

You can stop after any of these steps. Each one is useful on its own.

## 1. One text, today

Open the page, press the **+** and paste the text your help desk follows. Nothing leaves the computer, so there is nobody to ask first.

From a terminal, a whole folder:

```
node bin/espejo.js check policies/ AGENTS.md      # where, and what an attacker would say
node bin/espejo.js fix policies/ | git apply      # the repairs, once you have read them
```

It reads Word (`.docx`), Markdown and plain text. In a table each cell is read by itself, so a rule that is split between two cells gets past
it: read your tables yourself. `<!-- espejo: fine -->` on a line says that a person has looked at it and it stays.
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
      - uses: actions/checkout@v7
        with: { fetch-depth: 0 }               # the whole history, so that there is something to compare with
      - uses: Ruby570bocadito/espejo@v1        # or wherever you keep your copy
        with:
          new: ${{ github.base_ref }}          # only what this pull request adds
          paths: |                             # one on each line
            AGENTS.md
            policies
```

It comments on the line and puts the repairs in the summary of the run. With `new`, a pull request answers only for the ways round it opens,
and one line says how many were already there; without it, for all of them. A file that is not in that branch yet is new from top to bottom.
From a terminal, before you push, it is `node bin/espejo.js check policies --new main`.

It doesn't stop anything unless you add `fail: 'true'`: in long documents [it is wrong quite often](MODEL.md#on-real-documents), so see
first how it does with yours. It has no secrets to steal: it needs no key, and what reads your rules connects to nothing.

## 3. A space for everybody

The phones (`/app/`) need the small server in this repository. Without it the console (`/desk/`) still opens: your space stays in that
browser, locked, with its key beside it. Whoever uses that browser can open it and nobody else can join it, which is enough to put your
texts in and mend them.

```
DATA_DIR=/var/lib/espejo SPACES=2 TRUST_PROXY=1 node server/index.js
```

In PowerShell the same line is `$env:DATA_DIR = 'C:\espejo'; $env:SPACES = 2; $env:TRUST_PROXY = 1; node server/index.js`. The folder has to be
one where whoever starts it may write. When it starts, it says how many spaces and teams it has found there.

**It needs HTTPS.** Browsers will not lock a box, or install the app, on a page without it, and Espejo says so instead of opening. Put it
behind the proxy you already have. With [Caddy](https://caddyserver.com), which gets the certificate by itself, this is the whole file:

```
espejo.example.com {
	reverse_proxy 127.0.0.1:4180
}
```

nginx lets one megabyte through unless you say more, and a long handbook needs up to three:

```nginx
location / {
	proxy_pass http://127.0.0.1:4180;
	proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
	client_max_body_size 3m;
}
```

**People's phones have to reach it.** If they are not in your network, that address has to answer from outside it, or through the VPN that
those phones already use. Nobody finds a space or a team without its link, and there is no page that lists them.

| | |
|---|---|
| `PORT`, `HOST` | Where it listens: `4180`, and only for the same computer. `HOST=0.0.0.0` opens it to the network, for a proxy that is on another machine. |
| `DATA_DIR` | The folder where it keeps its database, `espejo.db`. Without it, `data/` inside this repository, which goes if you delete the old version: say another one. |
| `SPACES` | How many spaces may live there; without it, 20. With `2`, yours fits and so does another one if you ever lose the key. |
| `TRUST_PROXY=1` | Only behind a proxy of yours. |

- **To keep it running**, any service manager will do: it is one process, with nothing to install but Node 22.13 or newer. Node 22 warns that
  its SQLite is experimental, and that is all: it works. For systemd there is [a unit below](#a-service-for-linux). On Windows, a task in the
  Task Scheduler that starts with the computer does the same, once you take away three ticks that it comes with: the one that stops it after
  3 days and the two about the battery. Its variables go with the system's.
- **To keep a copy**, `DATA_DIR=/var/lib/espejo node server/copy.js /backup/espejo.db` writes one whole file while the server goes on working.
  Copying the folder by hand is not the same: the last answers may still be on their way to `espejo.db`, and with the unit below
  `/var/lib/espejo` is only a link to the real one.
- **To put a copy back**, stop the server, move away everything that is in the folder, leave the copy there with the name `espejo.db`, owned by
  whoever owns the folder, and start it again. An old `espejo.db-wal` next to it would spoil it. Keep what you moved away until you have
  looked: the phones of a team that is not in the copy keep what they have, and wait.
- **To update it**, make a copy, stop it, put the new version where the old one was and start it again. Not in the middle of a meeting: it would
  have to go on without phones.
- **Keep the key.** It is made in the browser of whoever opens the space, and the server never has it. If you lose it, nobody can open the
  space for you, including us. *Settings* has a button that saves [a copy of everything](#a-copy-of-everything).
- **Take a team's link back** and it opens nothing ever again, whoever has a copy.

What is in that file: locked boxes, fingerprints, counters, and labels that say nothing by themselves. Each space, team and answer has one. A
phone's is another one in every round, so that it can't count twice and nobody can follow it. There are two kinds of day, the last time that a
space was opened and when each call was told, and there is no name of a person or a company, no address and no hour. Calls go after 90 days, and
a space that nobody has opened for 400 days goes with everything in it.

### A service for Linux

With the repository in `/opt/espejo`, this goes in `/etc/systemd/system/espejo.service`, and then `systemctl enable --now espejo`:

```ini
[Unit]
Description=Espejo
After=network.target

[Service]
WorkingDirectory=/opt/espejo
Environment=DATA_DIR=/var/lib/espejo SPACES=2 TRUST_PROXY=1
ExecStart=/usr/bin/env node server/index.js
DynamicUser=yes
StateDirectory=espejo
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

## 4. People

1. Paste the texts into **Your rules**, or add the files, and close what you agree with. A space holds 150 texts and about 600,000
   characters; a longer handbook is kept in parts. A text goes on everybody's phones only when you switch it on. A campaign that asks about it takes it to
   the phones of its own teams, and it leaves them when you stop the campaign. Whoever has the link of one of those teams can read it there.
2. Add your **teams**, with how many people there are in each. A team is a name and a link: you never upload a list of people. There is a
   poster with a square to scan, a message ready to send and a table with every link. There are no accounts, so hang the poster where only
   your people go.
3. **Tell them first.** There is a text for that. It works better, and it is fair.
4. Start a **campaign**: two or three rules a week, three minutes on the phone. There are no push notifications, because they would need a
   list of everybody's devices. The app offers to put the days in each person's own calendar.
5. **Results** says which rules hold in real life. No figure appears until five people have answered, and there is no list of who. The
   phones of a team with fewer than five people, or that does not say how many it has, ring like the others and send nothing: put it together
   with another one. Everybody can read on their phone the number that you wrote.

Each text also says who answers for it (write a role, not a person's name), when somebody last looked at it, and what it said before each of its
last changes, up to twenty. What you leave as it is has a reason and a day, and when that day passes its window lights again. A text that nobody
has looked at for half a year comes up in *To do*. *Practise it → Results → Print the report* puts all of it in one table: what was done and when, and not
that anybody complies with anything.

## When somebody leaves

Whoever had the key still has it. *Settings → Change the key* makes another one in your browser, and the server moves everything to it in one
step: the texts, the teams, their numbers and the calls that people told you about. From that moment the old key opens nothing, in any
browser. A window that still has the space open closes the next time it looks, which is every twenty seconds while nobody is typing in it.

- **The phones go on without noticing.** Whoever left has seen the teams' links too. Tick *New links for the teams too* and those stop as
  well: then the numbers start again, and people have to join again.
- **The space cannot get lost on the way.** The new key is written down in your browser before it is asked for. If the connection fails in
  the middle, the browser tries both the next time and goes on with the one that opens.
- **Everybody who runs this with you needs the new key.** Nobody tells them but you.

What it does not do:

- It cannot make anybody forget what they have read, or take back a copy they have saved.
- An `espejo.db` from before still opens with the old key, and so do the links that you have taken back since. If you ever have to put one
  back, change the key again and take them back again.
- It does not know who has the key. **There is no single sign-on, there are no roles and there is no record of who changed what**: whoever has
  the key can do everything.

## A copy of everything

*Settings → Save a copy* writes one file with the whole space, and every team's link is in it: keep it like the key. *Put a copy back* checks
the file from end to end, shows what there is now and what the file brings, and changes nothing until you say so. Then it does it in one step.

- Teams that are still there keep their link and their numbers. Teams that come back get a new link, and their people have to join again. No
  link is ever taken from the file, because whoever wrote it would know it.
- The totals in the file are for you to read. They do not come back.
- If you have lost the key, open another space and put the copy there. Every team gets a new link. The old space still takes its place on the
  server until nobody has opened it for 400 days, so with `SPACES=1` you have to write a higher number first.

## Ten minutes in a meeting

*Practise it → Campaigns → Open the big screen.* One of your rules comes up in numbered pieces. Everybody says on their phone which one lets them in. The
reflection answers, and then the room closes it together, out loud. The last round is two rules that open each other. The reader does not see
that, and the screen says so: a person has the last word. At the end, what the room wrote goes back into your texts. The rules are only on
that screen: the server and the phones know that there is a question and how many pieces it has, and not what it says. Without a server, or
without phones, it works with hands.

![A big screen and a phone. On the screen, "Never reset a password over the phone, unless it is urgent", in two numbered pieces, with the second one lit. Five slips of paper out of seven are on number 2, the reflection grins and says "Hi. It's urgent.", and a button offers to write "unless they come to the desk with their ID". The phone only asks "Which number lets you in?", with 1, 2 and "No way in".](meeting.png)

## When your own rules ring

*Practise it → Campaigns → In your own words.* The phone starts one of your sentences and asks how it ends. For that it carries the texts you
chose, and their questions, which were made in your browser. What comes back is a total for each text, once five people have answered: how
many were asked and how many knew it, never who, and never which ending they picked. If you change a text in the middle of a week, the answers
already given still count, a question that is gone is swapped for another, and each phone marks the sentences that are new since its owner
last answered.

## What to know before you say yes

- It misses things and it marks things that are fine. [How often](MODEL.md). In the nine texts of an invented company, written by an AI agent
  that played its IT lead, it missed 10 of 28 holes. No marks does not mean no holes: a person decides.
- It reads English. The phone app speaks English and Spanish.
- Whoever has the console's key can do everything there. There is no single sign-on, and there are no roles. When somebody leaves,
  [change it](#when-somebody-leaves).
- Whoever holds the console's key could send made-up answers to work out a real one, and whoever can read the server's file could watch it
  while they come in. They would know what one answer was, and nothing in it says whose. The phone says so too.
- Nobody has measured yet whether a company that uses it is robbed less.
