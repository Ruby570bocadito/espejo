"""Trains the reader from nothing. python train.py [--epochs 30] [--seed 1] [--out run]"""
import argparse
import copy
import json
import random
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn

import frames
from rules import BUCKETS, HOLES, KINDS, LABELS, Swapper, case, cut, families, grams, held_out, kinds, label, load, vary

HERE = Path(__file__).parent
WITHOUT = set()  # to find out what a part is worth: "pairs", "plain", "meanings"
KEEP = {"apart": True}  # False for the last training: it learns from the rules used to choose, too. The exam is never here.


class Reader(nn.Module):
    def __init__(self, size=48, hidden=80, sense=24, layers=2, drop=0.4):
        super().__init__()
        self.words = nn.EmbeddingBag(BUCKETS, size, mode="sum")
        nn.init.normal_(self.words.weight, std=0.02)
        self.kinds = nn.EmbeddingBag(KINDS, sense, mode="sum")
        nn.init.normal_(self.kinds.weight, std=0.1)
        self.drop = nn.Dropout(drop)
        self.gru = nn.GRU(size + sense + 4, hidden, num_layers=layers, bidirectional=True, batch_first=True, dropout=drop)
        self.out = nn.Linear(2 * hidden, len(LABELS))

    def forward(self, batch):
        (ids, offsets, weights), (senses, starts), extra, lengths, shape = batch
        x = self.words(ids, offsets, per_sample_weights=weights).view(*shape, -1)
        k = self.kinds(senses, starts).view(*shape, -1)
        x = torch.cat([self.drop(x), nn.functional.dropout(k, 0.15, self.training), extra], -1)
        packed = nn.utils.rnn.pack_padded_sequence(x, lengths, batch_first=True, enforce_sorted=False)
        h, _ = nn.utils.rnn.pad_packed_sequence(self.gru(packed)[0], batch_first=True, total_length=shape[1])
        return self.out(self.drop(h))


def collate(items, rng=None, forget=0.0):
    """Items are lists of (token, from, to, label). With rng, some words are forgotten so that structure has to be enough."""
    longest = max(len(item) for item in items)
    ids, offsets, weights, senses, starts = [], [], [], [], []
    extra = np.zeros((len(items), longest, 4), np.float32)
    gold = np.full((len(items), longest), -100, np.int64)
    for row, item in enumerate(items):
        for col in range(longest):
            offsets.append(len(ids))
            starts.append(len(senses))
            if col >= len(item):
                continue
            token, _, _, name = item[col]
            pieces, sense = grams(token), [] if "meanings" in WITHOUT else kinds(token)
            if rng and rng.random() < forget:
                pieces = [] if rng.random() < 0.6 else pieces[1:]
                sense = [] if rng.random() < 0.25 else sense
            senses += sense
            ids += pieces
            weights += [max(1, len(pieces)) ** -0.5] * len(pieces)
            extra[row, col] = case(token)
            gold[row, col] = name
    batch = ((torch.tensor(ids), torch.tensor(offsets), torch.tensor(weights)), (torch.tensor(senses, dtype=torch.long), torch.tensor(starts)), torch.from_numpy(extra), torch.tensor([len(item) for item in items]), (len(items), longest))
    return batch, torch.from_numpy(gold)


def batches(items, size, rng=None):
    order = sorted(range(len(items)), key=lambda i: len(items[i]) + (rng.random() * 6 if rng else 0))
    chunks = [order[i:i + size] for i in range(0, len(order), size)]
    if rng:
        rng.shuffle(chunks)
    return chunks


def predict(models, items):
    """The mean of the models' probabilities, item by item."""
    out = [None] * len(items)
    with torch.no_grad():
        for chunk in batches(items, 256):
            batch, _ = collate([items[i] for i in chunk])
            p = sum(torch.softmax(model(batch), -1) for model in models) / len(models)
            for row, i in enumerate(chunk):
                out[i] = p[row, :len(items[i])].numpy()
    return out


def spans(item, p, gap=2):
    """Runs of words where a hole is the likeliest reading: [(first, last, shape, score)]"""
    hole = p[:, 1:9].sum(1)
    inside = [bool(max(HOLES, key=lambda c: p[i, c]) and hole[i] > max(p[i, 0], p[i, 9], p[i, 10])) for i in range(len(item))]
    runs = []
    for i, yes in enumerate(inside):
        if not yes:
            continue
        if runs and i - runs[-1][1] <= gap and hole[runs[-1][1]:i + 1].min() > 0.15:
            runs[-1][1] = i
        else:
            runs.append([i, i])
    out = []
    for a, b in runs:
        if not any(item[i][0][0].isalnum() for i in range(a, b + 1)):
            continue
        votes = p[a:b + 1, 1:9].sum(0)
        out.append((a, b, int(votes.argmax()) + 1, float(hole[a:b + 1].max())))
    return out


