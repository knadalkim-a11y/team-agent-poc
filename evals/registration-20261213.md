# 업무 절차 첫 등록 대조 · 2026-12-13

## 29-01~03 화면

[구현 계약](../docs/mockups/ees-work/registration-20261213/README.md)의 7판 HTML과 [제품 작성 화면](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/ui/ees-work-designer.js)을 Chromium에서 대조했다. Playwright 1.62.1로 같은 한글 글꼴과 합성 절차 7건을 사용했다. 제품 쪽은 작성 화면만 열어 저장 응답을 모의했다. 이 대조로는 전체 앱의 메뉴 동작이나 서버 저장 성공을 판정하지 않는다.

| 7판 창 | 왼쪽 메뉴와 대화 | 대조한 본문 폭 | 관찰한 배치 |
|---|---|---|---|
| 1366×768 | 왼쪽 244px, 대화 닫힘 | 1122px | 목록 오른쪽 위 **새 업무 절차**는 양쪽 모두 131×40px이다. 첫 작업 입력 칸은 높이 40px, 글자 14px이며 **작업 추가** 옆에 **여러 줄 붙여넣기**가 있다. |
| 400×800 | 둘 다 닫힘 | 400px | 두 화면 모두 목록을 한 열로 줄이고 붙여넣기를 다음 줄에 둔다. 첫 작업 입력 칸의 높이와 글자 크기는 7판 39px·13px, 제품 40px·14px이다. |

‘교대 전 서버 점검’이라는 이름으로 작성을 시작하고 ‘서버 접속 확인’과 ‘디스크 여유 공간 확인’을 Enter로 추가했다. 두 폭 모두 이름 → 첫 작업 → 다음 작업으로 입력 초점이 옮겨 갔다. 제품 입력 칸에는 파란색 2px 테두리가 보였다. 마지막 ‘오류 로그 확인’을 적은 채로 순서 변경을 열고 취소한 뒤 저장했을 때 세 줄이 모두 남았다. 목록·이름·첫 작업·입력 중·순서 변경·저장 직후에 문서 가로 넘침은 없었다.

7판은 이름을 대화상자에서 받으며 화면 하단의 **저장**이 **팀에 게시**로 바뀐다. 제품은 목록 안에서 이름과 분류를 받고 편집 영역 아래에 기존 저장·게시 단추를 둔다. 첫 저장 뒤 숨겨져 있던 **게시**가 나타나고, **팀에 게시**는 확인 창에 있다.

## 저장과 공개 범위 확인

- Python 3.11.18에서 `python -m unittest discover -s tests -p test_ees_work_workspace.py` 98건과 `python -m unittest discover -s tests -p test_ees_api_binding.py` 4건을 실행해 오류 없이 마쳤다. [첫 저장 시험 두 건](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_work_workspace.py)은 첫 저장본의 순서와 시스템, 같은 요청을 재전송했을 때 중복 생성 여부, 권한·구조·도구 연결 오류 때 빈 초안이 남는지 검사한다.
- [전체 앱에서 확인할 경로](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_work_figma_authoring_native.py)의 `test_registration_first_tasks_reorder_save_find_try_and_publish`는 ‘합성 서버 점검’의 분류를 장애대응으로 바꾸고 두 줄 붙여넣기 → 세 번째 줄 입력 → 순서 변경 취소와 적용 → 첫 저장 → 미게시 검색 → 한 줄 추가·저장 → 네 작업 시험 → 게시 취소·확인을 다룬다. 첫 저장본과 수정본, 팀의 첫 게시본을 구분하고 실제 진행 건이 생기지 않는지 확인한다.

## 제품 빌드와 회귀 시험

Open WebUI v0.11.3의 고정 원본과 EES 변경을 빌드하고 Linux의 Chromium에서 합성 계정·업무·응답으로 확인했다. [첫 저장 직전](../docs/mockups/ees-work/registration-20261213/registration-before-first-save.png)에는 순서를 바꾼 작업 3개가 보인다. 다시 열어 하나를 더한 [게시 전 시험](../docs/mockups/ees-work/registration-20261213/registration-private-try-complete.png)에는 네 작업 모두 적합으로 표시된다. 게시 확인 창에서 취소한 뒤에는 미게시로 유지되고, 다시 열어 확정하면 첫 게시본이 생성됐다.

- 빠른 검사를 통과했다. 별도 제품·과거 버전·Windows·PowerShell 등의 조건이 필요한 Python 시험 107건은 이 검사에서 건너뛰었다. 읽기 전용 계정의 단일 단계 표시, 첫 저장 거절 후 입력을 유지하거나 버리고 나가기, 복사 재시도와 새 요청 구별, 같은 버전 갱신 중 순서 변경과 여러 줄 추가를 확인했다.
- 최초 로컬 빌드가 번들 생성 중 SIGKILL로 종료됐다. 원인은 확정하지 않았다. Node 메모리 한도와 병렬 작업 수를 줄여 다시 빌드했다. 이전 빌드와 수정한 소스가 다른 시험은 검증기가 거부해 일치하는 새 빌드로 확인했다. 게시 직후 확인 창이 닫히는 애니메이션이 끝나기 전에 단언하던 시험은 창이 사라지고 게시 상태가 바뀔 때까지 기다리도록 고쳤다.
- 작성 화면 Node 시험 417건과 제품 브라우저 시험 12건을 통과했다. 초기 등록, 취소·재게시, 기존 초안과 저장 충돌, 480·1366px과 넓은 창, 복사, 체크 항목과 권한을 확인했다.
- [앱 통합 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/ees_work_integrated_app.py) 26단계와 이전 설치본 5단계, [대화 통합 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/ees_work_native_chat.py) 20단계를 통과했다. 실제 외부 API와 모델 대신 로컬 합성 응답을 사용했다.

### 리뷰에서 추가로 확인한 경로

[등록 PR](https://github.com/knadalkim-a11y/team-agent-poc/pull/176)의 네 가지 지적을 [작성 화면 회귀 시험](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_work_authoring_ui.cjs)에 추가했다.

- 저장 전 다른 절차를 보고 새 절차 작성을 선택하면 입력하던 작업과 마지막 줄을 복원한다. 새 이름 양식이 기존 입력을 가리지 않는다.
- 첫 저장 요청 뒤에 입력한 이름·분류·목적은 저장한 절차로 옮긴다. 이 변경은 미저장으로 남아 다음 저장에 반영된다.
- 게시 완료 목록에서 절차를 수정해 저장하면 새 상태로 조회한 뒤 맞지 않는 필터만 해제한다.
- 첫 저장 전에도 이미 등록된 API는 고를 수 있다. 관리자가 새 API를 등록하려면 업무 절차를 먼저 저장하라는 안내가 나온다.

## 별도 설명 없이 등록할 수 있는가

[1단계 사용성 확인](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-usability)은 컴퓨터에 익숙하지 않은 시스템 담당자에게 아래 과제만 제시한다. 실제 사용자 관찰 결과는 아직 없다.

> 교대 전에 서버 접속, 디스크 여유 공간, 오류 로그를 확인하는 절차를 보관해 주세요. 화면을 나갔다가 다시 찾아 오류 로그를 두 번째로 확인하도록 바꾸고, 동료도 쓸 수 있게 해 주세요.

첫 작업 입력 칸을 찾는지, 세 번째 줄이 남았는지 확인하는지, 미게시 상태를 이해하는지, 동료가 볼 순서를 직접 확인하는지 관찰한다. 멈춘 지점과 도움을 요청한 말은 그대로 기록한다.
