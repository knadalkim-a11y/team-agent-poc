"""Install a synthetic pre-114 definition. All subsequent commands use the public API."""

from ees.engine.authoring import _now
from ees.engine.workflow_commands import create_or_copy
from ees.starters import AUTHOR


def legacy_draft(work, definition):
    assert any(len(n.get("api_connections", [])) > 1 for n in definition["nodes"].values())
    cmd = dict(
        action="create_workflow", expected_revision=0, system_id=definition["system_id"], definition=definition
    )
    with work._db(write=True) as db:
        return create_or_copy(work, db, {"id": AUTHOR, "role": "admin"}, set(), cmd, _now(), legacy_starter=True)
