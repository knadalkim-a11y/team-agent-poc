# 업무 그래프 관점에서 본 현재 구현

2026-12-15 · [기준 main 61578dd0de67](https://github.com/knadalkim-a11y/team-agent-poc/commit/61578dd0de67f4e88cbef28d6ad4241bf175e105) · [설계 결정](../docs/specs/workflow-knowledge.md#graph-contract) · [검증 기준 WG-01~07](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-graph)

**개별 업무를 추적할 기반은 갖춰져 있다.** 게시된 작업이 쓸 API와 입력 출처를 찾을 수 있고, 실제 회차에서는 수신 작업이 어느 시도의 결과를 썼는지 추적할 수 있다. **여러 업무를 한 장에 합치려면 관계의 종류와 버전을 보존하는 공통 조회가 먼저 필요하다.** 같은 API를 쓴다는 이유로 두 업무를 이어 그리면 실제로 없었던 데이터 흐름이 생긴다.

## 영역별 판정

| 영역 | 현재 확인한 근거 | 남은 차이와 영향 |
|---|---|---|
| 절차 등록·게시 · 기반 있음 | [정의와 저장](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/ees_workflow_workspace.py)의 `work_versions`, `work_runs.snapshot`, `_work_prerequisite_jobs`. 소속·표시 순서와 선행 관계를 분리할 수 있다. | 게시 여부만으로 실행 가능성을 알 수 없다. 단계가 반복 합류하면 같은 선행 경로를 여러 번 검사한다. |
| 도구·필드 · 부분 충족 | [명세 조회](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/ees_workflow_api_catalog.py)의 `resolve`와 [작업 연결](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/ees_workflow_api_binding.py)의 `binding_errors`, `api_uses`가 버전·접근 범위·직접 입력을 다룬다. | 사용처 목록은 판별에 필요한 게시 버전·해시가 빠져 있다. 위임 예약도 활성 여부를 별도로 봐야 한다. 옛 공용 도구의 `execution.calls` 집계는 [ST-OPEN-5](../docs/legacy/shared-tools.md)로 남아 있다. |
| 실행·판정 · 기반 있음 | [실행 엔진](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/ees_workflow_operations.py)의 `_api_arguments`가 원천 시도와 입력을 기록한다. 작업별 현재 시도, 이전 시도, 사람 판정을 따로 읽을 수 있다. | 입력 채택만으로 전송·접수·처리 성공을 입증할 수 없다. 같은 값 여러 건의 원본 행과 수신 위치 간 대응은 당시 선택 순서로 재구성한다. |
| 절차·도구·업무 화면 · 부분 충족 | [절차 편집](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/ui/ees-work-designer.js), [도구 사용처](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/ui/ees-work-api-catalog.js), [업무 상세](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/ui/ees-work-view.js)에서 개별 작업과 전달 근거를 탐색한다. [48·50번 제품 검증](flow-50-product-20261215.md)에 40단계 탐색과 실제 입력 비교가 있다. | `workRunLinks`는 겹친 관계를 화면에서 합쳐 보인다. `workFlowReceipt`는 해시 유무와 출처·값·순서를 대조하지만 해시를 다시 계산하지 않는다. 화면에 그린 선을 관계의 원본으로 쓰면 근거가 사라진다. |
| 전체 업무 지도·현황 · 미구현 | 하나의 업무 안에서 진행 상태를 확인할 수 있고 API별로 사용처를 찾을 수 있다. [현황 27·28번](../docs/STATUS.md#delivery-plan)은 시안이다. | 여러 업무의 연결·영향 범위를 함께 조회하는 기능은 없다. 절차별 집계, 직접 소비처, 실행 이력의 단위와 열람 범위를 따로 정해야 한다. |
| 온톨로지·AI · 계획 | [기존 점검](workflow-knowledge-20261214.md)에서 수행 안내와 명세를 개념 추출의 근거로 확인했다. [대화용 도구 요약](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/ees_workflow_native.py)의 `chat_api_summary`는 허용된 도구의 설명을 제공한다. | 대화용 요약에는 API ID·버전이 없다. 공통 개념 ID, 범위별 별칭, 후보의 검토 근거와 원본 버전을 연결하는 기능은 아직 없다. |

## 합성 사례로 대조한 세 가지 위험

### 1. 작업 30개에서 선행 순환 검사 131,038회

[정의 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/ees_workflow_workspace.py)의 `definition_check`는 명시된 참조와 상속을 펼친 작업 그래프에서 각각 순환을 찾는다. 두 재귀 함수 모두 현재 경로만 기억한다. 앞 단계의 두 작업이 공유하는 선행 작업을 경로마다 다시 방문한다.

| 구성 | 전체 노드 | 작업 | 단계 간 직접 조건 | 펼친 작업 간 조건 | `effective_cycle` 호출 |
|---|---:|---:|---:|---:|---:|
| 독립 40단계 × 5작업 | 241 | 200 | 0 | 0 | 200 |
| 직전 단계에 의존하는 4단계 × 2작업 | 13 | 8 | 3 | 12 | 52 |
| 8단계 × 2작업 | 25 | 16 | 7 | 28 | 1,004 |
| 12단계 × 2작업 | 37 | 24 | 11 | 44 | 16,356 |
| 15단계 × 2작업 | 46 | 30 | 14 | 56 | 131,038 |

전체 노드는 절차 1개와 단계·작업의 합이다. 현재 상한은 전체 250개다. 표의 숫자는 한 번의 정의 검사 중 함수에 진입한 횟수다. 업무 실행 횟수나 운영 지연 시간과는 무관하다. 정상 5건을 모두 허용했고, 연결된 네 사례에서 첫 작업에 마지막 단계의 작업을 선행 조건으로 넣으면 모두 순환으로 거부했다. Python `graphlib.TopologicalSorter`의 판정과 일치했다.

**우선 개선** · 명시한 조건과 상속을 펼친 조건의 오류 안내를 각각 유지한다. 각 그래프에서 방문 전·방문 중·완료를 구분하거나 위상 정렬을 써서 순환 검사 비용을 정점과 간선 수의 합에 비례하도록 줄인다. 조건을 펼치는 비용은 별도로 측정한다. 이후 하위 영향 조회인 `_work_dependent_ids`도 같은 인접 관계의 역방향을 재사용할 수 있는지 본다.

<details>
<summary>저장소 루트에서 호출 수를 재현하는 최소 예시</summary>

```python
import sys
from tests.test_ees_work_workspace import workspace as ws

for count, width, linked in [(40, 5, False), (4, 2, True), (8, 2, True),
                             (12, 2, True), (15, 2, True)]:
    nodes = {"root": dict(type="p", id="root", name="점검", children=[])}
    for i in range(count):
        stage = f"s{i}"
        jobs = [f"j{i}_{j}" for j in range(width)]
        nodes["root"]["children"].append(stage)
        nodes[stage] = dict(type="t", parent="root", id=stage, name="확인",
                            children=jobs, deps=[f"s{i-1}"] if linked and i else [])
        for job in jobs:
            nodes[job] = dict(type="j", parent=stage, id=job, name="점검",
                              mode="human", children=[], deps=[], result_block="human_confirm")
    calls = 0
    def watch(frame, event, arg):
        global calls
        code = frame.f_code
        if event == "call" and code.co_filename == ws.__file__ and code.co_name == "effective_cycle":
            calls += 1
    sys.setprofile(watch)
    try:
        errors, _ = ws.definition_check(dict(id="test", name="점검", system_id="EMS", nodes=nodes))
    finally:
        sys.setprofile(None)
    assert not errors, errors
    print(count, width, calls)
```

</details>

### 2. 같은 API의 게시 사용처 2곳, 결과 입력 연결 1건

[작업 연결 시험](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_api_binding.py)의 `WorkflowApiBindingTests.prepare`로 절차 A를 게시하고 회차를 열었다. B는 같은 작업 ID와 같은 조회 API 1판을 사용하되 후속 작업에 선행 조건만 둔 수동 절차로 게시했다. 관리자 권한으로 `api_detail.uses`를 확인했다.

| 확인 시점 | 결과 |
|---|---|
| 두 절차 게시 직후 | 초안 포함 4건, 게시본 2건. 두 게시본의 원천 작업 ID가 모두 `lookup`이었다. A에만 `dependent_inputs` 1건이 있었다. 두 절차 사이의 직접 값 전달은 0건이었다. |
| A의 안내를 수정해 재게시 | 절차 수정 번호 3, 게시 2판, API 1판. 조회 응답의 `revision=3`, `version=1`만으로 게시 2판을 식별할 수 없었다. 이미 열린 회차는 1판과 원래 연결을 유지했다. |
| B 게시 해제 | 초안 포함 3건, 게시본 1건. B 초안은 남았다. |

**지도에 미치는 영향** · 현재 사용처 조회는 API마다 정의를 순회하며 일부 출처는 표시명으로 요약한다. 현재 게시본을 기준으로 작업·입출력의 식별자를 먼저 얻고, 업무별·도구별 조회가 같은 관계를 읽게 한다. 게시본을 하나 고른 뒤 결과 필드에서 수신 입력까지 갔다가 원래 작업으로 돌아오는 것이 첫 검증 범위다.

### 3. 작업 시도 5건, 로컬 HTTP 요청 3건

[명세 실행 시험](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_api_spec_execution.py)의 `start_list_handoff`에 같은 값 두 개와 그 사이의 다른 값 하나를 넣었다. 가운데 행을 제외하고 목록을 확정한 뒤 후속 작업을 한 번 실행했다. 원천 작업을 다시 실행해 같은 선택으로 확정하고 같은 임시 DB로 서비스를 다시 열었다.

| 순서 | 근거 | 관찰한 GET 수 |
|---|---|---:|
| 원천 1차 → 목록 수정 2차 | 첫째·셋째 행을 선택했다. 2차의 `result.amendment`가 이전 시도를 가리킨다. | 1 |
| 수신 1차 | `line`에 같은 값 두 개가 순서대로 들어갔다. `argument_sources.line`에는 원천 작업 ID, **2차** 시도 ID, 결과 해시가 있었다. 로컬 서버의 요청 값도 일치했다. | 1 |
| 원천 3차 → 목록 수정 4차 | 결과 값이 같아도 수신 작업은 `review_required`가 됐다. 재시작 후에도 원래 수신 근거는 **2차**였고 수신 재호출은 없었다. | 1 |

**현황에 미치는 영향** · 시도별 입력은 외부 요청 전에 만들어질 수 있고 수정 시도는 앞선 입력을 복사할 수 있다. 요청·재시도는 해당 요청 기록과 상태를, 확정은 판정 기록을 기준으로 센다. 외부 시스템이 처리했다는 근거가 없으면 입력을 구성한 사실까지만 표시한다.

## 검증 범위와 한계

Linux, Python 3.11.18, Node 22.16.0, 임시 SQLite와 로컬 시험 서버를 사용했다. 위 세 사례는 기존 시험 준비 코드를 이용해 별도로 대조했다. 제품 코드와 자동 시험 파일은 변경하지 않았다.

```sh
PYTHONPATH=".:tests:${PYTHONPATH:-}" python -B -m unittest -v \
  tests.test_ees_api_binding tests.test_ees_api_catalog tests.test_ees_api_spec_execution \
  tests.test_ees_work_workspace tests.test_ees_work_operations tests.test_ees_workflow_examples \
  tests.test_ees_progress_example tests.test_ees_workflow_tool
node --test --test-reporter=spec tests/test_ees_work_figma_runtime_ui.cjs tests/test_ees_work_authoring_ui.cjs
```

Python 201건, 화면 로직 669건 통과. 전체 제품·브라우저 시험을 이번에 다시 실행하지 않았다. 운영 데이터 규모, 실제 사내 배포 성공, 현장 사용성, 미구현 지도의 권한 회수와 온톨로지 정확도는 미검증이다. [후속 검증 기준](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-graph)에는 이번에 실행하지 않은 조건도 포함한다.
