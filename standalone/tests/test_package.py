"""Packages have an explicit inventory. No discovery of runtime files in a checkout."""

import io
import zipfile

import pytest

from scripts.package import BASE, PackageError, archive, manifest, verify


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
