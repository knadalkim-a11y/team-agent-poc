# 2026-12-13 · 업무 목록 화면 검증

[구현 범위와 비교본](../docs/mockups/ees-work/stage-list-20261130/README.md) · 제품 캡처 [1366×768](../docs/mockups/ees-work/stage-list-20261130/polish-comparison-1366.png) · [360×740](../docs/mockups/ees-work/stage-list-20261130/polish-comparison-360.png)

## 제품 단독 빌드

`655bf2e`에서 업무 목록 변경만 적용한 로컬 검사다. Open WebUI v0.11.3 소스 `2a960a59`와 원본 wheel, Node 22.16.0, npm 10.9.2로 `scripts/build_ees_frontend.py`와 `scripts/build_ees_webui.py`를 실행했다. Headless Chrome 158.0.8127.0과 제품 SQLite 명령 경로를 사용했다. 계정·외부 도구 응답은 합성 자료다.

- `node --test tests/*ui.cjs` 770개 통과. 작업별 적용 제외, 미확인·확인된 부분 결과, 완료, 읽기 전용, 끝내기 노출 여부를 검증했다.
- [업무 화면 Native 시험](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_work_figma_runtime_native.py)의 7개 사례를 `python -m unittest`로 실행했다. 시작 전 탐색·취소와 공장 변경, 작업·판정 메뉴 및 키보드 복귀, 긴 목록 이어가기, 다른 사용자가 진행한 절차, 도구 근거·재실행·모두 실행, 부분 확인과 종료, 저작 도구 판정과 이력이 통과했다. 처음 실행에서 4판의 32px·굵기 500 고정 검사가 실패했다. 버튼 프레임·높이 34px, 실행할 도구 600과 나머지 500, 미처리와 재실행의 배경 구분을 검사하도록 고친 뒤 해당 사례를 재실행했다.
- 같은 Native 시험 환경에서 비교본의 ‘주간 설비 예방점검’을 작성·검사·게시한 뒤 도구 작업 둘 중 첫 번째만 실행했다. ‘작업 1 / 5 완료’, 첫 단계 ‘1 / 3 완료’, 두 번째 단계 ‘0 / 2 완료’와 첫 단계의 다시 실행·실행·적합을 확인했다. 1366×768과 1920×1080에서 열린 단계 52px, 첫 작업 63px, 세 열의 제목과 실제 칸 중심 차이 1px 이내였다. 360×740에서 제품의 56px 메뉴가 남은 상태로 목록과 두 버튼 칸이 본문 안에 들어왔다.
- 비교본과 제품의 단계 번호, 제목 크기, 작업 순서와 상태를 대조했다. 제품은 기존 창과 메뉴를 유지해 넓은 목록이 비교본 945px보다 8px 넓었다. 제품의 24/32px 제목, 더 보기, 108px 버튼 칸, 처리할 판정과 실행에 공통으로 쓰는 옅은 배경을 유지했다. 합성 회차의 표시 이름과 주변 메뉴는 제품 데이터에 따른다.

## 렌더러 경계 점검

독립 비교본의 화면 틀에 실제 `workRunTreeHTML`과 제품 CSS를 넣고, 시작 전·시작 직후·진행·이어가기·끝내기·제외와 부분 확인·긴 제목과 예약의 일곱 상태를 대조했다. 창 폭 360·400·480·640·760·800·960·961·1024·1280·1366·1440·1920px의 91가지 조합에서 가로 넘침과 공장·예약 겹침이 없었다. 표시된 주버튼 오른쪽 끝과 목록 오른쪽 끝, 열 제목과 해당 칸의 중심 차이는 1px 미만이었다. 펼친 작업으로 초점을 옮겼을 때 외곽선이 2px 이상이었다.

## 등록 화면과 함께 빌드한 제품

등록 화면 [#176](https://github.com/knadalkim-a11y/team-agent-poc/pull/176)과 업무 목록을 함께 넣은 빌드에서 [첫 등록·재편집·시험·게시](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/test_ees_work_figma_authoring_native.py) 한 건과 위 업무 화면 일곱 건을 통과했다. 적용 제외와 과거의 부분 확인 표시가 함께 있을 때 같은 작업을 두 번 세지 않는지 검사했다.

[앱 통합 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/ees_work_integrated_app.py) 26단계, 이전 설치본 5단계, [대화 통합 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/tests/ees_work_native_chat.py) 20단계를 통과했다. 빠른 검사도 통과했다. 이 중 Python 시험 107건은 별도 제품·과거 버전·운영체제 등 실행 조건에 따라 건너뛰었다.

사내 PC, 실제 사용자 관찰, 화면 낭독기와 실물 터치 기기, 운영 API는 확인하지 않았다.
