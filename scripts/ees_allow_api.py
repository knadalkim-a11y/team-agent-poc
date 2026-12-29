"""Approve an exact API route on the machine running Workflow. No web endpoints or token input."""

import argparse
import json
import os
import re
import sqlite3
import sys
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "standalone"))
from ees.storage import ACCOUNTS, WORK, SetupError, check_directory, transaction


def endpoint(text):
    # Only a fixed authority and path. Query inputs belong to the tool, never to this file.
    text = text.strip()
    try:
        url = urlsplit(text)
        if (
            not re.fullmatch(
                r"https?://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?(?:/[a-zA-Z0-9._~-]+|/\{[A-Za-z0-9_~-]+\})*/?",
                text,
            )
            or re.search(
                r"/(?:sdgp_|sdup_|gh[pousr]_|github_pat_|xox[baprs]-|ATATT|sk-)",
                url.path,
                re.IGNORECASE,
            )
            or not url.hostname
            or url.port == 0
            or len(text) > 2048
            or any(s in (".", "..") for s in url.path.split("/"))
        ):
            raise ValueError
        root = url.scheme + "://" + url.hostname
        if url.port and url.port != (443 if url.scheme == "https" else 80):
            root += f":{url.port}"
        return root, url.path or "/"
    except ValueError:
        raise ValueError(
            "쿼리·토큰·공백 없이 HTTP(S) 주소와 경로만 입력하세요."
        ) from None


def users(data, emails):
    with transaction(data / ACCOUNTS) as db:
        active = {
            row["email"].casefold(): row
            for row in db.execute(
                "SELECT id,email,role FROM account WHERE enabled=1 AND role IN ('admin','user')"
            )
        }
    admins = [u["id"] for u in active.values() if u["role"] == "admin"]
    if not emails.strip() and len(admins) == 1:
        return admins
    keys = list(dict.fromkeys(s.strip().casefold() for s in emails.split(",")))
    if not all(k in active for k in keys) or not any(
        active[k]["role"] == "admin" for k in keys
    ):
        raise ValueError(
            "허용할 활성 계정 이메일을 확인하세요. 도구 등록 관리자 한 명 이상을 포함하세요."
        )
    return [active[k]["id"] for k in keys]


def lookup(parent, root, method, path):
    for file in parent.glob("svc-*.json"):
        if file.is_symlink() or file.stat().st_size > 65536:
            raise ValueError("등록 파일 위치와 내용을 확인하세요.")
        entry = json.loads(file.read_text(encoding="utf-8"))
        if (entry["base_url"], entry["method"], entry["path"]) == (root, method, path):
            return file, entry
    return None, None


def configure(data, method, scope, *, revoke=False):
    check_directory(data)
    root, path = endpoint(input("API 주소 전체 (쿼리와 인증값 제외)  "))
    parent = data / "api-routes"
    if parent.is_symlink():
        raise ValueError("운영 폴더 위치를 확인하세요.")
    parent.mkdir(mode=0o700, exist_ok=True)
    read = method in ("GET", "HEAD", "OPTIONS")
    actors = []
    if not revoke:
        actors = users(
            data,
            input(
                "허용할 EES 로그인 이메일 (쉼표 구분, 관리자가 한 명이면 Enter로 그 관리자만)  "
            ),
        )
    print(method, root + path)
    if not revoke and method == "POST":
        print("데이터를 변경하지 않는 조회 전용 POST만 시험 호출을 허용할 수 있습니다.")
        intent = input("조회 전용이면 READ, 변경 요청이면 WRITE  ").strip().upper()
        if intent not in ("READ", "WRITE"):
            raise ValueError("조회와 변경 중 하나를 지정하세요.")
        read = intent == "READ"
        if read and "{" in path:
            raise ValueError("조회용 POST에는 고정된 경로를 입력하세요.")
    if not revoke:
        print(
            "허용 계정",
            len(actors),
            "명 ·",
            {"service": "서비스 공용", "personal": "개인별", "none": "인증 없음"}[
                scope
            ],
        )
        if root.startswith("http:") and scope != "none":
            print(
                "주의! 이 주소는 토큰이 평문으로 전송됩니다. 승인된 사내망에서만 허용하세요."
            )
    if input(
        "허용을 취소하려면 REVOKE  " if revoke else "이 요청을 허용하려면 YES  "
    ).strip().upper() != ("REVOKE" if revoke else "YES"):
        raise ValueError("변경을 취소했습니다.")
    file, entry = lookup(parent, root, method, path)
    change_actors = False
    if not entry and revoke:
        raise ValueError("이 요청은 등록되어 있지 않습니다.")
    if entry and not revoke:
        if entry["scope"] != scope or entry["read"] != read:
            raise ValueError(
                "기존 허용 범위와 다릅니다. 먼저 동일 주소의 허용을 취소하세요."
            )
        change_actors = set(entry["actor_ids"]) != set(actors)
        if (
            change_actors
            and input(
                "기존 허용 계정 목록을 입력한 계정으로 교체하려면 REPLACE  "
            ).strip()
            != "REPLACE"
        ):
            raise ValueError("계정 변경을 취소했습니다.")
    # Never wait for console input under a DB write lock. Reject a concurrent operator change.
    with transaction(data / WORK, write=True) as db:
        if (file, entry) != lookup(parent, root, method, path):
            raise ValueError(
                "다른 관리자가 허용 설정을 바꿨습니다. 변경 내용을 확인한 뒤 다시 실행하세요."
            )
        if revoke:
            file.rename(file.with_suffix(".revoked"))
            print("호출 허용을 취소했습니다. 저장된 도구와 기록은 유지됩니다.")
            return
        if change_actors:
            entry["actor_ids"] = actors
            write_entry(file, entry)
            print("허용 계정 목록을 변경했습니다. 화면을 새로고침하세요.")
            return
        if entry:
            print("이미 허용한 요청입니다. 화면을 새로고침하세요.")
            return
        service = "svc-route-" + uuid4().hex
        label = (urlsplit(root).hostname + " · " + method + " " + path)[:155]
        if db.execute(
            "SELECT 1 FROM work_api_services WHERE name=? COLLATE NOCASE", (label,)
        ).fetchone():
            label += " · " + service[-8:]
        db.execute(
            "INSERT INTO work_api_services(id,name,revision) VALUES(?,?,1)",
            (service, label),
        )
        write_entry(
            parent / (service + ".json"),
            {
                "base_url": root,
                "method": method,
                "path": path,
                "read": read,
                "scope": scope,
                "actor_ids": actors,
            },
        )
    print(
        "허용했습니다. EES에서 도구 → HTTP 도구 등록을 열고 주소를 선택하세요. 재시작은 필요 없습니다."
    )


def write_entry(file, entry):
    tmp = file.with_suffix("." + uuid4().hex + ".tmp")
    with tmp.open("x", encoding="utf-8") as handle:
        json.dump(entry, handle)
    os.replace(tmp, file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument(
        "--method",
        choices=("GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"),
        default="POST",
    )
    parser.add_argument(
        "--scope", choices=("service", "personal", "none"), default="service"
    )
    parser.add_argument("--revoke", action="store_true")
    try:
        configure(**vars(parser.parse_args()))
    except ValueError as error:
        sys.exit(str(error))
    except (
        SetupError,
        sqlite3.Error,
        OSError,
        EOFError,
        KeyError,
        RecursionError,
        TypeError,
    ):
        sys.exit(
            "실행 중인 프로그램의 운영 계정, 데이터 폴더와 서비스 등록 상태를 확인하세요."
        )
