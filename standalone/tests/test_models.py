"""A loopback chat-completions service exercises the optional model connection without internet access."""

import json
import secrets
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from uuid import uuid4

import pytest

from ees.engine.authoring import WorkflowError
from ees.install import install
from ees.models import Models
from ees.service import Work
from ees.storage import SetupError

pytestmark = pytest.mark.anyio


@contextmanager
def model_gateway(monkeypatch):
    token = secrets.token_urlsafe(18)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            self.server.seen.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            assert self.path == "/v1/chat/completions"
            assert self.headers["Authorization"] == "Bearer " + token
            reply = {"choices": [{"message": {"role": "assistant", "content": self.server.response}}]}
            body = json.dumps(reply).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        server.seen = []
        server.response = json.dumps({"proposal": "확인한 지그의 보전 내역을 검토해 주세요."})
        monkeypatch.setenv("EES_LLM_ENDPOINT", f"http://127.0.0.1:{server.server_port}/v1/chat/completions")
        monkeypatch.setenv("EES_LLM_MODEL", "inspection-test")
        monkeypatch.setenv("EES_LLM_ACTORS", "*")
        monkeypatch.setenv("EES_LLM_API_KEY", token)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server, token
        finally:
            server.shutdown()
            thread.join(timeout=2)


async def test_model_is_optional_and_access_is_explicit(monkeypatch):
    assert not await Models().available({"id": "alex"})
    monkeypatch.setenv("EES_LLM_ENDPOINT", "http://models.example/v1/chat/completions")
    monkeypatch.setenv("EES_LLM_MODEL", "example")
    monkeypatch.setenv("EES_LLM_ACTORS", "*")
    with pytest.raises(SetupError):
        Models()
    with model_gateway(monkeypatch) as (server, token):
        monkeypatch.setenv("EES_LLM_ACTORS", "alex")
        models = Models()
        assert await models.available({"id": "alex"})
        assert not await models.available({"id": "elsewhere"})
        with pytest.raises(WorkflowError):
            await models.resolve({"id": "elsewhere"}, "inspection-test")
        with pytest.raises(WorkflowError):
            await models.resolve({"id": "alex"}, "another-model")
        assert not server.seen
        for response in ("not JSON", json.dumps({"proposal": token}), "[]", '{"proposal":""}'):
            server.response = response
            with pytest.raises(WorkflowError, match="모델|AI"):
                await models.propose(
                    {"id": "alex"},
                    "inspection-test",
                    {"kind": "report", "context_id": "1", "target_id": "j", "revision": 1},
                    "검토",
                )


async def test_real_job_stores_a_reviewable_proposal_and_no_key(monkeypatch, tmp_path):
    email, password = "review@example.test", secrets.token_urlsafe(22)
    data = tmp_path / "copy"
    install(data, email, password)
    with model_gateway(monkeypatch) as (server, token):
        work = Work(data)
        actor = work.accounts.session(work.accounts.login(email, password, "test"))

        async def change(action, revision, **extra):
            outcome = await work.workspace_command(
                actor, {"action": action, "expected_revision": revision, "request_id": uuid4().hex, **extra}
            )
            assert outcome.get("ok"), outcome.get("error")
            return outcome

        created = (await change("create_workflow", 0, name="점검 검토", system_id="EMS"))["workflow"]
        draft = created["draft"]
        root = next(iter(draft["nodes"]))
        draft["nodes"][root]["children"] = ["review"]
        draft["nodes"]["review"] = {
            "id": "review",
            "type": "t",
            "name": "검토",
            "parent": root,
            "deps": [],
            "children": ["summary"],
        }
        draft["nodes"]["summary"] = {
            "id": "summary",
            "type": "j",
            "parent": "review",
            "name": "보고서 초안",
            "instructions": "입력에 근거해 작성해 주세요.",
            "mode": "ai",
            "human_confirmation": True,
            "result_block": "ai_review",
            "children": [],
            "deps": [],
        }
        await change("save_draft", 1, workflow_id=created["id"], definition=draft)
        await change("publish_workflow", 2, workflow_id=created["id"])
        run_id = (await change("start_run", 3, workflow_id=created["id"], inputs={}))["run_id"]
        assert not server.seen
        run = (await work.workspace_state(actor, run_id=run_id))["run"]
        command = {
            "action": "execute_job",
            "model_id": "inspection-test",
            "run_id": run_id,
            "job_id": "summary",
            "expected_revision": run["revision"],
            "request_id": uuid4().hex,
        }
        outcome = await work.operations.command(actor, command)
        assert outcome["ok"], outcome
        assert len(server.seen) == 1 and token not in json.dumps(server.seen)
        assert server.seen[0]["model"] == "inspection-test"
        assert (await work.operations.command(actor, command))["attempt"]["id"] == outcome["attempt"]["id"]
        assert len(server.seen) == 1
        saved = (await work.workspace_state(actor, run_id=run_id))["run"]
        attempt = saved["attempts"][0]
        result = attempt["result"]
        assert result["is_proposal"] and not result["saved_decision"] and not result["sent"]
        assert saved["jobs"]["summary"]["status"] == "waiting_confirmation"
        await change(
            "save_review_draft",
            saved["revision"],
            run_id=run_id,
            job_id="summary",
            text="사람이 수정한 검토 본문",
            attempt_id=attempt["id"],
            result_revision=attempt["number"],
            review_revision=0,
        )
        with work._db() as db:
            assert db.execute("SELECT text FROM work_review_revisions").fetchone()[0] == "사람이 수정한 검토 본문"
            assert db.execute("SELECT COUNT(*) FROM work_decisions").fetchone()[0] == 0
            assert token not in "\n".join(db.iterdump())
        reopened = (await Work(data).workspace_state(actor, run_id=run_id))["run"]
        assert reopened["attempts"][0]["result"] == result
