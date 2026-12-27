"""Stable identifiers, canonical receipts and business errors."""

import hashlib
import inspect
import json
from datetime import datetime, timezone


class WorkflowError(Exception):
    def __init__(self, code, message):
        self.code, self.message = code, message
        super().__init__(message)


def _value(item, key, default=None):
    return item.get(key, default) if isinstance(item, dict) else getattr(item, key, default)


async def _resolve(value):
    return await value if inspect.isawaitable(value) else value


def _hash(value):
    return hashlib.sha256(
        json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _fail(code, message):
    raise WorkflowError(code, message)


def _revision(body, current):
    expected = body.get("expected_revision")
    if isinstance(expected, bool) or not isinstance(expected, int) or expected != current:
        _fail("revision_conflict", "다른 변경이 있습니다. 최신 내용을 다시 확인해 주세요.")
