# 게시한 절차의 지식 활용 가능성 점검 · 2026-12-14

[개발 1단계](../docs/STATUS.md#delivery-plan) · [설계](../docs/specs/workflow-knowledge.md) · [판정 기준](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-knowledge)

기준은 [main 9e10a9f](https://github.com/knadalkim-a11y/team-agent-poc/commit/9e10a9fd4ff0da62fa3f894a469968140c2aa37b)다. 기존 게시본에서 작업별 안내와 연결 출처를 다시 찾을 수 있다. 추가 입력이나 저장 형식 변경이 필요한 구조적 누락은 이번 표본에서 발견하지 못했다. 작업명이 짧고 설명이 비어 있으면 업무 대상과 판단 이유는 복원할 수 없다.

## 저장부터 재조회까지

Linux, Python 3.12.16, Node 24.24.0에서 임시 SQLite와 합성 자료를 사용했다. 다음 두 시험을 기존 자동 시험에 추가했다.

| 시험 | 실제 확인한 결과 |
|---|---|
| [수동 작업](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_work_workspace.py) · `test_manual_job_evidence_is_scoped_to_the_published_version_and_node` | 같은 이름의 두 작업을 게시했다. 하나는 안내가 비어 있고 다른 하나는 설명·수행 안내·완료 기준이 있다. 수정본 저장 후 서비스를 다시 열어도 게시본의 각 항목은 유지됐다. 선행 조건을 추가해 다시 게시하니 새 판에만 해당 조건이 생겼다. |
| [도구 연결](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_api_binding.py) · `test_published_api_use_distinguishes_inherited_prerequisites_from_field_transfers` | 같은 조회를 선행 조건으로 둔 두 작업 중 실제 결과 필드가 연결된 작업만 API 사용처의 값 전달 목록에 나왔다. 다른 작업은 상위 단계에서 선행 조건을 물려받아 사람이 확인한다. 게시를 내리자 편집본 사용처만 남았다. |

`python scripts/dev_ees.py check`로 변경 관련 Python 시험 361개와 화면 단위 시험 417개가 통과했다. 이전 버전 패키지가 필요한 7개와 고정 Native 패키지가 필요한 2개는 로컬에서 건너뛰었다. 사내 데이터, 외부 업무 API, 실제 사용자와 AI 추출 품질은 검증하지 않았다.

## 데이터가 있어도 판단할 수 없는 것

- **안내의 구체성** — [제품 내 예시 3개](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/workflow_procedure_examples.json)에서 `type=j`인 작업 16개를 확인했다. 도구 9개, 수동 4개, AI 3개의 수행 안내는 방식별 공통 문구 3종이다. 모두 안내는 있지만 `completion.rule`에 구체적인 완료 기준을 적은 작업이나 `api_binding`으로 API를 연결한 작업은 없다. 템플릿이므로 실제 부서 업무의 누락 비율을 뜻하지 않는다.
- **두 값의 의미** — 합성 알람 조회 작업의 문자열 `code`를 새 조회 API의 문자열 `equipmentId`에 연결했다. `save_draft`가 성공했고 `validate_workflow`의 오류와 경고가 모두 비어 있었다. 호출은 하지 않았다. [입력 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/ees_workflow_api_binding.py)는 형식과 연결을 확인한다. 이 결과로 두 값이 같은 식별자라고 결론 내릴 수 없다.

첫 사용자 점검에서는 동료가 게시본만 보고 “무엇을 확인하고 어떤 결과면 완료하는가”를 설명할 수 있는지 관찰한다. 답하기 어려운 항목은 작업명·안내·판정 기준 중 어디에서 근거를 찾지 못했는지 기록한다.
