"""Read-only checks for Tidefall text-mode observer saves (plain CK3 or zipped gamestate).

python -B projects/tidefall/tools/verify-observer.py [save-folder | YYYY_09_15.ck3]
Only totals and in-game dates are printed. Never extract saves or inspect account metadata.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys
import zipfile

DEFAULT = Path(__file__).resolve().parents[1] / 'work' / 'run' / 'save games'
FILENAME = re.compile(r'(\d+)_(09_15|01_01)\.ck3')
REALMS = 'mist pine frost dawn reed glass salt dusk'.split()
COUNTIES = {f'c_tf_{r}_{d}_{c}'.encode() for r in REALMS for d in range(1, 5) for c in range(1, 5)}
RECORD = re.compile(rb'(?m)^(\d+)=\{\r?$')
KEY = re.compile(rb'\bkey="?([\w-]+)"?')
HOLDER = re.compile(rb'(?m)^\tholder=(\d+)\s*$')
TRAITS = re.compile(rb'(?m)^\ttraits=\{([^}]*)\}')
END = b'\ndead_unprunable='


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read_prefix(stream):
    """The tables used below precede dead_unprunable. Skip the rest of the archive."""
    data = bytearray()
    while chunk := stream.read(512 * 1024):
        start = max(0, len(data) - len(END))
        data.extend(chunk)
        if data.find(END, start) != -1:
            return data
    raise ValueError('missing living table terminator or unsupported binary save')


def load(file):
    if zipfile.is_zipfile(file):
        with zipfile.ZipFile(file) as z, z.open('gamestate') as stream:
            return read_prefix(stream)
    with file.open('rb') as stream:
        return read_prefix(stream)


def records(table):
    # In CK3 1.21 text saves, record IDs and their closing braces start in
    # column zero. Nested history entries can also include holder= fields.
    for m in RECORD.finditer(table):
        end = table.find(b'\n}', m.end())
        require(end >= 0, 'unterminated database record')
        yield int(m[1]), table[m.end():end]


def check(file):
    data = load(file)

    def section(key, following):
        i = data.find(b'\n' + key + b'={')
        j = data.find(b'\n' + following + b'=', i + 1)
        require(0 <= i < j, 'missing or misordered ' + key.decode() + ' table')
        return data[i:j]

    day = tuple(map(int, file.stem.split('_')))
    date = re.search(rb'\ndate=(\d+)\.(\d+)\.(\d+)', data)
    require(date and tuple(map(int, date.groups())) == day, 'filename and in-game date differ')
    lookup = section(b'character_lookup', b'deleted_characters')
    # Only pre-authored characters have a historical ID. Children born in-game
    # and generated courtiers must not be misclassified as historical imports.
    historical = {int(runtime): int(script) for script, runtime in
                  re.findall(rb'(?m)^\t(\d+)=(\d+)', lookup)}
    require(any(9510000 <= x < 9518000 for x in historical.values()), 'missing Tidefall character identifiers')
    foreign = {i for i, script in historical.items() if not 9510000 <= script < 9518000 and script not in (9518001,9518002)}

    # Trait indices are zero-based and can change between game builds.
    traits = section(b'traits_lookup', b'provinces').partition(b'{')[2].partition(b'}')[0].split()
    marks = {i for i, name in enumerate(traits) if name.strip(b'"').startswith(b'tf_mark_')}
    living, marked = set(), set()
    for i, body in records(section(b'living', b'dead_unprunable')):
        living.add(i)
        if marks and (match := TRAITS.search(body)) and marks.intersection(map(int, match[1].split())):
            marked.add(i)
    require(living, 'no living characters parsed')

    # Some historical landless titles share their type with dynamic adventurer
    # companies. The save's own dynamic template registry disambiguates them.
    templates, split, titles = section(b'landed_titles', b'dynasties').partition(b'\n\tlanded_titles={')
    require(split, 'no landed title records')
    dynamic = set(KEY.findall(templates))
    held, counties, outsiders = set(), set(), set()
    ranks, kinds = Counter(), Counter()
    seen = set()
    for _, body in records(titles):
        key = KEY.search(body)
        require(key and key[1] not in seen, 'missing or repeated title key')
        key = key[1]
        seen.add(key)
        match = HOLDER.search(body)
        if not match or int(match[1]) == 4294967295:
            continue
        holder = int(match[1])
        held.add(holder)
        if key in dynamic:
            kind = re.search(rb'\btype=title_type_(\w+)', body)
            require(kind, 'unknown dynamic title type')
            kinds[kind[1].decode()] += 1
        elif key in (b'd_tf_cutcord', b'd_tf_lantern'):
            kinds['founding_camps'] += 1
        elif key[1:5] == b'_tf_':
            ranks[key[:1].decode()] += 1
            if key.startswith(b'c_'):
                counties.add(key)
        else:
            outsiders.add(key)
    require(counties == COUNTIES, f'expected 128 original counties with holders, found {len(counties & COUNTIES)}')
    require(not outsiders, f'foreign static titles with holders: {len(outsiders)}')
    require(not (foreign & held), f'foreign historical rulers: {len(foreign & held)}')
    require(not (held - living), f'unresolved or deceased holders: {len(held - living)}')
    return {
        'date': '.'.join(map(str,day)), 'held_tf_titles': dict(sorted(ranks.items())),
        'held_dynamic_titles': dict(sorted(kinds.items())),
        'historical_tf_rulers': len(held & historical.keys()), 'generated_rulers': len(held - historical.keys()),
        'foreign_historical_living': len(foreign & living),
        'mark_definitions': len(marks), 'living_mark_holders': len(marked) if marks else None,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', nargs='?', type=Path, default=DEFAULT)
    source = parser.parse_args().source
    candidates = source.iterdir() if source.is_dir() else [source]
    files = sorted((p for p in candidates if FILENAME.fullmatch(p.name) and p.is_file()),
                   key=lambda p: int(p.name.split('_')[0]))
    require(files, 'no yearly observer saves matching YYYY_09_15.ck3')
    days = [tuple(map(int, p.stem.split('_'))) for p in files]
    require(len({day[1:] for day in days}) == 1, 'mixed snapshot days')
    require([day[0] for day in days] == list(range(days[0][0],days[-1][0]+1)), 'missing annual snapshot')
    snapshots = []
    for p in files:
        try:
            snapshots.append(check(p))
        except (OSError, ValueError, KeyError, zipfile.BadZipFile, RuntimeError) as exc:
            reason = str(exc) if isinstance(exc, ValueError) else type(exc).__name__
            raise ValueError(f'{p.stem}: {reason}') from None
    print(json.dumps({'snapshots': len(snapshots), 'counties_held_each': len(COUNTIES),
                      'foreign_static_titles_held': 0, 'foreign_historical_rulers': 0,
                      'first': snapshots[0], 'last': snapshots[-1]}, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(str(error) if isinstance(error, ValueError) else 'Cannot open observer saves')
