"""Local Workflow 71 tools. No installation, publishing or server management."""
from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
TOOLS = {"check": "ees_changes.py", "context": "ees_changes.py",
         "ready": "ees_pr_ready.py", "measure": "ees_measure.py"}


def main(args):
    if args == ["build"]:
        return subprocess.call([sys.executable, "-I", "-B", "-X", "utf8", "standalone/scripts/package.py",
                                "--out", "dist/workflow/application.zip"], cwd=ROOT)
    if not args or args[0] not in TOOLS:
        print("dev_ees.py  context <area> | check [--plan] [--base REF] | build | ready <PR> | measure <command>")
        return 0 if args in ([], ["-h"], ["--help"]) else 2
    name = args[0]
    options = args if name in ("context", "check") else args[1:]
    return subprocess.call([sys.executable, str(ROOT / "scripts" / TOOLS[name]), *options], cwd=ROOT)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
