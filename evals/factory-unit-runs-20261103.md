# 진행 건 공동화 1단계 검증

<a id="factory-unit-runs-20261103"></a>

## 범위와 기준

- 날짜: 2026-11-03. 기준 main `253cb3c6a16880aeb8be7113ecb7006a6f15585c`(#115 병합). 브랜치 `feat/factory-unit-runs-20261103`.
- [사용자 결정 원문·구현 단계·명세 밖 결정](../docs/mockups/ees-work/TASK.md#factory-unit-runs-20261102), [공용 도구 규칙](../docs/legacy/shared-tools.md). 1단계는 진행 건 접근만 바꾸며 도구 인증과 근거 공개는 2단계다.
- 공장·시스템의 viewer 읽기, participant 처리. owner/sharing 기존 값 보존, 새 시작 공유 인자 무시. 같은 업무·실제 단위의 중복 검사, 장애대응/이전 periodic/emergency 예외, 예전 중복 목록 보존. 내 업무 담당 충돌 보호, 종료·취소 기존 거부 조건 유지.
- 저장 형식/이관 없음. 구프로그램은 owner/sharing 권한을 다시 적용하므로 새 공동 진행 정책을 지원하지 않는다. 사용자 대화·UI·개인 PAT 근거·예약 권한·옛 cases는 변경하지 않는다. frontend 패치 변경 없음.

## 환경과 명령

Linux 격리 작업 사본, Python 3.11.17 `.venv`, Node 22.22.0. Python 의존성은 `.github/workflows/ees-delivery.yml` 고정 목록을 설치했다. CI의 Node 22.16.0과 다르다. 실제 Native wheel·Chrome·Windows가 이 로컬에 없어 관련 시험은 CI에서 실행한다.

| 명령 | 결과 |
|---|---|
| `.venv/bin/python tests/ees_delivery_suite.py --suite services --output /tmp/unit-runs-services` | Python 505통과·실패0·3건너뜀. 포함된 Node 스크립트 전부 성공 |
| `node --test tests/*.cjs` | 672/672 통과 |
| `.venv/bin/python tests/ees_delivery_suite.py --suite contracts --output /tmp/unit-runs-contracts` | 58통과·실패0·52건너뜀(Native wheel 등 필요) |
| `.venv/bin/python tests/ees_delivery_suite.py --suite platform --output /tmp/unit-runs-platform` | 639통과·실패0·97건너뜀(Native/Windows/patched source 등 필요) |
| `.venv/bin/python -m unittest discover -s tests -p 'test_ees_work_workspace.py'` | 경계 검사 추가 후 81/81 통과 |
| `.venv/bin/python -m unittest discover -s tests -p 'test_ees_work_figma_contracts.py'` | 비공개 근거 보강 후 24/24 통과 |

`python scripts/check_docs.py`: 29파일·오류0·검토 후보0. `python tests/ees_delivery_suite.py --audit --output /tmp/unit-runs-audit`: 기존1332/현재1591·오류0. `git diff --check` 통과.

로컬 건너뜀은 성공으로 계산하지 않는다. 최종 커밋의 전체 필수 CI·Native 화면 검증 결과는 PR에서 기록한다. 사내 배포·실제 사용자 검수는 미실행이다.

## 확인한 동작과 기존 시험 수정

- A가 공장 A의 준비·배포 두 단계를 완료하면 B의 목록/내 업무/진행 상세가 같은 ID·2단계 완료를 보이고 B가 후속 단계를 완료·종료한다. viewer는 읽기만 가능하며 claim/확정/종료/취소는 거부된다.
- 공장 시작과 시스템 시작 경쟁은 하나만 성공한다. 명시적인 시스템 공통은 공장을 골라도 공장 ID 없이 중복 검사한다. 범위 미지정 기존 절차도 실제 시작 단위로 검사한다. 장애대응과 saved periodic/emergency는 시스템과 공장 모두 동시 진행을 유지한다.
- 예전 owner/sharing을 합성 DB에 남기고 재시작해도 같은 범위에서 접근된다. 예전 중복을 지우거나 합치지 않는다. Native 그룹 탈퇴 뒤에도 명시적 사용자 범위 권한은 유효하며 실제 범위 권한을 거두면 차단한다.
- 시작 화면의 이전 그룹 UI·payload·저장을 제거했다. 게시본의 수행 범위를 사용하며 작성 초안 범위에 영향을 받지 않는다. 평상/장애 진행 선택, 공장 분리, 시스템 공통, 여러 건 선택, 자동 실행 없음, 입력 보존을 Node로 검사한다.
- 기존 시험 ID를 삭제·건너뛰거나 교체하지 않았다. 개인 진행 건 격리 시험의 기대를 공동 진행+개인 대화/UI 비공개로 바꿨다. export도 같은 범위에서 허용하지만 대화 링크·개인 초안을 포함하지 않는다. Native await 후 권한 재판정은 관리자 fixture를 일반 사용자/범위 그룹으로 바꾸어 실제 철회를 확인한다.
- 개인 PAT 근거의 결과·검토 초안은 B의 그룹 소속과 무관하게 비공개다. 공용 도구 Native 시험도 관리자가 시작한 진행 건을 참여자가 보되 도구 그룹 밖에서는 실행하지 못하는지 확인하도록 보강한다.
- Native 도구의 두 활성 버전 비교는 서로 다른 실제 단위를 사용한다. 본문 크기·제외 작업 재시작 시험은 앞 진행 건을 정상 종료/취소한 뒤 새로 시작한다. 시험 목적·기존 단언을 유지하며 새 중복 제한을 우회하는 제품 코드는 넣지 않았다.
- 최초 로컬 회귀에서 workspace 기존 개인 접근 기대 3건, 시작 UI 그룹/중복 안내 기대 3건이 실패했다. 사용자 결정에 맞춰 기존 시험을 고쳤으며 제품 오류를 숨기기 위해 시험을 삭제/생략하지 않았다.

## Figma

- `figma-use`와 `figma-generate-design` 절차로 기존 파일/운영 화면/공통 부품을 조회했다. 연결 라이브러리에 EES 대체 부품이 없어 파일 안의 Button v4, Noto Sans KR와 EES 변수·기존 개요 행을 재사용했다. Code Connect 파일 없음.
- 운영 헤더 `1284:3107`: 33→34판. 기존 화면은 유지하고 공동 진행 상태 `1991:270`, 시작 창 `1991:275`, 2단계 완료 개요 `1991:287`를 추가했다. 이전 그룹 선택 화면은 이 페이지에 존재하지 않아 그룹 없는 실제 시작 창을 명시적으로 그렸다. 별도 HTML은 만들지 않았다.
- 변경 전 운영 페이지를 B068(`1989:270`)로 백업했다. #115 병합 후 그 PR 백업 B067(`1970:3017`)만 정리했다. 다른 백업은 손대지 않았다. 변경 기록 C134(`1993:274`)는 PR 생성 후 번호를 연결한다.
- 편집 가능한 자식57개(TEXT20/FRAME27/INSTANCE3/RECTANGLE4/VECTOR3), 전체 UI 이미지0, 글꼴 Noto Sans KR 확인. 시작 창 첫 캡처 후 제품 CSS의 700px 폭·24px 여백·10px 모서리·12px 안내 글로 맞춰 재캡처했고 잘림/겹침 없음. 기존 개요 부품의 배치·완료 표시를 유지한다. 제품의 실제 Native 캡처는 최종 CI로 별도 판정한다. Native 시험에 다른 사용자가 준비·배포를 완료한 공장 A 진행 건을 업무 메뉴에서 열어 같은 ID와 완료 2단계를 확인하고 후속 점검을 직접 확정하는 흐름을 추가했다.
- `scripts/figma_check.js` 원문을 Figma에서 실행: 오류0. 기존 작성 페이지의 크기 경고는 이번 범위 밖이며 유지한다. 새 B068 기록 없음 경고는 점검 후 C134 한 줄 기록으로 연결했다. PR 생성 전 임시 `PR 없음` 표기를 실제 PR 번호로 바꾼다.

## CI442의 실제 제품 흐름 보완

- [PR #116](https://github.com/knadalkim-a11y/team-agent-poc/pull/116) head `2c03e50f4e00b8d4c2529bb54ae41eece4b61367`, [CI442](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/41557304319)의 Complete Native product에서 기존 A8 흐름이 실패했다. 업무를 다시 누른 뒤 `run_id=''`와 중복 시작 안내 창을 기다렸지만, 실제 화면은 같은 공장·같은 진행 건을 바로 열었다. 권한/중복 제한의 제품 실패가 아니라 새 진입 계약이 반영되지 않은 통합 시험이었다.
- 수정 전에 `node --test --test-name-pattern='workflow entry resumes|legacy duplicate runs|start preparation requires' tests/test_ees_work_figma_runtime_ui.cjs`로 해당 진입 상태 2/2를 확인했다. `figma_delta_flow`를 기존 진행 건·공장 일치와 단계 화면 준비, 새 시작 단추 없음, 검토 결과 불변, 기록에서 같은 건 다시 열기, 진행 건 1개 유지로 바꿨다. 기존 A8 기록 ID·검사 목적을 보존하며 제품 코드는 변경하지 않았다.
- 수정 후 runtime UI 150/150, Python 구문 검사와 `git diff --check` 통과. 같은 통합 시험의 전체 흐름은 새 head의 CI에서 재검한다. 첫 실패를 남기며 이전 head 성공을 최종 검증으로 대신하지 않는다.
- 같은 CI의 native-compose 96개 중 새 공동 진행 시험 1개가 실패했다. 미설정 판정의 기존 기본 표시인 `적합 1`을 새 fixture가 `완료 1`로 기대한 차이다. 화면에 이미 다른 사용자의 동일 진행 건·2개 판정이 나타났으며, 배포 예시의 각 작업에 `완료` 판정 말을 명시하고 원본 완료 수 2도 확인하도록 시험 자료를 보완했다. 제품의 기본 판정 말은 바꾸지 않는다.
- Windows platform의 `test_launcher_assembly_order_is_private_and_has_one_runtime_asset`는 10초 안에 Node 진입 표식이 없어 실패했다(`entry not observed`, 합성 fixture208바이트). [CI431의 같은 관측](navigation-motion-20261102.md#ci431-실제-브라우저windows-첫-통합과-보완)과 비교했으며 제품 구문/검사 진입 전 지연이라는 증거만 있고 OS 세부 원인은 미확정이다. 시간 제한·제품 코드를 바꾸지 않고 위 시험 보완을 포함한 새 head의 새 Windows 실행기에서 1회 확인한다. 재발하면 같은 재실행을 반복하지 않고 추가 진단한다. CI442 전체는34성공·4실패(집계 포함)·1취소·PR 출하1생략이며 최초 증거를 보존한다.
- Figma C134는 PR #116에 연결했다. 반복 단계 행은 로컬 구성요소 1개와 인스턴스 2개로 정리했고 최종 캡처·고정 점검 오류0을 확인했다. B068은 #116 병합 전까지 보존한다.

## CI443의 전환 완료 조건 보완

- [CI443](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/41559221311), head `eb7cc8077feb33e6f435b33a47ca67e6c0cf4f9f`에서 실제 제품 A8은 같은 진행 건 직접 열기까지 통과한 뒤, 문서 전체의 시작 요소가 없다는 단언에 실패했다. 실패 직후 두 프레임을 기다린 캡처에는 기존 진행 건·송부 검토 결과만 보였고 열린 대화상자·브라우저 오류는 없었다. 최초 단언이 어떤 요소를 잡았는지 수집하지 않아 닫힘/화면 반영 중 어느 시점인지 확정하지 않는다.
- 이전 보완은 미리보기에도 있는 공통 뒤로가기 단추만 화면 준비 조건으로 썼다. 변경 전 관련 UI3/3을 확인했고, 이제 현재 업무 패널의 실제 진행 건 전용 `execute_scope` 단추와 대화상자 제거를 기다린 뒤 그 패널의 시작 요소가 없는지 검사한다. 실패 시 잡힌 요소 HTML을 단언 결과에 남긴다. 중복 건수1·기존 검토 결과 불변·실행 기록 재진입을 유지하며 제품 코드는 바꾸지 않는다. 다음 최종 head의 전체 제품 시험으로 검증한다.
- 수정 후 runtime UI150/150·구문·문서 검사·diff 검사 통과. Windows platform의 한 번 재검은 성공했으며 같은 launcher 검사34/34를 확인했다. 실행기 지연의 세부 원인은 여전히 미확정으로 남긴다.
- CI443의 native-compose96/96은 통과했다. 새 공동 진행 브라우저 시험도 공장 A의 같은 진행 건·2단계 완료를 확인하고 후속 점검을 확정했다. 전체는36성공·2실패(전체 제품과 집계)·1취소·PR 출하1생략이며, A8 준비 조건 보완이 포함된 최종 커밋으로 전체 CI를 다시 판정한다.
- 실제 Native 시작 창·2단계 상태 캡처와 Figma를 대조했다. 새 예시 `1991:299`의 적용 대상에 옛2행 높이46px가 남아 한 줄20px HUG로 맞췄고 단계 영역을26px 위로 옮겼다. 새 캡처의 정렬·잘림 없음, 고정 점검 오류0 확인 후 같은 C134에 제품 간격 대조를 기록했다. 기존 화면과 코드·백업 B068은 보존한다.

## 다음 단계와 미확인

1단계 최종 PR CI·검토 후 병합 가능한 상태로 전달한다. 2단계 공용 토큰/공유 근거는 1단계 병합 뒤 최신 main에서 시작한다. 실제 시스템 토큰 발급·권한 범위, 사내 암호화 설정과 서비스 호출은 미확인이다.

<a id="system-account-check-20261103"></a>

## 2단계 · 시스템 공용 계정 결정과 꺼진 실행 단추 (2026-11-03)

- **범위:** 사용자가 2단계를 직접 구현하되 먼저 시안을 보여 달라고 했다. 시안 10은 4판까지 고쳤다(1판 `7164b71` 토큰 저장·암호화 포함, 2판 `c70e98e` 공용 계정 지정 최소안, 3판 `e458e72` 설계한 화면만, 4판 `7646282` 설계 전 작업 상세 패널 제외). 판별 사용자 의견과 판단은 [TASK](../docs/mockups/ees-work/TASK.md#shared-token-mock-20261103)에 있다.
- **결정:** 사용자는 시스템마다 플랫폼 로그인 계정 하나를 담당자들이 함께 쓰는 1번을 골랐다. 그 계정의 도구 개인 설정에 시스템 토큰을 넣으면 기존 경로(`ees_workflow_native.py`가 실행 계정의 UserValves PAT를 읽음)가 그대로 쓰므로 토큰 저장·연결·근거 공개 변경이 필요 없다. 감수할 점 가운데 기록은 계정 단위·대화 공유는 결정 전에 알렸고, 화면 상태 공유·같은 계정끼리 담당 충돌 보호 없음은 결정 뒤 AI가 확인해 이 PR 보고에서 알리며, 모두 [결정 기록](../docs/mockups/ees-work/TASK.md#system-account-decision-20261103)과 [사용 안내](../docs/legacy/07-team-quickstart.md#system-account-20261103)에 남겼다. 시안 10 파일은 병합하지 않는다.
- **구현:** 1판 의견(“'실행' 버튼이 '다시 실행' 이런것들에 비해 너무 디자인이 달라”)에 따라 작업 행 `.ew-vd-run`이 실행 중이 아닌데 꺼질 때 `data-run-blocked`를 달고 `#ees-work-panel.ew-vd .ew-vd-run[data-run-blocked]:disabled{background:transparent}`로 회색 상자를 없앴다. 실행 중의 회색 상자와 단계 머리 ‘이 단계 실행’의 채운 상자는 그대로다.
- **처음 범위와 고친 판단:** 처음에는 도구 미연결 행만 바꿨다. 검토 중 같은 회색 상자가 보기 권한만 있음·다른 사람이 담당(`task_claimed`)에도 나오고, 시안 05~07은 실행 중에만 `disabled`를 그리므로 실행 중이 아닌 모든 꺼짐으로 넓혔다.
- **Figma 대조(읽기만):** ‘업무 · 운영’ `1284:3106`의 ‘실행’(이름 ‘지금 실행’)·‘다시 실행’ 단추는 모두 채움 없음, 회색 채움(236,236,239)은 ‘실행 중 · disabled’ `1793:304`·`1793:351`뿐, ‘이 단계 실행’은 선택 채움(238,243,249)이다. 실행 중이 아닌 꺼진 ‘실행’은 그려져 있지 않아 Figma를 고치지 않았다.
- **환경:** Linux 컨테이너, Node v22.23.4, Python 3.11.18(`.venv`), Playwright Chromium 153.0.8010.12, 기준 main `cb612c9` + 시안 커밋 4개.
- **제품 렌더 대조:** 제품 함수 `workStageHTML`이 합성 자료로 그린 단계 화면을 제품 CSS(`chat-theme.css`·`ees-work-launcher.css`)와 Chromium에서 열어 계산값을 읽었다. 도구 미연결·다른 사람 담당 ‘실행’: 배경 투명, 글자 rgb(111,113,122), 106×32. 실행 중: 배경 rgb(236,236,239). ‘다시 실행’(켜짐): 배경 투명, 글자 rgb(47,95,152). 같은 크기·모서리라 꺼진 ‘실행’은 색만 다르다. 글꼴은 고정 wheel 글꼴 없이 대체 글꼴로 그렸다.
- **시험(로컬):** `node --test tests/*.cjs` 673/673(새 단추 상태 시험 포함). `tests/ees_delivery_suite.py --suite services` 510 실행·0 실패·3 건너뜀. `--suite contracts` 58 통과·0 실패·52 건너뜀(고정 Native wheel 없음, 그중 `test_ees_workflow_model_native`는 0개 실행이라 묶음 종료 코드1). `--suite platform` 648 통과·0 실패·95 건너뜀(Native·Windows 필요). `--audit` 오류0(시험 ID 1332→1591). `tests.test_build_design_mock` 6/6(시안 10 삭제 뒤). `scripts/check_docs.py` 오류0·검토 후보0, `git diff --check` 통과, Windows 줄바꿈 기준 가장 큰 문서 TASK 550,129바이트(1 MiB 미만).
- **미확인:** 실제 Native 화면에서 이 단추를 보는 브라우저 시험은 로컬에서 돌리지 못했고(CI 자료 호스트 차단) PR CI로 확인한다. 시스템 계정·토큰의 실제 발급과 권한 범위, 사내 적용, 같은 계정을 여러 PC에서 동시에 쓸 때의 사용감은 미확인이다.
- **재발 방지:** 단추 상태의 시험이 실행 중·다른 사람 담당·보기 권한만·켜짐을 함께 확인한다(`tests/test_ees_work_figma_runtime_ui.cjs`). 시안에서 실제 화면 위치를 고를 때 설계한 Figma 페이지에 있는 화면인지 먼저 확인해야 한다는 점(3판 ⑩-2를 설계 전 패널에서 고른 실수)은 TASK 4판 기록에 남겼다.
- **PR CI와 병합(2026-11-03~04):** PR #117 최종 head `7425f21`의 [CI446](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/41588611892)은 39성공·PR 출하1생략이다. 로컬에서 못 돌린 Complete Native product·native-compose·Windows 시험이 통과해 위 미확인의 Native 브라우저 확인을 닫는다. Codex 리뷰는 지적 없음. 사용자 요청으로 main `93749cc`에 병합 커밋으로 합쳐 시안 10의 판별 커밋이 main 기록에 남는다.
- **시스템 토큰 설명(2026-11-04):** 사용자 질문 “시스템 토큰이 뭔데”와 요청 “각 시스템별로 토큰이 달라질수도 있을거같아”에 따라 사용 안내·ST-AUTH-5·AGENTS 5장·TASK에 풀어 썼다(서비스마다 하나, 시스템마다 다를 수 있음, 실행한 계정의 토큰 사용). 제품은 바꾸지 않았고 `scripts/check_docs.py`·`git diff --check`로 확인했다. 처음에는 workflow 경로 조건 목록의 앞부분만 보고 문서 변경에는 CI가 돌지 않는다고 STATUS·PR에 적었으나, 목록 뒤쪽에 `docs/**`·`README.md`가 있어 CI가 돌았다. 같은 PR에서 바로잡았으며, 경로 조건은 전체 목록과 대조한다.

<a id="browser-startup-timeout-20261104"></a>

### 병합 뒤 CI의 브라우저 준비 실패 (2026-11-04)

- **증상:** main `93749cc`(#117 병합)의 [CI447](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/41925504602) 1회차에서 `Complete Native product`가 Chrome 기동 10,038ms 뒤 `Readiness failed: !!document.querySelector("#ew-procedure-create")`로 실패했다. PR #118 head `2e26648`의 [CI449](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/41927059414) 1회차에서는 `native-work`의 `test_empty_state_has_no_seed_run_or_fake_success`가 시험 본문 전 setUp의 `navigate('about:blank')`에서 `Chrome DevTools response timed out`로 멈췄다. 두 실행의 집계 단계는 이 결과를 따라 실패했다.
- **환경:** ubuntu-24.04 러너 이미지 20261025.353.1, Chrome 156.0.8078.79, Python 3.11.18. 같은 시험이 통과한 CI446(2026-11-03)은 Chrome 156.0.8078.47, Python 3.11.17이었다.
- **증거:** main `93749cc`와 PR head `7425f21`은 tree가 같고, CI446에서 같은 시험이 통과했다. CI449 1회차에서는 `Complete Native product`가 통과했다. 실패한 작업만 한 번씩 다시 실행해 CI447·CI449 2회차가 모두 성공했다. 코드·시험·시간 한도는 바꾸지 않았다.
- **판단:** 브라우저 준비 단계의 일시적 지연으로 보이며 근본 원인은 확인하지 못했다. 재실행 성공을 원인 해결로 보지 않는다. `about:blank` 단계의 DevTools 시간 초과는 이전 기록 [2026-09-14](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#specialists-editor-format-20260914)·[2026-09-11](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#connector-demo-starters)·[2026-10-20](v4-ui-20260930.md#common-motion-c3-20261020)과 같은 유형의 재발이다. 이전에도 재실행으로 통과했고 시험은 바꾸지 않았다.
- **남은 항목:** 다시 나오면 브라우저 시험 준비 단계(기동·첫 이동)를 한 번 다시 시도하게 하는 시험 보완을 사용자와 정한다.

<a id="pr118-merge-review-20261105"></a>

### PR #118 병합 검토와 main 통합 (2026-11-05)

- 사용자 “다 병합해줘”에 따라 #118 head `51f6cbc`와 #119 병합 main `eb6ede6`을 merge로 통합했다. STATUS·CHANGELOG 충돌은 두 변경의 기록을 모두 보존했으며 #119 제품 CSS·Native 시험을 유지한다. rebase·force-push·main 직접 push는 하지 않는다.
- 설명 변경은 서비스마다·시스템마다 토큰이 다를 수 있고 실행 계정의 개인 설정을 사용한다는 기존 ST-AUTH-5와 일치한다. 기존 head CI450은 39성공·출하1정상생략이다.
- Linux에서 통합 후 `python scripts/check_docs.py`와 `git diff --check`를 실행한다. 최종 통합 head의 전체 필수 CI와 병합 SHA는 [PR #118](https://github.com/knadalkim-a11y/team-agent-poc/pull/118)의 검증 기록을 따른다. 사내 적용·토큰 발급·실제 사용자 자료 변경은 수행하지 않는다.


<a id="remove-my-work-20261105"></a>

## 2026-11-05 · 개인별 내 업무 제거

사용자는 공장·시스템 단위 관리에 맞춰 코드와 Figma에서 ‘내 업무’를 없애도록 요청했다. [최신 계약](../docs/mockups/ees-work/TASK.md#remove-my-work-20261105)이 이 문서의 과거 ‘내 업무 유지’ 결론을 대체한다. 기준 main `8258318`, 브랜치 `codex/remove-my-work`. [PR #124](https://github.com/knadalkim-a11y/team-agent-poc/pull/124)의 최종 head CI·실제 Native 판정은 PR 본문에서 관리한다.

- 메뉴·배지·개인 작업 집계·개인 화면·열기/담당 이벤트·도구 결과 투영을 제거한다. 첫 진입은 기존 업무 개요/절차 선택 안내다. 새로운 목록이나 개인 소유 업무는 만들지 않는다.
- 저장된 `tab=my_work`와 오래된 진행/작업 선택을 해제하고 공장·시스템·너비·접힘을 보존한다. 늦게 도착한 과거 저장값은 사용자가 방금 고른 실행 기록을 덮지 않는다. 화면만 열어 공동 업무 명령이 생기지 않는다.
- 기존 참여자 A/B의 같은 진행 상태, 다른 공장과 viewer의 거부, 동시 변경·담당 충돌·종료/취소·개인 근거 보호 검사는 유지한다. 퇴역한 개인 목록 정렬/예약 요약 시험 3개는 제거하고 복원 회귀 2개를 추가했다. 실행·기록·예약의 기존 시험은 유지한다.
- 실제 Native 브라우저 검사도 제거한 메뉴 대신 업무 모드 버튼으로 복귀한다. 메뉴 없는 개요의 선택 상태는 `aria-pressed`로 관측하며 개인 목록 DOM/응답이 없음을 검증한다. 옛 개인 빈 화면 아이콘 검사는 절차 선택 안내의 실제 렌더 검사로 대체했다.

### Figma 증거

운영 36판·업무절차 16판·C154. 메뉴 19개, 공통 도우미의 개인 메뉴 행과 개인 빈 상태 안내를 정리했다. 전용 페이지 `1284:3082`는 삭제하고 원본 A0 `919:7788`·R6 `922:785`·시간 씬 `979:1381`·빈 상태 `945:1095`를 기존 91 보관 `1722:1395`에 폐기 표시로 이동했다. 변경 이력은 20줄을 유지하며 C134를 기존 지난 이력으로 이동했다.

[변경 전 구조](artifacts/remove-my-work-20261105/figma-before.json), [변경 결과·고정 점검](artifacts/remove-my-work-20261105/figma-after.json), [운영 메뉴](artifacts/remove-my-work-20261105/figma-sidebar-after.png), [워크.도구 단계 화면](artifacts/remove-my-work-20261105/figma-workshop-after.png). `scripts/figma_check.js`의 같은 제한·검사를 페이지당 한 번 전환하도록 나눠 실행했다. 16페이지 오류 0, 업무절차의 기존 크기 경고 1(10,489노드·60,725글자), 로그 20줄. 캡처에서 메뉴 제거 뒤 간격·겹침 없음과 전체 단계 흐름을 확인했다.

### 로컬 검증·처음 실패

- `node --test tests/*.cjs`: 675/675 통과. 기존 My Work 전용 3개를 제거하고 저장값 복원 2개를 추가한 총수다.
- `python -m unittest discover -s tests -p test_ees_work_workspace.py`: 85/85 통과. `test_ees_workflow_tool.py`: 10/10 통과.
- 고정 upstream `2a960a59fe1dbbd35282f0556b3666d81102e781`에 패치 적용·결과 SHA256 확인. `EES_TEST_FRONTEND_SOURCE_DIR=... test_ees_frontend_build.py`: 32/32 통과. 첫 실행은 로컬 TypeScript 미설치로 6실패였고 pinned lockfile의 TypeScript 5.9.3/Svelte 5.56.0 설치 후 해소했다. 테스트 조건을 낮추지 않았다.
- `test_ees_asset_guard.py` 첫 실행은 새 도구 소스의 허용 해시 누락으로 줄끝/끝 공백 변형 인식 5실패였다. 검증된 Git 원문과 고정 Black 26.5.1 형태를 기존 생성기로 등록해 수정한다. 실제 도구 설치·토큰 변경은 수행하지 않는다.
- 로컬 Node 24.22.1/Python 3.12.14 환경이며 CI의 고정 Node 22.16.0 전체 build·Native 제품 시험으로 최종 판단한다. 실제 사내 배포는 미실행이다.

- 허용 해시 보완 후 `test_ees_asset_guard.py` 19/19 통과. Git 소스 이력 13개에 대한 원문/Black 26.5.1 총 26형태와 줄끝 인식 해시를 기존 생성기로 재현·대조했다. 부분 clone의 옛 blob을 추가 조회한 뒤 전체 이력 검사도 통과했다.
- 첫 test-inventory audit는 제거한 개인 목록 시험 2개를 예전 UI 대체 매핑이 참조해 실패했다. 기능 폐기 사유와 복원 회귀 시험으로 매핑을 갱신한 뒤 기존 1,332/현재 1,597 Python ID·Node 보호 매핑 감사 오류 0. 문서 검사 29파일·2,885링크·오류 0, `git diff --check` 통과.
