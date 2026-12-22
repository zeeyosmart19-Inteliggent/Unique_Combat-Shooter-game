#!/usr/bin/env python3
"""Cheap source checks that need no Unreal. Passing this does NOT mean the code compiles."""
import pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent / 'Game/Source/UniqueCombat'
files = [p for p in root.rglob('*') if p.suffix in ('.h', '.cpp')]
text = {p: p.read_text() for p in files}
strip = lambda s: re.sub(r'//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])\'', '', s, flags=re.S)
err = []
every = '\n'.join(strip(t) for t in text.values())
for p, raw in text.items():
    s, rel = strip(raw), p.relative_to(root)
    for a, b in ('{}', '()', '[]'):
        if s.count(a) != s.count(b): err.append(f'{rel}: unbalanced {a}{b} {s.count(a)}/{s.count(b)}')
    for inc in re.findall(r'#include "([A-Z][A-Za-z]+/UC\w+\.h|Rules/\w+\.h)"', raw):
        if not (root / inc).exists(): err.append(f'{rel}: missing include {inc}')
    if 'LogTemp' in s: err.append(f'{rel}: use a LogUC category, not LogTemp')
    incs = re.findall(r'#include "([^"]+)"', raw)
    if re.search(r'\bGENERATED_BODY\(\)', s):
        if not incs or incs[-1] != p.stem + '.generated.h': err.append(f'{rel}: generated.h must be the last include')
    if p.suffix == '.h':
        multi = re.sub(r'class UNIQUECOMBAT_API [^\n]*\};', '', s)   # one-line classes have nothing to check
        for cls, body in re.findall(r'class UNIQUECOMBAT_API (\w+)[^{;]*\{(.*?)\n\};', multi, flags=re.S):
            for spec, fn in re.findall(r'UFUNCTION\(([^)]*)\)\s*void (\w+)\(', body):
                name = fn + ('_Implementation' if re.search(r'Server|Client|NetMulticast', spec) else '')
                if f'{cls}::{name}(' not in every and not re.search(rf'void {fn}\([^;{{]*\)\s*(const)?\s*\{{', body): err.append(f'{rel}: {cls}::{name} not implemented')
            if re.search(r'UPROPERTY\([^)]*Replicated', body) and f'{cls}::GetLifetimeReplicatedProps' not in every: err.append(f'{rel}: {cls} has no GetLifetimeReplicatedProps')
            for prop in re.findall(r'UPROPERTY\([^)]*Replicated[^)]*\)\s*(?:[\w:]+(?:<[^;]*?>)?)\s+(\w+)', body):
                if not re.search(rf'DOREPLIFETIME\w*\({cls},\s*{prop}\b', every): err.append(f'{rel}: {cls}::{prop} replicated but not registered')
            for fn in re.findall(r'^\t(?:virtual |static )?(?:[\w:<>*&, ]+?)[ *&](\w+)\([^;{}]*\)(?: const)?(?: override)?;', body, flags=re.M):
                if fn not in ('GENERATED_BODY',) and not re.search(rf'{cls}::{fn}(_Implementation)?\(', every): err.append(f'{rel}: {cls}::{fn} declared, no definition')
# A .cpp must include, directly or through project headers, what it uses. Unreal's merged builds can hide this until a file is built alone.
code = {p: strip(t) for p, t in text.items()}
links = {p: [root / i for i in re.findall(r'#include "([^"]+)"', t) if (root / i).exists()] for p, t in text.items()}
def reach(p):
    seen, todo = {p}, [p]
    while todo:
        for q in links[todo.pop()]:
            if q not in seen: seen.add(q); todo.append(q)
    return seen
home, rules, members = {}, {}, {}
for p, c in code.items():
    if p.suffix != '.h': continue
    for n in re.findall(r'^(?:class|struct|enum class)\s+(?:UNIQUECOMBAT_API\s+)?((?:AUC|UUC|FUC|EUC|IUC)\w+)[^;{]*\{|^UENUM\(\w*\)\s*enum class (\w+)', c, flags=re.M): home.setdefault(n[0] or n[1], p)
    for n in re.findall(r'^namespace (UC[A-Z]\w+)', c, flags=re.M):
        if n != 'UCRules': home.setdefault(n, p)
    if p.parent.name == 'Rules':
        for n in re.findall(r'\bnamespace (\w+)\s*\{', c): rules.setdefault(n, set()).add(p)   # nested ones such as UCRules::BG
        for n in re.findall(r'\b(?:struct|class|enum class|using)\s+(\w+)|[{,]\s*(\w+)\s*=|\b(\w+)\s*\(|\bconstexpr\s+[\w:]+\s+(\w+)|,\s*(\w+)\s*=|\b(\w+)\[\]', c):
            for x in n:
                if x: rules.setdefault(x, set()).add(p)
    for cls, n in re.findall(r'TObjectPtr<(?:class )?((?:AUC|UUC)\w+)>\s+(\w+)', c): members.setdefault(n, set()).add(cls)
for p, c in code.items():
    if p.suffix != '.cpp': continue
    have, rel = reach(p), p.relative_to(root)
    used = {n for n in re.findall(r'\b((?:AUC|UUC|FUC|EUC|IUC|UC)\w+)::', c)} | {n for n in re.findall(r'<(?:const )?((?:AUC|UUC)\w+)>\s*\(', c)}
    used |= {next(iter(members[n])) for n in re.findall(r'\b(\w+)->', c) if len(members.get(n, ())) == 1}
    for n in sorted(used):
        if n in home and home[n] not in have: err.append(f'{rel}: uses {n} without {home[n].relative_to(root)}')
    for n in sorted(set(re.findall(r'\bUCRules::(\w+)', c))):
        if n not in rules: err.append(f'{rel}: UCRules::{n} does not exist')
        elif not rules[n] & have: err.append(f'{rel}: uses UCRules::{n} without {sorted(str(q.relative_to(root)) for q in rules[n])[0]}')
# Merged builds put many .cpp files into one: two file-level statics may not share a name.
seen = {}
for p, c in code.items():
    if p.suffix != '.cpp': continue
    for line in c.split('\n'):
        if not line.startswith('static '): continue
        names = re.findall(r'(?:^static (?:constexpr |const |inline )*[\w:]+(?:<[^>]*>)?[ *&]+|\), |, )(\w+)\s*[({=;\[]', line) if '{' not in line or re.match(r'static (const|constexpr) ', line) else re.findall(r'^static (?:constexpr |const |inline )*[\w:]+(?:<[^>]*>)?[ *&]+(\w+)', line)
        for n in names[:1] if 'FLinearColor' not in line else names:
            if n in seen and seen[n] != p: err.append(f'{p.relative_to(root)}: static {n} is also in {seen[n].relative_to(root)}')
            seen.setdefault(n, p)
print(f'{len(files)} files checked, {len(err)} problems'); print('\n'.join(err)); sys.exit(bool(err))
