"""Scoped production authoring contracts using a synthetic DOM, not browser E2E.

The Node suite shares one harness for the pre-existing editor preservation checks
and the system/P authorization, CAS, response-race and Native-reference checks.
"""
import unittest

from tests.ees_delivery_suite import check_scripts


class WorkDesignerTests(unittest.TestCase):
    def test_scoped_authoring_state_and_form_contracts(self):
        check_scripts(self, "test_ees_work_authoring_ui.cjs")
