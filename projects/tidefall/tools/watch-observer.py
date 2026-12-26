"""Collect completed annual Jan 1 saves for the project QA directory only."""
from pathlib import Path
import re
import sys
import time

if not re.fullmatch(r'(observe|voyage)[0-9a-z]+',sys.argv[1]):
    raise ValueError('Expected a Tidefall QA directory')
folder = Path(__file__).resolve().parents[1] / 'work' / sys.argv[1]
output = folder/'snapshots'
output.mkdir(exist_ok=True)
seen = set()
deadline = time.monotonic()+int(sys.argv[2])
while time.monotonic()<deadline:
    for p in (folder/'save games').glob('autosave*.ck3'):
        try:
            stamp=p.stat().st_mtime_ns
            if stamp in seen:
                continue
            data=p.read_bytes()
            date=re.search(rb'(?m)^date=(\d+)\.1\.1\s*$',data)
            if date and b'\ndead_unprunable=' in data and data.rstrip().endswith(b'}') and stamp == p.stat().st_mtime_ns:
                file=output/(date[1].decode()+'_01_01.ck3')
                if not file.exists():
                    file.write_bytes(data)
                seen.add(stamp)
        except OSError:
            continue
    time.sleep(.3)
print(len(seen),'snapshots')
