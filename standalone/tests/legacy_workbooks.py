"""Recreate an installation with the retired 100 workbook pack, from the archived UI contracts."""

import json
from pathlib import Path

from ees import starters, training, workbooks
from ees.engine.api_catalog import normalize
from ees.service import Work


def install_legacy_workbooks(root):
    fixture = Path(__file__).parents[1] / "web/tests/fixtures/reference100.json"
    prior = json.loads(fixture.read_text(encoding="utf-8"))
    spec = next(row["published"] for row in prior["books"] if row["id"] == "sheet")
    # Version 100 added explicit routing to these two jobs at publication.
    spec["nodes"]["check"]["route"] = dict(
        mode="next", next="makeReport", connection_id="analyze", empty="", fail=""
    )
    spec["nodes"]["makeReport"].update(deps=["check"], route={"mode": "end"})
    work = Work(root)
    starters.register(work)
    service = workbooks.SERVICE
    with work._db(write=True) as db:
        db.execute("INSERT INTO work_api_services VALUES (?,?,1)", (service, training.SERVICES[service]))
        for op in prior["catalog"]["apis"]:
            if op.get("fileMode99"):
                # The UI fixture groups these with inspection. The server reserved a separate service.
                work.api_catalog._persist(
                    db, {"id": starters.AUTHOR, "role": "admin"}, None, normalize(op, service), new_id=op["id"]
                )
        key = starters.WORKBOOK_PACK
        ids = starters._publish(work, db, key, [("sheet", spec)])
        db.execute("INSERT INTO work_catalog_installations VALUES(?,?,?)", (key, json.dumps(ids), "2026-12-26"))
    return spec


def upgrade_legacy_browser(page, server):
    server.stop()
    spec = install_legacy_workbooks(server.data)
    server.start()
    page.reload()
    return spec
