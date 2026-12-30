<h1 align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/overview/cover-small.webp">
    <img src="docs/images/overview/cover.webp" width="100%" alt="EES Workflow — 업무를 아는 사람이 자동화를 설계합니다. 코드 없이 절차를 그리고, 팀과 함께 실행하세요.">
  </picture>
</h1>

<p align="center">
  <strong>EES Workflow</strong> · 노코드 업무 자동화<br>
  조회는 API에, 초안은 AI에 맡기세요.<br>
  최종 판단은 담당자가 내립니다.
</p>

<p align="center">
  <a href="#routes"><img src="docs/images/overview/compare.png" width="115" alt="두 경로 비교"></a>&nbsp;&nbsp;<a href="#ai-review"><img src="docs/images/overview/ai.png" width="125" alt="AI 검토 사례"></a>
</p>

<p align="center">
  <a href="#product-values">제품 철학</a> &nbsp;·&nbsp; <a href="#design">설계 기록</a> &nbsp;·&nbsp; <a href="standalone/README.md#procedure-flow">사용 안내</a> &nbsp;·&nbsp; <a href="standalone/README.md#workflow-update">사내 갱신</a>
</p>

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/overview/workspace-small.webp">
    <img src="docs/images/overview/workspace.webp" width="100%" alt="설비 이상 점검 화면입니다. 설비 ID EQ-0007로 알람 이력을 조회하고, 응답 코드 E104로 조치 방법을 조회합니다. 두 API 사이에 전달한 값이 강조됩니다.">
  </picture>
</p>

<p align="center"><sub>설비 이상 점검 · 91번 HTML 목업 · 모의 데이터</sub></p>

<a id="routes"></a>

## 설비 이상일까, 조회 실패일까?

설비에 **이상**이 있으면 알람 이력과 조치 방법을 조회합니다. **응답이 없으면** 추가 조회를 멈추고 담당자에게 현장 확인을 요청합니다.

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/overview/routes-small.svg">
    <img src="docs/images/overview/routes.svg" width="100%" alt="이상 응답이면 모의 API를 총 3회 호출하고 센서 연결 확인 지침을 보여 준 뒤 담당자가 점검 결과를 기록합니다. 첫 호출이 실패하면 API 1회로 멈추고 현장 확인을 기다립니다.">
  </picture>
</p>

**‘센서 연결 확인’은 조치 지침입니다.** 실제로 무엇을 점검했는지는 담당자가 기록합니다.

<details>
<summary><strong>실행 화면 비교와 데모 사용법</strong></summary>

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/overview/states-small.webp">
    <img src="docs/images/overview/states.webp" width="100%" alt="91번 목업의 실행 결과 패널입니다. 이상 응답은 점검 결과 기록을 기다리고 호출 실패는 현장에서 설비 상태를 확인하도록 안내합니다.">
  </picture>
</p>

[91번 HTML 데모](docs/mockups/ees-work/design-mock-91-unified.html)에서 **Download raw file**을 눌러 파일을 받은 뒤 브라우저에서 엽니다. 로그인 없이 모의 데이터로 동작하며 팀 기록에는 남지 않습니다.

1. **전체 실행 → 이상 → 시험 실행**을 선택합니다.
2. **API 3회 입출력 보기 → E104**를 선택해 같은 코드가 앞 조회의 출력과 다음 조회의 입력에 표시되는지 확인합니다.
3. **담당자 확인으로 돌아가기 → 시험 종료**를 누릅니다. **호출 실패 → 시험 실행**을 선택하면 첫 조회 한 건만 남고 현장 확인을 기다립니다.

</details>

<a id="ai-review"></a>

## AI 초안은 사람이 검토합니다

