"""Packages have an explicit inventory. No discovery of runtime files in a checkout."""

import hashlib
import io
import subprocess
import sys
import zipfile
from pathlib import Path

import pytest

from scripts import package
from scripts.package import BASE, PackageError, archive, build_web, entry_page, manifest, verify

META = b'<meta name="ees-workflow-sha" content="$EES_WORKFLOW_SHA" />'


@pytest.mark.parametrize("commit", ["0123456789abcdef0123456789abcdef01234567", ""])
def test_entry_page_renders_only_the_release_field(commit):
    page = b"<head>" + META + b"</head>"
    expected = f'<head><meta name="ees-workflow-sha" content="{commit}" /></head>'
    assert entry_page(page, commit) == expected.encode()


@pytest.mark.parametrize("commit", ["f" * 39, "e" * 41, "A" * 40, "z" * 40, '"><script>'])
def test_entry_page_rejects_invalid_commit(commit):
    with pytest.raises(PackageError):
        entry_page(b"<head>" + META + b"</head>", commit)


@pytest.mark.parametrize(
    "template",
    [
        b"",
        META.replace(b"$EES_WORKFLOW_SHA", b"b" * 40),
        b'<meta name="another-field" content="$EES_WORKFLOW_SHA" />',
        META + META,
        b'<META content="old" name="ees-workflow-sha">' + META,
        b"</head><body>" + META + b"</body>",
        b"<!-- " + META + b" -->",
        META + b"<!-- $EES_WORKFLOW_SHA -->",
    ],
)
def test_entry_page_needs_one_template_token_in_the_expected_field(template):
    with pytest.raises(PackageError):
        entry_page(b"<head>" + template + b"</head>", "a" * 40)


def test_final_version_matches_only_the_target_commit():
    page = entry_page(b"<head>" + META + b"</head>", "a" * 40)
    assert package.version_matches(page, "a" * 40)
    assert not package.version_matches(page, "b" * 40)
    assert not package.version_matches(page + page, "a" * 40)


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
        items["web/dist/assets/site-xxxxxxxx." + ext] = f"asset {ext}".encode()
    items["web/dist/index.html"] = b'<script src="/assets/site-xxxxxxxx.js"></script>'
    return items


def test_build_only_reuses_web_files_but_repackages_current_program(tmp_path, monkeypatch, files):
    project = tmp_path / "project"
    cache = tmp_path / "web cache"
    page = "web/dist/index.html"
    template = b"<head>" + META + files[page] + b"</head>"
    files["THIRD-PARTY.txt"] = b"cached licenses"
    web = {"index.html": template, "THIRD-PARTY.txt": files["THIRD-PARTY.txt"]}
    for name, data in files.items():
        if name.startswith("web/dist/assets/"):
            web[name.removeprefix("web/dist/")] = data
        elif name not in (page, "THIRD-PARTY.txt"):
            path = project / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    (project / "data").mkdir()
    (project / "data/ees-work.sqlite3").write_bytes(b"private data")
    builds = []

    def prepare(source, dist, *, build_only):
        builds.append((source, dist, build_only))
        (dist / "assets").mkdir(parents=True)
        for name, data in web.items():
            (dist / name).write_bytes(data)

    monkeypatch.setattr(package, "ROOT", project)
    monkeypatch.setattr(package, "prepare_web", prepare)
    for commit, backend in [("a" * 40, b"first program"), ("b" * 40, b"updated program")]:
        (project / "ees/app.py").write_bytes(backend)
        target = tmp_path / f"{commit}.zip"
        monkeypatch.setenv("GITHUB_SHA", commit)
        monkeypatch.setattr(
            sys, "argv", ["package.py", "--build-only", "--web-cache", str(cache), "--out", str(target)]
        )
        package.main()

        expected = {**files, "ees/app.py": backend, page: template.replace(b"$EES_WORKFLOW_SHA", commit.encode())}
        assert verify(target) == len(expected)
        with zipfile.ZipFile(target) as bundle:
            assert set(bundle.namelist()) == {*expected, "SHA256SUMS"}
            assert {name: bundle.read(name) for name in expected} == expected
            sums = bundle.read("SHA256SUMS").decode().splitlines()
            assert sums == [f"{hashlib.sha256(expected[name]).hexdigest()}  {name}" for name in sorted(expected)]
        assert {p.relative_to(cache).as_posix(): p.read_bytes() for p in cache.rglob("*") if p.is_file()} == web
    assert builds == [(project, cache, True)]


@pytest.mark.parametrize("mode", ["--out", "--verify"])
def test_web_cache_is_restricted_to_build_only(tmp_path, monkeypatch, capsys, mode):
    target = tmp_path / "program.zip"
    monkeypatch.setattr(sys, "argv", ["package.py", mode, str(target), "--web-cache", str(tmp_path)])
    with pytest.raises(SystemExit) as error:
        package.main()
    assert error.value.code == 2
    assert "--web-cache requires --build-only" in capsys.readouterr().err
    assert not target.exists()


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
