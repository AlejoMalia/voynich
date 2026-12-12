"""
automaton-engine (Python)
=========================

The 12-position wheel automaton that describes how the Voynich manuscript
(Beinecke MS 408) text is written.

The wheel is numbered like a clock, 1 to 12 (index 0 to 11 in code):

    1 q   2 o   3 k/t   4 SPACE   5 ch/sh   6 e   7 d   8 a   9 i   10 n   11 l/r   12 y

Mechanisms implemented here (all measured on the ZL3b transliteration):

* glyph classes        - EVA glyphs fall into 12 positions; variants count as one sign
                         (p = t, f = k; ch, sh, cth, ckh, cph, cfh are one sign each;
                         repeated e / i strokes count as one).
* forward-only needle  - the needle never moves back; a "jump" is 1..12 positions forward.
* forbidden steps      - steps that never occur although chance expects >= 5 (18 of 144).
* rare steps           - steps under 0.5 % of the exits of their position.
* two-tooth memory     - the next step depends on the current and the previous position.
* escapement           - within a word almost every jump is odd, so the needle
                         alternates between even and odd positions (two pallets).
* turns                - every word makes at least one full turn (space -> space = 12k).
* head / tail          - an extra turn crosses the space slot without marking it
                         ("silent crossing"); it cuts the word into head and tail.
* line reset           - each line starts the wheel again; the state does not cross lines.
* scribe errors        - a rare step, repaired by changing one sign.
* generator            - order-2 chain over the wheel that respects the forbidden steps.

No dependencies beyond the standard library.
"""
from __future__ import annotations

import json
import math
import random
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Iterable

# --------------------------------------------------------------------------- wheel
NAMES = ["q", "o", "k/t", "SPACE", "ch/sh", "e", "d", "a", "i", "n", "l/r", "y"]
SPACE = 3
N = 12

GLYPHS = {
    "q": 0, "v": 0,
    "o": 1, "c": 1,
    "k": 2, "t": 2, "p": 2, "f": 2,
    "ch": 4, "sh": 4, "z": 4,
    "e": 5, "h": 5, "ckh": 5, "cfh": 5,
    "d": 6, "s": 6, "x": 6, "cth": 6, "cph": 6,
    "a": 7,
    "i": 8,
    "n": 9,
    "l": 10, "r": 10, "m": 10, "j": 10,
    "y": 11, "g": 11, "b": 11, "u": 11,
}
_MULTI = ["cth", "ckh", "cph", "cfh", "ch", "sh"]
# The 18 forbidden steps measured on the line tape of the whole manuscript (0 cases, >= 5 expected; notebook §376).
FORBIDDEN = {(3, 3), (7, 0), (4, 9), (4, 0), (5, 0), (8, 8), (8, 0), (2, 9), (2, 0), (9, 8), (9, 9), (0, 3), (0, 8),
             (0, 10), (0, 9), (0, 0), (11, 8), (11, 9)}
SCRIBES = {"1": "Molay", "2": "Troyes", "3": "Paris", "4": "Roldan", "5": "Arthur"}
TOPICS = {"H": "Herbal", "A": "Astronomical", "C": "Cosmological", "Z": "Zodiac",
          "B": "Biological", "P": "Pharmaceutical", "S": "Stars (recipes)", "T": "Text only"}


def label(pos: int) -> str:
    """Clock label (1..12) of an internal position (0..11)."""
    return str(pos + 1)


def jump(a: int, b: int) -> int:
    """Forward distance of the needle from a to b (1..12)."""
    return (b - a) % N or N


# --------------------------------------------------------------------------- tokenizer
def split_glyphs(word: str) -> list[str]:
    """Split an EVA word into glyphs (multi-letter glyphs first)."""
    out, i = [], 0
    while i < len(word):
        for m in _MULTI:
            if word.startswith(m, i):
                out.append(m); i += len(m); break
        else:
            out.append(word[i]); i += 1
    return out


def word_positions(word: str) -> list[int]:
    """EVA word -> list of wheel positions (unknown glyphs dropped, repeated e/i collapsed)."""
    pos: list[int] = []
    for g in split_glyphs(word):
        if g not in GLYPHS:
            continue
        p = GLYPHS[g]
        if pos and p == pos[-1] and p in (5, 8):   # e e / i i = one stroke
            continue
        pos.append(p)
    return pos


