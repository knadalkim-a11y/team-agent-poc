# 수정 전 AI 초안으로 판정을 요청하면?

[README로 돌아가기](../README.md#ai-review) · [모델 설정](../standalone/README.md#선택-사항인-ai-검토) · [기존 연동 시험](../standalone/tests/test_models.py)

## 검증 범위

설비 점검 사례를 이용해 독립 실행판의 초안 저장과 판정 처리를 시험했다. 91번 HTML 데모와 별도로 실행한 합성 사례다. 로컬 HTTP 서버가 정해 둔 문장을 돌려주고 코드가 검토자의 수정과 판정 요청을 재현한다. 실제 모델의 답변 품질, 사람의 판단 능력, 현장 효과는 측정하지 않았다.

| 단계 | 시험에 사용한 내용 |
| --- | --- |
| 작업 지시 | E104 조치 안내는 센서 연결 확인입니다. 현장 작업 기록은 없습니다. 인계문을 작성하세요. |
| 고정 응답 | 센서 연결을 확인했습니다. |
| 수정 이유 | 지침만 있고 실제 점검을 마쳤다는 근거가 없다. |
| 수정한 인계문 | 센서 연결 확인이 필요합니다. 현장 확인 전입니다. |
| 최종 판정 | 조치 필요 (`action_required`) |

## 관찰한 결과

| 확인 항목 | 결과 |
| --- | --- |
| 같은 요청 ID로 실행을 두 번 요청 | 모의 서버에 전달된 요청 1회, 같은 시도 ID 반환 |
| 응답 직후 | 검토 대기, 발송과 판정 저장 모두 없음 |
| 검토자 수정본 1 저장 | 수정본 1건, 판정 0건 |
| 원문 버전 0을 지정해 판정 요청 | `revision_conflict` 반환, 판정 0건 |
| 수정본 1을 지정해 판정한 뒤 다시 열기 | 판정 1건, 초안과 수정본 모두 보존 |

실제 모델을 평가할 때는 같은 근거로 여러 건을 생성해 근거 없는 완료 주장, 필수 항목 누락, 수정이 필요한 문장을 건별로 확인해야 한다. 이 시험은 잘못된 문장을 자동으로 판별하는 기능을 검증하지 않는다.

## 재현 방법

기준 소스는 [f71e55f](https://github.com/knadalkim-a11y/team-agent-poc/commit/f71e55f9fee5c38e64f7d2e2443aa1806b167b54)다. 저장소 루트에서 독립 실행판 [개발 환경](../standalone/README.md#개발과-검증)을 준비한다. 아래 명령은 Bash를 기준으로 한다.

```bash
cd standalone
python -m pip install -r requirements-dev.txt
```

아래 블록을 같은 셸에서 실행한다. 임시 디렉터리와 임의의 로컬 포트를 사용하며 모델 키와 운영 데이터가 필요 없다. 설정을 바꾸는 범위는 이 Python 프로세스 안으로 한정된다.

```bash
python - <<'PY'
"""Reproduce the E104 review with a fixed, deliberately inaccurate reply."""

import asyncio
import json
import os
import secrets
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import pytest

from ees.install import install
from ees.service import Work
from tests.test_models import model_gateway


async def exercise(folder, gateway):
    wrong = "센서 연결을 확인했습니다."
    corrected = "센서 연결 확인이 필요합니다. 현장 확인 전입니다."
    gateway.response = json.dumps({"proposal": wrong})
    user = "review@example.test"
    password = secrets.token_urlsafe(24)
    install(folder, user, password)
    work = Work(folder)
    actor = work.accounts.session(work.accounts.login(user, password, "test"))

    async def command(action, revision, **fields):
        body = dict(action=action, expected_revision=revision, request_id=uuid4().hex, **fields)
        return await work.workspace_command(actor, body)

    async def change(*args, **kwargs):
        response = await command(*args, **kwargs)
        assert response["ok"], response.get("error")
        return response

    proc = (await change("create_workflow", 0, name="점검 검토", system_id="EMS"))["workflow"]
    draft = proc["draft"]
    root = next(iter(draft["nodes"]))
    draft["nodes"][root]["children"] = ["review"]
    draft["nodes"]["review"] = dict(
        id="review", type="t", name="검토", parent=root, deps=[], children=["summary"]
    )
    draft["nodes"]["summary"] = dict(
        id="summary",
        type="j",
        name="보고서 초안",
        parent="review",
        instructions="E104 조치 안내는 센서 연결 확인입니다. 현장 작업 기록은 없습니다. 인계문을 작성하세요.",
        mode="ai",
        human_confirmation=True,
        result_block="ai_review",
        deps=[],
        children=[],
    )
    await change("save_draft", 1, workflow_id=proc["id"], definition=draft)
    await change("publish_workflow", 2, workflow_id=proc["id"])
    run_id = (await change("start_run", 3, workflow_id=proc["id"], inputs={}))["run_id"]

    async def read():
        return (await work.workspace_state(actor, run_id=run_id))["run"]

    req = dict(
        action="execute_job",
        run_id=run_id,
        job_id="summary",
        expected_revision=(await read())["revision"],
        request_id=uuid4().hex,
        model_id="inspection-test",
    )
    first = await work.operations.command(actor, req)
    replay = await work.operations.command(actor, req)
    assert first["ok"] and first["attempt"]["id"] == replay["attempt"]["id"]
    assert len(gateway.seen) == 1
    payload = json.loads(gateway.seen[0]["messages"][-1]["content"])
    assert "E104" in payload["instructions"] and "현장 작업 기록은 없습니다." in payload["instructions"]
    assert gateway.seen[0]["model"] == "inspection-test"
    state = await read()
    attempt = state["attempts"][0]
    original = attempt["result"]
    assert original["proposal"] == wrong and original["is_proposal"]
    assert not original["sent"] and not original["saved_decision"]
    assert state["jobs"]["summary"]["status"] == "waiting_confirmation"
    ref = dict(run_id=run_id, job_id="summary", attempt_id=attempt["id"], result_revision=attempt["number"])
    await change("save_review_draft", state["revision"], **ref, review_revision=0, text=corrected)
    with work._db() as db:
        assert db.execute("SELECT COUNT(*) FROM work_decisions").fetchone()[0] == 0
        assert db.execute("SELECT text FROM work_review_revisions").fetchone()[0] == corrected

    revision = (await read())["revision"]
    old = await command("decide", revision, **ref, review_revision=0, verdict="action_required", note="확인 필요")
    assert not old["ok"] and old["error"]["code"] == "revision_conflict", old.get("error")
    with work._db() as db:
        assert db.execute("SELECT COUNT(*) FROM work_decisions").fetchone()[0] == 0
    await change(
        "decide", revision, **ref, review_revision=1, verdict="action_required", note="현장 점검 담당자 확인 필요"
    )
    reopened = Work(folder)
    current = (await reopened.workspace_state(actor, run_id=run_id))["run"]
    assert current["attempts"][0]["result"]["proposal"] == wrong
    with reopened._db() as db:
        decisions = db.execute("SELECT verdict FROM work_decisions").fetchall()
        assert [r[0] for r in decisions] == ["action_required"]
        last = db.execute("SELECT text FROM work_review_revisions ORDER BY revision DESC").fetchone()
        assert last[0] == corrected
    print("PASS · 모의 요청 1회 / 자동 판정 0건 / 이전 판정 요청 거부 / 최신 판정 1건 / 원문·수정본 보존")


if __name__ == "__main__":
    with TemporaryDirectory() as tmp, pytest.MonkeyPatch.context() as patch:
        for key in list(os.environ):
            if key.startswith(("EES_LLM_", "EES_WORK_API_", "EES_PUBLIC_ORIGIN")):
                patch.delenv(key)
        with model_gateway(patch) as (gateway, _):
            asyncio.run(exercise(Path(tmp) / "test-data", gateway))
PY
```

성공하면 다음 한 줄이 표시된다.

```text
PASS · 모의 요청 1회 / 자동 판정 0건 / 이전 판정 요청 거부 / 최신 판정 1건 / 원문·수정본 보존
```
