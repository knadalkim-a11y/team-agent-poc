# EES Workflow 검증 시나리오

[개발 도구와 배포 검증](current-development.md) · [보존한 전체 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md)

재검증 결과만 기록. 키·사내 URL·업무 자료 제외. [배포](../docs/STATUS.md)

합성 자료 통과

- [S116-04~05 필요한 자료와 파일 교체](standalone-cards114.md#materials-116)
- [S116-01~03 두 보기와 선택 항목별 패널](standalone-cards114.md#inspector-116)

- [S114-01~09 작업 카드와 회차별 파일 전달](standalone-cards114.md)

- [진행 절차 열기](standalone-resume-20261230.md)
- [절차 삭제](standalone-procedure-delete-20261230.md)
- [S111-01~05 API 결과](standalone-exchange111-20261230.md)
- [초안 실행](standalone-direct-execution-20261230.md)
- [S110-01~06 편집 중 API 호출](standalone-editor110-20261230.md)
- <a id="standalone-http109"></a>[S109-01~24 HTTP·OpenAPI 등록·수정·인증·파일·응답·삭제](standalone-http109-20261229.md) · 2026-12-30
- <a id="standalone-openapi-107"></a>[S107-01~08 OpenAPI 등록·인증](standalone-openapi-20261229.md) · 2026-12-29
- <a id="standalone-105"></a>[S105-01~07 절차·HTTP·분기·확인](standalone-105-20261229.md) · 2026-12-29
- <a id="standalone-100"></a>[S100-01~07 GSOP·자유 배치·분기·보존](standalone-100-20261228.md) · 2026-12-28, 사내 PC 적용 전
- <a id="standalone-96"></a>[S96-01~10 그래프·기준·시뮬레이션](standalone-96-20261226.md#checks)
- <a id="standalone-91"></a>[S91-01~09 수행·입출력·도구](standalone-91-20261224.md#checks)
- <a id="standalone-86"></a>[S86-01~09 실행·편집·인계·보존](standalone-86-20261223.md#checks)
- <a id="standalone-81"></a>[S81-01~12 통합 화면·빌더](standalone-81-20261222.md#checks)
- <a id="standalone-78"></a>[S78-01~06 분기·파일·범위](standalone-78-20261222.md#checks)

<a id="standalone-76"></a>

## 76번 사내 API와 업무 연결 · 2026-12-21

[S76-01~05 합격 기준과 검증 근거](standalone-76-20261221.md#checks) · [화면 기준](../docs/mockups/ees-work/unified-20261216/README.md#intent-76) · [기능 명세](../docs/specs/workflow-knowledge.md#standalone-76)

<a id="standalone-71"></a>

## 71번 GSOP 작업 설정과 실행 · 2026-12-20

[합성 자료와 실행 근거](standalone-71-20261220.md) · [구현 명세](../docs/specs/workflow-knowledge.md#standalone-71)

| ID | 합격 기준 | 판정 |
| --- | --- | --- |
| S71-01 | 시스템을 고른 뒤 초기 화면에서 단계·작업을 붙여넣고 초안 저장·게시·재열기가 된다. | 로컬 통과 |
| S71-02 | 작성 중 API를 등록할 수 있다. 중첩된 목록의 부모와 자식이 올바른 행으로 연결된다. | 로컬 통과 |
| S71-03 | 한 작업에서 여러 API의 결과가 섞이지 않는다. 선별·반복·목록 전달과 호출 한도를 확인한다. | 로컬 통과 |
| S71-04 | 확인과 필수 메모 전에 다음 작업이 잠긴다. 대기 중이던 작업은 재실행 대상이 되지 않는다. 공장 조건으로 제외된 작업은 순서에서만 건너뛴다. | 로컬 통과 |
| S71-05 | 빈 목록·부분 응답·권한 변경·중복 명령과 재시작을 구분한다. 확인한 결과의 출처와 후속 입력 오류 전의 조회 근거가 유지된다. | 로컬 통과 |
| S71-06 | 깨끗한 폴더에서 운영 자료 없이 기동할 수 있다. | Linux 실습판 통과 · Windows 의존성 확인 · 사내 미확인 |
| S71-07 | [같은 전체 검사의 독립 프로그램](standalone-71-20261220.md#windows-delivery)만 별도 설치한다. 커밋·파일·프로세스를 대조하고 기존 환경을 보존한다. | 로컬·Windows 기동 검증 · 사내 적용 전 |
| S71-08 | [기존 PC 주소로 전환](standalone-71-20261220.md#pc-handover) 시 IP 하나와 등록 포트만 쓴다. [사설 대역 밖의 등록 주소](standalone-71-20261220.md#registered-intranet)는 명시적 신뢰와 기존 서비스의 일치 여부를 검증한다. 직원 로그인·권한·재시작을 확인한다. 다른 프로세스는 중지하지 않으며 등록된 이전 서비스로 복귀할 수 있다. | 합성 자료 통과 · 사내 적용 전 |
| S71-09 | [관리자·직원 비밀번호 설정](standalone-71-20261220.md#account-input)은 비어 있지 않은 짧은 값과 긴 값을 보존한다. 공백만으로는 계정을 만들 수 없으며 확인 불일치 후 다시 입력할 수 있다. | 합성 자료 확인 · 사내 적용 전 |
| S71-10 | [직원 가입 신청과 관리자 승인](standalone-71-20261220.md#signup-approval) 전 로그인·업무 접근이 차단된다. 승인 후 신청 범위 안의 그룹·직접 권한만 적용된다. 중복·동시 처리·반려·재신청·재시작·백업을 확인한다. | 합성 자료 통과 · 사내 적용 전 |
| S71-11 | [기존 서버 종료 중단 복구](standalone-71-20261220.md#native-stop)는 첫 전환 실패와 고정 주소를 확인한다. 종료 승인은 등록 대상 하나에 한정하고 이미 종료된 경우 신호를 보내지 않는다. 두 저장소, 관리자 로그인, 기존 주소를 보존하고 변경·취소·백업 실패 때 멈춘다. | 합성 자료 확인 · 적용 보고 후 정확한 SHA와 동료 PC 확인 전 |
| S71-12 | [#204 별도 화면](standalone-71-20261220.md#built-in-training)에서 로그인 뒤 네 업무를 연다. 당시 실습 결과는 화면에서만 유지했다. | 사용자 진입 버튼 확인 · 후속 기준은 S71-13 |
| S71-13 | [71번의 첫 등록](standalone-71-20261220.md#workspace-starters)에서 신규·기존 설치에 4개 절차와 8개 API를 한 번 등록했다. 설비 이상 점검 추가는 S81-12를 본다. 이름 충돌·실패 복구·게시 중지·백업 복원·복제·그룹 권한을 확인한다. 기존 편집기와 실행기에서 선별·반복·사람 판정·기록을 확인하고 외부 호출을 차단한다. | 로컬 합성 자료 확인 · 사내 적용 전 |
| S71-14 | [게시 절차의 작업 흐름](standalone-71-20261220.md#procedure-flow)은 등록 순서를 유지한다. [API 펼치기](standalone-71-20261220.md#procedure-api-flow)에서 호출을 선택하면 같은 작업과 다른 작업의 직접 입출력만 상대 호출 행에 연결한다. 필드 선택, 권한 제한, 만료된 판, 끌기·키보드·터치와 기존 수행 경로를 확인한다. | 로컬 합성 자료 확인 · 사내 적용 전 |
| S71-15 | main 이력순으로 [검증본 선택](standalone-71-20261220.md#verified-upgrade) · 전체 ZIP 2개, [전용](standalone-71-20261220.md#zip-only) 1개 · [화면·Python 캐시 검증](standalone-71-20261220.md#zip-cache) | Git·PowerShell 시험 통과 · 사내 교체 전 중단 |
| S71-16 | [71번 자동 복구](standalone-71-20261220.md#workflow-auto-recovery)는 무응답인 등록 앱만 종료·백업·재기동한다. | 합성 시험 · 사내 미확인 |
| S71-17 | [버전·배포 시각 표시와 갱신 시 입력 보호](standalone-71-20261220.md#script-update) | 사내 3분 미측정 |

<a id="standalone-63"></a>

## 63번 독립 실행판 · 2026-12-17

[구현 범위](../docs/specs/workflow-knowledge.md#standalone-63) · [조건과 시험 근거](standalone-63-20261217.md). 아래 판정은 합성 자료 기준이다.

| ID | 합격 기준 | 로컬 판정 |
| --- | --- | --- |
| S63-01 | 독립 폴더만 빌드하고 패키지로 로그인·새로고침·권한·세션 종료를 확인한다. | 통과 |
| S63-02 | 같은 작업의 입력·출력 경로, 네 메뉴와 모바일 상세를 대조한다. 40단계 마지막 작업까지 탐색한다. | 통과 |
| S63-03 | API와 GSOP를 등록하고 시험·게시·실행한다. 출처와 판정을 다시 읽고 AI 초안은 사람의 확정과 구분한다. | 통과 |
| S63-04 | #195·#196에서 얻은 사본과 독립 앱 백업을 검증한다. 원본이 그대로이며 복원 후 게시본과 실행 기록이 열린다. | 통과 |
| S63-05 | 승인된 사내 환경에서 계정·권한, Windows 기동과 HTTPS, 실제 서비스 연결 및 원복 절차를 확인한다. | 미실행 |

<a id="validation-timing"></a>

## 공개 전 확인

변경한 기능과 실패·권한·재시도 경계를 합성 자료로 확인한다. 배포본은 해당 main 커밋과 일치하는지 검증한다. 실제 사내 설치·로그인은 별도 확인으로 기록한다. [검사 선택 기준](../docs/development-plan.md#active-checks)

<a id="evidence-index"></a>

## 기록 찾기

과거 상태와 당시의 실패 원인은 [전환 전 기록 색인](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#evidence-index)에서 볼 수 있다.

| 찾는 내용 | 이슈·조치·확인 범위 |
|---|---|
| 71번 `api_in_use` | [삭제 차단·수정](standalone-http109-20261229.md#edit-legacy-http) |
| 71번 `verify_release` · `workflow_process_mismatch`, `preflight` · `workflow_health_mismatch` | [기존 앱 확인](standalone-71-20261220.md#workflow-process-mismatch) · [복구](standalone-71-20261220.md#workflow-auto-recovery) |
| 71번 `EES main SHA mismatch` · `workflow_release_incomplete` · `workflow_downgrade_blocked` | [운영 명령의 고정 커밋과 개발 main이 달라진 경우](standalone-71-20261220.md#verified-upgrade) · [71번 ZIP 단독 생성과 선택 검사](standalone-71-20261220.md#zip-only) |
| 71번 `native_stop` · `process_wait port_free=true` · `operation_failed` | [종료 지연과 신원 변경 구분, 고정 주소의 첫 전환 복구](standalone-71-20261220.md#native-stop) |
| 71번 `workflow_init` · `workflow_init_failed` | [관리자 비밀번호 입력과 설치 재시도](standalone-71-20261220.md#account-input) |
| 71번 `workflow_address` · `workflow_private_ipv4_required` | [기존 IP 확인과 실제 수신 상태, 중단·전환·복구 조건](standalone-71-20261220.md#registered-intranet) |
| 63번 업무 지도·절차·실행 기록·도구 | [게시본과 과거 회차, 권한·시험 격리, 긴 절차와 키보드 조작, 편집 취소 뒤 메뉴 재진입](workspace-63-20261217.md) |
