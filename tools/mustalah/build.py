"""Build data/mustalah/*.json from the extracted Arabic (src/) and content.py, glossary.py, diagrams.py.

usage: python3 -I build.py [--check]      (--check validates without writing)
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from content import NUKHBAH, BAYQ, BAYQ_X, BAYQ_SECTIONS, SHARH  # noqa: E402
from glossary import TERMS  # noqa: E402
from diagrams import DIAGRAMS  # noqa: E402
import examples as EX  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'data', 'mustalah')
TERM_RE = re.compile(r'\{\{([a-z_]+)(?:\|[^}]*)?\}\}')
errors = []


def terms_in(*texts):
    keys = []
    for s in texts:
        for k in TERM_RE.findall(s or ''):
            if k not in TERMS:
                errors.append(f'unknown term {{{{{k}}}}} in: {s[:60]}')
            elif k not in keys:
                keys.append(k)
    return keys


def check_text(s, where):
    if s.count('{{') != s.count('}}'):
        errors.append(f'unbalanced braces in {where}: {s[:60]}')


def note(n):
    if not n:
        return None
    out = {'en': n['en']}
    check_text(n['en'], 'note')
    if n.get('ar'):
        out['ar'] = n['ar']
    if n.get('src'):
        key, page_id, page = n['src']
        out['src'] = {'sharh': key, 'page_id': page_id, 'page': page}
    return out


def diagram(name):
    if name and name not in DIAGRAMS:
        errors.append(f'unknown diagram {name}')
    return name


def nukhbah():
    src = json.load(open(os.path.join(HERE, 'src', 'nukhbah_src.json'), encoding='utf-8'))
    used = set()
    sections = []
    for sec in NUKHBAH:
        if 'heading_line' in sec:
            used.add(sec['heading_line'])
        units = []
        for un in sec['units']:
            for i in un['lines']:
                if i in used:
                    errors.append(f'nukhbah line {i} used twice')
                used.add(i)
            arabic = ' '.join(src[i]['t'] for i in un['lines'])
            arabic = re.sub(r'^\*\s*', '', arabic).strip()
            check_text(un['en'], f'nukhbah {un["lines"]}')
            item = {'id': 'n' + str(un['lines'][0]), 'page': src[un['lines'][0]]['page'], 'ar': arabic, 'en': un['en'],
                    'terms': terms_in(un['en'], (un.get('note') or {}).get('en'))}
            if un.get('note'):
                item['note'] = note(un['note'])
            if un.get('diagram'):
                item['diagram'] = diagram(un['diagram'])
            units.append(item)
        sections.append({'id': sec['id'], 'heading': sec['h'], 'units': units})
    missing = sorted(set(range(len(src))) - used)
    if missing:
        errors.append(f'nukhbah lines not used: {missing}')
    return {
        'schema': 'arbaeen.matn', 'version': '1.0',
        'book': {
            'key': 'nukhbah', 'form': 'prose',
            'title': {'ar': 'نخبة الفكر في مصطلح أهل الأثر', 'en': 'Nukhbat al-Fikar fī Muṣṭalaḥ Ahl al-Athar'},
            'author': {'ar': 'الحافظ ابن حجر العسقلاني (ت ٨٥٢هـ)', 'en': 'al-Ḥāfiẓ Ibn Ḥajar al-ʿAsqalānī (d. 852 AH)'},
            'editor': {'ar': 'د. عبد المحسن بن محمد القاسم', 'en': 'Dr ʿAbd al-Muḥsin ibn Muḥammad al-Qāsim'},
            'edition': {'ar': 'الطبعة الثانية، ١٤٤١هـ', 'en': '2nd ed., 1441 AH (2020)'},
            'source': {'shamela': 616, 'pages': '49–76'},
            'sharh': 'nuzhah',
        },
        'sections': sections,
    }


def bayquniyyah():
    src = json.load(open(os.path.join(HERE, 'src', 'bayquniyyah_src.json'), encoding='utf-8'))
    if set(BAYQ) != {v['n'] for v in src}:
        errors.append('bayquniyyah: verse numbers differ between src and content')
    starts = dict(BAYQ_SECTIONS)
    sections = []
    for v in src:
        n = v['n']
        if n in starts:
            sections.append({'id': f'b{n}', 'heading': starts[n], 'units': []})
        a, b = BAYQ[n]
        x = BAYQ_X.get(n, {})
        for s in (a, b):
            check_text(s, f'verse {n}')
        item = {'id': f'v{n}', 'n': n, 'page': v['page'], 'ar': [v['a'], v['b']], 'en': [a, b],
                'terms': terms_in(a, b, (x.get('note') or {}).get('en'))}
        if x.get('note'):
            item['note'] = note(x['note'])
        if x.get('diagram'):
            item['diagram'] = diagram(x['diagram'])
        sections[-1]['units'].append(item)
    return {
        'schema': 'arbaeen.matn', 'version': '1.0',
        'book': {
            'key': 'bayquniyyah', 'form': 'verse',
            'title': {'ar': 'المنظومة البيقونية', 'en': 'al-Manẓūmah al-Bayqūniyyah'},
            'author': {'ar': 'عمر بن محمد بن فتوح البيقوني (كان حيًّا قبل ١٠٨٠هـ)', 'en': 'ʿUmar ibn Muḥammad ibn Futūḥ al-Bayqūnī (alive before 1080 AH)'},
            'editor': {'ar': 'د. عبد المحسن بن محمد القاسم، في «متون طالب العلم» المستوى الثالث', 'en': 'Dr ʿAbd al-Muḥsin al-Qāsim, in Mutūn Ṭālib al-ʿIlm, level 3'},
            'edition': {'ar': 'الطبعة الخامسة، ١٤٤١هـ', 'en': '5th ed., 1441 AH'},
            'source': {'shamela': 573, 'pages': '27–32'},
            'meter': {'ar': 'بحر الرجز، ٣٤ بيتًا', 'en': 'rajaz metre, 34 verses'},
            'sharh': 'taqrirat',
        },
        'sections': sections,
    }


def check_diagrams():
    def cell(c):
        if isinstance(c, str) and c.startswith('t:') and c[2:] not in TERMS:
            errors.append(f'diagram term {c}')
        if isinstance(c, dict):
            if 't' in c and c['t'] not in TERMS:
                errors.append(f'diagram term {c["t"]}')
            for k in c.get('kids', []):
                cell(k)
    for d in DIAGRAMS.values():
        if d['kind'] == 'tree':
            cell(d['root'])
        for r in d.get('rows', []):
            if isinstance(r, list):
                for c in r:
                    cell(c)
            else:
                cell(r)
        for it in d.get('items', []):
            for k in ('yes', 'also'):
                if k in it:
                    cell(it[k])
        if 'start' in d:
            cell(d['start'])


def source(src, where):
    """(book key, printed page) → {b, p, id}: the Shamela page id is checked against PAGES / the offset."""
    key, page = src
    b = EX.BOOKS.get(key)
    if not b:
        errors.append(f'{where}: unknown source {key}')
        return None
    if page is None:
        return {'b': key}
    pid = page + b['offset'] if 'offset' in b else EX.PAGES.get(key, {}).get(page)
    if pid is None:
        errors.append(f'{where}: no Shamela page id for {key} p{page}')
    return {'b': key, 'p': page, 'id': pid}


def item(x, where):
    for k in x['t'] if 't' in x else []:
        if k not in TERMS:
            errors.append(f'{where}: unknown term {k}')
    for k in ('en', 'ar', 'src'):
        if not x.get(k):
            errors.append(f'{where}: missing {k}')
    out = {'en': x['en'], 'ar': x['ar'], 'src': source(x['src'], where)}
    if 't' in x:
        out['t'] = x['t']
    if x.get('by'):
        out['by'] = x['by']
    if x.get('n'):
        out['n'] = x['n']
    return out


def examples():
    ex = {}
    for k, xs in EX.EXAMPLES.items():
        if k not in TERMS:
            errors.append(f'examples: unknown term {k}')
        ex[k] = [item(x, f'example {k}') for x in xs]
    hd = {str(n): [item(x, f'hadith {n}') for x in xs] for n, xs in EX.HADITH.items()}
    books = {k: {kk: v for kk, v in b.items() if kk != 'offset'} for k, b in EX.BOOKS.items()}
    return ex, hd, item(EX.MARFU, 'marfu'), books


def main():
    books = {'nukhbah': nukhbah(), 'bayquniyyah': bayquniyyah()}
    check_diagrams()
    terms = {k: {'tr': tr, 'ar': ar, 'en': en, 'def_ar': dar} for k, (tr, ar, en, dar) in TERMS.items()}
    used = {k for b in books.values() for s in b['sections'] for un in s['units'] for k in un['terms']}
    ex, hd, marfu, srcbooks = examples()
    common = {'schema': 'arbaeen.mustalah', 'version': '1.1', 'terms': terms, 'diagrams': DIAGRAMS,
              'examples': ex, 'hadith': hd, 'marfu': marfu, 'sources': srcbooks,
              'sharh': {k: {**v, 'url': f'https://shamela.ws/book/{v["book"]}'} for k, v in SHARH.items()}}
    if errors:
        print('\n'.join(errors))
        sys.exit(1)
    n_units = {k: sum(len(s['units']) for s in b['sections']) for k, b in books.items()}
    n_notes = {k: sum(1 for s in b['sections'] for un in s['units'] if un.get('note')) for k, b in books.items()}
    print(f'units {n_units}, notes {n_notes}, terms {len(terms)} ({len(used)} used in the texts), diagrams {len(DIAGRAMS)}')
    print(f'examples: {sum(map(len, ex.values()))} for {len(ex)} terms; hadith notes: {sum(map(len, hd.values()))} for {len(hd)} hadith')
    unused = sorted(set(TERMS) - used)
    if unused:
        print('glossary terms not marked in the texts (diagrams only):', ', '.join(unused))
    if '--check' in sys.argv:
        return
    os.makedirs(OUT, exist_ok=True)
    for name, obj in [('common', common), *books.items()]:
        with open(os.path.join(OUT, name + '.json'), 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    print('wrote', os.path.relpath(OUT))


if __name__ == '__main__':
    main()
