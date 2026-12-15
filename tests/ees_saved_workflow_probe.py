"""Check one real Apply/Restore phase in a fresh, isolated Python process.

The old program can edit its cases. The current program exposes those cases
read-only and stores its own work separately. Compare whole responses with
the same reader, and check the archived record across readers.
"""
import asyncio
import importlib
import json
from pathlib import Path
import sys
import types
from uuid import uuid4


USER = {"id": "fixture-admin", "role": "admin"}
OTHER = {"id": "other", "role": "user"}
CHATS = {name: {"id": name, "user_id": USER["id"]} for name in ("before-chat", "after-chat")}


async def old_state(service):
    result = {}
    for chat in CHATS:
        value = await service.get_state(USER, chat_id=chat)
        assert value["ok"], value
        result[chat] = value
    return result


async def old_save(service, phase):
    """Write only in the installed predecessor, including after Restore."""
    chat = phase + "-chat"
    value = await service.handle_action(USER, {"action": "create", "chat_id": chat, "payload": {}})
    assert value["ok"], value
    case = value["case"]
    for action, node, payload in [("run", "scope-j", {"confirm": True}),
                                  ("update_inputs", "db-j", {"inputs": {"db": phase + "-target"}})]:
        value = await service.handle_action(USER, {"action": action, "chat_id": chat,
            "case_id": case["id"], "node_id": node, "expected_revision": case["revision"], "payload": payload})
        assert value["ok"], value
        case = value["case"]
    definition = value["draft"]
    definition["nodes"]["setup-p"]["name"] = phase + "-saved-user-draft"
    saved = await service.handle_action(USER, {"action": "save_draft",
        "expected_revision": value["draft_revision"], "payload": {"definition": definition}})
    assert saved["ok"], saved


async def check_archive(workflow, case):
    visible = await workflow.legacy_state(USER, case_id=case["id"])
    assert visible["ok"] and visible["read_only"] and visible["generation"] == "legacy", visible
    record = visible["record"]
    assert record["id"] == case["id"] and record["revision"] == case["revision"]
    assert record["jobs"]["scope-j"]["history"] == case["jobs"]["scope-j"]["history"]
    assert record["jobs"]["db-j"]["inputs"] == case["jobs"]["db-j"]["inputs"]
    denied = await workflow.legacy_state(OTHER, case_id=case["id"])
    assert denied["error"]["code"] == "case_not_found", denied
    retired = await workflow.handle_action(USER, {"action": "create", "chat_id": "after-chat", "payload": {}})
    assert retired["error"]["code"] == "legacy_execution_retired", retired


async def current_save(service):
    async def command(action, revision=0, **values):
        response = await service.workspace_command(USER, dict(action=action, expected_revision=revision,
                                                              request_id=str(uuid4()), **values))
        assert response["ok"], response
        return response

    draft = {"id": "local", "name": "Saved procedure", "system_id": "EMS", "category": "ops", "nodes": {
        "p": {"id": "p", "type": "p", "name": "Saved procedure", "children": ["t"]},
        "t": {"id": "t", "type": "t", "name": "Stage", "parent": "p", "children": ["j"]},
        "j": {"id": "j", "type": "j", "parent": "t", "name": "Check", "mode": "human",
              "inputs": [{"id": "target", "type": "text", "scope": "run"}], "result_block": "human_confirm"}}}
    created = await command("create_workflow", system_id="EMS", definition=draft)
    key = created["workflow_id"]
    published = await command("publish_workflow", created["revision"], workflow_id=key)
    started = await command("start_run", published["revision"], workflow_id=key, inputs={"target": "after-target"})
    run = started["run"]
    done = await command("human_confirm", run["revision"], run_id=run["id"], job_id="j")
    assert done["run"]["jobs"]["j"]["status"] == "completed"
    assert done["run"]["attempts"][0]["inputs"] == {"target": "after-target"}
    return await current_state(service, key, run["id"])


async def current_state(service, key, run_id):
    state = await service.workspace_state(USER, workflow_id=key, run_id=run_id)
    assert state["ok"], state
    assert state["run"]["jobs"]["j"]["decisions"]
    return {"workflow": state["workflow"], "run": state["run"]}


async def run(program, data, phase):
    package = types.ModuleType("open_webui")
    package.__path__ = [str(program / "open_webui")]
    sys.modules["open_webui"] = package
    workflow = importlib.import_module("open_webui.ees_workflow")
    assert Path(workflow.__file__).parent == program / "open_webui"
    users = {account["id"]: account for account in (USER, OTHER)}
    service = workflow.WorkflowService(data / "ees-work.sqlite3", users.get, CHATS.get)
    legacy_file = data.parent / "expected-workflow.json"
    current_file = data.parent / "expected-current.json"
    if phase == "before":
        await old_save(service, "before")
        legacy_file.write_text(json.dumps(await old_state(service)), encoding="utf-8")
        return
    legacy = json.loads(legacy_file.read_text(encoding="utf-8"))
    if phase == "restore":
        # Require exact equality from the restored version, including its draft,
        # both chat states and every field in the old history.
        assert await old_state(service) == legacy
        await old_save(service, "after")
        value = await service.get_state(USER, chat_id="after-chat")
        case = value["case"]
        assert value["draft"]["nodes"]["setup-p"]["name"] == "after-saved-user-draft"
        assert case["jobs"]["scope-j"]["history"]
        assert case["jobs"]["db-j"]["inputs"]["db"] == "after-target"
        denied = await service.get_state(OTHER, case_id=case["id"])
        assert denied["error"]["code"] == "case_not_found"
        continued = await service.handle_action(USER, {"action": "select", "chat_id": "after-chat",
            "case_id": case["id"], "node_id": "db-j", "expected_revision": case["revision"]})
        assert continued["ok"] and continued["case"]["revision"] == case["revision"] + 1, continued
        legacy_file.write_text(json.dumps(await old_state(service)), encoding="utf-8")
        return
    workflow._service = service
    await check_archive(workflow, legacy["before-chat"]["case"])
    if phase == "after":
        current_file.write_text(json.dumps(await current_save(service)), encoding="utf-8")
    else:
        assert phase == "reopen"
        await check_archive(workflow, legacy["after-chat"]["case"])
        expected = json.loads(current_file.read_text(encoding="utf-8"))
        run = expected["run"]
        assert await current_state(service, run["workflow_id"], run["id"]) == expected


if __name__ == "__main__":
    assert __debug__, "Run this verification with assertions enabled"
    asyncio.run(run(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]))
    print("workflow_" + sys.argv[3] + "=pass")
