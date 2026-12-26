"""Compare CK3 observer runs over the same completed calendar years."""
import argparse
from collections import Counter
from pathlib import Path
import re

# A mobilized regiment has max and chunks instead of size. Only the original
# record owns troops. The raised army's cached view points back to that record.
REGIMENT = re.compile(rb'\n\t\t\d+=\{\n\t\t\ttype=tf_maa_(\w+)\b(.*?)\n\t\t\}', re.S)
OWNER = re.compile(rb'\n\t\t\towner=(\d+)')
STRENGTH = re.compile(rb'\n\t\t\t(?:size|max)=([1-9]\d*)')
SITE = re.compile(rb'\n\t\t\ttype=tf_landmark_(\w+)_0([123])\b')


def snapshot(data):
    active = Counter()
    for key, record in REGIMENT.findall(data):
        owner = OWNER.search(record)
        if owner and owner[1] != b'4294967295' and STRENGTH.search(record):
            active[key.decode()] += 1
    tiers = {k.decode(): int(n) for k,n in SITE.findall(data)}
    return active, tiers


def compare(folder, years):
    peaks, presence, upgraded = Counter(), Counter(), Counter()
    for year in years:
        data = (folder/'snapshots'/f'{year}_01_01.ck3').read_bytes()
        active, tiers = snapshot(data)
        peaks |= active
        presence.update(active.keys())
        upgraded |= Counter(tiers)
    print(folder.name, 'unit types',len(peaks),'upgraded sites',sum(n>=2 for n in upgraded.values()),
          'completed sites',sum(n==3 for n in upgraded.values()))
    print('Years with a regiment',dict(sorted(presence.items())))
    print('Highest landmark level',dict(sorted(upgraded.items())))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folders',nargs='+',type=Path)
    args = parser.parse_args()
    common = set.intersection(*({int(p.name.split('_')[0]) for p in (folder/'snapshots').glob('*_01_01.ck3')}
                                for folder in args.folders))
    if not common or sorted(common)!=list(range(min(common),max(common)+1)):
        raise SystemExit('Missing or nonconsecutive annual snapshots')
    print('Jan 1',min(common),'through',max(common),len(common),'years')
    for folder in args.folders:
        compare(folder,sorted(common))
