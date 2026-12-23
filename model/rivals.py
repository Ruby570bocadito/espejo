"""Two simpler readers. If the model does not beat them clearly, the model is not worth having.
python rivals.py          compares them on the rules used to choose. Each may also learn from the sentences that code puts together.
python rivals.py --save   makes the best of each with every rule that is not in the exam, for exam.mjs and the web page.

1. A list of words: the best list that the training rules can give, chosen greedily. It smiles when one of them appears.
2. Counting words: a linear classifier over words and pairs of words.
"""
import re

import torch

from rules import HOLES, grams


def terms(item):
    words = [re.sub(r"[0-9]", "0", token.lower().replace("’", "'")) for token, *_ in item]
    return set(words) | {f"{a} {b}" for a, b in zip(words, words[1:])}


def smiles(item):
    return any(name in HOLES for *_, name in item)


def word_list(train, longest=80):
    """Adds, one by one, the word or pair of words that makes the list right most often."""
    bags = [terms(item) for item in train]
    gold = [smiles(item) for item in train]
    where = {}
    for i, bag in enumerate(bags):
        for term in bag:
            where.setdefault(term, set()).add(i)
    where = {term: at for term, at in where.items() if len(at) >= 4}
    lit, chosen = set(), []
    while len(chosen) < longest:
        gain = {term: sum(1 if gold[i] else -1 for i in at - lit) for term, at in where.items() if term not in chosen}
        term = max(gain, key=gain.get)
        if gain[term] < 2:
            break
        chosen.append(term)
        lit |= where[term]
    return chosen


def by_list(chosen, item):
    return bool(terms(item) & set(chosen))


class Counter:
    def __init__(self, train, l2=3e-3, epochs=300):
        seen = {}
        for item in train:
            for term in terms(item):
                seen[term] = seen.get(term, 0) + 1
        self.index = {term: i for i, term in enumerate(sorted(t for t, n in seen.items() if n >= 2))}
        spots = [(row, self.index[term]) for row, item in enumerate(train) for term in terms(item) if term in self.index]
        x = torch.sparse_coo_tensor(torch.tensor(spots).T, torch.ones(len(spots)), (len(train), len(self.index)), check_invariants=False).coalesce()
        y = torch.tensor([float(smiles(item)) for item in train])
        self.w = torch.zeros(len(self.index), requires_grad=True)
        self.b = torch.zeros(1, requires_grad=True)
        step = torch.optim.LBFGS([self.w, self.b], max_iter=60)

        def loss():
            step.zero_grad()
            value = torch.nn.functional.binary_cross_entropy_with_logits(torch.sparse.mm(x, self.w[:, None])[:, 0] + self.b, y) + l2 * (self.w ** 2).sum() / 2
            value.backward()
            return value

        for _ in range(3):
            step.step(loss)
        self.cut = 0.0

    def value(self, item):
        return float(self.b.detach()) + sum(float(self.w.detach()[self.index[t]]) for t in terms(item) if t in self.index)

    def __call__(self, item):
        return self.value(item) > self.cut

    def lean(self, items):
        """The network leans towards "a way round" by what helped it with these rules, so the counter may do the same."""
        values = [(self.value(item), smiles(item)) for item in items]
        self.cut = max((step / 10 for step in range(-20, 21)), key=lambda cut: (sum((value > cut) == open_ for value, open_ in values), -abs(cut)))
        return self.cut


def verdict(items, guess):
    tp = fp = fn = tn = 0
    for item in items:
        gold, said = smiles(item), guess(item)
        tp += gold and said; fp += said and not gold; fn += gold and not said; tn += not gold and not said
    return {"items": len(items), "right": round((tp + tn) / len(items), 4), "caught": round(tp / max(1, tp + fn), 4), "false_smiles": round(fp / max(1, fp + tn), 4)}


if __name__ == "__main__":
    import json
    import sys
    from pathlib import Path
    import frames
    import train as training
    from rules import label

    def rules(everything):
        training.KEEP["apart"] = not everything
        marked, tune = training.data()
        return [label(*item) for item in marked], [item for items in tune.values() for item in items] + training.people()

    torch.set_num_threads(3)
    made = [label(*frames.parse_made(line)) for line in frames.make(9000, 7)]
    marked, every = rules(everything=False)
    print("always smiles", verdict(every, lambda item: True))
    lists = {also: word_list(marked + made * also) for also in (0, 1)}
    counters = {(also, l2): Counter(marked + made * also, l2) for also in (0, 1) for l2 in (3e-6, 1e-5, 3e-5, 1e-4, 1e-3)}
    for also, chosen in lists.items():
        print("list of words", "with made sentences" if also else "", verdict(every, lambda item: by_list(chosen, item)))
    for (also, l2), counter in counters.items():
        print("counting", l2, "with made sentences" if also else "", verdict(every, counter))
    best_list = max(lists, key=lambda one: verdict(every, lambda item: by_list(lists[one], item))["right"])
    best = max(counters, key=lambda one: verdict(every, counters[one])["right"])
    cut = counters[best].lean(every)
    print("the best counter, once it may lean:", cut, verdict(every, counters[best]))
    if "--save" in sys.argv:
        here = Path(__file__).parent
        marked, _ = rules(everything=True)
        chosen = word_list(marked + made * best_list)
        counter = Counter(marked + made * best[0], best[1])
        weights = {term: round(float(counter.w[i]), 4) for term, i in counter.index.items() if abs(float(counter.w.detach()[i])) >= 0.0005}
        (here.parent / "public" / "engine" / "list.json").write_text(json.dumps(chosen, ensure_ascii=False), "utf-8")
        (here / "runs" / "counter.json").write_text(json.dumps({"bias": round(float(counter.b) - cut, 4), "weights": weights}, ensure_ascii=False), "utf-8")
        print("saved: the list", "with" if best_list else "without", "made sentences, the counter", best, "from", len(marked), "rules")
        print(", ".join(chosen))
