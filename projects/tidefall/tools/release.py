"""Validate the exported CK3 data and build an installable archive with no test logs."""
import csv
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile

import numpy as np
from PIL import Image

import adapt
import roads
from terrain import build_terrain, verify_terrain

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
WORK = ROOT / "work"
STAGE = WORK / "user/mod"
MOD = STAGE / "tidefall"


def generate():
    for script in ("world.py", "atlas.py", "roads.py"):
        subprocess.run([sys.executable, "-B", "-X", "utf8", str(TOOLS / script)], check=True)
    with np.load(WORK / "world.npz") as world:
        print(build_terrain(WORK / "resources", world["h"], world["r"]))
    subprocess.run([shutil.which("pwsh") or "powershell.exe", "-NoProfile", "-File", str(TOOLS / "pack-icons.ps1")], check=True)
    subprocess.run(["node", str(TOOLS / "build.cjs")], check=True)


def verify():
    subprocess.run([sys.executable, "-B", str(TOOLS/"test_adapt.py")], check=True)
    subprocess.run([sys.executable, "-B", str(TOOLS/"test_diagnostics.py")], check=True)
    subprocess.run(["node", str(TOOLS/"test_legends.cjs"), str(MOD)], check=True)
    subprocess.run(["node", str(TOOLS/"test-presence.cjs"), str(MOD)], check=True)
    subprocess.run(["node", str(TOOLS / "story-check.cjs")], check=True)
    subprocess.run(["node", str(TOOLS / "story-runtime-check.cjs"), str(MOD)], check=True)
    subprocess.run(["node", str(TOOLS / "chronicles.cjs")], check=True)
    subprocess.run(["node", str(TOOLS / "gazetteer.cjs")], check=True)
    subprocess.run(["node", str(TOOLS / "troops.cjs")], check=True)
    assert 'every_player' in (MOD/'common/on_action/tf_sea_on_actions.txt').read_text(encoding='utf8')
    marks = list((MOD/'gfx/interface/icons/traits').glob('tf_mark_*.dds'))
    assert len(marks) == 8 and len({sha256(m.read_bytes()).digest() for m in marks}) == 8
    for mark in marks:
        with Image.open(mark) as icon:
            assert icon.size == (120,120) and icon.mode == 'RGBA'
            assert icon.getpixel((60,60))[3] > 230 and icon.getpixel((1,1))[3] < 40
    for card in ('cutcord', 'lantern', 'newcomer'):
        assert (MOD / f'gfx/interface/bookmarks/bm_tf_roam_tf_bm_{card}.dds').exists()
    check_content()
    print(verify_terrain(MOD))
    with np.load(WORK / "world.npz") as world:
        ids = world["p"]
    with (MOD / "map_data/definition.csv").open(encoding="utf-8-sig") as f:
        rows = [list(map(int, row[:4])) for row in csv.reader(f, delimiter=";") if row]
    assert [r[0] for r in rows] == list(range(630))
    assert len(set(tuple(r[1:]) for r in rows)) == len(rows)
    assert np.array_equal(np.unique(ids), np.arange(1, 630))
    palette = np.asarray(rows, dtype=np.int32)[:, 1:].astype(np.uint8)
    with Image.open(MOD / "map_data/provinces.png") as png:
        assert np.array_equal(np.asarray(png.convert("RGB")), palette[ids])
    positions = json.loads((WORK / "positions.json").read_text(encoding="utf8"))
    centers = {p["id"]: (p["y"], p["x"]) for p in positions}
    roads.verify(MOD, ids, centers)
    count = 0
    for path in (MOD / "gfx/map/map_object_data").glob("*_locators.txt"):
        points = re.findall(r"id = (\d+) position = \{ (\d+)\.5 0\.0 (\d+)\.5", path.read_text(encoding="utf-8-sig"))
        assert len(points) in (512, 629)
        for i, x, z in points:
            assert ids[ids.shape[0] - 1 - int(z), int(x)] == int(i), (path, i)
        count += len(points)
    assert count == 4681
    print(f"All {count} locator positions and {ids.size} province pixels match.")


