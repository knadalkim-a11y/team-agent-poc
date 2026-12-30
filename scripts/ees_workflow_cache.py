"""Exact, independent build inputs for the manual main-only Workflow 71 ZIP job."""
import argparse
import importlib.metadata
import json
import os
import subprocess
import sys
import sysconfig
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))
from scripts import ees_workflow_archive as archive

CACHE = ROOT / "dist/71"
SHARED_INPUTS = (
    ".gitattributes", ".github/workflows/ees-workflow-zip.yml", "scripts/ees_workflow_cache.py",
)
INPUTS = SHARED_INPUTS + (
    "standalone/web", "standalone/scripts/package.py", "standalone/requirements.txt",
)


def keys(tree, node, python, pip):
    # Tree IDs include paths, so a rename without a byte change is still an invalidation.
    shared = [tree[name] for name in SHARED_INPUTS]
    inputs = {
        "web": [node, tree["standalone/web"], tree["standalone/scripts/package.py"]],
        "vendor": [python, pip, tree["standalone/requirements.txt"]],
    }
    return {part: f"ees71-{part}-" + archive.digest(json.dumps(shared + values).encode())
            for part, values in inputs.items()}


def fingerprint(files, key):
    """Bind the complete file list and bytes to the key, outside the packaged directories."""
    archive.require(not archive.normal(files))
    sums = {}
    total = 0
    for path in files.rglob("*"):
        if archive.normal(path):
            name = path.relative_to(files).as_posix()
            total += path.stat().st_size
            archive.require(total <= archive.MAX_BYTES and len(sums) < archive.MAX_FILES)
            sums[name] = archive.digest(path.read_bytes())
    archive.require(sums and len({s.casefold() for s in sums}) == len(sums))
    return archive.digest(json.dumps([key, sums], sort_keys=True).encode())


def check(folder, key, exact_hit):
    # A failed restore may have populated only part of a directory. Never overlay that tree.
    if not os.path.lexists(folder):
        return False
    stamp = folder / "fingerprint"
    if exact_hit:
        try:
            archive.require(not archive.normal(folder) and archive.normal(stamp))
            if stamp.read_bytes() == fingerprint(folder / "files", key).encode("ascii"):
                return True
        except (OSError, archive.InvalidRelease):
            pass
    folder.rename(folder.with_suffix(".rejected"))
    return False


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["keys", "check", "seal"])
    action = parser.parse_args().action
    objects = subprocess.check_output(["git", "rev-parse", *("HEAD:" + p for p in INPUTS)],
                                      cwd=ROOT, encoding="ascii").splitlines()
    tree = dict(zip(INPUTS, objects, strict=True))
    archive.require(all(archive.SHA.fullmatch(value) for value in objects))
    inputs = keys(tree, os.environ["EES_NODE_VERSION"], (sys.version, sysconfig.get_platform()),
                  importlib.metadata.version("pip"))
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        for part, key in inputs.items():
            folder = CACHE / part
            if action == "keys":
                print(f"{part}={key}", file=output)
            elif action == "check":
                restored = os.environ.get(f"EES_{part.upper()}_HIT") == "true"
                hit = check(folder, key, restored)
                if restored and not hit:
                    print(f"::warning::Rebuilding {part} after failed verification. Delete stale cache {key}.")
                print(f"{part}={'verified' if hit else 'build'}")
                print(f"{part}={str(hit).lower()}", file=output)
            else:
                stamp = folder / "fingerprint"
                if not stamp.exists():
                    stamp.write_bytes(fingerprint(folder / "files", key).encode("ascii"))


if __name__ == "__main__":
    main()