def clean_eva(line: str) -> str:
    """Strip IVTFF markup from a text line: keep the first reading of [a:b], drop <...> and {...}."""
    line = re.sub(r"<[^>]*>", "", line)
    line = re.sub(r"\[([^:\]]*)(:[^\]]*)?\]", r"\1", line)
    line = re.sub(r"\{[^}]*\}", "", line)
    line = re.sub(r"@\d+;?", "", line)
    return line.replace("!", "").replace("%", "").replace("*", "").strip()


def line_words(eva_line: str) -> tuple[list[str], list[str]]:
    """Return (words, separators). '.' is a written space, ',' an uncertain one (joined on the tape)."""
    t = clean_eva(eva_line)
    words = re.split(r"[.,]", t)
    seps = re.findall(r"[.,]", t)
    return words, seps


def tape(words: list[str], seps: list[str]) -> list[int]:
    """The needle's tape for one line: positions with SPACE where a '.' was written."""
    s: list[int] = []
    for i, w in enumerate(words):
        s += word_positions(w)
        if i < len(words) - 1 and seps[i] == ".":
            s.append(SPACE)
    return s


# --------------------------------------------------------------------------- corpus
@dataclass
class Line:
    page: str
    number: int
    words: list[str]
    seps: list[str]

    @property
    def tape(self) -> list[int]:
        return tape(self.words, self.seps)


@dataclass
class Page:
    id: str
    meta: dict
    lines: list[Line] = field(default_factory=list)

    @property
    def hand(self) -> str:
        return SCRIBES.get(self.meta.get("H", ""), self.meta.get("H", "?"))

    @property
    def language(self) -> str:
        return self.meta.get("L", "?")

    @property
    def topic(self) -> str:
        return TOPICS.get(self.meta.get("I", ""), self.meta.get("I", "?"))


def read_ivtff(path: str) -> list[Page]:
    """Read an IVTFF transliteration (e.g. ZL3b) into pages and lines."""
    pages: dict[str, Page] = {}
    order: list[str] = []
    for raw in open(path, encoding="utf-8", errors="replace"):
        raw = raw.rstrip("\n")
        m = re.match(r"^<(f\w+)>\s*<!(.*)>", raw)
        if m:
            pid = m.group(1)
            meta = dict(re.findall(r"\$(\w)=(\w+)", m.group(2)))
            pages[pid] = Page(pid, meta); order.append(pid)
            continue
        m = re.match(r"^<(f\w+)\.(\d+)[^>]*>\s+(.*)$", raw)
        if m and m.group(1) in pages:
            words, seps = line_words(m.group(3))
            pages[m.group(1)].lines.append(Line(m.group(1), int(m.group(2)), words, seps))
    return [pages[p] for p in order]


