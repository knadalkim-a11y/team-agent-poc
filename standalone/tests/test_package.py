"""Packages have an explicit inventory. No discovery of runtime files in a checkout."""

import io
import subprocess
import sys
import zipfile
from pathlib import Path

import pytest

from scripts.package import BASE, PackageError, archive, build_web, manifest, verify


@pytest.mark.parametrize("build_only", [False, True])
def test_build_only_keep_lockfile_and_bundle(tmp_path, monkeypatch, build_only):
    calls = []
    monkeypatch.setattr("shutil.which", lambda _: "npm")
    monkeypatch.setattr(subprocess, "run", lambda args, **kwargs: calls.append(args))
    dist = tmp_path / "out"
    if build_only:
        build_web(tmp_path, dist, build_only=True)
    else:
        build_web(tmp_path, dist)
    assert calls[0] == ["npm", "ci", "--no-audit", "--no-fund"]
    assert calls[-1] == ["npm", "run", "build", "--", "--outDir", str(dist)]
    assert calls[1:-1] == ([] if build_only else [["npm", "run", "format:check"], ["npm", "test"]])


@pytest.fixture
def files():
    items = {name: b"entry" for name in BASE}
    for ext in ("js", "css", "svg", "woff2"):
        items["web/dist/assets/site-xxxxxxxx." + ext] = b"asset"
    items["web/dist/index.html"] = b'<script src="/assets/site-xxxxxxxx.js"></script>'
    return items


def test_reproducible_and_verified(files):
    value = archive(files)
    assert archive(dict(reversed(files.items()))) == value
    assert verify(io.BytesIO(value)) == len(files)


@pytest.mark.parametrize(
    "name",
    [
        "data/ees-work.sqlite3",
        ".env",
        "accounts.sqlite3",
        "web/dist/assets/private.db",
        "web/node_modules/index.js",
        "../file",
        "ees/local.py",
        "tests/test_work.py",
    ],
)
def test_reject_inclusions(files, name):
    with pytest.raises(PackageError):
        archive({**files, name: b"extra"})


def test_tampered_runtime_and_remote_resources(files):
    fake = io.BytesIO()
    with zipfile.ZipFile(fake, "w") as output:
        output.writestr("SHA256SUMS", manifest(files))
        for name, value in files.items():
            output.writestr(name, b"changed" if name == "ees/app.py" else value)
    with pytest.raises(PackageError):
        verify(fake)
    files["web/dist/index.html"] = b'<script src="https://example.test/index.js"></script>'
    with pytest.raises(PackageError):
        archive(files)


def test_program_can_import_its_packaged_backend_on_its_own(files, tmp_path):
    # Exercise the allowlist, not the source tree the test process imports.
    source = Path(__file__).resolve().parents[1]
    for name in BASE:
        if name.endswith(".py"):
            files[name] = (source / name).read_bytes()
    bundle = tmp_path / "application.zip"
    bundle.write_bytes(archive(files))
    subprocess.run(
        [
            sys.executable,
            "-I",
            "-B",
            "-c",
            "import sys; sys.path.insert(0,sys.argv[1]); from ees.app import create_app; import ees.engine.reviews",
            str(bundle),
        ],
        cwd=tmp_path,
        timeout=35,
        check=True,
    )
