"""Compare raw CK3 startup diagnostics without counting both validation passes as distinct keys."""

import argparse
from collections import Counter
import json
from pathlib import Path
import re

WORK = Path(__file__).resolve().parents[1] / 'work'
WARNINGS = {
    'jomini_effect.cpp:1181': ('read without write', re.compile(r"^(.*?) '([^']+)' is used but is never set\.")),
    'jomini_effect.cpp:1165': ('write without read', re.compile(r"^(.*?) '([^']+)' is set but is never used\.")),
    'static_modifier.cpp:256': ('unused', re.compile(r"^(Modifier) '([^']+)' was not used")),
    'jomini_eventmanager.cpp:369': ('orphan', re.compile(r"^(Event) ([\w.]+) is orphaned")),
}
RESTORED = {'pam_great_schism_happened', 'natural_disaster_initial_grace_period',
            'rd_chars_needing_regencies', 'battle_poi_list'}
LINE = re.compile(r"^\[.*?\]\[E\]\[([^]]+)\]: (.+)")


def parse(lines):
    """Keep separate issues when the same key occurs under different scopes."""
    entries, other = Counter(), Counter()
    for line in lines:
        entry = LINE.match(line)
        if not entry:
            continue
        source, message = entry.groups()
        if source not in WARNINGS:
            other[source] += 1
            continue
        issue, pattern = WARNINGS[source]
        match = pattern.match(message)
        if not match:
            raise ValueError('Unexpected diagnostic format in '+source)
        kind, key = match.groups()
        entries[issue, kind, key] += 1
    if not entries:
        raise ValueError('No CK3 startup checks found in this log')
    return entries, other


def category(entry):
    """Only classify recognizable groups. Do not assume every remaining entry is harmless."""
    _, kind, key = entry
    if key.startswith('tf_'):
        return 'Tidefall key'
    if key in RESTORED:
        return 'startup or travel hook'
    if 'achievement' in key:
        return 'achievement identifier'
    if key.startswith('ep3_reconquered_'):
        return 'Byzantine reconquest'
    if key.endswith('_legend'):
        return 'legend identifier'
    if kind == 'Modifier' and key.startswith('gdp_ancient_craft_') and key.endswith('_house_modifier'):
        # gdp_merchant_scripted_effects.txt builds the identifier from $CATEGORY$.
        return 'merchant recipe with dynamic key (keep)'
    return kind


def read(name):
    path = Path(name)
    if not path.exists():
        path = WORK/path
    if path.is_dir():
        path = path/'logs/error.log'
    with path.open(encoding='utf-8-sig', errors='replace') as src:
        return parse(src)


def compare(current, previous):
    def rows(keys):
        return [dict(issue=issue, kind=kind, key=key, before=previous[issue, kind, key],
                     after=current[issue, kind, key]) for issue, kind, key in sorted(keys)]
    groups = Counter()
    for entry, count in current.items():
        groups[category(entry)] += count
    return {
        'raw': sum(current.values()),
        'distinct': len(current),
        'raw_by_group': dict(groups.most_common()),
        'resolved': rows(previous.keys() - current.keys()),
        'introduced': rows(current.keys() - previous.keys()),
        'repeat_count_changed': rows(k for k in current.keys() & previous.keys() if current[k] != previous[k]),
        'outstanding': rows(current),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('current', help='QA folder name under work/, folder path, or raw error.log')
    parser.add_argument('--baseline', default='gfx112', help='baseline log, by default the original 0.11.0 graphical load')
    parser.add_argument('--json', action='store_true', help='include all individual entries and counts')
    parser.add_argument('--check', action='store_true', help='fail on new keys, unfixed hooks or other graphical load errors')
    args = parser.parse_args()
    current, other = read(args.current)
    previous, _ = read(args.baseline)
    report = compare(current, previous)
    report['other_errors'] = dict(other)
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print(f"Startup lines {sum(previous.values())} -> {report['raw']}, distinct keys and issues {len(previous)} -> {report['distinct']}")
        print('Raw lines by group', report['raw_by_group'])
        print('Resolved', len(report['resolved']), 'new', len(report['introduced']),
              'frequency changed', len(report['repeat_count_changed']))
        for row in report['introduced']:
            print('+', row['kind'], row['key'], row['issue'])
        print('Other errors by engine source', dict(other))
    if args.check:
        outstanding = [key for _, _, key in current if key in RESTORED or key.startswith('tf_')]
        if report['introduced'] or outstanding or other:
            raise SystemExit('Review new or unresolved diagnostic groups. Use --json for details.')


if __name__ == '__main__':
    main()
