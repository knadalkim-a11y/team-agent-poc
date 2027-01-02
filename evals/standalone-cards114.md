# 작업 카드와 파일 전달 114-10

2026-12-31 · [구현 지정판](../docs/mockups/ees-work/unified-20261216/README.md#workspace-cards-114) · [제품 규칙](../docs/specs/workflow-knowledge.md#cards-114)

Linux, Python 3.11, Chromium과 루프백 HTTP 서비스에서 합성 자료를 사용했다. 외부 서비스의 실제 명세, 사내 토큰, Windows 설치와 배포는 검사 대상에서 제외했다.

| ID | 재현 경로와 판정 |
|---|---|
| S114-01 | [카드 작성](../standalone/tests/test_browser_cards114.py)에서 빈 화면과 즉시 추가, 직접 입력, 두 문자열 산출물로 같은 입력 덮어쓰기, 개별 호출, JSON 확인, 저장·게시·다시 편집, 전체 그래프 왕복과 단계 추가를 확인했다. 데이터는 다시 열리고 일회성 시험 결과는 남지 않았다. |
| S114-02 | [파일 설정](../standalone/tests/test_browser_file_fields114.py)과 [파일 전달](../standalone/tests/test_browser_flow_files114.py)에서 OpenAPI 등록 후 수신 배열의 두 번째 파일을 끌어 파일명을 선택했다. 순서와 본문이 달라진 다음 회차에서 선택한 이름의 새 바이트만 전송했다. 취소하면 후속 호출은 발생하지 않았다. |
| S114-03 | [서버 회차](../standalone/tests/test_response_flow114.py)와 [개별 실행](../standalone/tests/test_browser_file_send114.py)에서 전체·순서·이름 선택, 호출 승인, 소유권, 만료·손상·누락 및 부분 저장 방지를 검증했다. |
| S114-04 | [게시 화면](../standalone/tests/test_browser_published_files114.py)에서 데이터 흐름과 그래프를 전환하고 CSV 미리보기와 원본 다운로드를 확인했다. [API 제한](../standalone/tests/test_single_api114.py)에서 기존 복수 연결 편집과 새 작업 제한을 확인했다. |
| S114-05 | [카드 모델](../standalone/web/tests/cards114.test.mjs)에서 단계 번호, 원본 참조, 파일 수신 후 재실행, 이름 중복과 누락, 데이터와 파일을 함께 받는 호출, 반복 입력 덮어쓰기를 검사한다. [요청 형식](../standalone/tests/test_request_bodies109.py)에서는 기존 multipart 도구에서 두 파일을 순서대로 전송한다. [파일 항목](../standalone/web/tests/fileFields114.test.mjs)에서는 명세에 선언된 여러 파일 형식을 구분한다. |
| S114-06 | [설비 점검 보고서](../standalone/tests/test_browser_reference114.py)에서 점검표를 분석한 뒤 세 파일 중 B설비.xlsx만 골라 보고서를 받았다. 다운로드한 PDF 원본과 요청의 JSON 본문, 비고 조합을 개별 실행과 전체 실행에서 대조했다. [문자열 연결](../standalone/tests/test_text_join114.py)에서는 복제·권한 변경·누락과 여러 행을 검증했다. |
| S114-07 | [두 보기 전환](../standalone/tests/test_browser_cards114.py)에서 초안과 게시본의 3열 데이터 흐름, 전체 그래프의 작업별 API 한 줄 및 입출력 연결, 게시본 편집 제한을 확인한다. |
| S114-08 | [HTTP 등록](../standalone/web/tests/registry114.test.mjs)과 [실제 송수신](../standalone/tests/test_registration114.py)에서 요청과 응답의 필수, 배열, Base64, 한글 표시명과 선택 입력 생략을 확인한다. |
| S114-09 | [중첩 요청과 엑셀 수신](../standalone/tests/test_browser_flow_files114.py)의 합성 API로 2026-12-31 Linux Chromium에서 확인했다. 기존 `ae902789`는 요청 6개와 산출물 17개를 표시한 뒤 입력 0개를 저장했다. 수정 후 연결 방식 전환 시 6→5→6개로 바뀌었다. 저장·재열기·작업 연결 후에도 요청 6개와 산출물 17개를 유지했다. 실행할 때 시험용 값과 빈 선택 객체가 빠지고 명세 기본값으로 XLSX를 받았다. 사내 API는 호출하지 않았다. |

<a id="visual-114"></a>

## 114-10 가독성과 파일 미리보기 대조 기준

- **S114-10** · [설비 점검 보고서](../standalone/tests/test_browser_reference114.py)를 1440 × 960에서 지정판과 비교한다. 데이터 흐름과 전체 그래프에서 작업명, 요청 연결, 빈 입력, 파일과 일반 값이 구분되어야 한다. [파일 연결](../standalone/web/tests/cards114.test.mjs)에서 분석표 세 개 중 B설비.xlsx를 2.1에 연결하면 해당 파일에만 2.1이 표시되어야 한다. 순서를 바꿔 실행하면 이름 기준은 같은 이름, 위치 기준은 그 위치의 파일을 가리켜야 한다. 이름 중복·누락과 범위 밖 위치에는 잘못된 사용처를 표시하지 않는다.
- **S114-11** · [엑셀 응답](../standalone/tests/test_browser_flow_files114.py)의 파일 정보와 응답 JSON을 확인한다. [합성 점검표](../standalone/web/tests/previewSheet114.test.mjs)의 시트 전환 후 원본 열 제목과 정상·이상 판정이 맞아야 한다. 제목이 불분명한 표는 첫 행을 보존하고, 빈 시트에서도 다른 시트를 선택할 수 있어야 한다. 내려받은 원본 바이트가 수신 파일과 같아야 한다.

- **S114-12** · [게시본 파일 확인](../standalone/tests/test_browser_published_files114.py)에서 `bd1ad994df79`의 증상을 합성 XLSX로 재현했다. 응답 항목과 실제 파일이 분리되고 예전 표로 열렸다. 수정 후 게시본의 최근 결과에서 XLSX 단건, 배열의 두 번째 파일과 CSV를 열었다. 한 산출물에 파일이 한 번만 보이고 시트별 값과 원본 다운로드 바이트가 일치했다. 업무 API는 최초 실행 때만 호출됐다. [회차와 필드 구분](../standalone/web/tests/publishedData114.test.mjs)에서 이름이 같은 파일, 다른 회차, 이전 시도와 권한 제한을 확인한다.

## 화면 대조

1440 × 960에서 설비 EQ-0152의 점검표, 분석표 세 개와 점검 보고서를 같은 위치의 카드에서 비교했다. 1440 × 920에서 목업과 빌드의 빈 절차, 첫 카드, 두 카드 연결, 게시 전후 화면을 비교했다. 제품에는 좌측 업무 탐색과 실제 게시 검토가 남고, 기존 분기·배치 도구는 전체 그래프에서 열린다. 예시 업무의 정해진 응답을 사용하지 않고 등록한 도구의 결과를 표시한다. 390 × 844에서는 양쪽 패널을 접고 산출물을 아래로 배치했다. axe 검사에서 미리보기 버튼의 클릭 영역과 게시 파일 접근성 이름을 고친 뒤 다시 확인했다.

저장소 루트에서 `python scripts/dev_ees.py check`를 실행한다. 브라우저 증거는 `EES_TEST_SHOTS`에 지정한 로컬 폴더에서 확인할 수 있다. 사내 주소나 파일은 사용하지 않는다.

<a id="inspector-116"></a>

## 116-2 · 선택 항목별 패널

[오프라인 기준](../docs/mockups/ees-work/unified-20261216/README.md#workspace-inspector-116-2)과 제품의 합성 설비 점검 절차를 Chromium의 밝은 테마에서 대조한다. 사내 요청이나 파일은 사용하지 않는다.

- S116-01 · [빈 절차](../standalone/tests/test_browser_cards114.py)에서 작업을 즉시 추가한다. INPUT과 API, 산출물 선택, 연결 교체와 JSON 확인, 초안 저장 및 게시 후 다시 편집한다. [도구의 표시 설정](../standalone/tests/test_browser_workflow115.py)이 두 보기에서 유지돼야 한다.
- S116-02 · [세 작업](../standalone/tests/test_browser_reference114.py)에서 로컬 API로 받은 엑셀 세 개 중 한 개를 보내고 표의 판정과 시트 전환, PDF 렌더링 및 원본 바이트를 확인한다. [다음 회차](../standalone/tests/test_browser_flow_files114.py)는 지난 파일을 재사용하지 않는다.
- S116-03 · 데이터 흐름과 전체 그래프를 전환하고 선택한 산출물과 연결된 입력을 대조한다. [그래프 배치](../standalone/web/tests/free100.test.mjs)는 수동 위치를 보존한다. 1366×768에서 상단 51px, 보기 도구 46px, 패널 346px, 카드 사이 23px을 기준으로 한다. 작업 제목은 14.5px, 입력값은 12.5px, 요청 항목은 13px이다.

제품은 예시 행 수와 판정값을 강제하지 않는다. 실제 응답의 시트·열, 내려받기, API 등록, 고급 그래프 도구와 게시 검토가 표시된다. 실제 사내 자료와 Windows 적용은 별도로 확인한다.

<a id="materials-116"></a>

## 116-3·116-4 · 필요한 자료와 파일 교체

[지정판](../docs/mockups/ees-work/unified-20261216/README.md#workspace-materials-116)과 제품 빌드를 1366×810 Chromium에서 같은 예시로 비교한다. 2027-01-02 로컬 합성 검증에서 점검표 조회, 파일 3개 분석과 B설비.xlsx를 첨부한 보고서 생성을 실행했다. 데이터 흐름의 카드 높이는 136·209·204px, 전체 그래프는 182·182·204px로 일치했다. 실제 데이터의 행 수, 파일 형식과 그래프 배치에 따라 달라질 수 있다.

- S116-04 · [빈 절차와 재편집](../standalone/tests/test_browser_cards114.py)에서 필요한 자료를 입력한다. 두 보기의 출처와 값을 대조하고 게시 후 다시 편집한다. 공개한 항목과 표시 이름을 유지한다.
- S116-05 · [세 작업과 파일 선택](../standalone/tests/test_browser_reference114.py)에서 2.1의 분석 파일을 연다. B설비.xlsx의 시트와 출처가 보이고 변경 후보는 숨겨져야 한다. C설비.xlsx 미리보기 중과 취소 후에는 B가 유지되고 선택하면 C와 다음 실행 규칙이 표시된다. [파일 전달](../standalone/tests/test_browser_flow_files114.py)에서 바뀐 순서, 실제 전송 승인과 바이트를 대조한다.
