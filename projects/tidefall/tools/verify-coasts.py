"""Read CK3 text-mode QA snapshots. Match live database IDs, not fixed offsets."""

import argparse
import json
from collections import Counter
from pathlib import Path
import re
from zipfile import ZipFile
from coast_balance import snapshot

ROOT = Path(__file__).resolve().parents[1]
REALMS = json.loads((ROOT / 'tools/realms.json').read_text(encoding='utf8'))
HOME = {r['id']: r['faith'] for r in REALMS}
CAPITAL = {r['id']: r['index']*64+1 for r in REALMS}
ARCHIVE = ROOT / 'work/Tidefall-0.11.2-CK3-1.21.2-local.zip'


def check(condition, message):
    if not condition:
        raise ValueError(message)


def rites(raw):
    ids = {i: key.decode() for i,key in re.findall(rb'\n\t\t(\d+)=\{\s+rite_type=(tf_\w+)',raw)}
    check(set(ids.values()) == set(HOME.values()), 'missing founding rites')
    counties = raw.partition(b'\ncounty_manager={')[2].partition(b'\nculture_manager={')[0]
    blocks = re.findall(rb'\n\t\t(c_tf_\w+)=\{(.*?)\n\t\t\}',counties,re.S)
    check(len(blocks)==128,'county mapping is incomplete')
    return ids, {key.decode(): ids.get(re.search(rb'\n\t\t\trite=(\d+)',record)[1],'other')
                 for key,record in blocks}


def check_opening(raw):
    _,counties = rites(raw)
    check(b'natural_disaster_initial_grace_period' in raw,'disaster grace period not applied')
    for key,faith in counties.items():
        check(faith==HOME[key.split('_')[2]],'unexpected county faith at '+key)
    slots = {k.decode():int(v) for v,k in re.findall(
        rb'\n\t(\d+)=\{\s+holding=\{[^{}]*districts=\{[^{}]*\}[^{}]*special_district_type=tf_landmark_(\w+)_district',raw)}
    owners = {k.decode():int(v) for k,v in re.findall(rb'\btype=tf_landmark_(\w+)_district\s+owner=(\d+)',raw)}
    check(slots==CAPITAL and owners==CAPITAL, ('capital slots or owners differ',slots,owners))
    check(set(re.findall(rb'type=tf_landmark_(\w+)_01\b',raw))=={k.encode() for k in HOME},'starter buildings absent')
    check(all(b'tradition_tf_'+r.encode() in raw for r in HOME),'missing traditions')
    check(b'tf_concord_heard' not in raw,'hearing fired before day 120')
    print('Starting counties',dict(Counter(counties.values())),'capital landmarks',len(owners))


def check_hearings(folder, debug):
    expected={(r,r) for r in HOME}
    access=set(re.findall(r'TFACCESS (\w+) (\w+)',debug))
    check(expected==access,('unexpected royalty access',access ^ expected))
    choices=Counter(re.findall(r'TFCHECK tf_concord\.(\d+) choice (\d+)',debug))
    check({int(k) for k,n in choices}=={1,2,3,4,5,6,7,8,11,12,13},'missing hearing or follow-up')
    check(sum(choices.values())==20 and choices['11','0']==choices['12','0']==2,
          'expected a hearing and a reply for each of the ten test characters')
    check(choices['13','2']==2 and choices['13','1']==4,'missing camp or landed choices')
    raw=(folder/'snapshots/1068_01_01.ck3').read_bytes()
    ids,counties=rites(raw)
    lookup=dict(re.findall(rb'(?m)^\t(\d+)=(\d+)',raw.partition(b'\ncharacter_lookup=')[2].partition(b'\ndeleted_characters=')[0]))
    living=raw.partition(b'\nliving={')[2].partition(b'\ndead_unprunable=')[0]
    converted={9510000:'tf_forge',9511000:'tf_tide',9512000:'tf_lights',9515000:'tf_forge',
               9518001:'tf_lights',9518002:'tf_forge'}
    for person,faith in converted.items():
        key=lookup[str(person).encode()]
        record=living.partition(b'\n'+key+b'={')[2].partition(b'\n}')[0]
        check(b'tf_concord_vow' in record and ids[re.search(rb'\n\trite=(\d+)',record)[1]]==faith,person)
    changed={r['county']:converted[r['ruler']] for r in REALMS if r['ruler'] in converted}
    for county,faith in counties.items():
        check(faith==changed.get(county,HOME[county.split('_')[2]]),'unexpected conversion '+county)
    print('Royal access pairs',len(access),'hearing choices and replies',sum(choices.values()),
          'verified conversions',len(converted))