[독립 실행판에 모델을 연결](standalone/README.md#선택-사항인-ai-검토)하면 작업 지시와 근거를 바탕으로 보고서 초안을 받을 수 있습니다. 현장 기록이 없는데도 점검을 마쳤다고 쓴 **모의 응답**으로 검토 과정을 시험했습니다.

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/overview/draft-review-small.webp">
    <img src="docs/images/overview/draft-review.webp" width="100%" alt="모의 초안의 ‘센서 연결을 확인했습니다.’를 ‘센서 연결 확인이 필요합니다. 현장 확인 전입니다.’로 수정하고 조치 필요로 판정했습니다.">
  </picture>
</p>

**수정본을 저장해도 판정은 0건이었습니다.** 서버는 이전 초안을 기준으로 한 판정을 거부했고, 최신 수정본에 내린 **조치 필요** 판정만 기록했습니다. 다시 열어도 원문과 수정본이 모두 남았습니다.

[검증 결과와 재현 코드](evals/ai-review-e104.md) · [모델 연결](standalone/ees/models.py) · [판정 처리](standalone/ees/engine/workspace.py#L4222-L4238)

<a id="design"></a>

## EES Workflow 설계 기록

[**@knadalkim-a11y**](https://github.com/knadalkim-a11y) · [제품 원칙 #214](https://github.com/knadalkim-a11y/team-agent-poc/pull/214) · [화면 설계 #215](https://github.com/knadalkim-a11y/team-agent-poc/pull/215) · [구현 #216](https://github.com/knadalkim-a11y/team-agent-poc/pull/216)

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/overview/system-small.webp">
    <img src="docs/images/overview/system.webp" width="100%" alt="독립 실행판 구조. React로 업무를 설계하고 입력값을 추적합니다. FastAPI가 권한과 버전을 확인하고 API나 모델을 호출합니다. SQLite에 근거와 수정 이력, 판정을 저장합니다.">
  </picture>
</p>

### 입력값의 출처가 필요한 이유

[이전 목업](evals/workflow-usability-20261223.md#mock-82)에서는 설비 ID에 가동 상태 `이상`을 넣어도 모의 API가 `E104`를 반환했습니다. 결과만 보면 오류를 놓치기 쉽습니다.

[91번 화면](docs/mockups/ees-work/unified-20261216/README.md#workspace-91)에서 `E104`를 선택하면 이 코드를 주고받은 두 요청이 함께 보입니다. 같은 값이 여러 번 나와도 [원본 행과 요청 ID를 대조](standalone/web/src/domain/dataflow/view.js#L20-L66)해 어느 조회에서 온 값인지 구별합니다.

<details>
<summary><strong>절차 편집 화면과 값 전달 규칙</strong></summary>

<img src="docs/images/overview/builder.webp" width="100%" alt="절차 편집기입니다. 가운데에서 조건별 작업 경로를 그리고 오른쪽에서 각 작업의 입력과 결과 및 담당자 확인 여부를 정합니다.">

**작업 순서와 데이터 전달은 따로 정합니다.** 알람 조회에는 설비 ID `EQ-0007`을 보냅니다. 조회 결과로 알람 코드, 심각도, 발생 횟수가 돌아오지만 조치 방법을 찾는 데는 코드 `E104`만 넘깁니다. 여기서 확인한 범위는 출처 추적이며, 잘못된 입력을 자동으로 차단하는지는 별도 검증이 필요합니다.

[전달 규칙 테스트](standalone/web/tests/dataflow.test.mjs#L85-L109) · [제품 실행 규칙](docs/specs/workflow-knowledge.md#workflow-91)

</details>

### 조회가 실패했는데 ‘완료’라면?

[82번 시험](evals/workflow-usability-20261223.md#mock-82)에서는 ‘0 / 1개 완료’와 ‘완료’가 함께 표시됐습니다. 이를 계기로 **실행 종료와 업무 목표 달성을 구분**하는 [제품 원칙](#product-values)을 세웠습니다. 담당자가 현장에서도 설비 상태를 확인할 수 없다면 ‘미점검’으로 남겨야 합니다.

### 검증 범위

- **독립 실행판** — [편집 중 실제 조회와 팀 기록의 분리](evals/standalone-direct-execution-20261230.md)를 확인했습니다. 이전 검사는 [권한 변경과 이어서 수행](evals/standalone-91-20261224.md#checks), [검증 기준 보존](evals/standalone-96-20261226.md#checks)에서 볼 수 있습니다.
- **AI 검토** — 고정 응답으로 수정 이력과 판정 처리를 확인했습니다. 실제 모델의 정확도는 측정하지 않았습니다.
- **현업 사용성** — [처음 쓰는 사람이 혼자 끝낼 수 있는지](evals/workflow-usability-20261223.md), 무응답을 정상으로 오인하는지, 시간이 얼마나 걸리는지는 현장에서 확인해야 합니다.

<a id="product-values"></a>
<a id="제품-개발-원칙"></a>

## 제품 철학과 핵심 가치

**업무를 아는 사람이 직접 절차를 설계합니다. 처음 맡은 동료는 같은 흐름을 보며 무엇을 왜 해야 하는지 이해하고 수행할 수 있어야 합니다. 다음 담당자는 절차를 고친 뒤에도 팀이 정한 기준이 지켜지는지 확인할 수 있어야 합니다.**

교대 전 설비 점검을 생각해 봅시다. 사람이 보던 설비 상태를 API로 조회하게 바꿔도 이상일 때만 알람을 확인합니다. 상태를 확인한 설비의 결과는 다음 교대자에게 한 번만 인계합니다. 끝내 상태를 확인하지 못했다면 미점검으로 남깁니다.

편집하면서 [초안을 실행](standalone/README.md#draft-execution)해 실제 조회 결과가 어느 분기로 이어지고 담당자에게 어떤 값이 도착하는지 확인합니다. 게시된 절차의 실행은 같은 그림에서 진행하며 팀 기록에 남습니다.

<details>
<summary><strong>교대 점검 흐름과 여덟 가지 설계 원칙</strong></summary>

```mermaid
flowchart LR
  A["상태 조회"] -->|상태 확인| C{"가동 상태"}
  A -->|0건 또는 실패| B["현장 확인"]
  B -->|확인| C
  B -->|확인 불가| F["미점검"]
  C -->|정상| E["결과 인계"]
  C -->|이상| D["알람 확인"]
  D --> E
```

한 절차만 등록해도 그래프에서 갈림길과 다시 만나는 작업을 파악할 수 있어야 합니다. 편집할 때는 **가능한 경로와 실제로 받은 결과**, 수행할 때는 **지금 할 일과 그 이유**, 기록에서는 **그때 쓴 값과 판정**을 같은 작업에서 확인합니다. 여러 절차가 쌓이면 업무 지도에서 반복 조회와 API 변경의 영향을 살펴봅니다.

| 핵심 가치 | 제품을 설계할 때 지킬 약속 |
|---|---|
| 자율성 | 업무를 아는 사람이 개발자나 AI의 도움 없이 직접 설계합니다. 그래프에서 분기의 목적지를 끌거나 키보드로 선택하면 실행 규칙에 반영됩니다. |
| 직관성 | 긴 절차에서도 현재 위치, 다음 행동과 그 이유가 보입니다. 조회 후에는 판단에 필요한 결과와 주의할 항목을 먼저 보여 줍니다. |
| 표준화 | 업무 절차(GSOP) → 단계 → 작업으로 한 번 작성합니다. 그래프와 수행 화면은 같은 판의 같은 작업을 가리킵니다. 사람이 하던 조회를 API로 바꿔도 판단 기준과 완료 조건은 유지합니다. |
| 연결성 | 순서, 분기 조건, 값 전달을 구분합니다. 같은 API를 써도 목적이 다른 작업은 각각 유지합니다. 결과는 그 작업에서만 확인할 수도 있고, 필요한 항목을 골라 출처와 함께 전달할 수도 있습니다. |
| 실행성 | GSOP 하나만으로 업무를 수행합니다. 같은 흐름에서 API 하나부터 작업, 단계, 절차 전체까지 범위를 정해 실행합니다. 수행 중 사람의 판단이 필요한 곳에서는 확인을 기다립니다. |
| 검증 가능성 | 담당자는 조건별 경로를 미리 보고 실제 입력, 응답, 다음 작업에 전달된 값을 대조합니다. 실행하지 않은 작업은 구분합니다. |
| 신뢰성 | 연결 설정과 실제 조회값, API가 안내한 조치와 사람이 확인한 사실을 구분합니다. 회차가 끝나도 업무 목적을 달성하지 못했다면 남은 일과 복구 방법을 알립니다. |
| 진화성 | 반복된 실패나 예외를 다음 판에서 다시 확인할 사례로 남깁니다. 절차와 기준을 바꿔도 이전 회차가 따랐던 판과 실제로 쓴 값, 담당자의 판정을 보존합니다. |

**역할과 권한을 지킵니다.** 기술 담당자가 API 주소와 인증을 관리하면 현업 담당자는 권한이 있는 API에서 필요한 입력과 결과를 고릅니다. 향후 에이전트도 같은 게시본과 [권한·확인 기준](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/README.md#설계에서-지킨-것)을 따릅니다.

**개발할 때는 [교대 점검 사례](evals/workflow-usability-20261223.md)와 [대표 과제](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-usability)로 원칙을 검증합니다.** 기능이 동작하는지와 처음 쓰는 사람이 혼자 해내는지를 따로 확인합니다. [한 절차의 등록·연결·수행과 현황 관리](docs/STATUS.md#delivery-plan)를 먼저 안정화합니다. [명시적인 인계에 따른 여러 절차의 연결 실행](docs/specs/workflow-knowledge.md#graph-roadmap)과 [지식그래프·AI 활용](docs/specs/workflow-knowledge.md#knowledge-plan)은 장기 방향입니다.

</details>

## 직접 시작하기

[독립 실행판](standalone/README.md#로컬에서-시작하기)에서 절차를 만들고 결과를 확인한 뒤 게시하세요. [내장 절차와 조회 API](standalone/README.md#built-in-training)는 별도 모델이나 사내 연결 없이 사용할 수 있습니다.

[초안 실행](standalone/README.md#draft-execution) · [입출력 따라가기](standalone/README.md#workflow-91) · [API 연결](standalone/README.md#live-api) · [AI 설정](standalone/README.md#선택-사항인-ai-검토) · [개발 현황](docs/STATUS.md) · [현재 제품 코드 찾기](#workflow-source)

<a id="ees-workflow--team-agent-poc"></a>

처음 로그인하면 **업무 절차**가 열립니다. 직접 만든 작업을 카드로 배치하고 다음 작업과 연결하세요. GSOP 표와 그래프는 같은 절차를 보여 줍니다. 담당자가 확인할 값은 앞선 작업의 결과에서 고릅니다. 같은 절차를 다시 선택해 진행 중인 작업을 이어갈 수 있습니다.

| 하려는 일 | 시작 위치 |
| --- | --- |
| 새 절차 만들기 | [작업 배치와 연결](standalone/README.md#workflow-100) · [분기와 담당자 확인](standalone/README.md#workflow-105) |
| HTTP 도구 등록 | [주소·인증과 요청 본문](standalone/README.md#http-109) · [파일 송수신](standalone/README.md#files-113) |
| 호출 근거 확인 | [요청과 응답](standalone/README.md#exchange-111) · [진행 중인 절차](standalone/README.md#resume-procedure) |
| Windows 운영 | [기존 PC 갱신](standalone/README.md#workflow-update) · [새 PC 등록](standalone/README.md#workflow-first-install) · [운영과 복구](standalone/README.md#운영과-복구) |

<a id="project-design"></a>
<a id="workflow-graph"></a>

## 업무 그래프와 실행 기록

React에서 만든 작업·API·조건·입출력 연결을 FastAPI가 검증합니다. 게시한 판과 실제 수행한 회차는 각각 보존합니다. 같은 API를 호출해도 작업의 목적과 입력, 담당자 판정이 다를 수 있습니다. 한 작업의 결과를 다음 작업에 넘기거나 그 자리에서 끝낼 수 있습니다.

[정의와 실행 이력의 관계](docs/specs/workflow-knowledge.md#graph-contract) · [초안 호출과 게시본 수행](docs/specs/workflow-knowledge.md#draft-execution) · [여러 절차를 잇는 장기 설계](docs/specs/workflow-knowledge.md#graph-execution)

<a id="design-sources"></a>
<a id="workflow-source"></a>

## 코드와 문서 찾기

| 영역 | 현재 원본 |
| --- | --- |
| 화면과 동작 | [React 화면](standalone/web/src/features/) · [공통 UI](standalone/web/src/shared/) · [화면별 설계와 적용 범위](docs/mockups/ees-work/unified-20261216/README.md) |
| 서버와 데이터 | [FastAPI 진입점](standalone/ees/app.py) · [실행 엔진](standalone/ees/engine/) · [SQLite 저장](standalone/ees/storage.py) |
| 기능 계약 | [업무 그래프·GSOP·HTTP 도구 명세](docs/specs/workflow-knowledge.md) · [현재 상태](docs/STATUS.md) |
| 개발과 검증 | [개발 명령](docs/development-plan.md) · [작업 규칙](AGENTS.md) · [제품 시험](standalone/tests/) · [검증 기록](evals/scenarios.md) |
| 배포 | [빌드](standalone/scripts/package.py) · [Windows 운영](scripts/manage-ees.ps1) · [운영 시험](tests/) · [버전 기준](versions.md) |

71번은 사내 설치판의 식별자입니다. 설치판에 포함되는 화면은 이후 개선을 반영합니다. 실제 실행 중인 버전은 **내 계정**의 커밋으로 확인합니다. [변경 이력](CHANGELOG.md)과 [사내 설치 확인](docs/STATUS.md)은 따로 기록합니다.

### 전환 전 자료

현재 제품은 `standalone/`에서 빌드합니다. [이전 설치 가이드](docs/legacy/01-openwebui-install.md)와 [전환 전 소스](https://github.com/knadalkim-a11y/team-agent-poc/tree/legacy-openwebui-final)는 과거 환경 확인용입니다. 기존 설치의 [첫 전환](standalone/README.md#workflow-handover)과 [자료 이관](standalone/README.md#migration)은 목적이 다릅니다. 프로그램 갱신에 자료 이관은 필요하지 않습니다.
