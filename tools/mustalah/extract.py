"""Extract the voweled text of Nukhbat al-Fikar (al-Qāsim's edition) and the Bayqūniyyah (Mutūn Ṭālib al-ʿIlm, level 3)
from the Shamela exports: main text only, without the editor's footnotes or their markers.

usage: python3 -I extract.py <out_dir>     writes <out_dir>/nukhbah_src.json and bayquniyyah_src.json
"""
import html, json, os, re, sys

DESK = os.path.expanduser('~/Desktop/تصدير من الشاملة')
SRC = {'nukhbah': 'نخبة الفكر - ت القاسم.htm', 'bayquniyyah': 'متون طالب العلم - المستوى الثالث.htm'}


def pages(fn):
    s = open(os.path.join(DESK, fn), encoding='utf-8').read()
    for pg in s.split("<div class='PageText'>")[1:]:
        m = re.search(r"\(ص: (\d+)\)", pg)
        body = re.sub(r"<div class='PageHead'>.*?</div>", '', pg, flags=re.S)
        body = re.split(r"<hr width='95' align='right'>", body)[0]
        body = body.replace('</p>', '\n').replace('<p>', '\n')
        body = re.sub(r'<[^>]+>', '', body)
        body = html.unescape(body).replace('‌', '').replace('\xa0', ' ')
        body = re.sub(r'\(\d+\)', '', body)  # footnote markers
        lines = [re.sub(r'\s+', ' ', l).strip() for l in body.split('\n')]
        yield (int(m.group(1)) if m else None), [l for l in lines if l]


def nukhbah():
    out = []
    for num, lines in pages(SRC['nukhbah']):
        if num is None or not 49 <= num <= 76:
            continue
        for l in lines:
            if l in ('* * *', 'تم بحمد الله') or set(l) <= set('. '):
                continue
            out.append({'page': num, 't': l})
    return out


def bayquniyyah():
    out = []
    for num, lines in pages(SRC['bayquniyyah']):
        if num is None or not 27 <= num <= 32:
            continue
        for l in lines:
            m = re.match(r'(\d+) - (.+?) … (.+)$', l)
            if m:
                out.append({'page': num, 'n': int(m.group(1)), 'a': m.group(2).strip(), 'b': m.group(3).strip()})
    assert [v['n'] for v in out] == list(range(1, 35)), [v['n'] for v in out]
    return out


if __name__ == '__main__':
    d = sys.argv[1]
    os.makedirs(d, exist_ok=True)
    for name, fn in (('nukhbah', nukhbah), ('bayquniyyah', bayquniyyah)):
        data = fn()
        json.dump(data, open(os.path.join(d, name + '_src.json'), 'w'), ensure_ascii=False, indent=0)
        print(name, len(data))
