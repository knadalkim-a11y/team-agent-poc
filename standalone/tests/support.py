"""Isolate the business-engine regressions from HTTP login without bypassing workflow ACLs."""

import secrets
from pathlib import Path

from ees.install import install
from ees.service import Work


def service(path: Path, users: dict, *, group="restricted"):
    data = path.parent / "store"
    if not data.exists():
        install(data, "manager@example.test", secrets.token_urlsafe(24))
    work = Work(data)
    for person in users.values():
        person["ready"] = True
        person["revision"] = 1
    work.user_lookup = users.get
    work.accounts.groups = lambda: [{"id": group, "name": "Test group"}]
    return work
