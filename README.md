# Voynich

### Regiomontanus and the automaton that dictated the manuscript.

![Voynich — Regiomontanus and the automaton that dictated the manuscript. Alejo Malia, 2026](assets/banner.jpg)

[![License: CC BY 4.0](https://img.shields.io/badge/License-CC%20BY%204.0-d17a00?labelColor=d17a00)](LICENSE) [![DOI: 10.5281/zenodo.25125941](https://img.shields.io/badge/DOI-10.5281%2Fzenodo.25125941-d17a00?labelColor=d17a00)](https://doi.org/10.5281/zenodo.25125941) ![Paper: v0.6 · EN / ES](https://img.shields.io/badge/Paper-v0.6%20%C2%B7%20EN%20%2F%20ES-d17a00?labelColor=d17a00) ![Sources consulted: 612](https://img.shields.io/badge/Sources%20consulted-612-1e3b6e?labelColor=1e3b6e) ![Studies, editions and books: 98](https://img.shields.io/badge/Studies%2C%20editions%20and%20books-98-1e3b6e?labelColor=1e3b6e) ![Period documents: 50](https://img.shields.io/badge/Period%20documents-50-1e3b6e?labelColor=1e3b6e) ![Archives and collections: 4](https://img.shields.io/badge/Archives%20and%20collections-4-1e3b6e?labelColor=1e3b6e) ![Manuscripts: 261](https://img.shields.io/badge/Manuscripts-261-1e3b6e?labelColor=1e3b6e) ![Data and corpora: 3](https://img.shields.io/badge/Data%20and%20corpora-3-1e3b6e?labelColor=1e3b6e) ![Online resources: 196](https://img.shields.io/badge/Online%20resources-196-1e3b6e?labelColor=1e3b6e)

**Read the paper:** [English (PDF)](papers/Regiomontanus%20and%20the%20automaton%20that%20dictated%20the%20Voynich.pdf) · [Español (PDF)](papers/Regiomontanus%20y%20el%20aut%C3%B3mata%20que%20dict%C3%B3%20el%20Voynich.pdf)

**Visit the website:** [alejomalia.github.io/voynich](https://alejomalia.github.io/voynich/)

> **About the extended version (17 December 2026).** It adds a large amount of research data that had been left out of the paper and that gives more value to the investigation as a whole.

For more than a century the Voynich manuscript (Beinecke Library, MS 408) has been read as a code to crack or a lost language to translate. This research does neither. It treats the text as a **trace left by a machine**, and it measures that machine with nothing but the manuscript's own glyphs.

The result is simple to state: the text behaves like the output of a **12-position wheel that only moves forward**, the kind of hand-turned dial found in fifteenth-century calendars, astrolabes and paper volvelles. The space between words is not the end of the wheel but one of its teeth, at hour 4. Every word makes at least one full turn, almost always two. Eighteen of the 144 possible steps are never taken. Five scribes copied it, each with an error rate of their own, but the wheel underneath is the same for all of them.

![From the ladder to the wheel: on the left, the 12 positions in order with the glyphs that fall in each; on the right, the same ladder folded into the wheel of the automaton](assets/ladder-to-wheel.png)

## How the research was carried out

The work runs in two parts that were built separately and then made to meet.

**Part I, the history.** The manuscript was followed back through its owners, link by link, from Yale to the court of Rudolf II and the 1599 sale by the Augsburg physician Carl Widemann. Every step is marked as documented (D) or hypothesis (H). The full record covers 98 studies, editions and books, 50 period documents, 4 archival collections, 261 manuscripts, 3 datasets and 196 online resources. It leads to a Bavarian-Austrian milieu of physicians and astronomers on the Vienna–Augsburg–Constance axis, and to one figure who joins its two ends: **Johannes Küngsperg, Regiomontanus** (1436–1476). He built paper wheels and instruments, copied texts on plants, planets and divination in his own hand, and, according to a witness of 1473, *“wants everything he does to be hidden”* (*omnia sua facta occulta esse vult*).

**Part II, the machine.** No language was assumed and no translation was attempted. The text was measured in its own glyphs (ZL3b transliteration, with the bifolium order of L. F. Davis):

1. **A ladder.** Inside a word the signs go down a fixed order of 28 rungs; 86 % of consecutive pairs follow it.
2. **A wheel.** Folded on itself, the ladder becomes a 12-position dial with the needle moving one way only.
3. **The space.** At first the space sat at the end of the wheel, at hour 12. Period documents on clockwork and automata (the two-pallet escapement, the pin drum) gave the clue that a pause is one more tooth, not the end. Placed as a tooth, the rhythm of the text fits best at hour 4 (72.6 % against 58.5 % at the end).
4. **Recovery tests.** Every estimator was first run on simulated text produced by the same process, and only then on the manuscript.
5. **Controls.** Thirteen period languages were forced through the same wheel with the best letter-to-position assignment found for each. None comes close: 3.01 to 3.54 bits per step against the manuscript's 1.75.

The two parts meet in the object itself: the devices of Regiomontanus's circle are wheels and discs with 12 signs that only move forward, the same kind of mechanism the text reveals.

## What is in this repository

| Path | What it is |
|---|---|
| `papers/` | The paper in English and Spanish (PDF) |
| `automaton-engine/python/automaton_engine.py` | The automaton in Python (standard library only) |
| `automaton-engine/js/automaton-engine.js` | The same automaton in JavaScript (browser and Node) |
| `web/` | Interactive website: **Automaton**, **Stairway**, **Data**, **Author**, **Paper**, **Sources** |
| `tools/export_web_data.py` | Rebuilds `web/data/voynich-data.js` from a transliteration |
| `tools/export_sources.py` | Rebuilds the list of sources from the paper's bibliography |

![The stairway of signs: the 28 rungs in order, with the links between consecutive signs](assets/stairway.png)

### The website

- **Automaton**: choose any page and press play. The needle writes the text step by step, with the word, the sign and its coordinates marked in sync; switch between EVA letters and the manuscript's own glyphs.
- **Stairway**: the 28-rung order of the signs, with every link drawn and measured.
- **Data**: the measurements of the paper, from the timeline of owners to the forbidden steps, the rotation of languages A and B, the scribes and the language controls.
- **Author**: what is documented about Johannes Küngsperg and what is proposed.
- **Paper** and **Sources**: the paper in English and Spanish, and the full list of what was consulted.

Live site: **https://alejomalia.github.io/voynich/**. Locally, open `web/index.html` in a browser, or serve the repository root with any static server (the root `index.html` redirects to `web/`).

### What the engine implements

- **Glyph classes**: EVA glyphs fall into 12 positions. Variants count as one sign: p = t, f = k; ch, sh, cth, ckh, cph and cfh are one sign each; repeated e or i strokes count as one.
- **Forward-only needle**: every step is a jump of 1 to 12 positions.
- **18 forbidden steps** out of 144, and **rare steps** (under 0.5 % of the exits of their position).
- **Two-tooth memory**: the next step depends on the current and the previous position.
- **Escapement**: inside the word almost every jump is odd, so the needle alternates between even and odd positions, like the two pallets of a clock escapement.
- **Turns**: every word makes at least one full turn, almost always two.
- **Head and tail**: an extra turn crosses the space slot without marking it; that silent crossing splits the word into a head and a tail.
- **Line reset**: the wheel starts again on every line.
- **Scribe errors**: rare steps, each repaired by changing one sign.
- **Generator**: an order-2 chain that never takes a forbidden step.
- **Coordinates**: step-by-step needle data for animation.

### Usage

```bash
python automaton-engine/python/automaton_engine.py ZL3b.ivtff.txt
```

```js
const E = require('./automaton-engine/js/automaton-engine.js');
const pages = E.readIvtff(require('fs').readFileSync('ZL3b.ivtff.txt', 'utf8'));
const wheel = E.Automaton.fromPages(pages);
wheel.coordinates(pages[0].lines[0].t);
```

## Data and credits

- **Transliteration**: ZL3b (R. Zandbergen and G. Landini, IVTFF), from voynich.nu.
- **Scribes**: the five hands identified by L. F. Davis (2020), named here Molay (Hand 1), Troyes (Hand 2), Paris (Hand 3), Roldan (Hand 4) and Arthur (Hand 5).
- **Portrait of Regiomontanus**: engraving, Wikimedia Commons.
- **Voynich typeface**: VoynichEVA.
- **Research, paper and code**: Alejo Malia, 2026.

## How to cite

> Malia, A. (2026). *Voynich: Regiomontanus and the automaton that dictated the manuscript* (v0.6). Zenodo. https://doi.org/10.5281/zenodo.25125941

GitHub's **Cite this repository** button uses [CITATION.cff](CITATION.cff).

## License

[Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/). You may share and adapt this work for any purpose, giving credit to Alejo Malia. Third-party material keeps its own terms; see [LICENSE](LICENSE).
