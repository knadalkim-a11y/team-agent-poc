"""The single-API rule governs edits, not the saved procedure or running snapshots."""

from copy import deepcopy

import pytest

from .legacy_connections import legacy_draft
from .test_accounts import send
from .test_builder81 import chain
from .test_builder81 import legacy_work as legacy_work
from .test_flow78 import flow as flow
from .test_flow78 import read
from .test_starters import get, workflow

pytestmark = pytest.mark.anyio


async def rejected(client, action, **body):
    result = await send(client, action, status=400, **body)
    assert result["error"]["code"] == "invalid_definition"
    assert "API를 하나만" in result["error"]["message"]


async def test_one_connection_per_job_cannot_be_bypassed_by_first_save_or_publication(flow):
    c, hits, definition = flow
    multi = chain(deepcopy(definition))
    await rejected(c, "create_workflow", system_id="EMS", definition=multi, legacy_starter=True)
    saved = await send(c, "create_workflow", system_id="EMS", definition=definition)
    key = saved["workflow_id"]
    info = dict(workflow_id=key, expected_revision=saved["revision"])
    draft = (await workflow(c, key))["draft"]
    multiple = deepcopy(draft)
    links = multiple["nodes"]["lookup"]["api_connections"]
    links.append(dict(links[0], id="again"))
    for mode in ({}, {"publication_state": "published"}, {"publication_state": "unpublished"}):
        await rejected(c, "save_draft", definition=multiple, **info, **mode)
    mixed = deepcopy(draft)
    mixed["nodes"]["lookup"]["api_binding"] = {k: v for k, v in links[0].items() if k != "id"}
    await send(c, "save_draft", definition=mixed, **info, status=400)
    smuggled = deepcopy(draft)
    smuggled["nodes"]["inspect"]["api_connections"] = links
    error = await send(c, "save_draft", definition=smuggled, **info, status=400)
    assert error["error"]["code"] == "invalid_definition"
    assert (await workflow(c, key))["draft"] == draft
    published = await send(c, "save_draft", definition=draft, publication_state="published", **info)
    assert published["published_version"] == 1
    assert not hits


async def test_saved_chain_can_advance_versions_without_expanding_or_rewriting_an_active_run(flow, legacy_work):
    c, hits, definition = flow
    saved = legacy_draft(legacy_work, chain(definition))
    key = saved["workflow_id"]
    published = await send(c, "publish_workflow", workflow_id=key, expected_revision=saved["revision"])
    info = dict(workflow_id=key, expected_revision=published["revision"])
    run = (await send(c, "start_run", **info, version=1, inputs={"plant": "P01"}))["run"]
    pending = await read(c, run, "lookup", connection_id="state")
    for copy in ({}, {"version": 1}):
        await rejected(c, "copy_workflow", **info, **copy)
    draft = (await workflow(c, key))["draft"]
    job = draft["nodes"]["lookup"]
    first, second = job["api_connections"]
    for links in (
        [first, dict(second, id="new")],
        [first, dict(first, id=second["id"])],
        [first, second, dict(first, id="more")],
    ):
        edited = deepcopy(draft)
        edited["nodes"]["lookup"]["api_connections"] = links
        await rejected(c, "save_draft", definition=edited, publication_state="published", **info)
    assert (await workflow(c, key))["draft"] == draft
    api = next(a for a in (await get(c, "catalog"))["api_catalog"]["apis"] if a["id"] == second["operation_id"])
    api.update(url="/new-history", source_path="/new-history")
    updated = (await send(c, "api_save", expected_revision=api["revision"], api=api))["api"]
    second["version"] = updated["version"]
    job["name"] = "상태와 이력 확인"
    changed = await send(c, "save_draft", definition=draft, publication_state="published", **info)
    assert changed["published_version"] == 2 and second["version"] == 2
    assert (await workflow(c, key))["draft"] == draft
    resumed = await read(c, pending, "lookup", connection_id="history")
    assert resumed["definition"]["nodes"]["lookup"]["api_connections"][1]["version"] == 1
    assert len(hits) == 3 and all("/history" in h for h in hits[1:])
    prior = pending["attempts"][0]
    assert prior in resumed["attempts"]
    current = next(a for a in resumed["attempts"] if a["id"] == resumed["jobs"]["lookup"]["current_attempt"])
    assert current["result"]["connections"][0] == prior["result"]["connections"][0]
    shorter = deepcopy(draft)
    shorter["nodes"]["lookup"]["api_connections"].pop()
    reduced = await send(
        c, "save_draft", definition=shorter, workflow_id=key, expected_revision=changed["revision"]
    )
    await rejected(c, "save_draft", definition=draft, workflow_id=key, expected_revision=reduced["revision"])
    assert (await workflow(c, key))["draft"] == shorter
