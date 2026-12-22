"""Only the reviewed cells of a spreadsheet cross the JSON boundary.

File headers and paths never become keys in the request. The operation still
checks each typed argument, choice, request limit and selected evidence field.
"""

from . import api_http
from .definition import IDENTIFIER, _dump

SCALAR = ("string", "number", "integer", "boolean")


def valid_field(field):
    columns = field.get("columns")
    return (
        field.get("type") == "list"
        and field.get("scope", "run") == "run"
        and field.get("required") is True
        and isinstance(columns, list)
        and 1 <= len(columns) <= 50
        and all(
            isinstance(c, dict)
            and set(c) == {"key", "label", "type"}
            and isinstance(c["key"], str)
            and IDENTIFIER.fullmatch(c["key"])
            and isinstance(c["label"], str)
            and 0 < len(c["label"].strip()) <= 180
            and c["type"] in SCALAR
            for c in columns
        )
        and len({c["key"] for c in columns}) == len(columns)
    )


def valid_rows(field, rows):
    if not valid_field(field) or not isinstance(rows, list) or not 1 <= len(rows) <= 500:
        return False
    columns = {c["key"]: c["type"] for c in field["columns"]}
    lines = set()
    for row in rows:
        if not isinstance(row, dict) or set(row) != {"line", "values"}:
            return False
        line, values = row["line"], row["values"]
        if type(line) is not int or not 1 <= line <= 1048576 or line in lines:
            return False
        lines.add(line)
        if not isinstance(values, dict) or set(values) != set(columns):
            return False
        for key, kind in columns.items():
            value = values[key]
            if not api_http._matches(value, kind) or (
                isinstance(value, str) and (not value.strip() or len(value) > 4096)
            ):
                return False
    return len(_dump(rows).encode()) <= 240_000


def source(field, rows):
    """One immutable row axis. Keep the original line on grouped requests."""
    if not valid_rows(field, rows):
        return None
    return {
        "status": "succeeded",
        "items": [{"id": f"line:{r['line']}", "row": r["values"]} for r in rows],
    }
