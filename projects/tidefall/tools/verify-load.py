"""Compare the complete CK3 graphical QA mod with the local archive and check its raw logs."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import re
import sys
from zipfile import ZipFile

WORK = Path(__file__).resolve().parents[1]/'work'
ARCHIVE = WORK/'Tidefall-0.11.2-CK3-1.21.2-local.zip'


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def verify(dir_name):
    folder = WORK/dir_name
    mod = folder/'mod'
    with ZipFile(ARCHIVE) as z:
        files = {p.relative_to(mod).as_posix() for p in mod.rglob('*') if p.is_file()}
        require(files == set(z.namelist()) and len(files) == len(z.namelist()) and 'tidefall/events/tf_schism.txt' in files, 'QA file set differs from package')
        for name in files:
            require(z.read(name) == (mod/name).read_bytes(), 'QA differs from package: '+name)
    debug = folder/'logs/debug.log'
    error = folder/'logs/error.log'
    require(error.stat().st_mtime >= max((mod/p).stat().st_mtime for p in files),
            'The CK3 error log predates this QA build')
    log = debug.read_text(encoding='utf8',errors='replace')
    data = error.read_text(encoding='utf8',errors='replace')
    require('Tidefall|mod/tidefall.mod|Enabled' in log, 'Tidefall not active')
    require('Completed running through post-history.' in log, 'World generation incomplete')
    require('Completed generating game state from bookmark task' in log, 'Bookmark not loaded')
    require('gfx_dx11_master_context.cpp' in log and 'Quit: Quit from inside game' in log,
            'Expected a completed graphical history test')
    categories = Counter(re.findall(r'(?m)^\[.*?\]\[E\]\[([^]]+)\]', data))
    print('QA',dir_name,len(files),'files',sha256(ARCHIVE.read_bytes()).hexdigest())
    print('Error log',dict(categories))
    require('Failed to fetch a valid landed title' not in data and
            'Referencing non-existent character' not in data, 'Historical references regressed')
    require(not any('tf_' in line for line in data.splitlines() if '[E]' in line),
            'Tidefall-specific script diagnostic on load')
    other = {k:n for k,n in categories.items() if k not in {
        'jomini_effect.cpp:1181','jomini_effect.cpp:1165','jomini_eventmanager.cpp:369','static_modifier.cpp:256'}}
    require(not other and 'Script system error!' not in data, 'Review load diagnostics: '+str(other))
    print('No missing historical titles or people. No script execution errors on load.')


if __name__=='__main__':
    verify(sys.argv[1] if len(sys.argv)>1 else 'gfx120')
