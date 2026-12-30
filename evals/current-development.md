# 독립 실행판 개발 및 배포 검증

## 2026-12-30 · 검사 선택

[작업 전 main](https://github.com/knadalkim-a11y/team-agent-poc/tree/7a5b9f9c7ed6216b48178ef2b4fb8e4d56d2f844)의 첫 부모 기준 최근 병합 12건(#236~247)의 양쪽 파일명을 `git diff --no-renames --name-only`로 추출했다. 기준 코드가 12건 모두 미분류 quick으로 보냈다. 이 중 제품 경로와 Markdown만 바뀐 9건은 #238~245, #247이다. [새 선택기](../scripts/ees_scope.py)는 9건 모두 웹 검사, 서버 변경이 포함된 6건 모두 서버 검사를 선택했다. 그 9건에서 과거 제품 quick 선택은 0건이다. 경로 분류 대조이며 모든 과거 PR을 재실행한 수치는 아니다.

Python 3.11의 개발 도구 시험에서 이전 빌드 모듈을 필요할 때만 불러오도록 바꾼 뒤 시험이 과거 전역 이름을 참조해 한 건 실패했다. 같은 지연 로딩 경로를 사용하도록 고쳐 개발 도구 82건을 통과했다. 전체 작업 시간과 재작업률은 [측정 기준](../docs/development-plan.md#active-checks)에 따라 이후 같은 유형의 실측을 쌓는다.

<a id="operator-71"></a>

## 2026-12-30 · 운영 도구 검증

정리 전 main을 [브랜치](https://github.com/knadalkim-a11y/team-agent-poc/tree/archive/openwebui-legacy)와 [태그](https://github.com/knadalkim-a11y/team-agent-poc/tree/legacy-openwebui-final)로 보존했다. 둘 다 `7a5b9f9c7ed6216b48178ef2b4fb8e4d56d2f844`이다. 회사 PC·업무 자료는 Git 보존 대상에 포함하지 않는다.

- 기존 빌드 모듈이 없으면 갱신 도구를 가져오지 못했고, 이전 전체 워크플로를 찾을 수 없으면 71번 ZIP 조회 전 종료됐다. 같은 조건을 [운영 도구 시험](../tests/test_ees_deploy_workflow.py)에 넣었다. 권한 오류, 응답 위변조, 부적합한 배포물은 계속 거부한다.
- 원래 관리 경로와 서명한 설정, 포트, Windows 계정의 보호 파일을 사용한다. 이전 앱을 대상으로 명시적으로 전환·복구하는 경우에는 별도 검사를 유지한다. 새 등록은 기존 폴더와 파일을 덮어쓰지 않는다.
- 신규 시험이 다운로드 단계에서 만드는 임시 설치 경로를 건너뛰어 처음에 실패했다. 모의 Actions 응답에서 ZIP을 내려받는 경로로 수정한 후 통과했다.
- Python 3.11과 PowerShell 7.7.1에서 `python scripts/dev_ees.py check`로 210건 중 204건 통과, Windows 전용 등 6건 미실행. 기존 명령, 구버전 재호출, 설정 검증, 합성 ZIP, 서비스 실패 복구를 포함한다. 현장 적용, 실제 계정과 네트워크는 사용하지 않았다.

<a id="retire-build"></a>

## 2026-12-30 · 이전 앱 빌드 제거

전환 직전 358개 파일이 보존 태그와 바이트 단위로 동일함을 대조한 뒤 기존 제품 소스·빌더·전용 시험을 현재 트리에서 제외했다. 과거 [검증 원문](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md)은 태그에서 찾는다. 기존 관리 도구가 먼저 조회하는 워크플로 파일 이름을 남겼다. 해당 파일은 수동 전체 검사에서만 호출하고, 배포물을 게시하지 않는다. 기존 설치에서 명시적으로 원래 프로그램으로 돌아갈 때만 이전 프로그램의 영수증과 파일 목록을 읽는다.

- 배포·복구 시험에서 모의 프로세스가 과거 라이브러리를 요구해 실패했다. 현재 설치에 있는 패키지를 이용해 외부 의존성 로딩을 확인하도록 수정했다. 복구 시험 11건이 통과했다. 커밋 지정 설치도 ZIP 단독 생성본을 검증한다. 잘못된 출처·해시, 중단된 다운로드, 다른 버전의 파일과 잘못된 복구 경로를 거부한다.
- Python 3.11, PowerShell 7.7.1과 임시 저장소를 사용했다. 웹 시험 374건과 TypeScript·Vite 빌드가 통과했다. 실제 Chromium에서 합성 POST 도구를 등록해 게시하고, 진행 중인 절차를 다시 열고, 절차 삭제 뒤 연결 도구와 기록을 확인했다. 세 시나리오 모두 통과했다.
- 전체 운영·개발 시험 329건 중 317건 통과, Windows 전용 등 12건 미실행. [이전 main](https://github.com/knadalkim-a11y/team-agent-poc/tree/7a5b9f9c7ed6216b48178ef2b4fb8e4d56d2f844)에서 소스 실행은 가능하지만 독립 ZIP의 서버 가져오기가 실패했다. `response_files.py`가 패키지 목록에서 빠져 있었다. [목록](../standalone/scripts/package.py)에 모듈 하나를 추가하고 깨끗한 프로세스에서 패키지 검사를 다시 실행했다. 이제 [ZIP 게시 전](../.github/workflows/ees-workflow-zip.yml)에 설치 폴더만으로 서버를 불러온다. 누락·변조·중복 ZIP 거부를 포함한 배포본 검사 4건도 통과했다.
