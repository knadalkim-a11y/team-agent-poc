"""Catalog revisions, workflow bindings and published/running snapshots share one transaction."""

import json
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from uuid import uuid4

from ees.engine.authoring import WorkflowError
from tests.support import service


class WorkflowApiBindingTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.admin = {"id": "test-admin", "role": "admin"}
        self.service = service(Path(directory.name) / "workflow.db", {"test-admin": self.admin})

    def request(self, action, **props):
        return {"action": action, "request_id": str(uuid4()), "expected_revision": 0, **props}

    async def api(self, action, **props):
        return await self.service.api_catalog.command(self.admin, self.request(action, **props))

    async def work(self, action, **props):
        return await self.service.workspace_command(self.admin, self.request(action, **props))

    async def prepare(self):
        api = {
            "name": "알람 조회",
            "purpose": "알람 정보 확인",
            "method": "GET",
            "url": "https://ems.example/alarms",
            "inputs": [],
            "result_path": "records",
            "fields": [{"path": "code", "type": "string", "label": "알람 코드"}],
        }
        query = (await self.api("api_save", api=api, service_name="EMS"))["api"]
        command = (
            await self.api(
                "api_save",
                api={
                    **api,
                    "name": "알람 등록",
                    "method": "POST",
                    "service_id": query["service_id"],
                    "inputs": [
                        {"name": "code", "in": "body", "label": "알람 코드", "type": "string", "required": True}
                    ],
                },
            )
        )["api"]
        wf = (await self.work("create_workflow", system_id="EMS", name="알람 처리"))["workflow"]
        definition = wf["draft"]
        nodes = definition["nodes"]
        root = next(iter(nodes))
        nodes[root]["children"] = ["checks"]
        nodes["checks"] = {
            "id": "checks",
            "type": "t",
            "name": "확인",
            "parent": root,
            "children": ["lookup", "confirm"],
            "deps": [],
        }
        nodes["lookup"] = {
            "id": "lookup",
            "type": "j",
            "name": "조회",
            "parent": "checks",
            "children": [],
            "deps": [],
            "mode": "tool",
            "result_block": "list_confirm",
            "api_binding": {"operation_id": query["id"], "version": 1, "inputs": {}, "outputs": ["code"]},
        }
        nodes["confirm"] = deepcopy(nodes["lookup"])
        nodes["confirm"].update(
            id="confirm",
            name="등록",
            deps=["lookup"],
            result_block="change_request",
            api_binding={
                "operation_id": command["id"],
                "version": 1,
                "inputs": {"code": {"result": {"confirmed": True, "job_id": "lookup", "field": "code"}}},
                "outputs": [],
            },
        )
        saved = await self.work(
            "save_draft",
            workflow_id=wf["id"],
            expected_revision=1,
            definition=definition,
            publication_state="published",
        )
        self.assertTrue(saved["ok"], saved)
        return query, wf["id"], definition

    async def test_single_api_selected_field_satisfies_requested_output_on_publication(self):
        _, workflow, definition = await self.prepare()
        lookup = definition["nodes"]["lookup"]
        lookup["requested_outputs"] = ["알람코드", "알람 설명"]
        saved = await self.work("save_draft", workflow_id=workflow, expected_revision=2, definition=definition)
        self.assertTrue(saved["ok"], saved)
        checked = await self.work("validate_workflow", workflow_id=workflow, expected_revision=saved["revision"])
        issues = checked["validation"]["errors"]
        self.assertEqual(len(issues), 1, issues)
        self.assertIn("알람 설명", issues[0])
        self.assertNotIn("알람코드", issues[0])
        lookup["requested_outputs"] = ["알람코드"]
        published = await self.work(
            "save_draft",
            workflow_id=workflow,
            expected_revision=saved["revision"],
            definition=definition,
            publication_state="published",
        )
        self.assertTrue(published["ok"], published)

    async def test_map_reads_only_the_published_version_and_never_updates_a_draft_or_receipt(self):
        query, workflow, definition = await self.prepare()
        definition["name"] = "private next draft"
        definition["nodes"]["confirm"]["api_binding"]["inputs"]["code"] = {"constant": "not in the map"}
        saved = await self.work("save_draft", workflow_id=workflow, expected_revision=2, definition=definition)
        self.assertTrue(saved["ok"], saved)

        def snapshot():
            with self.service._db() as db:
                return list(db.iterdump())

        before = snapshot()
        data = await self.service.graph(self.admin)
        self.assertTrue(data["ok"], data)
        self.assertEqual(before, snapshot())
        self.assertEqual(len(data["workflows"]), 1)
        procedure = data["workflows"][0]
        self.assertEqual((procedure["id"], procedure["name"], procedure["version"]), (workflow, "알람 처리", 1))
        lookup, confirm = procedure["stages"][0]["jobs"]
        self.assertEqual(lookup["api"]["id"], query["id"])
        self.assertEqual(
            confirm["api"]["inputs"], [{"name": "code", "kind": "result", "job_id": "lookup", "field": "code"}]
        )
        self.assertEqual(data["runs"], [])
        for forbidden in ("private next draft", "not in the map", "ems.example", "group_ids", "example"):
            self.assertNotIn(forbidden, json.dumps(data))
        hidden = await self.work("unpublish_workflow", workflow_id=workflow, expected_revision=saved["revision"])
        self.assertTrue(hidden["ok"], hidden)
        self.assertEqual((await self.service.graph(self.admin))["workflows"], [])

    async def test_map_keeps_legacy_guidance_rules_and_notes_on_their_original_version(self):
        _, key, definition = await self.prepare()
        nodes = definition["nodes"]
        nodes["checks"].update(instructions="  ", description="설비와 지그의 상태를 확인합니다.")
        nodes["lookup"].update(description="이전 조회 방법", confirmation_notes="확정 후 담당자에게 문의")
        nodes["confirm"].update(
            instructions="등록 절차",
            description="등록 전 확인",
            completion={"rule": "접수 번호 발급", "private": "do-not-project"},
            confirmation_notes="확정 후 수정 불가",
        )
        nodes["checks"]["children"].append("manual")
        nodes["manual"] = {
            "id": "manual",
            "type": "j",
            "parent": "checks",
            "children": [],
            "deps": [],
            "name": "점검",
            "instructions": "설비 점검",
            "description": "  설비 점검\n",
            "result_block": "checklist",
            "confirmation_items": [{"id": "a", "name": "실물 대조"}, {"id": "b", "name": "교체 일자 확인"}],
        }
        saved = await self.work(
            "save_draft",
            workflow_id=key,
            expected_revision=2,
            definition=definition,
            publication_state="published",
        )
        self.assertTrue(saved["ok"], saved)
        started = await self.work("start_run", workflow_id=key, expected_revision=saved["revision"])
        run = started["run"]
        stopped = await self.work(
            "cancel_run", run_id=run["id"], expected_revision=run["revision"], reason="시험"
        )
        self.assertTrue(stopped["ok"], stopped)
        nodes["checks"].update(instructions="변경 안내")
        nodes["confirm"]["completion"]["rule"] = "새 완료 기준"
        newer = await self.work(
            "save_draft",
            workflow_id=key,
            expected_revision=saved["revision"],
            definition=definition,
            publication_state="published",
        )
        self.assertTrue(newer["ok"], newer)
        data = await self.service.graph(self.admin, run["id"])
        self.assertTrue(data["ok"], data)
        current = data["workflows"][0]["stages"][0]
        past = data["record"]["stages"][0]
        self.assertEqual(current["instructions"], "변경 안내\n\n설비와 지그의 상태를 확인합니다.")
        self.assertEqual(current["jobs"][1]["confirmation"], "새 완료 기준")
        self.assertEqual(past["instructions"], "설비와 지그의 상태를 확인합니다.")
        lookup, confirm, manual = past["jobs"]
        self.assertEqual(lookup["instructions"], "이전 조회 방법")
        self.assertEqual(lookup["confirmation"], "")
        self.assertEqual(lookup["confirmation_notes"], "확정 후 담당자에게 문의")
        self.assertEqual(confirm["instructions"], "등록 절차\n\n등록 전 확인")
        self.assertEqual(confirm["confirmation"], "접수 번호 발급")
        self.assertEqual(confirm["confirmation_notes"], "확정 후 수정 불가")
        self.assertEqual(manual["instructions"], "설비 점검")
        self.assertEqual(manual["check_items"], ["실물 대조", "교체 일자 확인"])
        self.assertEqual(confirm["check_items"], [])
        self.assertNotIn("do-not-project", json.dumps(data))

    async def test_map_keeps_historical_run_separate_from_republication_and_withdrawal(self):
        _, key, definition = await self.prepare()
        real = await self.work("start_run", workflow_id=key, expected_revision=2)
        run = real["run"]
        result = await self.work("cancel_run", run_id=run["id"], expected_revision=run["revision"], reason="시험")
        self.assertTrue(result["ok"], result)
        definition["name"] = "새 이름"
        definition["nodes"]["lookup"]["name"] = "새 작업"
        newer = await self.work(
            "save_draft",
            workflow_id=key,
            expected_revision=2,
            definition=definition,
            publication_state="published",
        )
        self.assertTrue(newer["ok"], newer)
        current = await self.service.graph(self.admin, run["id"])
        self.assertEqual(current["workflows"][0]["version"], 2)
        self.assertEqual(current["record"]["version"], 1)
        self.assertEqual(current["record"]["stages"][0]["jobs"][0]["name"], "조회")
        self.assertEqual(current["runs"][0]["name"], "알람 처리")
        hidden = await self.work("unpublish_workflow", workflow_id=key, expected_revision=newer["revision"])
        self.assertTrue(hidden["ok"], hidden)
        historical = await self.service.graph(self.admin, run["id"])
        self.assertEqual(historical["workflows"], [])
        self.assertEqual(historical["record"], current["record"])
        self.assertEqual(historical["runs"], current["runs"])

    async def test_map_uses_current_acl_for_old_pins_and_hides_the_source_of_a_restricted_field(self):
        query, workflow, definition = await self.prepare()

        updated = await self.api("api_save", api={**query, "group_ids": ["restricted"]}, expected_revision=1)
        self.assertTrue(updated["ok"], updated)
        group_ids = ["restricted"]
        self.service.group_lookup = lambda _: [{"id": key} for key in group_ids]
        allowed = await self.service.graph(self.admin)
        self.assertEqual(allowed["versions"][0]["version"], 1)
        group_ids.clear()
        denied = await self.service.graph(self.admin)
        first, second = denied["workflows"][0]["stages"][0]["jobs"]
        self.assertEqual(first["api"], {"restricted": True})
        self.assertEqual(second["api"]["inputs"], [{"name": "code", "kind": "unavailable"}])
        self.assertNotIn(query["id"], json.dumps(denied))
        outsider = {"id": "somebody", "role": "user", "ready": True, "revision": 1}
        self.service.user_lookup = lambda _: outsider
        self.assertEqual((await self.service.graph(outsider))["workflows"], [])
        self.assertFalse((await self.service.graph(self.admin))["ok"])

    async def test_detail_identifies_input_sources_without_exposing_fixed_text(self):
        _, workflow, definition = await self.prepare()
        binding = definition["nodes"]["confirm"]["api_binding"]
        published = await self.api("api_detail", api_id=binding["operation_id"])
        for use in published["uses"]:
            self.assertEqual(use["input_sources"]["code"], {"job": "조회", "field": "code"})
        definition = deepcopy(definition)
        definition["nodes"]["confirm"]["api_binding"]["inputs"]["code"] = {"constant": "private configuration"}
        saved = await self.work("save_draft", workflow_id=workflow, expected_revision=2, definition=definition)
        self.assertTrue(saved["ok"], saved)
        detail = await self.api("api_detail", api_id=binding["operation_id"])
        by_kind = {use["kind"]: use["input_sources"]["code"] for use in detail["uses"]}
        self.assertEqual(by_kind["published"], {"job": "조회", "field": "code"})
        self.assertEqual(by_kind["draft"], {})
        self.assertNotIn("private configuration", json.dumps(detail["uses"]))

    async def test_published_api_use_distinguishes_inherited_prerequisites_from_field_transfers(self):
        query, workflow, definition = await self.prepare()
        nodes = definition["nodes"]
        root = nodes["checks"]["parent"]
        nodes[root]["children"].append("review")
        nodes["review"] = {
            "id": "review",
            "type": "t",
            "parent": root,
            "name": "검토",
            "deps": ["lookup"],
            "children": ["manual"],
        }
        nodes["manual"] = {
            "id": "manual",
            "type": "j",
            "parent": "review",
            "name": nodes["confirm"]["name"],
            "mode": "human",
            "instructions": "조회한 알람 코드를 확인한다.",
        }
        saved = await self.work(
            "save_draft",
            workflow_id=workflow,
            expected_revision=2,
            definition=definition,
            publication_state="published",
        )
        self.assertTrue(saved["ok"], saved)
        state = await self.service.workspace_state(self.admin, workflow_id=workflow)
        published = state["workflow"]["published"]
        for job in ("manual", "confirm"):
            self.assertEqual(self.service._work_prerequisite_jobs(published, job), {"lookup"})
        detail = await self.api("api_detail", api_id=query["id"])
        uses = [use for use in detail["uses"] if use["kind"] == "published"]
        self.assertEqual(len(uses), 1)
        source = uses[0]
        self.assertEqual(
            (source["workflow_id"], source["job_id"], source["version"]), (workflow, "lookup", query["version"])
        )
        self.assertEqual(
            source["dependent_inputs"],
            [{"job_id": "confirm", "job_name": nodes["confirm"]["name"], "input": "code", "field": "code"}],
        )
        hidden = await self.work("unpublish_workflow", workflow_id=workflow, expected_revision=saved["revision"])
        self.assertTrue(hidden["ok"], hidden)
        detail = await self.api("api_detail", api_id=query["id"])
        self.assertEqual([use["kind"] for use in detail["uses"]], ["draft"])

    async def test_apply_field_repair_atomically_and_keep_previous_publication_and_run(self):
        query, wf, definition = await self.prepare()
        run = await self.work("start_run", workflow_id=wf, expected_revision=2)
        self.assertTrue(run["ok"], run)
        changed = {**query, "fields": [{"path": "alarmCode", "label": "알람 코드", "type": "string"}]}
        preview = (await self.api("api_change_preview", api=changed))["operation"]
        draft = next(u for u in preview["uses"] if u["kind"] == "draft")
        self.assertEqual(draft["dependent_inputs"][0]["field"], "code")
        repair = {"workflow_id": wf, "expected_revision": 2, "fields": {"code": "alarmCode"}}
        for repairs in ([], [{**repair, "expected_revision": 1}], [{**repair, "fields": {"code": "missing"}}]):
            with self.assertRaises(WorkflowError):
                await self.api("api_save", api=changed, expected_revision=1, repairs=repairs)
            with self.service._db() as db:
                self.assertEqual(self.service.api_catalog.resolve(db, query["id"], groups=[])["version"], 1)
        await self.api("api_save", api=changed, expected_revision=1, repairs=[repair])
        with self.service._db() as db:
            current = db.execute("SELECT * FROM work_definitions WHERE id=?", (wf,)).fetchone()
            updated = json.loads(current["draft"])["nodes"]
            published = json.loads(
                db.execute(
                    "SELECT definition FROM work_versions WHERE workflow_id=? AND version=1", (wf,)
                ).fetchone()[0]
            )
            active = json.loads(
                db.execute("SELECT snapshot FROM work_runs WHERE id=?", (run["run_id"],)).fetchone()[0]
            )["definition"]
        self.assertEqual(current["revision"], 3)
        self.assertEqual(updated["lookup"]["api_binding"]["outputs"], ["alarmCode"])
        self.assertEqual(updated["confirm"]["api_binding"]["inputs"]["code"]["result"]["field"], "alarmCode")
        self.assertEqual(updated["lookup"]["api_binding"]["version"], 2)
        for snapshot in (published, active):
            self.assertEqual(
                snapshot["nodes"]["lookup"]["api_binding"], definition["nodes"]["lookup"]["api_binding"]
            )
            self.assertEqual(
                snapshot["nodes"]["confirm"]["api_binding"], definition["nodes"]["confirm"]["api_binding"]
            )

    async def test_reject_forged_source_and_copy_existing_job_references(self):
        _, wf, definition = await self.prepare()
        for key, value in [("confirmed", False), ("job_id", "confirm"), ("field", "not-a-field")]:
            bad = deepcopy(definition)
            bad["nodes"]["confirm"]["api_binding"]["inputs"]["code"]["result"][key] = value
            failed = await self.work("save_draft", workflow_id=wf, expected_revision=2, definition=bad)
            self.assertFalse(failed["ok"])
        copied = await self.work("copy_workflow", workflow_id=wf, system_id="EMS", expected_revision=2)
        self.assertTrue(copied["ok"], copied)
        copied_nodes = copied["workflow"]["draft"]["nodes"]
        source = next(n for n in copied_nodes.values() if n["name"] == "조회")
        target = next(n for n in copied_nodes.values() if n["name"] == "등록")
        self.assertNotEqual(source["id"], "lookup")
        self.assertEqual(source["id"], target["api_binding"]["inputs"]["code"]["result"]["job_id"])

    async def test_removing_a_field_can_move_dependent_inputs_to_runtime_prompt(self):
        query, wf, definition = await self.prepare()
        await self.api(
            "api_save",
            api={**query, "fields": []},
            expected_revision=1,
            repairs=[{"workflow_id": wf, "expected_revision": 2, "fields": {"code": "@manual"}}],
        )
        with self.service._db() as db:
            previous = json.loads(
                db.execute("SELECT definition FROM work_versions WHERE workflow_id=?", (wf,)).fetchone()[0]
            )
            nodes = json.loads(db.execute("SELECT draft FROM work_definitions WHERE id=?", (wf,)).fetchone()[0])[
                "nodes"
            ]
        self.assertEqual(
            previous["nodes"]["confirm"]["api_binding"], definition["nodes"]["confirm"]["api_binding"]
        )
        self.assertEqual(nodes["lookup"]["api_binding"]["outputs"], [])
        field_id = nodes["confirm"]["api_binding"]["inputs"]["code"]["input"]
        self.assertEqual(
            [(f["id"], f["type"], f["scope"]) for f in nodes["confirm"]["inputs"]], [(field_id, "text", "run")]
        )
