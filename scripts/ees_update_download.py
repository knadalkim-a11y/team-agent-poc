"""Read-only GitHub selection and bounded Actions artifact download.

Only the fixed repository's successful main delivery runs are eligible. GitHub
API credentials never follow storage redirects. Storage hosts follow GitHub's
documented Actions domains (HTTPS, default port only):
https://docs.github.com/en/actions/reference/runners/self-hosted-runners
The API digest covers the outer Actions ZIP. The existing release validator
must still validate the returned inner bundle before any program changes.
"""

import hashlib
import http.client
import json
import re
import socket
import ssl
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, ProxyHandler, Request, build_opener


REPOSITORY = "knadalkim-a11y/team-agent-poc"
API_PREFIX = "/repos/" + REPOSITORY
WORKFLOW = "ees-delivery.yml"
ZIP_WORKFLOW = "ees-workflow-zip.yml"
WORKFLOW_PATH = ".github/workflows/" + WORKFLOW
MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024
MAX_JSON_BYTES = 4 * 1024 * 1024
MAX_DOWNLOAD_SECONDS = 600
HEX40 = re.compile(r"[0-9a-f]{40}")


class DownloadError(ValueError):
    """A fixed, credential-safe error code, without URLs or server response text."""

    def __init__(self, code):
        self.code = code
        super().__init__("GitHub update: " + code)


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


def _positive_id(value):
    return type(value) is int and value > 0


def _api_url(path):
    if (not isinstance(path, str) or not path.startswith(API_PREFIX + "/")
            or any(ord(c) < 32 or c in "\\#" for c in path)
            or ".." in path or "%" in path):
        raise DownloadError("invalid_api_path")
    return "https://api.github.com" + path


def _storage_url(url):
    try:
        parts = urlsplit(url)
        host = parts.hostname or ""
        valid = (parts.scheme == "https" and parts.port in (None, 443)
                 and not parts.username and not parts.password and not parts.fragment
                 and (host == "results-receiver.actions.githubusercontent.com"
                      or re.fullmatch(r"[a-z0-9-]+\.blob\.core\.windows\.net", host)))
    except ValueError:
        valid = False
    if not valid or any(ord(c) < 32 or c == "\\" for c in url):
        raise DownloadError("download_host_blocked")
    return url


