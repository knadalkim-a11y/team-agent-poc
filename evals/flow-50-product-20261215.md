# 등록 미리보기와 게시 업무의 값 전달

2026-12-15. 기준 main `f2935d31eff2`, [48번 3판](../docs/mockups/ees-work/registration-pair-20261215/README.md), [50번 1판](../docs/mockups/ees-work/flow-20261215/README.md#제품-적용-기준), [제품 명세](../docs/legacy/shared-tools.md#published-gsop-40), [합격 기준](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-usability). 개발 환경에서 만든 합성 데이터만 사용했다.

## 실제 제품 화면

브라우저에서 연 합성 점검 절차와 등록 화면이다. 메뉴를 펼치고 대화를 닫은 상태에서 캡처했다.

| 화면 | 확인할 부분 |
|---|---|
| [업무 · 1,920×1,200](artifacts/flow-50-product-20261215/work.png) | 설비 코드와 조회 번호를 함께 쓰는 작업, 수신 기록이 없는 두 건 |
| [전달 경로 · 1,920×1,200](artifacts/flow-50-product-20261215/trace.png) | `M-10259`가 다음 작업의 `ids[258]`로 들어간 기록 |
| [업무 절차 · 1,920×1,140](artifacts/flow-50-product-20261215/procedure.png) | 교대 점검의 두 번째 작업과 알람 조회 결과 미리보기 |
| [도구 등록 · 1,640×1,200](artifacts/flow-50-product-20261215/tool.png) | API 경로와 입력·응답 이름을 설정하는 동안 확인할 두 행의 예시 |

## 대조 조건과 판정

- [지정한 시안 원본](https://github.com/knadalkim-a11y/team-agent-poc/commit/5056e5063b2b6fe4f83b085d623985d608feb706)과 [제품 UI 및 시험](https://github.com/knadalkim-a11y/team-agent-poc/commit/28d7ee8dc7a1ce2c4a991f03f3b7f3ab0e2e830d)을 분리했다. 기존 테마와 계정·권한·저장·실행 규칙은 유지한다.
- 실제 제품을 고정한 Open WebUI `0.11.3`과 원본 프런트엔드 `2a960a59fe1d`에서 빌드했다. Python 3.11.18, Node 22.16.0, npm 10.9.2, Linux Chromium 156을 사용했다.
- 1,920×1,080과 1,366×768에서 메뉴를 펴고 대화를 닫은 상태로 업무·업무 절차·도구 화면을 비교했다. 1,920px에서 대화를 열고, 1,366px에서 대화와 축소 메뉴를 함께 열어 편집 영역이 좁아진 경우를 확인했다. 400×840은 축소 메뉴로 살폈다. 좁은 화면에서 결과 표는 표 안에서만 가로로 스크롤한다.
- 48-01·02. 작업 선택과 미리보기 이동, 접고 펴기, 입력 출처와 결과 필드 편집, 연결된 필드 해제 차단, 취소·저장과 다시 열기를 확인했다. 설비 알람 조회 예시 두 행을 작업 미리보기에서 대조했다. 주소 변수는 저장 때와 같은 방식으로 읽었다. 등록 도중에 예시를 바꾸어도 API 호출이나 저장은 일어나지 않았다.
- 50-01. 합성 40단계 절차의 35호기 작업을 찾고 목록의 선택 위치로 돌아왔다. 400px에서 API 이름으로 찾아 이동했다. 한 단계에 작업이 여러 개인 점검표에서는 작업별 확인 버튼과 시작 버튼을 별도로 확인했다. 완료·미완료 필터, 빈 검색 결과, 전체 접기·펼치기, 키보드 포커스 복귀를 확인했다. 같은 회차를 새로 조회해도 닫아 둔 표가 닫힌 채로 유지됐고 다시 열면 이전의 2페이지가 보였다.
- 50-02. 인터락 점검의 3단계·5작업을 저장·검사·게시했다. 로컬 HTTP 서버의 실제 요청을 대조했다. `/equipment`의 설비 코드 120개와 `/batches`의 조회 번호 `EES-0910`이 각각 `/messages`의 `targets`와 `batch`로 전달됐다. 송신 건수 1,248을 조회 번호로 쓰지 않았다. 추출된 메시지 328개의 ID가 `/unmatched`의 `ids`와 순서대로 일치했다. ‘기록 없음’ 두 건 중 `M-10259`의 `ids[258]`을 확인했다. 담당자 검토는 별도의 API 호출 없이 참고용으로 표시한다.
- 50-02의 중복값 검사에서는 별도 40단계 절차에서 같은 번호가 9번째와 103번째에 등장했다. 시간 분포를 유지하며 ‘기록 없음’ 두 행으로 좁힌 뒤 두 번째 행을 열면 `ids[102]`가 보였다. 닫은 뒤 해당 행으로 포커스가 돌아왔다. 선택하지 않은 행이 중간에 있는 경우도 UI 단위 시험으로 분리했다.
- 50-03. 선행 작업만 다시 실행해 값을 한 건으로 바꿨다. 후속 작업은 재검토 상태였고 ‘당시 328개’와 ‘현재 M-20980’이 함께 보였다. 이전 1차 기록을 열어도 요청은 총 세 번이고 저장된 회차 리비전은 그대로였다. 같은 건수에서 위치만 바뀌는 경우와 접근 제한, 누락된 기록, 잘못된 출처는 UI 단위 시험으로 대조했다.

## 시안과 제품의 차이

시안의 예시 계정·탭·라우팅은 제품의 계정·기존 메뉴·게시본 선택으로 대조했다. 업무별 그림을 따로 두지 않는다. 제품은 실제 저장된 작업, 명세와 API 응답만 투영한다. 예시 응답과 실행 기록을 섞지 않고, 응답에 없는 수신 여부·장애 판정·처리 시간은 계산하지 않는다. 저장 기록이 없으면 ‘자동 입력’은 설정 또는 다음 호출에 쓸 수 있는 값이다. 실행 당시 사용 여부는 수신 시도의 근거로만 표시한다.

## 발견한 문제와 수정

- 첫 제품 통합 검사는 CLI 자식 프로세스가 기동 중 종료됐다. 이때 고정 패키지는 부모 프로세스의 `PYTHONPATH`로 제공했다. 동일한 고정 버전들을 CLI가 사용하는 격리 Python 환경에서 직접 읽도록 구성한 뒤 설치·업그레이드 검사를 마쳤다. 제품의 기동 코드는 바꾸지 않았다.
- 기존 점검표에도 집중 보기를 적용하자 한 단계 안의 다른 작업 버튼이 보이지 않았다. 한 단계는 작업들을 함께 열고 여러 단계에서는 작업별 보기로 시작하도록 바꿨다. 좁은 화면에서 두 줄로 바뀐 시작 버튼도 우측에 정렬했다.
- 단계 이동 뒤 기존 화면의 접힘 상태를 새 작업에 복원하면서 결과 표가 닫혔다. 새로 선택한 결과의 열림 상태와 기존 결과의 검색·페이지를 구분하고, 표시할 행은 현재 권한으로 받은 결과에서 다시 채웠다. 결과 내용은 다른 회차로 복사하지 않는다.
- 편집 화면의 이전 열 배치 때문에 도구 이름과 변경 버튼 사이에 빈 공간이 생겼다. 새 미리보기 폭에 맞춰 같은 줄에 배치했다. 기존의 가로 두 열 검사도 새 편집 영역·미리보기의 폭과 세로 순서, 좁은 창의 레이블·저장 버튼·넘침 검사로 갱신했다.
- 이전 수신 기록과 새 입력값의 시점이 섞여 보였다. ‘이전 결과 사용’과 ‘현재 확정값’을 나누고 이력이 있는 경우에만 비교를 제공한다.

## 재현 경로

[브라우저 회귀 시험](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_api_catalog_native.py)의 `test_flow50_index_filters_and_traces_duplicate_values_in_a_long_published_procedure`와 `test_open_workflow_connect_apis_and_persist_handoff`, [업무 실행](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_work_figma_runtime_ui.cjs)과 [업무 절차·도구 등록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_work_authoring_ui.cjs)의 `50 ·` 시험을 사용한다. 네 경로가 있는 인터락의 요청 순서와 화면 대조는 로컬 추가 검사다. 사내 설치·실계정·사내 API, 처음 사용하는 담당자의 관찰 시험은 수행하지 않았다.

## 제품 빌드와 자동 검사

로컬 제품 wheel은 `open_webui-0.11.3+ees.14`, SHA-256 `24b797f90e436297c3586201e870f68b0f2d30050a0be97dd05d3d5b226854c8`이다. 고정 패키지 201개의 버전을 맞춘 환경에서 실행했다. 아래 묶음은 서로 겹치므로 하나의 건수로 합산하지 않는다.

| 실행 | 결과 |
|---|---|
| `python scripts/dev_ees.py check` | 변경 범위·문서·시험 ID 감사와 빠른 검사 통과. Python 1,487건 성공, 107건 조건부 제외 |
| `node --test --test-reporter=spec tests/test_ees_work_*.cjs` | 669건 통과 |
| `tests/test_ees_frontend_build.py`, `tests/test_build_design_mock.py`, `tests/test_ees_branding_build.py` | 실제 패치한 원본과 고정 wheel, 글꼴이 있는 상태에서 78건 통과 |
| `tests/ees_delivery_suite.py --suite native-compose --parallel` | 업무·절차·도구·셸 138건 통과 |
| `native-account`, `native-execution`, `native-work` | 각각 34건, 5건, 12건 통과. 위 화면 묶음 포함 189건 중 건너뛴 시험 없음 |
| `tests/ees_work_integrated_app.py`, `tests/ees_work_native_chat.py` | 제품 통합 26단계와 대화 통합 20단계 통과. 새 설치, 이전 설치본의 기록 유지, 화면 입력, 대화 복원과 접근 제한 확인 |

빠른 검사에서 처음 제외된 항목 중 92건은 조건을 갖춰 추가 실행했다. 위의 원본·브랜딩·글꼴 18건, 실제 원본 wheel의 자산·권한 64건, `a443d30c`의 ees.10과 `991cdb1d`의 ees.11을 사용한 보존·기록 호환성 8건, 실제 uv·NLTK 2건이 통과했다. 나머지 15건은 Windows 또는 PowerShell이 필요한 배포·환경 시험이다. 이번 Linux 작업에서 실행하지 않았다. 사내 배포 요청 파일과 설치 절차는 변경하지 않았다.
