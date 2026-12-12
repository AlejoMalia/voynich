"""Build web/data/voynich-data.js from an IVTFF transliteration with the Python engine.
Usage: python tools/export_web_data.py path/to/ZL3b.ivtff.txt"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'automaton-engine', 'python'))
import automaton_engine as E

pages = E.read_ivtff(sys.argv[1])
W = E.Automaton.from_pages(pages)
out_pages = []
for p in pages:
    lines = [{'n': l.number, 'w': l.words, 's': ''.join(l.seps), 't': l.tape} for l in p.lines if l.tape]
    if lines:
        out_pages.append({'id': p.id, 'hand': p.hand, 'handN': p.meta.get('H', '?'), 'lang': p.language, 'topic': p.topic, 'lines': lines})
# per-scribe error rate (rare steps per 1,000 steps)
err = {}
for p in pages:
    for l in p.lines:
        t = l.tape
        if len(t) < 3: continue
        e = err.setdefault(p.hand, [0, 0]); e[0] += len(W.errors(t)); e[1] += len(t) - 1
stats = E.summary(pages)
stats['scribe_errors_per_mille'] = {k: round(1000 * a / b, 1) for k, (a, b) in err.items() if b > 2000}
stats['matrix'] = [[round(x, 4) for x in r] for r in W.P]
stats['forbidden'] = sorted(W.forbidden); stats['rare'] = sorted(W.rare)
data = {'names': E.NAMES, 'pages': out_pages, 'stats': stats,
        'stairway': json.load(open(os.path.join(ROOT, 'web', 'data', 'stairway.json'), encoding='utf-8'))}
open(os.path.join(ROOT, 'web', 'data', 'voynich-data.js'), 'w', encoding='utf-8').write('window.VOYNICH = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(out_pages), 'pages', stats['scribe_errors_per_mille'])
