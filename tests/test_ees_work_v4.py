"""Integrated UI contract entry for Python discovery.

Replaces the retired C/V4 renderer/controller interfaces. These execute the
current production JavaScript via the shared unit fixtures, not a Native app.
Old test-ID decisions and preserved protections are in ees_delivery_baseline.json.
Real browser layout and storage gates are separate required CI jobs.
"""
import unittest

from tests.ees_delivery_suite import check_scripts


class IntegratedLayoutTests(unittest.TestCase):
    def test_native_mount_scroll_keyboard_and_result_contracts(self):
        check_scripts(self, "test_ees_v4_layout.cjs", "test_ees_execution_ui.cjs")