def gold_spans(item):
    out = []
    for i, (_, _, _, name) in enumerate(item):
        if name in HOLES:
            if out and out[-1][1] == i - 1 and out[-1][2] == name:
                out[-1][1] = i
            else:
                out.append([i, i, name])
    return out


def smile_loss(logits, gold):
    """One answer for the whole rule: its most suspicious word against whether there is a way round it at all."""
    hole = torch.logsumexp(logits[..., 1:9], -1) - torch.logsumexp(torch.cat([logits[..., :1], logits[..., 9:]], -1), -1)
    real = gold >= 0
    top = torch.logsumexp(3 * hole.masked_fill(~real, -1e4), 1) / 3
    return nn.functional.binary_cross_entropy_with_logits(top, ((gold >= 1) & (gold <= 8)).any(1).float())


def score(items, probs, line=0.5):
    """Does it smile when it should, and does it point at the right words?"""
    tp = fp = fn = tn = found = right = marks = pointed = aimed = 0
    for item, p in zip(items, probs):
        guess = [s for s in spans(item, p) if s[3] >= line]
        gold = gold_spans(item)
        tp += bool(gold and guess); fp += bool(guess and not gold); fn += bool(gold and not guess); tn += not gold and not guess
        marks += len(gold); aimed += len(guess)
        for a, b, shape in gold:
            hit = [s for s in guess if min(b, s[1]) - max(a, s[0]) + 1 >= 0.4 * (max(b, s[1]) - min(a, s[0]) + 1)]
            found += bool(hit); right += any(s[2] == shape for s in hit)
        pointed += sum(any(min(b, s[1]) >= max(a, s[0]) for a, b, _ in gold) for s in guess)
    n = max(1, len(items))
    return {"items": len(items), "right": round((tp + tn) / n, 4), "caught": round(tp / max(1, tp + fn), 4), "false_smiles": round(fp / max(1, fp + tn), 4),
            "marks_found": round(found / max(1, marks), 4), "marks_precise": round(pointed / max(1, aimed), 4), "shape_right": round(right / max(1, found), 4)}


def data():
    train, tune = [], {}
    for path in sorted((HERE / "data").glob("*.txt")):
        for (text, marks), key in families(path):
            if held_out(key):
                tune.setdefault(path.stem, []).append(label(text, marks))
            if (not KEEP["apart"] or not held_out(key)) and path.stem.split("-")[0] not in WITHOUT:
                train.append((text, marks))
    if not KEEP["apart"]:
        train += load(HERE / "tune" / "people.txt")
    return train, tune


def pairs_right(items, probs, line=0.5):
    """Of the pairs, open and closed with nearly the same words, how many are both read right."""
    said = [any(s[3] >= line for s in spans(item, p)) for item, p in zip(items, probs)]
    both = [a and not b for a, b in zip(said[::2], said[1::2])]
    return round(sum(both) / max(1, len(both)), 4)


def people():
    """Rules by writers whose sentences are not in the training data."""
    path = HERE / "tune" / "people.txt"
    return [label(*item) for item in load(path)] if path.exists() else []


def passage(calm, open_, rng):
    """A paragraph as documents have them: several sentences, nearly all of them harmless, and now and then one that is not."""
    parts = [frames.parse_made(frames.fill(rng.choice(frames.SOUND8), rng)) if rng.random() < 0.25 else rng.choice(calm) for _ in range(rng.choice((1, 2, 2, 3)))]
    if rng.random() < 0.3:
        parts.insert(rng.randrange(len(parts) + 1), rng.choice(open_))
    if rng.random() < 0.15:
        parts.append(frames.parse_made(frames.fill(frames.listed(rng), rng)))
    text, marks = "", []
    for words, own in parts:
        if len(text.split()) + len(words.split()) > 62:
            continue
        gap = " " if text else ""
        marks += [(a + len(text) + len(gap), b + len(text) + len(gap), name) for a, b, name in own]
        text += gap + (words if words[-1] in ".!?" else words + ".")
    return text, marks


