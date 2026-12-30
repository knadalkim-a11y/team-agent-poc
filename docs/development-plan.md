# EES Workflow 개발 개선 계획

개발 AI가 같은 파일을 다시 찾는 시간과 잘못된 전제로 만드는 시안, 병합 직후의 수정 PR을 줄인다. 기준은 2026-12-13의 [main 5b16c9b](https://github.com/knadalkim-a11y/team-agent-poc/commit/5b16c9bed0aa0e211e211596707e608794572414)다. 제품의 진행 순서는 [현재 상태](STATUS.md#delivery-plan)에 둔다.

## 적용 기준

| 순서 | 이번 변경 | 효과를 확인하는 방법 |
|---|---|---|
| 1. 시작 | [공통 지침](../AGENTS.md)은 짧게 두고 [상세 절차](ai-development-details.md)는 해당 작업에서만 읽는다. | 공통 지침이 Windows 줄바꿈에서도 32 KiB 이내인지 시험한다. 현재 상태는 ‘다음 하나’까지 먼저 읽고 관련 항목을 검색한다. 두 필수 문서의 기존 합계는 61,867바이트다. |
| 2. 설계 | 제품 입력부터 저장·조회까지 대표 사례 하나를 따라간다. 병렬 초안은 화면명과 판으로 구분한다. | [기한이 있다고 가정해 네 판을 다시 그린 사례](../evals/figma-product-parity-20261111.md#progress-board-deadline-premise-20261208)처럼 기존 기능으로 설명한 값을 실제로 얻을 수 있는지 확인한다. 새 제안은 표시한다. |
| 3. 구현 | 기능별 원본·시험을 함께 찾고, 변경 범위에 맞는 로컬 검사를 실행한다. | 분류하지 않은 코드나 공통 CSS가 섞이면 빠른 검사 전체로 돌아간다. GitHub Actions는 요청한 경우에만 수동 실행한다. |
| 4. 병합 | PR의 마지막 커밋과 리뷰가 가리키는 커밋을 대조한다. 수동 검사를 요청했다면 그 실행 결과도 대조한다. | [리뷰가 늦은 #162](https://github.com/knadalkim-a11y/team-agent-poc/pull/162)와 [이전 커밋을 검토한 #164](https://github.com/knadalkim-a11y/team-agent-poc/pull/164)를 재현한다. 병합 요청과 추가 검증은 별도로 확인한다. |

<a id="active-checks"></a>

## 71번 변경별 검사

최신 main과 비교해 `python scripts/dev_ees.py check --plan`으로 명령과 실행 디렉터리를 확인한 뒤 같은 기준에서 `check`를 실행한다. 원격 이름이 다르면 두 명령에 같은 `--base`를 붙인다. 로컬 검사에서 서비스를 배포하거나 GitHub Actions를 시작하지 않는다.

| 변경 | 기본 범위 | 추가 확인 |
|---|---|---|
| 문서 | 링크와 공백 | 사용법과 실제 동작 |
| React | 전체 웹 단위 시험, 제품 빌드 한 번, 관련 Chromium 시나리오 | 변경한 화면의 작은 너비와 오류 상태 |
| API·저장·권한 | 서버 회귀 시험과 화면 대표 흐름 | 수정한 계약, 중복 요청, 권한 및 기존 자료 보존 |
| Windows 갱신 | 설치·프로세스·배포본 선택·복구 시험 | 기존 명령과 이전 설치본 경로 |
| 검사 도구 | 분류·기록·문서·리뷰 판정 | 혼합 변경과 미분류 입력 |

이전 제품과 섞이면 해당 검사도 합친다. 새 기능은 분류표와 직접 확인할 시나리오를 함께 추가한다. 변경한 시험 파일을 포함하고 중복 명령은 한 번만 실행한다. 브라우저가 없거나 빌드가 실패하면 해당 검증을 완료로 처리하지 않는다. `dist/change-*/checks.json`에서 각 명령의 실제 시간과 결과를 본다.

같은 범위의 작업을 `measure start ui-번호`, `measure finish ui-번호 --rework no`, `measure report ui-`로 기록한다. 수정이 필요했다면 `yes`를 사용한다. 유사 작업 5건 이상에서 중앙값과 재작업 비율을 함께 본다. 일반 화면은 10~15분, 실행 상태 변경은 15~25분이 목표다. 목표를 맞추기 위해 필요한 검증을 생략하지 않는다.

## 한 작업에서 쓰는 명령

저장소 루트에서 필요한 명령만 쓴다. 기존 Windows 서버 명령은 그대로다. 아래 개발 명령은 서버를 설치·기동하지 않는다.

```shell
python scripts/dev_ees.py context tools
python scripts/dev_ees.py check --plan
python scripts/dev_ees.py check
python scripts/dev_ees.py mock progress
python scripts/dev_ees.py ready 174
```

로컬 또는 수동 CI에서 `quick`을 실행하면 서비스 시험과 나머지 시험을 두 묶음으로 동시에 실행한다. 한쪽이 실패해도 각 시험 기록과 `quick.json`에 결과를 남긴다. 작업 순서에 따른 오류를 조사할 때는 `python tests/ees_delivery_suite.py --quick --output dist/quick-serial`로 같은 범위를 순서대로 실행한다. 병렬 비교에는 다른 출력 폴더와 `--parallel`을 사용한다.

- **context** 입력값은 `tools`(API), `authoring`(절차 편집), `execution`(실행), `dashboard`(대시보드), `core`(상태와 저장), `confluence`(문서 조회), `frontend`(공통 화면), `dev`(개발 도구)다. [경로와 시험 표](../scripts/ees_changes.py)가 탐색과 검사 선택에 함께 쓰인다. 의존성을 모두 추론하지 않으므로 표시한 추가 검증 조건도 확인한다.
- **check** 기본 기준은 로컬 `origin/main`과 HEAD의 공통 조상이다. 최신 원격을 먼저 확인하고 필요하면 `--base <참조>`를 쓴다. 커밋·스테이징·작업 트리·추적 전 파일을 고려한다. `--plan`은 실행 없이 범위를 보여 준다. 겹치는 기능의 시험은 합쳐서 한 번 실행한다. 공통 CSS·빌드·권한 정책과 미분류 경로는 `quick` 전체를 실행한다. 대시보드 목업 묶음이 바뀌면 해당 화면의 브라우저 검사도 실행한다. 검사에는 Git과 [시험 환경](../versions.md#독립-자동-시험-환경)이 필요하다. `dist/change-*/checks.json`에 선택 결과·실행 시간·종료 코드가 남는다. 개별 JavaScript 시험도 CI와 같은 방식으로 결과 요약(TAP)을 읽는다. 종료 코드가 0이어도 통과한 시험이 없거나 건너뜀·누락이 있으면 실패한다. 건너뛴 Python 시험은 별도 집계한다. 실패 시 같은 폴더의 번호별 로그를 본다. 로그는 로컬에만 두고 PR에는 관련 결과와 미실행 범위만 적는다.
- **화면 시험 준비**는 화면 소스·Native 시험을 바꿨거나 변경이 없을 때 `check --plan`에서 확인한다. 현재 Python과 [제품 통합 검사](../.github/workflows/ees-delivery.yml)의 고정 패키지, 브라우저 실행 파일(`EES_TEST_CHROME` 또는 `google-chrome`), 제품 휠(`EES_TEST_BRANDING_DIR`, 기본 `dist/branding`)을 확인한다. 휠은 화면 입력 지문·업무 모듈·파일 해시를 대조한다. 별도 화면 빌드의 manifest가 있으면 그 입력 지문도 비교한다(`EES_TEST_FRONTEND_DIR`, 기본 `dist/frontend`). 설치·기동 없이 확인한 참고 정보다. 제품용 Python이 따로 있으면 그 환경에서도 계획을 확인한다. 실제 통합 시험과 배포 검증은 별도로 실행한다.
- **mock** [셋업 27번](mockups/ees-work/design-mock-src/27-progress.html)은 `progress`, [장애대응 28번](mockups/ees-work/design-mock-src/28-incident.html)은 `incident`다. Node Playwright와 Chromium으로 메타데이터에 등록된 원본과 HTML의 해시를 확인하고, 그 판의 HTML에서 화면 크기·검사 항목과 캡처 목록을 재검한다. 편집 중인 초안은 기존 빌더와 개별 화면 검사로 검토한다. `--wheel <고정 wheel>` 또는 `--fonts-dir <글꼴 폴더>`와 fontTools·Brotli가 있으면 별도로 빌드해 줄바꿈을 맞춘 뒤 HTML까지 대조한다. `dist/mock-*/`에서 캡처와 검사 결과를 확인한다. 승인된 판의 파일과 기존 증거는 덮어쓰지 않는다.
- **ready** 예시의 번호는 대상 PR 번호로 바꾼다. 이 저장소를 조회할 수 있는 GitHub CLI(`gh`)로 [병합 준비 상태](../scripts/ees_pr_ready.py)를 읽는다. `READY`(0)는 조회 당시의 조건 충족, `HOLD`(1)는 미완료·확인 필요, `CHECK_FAILED`(2)는 조회 실패다. 요약이 없거나 형식이 바뀌면 통과로 추정하지 않는다. 댓글 100개 이상 또는 한 페이지에 담기지 않는 정보는 직접 확인한다. GitHub 연결만 있는 환경에서는 마지막 커밋·공식 리뷰 요약·미해결 대화를 PR에서 직접 대조한다. 로컬 검사와 [요청한 수동 검사](03-openwebui-native-agent.md#ci-scopes) 결과는 `ready`와 별도로 확인한다. 병합 요청이 있으면 확인한 SHA를 병합 조건으로 전달한다. 이 명령은 브랜치 보호를 설정하거나 병합을 실행하지 않는다.

## 설계와 구현이 함께 쓰는 예시

[합성 셋업 5개 작업](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/fixtures/ees_progress_example.json)을 [제품 회귀 시험](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_progress_example.py)과 다음 대시보드 설계에서 재사용한다. 한 작업은 적용 제외, 두 작업은 완료, 하나는 부분 결과 확인, 하나는 확인 대기다. 남은 작업 수는 사람이 부분 결과를 확인할 때 2에서 1로 줄고 완료 수는 2로 유지된다. 완료만 세면 50%, 확인한 부분 결과까지 세면 75%다. 두 값은 표시 후보이며 기존 목업과 집계 규칙은 유지한다.

[백업 이력 조회 예시](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/fixtures/ees_workflow_examples.json)를 [세 가지 시험](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_workflow_examples.py)에서 임시 SQLite와 로컬 HTTP 서버로 재현한다.

| 상황 | 기대 결과 |
|---|---|
| 관리자가 조회 라인을 고정값으로 바꿔 임시 저장한 뒤 다시 연다. | 편집본만 바뀐다. 이미 게시한 절차와 진행 중인 회차는 원래 입력 방식을 유지한다. |
| 사용자가 ‘라인 A/2’를 조회한다. 다음 작업에서 조회 결과의 이름을 쓴다. | 입력을 빠뜨리면 첫 호출을 막는다. 결과를 확인하기 전에는 다음 호출을 막고 확인한 뒤에는 `nightly-ok`를 전달한다. |
| 첫 요청에 503이 돌아오고 사용자가 다시 실행한다. | 실패와 성공 이력이 모두 남는다. 성공한 결과는 사람의 확인을 기다린다. |

## 시간·토큰·재작업 측정

비교하려는 작업만 시작과 종료를 기록한다. 같은 종류끼리 구분할 수 있도록 영문 소문자·숫자·하이픈·밑줄로 짧은 식별자를 붙인다. 각 작업에 새 식별자를 쓴다.

```shell
python scripts/dev_ees.py measure start api-174
python scripts/dev_ees.py measure finish api-174
python scripts/dev_ees.py measure report api-
```

- **경과 시간**은 시작부터 종료까지의 초다. 대기와 중단 시간도 포함한다. 검사만 걸린 시간은 `check`의 명령별 기록으로 살핀다.
- **사용량**을 알면 종료 명령에 `--tokens 입력수 출력수`를 붙인다. `--usage-stdin`을 쓰면 표준 입력으로 작업 전체의 `input_tokens`와 `output_tokens`가 있는 JSON 객체 하나를 받는다. 두 수가 `usage` 안에 있어도 된다. 입력에 포함된 캐시 사용량을 다시 더하지 않는다. 전체 합계를 확인할 수 없으면 생략한다. 대화나 도구 로그 전체를 넣지 않는다.
- **재작업률**은 확인한 작업 중 잘못된 전제나 결함으로 이미 수행한 일을 다시 한 작업의 비율이다. 종료 시 해당하면 `--rework yes`, 발생하지 않았으면 `--rework no`를 붙인다. 정상적인 시안 변경과 추가 요구는 제외한다. 판단 전이면 생략한다.
- **보고서**는 종료한 작업의 시간 중앙값, 토큰 합계의 중앙값과 표본 수, 재작업 건수·판단한 건수·비율을 표시한다. 미입력은 해당 지표의 분모에서 빠진다. 진행 중인 작업은 `pending`에만 센다. 자료는 Git에서 제외한 `dist/sessions/`에 누적하고 동일 ID로 덮어쓰지 않는다.

[측정 기록과 정리 근거](../evals/no-run-mode-20261102.md#dev-loop-20261213)에서 고정 문서량, PR 생성부터 병합까지의 시간, 병합 후 수정과 작업별 측정을 구분한다. 검사 환경과 범위가 다른 값은 합산하지 않는다. 기존 테스트 ID와 과거 실패 기록은 보존한다.
