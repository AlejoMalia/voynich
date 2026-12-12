/*
 * automaton-engine (JavaScript)
 * The 12-position wheel automaton that describes how the Voynich manuscript text is written.
 * Same model and API as automaton-engine/python/automaton_engine.py. Works in the browser
 * (window.AutomatonEngine) and in Node (require('./automaton-engine.js')).
 *
 * Wheel (clock numbering 1..12, index 0..11):
 *   1 q  2 o  3 k/t  4 SPACE  5 ch/sh  6 e  7 d  8 a  9 i  10 n  11 l/r  12 y
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AutomatonEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const NAMES = ['q', 'o', 'k/t', 'SPACE', 'ch/sh', 'e', 'd', 'a', 'i', 'n', 'l/r', 'y'];
  const SPACE = 3, N = 12;
  const GLYPHS = {
    q: 0, v: 0, o: 1, c: 1, k: 2, t: 2, p: 2, f: 2, ch: 4, sh: 4, z: 4,
    e: 5, h: 5, ckh: 5, cfh: 5, d: 6, s: 6, x: 6, cth: 6, cph: 6, a: 7, i: 8, n: 9,
    l: 10, r: 10, m: 10, j: 10, y: 11, g: 11, b: 11, u: 11,
  };
  const MULTI = ['cth', 'ckh', 'cph', 'cfh', 'ch', 'sh'];
  // The 18 forbidden steps measured on the line tape of the whole manuscript (notebook §376).
  const FORBIDDEN = [[3, 3], [7, 0], [4, 9], [4, 0], [5, 0], [8, 8], [8, 0], [2, 9], [2, 0], [9, 8], [9, 9],
    [0, 3], [0, 8], [0, 10], [0, 9], [0, 0], [11, 8], [11, 9]];
  const SCRIBES = { 1: 'Molay', 2: 'Troyes', 3: 'Paris', 4: 'Roldan', 5: 'Arthur' };
  const TOPICS = { H: 'Herbal', A: 'Astronomical', C: 'Cosmological', Z: 'Zodiac', B: 'Biological',
    P: 'Pharmaceutical', S: 'Stars (recipes)', T: 'Text only' };

  const key = (a, b) => a * N + b;
  const jump = (a, b) => ((b - a) % N + N) % N || N;

  function splitGlyphs(word) {
    const out = []; let i = 0;
    while (i < word.length) {
      const m = MULTI.find((g) => word.startsWith(g, i));
      if (m) { out.push(m); i += m.length; } else { out.push(word[i]); i += 1; }
    }
    return out;
  }
  function wordPositions(word) {
    const pos = [];
    for (const g of splitGlyphs(word)) {
      if (!(g in GLYPHS)) continue;
      const p = GLYPHS[g];
      if (pos.length && p === pos[pos.length - 1] && (p === 5 || p === 8)) continue; // e e / i i = one stroke
      pos.push(p);
    }
    return pos;
  }
  function cleanEva(line) {
    return line.replace(/<[^>]*>/g, '').replace(/\[([^:\]]*)(:[^\]]*)?\]/g, '$1').replace(/\{[^}]*\}/g, '')
      .replace(/@\d+;?/g, '').replace(/[!%*]/g, '').trim();
  }
  function lineWords(evaLine) {
    const t = cleanEva(evaLine);
    return { words: t.split(/[.,]/), seps: t.match(/[.,]/g) || [] };
  }
  function tape(words, seps) {
    const s = [];
    words.forEach((w, i) => {
      s.push(...wordPositions(w));
      if (i < words.length - 1 && seps[i] === '.') s.push(SPACE);
    });
    return s;
  }
  function readIvtff(text) {
    const pages = []; const byId = {};
    for (const raw of text.split('\n')) {
      let m = raw.match(/^<(f\w+)>\s*<!(.*)>/);
      if (m) {
        const meta = {}; for (const [, k, v] of m[2].matchAll(/\$(\w)=(\w+)/g)) meta[k] = v;
        const p = { id: m[1], meta, hand: SCRIBES[meta.H] || meta.H || '?', lang: meta.L || '?',
          topic: TOPICS[meta.I] || meta.I || '?', lines: [] };
        byId[p.id] = p; pages.push(p); continue;
      }
      m = raw.match(/^<(f\w+)\.(\d+)[^>]*>\s+(.*)$/);
      if (m && byId[m[1]]) {
        const { words, seps } = lineWords(m[3]);
        byId[m[1]].lines.push({ n: +m[2], w: words, s: seps.join(''), t: tape(words, seps) });
      }
    }
    return pages;
  }

  class Automaton {
    constructor(tapes = []) {
      this.C = Array.from({ length: N }, () => new Array(N).fill(0));
      this.C2 = new Map(); this.starts = new Array(N).fill(0);
      for (const t of tapes) {
        if (t.length < 3) continue;
        this.starts[t[0]]++;
        for (let k = 1; k < t.length; k++) this.C[t[k - 1]][t[k]]++;
        for (let k = 2; k < t.length; k++) {
          const kk = key(t[k - 2], t[k - 1]);
          if (!this.C2.has(kk)) this.C2.set(kk, new Array(N).fill(0));
          this.C2.get(kk)[t[k]]++;
        }
      }
      this.row = this.C.map((r) => r.reduce((a, b) => a + b, 0) || 1);
      this.total = this.row.reduce((a, b) => a + b, 0);
      this.P = this.C.map((r, i) => r.map((v) => v / this.row[i]));
      this.forbidden = new Set(FORBIDDEN.map(([a, b]) => key(a, b)));
      this.rare = new Set();
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (this.P[i][j] < 0.005) this.rare.add(key(i, j));
    }
    static fromPages(pages, lang = null) {
      const tapes = [];
      for (const p of pages) if (lang === null || p.lang === lang) for (const l of p.lines) tapes.push(l.t);
      return new Automaton(tapes);
    }
    allowed(a, b) { return !this.forbidden.has(key(a, b)); }
    isRare(a, b) { return this.rare.has(key(a, b)); }
    prob(b, a, prev = null, smooth = 0.5) {
      if (this.forbidden.has(key(a, b))) return 1e-9;
      if (prev !== null && this.C2.has(key(prev, a))) {
        const c = this.C2.get(key(prev, a)); const s = c.reduce((x, y) => x + y, 0);
        return (c[b] + smooth * this.P[a][b]) / (s + smooth);
      }
      return Math.max(this.P[a][b], 1e-9);
    }
    freeExits(a) { let n = 0; for (let b = 0; b < N; b++) if (!this.isRare(a, b)) n++; return n; }
    bitsPerStep(tapes, memory = 1) {
      let bits = 0, n = 0;
      for (const t of tapes) for (let k = 1; k < t.length; k++) {
        const prev = memory === 2 && k >= 2 ? t[k - 2] : null;
        bits -= Math.log2(this.prob(t[k], t[k - 1], prev)); n++;
      }
      return bits / Math.max(n, 1);
    }
    static turns(word) {
      const p = [SPACE, ...word, SPACE]; let s = 0;
      for (let k = 1; k < p.length; k++) s += jump(p[k - 1], p[k]);
      return Math.floor(s / N);
    }
    static silentCrossings(word) {
      const out = [];
      for (let k = 1; k < word.length; k++) {
        const a = word[k - 1], b = word[k];
        if (((SPACE - a) % N + N) % N < jump(a, b) && b !== SPACE) out.push(k);
      }
      return out;
    }
    static headTail(word) {
      const sc = Automaton.silentCrossings(word);
      return sc.length ? [word.slice(0, sc[0]), word.slice(sc[0])] : [[], word.slice()];
    }
    /** Parity of each jump inside the word (1 odd, 0 even). Almost every jump is odd, so the needle
     *  alternates between even and odd positions, like the two pallets of an escapement. */
    static escapement(word) { const o = []; for (let k = 1; k < word.length; k++) o.push(jump(word[k - 1], word[k]) % 2); return o; }

    /** Step-by-step coordinates of the needle over one line (for animation). */
    coordinates(t) {
      const words = []; let cur = [];
      for (const x of [...t, SPACE]) { if (x === SPACE) { words.push(cur); cur = []; } else cur.push(x); }
      const cross = new Set();
      words.forEach((w, wi) => Automaton.silentCrossings(w).forEach((k) => cross.add(wi * 100 + k)));
      const head = new Set();
      words.forEach((w, wi) => { const [h] = Automaton.headTail(w); for (let k = 0; k < h.length; k++) head.add(wi * 100 + k); });
      const out = []; let prev = SPACE, dist = 0, word = 0, kin = 0, wstart = 0;
      t.forEach((x, i) => {
        const j = i ? jump(prev, x) : 0; dist += j;
        if (x === SPACE) { word++; kin = 0; wstart = dist; } else kin++;
        const id = word * 100 + (kin - 1);
        out.push({ i, pos: x, clock: x + 1, name: NAMES[x], jump: j, angle: (30 * (x + 1)) % 360,
          distance: dist, turn: Math.floor(dist / N), wordTurn: Math.floor((dist - wstart) / N) + 1, word, head: x !== SPACE && head.has(id),
          silentCrossing: x !== SPACE && cross.has(id), forbidden: i > 0 && !this.allowed(prev, x),
          rare: i > 0 && this.isRare(prev, x), reset: i === 0 });
        prev = x;
      });
      return out;
    }
    errors(t) {
      const out = [];
      const lp = (a, b) => Math.log(this.isRare(a, b) ? 1e-6 : Math.max(this.P[a][b], 1e-6));
      for (let k = 0; k < t.length - 1; k++) {
        if (!this.isRare(t[k], t[k + 1])) continue;
        let best = null;
        for (const pos of [k, k + 1]) {
          if (t[pos] === SPACE) continue;
          for (let c = 0; c < N; c++) {
            if (c === t[pos] || c === SPACE) continue;
            const y = t.slice(); y[pos] = c;
            const lo = Math.max(pos - 1, 0), hi = Math.min(pos + 1, y.length - 1); let s = 0;
            for (let i = lo; i < hi; i++) s += lp(y[i], y[i + 1]);
            if (!best || s > best[0]) best = [s, pos, t[pos], c];
          }
        }
        if (best && best[0] > Math.log(1e-5)) out.push({ step: k, at: best[1], written: NAMES[best[2]], repair: NAMES[best[3]] });
      }
      return out;
    }
    /** Generate one line: reset, order-2 steps, no forbidden step. `rand` is a () => [0,1) function. */
    generateLine(words = 8, rand = Math.random, maxWord = 14) {
      const pick = (w) => { const s = w.reduce((a, b) => a + b, 0); let r = rand() * s; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; } return w.length - 1; };
      const t = [pick(this.starts)]; let nw = 1, len = 1;
      for (;;) {
        const a = t[t.length - 1], prev = t.length > 1 ? t[t.length - 2] : null;
        const w = []; for (let b = 0; b < N; b++) w.push(this.allowed(a, b) ? this.prob(b, a, prev) : 0);
        if (nw >= words) w[SPACE] = 0;
        const b = pick(w); t.push(b);
        if (b === SPACE) { nw++; len = 0; } else len++;
        if (nw >= words && (len >= maxWord || (b !== SPACE && rand() < this.P[b][SPACE]))) return t;
      }
    }
  }

  return { NAMES, SPACE, N, GLYPHS, FORBIDDEN, SCRIBES, TOPICS, jump, splitGlyphs, wordPositions,
    cleanEva, lineWords, tape, readIvtff, Automaton };
});
