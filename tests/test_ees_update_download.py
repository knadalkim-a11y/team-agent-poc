"""Synthetic GitHub responses exercise trust boundaries without a live token."""

import hashlib
import io
from pathlib import Path
import socket
import ssl
import tempfile
import unittest
from unittest.mock import Mock, call, patch
from urllib.error import HTTPError, URLError

from scripts import ees_update_download as download


HEAD = "a" * 40
OLDER = "b" * 40
TOKEN = "synthetic-token-do-not-use"
STORAGE = "https://productionresultssa1.blob.core.windows.net/archive?sig=synthetic-signed-url"


def run(commit=HEAD, run_id=10):
    return {"id": run_id, "workflow_id": 25, "path": download.WORKFLOW_PATH,
            "head_sha": commit, "head_branch": "main", "event": "push",
            "status": "completed", "conclusion": "success",
            "repository": {"id": 123, "full_name": download.REPOSITORY},
            "head_repository": {"id": 123, "full_name": download.REPOSITORY}}


def artifact(commit=HEAD, artifact_id=100, run_id=10):
    return {"id": artifact_id, "name": "ees-program-" + commit,
            "expired": False, "digest": "sha256:" + "0" * 64, "size_in_bytes": 1,
            "workflow_run": {"id": run_id, "head_sha": commit, "head_branch": "main",
                             "repository_id": 123, "head_repository_id": 123}}


class Response(io.BytesIO):
    def __init__(self, content=b"", status=200, headers=None):
        super().__init__(content)
        self.status = status
        self.headers = headers or {}


class DownloadTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.client = download.GithubClient(TOKEN)
        self.client._opener = Mock()

    def receive(self, row):
        target = self.root / "workflow.zip"
        self.client.download_workflow(row, target)
        return target

    def prepare(self, content=None):
        content = b"synthetic workflow ZIP" if content is None else content
        row = dict(artifact(), name="ees-workflow-" + HEAD, source_commit=HEAD, size_in_bytes=len(content),
                   digest="sha256:" + hashlib.sha256(content).hexdigest())
        self.client._opener.open.side_effect = [Response(status=302, headers={"Location": STORAGE}),
                                                 Response(content)]
        return row

    def test_download_verifies_digest_and_strips_api_auth_on_redirect(self):
        expected = b"synthetic workflow ZIP"
        row = self.prepare(expected)
        result = self.receive(row)
        self.assertEqual(result.read_bytes(), expected)
        calls = self.client._opener.open.call_args_list
        first, second = calls[0].args[0], calls[1].args[0]
        self.assertEqual(first.get_header("Authorization"), "Bearer " + TOKEN)
        self.assertIsNone(second.get_header("Authorization"))
        self.assertIsNone(second.get_header("X-github-api-version"))
        self.assertEqual(list(self.root.iterdir()), [result])

    def test_real_urllib_redirect_handler_does_not_follow_authenticated_request(self):
        self.assertIsNone(download._NoRedirect().redirect_request(None, None, 302, "", {}, STORAGE))
        self.client._opener.open.side_effect = HTTPError(
            "https://api.github.com/private", 302, "Found", {"Location": STORAGE}, io.BytesIO())
        with self.client._request("https://api.github.com" + download.API_PREFIX + "/actions/artifacts/1/zip", True) as response:
            self.assertEqual(response.status, 302)

    @patch.object(download.time, "sleep")
    def test_transient_get_retries_do_not_forward_api_credentials(self, sleep):
        expected = b"synthetic workflow ZIP"
        content = expected
        row = self.prepare(content)
        busy = HTTPError(STORAGE, 503, TOKEN, {}, io.BytesIO())
        self.client._opener.open.side_effect = [
            Response(status=302, headers={"Location": STORAGE}), URLError(TimeoutError()),
            busy, Response(content)]
        self.assertEqual(self.receive(row).read_bytes(), expected)
        self.assertTrue(busy.closed)
        self.assertEqual(sleep.call_args_list, [call(1), call(2)])
        requests = [c.args[0] for c in self.client._opener.open.call_args_list]
        self.assertEqual(len(requests), 4)
        for request in requests[1:]:
            self.assertEqual(request.full_url, STORAGE)
            self.assertIsNone(request.get_header("Authorization"))

    @patch.object(download.time, "sleep")
    def test_api_get_limits_retries_to_transient_failures(self, sleep):
        for failure, code, attempts in (
            (URLError(socket.gaierror(socket.EAI_AGAIN, TOKEN)), "github_connection_failed", 3),
            (ConnectionResetError(TOKEN), "github_connection_failed", 3),
            (URLError(ssl.SSLCertVerificationError(TOKEN)), "github_connection_failed", 1),
            (500, "github_http_error", 3), (502, "github_http_error", 3),
            (504, "github_http_error", 3), (401, "credentials_rejected", 1),
            (403, "credentials_rejected", 1), (404, "artifact_unavailable", 1),
            (429, "github_http_error", 1)
        ):
            with self.subTest(error=failure):
                self.client._opener.open.reset_mock()
                sleep.reset_mock()
                self.client._opener.open.side_effect = (
                    [HTTPError(STORAGE, failure, TOKEN, {}, io.BytesIO()) for _ in range(attempts)]
                    if isinstance(failure, int) else failure)
                with self.assertRaises(download.DownloadError) as captured:
                    self.client.json(download.API_PREFIX + "/actions/artifacts")
                self.assertEqual(str(captured.exception), "GitHub update: " + code)
                self.assertEqual(self.client._opener.open.call_count, attempts)
                self.assertEqual(sleep.call_count, attempts - 1)

    def test_interrupted_zip_body_does_not_restart_or_leave_a_bundle(self):
        row = self.prepare()
        response = Response()
        response.read1 = Mock(side_effect=[b"partial", ConnectionResetError(TOKEN)])
        self.client._opener.open.side_effect = [response]
        with self.assertRaisesRegex(download.DownloadError, "artifact_download_failed"):
            self.receive(row)
        self.client._opener.open.assert_called_once()
        self.assertEqual(list(self.root.iterdir()), [])

    def test_host_and_scheme_limits_before_second_request(self):
        for url in ("https://evil.example/download", "http://productionresultssa1.blob.core.windows.net/a",
                    "https://productionresultssa1.blob.core.windows.net.evil.example/a",
                    "https://productionresultssa1.blob.core.windows.net:8443/a",
                    "https://user:pass@productionresultssa1.blob.core.windows.net/a",
                    "https://api.github.com/another-api?secret=value"):
            with self.subTest(url=url):
                row = self.prepare()
                self.client._opener.open.reset_mock()
                self.client._opener.open.side_effect = [Response(status=302, headers={"Location": url})]
                with self.assertRaisesRegex(download.DownloadError, "download_host_blocked"):
                    self.receive(row)
                self.assertEqual(self.client._opener.open.call_count, 1)
                self.assertEqual(list(self.root.iterdir()), [])

    def test_digest_mismatch_and_missing_digest_never_leave_deliverable(self):
        for digest in ("sha256:" + "f" * 64, None):
            with self.subTest(digest=digest):
                row = self.prepare()
                row["digest"] = digest
                with self.assertRaises(download.DownloadError):
                    self.receive(row)
                self.assertEqual(list(self.root.iterdir()), [])

    def test_size_bound_checked_before_and_during_download(self):
        row = self.prepare()
        row["size_in_bytes"] = download.MAX_DOWNLOAD_BYTES + 1
        with self.assertRaisesRegex(download.DownloadError, "invalid_artifact"):
            self.receive(row)
        self.client._opener.open.assert_not_called()
        row = self.prepare()
        row["size_in_bytes"] -= 1
        with self.assertRaisesRegex(download.DownloadError, "artifact_too_large"):
            self.receive(row)
        self.assertEqual(list(self.root.iterdir()), [])

    def test_existing_destination_not_replaced(self):
        expected = self.root / "workflow.zip"
        expected.write_bytes(b"existing bundle")
        row = self.prepare()
        with self.assertRaises(download.DownloadError):
            self.receive(row)
        self.assertEqual(expected.read_bytes(), b"existing bundle")

    def test_http_and_network_error_messages_do_not_contain_credentials_or_url(self):
        for error in (URLError(STORAGE + TOKEN), HTTPError(STORAGE, 403, TOKEN, {}, io.BytesIO())):
            with self.subTest(kind=type(error).__name__):
                self.client._opener.open.side_effect = error
                with self.assertRaises(download.DownloadError) as captured:
                    self.client.json(download.API_PREFIX + "/actions/artifacts")
                self.assertNotIn(TOKEN, str(captured.exception))
                self.assertNotIn("sig=", str(captured.exception))

    def test_api_json_is_bounded_and_does_not_follow_redirects(self):
        self.client._opener.open.side_effect = [Response(status=302, headers={"Location": STORAGE})]
        with self.assertRaisesRegex(download.DownloadError, "api_redirect_blocked"):
            self.client.json(download.API_PREFIX + "/actions/artifacts")
        self.client._opener.open.side_effect = [Response(b"123456")]
        with patch.object(download, "MAX_JSON_BYTES", 4):
            with self.assertRaisesRegex(download.DownloadError, "api_response_too_large"):
                self.client.json(download.API_PREFIX + "/actions/artifacts")
        for path in ("https://evil.example/", "/repos/another/project/actions", download.API_PREFIX + "/../other"):
            with self.subTest(path=path):
                with self.assertRaisesRegex(download.DownloadError, "invalid_api_path"):
                    self.client.json(path)


if __name__ == "__main__":
    unittest.main()
