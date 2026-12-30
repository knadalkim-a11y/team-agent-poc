"""Exercise registered service APIs over HTTP through the product command lifecycle."""

import json
import os
import tempfile
import unittest
from contextlib import contextmanager
from copy import deepcopy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from ees.engine import api_http
from ees.engine.authoring import WorkflowError
from tests.legacy_connections import legacy_draft
from tests.support import service


@contextmanager
def backup_service():
    """Serve a differently shaped response or a failure on the same real endpoint."""

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            request = urlsplit(self.path)
            self.server.requests.append((request.path, parse_qs(request.query)))
            if request.path != "/backups":
                self.send_error(404)
                return
            payload = json.dumps(self.server.payload).encode("utf-8")
            self.send_response(self.server.status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_POST(self):
            if self.path != "/backups":
                self.send_error(404)
                return
            size = int(self.headers["Content-Length"])
            self.server.requests.append((self.path, json.loads(self.rfile.read(size))))
            self.send_response(202)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"backup":{"entries":[{"label":"backup-queued"}]}}')

        def log_message(self, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        server.requests = []
        server.status = 200
        server.payload = {"backup": {"entries": [{"label": "nightly-ok"}]}}
        thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()


class RegisteredApiExecutionTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.http = self.enterContext(backup_service())
        self.base_url = f"http://127.0.0.1:{self.http.server_port}"
        self.temp = self.enterContext(tempfile.TemporaryDirectory())
        self.database = Path(self.temp) / "work.sqlite3"
        self.users = {
            "admin": {"id": "admin", "role": "admin"},
            "operator": {"id": "operator", "role": "user"},
            "outsider": {"id": "outsider", "role": "user"},
        }
        self.counter = 0
        self.service = self.open_service()

    def open_service(self):
        return service(self.database, self.users)

    def command(self, action, **fields):
        self.counter += 1
        return {"action": action, "request_id": f"api-test-{self.counter}", "expected_revision": 0, **fields}

    async def workspace(self, action, actor="admin", **fields):
        response = await self.service.workspace_command(self.users[actor], self.command(action, **fields))
        self.assertTrue(response["ok"], response)
        return response

    async def register_backup(self, method="GET", *, line_type="string"):
        record = await self.service.operations.command(
            self.users["admin"], self.command("api_service_save", service={"name": "Backup service"})
        )
        self.assertTrue(record["ok"], record)
        service_id = record["service"]["id"]
        config = {service_id: {"base_url": self.base_url}}
        self.enterContext(patch.dict(os.environ, {"EES_WORK_API_SERVICES": json.dumps(config)}))
        api = {
            "service_id": service_id,
            "name": "Backup history",
            "purpose": "Verify completion",
            "method": method,
            "url": self.base_url + "/backups",
            "inputs": [
                {
                    "name": "line",
                    "in": "query" if method == "GET" else "body",
                    "type": line_type,
                    "required": True,
                    "label": "Line",
                }
            ],
            "result_path": "backup.entries",
            "fields": [{"path": "label", "label": "Backup name", "type": "string"}],
            "example": {"backup": {"entries": [{"label": "registration-example-only"}]}},
        }
        saved = await self.service.operations.command(self.users["admin"], self.command("api_save", api=api))
        self.assertTrue(saved["ok"], saved)
        return saved["api"]

    async def start_workflow(
        self, api_record, *, handoff=False, approvals=0, map_previous=True, adjust=None, factory_id=""
    ):
        created = await self.workspace("create_workflow", name="Backup verification", system_id="EMS")
        definition = created["workflow"]["draft"]
        root_id = next(iter(definition["nodes"]))
        definition["nodes"][root_id]["children"] = ["stage"]
        definition["nodes"]["stage"] = {
            "id": "stage",
            "type": "t",
            "name": "Check",
            "parent": root_id,
            "children": ["backup-job"],
            "deps": [],
        }
        definition["nodes"]["backup-job"] = {
            "id": "backup-job",
            "type": "j",
            "parent": "stage",
            "name": "Read backups",
            "children": [],
            "deps": [],
            "mode": "tool",
            "result_block": "human_confirm",
            "human_confirmation": True,
            "api_binding": {
                "operation_id": api_record["id"],
                "version": api_record["version"],
                "inputs": {"line": {"constant": "Line A/2"}},
                "outputs": ["label"],
            },
        }
        if api_record["method"] == "POST":
            definition["nodes"]["backup-job"].update(
                result_block="change_request",
                approval_count=approvals,
                effect_criterion={"check": "inspect backup status"},
            )
        if handoff:
            successor = deepcopy(definition["nodes"]["backup-job"])
            successor.update(id="follow-up", name="Follow up", deps=["backup-job"])
            source = {"job_id": "backup-job", "field": "label", "confirmed": True}
            if map_previous:
                successor["api_binding"]["inputs"] = {"line": {"result": source}}
            definition["nodes"]["stage"]["children"].append("follow-up")
            definition["nodes"]["follow-up"] = successor
        workflow_id = created["workflow_id"]
        if adjust:
            adjust(definition)
        if len(definition["nodes"]["backup-job"].get("api_connections", [])) > 1:
            legacy = legacy_draft(self.service, definition)
            workflow_id = legacy["workflow_id"]
            definition = legacy["workflow"]["draft"]
        await self.workspace("save_draft", workflow_id=workflow_id, expected_revision=1, definition=definition)
        saved = await self.service.workspace_state(self.users["admin"], workflow_id=workflow_id)
        self.assertTrue(saved["ok"], saved)
        saved_node = saved["workflow"]["draft"]["nodes"]["backup-job"]
        binding_key = "api_connections" if "api_connections" in saved_node else "api_binding"
        self.assertEqual(saved_node[binding_key], definition["nodes"]["backup-job"][binding_key])
        await self.workspace("publish_workflow", workflow_id=workflow_id, expected_revision=2)
        await self.workspace(
            "save_access",
            principal_kind="user",
            principal_id="operator",
            system_id="EMS",
            factory_id="*",
            roles=["participant", "requester"],
        )
        started = await self.workspace(
            "start_run",
            actor="operator",
            workflow_id=workflow_id,
            expected_revision=3,
            inputs={},
            factory_id=factory_id,
        )
        self.assertEqual(self.http.requests, [], "Authoring and opening a run dispatched HTTP")
        return started["run_id"]

    async def history(self, run_id, service=None):
        state = await (service or self.service).workspace_state(self.users["operator"], run_id=run_id)
        self.assertTrue(state["ok"], state)
        return state["run"]["attempts"]

    def execution_command(self, run_id):
        return self.command("execute_job", run_id=run_id, job_id="backup-job", expected_revision=1)

    async def test_get_maps_args_and_rows_and_persists_attempt_across_restart(self):
        api = await self.register_backup()
        run_id = await self.start_workflow(api)
        command = self.execution_command(run_id)
        response = await self.service.operations.command(self.users["operator"], command)
        attempt = response["attempt"]
        self.assertEqual(attempt["status"], "succeeded", attempt)
        self.assertEqual([item["row"] for item in attempt["result"]["items"]], [{"label": "nightly-ok"}])
        self.assertEqual(self.http.requests, [("/backups", {"line": ["Line A/2"]})])

        replay = await self.service.operations.command(self.users["operator"], command)
        self.assertEqual(replay["attempt"]["id"], attempt["id"])
        self.assertEqual(len(self.http.requests), 1)
        attempts = await self.history(run_id, self.open_service())
        self.assertEqual([row["id"] for row in attempts], [attempt["id"]])
        self.assertEqual(attempts[0]["result"]["items"], attempt["result"]["items"])

        config = {api["service_id"]: {"base_url": self.base_url, "actor_ids": ["admin"]}}
        with patch.dict(os.environ, {"EES_WORK_API_SERVICES": json.dumps(config)}):
            restricted = await self.history(run_id)
        self.assertEqual(restricted[0]["id"], attempt["id"])
        self.assertIsNone(restricted[0]["result"])
        self.assertNotIn("nightly-ok", json.dumps(restricted))

    async def test_forbidden_operator_cannot_dispatch_and_upstream_failure_is_recorded(self):
        api = await self.register_backup()
        run_id = await self.start_workflow(api)
        with self.assertRaises(WorkflowError):
            await self.service.operations.command(self.users["outsider"], self.execution_command(run_id))
        self.assertEqual(self.http.requests, [])
        self.assertEqual(await self.history(run_id), [])

        self.http.status = 503
        self.http.payload = {"message": "PRIVATE_PROVIDER_DETAIL"}
        response = await self.service.operations.command(self.users["operator"], self.execution_command(run_id))
        self.assertEqual(response["attempt"]["status"], "failed", response)
        self.assertEqual(len(self.http.requests), 1)
        attempts = await self.history(run_id)
        self.assertEqual([row["status"] for row in attempts], ["failed"])
        self.assertNotIn("PRIVATE_PROVIDER_DETAIL", json.dumps(attempts))

    async def test_mutation_waits_for_explicit_dispatch_and_refuses_double_delivery(self):
        api = await self.register_backup("POST")
        run_id = await self.start_workflow(api)
        actor = self.users["operator"]
        runtime = self.service.operations
        with self.assertRaises(WorkflowError):
            await runtime.command(actor, self.execution_command(run_id))
        self.assertEqual(self.http.requests, [])

        prepared = await runtime.command(
            actor, self.command("request_prepare", run_id=run_id, job_id="backup-job", expected_revision=1)
        )
        request = prepared["request"]
        request_fields = {"external_request_id": request["id"], "expected_revision": request["revision"]}
        with self.assertRaises(WorkflowError):
            await runtime.command(actor, self.command("request_dispatch", **request_fields))
        intent = await runtime.command(actor, self.command("request_intent", **request_fields))
        self.assertEqual(self.http.requests, [])

        command = self.command("request_dispatch", intent_token=intent["intent_token"], **request_fields)
        response = await runtime.command(actor, command)
        self.assertEqual(response["request"]["state"], "accepted", response)
        self.assertEqual(self.http.requests, [("/backups", {"line": "Line A/2"})])
        with self.assertRaises(WorkflowError):
            await runtime.command(
                actor, self.command("request_dispatch", intent_token=intent["intent_token"], **request_fields)
            )
        self.assertEqual(len(self.http.requests), 1)

        # A 202 and its rows cannot settle the job. Verify the effect, then
        # confirm the actual change once rather than each row of its response.
        async def verdict():
            run = (await self.service.workspace_state(actor, run_id=run_id))["run"]
            attempt = run["attempts"][0]
            return await self.service.workspace_command(
                actor,
                self.command(
                    "decide",
                    run_id=run_id,
                    job_id="backup-job",
                    expected_revision=run["revision"],
                    attempt_id=attempt["id"],
                    result_revision=attempt["number"],
                    item_id="job",
                    verdict="completed",
                ),
            )

        runtime._observe(request["id"], "reported_complete", {"reported_complete": True})
        self.assertFalse((await verdict())["ok"])
        runtime._observe(
            request["id"],
            "effect_verified",
            {"reported_complete": True, "effect_verified": True, "effect_evidence": {"check": "matched"}},
        )
        decided = await verdict()
        self.assertTrue(decided["ok"], decided)
        self.assertTrue(decided["run"]["attempts"][0]["result"]["items"])
        self.assertEqual(decided["run"]["jobs"]["backup-job"]["status"], "completed")
        self.assertFalse((await verdict())["ok"])
        self.assertEqual(self.http.requests, [("/backups", {"line": "Line A/2"})])

    async def test_successor_receives_only_the_confirmed_prior_result(self):
        api = await self.register_backup()
        run_id = await self.start_workflow(api, handoff=True)
        actor = self.users["operator"]
        runtime = self.service.operations
        first = await runtime.command(actor, self.execution_command(run_id))
        state = await self.service.workspace_state(actor, run_id=run_id)
        revision = state["run"]["revision"]
        with self.assertRaises(WorkflowError):
            await runtime.command(
                actor, self.command("execute_job", run_id=run_id, job_id="follow-up", expected_revision=revision)
            )
        self.assertEqual(len(self.http.requests), 1)

        confirmed = await self.workspace(
            "decide",
            actor="operator",
            expected_revision=revision,
            run_id=run_id,
            job_id="backup-job",
            result_revision=first["attempt"]["number"],
            item_id="job",
            verdict="completed",
        )
        self.assertEqual(confirmed["run"]["jobs"]["backup-job"]["status"], "completed")
        result = await runtime.command(
            actor,
            self.command(
                "execute_job", run_id=run_id, job_id="follow-up", expected_revision=confirmed["run"]["revision"]
            ),
        )
        self.assertEqual(result["attempt"]["status"], "succeeded", result)
        self.assertEqual(self.http.requests[-1], ("/backups", {"line": ["nightly-ok"]}))

        # The map joins exact attempts even when both jobs use the same API.
        history = await self.open_service().graph(actor, run_id)
        self.assertTrue(history["ok"], history)
        sources = next(item["sources"] for item in history["record"]["attempts"] if item["job_id"] == "follow-up")
        self.assertEqual(
            sources,
            [
                {
                    "name": "line",
                    "job_id": "backup-job",
                    "field": "label",
                    "number": 1,
                    "attempt_id": first["attempt"]["id"],
                }
            ],
        )
        self.assertNotIn("nightly-ok", json.dumps(history))
        other = await self.service.graph(self.users["admin"], run_id)
        self.assertTrue(all(a["restricted"] and not a["sources"] for a in other["record"]["attempts"]))
        self.assertFalse((await self.service.graph(self.users["outsider"], run_id))["ok"])
        self.assertEqual(len(self.http.requests), 2)

    async def start_list_handoff(self, labels=("EQ-01", "EQ-02", "EQ-03")):
        api = await self.register_backup(line_type="array")

        def select_rows(definition):
            source = definition["nodes"]["backup-job"]
            source["result_block"] = "list_confirm"
            source["api_binding"]["inputs"] = {"line": {"constant": ["L01"]}}

        run_id = await self.start_workflow(api, handoff=True, adjust=select_rows)
        self.http.payload = {"backup": {"entries": [{"label": item} for item in labels]}}
        actor, runtime = self.users["operator"], self.service.operations
        source = (await runtime.command(actor, self.execution_command(run_id)))["attempt"]
        revision = (await self.service.workspace_state(actor, run_id=run_id))["run"]["revision"]
        items = [{"id": item["id"], "selected": i != 1} for i, item in enumerate(source["result"]["items"])]
        return run_id, source, revision, items

    async def test_list_edit_and_decisions_roll_back_and_retry_together(self):
        run_id, source, revision, items = await self.start_list_handoff()
        actor = self.users["operator"]
        command = self.command(
            "confirm_list",
            run_id=run_id,
            job_id="backup-job",
            expected_revision=revision,
            attempt_id=source["id"],
            result_revision=source["number"],
            items=items,
            reason="Exclude the equipment under maintenance",
        )

        def snapshot():
            with self.service._db() as db:
                return list(db.iterdump())

        # Fail the second decision, after the amended attempt and first decision were inserted.
        with self.service._db(write=True) as db:
            db.execute(
                "CREATE TRIGGER fail_second BEFORE INSERT ON work_decisions "
                "WHEN EXISTS(SELECT 1 FROM work_decisions WHERE attempt_id=NEW.attempt_id) "
                "BEGIN SELECT RAISE(ABORT,'interrupted'); END"
            )
        before = snapshot()
        failure = await self.service.workspace_command(actor, command)
        self.assertEqual(failure["error"]["code"], "invalid_command")
        self.assertEqual(snapshot(), before)
        with self.service._db(write=True) as db:
            db.execute("DROP TRIGGER fail_second")

        result = await self.service.workspace_command(actor, command)
        self.assertTrue(result["ok"], result)
        self.assertEqual(result["run"]["jobs"]["backup-job"]["status"], "completed")
        committed = snapshot()
        retry = await self.open_service().workspace_command(actor, command)
        self.assertEqual(retry["revision"], result["revision"])
        self.assertEqual(snapshot(), committed)
        self.assertEqual(len(self.http.requests), 1)

    async def test_successor_receives_only_the_confirmed_subset_of_api_rows(self):
        run_id, source, revision, items = await self.start_list_handoff()
        actor, runtime = self.users["operator"], self.service.operations
        with self.assertRaises(WorkflowError):
            await runtime.command(
                actor, self.command("execute_job", run_id=run_id, job_id="follow-up", expected_revision=revision)
            )
        confirmed = await self.workspace(
            "confirm_list",
            actor="operator",
            run_id=run_id,
            job_id="backup-job",
            expected_revision=revision,
            attempt_id=source["id"],
            result_revision=source["number"],
            items=items,
            reason="Exclude the equipment under maintenance",
        )
        self.assertEqual(confirmed["run"]["jobs"]["backup-job"]["status"], "completed")
        result = await runtime.command(
            actor,
            self.command(
                "execute_job", run_id=run_id, job_id="follow-up", expected_revision=confirmed["run"]["revision"]
            ),
        )
        self.assertEqual(result["attempt"]["status"], "succeeded", result)
        self.assertEqual(
            self.http.requests, [("/backups", {"line": ["L01"]}), ("/backups", {"line": ["EQ-01", "EQ-03"]})]
        )

    async def test_one_of_four_confirmed_rows_survives_reopening_and_reaches_only_the_next_query(self):
        run_id, source, revision, items = await self.start_list_handoff(("EQ-01", "EQ-02", "EQ-03", "EQ-04"))
        self.assertEqual(len(items), 4)
        for index, item in enumerate(items):
            item["selected"] = index == 2
        confirmed = await self.workspace(
            "confirm_list",
            actor="operator",
            run_id=run_id,
            job_id="backup-job",
            expected_revision=revision,
            attempt_id=source["id"],
            result_revision=source["number"],
            items=items,
            reason="Only the third piece of equipment is in scope",
        )
        self.service = self.open_service()
        actor = self.users["operator"]
        reopened = (await self.service.workspace_state(actor, run_id=run_id))["run"]
        self.assertEqual(reopened["jobs"], confirmed["run"]["jobs"])
        self.assertFalse(reopened["jobs"]["backup-job"]["result_stale"])
        self.assertEqual(len(self.http.requests), 1)
        result = await self.service.operations.command(
            actor,
            self.command(
                "execute_job", run_id=run_id, job_id="follow-up", expected_revision=reopened["revision"]
            ),
        )
        self.assertEqual(result["attempt"]["status"], "succeeded", result)
        self.assertEqual(self.http.requests, [("/backups", {"line": ["L01"]}), ("/backups", {"line": ["EQ-03"]})])

    async def test_selected_api_rows_without_a_decision_are_never_forwarded(self):
        run_id, source, revision, items = await self.start_list_handoff()
        # A separate list edit can mark an included item optional. Completing
        # just the required item does not confirm the optional one for handoff.
        items[-1]["required"] = False
        edited = await self.workspace(
            "amend_items",
            actor="operator",
            run_id=run_id,
            job_id="backup-job",
            expected_revision=revision,
            result_revision=source["number"],
            items=items,
            reason="Optional row",
        )
        decided = await self.workspace(
            "decide",
            actor="operator",
            run_id=run_id,
            job_id="backup-job",
            expected_revision=edited["run"]["revision"],
            result_revision=edited["run"]["attempts"][-1]["number"],
            item_id=items[0]["id"],
            verdict="completed",
        )
        self.assertEqual(decided["run"]["jobs"]["backup-job"]["status"], "completed")
        with self.assertRaises(WorkflowError) as denied:
            await self.service.operations.command(
                self.users["operator"],
                self.command(
                    "execute_job", run_id=run_id, job_id="follow-up", expected_revision=decided["run"]["revision"]
                ),
            )
        self.assertEqual(denied.exception.code, "confirmed_result_required")
        self.assertEqual(len(self.http.requests), 1)

    async def test_reviewer_revoked_while_dispatch_is_resolving_inputs_blocks_http(self):
        api = await self.register_backup("POST")
        run_id = await self.start_workflow(api, approvals=1)
        actor, reviewer = self.users["operator"], self.users["outsider"]
        await self.workspace(
            "save_access",
            principal_kind="user",
            principal_id="outsider",
            system_id="EMS",
            factory_id="*",
            roles=["participant", "reviewer"],
        )
        runtime = self.service.operations
        prepared = await runtime.command(
            actor, self.command("request_prepare", run_id=run_id, job_id="backup-job", expected_revision=1)
        )
        request = prepared["request"]
        fields = {"external_request_id": request["id"], "expected_revision": request["revision"]}
        for action in ("request_intent", "request_approve", "request_dispatch"):
            with self.assertRaises(WorkflowError):
                await runtime.command(actor, self.command(action, **fields))
        approved = (await runtime.command(reviewer, self.command("request_approve", **fields)))["request"]
        fields["expected_revision"] = approved["revision"]
        intent = await runtime.command(actor, self.command("request_intent", **fields))
        original = self.service._work_resolve_job_options

        async def revoke(*args, **kwargs):
            result = await original(*args, **kwargs)
            with self.service._db(write=True) as db:
                db.execute("UPDATE work_access SET active=0, revision=revision+1 WHERE principal_id='outsider'")
            return result

        with patch.object(self.service, "_work_resolve_job_options", revoke):
            with self.assertRaises(WorkflowError):
                await runtime.command(
                    actor, self.command("request_dispatch", intent_token=intent["intent_token"], **fields)
                )
        self.assertEqual(self.http.requests, [])
        with self.service._db() as db:
            self.assertEqual(db.execute("SELECT consumed FROM work_request_intents").fetchone()[0], 0)

    async def test_existing_publication_starts_new_run_with_version_pinned_before_edit(self):
        api = await self.register_backup()
        run_id = await self.start_workflow(api)
        actor = self.users["operator"]
        revised = await self.service.operations.command(
            self.users["admin"],
            self.command(
                "api_save", api={**api, "url": self.base_url + "/new-endpoint"}, expected_revision=api["revision"]
            ),
        )
        self.assertEqual(revised["api"]["version"], 2)
        state = await self.service.workspace_state(actor, run_id=run_id)
        workflow_id = state["run"]["workflow_id"]
        self.service = self.open_service()
        old = await self.service.operations.command(actor, self.execution_command(run_id))
        self.assertEqual(old["attempt"]["status"], "succeeded", old)
        self.assertEqual(old["attempt"]["snapshot"]["tool_reference"]["version"], 1)
        state = await self.service.workspace_state(actor, run_id=run_id)
        await self.workspace(
            "cancel_run",
            actor="operator",
            run_id=run_id,
            expected_revision=state["run"]["revision"],
            reason="test complete",
        )
        details = await self.service.workspace_state(self.users["admin"], workflow_id=workflow_id)
        new = await self.workspace(
            "start_run",
            actor="operator",
            workflow_id=workflow_id,
            expected_revision=details["workflow"]["revision"],
            inputs={},
        )
        result = await self.service.operations.command(actor, self.execution_command(new["run_id"]))
        self.assertEqual(result["attempt"]["snapshot"]["tool_reference"]["version"], 1)
        self.assertEqual(result["attempt"]["status"], "succeeded", result)
        self.assertEqual([path for path, _ in self.http.requests], ["/backups", "/backups"])

    async def test_current_api_group_revoked_in_flight_hides_result_and_history(self):
        api = await self.register_backup()
        run_id = await self.start_workflow(api)
        actor, runtime = self.users["operator"], self.service.operations

        module = api_http
        invoke = module.invoke_http

        async def revoke_after_response(*args, **kwargs):
            response = await invoke(*args, **kwargs)
            await runtime.command(
                self.users["admin"],
                self.command("api_save", api={**api, "group_ids": ["restricted"]}, expected_revision=1),
            )
            return response

        with patch.object(module, "invoke_http", revoke_after_response), self.assertRaises(WorkflowError):
            await runtime.command(actor, self.execution_command(run_id))
        self.assertEqual(len(self.http.requests), 1)
        with self.service._db() as db:
            attempt = db.execute("SELECT status,result FROM work_attempts").fetchone()
            self.assertEqual(attempt["status"], "unknown")
            self.assertNotIn("nightly-ok", attempt["result"])
        history = await self.history(run_id)
        self.assertIsNone(history[0]["result"])
        self.assertNotIn("nightly-ok", json.dumps(history))

    async def test_dispatch_discards_read_after_an_input_changes_to_an_equal_looking_value(self):
        # Python treats [1] and [True] as equal. A result read with [1] must not be kept for [True].
        api = await self.register_backup(line_type="array")

        def typed_list(definition):
            job = definition["nodes"]["backup-job"]
            job["inputs"] = [{"id": "lines", "name": "Lines", "type": "list", "scope": "run", "required": True}]
            job["api_binding"]["inputs"] = {"line": {"input": "lines"}}

        run_id = await self.start_workflow(api, adjust=typed_list)
        actor, runtime = self.users["operator"], self.service.operations
        saved = await self.workspace(
            "save_inputs", actor="operator", run_id=run_id, expected_revision=1, inputs={"lines": [1]}
        )
        module = api_http
        invoke = module.invoke_http

        async def retype_after_response(*args, **kwargs):
            response = await invoke(*args, **kwargs)
            state = await self.service.workspace_state(actor, run_id=run_id)
            await self.workspace(
                "save_inputs",
                actor="operator",
                run_id=run_id,
                expected_revision=state["run"]["revision"],
                inputs={"lines": [True]},
            )
            return response

        with patch.object(module, "invoke_http", retype_after_response):
            result = await runtime.command(
                actor,
                self.command(
                    "execute_job", run_id=run_id, job_id="backup-job", expected_revision=saved["revision"]
                ),
            )
        self.assertEqual(self.http.requests, [("/backups", {"line": ["1"]})])
        self.assertEqual(result["attempt"]["status"], "unknown", result)
        self.assertEqual(result["attempt"]["result"]["error"]["code"], "result_source_changed")
        self.assertNotIn("nightly-ok", json.dumps(result["attempt"]["result"]))

    async def test_dispatch_discards_read_after_a_declared_prerequisite_is_reopened(self):
        api = await self.register_backup()
        run_id = await self.start_workflow(api, handoff=True, map_previous=False)
        actor, runtime = self.users["operator"], self.service.operations
        first = await runtime.command(actor, self.execution_command(run_id))
        state = await self.service.workspace_state(actor, run_id=run_id)
        confirmed = await self.workspace(
            "decide",
            actor="operator",
            run_id=run_id,
            job_id="backup-job",
            expected_revision=state["run"]["revision"],
            result_revision=first["attempt"]["number"],
            item_id="job",
            verdict="completed",
        )
        module = api_http
        invoke = module.invoke_http

        async def reopen_after_response(*args, **kwargs):
            response = await invoke(*args, **kwargs)
            state = await self.service.workspace_state(actor, run_id=run_id)
            original = self.command(
                "execute_job", run_id=run_id, job_id="backup-job", expected_revision=state["run"]["revision"]
            )
            with patch.object(module, "invoke_http", invoke):
                await runtime.command(actor, original)
            return response

        with patch.object(module, "invoke_http", reopen_after_response):
            result = await runtime.command(
                actor,
                self.command(
                    "execute_job",
                    run_id=run_id,
                    job_id="follow-up",
                    expected_revision=confirmed["run"]["revision"],
                ),
            )
        self.assertEqual(result["attempt"]["status"], "unknown")
        self.assertEqual(result["attempt"]["result"]["error"]["code"], "result_source_changed")
        self.assertNotIn("nightly-ok", json.dumps(result["attempt"]["result"]))

    @staticmethod
    def chain(definition):
        nodes = definition["nodes"]
        source = nodes["backup-job"]
        a = source.pop("api_binding")
        a.update(id="initial", filters=[{"field": "label", "op": "contains", "value": "OK"}])
        b = {
            **a,
            "id": "again",
            "inputs": {
                "line": {
                    "result": {
                        "job_id": "backup-job",
                        "connection_id": "initial",
                        "field": "label",
                        "mode": "each",
                    }
                }
            },
            "filters": [],
        }
        source.update(
            api_connections=[a, b],
            confirmation_notes="교대 근무자가 이력을 검토합니다.",
            confirmation_note_required=True,
        )
        if "follow-up" in nodes:
            n = nodes["follow-up"]
            n.pop("api_binding")
            n.update(api_connections=[{**b, "id": "third"}], human_confirmation=False)

    async def test_connections_real_http_stop_confirm_resume_and_evidence(self):
        api = await self.register_backup()
        self.http.payload = {"backup": {"entries": [{"label": v} for v in ("ok-1", "hold", "ok-3")]}}
        run_id = await self.start_workflow(api, handoff=True, adjust=self.chain)
        operator = self.users["operator"]
        body = self.execution_command(run_id)
        outcome = await self.service.operations.command(operator, body)
        self.assertTrue(outcome["ok"], outcome)
        result = outcome["attempt"]["result"]
        self.assertEqual([v["count"] for v in result["connections"]], [2, 6])
        self.assertEqual(result["call_count"], 3)
        self.assertEqual([q["line"][0] for _, q in self.http.requests], ["Line A/2", "ok-1", "ok-3"])
        self.assertEqual(result["connections"][1]["requests"][1]["source_rows"], {"line": ["1.1.row-3"]})
        replay = await self.service.operations.command(operator, body)
        self.assertEqual(replay["attempt"]["id"], outcome["attempt"]["id"])
        run = (await self.open_service().workspace_state(operator, run_id=run_id))["run"]
        self.assertEqual(run["jobs"]["backup-job"]["status"], "waiting_confirmation")
        self.assertEqual(run["attempts"][0]["result"], result)
        with self.assertRaises(WorkflowError):
            await self.service.operations.command(
                operator,
                self.command("execute_job", run_id=run_id, job_id="follow-up", expected_revision=run["revision"]),
            )
        self.assertEqual(len(self.http.requests), 3)
        verdict = dict(
            run_id=run_id,
            job_id="backup-job",
            attempt_id=outcome["attempt"]["id"],
            result_revision=1,
            expected_revision=run["revision"],
            verdict="completed",
        )
        invalid = await self.service.workspace_command(operator, self.command("decide", note="   ", **verdict))
        self.assertFalse(invalid["ok"])
        saved = await self.workspace("decide", actor="operator", note="확인 완료", **verdict)
        follow = await self.service.operations.command(
            operator,
            self.command(
                "execute_job", run_id=run_id, job_id="follow-up", expected_revision=saved["run"]["revision"]
            ),
        )
        self.assertTrue(follow["ok"], follow)
        self.assertEqual([q["line"][0] for _, q in self.http.requests[3:]], ["ok-1", "ok-3"])
        final = (await self.service.workspace_state(operator, run_id=run_id))["run"]
        self.assertEqual(final["jobs"]["follow-up"]["status"], "completed")
        origin = next(iter(follow["attempt"]["snapshot"]["argument_sources"].values()))
        self.assertEqual(
            (origin["connection_id"], origin["target_id"], origin["attempt_id"]),
            ("initial", "third", outcome["attempt"]["id"]),
        )
        graph = await self.service.graph(operator, run_id)
        published = graph["record"]["stages"][0]["jobs"]
        self.assertEqual(len(published[0]["connections"]), 2)
        self.assertEqual(published[0]["connections"][1]["inputs"][0]["connection_id"], "initial")
        self.assertEqual(graph["record"]["attempts"][-1]["sources"][0]["attempt_id"], outcome["attempt"]["id"])
        self.assertNotIn("ok-1", json.dumps(graph))
        config = {api["service_id"]: {"base_url": self.base_url, "actor_ids": ["admin"]}}
        with patch.dict(os.environ, {"EES_WORK_API_SERVICES": json.dumps(config)}):
            restricted = await self.history(run_id)
            self.assertTrue(all(not a["result"] for a in restricted))
            graph = await self.service.graph(operator, run_id)
            self.assertTrue(all(not a["sources"] and a["restricted"] for a in graph["record"]["attempts"]))

    async def test_connections_empty_result_does_not_call_the_dependent_api(self):
        api = await self.register_backup()
        self.http.payload = {"backup": {"entries": []}}
        run_id = await self.start_workflow(api, adjust=self.chain)
        outcome = await self.service.operations.command(self.users["operator"], self.execution_command(run_id))
        self.assertTrue(outcome["ok"], outcome)
        result = outcome["attempt"]["result"]
        self.assertEqual(result["call_count"], 1)
        self.assertEqual([c["status"] for c in result["connections"]], ["succeeded", "skipped"])
        self.assertEqual(result["completeness"], "empty")
        self.assertEqual(len(self.http.requests), 1)

    async def test_connections_partial_result_stops_before_another_call(self):
        api = await self.register_backup()
        self.http.payload["has_more"] = True
        run_id = await self.start_workflow(api, adjust=self.chain)
        result = await self.service.operations.command(self.users["operator"], self.execution_command(run_id))
        self.assertFalse(result["ok"], result)
        self.assertEqual(len(self.http.requests), 1)
        self.assertEqual(result["attempt"]["result"]["error"]["code"], "api_incomplete")

    async def check_excluded_gate(self, order, *, use_result=False):
        api = await self.register_backup()
        factory = await self.workspace("save_factory", system_id="EMS", name="1공장", attributes={"line": "A"})

        def adjust(definition):
            self.chain(definition)
            definition.update(execution_scope="factory", job_order=order)
            nodes = definition["nodes"]
            nodes["backup-job"]["condition"] = {"field": "line", "op": "eq", "value": "B"}
            nodes["follow-up"]["deps"] = []
            if not use_result:
                nodes["follow-up"]["api_connections"][0]["inputs"] = {"line": {"constant": "A"}}

        run_id = await self.start_workflow(api, handoff=True, adjust=adjust, factory_id=factory["factory_id"])
        actor = self.users["operator"]
        run = (await self.service.workspace_state(actor, run_id=run_id))["run"]
        self.assertEqual(run["jobs"]["backup-job"]["status"], "excluded")
        execute = self.command(
            "execute_job", run_id=run_id, job_id="follow-up", expected_revision=run["revision"]
        )
        if use_result:
            with self.assertRaises(WorkflowError) as blocked:
                await self.service.operations.command(actor, execute)
            self.assertEqual(blocked.exception.code, "confirmed_result_required")
            self.assertEqual(self.http.requests, [])
            return
        response = await self.service.operations.command(actor, execute)
        self.assertTrue(response["ok"], response)
        self.assertEqual(self.http.requests, [("/backups", {"line": ["A"]})])
        reloaded = (await self.open_service().workspace_state(actor, run_id=run_id))["run"]
        self.assertEqual(reloaded["jobs"]["follow-up"]["status"], "completed")
        self.assertFalse(reloaded["jobs"]["follow-up"]["result_stale"])
        graph = await self.service.graph(actor, run_id)
        self.assertEqual(graph["record"]["stages"][0]["jobs"][1]["deps"], [])

    async def test_sequential_omits_factory_excluded_job(self):
        await self.check_excluded_gate("sequential")

    async def test_dependencies_omit_factory_excluded_confirmation(self):
        await self.check_excluded_gate("dependencies")

    async def test_excluded_result_is_still_required_when_order_supplied_the_edge(self):
        await self.check_excluded_gate("sequential", use_result=True)

    async def test_later_input_error_retains_completed_call_and_replays_without_dispatch(self):
        api = await self.register_backup()
        rows = [{"label": "ok-1"}, {"label": "ok-2"}]
        self.http.payload = {"backup": {"entries": rows}}

        def adjust(definition):
            self.chain(definition)
            links = definition["nodes"]["backup-job"]["api_connections"]
            links[1]["inputs"]["line"]["result"]["mode"] = "one"

        run_id = await self.start_workflow(api, adjust=adjust)
        execute = self.execution_command(run_id)
        actor = self.users["operator"]
        outcome = await self.service.operations.command(actor, execute)
        self.assertFalse(outcome["ok"])
        attempt = outcome["attempt"]
        result = attempt["result"]
        self.assertEqual(result["error"]["code"], "api_result_cardinality")
        self.assertEqual(attempt["status"], "failed")
        self.assertEqual((result["count"], result["call_count"], result["completeness"]), (2, 1, "unknown"))
        first, second = result["connections"]
        self.assertEqual(first["status"], "succeeded")
        self.assertEqual(first["requests"][0]["values"], {"line": "Line A/2"})
        self.assertEqual([entry["row"] for entry in first["items"]], rows)
        self.assertEqual((second["status"], second["requests"]), ("failed", []))
        self.assertEqual((await self.history(run_id, self.open_service()))[0]["result"], result)
        replay = await self.service.operations.command(actor, execute)
        self.assertEqual(replay["attempt"]["id"], attempt["id"])
        self.assertEqual(replay["attempt"]["result"], result)
        self.assertEqual(self.http.requests, [("/backups", {"line": ["Line A/2"]})])
