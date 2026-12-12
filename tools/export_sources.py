"""Write web/data/sources.js from the paper's English bibliography (markdown).
Usage: python tools/export_sources.py path/to/bibliography.md"""
import html, json, re, sys
from pathlib import Path

def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'\*(.+?)\*', r'<i>\1</i>', s)
    s = re.sub(r'(https?://(?:&amp;|[^\s<),;])+)', r'<a href="\1" target="_blank" rel="noopener">\1</a>', s)
    return s

src = Path(sys.argv[1]).read_text(encoding='utf8')
intro, groups, cur = '', [], None
for line in src.splitlines():
    t = line.strip()
    if not t or t.startswith('<') or t == '---':
        continue
    if t.startswith('### '):
        cur = {'title': t[4:].strip(), 'items': []}; groups.append(cur)
    elif t.startswith('- ') and cur is not None:
        cur['items'].append(inline(t[2:]))
    elif cur is None and not t.startswith('#'):
        intro += inline(t) + ' '
    elif cur is not None:
        cur['items'].append(inline(t))
groups.append({'title': 'Images used on this site', 'items': [inline('Portrait of Johannes Regiomontanus (engraving), Wikimedia Commons: https://upload.wikimedia.org/wikipedia/commons/1/14/Johannes_Regiomontanus2.jpg')]})
out = Path(__file__).resolve().parent.parent / 'web' / 'data' / 'sources.js'
out.write_text('window.SOURCES = ' + json.dumps({'intro': intro.strip(), 'groups': groups}, ensure_ascii=False) + ';\n', encoding='utf8')
print(out, sum(len(g['items']) for g in groups), 'items in', len(groups), 'groups')