def check_content():
    def data(name):
        return (MOD/name).read_text(encoding='utf-8-sig')
    text = '\n'.join(p.read_text(encoding='utf-8-sig') for p in sorted((MOD/'events').glob('tf_*.txt')))
    definitions = re.findall(r'(?m)^(tf_\w+\.\d+)\s*=\s*\{', text)
    assert len(definitions) == len(set(definitions)) == 140
    docs = text + '\n' + '\n'.join(p.read_text(encoding='utf-8-sig') for p in
                                   (MOD/'common').rglob('tf_*.txt'))
    for marker in ('TFCHECK', 'TFACCESS', 'tf_qa_', 'tfstatus_', 'TFSTATUS', 'tf_test_vote_', 'tf_test_hearing_', 'TF_WORKS', 'TF_NEW_RITE'):
        assert marker not in docs, 'QA script in release data: ' + marker
    assert 'is_ai = no' in data('common/scripted_triggers/tf_concord.txt')
    for event in re.findall(r'trigger_event\s*=\s*(?:\{\s*id\s*=\s*)?(tf_\w+\.\d+)', docs):
        assert event in definitions, event
    cultures = data('common/culture/cultures/tf_cultures.txt')
    populations = data('common/ethnicities/zz_tf_populations.txt')
    assert len(set(re.findall(r'heritage = (heritage_tf_\w+)',cultures))) == 4
    assert len(set(re.findall(r'language = (language_tf_\w+)',cultures))) == 6
    assert populations.count('visible = yes') == 8
    faiths = data('common/religion/faith_types/tf_tide.txt')
    rites = data('common/religion/rite_types/tf_tide.txt')
    icons = data('common/religion/rite_icons/tf_tide.txt')
    assert 'scope:faith.religion = religion:tf_mother_religion' in icons
    assert len(set(re.findall(r'christianity_bell_\d+', icons))) == 5
    sites = data('common/religion/holy_site_types/tf_tide.txt') + data('common/religion/holy_site_types/tf_schism.txt')
    provinces = data('history/provinces/tf_settlements.txt')
    royal = data('common/buildings/special_buildings/tf_landmarks.txt')
    districts = data('common/districts/tf_landmarks.txt')
    branches = {'tf_tide','tf_forge','tf_lights'}
    assert set(re.findall(r'(?m)^(tf_\w+) = \{',faiths)) == branches
    assert set(re.findall(r'(?m)^(tf_\w+) = \{',rites)) == branches
    assert len(set(re.findall(r'(tf_site_\w+) = \{',sites))) == 8
    assert faiths.count('religion = tf_mother_religion') == 3
    assert {n for n in definitions if n.startswith('tf_concord.')} == {
        f'tf_concord.{i}' for i in [*range(1,9),11,12,13]}
    realm_list = json.loads((TOOLS/'realms.json').read_text(encoding='utf8'))
    models = MOD/'gfx/models/buildings/tf_coasts'
    assets = data('gfx/models/buildings/tf_coasts/tf_coasts.asset')
    assert len({sha256(p.read_bytes()).digest() for p in models.glob('*.mesh')}) == 24
    assert royal.count('is_at_war = no') == 24 and royal.count('ai_building_tier_1_factor') == 24
    for kind, size in [('big',(680,400)),('small',(160,160))]:
        art = MOD / 'gfx/interface/illustrations' / ('men_at_arms_'+kind)
        assert len({sha256(p.read_bytes()).digest() for p in art.glob('tf_maa_*.dds')}) == 8
        for realm in realm_list:
            with Image.open(art/('tf_maa_'+realm['id']+'.dds')) as card:
                assert card.size == size
                card.load()
    for realm in realm_list:
        key = realm['id']
        assert 'tf_folk_'+key+' = {' in populations and 'name_list_tf_'+key in cultures
        assert data(f'history/characters/tf_{key}.txt').count('trait = tf_mark_'+key) == 1
        assert f'tf_logged_{key}' in data('events/tf_road.txt')
        faith = realm['faith']
        assert faith in branches
        assert provinces.count(f'culture = tf_{key}\n\tfaith = {faith}\n\trite = {faith}') == 16
        assert f'tf_site_{key} = {{' in sites
        district = f'tf_landmark_{key}_district'
        icon = f'tf_coasts/tf_landmark_{key}.dds'
        assert f'type_icon = "{icon}"' in royal
        with Image.open(MOD/'gfx/interface/icons/building_types'/icon) as sprite:
            assert sprite.size == (128,128) and sprite.mode=='RGBA'
            assert sprite.getpixel((0,0))[3]==0 and sprite.getpixel((64,64))[3]>225
        assert provinces.count('special_district_slot = '+district)==1
        assert provinces.count('type = '+district+' level = 1')==1
        assert district+' = {' in districts
        for tier in (1,2,3):
            building = f'tf_landmark_{key}_0{tier}'
            assert f'name = "{building}_mesh"' in royal and f'file = "{building}.mesh"' in assets
            assert (models/(building+'.mesh')).read_bytes().startswith(b'@@b@')
            assert royal.count(building+' = {') == 1
            assert ('primary_building = '+building in districts if tier == 1 else
                    'next_building = '+building in royal)
        for lang in ('simp_chinese','english'):
            loc=data(f'localization/{lang}/tf_world_l_{lang}.yml')
            assert f'tf_history_{key}_bio:' in loc and f'tf_history_{key}_job:' in loc
            assert f'{faith}_desc:' in loc and f'holy_site_tf_site_{key}_name:' in loc
    buildings = data('common/domiciles/buildings/tf_camp.txt')
    assert buildings.count('allowed_domicile_types = { camp }') == 9
    for track in ['rope','herb','chart']:
        for tier in (1,2,3):
            key = f'tf_{track}_0{tier}'
            assert key+' = {' in buildings
            if tier < 3:
                assert 'previous_building = '+key in buildings
            for lang in ('simp_chinese','english'):
                translation = data(f'localization/{lang}/tf_world_l_{lang}.yml')
                assert key+'_domicile_building:' in translation and key+'_domicile_building_desc:' in translation
    print("140 original events, 8 cultures, 3 faiths, 8 landmarks, 3 camp lines verified.")


