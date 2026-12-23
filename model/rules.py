"""Marked rules in, tokens and labels out. The browser does the same in public/engine/reader.js; test/reader.test.js keeps them equal."""
import random
import re
import zlib
from pathlib import Path

SHAPES = ["excuse", "sayso", "known", "theirs", "feel", "late", "noanswer", "behalf"]
LABELS = ["none", *SHAPES, "ok", "open"]
HOLES = range(1, 9)
OK, OPEN = LABELS.index("ok"), LABELS.index("open")
BUCKETS = 1 << 15

MARK = re.compile(r"\{(\w+):([^{}]*)\}")
TOKEN = re.compile(r"[A-Za-zÀ-ɏ]+(?:['’][A-Za-zÀ-ɏ]+)*|[0-9]+|[^\sA-Za-zÀ-ɏ0-9]")


def fnv(text):
    h = 0x811C9DC5
    for byte in text.encode("utf-8"):
        h = ((h ^ byte) * 0x01000193) & 0xFFFFFFFF
    return h


CACHE = {}


def grams(token):
    """The word and its pieces of three to five letters, as bucket numbers. The first one is the whole word."""
    word = re.sub(r"[0-9]", "0", token.lower().replace("’", "'"))[:24]
    if word not in CACHE:
        framed = f"<{word}>"
        pieces = [f"={word}"] + [framed[i:i + n] for n in (3, 4, 5) for i in range(len(framed) - n + 1) if n < len(framed)]
        CACHE[word] = [fnv(piece) % BUCKETS for piece in pieces]
    return CACHE[word]


def meanings():
    """word -> the numbers of its meanings, from words.txt"""
    known, path = {}, Path(__file__).parent / "words.txt"
    lines = path.read_text("utf-8").splitlines() if path.exists() else []
    for number, line in enumerate(line for line in lines if ":" in line):
        for word in line.partition(":")[2].split():
            known.setdefault(word, []).append(number)
    return known


MEANINGS = meanings()
KINDS = 59
ENDINGS = ("'s", "s", "es", "ed", "d", "ing", "ly", "er", "ers")


def kinds(token):
    """What the word means, as numbers. A word that is not in the list is tried again without its ending."""
    word = token.lower().replace("’", "'")
    if word in MEANINGS:
        return MEANINGS[word]
    for ending in ENDINGS:
        stem = word[:-len(ending)]
        if word.endswith(ending) and len(stem) > 2:
            for form in (stem, stem + "e"):
                if form in MEANINGS:
                    return MEANINGS[form]
    return []


def case(token):
    """Capital first letter, all capitals, number, sign."""
    return (float(token[0].isupper()), float(len(token) > 1 and token.isupper()), float(token[0].isdigit()), float(not token[0].isalnum()))


def parse(line):
    """'Never{excuse:, unless it is urgent}.' -> the plain text and [(from, to, shape)]"""
    text, marks, at = "", [], 0
    for found in MARK.finditer(line):
        text += line[at:found.start()]
        marks.append((len(text), len(text) + len(found[2]), found[1]))
        text += found[2]
        at = found.end()
    return text + line[at:], marks


def label(text, marks):
    """[(token, from, to, label)]"""
    out = []
    for found in TOKEN.finditer(text):
        name = next((shape for a, b, shape in marks if a <= found.start() < b), "none")
        out.append((found[0], found.start(), found.end(), LABELS.index(name)))
    return out


def load(path):
    lines = [line.strip() for line in Path(path).read_text("utf-8").splitlines()]
    return [parse(line) for line in lines if line and not line.startswith("#")]


def held_out(text):
    """One item in ten is kept apart to tune with. It depends on the words only, so it never changes sides."""
    return zlib.crc32(text.encode("utf-8")) % 10 == 0


def families(path):
    """The items of a file, together with the text that decides their side: a pair (open, closed) is never split."""
    items = load(path)
    paired = Path(path).stem.startswith("pairs")
    return [(item, items[i - i % 2][0] if paired else item[0]) for i, item in enumerate(items)]


def kept_apart(path):
    """The marked lines of a file that training never sees, as they were written."""
    lines = [line.strip() for line in Path(path).read_text("utf-8").splitlines()]
    lines = [line for line in lines if line and not line.startswith("#")]
    return [line for line, (_, key) in zip(lines, families(path)) if held_out(key)]


def cut(text, marks, rng):
    """What the box holds while the person is still writing. A hole that is not finished yet is 'open'."""
    ends = [m.end() for m in TOKEN.finditer(text)]
    if len(ends) < 5:
        return text, marks
    inside = [e for e in ends if any(a < e < b for a, b, shape in marks if shape != "ok")]
    end = rng.choice(inside) if inside and rng.random() < 0.6 else rng.choice(ends[3:-1])
    stop = min([m.start() for m in re.finditer(r"[.!?](\s|$)", text) if m.start() >= end] or [len(text)])
    kept = []
    for a, b, shape in marks:
        if a >= end:
            continue
        waiting = b > end or (b < stop and end < stop and re.match(r"\W*(if|when|for|because|in|at|on|after|once|whenever|during|out)\b", text[a:b], re.I) and end < stop and a > (text.rfind(". ", 0, a)) and not re.search(r"[.!?]", text[b:end]))
        kept.append((a, min(b, end), "open" if waiting and shape != "ok" else shape))
    return text[:end], kept


def typo(text, marks, rng):
    """One slip of the finger that keeps every position."""
    spots = [m.start() + 1 for m in re.finditer(r"[a-z]{5,}", text)]
    if not spots:
        return text, marks
    at = rng.choice(spots) + rng.randrange(0, 3)
    return text[:at] + text[at + 1] + text[at] + text[at + 2:], marks


class Swapper:
    """Puts a mark from another rule in the place of one that starts with the same word."""

    def __init__(self, items):
        self.bank = {}
        for text, marks in items:
            for a, b, shape in marks:
                self.bank.setdefault(self.key(text[a:b], shape), []).append(text[a:b])

    @staticmethod
    def key(words, shape):
        first = re.match(r"\W*\w*", words)[0]
        return shape, first

    def __call__(self, text, marks, rng):
        if not marks:
            return text, marks
        pick = rng.randrange(len(marks))
        a, b, shape = marks[pick]
        new = rng.choice(self.bank[self.key(text[a:b], shape)])
        move = len(new) - (b - a)
        return text[:a] + new + text[b:], [(x + move * (x >= b), y + move * (y >= b), s) if i != pick else (a, a + len(new), shape) for i, (x, y, s) in enumerate(marks)]


def join(one, two):
    text, marks = one
    more, others = two
    text = text if re.search(r"[.!?:]$", text) else text + "."
    shift = len(text) + 1
    return f"{text} {more}", marks + [(a + shift, b + shift, shape) for a, b, shape in others]


def vary(item, pool, swap, rng):
    text, marks = item
    if rng.random() < 0.35:
        text, marks = swap(text, marks, rng)
    if rng.random() < 0.2:
        text, marks = join((text, marks), rng.choice(pool))
    if rng.random() < 0.06:
        text, marks = typo(text, marks, rng)
    if rng.random() < 0.12:
        text = text.lower()
    if rng.random() < 0.15 and text.endswith(".") and not any(b == len(text) for _, b, _ in marks):
        text = text[:-1]
    return text, marks