# --------------------------------------------------------------------------- automaton
class Automaton:
    """The wheel fitted on a set of tapes (one per line)."""

    def __init__(self, tapes: Iterable[list[int]] = ()):
        self.C = [[0] * N for _ in range(N)]
        self.C2: dict[tuple[int, int], Counter] = defaultdict(Counter)
        self.starts: Counter = Counter()
        tapes = [t for t in tapes if len(t) >= 3]
        for t in tapes:
            self.starts[t[0]] += 1
            for a, b in zip(t, t[1:]):
                self.C[a][b] += 1
            for a, b, c in zip(t, t[1:], t[2:]):
                self.C2[(a, b)][c] += 1
        self.total = sum(map(sum, self.C)) or 1
        self.row = [sum(r) or 1 for r in self.C]
        col = [sum(self.C[i][j] for i in range(N)) for j in range(N)]
        self.P = [[self.C[i][j] / self.row[i] for j in range(N)] for i in range(N)]
        self.expected = [[self.row[i] * col[j] / self.total for j in range(N)] for i in range(N)]
        # documented list (§376); `forbidden_fit` is what this particular set of tapes gives with the same rule
        self.forbidden = set(FORBIDDEN)
        self.forbidden_fit = {(i, j) for i in range(N) for j in range(N) if self.C[i][j] == 0 and self.expected[i][j] >= 5}
        self.rare = {(i, j) for i in range(N) for j in range(N) if self.P[i][j] < 0.005}

    # -- table ---------------------------------------------------------------
    @classmethod
    def from_pages(cls, pages: list[Page], language: str | None = None) -> "Automaton":
        return cls(l.tape for p in pages if language in (None, p.language) for l in p.lines)

    def allowed(self, a: int, b: int) -> bool:
        return (a, b) not in self.forbidden

    def prob(self, b: int, a: int, prev: int | None = None, smooth: float = 0.5) -> float:
        """P(next=b | current=a [, previous=prev]) with two-tooth memory and add-k smoothing."""
        if (a, b) in self.forbidden:
            return 1e-9
        if prev is not None and self.C2.get((prev, a)):
            c = self.C2[(prev, a)]
            return (c[b] + smooth * self.P[a][b]) / (sum(c.values()) + smooth)
        return max(self.P[a][b], 1e-9)

    def free_exits(self, a: int) -> int:
        """Number of exits the wheel leaves from position a (not rare)."""
        return sum(1 for b in range(N) if (a, b) not in self.rare)

    def bits_per_step(self, tapes: Iterable[list[int]], memory: int = 1) -> float:
        """Cross-entropy of tapes under the wheel's table (1 = one tooth, 2 = two teeth)."""
        bits = n = 0
        for t in tapes:
            for k in range(1, len(t)):
                prev = t[k - 2] if memory == 2 and k >= 2 else None
                bits -= math.log2(self.prob(t[k], t[k - 1], prev)); n += 1
        return bits / max(n, 1)

    # -- words -----------------------------------------------------------------
    @staticmethod
    def word_path(word: list[int]) -> list[int]:
        """The needle's path for one word, from the space slot back to the space slot."""
        return [SPACE] + list(word) + [SPACE]

    @classmethod
    def turns(cls, word: list[int]) -> int:
        """Full turns made by a word (>= 1)."""
        p = cls.word_path(word)
        return sum(jump(a, b) for a, b in zip(p, p[1:])) // N

    @classmethod
    def silent_crossings(cls, word: list[int]) -> list[int]:
        """Indices k in the word where the step word[k-1] -> word[k] crosses the space slot unmarked."""
        out = []
        for k in range(1, len(word)):
            a, b = word[k - 1], word[k]
            if (SPACE - a) % N < jump(a, b) and b != SPACE:
                out.append(k)
        return out

    @classmethod
    def head_tail(cls, word: list[int]) -> tuple[list[int], list[int]]:
        """Split a word at its first silent crossing (head = first turn, tail = the rest)."""
        sc = cls.silent_crossings(word)
        if not sc:
            return [], list(word)
        return list(word[:sc[0]]), list(word[sc[0]:])

    @staticmethod
    def escapement(word: list[int]) -> list[int]:
        """Parity of each jump inside the word (1 odd, 0 even)."""
        return [jump(a, b) % 2 for a, b in zip(word, word[1:])]

    # -- lines -----------------------------------------------------------------
    def coordinates(self, t: list[int]) -> list[dict]:
        """Step-by-step coordinates of the needle over one line (for animation)."""
        out, turn, word, k_in_word = [], 0, 0, 0
        prev = SPACE
        crossings = set()
        cur: list[int] = []
        for x in t + [SPACE]:
            if x == SPACE:
                crossings |= {(word, k) for k in self.silent_crossings(cur)}
                cur, word = [], word + 1
            else:
                cur.append(x)
        word, wstart = 0, 0
        for i, x in enumerate(t):
            j = jump(prev, x) if i else 0
            turn += (j if i else 0)
            if x == SPACE:
                word += 1; k_in_word = 0; wstart = turn
            else:
                k_in_word += 1
            out.append({
                "i": i, "pos": x, "clock": x + 1, "name": NAMES[x], "jump": j,
                "angle": 30 * (x + 1) % 360, "turn": turn // N, "word_turn": (turn - wstart) // N + 1, "word": word,
                "silent_crossing": (word, k_in_word - 1) in crossings,
                "forbidden": i > 0 and (prev, x) in self.forbidden,
                "rare": i > 0 and (prev, x) in self.rare,
                "reset": i == 0,
            })
            prev = x
        return out

    def errors(self, t: list[int]) -> list[dict]:
        """Rare steps and the one-sign repair that makes the string most probable."""
        out = []
        logp = lambda a, b: math.log(max(self.P[a][b], 1e-6) if (a, b) not in self.rare else 1e-6)
        for k in range(len(t) - 1):
            a, b = t[k], t[k + 1]
            if (a, b) not in self.rare:
                continue
            best = None
            for pos in (k, k + 1):
                if t[pos] == SPACE:
                    continue
                for c in range(N):
                    if c in (t[pos], SPACE):
                        continue
                    y = t[:]; y[pos] = c
                    lo, hi = max(pos - 1, 0), min(pos + 1, len(y) - 1)
                    lp = sum(logp(y[i], y[i + 1]) for i in range(lo, hi))
                    if best is None or lp > best[0]:
                        best = (lp, pos, t[pos], c)
            if best and best[0] > math.log(1e-5):
                out.append({"step": k, "at": best[1], "written": NAMES[best[2]], "repair": NAMES[best[3]],
                            "neighbour": min((best[2] - best[3]) % N, (best[3] - best[2]) % N) == 1})
        return out

    # -- generator ---------------------------------------------------------------
    def generate_line(self, words: int = 8, seed: int | None = None, max_word: int = 14) -> list[int]:
        """Generate one line: reset at the start, order-2 steps, no forbidden step, `words` words."""
        r = random.Random(seed)
        ks, ws = zip(*self.starts.items())
        t = [r.choices(ks, ws)[0]]
        n_words, length = 1, 1
        while True:
            a = t[-1]; prev = t[-2] if len(t) > 1 else None
            weights = [self.prob(b, a, prev) if self.allowed(a, b) else 0 for b in range(N)]
            if n_words >= words:
                weights[SPACE] = 0
            b = r.choices(range(N), weights)[0]
            if b == SPACE:
                n_words += 1; length = 0
            else:
                length += 1
            t.append(b)
            if n_words >= words and (length >= max_word or (b != SPACE and r.random() < self.P[b][SPACE])):
                return t

    # -- export --------------------------------------------------------------------
    def to_dict(self) -> dict:
        return {"names": NAMES, "counts": self.C, "probabilities": self.P,
                "forbidden": sorted(self.forbidden), "rare": sorted(self.rare),
                "starts": dict(self.starts), "total_steps": self.total}


