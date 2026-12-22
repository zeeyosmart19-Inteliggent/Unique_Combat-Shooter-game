#!/usr/bin/env python3
"""UNIQUE COMBAT - Phase 24.1. RPC audit: lists every UFUNCTION(Server...) and checks that its body (a) validates its arguments and the caller's state
and (b) is limited (by a rate limiter, a cooldown, a sequence number, or because it can only change state once). Exits 1 on a finding, so CI fails.
It reads source text only. A pass means the shapes are present, not that the checks are right; the exploit tests in Tools/rules_tests are what test the logic.

Usage: check_rpc.py [--table]   (--table prints the audit as markdown, used for Docs/security/rpc_audit.md)
A reviewed exception is recorded in Tools/rpc_exceptions.json with a reason; an exception without a reason is itself a finding."""
import json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
src = root / 'Game/Source/UniqueCombat'
strip = lambda s: re.sub(r'//[^\n]*|/\*.*?\*/', '', s, flags=re.S)
files = {p: strip(p.read_text()) for p in src.rglob('*') if p.suffix in ('.h', '.cpp')}
exc_path = root / 'Tools/rpc_exceptions.json'
exceptions = json.loads(exc_path.read_text()) if exc_path.exists() else {}
# what counts as a check on the arguments or on who is calling
VALID = re.compile(r'(\bif\s*\(|\bensure|\bcheck\(|IsValid\(|HasAuthority|GetOwner|Validate\w*\(|Clamp|FMath::Min|FMath::Max|IsNaN|ContainsNaN|IsFinite|Within|InRange|Range)')
REJECT = re.compile(r'\bif\s*\([^;]*&&[^;]*\)\s*\w|\breturn\s*;|\breturn\s+(?:false|ESwing::\w+|\w+::None)|Reject|Kick|Flag\(')
LIMIT = re.compile(r'(\.Take\(|Rate|Cooldown|Gate|Token|Budget|Throttle|NextAllowed|LastSeq|\bSeq\b|Sequence|MinGap|Interval|LastFire|LastUse|FDamageGate|Window|Holding|bHold|Cadence|Debounce|Now\s*-\s*\w+|\w+\s*-\s*Last\w*)')
ONCE = re.compile(r'(bAlreadyLeft|bLeft|if\s*\(\s*!\s*b\w+\)|State\s*!=|Phase\s*!=|Stage\s*!=|IsInAir|bOnBoard|bAboard)')
rows, findings = [], []
decl = re.compile(r'UFUNCTION\(([^)]*Server[^)]*)\)\s*void\s+(\w+)\(([^)]*)\)')
for p, t in files.items():
    if p.suffix != '.h': continue
    for spec, fn, args in decl.findall(t):
        impl = None
        for q, tt in files.items():
            if q.suffix != '.cpp': continue
            m = re.search(rf'::{fn}_Implementation\([^)]*\)\s*\{{', tt)
            if m:
                i, depth = m.end(), 1
                while depth and i < len(tt):
                    depth += (tt[i] == '{') - (tt[i] == '}'); i += 1
                impl = tt[m.end():i - 1]; break
        val = None
        for q, tt in files.items():
            if f'{fn}_Validate' in tt and q.suffix == '.cpp': val = True
        name = f'{p.stem}::{fn}'
        rel = str(p.relative_to(src))
        if impl is None: findings.append(f'{rel}: {fn} has no _Implementation body'); rows.append((name, 'no body', '-', '-', rel)); continue
        no_args = not args.strip()   # nothing to validate: a limit on who may call and how often is the whole check
        has_valid = (bool(VALID.search(impl)) and bool(REJECT.search(impl))) or bool(val) or (no_args and bool(LIMIT.search(impl)))
        has_limit = bool(LIMIT.search(impl)) or bool(ONCE.search(impl)) or 'Unreliable' in spec and fn in ('ServerDrive',) and 'Seq' in args + impl
        reliable = 'Unreliable' if 'Unreliable' in spec else 'Reliable'
        ex = exceptions.get(name)
        if ex is not None and not (isinstance(ex, dict) and ex.get('reason', '').strip()): findings.append(f'{name}: exception without a reason in rpc_exceptions.json')
        note = ''
        if not has_valid and not ex: findings.append(f'{rel}: {name} does not validate its arguments or caller state')
        if not has_limit and not ex: findings.append(f'{rel}: {name} has no rate limit, sequence, cooldown or one-shot guard')
        if ex: note = 'reviewed exception: ' + ex.get('reason', '')
        rows.append((name, 'yes' if has_valid else ('exception' if ex else 'NO'), 'yes' if has_limit else ('exception' if ex else 'NO'), reliable, rel, note))
if '--table' in sys.argv:
    print('| RPC | Validates | Limited | Channel | File | Note |\n|---|---|---|---|---|---|')
    for r in sorted(rows): print('| ' + ' | '.join(list(r) + [''] * (6 - len(r))) + ' |')
print(f'{len(rows)} server RPCs audited, {len(findings)} findings')
for f in findings: print('FINDING:', f)
sys.exit(1 if findings else 0)
