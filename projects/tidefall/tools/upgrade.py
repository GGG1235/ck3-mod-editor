"""Upgrade the unchanged 0.11.1 installation. Do not touch launcher state, saves, or user edits."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "work/Tidefall-0.11.1-CK3-1.21.2-local.zip"
NEXT = ROOT / "work/Tidefall-0.11.2-CK3-1.21.2-local.zip"
STAGE = ROOT / "work/ready/mod"
DEST = Path.home() / "Documents/Paradox Interactive/Crusader Kings III/mod"
BASE_HASH = "4b2bd13494cc7b78c39bdcf561bfba7538561fc15fb40587de985ad27a3f715d"


def require(condition, explanation):
    if not condition:
        raise SystemExit(explanation)


def upgrade(apply=False):
    if apply:
        subprocess.run([sys.executable, '-B', str(ROOT/'tools/verify-load.py')], check=True)
    require(sha256(BASE.read_bytes()).hexdigest() == BASE_HASH, "Unexpected 0.11.1 backup")
    require((DEST / "tidefall").is_dir(), "0.11.1 installation missing")
    require(DEST.resolve() == DEST, "Unexpected target directory")
    with ZipFile(BASE) as old, ZipFile(NEXT) as new:
        require(new.testzip() is None, "ZIP verification failed")
        previous, files = set(old.namelist()), set(new.namelist())
        require(previous <= files and len(files) == len(new.namelist()), "Unexpected package layout")
        changes = []
        for name in sorted(files):
            target = DEST / name
            require(name == "tidefall.mod" or name.startswith("tidefall/"), name)
            require(".." not in Path(name).parts and target.resolve() == target, name)
            require((name == "tidefall.mod" or target.is_relative_to(DEST / "tidefall")), name)
            require((STAGE / name).read_bytes() == new.read(name), "Stage mismatch: " + name)
            if name in previous:
                require(target.is_file() and target.read_bytes() == old.read(name), "Previous file edited: " + name)
                if new.read(name) == old.read(name):
                    continue
            else:
                require(not target.exists(), "Would replace a local addition: " + name)
            changes.append(name)
        print(f"{len(files)} files, {len(files-previous)} additions, {len(changes)-len(files-previous)} updates")
        if not apply:
            return
        # Write descriptors last so a running launcher does not see a partially copied update.
        for name in sorted(changes, key=lambda n: (n.endswith(".mod"), n)):
            dest = DEST / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            if name in previous:
                require(dest.read_bytes() == old.read(name), "Changed while preparing: " + name)
            with dest.open("wb" if name in previous else "xb") as out:
                out.write(new.read(name))
        for name in files:
            require((DEST / name).read_bytes() == new.read(name), "Installed file mismatch: " + name)
        print("Verified installed 0.11.2 against the complete release archive")


if __name__ == "__main__":
    require(sys.argv[1:] in ([], ["--install"]), "usage: upgrade.py [--install]")
    upgrade(bool(sys.argv[1:]))
