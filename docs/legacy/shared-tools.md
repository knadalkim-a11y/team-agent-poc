> **이전 환경 보관 문서** · 현재 제품의 [설치와 운영](../../standalone/README.md#windows-workflow) 및 [개발 명령](../development-plan.md)은 별도 안내를 따르세요.

# 공용 도구 기능 명세

현재 배포판의 도구 등록·권한·작업 연결은 [API 명세 관리](#api-tools-v11)와 [Confluence 가이드](#confluence-starter)를 따른다. 아래 10월·11월 초의 코드 도구 계약은 기존 게시본과 회차를 해석하기 위한 이전 사양이다.

2026-11-06 사용자 결정: 워크스페이스 → 업무 만들기 → 도구에서도 공장·시스템 작업 위치를 유지하고 선택 범위의 도구를 표시한다. 2026-11-02의 작업 위치 숨김·사용자 기준 전역 목록 규칙은 이 결정으로 대체한다. [분류 계약](#tools-work-location-20261106).

<a id="tools-work-location-20261106"></a>

## 공장·시스템별 도구 목록

| ID | 규칙 | 상태 |
|---|---|---|
| ST-SCOPE-1 | 도구에서 공장·시스템 선택을 계속 표시한다. 선택을 바꾸면 도구 메뉴에 머물며 해당 분류와 공통 도구를 함께 표시한다. 전체 공장은 선택 시스템의 모든 공장 분류를 포함한다. 도구 건수는 같은 목록을 센다. 사용자 확인 메뉴2판의 사이드바에는 개수 배지를 표시하지 않는다. | 구현 |
| ST-SCOPE-2 | 새 작성/가져오기 도구의 초기 분류는 현재 작업 위치다. 기본 정보의 시스템 분류·공장 분류에서 바꾸고 저장한다. 시스템 변경 시 공장 선택은 초기화한다. 연결 서비스(Confluence 등)는 공장·시스템과 별도다. | 구현 |
| ST-SCOPE-3 | 작성 도구는 선택 필드 `draft.scope = {system_id, factory_id}`에 분류를 저장한다. 공통은 두 값이 빈 문자열, 시스템 공통은 공장만 빈 문자열이다. 공장만 지정하거나 존재하지 않는 시스템/공장 또는 다른 시스템의 공장은 거부한다. 기존 분류 없는 도구·기본 제공 도구는 공통이며 임의 이관하지 않는다. 이전 방식 계약은 기존 `system_id`로 분류한다. | 구현 |
| ST-SCOPE-4 | 분류는 목록 탐색 기준이다. 기존 관리/사용 그룹·Native 권한·실행 계정·사용 버전·진행 중 회차의 고정 참조를 바꾸지 않는다. 관리자만 분류를 수정하며 비관리자 목록에도 최근 저장된 분류를 투영한다. | 구현 |
| ST-SCOPE-5 | 작성 도구는 위치 변경 시 도구 목록으로 돌아가며 미저장 편집은 같은 로그인 세션의 캐시에 보존한다. 새 도구 캐시는 작업 위치별로 구분한다. 다른 메뉴에서 위치를 바꾸는 경우에도 기존 위치에 편집 내용을 보관하고 활성 편집본을 분리하여 새 위치에 덮어쓰지 않는다. 범위 전환은 저장·시험·실행을 일으키지 않는다. | 구현 |
| ST-SCOPE-6 | 분류를 보내지 않는 이전 클라이언트의 수정은 기존 분류를 보존한다. 구버전 프로그램은 분류를 이해하지 못해 전역으로 표시할 수 있으므로 같은 분류 동작을 보장하지 않는다. DB 스키마 이관·기존 코드/설정/버전 재작성은 하지 않는다. | 구현 |

화면: [워크 · 도구 2.2판 T01/T02](https://www.figma.com/design/XK2wTos6sEuxSHhIj7cqg6?node-id=2017-76). [검증 범위·남은 확인](../../evals/tool-authoring-20261105.md#tools-work-location-20261106).



<a id="shared-tools"></a>

공용 도구의 **입력 조건 · 처리와 상태 변화 · 권한 · 저장과 반영 시점 · 완료 기준**은 이 문서가 기준입니다. 화면 배치 · 표시 문구 · 요소별 동작 연결 · 상태별 표현 · 필수 시안과 참고 예시의 구분은 구현할 판으로 지정한 디자인 목업과 그 구현 계약이 기준입니다(2026-12-10까지는 Figma 명세 카드였고, 이 문서의 Figma 링크·노드 번호는 그때의 근거입니다). 결정 과정 · 변경 요청 · 구현 결과 · 검증 증거는 이슈와 PR에서 찾습니다.

| 항목 | 내용 |
|---|---|
| 단계 | 1단계-1: 기본 제공 Confluence 페이지 찾기 · 읽기 |
| 구현 | 기존 구현 `06a92e4`의 PR #93은 다른 세션에서 2026-10-16 15:01:03 KST에 `0f4c905e`로 병합됨. 명세 원본 `2e737ac`을 합친 두 부모 merge commit `1aaebd4`(로컬 검증본 `631f15d`) 이후의 후속은 [Draft #96](https://github.com/knadalkim-a11y/team-agent-poc/pull/96)에 게시됨. 이번 후속의 검증 범위는 [이번 기록](../../evals/v4-ui-20260930.md#shared-tools-spec-20261016)이 원본이며 #93은 갱신할 수 없어 #96에서 실제 제품 화면·최종 CI를 검증 |
| 화면 | Figma `XK2wTos6sEuxSHhIj7cqg6` ‘워크 · 도구’ · B10-1 `1353:20386` · B10-2 `1353:20597` · B10-5 `1353:21167` |
| 명세 카드 | 같은 페이지 화면 아래 · B10-1 `1369:732` · B10-2 `1368:724` · B10-5 `1372:741`. 화면 위 번호와 카드 표 번호가 같습니다. B10-5 카드에 공용 도구 작업의 실행 화면 상태(S1 블록 재사용)가 있습니다 |
| 현재 작업 편집 화면 · 2026-10-29 | [작성12판 제품 UI 범위](../mockups/ees-work/TASK.md#workspace-authoring12-ui-20261029)와 [HTML12판](../mockups/ees-work/design-mock-08-workspace-authoring.html)이 현재 시각 기준입니다. 도구 선택과 입력 질문을 같은 팝업에서 작성하고 명시 적용에서만 초안에 반영합니다. 결과 확인은 작업 상세에 직접 표시하며 아래 공용 도구 권한·확인·저장·실행 계약은 유지합니다. 실제 도구 만들기와 기능 완성은 후속입니다. |
| 이전 C66 작업 편집 화면 | 2026-10-22 사용자 지시의 1단계는 화면만 변경합니다. ‘워크 · 업무 절차’ 메모 `1459:4794` · 명세 카드 `1460:4813` · B3-1 `1456:4557` · B3-2 `1457:4495` · B3-2a `1457:4642` · B3-3(1단계) `1548:2` · B3-5 `1458:4720` · B3-6a `1458:4801` · B3-6b `1458:4880` · 부품 `1454:4364`. 도구 고르기는 기존 B10-5 목록을 다시 씁니다. B3-3b·B3-4는 2단계이며 이전 B3 `832:8468`은 현재 편집 화면 기준이 아닙니다. [사용 안내](03-openwebui-native-agent.md#work-content-job-detail-c66-20261022) · [구현·검증 상태](../STATUS.md) |
| 함께 쓰는 공통 규칙 | ‘공통 · 화면 틀·이동’ R7(권한별 메뉴) · ‘공통 · 상태·부품’ S1 `944:1036`(정상이 아닐 때의 블록) |
| 결정 이력 | #92(설계), PR #93 리뷰 3회, 2026-10-16 사용자 결정(ST-OPEN-1 · 2 · ST-ADMIN-8), [PR #96 Claude 재검토](https://github.com/knadalkim-a11y/team-agent-poc/pull/96#pullrequestreview-5544185853)와 Figma 변경 기록 C51. #93 명세 통합 지시와 작업 중 다른 세션의 병합 이력은 위 구현 항목 참조 |
| 시범 측정 | [기준선과 측정 방법](../../evals/v4-ui-20260930.md#feature-spec-pilot-20261016) |
| 사내 상태 | 미확인 ([ST-DONE](#st-done)) |

**바꾸는 법.** 동작을 바꾸는 PR은 같은 PR에서 이 문서를 고칩니다. 이 문서에 없어 구현 중에 정한 것은 PR 본문의 ‘명세 밖 결정’에 적고, 검토가 끝나면 이 문서로 옮깁니다. 규칙 ID(`ST-…`)는 지우지 않습니다. 없앤 규칙은 ‘폐지’로 남깁니다. 표시 · 상태 열에 ‘다름’이 있으면 지금 구현이 이 문서와 다르다는 뜻입니다.

## 1. 범위와 용어

- **공용 도구**: 업무에서 쓰는 동작 하나입니다. Open WebUI 도구 파일 안의 함수 하나에 대응합니다. 저장 카탈로그는 하나이며 화면은 위 공장·시스템 분류로 좁혀 봅니다.
- **1단계-1 대상**: 기본 제공 Confluence `search_pages`(페이지 찾기) · `get_page`(페이지 읽기). 나머지 기본 제공 함수 8개(Jira 6 · GitHub 2)는 ‘준비 중’으로 보이기만 합니다.
- **버전**: 관리자가 확인한 ‘참조 · 입력 형식 · 결과 형식’ 조합의 번호입니다. v1부터 셉니다.
- **참조**: 설치된 도구 ID · 함수 · 코드 지문 · 입력 형식 지문 · 연결 설정 지문 · 실행 환경 · 읽기 승인 번호입니다. 관리자만 봅니다.
- **회차 고정**: 회차가 시작될 때 그 회차가 쓸 도구의 버전과 참조를 기록한 것입니다.
- **이전 방식 도구**: 관리 시스템별 기존 도구 계약입니다. ST-RUN-7의 사람이 확정한 부분 결과 처리만 공통 적용하며, 그 밖에는 기존 동작을 유지합니다. 특히 ST-RESULT-5의 0개 완료 허용은 공용 도구 찾기에만 적용합니다.
- **제외**: 사내 등록 도구 · 새 버전 만들기 · 되돌리기 · 코드 보기(2단계, B10-3·4·8), 한 작업 안의 이어 붙이기와 절차 구조(1단계-2, B10-6·7), 변경 도구 실행, 전용 계정, 목록 항목마다 반복 실행.

## 2. 권한

| ID | 규칙 | 상태 |
|---|---|---|
| ST-AUTH-1 | 목록과 상세: 관리자는 10개 모두를 봅니다(준비 중 포함). 그 밖의 사람은 자기가 속한 ‘쓸 수 있는 그룹’의 도구만 봅니다. 확인 전 도구는 그룹이 없으므로 관리자만 봅니다. | 구현 |
| ST-AUTH-2 | 고르기 · 게시 · 실행: ‘쓸 수 있는 그룹’에 속한 사람만 합니다. 관리자도 그룹에 속해야 고를 수 있습니다. 관리 권한과 사용 권한은 따로입니다. | 구현 |
| ST-AUTH-3 | 실행하는 사람은 해당 Open WebUI 도구의 읽기 권한도 있어야 합니다. 공용 도구 그룹을 정해도 Open WebUI 권한은 생기지 않습니다. 관리자는 같은 그룹에 도구 읽기 권한을 따로 줍니다. | 구현 |
| ST-AUTH-4 | 입력·결과 확인 · 그룹과 담당 변경 · 사용 중지 · 다시 켜기 · 연결 설정 링크는 Open WebUI 관리자만 합니다. | 구현 |
| ST-AUTH-5 | 기본 제공 도구는 실행한 계정의 기존 개인 설정 PAT로 접속합니다. 시스템 담당자들이 함께 쓰는 시스템 공용 계정이면 그 계정에 넣은 시스템 토큰, 곧 그 시스템용으로 서비스(Jira · Confluence · GitHub)마다 발급받은 토큰입니다. 시스템마다 토큰이 다를 수 있으며, 진행 건의 시스템이 아니라 실행한 계정의 토큰을 씁니다([2026-11-03 결정](../mockups/ees-work/TASK.md#system-account-decision-20261103)). 자동 실행은 예약을 맡긴 계정(`identity_user_id`)의 PAT와 그룹으로 판정합니다. PAT 값은 화면 · 실행 기록 · 로그 · 도우미 응답 어디에도 나오지 않습니다. 실행한 계정이 아닌 다른 계정 · 관리자의 PAT로 대신 접속하지 않습니다. | 구현 |
| ST-AUTH-6 | 게시하는 계정도 게시 시점에 그 도구를 실행할 수 있어야 합니다(그룹 · Open WebUI 권한 · 그 계정의 PAT). | 구현 · 의도 확인 필요 ([ST-OPEN-4](#st-open)) |
| ST-AUTH-7 | 쓰는 곳: 관리자는 전체를, 그 밖의 사람은 볼 수 있는 관리 시스템의 절차만 봅니다. | 구현 |
| ST-AUTH-8 | 작업 화면에서 그룹 밖 사람에게는 실행 단추를 숨기고, 쓸 수 있는 그룹과 지금 담당을 보입니다(S1 ‘권한 없음 · 보기만 가능’). | 구현 · Native·UI 회귀 통과, 실제 제품 화면·최종 CI는 [검증 기록](../../evals/v4-ui-20260930.md#shared-tools-spec-20261016)과 #96 Checks 참조 |

## 3. 상태

판정은 목록 · 작업에서 고르기 · 게시 · 회차 시작 · 실행 호출이 모두 같은 발견 결과를 씁니다(ST-STATE-1). 여러 상태에 해당하면 위에서부터 먼저 맞는 것을 씁니다.

| 상태 | 판정 조건 | 고르기 · 새 회차 | 진행 중 회차의 다음 호출 | 관리자가 할 수 있는 것 |
|---|---|---|---|---|
| 준비 중 | 1단계-1 대상이 아닌 함수 | 안 됨 | 멈춤 | 없음(확인 거부) |
| 못 씀 | 설치 · 원본 · 권한 · 설정 판정 실패. 원인은 아래 목록 | 안 됨 | 멈춤(원인 안내) | 이미 확인한 도구는 저장된 확인본의 참조 · revision이 맞을 때 사용 중지 · 그룹 줄이기(모두 빼기 포함) · 담당 바꾸기만 가능. 그룹 추가 · 다시 켜기 · 입력·결과 확인은 원인 해결 뒤(ST-ADMIN-8) |
| 사용 중지 | 관리자가 중지함 | 안 됨 | 멈춤 | 다시 켜기(지금 참조가 확인본과 같을 때만) |
| 도구 확인 필요 | 확인 뒤 참조 · 입력 형식 · 결과 형식 중 하나가 바뀜, 또는 읽기 승인이 유효하지 않음 | 안 됨 | 멈춤 | 입력·결과 확인 |
| 확인 전 | 설치 · 원본 정상, 확인 기록 없음 | 안 됨 | 해당 없음 | 입력·결과 확인 |
| 쓸 수 있음 | 확인 기록이 있고 지금 참조 · 입력 · 결과가 확인본과 같음 | 됨(그룹 안) | 계속 | 그룹 · 담당 변경, 사용 중지 |

‘못 씀’의 원인: 미설치 · 원본 다름 · 같은 원본 중복 설치 · Open WebUI 읽기 권한 없음 · 연결 설정을 읽을 수 없음 · 지원하지 않는 연결 설정 · 연결 꺼짐 · Open WebUI 도구 기능 꺼짐 · 입력 형식 오류. 원인별 문구는 서버의 공용 문구가 원본입니다(ST-OPEN-7).

<a id="st-existing-admin-conflict"></a>

**결정됨(10-16) → ST-ADMIN-8.** 명세 작성 당시 ‘못 씀: 단추 없음/그룹 변경 거부’는 앞선 #93 리뷰 보완의 제한적 관리와 충돌했습니다. 사용자가 2026-10-16에 기존 동작을 규칙으로 인정했고, [#96 Claude 재검토 3번](https://github.com/knadalkim-a11y/team-agent-poc/pull/96#pullrequestreview-5544185853)과 Figma C51의 B10-2 카드에 반영했습니다. 이미 확인한 도구의 사용 중지 · 그룹 줄이기(모두 빼기 포함) · 담당 바꾸기를 허용하는 조건은 ST-ADMIN-8이 원본입니다. 근거는 `test_unavailable_reviewed_tool_can_be_disabled_and_access_revoked_only`와 [당시 검토 기록](../../evals/v4-ui-20260930.md#shared-tools-merge-review-20261016)입니다. 이번에는 명세만 맞추며 기존 관리 코드를 바꾸지 않습니다. Native 도구 · 승인 · PAT는 수정하지 않습니다.

| ID | 규칙 | 상태 |
|---|---|---|
| ST-STATE-1 | 목록 · 고르기 · 게시 · 회차 시작 · 실행은 같은 판정을 씁니다. 화면과 서버의 판정이 다르면 결함입니다. | 구현 |
| ST-STATE-2 | 사용 중지는 다시 확인해도 유지됩니다. 다시 켜기는 따로 합니다. | 구현 |
| ST-STATE-3 | 같은 원본이 여러 개 설치돼 있어도, 이미 확인한 설치 도구가 그 안에 있으면 그것을 계속 씁니다. 없으면 ‘못 씀(중복 설치)’입니다. | 구현 |
| ST-STATE-4 | 설치 도구는 프로그램이 관리하는 원본 지문으로만 찾습니다. 도구 ID를 가정하지 않습니다. 자동 설치 · 재등록 · 덮어쓰기를 하지 않습니다. | 구현 |

## 4. 관리자 동작의 입력 조건

| ID | 규칙 | 상태 |
|---|---|---|
| ST-ADMIN-1 | 관리자 동작은 화면에서 본 참조가 지금 참조와 같아야 합니다(다르면 ‘도구 확인 필요’로 거부하고 새로 읽음). ‘못 씀’의 제한적 관리는 ST-ADMIN-8의 저장된 확인본을 기준으로 합니다. 같은 요청 번호는 한 번만 반영됩니다. 그 사이 다른 사람이 바꿨으면 거부합니다. | 구현 · 장애 중 예외 결정됨(10-16) → ST-ADMIN-8 |
| ST-ADMIN-2 | 입력·결과 확인(처음과 다시): 쓸 수 있는 그룹 1개 이상(기본 선택 없음, Open WebUI에 있는 그룹만), 담당 1명(있는 사용자), 근거 8~2,000자(토큰 · 비밀번호 · PAT 형태 금지)가 필요합니다. 준비 중 · 못 씀이면 거부합니다. | 구현 |
| ST-ADMIN-3 | 버전: 처음 확인하면 v1입니다. 다시 확인할 때 참조 · 입력 형식 · 결과 형식 중 하나라도 바뀌었으면 새 버전(+1)과 버전 기록을 남깁니다. 모두 같으면 버전을 올리지 않고 근거만 기록합니다. | 구현 |
| ST-ADMIN-4 | 호환: 다시 확인할 때 필수 입력이 늘거나, 있던 입력이 없어지거나 형식이 바뀌거나(설명 · 제목 · 기본값 변경은 허용), 결과 종류가 바뀌거나 결과 칸이 없어지면 거부합니다(‘새 도구 필요’). | 구현 |
| ST-ADMIN-5 | 그룹 · 담당 변경은 확인된 도구만 합니다. 버전은 그대로입니다. ‘못 씀’이면 ST-ADMIN-8의 제한을 따릅니다. | 구현 · 장애 중 예외 결정됨(10-16) → ST-ADMIN-8 |
| ST-ADMIN-6 | 사용 중지는 확인된 도구만 합니다. 다시 켜기는 지금 참조가 확인본과 같을 때만 됩니다. 바뀌었으면 먼저 확인합니다. | 구현 |
| ST-ADMIN-7 | Open WebUI 쪽은 바꾸지 않습니다. 도구 설치 · 재등록 · 코드와 설정 변경 · PAT 복사가 없습니다. 읽기 승인 기록은 기존 방식을 다시 씁니다. | 구현 |
| ST-ADMIN-8 | 이미 확인한 도구가 ‘못 씀’이면 관리자는 사용 중지 · 그룹 줄이기(모두 빼기 포함) · 담당 바꾸기만 할 수 있습니다. 저장된 확인본의 참조와 revision이 맞아야 합니다. 그룹 추가 · 다시 켜기 · 입력·결과 확인은 원인을 해결한 뒤에 합니다. | 구현 |

## 5. 작업에서 쓰기

| ID | 규칙 | 상태 |
|---|---|---|
| ST-JOB-1 | 고를 수 있는 것: ‘쓸 수 있음’이면서 내 그룹인 공용 도구, 그리고 ‘확인 완료’된 이전 방식 도구. 대상 → 도구의 두 단계가 아니라 한 단계로 고릅니다. | 구현 |
| ST-JOB-2 | 공용 도구를 고르면 수행 방법은 ‘도구로 처리’(`mode: tool`), 결과 형태는 찾기 ‘목록 확정’ · 읽기 ‘사람 확인’이 됩니다. 도구 입력마다 같은 ID의 ‘이번 실행 입력’을 만들고(이미 있으면 그대로) 인자에 연결합니다. 필수 여부와 기본값은 도구 입력 형식을 따릅니다. C66의 수행 방법 3칸은 사람이 확인 · 도구로 처리 · AI 초안이며 저장 값 `human/tool/ai`는 그대로입니다. | 기존 저장·선택 동작 유지 · C66 화면 문구 변경 |
| ST-JOB-3 | 다른 도구나 ‘도구 없음’으로 바꾸면 앞 도구가 자동으로 만든 입력 · 인자 연결 · 결과 형태를 지웁니다. 직접 만든 입력은 남깁니다. 공용 도구를 고르면 그 도구 입력에 없는 인자 연결은 지웁니다. 출처 기록이 없는 기존 입력은 추측해 지우지 않습니다. C66 D5에서는 도구가 연결된 작업을 다른 수행 방법으로 바꿀 때 먼저 확인하고, 확인한 경우에만 기존 ‘도구 없음’의 `shared_tool_generated` 정리 경로를 사용합니다. 취소하면 그대로 둡니다. 생성 당시와 달라진 인자 연결·결과 형태는 기존 정리 규칙에 따라 보존합니다. | 기존 정리 동작 재사용 · D5는 10-22 사용자 지시가 메모의 사람 작업 전환 예시보다 우선 |
| ST-JOB-4 | 작업에는 공용 도구 ID만 저장합니다. 버전이나 참조를 작업에 고정하지 않습니다(ST-RUN-1). | 구현 |
| ST-JOB-5 | 게시 검사: 확인된 도구일 것, 게시하는 사람이 그룹 안일 것, 인자 연결 키가 도구 입력 안일 것, 목록 결과 연결이 없을 것, 지금 ‘쓸 수 있음’이고 게시하는 사람이 실행할 수 있을 것. 하나라도 어긋나면 게시하지 않습니다. 작업의 기존 실행 연결 위치(`execution.argument_bindings`)도 같은 규칙입니다. | 구현 |
| ST-JOB-6 | ‘확정 목록에서 도구 인자 연결’은 공용 도구 작업에서 쓰지 않습니다(1단계-2 전). C66의 ‘도구에 넣을 값’에는 ‘앞 작업 결과’를 비활성으로 보이고 ‘이 도구는 아직 앞 작업의 결과를 받을 수 없습니다. 다음 단계에서 지원합니다.’라고 안내합니다. 이전 방식 도구는 사람이 확정한 선행 작업 목록을 같은 `{result}` 형식으로 연결합니다. 10-16 화면에서 기존 목록 연결 칸을 숨기던 검증은 당시 기록으로 보존합니다. | 미지원·게시 차단 유지 · C66 선택지 표시 변경 |
| ST-JOB-7 | ‘읽기 실패 시 재조회’는 공용 도구 작업에서도 이전 방식 읽기 도구와 같이 0~3회 · 1~300초로 쓸 수 있습니다(S1 ‘조회 실패’). | 구현 |
| ST-JOB-8 | ‘도구에 넣을 값’은 도구 입력 순서대로 이름 · 필수 꼬리표 · 출처와 값 요약을 보여 주고 한 번에 한 줄만 펼칩니다. ‘실행할 때 입력’은 기존 `{input}`과 `inputs`를 쓰며 ‘다음 진행 건에도 쓰기’는 `scope: workflow`입니다. 기존 `scope: factory`는 유지합니다. ‘고정값’은 기존 `{constant}`를 쓰고 형식은 편집 시, 범위·길이는 게시 전 확인에서 검사합니다. 기존 입력 ID·자료형·연결·저장 범위를 화면을 열거나 닫는 것만으로 바꾸지 않습니다. | C66 화면 계약 · 서버 API·저장 형식·검증기 변경 없음 |
| ST-JOB-9 | ‘완료 조건’의 ‘항상 자동으로 확인’은 기존 응답·완결성·권한·회차 고정 버전 검사에 대한 설명입니다. ‘자동 확인을 통과해도 담당자가 확인해야 완료’는 기존 `human_confirmation`을 편집하며, 새 도구 작업의 기본값과 값이 없을 때의 해석은 켬입니다. 찾은 문서가 있으면 이 설정과 관계없이 목록을 확정합니다. 이전 방식 도구의 결과 형태는 이 묶음에 둡니다. 결과 내용 확인·판정 표·D3는 2단계로 남깁니다. | C66 화면 계약 · 기존 완료 의미 유지 |
| ST-JOB-10 | 도구를 고르기 전에는 연결 전·요청 안내만 보이고 입력·결과·조건을 추측해 만들지 않습니다. 작업 상세의 선택 줄은 기본 삼각형 대신 오른쪽 chevron을 쓰고 공용 도구 이름 뒤에 ‘조회’와 조회된 현재 버전을 표시합니다. 쓸 수 없으면 꼬리표를 ‘도구 확인 필요’로 바꾸며 알 수 없는 버전은 추정하지 않습니다. B10-5 목록·선택은 그대로입니다. 선택한 도구의 ‘하는 일’과 ‘돌려주는 것’을 보여 주되 모르는 결과 형식은 생략합니다. 도구 상태 원인은 서버의 공용 문구를 그대로 쓰고(ST-OPEN-7) 넣을 값을 유지합니다. ‘도구 열기’는 관리자에게만 보입니다. 편집 권한이 없으면 값은 읽을 수 있지만 바꿀 수 없습니다. | C66 화면 계약 |
| ST-JOB-11 | 필수 인자에 출처가 없으면 그 줄 아래에 ‘입력 방법을 정해 주세요’를 보입니다. 게시 전 확인 오류를 인자 줄로 연결하는 것은 서버가 인자 ID를 구조화해서 제공할 때만 합니다. 현재 `validation.errors`는 문자열 목록이므로 문구를 파싱해 연결하지 않고 기존 게시 전 확인의 일반 오류 안내를 유지합니다. 인자별 서버 오류 연결은 후속이며 이번에 API·검증기를 추가하지 않습니다. | C66 명세 밖 결정 · 구조화 인자 오류 연결은 미구현 |

C66의 **추가 설정**은 담당 · 앞 작업 · 적용 조건 · 기한·예약 실행 · 읽기 실패 시 다시 읽기 · 수행 안내 · 설명 · 스킬·지침 · 직접 만든 입력할 값을 기존 저장 필드 그대로 옮깁니다. 접힌 요약은 이 안에 실제 보이는 칸만 세며 수행 안내·다시 읽기는 도구 작업에서만 셉니다. 변경 요청처럼 재조회 칸이 숨겨진 경우도 요약하지 않습니다. 사람이 확인하는 작업은 **무엇을 확인하나요 · 확인 방법 · 완료 기준**을 사용합니다. 기본 확인 방법 네 가지 밖의 기존 `result_block`도 표시·보존하며, `completion.rule`과 AI 작업의 기존 설정은 바꾸지 않습니다. 줄을 닫거나 Escape로 닫으면 해당 줄로 초점을 돌립니다. 편집 내용은 명시적으로 초안 저장하기 전까지 미저장 상태입니다.

## 6. 실행과 반영 시점

| ID | 규칙 | 상태 |
|---|---|---|
| ST-RUN-1 | 회차가 시작될 때 그 절차가 쓰는 공용 도구마다 지금 버전과 참조를 회차에 고정합니다. 그때 ‘쓸 수 있음’이 아니거나 시작하는 사람이 그룹 밖이면 회차를 시작하지 않습니다. 사람이 시작하는 회차와 자동 실행 계획의 회차가 같습니다. | 구현 |
| ST-RUN-2 | 호출할 때마다(Open WebUI로 실제 요청을 보내기 직전 포함) 다시 판정합니다: 상태 · 그룹 · Open WebUI 권한 · 개인 PAT · 고정 버전이 지금 버전과 같은지. | 구현 |
| ST-RUN-3 | 관리자가 새 버전을 확인하면 다음 회차부터 새 버전을 씁니다. 절차를 다시 게시하지 않습니다. | 구현 |
| ST-RUN-4 | 진행 중 회차는 자동으로 버전을 바꾸지 않습니다. 고정 버전이 지금 버전과 다르면 그 작업이 멈추고, 회차를 고칠 수 있는 사람이 새 버전으로 계속할지 고릅니다. 작업이 실행 중이거나 자동 실행 회차가 멈추지 않았으면 고를 수 없습니다. ‘멈추지 않은 자동 회차’는 같은 회차의 예약 슬롯 또는 절차·단계 실행이 `queued` · `running` · `waiting`인 경우입니다. 이전 값과 새 값을 회차 기록에 남깁니다. | 구현 |
| ST-RUN-5 | 사용 중지 · 도구 확인 필요 · 그룹 제외는 바로 반영됩니다. 진행 중 회차는 다음 호출에서 멈춥니다. 이미 끝난 호출의 결과는 그대로 둡니다. | 구현 |
| ST-RUN-6 | 공용 도구 ID가 있는 작업은 이 기능이 없는 이전 프로그램에서 실행할 수 없습니다. 기존 자료는 이전 프로그램에서도 그대로 읽힙니다. | 구현 |
| ST-RUN-7 | 찾기 결과가 있는 작업은 사람이 목록을 확정해도 ‘부분 결과’로 남습니다(S1 ‘부분 결과’). 사람이 확정한 부분 결과는 다음 작업의 시작 조건과 회차 종료 조건을 채웁니다. 다음 작업 머리와 실행 기록에 ‘부분 결과에서 시작함’을, 회차 종료 기록에 부분 결과로 확정된 작업을 남깁니다. 회차 요약은 완전 완료 수와 부분 결과 확정 수를 나누고, 부분 결과 확정 수를 남은 수에서 제외합니다. 확정하지 않은 부분 결과는 지금처럼 다음 작업을 막습니다. 이전 방식 읽기 도구의 부분 결과(예: 앞쪽 50건만 받은 Jira 조회)도 같습니다. 확정한 부분 목록은 다음 작업의 인자로도 넘길 수 있고, 확정한 항목만 넘깁니다. 이 인자 연결은 이전 방식의 ‘확정 목록에서 도구 인자 연결’에 적용하며, 공용 도구 작업의 1단계-1 미지원 범위(ST-JOB-6 · ST-RESULT-4)는 유지합니다. 기존 자료의 변환 없이 진행 중인 회차에도 바로 적용됩니다. 2026-10-16 사용자 결정([ST-OPEN-1](#st-open)) | 구현 |

## 7. 결과

| ID | 규칙 | 상태 |
|---|---|---|
| ST-RESULT-1 | 찾기: 목록(페이지 번호 · 제목 · 주소)입니다. 결과가 있으면 완결성은 ‘부분 결과(한 쪽)’, 없으면 ‘결과 없음’입니다. | 구현 |
| ST-RESULT-2 | 읽기: 본문 근거입니다. 잘리면 ‘부분 결과(잘림)’입니다. | 구현 |
| ST-RESULT-3 | PAT 없음 · 개인 설정 암호화 없음 · PAT 인증 실패는 각각 멈추고 원인별로 안내합니다. 그 밖의 호출 실패는 S1 ‘조회 실패’ 규칙을 따릅니다. 이전 결과로 빈칸을 채우지 않습니다. | 구현 · 실패 화면은 S1과 미대조 |
| ST-RESULT-4 | 공용 도구 작업의 결과를 다음 작업의 인자로 넘기는 것(목록 결과 연결)은 1단계-1에서 지원하지 않습니다(ST-JOB-5 · 6). 이전 방식의 확정한 부분 목록 전달은 ST-RUN-7을 따릅니다. | 구현 |
| ST-RESULT-5 | 찾기 결과가 0건이면 꼬리표 ‘결과 없음’을 보이고, 담당자가 ‘찾은 문서 없음’을 확인하면 그 작업은 완료입니다(기록: ‘0건 확인’). 결과가 있지만 담당자가 하나도 고르지 않고 확인해도 완료입니다(기록: ‘맞는 문서 없음 · 0개 선택’). 두 경우 모두 다음 작업으로 넘어갑니다. 이 규칙은 공용 도구 찾기 작업에만 적용하고, 이전 방식 목록 확정에서 0개로 완료하는 것은 지금처럼 거부합니다. 2026-10-16 사용자 결정([ST-OPEN-2](#st-open)) | 구현 |

## 8. 도우미

| ID | 규칙 | 상태 |
|---|---|---|
| ST-HELP-1 | 대화의 업무 조회와 도움말은 내가 지금 고를 수 있는 공용 도구의 이름 · 대상 · 하는 일 · 입력(ID · 형식 · 필수) · 결과 형식 · 상태만 받습니다. 참조 · 지문 · 설정 값 · 그룹 · 담당 · 개인 정보는 넣지 않습니다. | 구현 |
| ST-HELP-2 | 요약을 만들지 못하면 빈 목록과 ‘도구 목록을 불러오지 못했습니다’를 주고, 원래 도움말과 조회 결과는 그대로 돌려줍니다. 운영 기록에는 예외 종류와 호출 위치만 남깁니다. | 구현 |

## 9. 호환과 변경

| ID | 규칙 | 상태 |
|---|---|---|
| ST-COMPAT-1 | 저장은 새 표 3개(`work_shared_tools` · `work_shared_tool_versions` · `work_shared_tool_pins`)를 더하는 방식입니다. 기존 도구 계약 · 작업 JSON · Open WebUI 자료를 옮기지 않습니다. | 구현 |
| ST-COMPAT-2 | 기본 제공 함수의 입력 · 결과를 깨는 변경(ST-ADMIN-4)은 같은 이름으로 내지 않고 새 함수 이름(새 공용 도구 ID)으로 냅니다. 시범 2개의 입력 · 결과 형식은 시험으로 고정합니다. | 구현 |
| ST-COMPAT-3 | 프로그램이 관리 원본을 바꾸면 같은 변경에서 원본 지문을 바꾸고, 사내에서는 관리자가 다시 확인합니다. | 구현 |
| ST-COMPAT-4 | 작업에 더하는 자동 입력 출처 · 자동 연결 기록은 추가 필드입니다. 이전 프로그램은 이 필드를 무시합니다. | 구현 |

<a id="st-done"></a>

## 10. 완료 기준

시험 이름은 파일 안의 함수 이름입니다. 아래 ‘구현’과 로컬 회귀 통과는 이번 후속 코드 기준이며 실제 제품 브라우저·최종 원격 CI·사내 적용 완료를 뜻하지 않습니다. #93은 후속 게시 전에 다른 세션에서 병합되어 같은 PR 갱신이 불가능하므로 후속 Draft #96에서 이어가며, 최종 검증은 [이번 기록](../../evals/v4-ui-20260930.md#shared-tools-spec-20261016)에 따로 기록합니다.

| 기준 | 확인 |
|---|---|
| 다른 관리 시스템의 두 절차가 같은 도구를 게시 · 실행하고, 회차에 버전과 참조가 남음 | `tests/test_ees_shared_tools_native.py` · two_systems_share_action |
| 그룹 밖 사용자 제외, 사용 중지와 다시 켜기, 모르는 원본에서 Open WebUI 쓰기 없음 | 같은 파일 · groups_disable_enable |
| 확인에 그룹 · 근거 필수, 같은 요청 재전송은 읽기만 | 같은 파일 · review_requires_explicit_groups |
| 같은 참조 재확인은 버전 유지 · 진행 회차 계속 · 중지 유지 | 같은 파일 · same_review_keeps_version, `tests/test_ees_work_figma_runtime_ui.cjs` · same shared-tool review |
| 설정 · 환경 · 프로그램 갱신 → 확인 필요 → 재게시 없이 다음 회차 새 버전, 진행 회차는 사람이 고름 | 같은 파일 · configuration_drift, environment_and_managed_program_update |
| 호환되지 않는 입력 변경 거부, 미설치 안내 | 같은 파일 · required_shape_change_refused |
| 못 씀 원인 판정이 목록과 실행에서 같음(중복 · 권한 · 설정) | 같은 파일 · duplicate_install, native_permission_reason, native_configuration_reason |
| 준비 중 8개는 확인 · 실행 불가 | 같은 파일 · nonpilot_functions |
| 찾기 0건은 ‘결과 없음’, 읽기 잘림은 ‘부분 결과’, PAT 안내 | 같은 파일 · shared_empty_search, get_page_evidence_truncation |
| PAT 인증 실패 · 암호화 없음에서 비밀값 미노출 | 같은 파일 · real_native_authentication_error |
| 자동 실행은 맡긴 사람의 PAT | 같은 파일 · automatic_schedule |
| 자동 실행 계획(`execution.calls`)도 같은 그룹 · 상태 · 참조 · 고정 버전 규칙 | 같은 파일 · execution_calls |
| 게시 검사: 입력 밖 연결 · 목록 연결 거부(두 저장 위치) | 같은 파일 · publication_* 4개 |
| 이전 방식 계약 회귀 없음 | 같은 파일 · legacy_contract |
| 시범 2개의 입력 · 결과 형식 고정 | 같은 파일 · published_function_and_output_contracts |
| 사람이 확정한 부분 결과 뒤 다음 작업 시작과 회차 완료 종료, ‘부분 결과에서 시작함’ · 종료 기록, 확정 전에는 막힘(공용 · 이전 방식 읽기) | `tests/test_ees_shared_tools_native.py` · confirmed_shared_partial_advances_with_source_and_closure_history, legacy_read_partial_confirmation_allows_next_and_close. 입력 변경 후 확인 효력·자동 회차·확정 ID 인계·AI 후속의 회귀도 [이번 기록](../../evals/v4-ui-20260930.md#shared-tools-spec-20261016)에 연결 (로컬 통과) |
| 찾기 0건 · 0개 선택을 담당자가 확인하면 완료와 기록, 이전 방식 목록 확정의 0개 완료 거부는 그대로 | `tests/test_ees_shared_tools_native.py` · shared_empty_search_preserves_empty_completeness, shared_zero_selected_completes_but_keeps_original_partial_result. 기존 empty_and_fully_excluded_lists_cannot_bypass_completion_policy 유지 (로컬 통과) |
| 공용 읽기 재조회 저장·게시·횟수 제한과 중복 요청 재실행 없음 | 같은 파일 · shared_read_retry_publishes_and_keeps_bounded_native_attempts (로컬 통과) |
| 그룹 밖 표시/실행 차단, 실행 중·멈추지 않은 자동 회차의 버전 변경 차단, 서버·화면의 버전 문구 일치 | 같은 파일 · outside_group_run_view_exposes_only_permitted_group_and_assignee_names, running_and_unstopped_automatic_runs_hide_and_reject_version_acceptance, version_change_server_and_screen_share_exact_pinned_current_message (로컬 통과) |
| 도우미 요약 허용 필드 · 실패 격리 | 같은 파일 · required_shape_change_refused(요약), optional_summary_failure |
| 도구 바꾸기 · 이전 방식에서 바꾸기 · 목록 연결 칸 숨김 · 확인창 | `tests/test_ees_work_authoring_ui.cjs` · shared tool switching 외 3개 |
| C66 방법별 작업 상세 · D5 확인/취소와 자동 생성분 정리 · 입력 출처/고정값 왕복 · 공용 앞 작업 결과 비활성 · 기존 저장 자료·공장별 범위 보존 · 읽기 전용 · 480/1366 화면 | `tests/test_ees_work_authoring_ui.cjs` · `tests/test_ees_work_figma_authoring_native.py`. C66 구현·최종 CI·실제 렌더 대조 상태는 [현재 상태](../STATUS.md)에서 확인하며 위 #96 검증을 새 화면의 통과로 대신하지 않음 |
| B10-1 머리·빈 목록·확인 전 꼬리표, B10-2 확인 전 꼬리표, B10-5 조회 꼬리표·하단 안내 | `tests/test_ees_work_authoring_ui.cjs` · B10 common heading, B10 picker keeps read badges (UI 회귀 통과) |
| 그룹 밖 입력 읽기 전용·실행 단추 숨김·그룹/담당 표시, 실행 중·멈추지 않은 자동 회차의 버전 교체 숨김 | `tests/test_ees_work_figma_runtime_ui.cjs` · shared group outsiders, shared execution uses canonical server wording (UI 회귀 통과) |
| 공용 0건 직접 확인·0개 선택 한 번 질문, 이전 방식 0개 완료 차단 | 같은 파일 · shared search result cards, shared zero results confirm directly (UI 회귀 통과) |
| 실제 제품의 B10-1 · 2 · 5 배치 · 포커스 · 저장 | `tests/test_ees_work_figma_authoring_native.py` · b10_shared_tools (실제 화면과 최초 관측 실패·보완은 검증 기록, 최종 판정은 #96 Checks 참조) |
| 실제 실행 화면 정상·부분 확정/다음 작업/종료·0건·0개 선택·그룹 밖·확인 필요·버전 변경·실행 중/자동 회차 단추 | `tests/test_ees_work_figma_runtime_native.py` · shared_runtime_normal_partial_confirmation_next_job_and_close_evidence, shared_search_zero_rows_and_zero_selection_each_complete_once, shared_runtime_group_review_version_and_running_gates (첫 CI의 신규 3개 통과. 보완 뒤 최종 head는 #96 Checks 참조) |
| **사내 확인(미확인)** | Confluence 기본 도구의 설치 원본 · 주소 · 허용 공간, 개인 설정 암호화, 팀원 PAT 저장, 공용 도구 그룹의 Open WebUI 도구 읽기 권한 |

<a id="st-open"></a>

## 11. 결정 필요와 다음 단계

| ID | 내용 | 정할 때 |
|---|---|---|
| ST-OPEN-1 | **부분 결과 뒤의 다음 작업과 회차 종료 — 변경 전 기록.** 기존 `_work_dependencies_ready`와 `close_run`은 선행 작업이 완료/제외가 아니면 진행·종료를 막아, 찾기 결과가 있거나 이전 방식 읽기가 일부이면 사람이 확정한 뒤에도 다음 작업과 회차 완료 종료가 막혔습니다(AI 보고 초안의 제한된 정책만 예외). 이 문제와 최초 관찰은 [이번 평가](../../evals/v4-ui-20260930.md#shared-tools-spec-20261016)에 보존합니다. | **결정됨·구현(10-16)**: 사람이 확정하면 다음 작업 시작 · 회차 종료 허용, 부분 결과 표시는 기록에 남김(공용 · 이전 방식 읽기 공통) → ST-RUN-7 |
| ST-OPEN-2 | **찾기 0건의 판정 — 변경 전 기록.** 기존에는 선택 0개 완료 정책이 없어 검색 결과 0건과 결과 중 0개 선택 모두 완료 확정을 거부했습니다. 이전 방식은 그 경계를 유지합니다. | **결정됨·구현(10-16)**: 0건 · 0개 선택 모두 담당자가 확인하면 완료, 공용 도구 찾기 작업만 → ST-RESULT-5 |
| ST-OPEN-3 | 한 작업 안 찾기 → 읽기 이어 붙이기의 입력 연결, 후보가 여럿일 때 사람 선택(B10-6 · 7) | 1단계-2 구현 전 |
| ST-OPEN-4 | 게시하는 사람에게도 본인 PAT를 요구하는 것(ST-AUTH-6)이 의도인지 | 1단계-2 구현 전 |
| ST-OPEN-5 | 쓰는 곳에 자동 실행 계획(`execution.calls`)의 공용 도구 포함. `06a92e4`는 기존 `node.shared_tool_id` 사용처의 자동 실행 표시를 실제 위임 예약의 작업 목록·고정 게시본과 대조하도록 보완했으며, `execution.calls` 자체의 사용처 집계는 아직 없음. `test_automatic_use_requires_delegated_job_in_scheduled_version`가 전자의 근거 | 1단계-2: `execution.calls` 집계만 남음 |
| ST-OPEN-6 | 판정 비용: 목록 · 요약 · 호출마다 설치 도구 전체를 다시 읽고 지문을 계산함. `run_access`는 상태를 읽을 때마다 Native 그룹 · 사용자도 조회함 | 1단계-2 |
| ST-OPEN-7 | 명세 작성 당시 같은 상태 문구가 서버와 화면 두 곳에 달랐음. B10-2 · B10-5 카드의 문구를 서버의 공용 문구 원본으로 통합하고 화면도 같은 값을 사용 | 구현 · Native·UI 회귀 통과, 실제 제품 화면·최종 CI는 [검증 기록](../../evals/v4-ui-20260930.md#shared-tools-spec-20261016)과 #96 Checks 참조 |
| ST-OPEN-8 | 공통 패널 폭: Figma 580px, 제품 기본 480px. ‘공통 · 화면 틀·이동’에서 정함 | ‘공통 · 화면 틀·이동’을 고칠 때 |
| ST-OPEN-9 | Jira 6 · GitHub 2의 결과 형식. 정하기 전에는 확인할 수 없음(준비 중) | 해당 도구를 켜기 전 |

<a id="tools-redesign-v2-phase1-20261105"></a>

## 도구 재설계 2판 · 1페이즈 작성·저장 계약

2026-11-05 사용자가 2판 기준의 1페이즈를 서브에이전트로 병렬 구현하도록 요청했다. main `8258318`에서 시작한다. 아래 ST-P1 규칙은 새 작성 경로에 적용한다. 위 1단계-1의 기본 제공 실행·권한·버전 규칙과 기존 자료는 보존한다. 새 작성에는 담당자를 요구하지 않으며 기존 ST-ADMIN-2/5의 사용 설정 변경은 2페이즈에서 다룬다.

| ID | 계약 |
|---|---|
| ST-P1-1 | 관리자만 새 도구 목록/코드/정의를 조회·작성·가져오기·검사한다. 담당자 대신 작성/수정 계정·시각을 기록한다. 기존 그룹 사용 권한과 업무절차 담당자 처리는 변경하지 않는다. |
| ST-P1-2 | 추가 저장 `work_tool_drafts`에 코드·입력/결과 UI 정의를 같은 revision으로 저장한다. 사용 버전 `active_version`과 수정본 revision은 별개다. 이 단계의 새 도구 active_version은 null이며 업무 선택·실행 대상이 아니다. 기존 Native 코드·설정·개인 PAT·관리 도구·진행 건·기록을 수정하지 않는다. |
| ST-P1-3 | 작성 중 코드와 불완전한 입력/결과도 저장하여 다시 편집할 수 있다. 정적 검사 결과는 오류 목록으로 따로 표시한다. 코드 확인과 저장은 import/exec/eval/함수 실행·외부 요청을 하지 않는다. 검사 통과는 시험/사용 승인이 아니다. |
| ST-P1-4 | 기존 도구에서 가져오기는 현재 읽기 권한이 있는 Native 원본 코드의 복사다. 서버가 현재 권한을 다시 검사한다. 설정과 PAT는 읽거나 복사하지 않는다. 원본에 하드코딩한 비밀은 안전하게 추출했다고 간주하지 않으며 입력 코드 자체를 로그에 쓰지 않는다. |
| ST-P1-5 | 저장은 expected_revision으로 충돌을 거부하고 request_id로 재전송을 처리한다. 실패/충돌 때 입력은 유지한다. 사용 중 버전과 원본 참조는 수정본 저장으로 변경되지 않는다. 기존 사용 도구를 이 테이블로 이관하거나 활성화하는 작업은 포함하지 않는다. |
| ST-P1-6 | 코드의 Tools 공개 함수에서 지원하는 기본형(str/int/float/bool), List/list, Literal, Optional을 정적으로 읽는다. Valves/UserValves와 __user__ 등 내부 인자는 업무 질문이 아니다. 지원하지 않는 동적 형식은 추정해 통과시키지 않고 진단한다. 선택지 실제 값은 코드가 원본이며 UI에서 질문·표시 이름을 정한다. 반환 경로는 표시 정의로 저장하고 실제 결과 검증은 2페이즈 시험에서 한다. |

### 공통 API와 자료

기존 `/api/ees-work/operations` GET/POST를 재사용한다. POST 신규 `tool_draft_` 작업은 기존 실행/기본 제공 확인과 분리한다. 오류는 기존 `{ok:false,error:{code,message}}`를 따른다.

| action/조회 | 입력 | 성공 응답 |
|---|---|---|
| GET operations | 기존 조회 인자 | 기존 결과 + 관리자에게 `tool_drafts` 요약 배열, `tool_import_sources` 배열. 비관리자는 빈 배열. 코드/설정 없음 |
| tool_draft_get | tool_id | `{ok:true,tool_draft:record}` |
| tool_draft_check | draft | `{ok:true,check:{valid,errors,functions,input_schema}}`, 저장 안 함 |
| tool_draft_save | tool_id(새 도구는 생략), draft, expected_revision(최초 0), request_id | `{ok:true,tool_draft:record}` |
| tool_draft_import | source_tool_id, function, expected_revision:0, request_id | 원본을 복사한 새 record 응답 |

record = `{id,revision,active_version:null,draft,check,created_by,updated_by,created_at,updated_at}`. 요약 = `{id,name,description,target,kind,revision,active_version,state:'draft',updated_at}`. 가져오기 후보 = `{id,name,functions:[string]}`.
draft = `{name,description,target,kind:'read',code,function,input_ui,output_ui}`. input_ui는 인자명별 `{label,question,widget,option_labels,default}` 사전, widget은 text/number/boolean/select/multiselect. option_labels는 실제 값→표시 이름 사전. output_ui = `{kind:'list',path:'documents',fields:[{path,label,role,hidden}]}`, role은 title/category/url/id/text.
check.errors = `[{code,message,field?,line?}]`, functions = `[{name,input_schema}]`, input_schema는 선택 함수의 JSON schema. AST로 확인할 수 없는 반환값의 실재/타입을 확인했다고 표시하지 않는다.
핵심 오류는 `admin_required`, `tool_draft_not_found`, `tool_draft_conflict`, `tool_draft_invalid`, `tool_draft_source_unavailable`. 기존 HTTP 오류 전달 방식을 유지한다.

작성 내용이 미완성인 경우와 JSON 구조가 잘못된 경우를 구분한다. `input_ui`/각 입력 항목/`option_labels`/`output_ui`는 객체, `fields`는 객체 배열이어야 한다. 이름·질문·위젯·경로·역할·선택지 표시 이름은 문자열, `hidden`은 boolean이며 알 수 없는 키는 거부한다. 누락된 표시 값은 빈 문자열, 위젯은 text, 역할은 text, hidden은 false, fields는 빈 배열로 채운다. 이 구조 안의 미완성 값은 저장하고 검사 오류로 표시한다. 기본값은 JSON 값으로 보존한다.

저장 자료는 UTF-8 JSON 1MiB, 코드 저장은 262,144자까지다. 정적 검사는 코드 200,000자·함수 32개·함수당 인자 32개·선택지 64개·선택지 문자열 512자·식별자 128자, 누적 schema 48KiB·최종 검사 응답 128KiB 이내로 제한한다. 정적 정의 한도 초과는 `definition_limit`과 빈 schema로 진단하며 사용자 코드를 실행하지 않는다. 코드 저장 한도 안의 검사 불가 코드는 수정본으로 보존할 수 있다.

대표 자료는 [공통 fixture](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/fixtures/tools_phase1_contract.json). 실제 API를 호출하지 않는 합성 코드로 list_documents/doc_types, Literal 세 값, documents의 네 필드를 고정한다.

### 화면 기준과 병렬 담당

Figma [2판 헤더](https://www.figma.com/design/XK2wTos6sEuxSHhIj7cqg6?node-id=1285-1842), T01 `2017:76`, T02 `2016:2`, T02A `2033:202`, T03 `2016:84`, T04 `2016:186`을 2026-11-05 조회 기준으로 사용한다. 고정 렌더는 [조회 메타데이터](../mockups/ees-work/tools-phase1-20261105/metadata.json)와 같은 폴더의 T01/T02/T02A/T03/T04 PNG에 보존했다(UI 커밋 `bcd9cb5`). 새 패널도 기존 공통 패널 토큰과 탭을 재사용한다. 시안 표시·합성 메뉴 수·대화 예시는 비교 대상에서 제외하고 도구 기능 패널을 비교한다. 1920×1080/1366×768과 좁은 화면에서 입력·저장·다시 열기 및 넘침을 검사한다. 시험·사용 탭은 이 단계에서 비활성으로 표시하며 가짜 성공을 만들지 않는다. 기존 도구의 사용 관리 경로는 보존한다.

코드 확인 없이 바로 저장해도 유일한 함수의 입력 정의를 표시하며, 저장 중 추가로 입력한 내용은 미저장 상태로 남긴다. 함수·인자·선택지를 바꿔 코드에서 사라진 표시 설정은 자동 삭제하지 않는다. 이전 설정과 정리할 항목을 보여주고 사용자가 확인하면 지운다. 충돌 시 내 변경을 보존한 채 최신 저장본을 비교하고, 명시적으로 내 변경을 버릴 때만 최신본을 편집기에 연다. 관리자 권한이 회수된 상태를 받으면 수정본·코드 캐시를 비우고 작성 화면을 닫는다.

- A(root): 이 명세·TASK·STATUS·CHANGELOG·README·evals, fixture, 빌드/설치 목록과 통합 검사.
- B: Python 서비스/Native/API와 Python 서비스 검사. 추가 모듈은 기존 scripts 안에 두고 A에 배포 포함 경로를 알린다.
- C: branding/ees/ui JS·CSS와 JS 화면 검사, Figma 고정 비교 자료.
- 검증 에이전트: 통합 브라우저 검사·독립 리뷰(담당은 root와 조정).

소유 밖 파일 변경은 요청해 조율하며 root가 최종 문서·조립을 갱신한다. 하위 세션별 PR 대신 같은 계약에서 독립 worktree 커밋을 만들고 root가 한 PR로 통합한다. 사용자 요청의 서브에이전트 방식에 맞춘 운영 변경이며 main 병합·사내 배포는 포함하지 않는다.

<a id="tools-redesign-v2-phase2-20261105"></a>

## 도구 재설계 2판 · 2페이즈 연결·시험·사용 설정

2026-11-05 사용자가 1페이즈 완료 뒤 2페이즈 진행을 요청했다. 기준은 PR #123의 `448f9aa`(CI479 성공)이며 같은 PR에서 이어서 통합한다. main 병합·사내 배포는 포함하지 않는다. 작성 도구의 연결 설정, 저장본 시험, 사용 버전·그룹·근거·사용 중지를 구현한다. 업무절차 선택·연결·실행은 3페이즈다. 기존 기본 제공·이전 방식 도구는 기존 계약을 유지한다.

### 동작과 보존 경계

| ID | 계약 |
|---|---|
| ST-P2-1 | 새 작성 경로의 연결·시험·사용 설정은 관리자만 한다. 담당자 필드는 추가하지 않고 확인 계정·시각을 기록한다. 현재 계정·관리 권한·Native 접근을 요청 때와 비동기 완료 때 다시 확인한다. 시험 입력·원본 결과는 실행 계정에게만 보이며 다른 관리자에게 자동 공개하지 않는다. |
| ST-P2-2 | 초안 저장·목록·조회·정적 검사는 코드를 실행하지 않는다. 사용자가 저장된 수정본의 ‘시험 실행/다시 시험’을 선택할 때만 정확한 코드 snapshot을 실행한다. 관리자 작성 코드는 기존 Native 관리자 코드와 같은 서버 권한의 신뢰 범위다. AST 검사·조회 분류·worker를 보안 sandbox나 외부 변경 방지 보장으로 설명하지 않는다. frontmatter requirements 자동 설치는 허용하지 않는다. |
| ST-P2-3 | 새 도구마다 원본과 다른 Native 설정용 identity를 명시 생성한다. 그 Native 행은 제품이 제공하는 고정 설정 코드와 빈 업무 함수 목록을 유지한다. 코드 내용을 추정해 기존 도구에 연결하거나 원본·설정·PAT를 복사/덮어쓰지 않는다. 개인 설정 조회가 초안 코드를 실행하지 않게 한다. 작성·사용 코드의 원본은 새 도구의 Work 수정본·불변 버전이며 Native loader에는 정확한 content를 명시 전달한다. 기존 자산 보호가 활성화된 프로세스는 같은 잠금을 유지하고, 보호가 없는 별도 시험 프로세스에서는 DB를 조회·정규화하지 않는 명시 문자열 content 로딩만 허용한다. 생략/None 로딩·캐시·Native 자산 writer는 보호 없이 사용할 수 없다. |
| ST-P2-4 | T02B의 주소와 현재 로그인 계정의 토큰을 설정한다. 토큰은 해당 Native identity의 기존 UserValves.PAT 저장과 암호화를 재사용하며 별도 비밀 저장소·시스템 계정 매핑·타 계정 대행을 만들지 않는다. 암호화가 꺼졌거나 저장/복호화를 확인할 수 없으면 실패한다. 토큰 원문은 조회 응답·시험·사용 버전·영수증·감사·로그에 넣지 않는다. 비워서 저장하면 본인 기존 토큰을 유지하고, 입력하면 교체한다. 다른 사용자 설정의 동시 변경을 덮지 않는다. |
| ST-P2-5 | 연결에는 revision과 비밀 아닌 주소를 기록한다. 주소는 http/https 기본 주소만 허용하며 userinfo·query·fragment를 받지 않는다. 시험은 저장된 draft revision·connection revision·Native identity·계정 자격 상태·실행 환경을 고정한다. 코드·입력/결과 정의·연결·계정 자격이 바뀌면 이전 시험으로 사용 설정할 수 없다. 작성 도구의 환경 stamp는 기존 Native 환경 식별과 실제 배포된 native/worker/lifecycle/static-check/자산 보호 5모듈의 bytes hash를 포함하며 파일 확인 실패는 거부한다. 기존 기본 제공 도구의 환경 계약은 바꾸지 않는다. 연결 수정은 기존 사용 버전의 주소·코드 snapshot을 바꾸지 않는다. |
| ST-P2-6 | 시험은 별도 짧은 수명 worker에서 Native 호환 Tools/예약 인자 바인딩을 사용한다. 후보 설정은 BASE_URL 및 선언된 서비스별 BASE_URL, 현재 계정 PAT에 주입한다. 나머지 코드 설정의 기본값·허용 범위를 임의로 넓히거나 기존 설정을 복사하지 않는다. 제한 시간·입출력 크기를 제한하고 중단된 시험을 자동 재실행하지 않는다. worker 종료는 보안 격리를 뜻하지 않는다. 사용자 stdout/stderr·원문 traceback은 공개/저장하지 않는다. 시험에서 주입하는 예약 인자는 __user__, __id__, __request__, __metadata__이며 그 밖의 필수 예약 인자는 명시 오류로 거부한다. |
| ST-P2-7 | 입력은 저장된 정적 schema에 따라 서버에서 검사한다. 실제 반환값에서 output_ui.path의 목록과 각 표시 필드·URL 형식을 확인한다. 잘못된 결과를 예시 데이터로 대체하지 않는다. 정상 0건은 실패와 구분해 사용 설정을 허용하되 개별 항목의 표시는 확인하지 못했음을 기록/표시한다. 부분·잘림·크기 초과·형식 오류는 사용 설정을 막는다. 시간 초과·응답 유실은 외부 영향이 없었다는 증거가 아니며 같은 요청을 다시 실행하지 않는다. |
| ST-P2-8 | 시험 id는 request_id로 중복 실행을 막는다. 완료·실패·중단 기록을 보존하고 실패 후 시험 입력을 유지한다. 지연 응답이 이후 편집이나 다른 계정의 화면을 덮지 않는다. 연결 저장 영수증에는 토큰을 포함하거나 토큰에서 유도한 요청 지문을 저장하지 않는다. 같은 연결 저장 request_id는 최초 결과만 재사용하므로 새 토큰 교체에는 새 요청 번호를 쓴다. |
| ST-P2-9 | 사용 설정에는 본인이 성공시킨 현재 snapshot의 trial_id, 현재 draft/connection/use revision, 기존 그룹 1개 이상, 확인 근거 8~2,000자가 필요하다. 근거에 비밀 형태를 받지 않는다. 최초 v1, 코드·입출력·비밀 아닌 연결 snapshot이 달라질 때만 새 불변 버전을 만든다. 동일 snapshot 재확인·그룹 변경은 버전을 올리지 않는다. 기존 사용 버전과 수정본 revision은 별개다. |
| ST-P2-10 | 사용 권한 변경·사용 중지는 use revision으로 충돌을 막는다. 사용 중지는 저장·재시험·재확인으로 자동 해제하지 않는다. 이미 확인된 도구의 장애 중에도 사용 중지·그룹 축소를 허용하고 그룹 확대·사용 재개는 현재 사용 snapshot/Native 상태를 확인한다. 업무 실행에서의 그룹 적용은 3페이즈에서 연결하며, 2페이즈만으로 기존 작업의 선택·버전 고정·실행 의미를 바꾸지 않는다. |
| ST-P2-11 | 새 저장은 부가 표/필드로 구성하고 기존 draft 자료를 읽는다. 여러 저장소를 건드리는 연결/권한 변경은 현재 상태를 비교해 적용하며 실패를 성공으로 처리하지 않는다. 기존 Native 설정용 행이 사용자가 바꾼 내용과 다르면 자동으로 재등록·덮어쓰지 않는다. 기존 기본 제공 도구·계정·대화·근거·프로그램 Restore 범위를 보존한다. |

연결 자격 변경 감지는 기존 Native 암호문 blob의 지문을 비공개 시험 메타데이터에만 보관해 수행한다. 토큰 원문이나 원문에서 만든 지문을 저장하지 않으며 이 암호문 지문도 API·영수증·감사에 내보내지 않는다. Native 개인 설정에서 직접 토큰을 바꾼 경우도 이전 시험이 무효가 된다. 계정 설정 갱신은 전체 settings를 비교하는 CAS로 다른 설정의 동시 변경을 보존한다.

실행 환경에는 고정 Native 환경과 설치된 작성 실행·worker·lifecycle·정적 검사·asset guard 파일의 바이트 지문을 포함한다. 파일 변경/누락 때 이전 시험으로 사용 설정하거나 기존 환경 확인으로 사용을 재개하지 않는다. worker의 명시 문자열 코드 로딩은 Native DB 조회·정규화·쓰기와 구분하며 독립 프로세스에서 서버 guard가 없을 때만 허용한다. 기존 서버 guard가 있으면 동일한 보호를 유지하고 Native DB 쓰기·캐시 조회는 guard 없이 허용하지 않는다. [원인·검사 근거](../../evals/tool-authoring-20261105.md#pr123-merge-review-20261105).

시험 입력은 64KiB, 저장할 반환값은 256KiB·목록 500개로 제한한다. worker 경계는 30초·입력 1MiB·출력 2MiB이며 한도 초과는 성공으로 축약하지 않는다. 반환 객체 최상위의 `status`/`completeness` 값이 `partial`, `truncated`, `page`, `incomplete`이거나 `partial=true`, `truncated=true`, `has_more=true`이면 부분 신호로 인식한다. `status`/`completeness`가 `unknown`이면 확인 불가로 기록하고 사용 설정을 막는다. `complete`는 수신한 응답의 형식을 검사했다는 뜻이며 외부 원본 전체 조회를 보장하지 않는다. 명시적 부분 신호나 worker 잘림은 사용 설정할 수 없다.

### 공통 API

기존 operations POST를 사용한다. 모든 mutation은 request_id, 오류는 기존 `{ok:false,error:{code,message}}`다. 시험/사용 응답에 코드·토큰을 복제하지 않는다. 사용자 입력 필드와 원본 결과는 비밀 제거·크기 제한 후 본인 시험 조회에만 둔다.

| action | 주요 입력 | 결과 |
|---|---|---|
| tool_draft_get | tool_id | 기존 record + phase:2, connection, trial(본인 최신), use |
| tool_draft_connection_get | tool_id | connection `{revision,base_url,configured,token_set,native_id}`; 토큰 값 없음 |
| tool_draft_connection_save | tool_id, expected_revision(초안), expected_connection_revision, base_url, token(선택) | connection + tool_draft; 빈 token은 유지 |
| tool_draft_trial_start | tool_id, expected_revision, expected_connection_revision, inputs | trial; 저장본만 시험. 실행 중 재전송은 같은 id/상태 |
| tool_draft_trial_get | tool_id, trial_id | 본인 trial과 현재 eligible_for_activation |
| tool_draft_use_set | tool_id, trial_id, expected_revision, expected_connection_revision, expected_use_revision, groups, evidence | use + tool_draft |
| tool_draft_use_access | tool_id, expected_use_revision, groups | use; 새 시험 없이 접근 그룹만 변경 |
| tool_draft_use_disable | tool_id, expected_use_revision | use; 현재 버전·기록 보존 |
| tool_draft_use_enable | tool_id, expected_use_revision | use; 명시 재개, 유효한 현재 사용 snapshot 확인 |

`trial = {id,tool_id,draft_revision,connection_revision,status,started_at,finished_at,duration_ms,inputs,rows,raw_result,count,completeness,fields_checked,errors,warnings,eligible_for_activation,activation_reasons}`. status는 running/succeeded/failed/unknown, completeness는 complete/empty/partial/unknown이다. 완료된 시험의 당시 사실과 지금의 활성화 가능 여부를 구분한다.

`use = {revision,active_version,state,groups,evidence,confirmed_by,confirmed_at,versions}`. state는 draft/active/disabled, versions는 `{version,confirmed_by,confirmed_at,evidence}`의 읽기 전용 이력이다. 담당자나 되돌리기 UI를 추가하지 않는다. 화면의 enabled/disabled는 서버 권위값과 현재 미저장 상태를 함께 반영한다. operations에는 `tool_draft_phase:2`를 반환해 기존 1페이즈 응답과 구분한다.

### 화면·병렬 소유권과 확인

Figma 2판 T02B `2052:207`, T05 `2016:277`, T05A `2018:160`, T05B `2052:236`, T05C `2052:358`, T05D `2052:481`, T05E `2054:261`, T06 `2017:333`, T09 `2018:194`를 2026-11-05 읽기 전용 조회했다. 연결 저장/취소는 기능 작성에서 열면 기능 작성으로, 시험에서 열면 시험으로 돌아간다. 실패 시 입력 유지, 수정본 시험과 현재 사용 버전 구분, 공통 패널/탭·포커스·1920/1366/360 배치를 확인한다. 0건·부분·네트워크/자격/형식 오류·동시 변경·중복 시험·사용 중지·권한 회수와 기존 사용자 자산 보존을 합성 데이터로 검증한다. 실제 사내 토큰이나 외부 서비스 호출은 사용하지 않는다.

- root: 이 계약·공통 fixture·문서·배포 파일 목록·통합·PR/CI.
- backend: 수정본 lifecycle·연결/시험/사용 API·저장·서버 단위/Native 검사. 실행 worker/Native 설정 adapter는 같은 계약으로 하위 담당과 분리한다.
- frontend: JS/CSS·정적 자산·Node 화면 검사·고정 Figma PNG/메타데이터.
- validation: 실제 Native 브라우저 왕복·상태·화면 대조. review: 독립 권한/동시 변경/비밀·회귀 검토.


<a id="tools-redesign-v2-phase3-20261105"></a>

## 도구 재설계 2판 · 3페이즈 업무절차 연결·실행

2026-11-05 사용자가 “3페이즈도 진행해줘”라고 요청했다. 기준 main `16cf557a742b6f90f455bdf9a48d2f6509a3922a`는 #123의 작성·시험·사용 설정과 #124의 내 업무 제거를 포함하며, 동일 tree의 CI487 필수39개·브라우저105개가 통과했다. 새 작업 브랜치에서 서버·화면·검증을 병렬 구현해 한 PR로 통합한다. 실제 사내 배포와 새 외부 변경 기능은 포함하지 않는다.

### 동작과 기존 계약의 적용

| ID | 계약 |
|---|---|
| ST-P3-1 | 도구의 ‘업무절차에서 사용’에서 편집할 수 있는 절차→단계→작업을 고른 뒤 그 작업의 도구 연결 창으로 이동한다. 대상 선택 자체는 저장이 아니다. 연결하기는 열린 편집본만 바꾼다. 이후 절차를 저장하고 게시하면 반영된다. 2026-11-24부터 저장은 초안만 남기고 게시는 ‘게시’ 단추로 한다([저장·게시 계약](../mockups/ees-work/TASK.md#try-before-publish-implementation-20261124), 이전의 [게시 상태 선택 저장](../mockups/ees-work/TASK.md#procedure-publication-save-20261106)을 대체). 취소·Escape·권한 변경·늦은 응답으로 다른 작업이나 새 편집을 덮지 않는다. 미저장 절차를 다시 열 때 기존 편집본을 보존한다. |
| ST-P3-2 | 사용 설정된 작성 도구를 기존 공용 도구 선택과 shared_tool_id 경로에 포함한다. 작업에는 도구 ID와 입력 연결만 저장하고 버전·코드·토큰을 직접 저장하지 않는다. 목록·연결·실행 준비·실제 호출은 같은 사용 상태·그룹·Native 권한을 판정한다. 미확인/중지/환경 불일치는 선택·실행을 막고, 이미 연결된 작업의 이름·입력과 과거 기록은 보존해 원인을 안내한다. 기존 기본 제공·이전 방식 도구 계약은 유지한다. |
| ST-P3-3 | T08/T08A 및 최신 수동 게시 결정에 따라 미완성 저장·게시는 허용한다. ST-AUTH-6/ST-JOB-5의 과거 PAT 게시 차단을 작성 도구에 되살리지 않는다. 실제 실행 준비에서 필수 입력·현재 도구 상태·실행 계정 권한/자격을 검사한다. 게시 상태와 실행 가능한 상태를 구분한다. |
| ST-P3-4 | 질문·선택지·기본값은 현재 사용본의 input_schema/input_ui를 사용한다. 실행할 때 입력/고정값의 기존 연결을 재사용한다. Optional·정수/실수·boolean·Literal·List[기본형/Literal]을 축소하지 않는다. 생략·null·빈문자·false·0·빈 배열을 구분한다. 생성된 입력에는 authored_schema(원래 property schema)와 기존 shared_tool_generated 출처를 둔다. 서버의 실제 검사 원본은 고정 사용본 schema이며 클라이언트 metadata를 신뢰해 검사를 생략하지 않는다. 직접 만든 입력·변경한 연결은 기존 정리 규칙대로 보존한다. |
| ST-P3-5 | 회차 시작에 기존 work_shared_tool_pins로 현재 사용 버전과 비밀 없는 참조를 고정한다. 새 사용 버전은 다음 진행 건에서 사용한다. 기존 진행 건의 pin은 자동 변경하지 않고 ST-RUN-4처럼 다음 호출을 멈춰 명시적으로 새 버전을 수락하게 한다. 실행 중·멈추지 않은 자동 진행은 버전 수락할 수 없다. 기존 완료 내역·판정·입력·결과는 바꾸지 않는다. Figma의 ‘기존 진행 건 보존’은 기존 이 규칙을 유지하는 것으로 구현한다. |
| ST-P3-6 | 실행할 때 저장된 불변 사용 버전에서만 코드·연결 주소·함수·입출력 정의를 읽고 P2 Native worker로 실행한다. 요청으로 코드/참조를 바꿀 수 없다. 실행한 현재 계정의 Native 개인 PAT만 사용하며 관리자·시험자 자격을 대행하지 않는다. 시험자 credential stamp를 다른 실행자와 비교하지 않는다. 관리 동작은 계속 관리자만 가능하다. 일반 사용자의 개인 PAT는 기존 Native UserValves 목록·설정 경로를 재사용하고 chat.valves 권한을 우회하지 않는다. |
| ST-P3-7 | 실제 호출 직전과 비동기 완료 시 현재 계정·업무 범위·도구 그룹·Native ACL/개인 자격·환경을 재확인한다. 상태·버전·입력·계정이 바뀐 늦은 결과를 새 근거로 붙이지 않는다. 동일 request 중복은 한 번만 실행하고 timeout/응답 유실/unknown은 자동 재실행하지 않는다. 이미 끝난 결과는 기존 불변 attempt에 보존한다. 사용 중지는 다음 호출부터 막고 완료 기록은 유지한다. |
| ST-P3-8 | O15B의 문서 목록은 사람 판정의 근거이며 행별 체크/목록 확정 화면이 아니다. 작성 도구 연결의 기본은 기존 human_confirm와 human_confirmation:true이고 사용자가 쓴 확인 기준은 보존한다. 기존 managed search_pages의 list_confirm 의미는 바꾸지 않는다. 이 기본 흐름은 조회 성공만으로 승인하지 않고 작업 전체를 승인·조건부 승인·미승인으로 명시 판정한다. 기존 judgments와 기본 상태 의미를 재사용하며 새 판정 상태를 만들지 않는다. 기존 절차에서 명시한 자동 판정·completion 계약까지 일괄 사람 판정으로 강제하지 않는다. |
| ST-P3-9 | 실제 반환 목록·출력 역할/표시 항목·주소를 사용본 output_ui로 검사하고 표시한다. 예시 데이터로 대체하거나 외부 id를 필수/유일하다고 추정하지 않는다. 원문 id/결과는 덮지 않는다. 필요하면 저장 attempt의 행 순서 기반 내부 표시 키를 별도로 둔다. 목록0건과 부분/잘림을 구분한다. 형태가 유효한 부분 결과는 부분 상태로 사람이 판정할 수 있고 기존 ST-RUN-7의 확정 후 진행 조건을 적용한다. 0건도 사람이 확인하며 실패/unknown은 승인할 수 없다. P2 시험의 부분 결과 사용 설정 차단은 유지한다. |
| ST-P3-10 | 화면에는 조회 건수·시간·현재 attempt의 도구 버전과 실제 입력·결과를 보이고 판정은 해당 attempt에 결합한다. 다시 실행은 새 attempt로 만들며 이전 판정/근거를 덮지 않는다. 공동 진행 상태·현재 실행자 권한으로 제한되는 근거·개인 대화의 기존 경계를 유지한다. 사용 중지나 현재 버전 변경만으로 과거 본인 근거를 숨기지는 않되 현재 업무 범위·그룹·Native 읽기 권한·개인 자격은 계속 확인한다. 접근 회수 후 개인 결과·코드·토큰을 목록/오류/로그/다른 계정에 노출하지 않는다. |
| ST-P3-11 | T06 쓰는 곳은 접근 가능한 절차·단계·작업으로 이동하며 초안/게시본/실제 위임 예약을 구분해 집계한다. 자동 실행의 기존 계정·권한·회차·스케줄 저장소를 재사용하고 이번 범위를 별도 실행 엔진이나 여러 도구 이어 붙이기로 넓히지 않는다. 기존 execution.calls에 이미 연결된 authored 참조도 같은 권한·버전 판정을 거치게 한다. |
| ST-P3-12 | 사용 버전/상태 원본은 P2 표이며 work_shared_tools에 복제하지 않는다. 동일 내용 재확인 때 version.snapshot.environment는 과거 값일 수 있으므로 현재 승인 환경은 work_tool_use_observations와 실제 환경을 비교한다. 실행 당시 환경은 attempt에 고정한다. 기존 자료·Native identity·개인 설정·프로그램 Restore를 보존하고 읽기 분류/worker를 보안 sandbox로 설명하지 않는다. |

### 공통 인터페이스와 화면

새 연결 mutation은 만들지 않는다. workspace_state의 편집 가능한 workflows와 save_draft(선택한 publication_state 포함, 2026-11-24부터 화면은 저장에 보내지 않고 ‘게시’에서만 보낸다)·start_run, operations.execute, 기존 사람 판정과 shared_tool_accept_version을 재사용한다. T06A 대상 목록은 기존 authoring 조회와 미저장 화면 캐시를 사용한다.

shared_tools의 작성 도구 항목은 `source: authored`, `id: draft-…`, `version`, `state`, `can_use`, `unavailable_reason/unavailable_message`, `group_ids`, 사용본의 `input_schema/input_ui/output_ui`를 제공한다. pin은 기존 `{id,version,reference}`이며 reference에는 작성 도구 식별·불변 버전·지문만 둔다. 코드·PAT는 공개 응답에 포함하지 않는다. 실행 결과 표시 메타데이터와 raw 결과의 공개 범위는 기존 attempt 권한을 따른다. attempt.snapshot.shared_tool은 기존 id/version/reference에 source/name/input_schema/input_ui/output_ui를 그 당시 사용본에서 추가한다. result는 source:authored와 completeness/items/count/fields_checked를 보존한다. items의 내부 id는 row-1 등 저장된 순서를 쓰고 title/category/url과 원본 row를 분리한다. 각 행의 required:false로 작업 전체 사람 판정과 구분하며 원본 외부 id는 row.id에 보존한다. snapshot.arguments는 제출·생략 상태를 보존하고 snapshot.effective_arguments에는 서버가 고정 schema의 기본값을 적용한 실제 호출 인자를 저장한다. 화면은 실제 값을 우선 보여주며 제출하지 않은 값은 기본값임을 표시한다. 두 값 모두 기존 근거 접근 범위를 따른다.

Figma `XK2wTos6sEuxSHhIj7cqg6` 도구 2판 T06 `2017:333`, T06A `2054:384`, T07 `2017:408`, T08 `2017:460`, T08A `2054:420`, T09 `2018:194`; 업무·운영의 O15A `2056:313`, O15B `2056:563`, O15C `2056:813`, 시작창 `2056:1158`, 실행 규칙 `2056:1172`를 2026-11-05 읽기 전용 조회했다. 기존 진행 건이 하나면 그 진행 건에서 실행하고 여러 건이면 선택한다. 미진행이면 절차를 시작하고 해당 작업에서 값을 입력한다(2026-12-08 변경). 고정 context·PNG와 실제1920/1366/360 화면을 대조한다. 시안의 인명·건수·문서는 합성 예시다. 2026-11-06 업무절차17판에 맞춘 도구2.1판은 T08/T08A의 게시 상태 선택·단일 저장과 안내만 바꾼다. [고정 대조 자료](../mockups/ees-work/procedure-publication-20261106/metadata.json).

### 병렬 소유권과 완료 조건

- root: 공통 계약/fixture·문서·패키징 목록·통합·PR/CI. backend: 공용 catalog/버전/실행·Native 계정/자격·Python 검사. frontend: JS/CSS·질문·결과/판정 화면·Node 검사·Figma 고정 자료. validation: 기존 브라우저 fixture와 작성/실행 종단·Full Native product 시험.
- 정상 연결→게시 상태 선택·저장→공동 진행→실제 실행→사람 판정, 미저장 취소, typed 입력,0건/부분/실패/unknown, 버전/그룹/계정 변경·중복/늦은 응답·재실행 이력, 기존 managed/legacy 보존을 검사한다. 실제 Native worker·Windows/Linux·패키징/Restore·화면 대조를 포함한 최종 CI를 확인한다. 실제 사내 연결·데이터는 별도 확인 대상이다.

<a id="api-tools-v11"></a>

## API 명세 관리와 업무 작업 연결

[2026-11-13에 고정한 화면 PNG와 동작 목업](../mockups/ees-work/api-tools-20261113/README.md)과 [구현 계획](../mockups/ees-work/api-tools-20261113/implementation-plan.md)을 기준으로 한다. 아래 규칙은 서비스 API에 적용한다. 워크스페이스의 도구 목록과 작업의 연결 대상은 등록된 API다. 코드 도구 편집·가져오기, 승인, 개인 PAT 설정은 제공을 종료했다. 이전 게시 버전과 회차는 저장 당시의 도구·권한·결과를 유지한다.

- 관리자는 업무 이름·용도, HTTP 방식·주소, 선택적 소속 서비스, 요청 입력과 응답 경로를 저장한다. 시작은 주소 직접 등록이며 제공자가 OpenAPI 3.0/3.1 명세를 준 경우 JSON·YAML URL, 파일 또는 붙여넣기에서 기능을 선택할 수 있다. 해석하지 못한 기능에는 사유가 표시된다. 명세 등록 자체는 외부 호출이나 업무 실행을 일으키지 않는다.
- 업무절차의 ‘시작’은 진행 건을 바로 연다. API 연결에서 ‘실행 시 입력’으로 지정한 값은 해당 작업에서 받는다. 필수값이 비면 그 작업의 호출을 막는다. 고정값, 업무의 공장·시스템, 앞 작업의 확정 결과는 기존 연결을 따른다.
- 이전에 절차나 단계에 선언한 값은 저장된 정의와 실행 기록에 보존한다. 작업이 같은 입력 ID를 사용하거나 기한의 기준으로 참조하는 값은 해당 작업에서 입력한다. 어느 작업도 참조하지 않는 이전 시작 항목은 새 진행 건에서 묻지 않는다.
- 도구 목록 상단에는 볼 수 있는 API 명세의 전체 개수와 관리자의 ‘API 명세 등록’ 버튼을 둔다. 목록과 상세 옆 목록에서는 서비스를 펼쳐 탐색한다. 업무 절차의 작업에 API를 연결하는 선택 창에서는 이름·용도·서비스·주소로 검색한다.
- 등록 API의 상세는 [목업 26번 2판](../mockups/ees-work/design-mock-26-api-detail.html)에 맞춘다. 서비스·이름·용도 다음에 필요한 값(필수·선택)과 등록된 결과 예시를 보여 준다. 연결된 작업은 접근 가능한 업무절차·작업 ID로 센다. 같은 작업의 편집본·게시본·예약본에서 연결 설정이 다르면 펼친 안에 표시한다. 작업 입력, 앞 작업 결과, 업무 범위, 고정값의 출처를 표시하며 텍스트·복합 고정값의 내용은 상세에 보내지 않는다.
- ‘API 상세 정보’에서 호출 방식·주소·입력 및 응답 필드·원문과 서비스 명세 변경 확인을 볼 수 있다. 조회 도구는 ‘조회 테스트’, 변경 도구는 ‘요청 미리보기’로 기존 시험 기능을 연다. ‘명세 편집’은 기존 권한으로 같은 패널의 편집 화면을 연다.
- 관리자는 도구 목록 마지막의 ‘＋ 서비스 추가’ 행에서 이름을 입력한다. 기존 서비스는 해당 서비스 줄의 ‘이름 변경’에서 편집한다. 저장은 Enter 또는 ‘저장’, 취소는 Esc 또는 ‘취소’로 한다. 관리자에게는 API가 없는 서비스도 0개로 표시되며, 빈 서비스의 편집 줄에서만 삭제를 요청할 수 있다. 서비스 이름을 변경해도 서비스 ID와 소속 API 연결은 유지된다. ‘미분류’에는 이름 변경을 표시하지 않는다. [목업 25번 2판](../mockups/ees-work/TASK.md#tool-services-20261208)
- 작업은 API ID·버전, 입력 출처와 사용할 결과 필드를 저장한다. 입력은 상수, 실행 입력, 업무 문맥 또는 확정된 선행 결과에서 가져온다. 공장 값이 필요한 서비스는 호출 URL이나 명세의 입력에 포함한다. 응답은 등록한 경로로 읽으며, 예시 데이터와 실제 실행 결과를 구별한다.
- 직접 작성 중인 절차의 도구 연결 창에서 등록된 API는 첫 저장 전에도 고를 수 있다. 새 API를 등록한 뒤 같은 작업으로 돌아올 때는 저장된 절차 ID가 필요하다. 따라서 관리자는 첫 저장 전에는 저장 안내를, 저장한 뒤에는 ‘API 명세 등록’을 본다.
- 직접 작성한 절차의 첫 저장은 작업을 하나 이상 포함한 `definition`을 `create_workflow`에 보낸다. 서버는 선택한 시스템의 관리 권한을 확인하고 새 절차 ID를 부여한다. 단계·작업 ID와 순서를 유지하며, 연결한 API는 초안에 새로 연결할 때와 같은 권한·입출력 검사를 거친다. 검사를 통과하면 전체 초안을 미게시 상태로 한 번에 저장한다. 실패하면 빈 절차도 남기지 않는다. 기존 이름만으로 만들기와 예시 복사는 종전 요청 형식을 유지한다.
- 절차의 단계 목록에서 도구 작업 줄은 이름과 수행 방식 한 줄이다. 그 줄에는 손볼 상태, 값을 제공하는 작업 이름, 연결이 없을 때의 ‘도구 연결’ 단추를 표시한다. 47차부터 작업 줄 아래에서 입력 출처와 결과를 확인하고 도구를 변경할 수 있다. 작업 화면의 ‘연결된 도구’ 카드에는 주소와 결과 예시도 있다. 작업이 모두 API인 절차를 요약 화면으로 먼저 열던 동작은 없앴고, 모든 절차가 편집 화면으로 열린다(2026-11-27, 지정한 Figma 화면의 ‘도구가 연결된 절차’ 그림을 대체). 손볼 상태는 셋이며 작업 줄, 단계 줄의 개수 표시, 작업 화면이 같은 판단을 쓴다. **도구 연결 전**은 도구 작업에 연결이 없는 것, **도구 확인 필요**는 연결한 API가 이 계정이 볼 수 있는 목록에 없는 것, **입력 확인 필요**는 입력이 결과를 받던 작업이 절차에 없는 것이다(서버는 그 초안을 저장하지 않는다). 결과를 주는 작업이 목록에서 뒤에 있는 것은 오류가 아니며 줄의 말만 ‘뒤 작업’이 된다(실행은 선행 관계를 따른다). [구현 계약](../mockups/ees-work/TASK.md#tool-job-list-implementation-20261127)
- 명세 변경은 영향받는 작업과 필드를 확인한 뒤 적용한다. 편집 가능한 초안의 재연결과 명세 변경은 같은 트랜잭션에서 처리한다. 이미 발행된 절차와 실행한 회차의 참조는 보존한다. 사용 중단 예정은 새 연결 후보에서 제외하며, 철회된 API는 종전 작업의 새로운 호출도 막는다.
- API 그룹이 비어 있으면 워크스페이스에서 열람할 수 있다. 그룹을 지정하면 현재 그룹에 대해 판정한다. 절차 편집 권한과 서비스 호출 권한은 별도다. 저장 전 보여 주는 도우미의 문구 제안은 사용자가 '용도에 반영'과 '저장'을 차례로 선택할 때 명세가 바뀐다.
- 업무 도우미는 사용자가 연결할 수 있는 활성 API를 안내한다. 소속 서비스가 비어 있는 API는 도구 목록과 같은 ‘미분류’로 표시한다.
- 이전 공용 도구를 쓰는 진행 중 회차는 단계와 작업 상세에서 해당 작업의 현재 사용 권한과 회차에 고정한 버전을 확인한다. 버전이 달라지면 실행을 막고, 변경 권한이 있는 사용자가 새 버전을 확인하면 다음 실행부터 적용한다.
- 등록 화면에서 조회 API의 예시와 실제 서버 시험을 구분한다. 변경 요청의 시험은 요청 미리보기를 제공하고, 실제 전송은 업무의 확인·전송 절차를 거친다. 타임아웃으로 처리 결과가 불명확하면 다시 보내지 않는다. 서비스가 별도 상태 조회와 효과 확인 API를 제공하면 각각 확인한 뒤 반영한다.

<a id="published-gsop-40"></a>

### 게시한 업무의 API 연결과 결과 전달

[63번 업무 지도](../specs/workflow-knowledge.md#workspace-63)는 같은 게시본에서 읽은 작업별 API 명세와 필드 연결, 해당 회차가 실제 사용한 시도를 구분한다. 지도에서 절차 등록·편집과 수행 준비, 도구 등록·관리와 조회 시험을 열면 기존 화면에서 사용자가 다음 명령을 선택한다. 지도를 보는 동안 API를 호출하거나 입력값을 확정하지 않는다.

- [50번 데이터 흐름](../mockups/ees-work/flow-20261215/README.md)은 [47차 연결](../mockups/ees-work/handoff-20261214/README.md)을 확장한다. 게시 업무, 절차 편집과 작업에 도구를 연결하는 창은 입력 출처, 호출 API, 결과 사용처 순서로 읽는다. 화면이 좁으면 위에서 아래로 읽는다. 입력 이름과 자료형, 요청 방식과 경로, 받을 결과를 작업에 고정한 버전으로 표시한다. 같은 버전을 조회할 수 없을 때 다른 버전의 예시나 경로를 쓰지 않는다.
- 작업 번호는 위치 안내용이다. 앞 작업 ID·결과 경로와 뒷 작업 ID·입력 이름으로 연결을 구별한다. 넓은 영역에서는 항목 사이에 선을 그리고 마우스·키보드로 가리킨 연결을 강조한다. 출처나 전달처를 누르면 해당 단계를 열고 연결된 항목을 강조한다. 돌아가기로 펼침 상태와 위치를 복원한다. 검색 중 Escape는 검색창이 먼저 처리한다.
- [48번 등록 3판](../mockups/ees-work/registration-pair-20261215/README.md)을 따라 작업 목록이나 API 양식과 미리보기를 나란히 배치한다. 좁을 때는 아래에서 펼친다. 절차에서는 작업을 선택하거나 앞뒤로 이동해 사람의 확인 항목 또는 도구의 입력 출처와 받을 필드를 살핀다. 도구 등록·편집 중에는 주소 변수, 표시 이름, 자료형과 예시 응답에서 고른 경로의 처음 5건까지 확인한다. 응답 예시의 행은 조회할 설비에 따라 임의로 만들지 않는다. 미리보기는 API 호출, 저장, 연결 변경, 실행 또는 판정을 일으키지 않는다.
- 작업이 두 개 이상이면 단계 목록에서 단계·작업·API를 검색하고, 실행 중에는 작업 상태로 좁힌다. 단계가 여러 개일 때는 선택한 작업을 중심으로 연다. 단일 단계는 같은 단계의 작업을 함께 열어 비교할 수 있다. 전체 보기와 작업별 보기를 전환할 수 있으며, 검색·상세 확인 상태는 해당 화면에서만 쓴다. 업무가 바뀌면 초기화한다.
- 목록의 분류별 건수는 보이는 선택 행에서 실제 등장한 짧은 값으로 계산한다. 같은 날짜와 시간대에 기록된 시각이 충분하면 시간 구간별 분포를 표시한다. 응답에 없는 업무 상태를 추정하지 않는다. 결과 검색과 분류는 화면에서 보는 행만 좁힌다.
- 전달을 입증하는 기록은 수신 시도에 저장된 `snapshot.argument_sources`와 `snapshot.arguments`다. 같은 회차, 출처 작업과 시도, 확정한 필드, 실제 인자와 순서가 일치하고 양쪽 근거에 접근할 수 있어야 한다. 선택에서 뺀 행은 건너뛴다. 중복값은 실제로 보낸 배열의 0부터 시작하는 위치로 구분한다. 입력과 출력 간에 별도의 행별 대응을 추정하지 않는다.
- 설정된 연결, 확정 후 사용할 값과 실제 사용 이력을 구분한다. 선행 작업을 다시 실행해도 후속 작업의 기존 기록에는 당시 시도와 입력을 표시한다. 새로 확정한 값이 있으면 비교할 수 있다. 같은 길이의 목록은 순서대로 대조해 처음 달라진 위치를 표시한다. 선행 결과가 정상적으로 비었고 입력이 배열일 때만 빈 목록을 안내한다. 문자열·구조체 상수는 연결도와 API 입력 기록에 노출하지 않는다. 서버의 실행 순서·권한·확정·저장 규칙은 그대로 적용한다.
- 작업에 도구를 연결할 때 검색 결과를 임의로 적용하지 않는다. 권한이 있는 작성자가 선택한 도구의 입력 출처와 결과 항목을 편집한다. 다음 작업의 입력이 쓰는 결과는 해당 연결을 옮기거나 해제한 다음 제거한다. 작업에 적용한 뒤 기존 절차 저장을 거친다. 출처 변경으로 끊긴 연결의 강조는 즉시 지운다. 목록에서 뒤에 있어도 작업 또는 상위 단계가 지정한 선행 작업이면 출처로 유지한다. 자기 자신이나 자신에게 직간접으로 의존하는 작업은 출처 후보에서 제외한다.

- [45차 본문 폭](../mockups/ees-work/width-20261214/README.md)은 게시 업무의 업무 내용과 해당 실행 기록 탭에만 적용한다. 좌우 패널을 제외한 영역에서 본문은 최대 1,280px로 중앙 정렬하고 각 여백은 최소 32px를 둔다. 창이 700px 이하면 각 16px다. 업무 설명은 56em, 담당자 안내는 52em까지 표시하고 긴 문장은 줄을 바꾼다.
- [44번 화면](../mockups/ees-work/common-20261214/README.md)은 시작 전에는 최신 게시본, 진행 중에는 명시적으로 연 회차에 고정한 절차를 읽는다. 작업 번호는 표시 순서다. 실행 조건은 저장된 선행 관계로 정한다. 작업을 펼치면 수행 안내와 설정된 판정별 처리 방법을 읽을 수 있다.
- 단계를 열면 등록된 API 입력의 출처, 작업 안내나 도구 용도, 결과 항목, 전달처를 표시한다. 입력이나 응답이 여럿이어도 별도 그림 설정을 받지 않는다. 직접 입력은 회차에 저장된 값과 입력 중인 값을 구분한다. 문자열 상수와 인증 정보는 연결 설명에 노출하지 않는다. API 상세에는 버전과 경로, 입력·응답 필드의 대응을 표시한다.
- 목록은 전체 수와 선택 수를 구분한다. 결과 보기는 현재 볼 수 있는 선택 항목을 8개씩 표시한다. 검색은 확인·판정·선택 상태를 바꾸지 않는다. 이전 실행의 값은 새 실행의 입력으로 표시하지 않는다. 한 건만 받는 입력에 여러 행이 연결된 경우 한 건을 선택하도록 안내한다.
- 담당자 확인은 등록한 안내와 함께 표시한다. 수동 작업의 개별 체크는 기존 `checklist` 유형에만 허용한다. `human_confirm`은 작업 전체 판정을 유지한다. 단계나 작업을 여는 것만으로는 판정이나 저장을 하지 않는다.
- 같은 진행 건에서 `api_binding.inputs`가 지정한 선행 작업의 결과 필드와 받는 API의 입력을 연결한다. 단순 선행 조건, 사람이 참고할 결과, 다음 호출의 자동 입력을 구분한다. 연결된 작업 이름을 누르면 해당 위치를 연다. 이동만으로 저장·실행·판정하지 않는다.
- 서버는 선행 작업 완료, 현재 실행 시도, 완전한 응답 또는 정상적인 빈 응답, 입력 일치 여부와 받는 쪽 자료형·건수를 검사한다. **수정한 목록**은 실행 상태가 `waiting_confirmation`으로 남아 있어도 같은 진행 건·작업·실행 시도에서 현재 결과 버전(`result_revision`)에 완료 판정을 내린 항목과 현재 선택 항목이 정확히 일치해야 전달한다. 선택은 한 건 이상이어야 한다. 이전 버전의 확정이나 확정 대기 중인 선택은 쓸 수 없다. 부분 결과를 사람이 확인해 진행할 수 있어도 다음 API의 입력으로는 쓸 수 없다.
- 결과 접근 권한이 없거나 재확인이 필요한 값은 연결 화면에 표시하지 않는다. 확정 전에는 **확정 후 입력**으로 표시한다. **자동 입력**은 다음 API를 실행할 때 값을 채운다는 뜻이다.
- 게시 업무의 API 작업 줄에서 다시 실행할 때, 의존하는 후속 작업에 유효한 실행·판정 기록이 있으면 **영향 확인**으로 줄을 먼저 펼쳐 검토 대상을 안내한다. 펼친 상태에서 **다시 실행**을 누르면 실제 호출 절차로 넘어가며 후속 기록은 다시 검토해야 한다. 새 결과의 사전 비교나 실행 취소는 제공하지 않는다.

### 서버에서 서비스 연결하기

운영자가 Workflow 서버 프로세스에 환경 변수 `EES_WORK_API_SERVICES`를 JSON 오브젝트로 설정한다. 예를 들어 아래 설정은 백업 시스템의 지정 경로에서만 요청을 전달한다. 등록 서비스 ID를 키로 쓰면 그 서비스의 항목을 우선한다. ID별 설정이 없는 절대 주소는 주소와 허용 경로가 유일하게 일치하는 설정을 사용한다. 미설정 또는 중복 일치면 호출을 거절한다. 서비스 이름과 업무 API를 등록할 때마다 연결 키를 새로 입력할 필요가 없다.

```json
{
  "backup": {
    "base_url": "https://backup.example/api",
    "user_credential_headers": {
      "example-workspace-user": {"Authorization": "EES_BACKUP_AUTH"}
    }
  }
}
```

- 예시의 주소와 사용자를 실제 서비스 계약에 맞춘다. `EES_BACKUP_AUTH`는 서버에 별도 주입하는 HTTP 헤더 값의 환경 변수 이름이다. 인증이 없는 서비스는 헤더 설정을 생략할 수 있다. 사용자별 자격이 필요한 서비스는 `user_credential_headers`를 사용하고, 공용 서비스 자격을 사용하는 계약에서만 `credential_headers`를 사용한다. `actor_ids`를 설정하면 지정된 계정만 호출할 수 있다.
- EES Web 개발 요청 화면의 실제 주소는 서버의 `EES_WORK_API_REQUEST_URL`에 설정한다. 설정 전에도 개발 요청 경로를 안내하며, 공개된 API는 도구에 등록한 뒤 업무에 연결한다.
- 실제 서비스의 URL, 인증값, 운영 데이터는 설계 예시와 CI에서 사용하지 않는다. 사내 검증은 승인된 테스트 API 호출, 요청값·응답·업무 이력 대조, 권한이 없는 계정의 호출 거부까지 확인한다.

<a id="confluence-starter"></a>

### Confluence 문서 확인 가이드

배포 후 업무 서비스를 처음 열면 `EMS → 운영`에 게시된 가이드 하나가 생긴다. `워크 · 도구`에는 `기준 문서 확인`과 `하위 문서 목록 조회`가 있다. 운영자가 최초 설치 전에 `EES_WORK_GUIDE_SYSTEM`으로 설치 대상 시스템을 지정할 수 있다. 두 API는 여러 절차에서 재사용한다. 도구 화면은 인증된 사용자의 API 명세 목록을 직접 조회한다. Confluence 연결 전이나 모델·실행 상태를 불러오지 못할 때도 명세를 열 수 있다. 기본 가이드가 없는 시스템에서는 다른 절차가 있어도 해당 시스템의 작성 권한으로 `가이드로 시작`을 눌러 복사본을 만들 수 있다.

1. 담당자가 가이드를 열어 **시작**을 누른 뒤 단계 화면의 `기준 문서 확인` 아래 입력칸에 기준 문서의 숫자 `pageId`를 한 번 입력한다. 시작할 때 값을 묻는 창은 없다(2026-11-19, [작업 아래에서 값 묻기](../mockups/ees-work/TASK.md#ask-in-row-20261119)).
2. 그 줄의 `실행`을 누르면 `기준 문서 확인`이 실행된다. 줄 아래의 결과에서 제목과 ID를 확인하고 판정을 확정한다.
3. `하위 문서 목록 조회`를 실행하면 그 ID가 자동 전달된다. 첫 작업을 확정하기 전에는 실행할 수 없다. 담당자가 볼 수 있는 직계 하위 문서를 최대 5건 표시한다. 하위 문서가 없는 페이지는 0건으로 확정할 수 있다. 결과와 판정은 해당 회차에 남는다.

첫 적용은 기존 업무 절차와 도구를 새 절차 선택·편집·연결 목록에서 제외하고 이전 절차의 예약과 대기 중인 단계 자동 실행을 중지한다. 전송 여부를 단정할 수 없는 진행 중 요청은 확인 대상으로 남기고 자동 재시도하지 않는다. 기존 게시본과 회차의 실행 기록은 업무 DB에 보존한다. 적용 후 생성한 절차와 도구에는 일반 등록·게시 규칙을 적용한다. 서버를 다시 시작해도 새로 만든 자산을 정리하거나 가이드를 중복 등록하지 않는다.

#### 실제 Confluence 연결

서버의 `EES_WORK_API_SERVICES`에 아래 항목을 기존 서비스 설정과 병합한다. `base_url`은 사이트 기본 주소(필요한 경우 컨텍스트 경로 포함) 뒤에 `/rest/api/content`를 붙인다. 가이드의 상대 경로 `/{id}`와 `/{id}/child/page`를 이 기준으로 호출한다. 담당자가 접근할 수 있는 읽기 계정의 인증 헤더를 실행 프로세스에 제공한다. 운영 주소와 토큰은 명세에 저장하지 않는다.

```json
{
  "confluence-readonly-pilot": {
    "base_url": "https://wiki.example.invalid/rest/api/content",
    "actor_ids": ["example-ees-user"],
    "user_credential_headers": {
      "example-ees-user": {"Authorization": "EES_CONFLUENCE_PILOT_AUTHORIZATION"}
    }
  }
}
```

`EES_CONFLUENCE_PILOT_AUTHORIZATION`의 값은 `Bearer ` 뒤에 해당 계정의 PAT를 붙인 헤더 값이다. 회차에서 함께 볼 수 있는 문서를 사용한다. 서비스 접속은 작업 실행 때 발생한다. [표준 OpenAPI 예제](../../examples/confluence/confluence-readonly.openapi.json)에는 두 응답의 예시 구조가 있다.
