"""Interactive setup, offline import and single-process server for EES Work."""

from __future__ import annotations

import argparse
import getpass
import json
import os
import secrets
import sqlite3
import sys
from contextlib import contextmanager
from pathlib import Path

import uvicorn

from .accounts import AccountError, Accounts, validate_password
from .app import WEB, create_app
from .engine.authoring import WorkflowError
from .install import backup, install, verify_store
from .models import loopback
from .storage import SetupError, check_directory


def _password(from_stdin: bool) -> str:
    if from_stdin:
        return sys.stdin.readline().rstrip("\r\n")
    if not sys.stdin.isatty():
        raise SetupError("비밀번호를 직접 입력하거나 보안 입력 스트림과 --password-stdin을 사용해 주세요.")
    while True:
        password = getpass.getpass("관리자 비밀번호  ")
        try:
            validate_password(password)
        except AccountError as error:
            print(error, file=sys.stderr)
            continue
        repeated = getpass.getpass("비밀번호 확인  ")
        if secrets.compare_digest(password.encode(), repeated.encode()):
            return password
        print("두 비밀번호가 일치하지 않습니다. 다시 입력해 주세요.", file=sys.stderr)


@contextmanager
def exclusive(data: Path):
    check_directory(data)
    with (data / ".server.lock").open("a+b") as handle:
        try:
            if os.name == "nt":
                import msvcrt

                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise SetupError("이 저장소로 실행 중인 서버를 먼저 종료해 주세요.") from None
        yield


def options():
    parser = argparse.ArgumentParser(prog="python -m ees", description="EES Work")
    commands = parser.add_subparsers(dest="command", required=True)
    for action, help_text in (
        ("init", "새 업무 공간 만들기"),
        ("migrate", "오프라인 백업 두 개에서 복제"),
        ("backup", "실행 중이지 않은 독립 앱을 새 폴더에 백업"),
        ("recover", "활성 관리자 비밀번호 재설정"),
        ("verify", "저장소 검사"),
        ("serve", "업무 서버 시작"),
    ):
        command = commands.add_parser(action, help=help_text)
        command.add_argument("--data", type=Path, default=Path(os.getenv("EES_DATA", "./data")))
        if action in ("init", "migrate", "recover"):
            command.add_argument("--admin-email", required=True)
            command.add_argument(
                "--password-stdin", action="store_true", help="보안 스트림에서 비밀번호 한 줄 읽기"
            )
        if action == "init":
            command.add_argument("--name", default="관리자")
        if action == "backup":
            command.add_argument("--out", required=True, type=Path)
        if action == "migrate":
            command.add_argument("--work-backup", required=True, type=Path)
            command.add_argument("--accounts-backup", required=True, type=Path)
        if action == "serve":
            command.add_argument("--host", default="127.0.0.1")
            command.add_argument("--port", type=int, default=8080)
            command.add_argument("--origin", default=os.getenv("EES_PUBLIC_ORIGIN", ""))
            command.add_argument("--api-only", action="store_true", help="로컬 Vite 개발용 API만 실행")
    return parser.parse_args()


def main():
    args = options()
    data = args.data.absolute()
    if args.command in ("init", "migrate"):
        if os.path.lexists(data):
            raise SetupError("기존 폴더에는 설치할 수 없습니다. 새 경로를 지정해 주세요.")
        settings = (
            {"name": args.name}
            if args.command == "init"
            else {"work": args.work_backup, "accounts": args.accounts_backup}
        )
        report = install(data, args.admin_email, _password(args.password_stdin), **settings)
        print("저장소 준비 완료", json.dumps(report, ensure_ascii=False))
        return
    check_directory(data)
    if args.command == "verify":
        result = verify_store(data)
        print(
            "계정·업무 기록 검사 완료",
            json.dumps({key: value[0] for key, value in result.items()}, ensure_ascii=False),
        )
        return
    with exclusive(data):
        if args.command == "backup":
            print("백업 확인 완료", json.dumps(backup(data, args.out.absolute()), ensure_ascii=False))
            return
        if args.command == "recover":
            Accounts(data).recover(args.admin_email, _password(args.password_stdin))
            print("비밀번호를 변경하고 해당 관리자의 기존 세션을 종료했습니다.")
            return
        if not 1 <= args.port <= 65535:
            raise SetupError("포트 범위를 확인해 주세요.")
        if not loopback(args.host) and not args.origin.startswith("https://"):
            raise SetupError("외부 인터페이스는 TLS 프록시와 --origin https://호스트가 필요합니다.")
        if not args.api_only and not (WEB / "index.html").is_file():
            raise SetupError("web 폴더에서 npm ci와 npm run build를 먼저 실행해 주세요.")
        origin = args.origin or f"http://127.0.0.1:{args.port}"
        app = create_app(data, origin, web=None if args.api_only else WEB)
        app.state.work.recover_interrupted()
        print("EES Work", origin, flush=True)
        uvicorn.run(
            app,
            host=args.host,
            port=args.port,
            access_log=False,
            proxy_headers=False,
            server_header=False,
            ws="none",
            timeout_graceful_shutdown=100,
        )


if __name__ == "__main__":
    try:
        main()
    except (SetupError, AccountError, WorkflowError) as exc:
        sys.exit(str(exc))
    except (sqlite3.Error, OSError, ValueError, UnicodeError):
        sys.exit(
            "저장소 형식, 파일 경로, 계정 중복과 접근 권한을 확인해 주세요. 기존 저장소는 교체하지 않았습니다."
        )
