#!/usr/bin/env python3
"""UNIQUE COMBAT - Phase 26.2. Localisation check. Exit 1 on a problem.
 1. every string key used by the rules headers exists in Docs/localization/strings_en.csv (and nothing sits there unused)
 2. every other strings_<lang>.csv has the same keys and the same {placeholders} as English
 3. English text has no double spaces, no trailing space, and keeps every string under 90 characters (room for 40% growth in a 130 character label)
 4. --pseudo writes strings_pseudo.csv (accents + 40% padding) for the in-game pseudo-language check
Only English exists today. No translation has been made or reviewed; see Docs/localization/README.md."""
import csv, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
loc = root / 'Docs/localization'
def read(p): return {r['key']: r for r in csv.DictReader(open(p, newline='', encoding='utf-8'))}
en = read(loc / 'strings_en.csv'); err = []
used = set()
for f in ('UiFlow.h', 'Tutorial.h'):
    used |= set(re.findall(r'"((?:err|name|queue|play|party|shop|tut)\.[a-z_]+)"', (root / 'Game/Source/UniqueCombat/Rules' / f).read_text()))
for k in sorted(used - set(en)): err.append(f'key used in code but missing from strings_en.csv: {k}')
for k in sorted(set(en) - used): err.append(f'key in strings_en.csv but not used by the code: {k}')
ph = lambda s: sorted(re.findall(r'\{(\w+)\}', s))
for k, r in en.items():
    t = r['en']
    if '  ' in t or t != t.strip(): err.append(f'{k}: spacing')
    if len(t) > 90: err.append(f'{k}: {len(t)} characters, over 90')
langs = [p for p in loc.glob('strings_*.csv') if p.stem not in ('strings_en', 'strings_pseudo')]
for p in langs:
    t = read(p)
    for k in en:
        if k not in t: err.append(f'{p.name}: missing {k}')
        elif ph(en[k]['en']) != ph(t[k][p.stem.split('_', 1)[1]]): err.append(f'{p.name}: placeholders differ in {k}')
    for k in t:
        if k not in en: err.append(f'{p.name}: unknown key {k}')
MAP = dict(zip('abcdefghijklmnopqrstuvwxyz', 'åƀçðéƒĝĥîĵķļḿñöþqřšţûvŵxýž'))
def pseudo(s):
    out, inside, n = '[', False, 0
    for c in s:
        if c == '{': inside = True
        out += c if inside or not c.isalpha() else MAP.get(c.lower(), c); n += 0 if inside or not c.isalpha() else 1
        if c == '}': inside = False
    return out + '~' * round(n * 0.4) + ']'
if '--pseudo' in sys.argv:
    with open(loc / 'strings_pseudo.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(['key', 'pseudo'])
        for k, r in en.items(): w.writerow([k, pseudo(r['en'])])
print(f'{len(en)} strings, {len(langs)} translations, {len(err)} problems')
for e in err: print('PROBLEM:', e)
sys.exit(1 if err else 0)
