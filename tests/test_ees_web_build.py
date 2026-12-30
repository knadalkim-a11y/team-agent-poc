"""Only the local build may be reused. Verify both halves of its receipt."""
import io
import json
import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts import ees_web_build as cache


class BuildTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.web, self.stamp = root / "web", root / "web-build.json"
        for name in ("index.html", "package.json", "package-lock.json", "vite.config.ts", "tsconfig.json",
                     "src/a.jsx", "node_modules/pkg/main.js", "dist/index.html", "dist/assets/page.js"):
            path = self.web / name
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(b"old")
        self.enterContext(patch.object(cache.shutil, "which", side_effect=lambda name: name))
        self.version = self.enterContext(patch.object(cache.subprocess, "check_output", return_value=b"1"))
        self.npm = self.enterContext(patch.object(cache.subprocess, "run"))
        self.npm.return_value.returncode = 0

    def build(self, force=False):
        return cache.build(self.web, self.stamp, ["npm", "run", "build"], io.BytesIO(), force=force)

    def test_only_verified_outputs_may_be_reused(self):
        with patch.dict(os.environ, {"VITE_API": "test-only-value"}):
            self.assertEqual(self.build(), (0, False))
            self.assertEqual(self.build(), (0, True))
            self.assertEqual(self.npm.call_count, 1)
            self.assertNotIn(b"test-only-value", self.stamp.read_bytes())
            self.assertEqual(self.build(force=True), (0, False))
        self.assertEqual(self.build(), (0, False))
        self.version.return_value = b"2"
        self.assertEqual(self.build(), (0, False))

    def test_source_settings_and_installed_package_bytes_invalidate_even_at_same_size(self):
        self.build()
        for name in ("src/a.jsx", "package-lock.json", "index.html", "package.json", "tsconfig.json",
                     "vite.config.ts", "node_modules/pkg/main.js", "postcss.config.mjs", ".env.production"):
            with self.subTest(name=name):
                (self.web / name).write_bytes(b"new")
                self.assertEqual(self.build(), (0, False))
                self.assertEqual(self.build(), (0, True))

    def test_incomplete_modified_extra_or_corrupt_outputs_are_never_reused(self):
        self.build()
        for name in ("dist/index.html", "dist/assets/page.js", "dist/assets/new.js"):
            (self.web / name).write_bytes(b"new")
            self.assertEqual(self.build(), (0, False))
        (self.web / "dist/assets/new.js").unlink()
        self.assertEqual(self.build(), (0, False))
        for invalid in (b"bad", b"[]", b"{}", b"null"):
            self.stamp.write_bytes(invalid)
            self.assertEqual(self.build(), (0, False))
        (self.web / "dist/index.html").unlink()
        self.assertEqual(self.build(), (1, False))
        self.assertFalse(self.stamp.exists())

    def test_failed_build_and_changes_during_build_cannot_leave_a_hit(self):
        self.build()
        self.npm.return_value.returncode = 2
        self.assertEqual(self.build(force=True), (2, False))
        self.assertFalse(self.stamp.exists())
        self.npm.return_value.returncode = 0

        def edit(*args, **kwargs):
            (self.web / "src/a.jsx").write_bytes(b"edited")
            return self.npm.return_value

        self.npm.side_effect = edit
        self.assertEqual(self.build(), (1, False))
        self.assertFalse(self.stamp.exists())

    def test_unreadable_inputs_force_fresh_build_and_forget_old_receipt(self):
        self.build()
        self.version.side_effect = OSError
        self.assertEqual(self.build(), (0, False))
        self.assertFalse(self.stamp.exists())

    def test_links_in_installed_modules_are_followed_but_output_links_are_not(self):
        external = self.web.parent / "external"
        external.mkdir()
        try:
            (self.web / "node_modules/linked").symlink_to(external, target_is_directory=True)
        except OSError:
            self.skipTest("Directory symlinks are unavailable")
        self.build()
        before = json.loads(self.stamp.read_bytes())
        (external / "dep.js").write_bytes(b"new")
        self.assertEqual(self.build(), (0, False))
        self.assertNotEqual(before["inputs"], json.loads(self.stamp.read_bytes())["inputs"])
        (self.web / "dist/redirect").symlink_to(external, target_is_directory=True)
        self.assertEqual(self.build(), (1, False))
        self.assertFalse(self.stamp.exists())

    def test_only_one_check_can_own_the_browser_output_until_it_finishes(self):
        with cache.web_session(self.stamp.parent):
            with self.assertRaises(OSError), cache.web_session(self.stamp.parent):
                self.fail("A second check could replace browser assets")
        with cache.web_session(self.stamp.parent):
            self.assertFalse(self.stamp.exists())
