"""Private entry point shipped with the isolated Windows Workflow program."""
import argparse
import asyncio
import hashlib
import json
import re
import stat
import sys
from datetime import datetime
from pathlib import Path


def deployment_time(path, commit, inventory):
    # The first health probe precedes publication. Only expose the active release's UTC time.
    try:
        info = path.lstat()
        if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > 16384
                or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
            return None
        active = json.loads(path.read_bytes())
        if (not isinstance(active, dict) or active.get("commit") != commit
                or active.get("inventory") != inventory):
            return None
        value = active.get("deployed_at")
        if isinstance(value, str) and len(value) == 20:
            parsed = datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ")
            if parsed.isoformat() + "Z" == value:
                return value
    except (OSError, ValueError, RecursionError):
        pass  # Optional display metadata must not affect health or recovery.
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=("init", "verify", "backup", "serve"))
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--instance")
    parser.add_argument("--port", type=int, default=8071)
    network = parser.add_mutually_exclusive_group()
    network.add_argument("--team-ip")
    network.add_argument("--registered-ip")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--test-stdin", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not (sys.flags.isolated and sys.flags.no_site and sys.dont_write_bytecode):
        parser.error("Run through manage-ees with an isolated interpreter.")
    release = Path(__file__).resolve().parent
    sys.path[:0] = [str(release / "app"), str(release / "lib")]
    from ees.__main__ import _password, exclusive
    from ees.install import backup, install, verify_store

    root = args.root.resolve(strict=True)
    data = root / "data"
    if args.command == "init":
        if data.exists() or data.is_symlink():
            raise ValueError("Data already exists.")
        if args.test_stdin:
            email = sys.stdin.readline().strip()
        else:
            email = input("71번 독립 앱의 첫 관리자 이메일  ").strip()
        install(data, email, _password(args.test_stdin), name="관리자")
        return
    if args.command == "verify":
        if sys.platform == "win32":
            import ees_deploy_accept
            ees_deploy_accept.check()
        verify_store(data)
        return

    with exclusive(data):
        if args.command == "backup":
            backup(data, args.out)
            return
        import uvicorn
        from ees.app import create_app

        assert args.command == "serve"
        if not re.fullmatch(r"[0-9a-f]{32}", args.instance or "") or not 1 <= args.port <= 65535:
            raise ValueError("Invalid instance or port.")
        manifest = (release / "workflow.json").read_bytes()
        commit = json.loads(manifest)["commit"]
        inventory = hashlib.sha256(manifest).hexdigest()
        if args.team_ip is not None or args.registered_ip is not None:
            from ees.lan import team_origin
            registered = args.registered_ip is not None
            host = args.registered_ip if registered else args.team_ip
            origin = team_origin(host, args.port, registered=registered)
            app = create_app(data, origin, team=True, registered=registered)
        else:
            host = "127.0.0.1"
            app = create_app(data, f"http://{host}:{args.port}")
        app.state.deployment_time = lambda: deployment_time(root / "active.json", commit, inventory)
        stop = root / ("stop-" + args.instance)

        class Server(uvicorn.Server):
            async def startup(self, sockets=None):
                # Bind successfully before recovering an interrupted run.
                await super().startup(sockets=sockets)
                if self.started:
                    app.state.work.recover_interrupted()

            async def on_tick(self, counter):
                return stop.is_file() or await super().on_tick(counter)

        server = Server(uvicorn.Config(
            app, host=host, port=args.port, proxy_headers=False, access_log=False,
            server_header=False, ws="none", timeout_graceful_shutdown=100,
            headers=[("x-ees-workflow", commit), ("x-ees-instance", args.instance)],
        ))
        if sys.platform == "win32":
            import ees_deploy_accept
            ees_deploy_accept.install()
        asyncio.run(server.serve())


if __name__ == "__main__":
    try:
        main()
    except (Exception, KeyboardInterrupt):
        # Uvicorn output is discarded by the controller. Do not print input,
        # database paths, API responses, environment variables or credentials.
        sys.exit("EES Workflow startup or data check failed.")