def prepare_local():
    # Keep local mixed overrides in their own ignored directory. Do not bundle
    # patched system scripts in the authored source tree or distribute them.
    game_dir = subprocess.check_output(
        ['node','-e',"process.stdout.write(require('./dist-electron/electron/settings.js').loadSettings().ck3InstallPath)"],
        cwd=ROOT.parents[1],encoding="utf8")
    overlays = adapt.prepare(Path(game_dir)/'game')
    ready = WORK/'ready'
    dest = ready/'mod'
    base = {p.relative_to(STAGE).as_posix() for p in STAGE.rglob('*') if p.is_file()}
    adapted = {'tidefall/'+rel for rel in overlays}
    assert not base & adapted, 'A local patch would replace an original Tidefall file'
    if ready.resolve() != ready or any(p.resolve()!=p for p in ready.rglob('*')):
        raise ValueError('Unexpected link in local build directory')
    existing = {p.relative_to(dest).as_posix() for p in dest.rglob('*') if p.is_file()}
    if existing - base - adapted:
        raise ValueError('Unexpected local staging files')
    shutil.copytree(STAGE,dest,dirs_exist_ok=True)
    shutil.copyfile(WORK/'user/dlc_load.json',ready/'dlc_load.json')
    for rel, data in overlays.items():
        target = dest/'tidefall'/rel
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(data)
    print(f"{len(overlays)} local script overrides match the tested CK3 inputs and outputs.")
    return dest


def package():
    stage = prepare_local()
    manifest = stage / "tidefall.mod"
    text = manifest.read_text(encoding="utf-8-sig")
    assert 'path="mod/tidefall"' in text
    version = re.search(r'^version="([\d.]+)"', text, flags=re.M)[1]
    assert version == '0.11.2'
    archive = WORK / f"Tidefall-{version}-CK3-1.21.2-local.zip"
    sources = [manifest] + sorted(p for p in (stage/"tidefall").rglob("*") if p.is_file())
    with ZipFile(archive, "w", ZIP_DEFLATED, compresslevel=6) as z:
        for path in sources:
            assert path.resolve().is_relative_to(stage.resolve()) and not path.is_symlink()
            assert path.suffix.lower() in {".txt", ".yml", ".csv", ".mod", ".map", ".heightmap", ".png", ".dds", ".tga", ".splnet", ".terrain", ".asset", ".mesh"}, path
            z.write(path, path.relative_to(stage).as_posix())
    with ZipFile(archive) as z:
        assert z.testzip() is None and len(z.namelist()) == len(sources)
        for path in sources:
            assert z.read(path.relative_to(stage).as_posix()) == path.read_bytes()
    print(archive.name, archive.stat().st_size, len(sources), "files")
    print("SHA256", sha256(archive.read_bytes()).hexdigest())


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run release.py without optimization to enable checks")
    if sys.argv[1:] == ["--generate"]:
        generate()
    elif sys.argv[1:]:
        raise SystemExit("usage: release.py [--generate]")
    verify()
    package()
