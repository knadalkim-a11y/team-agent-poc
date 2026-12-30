# EES Workflow 개발과 확인

[현재 우선순위](STATUS.md#delivery-plan) · [원본 위치](../README.md#workflow-source) · [검사 선택 근거](../evals/current-development.md)

<a id="active-checks"></a>

## 71번 변경별 검사

최신 main과 비교해 `python scripts/dev_ees.py check --plan`으로 명령과 실행 디렉터리를 확인한 뒤 같은 기준에서 `check`를 실행한다. 원격 이름이 다르면 두 명령에 같은 `--base`를 붙인다. 로컬 검사에서 서비스를 배포하거나 GitHub Actions를 시작하지 않는다.

| 변경 | 기본 범위 | 추가 확인 |
|---|---|---|
| 문서 | 링크와 공백 | 사용법과 실제 동작 |
| React | 전체 웹 단위 시험, 검증된 웹 빌드, 관련 Chromium 시나리오 | 변경한 화면의 작은 너비와 오류 상태 |
| API·저장·권한 | 서버 회귀 시험과 화면 대표 흐름 | 수정한 계약, 중복 요청, 권한 및 기존 자료 보존 |
| Windows 갱신 | 설치·프로세스·배포본 선택·복구 시험 | 기존 명령과 이전 설치본 경로 |
| 검사 도구 | 분류·기록·문서·리뷰 판정 | 혼합 변경과 미분류 입력 |

여러 영역의 수정은 필요한 검사를 합친다. 미분류 경로는 운영·개발 시험과 서버 전체, 웹 빌드 및 대표 업무 흐름을 확인한다. 새 기능은 분류표와 직접 확인할 시나리오를 함께 추가한다. 변경한 시험과 화면별 대표 사례를 합쳐 중복을 제거한다. 브라우저가 없거나 빌드가 실패하면 해당 검증을 완료로 처리하지 않는다. `dist/change-*/checks.json`에서 각 명령의 실제 시간과 결과를 본다.

- 브라우저 시험은 Git 기준 파일과 현재 파일의 함수 정의를 비교한다. 공통 함수를 바꾸면 다른 파일의 별칭과 중간 함수를 거쳐 호출하는 시험까지 포함한다. 매개변수별 사례를 모두 실행한다. 새 파일, 전역 설정, 픽스처, 삭제, 부분 스테이징, 동적 호출처럼 영향 범위가 불분명하면 해당 파일과 참조 파일 전체 또는 전체 시험으로 넓힌다. 서버 변경은 서버 회귀 시험 전체를 유지한다.
- `check`는 웹 소스·설정·잠금 파일·설치한 의존성·Node와 npm 버전·환경 및 기존 결과물의 내용이 같을 때만 이전 로컬 빌드를 쓴다. `REUSE`와 `checks.json`의 `reused`로 확인한다. 웹 단위 시험과 브라우저 검사는 매번 실행한다. 강제로 다시 빌드하려면 `check --rebuild`를 쓴다. 같은 작업 폴더에서 두 웹 검사를 동시에 실행하지 않는다. 배포 ZIP은 별도로 빌드한다.

같은 범위의 작업을 `measure start ui-번호`, `measure finish ui-번호 --rework no`, `measure report ui-`로 기록한다. 수정이 필요했다면 `yes`를 사용한다. 유사 작업 5건 이상에서 중앙값과 재작업 비율을 함께 본다. 일반 화면은 10~15분, 실행 상태 변경은 15~25분이 목표다. 목표를 맞추기 위해 필요한 검증을 생략하지 않는다.

## 작업할 때

Python 3.11 가상 환경에 `standalone/requirements-dev.txt`를 설치한다. 웹 변경은 `standalone/web`에서 `npm ci`로 잠금 파일을 설치한다. 브라우저 검사를 할 때는 `chromium` 명령 또는 `EES_CHROMIUM` 환경 변수로 실행 파일을 지정한다. [개발 환경과 전 범위 검사 방법](../standalone/README.md#개발과-검증)을 참고한다.

저장소 루트에서 기본 비교 대상 `origin/main`을 최신으로 가져온 다음 변경 범위를 확인한다.

```shell
git fetch origin main
python scripts/dev_ees.py context tools
python scripts/dev_ees.py check --plan
python scripts/dev_ees.py check
```

- `context`에 `tools`, `authoring`, `execution`, `dashboard`, `core`, `delivery`, `dev` 중 하나를 지정한다. 제품 소스와 시험 위치를 찾을 수 있다.
- `check --base <Git 참조>`는 공통 조상부터 작업 중인 파일, 스테이징한 파일, 추적 전 파일을 확인한다. 삭제·이름 변경도 포함한다. `--plan`은 실행할 명령만 보여 준다. 빌드 실패나 검사 도중 HEAD 변경은 성공으로 처리하지 않는다.
- `build`는 웹 검사와 빌드를 거쳐 로컬 앱 ZIP을 만든다. Windows 배포는 [수동 배포 절차](ai-development-details.md#delivery)를 따른다.

<a id="parallel-review"></a>

## PR 리뷰와 검사를 함께 진행할 때

1. 같은 목적의 작은 변경을 한 PR로 묶는다. 승인된 PR을 연 뒤 자동 리뷰가 진행되는 동안 해당 커밋에서 `python scripts/dev_ees.py check`를 실행한다. 시작과 끝에 작업 트리가 깨끗해야 결과를 병합 확인에 쓸 수 있다.
2. `python scripts/dev_ees.py ready <PR번호> --checks <결과폴더>`에 `check`가 표시한 `dist/change-…` 폴더를 넣는다. 이 명령은 현재 main과 PR의 커밋, 변경 경로, 필요한 명령 전체와 성공 여부, 공식 리뷰 커밋과 미해결 의견을 대조한다. 리뷰만 대기 중이면 같은 결과 폴더로 `ready`만 다시 실행한다. 커밋 또는 기준이 바뀌면 최신 main을 반영하고 해당 커밋에서 다시 검사한다.
3. `ready <PR번호>`만 쓰면 GitHub 상태만 조회한다. 직접 대조할 때도 위 항목을 모두 확인한다. 요청한 수동 CI 결과를 별도로 확인하고 승인된 병합에 검토한 SHA를 지정한다. 두 명령 모두 PR 생성·병합·배포를 실행하지 않는다.

## 자동화 비용과 실패 확인

배포를 요청받으면 대상 main의 유효한 ZIP부터 찾는다. [ZIP 전용 실행](https://github.com/knadalkim-a11y/team-agent-poc/actions/workflows/ees-workflow-zip.yml)은 Windows용 패키지와 운영 명령을 확인하고 게시한다. [수동 전체 검사](https://github.com/knadalkim-a11y/team-agent-poc/actions/workflows/ees-workflow-checks.yml)는 GitHub에서 따로 요청할 때만 실행하고 배포본을 게시하지 않는다. PR과 병합은 두 실행을 자동으로 시작하지 않는다.

실행 중인 요청에 영향을 줄 수 있는 수정은 임시 저장소와 합성 API로 한 번 수행한 뒤 재선택·중복 제출·실패 후 재개를 검증한다. 앱 소스가 정상이라도 패키지에서 빠진 모듈이 있을 수 있다. [격리한 ZIP에서 가져오기](../standalone/tests/test_package.py)로 확인한다.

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
