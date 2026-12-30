# 현재 작업 상태

한 화면으로 두고 아래 칸을 고쳐 쓴다. 날짜별 항목을 위에 쌓지 않으며, 작업마다의 기록은 CHANGELOG·`evals/`·목업 폴더 `README.md`에 둔다. 2026-12-11까지의 날짜별 항목은 [지난 기록](../evals/status-history-20261211.md)에 그대로 있다. [기록 규칙](../AGENTS.md#2-정보를-어디에-기록하나)

## 사내 적용본

- **71번 적용 보고** — [첫 전환 복구](../evals/standalone-71-20261220.md#native-stop) 후 사용자가 [#204의 버튼](../evals/standalone-71-20261220.md#built-in-training)을 확인했다. #205 적용은 #206 병합 이후 [고정 SHA 불일치](../evals/standalone-71-20261220.md#verified-upgrade)로 프로그램 교체 전에 중단됐다. 이후 [검증본 선택 명령](../standalone/README.md#windows-workflow)은 관리 도구를 `8c6ef056690f`로 갱신한 뒤 [기존 서버 확인 단계](../evals/standalone-71-20261220.md#workflow-process-mismatch)에서 멈췄다. 이어진 상태 조회도 같은 조건에서 실패했다. 기존 앱의 응답 여부와 [직원 가입·승인](../evals/standalone-71-20261220.md#signup-approval)은 미확인이다. [`UpdateWorkflow`와 새 버전 알림](../evals/standalone-71-20261220.md#script-update)은 사내 적용 전이며 병합부터 알림까지 3분 목표는 미측정이다.

- **#195 사내 화면 확인** — 사용자는 배포 후 새 지도와 기존 등록·수행 화면을 확인했다. [#195 병합본](https://github.com/knadalkim-a11y/team-agent-poc/pull/195) `a515222627a8`의 [배포물](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/49943301464)과 같은 화면 전환이다. [보고와 구현 대조](../evals/workspace-63-20261217.md#entry-63) · 현장 전체 SHA 미확인.
- **48·50번** — [#192](https://github.com/knadalkim-a11y/team-agent-poc/pull/192) 배포 명령 실행 보고. 당시 기동 결과는 미확인이다.
- **사내 적용 완료, 동료 확인 전** — 사용자 보고로 [47차](mockups/ees-work/handoff-20261214/README.md) [PR #190 병합본](https://github.com/knadalkim-a11y/team-agent-poc/pull/190) `90e7209e302e` 적용을 확인했다. [전체 검사와 프로그램 생성](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/49410024096)은 GitHub 기록이다. 현장 적용 일시는 미확인이다.
- **이전 기록** — [29번 등록](../evals/registration-20261213.md), [24번 목록 개선](../evals/stage-list-20261213.md), [40번 게시 업무](mockups/ees-work/gsop-40-20261214/README.md)와 [9e10a9fd 복구·기동 확인](../evals/gsop-40-20261214.md#onsite-40) · [이전 적용본](../evals/status-history-20261211.md#2026-12-11--사내-적용본-main-38c32e6) · [CHANGELOG](../CHANGELOG.md)
- **사내 확인** — [41차](mockups/ees-work/published-20261214/README.md) 변경 이후 사용자가 업무 재선택 시 최신 게시본이 정상 표시된다고 확인했다. 당시의 전체 배포 SHA는 미확인이다. [기존 현상](../evals/gsop-40-20261214.md#published-41)

## 다음 하나

[71번 검사·운영 도구 전환](../evals/current-development.md)에서 과거 앱 빌드와 배포를 분리했다. 다음은 제품 문서와 [보존 태그](https://github.com/knadalkim-a11y/team-agent-poc/tree/legacy-openwebui-final)의 경계를 맞춘다.

[파일 송수신 도구](../standalone/README.md#files-113)의 등록 시험과 [업무 절차에서의 결과 확인 및 다음 작업 연결](mockups/ees-work/unified-20261216/README.md#workspace-files-113)을 구분한다. 다음 검토는 이전 API에서 받은 일반 값과 파일을 함께 표시하고 다음 작업에서 필요한 항목만 선택할 수 있는지 확인하는 것이다. 파일 보관과 전달은 시안 단계다.

**[진행 중인 절차 이름](../standalone/README.md#resume-procedure)을 한 번 눌러 현재 작업과 이전 결과가 열리는지 확인한다.** 사내 적용 후 검증용 절차에서 다른 절차로 이동했다가 돌아온다. 확인을 제출하기 전까지 회차와 API 호출 건수는 그대로여야 한다. [격리 환경 검증](../evals/standalone-resume-20261230.md)과 사내 적용은 구분한다.

[업무 절차 삭제](../standalone/README.md#procedure-delete)는 검증용으로 새로 만든 절차에서만 확인한다. 실행을 마치고 삭제한 뒤 기존 기록의 입출력과 연결한 API 도구가 남는지 확인한다.

[111번 API 결과](../standalone/README.md#exchange-111)도 기존 사내 서버에서 확인한다. 허용된 조회 한 건으로 도구 등록·편집에서 받은 응답과 수행에 저장된 값을 대조한다. 전달된 값을 눌러 다음 API의 입력과 담당자 확인까지 따라간다. [합성 자료 검증](../evals/standalone-exchange111-20261230.md)과 사내 적용은 구분한다.

[초안 실행과 게시본 수행](../standalone/README.md#draft-execution)의 기록 범위도 확인한다. 게시된 판에서 수행한 건만 팀 기록에 남는지 확인한다. [격리 환경 검증](../evals/standalone-direct-execution-20261230.md)과 사내 적용은 구분한다. 실제 주소, 토큰, 요청·응답 원문, 사내 업무 자료를 공유하지 않는다.

같은 POST 주소로 도구 두 개를 등록하고 하나의 바디만 수정한 뒤 다른 도구의 설정과 절차 연결이 유지되는지 확인한다. 시험 호출 후 오른쪽 응답에서 JSON과 표를 대조하고, 업무에 연결하지 않은 합성 도구에서만 [삭제](../standalone/README.md#tool-delete)를 확인한다. 연결할 도구는 [109-6 등록 화면](mockups/ees-work/unified-20261216/README.md#workspace-http-109-6)을 쓴다. 사내 적용·실제 API 결과는 미확인이다. [사용 방법](../standalone/README.md#http-109)에 따라 서비스 인증을 유지한 채 개인 포털 헤더를 추가하고, 명세의 접두사와 계정 권한을 확인한다. 루프백에서 두 인증의 동시 전송을 확인했다. 이전 401의 원인과 별도로 보고된 404의 조회 대상·서비스 권한은 외부 API에서 확인해야 한다.

[109번 검증](../evals/standalone-http109-20261229.md)은 합성 자료를 사용한다. [107번 명세 등록](../evals/standalone-openapi-20261229.md)과 [105번 새 절차 작성](../evals/standalone-105-20261229.md)의 현장 확인도 남아 있다.

<a id="delivery-plan"></a>

## 실행 계획

| 개발 우선순위 | 집중할 업무 | 현재 상태 |
|---|---|---|
| 1. 워크플로우 등록 | 단계와 작업, 필요한 결과, 직접 확인과 게시 | [S105-01~07](../evals/scenarios.md#standalone-105) 처음부터 직접 구성 · [S100-01~07](../evals/scenarios.md#standalone-100) 작업 자유 배치와 경로·단계 구성 · [S86-01~02](../evals/scenarios.md#standalone-86) 입력·결과와 다음 경로를 그래프에서 편집 |
| 2. 도구 등록 및 사용 | 허용 서비스, OpenAPI·직접 설정, 시험 응답과 결과 선택 | [S109-01~24](../evals/scenarios.md#standalone-http109) 직접 등록과 인증 · [S107-01~08](../evals/scenarios.md#standalone-openapi-107) 플랫폼 명세와 시험값 · [S91-06~07](../evals/scenarios.md#standalone-91) 보낼 값과 응답, 사용 위치 및 연결 · [모든 형식 파일당 30 MB 원본 전송과 점검표 호환](../evals/standalone-http109-20261229.md#original-files) · [POST에서 파일 첨부와 시험 전송](../evals/standalone-http109-20261229.md#inline-post-files) · 로컬 검증 |
| 3. 도구 연결 및 테스트 | 선별, 입력 조합·행별 조회, 작업별 판정과 실행 근거 | [S91-01~05](../evals/scenarios.md#standalone-91) 전체 수행과 전달된 행 추적 · [S96-01~10](../evals/scenarios.md#standalone-96) 시험 결과를 고정한 [변경 전후 비교](specs/workflow-knowledge.md#workflow-simulation)까지 로컬 확인 |
| 4. 대시보드 | 공장·시스템별 셋업·운영·장애대응 현황과 문제 확인 | 27·28번 시안과 미결 사항 보존 |
| 5. AI 대화 및 에이전트 기능 | 업무 맥락을 활용한 대화, 작성·연결 보조, 결과 분석과 자율 수행 | 기존 기능 유지, [업무 지식 자동 추출·공통 온톨로지 구축·활용](specs/workflow-knowledge.md#knowledge-plan) 등 신규 개발 보류 |

**[노코드 업무 빌더](specs/workflow-knowledge.md#builder-81)에서 만든 GSOP가 [실행 가능한 업무 그래프](../README.md#workflow-graph)의 기초다.** 한 GSOP의 직관적인 시각화와 독립 실행을 먼저 검증한다. [절차 간 인계 → 여러 절차의 실행 → 목표 기반 계획 → 이력에 따른 개선](specs/workflow-knowledge.md#graph-roadmap)은 확장 방향이다. [기존 원본과 권한](specs/workflow-knowledge.md#knowledge-sources)을 유지하고 [관계와 이력](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-graph)을 대조한다.

현재 집중하는 단계에 필요한 선행 기능과 공통 결함은 함께 다룬다. 데이터 유실·권한 오류·실행 장애는 순서와 관계없이 대응한다. **1~4단계의 [대표 과제](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-usability)로 핵심 업무가 안정화됐음을 확인한 뒤 5단계 신규 개발을 시작한다.**

외부 에이전트에 워크플로우를 API로 제공하는 [목표 3](../README.md#프로젝트-목표)의 착수 시점은 미정이다. 우선순위만으로 구현·병합·배포하지 않는다.

## 진행 중인 화면 일

| 목업·화면 | 최신 판 | 구현한 판 / 구현 대상 판 | 기다리는 것 |
|---|---|---|---|
| [편집 중 API 호출](mockups/ees-work/unified-20261216/README.md#workspace-editor-110) | 110번 지정 | [요청·응답 JSON과 다음 작업 연결](specs/workflow-knowledge.md#editor-110) | [합성 자료 대조](../evals/standalone-editor110-20261230.md) · 사내 미확인 |
| [도구 탭의 HTTP 편집기](mockups/ees-work/unified-20261216/README.md#workspace-http-109-6) | 109-6 지정판 · 목록 옆에서 등록·수정·시험 | [HTTP 허용과 인증](specs/workflow-knowledge.md#http-109) | [첫 진입과 도구 전환](../evals/standalone-http109-20261229.md#tools-workspace) · [버튼과 입력 폭](../evals/standalone-http109-20261229.md#http-layout) · [삭제 안내](../evals/standalone-http109-20261229.md#edit-legacy-http) · 사내 반영 전 |
| [HTTP 도구 명세 등록](mockups/ees-work/unified-20261216/README.md#workspace-openapi-107) | 107번 붙여넣기·파일 열기 지정 | [가져오기와 수행](specs/workflow-knowledge.md#openapi-107) | [로컬 검증](../evals/standalone-openapi-20261229.md) · 사내 미확인 |
| [통합 업무 화면](mockups/ees-work/unified-20261216/README.md) | [105번 지정본](mockups/ees-work/unified-20261216/README.md#workspace-105) | [GSOP·HTTP 도구·확인 근거](specs/workflow-knowledge.md#graph-105) · [검증 기준](specs/workflow-knowledge.md#workflow-simulation) | [구현 대조·보존](../evals/standalone-105-20261229.md) · 사내 적용 전 |
| [50번](mockups/ees-work/flow-20261215/README.md) 업무 · 데이터 흐름 | [1판](mockups/ees-work/design-mock-50-flow.html) | 1판 지정·구현 | [제품 검증](../evals/flow-50-product-20261215.md) · [시안 점검](../evals/flow-50-20261215.md) · 단계 안의 작업과 API 입력 출처, 재실행 전후 비교 · [49번 2판](mockups/ees-work/work-20261215/README.md) |
| [48번](mockups/ees-work/registration-pair-20261215/README.md) 워크스페이스의 업무 절차·도구 등록 | [3판](mockups/ees-work/design-mock-48-registration-pair.html) | 3판 지정·구현 | [제품 검증](../evals/flow-50-product-20261215.md) · [시안 점검](../evals/registration-pair-48-20261215.md) · 작업별 실행 미리보기, 실제 명세와 예시 응답 기준으로 확인 |
| [29번](mockups/ees-work/registration-20261213/README.md) 업무 절차 등록 | 7판 | 등록·편집·게시 구현 | [대조 기록](../evals/registration-20261213.md) · 첫 사용자 점검. 절차 간 결과 전달은 3단계 검토 대상 |
| [28번](mockups/ees-work/design-mock-28-incident.html) 대시보드 장애대응 탭 | 2판(2026-12-10). 제품에 없는 ‘대응·예방’ 구분 위에 그림 | 없음 | 사용자 의견. [기록](mockups/ees-work/TASK.md#dashboard-incident-20261210) |
| [27번](mockups/ees-work/design-mock-27-progress.html) 대시보드 틀·셋업 탭 | 3판(2026-12-09) | 없음 | 셋업 탭·모드 단추 의견(28번을 보고 준 의견은 장애대응뿐). [기록](mockups/ees-work/TASK.md#dashboard-20261209) |
| [47번](mockups/ees-work/handoff-20261214/README.md) GSOP과 편집 화면의 데이터 연결 | [47차 검토안](mockups/ees-work/design-mock-47-handoff.html) | 47차 지정·구현 · 기존 저장·실행 규칙 유지 | [검증](../evals/handoff-47-20261214.md) · 출처와 전달처를 설명 없이 찾는지 검토 |
| [46번](mockups/ees-work/mapping-20261214/README.md) 도구 등록과 작업 간 연결 | [46차 검토안](mockups/ees-work/design-mock-46-mapping.html) | 연결 편집은 47차로 반영 · 명세 등록 화면은 검토안 | [시안 점검](../evals/mapping-46-20261214.md) · 담당자가 값의 출처와 전달처를 구분하는지 확인 |
| [45번](mockups/ees-work/width-20261214/README.md) 게시 업무 절차(GSOP) | [45차 본문 폭](mockups/ees-work/design-mock-45-width.html) | 47차에서도 1,280px 유지. [44차 도구와 직접 확인](mockups/ees-work/common-20261214/README.md), [41차 최신 게시본 우선 표시](mockups/ees-work/published-20261214/README.md) 유지 | [제품 대조](../evals/width-45-20261214.md) · 47차에 포함해 적용, 동료 확인 대기 |
| [20번](mockups/ees-work/design-mock-20-first-guide.html) 처음 쓰는 흐름 | 1판 | 구현했다가 2026-11-23 되돌림(커밋 `47f0895`에 보존) | 다시 넣을지(아래 결정 필요). [기록](mockups/ees-work/TASK.md#first-guide-implementation-20261120) |

27·28번의 다음 설계 기록은 그 목업 폴더(`progress-20261209/`, `incident-20261210/`)의 `README.md`에 쓴다(아직 없음). 운영 탭은 사용자 결정으로 비워 두었고 목업이 없다. 27·28번을 사내 PC에서 열어 본 것, 실제 관리자 확인, 독립 검토는 미확인이다.

## 결정 필요

**대시보드(개발 4단계, 목표 5)**
- 28번 2판에서 개발 AI가 정한 것(함께 여는 것, 값 없는 절차, 장애 수, 줄 순서, 예방을 왼쪽에)과 27번 3판의 모드 단추 칸 모양. [28번](mockups/ees-work/TASK.md#dashboard-incident-20261210) · [27번](mockups/ees-work/TASK.md#dashboard-20261209)
- 예방과 운영의 경계는 운영 탭을 설계할 때 함께 정한다(사용자 2026-12-10 “나중에 생각하는게 좋겟다”). 대시보드가 셋업 탭으로 열려 진행 중인 장애가 처음에 안 보임. 워크스페이스 권한이 없는 관리자에게 대시보드를 어떻게 보일지(모드 단추는 `canWorkspace` 계정에만 보임). 28번이 그리지 않은 것(작성 화면에서 대응·예방 고르기, 못 불러왔을 때). [28번](mockups/ees-work/TASK.md#dashboard-incident-20261210)
- 구현 전에 정할 것: ‘7일 넘게 움직임 없음’의 7일, 진행률에 [확인된 부분 결과](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/fixtures/ees_progress_example.json)를 포함할지, 결과 미확인·막힘 표시, 움직임 없음에서 뺄 기다림, 쌓이는 회차, 실제 공장 수와 동시 진행 업무 수. [기록](mockups/ees-work/TASK.md#progress-20261209)

**업무 쪽 절차 화면(24번 4판, 사내에 들어감)**
- 목업과 다른 곳 ①~⑥을 받아들일지 시안에 맞출지(먼저 ①: 문서 조회 카드). 사용자는 “병합해줘”만 했고 받아들인다고 하지 않았다. 판정·확정한 작업의 `다시 실행`이 묻지 않고 바로 실행되는 것, 4판 시안·2판 구현의 남은 결정 필요, `모두 실행`이 다 돌린 단계를 다시 돌리지 못하는 것. [구현 계약](mockups/ees-work/TASK.md#stage-list-implementation-20261206) · [4판 시안](mockups/ees-work/TASK.md#stage-list-20261206)
- 끝내기 규칙(미흡·판단 불가가 있으면 `끝내기`가 없음, 체크는 되돌릴 수 없음)은 사용자가 실제 점검 업무를 써 본 뒤 정한다. [기록](mockups/ees-work/TASK.md#first-user-flow-20261118)

**작성·워크스페이스**
- 20번 1판의 기능(처음 화면의 업무 목록, 조회 할 일의 ‘찾기’, 가이드의 문서 주소 입력)을 다시 넣을지. 사내 의견 ‘페이지 ID를 알 수 없다’와 함께 본다. [20번](mockups/ees-work/TASK.md#first-guide-implementation-20261120) · [19번](mockups/ees-work/TASK.md#ask-in-row-20261119)
- 22번 결정 5·6(오른쪽 대화의 첫 화면, 입력칸 테두리 대비). [기록](mockups/ees-work/TASK.md#visual-polish-implementation-20261126) · 작업 지침을 저장하지 않고 다른 곳으로 가면 확인 없이 사라지는 것. [기록](mockups/ees-work/TASK.md#workspace-product-step3-20261117)
- 다른 계정에 시스템 담당자·참여·실행 권한을 주는 화면이 없다. 2026-11-18에 미뤘고, 다른 계정에 권한을 줘야 할 때 정한다. [확인](../evals/figma-product-parity-20261111.md#first-procedure-walkthrough-20261117) · [안내](07-team-quickstart.md)
- 공용 계정으로 여럿이 쓸 때 고칠 순서(함께 고칠 때 저장 거절, 계정 하나에 화면 상태 하나, 변경 이력, ‘서로 다른 담당자’ 승인). [진단](../evals/figma-product-parity-20261111.md#shared-account-20261120)
- 지침(스킬)을 바꾸면 이미 열린 회차의 그 작업을 끝낼 수 없다(예전에 스킬을 연결해 게시한 절차만). 결과 송부 채널, D-5 이후 미승인 CR, 공휴일 정책은 그 기능을 요청할 때 정한다. [안내](07-team-quickstart.md#first-work-20261012)

**명세·과정**
- 명세 ST-OPEN-8(공통 패널 폭)을 어떻게 닫을지. ST-OPEN-3·4·5·6·9는 전제가 된 기능이 없어졌을 수 있는데 ‘결정 필요’로 남아 있다. [명세](specs/shared-tools.md#st-open)
- 기능 명세 시범(공용 도구)을 끝낼지 넓힐지(효과 판단 기록 없음). [기록](../evals/v4-ui-20260930.md#feature-spec-pilot-20261016) · 목표 3의 정할 것 넷은 사용자가 요청할 때 정한다. [README](../README.md#프로젝트-목표)
- [열린 이슈](https://github.com/knadalkim-a11y/team-agent-poc/issues) #77·#78·#83·#92는 현재 요구사항과 사내 확인 결과를 대조해 종료 여부를 정한다. #84는 [설계안 수락](https://github.com/knadalkim-a11y/team-agent-poc/issues/83#issuecomment-6135949035)으로 완료했고, #79는 [자동 실행 맡기기 철회](https://github.com/knadalkim-a11y/team-agent-poc/blob/f405d87fa8ec3c053b1c5e00895b71f30d8cbb60/evals/status-history-20261211.md#L791-L798)에 따라 종료했다.
- 연결된 Figma 도구(MCP)를 끊을지. [근거](../evals/figma-page-structure-20261110.md#figma-removed-20261210) · 버전을 올릴 때 실제 이전 설치본 위 적용·복구 시험이 필요한지. [기록](../evals/no-run-mode-20261102.md#restore-tests-removed-20261118)

## 사용자 몫

- 저장소 밖 프로젝트 지침 사본의 ‘명세·Figma·코드·시험’을 ‘명세·목업·코드·시험’으로 고치기. [근거](../evals/figma-page-structure-20261110.md#figma-removed-20261210)

## 미해결

- **서버 종료 지연** — [네 번째 `stop_timeout`과 40차 복구](../evals/gsop-40-20261214.md#onsite-40). 원인은 미확정이다. 47차에 포함된 [Windows 종료 대기 보완](../evals/gsop-40-20261214.md#upgrade-stop-grace)의 실제 효과는 사내 확인 전이다. 재발하면 Upgrade를 반복하지 않고 [마지막 요약](03-openwebui-native-agent.md#upgrade-stop-grace)을 확인한다. 계속 접속할 수 없고 운영자가 이번 복구를 선택했을 때만 [종료 실패 복구](03-openwebui-native-agent.md#internal-pilot-stop-recovery-20261012)를 진행한다.
- **CI 간헐 실패(원인 미확정, 다시 나면 본다):** [Chrome 준비 시간 초과](../evals/factory-unit-runs-20261103.md#browser-startup-timeout-20261104), [#199 기존 화면 검사 두 건](../evals/standalone-71-20261220.md#ci-199), [#204 기존 화면의 입력 출처 이동](../evals/standalone-71-20261220.md#ci-204), [Windows launcher Node 진입 10초](../evals/factory-unit-runs-20261103.md#ci442의-실제-제품-흐름-보완), [native-account 사용자 목록 대기](../evals/figma-product-parity-20261111.md#try-before-publish-product-20261124), [작성 화면 시험](../evals/figma-product-parity-20261111.md#stage-list-product-r4-20261206). 한 번씩 난 것은 [실패 기록 찾아보기](../evals/scenarios.md#evidence-index).
- **알려진 제품 한계(고친 기록 없음):** 연결한 도구가 내려갔거나 권한이 없을 때 손볼 표시가 없고 저장 거부 오류에 작업 ID가 보임([23번](mockups/ees-work/TASK.md#tool-job-list-implementation-20261127)). 시험해 보기에서 끝낼 수 없는 작업(항목별 판정, AI 초안 검토 등)과 그 밖의 [21번 한계](mockups/ees-work/TASK.md#try-before-publish-implementation-20261124). 정책 값 오류의 ‘열기’가 ‘업무 내용’ 탭으로 감([기록](../evals/figma-product-parity-20261111.md#pr156-basis-20261125)). 22번 다듬기는 작성·단계·처음 화면만 시안대로임([22번](mockups/ees-work/TASK.md#visual-polish-implementation-20261126)).

## 미확인

- **사내 화면별 남은 확인:** 47번 작업 간 연결, 45번 본문 폭, 44번 게시 업무의 정보량·시각적 표현, 29번 등록 화면과 이전부터 제공한 화면(도구 상세·목록, 24번 4판 절차 화면, 23번 도구 작업 줄, 22번 다듬기, 21번 시험해 보기, 그 전 화면), 기존 자료, Windows 브라우저 모양, Windows 한글 입력기. 이전 프로그램으로 실제로 되돌려 보지 않았다.
- 사내 DB에 따로 등록한 절차에 이전 절차·단계 시작 입력이 있는지(PR #166이 사내에 들어감). [처리 규칙](specs/shared-tools.md#api-tools-v11) · PR #164의 마지막 CSS 두 줄(`738b6a8`)은 자동 리뷰를 받지 않았고, [#166](https://github.com/knadalkim-a11y/team-agent-poc/pull/166) 지적 수정(`f153531`)은 PR에 로컬 Chromium 재검이 기록됐다. 사내 확인은 별도다.
- 24번 4판 구현의 개발 환경 밖 확인(검토 뒤 고친 두 상태, 360px보다 좁은 창, 화면 낭독기, 터치). [기록](../evals/figma-product-parity-20261111.md#stage-list-product-r4-20261206)
- **실제 연결:** 사내 Confluence 연결과 응답, 실제 사내 업무 API(EMS/APC/FDC), 시스템 토큰으로 도구·API 작업이 성공하는지, 실제 모델 답변 품질. [Confluence](specs/shared-tools.md#confluence-starter) · [공용 계정](../evals/figma-product-parity-20261111.md#shared-account-20261120)
- **실제 팀원:** 관리자가 아닌 팀원이 진행 건을 끝까지 마치는지, 여러 PC·시간 간격 사용. 사용성 검증 완료로 적지 않는다.
- 사내 WebUI에 남은 폐기 데모 자산을 지웠는지([절차](03-openwebui-native-agent.md#자산-정리-미리보기와-데이터-복구)), 일반 사용자의 공개 공유 권한([기록](mockups/ees-work/TASK.md#workspace-product-step2-20261117)), 공개 전 판정 대기 정책·시험([검증 시점](../evals/scenarios.md#validation-timing)), 사내 모델 GLM 5.3 비교([기준](../versions.md#사내-모델-운용-기준)).
- 26판에서 남긴 계약, C44의 영속 카드·되돌리기, 절차 이동의 참조 보존이 지금도 필요한지 미확인이다. [지난 기록](../evals/status-history-20261211.md)

## 최근 점검

2026-12-30 [HTTP 응답 수신 한도](../evals/standalone-http109-20261229.md#response-size)와 [절차 삭제와 실행 기록·도구 보존](../evals/standalone-procedure-delete-20261230.md)을 격리 환경에서 확인했다. [도구 목록과 OpenAPI 편집기 통합](../evals/standalone-http109-20261229.md#http-layout-243), [OpenAPI 바디 항목과 응답 대기 시간](../evals/standalone-http109-20261229.md#openapi-body), [서비스·개인 헤더 동시 전송과 여러 파일의 업무 수행](../evals/standalone-http109-20261229.md#request-formats)을 가상 서비스로 확인했다. 구형 Native 통합의 로컬 재기동 제한, 스크롤과 도우미 단추는 미확인이다. 직전 [107번 명세 등록](../evals/standalone-openapi-20261229.md#credentials)과 [105번 신규 작성](../evals/standalone-105-20261229.md)도 사내 확인이 남아 있다.

## 목표별 구현 현황

아래 번호는 2026-11-30에 정한 [프로젝트 목표](../README.md#프로젝트-목표)를 따른다. 12-11로 표시한 내용은 2026-12-11에 갱신했다. [이전 목표와 원래 표](../evals/status-history-20261211.md#delivery-plan)

| 목표 | 현재 위치(2026-11-30, main `a95b75e`) | 남은 것 |
|---|---|---|
| 1. 워크플로우 등록·관리 | 구현이 있다. 단계·작업 편집, 초안 저장, 게시와 게시 내림. 12-11: 절차·단계 시작 입력을 없애고 입력은 작업에서 받는다([PR #166](specs/shared-tools.md#api-tools-v11)) | 화면별 사내 확인 |
| 2. API 호출과 결과 받기 | 구현이 있다. [API 명세 등록, 입력·결과 연결, 실행 때 호출](specs/shared-tools.md#api-tools-v11). 12-11: 서비스 추가·이름 변경([25번 2판](mockups/ees-work/TASK.md#tool-services-20261208)), 도구 상세(26번 2판, [대조](../evals/figma-product-parity-20261111.md#tool-api-detail-20261210)) | 실제 사내 업무 API(EMS/APC/FDC)에 연결해 확인한 기록이 없음 |
| 3. 워크플로우를 API로 제공 | 없다. `/api/ees-work/*`는 로그인한 사용자의 화면용이다 | 정할 것 넷([README](../README.md#프로젝트-목표)) → 설계 |
| 4. 사람이 직접 실행하며 확인 | [편집 중 실제 조회](../standalone/README.md#draft-execution), 게시한 절차의 실행·판정·여럿이 이어받기. 이전 [게시 전 확인](mockups/ees-work/TASK.md#try-before-publish-implementation-20261124), [40번](mockups/ees-work/gsop-40-20261214/README.md)에 API 연결 표시, [41번](mockups/ees-work/published-20261214/README.md)에서 진행 건 직접 선택 | 변경 승인 등 게시본 전용 작업, 24번 4판의 결정 필요, 사내와 실제 팀원 확인 |
| 5. 진행 현황 관리·모니터링 | 업무 절차에서 현재 작업을 확인하고 이어서 수행한다. 실행 기록은 완료·취소 이력이다. 공장·시스템별 대시보드는 설계 중이다. 대시보드는 왼쪽 패널의 독립 모드(셋업·운영·장애대응 탭)로 하기로 했다([구조](mockups/ees-work/TASK.md#dashboard-20261209)). 12-11: 셋업 탭은 27번 3판, 장애대응 탭은 28번 2판, 운영 탭은 비워 둠. [대시보드 조회 범위](../README.md#프로젝트-목표)는 설계 단계 | 27·28번 의견 → 운영 탭 목업 → 구현할 판 지정 → 구현 계약(서버 조회, 권한, 화면) |