class GithubClient:
    def __init__(self, token, proxy=None):
        if (not isinstance(token, str) or not token or len(token) > 4096
                or not token.isascii() or any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in token)):
            raise DownloadError("credentials_missing")
        self._token = token
        handlers = [_NoRedirect(), HTTPSHandler(context=ssl.create_default_context())]
        if proxy is not None:
            handlers.append(ProxyHandler({"https": proxy}))
        self._opener = build_opener(*handlers)

    def _request(self, url, authenticated=False):
        headers = {"User-Agent": "EES-Updater", "Accept-Encoding": "identity"}
        if authenticated:
            if urlsplit(url).netloc != "api.github.com" or not url.startswith("https://api.github.com" + API_PREFIX + "/"):
                raise DownloadError("invalid_api_path")
            headers.update({"Authorization": "Bearer " + self._token,
                            "Accept": "application/vnd.github+json",
                            "X-GitHub-Api-Version": "2022-11-28"})
        # Only retry opening the same GET. Never replay a partial body or deployment.
        for delay in (1, 2, 0):
            try:
                return self._opener.open(Request(url, headers=headers), timeout=30)
            except HTTPError as error:
                if error.code in (301, 302, 303, 307, 308):
                    return error
                error.close()
                transient = error.code in (500, 502, 503, 504)
                code = ("credentials_rejected" if error.code in (401, 403) else
                        "artifact_unavailable" if error.code in (404, 410) else "github_http_error")
            except (OSError, http.client.HTTPException, ValueError) as error:
                cause = error.reason if isinstance(error, URLError) else error
                transient = (isinstance(cause, (TimeoutError, ConnectionError)) or
                             isinstance(cause, socket.gaierror) and cause.errno == socket.EAI_AGAIN)
                code = "github_connection_failed"
            if not transient or not delay:
                raise DownloadError(code) from None
            time.sleep(delay)

    def json(self, path):
        try:
            with self._request(_api_url(path), authenticated=True) as response:
                if response.status != 200:
                    raise DownloadError("api_redirect_blocked")
                raw = response.read(MAX_JSON_BYTES + 1)
            if len(raw) > MAX_JSON_BYTES:
                raise DownloadError("api_response_too_large")
            result = json.loads(raw)
            if not isinstance(result, dict):
                raise DownloadError("invalid_api_response")
            return result
        except DownloadError:
            raise
        except (OSError, ValueError, UnicodeError, RecursionError, http.client.HTTPException):
            raise DownloadError("invalid_api_response") from None

    @staticmethod
    def _validated(artifact, prefix):
        if not isinstance(artifact, dict):
            raise DownloadError("invalid_artifact")
        commit = artifact.get("source_commit")
        digest = artifact.get("digest")
        size = artifact.get("size_in_bytes")
        if (not isinstance(commit, str) or not HEX40.fullmatch(commit)
                or artifact.get("name") != prefix + commit
                or not _positive_id(artifact.get("id")) or artifact.get("expired") is not False
                or not isinstance(digest, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", digest)
                or type(size) is not int or not 0 < size <= MAX_DOWNLOAD_BYTES):
            raise DownloadError("invalid_artifact")
        return commit, digest, size

    def download_workflow(self, artifact, output):
        """Save only a size/digest-checked outer ZIP in the caller's fresh staging folder."""
        _, digest, size = self._validated(artifact, "ees-workflow-")
        try:
            self._download(artifact["id"], output, digest[7:], size)
        except (OSError, http.client.HTTPException):
            raise DownloadError("artifact_download_failed") from None

    def _download(self, artifact_id, path, expected_digest, expected_size):
        url = _api_url(API_PREFIX + "/actions/artifacts/" + str(artifact_id) + "/zip")
        started = time.monotonic()
        for hop in range(6):
            with self._request(url, authenticated=(hop == 0)) as response:
                if response.status in (301, 302, 303, 307, 308):
                    location = response.headers.get("Location")
                    if not location:
                        raise DownloadError("invalid_download_redirect")
                    url = _storage_url(urljoin(url, location))
                    continue
                if response.status != 200:
                    raise DownloadError("artifact_download_failed")
                digest = hashlib.sha256()
                size = 0
                read = getattr(response, "read1", response.read)
                # Never unlink an existing file when exclusive creation fails.
                stream = path.open("xb")
                try:
                    with stream:
                        while chunk := read(1024 * 1024):
                            size += len(chunk)
                            if size > MAX_DOWNLOAD_BYTES or size > expected_size:
                                raise DownloadError("artifact_too_large")
                            if time.monotonic() - started > MAX_DOWNLOAD_SECONDS:
                                raise DownloadError("download_timeout")
                            digest.update(chunk)
                            stream.write(chunk)
                    if size != expected_size or digest.hexdigest() != expected_digest:
                        raise DownloadError("artifact_digest_mismatch")
                except BaseException:
                    path.unlink(missing_ok=True)
                    raise
                return
        raise DownloadError("too_many_redirects")


def _trusted_run(run, commit, workflow_id, workflow=WORKFLOW):
    if not isinstance(run, dict):
        return False
    repository = run.get("repository") or {}
    head_repository = run.get("head_repository") or {}
    return (isinstance(repository, dict) and isinstance(head_repository, dict)
            and _positive_id(run.get("id")) and run.get("workflow_id") == workflow_id
            and run.get("path") == ".github/workflows/" + workflow and run.get("head_sha") == commit
            and run.get("head_branch") == "main"
            and (run.get("event") == "workflow_dispatch" or workflow == WORKFLOW and run.get("event") == "push")
            and run.get("status") == "completed" and run.get("conclusion") == "success"
            and repository.get("full_name") == REPOSITORY and head_repository.get("full_name") == REPOSITORY
            and _positive_id(repository.get("id")) and repository.get("id") == head_repository.get("id"))


def _delivery_id(client, filename=WORKFLOW):
    workflow = client.json(API_PREFIX + "/actions/workflows/" + filename)
    workflow_id = workflow.get("id")
    if not _positive_id(workflow_id) or workflow.get("path") != ".github/workflows/" + filename:
        raise DownloadError("invalid_workflow")
    return workflow_id


def latest_workflow(client, main_history):
    """Use main's first-parent order, never upload time or the newest rerun of an old release."""
    successful = {}
    for filename in (WORKFLOW, ZIP_WORKFLOW):
        try:
            workflow_id = _delivery_id(client, filename)
        except DownloadError as error:
            # Only the retired full workflow may be absent. Never suppress invalid metadata,
            # authorization failures, a failed artifact check or a missing 71 ZIP workflow.
            if filename == WORKFLOW and error.code == "artifact_unavailable":
                continue
            raise
        runs = client.json(API_PREFIX + "/actions/workflows/" + filename
                           + "/runs?branch=main&status=success&per_page=100").get("workflow_runs")
        if not isinstance(runs, list):
            raise DownloadError("invalid_api_response")
        for run in runs:
            sha = run.get("head_sha") if isinstance(run, dict) else None
            if isinstance(sha, str) and HEX40.fullmatch(sha) and _trusted_run(run, sha, workflow_id, filename):
                if sha not in successful or successful[sha]["id"] < run["id"]:
                    successful[sha] = run
    release = next((successful[sha] for sha in main_history if sha in successful), None)
    if not release:
        raise DownloadError("workflow_release_unavailable")

    # The trusted workflow path decides what must be present. Missing files
    # must never turn a broken full delivery into a standalone release.
    sha = release["head_sha"]
    rows = client.json(API_PREFIX + f"/actions/runs/{release['id']}/artifacts?per_page=100").get("artifacts")
    if not isinstance(rows, list):
        raise DownloadError("invalid_api_response")

    def checked(prefix):
        matches = [a for a in rows if isinstance(a, dict) and a.get("name") == prefix + sha
                   and a.get("expired") is False]
        if len(matches) != 1:
            raise DownloadError("workflow_release_incomplete")
        artifact = dict(matches[0], source_commit=sha)
        GithubClient._validated(artifact, prefix)
        link = artifact.get("workflow_run")
        repository_id = release["repository"]["id"]
        if (not isinstance(link, dict) or link.get("head_sha") != sha or link.get("head_branch") != "main"
                or link.get("id") != release["id"] or link.get("repository_id") != repository_id
                or link.get("head_repository_id") != repository_id):
            raise DownloadError("workflow_run_mismatch")
        return artifact

    if release["path"] == WORKFLOW_PATH:
        checked("ees-program-")
    elif len(rows) != 1:
        raise DownloadError("workflow_release_incomplete")
    return checked("ees-workflow-")


def select_workflow(client, head):
    """Require this exact main revision, including for the first installation."""
    if not isinstance(head, str) or not HEX40.fullmatch(head):
        raise DownloadError("invalid_artifact")
    return latest_workflow(client, [head])
