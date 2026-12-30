"""Exercise the manual ZIP-only workflow and the archive check it runs before upload."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

import yaml

from scripts import ees_workflow_cache as cache
from tests.test_ees_deploy_workflow import HEAD, outer

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / ".github" / "workflows"
ZIP = yaml.load((WORKFLOWS / "ees-workflow-zip.yml").read_bytes(), Loader=yaml.BaseLoader)
FULL = yaml.load((WORKFLOWS / "ees-delivery.yml").read_bytes(), Loader=yaml.BaseLoader)
JOB = ZIP["jobs"]["workflow-71"]
STEPS = JOB["steps"]
VERIFY = next(step for step in STEPS if step.get("shell") == "python")
BY_ID = {step["id"]: step for step in STEPS if "id" in step}


class WorkflowZipTests(unittest.TestCase):
    def test_only_manual_main_can_publish_one_windows_zip(self):
        self.assertEqual(ZIP["on"], {"workflow_dispatch": ""})
        self.assertEqual(ZIP["permissions"], {"contents": "read"})
        self.assertEqual(list(ZIP["jobs"]), ["workflow-71"])
        self.assertEqual(JOB["runs-on"], "windows-2022")
        self.assertEqual(STEPS[0]["if"], "github.ref != 'refs/heads/main'")
        self.assertTrue(STEPS[0]["run"].startswith("throw "))
        self.assertFalse(any(s.get("continue-on-error") for s in STEPS))
        actions = [s for s in STEPS if "uses" in s]
        reference = [s for s in FULL["jobs"]["workflow-71"]["steps"] if "uses" in s]
        checkout, python, web, vendor, node, upload = actions
        self.assertEqual(checkout["uses"], reference[0]["uses"])
        self.assertEqual(checkout["with"]["persist-credentials"], "false")
        self.assertEqual(set(checkout["with"]["sparse-checkout"].split()),
                         {".github/workflows", "standalone", "scripts", "tests"})
        self.assertEqual(python, reference[1])
        self.assertEqual(node["uses"], reference[2]["uses"])
        self.assertEqual(node["with"]["node-version"], "${{ env.EES_NODE_VERSION }}")
        self.assertEqual(JOB["env"]["EES_NODE_VERSION"], reference[2]["with"]["node-version"])
        self.assertEqual(upload["uses"], "actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02")
        self.assertEqual(upload["if"], "github.ref == 'refs/heads/main'")
        self.assertEqual(upload["with"]["name"], "ees-workflow-"+'${{ github.sha }}')
        self.assertEqual(upload["with"]["path"], "dist/workflow/delivery/EES-Workflow-*.zip")
        self.assertEqual(upload["with"]["if-no-files-found"], "error")
        self.assertEqual(STEPS[-2], upload)
        self.assertEqual((web, vendor), (BY_ID["web"], BY_ID["vendor"]))
        for part in ("web", "vendor"):
            step = BY_ID[part]
            self.assertEqual(step["uses"], "actions/cache@0057852bfaa89a56745cba8c7296529d2fc39830")
            self.assertEqual(step["with"], {"path": "dist/71/" + part,
                                            "key": "${{ steps.keys.outputs." + part + " }}"})
            self.assertEqual(BY_ID["reuse"]["env"]["EES_" + part.upper() + "_HIT"],
                             "${{ steps." + part + ".outputs.cache-hit }}")
        full = FULL["jobs"]["workflow-71"]["steps"]
        app, pip, pin = STEPS[STEPS.index(node)+1:STEPS.index(VERIFY)]
        self.assertEqual(node["if"], "steps.reuse.outputs.web != 'true'")
        self.assertNotIn("if", app)
        self.assertIn("package.py --build-only --out dist/workflow/application.zip --web-cache dist/71/web/files",
                      app["run"])
        self.assertEqual(pip["if"], "steps.reuse.outputs.vendor != 'true'")
        self.assertEqual(pip["run"], full[4]["run"].replace("dist/workflow/vendor", "dist/71/vendor/files"))
        self.assertEqual(pin, dict(full[5], run=full[5]["run"].replace("dist/workflow/vendor", "dist/71/vendor/files")))
        smoke, seal = STEPS[STEPS.index(VERIFY)+1:STEPS.index(upload)]
        self.assertEqual(smoke["run"], "python -B -m unittest discover -s tests -p test_ees_deploy_script.py")
        self.assertNotIn("if", smoke)
        self.assertNotIn("if", VERIFY)
        self.assertEqual([s["run"].split()[-1] for s in (BY_ID["keys"], BY_ID["reuse"], seal)],
                         ["keys", "check", "seal"])
        self.assertEqual(STEPS[1:9], [checkout, python, BY_ID["keys"], web, vendor, BY_ID["reuse"], node, app])
        command = (r'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File '
                   r'"$env:USERPROFILE\team-agent-poc\scripts\manage-ees.ps1" -Action UpdateWorkflow')
        summary = STEPS[-1]["run"]
        self.assertIn(command, summary)
        self.assertIn("${{ github.sha }}", summary)
        self.assertNotIn(".cmd", summary)
        self.assertIn("-Action Update", STEPS[-1]["run"])
        self.assertIn("deploy.ps1", STEPS[-1]["run"])

    def test_archive_gate_round_trip_rejects_tampering_and_mixed_zips(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "scripts").mkdir()
            shutil.copy(ROOT / "scripts/ees_workflow_archive.py", root / "scripts")
            dest = root / "dist/workflow/delivery"
            dest.mkdir(parents=True)
            for corrupt, extra, missing in ((False, False, False), (False, False, True),
                                             (True, False, False), (False, True, False)):
                with self.subTest(corrupt=corrupt, extra=extra, missing=missing):
                    modules = {"app/ees/__init__.py": b"# test",
                               "app/ees/app.py": b"from packaged_lib import create_app"}
                    if not missing:
                        modules["lib/packaged_lib.py"] = b"def create_app(): pass"
                    with zipfile.ZipFile(outer(corrupt=corrupt, runtime_files=modules)) as source:
                        source.extractall(dest)
                    if extra:
                        (dest / "EES-Workflow-other.zip").write_bytes(b"other")
                    result = subprocess.run([sys.executable, "-I", "-B", "-c", VERIFY["run"]],
                                            env=dict(os.environ, GITHUB_SHA=HEAD), cwd=root,
                                            capture_output=True, timeout=15, check=False)
                    self.assertEqual(result.returncode == 0, not (corrupt or extra or missing), result.stderr)
                    if missing:
                        self.assertIn(b"ModuleNotFoundError", result.stderr)
                    if corrupt or extra:
                        self.assertIn(b"InvalidRelease", result.stderr)


class WorkflowCacheTests(unittest.TestCase):
    def test_input_changes_only_invalidate_the_affected_part(self):
        def keys(path=None, **versions):
            tree = {name: HEAD for name in cache.INPUTS}
            tree["standalone/ees/app.py"] = HEAD
            if path:
                tree[path] = "e" * 40 if HEAD != "e" * 40 else "d" * 40
            return cache.keys(tree, **dict({"node": "22", "python": "cp311", "pip": "25"}, **versions))

        before = keys()
        for path, versions, parts in (
            ("standalone/ees/app.py", {}, set()),
            ("standalone/web", {}, {"web"}),
            ("standalone/scripts/package.py", {}, {"web"}),
            (None, {"node": "24"}, {"web"}),
            ("standalone/requirements.txt", {}, {"vendor"}),
            (None, {"python": "cp312"}, {"vendor"}),
            (None, {"pip": "26"}, {"vendor"}),
            (".gitattributes", {}, {"web", "vendor"}),
            ("scripts/ees_workflow_cache.py", {}, {"web", "vendor"}),
            (".github/workflows/ees-workflow-zip.yml", {}, {"web", "vendor"}),
        ):
            after = keys(path, **versions)
            self.assertEqual({p for p in before if before[p] != after[p]}, parts, (path, versions))

    def test_partial_stale_and_corrupt_restores_are_isolated_before_a_clean_build(self):
        for mistake in ("miss", "partial", "extra", "changed", "renamed", "key", "digest", "valid"):
            with self.subTest(mistake=mistake), tempfile.TemporaryDirectory() as root:
                folder = Path(root) / "web"
                self.assertFalse(cache.check(folder, "key", False))
                files = folder / "files"
                files.mkdir(parents=True)
                chunk = files / "chunk.js"
                chunk.write_bytes(b"healthy")
                (files / "index.html").write_bytes(b"entry")
                stamp = folder / "fingerprint"
                stamp.write_text(cache.fingerprint(files, "key"), encoding="ascii")
                if mistake == "partial":
                    chunk.unlink()
                elif mistake == "extra":
                    (files / "extra").write_bytes(b"extra")
                elif mistake == "changed":
                    chunk.write_bytes(b"changed")
                elif mistake == "renamed":
                    chunk.rename(files / "other.js")
                elif mistake == "digest":
                    stamp.unlink()
                hit = cache.check(folder, "other" if mistake == "key" else "key", mistake != "miss")
                self.assertEqual(hit, mistake == "valid")
                self.assertEqual(files.exists(), hit)
                if not hit:
                    files.mkdir(parents=True)
                    self.assertFalse(list(files.iterdir()))
