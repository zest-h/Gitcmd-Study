"""Build the portable git-cmd.html and its GitHub Pages index.html redirect."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = 'git-cmd.html'
REDIRECT = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>Git 命令图鉴</title>
<link rel="canonical" href="{page}">
<meta http-equiv="refresh" content="0; url={page}">
<script>location.replace('{page}'+location.search+location.hash);</script>
</head>
<body>
<p><a href="{page}">Git 命令图鉴</a></p>
</body>
</html>
"""


def load(name):
    return json.loads((ROOT / 'data' / (name + '.json')).read_text(encoding='utf-8'))


def collect():
    cats, official, cards = load('categories'), load('official'), load('core') + load('advanced')
    cat_names = {row['id'] for row in cats}
    commands = {row['name'] for row in official['commands']}
    assert len(cat_names) == len(cats), 'Duplicate chapter id'
    assert len(commands) == len(official['commands']), 'Duplicate official command'
    summaries = load('summaries')
    assert commands == set(summaries), 'Chinese index is incomplete'
    assert all(row['summary'] == summaries[row['name']] for row in official['commands']), 'Run sync_index.py after changing translations'
    assert set(card['category'] for card in cards) == cat_names, 'Missing or unknown learning chapter'
    ids, titles = set(), set()
    for card in cards:
        id_ = card['id']
        assert re.fullmatch(r'[a-z][a-z0-9-]+', id_) and id_ not in ids, id_
        ids.add(id_)
        assert card['title'] not in titles, card['title']
        titles.add(card['title'])
        assert card['command'] in commands, (id_, card['command'])
        for f in ('example', 'summary', 'title'):
            assert isinstance(card[f], str) and card[f].strip() == card[f] and card[f], (id_,f)
        assert card['example'].startswith('git ') and card['title'].startswith('git '), id_
        assert '\n' not in card['example'] and not card['example'].startswith('$'), id_
        assert isinstance(card['aliases'], list) and len(card['aliases']) >= 2 and all(isinstance(x,str) and x.strip() for x in card['aliases']), id_
        assert isinstance(card['rank'], int) and 1 <= card['rank'] <= 99, id_
    return dict(categories=cats, cards=cards, official=official)


def render(data):
    src = ROOT / 'src'
    page = (src / 'page.html').read_text('utf-8')
    parts = {'/*@@CSS@@*/': (src / 'style.css').read_text('utf-8'),
             '/*@@SEARCH@@*/': (src / 'search.js').read_text('utf-8'),
             '/*@@APP@@*/': (src / 'app.js').read_text('utf-8'),
             '@@DATA@@': json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')}
    for needle, value in parts.items():
        assert page.count(needle) == 1, needle
        if needle in ('/*@@SEARCH@@*/','/*@@APP@@*/'):
            assert not re.search(r'</script', value, re.I), 'Unsafe closing script tag'
        page = page.replace(needle, value)
    return page


if __name__ == '__main__':
    data = collect()
    page = render(data)
    outputs = [(ROOT / PAGE, page), (ROOT / 'index.html', REDIRECT.format(page=PAGE))]
    if '--check' in sys.argv:
        for path, text in outputs:
            if not path.is_file() or path.read_text('utf-8') != text:
                sys.exit(path.name + ' is missing or stale; run scripts/build.py')
        print(', '.join(path.name for path, _ in outputs) + ' match the source and catalogue.')
    else:
        for path, text in outputs:
            with path.open('w', encoding='utf-8', newline='\n') as f:
                f.write(text)
        print(f"Built {PAGE} ({len(page.encode('utf8')):,} bytes) plus index.html redirect, "
              f"{len(data['cards'])} learning cards, {len(data['official']['commands'])} official entries.")
