"""Public workflow vocabulary and serialization."""

import json
import re

CATEGORIES = ("setup", "ops", "incident")

SYSTEMS = ("EMS", "APC", "FDC", "EGIS", "EPT")

IDENTIFIER = re.compile(r"^[A-Za-z0-9_.:-]{1,160}$")

MAX_DOCUMENT_BYTES = 750_000

TOOL_CONNECTION_MESSAGE = "도구가 연결되지 않아 실행할 수 없습니다. 워크스페이스에서 도구를 연결해 다시 게시하면 새로 시작하는 진행 건부터 실행할 수 있습니다."


def tool_connection_required(node):
    """Imported references are retained as history. Only a versioned API can drive a tool job here."""
    return (
        isinstance(node, dict)
        and node.get("type", "j") == "j"
        and (node.get("mode") == "tool" or node.get("result_block") == "change_request")
        and not node.get("api_binding")
        and not node.get("api_connections")
    )


def concurrent_runs_allowed(definition):
    """Only the same factory/system unit duplicate start guard depends on this.

    Execution modes are no longer chosen while authoring. Versions saved as
    periodic/emergency keep their earlier parallel starts, and incident work may
    handle several incidents for one work unit at once.
    """
    return definition.get("mode") in ("periodic", "emergency") or definition.get("category") == "incident"


def _dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
