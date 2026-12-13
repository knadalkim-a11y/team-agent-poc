"""Integrated UI contract entry for Python discovery.

Replaces the retired C/V4 renderer/controller interfaces. These execute the
current production JavaScript via the shared unit fixtures, not a Native app.
Old test-ID decisions and preserved protections are in ees_delivery_baseline.json.
Real browser layout and storage gates are separate required CI jobs.
"""
import unittest

from tests.ees_delivery_suite import check_scripts


class IntegratedControllerTests(unittest.TestCase):
    def test_async_identity_receipt_and_evidence_contracts(self):
        check_scripts(self, "test_ees_execution_ui.cjs", "test_ees_native_return_selection.cjs")
