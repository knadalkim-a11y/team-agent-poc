"""Offline PR snapshots. Neither credentials nor a live GitHub repository are needed."""

import json
import subprocess
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from unittest.mock import patch

from scripts import ees_pr_ready as ready

HEAD = "a" * 40
OLD = "b" * 40


def summary(**values):
    review = dict(commit_sha=HEAD, status="completed", has_any_findings=False,
                  has_unresolved_findings=False)
    review.update(values)
    state = json.dumps({"code_review": review, "security_review": {"status": None}})
    return {"user": {"login": "chatgpt-codex-connector[bot]", "id": 199175422},
            "body": "<!-- codex-pull-request-review-summary -->\n"
                    f"<!-- codex-review-state:v1 {state} -->\n\n<details>Review</details>"}


class ReadinessTests(unittest.TestCase):
    def setUp(self):
        self.pr = dict(number=42, headRefOid=HEAD, state="OPEN", isDraft=False,
                       mergeable="MERGEABLE", mergeStateStatus="CLEAN", reviewDecision=None,
                       reviewThreads={"totalCount": 0, "nodes": []},
                       latestOpinionatedReviews={"totalCount": 0, "nodes": []})

    def test_shared_input_review_not_done_before_merge_162(self):
        for status in ("pending", "in_progress", "failed", None):
            self.assertTrue(ready.review_problem([summary(status=status)], HEAD))
        self.assertTrue(ready.review_problem([summary(has_unresolved_findings=True)], HEAD))
        self.assertTrue(ready.review_problem([summary(has_unresolved_findings=None)], HEAD))

    def test_review_of_earlier_commit_164(self):
        self.assertTrue(ready.review_problem([summary(commit_sha=OLD)], HEAD))
        self.assertTrue(ready.review_problem([summary(commit_sha=HEAD[:7])], HEAD))

    def test_resolved_finding_and_rereview_166(self):
        self.pr["reviewThreads"] = {"totalCount": 1, "nodes": [{"isResolved": True}]}
        comments = [summary(has_any_findings=True), {"body": "@codex review"}]
        self.assertEqual(ready.blockers(self.pr, comments, HEAD), [])

    def test_only_official_structured_summary_counts(self):
        for comments in ([], [summary(), summary()], [dict(summary(), user=None)],
                         [dict(summary(), user={"id": 1, "login": ready.BOT})],
                         [dict(summary(), user={"id": 199175422, "login": "other"})],
                         [dict(summary(), body=ready.SUMMARY + "\n<!-- codex-review-state:v1 {bad} -->")],
                         [dict(summary(), body=ready.SUMMARY + "\nCompleted")]):
            self.assertTrue(ready.review_problem(comments, HEAD))

    def test_missing_or_outdated_review_still_blocks_the_current_head(self):
        for comments in ([], [summary(commit_sha=OLD)], [summary(status="pending")]):
            self.assertTrue(ready.blockers(self.pr, comments, HEAD))

    def test_open_mergeable_and_no_outstanding_reviews(self):
        for changes in (dict(state="MERGED"), dict(isDraft=True), dict(mergeable="UNKNOWN"),
                        dict(mergeStateStatus="BLOCKED"), dict(mergeStateStatus="UNSTABLE"),
                        dict(reviewDecision="REVIEW_REQUIRED"),
                        dict(reviewDecision="CHANGES_REQUESTED"),
                        dict(latestOpinionatedReviews={"totalCount": 1, "nodes": [{"state": "CHANGES_REQUESTED"}]}),
                        dict(reviewThreads={"totalCount": 1, "nodes": [{"isResolved": False}]})):
            self.assertTrue(ready.blockers(dict(self.pr, **changes), [summary()], HEAD))

    def cli(self, *responses):
        stdout, stderr = StringIO(), StringIO()
        with (patch.object(ready, "_api", side_effect=responses) as api,
              redirect_stdout(stdout), redirect_stderr(stderr)):
            code = ready.main(["42"])
        self.assertFalse(any("/actions/" in call.args[0] for call in api.call_args_list))
        return code, stdout.getvalue() + stderr.getvalue()

    def test_ready_without_actions_runs_reports_manual_ci_separately(self):
        first = {"data": {"repository": {"pullRequest": self.pr}}}
        final = {"state": "open", "draft": False, "head": {"sha": HEAD}}
        code, output = self.cli(first, [summary()], final)
        self.assertEqual(code, 0)
        self.assertIn("READY", output)
        self.assertIn(HEAD, output)
        self.assertIn("수동 CI 실행 결과는 별도로 확인하세요.", output)

    def test_no_ready_if_pr_changes_during_read(self):
        first = {"data": {"repository": {"pullRequest": self.pr}}}
        final = {"state": "open", "draft": False, "head": {"sha": HEAD}}
        for change in (dict(head={"sha": OLD}), dict(state="closed"), dict(draft=True)):
            code, output = self.cli(first, [summary()], dict(final, **change))
            self.assertEqual(code, 1)
            self.assertIn("HOLD", output)

    def test_failed_or_incomplete_api_never_reports_ready_or_discloses_raw_errors(self):
        self.pr["reviewThreads"]["totalCount"] = 101
        first = {"data": {"repository": {"pullRequest": self.pr}}}
        for responses in ((subprocess.CalledProcessError(1, "private-response"),),
                          ({"errors": [{"message": "private-response"}]},),
                          (first, [summary()] * 100),
                          (first, [summary()], {"state": "open", "draft": False, "head": {"sha": HEAD}})):
            code, output = self.cli(*responses)
            self.assertEqual(code, 2)
            self.assertIn("CHECK_FAILED", output)
            self.assertNotIn("private-response", output)

    def test_parallel_local_results_never_replace_review_or_allow_moved_main(self):
        pr = dict(self.pr, baseRefOid=OLD, baseRefName="main")
        first = {"data": {"repository": {"pullRequest": pr}}}
        for reviewed, local, final_base, success in [
            (True, True, OLD, True), (False, True, OLD, False),
            (True, False, OLD, False), (True, True, HEAD, False),
        ]:
            last = {"state": "open", "draft": False, "head": {"sha": HEAD}, "base": {"ref": "main", "sha": final_base}}
            with (patch.object(ready, "_api", side_effect=[first, [summary()] if reviewed else [], last]),
                  patch.object(ready.ees_changes, "verified_report", return_value=local) as verified,
                  redirect_stdout(StringIO()) as output):
                self.assertEqual(ready.main(["42", "--checks", "dist/change-a"]), 0 if success else 1)
                verified.assert_called_once_with("dist/change-a", HEAD, OLD)
                self.assertIn("READY" if success else "HOLD", output.getvalue())