def tape_to_text(t: list[int]) -> str:
    """Render a tape with position names ('.' for the space)."""
    return " ".join("." if x == SPACE else NAMES[x] for x in t)


def summary(pages: list[Page]) -> dict:
    """The main measured properties of the wheel, by Currier language."""
    out = {}
    for L in ("A", "B"):
        A = Automaton.from_pages(pages, L)
        words = [w for p in pages if p.language == L for l in p.lines for w in map(word_positions, l.words) if w]
        tc = Counter(min(Automaton.turns(w), 4) for w in words)
        par = [x for w in words for x in Automaton.escapement(w)]
        out[L] = {
            "bits_per_step_1": round(A.bits_per_step(l.tape for p in pages if p.language == L for l in p.lines), 3),
            "bits_per_step_2": round(A.bits_per_step((l.tape for p in pages if p.language == L for l in p.lines), 2), 3),
            "turns_pct": {k: round(100 * tc[k] / len(words), 1) for k in (1, 2, 3, 4)},
            "odd_jumps_pct": round(100 * sum(par) / max(len(par), 1), 1),
            "free_exits_mean": round(sum(A.free_exits(a) for a in range(N) if a != SPACE) / 11, 2),
        }
    W = Automaton.from_pages(pages)
    out["forbidden_steps"] = [[NAMES[a], NAMES[b]] for a, b in sorted(W.forbidden)]
    return out


if __name__ == "__main__":
    import sys
    if len(sys.argv) < 2:
        print("usage: python automaton_engine.py ZL3b.ivtff.txt"); sys.exit(1)
    pages = read_ivtff(sys.argv[1])
    print(json.dumps(summary(pages), indent=2))
    A = Automaton.from_pages(pages)
    print("generated line:", tape_to_text(A.generate_line(seed=1)))