def fit(seed=1, epochs=30, size=48, hidden=80, sense=24, drop=0.4, forget=0.08, made=1200, partial=0.3, whole=0.3, passages=0, say=print):
    rng = random.Random(seed)
    torch.manual_seed(seed)
    train, tune = data()
    swap = Swapper(train)
    prose = [item for kind in ("docs", "calm") for path in sorted((HERE / "data").glob(f"{kind}-*.txt")) for item in load(path)] if passages else []
    prose = [item for item in prose if item in train]  # what is kept apart stays apart
    closed = lambda item: all(name == "ok" for *_, name in item[1])
    calm = [item for item in train + 4 * prose if closed(item)]
    open_ = [item for item in train + 4 * prose if not closed(item)]
    model = Reader(size, hidden, sense, drop=drop)
    best = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=0.01)
    steps = epochs * ((len(train) * (1 + partial) + made + passages) // 48 + 1)
    pace = torch.optim.lr_scheduler.OneCycleLR(best, 4e-3, total_steps=int(steps) + 5, pct_start=0.15)
    lost = nn.CrossEntropyLoss(ignore_index=-100, label_smoothing=0.05)
    every = [item for items in tune.values() for item in items]
    start = time.time()
    mean = copy.deepcopy(model)  # the average of the last weights reads a little better than the last ones
    for epoch in range(epochs):
        items = [vary(item, train, swap, rng) for item in train]
        items += [cut(*vary(item, train, swap, rng), rng) for item in rng.sample(train, int(len(train) * partial))]
        items += [frames.parse_made(line) for line in frames.make(made, rng.randrange(1 << 30))]
        items += [passage(calm, open_, rng) for _ in range(passages)]
        items = [label(*item) for item in items]
        items = [item for item in items if item]
        model.train()
        total = 0.0
        for chunk in batches(items, 48, rng):
            batch, gold = collate([items[i] for i in chunk], rng, forget)
            logits = model(batch)
            loss = lost(logits.flatten(0, 1), gold.flatten())
            best.zero_grad(); (loss + whole * smile_loss(logits, gold) if whole else loss).backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            best.step(); pace.step()
            with torch.no_grad():
                for kept, now in zip(mean.parameters(), model.parameters()):
                    kept.lerp_(now, 0.004 if epoch else 0.05)
            total += loss.item() * len(chunk)
        if epoch % 5 == 4 or epoch == epochs - 1:
            mean.eval()
            got = score(every, predict([mean], every))
            other = people()
            far = score(other, predict([mean], other)) if other else {}
            say(f"{epoch + 1:3d}  loss {total / len(items):.3f}  own {got['right']:.3f} (caught {got['caught']:.3f}, false {got['false_smiles']:.3f}, marks {got['marks_found']:.3f}, shape {got['shape_right']:.3f})  people {far.get('right', 0):.3f} (caught {far.get('caught', 0):.3f}, false {far.get('false_smiles', 0):.3f}, marks {far.get('marks_found', 0):.3f})  {time.time() - start:.0f}s", flush=True)
    return mean.eval(), tune


if __name__ == "__main__":
    ask = argparse.ArgumentParser()
    for name, kind, default in (("seed", int, 1), ("epochs", int, 30), ("size", int, 48), ("hidden", int, 80), ("sense", int, 24), ("drop", float, 0.4), ("forget", float, 0.08), ("made", int, 1200), ("partial", float, 0.3), ("whole", float, 0.3), ("passages", int, 0)):
        ask.add_argument(f"--{name}", type=kind, default=default)
    ask.add_argument("--out", default="run")
    ask.add_argument("--threads", type=int, default=5)
    ask.add_argument("--all", action="store_true", help="the last training: with the rules used to choose between versions as well")
    ask.add_argument("--without", nargs="*", default=[], choices=["pairs", "plain", "meanings"])
    args = vars(ask.parse_args())
    out, threads = args.pop("out"), args.pop("threads")
    WITHOUT.update(args.pop("without"))
    KEEP["apart"] = not args.pop("all")
    torch.set_num_threads(threads)
    model, tune = fit(**args)
    results = {name: score(items, predict([model], items)) for name, items in tune.items()}
    if people():
        results["people"] = score(people(), predict([model], people()))
    for name in tune:
        if name.startswith("pairs"):
            results[name]["both"] = pairs_right(tune[name], predict([model], tune[name]))
    for name, got in results.items():
        print(f"{name:13s}", " ".join(f"{key} {value}" for key, value in got.items()))
    (HERE / "runs").mkdir(exist_ok=True)
    torch.save({"args": args, "all": not KEEP["apart"], "state": model.state_dict()}, HERE / "runs" / f"{out}.pt")
    (HERE / "runs" / f"{out}.json").write_text(json.dumps({"args": args, "tune": results}, indent=1))
