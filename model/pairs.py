"""Rules that come in twos, with nearly the same words, and only one of them lets somebody in: how often are both read right?
python pairs.py run [run ...]     the runs must have been trained without --all, or they would know the answers
"""
import sys

import torch

import frames
import train as training
from export import load
from rivals import Counter, by_list, word_list
from rules import label
from train import pairs_right, predict, spans


def both(items, smiles):
    said = [smiles(item) for item in items]
    return sum(a and not b for a, b in zip(said[::2], said[1::2])) / (len(said) // 2)


if __name__ == "__main__":
    torch.set_num_threads(3)
    models = [load(name) for name in sys.argv[1:]]
    if not training.KEEP["apart"]:
        raise SystemExit("These runs have seen the pairs.")
    marked, tune = training.data()
    marked = [label(*item) for item in marked]
    made = [label(*frames.parse_made(line)) for line in frames.make(9000, 7)]
    pairs = [item for name, items in sorted(tune.items()) if name.startswith("pairs") for item in items]
    words, counter = word_list(marked), Counter(marked + made, 1e-5)
    print(len(pairs) // 2, "pairs that nobody had seen. Both rules right:")
    print(f"  a list of 80 words  {both(pairs, lambda item: by_list(words, item)):.3f}")
    print(f"  counting words      {both(pairs, counter):.3f}")
    if models:
        print(f"  the network         {pairs_right(pairs, predict(models, pairs)):.3f}")