def check_works(folder, debug, err, tiers):
    early=(folder/'snapshots/1067_01_01.ck3').read_bytes()
    recorded=Counter(k.decode() for k in re.findall(rb'\btf_founder_(\w+)_started\b',early))
    check(recorded==Counter({k:1 for k in HOME}),('missing or repeated founder markers',recorded))
    check(set(re.findall(r'TF_LEGEND (\w+)',debug))==set(HOME),'missing founder event')
    print('Distinct founding legends recorded',len(recorded))
    check('Unable to generate dynamic icon for rite' not in err, 'dynamic rite icon selection failed')
    check(debug.count('TF_NEW_RITE')==3,'three scripted founders expected')
    raw=(folder/'snapshots/1070_01_01.ck3').read_bytes()
    parent_ids=set(re.findall(rb'\brite_type=tf_\w+\s+faith=(\d+)',raw))
    icons={}
    for key,body in re.findall(rb'\n\t\t\d+=\{\s+faith=(\d+)\s+founder=\d+(.*?)\n\t\t\}',raw,re.S):
        if key in parent_ids:
            icon=re.search(rb'\n\t\t\ticon="(christianity_bell_0[1-5])"',body)
            check(icon,'missing dynamic bell icon')
            icons[key]=icon[1]
    check(len(parent_ids)==3 and set(icons)==parent_ids, 'missing new rite under a founding faith')
    print('New rites with saved icons under all three faiths',len(icons))
    scheduled=set(re.findall(r'TF_WORKS (\w+) ([23])',debug))
    expected={(r,tier) for r in HOME for tier in '23'}
    check(expected==scheduled, ('missing construction starts',expected-scheduled))
    check(tiers=={r:3 for r in HOME},'unfinished upgrades')
    endings=set(re.findall(r'TFCHECK tf_sea\.(30[1-4]) choice',debug))
    check(len(endings)==4, 'a seven bells epilogue did not fire')
    print('Construction starts',len(scheduled),'epilogues',len(endings))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--hearings',action='store_true')
    parser.add_argument('--works',action='store_true')
    args=parser.parse_args()
    if args.works:
        args.hearings=True
    folder=args.folder
    debug=(folder/'logs/debug.log').read_text(encoding='utf8',errors='replace')
    err=(folder/'logs/error.log').read_text(encoding='utf8',errors='replace')
    check('Tidefall|mod/tidefall.mod|Enabled' in debug and "Setting idler 'In Game'" in debug,'game not started')
    check('Failed to fetch a valid landed title' not in err and 'Referencing non-existent character' not in err, 'legacy references')
    check(not re.search(r'file: \S*/tf_\w+\.txt',err),'review runtime errors in original story files')
    if not args.hearings:
        with ZipFile(ARCHIVE) as z:
            mod=folder/'mod'
            files={p.relative_to(mod).as_posix() for p in mod.rglob('*') if p.is_file()}
            check(set(z.namelist())==files and all(z.read(k)==(mod/k).read_bytes() for k in files),'observer copy changed')
    check_opening((folder/'snapshots/1067_01_01.ck3').read_bytes())
    if args.hearings:
        check_hearings(folder,debug)
    peak=Counter()
    tiers={}
    first_unit={}
    first_upgrade={}
    for path in sorted((folder/'snapshots').glob('*_01_01.ck3')):
        raw=path.read_bytes()
        year=int(path.stem.split('_')[0])
        if year>=1077:
            check(b'natural_disaster_initial_grace_period' not in raw,'grace period failed to expire')
        active,levels=snapshot(raw)
        peak |= active
        for key in active:
            first_unit.setdefault(key,year)
        for k,v in levels.items():
            tiers[k]=max(tiers.get(k,0),v)
            if v>1:
                first_upgrade.setdefault(f'{k}_{v}',year)
    print('Peak active regiments',dict(peak),'highest built tiers',tiers)
    print('First observed regiments',first_unit,'first upgrades',first_upgrade)
    print('Script diagnostics',err.count('Script system error!'))
    if args.works:
        check_works(folder, debug, err, tiers)


if __name__=='__main__':
    main()
