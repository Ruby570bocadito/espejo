"""Packs one or more trained readers, one byte for each number, for public/engine/eye.js.

python export.py run [run ...]     writes ../public/engine/eye.bin and ../test/eye.json
"""
import argparse
import json
import struct
from datetime import date
from pathlib import Path

import numpy as np
import torch

from rules import BUCKETS, KINDS, LABELS, MEANINGS, grams, label
from train import KEEP, Reader, collate, data

HERE = Path(__file__).parent


def small(tensor):
    values = tensor.detach().numpy().astype(np.float32).ravel()
    scale = float(np.abs(values).max()) / 127 or 1.0
    return np.clip(np.rint(values / scale), -127, 127).astype(np.int8), {"count": values.size, "scale": scale}


def load(name):
    kept = torch.load(HERE / "runs" / f"{name}.pt", weights_only=True)
    KEEP["apart"] = not kept.get("all", False)
    model = Reader(kept["args"]["size"], kept["args"]["hidden"], kept["args"].get("sense", 24))
    model.load_state_dict(kept["state"])
    return model.eval()


def lists():
    """The words of each meaning, in one string: the browser needs them too."""
    found = [[] for _ in range(KINDS)]
    for word, numbers in MEANINGS.items():
        for number in numbers:
            found[number].append(word)
    return [" ".join(words) for words in found]


def pack(names, target, rows_from=None):
    models = [load(name) for name in names]
    train, _ = data()
    used = sorted(rows_from or {piece for text, marks in train for token, *_ in label(text, marks) for piece in grams(token)} | made_words())
    head = {"version": 1, "trained": date.today().isoformat(), "learned": len(train), "buckets": BUCKETS, "labels": len(LABELS), "meanings": lists(), "nets": []}
    body = b""
    for model in models:
        state = model.state_dict()
        rows = np.array(used, np.uint16).tobytes()
        words, words_head = small(state["words.weight"][used])
        senses, senses_head = small(state["kinds.weight"])
        net = {"rows": len(used), "size": model.words.embedding_dim, "sense": model.kinds.embedding_dim, "hidden": model.gru.hidden_size, "words": words_head, "kinds": senses_head, "layers": []}
        body += rows + words.tobytes() + senses.tobytes()
        for layer in range(model.gru.num_layers):
            ways = []
            for end in ("", "_reverse"):
                part = {}
                for key, source in (("input", [f"weight_ih_l{layer}{end}"]), ("state", [f"weight_hh_l{layer}{end}"]), ("bias", [f"bias_ih_l{layer}{end}", f"bias_hh_l{layer}{end}"])):
                    values, part[key] = small(torch.cat([state[f"gru.{one}"].flatten() for one in source]))
                    body += values.tobytes()
                ways.append(part)
            net["layers"].append(ways)
        for key, source in (("out", "out.weight"), ("last", "out.bias")):
            values, net[key] = small(state[source])
            body += values.tobytes()
        head["nets"].append(net)
    text = json.dumps(head, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    Path(target).write_bytes(struct.pack("<I", len(text)) + text + body)
    return Path(target).stat().st_size


def made_words():
    import frames
    return {piece for line in frames.make(6000, 99) for token, *_ in label(*frames.parse_made(line)) for piece in grams(token)}


if __name__ == "__main__":
    ask = argparse.ArgumentParser()
    ask.add_argument("runs", nargs="+")
    args = ask.parse_args()
    size = pack(args.runs, HERE.parent / "public/engine/eye.bin")
    _, tune = data()
    items = [item for items in tune.values() for item in items][::12]
    models = [load(name) for name in args.runs]
    with torch.no_grad():
        batch, _ = collate(items)
        p = sum(torch.softmax(model(batch), -1) for model in models) / len(models)
    examples = [{"words": [token for token, *_ in item], "chances": [[round(float(x), 3) for x in p[row, col]] for col in range(len(item))]} for row, item in enumerate(items)]
    (HERE.parent / "test/eye.json").write_text(json.dumps(examples, ensure_ascii=False), "utf-8")
    print(f"{size / 1e6:.2f} MB, {len(examples)} examples to compare with")
