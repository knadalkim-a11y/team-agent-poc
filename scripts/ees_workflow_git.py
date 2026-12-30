"""Fast-forward and per-user Actions access for Workflow 71 only."""
import argparse
import getpass
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ees_workflow_operator as manager
import ees_update_download as downloads

ROOT = Path(__file__).resolve().parents[1]
REPOSITORY = "https://github.com/knadalkim-a11y/team-agent-poc"
HEX40 = re.compile(r"[0-9a-f]{40}")


class UpgradeError(ValueError):
    def __init__(self, code):
        self.code = code
        super().__init__(code)


def git(*arguments, optional=False, proxy=None):
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GCM_INTERACTIVE="never")
    try:
        options = ["-c", "http.proxy=" + proxy] if proxy else []
        result = subprocess.run(["git", *options, "-C", str(ROOT), *arguments], env=env,
                                capture_output=True, text=True, encoding="utf-8", timeout=60)
    except (OSError, subprocess.SubprocessError):
        raise UpgradeError("git_unavailable") from None
    if result.returncode and not (optional and result.returncode == 1):
        raise UpgradeError("git_failed")
    return result.returncode, result.stdout.strip()


def checkout(expected=None):
    if git("remote", "get-url", "origin")[1] not in (REPOSITORY, REPOSITORY + ".git"):
        raise UpgradeError("wrong_repository")
    if git("branch", "--show-current")[1] != "main":
        raise UpgradeError("main_required")
    if git("status", "--porcelain", "--untracked-files=no")[1]:
        raise UpgradeError("local_changes")
    head = git("rev-parse", "HEAD")[1]
    if not HEX40.fullmatch(head) or (expected is not None and head != expected):
        raise UpgradeError("checkout_changed")
    return head


def token_for(config, reset=False):
    """Separate CurrentUser DPAPI file; never change the server environment."""
    path = Path(config["state_root"]) / "github-update.dpapi"
    if path.exists() or path.is_symlink():
        manager.states._regular(path)
    if path.exists() and not reset:
        if path.stat().st_size > 8192:
            raise UpgradeError("credentials_invalid")
        try:
            token = manager.states._unprotect(path.read_bytes()).decode("ascii")
        except (UnicodeError, ValueError):
            raise UpgradeError("credentials_invalid") from None
    else:
        if not sys.stdin.isatty():
            raise UpgradeError("credentials_required")
        token = getpass.getpass("GitHub Actions read token (hidden, saved for this Windows user): ")
        if not valid_token(token):
            raise UpgradeError("credentials_invalid")
        encrypted = manager.states._protect(token.encode("ascii"))
        # Atomic private-file replacement. No plaintext or token environment var.
        fd, temporary = tempfile.mkstemp(prefix="github-update-", dir=path.parent)
        try:
            with os.fdopen(fd, "wb") as output:
                output.write(encrypted)
                output.flush()
                os.fsync(output.fileno())
            os.replace(temporary, path)
        finally:
            if Path(temporary).exists():
                Path(temporary).unlink()
    if not valid_token(token):
        raise UpgradeError("credentials_invalid")
    return token


def valid_token(token):
    return isinstance(token, str) and 10 <= len(token) <= 512 and all(33 <= ord(c) <= 126 for c in token)


def github_client(config, reset=False):
    # The existing GitHub-scoped Git proxy also applies to the API/download.
    _, proxy = git("config", "--get-urlmatch", "http.proxy", REPOSITORY + ".git", optional=True)
    return downloads.GithubClient(token_for(config, reset), proxy=proxy or None)


def update_only(config, proxy=None):
    """Preserve manual Update semantics, sharing the program-operation lock."""
    with manager.locked(config, track_owner=True):
        before = checkout()
        git("fetch", "origin", "main", proxy=proxy)
        target = git("rev-parse", "origin/main")[1]
        if not HEX40.fullmatch(target):
            raise UpgradeError("checkout_changed")
        if git("merge-base", "--is-ancestor", before, target, optional=True)[0]:
            raise UpgradeError("local_main_ahead_or_diverged")
        checkout(before)
        git("merge", "--ff-only", "--no-overwrite-ignore", target)
        checkout(target)
        return {"changed": False, "wrapper_changed": target != before,
                "wrapper_commit": target, "next": "upgrade"}


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--config", type=Path, required=True)
    cli.add_argument("--git-proxy")
    cli.add_argument("--update-only", action="store_true", required=True)
    args = cli.parse_args()
    try:
        config = manager.states.load_config(args.config, workflow=True)
        result = update_only(config, args.git_proxy)
        print("EES action=update result=ok wrapper=" + result["wrapper_commit"][:12])
        return 0
    except (OSError, RuntimeError, ValueError, KeyError, TypeError) as error:
        print("EES action=update result=failed code=" + getattr(error, "code", "operation_failed"))
        return 1


if __name__ == "__main__":
    sys.exit(main())
