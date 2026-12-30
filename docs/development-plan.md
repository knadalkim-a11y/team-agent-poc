# EES Workflow 개발과 확인

[현재 우선순위](STATUS.md#delivery-plan) · [원본 위치](../README.md#workflow-source) · [검사 선택 근거](../evals/current-development.md)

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

여러 영역의 수정은 필요한 검사를 합친다. 미분류 경로는 운영·개발 시험과 서버 전체, 웹 빌드 및 대표 업무 흐름을 확인한다. 새 기능은 분류표와 직접 확인할 시나리오를 함께 추가한다. 변경한 시험 파일을 포함하고 중복 명령은 한 번만 실행한다. 브라우저가 없거나 빌드가 실패하면 해당 검증을 완료로 처리하지 않는다. `dist/change-*/checks.json`에서 각 명령의 실제 시간과 결과를 본다.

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
- `python scripts/dev_ees.py ready <PR 번호>`는 gh로 PR과 같은 커밋의 공식 리뷰 결과 및 미해결 의견을 확인한다. 로컬 검사 결과와 수동 실행 결과는 따로 대조한다. 병합할 때 마지막으로 확인한 SHA를 지정한다.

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
