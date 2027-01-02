# Changelog

## 2027-01-02 · 필요한 자료와 파일 확인

[116-3 작업 카드와 116-4 패널](docs/mockups/ees-work/unified-20261216/README.md#workspace-materials-116)을 두 보기에 적용했다. 필요한 자료와 출처를 한 줄에 표시하고 현재 파일을 먼저 보여 준다. 후보를 미리 보고 연결한 뒤 다음 실행에서 사용할 파일을 이름이나 순서로 지정한다. [대조 기준](evals/standalone-cards114.md#materials-116)

## 2027-01-02 · 업무 절차의 선택 항목별 상세 패널

[116-2](docs/mockups/ees-work/unified-20261216/README.md#workspace-inspector-116-2)를 기준으로 데이터 흐름과 전체 그래프의 작업 카드와 간격을 맞췄다. 입력 연결, API 실행, 파일 확인과 교체를 같은 패널에서 할 수 있다. PDF는 페이지 단위로 볼 수 있다. [확인 방법](evals/standalone-cards114.md#inspector-116)

## 2027-01-02 · 도구 화면 가독성과 분기 그래프 자동 맞춤

도구 등록과 저장 확인창의 글자와 여백을 115-6에 맞췄다. 상세 요청 설정에서 잘못된 JSON을 시험 호출하면 본문 바로 위에 오류를 한 번 표시한다. 짧은 분기 절차는 실행 패널이 열려도 네 카드를 한눈에 볼 수 있게 맞추고 합류 표시를 작업명 위로 옮겼다. [확인 방법](evals/standalone-http109-20261229.md#tools-115)

## 2027-01-02 · 도구 등록과 업무 절차 표시 설정 통합

[115-6](standalone/README.md#http-109)에 맞춰 요청·응답 행에서 시험과 작업 표시 설정을 함께 편집한다. 작업에는 고른 항목만 표시 이름으로 보인다. 표시만 변경한 도구는 재호출 없이 새 판으로 저장할 수 있고 삭제 전에 연결을 확인한다. [검증](evals/standalone-http109-20261229.md#tools-115)

## 2026-12-31 · 시험 호출에서 받은 파일 자동 선택

[도구 등록](standalone/README.md#files-113)에서 시험에 성공하면 감지한 파일을 기본으로 선택한다. 필요 없는 파일만 해제하고 도구를 저장하면 새 작업에 파일 산출물이 표시된다. [검증](evals/standalone-http109-20261229.md#files-113)

## 2026-12-31 · 게시본 응답 파일과 미리보기

[게시본 데이터 흐름](standalone/README.md#cards-114)과 작업 상세에서 응답 항목과 수신 파일을 한 산출물로 표시한다. 게시본과 도구 시험에서 엑셀·CSV를 열 때도 초안과 같은 표를 쓴다. [검증](evals/standalone-cards114.md#visual-114)

## 2026-12-31 · 작업 카드와 엑셀 산출물

[114-10의 두 보기](standalone/README.md#cards-114)에서 입력 연결과 파일을 구분하기 쉽게 바꿨다. 초안에서 산출물을 쓰는 작업을 확인하고 엑셀을 시트별로 미리 볼 수 있다. 실행과 저장 형식은 그대로 유지한다. [대조 항목](evals/standalone-cards114.md#visual-114)

## 2026-12-31 · OpenAPI 요청과 작업 입력 연결

JSON의 중첩 항목과 선택 항목이 작업에서 사라지던 문제를 수정했다. 요청 표에서 연결 방식을 바꾸고 작업 미리보기에서 실제 입력 수를 확인할 수 있다. 새 작업은 명세의 기본값으로 직접 입력을 채운다. [기존 도구 수정](standalone/README.md#http-109) · [검증](evals/standalone-cards114.md)

## 2026-12-31 · 팀 서버의 도구 등록

다른 PC에서도 관리자가 도구를 등록하고 최초 파일 시험을 할 수 있다. 팀 서버에 HTTP로 원격 접속하면 인증 등록 내용을 암호화해 전송한다. 계정과 API 실행 권한은 유지한다. [접속 안내](standalone/README.md#http-109) · [검증 기준](evals/standalone-http109-20261229.md#team-registration)

## 2026-12-31 · 게시본 데이터 흐름, 전체 그래프와 HTTP 도구 등록

신규 절차는 초안과 게시본에서 같은 세 열의 데이터 흐름과 단계별 전체 그래프를 사용한다. HTTP 등록에 요청·응답 표와 업무 절차 미리보기를 추가했다. [사용법](standalone/README.md#cards-114) · [검증](evals/standalone-cards114.md)

## 2026-12-31 · 업무 절차 114-10

[지정 목업](docs/mockups/ees-work/unified-20261216/README.md#workspace-cards-114)을 기준으로 작업 생성, 요청 연결과 개별 실행, 파일 배열 선택, 게시와 재편집을 연결했다. 기존 복수 API 절차를 보존하고 새 작업에는 API 하나만 허용한다. [사용법](standalone/README.md#cards-114) · [검증](evals/standalone-cards114.md)

## 2026-12-30 · 로컬 검사와 PR 검토

브라우저 시험에서 공통 함수의 직접·간접 호출을 추적하고, 입력과 산출물이 일치하면 로컬 웹 빌드를 재사용한다. [같은 커밋의 검사와 리뷰 대조](docs/development-plan.md#parallel-review)를 추가했다. [변경 전후 비교](evals/current-development.md#focused-checks)

## 2026-12-30 · 업무 절차 제품 문서 정리

[React와 FastAPI 원본](README.md#workflow-source), [기존 PC 갱신](standalone/README.md#workflow-update), [개발 검사](docs/development-plan.md)로 안내를 모았다. 이전 설치와 모델 가이드 10개는 [이전 환경 문서](docs/legacy/)에서 확인할 수 있다. [정리 전후 비교](evals/current-development.md#post-review)

## 2026-12-30 · 71번 단일 제품 빌드

이전 앱과 제작·검증 코드를 [보존 태그](https://github.com/knadalkim-a11y/team-agent-poc/tree/legacy-openwebui-final)로 옮겼다. [기존 PC 갱신](standalone/README.md#workflow-update)과 커밋 지정 설치는 같은 71번 ZIP을 검증한다. 수동 전체 검사와 ZIP 생성은 각각 실행한다. [검증 결과](evals/current-development.md#retire-build) 파일 응답 모듈이 배포본에서 누락되던 문제를 고쳤고 게시 전에 ZIP의 서버 모듈을 불러와 확인한다.

## 2026-12-30 · 71번 갱신과 첫 등록 분리

[기존 한 줄 갱신](standalone/README.md#workflow-update)에서 과거 앱 DB·빌드 모듈 의존성을 없앴다. [새 PC 등록](standalone/README.md#workflow-first-install)은 별도 앱을 먼저 설치할 필요가 없다. 주소·설정·이전 자료 보존 검사는 [운영 도구 검증](evals/current-development.md#operator-71)에 기록했다.

## 2026-12-30 · 71번 로컬 검사 분리

React와 FastAPI 변경을 [기능별로 분류](docs/development-plan.md#active-checks)하고 변경한 시험을 합친다. [직전 12건 대조](evals/current-development.md)에서 독립 제품과 문서만 바뀐 9건 모두 이전 제품 검사를 제외했다.

## 2026-12-30 · OpenAPI 파일 송수신 설정과 시험 응답 파일 감지

[도구 등록](standalone/README.md#files-113)에서 JSON 파일 입력과 응답 파일 경로를 읽는다. 명세에서 빠진 파일은 시험 결과에서 확인한 뒤 선택해 저장한다. 파일 원본을 도구나 실행 기록으로 복사하지 않는다. [검증](evals/standalone-http109-20261229.md#files-113)

## 2026-12-30 · HTTP 도구의 JSON 응답 수신 한도 확대

[시험 호출과 업무 수행](standalone/README.md#response-size)에서 받는 JSON 응답의 상한을 1 MiB에서 30 MiB로 높였다. 파일 하나를 Base64로 받으면 인코딩으로 늘어난 크기도 허용한다. 큰 문자열은 등록 미리보기에서 생략한다. [수신 한도와 기존 결과 제한 검증](evals/standalone-http109-20261229.md#response-size)

## 2026-12-30 · 진행 중인 절차에서 현재 작업 바로 열기

[절차 이름](standalone/README.md#resume-procedure)을 누르면 진행 중인 작업과 이전 결과가 바로 열린다. 이름 옆 화살표는 목차를 펼치고 접는다. 이전 작업을 살펴본 뒤에는 진행 표시줄의 작업 이름으로 돌아온다. 선택만으로 API를 실행하거나 판정·기록을 변경하지 않는다.

## 2026-12-30 · 도구 탭에서 HTTP 요청 바로 편집

관리자가 [도구](standalone/README.md#http-109)를 열면 왼쪽 목록 옆에서 새 HTTP 요청을 작성할 수 있다. 목록에서 기존 HTTP 도구를 선택하면 같은 자리에서 수정하고 시험한다. 저장하지 않고 도구를 바꾸려면 먼저 확인을 받는다. 새 도구는 목록 위에, 저장은 편집기 하단에 둔다. 좁은 화면에서 헤더 값·토큰 변경·파일 전송 이름을 읽기 쉽게 배치했다. [OpenAPI 실행 미리보기](evals/standalone-http109-20261229.md#http-layout-243)도 명세의 자료형과 값의 출처를 따른다. [화면 전환](evals/standalone-http109-20261229.md#tools-workspace) · [화면 크기별 검사](evals/standalone-http109-20261229.md#http-layout)

## 2026-12-30 · 기존 HTTP 도구 수정과 삭제 안내

이전에 등록한 HTTP 도구를 삭제하지 않고 [등록 화면에서 수정·시험](standalone/README.md#http-109)할 수 있다. [삭제](standalone/README.md#tool-delete)가 막히면 실제 사유와 확인 가능한 절차·작업을 표시한다. [검증 기록](evals/standalone-http109-20261229.md#edit-legacy-http)

## 2026-12-30 · 업무 절차와 미게시 초안 삭제

시스템 관리자가 [업무 절차에서 게시본과 저장한 초안을 함께 삭제](standalone/README.md#procedure-delete)할 수 있다. 미게시 절차는 **저장한 초안**에서 삭제한다. 실행 기록과 API 도구는 유지하며, 진행 중이거나 실행 예약이 남아 있으면 삭제를 막는다.

## 2026-12-30 · OpenAPI 바디 항목별 입력과 응답 대기 시간

[도구 등록](standalone/README.md#http-109)에서 명세의 필수·선택 항목과 값을 먼저 보여 준다. 고정값·사용자 입력·이전 작업 결과를 지정하고 JSON 원문도 편집할 수 있다. HTTP 도구의 응답 대기 상한은 600초로 늘렸다. [검증](evals/standalone-http109-20261229.md#openapi-body)

## 2026-12-30 · 도구 등록과 절차의 API 결과 표시 통합

[111번 공통 패널](standalone/README.md#exchange-111)에서 요청과 응답을 비교하고 다음 API와 담당자에게 전달된 값을 따라간다. 편집 중 직접 호출한 원본과 수행에 저장된 항목을 구별한다. 기존 계정·절차·실행 기록의 저장 형식은 유지한다.

## 2026-12-30 · 같은 API로 여러 도구 등록

[HTTP 도구 등록](standalone/README.md#http-109)에서 같은 서비스와 요청 방식을 쓰는 주소를 여러 도구에 사용할 수 있다. 기존 설치본의 주소 중복 제한도 자동으로 해제한다. 각 도구의 설정과 수정 이력, 업무 절차 연결은 독립적으로 유지한다.

## 2026-12-30 · HTTP 도구 등록 화면 간소화

[도구 등록](standalone/README.md#http-109)에서 상단의 상세 등록과 시험 호출 아래의 중복 메뉴를 없앴다. 주소 아래에서 조회 조건을 지정하고, 인증에서 서비스 토큰을, 헤더에서 개인 토큰을 관리한다. 바디에서 파일 항목을 추가한 자리에서 시험 파일을 선택하고 순서를 바꿀 수 있다.

## 2026-12-30 · 도구 등록 결과 통합과 삭제

[109-6 등록 화면](standalone/README.md#http-109)의 응답을 오른쪽 한 곳에서 JSON과 표로 확인하고 결과 위치를 선택해 저장한다. 관리자는 업무에서 사용하지 않는 [등록 도구를 삭제](standalone/README.md#tool-delete)할 수 있다. 기존 인증과 실행 기록은 유지한다.

## 2026-12-30 · 업무 절차와 편집기에서 직접 실행

[업무 그래프](standalone/README.md#draft-execution)에서 실행할 범위를 고르고 실제 조회 결과로 다음 작업과 담당자 확인을 진행한다. 시험·연습과 가상 응답 입력을 걷어냈다. 편집 실행은 초안을 저장하되 팀 이력과 분리한다. 기존 게시본, 회차, 첨부와 검증 기준은 보존한다. [검증 기록](evals/standalone-direct-execution-20261230.md)

## 2026-12-30 · 109-6 HTTP 도구 등록

[등록 화면](standalone/README.md#http-109)에서 서비스 인증과 개인별 토큰 헤더를 함께 연결한다. OpenAPI JSON·YAML에서 요청을 만들고 파일과 JSON 문자열, JSON 파트, 일반값을 함께 보낼 수 있다. JSON 항목별로 사용자 입력이나 앞선 작업 결과를 연결하고 시험 전후 요청과 응답을 대조한다. [검증 기록](evals/standalone-http109-20261229.md#composer-109-6)

## 2026-12-30 · 109번 HTTP 요청 헤더와 파일 설정

[도구 등록](standalone/README.md#http-109)에서 고정값과 작업 입력을 구분하고 기본 인증에 공용·개인별 인증 헤더를 추가할 수 있다. 401·403 시험 오류에 전송한 인증 헤더 이름을 표시한다. 파일별 항목 이름과 형식, 함께 보낼 폼과 JSON을 지정할 수 있다. 파일 원본, URL 인코딩 폼과 텍스트도 지원한다. [로컬 검증](evals/standalone-http109-20261229.md#request-formats) · 사내 401 원인은 미확인이다.

## 2026-12-30 · 내 계정에서 화면 버전과 배포 시각 확인

[내 계정](standalone/README.md#deployment-info)에 화면 버전과 사내 배포 시각을 한국 시간으로 표시한다. 열린 탭이 이전 버전이면 현재 서버 버전을 함께 표시한다. 같은 버전의 재기동과 실제 교체를 구분한다. [검증 기록](evals/standalone-71-20261220.md#deployment-info)

## 2026-12-30 · 절차 편집 중 API 호출과 JSON 입출력

[편집 화면의 입출력](standalone/README.md#editor-110)에서 관리자가 조회 API를 호출하고 요청과 응답 JSON을 함께 확인할 수 있다. 받은 항목을 다음 API, 담당자 확인 또는 분기 조건으로 연결한다. 원본 파일과 여러 건은 전송 전 확인한다. 모의 실행은 **흐름 연습**으로 구분한다. [검증 기록](evals/standalone-editor110-20261230.md)

## 2026-12-30 · 71번 Windows ZIP 빌드 캐시

`EES Workflow 71 ZIP`은 필요한 경로만 가져오고 React 화면과 라이선스, Windows용 Python 의존성을 두 묶음으로 나눠 재사용한다. 새 ZIP에는 현재 Python 코드와 병합 커밋 SHA를 넣는다. [서버 갱신 명령](standalone/README.md#workflow-update)과 전체 배포 절차는 그대로다. [검증 기록](evals/standalone-71-20261220.md#zip-cache)

## 2026-12-30 · 71번 서버 갱신 명령과 새 버전 알림

기존 Windows 서버에서 [`-Action UpdateWorkflow`](standalone/README.md#workflow-update)를 한 번 호출하면 추가 입력 없이 71번 앱을 갱신한다. 실행 버전과 소요 시간을 출력하고, 종료 코드로 최신 반영·버전 차이·실패를 구분한다. 로그인한 팀원은 새 버전 안내에서 작업을 저장한 뒤 화면을 갱신할 수 있다. [점검 결과와 시간 측정 범위](evals/standalone-71-20261220.md#script-update)

## 2026-12-30 · 71번 Windows 앱 단독 배포

[71번 ZIP](standalone/README.md#windows-workflow)을 수동으로 만들 수 있다. 전체 검사는 별도 선택으로 유지한다. 사내 PC에서는 처음 한 번만 관리 도구를 갱신하고 기존 명령으로 최신 71번 앱을 적용한다.

## 2026-12-30 · POST에서 파일 첨부와 시험 전송

[HTTP 도구 등록](standalone/README.md#api에-원본-파일-보내기)에서 주소와 토큰을 유지한 채 파일을 첨부하고 실제 조회용 POST를 시험할 수 있다. 요청 설정에서만 파일 항목 이름과 선택적 JSON을 지정한다. 시험 파일은 절차에 전달하지 않으며 기존에 저장한 도구의 실행 방식을 보존한다. [검사 기록](evals/standalone-http109-20261229.md#inline-post-files)

## 2026-12-30 · CI 수동 실행

PR·push·main 병합에 따른 자동 검사를 종료했다. [EES delivery](docs/legacy/03-openwebui-native-agent.md#ci-scopes)에서 검사 범위를 직접 고른다. 병합 전 PR과 리뷰 상태를 확인하고, 요청한 수동 검사 결과는 별도로 대조한다.

## 2026-12-30 · 범용 파일 API

[파일 API 등록](standalone/README.md#api에-원본-파일-보내기)에서 수신 항목 이름만으로 파일을 연결할 수 있다. 암호화된 파일도 원본 그대로 전달하고 모든 형식의 첨부 한도를 파일당 30 MB로 통일했다. 설비 점검표의 신규 등록과 기본 설치를 종료하고 기존 자료와 실행 경로를 보존한다. [검사 기록](evals/standalone-http109-20261229.md#original-files)

## 2026-12-30 · API 시험 호출 오류 안내

[도구 시험](standalone/README.md#http-109)이 실패하면 HTTP 상태와 함께 외부 API의 짧은 오류 코드와 설명을 표시한다. 404만으로 경로 오류를 단정하지 않는다. [검사 기록](evals/standalone-http109-20261229.md#trial-error)

## 2026-12-29 · API 도구 간편 토큰 연결

[도구 등록](standalone/README.md#http-109)에서 서비스 토큰을 붙여넣고 연결한다. HTTP는 평문 전송을 안내하고 선택한 요청에만 적용한다. 추가 인증 방식과 허용 계정은 고급 설정에서 관리한다. [검사 기록](evals/standalone-http109-20261229.md#compact-token)

## 2026-12-29 · HTTP 요청 허용과 엑셀 첨부

관리자가 [도구 등록](standalone/README.md#http-109)에서 새 요청의 호출을 허용하고 토큰을 함께 등록한다. 업무 절차의 XLSX 업로드 상한을 30 MB로 높였다. [검사 기록](evals/standalone-http109-20261229.md#grant-xlsx)

## 2026-12-29 · 109번 HTTP 도구 등록과 수행

[도구 등록](standalone/README.md#http-109)에서 허용된 주소를 선택하고 토큰을 등록한다. 요청 예시 JSON을 붙여넣고 실행할 때 바꿀 값만 정한다. 조회 전용 POST를 시험한 뒤 표와 원본을 확인하고 같은 도구를 작업에 연결한다. [검사 기록](evals/standalone-http109-20261229.md)

## 2026-12-29 · 사내 API의 공용·개인별 토큰 연결

[서비스 연결](standalone/README.md#api-credentials)에서 운영자가 공용 또는 개인별 토큰을 연결한다. HTTPS는 인증서를 검증하며 HTTP는 운영자가 서비스별로 허용한 사용자와 요청 방식·경로에서만 인증값을 전송한다. 기존 연결과 조회용 POST 승인을 유지한다(`937396ee`). [확인 범위](evals/standalone-openapi-20261229.md#credentials)

## 2026-12-29 · OpenAPI 명세로 HTTP 도구 등록

[107번 명세 입력](standalone/README.md#openapi-107)에서 JSON·YAML을 붙여넣거나 파일로 연다. 보내는 항목과 예시, 0건과 오류를 구분한다. 선택한 요청의 입력 조건과 인증 요건을 기존 시험·저장·업무 수행에 연결한다(`aedc7c1a`). 작업에서도 명시한 JSON `null`과 선택 항목 생략을 구별한다. [검증 범위](evals/standalone-openapi-20261229.md)

## 2026-12-29 · 105번 업무 절차 작성과 담당자 확인

[첫 작업과 HTTP 도구](standalone/README.md#workflow-105)에서 시작해 카드와 GSOP 표로 같은 절차를 편집합니다. 현재 행, 처음 입력한 값, 이전 API의 결과를 조건에 사용하고, 합류 뒤에는 담당자가 검토할 값과 확인할 일을 함께 보여 줍니다. 연습용 응답, 실제 시험 조회와 변경 요청을 구분합니다. [이전 설치 데이터 보존과 확인 범위](evals/standalone-105-20261229.md)

## 2026-12-28 · 100번 업무 그래프 편집과 점검표 전달

[업무 절차](standalone/README.md#workflow-100)에서 작업을 놓고 연결하거나 필요한 작업만 단계로 묶을 수 있다. 같은 그래프에서 분기와 합류를 설정하고 GSOP를 읽고 수행한다(`1cfd15c3`). 축소한 화면의 API와 선택한 작업에 바로 접근할 수 있게 했다(`d197444d`). 내장 점검표 API는 XLSX·CSV를 분석하고 결과 파일을 다음 작업으로 전달한다. 기존 판·회차는 유지한다. [구현 기준](docs/mockups/ees-work/unified-20261216/README.md#workspace-100) · [브라우저와 기존 자료 점검](evals/standalone-100-20261228.md)

## 2026-12-27 · 96번 업무 규칙과 서버 처리 코드 정리

[독립 실행판과 이전 제품의 코드 위치](README.md#workflow-source)를 구분하고(`4950eeac`), React 화면을 기능별로 정리했다(`8f092f3e`). 편집·시험·수행의 공통 규칙을 분리하면서 조회 결과가 6행 이상인 수행 기록의 펼치기 오류를 고쳤다(`2e46acdd`). 서버의 검증·조회·저장·회차 처리를 나누고 변경과 감사 기록은 같은 트랜잭션으로 유지했다(`2a7326fa`). 작은 웹 모듈은 함께 묶었다(`89bab350`). [구조·성능·화면·데이터 비교](evals/standalone-96-structure-20261227.md#workspace-96-structure)

## 2026-12-27 · 96번 업무 절차의 편집과 시험 반응 속도

긴 절차에서 한 작업을 확인할 때마다 모든 카드를 다시 측정하던 일을 줄이고, 작업별 판정과 API 연결 검사를 분리했다(`cce36372`). 필요한 화면의 코드와 스타일을 나눠 받고(`e825e97f`), 첫 메뉴가 열릴 때 불필요한 대기를 없앴다(`987a8446`). 화면 밖의 단순한 단계는 배치를 늦추되 키보드로 모든 작업에 접근할 수 있다. 서버와 저장 형식은 그대로 유지했다. [전후 측정과 화면·데이터 대조](evals/standalone-96-performance-20261227.md#workspace-96-performance)

## 2026-12-26 · 하나의 업무 흐름에서 시험하고 다시 검증하는 96번 화면

[96번 통합 목업](https://github.com/knadalkim-a11y/team-agent-poc/commit/931030176cd4a2fe33f170ed1a3299ad6adf6d64)을 기준으로 [읽기·편집 그래프와 검증 기준 저장](https://github.com/knadalkim-a11y/team-agent-poc/commit/5e66f26f2d688068d44df09dbc36d76ef5cdbabc)을 연결했다. 수정한 조건에 맞춰 연습 응답까지 바뀌면 잘못된 분기를 놓칠 수 있어 처음의 입력·가정 응답·담당자 판단을 고정하고 게시본과 초안의 첫 차이를 표시한다. 설명 재생과 실제 진행을 분리하고 같은 비교의 중복 계산을 줄였다. [진행 목록](https://github.com/knadalkim-a11y/team-agent-poc/commit/3419e47d40ba63b30ea2347e3af0783419e0f8c2)은 개인 시험을 제외하고 수행 상태가 바뀔 때만 다시 정렬한다. [마지막 작업의 확인 대기와 연습값 전환](https://github.com/knadalkim-a11y/team-agent-poc/commit/6d4b424147defbb1e03e4eb1e014be25127a9b12)도 같은 패널에서 처리한다. 검증 기준의 변경 이력은 기존 저장소에 별도 테이블로 추가했다. [사용법](standalone/README.md#workflow-96) · [제품 대조와 이전 회차 이어하기](evals/standalone-96-20261226.md#checks)

## 2026-12-24 · 업무 절차를 고쳐도 지켜야 하는 기준

[제품 원칙 개정](https://github.com/knadalkim-a11y/team-agent-poc/commit/fbd05fea1d42598da057f18beee25a4f5bdafb54)으로 **검증 가능성**을 핵심 가치에 추가했다. 분기 조건에 맞춰 만든 예시나 최종 응답만 보면 [빠진 작업과 잘못된 입력을 놓칠 수 있었다](evals/workflow-usability-20261223.md#simulation-evidence). 팀이 정한 기대 결과를 유지한 채 변경 전후를 비교하는 [시뮬레이션 설계](docs/specs/workflow-knowledge.md#workflow-simulation)와 [검증 과제 9개](evals/workflow-usability-20261223.md#workflow-simulation)를 정리했다. 제품 동작과 저장 형식은 그대로다.

## 2026-12-24 · 업무 그래프에서 실행하고 API의 입출력을 따라가는 91번 화면

[91번 구현](https://github.com/knadalkim-a11y/team-agent-poc/commit/f5988020a84ac2ba632e9a679a034682005a661f)으로 전체 절차를 그래프에서 시험하고 수행할 수 있다. 가운데에 경로와 전달값을 남기고 오른쪽에서 요청별 입력, 결과와 다음 API에 쓰인 행을 확인한다. 도구의 시험 조회부터 사용 위치·절차 연결까지 한 흐름으로 이어진다. [시험 도중 화면 갱신과 응답 형식별 등록](https://github.com/knadalkim-a11y/team-agent-poc/commit/8b34430cc6f688a204992cd88a137b6bdb26ee92)을 보완했다. 기존 계정·업무·이력의 저장 형식을 유지했다. [기존 회차 이어서 수행과 선택 조건](https://github.com/knadalkim-a11y/team-agent-poc/commit/03091965870459c88b545fe9b53185c57388ce82)도 확인했다. [화면과 업그레이드 검증](evals/standalone-91-20261224.md#workspace-91)

## 2026-12-23 · 그래프에서 고른 범위를 바로 수행하는 86번 업무 화면

[86번 구현](https://github.com/knadalkim-a11y/team-agent-poc/commit/4e118a97bb9c5de7838e88017ad6c4eb774793c4)으로 단계·작업·API의 입력, 결과와 다음 경로를 한 패널에서 확인한다. 담당자가 무엇을 확인했는지 남기도록 보류와 확인 불가를 분리했다. 기존 데이터와 진행 중인 회차를 보존하고 ‘교대 전 설비 점검’을 한 번만 추가한다.

- [이전 API의 사용 중지를 유지하고 모바일 메뉴 높이를 맞췄다.](https://github.com/knadalkim-a11y/team-agent-poc/commit/dee0c5d7a2a7bb1be5bcea3a36885663c4aa97a9)
- [리뷰에서 확인한 선택값 재검증, 기존 판정과 수동 작업 인계](https://github.com/knadalkim-a11y/team-agent-poc/commit/9ac8edb7e800491824d796dff6e8b8d190309ba9)도 보완했다.
- [기존 절차의 완료 표시, 담당자 판정, 선택형 입력과 API 분리](https://github.com/knadalkim-a11y/team-agent-poc/commit/cc89ba5b6fcdce056fc46895e6bd3550d3c7024b)를 추가로 검증했다.
- [공유 입력을 바꾼 경우와 개인 근거를 가린 경우](https://github.com/knadalkim-a11y/team-agent-poc/commit/b535b22aa877cafed90cb4dea63b1e7e982a8047)에도 완료 여부가 실제 확인 범위와 일치한다.
- [좁은 화면에서 시험 조회 후 전달 대상까지 표시한다.](https://github.com/knadalkim-a11y/team-agent-poc/commit/f0d44a48518d50dc55e3fc24a85a7460ad7e82b0)
- [단독 수행에서 선택한 API만 검사한다.](https://github.com/knadalkim-a11y/team-agent-poc/commit/fb88e9d258604cf96bc3a36e10dcd86403b7ab61) 전체 수행과 게시는 절차 전체의 API를 검사한다.

[목업 대조와 이전 버전 검증](evals/standalone-86-20261223.md#workspace-86)

## 2026-12-23 · 업무가 끝났다고 판단할 근거

[63번](https://github.com/knadalkim-a11y/team-agent-poc/commit/17de16487a3d2bc138a3e86468d2186d16f690c8)에서는 처음 맡은 동료가 한 절차의 흐름을 이해하는 일을 앞세웠다. [81번](https://github.com/knadalkim-a11y/team-agent-poc/commit/ff4b5d0ab29bf05273aecd2bf9873752f3cf9b19)에서는 현업 담당자가 그 흐름을 직접 그리고 시험하고 수행하는 데까지 원칙을 넓혔다.

[82번 목업 검토](evals/workflow-usability-20261223.md#mock-82)에서 첫 조회에 실패한 회차를 마치자 점검을 하지 못했는데도 기록에 ‘완료’가 표시됐다. [제품 원칙 개정](https://github.com/knadalkim-a11y/team-agent-poc/commit/c326e95df3d51af766d3de6db45f15a5bb820e88)에서 직접 설계를 현업의 **자율성**으로 구체화하고, 호출 결과와 업무 완료를 구별해 온 원칙을 **신뢰성**으로 명시했다. [일곱 가치](README.md#product-values)를 교대 점검 과제로 검증하는 기준을 추가했다. 제품 동작과 배포판은 그대로다.

## 2026-12-22 · 업무 절차에서 시작하는 81번 통합 화면

[독립 앱](https://github.com/knadalkim-a11y/team-agent-poc/commit/c449195921028616c0e9e3f4f423dc72fe09226a)은 로그인하면 업무 절차 목록을 연다. 절차를 편집하거나 수행할 때도 네 메뉴를 사용할 수 있다. 진행 중인 업무는 같은 절차에서 이어가고, 끝난 회차는 실행 기록에서 확인한다. API 등록 중 다른 화면으로 이동할 때는 작성 중인 내용이 있는지 확인한다.

[설비 이상 점검](standalone/README.md#built-in-training)과 조회 API 세 개를 기존 자료를 유지하며 한 번만 추가한다. 이상·정상·결과 없음·호출 실패를 직접 확인할 수 있다. 선택한 경로의 진행률과 다른 경로의 작업 수를 구분한다. [제품 화면과 검증 결과](evals/standalone-81-20261222.md#workspace-81)

## 2026-12-22 · 그린 흐름에서 바로 설계·시험·수행

[81번 노코드 업무 빌더](https://github.com/knadalkim-a11y/team-agent-poc/commit/262ce3711baba99971b142a2619a8588ea88401c)에서 담당자가 작업을 추가하고 조건을 끌어 다음 작업에 연결할 수 있다. 여러 경로의 목적지를 같게 두면 공통 작업을 한 번만 표시하고 선택된 경로로 한 번 진행한다. 실행 순서, API로 넘길 값과 사람이 참고할 결과를 구분했다.

각 단계·작업·API에서 시험 범위를 고른다. 수행 중에는 같은 그림에 서버가 고른 경로와 현재 순서를 표시한다. 한 작업에서 앞선 API 조회가 끝났으면 입력·판·권한과 근거를 확인한 뒤 다음 API부터 이어 간다. 기존 게시본과 실행 중인 정의를 그대로 둔다. [설계 원칙](README.md#product-values) · [검증과 적용 범위](evals/standalone-81-20261222.md)

## 2026-12-22 · 업무 절차에서 현재 업무를 이어서 수행

[78번 업무 절차](https://github.com/knadalkim-a11y/team-agent-poc/commit/391dcc080fa6fa41b037e8fa95abf6feaf29f73d)에 목록과 편집 버튼을 드러냈다. 게시한 절차에서도 편집기와 같은 분기선을 볼 수 있다. [편집 패널과 제목 배치](https://github.com/knadalkim-a11y/team-agent-poc/commit/9ea4505f6ef5f05d5b126f4474dc7c8cbe3745b0)는 화면 크기에 따라 78번 시안을 따른다. 같은 절차의 새 실행은 한 건만 허용하고, 기존 진행 건과 개인 시험은 보존한다. [실행 기록](standalone/README.md#procedure-flow)은 완료·취소 이력을 담는다. [검증 결과](evals/standalone-78-20261222.md#procedure-runs)

[배포 전 수정](https://github.com/knadalkim-a11y/team-agent-poc/commit/06bd720b2642504ff4057299a1a0e86cc8a6bdd6)으로 엑셀의 색상·단위 서식을 날짜와 구분하고, 원본 첨부 시 미리보기 범위 밖의 행·열도 보존한다. 파일 분석 API가 오류 응답을 돌려주면 실패 경로로 진행하고, 시간 초과 시에는 중단해 확인을 기다린다. [재현 및 검증](evals/standalone-78-20261222.md#pr211-files)

## 2026-12-22 · 78번 실행 조건과 단일 작업 시험

[편집기와 실행 엔진](https://github.com/knadalkim-a11y/team-agent-poc/commit/c4abc93814ce176e3b7b035dacf31c5c3828db8c)에서 결과 전달과 다음 작업 선택을 분리했다. 한 작업·단계·전체 절차를 따로 시험하고, 응답값·빈 결과·실패별 경로를 확인할 수 있다. 엑셀·CSV의 선택 행, 분석용 원본과 담당자 확인용 첨부의 전송·저장 범위를 구분했다. [사용법](standalone/README.md#routes-78) · [검증](evals/standalone-78-20261222.md)

## 2026-12-22 · 응답 없는 71번 앱을 한 번의 배포 명령으로 복구

[배포 도구](https://github.com/knadalkim-a11y/team-agent-poc/commit/d4fa1ec964913c1806c32c6b9f042c48a26381d4)가 응답 지연을 재확인하고, 계속 응답이 없으면 확인된 기존 71번 앱을 종료해 백업 후 갱신한다. [deploy.ps1](deploy.ps1) 한 번으로 같은 판도 복구할 수 있다. 실행 정보나 응답이 다르면 이유를 구분해 중단한다. 71번 패키지에 Windows 연결 수락 보호를 포함했다.

## 2026-12-22 · 게시 절차에서 API별 데이터 흐름 확인

[작업 흐름의 API 펼치기](https://github.com/knadalkim-a11y/team-agent-poc/commit/2c77487dacfa06494588cb66fd104fa4aa5f9b12)에서 한 호출을 누르면 같은 작업과 다른 작업의 입력 출처와 사용처가 해당 API 행에 연결된다. 상대 API를 따라가거나 한 필드만 볼 수 있다. 기존 편집·저장·실행 방식은 유지한다. [사용법](standalone/README.md#procedure-flow) · [화면 대조와 검증](evals/standalone-71-20261220.md#procedure-api-flow)

## 2026-12-21 · 76번 GSOP 작성과 사내 API 조회

[76번 편집기와 서버](https://github.com/knadalkim-a11y/team-agent-poc/commit/358add913a3c81483662b8c76a63ea7e8268053c)에서 필요한 결과를 먼저 적고 사내 API의 실제 조회 조건과 반환 열을 확인해 작업에 연결한다. 입력 조합과 원본 행 중 반복 단위를 선택할 수 있다. 시험값은 실행 입력과 분리한다. 기존 계정·업무 데이터와 설치 경로를 유지하고 [서비스 허용 설정](standalone/README.md#live-api)은 운영 PC에서 관리한다. [화면 대조와 이전 버전 보존 검증](evals/standalone-76-20261221.md)

## 2026-12-21 · 71번 사내 배포 명령 재사용

[검증된 최신 배포본 선택](https://github.com/knadalkim-a11y/team-agent-poc/commit/4bfa227e1abb1bda964c55e972da46682d67f7ff)으로 개발 main이 바뀌어도 운영자가 SHA를 수정할 필요가 없다. 정상 실행 중인 같은 판은 다시 시작하지 않는다. 설치된 버전보다 오래된 파일로 자동 전환하지 않는다. [사용법](standalone/README.md#windows-workflow) · [오류 재현과 검증](evals/standalone-71-20261220.md#verified-upgrade)

## 2026-12-21 · 71번 업무 절차에서 작업 순서와 데이터 흐름 확인

[절차 구성과 작업 흐름](standalone/README.md#procedure-flow)에서 게시된 작업을 위에서 아래로 읽는다. 작업을 선택하면 해당 작업과 직접 주고받는 필드가 표시된다. 호출과 필드별로 연결을 좁혀 볼 수 있다. 전체 검색과 뒤로 가기로 [작업을 바꾸면 필터를 해제한다](https://github.com/knadalkim-a11y/team-agent-poc/commit/d0e7c018f669485f5d46ebe83f5bd7db10eff2c5). 기존 사이드바와 절차 목록은 상단에서 다시 열 수 있다. 수행 순서와 권한은 그대로다. [구현 커밋 f2d48c9ba8fc](https://github.com/knadalkim-a11y/team-agent-poc/commit/f2d48c9ba8fc400c97891e37783941b98f582480) · [화면 대조와 검증](evals/standalone-71-20261220.md#procedure-flow)

## 2026-12-21 · 71번 업무 공간에 절차와 API를 한 번 등록

[절차 4개와 내장 조회 API 8개](standalone/README.md#built-in-training)를 실제 목록에 등록한다. 전용 메뉴와 구분 라벨 없이 업무 지도, 업무 절차, 도구, 실행 기록에서 사용한다. 절차 관리자는 현재 게시된 판을 새 초안으로 복제할 수 있다. 재시작해도 기존 편집과 게시 상태를 보존한다. 내장 데이터와 사내 서비스를 한 절차에 섞지 않는다. [구현 커밋 eb5417cefc2d](https://github.com/knadalkim-a11y/team-agent-poc/commit/eb5417cefc2d8c3046f69a4d6ec184b543cb5cf1) · [검증 기록](evals/standalone-71-20261220.md#workspace-starters)

## 2026-12-21 · 71번에 시연과 교육용 예시 업무 내장

[#204의 별도 화면](https://github.com/knadalkim-a11y/team-agent-poc/pull/204)에서 빈 회의실 찾기, 설비 일상 점검, 설비 알람 대응과 LOT 검증을 반복할 수 있다. 같은 앱에서 제공하는 연습용 조회 API의 결과와 다음 입력을 항목별로 보여준다. 실제 업무 데이터나 직원의 권한을 바꾸지 않는다. [화면과 검증](evals/standalone-71-20261220.md#built-in-training)

## 2026-12-21 · 71번 첫 주소 전환 중단 복구

기존 서버가 포트를 닫은 뒤에도 남아 있을 때 [별도 복구 절차](standalone/README.md#native-stop)를 추가했다. 운영자가 직접 확인한 등록 서버 하나만 종료할 수 있다. 이미 종료됐으면 종료 요청을 보내지 않는다. 양쪽 자료를 백업하고 이전에 설정한 관리자 계정과 같은 주소로 71번을 시작한다. 일반 배포는 강제 종료하지 않는다. [최초 실패와 검증 범위](evals/standalone-71-20261220.md#native-stop)

## 2026-12-21 · 71번 직원 회원가입과 관리자 승인

[기존 주소](standalone/README.md#windows-workflow)에서 직원이 직접 비밀번호를 정하고 담당 시스템을 신청할 수 있다. 관리자는 **관리 설정 → 가입 승인**에서 본인을 확인하고 권한 그룹이나 시스템별 권한을 지정한다. 승인 전에는 로그인할 수 없고, 반려 후 다시 신청할 수 있다. 기존 계정과 관리자의 직접 등록 방식도 유지한다. [가입과 권한 검증](evals/standalone-71-20261220.md#signup-approval)

## 2026-12-21 · 71번 관리자와 직원의 비밀번호 설정

[71번 독립 앱](standalone/README.md#windows-workflow)의 비밀번호 길이 제한을 없앴다. 관리자가 비밀번호를 비워 두거나 두 입력이 다르면 설치를 중단하지 않고 다시 묻는다. 기존 계정과 비밀번호는 그대로 사용할 수 있다. [설정과 로그인 검증](evals/standalone-71-20261220.md#account-input)

## 2026-12-21 · 기존 사내망 주소의 71번 전환 오류 수정

[#199](https://github.com/knadalkim-a11y/team-agent-poc/commit/848da3437cbb4fe93414fcc5e920a416921a89bb)에서 사설 대역 밖의 등록 IP를 거부했다. [기존 주소 전환](standalone/README.md#사내망-범위-확인)은 사내망 전용 주소를 명시한 운영자에게 기존 등록 IP와 포트만 허용한다. 등록된 프로세스와 정상 응답을 검증한다. [현장 증상과 합성 시험](evals/standalone-71-20261220.md#registered-intranet)을 기록했다.

## 2026-12-20 · 기존 PC 주소에서 71번 사용

[기존 주소로 전환](standalone/README.md#windows-workflow)하면 관리 중인 Windows PC의 사내 IP와 포트를 71번이 이어받는다. 새 관리자와 직원 계정으로 로그인하며 기존 프로그램과 저장소는 보존한다. 전환 전 확인과 백업, 실패 시 재기동, 기존 프로그램으로 복귀하는 명령을 추가했다. [검증](evals/standalone-71-20261220.md#pc-handover)

## 2026-12-20 · 사내 관리 명령에 71번 프로그램 추가

기존 배포 과정은 Open WebUI만 패키징했다. [독립 앱 배포](standalone/README.md#windows-workflow)는 같은 main 전체 실행에서 검증한 별도 프로그램을 사용한다. 관리 명령에 `-Workflow`를 지정하면 기존 서비스와 데이터를 유지하고 71번의 설치, 기동, 상태, 중지와 프로그램 복원을 관리한다. [변경](https://github.com/knadalkim-a11y/team-agent-poc/commit/aebe616f98ebc8e2d00bfab8db48995dcf8574e9) · [배포 검증](evals/standalone-71-20261220.md#windows-delivery)

## 2026-12-20 · GSOP 작업별 API 연결과 담당자 확인

[71번 독립 실행판](standalone/README.md)에서 한 작업에 여러 조회 API를 연결하고, 선별한 결과를 같은 작업과 다음 작업의 입력으로 전달한다. 확인 메모와 결과 출처를 기록하고, 실습용 데이터와 실행 환경은 별도 ZIP에서 만든다. [PR #198](https://github.com/knadalkim-a11y/team-agent-poc/pull/198) 검토에서 공장 조건으로 제외된 작업이 독립 작업을 막는 문제와 후속 입력 오류로 앞선 호출 기록이 사라지는 문제를 고쳤다. [검증 범위](evals/standalone-71-20261220.md)

## 2026-12-17 · React와 FastAPI로 63번 독립 실행판 구축

기존 설치본과 자료를 보존하면서 [독립 실행판](standalone/README.md)을 새 브랜치에서 개발했다. 로그인부터 절차·도구 등록, 시험과 수행, 결과 출처 확인까지 63번 안에서 처리한다. 업무·계정 백업 사본으로 새 저장소를 만들고, API와 모델은 별도로 연결한다. [구현](https://github.com/knadalkim-a11y/team-agent-poc/commit/982706dd54ce662079a63910a47116833d727284) · [설계](docs/specs/workflow-knowledge.md#standalone-63) · [화면·이관·복구 검증](evals/standalone-63-20261217.md)

## 2026-12-17 · 63번을 로그인 첫 화면으로 열고 등록과 수행을 통합

[첫 연결판의 현장 확인](evals/workspace-63-20261217.md#entry-63)에서 등록·수행 시 기존 화면으로 이동하는 문제가 드러났다. [63번](docs/legacy/07-team-quickstart.md#work-in-63) 안에서 절차와 도구를 등록하고 초안 시험·게시·수행·확정·종료까지 처리한다. 원본 초안·게시본과 실행 이력, 기존 화면과 대화 경로를 보존했다. [구현](https://github.com/knadalkim-a11y/team-agent-poc/commit/8015056ab46c6482f190da69481dc2084962bdf8) · [제품 검증](evals/workspace-63-20261217.md#default-63)

## 2026-12-17 · GSOP에서 실행 가능한 업무 그래프로 확장하는 기준

[제품 철학과 다섯 가치](README.md#product-values)를 정의했다. GSOP 한 건의 흐름을 먼저 이해하고 독립 수행할 수 있게 한다. 여러 절차를 연결하는 [실행 계획과 인계 기준](docs/specs/workflow-knowledge.md#graph-execution)은 장기 설계로 분리했다. 여러 절차를 자동으로 실행하는 기능은 포함하지 않는다.

## 2026-12-17 · 게시한 업무와 실행 이력을 한 지도에서 탐색

[63번 업무 지도](https://github.com/knadalkim-a11y/team-agent-poc/commit/2a34bb6cfdc51ec06563303d5d6364d9de42dbe3)에서 시스템과 목적별로 게시 절차를 찾고 단계·작업·API를 따라갈 수 있다. 설정한 입력 연결과 실제 회차에서 사용한 시도를 구분한다. 기존 자료와 권한을 보존하기 위해 지도는 기존 저장소를 읽고 등록·실행은 원래 화면에 연결했다. [지정한 시안](docs/mockups/ees-work/unified-20261216/README.md) · [제품 대조와 보존 검사](evals/workspace-63-20261217.md)

## 2026-12-15 · 장기 핵심 아키텍처로 업무 그래프 채택

여러 업무에서 같은 API를 쓰는 경우와 실제로 값을 주고받는 경우를 구분하기 위해 [업무 정의·실행·지식의 연결 기준](docs/specs/workflow-knowledge.md#graph-contract)을 정했다. [기준 커밋에서 확인한 한계와 개선 순서](evals/workflow-graph-20261215.md)를 기록했다. 제품 동작과 배포본은 유지한다.

## 2026-12-15 · 업무 절차와 도구 등록에서 실제 실행의 값 전달까지

[등록 화면과 게시 업무](https://github.com/knadalkim-a11y/team-agent-poc/commit/28d7ee8dc7a1ce2c4a991f03f3b7f3ab0e2e830d)에서 같은 입력 출처, 호출 API와 결과 사용처를 확인할 수 있다. 긴 업무는 단계·작업을 찾아 이동한다. 실행 전 미리보기와 실제 기록을 구분하고, 재실행 뒤에도 수신 작업이 사용한 당시의 입력과 이전 시도를 확인할 수 있다. [화면과 검증 근거](evals/flow-50-product-20261215.md)

## 2026-12-15 · 개발 검사와 47차 업무 화면의 반복 처리 축소

선별한 화면 시험과 CI의 합격 기준을 통일하고 빠른 검사를 두 묶음으로 실행한다. 업무 조회에서는 같은 회차의 권한과 선행 근거를 재사용한다. 화면에서는 작업을 한 번만 분류하고 내용이 같은 행의 갱신을 줄였다. [변경별 커밋·성능 비교·보존 시험](evals/refactoring-47-20261215.md)

## 2026-12-14 · 작업별 입력 출처와 결과 전달처 확인

[47차 화면](docs/mockups/ees-work/handoff-20261214/README.md)에서 게시한 업무와 절차 편집을 같은 순서로 읽고, 앞 작업의 결과와 다음 작업의 입력을 오갈 수 있다. 편집 중에 다른 작업이 쓰는 결과를 빼면 영향을 받는 작업과 항목을 알려 주고 적용을 막는다.

## 2026-12-14 · 넓은 화면에서 게시 업무 여백 조정

[45차 화면](docs/mockups/ees-work/width-20261214/README.md)부터 업무 내용과 해당 실행 기록을 최대 1,280px까지 넓혀 API의 입력·처리·결과를 나란히 읽을 공간을 확보했다.

## 2026-12-14 · 게시 업무에서 도구 처리와 다음 작업 연결을 한눈에 확인

[44차 화면](docs/mockups/ees-work/common-20261214/README.md)에 등록한 입력 출처, 수행 안내, 결과와 전달 항목을 표시한다. 결과를 검색해도 확정한 선택은 유지한다. 수동 작업은 담당자 안내와 기존 체크리스트를 함께 보여 준다. [제품 커밋](https://github.com/knadalkim-a11y/team-agent-poc/commit/848232a48f998d9c5de3719b9de0766403f79518) · [검증](evals/common-44-20261214.md)

## 2026-12-14 · Windows 업데이트 중 늦게 종료되는 서버 처리

`Upgrade`에서 정상 종료 신호를 한 번 보낸 뒤 30초가 지나도 같은 프로세스가 남고 포트가 비었을 때만 최대 60초 더 기다린다. 종료를 확인해야 백업과 프로그램 교체를 진행한다. [종료 상태와 포트 확인 방법](docs/legacy/03-openwebui-native-agent.md#upgrade-stop-grace) · [재발 경위와 검증](evals/gsop-40-20261214.md#upgrade-stop-grace)

## 2026-12-14 · 업무를 선택하면 최신 게시본 열기

다른 업무를 보고 돌아와도 [최신 게시본](docs/mockups/ees-work/published-20261214/README.md)이 열린다. 하던 일을 계속할 때는 **진행 중 1건**에서 게시 버전과 시작 시각을 확인한 뒤 **열기**를 누른다. 최신 게시본으로 돌아가도 진행 건의 버전과 작업 기록은 유지된다. [사용 방법](docs/legacy/07-team-quickstart.md#진행-건-시작과-작업) · [제품 점검](evals/gsop-40-20261214.md#product-41)

## 2026-12-14 · 게시한 업무 절차를 부서 공통 지식으로 활용하는 계획

담당자가 이미 작성한 절차를 재사용하도록 [개발 순서](docs/STATUS.md#delivery-plan)에 1~4단계의 자료 점검과 5단계의 [지식 추출·온톨로지·에이전트 활용 계획](docs/specs/workflow-knowledge.md#knowledge-plan)을 반영했다. [게시 버전과 작업 간 값 전달](evals/workflow-knowledge-20261214.md)을 검사하는 자동 시험을 추가했다. 등록 화면, 저장 형식과 실행 동작은 유지한다.

## 2026-12-14 · 사내 배포 전에 전체 검사와 프로그램 ZIP 준비

[배포 요청](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/.github/ees-release.txt)이 포함된 PR을 main에 병합하면 GitHub에서 자동으로 전체 검사를 시작한다. 프런트엔드 빌드와 긴 시험 묶음을 병렬로 처리한다. 성공한 프로그램 실행의 요약에서 해당 커밋을 지정한 짧은 PowerShell 블록을 제공한다. 사내에서는 GitHub 읽기 권한을 유지하고, 일시적인 조회 연결 오류만 제한적으로 다시 시도한다. [배포 방법](docs/legacy/03-openwebui-native-agent.md#ci-scopes) · [발생 경위와 시험](evals/gsop-40-20261214.md#prepare-delivery)

## 2026-12-14 · 게시한 업무 절차에서 작업 순서와 API 결과 따라가기

[40번 게시 업무 화면](docs/mockups/ees-work/gsop-40-20261214/README.md)에서 작업을 펼치면 수행 안내와 판정 근거, 연결된 API의 입력과 결과를 볼 수 있다. 다음 작업에 자동으로 전달되는 값과 사람이 참고할 결과를 구분했다. 수정한 목록은 현재 버전에서 확정한 항목만 다음 API에 전달한다. 후속 작업에 기록이 있으면 다시 실행하기 전에 영향을 안내한다. [전달 규칙](docs/legacy/shared-tools.md#published-gsop-40) · [검증 기록](evals/gsop-40-20261214.md)

## 2026-12-13 · 사람과 AI 에이전트가 공유하는 표준 업무 절차(GSOP)

자동화한 뒤에도 동료가 업무의 순서와 판단 근거를 이해할 수 있도록 같은 게시본을 기준으로 사람과 에이전트가 일하는 [제품 개발 원칙](README.md#제품-개발-원칙)을 정했다. [등록과 도구 연결 과제](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-usability)에 절차 이해, 입력값의 출처, 사람이 확인할 내용을 추가했다. 개발 순서와 실행·확정 권한은 유지한다.

## 2026-12-13 · 게시한 업무의 단계와 작업을 같은 화면에서 확인하기

기존 본문에 단계와 작업을 구분해 표시하고 시작·이어서 하기·끝내기 위치를 오른쪽으로 맞췄다. 예약 안내는 공장·시스템과 줄을 나눈다. 적용 제외나 부분 확인이 있으면 완료 건수와 따로 표시한다. [화면과 동작](docs/mockups/ees-work/stage-list-20261130/README.md) · [제품 검증](evals/stage-list-20261213.md)

## 2026-12-13 · 업무 절차에 할 일을 먼저 적고 저장하기

이름을 정하면 바로 작업을 한 줄씩 적거나 여러 줄을 붙여넣을 수 있다. 마지막 줄까지 확인하고 처음 저장할 때 기본 단계와 작업을 함께 만든다. 목록에서 상태·분류·이름으로 다시 찾고, 저장한 수정본을 팀에 게시하기 전 확인한다. 기존 절차와 도구 연결은 유지한다. [사용 안내](docs/legacy/07-team-quickstart.md#first-procedure-20261117) · [구현 범위](docs/mockups/ees-work/registration-20261213/README.md) · [검증](evals/registration-20261213.md)

## 2026-12-13 · 첫 사용자의 워크플로우 등록을 개발 1순위로 결정

컴퓨터에 익숙하지 않은 담당자가 혼자 업무 절차를 완성할 수 있도록 [제품 개발 원칙](README.md#제품-개발-원칙)을 정했다. 기존 목표 번호는 유지하고 [개발 우선순위](docs/STATUS.md#delivery-plan)를 따로 정했다. [다음 작업](docs/STATUS.md#다음-하나)을 첫 등록 과정 점검으로 바꿨다. 대시보드 시안은 보존하고, 업무 등록부터 현황 관리까지 [대표 과제](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-usability)로 안정화를 확인한 뒤 AI 기능을 확장한다. 제품 동작과 사내 적용본은 그대로다.

## 2026-12-13 · 개발 지침과 변경별 로컬 검사

세션 시작 지침과 작업별 상세 절차를 분리했다. [개발 명령](docs/development-plan.md)으로 관련 원본과 시험을 찾고, 두 대시보드 목업을 원본과 대조하며, 병합 직전 같은 커밋의 검사와 리뷰를 조회한다. 절차 저장·결과 전달·재시도 합성 예시와 작업별 측정을 추가했다. 서비스 검사에서 같은 Node 파일을 한 번씩만 실행한다. 호출처가 없는 옛 화면 검사와 브라우저 도우미를 정리했다. [검증과 보존 근거](evals/no-run-mode-20261102.md#dev-loop-20261213) · 제품과 사내 배포 절차는 유지했다.

## 2026-12-11 · STATUS를 한 화면으로 줄이고 옛 기록을 evals로 옮김

사용자 결정으로 [STATUS](docs/STATUS.md)를 정해진 칸을 고쳐 쓰는 한 화면 문서(88줄)로 바꿨다. 그때까지의 날짜별 항목 142개(369,767바이트)는 [지난 기록](evals/status-history-20261211.md)에 글자 그대로 옮겼고, 열린 항목 가운데 지금 판단에 필요한 것을 골라 새 STATUS에 옮겼다(옮기지 않은 열린 항목은 기록에 남김). AGENTS §2에 이 기준을, §3에 옛 STATUS 꼬리에만 있던 ‘이모지를 쓰지 않는다’를 더했다. 옛 STATUS의 지난 내용을 가리키던 링크 일곱 곳은 주소만 지난 기록으로 바꿨다. [기록](evals/no-run-mode-20261102.md#doc-size-crlf-20261111)

## 2026-12-11 · 쓰지 않는 Figma 점검 파일 삭제

사용자 요청으로 `scripts/figma_check.js`와 그 시험 `tests/test_figma_check.cjs`를 지우고 빠른 검사 목록에서 뺐다. 지난 기록의 링크 13곳은 지우기 전 커밋 `e71f51d`의 GitHub 주소로 바꿨다. [기록](evals/figma-page-structure-20261110.md#figma-removed-20261210)

## 2026-12-11 · Figma를 개발 과정에서 뺌

사용자 결정(2026-12-10)으로 화면 설계·의견 반영·구현 기준을 디자인 목업으로만 하고 Figma는 쓰지 않는다. AGENTS의 Figma 관리 규칙 3개를 지우고 나머지 규칙·README·명세 기준 문장에서 Figma를 뺐으며, README의 Figma 기능 지도는 목업·STATUS 안내로 바꿨다(앵커는 유지). README의 Figma 표를 읽던 점검기 시험 하나를 지웠다. 지난 기록의 Figma 링크·노드 ID·캡처, `figma`가 이름에 들어간 제품 시험·CI 단계, `scripts/figma_check.js`는 그대로 둔다. [근거](evals/figma-page-structure-20261110.md#figma-removed-20261210)

## 2026-12-11 · 새 설계 기록은 목업 폴더의 README에

TASK.md가 문서 점검의 1 MiB 한도에 가까워져(main `38c32e6` 기준 CRLF 여유 82,491바이트), 사용자 결정으로 새 항목을 더하지 않고 지난 기록으로 둔다. 새 설계 기록은 그 목업 폴더의 `README.md`에 쓴다. AGENTS §2 표에 줄을 넣고 §1-7·목업 규칙·README 설계 문서 표의 ‘TASK’ 문구를 맞췄다. 옛 항목과 앵커는 그대로다. [기록](evals/no-run-mode-20261102.md#doc-size-crlf-20261111)

## 2026-12-10 · 대시보드 장애대응 탭(목업 28번 2판, 대응과 예방)

사용자가 제조 MES에서는 장애가 드물지만 나면 크리티컬하니 어떤 절차로 예방하고 있는지가 핵심이라고 하고, 장애대응 안에 대응 절차와 예방 절차가 있으면 좋겠다고 했다. 네 관점 검토의 세 안 가운데 사용자가 장애대응 안에 대응·예방을 나누는 안을 골랐고, [28번 2판](docs/mockups/ees-work/design-mock-28-incident.html)은 진행 중인 장애(있을 때만), 장애 예방 점검과 장애 대응 절차, 지난 장애와 기간 단추를 한 화면에 둔다. 공장별 예방 점검은 그 자리에서 펼친다. 대응·예방 구분은 제품에 없는 값이고, 같은 범위에서 여럿 함께 여는 것은 대응만 된다는 규칙을 붙였다. 예방과 운영의 경계는 사용자에게 묻는다. 작업 담당자가 제품에 있다는 사실 등 앞선 기록의 틀린 점을 바로잡았다. 제품 UI·서버·저장 형식은 바꾸지 않았다. [정한 것](docs/mockups/ees-work/TASK.md#dashboard-incident-20261210) · [검사](evals/figma-product-parity-20261111.md#dashboard-incident-mock-28-v2-20261210)

## 2026-12-10 · 대시보드 장애대응 탭(목업 28번 1판)

대시보드의 운영·장애대응 탭을 설계하기 전에 사용자에게 먼저 물었다. 장애대응 탭은 ‘어디서 자주 나는지’를 보도록 [28번 1판](docs/mockups/ees-work/design-mock-28-incident.html)에 그렸다. 기간 단추(처음 30일) 아래 시스템별·공장별로 시작된 장애 수를 나란히 두고, 누르면 그 범위의 진행 중인 장애와 닫은 장애가 보인다. 제품에서 시작한 장애대응 업무만 세고, 사람의 미흡 판정은 실패와 같이 보인다. 운영 탭은 실행이 덤이라 실행 기록으로 세는 숫자가 맞지 않다는 사용자 의견으로 비워 두었다. 대시보드는 들어온 사람 모두가 전부 보기로 했는데, 지금 제품의 권한과 다르다. 제품 UI·서버·저장 형식은 바꾸지 않았다. [정한 것](docs/mockups/ees-work/TASK.md#dashboard-incident-20261210) · [검사](evals/figma-product-parity-20261111.md#dashboard-incident-mock-28-20261210)

## 2026-12-10

- 워크스페이스 도구 상세에 필요한 값과 결과 예시를 먼저 표시하고 연결된 작업과 기술 정보를 펼침 항목으로 옮겼다.

## 2026-12-09 · 대시보드 목업 27번 3판(틀과 셋업 탭)

사용자가 최근 설계까지 반영해 다시 그리라고 해, [3판](docs/mockups/ees-work/design-mock-27-progress.html)에서 대시보드를 왼쪽 메뉴의 셋째 모드로 옮기고 안에 셋업·운영·장애대응 탭을 두었다. 셋업 탭은 2판의 공장×시스템 표이고 업무 줄은 업무 화면으로 간다. 운영·장애대응 탭은 다른 세션이 설계하도록 비워 두었고, 2판의 ‘지금 봐야 할 업무’와 업무 펼치기는 뺐다. 모드 단추 셋은 같은 폭으로는 ‘워크스페이스’가 들어가지 않아 글자 폭에 맞춘 칸으로 그렸다. 제품 UI·서버·저장 형식은 바꾸지 않았다.

## 2026-12-09 · 모니터링 대시보드 구조와 일 나누기, 현황 목업 번호 27

사용자가 27번은 관리자용 모니터링 대시보드가 아니라고 보고, 대시보드를 워크플로와 상관없는 왼쪽 패널의 독립 탭으로, 업무마다의 진행률을 워크플로 쪽 단위로 나눴다. 셋업·운영·장애대응마다 보는 관점이 다르고 운영·장애대응은 다른 세션에서 설계하기로 해, 구조·일 나누기·제품 사실·물어야 할 것을 [TASK](docs/mockups/ees-work/TASK.md#dashboard-20261209)에 적었다. main이 같은 날 26번을 도구 상세 목업에 써서 현황 목업을 27번으로 옮겼다(화면은 그대로, 다시 빌드). 제품 UI·서버·저장 형식은 바꾸지 않았다. 사용자가 한 세션의 작업 단위를 짧게 가져가고 싶다고 해 작업 규칙(세션 시작 7번)에 적었다.

## 2026-12-09 · 현황 목업 27번 2판(지금 봐야 할 업무와 셋업 표)

1판과 대시보드 제안(숫자 넷, 주간 비교)을 네 관점으로 검토한 결과를 들은 사용자가 “너 추천대로 정해서 2판 그려줘”라고 했다. [2판](docs/mockups/ees-work/design-mock-27-progress.html)의 첫 화면은 맨 위에 ‘지금 봐야 할 업무’(실패, 판정 필요, 7일 넘게 움직임 없음)를 줄마다 이유 하나와 며칠째인지와 함께 보이고, 그 아래 셋업 업무의 공장×시스템 표를 둔다. 분류 단추와 주간 비교는 없고, 업무 줄에는 지금 단계를 적는다. 며칠째는 제품이 남기는 실행·판정 시각으로 센다.

구현 전에 정할 것(누가 보는지, 진행률을 서버 계산으로 쓸지, 실패의 뜻, 움직임 없음에서 뺄 기다림)은 TASK에 남겼다. 제품 UI·서버·저장 형식은 바꾸지 않았고 구현할 판은 지정되지 않았다. [경위와 정한 것](docs/mockups/ees-work/TASK.md#progress-20261209) · [검사](evals/figma-product-parity-20261111.md#progress-mock-27-v2-20261209)

## 2026-12-09 · 현황 다시 설계(목업 27번 1판)

사용자가 날짜 없이 처음부터 다시 설계하자고 해, 지난 현황 시안(화면 10개, 결정 14가지)을 고치지 않고 [목업 27번](docs/mockups/ees-work/design-mock-27-progress.html)을 화면 셋으로 새로 그렸다. 처음 화면은 실패한 업무와 고른 분류의 공장×시스템 표(작업 완료율), 칸을 누르면 그 범위의 업무, 줄을 누르면 단계별 진행이다. 날짜·기한·일정은 없고, 화면의 값은 제품에 있는 것(공장·시스템, 절차의 이름과 분류, 작업의 완료·적용 제외·실패)만 썼다.

지난 현황 시안은 이 브랜치에서 ‘24번’이었으나 다른 세션이 같은 번호를 main에서 썼다(업무 쪽 절차 화면). 새 현황은 27번이고, 작업 규칙에 목업 번호를 최신 main에서 확인한다는 문장을 더했다. 지난 현황 시안의 파일은 사용자 요청으로 지웠다(커밋 `a9d6cd4`에 있다). 제품 UI·서버·저장 형식은 바꾸지 않았고 구현할 판은 지정되지 않았다. [경위](docs/mockups/ees-work/TASK.md#progress-20261209) · [검사](evals/figma-product-parity-20261111.md#progress-mock-27-20261209)

## 2026-12-06 · 현황 목업 24번 4판(UI Pattern Atlas와 대조해 두 가지 고침)

사용자가 [UI Pattern Atlas](https://ui-pattern-atlas.pages.dev)를 참고하자고 해 현황과 가까운 패턴 13쪽의 지침을 3판과 대조했다. 큰 선택(표에 숫자, 문제 먼저, 줄 펼치기, 일정표 없음)은 지침과 맞았고, “너 추천대로 두 가지만 고쳐서 4판으로 진행해줘”에 따라 [4판](https://github.com/knadalkim-a11y/team-agent-poc/blob/a9d6cd4/docs/mockups/ees-work/design-mock-24-progress-board.html)에서 둘을 고쳤다. 손볼 업무가 없으면 묶음이 사라지는 대신 `손볼 업무 없음` 한 줄이 보이고, 접힌 줄이 없는 요소를 가리키던 것과 실패·기한 지남의 점 모양이 같던 것을 고쳤다.

완료율 막대의 ‘오늘까지 예정’ 선은 넣지 않았다(‘예정’을 새로 정의해야 하고 아직 아무도 실제로 써 보지 않았다). 사이트의 코드와 모양은 쓰지 않았다. 제품 UI·서버·저장 형식은 바꾸지 않았고 구현할 판은 지정되지 않았다. [경위](docs/mockups/ees-work/TASK.md#progress-board-20261130) · [대조 표와 검사](evals/figma-product-parity-20261111.md#progress-board-mock-v4-20261206)

## 2026-12-06 · 현황 목업 24번 3판과 목표 5에서 정한 것

2판과 함께 정해 달라고 한 것을 받은 사용자가 “너 추천대로 정해서 진행해줘”라고 해, 현황의 결정 필요 열네 가지를 개발 AI의 권고대로 정했다. 진행은 완료한 작업 ÷ 해당 작업으로 세고, 현황 화면에서는 그 숫자를 기한과 함께 보이며(이름은 ‘작업 완료율’, 날짜 축 위에는 그리지 않음), 표는 분류로 나눠 처음에 셋업을 보이고, 일정표는 두지 않으며, 관리자는 전부를 그 밖의 계정은 지금 볼 수 있는 범위만 본다. 화면이 달라지는 것은 하나라 [3판](https://github.com/knadalkim-a11y/team-agent-poc/blob/a9d6cd4/docs/mockups/ees-work/design-mock-24-progress-board.html)에는 그것만 그렸다: 손볼 업무는 가장 오래 지난 다섯까지 보이고 나머지는 접는다.

README의 목표 5 ‘정할 것’을 ‘정한 것’으로 바꾸고, 2026-09-22 규칙(개수 비율을 일정 진척으로 표현하지 않는다)에는 현황 화면에 한한 결정을 한 줄 달았다. 구현할 판은 지정되지 않았고 제품 UI·서버·저장 형식은 바꾸지 않았다. [정한 것과 까닭](docs/mockups/ees-work/TASK.md#progress-board-20261130) · [검사](evals/figma-product-parity-20261111.md#progress-board-mock-v3-20261206)

## 2026-12-06 · 현황 목업 24번 2판(덜어낸 판)

1판을 받은 사용자가 “유지보수가 쉽고, 눈에 잘 들어와?”라고 물어 둘 다 아직 아니라고 답했고(같은 굵기의 % 11개, %가 문제를 가리키지 않음, 새 CSS 규칙 194개와 배치 단계 4개), 방안을 검토한 뒤 “너 추천대로 진행해줘”에 따라 [2판](https://github.com/knadalkim-a11y/team-agent-poc/blob/a9d6cd4/docs/mockups/ees-work/design-mock-24-progress-board.html)을 그렸다. 맨 위에 손볼 업무(기한 지남·실패)를 오래 지난 것부터 두고, 표의 칸은 %와 막대만 남기고 문제 있는 칸만 색과 글자를 붙였다. 표는 분류(셋업·운영·장애대응)로 나눠 보며 처음은 셋업이다. 일정표를 뺐고 일정의 줄은 제자리에서 펼쳐진다. 업무·단계·일정이 같은 줄 부품을 쓰고 배치 단계는 하나다.

새 CSS 규칙 194 → 111, 배치 단계 4 → 1, 캡처 29 → 14장이고 브라우저 검사 스크립트를 저장소에 넣었다. 독립 검토가 분류로 나눈 탓에 범위 목록과 일정에서 다른 분류의 문제가 가려지는 결함을 찾아, 분류는 숫자를 합치는 표에만 적용하게 고쳤다. 제품 UI·서버·저장 형식은 바꾸지 않았고 구현할 판은 지정되지 않았다. [경위와 결정 필요](docs/mockups/ees-work/TASK.md#progress-board-20261130) · [검사와 독립 검토](evals/figma-product-parity-20261111.md#progress-board-mock-v2-20261206)

## 2026-11-30 · 현황 목업 24번 1판(목표 5)

사용자가 “5번 현황 화면부터 목업 그려줘”라고 해 [목업 24번 1판](https://github.com/knadalkim-a11y/team-agent-poc/blob/a9d6cd4/docs/mockups/ees-work/design-mock-24-progress-board.html)을 그렸다. 왼쪽 메뉴의 ‘현황’을 열면 공장×시스템 표에 진행 중인 업무의 작업이 몇 % 완료됐는지 보이고, 칸이나 이름을 누르면 그 범위의 업무 목록, 업무 한 줄을 누르면 단계별 진행이 나온다. ‘일정’ 탭에는 기한 순서의 목록과 일정표가 있다. 보기만 하며 자료는 만든 예시다. 제품 UI·서버·저장 형식은 바꾸지 않았고 구현할 판은 지정되지 않았다.

몇 %를 세는 법, 줄의 기한, 누가 어디까지 보는지, 일정표를 둘지 등 열다섯 가지는 개발 AI가 정해 그렸고 사용자가 정할 것으로 남겼다. 그 가운데 몇 %를 기한 옆에 두는 것은 2026-09-22 규칙의 취지와 부딪힐 수 있어 따로 적었다. [경위와 결정 필요](docs/mockups/ees-work/TASK.md#progress-board-20261130) · [검사와 독립 검토](evals/figma-product-parity-20261111.md#progress-board-mock-20261130)

## 2026-12-08 · 업무절차 시작 입력 제거

- 워크스페이스의 ‘시작할 때 물어볼 것’을 제거했다. 진행 건은 바로 시작하고 API의 ‘실행 시 입력’ 값은 그 API를 쓰는 작업에서 받는다. [작업 입력 규칙](docs/legacy/shared-tools.md#api-tools-v11)

## 2026-12-08 · 워크스페이스 도구

- 워크스페이스 도구 목록에서 검색칸을 제거했다. 단계·작업의 API 연결 창에서는 검색을 유지한다.
- 서비스 관리 창을 없애고 목록 마지막에 ‘＋ 서비스 추가’ 행을 넣었다. 기존 서비스는 해당 줄에서 이름을 바꾸며, API가 없는 서비스도 관리자 목록에 표시한다. [표시와 편집 규칙](docs/mockups/ees-work/TASK.md#tool-services-20261208)

## 2026-12-07 · 두 작업이 같이 묻는 값이 사라지던 결함 수정(PR #163)

PR #162를 병합한 뒤 자동 리뷰가 지적한 결함을 확인해 고쳤다. 두 작업이 같은 입력값을 묻고 두 줄이 함께 펼쳐져 있을 때, 한 줄에 넣은 값이 다른 줄의 작업을 실행·판정하거나 `모두 실행`을 누르면 저장되지 않고 사라졌다(여러 줄을 함께 펼칠 수 있게 한 2판 구현이 만든 것). 넣는 즉시 다른 줄의 같은 값 칸에도 같은 값이 보이게 했다. 화면 코드 시험과 실제 브라우저 시험을 하나씩 새로 썼다. 개발 AI가 자동 리뷰가 끝나기 전에 병합한 것이 늦게 찾은 까닭이어서, 병합 전에 자동 리뷰를 확인한다는 규칙을 `AGENTS.md`에 넣었다. main `e201b7e`의 전체 검사와 프로그램 ZIP 확인, 적용 블록 준비도 이날 했다. 그 ZIP에는 이 결함이 들어 있어 전달하지 않았고, 사용자가 “PR 만들어서 병합해줘”라고 해 고친 것을 main에 넣은 뒤 전체 검사와 ZIP을 다시 만든다. [결함 기록](evals/figma-product-parity-20261111.md#stage-list-shared-value-20261207) · [적용 준비 기록](evals/no-run-mode-20261102.md#main-e201b7e-apply-prep-20261207)

## 2026-12-06 · 업무 쪽 절차 화면(목업 24번 4판) 제품 구현

4판을 본 사용자가 “4판으로 구현해줘”라고 했다. 업무 쪽 절차 화면의 단계 줄과 작업 줄에 실행 자리(도구·AI가 하는 일)와 사람 자리(판정·확정·작업 화면 열기)를 두고, 끝난 작업의 `다시 실행`·`판정 바꾸기`를 줄을 펼친 안에서 줄의 제자리로 옮겼다. 두 자리의 단추는 한 모양이고 지금 할 일만 파란 바탕이다. 절차를 이어 가는 진한 단추는 목록을 내려도 화면에 남는 목록 위 줄 한 곳이다(`시작` → `이어서 하기` → `끝내기`). 말은 `모두 실행`·`작업 화면 열기`·`기록`으로 하나씩이다. 바꾼 것은 업무 쪽 화면 코드·누름 처리·제품 CSS이고 서버와 저장 형식은 그대로다.

정한 까닭: 시안에 그린 것은 그린 대로 넣고 그리지 않은 것은 제품의 동작을 그대로 두었다. 그래서 작성한 도구(문서 조회) 카드는 두 자리를 쓰지 않는 카드로 남았고, 단계의 `모두 실행`은 서버가 돌리는 대로 실행한 적 없는 작업만 센다. 사람이 이미 판정한 작업의 `다시 실행`에 확인 단계를 넣지 않았다(새 기능이고 사용자가 정하지 않았다). 실제 프로그램에서 결함 둘을 찾아 고쳤다: 목록을 내린 채 `이어서 하기`를 누르면 펼쳐진 단계의 이름 줄이 목록 위 줄 뒤로 들어가는 것(시안에도 있다)과, 약 416px보다 좁은 창에서 사람 자리가 목록 밖으로 나가는 것(시안이 그리지 않은 폭)이다. 둘은 시안의 화면을 요소 단위로 견주는 대조로는 나오지 않아 브라우저 시험으로 남겼다. 목업과 다른 곳 여섯과 결정 필요는 [구현 계약](docs/mockups/ees-work/TASK.md#stage-list-implementation-20261206)에, 대조와 시험 결과는 [검증 기록](evals/figma-product-parity-20261111.md#stage-list-product-r4-20261206)에 있다.

2026-12-07 독립 검토 뒤: 이 구현이 만든 결함 둘을 고쳤다(EES에 보낸 요청이 가는 중인 작업의 두 자리가 모두 비던 것, 실행 실패 뒤 다시 실행할 수 없는 작업에 단추가 없던 것. 둘 다 4판을 넣기 전의 모습으로 되돌렸다: `작업 화면 열기`, 꺼진 `다시 실행`). 전부터 있던 것 넷도 고쳤다(`모두 실행` 뒤의 초점, 저장·실행 중인 `적합`·`목록 확정`의 꺼진 모습, `목록 확정` 자리에 오는 단추의 0.5초, 좁은 목록의 단계 줄 단추). 놓친 까닭은 단추 규칙을 도구 작업의 흔한 경우만 보고 쓴 것이고, 시안의 표본에 없는 작업 종류라 시안 대조로는 나오지 않았다. 검토가 남긴 물음 넷은 고치지 않고 결정 필요로 두었다([검증 기록](evals/figma-product-parity-20261111.md#stage-list-product-r4-20261206)).

## 2026-12-06 · 업무 쪽 절차 화면 목업 24번 4판(단추를 한 모양으로)

3판을 본 사용자가 테두리가 있는 단추와 없는 단추를 통일하면 좋겠다고 했다. 3판은 끝났고 다시 할 수 있는 일(`다시 실행`, `판정 바꾸기`)을 테두리 없는 파란 글자로 두어, 같은 단추가 상태에 따라 두 모양이었다. 모두 같은 테두리로 바꾼 그림을 본 사용자는 구분이 안 간다고 했고, 끝난 줄의 단추를 펼쳤을 때만 보이는 안보다 `다시 실행`이 늘 보이는 쪽을 골랐으며, 모두 테두리로 두고 지금 할 일만 파란 바탕으로 한 그림을 보고 4판으로 그리라고 했다. [목업 24번 4판](docs/mockups/ees-work/design-mock-24-stage-list.html)은 두 자리의 단추를 한 모양(테두리, 모서리 6px, 높이 32px, 굵기 500)으로 두고 바탕으로만 구분한다: 지금 할 일은 파란 바탕, 끝났고 다시 할 수 있는 일은 흰 바탕, 실행 중은 꺼진 모습. 제품 코드는 바꾸지 않았다(제품은 2판이다).

정한 까닭: 모양을 상태에 따라 바꾸면 같은 일이 다른 것으로 보이고, 모양을 다 같게만 하면 어느 줄이 내 차례인지 단추에서 읽히지 않는다. 그래서 모양은 고정하고 세기 하나(바탕)만 바꿨다. 사용자가 고른 그림의 파란 바탕은 펼친 줄의 바탕과 같아 그 위에서 보이지 않았으므로 한 단계 짙게 했다. 파란 바탕 단추는 제품에 없던 모습이어서 치르는 값으로 적었다. 검사는 5,344개이고 단추의 실제 모양을 재는 검사를 더했다([검수 기록](evals/figma-product-parity-20261111.md#stage-list-mock-r4-20261206)). 이 기준(같은 종류의 단추는 모양을 바꾸지 않고 세기로 구분한다)을 `AGENTS.md`에 더했다.

## 2026-12-06 · 업무 쪽 절차 화면 목업 24번 3판(같은 일은 같은 자리에)과 화면 규칙

2판을 제품에 넣은 뒤 정렬을 다시 검토해 달라는 요청에 개발 AI는 줄의 선을 재어 답했고, 사용자는 기준이 그것이 아니라 “같은 작업 종류들의 버튼들이면 버튼들이 위치가 동일해야” 한다는 것이라고 했다. 2판은 줄에 단추 자리가 하나여서 같은 일(`다시 실행`, 판정 바꾸기, 작업 화면으로 가기)이 상태에 따라 줄과 펼친 안을 오갔다. 사용자가 “3판 시안으로 진행해줘”라고 해 [목업 24번 3판](docs/mockups/ees-work/design-mock-24-stage-list.html)을 만들었다. 줄에 실행 자리(도구·AI가 하는 일)와 사람 자리(판정·확정·작업 화면 열기)를 두고, 끝난 일은 제자리에 옅게 남기며, 절차를 이어 가는 단추는 화면에 남는 목록 위 줄 한 곳(`시작` → `이어서 하기` → `끝내기`)에 모았다. 말도 하나씩으로 했다(`작업 화면 열기`, `기록`, `모두 실행`). 제품 코드는 바꾸지 않았다(제품은 2판이다).

정한 까닭: 자리를 ‘누가 하는 일인가’로 나누면 작업 종류 여덟 가지가 모두 같은 두 자리 안에 놓이고, 한 줄에 둘이 함께 있어도(도구 결과를 사람이 판정) 서로 밀어내지 않는다. 독립 검토가 짚은 꼭 고칠 것 여섯 가운데 넷을 고치고 하나는 일부 고쳤으며, 끝난 도구 작업의 `다시 실행`이 사람의 판정을 묻지 않고 지우는 것은 확인 단계를 새로 만들지 않고 사용자 결정으로 남겼다. 치르는 값(이름 칸이 120px 좁아짐, 끝난 줄의 글자가 늘어남)과 결정 필요 열세 가지는 [설계 기록](docs/mockups/ees-work/TASK.md#stage-list-20261206)에, 검사 4,211개와 검토 처리는 [검수 기록](evals/figma-product-parity-20261111.md#stage-list-mock-20261206)에 있다. 이 일에서 나온 기준(같은 일은 어디서나 같은 자리·같은 모양·같은 말, 선이 맞는 것만으로 정렬 검수를 마치지 않는다)을 `AGENTS.md`에 넣었다.

## 2026-12-01 · 업무 쪽 절차 화면(목업 24번 2판) 제품 구현

2판을 본 사용자가 “2판으로 구현해줘”라고 해 제품에 넣었다. 절차의 단계 목록 화면과 단계 화면을 한 화면으로 합쳤다(`workRunTreeHTML`). 단계가 차례로 놓이고 펼친 단계 아래에 그 단계의 작업이 보이며, 모든 줄의 오른쪽이 상태·단추 하나·펼치기 세 자리다. 끝난 작업의 `다시 실행`·`판정 바꾸기`·기록은 줄을 펼친 안으로 옮겼고, 진한 단추는 ‘시작’과 ‘끝내기’만 남겼다. 단계를 다 하면 `다음 단계`가 나오며 저절로 접히거나 넘어가지 않는다. 작업 없는 단계가 있으면 ‘시작’이 꺼지고 까닭을 말한다. 서버와 저장 형식은 그대로다.

정한 까닭과 다른 곳: 시안에 그리지 않은 것(확인 항목, 값 입력, 작성한 도구 카드, 자기 화면에서 하는 작업)은 지금 제품의 동작을 두었고, 그 줄들이 세 자리 안에서 어디에 놓이는지는 구현하며 정했다(열네 가지). 시안과 다른 곳이 셋 있다(펼친 줄의 `판정 기록`·`판정 근거` 단추, 시작 전의 꺼진 ⋯, 실패 직후의 제품 오류 줄). 사용자가 받아들인 것이 아니어서 [구현 계약](docs/mockups/ees-work/TASK.md#stage-list-implementation-20261201)에 결정 필요로 남겼다. ‘시험해 보기’의 작업 줄은 시안이 없어 바꾸지 않았다. 예전 두 화면을 전제로 한 시험은 새 흐름으로 고쳤고, 시험을 옮기는 과정에서 드러난 결함 여섯을 고쳤다. [검증 기록](evals/figma-product-parity-20261111.md#stage-list-product-20261201)

## 2026-11-30 · 업무 쪽 절차 화면 목업 24번(2판: 단계와 작업을 한 화면에)

사용자가 단계들을 한 번에 보여 주는 화면이 작업 목록에 비해 너무 단순하다고 했다. 1판(두 화면을 두고 단계 목록을 작업 목록과 같은 부품으로, 커밋 `254b88d`)을 본 뒤에는 단계와 작업이 너무 똑같이 생겼다, 트리로 한 화면에 합치면 어떠냐, 줄마다 단추·상태·근거가 들쭉날쭉하다고 했고, 여러 관점에서 개선해 가장 괜찮은 하나의 목업으로만 보여 달라고 했다. [목업 24번 2판](docs/mockups/ees-work/design-mock-24-stage-list.html)을 만들었다. 한 화면에 단계가 차례로 놓이고 펼친 단계 아래에 작업이 들여쓰여 보이며, 단계는 급으로 구분하고(번호와 이름의 크기), 모든 줄의 오른쪽이 상태·할 일 단추 하나·펼치기 세 자리로 맞는다. 제품은 바꾸지 않았다.

정한 까닭: 작업이 단계 안에 들어가면 급이 모양을 꾸미지 않아도 보이고 화면을 오갈 일이 없어진다. 1판의 검토 넷은 제자리 펼침을 버렸지만 그들이 본 것은 모든 단계를 펼칠 수 있는 안이었다. 독립 검토가 잡은 위험(저절로 접히며 다음 단계의 단추가 같은 자리로 올라옴) 때문에, 작업을 처리해도 아무것도 저절로 접히거나 넘어가지 않게 했다. 1판보다 구현 비용이 크고 확인 항목·값 입력이 있는 작업은 그리지 않았다는 것을 포함해, 치르는 값과 결정 필요 열 가지는 [설계 기록](docs/mockups/ees-work/TASK.md#stage-list-20261130)에 적었다. [검증과 검토 처리](evals/figma-product-parity-20261111.md#stage-list-mock-20261130)
## 2026-11-30 · 프로젝트 목표를 다섯 가지로 다시 정함

사용자가 프로젝트의 핵심 역할을 다섯 가지로 제시하고 “좀 더 목표를 다듬고 반영하자”라고 해, 2026-09-07의 여섯 목표를 [다섯 목표](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/README.md#프로젝트-목표)로 바꿨다: 워크플로우 등록·관리, API 호출과 결과 받기, 워크플로우를 API로 제공(다른 에이전트가 찾고 실행을 요청), 사람이 직접 실행하며 확인(시험과 실제 수행), 진행 현황 관리·모니터링(최상위 관리자가 공장·시스템별로 봄, 일정 관리 포함). 대화·AI, 문서 조회, 공통 정책은 목표가 아니라 수단과 전제로 두었다.

목표 3과 5는 방향만 정했고 구현을 승인한 것이 아니다. 권한·사람 확인 단계·진행을 세는 법 등 일곱 가지는 아직 정하지 않았다. ‘확정은 사람이 한다’와 서비스 주소·인증값을 서버 설정에 두는 경계는 그대로다. 문서만 바꿨다. [경위와 이전 목표와의 대응](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#five-project-goals-20261130) · [목표별 현재 위치](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/docs/STATUS.md#목표별-구현-현황)

## 2026-11-27 · 도구 작업 줄 단순화(목업 23번 3판) 제품 구현

3판을 본 사용자가 “응 확인했어 이대로 구현하고 사내배포 해보자”라고 해 제품에 넣었다. 어떤 절차든 편집 화면으로 바로 열린다(작업이 모두 도구인 절차를 요약 화면으로 먼저 열던 분기와 ⋯ 메뉴의 ‘절차 편집 / 도구 연결 보기’를 없앴다). 이름·분류·목적 칸은 한 줄로 접혀 열리고 ‘절차 정보 수정’으로 펼친다. 작업 줄은 이름과 수행 방식 한 줄이며 손볼 작업에는 표시가 붙고 단계 줄에 `손볼 작업 N개`가 보인다. 작업 화면의 ‘연결된 도구’ 카드가 입력과 받는 결과를 바로 보이고 주소와 결과 예시는 ‘상세 보기’에 둔다. 서버와 저장 형식은 그대로다.

시안에 없어 구현하며 정한 것(접힌 한 줄은 저장 전의 값을 보인다, 이름을 비우고 저장하면 칸을 펼쳐 알린다, 예전 방식으로 연결한 작업의 줄에는 ‘도구 연결’ 단추가 남는다 등 열여섯 가지)과 알면서 그대로 둔 것(도구가 내려갔거나 권한이 없는 경우에는 손볼 표시가 없다)은 [구현 계약](docs/mockups/ees-work/TASK.md#tool-job-list-implementation-20261127)에 적었다. 요약 화면을 전제로 한 시험은 새 흐름으로 고쳤다. [검증 기록](evals/figma-product-parity-20261111.md#tool-job-list-product-20261127)

## 2026-11-26 · 도구 작업 줄 단순화 비교 목업 23번과 작업 규칙

사용자가 워크스페이스에서 단계·작업 추가가 안 보인다고 물었고, 원인(작업이 모두 도구인 절차가 요약 화면으로 먼저 열림)을 들은 뒤 편집하는 곳에 그런 화면이 왜 또 있느냐, 작업 한 줄에 보이는 것이 너무 많다고 했다. “응 비교 시안으로 만들어줘”에 따라 [목업 23번](docs/mockups/ees-work/design-mock-23-tool-job-list.html)을 만들었다. 요약 화면 없이 편집 화면이 바로 열리고, 작업 한 줄은 이름과 지금 쓰는 한 줄이며, 입력·받는 결과·주소는 작업 화면의 ‘상세 보기’로 간다. 손볼 작업의 표시와 앞 작업의 결과를 받는다는 것은 줄에 남긴다. 제품은 바꾸지 않았다.

1판을 본 사용자가 “절차 편집이 따로 있는게 나을거같기도”라고 해, 모든 절차가 보는 화면으로 열리고 제목 줄의 ‘편집’ 단추로 들어가는 ‘보기 먼저’ 안을 2판에 셋째 쪽으로 더했다. 어느 쪽으로 할지는 그때 정해지지 않았다.

2판을 네 관점으로 검토한 합의를 들은 사용자가 “합의대로 3판 그려줘.”라고 해 3판을 그렸다(2026-11-27). ‘보기 먼저’ 쪽을 빼고, 이름·분류·목적 칸을 한 줄로 접고, 작업 화면의 카드에서 입력과 받는 결과를 바로 보이고, 닫힌 단계 줄에 손볼 작업 수를 표시한다. 정할 것 둘(칸 접기, 입력·결과의 자리)은 시안 위쪽 단추로 견준다. 독립 검토가 짚은 결함을 고친 뒤 전달했다.

작업 규칙(AGENTS.md)에 넣은 것: 처음 보이는 화면은 단순하게 두고 상세는 한 번 더 눌러 보이게 한다(손을 봐야 하는 상태와 그때 할 일은 숨기지 않는다). 편집으로 가는 길을 메뉴 안에 숨기지 않는다. 절차는 편집 화면으로 바로 열고 덜 보이게 할 것은 같은 화면 안에서 접는다(시안의 방향이며 제품에는 구현할 판이 지정된 뒤에 넣는다). [기록](docs/mockups/ees-work/TASK.md#tool-job-list-20261126)

## 2026-11-26 · 화면 다듬기(목업 22번 1판) 제품 구현 (main에 넣음)

목업 22번 1판을 본 사용자가 “권장대로 진행해줘.”라고 해 제품 CSS에 넣었다. 먹색·선·바탕 값과 키보드 초점 색, 탭의 밑줄 색은 제품 전체에서 바뀐다. 작성 화면(업무 내용), 업무 단계 화면과 ‘시험해 보기’의 작업 줄, 처음 화면, 왼쪽 메뉴는 시안의 글자 단계·간격·배치가 된다. 업무 절차 목록, 작업 편집, 도구, 창 같은 설계하지 않은 화면은 크기·배치가 그대로다. 화면 코드·서버·저장 형식은 바꾸지 않았다.

시안과 다르게 한 것: 목록 모서리를 잘라 내지 않는다(줄의 ⋯ 메뉴가 잘렸다), 아이콘은 그림 그대로 제 크기로 둔다, ‘고른 곳’ 바탕의 전체 값은 바꾸지 않는다, 글자색 가운데 단계는 새 이름으로 넣는다. 공통 탭 기준(큰 탭 간격 28px·높이 44px, 밑줄 강조색)과 값을 고정해 둔 시험 다섯 묶음의 기대값을 시안 값으로 고쳤다. [구현 계약](docs/mockups/ees-work/TASK.md#visual-polish-implementation-20261126) · [검증](evals/figma-product-parity-20261111.md#visual-polish-product-20261126)

## 2026-11-26 · 화면 다듬기 비교 목업 22번

사용자가 화면을 전체적으로 더 고급스럽게 다듬는 방향을 물었고 “응 비교 목업부터 만들어줘”라고 했다. 작성 화면·업무 단계 화면·처음 화면을 ‘지금’과 ‘다듬은 뒤’로 나란히 보는 [목업 22번 1판](docs/mockups/ees-work/design-mock-22-visual-polish.html)을 만들었다. 글자 5단계, 글자색 3단계, 강조색 하나, 단추 크기 두 가지, 초점 표시 한 가지로 값을 정리했고 글꼴·구조·흐름은 그대로다. 제품은 바꾸지 않았다. [기준 값과 결정 필요](docs/mockups/ees-work/TASK.md#visual-polish-20261126)

## 2026-11-25 · Windows에서만 실패하던 시험 코드 두 곳

PR #156을 넣은 main의 전체 검사가 Windows에서 실패했다. 작성 화면 계약 시험이 node에 넘기던 스크립트가 Windows 명령줄 한도(32,767자)를 넘었고, 시험 저장 확인 시험 하나가 DB 연결을 닫지 않아 임시 폴더를 지우지 못했다. 스크립트는 표준 입력으로 넘기고 연결은 닫는다. 제품 코드는 그대로다. [기록](evals/no-run-mode-20261102.md#main-bb55e36-full-check-failure-20261125)

## 2026-11-25 · 작성 화면을 PR #156 기준으로 (main에 넣음)

사용자가 지금 main과 PR #156의 화면을 나란히 본 뒤 “156이내가 더 다듬은 버전이 맞아”, “156 기준으로 하자”라고 했다. PR #156 브랜치에 main을 병합하면서, 같은 날 main에 들어간 PR #154(바로 편집·실행 파라미터·판정 선택지)와 PR #155(작업부터 적기·단계로 묶기)의 제품 코드·시험·안내를 #156 것으로 되돌렸다. 두 PR의 기록과 시안 파일은 남긴다. 그 내용은 main 커밋 `a3b3a5b`에 그대로 있다. [결정과 빠지는 것](docs/mockups/ees-work/TASK.md#pr156-basis-20261125)

PR 자동 리뷰가 네 번에 걸쳐 짚은 여덟 건 가운데 여섯을 고쳤다. 저장하거나 게시하는 동안 열려 있는 작업 이름 칸에 적은 이름이 사라지거나 막히지 않고, 편집 권한이 없는 사람도 ‘판정 단어’ 탭에서 작업을 골라 볼 수 있고, 실행 준비 창이 처음부터 비어 있는 필수 값 때문에 멈추지 않고, 글자를 조합해 적는 도중의 Esc가 이름 칸을 닫지 않고, API를 부르는 동안 입력값이 형식만 다른 값으로 바뀌면 그 결과를 쓰지 않는다. 같은 종류로 #154·#155와 함께 빠진 작은 수정 셋도 한 번에 찾아 옮겼다(읽기 전용의 ‘삭제’ 단추, 내용 확인에서 연 작업의 단계 펼치기, 실행 준비 창의 입력 오류).

남은 결정을 보고하자 사용자가 “너 판단대로 하고 머지해. 사내배포하고 확인해볼거니까”라고 했다. 개발 AI가 정한 것: ‘시작할 때 물어볼 것’의 값 추가 창에서 저장 범위 고르기를 없앴다(늘 이번 진행 건). 시스템 단위 절차의 도구 연결 창에서는 ‘현재 업무의 공장’ 출처를 보이지 않는다. 단계가 없는 절차의 빈 테두리를 없앴다. #154가 들어간 main으로 저장한 실행 파라미터 연결 자료는 지원하지 않는다. 이 PR을 main에 넣는다. 사내 적용은 사용자가 한다.

## 2026-11-25 · 바로 편집·실행 파라미터(PR #154)와 작업 연속 추가·단계로 묶기(PR #155)를 main에 넣음

사용자가 “권장한 순서대로 #154, #155를 main에 병합해줘”라고 해 #154, #155 순서로 main에 넣는다. 사내 적용은 하지 않았다. 결정 필요 둘은 정하지 않은 채 남는다. 실행 파라미터에 연결한 작업은 시험해 보기에 값을 넣을 칸이 없고, 목록 아래 ‘작업 추가’는 바닥의 주 단추와 함께 진하게 보인다. PR #156은 이 병합으로 main과 다시 충돌한다. [현재 상태](docs/STATUS.md)

## 2026-11-24 · 업무 분류·작업 연속 추가(PR #156)를 새 main에 맞춤

사용자 요청(“열린 PR들도 새 main에 맞춰서 정리해줘”)으로 main `80493e3`(게시 전에 시험해 보기)을 PR #156 브랜치에 병합했다. 이 PR의 변경(이름 옆 업무 분류, 단계 안에서 작업 이어서 추가)은 그대로이고, 저장·게시와 윗 탭은 main 그대로다. PR #154·#155와는 작성 화면의 같은 곳을 고쳐 서로 충돌하므로, 먼저 main에 들어가는 쪽에 나머지를 다시 맞춰야 한다. [맞춘 곳](docs/mockups/ees-work/TASK.md#pr156-main-alignment-20261124)

## 2026-11-24 · 업무 분류 선택과 단계 안의 작업 연속 추가

새 업무 절차와 **업무 내용**에서 이름 옆에 **업무 분류**를 표시한다. 단계 안에서 작업을 추가하면 새 작업이 목록에 나타나고 다음 작업 이름 칸에 초점이 간다. 작업 이름을 누르면 상세를 연다. [시안과 화면 계약](docs/mockups/ees-work/TASK.md#procedure-category-and-repeat-20261124)

## 2026-11-24 · 작업 연속 추가·단계로 묶기(PR #155)를 맞춘 PR #154 위로 올림

사용자 요청(“열린 PR들도 새 main에 맞춰서 정리해줘”)으로, 새 main에 맞춘 PR #154 브랜치를 PR #155 브랜치에 병합했다. 저장·게시와 윗 탭은 맞춘 #154와 같다(바닥 ‘저장’·‘게시’, 업무 내용 · 시험해 보기 · 게시 기록). 적고 아직 추가하지 않은 작업 이름은 ‘저장’뿐 아니라 ‘게시’와 ‘시험해 보기’에 들어갈 때도 먼저 목록에 넣고 저장한다. [맞춘 곳](docs/mockups/ees-work/TASK.md#pr155-main-alignment-20261124)

## 2026-11-24 · 업무 절차 작업을 목록에서 연속 추가

**업무 내용**에서 작업을 추가하면 목록에 새 작업이 나타나고 다음 작업의 입력칸에 초점이 간다. 새 절차에서는 작업부터 적고 필요한 작업을 단계로 묶는다. 이미 있는 단계에도 그 자리에서 작업을 이어서 추가한다. 작업 이름을 누르면 상세 설정이 열린다. [시안과 화면 계약](docs/mockups/ees-work/TASK.md#procedure-task-list-20261124)

## 2026-11-24 · 실행 파라미터·바로 편집(PR #154)을 새 main에 맞춤

사용자 요청(“열린 PR들도 새 main에 맞춰서 정리해줘”)으로 main `80493e3`(게시 전에 시험해 보기)을 PR #154 브랜치에 병합했다. 저장·게시는 main 방식(바닥 ‘저장’·‘게시’, ⋯ 안 ‘게시 내림’)이고, 윗 탭은 **업무 내용 · 시험해 보기 · 게시 기록**이다. 판정 단어 탭은 이 PR대로 작업 상세의 **판정 선택지**로 간다. 실행 파라미터를 쓰는 작업은 시험해 보기에 값을 넣을 칸이 없어 시험에서 실행되지 않는다(결정 필요). [맞춘 곳과 한계](docs/mockups/ees-work/TASK.md#pr154-main-alignment-20261124)

## 2026-11-24 · 회차 공통 입력과 작업별 판정 설정

공통으로 쓸 값을 **실행 파라미터**에 등록하고 작업의 API 입력을 연결한다. 회차 시작 때 한 번 받은 값은 연결한 작업에서 확인할 수 있다. 작업별 입력, 현재 공장·시스템과 확정한 선행 결과도 출처에 따라 연결한다. 항목별 판정 설정은 해당 작업 상세에서 연다. [시안과 화면 계약](docs/mockups/ees-work/TASK.md#procedure-execution-parameters-20261124)

## 2026-11-24 · 업무 절차의 단계·작업 추가를 제목 옆으로

워크스페이스에서 일반 절차와 API 절차를 같은 **업무 내용** 화면으로 연다. 편집 권한이 있는 담당자는 제목 옆에서 단계와 작업을 추가하고, API 정보와 연결 동작은 해당 작업에서 확인한다. [사용자가 지정한 시안과 화면 계약](docs/mockups/ees-work/TASK.md#unified-procedure-editor-20261124)

## 2026-11-24 · 게시 전에 시험해 보기(목업 21번 2판 구현)

사용자 지시(“권장안대로 진행해줘”)로 목업 21번 2판을 제품에 구현했다. 결정 필요 열한 가지는 권장안대로 했고, 결정 11(연결 설정 화면으로 가는 단추)은 제품 안에 열 곳이 없어 ‘운영자가 Workflow 서버에서 연결을 설정해야 해요.’ 안내로 했다.

- 작성 화면: 제목 옆 ‘게시 상태’ 선택칸을 ‘미게시’·‘게시’ 표시로 바꿨다. 바닥은 ‘저장’(초안만)과 ‘게시’이고 주 단추는 한 번에 하나다. ‘게시 내림’은 ⋯ 안에 있다. 게시된 절차를 저장만 하면 제목 아래에 ‘게시 안 한 변경 있음’이 붙는다. 2026-11-06의 ‘저장하면 새 판 게시’를 대체한다.
- ‘시험해 보기’ 탭: 저장한 내용을 게시하지 않고 업무 화면의 작업 줄로 해 본다. 시험은 연 브라우저 창의 것이다(창마다 무작위 열쇠, 서버는 해시만 저장). 실행 기록·하던 일·지난 결과·대화·예약에 들어가지 않고 실제 업무와 서로 막지 않는다. 도구 작업은 실제로 실행하고 EES 변경 요청은 서버에서 막는다. 줄마다 ‘고치기’, 바뀐 작업의 ‘바뀜’, ‘모두 적합’, 줄 아래 실패(연결 안 됨·열 수 없음)를 더했다. 손대지 않은 지 24시간 지난 시험은 지운다.
- 저장 형식: 시험은 `work_runs`의 한 줄(`mode='try'`, 상태 취소, 판 0)이다. 표 구조와 저장소 표지(2)는 그대로다. 시험만 지울 수 있게 지우기 막는 트리거 셋을 새 이름으로 바꿨다. 실제 업무 시작은 초안 저장 번호 대신 게시된 판 번호로 확인한다.
- 이전 프로그램 호환: 되돌리면 남은 시험이 실행 기록의 취소 건으로 보이고, 그 시스템을 볼 수 있는 사람이면 그 안의 초안 작업 이름·결과를 볼 수 있다. [호환 범위](docs/mockups/ees-work/TASK.md#try-before-publish-implementation-20261124).
- 독립 검토 두 갈래가 찾은 결함(서버 6건, 화면 7건) 가운데 고친 것과 기록만 한 것은 [검증 기록](evals/figma-product-parity-20261111.md#try-before-publish-product-20261124)에 있다.
- 사용자가 목업과 다른 곳을 받아들이고 main 병합을 요청했다(PR #157). 사내 적용은 하지 않았다. 같은 날 열린 PR #154~#156과 같은 파일이 겹쳐, 그 PR들은 새 main에 맞춰야 한다.

## 2026-11-23 · 목업 20번 구현을 작업 브랜치 끝에서 뺌

사용자가 목업 21번(게시 전에 시험해 보기)의 결정 필요 열한 가지를 권장안대로 정하고 진행하라고 했다. 21번은 사내 판(main `e494605`)의 화면을 옮겨 그렸다. 그래서 보류 중인 목업 20번 구현(처음 화면·할 일 화면·질문형 줄·가이드 문서 주소) 위에서는 목업과 같게 만들 수 없다. 작업 브랜치의 제품 코드·시험·명세 22개 파일을 main 상태로 되돌렸다. 20번 구현은 커밋 `47f0895`에 남아 있고, 기록과 AGENTS.md의 두 규칙은 그대로 둔다.

## 2026-11-20 · 게시 전에 시험해 보기 · 검토 목업 21번 2판

공용 계정 진단 뒤 사용자가 시험하는 방식을 물었고, 바꾸는 방법 셋 가운데 “크게 가는 쪽”의 목업을 요청했다. 업무 절차를 게시하지 않고 작성 화면의 ‘시험해 보기’ 탭에서 해 본다. 시험은 연 브라우저 창의 것이라 같은 공용 계정의 다른 사람과 섞이지 않고, 팀의 업무 목록에는 ‘게시’한 판만 오른다. ‘저장’과 ‘게시’를 나눠 게시된 절차를 고쳐 저장해도 팀에 바로 가지 않게 했다. 줄마다 ‘고치기’, 고친 뒤 새 저장본으로 처음부터(바뀐 작업에 ‘바뀜’), 실패는 그 줄 아래에 둔다. 작성 화면과 작업 줄은 사내 판(`e494605`)이 실제로 그린 HTML을 옮겼다. 1판(`ffb9530`)을 독립 검토 셋이 따로 보고 낸 45건을 고쳐 2판으로 냈고, 브라우저 검사 356/356이다. 2판을 다시 독립 검토하지는 않았다. 제품 UI·서버·저장 형식은 바꾸지 않았다. 결정 필요 열한 가지와 구현할 때 바뀌는 서버·저장 규칙은 [작업 기록](docs/mockups/ees-work/TASK.md#try-before-publish-20261120)에 있다.

## 2026-11-20 · 공용 계정으로 여럿이 업무 절차 만들기(②) 진단 · 목업 20번 구현 보류

사용자가 지금 가장 급한 것은 시스템 공용 계정을 여럿이 함께 쓰며 시스템별 업무 절차를 만드는 것이라고 했다. 그래서 목업 20번 구현은 작업 브랜치에 두고 main 반영과 사내 적용을 보류했다. 같은 계정 두 브라우저로 사내 판과 브랜치 판을 따라가 진단했다. 각자 다른 절차는 서로 막지 않는다. 같은 절차를 함께 시험하거나 고칠 때, 그리고 계정 하나에 저장되는 화면 상태에서 막히는 곳이 나왔다. 제품 코드는 바꾸지 않았다. [기록](evals/figma-product-parity-20261111.md#shared-account-20261120)

## 2026-11-20 · 처음 들어와서 가이드를 끝내기까지(목업 20번 1판 구현)

사용자 지시(“권장대로 진행해줘. 사용자 관점 e2e로 흐름설계하는거 괜찮은거같아.”)로 목업 20번 1판을 제품에 구현했다. 업무의 처음 화면은 게시된 업무 목록(목적 한 줄, 하던 정도나 지난 결과, ‘시작’·‘이어서 하기’)이다. 단계가 하나인 절차는 개요 없이 할 일 화면으로 열리고, 탭·상태 숫자 대신 ⋯ 메뉴(실행 기록·판정 기준·진행 상세)를 둔다. API로 찾아 사람이 확인하는 작업은 판정 단어 대신 질문으로 답한다(“이 결과가 맞나요? 맞아요·아니에요”, “이 목록으로 할까요? 네”). 칸 옆에 ‘찾기’, 끝난 줄에는 찾은 것, 흐름 끝에 ‘다 했어요 · 끝내기’, 연결 안 됨·열 수 없음은 그 할 일 아래에 보인다.

기본 가이드는 Confluence 문서 주소(또는 번호)를 받는다. 입력 정의에 `accepts: "confluence_page"`가 늘었고 서버가 저장할 때 검사하고 API를 부를 때 번호로 바꾼다. 가이드 문구를 바꿨고(새 설치는 처음부터), 설치 뒤 고치지 않은 가이드는 서버 시작 때 한 번 게시 버전 2로 바뀐다. 진행 중인 회차는 이전 버전을 쓴다. DB 구조는 그대로다. 작업 기준에 ‘사용자 관점의 처음부터 끝까지 흐름으로 설계·검증’을 더했다(AGENTS.md).

## 2026-11-20 · 처음 들어와서 가이드를 끝내기까지 · 검토 목업 20번 1판

사내 적용(main `e494605`) 뒤 사용자가 화면이 여전히 초심자(처음 쓰는 사람, 코딩을 모르는 시스템 담당자·관리자)에게 직관적이지 않다고 했다. 개발 AI가 원인으로 화면이 할 일 대신 시스템 구조를 보여 주는 것, 조회에도 판정을 시키는 것, 낯선 말, 페이지 ID 요구, 한 곳씩만 고쳐 온 것을 짚었고, 사용자가 처음 들어와서 가이드를 끝내기까지를 한 흐름으로 설계하자고 했다. 목업은 업무 목록(목적·시작)으로 시작해, 단계가 하나면 바로 할 일 화면으로 가고, 문서 주소를 넣어 찾고, “이 문서가 맞나요?”·“이 목록으로 할까요?”로 확인하고, 흐름 끝의 ‘다 했어요 · 끝내기’로 마친다. 제품은 바꾸지 않았다. [화면·규칙·결정 필요](docs/mockups/ees-work/TASK.md#first-guide-20261120)

## 2026-11-19 · 값을 묻는 작업: 시작 창 대신 작업 아래에서 묻기(목업 19번 3판 구현)

사용자 지시(“권장대로 진행해줘”, 개발 AI가 3판 구현으로 읽음)로 목업 19번 3판을 제품에 구현했다. 작업이 묻는 값은 ‘실행 준비’ 창이 아니라 단계 화면의 그 작업 아래 ‘입력’에서 묻는다. 줄의 ‘실행’ 한 번(또는 칸에서 Enter)에 회차 시작·값 저장·실행이 되고, 값이 없거나 서버가 거절하면 그 칸에 표시한다. API로 조회한 값은 그 아래 ‘결과’에 나온다. 확인하면 닫히고 다음 작업이 열리며, 앞 작업의 값을 받는 작업은 받기 전까지 ‘대기’다. 목록은 줄에서 확정하고, 작업 화면으로는 ‘자세히’로 간다. 한 번도 실행하지 않은 작업은 ‘다시 검토 필요’ 대신 원래 상태로 보인다.

절차 전체에 적어 둔 물음, 도구에서 선택지를 읽어 오는 값, 공용 도구의 입력 폼은 지금처럼 시작 창에서 묻는다. 값이 없는 작업의 줄은 바뀌지 않았다. 입력 정의에 `example`(빈 칸에 보이는 짧은 예시)이 늘었고 DB 구조는 그대로다. 기본 가이드에 예시를 넣었지만 이미 설치된 곳의 가이드는 바뀌지 않는다. 목업과 다르게 구현한 곳 일곱 가지는 사용자가 아직 받아들이지 않았다.

실행 흐름을 바꾼 변경이어서 구현 커밋을 독립 검토에 맡겼고 결함 여덟 건을 고쳤다. 이미 열린 다른 회차에서 작업이 실행될 수 있었고, 확인 항목을 체크할 때 줄 아래의 값이 저장되지 않았고, 답한 작업의 값을 고친 뒤 같은 판정이 무시됐고, 누르지 않은 작업의 값까지 저장됐고, 시작 전에 넣은 값이 공장을 따라갔다. 건마다 회귀 시험을 더했다. 그 수정도 다시 검토받아, 저장할 동작이 없는 줄(모두 체크한 확인 항목 등)의 칸을 잠그고, 다른 사람의 답과 같은 판정도 값을 고쳤으면 다시 보내고, 단계에 속하지 않은 작업의 값은 시작 창에서 묻게 했다. PR의 자동 리뷰가 찾은 두 건도 고쳤다: 실행한 도구 작업의 값을 바꾼 뒤 목록 확정·판정을 누르면 이전 결과를 확정하던 것(이제 값만 저장하고 다시 실행하게 함), 다른 사람이 그사이 저장한 값을 알리지 않고 덮어쓰던 것(이제 멈추고 그 값을 보임). 사용자가 main 반영과 사내 적용을 정해 [PR #153](https://github.com/knadalkim-a11y/team-agent-poc/pull/153)으로 넣는다. [구현한 것·다른 곳](docs/mockups/ees-work/TASK.md#ask-in-row-20261119), [확인과 처음 실패한 것](evals/figma-product-parity-20261111.md#ask-in-row-product-20261119), [현재 상태](docs/STATUS.md)

## 2026-11-19 · 값을 묻는 작업 검토 목업 19번 1판~3판

사내에서 기본 가이드를 써 본 사용자가 ‘실행 준비’ 창이 직관적이지 않고 묻는 페이지 ID가 무엇인지 알 수 없다고 했다. 사용자가 고른 방향(창을 없애고 작업 줄에서 묻기)으로 1판을 만들었고, 사용자 의견에 따라 두 번 고쳤다. 2판은 작업을 누르면 그 아래로 펼쳐지는 구조다. 3판은 작업 줄을 지금 제품 그대로 두고, 그 아래에 제품이 ‘판정 근거’에 쓰는 흰 영역 모양으로 ‘입력’(넣는 값)과 ‘결과’(돌아온 값)만 펼친다. 값을 넣어야 하는 작업은 처음부터 펼쳐져 있다. 제품 UI·서버·저장 형식은 바꾸지 않았다. [목업과 규칙](docs/mockups/ees-work/TASK.md#ask-in-row-20261119), [지금 제품에서 확인한 것](evals/figma-product-parity-20261111.md#first-user-usability-20261118)

## 2026-11-19 · 첫 사용자 흐름·확인 항목을 main에 넣고 사내 적용 준비

사용자가 지난 사내 적용(main `8866719`)이 성공했다고 알리고, 이번 구현을 main에 넣어 새로 사내 적용을 준비하라고 정했다. [PR #152](https://github.com/knadalkim-a11y/team-agent-poc/pull/152)로 첫 사용자 보완 여섯 가지, 첫 사용자 흐름, 확인 항목을 main에 넣는다. 되돌릴 때를 대비해 새 프로그램이 쓴 자료를 이전 프로그램의 서버 코드로 열어 읽기·저장·확인·끝내기가 되는 것을 확인했다. PR의 자동 리뷰가 찾은 결함도 고쳤다: 항목을 모두 체크한 뒤 그 작업의 입력값이 바뀌면 체크 칸이 다시 나오지 않아 회차를 끝낼 수 없었다. [현재 상태](docs/STATUS.md), [결함 기록](evals/figma-product-parity-20261111.md#first-user-usability-20261118)

## 2026-11-18 · 확인 항목(작업에 점검 항목 적기, 업무 화면에서 하나씩 체크)

사용자 지시(“권장대로 진행해줘”)로 목업 2판의 확인 항목을 이어서 구현했다. 사람이 확인하는 작업의 확인 방식을 ‘한 번에 확인 / 항목마다 체크’ 둘 중에 고르고, ‘항목마다 체크’를 고르면 그 자리에서 항목을 한 줄씩 적는다. 업무 화면에서는 시작한 뒤 작업 줄 아래의 항목을 하나씩 체크하고, 모두 체크하면 그 작업이 완료된다. 체크한 줄에는 시각과 사람이 남는다.

항목은 절차 정의의 그 작업에 `confirmation_items`로 저장하고, 체크는 지금의 판정 기록에 항목마다 한 건씩 남긴다. DB 구조는 바꾸지 않았다. 항목이 없는 기존 작업은 지금처럼 한 번에 확인한다. 항목에는 ‘미흡’이 없고 체크는 되돌릴 수 없으며, 체크하지 못한 항목이 있으면 끝내기가 나오지 않는다(종료 규칙은 사용자 지시로 그대로 두었다). [구현 기록과 한계](docs/mockups/ees-work/TASK.md#first-user-flow-20261118), [확인과 미실행](evals/figma-product-parity-20261111.md#first-user-usability-20261118)

## 2026-11-18 · 첫 사용자 흐름 제품 구현(목업 2판, 확인 항목 제외)

사용자 지시(“권장대로 진행해줘”)로 목업 2판에서 확인 항목을 뺀 범위를 제품에 구현했다. 업무 처음 화면에 ‘새 업무 절차’와 ‘게시 전’ 목록이 나오고, 빈 절차는 단계·작업 이름 칸이 열린 채 시작하며, 게시를 고르면 저장 단추가 ‘저장 · 게시’가 된다. 시작할 때 물어볼 것이 없는 절차는 창 없이 시작하고, 사람이 확인하는 작업은 ‘적합’을 한 번에 누르며, 모든 작업이 완료되면 ‘끝내기’로 끝내고 다시 시작할 수 있다. 입력칸과 고르는 단추는 내용 크기로 줄였다.

목업과 다르게 둔 곳이 있다. 미흡·판단 불가가 있으면 끝내기가 나오지 않는다(지금의 종료 규칙을 따랐다). 서버와 저장 형식은 바꾸지 않았다. 왼쪽 메뉴의 ‘게시 전’ 표시는 화면 틀 소스 패치에 넣었다. [구현 기록](docs/mockups/ees-work/TASK.md#first-user-flow-20261118), [확인과 미실행](evals/figma-product-parity-20261111.md#first-user-usability-20261118)

## 2026-11-18 · 업무 절차 등록·실행의 첫 사용자 보완 여섯 가지, 첫 사용자 흐름 목업 2판

사용자가 2단계(업무 플로우 등록)의 완성도 기준을 비개발자·첫 사용자가 쉽게 쓰는가로 정하고, 긴 설명 문장 대신 UX로 풀라고 지시했다. 이 기준을 AGENTS.md의 설계 원칙에 더했다.

화면 구조를 바꾸지 않는 여섯 가지를 고쳤다. 새 절차를 추가할 때 적은 업무 목적이 함께 저장된다(서버의 새 절차 만들기가 목적을 받는다). 이름·목적·확인 내용·완료 기준 칸에 예시가 있다. 단계 실행 기록에 판정한 사람의 이름이 나온다. 도움말 상자가 물음표 쪽에 뜬다. 시작 전 단추는 ‘시작’이다. 도구·AI 실행 안내는 실행할 것이 있을 때만 나온다. [점검과 처리](evals/figma-product-parity-20261111.md#first-user-usability-20261118)

화면이나 흐름이 바뀌는 것(다시 시작, 확인 항목, 처음 화면, 게시)은 제품을 바꾸지 않고 검토 목업으로 만들었다. 구현할 판은 지정되지 않았다. 1판을 본 사용자 의견에 따라 2판에서 입력칸·선택 단추를 내용 크기로 줄이고 남는 폭은 배치로 쓰게 했으며, 이 기준을 AGENTS.md의 설계 원칙에 더했다. [목업 기록](docs/mockups/ees-work/TASK.md#first-user-flow-20261118)

## 2026-11-18 · 대화가 닫혀 있을 때 화면이 가로로 밀리지 않게 함, 정리 후보 두 가지 유지

사용자가 남은 결정을 판단대로 진행하라고 지시했다. 닫힌 대화 패널이 화면 틀 밖에 놓여 있는 동안 화면 틀이 가로로 스크롤될 수 있었고, 그러면 대화를 열 때까지 화면 전체가 왼쪽으로 밀린 채 남았다. 화면 틀이 스크롤되지 않게 한 줄을 고치고 회귀 시험을 더했다. 보이는 모습은 바뀌지 않는다. [원인·검증](evals/no-run-mode-20261102.md#shell-no-sideways-scroll-20261118)

정리 후보였던 폐기한 데모 적용·중단된 배포 명령과 화면 좌표 시험은 지우지 않기로 했다. 앞의 것은 지금 쓰는 사내 운영 명령과 도우미를 공유하고 사내에서만 확인할 수 있으며, 뒤의 것은 동작 시험 안에 섞여 있어 화면을 바꿀 때 함께 고치는 편이 비용이 적다. [판단 근거](evals/no-run-mode-20261102.md#cleanup-candidates-kept-20261118)

## 2026-11-18 · 이전 버전(ees.10~13) 복구 시험 삭제

사내 설치본이 ees.14라는 사용자 확인과 지시에 따라, 실제 ees.10~13 프로그램 위에 새 프로그램을 적용하고 복구하던 시험 다섯 개를 지웠다. 그 시험만 돌리던 CI 묶음 `restore-ees10`~`restore-ees13`과 고정 자료 `previous12`·`previous-v4`·`previous13`도 함께 지워 전체 검사의 작업이 41개에서 30개로 줄었다. 제품의 이전 버전 호환 코드와 만든 wheel로 하는 적용·복구 시험은 그대로다. 실제 이전 설치본으로 하는 적용·복구 시험은 남지 않았다. [지운 것·남긴 것·없어진 보호](evals/no-run-mode-20261102.md#restore-tests-removed-20261118)

## 2026-11-18 · 종료 중인 Windows 프로세스의 조회 거부 처리, 간헐 실패 시험 보완

사용자 지시로 전체 검사의 간헐 실패 원인을 조사했다. 실패가 기록된 시험 여섯 개의 원인 다섯 가지를 재현하거나 측정해 확인했다.

- 제품 결함 한 건: Windows에서 프로세스는 종료 중 약 2ms 동안 실행 파일 경로 조회를 접근 거부로 거절하는데, 제품이 이를 검사할 수 없는 살아 있는 프로세스로 보고 Stop을 실패시킬 수 있었다. 같은 핸들을 최대 2초 기다려 종료가 끝나는지 확인하게 고쳤다(`scripts/ees_deploy_process.py`).
- 시험 쪽 문제 네 가지: 밀려난 새로고침 뒤에 화면을 읽음, 목록이 밀리는 동안 좌표로 눌러 다른 절차를 엶, 미끄러지는 대화 패널 안을 눌러 시험 도우미가 화면을 3~4px 스크롤시킴, 제품이 새 창 폭을 반영하기 전의 상태를 읽고 단추를 누름. 공통 fixture에 `refresh_until()`·`viewport_applied()`를 더하고 `open_initialized_author_list()`를 옮겼으며 움직임 시험에 `chat_at_rest()`를 더했다.

제품 화면 코드는 바꾸지 않았다. 대화 패널이 닫혀 있을 때 화면 틀이 가로로 스크롤될 수 있다는 제품 관찰을 기록했다. [원인·증거·검증](evals/no-run-mode-20261102.md#flaky-root-cause-20261118)

## 2026-11-17 · CI를 필요한 만큼만 실행

사용자 결정으로 CI 실행 방식을 바꿨다. PR에서는 빌드 없이 도는 빠른 검사만 자동으로 돌고(약 3분), main에 병합해도 자동 실행은 없다. 브라우저·Windows·설치/복구 검사는 Actions의 Run workflow에서 범위와 묶음을 골라 실행한다. 전체 검사와 프로그램 ZIP 생성은 사내 배포 전에 main에서 한 번 실행하며, main에서는 부분 실행이 거절된다. 범위별 작업 목록은 `tests/ees_delivery_suite.py`의 `plan()` 한 곳에서 정한다. 어디서도 불러오지 않는 옛 시험 도구 다섯 개를 지웠다. [측정·검증·미확인](evals/no-run-mode-20261102.md#ci-on-demand-20261117) · [실행 방법](docs/legacy/03-openwebui-native-agent.md#ci-scopes)
## 2026-11-17 · 업무 절차 등록 화면의 남은 옛 표기와 등록 안내

담당자 계정으로 업무 절차를 처음 등록하는 과정을 실제 제품에서 따라가 걸린 점 가운데 문구와 안내를 고쳤다. 절차 편집 화면에 남아 있던 ‘워크플로우’ 표기 네 곳(메뉴 이름, 메뉴의 정보·분류 수정, 탭 묶음 이름, 이전 자동 실행 안내)을 ‘업무 절차’로 바꿨다. 내용 확인 결과의 ‘P/T/J 구조’는 ‘절차·단계·작업 구조’로 바꿨다. 사용 안내에 도구 없이 등록하는 순서를 더하고, 없어진 화면을 가리키던 설명을 지금 상태로 고쳤다. 동작·배치·저장 형식·권한은 그대로다. [따라간 과정과 남긴 것](evals/figma-product-parity-20261111.md#first-procedure-walkthrough-20261117).

## 2026-11-17 · 제품 색을 테마 시트 값으로(가운데 흰 바탕, 먹색 강조)

사용자 결정으로 테마 시트 ‘나’의 색 값을 제품 전체의 밝은 모드에 적용했다. 가운데 작업 영역이 회색에서 흰색으로, 강조색(주 단추·선택 밑줄·링크·포커스)이 남색에서 먹색으로, 왼쪽 메뉴 바탕이 `#F4F5F6`으로 바뀐다. 색을 직접 적어 두었던 곳(도구 화면, 화면 틀, 왼쪽 메뉴 등)은 공통 색 값을 쓰도록 고쳤다. 글꼴, 배치, 상태 색, 어두운 모드 값은 그대로다. [바뀐 값과 넣지 않은 것](docs/mockups/ees-work/TASK.md#workspace-product-step4-20261117).

## 2026-11-17 · 넓은 화면에서 목록 옆에 연 항목의 내용

워크스페이스 목업 2판의 3단계를 제품에 반영했다. 가운데 작업 영역이 1264px 이상이면 업무 절차·도구·작업 지침·참고 문서에서 항목을 열었을 때 목록(420px)이 왼쪽에 남고 내용이 나머지 폭을 쓴다. 목록에서 연 줄을 표시하고 다른 줄을 누르면 그 항목으로 바뀐다. 더 좁으면 전처럼 내용이 목록을 대신한다. 도구에서 명세를 고치다가 목록의 다른 줄을 누르면 기존의 저장하지 않은 변경 확인을 먼저 보여 준다. 목록만 보는 화면과 각 내용 화면 안의 배치, 서버·저장 형식·권한은 그대로다. [바뀐 것과 목업과 다른 점](docs/mockups/ees-work/TASK.md#workspace-product-step3-20261117).

## 2026-11-17 · 작업 지침·참고 문서 화면을 표와 두 열 배치로

워크스페이스 목업 2판의 2단계를 제품에 반영했다. 작업 지침과 참고 문서의 목록은 찾기·건수·만들기 한 줄 아래의 표(이름과 설명, 접근, 만든 사람, 수정)로 그리고, 만들기 단추를 상단 띠에서 그 줄로 옮겼다. 내용 화면은 왼쪽에 본문이나 문서 묶음, 오른쪽에 쓰는 곳과 접근을 둔다. 접근 권한은 기존 대화상자로 바꾼다. 사용자 결정에 따라 새로 만드는 작업 지침·참고 문서는 ‘팀 전체’가 읽게 시작하고, 이미 있는 항목의 권한과 서버·저장 형식은 그대로다. Open WebUI 화면이라 소스 패치를 고쳤다. [바뀐 화면과 목업과 다른 점](docs/mockups/ees-work/TASK.md#workspace-product-step2-20261117).

## 2026-11-16 · 업무 절차 목록과 도구 화면을 표와 두 열 배치로

사용자가 지정한 워크스페이스 목업 2판의 1단계를 제품에 반영했다. 업무 절차 목록과 API 명세 목록은 찾기·건수·주 동작 한 줄 아래의 표로 그린다. API 상세와 편집은 요청과 응답을 두 열로 나누고, 편집의 저장은 가운데 영역 맨 아래 줄로 옮겼다. 목록 화면의 ‘워크플로우’ 표기는 ‘업무 절차’로 바꿨다. 색·글꼴과 서버·저장 형식·권한은 그대로다. [바뀐 화면과 목업과 다른 점](docs/mockups/ees-work/TASK.md#workspace-product-step1-20261116).

## 2026-11-16 · 워크스페이스 네 메뉴 화면 목업 2판

워크스페이스의 업무 절차·도구·작업 지침·참고 문서를 한 가지 목록 표로 그린 검토 목업을 만들었다. 2판에서 가운데가 넓으면 목록 옆에 내용을 두고, 중복 제목과 설명 문장을 뺐다. 1판은 커밋 `b24fedf`에 있다. 목업만 만들었고 제품 화면과 Figma에는 적용하지 않았다. [기록](docs/mockups/ees-work/TASK.md#workspace-screens-20261116).
## 2026-11-16 · 재배포 후 작업 지침·참고 문서 열기와 기본 도구 조회

이전 탭에서 새 배포를 인식하도록 화면 빌드의 버전을 구분했다. 워크스페이스 도구는 권한에 맞는 API 목록을 독립적으로 조회한다. 다른 시스템에 절차가 이미 있어도 그 범위에 기본 가이드가 없으면 예시로 시작할 수 있다.

## 2026-11-16 · README를 소개와 개발·운영 참고로 재구성

사용자 요청으로 README 앞부분을 처음 보는 사람을 위한 소개(제품 화면, 목표, 구조, 설계 원칙, 개발 방식)로 바꾸고 기존 설계·코드·설치 색인을 그 아래에 두었다. 다른 문서가 가리키는 앵커와 Figma 기능 페이지 표는 유지했다. 코드 책임 표에 서비스 API 모듈과 시험을 더했다. 2026-09-11 브랜치 정리 명령은 본문에서 내리고 [당시 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#repository-maintenance-20260911)에서 그때의 README 원문으로 연결했다.

## 2026-11-16 · 워크스페이스의 이전 도구 설정 종료

워크스페이스에서 API 명세를 등록하고 절차 작업에 연결한다. 이전 코드 도구의 설정 화면과 편집 명령을 종료하고 업무 도우미가 등록된 API를 안내하도록 변경했다.

업무 도우미가 서비스 미분류 API를 포함한 목록을 표시한다. 이전 공용 도구로 시작한 회차에서 단계·작업을 실행하고 도구 버전 변경을 확인할 수 있도록 수정했다.

## 2026-11-16 · 기본 업무를 Confluence 조회 가이드로 전환

업무 서비스 최초 적용 시 이전 절차와 도구를 새 업무 목록에서 정리하고, 기준 문서와 직계 하위 문서를 조회하는 게시 절차 하나와 읽기 API 두 개를 제공한다. [사용·연결 안내](docs/legacy/shared-tools.md#confluence-starter)

## 2026-11-12 · 기존 대화에서 초안 복원

기존 대화를 연 직후 입력한 문장이 이전 초안으로 덮이는 문제를 수정했다. [재현 조건과 브라우저 검사](evals/figma-product-parity-20261111.md#draft-restore-20261112)

## 2026-11-11 · 업무·절차·도구와 Native 자산 화면

회차 기록의 목록·읽기 전용 상세, 단계와 판정 요약, 공장별 절차 조건과 도구 설정 탭, AI 도우미·참고 문서·작업 지침 화면을 공식 설계에 맞춰 조정했다. [비교 범위와 실제 브라우저 근거](evals/figma-product-parity-20261111.md)

## 2026-11-11 · Figma 기능 페이지 구역 정리

- ‘워크 · 도구’ 페이지의 화면 19개를 세부 기능 구역 5개로 묶고 머리말에 구역 색인을 넣었다(C167). 노드 ID와 화면 내용은 그대로다. 고정 점검은 구역으로 옮긴 페이지에서 맨 위 요소와 색인을 검사하고 구역 이름·크기를 경고로 보고한다(Node 시험 2개 추가). [기록](evals/figma-page-structure-20261110.md#figma-page-structure-pilot-20261111).
- ‘업무 · 운영’도 같은 방식으로 구역 5개(운영·운영 기준·셋업·장애 대응·실행 기록)와 색인으로 정리하고, 겹쳐 있던 공동 진행 화면을 옆으로 옮겼다(C168). 고정 점검의 구역 검사 대상에 더했다. [기록](evals/figma-page-structure-20261110.md#figma-page-structure-operations-20261111).
- ‘공통 · 화면 틀’도 구역 5개(화면 틀·작업 위치와 권한·대화와 저장한 프롬프트·AI 도우미 설정·상태와 공통 부품)와 색인으로 정리했다(C169). 원본 부품도 구역에 넣었고 인스턴스 연결은 그대로다. [기록](evals/figma-page-structure-20261110.md#figma-page-structure-common-20261111).
- ‘워크 · 업무 절차’도 새 구역 5개와 이름을 맞춘 기존 구역 3개, 색인으로 정리하고, 주인 없는 장면 시각 하나를 지우고 B4 메모를 B4 옆으로 옮겼다(C170). 이제 네 기능 페이지 모두 맨 위에 머리말과 구역만 있다. [기록](evals/figma-page-structure-20261110.md#figma-page-structure-procedures-20261111).
- 70 작업실의 4판 검토안을 구역 하나로 묶고, 채택된 1판 검토안 5개를 91의 지난 시안 프레임으로 옮겼다(C171). 조사 스크립트에 다른 페이지로 옮긴 화면을 따로 비교하는 기능을 더했다. [기록](evals/figma-page-structure-20261110.md#figma-page-structure-workroom-20261111).
- 구역 규칙을 고정했다(C172). 고정 점검은 구역 검사를 네 기능 페이지 모두에 하고, 구역 이름과 맨 위 이름의 중복 경고를 없앴다(Node 시험 조건 추가). AGENTS·README·Figma 00 관리 규칙에 구조와 읽는 순서(README → 머리말 → 구역 하나 → 화면)를 적었다. [기록](evals/figma-page-structure-20261110.md#figma-page-structure-rules-20261111).
- ‘워크 · 업무 절차’의 명세 카드 2개와 메모 등 42곳에서 결정 날짜·변경 기록 번호·PR·CI·지운 백업 번호·지난 구현 상태를 뺐다. ‘지금 제품’ 열 머리글은 ‘작성 때 제품’으로 바꿨다(C173). 원문을 먼저 Git에 내보냈고, 사용자가 분류 제안을 승인한 뒤 적용했다. [기록](evals/figma-page-structure-20261110.md#figma-page-structure-content-20261111).
- 문서 점검기가 문서 크기를 Windows 줄바꿈(CRLF)으로 셌을 때로 본다. 4차 UI 기록이 Windows에서만 1 MiB 한도를 넘는 일이 세 번째로 생겨(#114·#115에 이어) Linux에서도 같은 결과가 나오게 했다(시험 1개 추가). Figma 구조 개선 기록은 [별도 파일](evals/figma-page-structure-20261110.md)로 옮겼다. [재발 기록](evals/no-run-mode-20261102.md#doc-size-crlf-20261111).

## 2026-11-10 · Figma 백업 페이지 폐지

- 제품을 한 번 완성하기 전에는 Figma 백업 페이지와 복구 절차를 두지 않기로 했다(사용자 결정). 남은 백업 페이지를 지우고, 고정 점검은 백업 페이지가 있으면 오류로 보고하며 변경 기록 한 줄에서 백업 칸을 뺐다(C165). 2026-10-29의 백업 규칙(C128)을 대체한다. [기록](evals/v4-ui-20260930.md#figma-backup-pages-removed-20261110).

## 2026-11-09 · 넓은 업무 화면 목업 4판(단계 › 작업 트리)

- 진행 건 화면을 한 화면으로 합쳤다. 왼쪽 트리에 진행 건 요약 › 단계 › 작업을 위계대로 두고 오른쪽에 고른 항목의 내용을 보여 준다. 회차 개요와 단계 화면 사이를 오가는 단계가 없어졌고, 화면 번호를 흐름 순서(W1~W5)로 다시 매겼다. 목업만 바꿨고 제품 화면에는 적용하지 않았다. [기록](docs/mockups/ees-work/TASK.md#work-centered-wide-20261109).
- Figma 작업실에도 같은 4판 검토안(W1~W5·안내·부품)을 그리고 2판 검토안은 91 보관으로 옮겼다(C163). 목업과 Figma 화면을 겹쳐 구분선 위치를 비교하는 스크립트를 검증 자료에 두었다.

## 2026-11-09 · 넓은 업무 화면 목업 3판과 목업 빌더 테마 글꼴

- 디자인 목업 빌더가 테마 시험용 글꼴을 선택적으로 넣는다. npm 무결성 값으로 확인한 IBM Plex Sans KR·B612에서 쓰는 글자만 남기고, 예약 글꼴 이름 ‘Plex’는 부분 글꼴에서 바꾸며 원본 라이선스를 함께 넣는다. 표시가 없는 기존 원본의 결과는 그대로다.
- 넓은 가운데 업무 화면 목업을 테마 시트 ‘나’와 상황 안내·창 폭 미리보기로 3판으로 바꿨다. 제품 화면에는 적용하지 않았다. [기록](docs/mockups/ees-work/TASK.md#work-centered-wide-20261109).

## 2026-11-09 · 업무 중심 화면과 오른쪽 대화

- 업무 실행과 워크스페이스 작성·관리 화면을 가운데에 배치하고, 오른쪽 대화에 접기·확대·폭 조절과 작은 화면 겹쳐 열기를 적용한다. 대화 표시 설정을 계정별로 저장하고, 입력 중인 업무 값과 Native 대화는 각자의 화면에 유지한다.
- 제품 구현 기준은 [목업 1판 및 계약](docs/mockups/ees-work/TASK.md#work-centered-20261106)이다.

## 2026-11-06 · 도구 분류와 메뉴 통합·빈 입력 프롬프트 보완

- 도구의 작업 위치·분류와 메뉴2판을 함께 보존하도록 통합했다. 빈 입력창에서도 저장한 프롬프트의 서식 문단·굵은 글씨를 보존하고 불필요한 첫 빈 문단을 남기지 않는다. [검증](evals/navigation-motion-20261102.md#pr128-pr130-merge-preparation-20261106).

## 2026-11-06 · 워크스페이스 메뉴·저장한 프롬프트

- 업무 절차를 독립 메뉴로 두고 도구·작업 지침·참고 문서를 도구·자료로 묶었다. AI 도우미 설정·관리자 설정은 하단 설정으로 이동했다.
- 저장한 프롬프트를 대화 입력창에서 검색해 기존 입력 뒤에 추가하고 현재 입력을 기존 Native 편집기로 저장할 수 있다. 선택만으로 전송하지 않으며 자산·권한·첨부·도구 선택을 유지한다. [계약](docs/mockups/ees-work/TASK.md#workspace-assets-prompts-20261106)·[검증](evals/navigation-motion-20261102.md#workspace-assets-prompts-20261106).

## 2026-11-06 · 도구 작업 위치와 분류

- 업무절차 등 다른 메뉴에서 위치를 바꿔도 도구 미저장 편집이 원래 위치에 보존되도록 수정하고 시스템/공장별 왕복 회귀를 추가했다.

- 도구 화면에서도 공장·시스템 선택을 유지하고 선택 범위와 공통 도구를 표시한다. 새 도구의 초기 분류·기본 정보 편집·저장과 범위별 미저장 내용 보존을 추가했다. 기존 권한·실행 버전·분류 없는 자료는 유지한다. [계약](docs/legacy/shared-tools.md#tools-work-location-20261106)·[검증](evals/tool-authoring-20261105.md#tools-work-location-20261106).

## 2026-11-06 · 공장·접근 범위 메뉴 제거

- 별도 관리 메뉴·화면·폼을 제거하고 저장된 옛 메뉴 선택은 같은 공장/시스템의 개요로 복원한다. 공장 카탈로그·공동 진행·권한 데이터와 검사는 보존한다.
- Work 도구 설정 확인을 AI 도우미 화면의 관리자 전용 버튼으로 옮겼다. Figma 메뉴·기능 지도·연결 안내를 함께 갱신했다. [계약](docs/mockups/ees-work/TASK.md#remove-factory-access-20261106)·[검증](evals/navigation-motion-20261102.md#remove-factory-access-20261106).

## 2026-11-06

- 업무/워크스페이스의 공장·시스템 선택칸을 높이38px·라벨11px로 공통화해 전환 시 두 줄 높이가4px 달라지던 문제를 수정했다. 기존 Native 탐색 검사에 선택칸 높이와 라벨/값의 위치·스타일 비교를 추가했다. [원인·검증](evals/navigation-motion-20261102.md#scope-selector-metrics-20261106).

## 2026-11-06 · 업무절차 상태 선택과 저장 통합

- 게시/미게시를 제목 옆 상태 선택으로 바꾸고 하단 저장 한 번으로 내용과 상태를 반영한다. 게시 중 수정도 저장하면 새 진행 건부터 적용하며 기존 진행 건·게시 이력은 보존한다.
- 상태 선택만으로 서버를 바꾸지 않고 미저장 표시·화면 왕복 보존·실패 재시도를 연결했다. 서버는 기존 저장 API를 확장해 원자적 변경·동시 편집·권한·중복 요청 보호를 유지한다. [계약](docs/mockups/ees-work/TASK.md#procedure-publication-save-20261106)·[검증](evals/no-run-mode-20261102.md#publication-save-20261106).

## 2026-11-05 · 작성 도구 업무절차 연결·실행 3페이즈

- 작성 도구의 사용 버전을 기존 공용 도구·업무절차·공동 진행 실행에 연결한다. 도구 선택·입력 질문을 열린 편집본에 반영하고 저장·게시를 분리하며, 원래 자료형과 현재 실행 계정 자격을 유지한다.
- 조회된 문서는 작업 전체의 사람 판정 근거로 표시한다. 회차 버전의 명시 변경·현재 권한 재확인·재실행 시 이전 판정/근거 보존을 기존 실행 엔진에 연결한다. 새 실행기·토큰 저장소·담당자 필드는 만들지 않는다. [계약](docs/legacy/shared-tools.md#tools-redesign-v2-phase3-20261105)·[검증](evals/tool-authoring-20261105.md#phase3-evidence).

## 2026-11-05 · 도구 연결·시험·사용 설정 2페이즈

- 실제 설치 시험 프로세스에서 저장 코드를 로딩할 수 있도록 명시 코드 경로와 Native DB/캐시 보호를 구분했다. 설치된 실행·검사·guard 바이트 변경 시 이전 시험·재개 확인을 무효화하며 실제 배포 패치가 포함된 worker 회귀를 추가했다. [최초 실패·통합 검토](evals/tool-authoring-20261105.md#pr123-merge-review-20261105).
- 새 작성 도구에 연결 주소·현재 계정 토큰 설정과 저장본 시험을 추가했다. 기존 Native 개인 설정 암호화를 재사용하고 저장·조회에서는 후보 코드를 실행하지 않는다.
- 실제 시험의 입력·결과 형식을 확인하고 정상 0건·부분·실패를 구분한다. 성공한 현재 저장본과 확인 근거·그룹으로 사용 버전을 만들며, 수정본·기존 사용본·중지 상태를 각각 보존한다.
- 권한 변경·중지/명시 재개·읽기 전용 확인 이력을 추가한다. 업무절차 연결·실행은 3페이즈이며 기존 기본 제공 도구·원본·개인 설정을 유지한다. [계약](docs/legacy/shared-tools.md#tools-redesign-v2-phase2-20261105)·[검증](evals/tool-authoring-20261105.md#phase2-evidence).

## 2026-11-05 · 도구 작성·저장 1페이즈

- 도구 재설계 2판의 목록·기본 정보·Python 기능 작성·입력 질문·결과 표시 정의를 저장하고 다시 편집하는 경로를 추가했다. 코드 확인은 실행 없이 형식만 검사하며, 새 수정본은 기존 Native 실행본과 분리한다.
- 관리자가 읽을 수 있는 기존 도구의 코드만 복사하고 설정·토큰·원본을 보존한다. 동시 저장 충돌은 입력을 유지한 채 최신본과 비교하며, 코드에서 없어진 입력·선택지 설정도 확인 후 정리한다.
- 새 배포 모듈과 Figma 아이콘을 포함하고 이전 프로그램 Apply/Restore를 보존했다. [기능 계약](docs/legacy/shared-tools.md#tools-redesign-v2-phase1-20261105)·[검증 기록](evals/tool-authoring-20261105.md). 원격 게시·실제 화면 비교·사내 적용 상태는 docs/STATUS.md를 따른다.

## 2026-11-05

- 개인별 ‘내 업무’ 메뉴·전용 화면·건수·서버 집계·도구 투영을 제거했다. 공장·시스템의 공동 절차에서 단계와 작업을 열고, 옛 개인 화면 선택은 업무 개요로 복원한다. Figma 메뉴 19곳과 관련 안내/전용 페이지를 정리했다. [결정·검증](evals/factory-unit-runs-20261103.md#remove-my-work-20261105).

- 실제 제품·중앙 대화 검사의 첫 작성에서 초기 절차 등록·서버/화면 목록 일치를 확인한 뒤 양식을 입력하도록 준비 순서를 통일했다. 포커스·물리 입력·저장 단언과 제품 동작은 유지한다.

- 왼쪽 업무/워크스페이스 전환에서 스크롤바 유무로 메뉴 폭이 움직이지 않도록 스크롤 공간을 고정했다. 막대는 내용이 넘칠 때만 표시하고 접힌 메뉴의 아이콘 크기를 유지한다. [결정·검증](evals/navigation-motion-20261102.md#sidebar-stable-scrollbar-20261105).

- EES 오른쪽 패널 배경과 작성·업무 탭을 워크스페이스 기준으로 통일했다. 화면별 중복 스타일을 제거하고 새 패널도 같은 CSS 규칙을 쓰도록 개발 지침과 화면 전환 검증에 반영했다. 상태 표시·카드·입력창의 색상과 업무 동작은 유지한다. [공통 기준](docs/mockups/ees-work/TASK.md#shared-panel-style-20261105) · [검증](evals/v4-ui-20260930.md#shared-panel-style-20261105)
- 왼쪽 제목의 접기 검사에도 펼침과 같은 애니메이션 종료 대기를 적용해 높이 반올림만으로 여백 전환 완료를 판단하던 누락을 보완했다.

- Native Q1의 창 크기 변경 검사에서 패널의 실제 overlay 상태가 반영된 뒤 치수를 확인하도록 준비 조건을 보완했다. 제품 동작과 기존 배치·닫기/재열기 단언은 유지한다.

- 새 진행 건의 기존 도구 계약 검사에 선택 공장을 전달해 공장 한정 참여자가 잘못 차단되던 회귀를 수정했다. 작성 권한·다른 공장과 보기 전용 범위는 유지한다.

- 업무절차의 ‘초안 저장’을 ‘저장’, 상태를 ‘게시/미게시’로 정리하고 편집 화면에서 직접 게시·미게시 전환하도록 했다. 내용 확인은 선택 사항이며 미완성 절차도 게시하면 업무 목록에 표시된다. 저장은 게시 상태를 유지하며 미게시 전환 후에도 기존 진행 건·게시 기록을 보존한다. [계약](docs/mockups/ees-work/TASK.md#procedure-publication-20261105)

- 워크스페이스 왼쪽의 ‘업무 만들기·AI 설정·관리자만’이 18px 높이 제한으로 잘리는 문제를 고쳤다. 기존 제목 높이 26/36/36px와 접기 때 여백 제거를 함께 적용하고 실제 Native 탐색 검사에 제목 가용 높이·다음 버튼 간격·재펼침을 추가했다. [원인·검증](evals/navigation-motion-20261102.md#workspace-heading-clip-20261105).

## 2026-11-04

- 사용 안내·ST-AUTH-5·AGENTS 5장에 ‘시스템 토큰’을 풀어 썼다. 그 시스템용으로 Jira·Confluence·GitHub에서 서비스마다 발급받은 토큰이며, 시스템마다 다를 수 있고 실행한 계정의 토큰이 쓰인다.

## 2026-11-03

- 작업 행의 꺼진 ‘실행’(도구 미연결·보기 권한만 있음·다른 사람이 담당)을 ‘다시 실행’과 같은 글자 단추 모양으로 바꾸고 회색 상자는 ‘실행 중’에만 남겼다. 시스템마다 로그인 계정 하나를 담당자들이 함께 쓰고 그 계정의 도구 개인 설정에 시스템 토큰을 두는 사용자 결정을 ST-AUTH-5·6·AGENTS 5장·사용 안내에 반영했다. 토큰 저장·근거 공개 변경은 만들지 않았다.
- 진행 건을 공장·시스템 접근 범위로 공유하고 시작 창의 Native 그룹 선택을 없앴다. 시스템 공통 업무도 중복 시작을 막으며 업무 선택은 같은 단위의 진행 상태로 바로 들어간다. 기존 여러 진행 건은 선택 목록으로 보존한다. 개인 대화·화면 상태·도구 근거와 예약 권한은 유지한다. [사용자 결정·호환 범위](docs/mockups/ees-work/TASK.md#factory-unit-runs-20261102) · [검증](evals/factory-unit-runs-20261103.md#factory-unit-runs-20261103).
- #115 Native 작성 시험의 새 절차 mode 부재·도구 미연결 게시 경고 기대와 화면 전환 종료 대기를 보완했다. 기존 시험 ID와 치수·저장 보존 단언을 유지한다. [CI439 원인과 검증](evals/no-run-mode-20261102.md#no-run-mode-20261102).

## 2026-11-02

- 워크플로우의 실행 방식(주기·수시·비상) 탭과 자동 실행 맡기기를 없앴다. 모든 업무는 필요할 때 사람이 시작하고, 시작할 때 받는 값은 업무 내용 탭에서 편집한다.
  - 도구를 연결하지 않은 ‘도구로 처리’ 작업이 있어도 게시할 수 있다(확인 권장). 그 작업과 그 단계는 도구를 연결해 다시 게시하기 전까지 실행하지 않는다. EES 요청 작업은 계속 게시를 막는다.
  - 장애 진행 건의 우선 표시와 동시 진행 허용은 장애대응 분류를 따른다. 시작 직후 자동 실행은 없앴다.
  - 저장된 실행 방식·일정 값과 이미 맡긴 예약은 보존한다. 예약은 게시 기록에서 멈출 수 있다.
  - [결정·명세 밖 판단](docs/mockups/ees-work/TASK.md#no-run-mode-20261102) · [검증 범위](evals/no-run-mode-20261102.md#no-run-mode-20261102).
- 사용자 승인 시안2 `aecff7a`의 탐색·패널 움직임을 제품에 연결한다. 폭/높이 전환·모드 선택 배경 이동·불투명 범위 펼침/패널 슬라이드와 동일한 패널 아이콘을 사용한다. 접힌 제품명 링크는 키보드 탐색에서 제외하고 펼치면 가시 초점을 복구한다. 도구 화면에서 작업 위치를 접고 권한으로 거른 전체 기존 도구를 조회하며, 기존 계약 편집은 그 도구의 시스템을 따른다. [구현 기준·보존 경계](docs/mockups/ees-work/TASK.md#navigation-panel-followup-20261102) · [검증](evals/navigation-motion-20261102.md#navigation-motion-product-20261102).

- 탐색·패널 시안2는 페이드를 제거하고 사이드바 폭/라벨 잘림, 모드 선택 배경 이동, 카테고리 높이/화살표, 범위 목록 펼침, 오른쪽 패널 슬라이드와 공간 확보로 나눴다. 빠른 반전·동작 줄이기·전역 도구/초안 보존을 유지하며 제품 반영·원격 작업은 아직 하지 않는다. [범위·원본](docs/mockups/ees-work/TASK.md#navigation-panel-followup-20261102).
- 탐색·패널 동작 시안1을 추가했다. 사이드바·업무/워크스페이스·운영/셋업/장애대응·오른쪽 패널 전환, 열기/닫기 아이콘 통일과 전역 도구 목록을 합성 데이터로 연결한다. 추가 제품 반영 전 시안이며 push·PR·CI는 사용자 지시에 따라 마지막으로 미룬다. [범위·원본](docs/mockups/ees-work/TASK.md#navigation-panel-followup-20261102).
- 접힌 사이드바의 범위 목록에도 이름·역할·권한 없음·선택 체크를 표시하고, 목록 너비와 스크롤 잘림을 수정한다. 선택 버튼의 현재값 툴팁을 추가하며 기존 선택/권한/초안 보존을 유지한다. [원인·회귀](evals/v4-ui-20260930.md#compact-scope-dropdown-20261102).

- 운영 왼쪽 목록을 게시된 절차로 제한하고 저장된 미게시 선택은 내 업무로 돌린다. 작성 초안과 게시 절차/기존 회차는 유지하며 삭제·자동 게시·실행은 하지 않는다. [원인·회귀·검증 경계](evals/v4-ui-20260930.md#operations-published-only-20261102).
- 작성12 판정 규칙의 빈 상태에서 ‘단계와 작업 보기’와 정책 구분선의 간격을 Figma에 맞춘다. 안내문은 자연 줄바꿈을 유지하고 34px 클릭 영역이 글자와 겹치지 않도록 배치한다. 판정 편집 화면·실제 값 입력 안내·저장/실행 계약은 유지한다. [원본·검증 범위](evals/v4-ui-20260930.md#authoring12-rules-spacing-20261102).

## 2026-10-30

- 사내6b1c에서 드러난 운영의 옛 ‘진행 중 / 새로 시작’ 화면을 미게시 진입과 명시적 단계 실행 경로에서 제거했다. 미게시 절차는 새 개요 안의 게시 안내를, 실행 준비는 기존 확인 창을 사용한다. 게시본/회차 고정본·왼쪽 대상·입력/공유·취소 복귀·명시 시작과 미게시 실행 차단을 보존하고 Node·실제 Native에서 확인했다. [원인·검수 누락·수정 범위](evals/v4-ui-20260930.md#operations-entry-legacy-removal-20261030).
- PR #110 병합 전 CI410에서 드러난 Windows 재시도 시험의 실제 시간 의존을 제거한다. 시험에서만 시계를 제어해 대기 전 실행 차단·대기 만료 후 한 번 재시도·호출 예산 소진을 검사하며 제품 재시도 동작은 유지한다. [첫 실패와 검증](evals/v4-ui-20260930.md#ci410-windows-retry-clock-20261030).
- PR #109를 사용자 요청으로 main `6b1c256`에 병합했다. 운영32·작성12 제품과 현재 목록을 유지하며, 마지막 사내 적용42f5ae5에서의 배포 ZIP·복사 블록·프로그램 원복 경계를 별도 준비한다. PR CI407의39성공/출하1정상생략과 최초 CI406 실패 이력은 함께 보존한다.
- 사용자 요청으로 운영 사유 박스의 파란 바깥 포커스를 제거하고 회색 안쪽선으로 바꿨다. Figma 운영32와 비교 HTML도 맞추며 기본 테두리·저장·읽기 전용 동작은 유지한다. PR #109의 central-chat 시험은 새 개요→단계→시작 동선을 사용하도록 보완했다. [범위와 검증](evals/v4-ui-20260930.md#reason-border-20261030).
- 운영31의 간결한 업무 개요와 게시된 단계·작업 조회를 제품에 연결했다. 진행 건이나 공장 선택 없이 구성을 읽을 수 있고 시작·실행·판정은 기존 명시적 경로를 사용한다. 사람 판정 사유는 선택 전 초안을 판정과 함께 저장하고 이전 사유는 읽기 전용으로 보존한다. 작성12의 도구 미연결 결과 확인과 경고 위치·아이콘·담당자 필드 표현을 맞췄다. 이전 B1 목록은 사용자 정정에 따라 수정 대상에서 제외하고 현재 목록을 유지한다. [구현 범위](docs/mockups/ees-work/TASK.md#operations31-authoring12-parity-20261030) · [실측·회귀·미확인 범위](evals/v4-ui-20260930.md#operations31-authoring12-parity-20261030).

## 2026-10-29

- 실제 차이를 확인한 뒤 받은 “동일하게 변경 진행해줘” 요청에 따라, PR #108의 작성12판 UI를 현재 Figma12판 기준으로 보정했다. 제목·초안 배지·탭·단계 번호·입력 높이·도구 팝업·각 탭과 하단 저장/게시 배치를 맞췄고 실제 소스 빌드·Native 대조에서 사람 상세12개 영역의 위치·치수 차이0px를 확인했다.39px 완료 조건은 textarea와 여러 줄 저장값을 유지한다. 기존 HTML12판 원본·검증 이력과 실제 기능·자료 계약은 보존한다. [현재 계약](docs/mockups/ees-work/TASK.md#workspace-authoring12-ui-20261029) · [대조·검증 범위와 한계](evals/v4-ui-20260930.md#workspace-authoring12-ui-20261029).
- 워크.워크플로 작성 화면을12판 목업에 맞춰 평면 단계·작업 상세, 연결된 도구 질문 팝업, 수행 방법과 분리된 결과 확인, 직접 보이는 담당자·작업 안내로 정리한다. 작성 왼쪽 범위는 공장/시스템을 함께 표시하며 공장 변경으로 절차 소유·실행 범위를 바꾸지 않는다. 새 실행 엔진·저장 형식·도구 제작을 추가하지 않고 기존 숨긴 설정·개인 자료를 보존한다. [현재 계약](docs/mockups/ees-work/TASK.md#workspace-authoring12-ui-20261029) · [검증·미실행 범위](evals/v4-ui-20260930.md#workspace-authoring12-ui-20261029).
- Figma 관리에 고정 점검과 한 줄 변경 기록을 도입했다(C130). [점검 파일](https://github.com/knadalkim-a11y/team-agent-poc/blob/e71f51d75ccfac3fd0b0632b50e28b19120024ca/scripts/figma_check.js)은 Figma 도구(use_figma)로 실행하는 읽기 전용 점검이며 기준 숫자를 한 곳에 둔다(Node 시험 7개 추가). 00 페이지의 긴 변경 기록 137개를 노드 ID를 유지한 채 ‘91 · 보관’으로 옮겨 00 글자 수가 117,321자에서 8,675자로 줄었다. 앞으로 기록은 ‘C번호 · 날짜 · 바꾼 것 · PR · 백업’ 한 줄로 쓰고, 백업 페이지는 그 변경을 기록한 PR이 병합되면 지운다. [기록](evals/v4-ui-20260930.md#figma-check-oneline-log-20261029)
- Figma 페이지 이름 규칙과 백업 규칙을 정했다(C128). 페이지 이름은 ‘구역 · 왼쪽 메뉴 이름’으로 짓고 번호·상태를 붙이지 않으며(예: 워크-1 · 업무 절차 · 초안 → 워크 · 업무 절차), 상태는 기능 지도에만 적는다. 백업 페이지는 큰 디자인 변경 전에만 ‘99 · 백업 · B번호 · 날짜 · 무엇 고치기 전’으로 만들고, 작은 수정·옮기기는 바뀌기 전 값을 GitHub 기록에 남긴다. 기능 페이지 10개와 기능 지도·안내 글, 백업 이름을 맞췄고 AGENTS와 공용 도구 명세의 옛 이름도 고쳤다. [기록](evals/v4-ui-20260930.md#figma-naming-backup-rules-20261029)
- Figma 페이지를 115개에서 38개로 정리했다(C125). 9월 탐색안 26개, 10-07 시연 사본 3개, 옛 메인 설계 이동 기록 페이지, 없앤·빈 기능 페이지 5개, 2026-10-26 이전 백업 43개를 지웠다. 저장소가 링크하는 화면과 이동 기록은 ‘91 · 보관’으로 옮겨 남겼고, 기능 지도의 잘못된 링크 61개를 지웠다. 지운 페이지는 Figma 버전 기록으로만 되살릴 수 있다. [기록](evals/v4-ui-20260930.md#figma-page-cleanup-20261029)

## 2026-10-28 · 단계 목록에서 기존 작업 화면으로 직접 탐색 · 목업29

- 워크플로우 개요의 업무 시작 진입 조건을 제거하고 단계행을 기존 단계·작업 화면으로 직접 연결한다. 탐색과 명시적 실행/판정을 구분하며 실제 진행 건 생성·저장 정책은 바꾸지 않는다. [29판 범위](docs/mockups/ees-work/TASK.md#workflow-entry29-20261028).

## 2026-10-28 · 작업 위치 선택 통일 목업28

- 별도 공장 선택 시작 화면을 제거하고 왼쪽 공장·시스템 선택으로 업무를 시작하도록 목업을 정리한다. 공장 미선택 시 왼쪽 선택으로 연결하고 기존 진행 건의 대상은 유지한다. [28판 범위](docs/mockups/ees-work/TASK.md#workflow-entry28-20261028). 제품 코드·사내 배포는 변경하지 않는다.

## 2026-10-28 · 워크플로우 첫 진입 목업27

- 진행 중인 업무가 없을 때의 개요와 기존 시작 입력·단계 진입·기존 진행 업무 열기를 디자인 목업에 추가한다. 단계26판과 공통 부품을 재사용하고 실제 제품·저장·실행은 변경하지 않는다. [범위](docs/mockups/ees-work/TASK.md#workflow-entry27-20261028).

## 2026-10-28

- Figma 워크-2(도구)에 남아 있던 이전 화면 B5~B5-3을 노드 ID를 유지한 채 ‘91 · 보관’으로 옮겼다(C118). AGENTS의 Figma 관리 규칙 참조는 버전 번호 없이 최신 규칙을 가리키도록 고쳤다. [기록](evals/v4-ui-20260930.md#figma-work2-previous-20261028)

- Figma 업무 · 운영의 화면 구성이 바뀌어(C112) 예전 전체 화면이 보관으로 옮겨진 뒤에도, README·기능 지도·작업실 안내의 링크 3개가 그 화면을 최신으로 가리키고 있었다. 세 링크를 업무 · 운영 페이지 헤더로 바꿨고, 최신판으로 보내는 링크는 앞으로 페이지 헤더를 가리키도록 규칙에 더했다(C114). [기록](evals/v4-ui-20260930.md#figma-latest-link-header-20261028)

- Figma ‘70 · 작업실’을 정리했다. 사용 안내만 남기고 지난 시안·검토 135개를 노드 ID와 위치를 유지한 채 새 ‘92 · 보관’으로 옮겨 잠갔다(작업실 노드 32,016 → 12). 업무·운영이 쓰는 부품 Mock20~22는 공통-3으로 옮겼다. 깨진 검토 메모 링크 3개는 HTML 해시가 같은 고정 커밋으로 바꾸고, 워크-1의 이전 설계 B3는 ‘91 · 보관’으로 옮겼다. C106에서 놓친 기능 페이지 15곳의 옛 단계 표기(‘확정’ 포함)도 고쳤다. 삭제한 노드는 없고 수정 전 사본은 B046에 있다(C108). [기록](evals/v4-ui-20260930.md#figma-workshop-cleanup-20261028)

- Figma 설계를 ‘확정본’ 대신 **최신판**으로 관리한다. 업무·운영 페이지의 20·25판과 옛 운영 설계는 노드 ID를 유지한 채 ‘91 · 보관’으로 옮겼다(페이지 노드 5,735 → 1,765). 판 번호는 페이지 헤더 한 곳에만 적고, 구현 기준은 사용자가 지정한 판 번호로 남긴다. 삭제한 노드는 없으며 수정 전 사본은 B044에 있다. 같은 날 검토(C107, 사본 B045)에서 다른 페이지에 남은 판 표기 6곳과 #105 병합으로 깨진 링크 7곳을 추가로 고쳤다. [규칙](AGENTS.md#design-mock-first) · [재발·전환 기록](evals/v4-ui-20260930.md#figma-latest-only-20261028)

- 기존 제품의 단계 화면에 목업 배치·메뉴·실행 버튼·근거 펼침을 연결하고,26판에서 워크플로우 이름과 필요한 구분 정보만 남긴다. 주기·예약 두 줄과 모든 업무에 ‘회차’를 강제하는 표현을 제거한다. 실제 Job·기존 판정/실행 API와 기록을 사용하며 호출 성공을 승인으로 바꾸지 않는다. 사내 배포 기준을 시안 HTML 전달과 실제 제품 구현·검증·적용으로 명확히 구분한다. [현재 구현 범위](docs/mockups/ees-work/TASK.md#operations-stage26-product-20261028) · [검증 범위와 첫 실패](evals/v4-ui-20260930.md#operations-stage26-product-20261028).

- 운영25판을 Figma에 반영할 때4개 집중 패널만 옮기고 전체 화면·상세 자료를20판에 남겼던 누락을 정정한다. 확정25판의 전체 화면과 도구별 근거·현재/이전 실행·기록/기준을 보완하고 최신 진입점을 연결한다. 승인 HTML과 이전20판 근거는 보존하며 새 기능이나26판을 만들지 않는다. [누락·보완 범위](docs/mockups/ees-work/TASK.md#operations25-figma-sync-20261028).

- Figma 업무 기능을 운영·셋업·장애대응과 업무 공통으로 정리하고, 사용자가 현재 운영의 ‘1차 점검’ 목업25판 디자인·모의 동작을 확정했다.25판을 현재 기준으로 연결하며20판과 이전 설계는 보존한다. 공통 원칙의 미적용 사항·실제 기능 계약과 셋업/장애대응의 확정 여부는 구분한다. [확정 범위](docs/mockups/ees-work/TASK.md#work-operations-approved25-20261028).

- 단계 화면의 [공통 설계 기준](docs/mockups/ees-work/TASK.md#workflow-stage-common-standard-20261028)을 기록한다. 공통 배치·근거 구조를 유지하고 실행 여부와 최종 판정 주체를 분리하며, 상태·판정·완료와 자료 역할을 구분한다. 회차·승인 접기·문서 점검 예시는 모든 업무의 필수 정책으로 고정하지 않는다. 현재25판 HTML·제품 코드와 기존 미정 계약은 유지한다.

- 목업25판의 판정 선택 메뉴 폭·여백·글자를 줄이고 그림자를 옅게 조정한다. 흰 배경과 기존 선택지·체크 표시·위치 계산·키보드 동작은 유지하며 열린 메뉴를 확인 화면으로 제공한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-verdict-menu-20261028).

## 2026-10-27

- 목업24판에서 직접 판정의 승인/조건부 승인/미승인도 테두리·배경 없이 통일한다. 기존 결과색 점·문구·화살표와 선택 동작·키보드 포커스·크기/위치를 유지한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-verdict-control-20261027).

- 목업23판에서 선택 전 ‘판정 필요’의 보이는 테두리·배경을 제거하고 회색 글씨와 기존 화살표를 유지한다. 크기·위치·키보드 포커스·선택 후 표시와 기존 동작은 보존한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-pending-control-20261027).

- 목업22판의 묶음 제목에 옅은 회색 바탕과 굵은 글씨를 적용하고 개별 ‘지금 실행’을 ‘실행’으로 줄인다. 재실행과 기존 동작·행 배치는 유지하며 확정20판과 이전 증거를 보존한다. [검토 범위](docs/mockups/ees-work/TASK.md#design-mock-group-headings-20261027).

- 확정20판을 보존하고 별도21판 목업에서 여섯 상태를 대기/실행 중/판정 결과로 묶는다. 실행 필요/판정 필요 명칭과 기본 배경을 맞추고 기존 판정·실행·근거·승인 접기를 유지한다. [검토 범위](docs/mockups/ees-work/TASK.md#design-mock-three-groups-20261027).
- 사용자가 현재 업무 목업20판 디자인을 확정했다. 안내의 확정 표시만 갱신한 고정 원본 commit `0cd79100d65cb831575d4087666272f05a259fad`와 SHA-256·대조 상태·후속 구현 기준을 기록하고 Figma/README의 현재 설계 진입점을 연결한다. 실제 자료 연결 등 미정 계약과 제품 구현은 구분한다. [확정 범위](docs/mockups/ees-work/TASK.md#design-mock-approved20-20261027).
- 목업20판에서 판정 기록/근거를 결과 바로 뒤로 옮겨 작업명 오른쪽의 재실행과 분리하고 완료 자동 판정의 목록 사유를 제거한다. 상세 도구 근거·기존 실행/판정 동작·정적 첨부는 보존한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-evidence-position-20261027).
- 사용자 수용에 따라 목업19판의 ‘사람 판정/서비스 판정’을 ‘직접 판정/자동 판정’으로 바꾼다. 판정 근거·재실행의 위치 변경은 제안 단계로 남기며 기존 배치/동작을 유지한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-decision-terms-20261027).
- 목업18판의 상단 실행을 옅은 파란색과 ‘이 단계 실행’으로 바꿔 개별 작업의 ‘지금 실행’과 범위를 구분한다. 기존 위치·크기·실행 동작과17판 글자/첨부 표시는 유지한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-stage-action-20261027).
- 목업17판에서 첫 실행/재실행을 아이콘·텍스트로 통일하고 상단 이름을 ‘지금 실행’으로 바꾼다. 업무 패널 글자 크기·행간과 첨부의 ‘판정 참고 자료’ 표시를 정리하며 기존 실행/판정 동작을 유지한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-type-execution-20261027).
- 목업16판에서 ‘방금 선택’ 안내와 완료된 작업의 ‘다시 실행’ 배경을 제거한다. 기존 클릭 영역·키보드 포커스·실행 동작과15판 배치를 유지한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-rerun-text-20261027).
- 목업15판에서 판정 주체와 결과, 기존 기록/근거 버튼을 한 줄로 합쳐 작업 행의 높이를 줄인다. 사람 선택/서비스 읽기 전용과 기존 실행·근거 동작은 유지한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-compact-verdict-20261027).
- 목업14판에서 중복·어려운 안내를 제거하고 사람/서비스 판정을 작업명 아래 같은 위치에 표시한다. 사람의 선택 가능 여부와 서비스 결과의 읽기 전용 성격, 실행 버튼·도구 근거·기존 동작은 유지한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-copy-verdict-alignment-20261027).
- 사용자 요청으로 목업13판 제목 옆 ‘사람 판정 3건’과 작업 수 옆 시계·‘오늘 18:00까지’를 제거한다. 12판 버튼 배치·실행/판정 동작과 확정10판은 유지한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-heading-cleanup-20261027).
- 목업12판의 단계 실행을 제목 오른쪽으로 옮기고 개별 실행/재실행의 위치·크기·강조를 통일한다. 실행·판정·이력 동작과 확정10판은 유지한다. [시각 개선 범위](docs/mockups/ees-work/TASK.md#design-mock-button-layout-20261027).
- 확정10판을 그대로 두고 별도 목업11판에 업무 시작 방식·예약 맥락, 단계 실행, 서비스 작업 실행/재실행을 시연한다. 완료 작업 건너뛰기·사람 대기·기존 실행 근거 보존을 구분하며 실제 제품이나 예약을 실행하지 않는다. [범위](docs/mockups/ees-work/TASK.md#design-mock-execution-20261027).
- 사용자가 업무 목업10판의 현재 화면 구성을 확정했다. 원본 commit `7447bd24`와 HTML/편집 원본 해시를 고정하고 사람 판정 기록·선택 사유, 서비스 도구별 입력/출력/기준/결과, 한 작업/한 도구 펼침을 후속 구현의 시각 기준으로 기록한다. 미정 저장·정책이나 제품 구현까지 승인된 것으로 확대하지 않는다. [확정 기록](docs/mockups/ees-work/TASK.md#design-mock-approved-20261027).
- 목업 10판은 사람 판정을 기록·선택 사유로, 서비스 판정을 도구별 입력·출력·기준·결과로 나눈다. 한 작업 안의 한 도구만 펼쳐 정보량을 줄이고 각 행을 독립 작업으로 보는 디자인 목표를 정정한다. 실제 도구 실행·제품 로직은 바꾸지 않는다. [범위](docs/mockups/ees-work/TASK.md#design-mock-tool-evidence-20261027).
- 목업 9판에서 예시 CR 번호의 화면 표시를 제거하고 기록·접근성 이름을 항목 이름으로 바꾼다. 내부 ID와 판정/근거 연결은 유지하며, 현재 목업에 개별 항목 상세 페이지가 없다는 범위를 기록한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-identifiers-20261027).
- 목업 8판에서 ‘배치 주기 조정’의 최종본 확인 안내와 대화·근거·조건부 승인 설명에 연결된 임의 최종본 조건을 제거한다. 기존 판정 선택과 버튼은 유지하고 새 기능은 추가하지 않는다. [범위](docs/mockups/ees-work/TASK.md#design-mock-copy-20261027).
- 사용자 요청에 따라 목업 7판에서 요청 밖 기능인 AI 추천의 문구·예시·합성 값·렌더 처리를 제거한다. 사람3건의 직접 선택과 서비스9건 결과, 공통 판정 근거만 유지하며 대체 기능은 추가하지 않는다. [범위](docs/mockups/ees-work/TASK.md#design-mock-no-recommendation-20261027).
- 목업 6판에서 사람/서비스 판정 주체와 AI 추천을 분리한다. 사람 선택은 미선택으로 시작하며 추천을 선택·완료로 집계하지 않는다. 요청 없이 넣은 ‘사람 3건 확정’과 완료 시연을 제거하고 대체 확정 기능은 추가하지 않는다. 요청 범위 밖 기능을 임의로 추가하지 않는 사용자 결정을 개발 지침에 기록한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-clarity-20261027).
- 목업 5판에서 모든 CR 항목의 ‘판정 근거’ 진입점을 통일하고, ‘대화에서 채움’을 AI 제안·확인 필요 등 판정 주체와 확정 상태로 바꾼다. 원래 AI 제안·미확인 자료와 사람의 현재 선택·확정을 분리해 결과를 바꿔도 근거가 바뀌지 않도록 한다. [범위](docs/mockups/ees-work/TASK.md#design-mock-evidence-20261027).
- 사용자 정정에 따라 목업 4판의 자동 판정 단위를 개별 CR 항목으로 맞췄다. 같은 목록에서 사람3건과 서비스9건, 자동 승인·미승인과 근거를 보여 주고 사람 확정은 사람 항목에만 적용한다. 3판의 별도 시스템 점검 예시는 최신 화면에서 교체하고 과거 증거는 보존한다. 기존 제품 계약·엔진 변경은 목업 확정 후 범위다. [범위](docs/mockups/ees-work/TASK.md#design-mock-items-20261027).
- 사용자 피드백에 따라 기존 CR별 사람 판정 화면을 유지하면서, 업무 목업 3판에 독립된 일일 시스템 점검의 자동 완료 예시를 추가한다. 점검 중·전체 조건 통과·조건 미충족을 측정값·기준·시각과 함께 구분하고, 사람 승인 버튼 없이 완료 여부를 보여 준다. 합성 목업이며 제품 실행·저장·판정 엔진은 바꾸지 않는다. [범위](docs/mockups/ees-work/TASK.md#design-mock-auto-20261027).
- 목업을 확정할 때 파일·커밋·사용자 결정·화면 상태·창 크기를 지정하고, 수용 근거 없는 시각적 차이는 미완료로 남긴다. 현재 목업의 판·확정 여부·다음 작업을 STATUS에서 찾도록 연결했다. [개발 순서](AGENTS.md#design-mock-first).
- CR별 판정 목업 2판에 제품과 같은 메뉴 접힘/겹침 계산과 목업 전용 여섯 상태 바로보기를 추가했다. 글꼴 생성기가 TrueType을 WOFF2로 잘못 표시하던 결함을 고쳐 실제 WOFF2로 만들며 회귀시험을 추가했다. 판정 화면의 디자인·미확정 피드백 질문과 제품 기능은 보존한다. [범위·상태](docs/mockups/ees-work/TASK.md#design-mock-review-20261027).

## 2026-10-26

- 사용자 결정으로 화면 배치·사용 흐름이 바뀌는 기능은 디자인 목업을 사내에서 먼저 확인·확정한 뒤 기능을 구현한다. 화면 피드백마다 서버·저장·시험까지 다시 고치던 비용을 줄이기 위함이며, 목업은 합성 데이터만 쓰고 프로그램 Apply 없이 연다. Claude가 사용자를 거쳐 전달하는 GPT 개발 지시문은 2,500자 제한 없이 한 덩어리로 전달할 수 있다. [개발 순서](AGENTS.md#design-mock-first).
- 디자인 목업을 실제 프로그램과 최대한 같게 만들도록 제품 CSS·v4 아이콘·고정 wheel 글꼴(해시 확인 뒤 쓰는 글자만 남김)을 넣어 외부 연결 없는 단일 HTML을 만드는 `scripts/build_design_mock.py`와 시험을 추가하고, 첫 목업으로 ④ CR별 판정 v3.1을 만든다. 구현은 확정 목업과 시각적으로 같아야 하며 같은 합성 데이터의 렌더 비교로 확인한다.
- 사용자 결정으로 제품 안 AI의 역할을 ‘업무 패널에서 초안을 써 주는 기능’이 아니라 ‘대화에서 사용자의 요청으로 제품 기능과 상호작용’과 ‘절차 안의 AI(LLM) 처리 작업’으로 정한다. AI 처리 작업은 예약 실행을 포함해 다른 작업처럼 실행되며, 업무 패널에는 AI에게 초안을 맡기는 요청 기능을 두지 않는다. 기존 ‘AI 초안’은 실행 방식을 유지하고 이름과 화면만 화면 개발 순서에 따라 바꾼다. [AI의 역할](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/README.md#전체-구성과-화면의-역할).
- PR #103 검토에 따라 추가 설정 요약에서 다른 카드/숨겨진 칸을 제외한다. 작업 상세의 공용 도구 선택 줄에 오른쪽 chevron·조회/도구 확인 필요 꼬리표·알려진 현재 버전을 표시하고 기존 선택·키보드·저장 동작을 유지한다. [변경 이유·최초 실패](evals/v4-ui-20260930.md#work-content-job-detail-c66-20261022).

## 2026-10-22

- C66에 따라 업무 내용의 ‘정해야 할 것’과 하위 요약 화면을 제거하고 목적 수정·기존 저장 필드는 보존한다. 공장 보기 줄을 지정된 범위/저장값 조건에서만 표시하며 숨기면 기본 절차로 돌린다. 펼친 단계 머리 ⋯로 순서·삭제를 옮기고 이동 후 펼침·포커스·알림과 삭제 확인을 유지한다.
- 작업 상세 1단계를 수행 방법·입력 출처별 접힘 줄·완료 조건·추가 설정으로 정리한다. 연결 도구의 수행 방법 변경은 확인 후 기존 자동 생성 출처 기준으로만 정리하며 직접 만든 입력과 기존 저장 자료를 보존한다. API·검증기·저장 형식 변경 없이 기존 게시 오류 안내를 유지한다. [C66 계약·명세 변경에 따른 단언 교체·최초 실패](evals/v4-ui-20260930.md#work-content-job-detail-c66-20261022).
- 실제 C66 브라우저 검사에서 발견한 삭제 취소 뒤 메뉴·포커스 유실을 보완하고 다른 업무로 이동한 경우는 보호한다. 도구 선택의 실제 테두리와 구분선 포함60px 입력 줄을 원본에 맞춘다. 작업 상세에 섞인 공통 section 여백·단추 테두리를 한정하여 제거하고 도구 연결 전 상태색을 원본에 맞춘다.

## 2026-10-21

- C61에 따라 열린 단계 수정·단계 추가·작업 추가 폼의 동시 편집 안내를 갱신 즉시 폼 위로 옮기고 적용 불가 상태에는 취소만 남긴다. 삭제 안내를 우선해 중복 안내와 이름 칸의 잘못된 오류 표시를 없애며 revision 최종 검사·입력/최신 초안·쓰기 차단·기존 취소 동작은 보존한다. [명세 교체 이유·최초 실패](evals/v4-ui-20260930.md#work-content-chat-proposals-20261020).

- PR #101 검토에 따라 제안의 위치 변경을 공통 형제의 최장 공통 부분열로 계산하고 삭제·추가 묶음 표시와 제안 반영의 기간 키 정리를 보완한다. 입력 반영 뒤 A4a의 저장 전·되돌리기·별도 저장, 같은 작업의 탭 왕복 보존과 대기 제안 차단 안내를 맞춘다. 닫힌 메뉴의 Escape를 패널로 전달하고 순서 변경은 숨긴 화면 읽기 알림으로 바꾼다. [계약·최초 실패·검증](evals/v4-ui-20260930.md#work-content-chat-proposals-20261020).
- 실제 480 캡처에서 A4a 반영 뒤 막대의 단어 중간 줄바꿈을 확인해 해당 막대의 배경·글자·간격과 함께 맞춘다. 첫 실제 브라우저 실행에서 드러난 시험의 지역 `json` import 충돌을 제거하고 기존 단언·시간 제한을 유지한다.
- 후속 검토로 설정 탭의 입력 제안도 진행 건 초안과 비교하고 별도 업무·공장 설정 저장을 허용한다. 설정 저장으로 진행 건 버전이 바뀐 경우의 지난 제안 거부는 유지한다. 혼합 초안에서 같은 종류 형제끼리만 이동하고 제안 비교는 화면 갱신당 한 번만 계산한다.
- 진행 건 입력 저장 성공 뒤 이전 도우미 표시가 다시 나타나지 않도록 반영 표시를 끝내고, 수동 편집 시 해당 칸의 표시를 즉시 갱신한다. 별도 설정 초안·저장 대기 중 입력·한글 조합·포커스를 보존한다. 빈 기존 단계의 추가 설정 진입과 같은 종류 형제 기준의 제안 순번도 보완한다.
- 같은 값의 제안에는 반영 표시를 추가하지 않고 연속 제안의 미저장 기여를 보존한다. 요청 화면에서 검토할 수 없는 입력이 포함된 제안은 기존 값을 바꾸지 않고 거부한다. 실제 CI에서 발견한 새 설정 시험의 원시 응답 경로 오류를 정정하고 기존 값·버전·단일 저장 단언은 유지한다.
- 단계 폼을 연 버전과 최신 버전을 비교해 다른 작성자의 내용을 오래된 버퍼로 덮지 못하게 한다. 원격 삭제된 단계의 편집 내용도 검토·취소할 수 있게 보존한다. 수동 편집하거나 외부 저장으로 끝난 도우미 기여는 영구 제거해 표시가 되살아나지 않게 한다.

## 2026-10-20

- 작성 화면의 요약·구조를 업무 내용으로 합치고 단계의 단일 펼침·이름 먼저 추가·단계 정보 수정·작업 왕복을 정리한다. 대화에서 받은 정의·입력 제안을 패널에서 검토하고 반영·버리도록 하며 패널의 AI 요청 폼을 제거한다. 단계 삭제 시 남던 기간 설정을 초안에서 함께 정리한다. 변경된 폼이 다른 조작을 막을 때 편집 칸과 안내로 돌아오게 한다. [범위·검증](evals/v4-ui-20260930.md#work-content-chat-proposals-20261020).

- C60 정정에 따라 겹친 패널은 패널 안 Escape 만 처리하고 바깥 Escape 는 Native document 단축키에 전달한다. 닫기 시작부터 패널 밖에 있던 포커스를 유지한다. 기존 시험이 놓친 대화 Escape 경로를 수정 전 2개 실패로 재현하고 실제 버블 단계·초안·포커스 회귀를 추가했다. [최초 실패·검증](evals/v4-ui-20260930.md#common-motion-c3-20261020).

- C54 정정에 따라 겹친 업무 패널의 배경막을 제거해 열린 동안에도 보이는 대화를 누르고 입력할 수 있게 한다. 패널 전환·닫기·포커스와 확인 창·도움말 배경막은 유지하고1095px 실제 조작 회귀를 추가한다. [초기 구현과 차이·검증](evals/v4-ui-20260930.md#common-motion-c3-20261020).

- C3 공통 움직임 기준을 CSS·JS·Svelte에 연결한다. 패널·범위 메뉴·확인 창·도움말의 전환과 취소/정리/포커스를 공통 처리하고 실제 업무 상태·응답·입력·폭 조절은 지연하지 않는다. [구현·검증](evals/v4-ui-20260930.md#common-motion-c3-20261020).

- #96에 #95·#94·#99를 포함한 main을 통합하며 양쪽 이력·시험과 기존 작성 머리 구조를 보존했다. 공용 도구 제목·시스템 이름 숨김을 결합하고 README의 오래된 미병합 검토본 안내를 현행 기능 명세로 연결했다. 미결 명세 항목은 바꾸지 않았다. [통합·검증](evals/v4-ui-20260930.md#pr96-merge-validation-20261020).

- #94 병합 main의 Native 시험에서 정상 목적지 프레임을 다음 관측 구간으로 넘긴 경계와 다른 초기 절차를 클릭한 준비 누락을 확인했다. 해당 두 시험의 관측 완료·선택 ID 확인을 보완하고 제품 동작·기존 단언·시간 제한은 유지한다. [최초 실패·원인 판단·검증](evals/v4-ui-20260930.md#main-native-reliability-20261020).

- #95에 #98 main을 통합하고 시간 경계·Native reload 시험, 계정 전환 뒤 폭 조절 시험의 준비·포커스 경계, Windows 문서 크기·audit 실패 전파를 보완했다. 양쪽 시험과 과거 실패 기록을 유지한다. [근거·검증](evals/v4-ui-20260930.md#pr95-merge-reliability-20261020).

완료된 변경·중요 결정과 날짜별 관찰을 기록합니다. 다음 작업과 최신 배포 상태는 [STATUS](docs/STATUS.md), 시험별 현재 판정은 [평가표](evals/scenarios.md)가 원본입니다. 과거 실패 기록을 현재 장애나 재실행 지시로 해석하지 않습니다.

## 2026-10-19

- 8081 작성 UI 병합 검증에서 새 아이콘을 구버전 파일 목록 동결 이후에 추가하도록 수정해 ees.13 복원 계약을 보존했다. 편집에서 처리한 Escape가 Native 대화로 전파되어 포커스를 빼앗는 문제를 막았다.
- 이름만으로 절차를 만드는 현재 흐름에 제품·계정·도움말 회귀를 맞췄다. 폐기된 시작 선택 화면은 복원하지 않고, 도우미의 첨부·권한·응답 대기·대화 보존 경계는 현행 도구 질문 경로로 검사한다. 개인 데이터나 실행본 교체는 하지 않았다.

## 2026-10-17

- C44 작성 흐름을 다시 대조해 요약 항목별 설명·명시적 해당 없음·검사 상태를 구분하고, 무슨 업무/언제의 제자리 취소·적용·저장 경계를 구현했다. 입력 정의 dialog와 목록·분류 수정 진입도 보완했다. 기존 8080 사용자 자료는 유지하고 별도 로컬 검증본을 사용한다. 대화 카드·삭제/이동·미지원 반복 등 남은 차이는 [대조표](docs/mockups/ees-work/TASK.md#authoring-audit-20261017)에 기록했다.

- 개인 PC 절차 작성 화면의 이중 헤더·패널 폭·글꼴·태그·요약 행·버튼 테두리를 Figma 치수/색/원본 자산에 맞췄다. 모델 없는 빈 대화에는 미연결 안내를 표시하고 기존 대화/입력은 보존한다. 실제 화면 측정·패키지/데이터 보존과 전체 일치가 아닌 남은 차이를 [검증 기록](evals/v4-ui-20260930.md#visual-authoring-20261017)에 구분했다.

- 사용자 의도에 맞춰 기본 절차를 별도 읽기 전용 목록이 아닌 업무 절차의 일반 초안으로 수정했다. 담당자의 첫 진입에서 시스템별 한 번 등록하며 기존 이름·내용·수정·삭제를 보존한다. Figma C43/C44 목록·열기·복사 창·새 절차 배경과 설계 메모도 수정했다. 자동 게시·예약·실행은 하지 않는다.

- Figma C43/C44 절차 작성의 1차 로컬 변경: 이름만 받는 창, 기본 제공 절차의 읽기 전용 보기/별도 초안 저장, 요약 여섯 항목, 접힌 작업 고급 설정을 추가했다. 실제 화면에서 남은 옛 예시 안내와 이름 창 폭도 보완했다. 전체 정합 완료가 아니며 현재 실행본·남은 범위는 [검증 기록](evals/v4-ui-20260930.md#figma-parity-20261017)을 따른다. 임시 빌드 폴더를 별도 드라이브에 둘 수 있게 하고 Windows 브라우저 fixture의 MIME/연결 종료 처리를 보완했다.

- 개인 Windows 개발 환경을 격리 설치하고 기존 EES 빌더·프로세스 관리 코드를 재사용하는 `dev_ees.py`를 추가했다. 고정 npm 실행 파일 탐색·Git 패치 LF 처리를 보완하고 실제 소스 빌드, wheel 적용, 새 계정·업무 초안 저장·재시작 보존을 확인했다. 사내 배포나 제품 후속 기능은 포함하지 않았다. [실패·검증 근거](evals/v4-ui-20260930.md#personal-windows-20261017), [개인 개발 명령](docs/legacy/01-openwebui-install.md#personal-windows-development).

## 2026-10-16

- #95 CI 개선 브랜치에 #93 병합 main `0f4c905`를 merge commit으로 통합하고 양쪽 기록·필수 시험 구성을 보존했다. 미병합 #94·#96 제품 변경과 PR 병합은 포함하지 않는다. [통합 검증](evals/v4-ui-20260930.md#ci-delivery-efficiency-20261016).

- CI의 공식/현재/구버전 시험 자료를 분리하고 검사별 필요한 자료만 전달하도록 개선한다. 고정 구버전의 해시 검증 캐시·화면 빌드와 병렬 준비·초기 문서/시험 구성 감사·Python 다운로드 캐시와 동일 PR 이전 실행 취소를 추가하며 기존 필수 검사와 Windows 실제 빌드/복원은 유지한다. [검증·시간 비교](evals/v4-ui-20260930.md#ci-delivery-efficiency-20261016).
- Figma C52: 업무/워크스페이스 전환·공유 범위 부품 2종을 대표 8곳에 연결하고, 오래된 안내·B10 명세 링크·실행 상태표 경로·AI 개발 시작 경로를 정리했다. 기존 동작 규칙은 유지하고 B031에 수정 전 블록을 남겼다. [범위·검증](evals/v4-ui-20260930.md#design-entrypoints-20261016).

- 프로젝트 설계의 원본인 README에 전체 구조·데이터 관계·기능별 코드/시험 경로를 보완하고 오래된 단계/ApplyDemo 설명을 정리했다. AGENTS의 기능별 읽기·명세 환류 절차와 CLAUDE의 공통 지침 연결을 추가했다. 별도 설계서나 규칙 복제 없이 개발 AI가 같은 원본을 찾도록 한다. [범위·검증](evals/v4-ui-20260930.md#design-entrypoints-20261016).

- #94에 #91·#93 병합 main을 merge commit으로 통합하고 기존 조회 최적화·권한 보호와 양쪽 실패 기록을 보존했다. [통합 회귀·측정](evals/v4-ui-20260930.md#workspace-main-integration-20261016).

- Native 조회 대기 중 그룹·관리자·업무 권한이 회수되면 이전 사용자/그룹 후보가 같은 응답에 남던 결함을 수정했다. 최종 권한으로 목록을 재필터링하고 공장별 허용 사용자·본인·사용자/그룹의 같은 ID를 보존한다. [재현·실패 먼저 확인·검증](evals/v4-ui-20260930.md#workspace-directory-revocation-20261016).

- 업무 화면 조회의 같은 SQLite snapshot 안에서 권한/설정 원본 행과 이미 만든 선택 상세를 재사용하고 운영 기록 검색 인덱스4개를 추가했다. 현재 사용자 권한 재검사·기존 API 응답·자료 형식을 유지하며 합성500건 조회에서 약29~31%의 서비스 처리 시간 감소를 관찰했다. [전후 측정·회귀·한계](evals/v4-ui-20260930.md#workspace-read-performance-20261016).

- #96 Claude 재검토와 Figma C51에 맞춰 버전 변경 안내의 조사를 고치고 공용 찾기의 중복 ‘완결성 · 한 쪽’ 줄을 제거했다. 사용자 결정으로 기존 장애 중 제한적 관리를 ST-ADMIN-8에 확정했으며, 자동 회차 판정·부분 확정 집계·이전 방식의 확정한 부분 목록 인자 전달을 명세에 옮겼다. 시범 중간 측정과 검토 한계는 [평가 기록](evals/v4-ui-20260930.md#feature-spec-pilot-20261016)에 보존한다. 관리 동작은 바꾸지 않았다.

- 공용 도구 기능 명세 후속 후보: B10/S1 문구·권한별 표시, 읽기 재조회, 사람이 확정한 부분 결과의 다음 작업·회차 종료, 공용 찾기 0건·0개 완료를 구현했다. 서버·화면 상태 문구를 한 원본으로 연결하고 기존 조회 출처·이전 방식 0개 거부를 보존했다. #93 병합본에는 포함되지 않은 후속 Draft #96이며 [검증·미확인·동시 작업 경계](evals/v4-ui-20260930.md#shared-tools-spec-20261016)에 기록한다.

- #96 실제 화면 대조로 확인 전 중립색·조회 꼬리표 배치를 보완하고, 새 부분 확정 계약과 달랐던 기존 Jira·화면 관측 시험을 갱신했다. Windows 검사 시간 초과를 막기 위해 같은 Native 시험을 기존 병렬 묶음 사이에 재배정했으며 시험 수·10분 제한을 유지했다. 최초 실패와 원본 화면은 위 평가 기록에 보존한다.

- #93 버전·조회 보완: 갱신 뒤 종료 회차 근거의 현재 권한 조회, 계획/시작 간 버전 변경 거부, 예약 게시본/대상 작업에 맞는 자동 사용 표시, 공용 발견 장애 격리를 추가했다. [회귀·첫 실패](evals/v4-ui-20260930.md#shared-tools-merge-review-20261016).

- #93 최종 경계: 자동 실행 공용 인자 사전 검사, 선택 회차와 선언 근거의 조회 범위, 다른 시스템 사용처 이동을 보완했다. 검색0건의 기존 확정 보류 정책을 운영 안내에 명시했다. [회귀/CI](evals/v4-ui-20260930.md#shared-tools-merge-review-20261016).

- 공용 도구의 제외 작업 pin·결과 판정 호환·장애 중 사용 중지/권한 회수 경계를 보완했다. #91과 C45 통합 화면 시험은 실제 B10-2 출발 칸을 감시하며 첫 실패 증거를 보존했다.

- #93 병합 전 검토: 공용 도구의 필수 인자/자료형을 게시 전에 확인하고, 선택한 실행 범위만 도구 버전을 확정하며, 직접 수정한 입력 연결을 재선택에서도 보존한다. [첫 실패·회귀](evals/v4-ui-20260930.md#shared-tools-merge-review-20261016).

- #93 재검토: 이전 방식→공용 도구의 불필요한 인자 연결 정리, 게시 시 입력 키 검사·미지원 목록 연결 차단, 관리자 운영 안내, 확인창 변경 요약·그룹/담당 줄 분리를 추가했다. [회귀·화면·CI 검증](evals/v4-ui-20260930.md#shared-tools-rereview-20261016).

- #93 검토7건: 동일 참조 재확인/중지 상태 보존, 도구 교체 시 자동 입력 출처 정리, 설치·권한·설정 원인 구분, 빈 검색 empty, 도우미 요약 실패 격리, B10 한글 입력·항목별 비교·Native 제목, Confluence2개 시범 범위와 함수 호환 회귀를 반영했다. [최초 실패·검증 경계](evals/v4-ui-20260930.md#shared-tools-review-20261016).
- 기능별 명세를 시범 도입했다. 공용 도구의 입력 조건·상태 변화·권한·저장/반영 시점·완료 기준을 [docs/specs/shared-tools.md](docs/legacy/shared-tools.md)에 모으고, 화면 배치·문구·상태 표현은 Figma B10-1·2·5 명세 카드에서 규칙 ID로 연결한다. 결정 과정과 검증 증거는 이슈·PR에 둔다. 작성 중 찾은 결정 필요 항목(부분 결과 뒤 다음 작업과 회차 종료, 찾기 0건 판정 등)과 구현 차이를 명세에 남겼다.
- Figma 워크-2에 B10-1·2·5 명세 카드와 화면 번호를 만들고(C49) 명세 머리에 연결했다. 카드는 PR #93 코드·증거 화면과 대조한 차이만 ‘다름’으로 표시한다. 시범 효과는 명세 없이 구현한 PR #93 리뷰 3회의 분류를 기준선으로 다음 구현 PR과 비교한다. [기준선·비교 방법](evals/v4-ui-20260930.md#feature-spec-pilot-20261016).
- 사용자 결정: 사람이 확정한 부분 결과로 다음 작업 시작과 회차 종료를 허용하고 부분 결과 표시는 기록에 남긴다(공용·이전 방식 읽기 공통). 공용 도구 찾기의 0건·0개 선택은 담당자가 확인하면 완료다. 찾기 결과가 늘 부분 결과라 찾기 작업이 든 절차를 완료로 닫을 수 없던 문제를 구현 전에 정한 것이다. 명세는 #93에 합쳐 구현과 함께 검토한다. [결정과 규칙](docs/legacy/shared-tools.md#st-open).

## 2026-10-15

- #92 1단계-1: Confluence 조회2개를 원본 검증·그룹 지정·근거 확인하는 공용 도구와 회차별 버전 참조를 추가했다. 기존 시스템별 계약과 이미 설치된 ees.13/ees.14의 복원 파일 목록은 유지하고 B10 목록/상세/작업 선택 및 C45 메뉴를 연결한다. [검증 진행/미확인](evals/v4-ui-20260930.md#shared-tools-phase1-evidence-20261015).

- Native의 다른 목적지로 돌아올 때 새 접근 확인 전 캐시 노출을 막고, 경로 이동 실패 시 Native 화면 선택과 재시도 안내를 복구했다. 새 선택·계정 경계를 포함한 조회 실패 복구를 포함한 회귀7개를 추가했다.

- #91에 main `8a4a716`을 merge commit으로 통합하며 #90·#91 양쪽 기록과 증거를 보존했다. 제품·시험 코드를 유지하고 목적지 선택·기존 Native 및 최종 CI를 다시 검증한다. [통합 평가](evals/v4-ui-20260930.md#native-return-selection-evidence-20261015).

- #88·#89 병합 main `d4f1806` 사내 적용과 Native 복귀 시 이전 메뉴/작성기 재표시를 사용자 확인으로 기록했다. 수정 전 controller에서 목적지18조합 실패·보호5개 통과를 먼저 확인하고, 첫 목적지 선택과 이전 오른쪽 칸0건을 검증할 aria-current 프레임 감시·1초 지연9조합을 추가했다. 수정본·실제 브라우저·최종 CI의 결과는 [이번 평가](evals/v4-ui-20260930.md#native-return-selection-evidence-20261015)에서 별도 판정한다.
- #53 초기 설계·미실행 평가와 #72 사용자 복구 보고를 현재 평가 기록에 연결하고, #90의 main CI·배포 증거를 보존해 오래된 문서 PR의 종료 근거를 정리했다. 과거 STATUS·초기 설계를 현재 구현 계약으로 복원하지 않으며 #91 제품 수정은 별도다. [보존 범위·처리 기준](evals/v4-ui-20260930.md#open-pr-cleanup-20261015).

- #88 통합 적용 안내를 줄이고 CI가 실제 길이의 SHA·해시·바이트·Actions 링크를 채운 블록의 2,500자 제한과 PowerShell 구문을 확인하도록 보완했다. [재현·검증](evals/v4-ui-20260930.md#apply-block-length-20261015).
- #88 검토에 따라 처음 받는 범위의 목록에만 받는 중을 표시하고 응답 전 없음/0개를 숨겼다. 받은 범위의 목록·공용 도구/예약과 R11·작성 상태를 유지한다. [최초 실패·보완 검증](evals/v4-ui-20260930.md#scope-review-evidence-20261015).
- system_id 없는 선택 metadata는 보이는 시스템의 공장만 제공하고, 공장 검색0개 안내를 보완했다. 이미 증명한42cc756 음성 대조는 CI 상시 단계/actions:read에서 제거하고 기존 증거를 보존했다.
- 단일 사내 적용 템플릿에 Work 도구 설정 확인→지금 프로그램 원본으로 바꾸기를 직접 넣고 둘째 회신 줄에 work_tool 결과를 포함했다.
- #89 검토에 따라 알려진 Work 원본 인식만 줄바꿈·양끝 공백 차이를 허용하고 ready·갱신·백업·복원은 정확한 바이트를 유지했다. 불일치 창에 쉬운 설명과 등록 해시8자리 전달 행동을 추가했다. [실패 대조·정확 복원 경계](evals/v4-ui-20260930.md#work-tool-review-evidence-20261015).
- 이번42cc756 기준 적용에서는 Work 출하 파일이 같음을 명시하고, 적용 요약과 관계없이 설정 확인과 둘째 줄 work_tool 결과를 안내한다.

## 2026-10-14

- Figma R11/C42에 따라 업무 메뉴의 ‘워크플로우 찾기’와 연결 대화상자, 대화 위쪽 막대의 ‘참고’·‘일반 대화’를 제거했다. 업무 패널이 닫혀 있을 때만 글자 있는 열기 단추를 표시하고, 열기/닫기에서 패널과 단추 사이의 포커스를 옮긴다. 패널 가시성 변경을 업무 선택과 분리해 새 절차 시작 화면·대화 참고·작성값을 보존하며 Native 새 대화·임시 채팅·제어는 유지한다. [검증 경계와 첫 실패](evals/v4-ui-20260930.md#r11-toolbar-evidence-20261014).
- Figma A2/C41에 따라 공장·시스템 선택을 각 칸 아래 단일 드롭다운으로 바꿨다. 워크스페이스는 관리 시스템만 보이고, 공장8개 검색·선택 체크·담당/참여·권한 없음·키보드/포커스·최대360px 내부 스크롤을 제공한다. 실제 서버의 최소 선택 정보로 권한 없는 이름도 표시하되 상세·설정·명령의 인가는 유지한다. 범위 변경에서도 작성값·펼침과 이미 준비된 업무 화면을 유지하도록 실제 Native 회귀를 추가했다. [검증과 미실행 경계](evals/v4-ui-20260930.md#scope-dropdown-evidence-20261014).
- 2-1 후속으로 경로 변경 때 마지막 업무 상태를 유지하고 Native 권한 snapshot을 분리했다. 같은 로그인 세션에서 이미 연 업무 대상은 유지한 상태로 재조회하며 계정/권한 변경과 늦은 응답 차단을 보존한다.
- 같은 대상 패널의 변경 부분만 갱신하고 펼침·스크롤·작성 중 값을 보존하도록 했다. 프레임 감시에는 원래 Native 화면뿐 아니라 EES 메뉴·패널 로딩 표시도 포함하며, 실제 기준본 실패/수정본 통과는 [이번 검증 기록](evals/v4-ui-20260930.md#navigation-state-evidence-20261014)에서 별도 판정한다.
- 첫 CI에서 발견한 실행 근거 조회 실패·의미상 권한 거부의 캐시 노출을 보완했다. 응답 코드까지 접근 거부로 분류하고 확인할 수 없는 결과·과거 입력·대화 참고와 캐시 복원을 차단하며, 정상 재조회 대기와 작성기 미저장 값 보존을 유지한다. 전체 제품 시험은 캐시 컨테이너 대신 알려진 진행 건의 실제 표시를 기다리며 기존4개 검증 조건을 보존한다. 첫 실패와 보완 head 재검은 평가 기록에서 구분한다.
- 병합 뒤 전달할 적용 안내는 브라우저 링크 열기·완료 ZIP 최대15분 대기·정확한 크기/해시 검사와 기존 Upgrade를 한 블록으로 묶었다. 사내 적용 완료로 보고된 예상 기존 원본 `42cc756`을 검사하고, 확정 전 자리표시자로 실행을 차단한다.
- Work 도구 설정에 알려진 이전 제품 원본/고정 편집기 정렬본의 동일 ID 갱신과 비공개 원본 복원을 추가했다. 코드만 바꾸고 이름·소유자·권한·설정을 보존하며 모르는 원본·동시 편집·프로그램 교체를 차단한다. 갱신 뒤 백업 완료 기록이 실패해도 정확한 상태 지문으로 복원할 수 있다. [main 음성 대조·수정 검증·사내 미확인](evals/v4-ui-20260930.md#work-tool-update-evidence-20261014).
- 성공 적용 전후 출하 Work 도구 파일 차이가 있으면 `work_tool=update_needed`와 설정 확인 안내를 추가하고03/07의 관리자 준비 절차를 갱신했다. 기존 Native 자산을 자동으로 바꾸지 않는다.
- #87 검토에 따라 버튼 질문과 직접 입력 답변의 이름·모양을 Native 모델 표시로 통일했다. 기존 대화에는 입력창 위 세 질문만 두고, 빈 대화의 안내 전체는 유지한다.
- 도우미 사용 불가 안내를 C36 아이콘·문장 모양으로 질문 바로 위에 옮기고 대체 문구를 관리자에게 확인 요청하는 내용으로 맞췄다. 즉시 전송·문맥 참고·작성 중 글/첨부와 권한 보호는 유지한다.

## 2026-10-13

- #83 2-2에서 새 절차의 안내·질문을 가운데 대화로 옮기고 질문/도움말 버튼의 즉시 전송·고정 참고·입력/첨부 보존을 같은 경로로 처리한다. 답변 중 중복 전송과 미연결/권한 부족의 전송을 막는다.
- 도우미는 공통 도움말 설명만 수행하도록 요청별 도구·기능 범위와 저장 전 권한 검사를 분리한다. 기존 Native 정책 필터·등록 자산·사용자 선택은 유지하며 말로 초안 만들기는 포함하지 않는다.
- #83 2-1에서 세 영역과 왼쪽 메뉴·이동을 고정 Open WebUI 소스 컴포넌트로 옮겼다. 전역 DOM 감시·원래 메뉴 이동/숨김과4초 가림을 제거하고 임시 오른쪽 렌더는 소스가 제공한 영역 안으로 한정했다. Native 대화 호스트를 메뉴 이동에도 유지해 입력·이미지·진행 중 첨부를 보존하며, 이전 계정의 늦은 초안 저장을 차단한다.
- 프런트엔드·branding·ZIP 목록을 공백 없는 JSON으로 생성하고 출력 전1MiB를 검사한다. 기존 파일/해시/경로 검증·읽기 상한과 과거 목록/Restore 호환은 유지한다. 사내 main4e89341 적용 성공 보고와 이동 중 덮어 그리기 관측·미확인 항목을 [평가 기록](evals/v4-ui-20260930.md#source-phase2-internal-20261013)에 남겼다.
- 다른 탭의 로그인 변경은 소스 lifecycle에서 확인한다. 확인 중 이전 화면과 업무 요청을 막고, 계정 변경/로그아웃이 확인되면 Native를 새 계정으로 초기화한다. 동일 계정의 인증 갱신과 확인 실패에서는 작성 중 글·첨부를 보존한다. 기존 Native 검사도 소스 화면의 실제 영역·모델·초점으로 이전했으며, Windows의 누적 시간 초과 검사는 같은 ID/기준을 별도 필수 묶음으로 나눴다.

- #85 보완 CI의 Windows 전체 작업 시간 초과에 따라 실제 wheel 검사1개를 양 OS의 별도 필수 묶음으로 분리했다. 기존 설치/복구71개·10분 제한·검증식·필수 집계를 유지하며 준비/검사 시간의 비교와 미완료를 evals에 보존한다.

- #85 검토에 따라 화면의 제품명을 `EES Workflow`로 바꿨다. 등록 자산·코드 식별자·저장 기록은 보존하고 기존 실행 주체는 화면에서만 새 이름으로 표시한다. 새 절차 안내의 세 번째 질문을 빈 절차의 첫 준비 사항으로 바꾸고, 토큰이 없으면 처음부터 브라우저 ZIP을 사용하도록 안내했다.
- #83 설계안에 Native 새로고침 초안 복원 유지, 회차 대화 카드 우선 이전, 기존 자료를 변경하지 않는 제안 상태 기록과 조회 권한, 처리·도우미 부재·오류 표시를 반영했다. A4a의 별도 입력 저장과 제품명 사용 결정을 기록했으며 2단계 구현은 포함하지 않는다.
- #83 1단계에서 Open WebUI0.11.3 소스 SHA·lock·Node22.16.0/npm10.9.2와 소스 패치를 고정했다. 공식 wheel/원본 소스의 Native 동작을 먼저 비교하고, 패치 프런트엔드를 빌드해 기존 Python wheel·ZIP에 묶는다. 컴파일된 JS/CSS/HTML 바이트 치환은 제거하고 전체 frontend bytes/manifest·라이선스·고정 Pyodide 검증을 유지한다.
- `.14`/`_ees14`로 프로그램 경계를 올렸다. 기존 EES 런타임·Native 연결을 유지하며 인증된 대화 첫 로드의 숨김을 실제 렌더 완료 또는4초 제한으로 해제한다. 첫 CI에서 확인한 개인 설정·자동 버전 안내의 초점 충돌을 막도록 Native 모달 표시를 보존한다. 새 절차 안내를 예시 복사/빈 절차와 현재 대화 기능의 범위에 맞췄다. 새 구조 화면 이전은 포함하지 않는다.
- CI ZIP Upgrade에 검증 백업/기록과 SHA 고정을 추가했다. 브라우저의 검토된 바깥 Actions ZIP도 해시 확인 뒤 같은 절차로 적용하며, 종료 복구에서 wrapper·artifact SHA와 호환 입력을 구분한다. `.14` TrialCommit은 다운로드·Stop 전에 거부하고 `.13` inventory·프로그램 Restore를 보존한다.
- #84를 따른 화면 아키텍처 8문항과 A4의 별도 입력 저장안을 #83에 게시했다. 설계안 확정과 실제 사내 적용은 별도이며 [검증·첫 실패·한계](evals/v4-ui-20260930.md#source-frontend-phase1-evidence-20261013)를 보존한다.

## 2026-10-12

- 사내290자 원본 준비 실패에 대응해 임시 worktree를 clone 부모의 짧은 고유 폴더로 분리하고 Windows UTF-16 파일/디렉터리 길이를 생성 전에 검사한다. 원본 전체 바이트 검사와 state_root의 ZIP·복구 계약을 유지하며 부분 생성·정리 실패 때 무관한 폴더를 보존한다. Windows 정책0에서 기존 경로 실패와 새 준비 경로를 대조하는 CI 회귀를 추가했다. 코드 검증과 사내 적용 성공은 구분한다.

- 사내 Status로 PR #76 설치 원본과 `valid=true / running=true`가 확인돼 적용 안내의 예상 SHA 한 줄을 정정했다. Update·Stop 전 중단과 이전 main hover 검사 실패를 기존 evals에 보존한다. 이후 긴 경로 보완을 같은 PR #82에 포함했고, 사용자 검토에 따라 적용 대상을 해당 PR의 병합 SHA(main CI 성공 후 #78에서 확정)로 바꿨다. 예상 설치 SHA와 적용·복구 블록 원문은 유지한다.

- PR81 검토에 따라 이번 Upgrade 종료 실패와 동일 SHA를 확인·보존하는 명시 복구 블록을 추가하고, 적용/복구 두 블록 모두 Windows에서 구문과2,500자 한도를 검사한다. 읽기 도구 확인의8자 이상 검토 근거 예시를 안내했다. 기존 복구 도구와 사용자 실행 선택은 유지한다.

- 사내 ees.12에서 현재 main으로 적용할 단일 안내·stage/code별 실패 대응·프로그램/업무 DB 복원 경계와 확인5개를 정리했다. 첫 업무는 기존 읽기 기능·AI초안·사람 확인의 수시 절차를 비관리 팀원이 완료하도록 안내한다.
- 등록 Python의 Asia/Seoul 시간대 자료를 공통 Upgrade 사전 검사에 포함했다. 누락·시간 초과·실행 실패를 서버 종료 전에 차단하며 설치나 자동 복구를 추가하지 않는다.
- 기존8027 ees.12 회귀를 유지하면서 실제3a51의 Linux·Windows 적용/Restore와 이전 기록·새업무 테이블 보존 검사를 추가했다. [검증과 한계](evals/v4-ui-20260930.md#internal-pilot-prep-20261012).

- Native 도구 저장 검사에서400ms 뒤 도착할 수 있는 개인 메뉴 상태 저장을 업무 명령 횟수와 구분했다. 제품 동작은 유지하며 실제 도구 저장1회와 다른 업무 명령 차단 조건을 보존한다.

- [#78 Q5 결정](https://github.com/knadalkim-a11y/team-agent-poc/issues/78#issuecomment-6115636532)에 따라 관리자 설정의 Native 배경막·창 안 초점 제한을 유지한다. 창 밖 메뉴 클릭을 지원한다고 안내하지 않도록 기록을 명확히 했다. 제품 코드·기존 복귀 경로는 그대로다.
- 다음 순서는 C18 PR2 대신 사내 적용 준비와 실제 업무1건 완료를 우선한다. 준비 PR의 검토·병합 뒤 사용자가 사내에서 실행하며, 새 기능 PR은 이후 최신 main에서 시작한다.

## 2026-10-11

- C18 설계 검토에 따라 AI 설정이 보이지 않을 때 요청할 그룹 권한을 빠른 시작에 명시하고, 스킬 메뉴 대상을 배열 순서 대신 id로 조회하도록 정리했다. 실제 관리자 창의 Tab·Shift+Tab 순환 회귀를 추가했고, Native 배경막의 메뉴 클릭 차단은 별도 관측으로 [기록](evals/v4-ui-20260930.md#c18-review-focus-20261011)했다.
- C18 PR 1은 업무 만들기·AI 설정·관리자만 메뉴를 제공하고, Native workspace 화면에서도 EES 메뉴를 유지한다. 별도 복귀 줄을 없애고 메뉴/Back/원래 설정 닫기로 같은 문서의 작업 위치와 작성 중 값을 보존한다. 팀원 자산4종은 후속 EES 편집기 전에 원래 화면으로 열린다.
- C21/C33의 회색 업무 패널·흰 카드/입력·구분되는 hover, Native 설정/개인 키 창의 색·글꼴을 반영했다. 원본 메뉴 SVG4개를 패키징하고 이전 프로그램112/114/115개 inventory의 검증·복원 경계를 유지했다.
- 설정 모달의 개인 탭 전환·일시 조회 실패·분리된 입력폼 capture의 관련 회귀를 보완했다. [계약](docs/mockups/ees-work/TASK.md#merge-ui-20261011), [검증과 한계](evals/v4-ui-20260930.md#merge-ui-evidence-20261011).

## 2026-10-06

- C15 기준으로 워크스페이스를 업무 만들기·Open WebUI에서 열기·관리자만으로 묶고, 현재 Native 기본·그룹 권한에 맞는 항목만 표시한다. 원래 스킬/모델/지식/프롬프트/도구와 관리자 설정 화면을 직접 열며 EES 경유 때만 복귀 줄을 제공한다. [메뉴 안내](docs/legacy/03-openwebui-native-agent.md#menu-integration-20261006), [계약과 권한 경계](docs/mockups/ees-work/TASK.md#menu-integration-20261006).
- Native 관리자 설정의 모달 redirect를 처리하고 같은 계정·대화의 작성 중인 값으로 돌아오게 했다. 계정 전환 뒤 남던 이동 busy를 operation별로 분리했다. 관측 가능한 이미지·업로드 첨부는 이동을 차단하고 안내하며, 최초 FileReader 준비 구간은 원본 신호의 한계로 남긴다. [최초 관측과 검증](evals/v4-ui-20260930.md#menu-integration-evidence-20261006).

- 메뉴 통합 첫 CI에서 발견된 기존 DOM 시험의 권한 누락과 공식 wheel 시험의 CSS 아이콘 목록 누락을 보완했다. 제품 권한·해시 변환과 독립 검증 조건은 유지하고 최초 양 OS 실패를 기록했다.

- 새 절차를 예시 3개 또는 이름만 입력하는 빈 초안에서 시작하도록 했다. 서버 공통 원본의 새 ID 복사·미연결 게시 차단·일정 제안만 제공하며 기존 불변 게시본을 보존한다. 시작 질문은 Native 대화 입력창에만 채운다. [사용 안내](docs/legacy/03-openwebui-native-agent.md#procedure-examples-20261006), [구현 범위](docs/mockups/ees-work/TASK.md#procedure-examples-20261006).
- 새 예시 JSON을 포함한 115개 파일을 신규 번들에 요구하고, 인증된 이전 ees.13의 112/114개 목록은 업데이트·Restore에 허용했다. 기존 복사 시 단계별 일정 참조 ID도 새 단계 ID로 바꾸도록 보완했다.
- 첫 CI에서 이름 입력 직후 생성 버튼의 첫 클릭이 유실되는 문제와 직접 관련된 도구 저장 경로의 같은 결함을 재현했다. 입력창의 change 처리에서 눌린 버튼을 교체하지 않도록 보완하고, 초점을 유지한 실제 입력→첫 클릭을 회귀 조건으로 추가했다. [최초 실패와 조치](evals/v4-ui-20260930.md#procedure-examples-evidence-20261006).

- 공통 도움말 JSON을 화면 말풍선과 기존 대화 조회가 함께 사용하도록 했다. 도구 화면은 도움말 조회만 대화에 노출하며, 용어·현재 초안 문맥을 Native 입력창에 채우고 사용자가 직접 보내도록 한다. 기존 공개 Tool 이름·인자·등록 원본은 유지한다.
- 새 도구를 합성 예시 또는 현재 연결 기능에서 시작하고, 기능별 종류·상태 조회·담당자 후보·확인 요청 조건을 쉬운 말로 표시한다. 정보 읽기 가이드만 선택으로 바꾸고 요청/직접 실행 계약은 유지했다. 숨긴 시간 값과 기존 사용자 자료를 보존하며, Native 검사 중 계약 변경을 revision으로 차단한다. [사용 안내](docs/legacy/03-openwebui-native-agent.md#easy-tool-authoring-20261006), [구현 범위](docs/mockups/ees-work/TASK.md#easy-authoring-20261006).

- PR #74 첫 자동 CI의 기존 Q1 폭 검사에서 504px와 503.984375px의 차이를 확인했다. 해당 flex 잔여 폭에만 1/64px 오차를 허용하고 고정 너비·인접 경계·화면 끝·가로 넘침 검사를 유지·보강했다. 제품 레이아웃은 변경하지 않았다.

- 사내 HTTP에서 `crypto.randomUUID`가 없어 초안 생성 등이 실패하는 경로를 공통 `workUI.newId()`로 보완했다. 지원 환경은 기존 randomUUID를 사용하고 미지원 환경은 `getRandomValues` 기반 UUIDv4를 사용한다. 작성·요청·개인 UI·대화 문맥의 직접 호출 10곳을 전환하고 기존 요청 재사용과 저장 계약을 유지했다.
- Node 110개·실제 빌드 Native 작성 왕복 1개·strict 패키징 2개를 확인했다. 수정 전 신규 7개 실패와 loopback 보안 문맥에서 randomUUID만 미제공한 시험의 한계는 [평가 기록](evals/v4-ui-20260930.md#work-http-id-20261006)에 남겼다. 실제 사내 HTTP·Windows 적용 성공이나 원격 CI 완료를 뜻하지 않는다.

## 2026-10-05

- 후속 자동 CI에서 드러난 게시 전 확인 시험의 이전 선택자·준비 경합을 바로잡고, 현재 대화 카드의 기준 시각을 저장·복원하도록 보완했다. 서버는 클라이언트가 보낸 시각 대신 확인한 절차/진행 건의 저장 시각을 사용한다.
- 같은 Draft PR #73에 Figma C08~C12 후속을 반영했다. 수시 업무 진행/새 시작, 작업별 판정 규칙과 일괄 확정, 게시 전 차단·확인 권장 분류, 확인 항목·사람 확인 표시와 부분 결과 출처를 연결했다.
- 일정 회차는 직전 미완료와 무관하게 예정 시각에 열리며 과거 snapshot은 유지한다. 요청 입력은 도구 정의를 따르고 사유는 별도 보존한다. A7 초안 자동 저장·대화 카드 시각과 Q1 개인 폭·반응형·대비·하단 행동 바를 보완했다.
- 직접 실행 예외 도구는 검토 계약과 미연결 차단을 추가했다. 외부 EES/송부/미승인 CR/휴일 자료의 확인 필요와 사용자 결정이 필요한 유형 통합·넓힌 패널 정책·검토 중 버튼은 보류한다. [범위 표](docs/mockups/ees-work/TASK.md#figma-followup-20261005)와 [실패·검증 근거](evals/v4-ui-20260930.md#figma-followup-20261005)를 보존하며 Open WebUI0.11.3 유지·병합/사내 적용 없음의 경계는 그대로다.

## 2026-10-02

- 후속 Figma 전체27프레임 기준으로 일정 미리보기/예약·회차 snapshot, 목록 원자 확정/수동 출처, 검토문 자동 저장/불변 판정, 송부 차단, 제한 읽기 재조회, 정확한 과거 기록의 Native 대화 참조를 연결했다. 원본 SVG10개를 포함한 패키지 inventory와 포커스·저장 경합을 보완했다. [환경 유실·정확한 제품 복구·새 검증 경계](evals/v4-ui-20260930.md#integrated-recovery-20261002)를 기존 실패 이력과 함께 기록한다.

- [통합 구현 계약](docs/mockups/ees-work/TASK.md#integrated-work-20261002)에 따라 기본 시연 콘텐츠와 재등록 경로를 정리하고, Native 대화 양쪽에 공통 탐색·절차 작성·업무 패널을 연결했다. Figma의 현재 20개 프레임·규칙과 원본 자산을 비교 기준으로 기록하며 변경 가능한 설계도라는 전제를 유지한다.
- 기존 Native 인증·도구·개인 설정과 업무 SQLite를 재사용해 초안/불변 게시본/진행 건/실행 시도/사람 판정, 공장 설정·명시적 공유·담당 claim·현재 원본 권한, 예약/lease·재기동 복원·요청 intent/접수/효과 확인을 구분했다. 선행 작업 재실행 뒤 오래된 후속 근거를 확정하지 못하게 실행 당시 참조를 보존·검사한다.
- AI의 절차·입력 제안과 저장·게시·실행을 분리하고, 중앙 Native 대화의 공통 Work 도구를 관리자의 명시적 원본/권한 확인으로 등록하도록 했다. 기존 등록본·개인 PAT를 덮지 않는다. GitHub/Jira/Confluence와 기반 모델 연결을 유지하며, Jira CR·첨부 계약 및 배포 점검 흐름은 개발용 HTTP/모델로 검증한다.
- 폐기 자산의 미리보기·백업·계획 해시 확인·복구와 이전 프로그램 Apply/Resume/Restore를 구분했다. 긴 자동 검사는 기존 보호 조건과 시험 ID 대응을 유지하는 묶음으로 나눴다. [실제 제품 검수·실패/수정·최종 판정](evals/v4-ui-20260930.md#integrated-work-evidence-20261002)은 별도 기록하며 사내 적용·자산 삭제·병합은 수행하지 않았다.

## 2026-10-01

- Step 0-B 잔여 검증에서 CSS의 승인된 아이콘 해시와 나머지 바이트 보존을 독립 검사하고, 프로필 내부 고정 한글 글꼴·실패 화면 수집·현재 Native 컨트롤을 사용하는 시험 준비를 보완했다. Windows 두 실패는 별도 프로세스와 패키지/소스 증거로 분리 진단한다. 제품 변경·Step 1 구현이 아니며 실패와 미확인 범위는 [검증 기록](evals/v4-ui-20260930.md#restructure-step0b-residual-20261001)에 남긴다.
- EES Work [Step 0-B 기본 계약](docs/mockups/ees-work/TASK.md#restructure-step0b-20261001)을 기록했다. 초안/게시 버전, 진행 건/개인 대화, 업무 설정/진행 입력, 실행 시도 보존과 사람 확인·서버 확정 경계를 구분한다. 상세 DB/API·공유 정책은 미확정이며 제품 기능을 구현한 변경은 아니다.
- 시험 배포의 `trial-build-*` 보관 ZIP을 종료 복구가 기존 `upgrade-*` 경로로만 검사해 거부하는 결함을 수정했다. 원래 실패의 local_trial 표식과 실제 생성 경로를 함께 검증하며 원본 요청·ZIP과 종료/백업 보호를 유지한다. [최초 실패·생성/소비 경로 회귀](evals/v4-ui-20260930.md#v4-retained-bundle-20261001).
- V4 재배포 종료 실패 뒤 기존 명시적 단일 서버 복구에 검증 백업을 연결했다. 종료 완료와 DB/WAL·사용자 자료·키의 백업 및 기록이 모두 성공해야 보관 ZIP을 적용하며, 실패 요약에 종료·프로그램 변경·백업 상태를 각각 남긴다. 일반 Stop의 자동 강제 종료·자산 재등록·DB 복원은 추가하지 않는다. [현재 사건·검사와 사내 미실행](evals/v4-ui-20260930.md#v4-stop-timeout-20261001).

## 2026-09-30

- 사내 V4 화면 파손 보고 뒤 확인한 스타일 활성화·Native 빈 대화 입력 배치·검색/경로·상세 스크롤·폭 조합 결함을 같은 후속 Draft PR #69에서 수정했다. Sidebar와 열린 업무 패널의 스타일 범위를 분리하고 기존 Native 입력/모델/사용자 질문을 보존한다. [수정·회귀·실제 제품 검사 차단](evals/v4-ui-20260930.md#v4-ui-breakage-fix)은 구분하며, 이번 수정의 병합·사내 재배포는 수행하지 않았다.
- [4차 UI](docs/mockups/ees-work/TASK.md#v4-ui-20260930)의 왼쪽 탐색·중앙 상태별 목록/작업 상세·오른쪽 Native Assistant를 구성했다. Figma V4 토큰·텍스트 규격·원본 SVG 33개를 자체 제공하며, 상세의 300px 정보 칸과 본문 하단 행동 바를 연결했다.
- 기존 schema와 저장/승인/실행/판정 서비스를 재사용했다. Native Tool 입력 도움은 저장 전 초안·근거·되돌리기로 연결하고 메시지 당시 참고를 기존 메시지 meta에 보존한다. 저장은 실행을 시작하지 않으며 모의 통과를 실제 완료와 구분한다.
- 잘못된 JSON 초안의 미리보기→첫 진행 건 이동, 선택 입력 삭제/동시 수정/AI 늦은 응답, 권한/조회 실패 뒤 표시, 키보드 조작·목록 복귀를 보완하고 관련 회귀를 추가했다. [V4 검증 기록](evals/v4-ui-20260930.md)은 자동 검사와 실제 Native 미실행을 구분한다. PDF/Figma 원본·사용자 자산·기존 Git/배포 계약은 변경하지 않았다.

## 2026-09-29

- C안 업무패널의 절차 편집은 조회 시스템 대신 process ID로 기존 권한 API에서 실제 소유 시스템을 확인하도록 수정했다. 원본·권한·진행 기록은 유지한다.

- [C안 전체 화면 시각 보완](docs/mockups/ees-work/TASK.md#c-visual-match-20260929)에서 실제 Native sidebar·메시지·입력창과 기존 업무 패널의 비례·글꼴·간격·자산을 지정 Figma C에 맞춤. J 입력/결과 가까이에 단일 행동 영역을 두고 P/T 집계·검색/필터·목록·상세 창을 정돈함. 기존 사용자 폭/닫힘 설정·대화/첨부·도구/모델·Workspace/권한·실제 수치/판정은 보존함. 변경 Native 자산을 내용 해시 경로로 구분하고 ees.12 승인·구형 프로그램 Restore 계약은 유지함. [실제 제품 비교·기능 회귀·남은 시각 차이](evals/c-design-phase3-20260929.md#c-visual-match-20260929)를 분리하며 사용자 시각 확인 전 Draft를 유지함. #66 재개·병합·재배포·사내 변경은 없음.

- PR #66의 [남은 Native composer gate](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#c-design-composer-merge-20260929)를 실제 공식 앱/임시 DB의 입력·보내기 클릭으로 검증함. 기존 대화 이어 보내기와 새 대화의 요청/응답·저장/새로고침·대상 연결·중복 부재를 확인했고 제품 코드는 바꾸지 않음. 이번 사용자 승인에 맞춰 조건부 병합과 정확한 원본의 [사내 시험 적용·복구 안내](docs/legacy/03-openwebui-native-agent.md#c-design-trial-20260929)를 추가함. 사내 적용 성공은 사용자 결과와 별도 관리함.

- PR #66의 C안 3단계 통합 검수에서 legacy 검토 자료·과거 이력도 조회 실패 뒤 본문과 열린 보조 창에서 숨기도록 보완함. 미저장 글과 저장 기록은 보존하고 현재/과거 건은 각각 성공한 조회로만 다시 표시함. 실제 두 탭 충돌·늦은 이력 응답과 Native 전체 앱 검수를 추가했으며 [최종 판정·실패/재검·미실행](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#c-design-phase3-20260929)을 분리함. 해당 3차 검수 당시 Draft 유지·병합/배포 없음이며 이후 #66 병합은 별도 승인 기록을 따른다.

- PR #66의 과거 Native 실행에 저장 당시 대상/정의와 읽기 전용 맥락을 연결하고, 같은 진행 건의 활성 Native 실행 중 legacy 초안 반영 버튼/제출을 기존 서버 조건에 맞춤. 작성 글과 기록은 보존하며 [실패·제품 경로 재검](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#c-design-phase2-review-20260929)을 구분함.
- [C안 2단계](docs/mockups/ees-work/TASK.md#c-design-phase2-20260929)를 같은 Draft PR #66에서 기존 모든 J 유형·P/T·예외로 확대함. Native 결과/현재 입력/단일 행동/보조 상세를 공통 화면에 연결하고 실제 완료 판정·공개 schema·기존 입력/실행 계약과 완료 복귀를 보존함.
- 상위 범위 완료 오표시와 계획 버튼 소실, UNKNOWN·혼합 범위·활성 Native 중 legacy 쓰기의 불가능한 행동, 조회 실패/권한 회수 뒤 과거 상세 잔류·재조회 복구를 보완함. AI 관찰값에 근거 작업·항목·값·한계를 함께 표시하며 업무 이름별 전용 분기를 만들지 않음.
- [유형별 판정·실패/동일 조건 재검](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#c-design-phase2-20260929), 실제 패키지 브라우저/공식 전체 앱과 합성 HTTP·모델/사내 미실행 경계를 기록함. 3단계 통합 회귀·최종 수락·병합/배포는 별도 지시로 남김.

## 2026-09-28

- PR #66의 완료 영역 복귀를 기존 `panel_back`과 연결해 inline/dock 모두 T 목록 상태·스크롤·행 초점과 P 상위 이동을 보존함. 직접 진입의 잘못된 이력, T 닫기/재열기 위치 소실과 필터에서 사라진 행의 화면 밖 초점을 수정하고 [실패·동일 조건 재검](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#c-design-completed-return-20260928)을 기록함.

- 최신 main의 #65 병합과 해당 PR 배포 준비 상태를 확인해 STATUS의 병합 대기 표현을 바로잡음. 실제 사내 적용 보고와 분리하고 기존 Windows 작업·A안/TR 검증 근거를 보존함.
- [C안 1단계](docs/mockups/ees-work/TASK.md#c-design-phase1-20260928)의 공통 외형·대표 AP 모의 흐름 범위와 후속 2·3단계를 구분함. Figma 9개 상태/역할 실조회와 제품 수락을 분리해 [검증 원본](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#c-design-phase1-20260928)에 기록함. view/CSS의 제목·상태·결과 우선순위와 입력/실행 영역을 정돈하고 기존 실행/저장 계약을 유지함. 실제 판정·중간 실패/수정·후속 단계는 같은 기록에서 구분함.

## 2026-09-25

- PR #65 병합 전 검토에서 UNKNOWN의 일시정지/취소 우회, 전이 근거의 현재 ACL, 대화 간 실행 변경, 관리자 승인 권한 회수 경합을 재현·차단함. 접수 상태·차단 사유·실제 호출 구분·화면 갱신과 작성 입력 연결도 보완함. Native 모델의 추가 문맥 설정을 제한해 선언한 근거 범위를 유지하고, 기존 적용/복원 경로를 사용한 정확한 병합 원본 배포 준비를 연결함. [검토·재검과 실제 배포 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#shared-native-runtime-review-20260925).
- 기존 Native 등록본의 ID·코드·schema·ACL·개인 설정을 재사용하는 공통 실행 bridge를 구현함. 저장 metadata로 기능을 검토/승인하고 현재 버전·권한을 호출 직전 다시 확인하며 Confluence/Jira/GitHub 여섯 읽기 함수를 연결함. 별도 인증·공용 PAT·범용 실행기·도구 복제는 추가하지 않음.
- P/T/J의 계획·공개 입력/결과 연결·업무/최종 validator·영속 run/call/event와 앱 worker를 연결함. 채팅과 기존 A안 패널이 같은 서비스를 사용하며 브라우저 종료·재기동·중복·중단/재개·UNKNOWN/늦은 결과를 구분함. 두 예제와 제한된 AI 근거 정리, 기존 J 편집기의 함수/승인 UI를 추가함.
- ees.12/Pack0.2.14/Specialists0.2.5/Workflow0.4.0으로 구분하고 과거 프로그램의 필수 파일/Restore 계약을 보존함. 새 실행 자료를 구프로그램이 모의 완료로 덮는 경계를 차단함. [TR-01~24의 실제 Native·합성 전송·브라우저·복원·실패/재검](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#shared-native-runtime-20260925)을 구분해 기록함. Windows 셋업과 사내 실행은 수행하지 않음.

## 2026-09-24

- PR #64 병합 전 리뷰에서 Restore 중 구프로그램이 변경/삭제한 P의 게시 기준을 다시 맞출 수 없던 경계와 최종 인가 중 Native 자산이 바뀌는 경합을 보완함. 관리자의 명시적 기준 재확인은 기존 초안을 보존하고 재검/게시를 별도로 요구하며, 쓰기 직전 자산 접근·버전·본문을 재조회함. [최초 재현·재검·배포 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#system-authoring-20260924)을 기록하고 기존 고정 main SHA 적용 가이드를 연결함.
- [시스템 담당 작성권한 v1.1](docs/mockups/ees-work/TASK.md#system-authoring-20260924)을 구현함. Native 개인 user·현재 그룹을 재사용해 시스템별 인가와 선택 P의 초안 저장·검사·원자적 게시를 연결하고, Workspace 관리 권한 0인 담당자는 기존 셸의 **업무 절차**로 진입함. 소유권/충돌·권한 회수·늦은 응답을 보호하며 기존 A안·진행 snapshot·자산/인증을 보존함.
- 기존 전체 초안을 먼저 보존하고 구형 전체 쓰기를 차단함. 새 프로그램 ees.11과 ees.9/10 복원 목록을 구분하고 실제 ees.10→11 프로그램 Apply/Restore·fallback 중 작성 자료의 재업그레이드를 검증함. Pack0.2.13/Specialists0.2.4는 ees.11 allowlist 호환 변경임.
- Native 가입·승인·그룹 지정·일반 이용·P 게시·다른 사용자 이용·회수 및 계정 전환을 합성 데이터로 검사함. Redis 없는 Native 구성의 기존 JWT 유지 한계, 초기 실패/수정/재검과 OP 사내 미확인을 [평가 원본](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#system-authoring-20260924)에 구분함. 초기 구현에서는 실제 계정 변경·main 병합·사내 배포를 수행하지 않았으며, 후속 사용자가 PR #64 병합과 기존 사내 배포 안내를 요청함. 실제 사내 적용은 별도 확인함.

## 2026-09-23

- #61/#62가 병합된 main에서 [A안 상태·실행 상세](docs/mockups/ees-work/TASK.md#a-design-20260923)를 기존 view/CSS에 반영함. 연속 작업면·제목/집계·입력/결과 위계와 읽기 전용 dialog의 크기/독립 스크롤을 정돈하고 Native 가용 폭에 따른 패널 기본 폭과 사용자가 조절한 폭을 함께 보존함. 기존 로고·로컬 폰트·Native/Workspace·업무/저장/권한 계약과 사용자 자산은 유지함.
- 실행 요청 중 결과 대기·중복 차단을 명확히 하고 저장된 빈 출력과 기록 없음의 표시를 구분함. 상세를 열고 갱신될 때 새 시도로 선택이 이동하던 경계와 원 진입 버튼이 재생성되면 초점을 잃던 경계를 보완함. 기존 시도/호출 선택과 같은 업무의 대체 진입 버튼으로 복귀하며 별도 화면/실행 경로를 추가하지 않음. [Figma 조회·제품 수락·실패와 미실행 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#a-design-20260923)를 구분해 기록함.

## 2026-09-22 기준 후속 변경

- 왼쪽 #61 구현을 보존한 오른쪽 후속에서 추천/다음 작업 카드를 제거하고 P의 단계별 수행 내용·문제 분포, T의 조건/사유 펼침·선행 J 이동/목록 복귀, J의 읽기 전용 업무 범위·기존 입력과 결과를 연결함. 사용 구성과 실행 이력/호출별 입력·출력은 진행 건의 고정 정의·기존 모의 실행 기록을 읽으며 현재 폼/편집 초안으로 과거 기록을 채우지 않음. 업무 판정과 형식 확인을 구분하고 출력 형식 검사·개별 호출 버전·외부 원시 응답 등의 미기록을 명시함. 기존 서버/API/저장 계약·개인 인증·Workspace·사용자 자산은 변경하지 않음. 초기 GitHub/Figma metadata 오류는 당시 실패로 보존하며, 같은 날 재개 시 정상화된 조회로 지정 16개 오른쪽 Figma 노드의 context·screenshot을 확인함. 기존 상세 대화상자와 실제 저장 기록만 연결하는 의도된 목업 차이를 명시하고 시각 대조·원격 게시·사내 적용과 구현을 구분함. [오른쪽 기준](docs/mockups/ees-work/TASK.md#right-panel-20260922), [실제 검사·제한](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#right-panel-20260922), [사용과 기록 해석](docs/legacy/03-openwebui-native-agent.md#ees-right-panel-20260922).

- 사용자 병합·배포 안내 요청에 따라 왼쪽 PR #61을 main `cfe5e4d36ca902c8706aed4d07f0cd87ffa16a78`에 병합함. 오른쪽 최종 원본과 실제 사내 설치·기동·화면 보고는 구분함. 기존 Update → Upgrade -TrialCommit의 정확한 main 검증·자동 묶음 준비·ApplyDemo와 프로그램 전용 Restore 경계를 재확인하고, 후보 ZIP은 사전 패키징 검증용이며 사용자의 수동 다운로드는 불필요하다고 [적용 안내](docs/legacy/03-openwebui-native-agent.md#ees-wrapper-trial)에 명시함. 배포 실행 코드·캐시·인증 설정은 변경하지 않음.

- PR #60 병합 main `b1c47643c7a5`에서 첨부 확정안과 Figma `313:680/132/319/515`의 왼쪽 워크플로우 패널을 반영함. 분류·단계의 흰색 바탕, 분류 선택 밑줄, P 전체의 `#dcebf7`·T/J 행의 `#eef5fa` 선택, J 사이에만 얇은 구분선을 적용함. 이전 왼쪽의 진한 청색 선택·청회색 T 제목 기준을 대체하며 기존 단계별 UX·단일 선택·상태·입력/결과/이력은 유지함. CSS를 왼쪽 범위에 한정해 오른쪽·Workspace·실행 버튼·전역 토큰을 보존함. PR #60 적용 안내 뒤 사용자 확인은 이전 적용 확인으로 분리함. 최초 준비 당시 이번 변경의 병합·사내 설치는 포함하지 않았으며, 이후 #61 병합은 위 별도 요청으로 기록함. [확정 기준](docs/mockups/ees-work/TASK.md#sidebar-final-20260922), [새 Native 대조·회귀·미실행](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#sidebar-final-20260922).

- PR #59의 main `c4c6ab8d1df3` 병합·사용자 Upgrade/ApplyDemo·정상 수행 보고를 기록함. 이어 첨부 시각 계층 기준에 따라 P 이름/완료 수를 한 클릭 단위로 통합하고 T 펼침과 선택을 분리함. P/T/J 단일 강한 선택, J 양쪽 여백, 별도 hover/키보드 포커스·상태 배지 대비, 오른쪽 수치/결과·Workspace 편집 제목 우선순위를 보완함. 기존 단계별 UX·입력·실행·대화·권한·저장 계약을 유지함. 준비 당시 미병합이었으나 이후 별도 사용자 승인으로 PR #60을 `b1c47643c7a5`에 병합했으며 최신 왼쪽 표현은 위 확정안으로 대체함. [당시 실제 전후·회귀·실패 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#visual-hierarchy-20260922).

- 같은 날 기존 `3ffad0ff9a00` 구현을 보존해 GitHub/Figma 플러그인 실물 대조를 완료함. 기존 view/CSS에서 공장·시스템 가로 배치, 선택 단계 번호/배경, J 제목·주 버튼, 결과·다음 행동 순서와 Workspace 보조문 줄바꿈을 보완함. Space 길게 누르기 회귀를 추가하고 새 검증 실패/재검증·전체 strict의 기존 EncodingWarning 한계를 [재개 평가](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#step-progress-resume-20260922)에 분리 기록함. 병합·사내 설치 승인은 포함하지 않음.

- Runtime의 재귀 탐색을 워크플로우 요약·단계별 진행표·선택 단계의 작은 작업 목록으로 바꿈. 내부 P/T/J와 Workspace 편집 구조는 유지하며 왼쪽은 작업명+상태만 표시하고 대량 전체 목록·P/T 관리·결과/이력 경로를 보존함. 입력 반영/별도 실행/다음 이동을 분리하고 연속 Enter·이중 클릭으로 새 실행 의도가 만들어지지 않도록 보완함.
- Work 화면의 회색 토큰 덮어쓰기를 제거하고 EES 색상·무테·선택 강조·가시 키보드 포커스를 적용함. 실제 Native 전역 포커스 규칙 충돌을 발견해 Work 영역에서 수정함. Native 준비 완료 뒤 선택기가 비활성으로 남는 갱신 누락과 다른 작업으로 이동할 때 본문 스크롤이 남는 문제를 재현해 보완함. 새 업무 규칙·권한·저장 형식·의존성은 추가하지 않음. Figma/GitHub 연결 실패와 이번 실제 Native 검증·미게시/미배포 경계는 [새 평가 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#step-progress-ux-20260922)에 남김.
- PR #58 원본의 `checkout_changed` 보고·SHA 확인·Upgrade/ApplyDemo 재시도 성공을 기존 평가에 보존하고 STATUS의 오래된 미적용 표기를 사용자 보고에 맞춤. 이전 적용 성공과 이번 후속 변경의 구현/설치를 구분함.

## 2026-09-21

- PR #57 병합 이후 통합 Figma 기준의 첫 베타를 구현함. 워크플로우/단계/작업 용어, 실제 하위 작업 집계·문제 구분·대량 검색/필터/페이지, Workspace 구성·AI 안내 전후 비교·저장/게시 조건을 보완함. 기존 Native 도구/개인 설정을 새 탭에서 재사용하고 사용자 입력·접근 불가 참조·진행 snapshot·이력을 보존함. 외부 도구 미실행의 모의 결과 오표시와 접근 불가 Skill 안내를 수정함. 새 실행기·저장 형식·인증 저장소는 없음. [새 대조·검증과 미배포 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#integrated-work-beta-20260921).

- 같은 PR #57에서 Workspace의 업무별 AI 작성 영역을 기존 인증·모델 API로 연결함. 질문/안내 수정·되돌리기·중단을 구분하고 수행 안내만 미저장 초안에 반영하며 지연 응답·업무 이동·직접 편집·계정 변경 시 새 입력과 기존 자산을 보존함. 근거/검토 자료/업무 기록/진행 요약·고급 설정·게시·revision 충돌을 기존 UI의 대화상자로 보완하고 Esc·Tab·초점 복귀를 실제 브라우저에서 검사함. 추가 프레임워크·서버·DB는 없음. [설계 대조·실패와 최종 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#simplified-work-ux-implementation-20260921).
- 불완전한 시험 wheel이 관측되어 빌더가 닫힌 ZIP의 파일 목록·CRC를 확인한 뒤에만 wheel/manifest를 내보내도록 보완함. 잘린 ZIP의 배포물 공개 차단을 재현·회귀 검사했으며 관측된 파일 불완전성의 근본 원인을 재빌드 성공만으로 단정하지 않음.

- 사용자 요청으로 Work의 개발 검증 환경을 저장소 `.venv` 한 곳과 시험 브라우저 하나로 준비하고 기존 CI 의존성 목록을 재사용함. 공식 wheel 검사의 subprocess 인코딩 누락을 수정하고 Native 브라우저 시험에서 실제 근거·실패 후 이력 열람을 보강함. 새 제품 프레임워크·회사 PC 환경 변경은 없으며 [최초 실패와 환경 준비 후 검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#simplified-work-ux-implementation-20260921)을 보존함.

- Work에서 PR #57의 동작을 재현해 초안 검토 완료 표시, 완료된 하위 업무의 전체 진행 복귀, 사람 확인 버튼의 취소와 AI Tool의 대리 완료 거절을 보완함. Workspace는 입력 즉시 미저장 상태를 표시하고 재조회·업무 이동·자기 저장 응답 중 새 입력 및 접힌 연결을 보존함. 실제 조립한 Work 자산의 내용 해시로 같은 ees.10 버전의 캐시 URL을 구분함. 서비스/DB/권한 계약과 Pack `0.2.12`는 유지하며 [실제 로컬 검사·실패·미실행 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#simplified-work-ux-implementation-20260921)를 기록함. 아래 초기 구현 당시 검사 한계와 구분함.
- Figma의 단순 UX 기준을 기존 Native EES Work view/designer/CSS에 제한적으로 구현함. Runtime에서 P/T/J 기술 badge를 숨기고 업무명·현재 상태·완료 조건·근거·읽기 전용 이력·다음 행동 하나를 우선하며, 사람 확인은 실제 확인 완료 액션으로만 기록하고 미연결 Tool은 `실행 연결 필요`로 표시함. 실패 부모는 `문제 확인` 하나만 제시하고 적용 제외는 현재 상태에 직접 표시함. Workspace는 업무 이름/목적/안내/완료 조건을 먼저 보여주고 기술 연결을 고급 설정으로 접되 초안 저장·게시와 기존 진행 건의 게시 snapshot 계약을 유지함. [구현·검증 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#simplified-work-ux-implementation-20260921).
- 새 서버·프레임워크·저장 계층을 추가하지 않았고 launcher/server 계약과 사용자 대화·Skill·Tool·모델·권한·기존 이력은 변경하지 않음. 기존 관리 EES Prompt에는 선택 업무를 `목적 → 현재 상태 → 다음 행동`으로 설명하는 최소 지침만 추가하고 Agent Pack을 `0.2.12`로 갱신함. V8의 실제 렌더 함수 합성 검증은 수행했으나 checkout 기반 unittest/check_docs, 실제 브라우저/Windows/Open WebUI/사내 LLM은 미실행이며 원격 CI는 9월 생략 방침을 유지함. 초기 계획은 PR 검토 후 현재 개인 PC Dogfooding이었으며, 이번 Work 재개는 PR 갱신까지만 수행함.

## 2026-09-18

- ees.10 시험 Upgrade가 기존 서버 Stop 뒤 `port_check / port_bind / WinError 10048`에서 `changed=false`로 중단된 사건을 분석함. 당시 `port_is_free`의 단발 Windows bind가 일시적인 10048도 즉시 배포 실패로 확정하던 결함을 재현하고, Windows operational bind의 10048만 0.25초 간격·10초 예산·최대 40회 재확인하도록 보완함. 포트 공유·다른 프로세스 종료·자동 Restore는 추가하지 않고 지속 점유·다른 오류는 계속 실패시킴. 사용자는 Restore 없이 기존 Start 한 번으로 서비스를 정상 복구했다고 보고했으며 이를 새 프로그램 적용 성공이나 TIME_WAIT 원인 확정으로 해석하지 않음. [증거와 한계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#windows-port-bind-10048-20260918).
- 독립 후속 검토에서 bind 실패 뒤 socket close도 실패할 때 close 오류를 retryable bind로 오인할 수 있는 초안 경계를 3개 subcase 실패로 확인하고 수정함. 최종 포트 시험 23 PASS·0 SKIP에 실제 Linux 모의 자식의 시작→health→종료→같은 포트 재시작과 합성 사용자 파일 보존을 포함함. 실제 Windows/Python 3.11/사내 Upgrade와 9월 원격 CI는 미실행으로 구분하며, 수정은 기존 PR #55에서 관리하고 최종 main 병합 SHA를 시험 적용 원본으로 사용함.

## 2026-09-17

- 후속 구현·배포 승인에 따라 [09-16 설계](docs/mockups/ees-work/TASK.md#work-panel-chat-design-20260916)의 P/T/J 패널을 ees.10에 반영함. P는 직속 T, T는 직속 J의 정렬된 현황을 표시하고 J는 입력·최근 유효한 결과·완료 기준·다음 조치를 우선함. 수행 근거는 접어서 열람하고 자산 연결 설정은 Workspace에서 관리하며 부모의 가능한 점검과 사람 확인의 경계를 유지함.
- 게시 절차 선택·질문은 읽기만 수행하고 최초 저장/실행에서 진행 건을 확보하도록 서비스·화면·Native Tool을 연결함. 확정한 범위·게시 버전·요청 식별자로 중복 실행과 다른 대상 쓰기를 막고, 기존/복수 진행 건 선택·부분 실패 복구·완료 이력·입력 무효화 이력을 보존함. J별 미저장 값과 서버 변경 충돌을 구분하고 대화도 같은 대상·revision·권한·액션을 사용함.
- 프로그램 `0.11.3+ees.10`·정적 경로 `/_ees10/`와 Agent Pack v0.2.11 / Workflow Tool 0.3.0을 같은 원본으로 전달하도록 버전·배포 경계를 갱신함. 요청 기록 테이블은 기존 업무 DB에 추가하며 사용자 자료·GLM 5.3 설정을 유지함. 프로그램 Restore와 DB/관리 자산 복원을 구분하고 구프로그램에서 새 업무 Tool을 제한함. [구현·검사 및 미확인 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#work-panel-chat-implementation-20260917), [시험 적용 안내](docs/legacy/03-openwebui-native-agent.md#ees-work-panel-trial-20260917).

## 2026-09-16

- 사용자 요청 범위를 설계까지로 한정하고 [업무 패널·대화 통합 설계](docs/mockups/ees-work/TASK.md#work-panel-chat-design-20260916)를 기존 원본에 구체화함. P/T 직속 하위 관리·J 실제 처리·대화의 설명/초안/명령·Workspace 설정 책임, 상시 절차 탐색과 첫 쓰기, 상태/행동·과거 기록 보존을 정의함. 기존 조회/액션과의 차이 및 후속 수락 조건을 정리했으며 제품 구현·배포 변경은 없음. [검토 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#work-panel-chat-review-20260916).

## 2026-09-15

- 사용자 요청의 [업무 패널 설계](docs/mockups/ees-work/TASK.md#work-panel-goal-design-20260915)→독립 검토→구현 순서로 P/T/J 내용을 구분함. 프로세스는 전체 목표·태스크 진행, 태스크는 완료 조건·잡 구성, 잡은 수행 방식·최근 결과·근거·재시도를 우선 표시함. 부모 예시 실행과 UI/AI 공통 액션을 유지하고 등록/미연결/구조 검증/모의 결과·사람 확인을 구분함. 완료·과거 근거 열람과 무효화된 이력을 보존하며 Workspace 검증 문구를 구조 검증으로 명확히 함. [검토·시험·미확인](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workspace-native-design-20260915).

- [업무절차 Workspace 화면](docs/mockups/ees-work/TASK.md#workspace-native-design-20260915)을 기존 Native 정렬·서체·회색 버튼/입력폼에 맞춰 정리하고, 중복 큰 제목과 카드 테두리를 줄임. 기존 편집·초안·검증·게시 동작을 유지하며 사이드바 제목은 `업무`로 단순화함. GLM 5.3의 사용자 UI 반영 보고를 환경 기준에 갱신함. 실제 새 화면·모델 검증 및 배포는 [확인 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workspace-native-design-20260915)에서 구분함.

- [고정 원본 시험 업데이트](docs/legacy/03-openwebui-native-agent.md#ees-wrapper-trial)에 `Upgrade -TrialCommit`을 연결해 수동 ZIP 저장·경로 입력을 없앰. 공식 고정 wheel 다운로드/검증 캐시와 Git 원본의 줄바꿈 보존 패키징을 기존 Python으로 수행하고, 검증 뒤 기존 백업·Apply·Start·조건부 ApplyDemo를 순서대로 사용함. 기본 CI 경로와 사내 데이터/환경을 유지하며 준비 실패는 Stop 이전에 멈춤.

- 사용자 배포 요청에 따라 [9월 고정 원본 시험 적용](docs/legacy/03-openwebui-native-agent.md#ees-wrapper-trial)을 연결함. ApplyDemo의 공개 TrialCommit은 검토한 clean main·origin/main·설치 프로그램 원본을 확인하고 기존 자산 보호를 유지함. 기본 CI 경로는 유지하며 기존 내부 백업 기능을 공개 Backup 명령으로 재사용해 Stop 뒤 데이터/키/설정 검증 백업을 수행함. 실제 사내 실행은 배포 결과 보고와 구분함.

- [메인 채팅의 업무 탐색·계획](docs/mockups/ees-work/TASK.md#chat-workflow-entry-20260915)을 기존 Workflow Tool과 관리 Prompt에 구현함. 조회 중 업무 생성·선택 연결 없이 게시 절차의 단계/입력/지침을 읽고, 기존 진행은 고정된 절차와 현재 접근 가능한 스킬로 계획함. 동일 액션·권한·사람 확인 경계를 유지하며 새 계획 서버·모델·저장 형식을 추가하지 않음. 같은 ees.9/v0.2.10 준비본이며 사내 모델 확인·배포 여부는 STATUS에서 구분함.

- [R2 업무 화면 분리](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#work-ui-refactor-20260915)를 기존 요청 제어·표시·관리자 편집 책임으로 구현하고 단일 배포 JS/공개 연결을 유지함. 기존 브라우저 초안 보존 검사를 보강하고 R3 실제 프로그램 Apply→추가 저장→이전 ees.8 Restore 시험을 추가함. 같은 미배포 ees.9 준비본이며 Windows/브라우저 결과·사내 적용은 별도로 추적함.

- AI가 업무 변경 책임을 좁혀 찾도록 [R1 서버·정책 분리](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-refactor-20260915)를 구현함. 저장·권한·공개 facade는 유지하고 정의/검증과 화면 파생 계산을 분리했으며 공통 정책을 참고 seed에서 분리함. 완성 seed·저장 형식·기존 자료를 유지하고 새 파일의 wheel 포함과 ees.6~ees.8 Restore 목록을 구분함. 같은 미배포 ees.9 PR에 반영하며 자산 재등록·공동 권한 변경은 포함하지 않음.

- ees.9와 Agent Pack v0.2.10에 [R0 조건부 자산 적용](docs/legacy/03-openwebui-native-agent.md#conditional-assets)을 구현함. 서버가 최신 상태·권한과 저장을 같은 잠금으로 보호하고 ApplyDemo의 오래된 payload를 거절함. 실제 wheel 대조/독립 검토로 Tool import·지식 정리·채팅 캐시 경로를 포함하고 불필요한 외부 모델 조회 잠금은 제거함. 기존 자산 ID·사용자 자료·DB 형식과 구버전 프로그램 Restore를 유지하며, 구서버에서는 새 ApplyDemo 쓰기를 중단함. 구현과 사내 반영 여부는 [검증 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#conditional-assets-20260915)에서 구분함.

- [제한적 리팩토링 설계](docs/mockups/ees-work/TASK.md#refactoring-design)에 파일별 책임·공개 연결·사용자 자료 보존·작업 순서·실제 배포물/Restore 검증 기준을 명시함. 독립 검토로 패널 동작 공통화를 제외하고 화면 상태/이벤트 소유권과 서버 자산 조건부 저장의 경계를 보완함. 자산 결함 수정과 순수 구조 정리를 분리했으며 이번 변경은 구현·배포를 포함하지 않음. [검토 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#refactoring-design-review-20260915).

- 모든 개발을 AI가 맡는 전제와, 개발 환경에 없는 사내 UI 작성 Skill·Tool·연결·권한·설정의 보존 요구를 개발 지침·관리 원본에 명시함. 기존 예시 셋업을 확정 실무로 오해하지 않도록 최신 요구를 정정하고, 프로그램/자산 갱신의 보호와 지원 필드 동시 편집의 미해결 한계를 [검토 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ai-runtime-preservation-20260915)에 남김. 실행 코드·사용자 데이터·배포 동작은 변경하지 않음.

- 사용자 요청으로 첫 공동 작업 영역을 [셋업·신규 공장 횡전개](docs/mockups/ees-work/TASK.md#setup-first)로 확정함. 기존 네 단계와 A/B 이어가기 수락 예시를 연결하고 실제 파일럿 대상·공유 정책·합성 점검의 미확정/미구현 범위를 유지함.

- 사용자가 선택한 공장 1개·시스템 1개·프로세스 1개·2~3명의 첫 공동 작업 단위와 빠른 팀 사용 우선 목표를 [설계 원본](docs/mockups/ees-work/TASK.md#shared-pilot-first)에 기록함. 기존 진행 요약을 활용하고 일정·종합 현황판은 실사용 후 확장하는 제안을 구분했으며, 현재 진행률·날짜 데이터의 한계와 공동 작업 수락 기준을 연결함. 이번 반영은 문서에 한정함.

## 2026-09-14

- 승인한 사이드바 목업을 ees.8 후보에 반영함. P/T/J 설명 행을 제거하고 직계 하위 펼침·접힌 상태 유지, 공장/시스템 통합 선택 영역, Native UI와 새 업무 영역의 번들 글꼴을 보완함. 기존 실제 대화·초안·실행 경로와 권한을 유지하며 Agent Pack v0.2.9는 새 프로그램의 전문 Tool 호환성만 추가함. [원인·검증·적용 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#sidebar-refinement-20260914).

- 실패 기록을 다음 변경의 검증 범위와 연결하도록 개발 지침을 보완함. 관련 이력 조회, 실패한 시도 보존, 같은 원인의 다른 경로 재발 점검, 복구와 근본원인 해결 구분, 코드·회귀 검사·운영 가이드의 반영 위치를 명시함. 사건별 기록은 기존 evals에 유지하고 새 보고 체계나 자동 권한 장치를 추가하지 않음. [실패 학습 규칙](AGENTS.md#failure-learning).

- ApplyDemo가 마지막 적용된 공식 `ees_specialists` 본문의 WebUI 편집기 자동 정렬을 현장 코드 변경으로 오인하던 경우를 보완함. 검증된 원본과 Black 26.5.1 정렬본의 정확한 해시 쌍만 허용하고, 실제 코드·주석·다른 관리 필드 변경과 미완료·동시 수정 검사는 유지함. 실행 중인 ees.7은 그대로 두고 Update → ApplyDemo로 이어가며 포맷터 의존성·강제 덮어쓰기·기록 초기화를 추가하지 않음. [원인·검증·사내 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#specialists-editor-format-20260914).

- 최종 [공장 → 시스템 → 업무 공동 작업 목표](docs/mockups/ees-work/TASK.md#ees-work-shared-target)를 설계 원본에 기록함. 공유할 업무 진행·결과·이력과 개인 채팅·권한을 구분하고, 현행 ees.7 사용자별 실행과 후속 구현 범위가 혼동되지 않도록 문서 진입점·다음 작업을 정리함. 실행 코드·권한·저장 구조는 변경하지 않음.

- 사용자 요청으로 Windows 프로그램 폴더 변경의 접근/공유 잠금 오류에 1·2·4·8초의 제한적인 대기를 추가함. 원본·부모 식별자와 빈 목적지를 매 시도 재확인하고, 실패하면 원래 오류·횟수·대기 시간을 보존함. 정확한 Upgrade promote 실패는 기존 수동 변경·Apply -Resume으로 이어지도록 안내하며 전체 업데이트·재기동 반복이나 권한 변경은 추가하지 않음. [검증·사내 적용 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#windows-program-rename-20260914).

- 후속 목업 합의에 따라 ees.7 / Agent Pack v0.2.8에 공장·시스템 선택 아래 분류·P/T/J를 기존 사이드바에서 펼치는 구조와 현재 작업/읽기 전용 실행 이력을 반영함. 기존 Native 대화·초안 보존 경로를 재사용하고, 실행 당시 절차 트리·공장별 상태·권한을 유지함. Workspace 업무 절차 탭의 반복 재삽입과 글꼴 차이를 보완하고 서비스 표시를 EES Work로 변경함. [발견·검증 범위와 사내 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-work-factory-ux-20260914).

- EES Work의 별도 데모 창과 모의 AI를 요구했던 인계가 사용자 의도와 달랐음을 확인하고 [통합 지시](docs/mockups/ees-work/TASK.md)를 정정함. 기존 WebUI 사이드바·실제 대화·오른쪽 업무 패널·관리자 워크스페이스를 재사용하고, 버튼과 Native 업무 Tool이 같은 상태·액션을 쓰는 구성을 채택함. ees.5 당시 구현·검사·사내 관찰 기록은 아래와 평가 기록에 보존함.

- ees.6과 Agent Pack v0.2.7에 공장별 P/T/J 탐색·업무 패널·Native 업무 Tool·관리자 절차 편집을 연결함. 같은 서버에서 사용자별 진행 건과 관리자 정의를 저장하고, 선행 조건·입력 변경·재시도 이력·버전 게시를 검사함. 실제 대화와 기존 문서 조회를 유지하고 DB/AP 점검은 합성 실행으로 구분하며 실행 어댑터가 없는 등록 도구 참조는 차단함. [적용·저장·실행 경계](docs/legacy/03-openwebui-native-agent.md#ees-work-demo). 검사와 실제 적용 판정은 STATUS의 평가 기록을 따름.

- EES Portal ees.5에 로그인된 사용자가 여는 EES Work 시연과 실행·설계 워크스페이스를 연결함. 브라우저 메모리에서만 P/T/J 실행·실패/재시도·버전 게시·현장 제외를 시뮬레이션하고 기존 대화로 복귀함. 고정 파일 인증·업무 네트워크 차단·구버전 시작/복원을 유지하며 기존 프로그램 Upgrade 경로로 배포함. [범위·검증·실제 배포 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-work-demo-integration-20260914).

- EES Work 통합 목업 원본과 [구현 작업 지시](docs/mockups/ees-work/TASK.md)를 저장소 경로로 제공함. ZIP·대화 파일 접근에 의존하지 않고 다음 구현 담당자가 같은 기준을 읽을 수 있도록 README에서 연결함. 이번 변경은 참고 원본·지시 등록이며 실제 포털 UI·배포 동작은 변경하지 않음.

- 원본·커스터마이즈 자식 기동에 CPython 3.11 IOCP WinError64 수락 보호를 추가함. 실패한 연결만 정리하고 지연 재수락하며 다른 오류·취소·종료를 유지함. `Start -CheckOnly`와 기존 교체 사전검사로 정지 전 호환성을 확인하고 새 Start는 health·보호 표시를 함께 확인함. 시스템 Python·패키지·DB·키·주소·TLS·종료 권한은 변경하지 않음. [시험·배포 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#accept64-guard-20260914).

## 2026-09-11

- v0.2.6의 첫 화면 제안은 세 개를 유지하면서 설비 조회를 WO 작성 흐름에 묶고, Jira·GitHub·Confluence 업무 현황 시연을 추가함. 실제 계정 조회와 합성 분석/WO의 범위를 안내하고 이전 공식 설비 제안도 정확히 일치할 때만 정리함. [검증·미확인](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#connector-demo-starters).

- 현재 상태와 과거 이슈 증거를 기존 관리 원본에 맞춰 정리함. 중단한 후보 배포 명령은 과거 근거로 연결하고 설치 버전·Jira 사용 안내의 잔여 설명을 고침. 문서 29개는 목적이 있어 보존하며, 병합 브랜치 32개와 미병합 보존 대상을 구분함. 당시 연결 기능 부재로 삭제는 준비까지만 진행했고, 후속 사용자 실행·원격 확인으로 32개 삭제와 main/미병합 브랜치 보존을 완료함. [정리·검증·제한](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#repository-maintenance-20260911).

- v0.2.4 적용 후에도 제안이 바뀌지 않는 필드명 오류를 수정함. 실제 WebUI의 `suggestion_prompts`를 사용하고 이전 잘못된 필드/적용 기록에서 갱신하며, 실제 UI 계약과 사용자 수정 보존을 대조함. 이전 모의 검사 통과를 화면 반영 성공으로 보지 않음. [원인·검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#starter-ui-field-fix).

- 메인 화면의 대표 시연 질문을 생산 손실 분석·천안 설비 조회·점검 WO 초안 세 개로 정리함. ApplyDemo와 수동 가져오기가 같은 JSON을 사용하고, 과거 공식 수동 질문은 전체 일치일 때만 정리해 사용자 질문을 보존함. [적용](docs/legacy/03-openwebui-native-agent.md#first-use-entry), [검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#three-demo-starters).

## 2026-09-10

- 반복 업데이트 실패 조사에서 Windows 종료/신원 조회 경합과 WAIT_FAILED 처리 결함을 수정하고, 정상 종료 helper·Upgrade 오류의 고정 단계/숫자/위치를 보존함. 최신 실패를 성공 뒤에도 유지하며 보존된 종료 실패 로그만 읽는 한정 검사를 추가함. 기존 정상 종료·데이터 보존 경계와 미확정 원인 구분을 유지함. [근거·조치](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-update-failure-causes).

- 사용자 승인된 Upgrade `process_stop` 실패에 한해 같은 핸들로 검증된 서버 하나를 종료하고 보관 ZIP으로 적용·기동하는 명시적 복구 경로를 추가함. 실패/registry 보존·venv 실행기 관계 검증·일반 Stop/Upgrade의 정상 종료 경계를 유지함. [절차](docs/legacy/03-openwebui-native-agent.md#ees-stop-recovery), [사건·검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-stop-recovery).

- ees.3 글꼴·업무 패널 변경 확인 후의 피드백을 반영해 기본 본문·입력창 폭을 672→1024px로 넓힘(ees.4). 분석 패널 드래그의 전체 높이 파란 테두리를 제거하고 키보드 포커스는 작은 손잡이에 유지함. 기존 글꼴·색상·크기 저장·키보드 조절을 보존하며 자산 v0.2.3 ApplyDemo 후 Upgrade로 반영함. [사용법](docs/legacy/03-openwebui-native-agent.md#ees-chat-width-resize), [검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-chat-width-resize).

- 승인한 대화창 시안의 글꼴·색상·간격을 EES Portal ees.3에 적용함. 고정 wheel의 Inter/Noto Sans KR를 프로그램과 함께 제공하고 대화·입력창·사이드바·오른쪽 업무 패널의 톤을 맞춤. 기존 의존성·데이터·키·설정과 ees.1/ees.2 Restore를 보존하며, 시연 자산 v0.2.2의 전문 도구 호환을 먼저 갱신한 뒤 프로그램 Upgrade를 실행함. [적용 순서](docs/legacy/03-openwebui-native-agent.md#ees-chat-theme), [검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-chat-theme).

- 시연 자산 v0.2.1은 Open WebUI 0.11.3이 저장 전에 자동 정렬한 공식 WO 등록본도 인식함. 고정 Black 26.5.1로 검증한 v0.1.6/v0.1.7/v0.1.8의 완전 해시만 추가하며 사용자 수정·이름/권한/설정 보호와 기존 적용 절차를 유지함. [실패·재현·수정 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#wo-editor-format-adoption).
- 교차 분석 v0.2.0은 EES가 실행 계획을 먼저 등록하고 실제 전문·비교 결과에 맞춰 단계를 표시함. 본문은 짧은 결론과 다음 행동으로 줄이고 실행 전 선택 이유·결과 후 판단·불확실성·상세 자료는 오른쪽 업무 패널에서 확인함. 분석·설비 조회·WO를 기존 업무 패널 버튼으로 연결하고 초안을 유지함. ApplyDemo는 공식 기존 WO 등록본만 같은 ID로 갱신하며 현장 수정은 보존·충돌로 처리함. 별도 진행 시연·서버·요약 모델 호출은 추가하지 않음. [사용법](docs/legacy/03-openwebui-native-agent.md#cooperation-panel), [검증과 사내 확인 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-plan-work-panel).
- 교차 분석 시연 v0.1.3은 회신을 먼저 읽는 패널·접을 수 있는 질문/조회 근거·핵심 수치 표시와 업무 중심의 가상 조립 2라인 시작 질문으로 개선함. 원래 합성 사건·계산과 현재 호출 구조를 유지하고 실제 운영 자료와 구분함. Portal 이름은 이미 구현된 프로그램 Upgrade와 ApplyDemo를 같은 블록으로 적용하도록 안내함. [사용법](docs/legacy/03-openwebui-native-agent.md#cooperation-panel), [사용자 확인·검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-demo-readability).
- 교차 분석 시연 v0.1.2는 우측 협업 과정 패널에 실제 전문 요청·자료 확인·회신·보완·교차 계산을 표시함. 질문과 호출별 상태를 구분하고 부분 실패·취소·대화 이동 중 놓친 상태를 명시함. 고정 화면 코드를 기존 두 Tool에 포함해 ApplyDemo 한 번으로 갱신하며 전문 호출 구조·한도·계산·기존 사용자 설정을 유지함. [패널과 한계](docs/legacy/03-openwebui-native-agent.md#cooperation-panel), [검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-demo-panel).
- 교차 분석 시연 v0.1.1은 호출 횟수 대신 전문가별 맡긴 질문·실제 회신·대표 근거와 EES의 비교·종합 결과를 문장/표로 설명하도록 개선함. 전문 반환값에 첫 분석/보완 요청과 회신 잘림 여부를 보존하고 각 전문 지침·EES 결과 형식을 함께 갱신함. 별도 UI·서버·추가 LLM 호출 없이 기존 ApplyDemo로 반영하며 브라우저 새로고침 뒤 기본 도구 선택을 안내함. [결과 형식](docs/legacy/03-openwebui-native-agent.md#cross-system-demo), [검증과 사내 확인 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-demo-readable-results).

- 합성 교차 분석 시연을 구현함. 기존 EES가 EMS/APC/FDC 전문 Workspace 모델을 실제 호출하며 근거를 취합하고 조건별 수치를 계산한다. 자료·전문 호출·보완 횟수와 사용자 권한을 코드에서 제한한다. ApplyDemo가 검증된 main을 갱신한 뒤 지정 Tool/Valves·전문 모델·기존 EES 관리 구역을 API로 병합하고, 기존 설정·개인 PAT를 유지하며 응답 유실 뒤 재실행을 지원한다. 최초 인증은 WebUI 관리자 API Key를 별도 DPAPI 저장한다. 기존 서버 재시작·운영 DB 조사·새 서버 없이 적용한다. [사용법](docs/legacy/03-openwebui-native-agent.md#demo-assets-deployment), [검증 및 사내 미확인 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-demo-implementation).

- EES 기본 창구·시스템별 전문 Assistant·공통 도구 재사용 합의와 개선 기회/KPI 후보 발견 목표를 반영함. 합성 시연 3개, 전문 호출 최대 4회, 기존 EES+신규 전문 모델 3개·Tool 2개·Prompt/시작 질문 일괄 적용을 설계·독립 검토함. 고정 0.11.3의 자산 API·관리자 인증·설정 보존 경로를 확인했으며 ApplyDemo와 실행 자산은 아직 미구현. [시연 및 한 번 적용 설계](docs/legacy/03-openwebui-native-agent.md#demo-assets-deployment).

- 컨셉 시연을 우선한다는 사용자 결정에 따라 실제 DB·코드 관계 조사를 운영 준비 단계로 미룸. 합성 EMS/APC/FDC 자료·공통 관계를 준비하고 실제 모델의 전문 Assistant 선택·호출·조건부 보완·종합 분석을 보여주는 범위를 확정함. 다음 작업을 DB 조사 준비에서 시연 구현으로 수정했으며 실행 기능은 아직 미구현. [현재 시연 범위](docs/legacy/03-openwebui-native-agent.md#cross-system-demo).

- 시스템들이 하나의 물리 DB와 일부 공통 데이터를 사용한다는 설명을 반영해, 승인된 DB 구조·실제 코드에서 관계를 발견하고 담당자가 자기 영역의 의미를 확인하는 설계를 추가함. 복합키·사업장·유효기간·행 단위/연결 수·시각 의미와 관계 검증/인과 가설을 구분함. 실제 DB 조사·실행 기능 변경은 없음. [관계 발견](docs/legacy/03-openwebui-native-agent.md#shared-db-relations).

- EES가 EMS/APC/EGIS/FDC/EPT와 추가 전문 Assistant를 선택·위임하고, 시스템 간 근거 대조와 보완 요청으로 분석하는 목표를 기록함. 역량 설명·공통 식별자·개인 권한 유지, 합성 교차 분석 시연과 반증/미연결 판정 기준을 기존 문서에 정리함. 설계 기록이며 실행 코드·모델 등록·사내 데이터 연결은 미변경. [설계와 시연 제안](docs/legacy/03-openwebui-native-agent.md#cross-system-orchestration).

## 2026-09-09

- 기존 운영 진입점에 `Upgrade`를 추가해 성공한 main CI 확인·래퍼 갱신·호환 프로그램 ZIP 다운로드·검증·Stop/Apply/Start를 한 번에 수행하도록 준비함. 같은 프로그램은 재시작하지 않고 적용 기록이 일치하면 다운로드도 생략함. 읽기 전용 GitHub 인증을 Windows 사용자별 DPAPI로 보존하며 기존 환경·데이터·키·CA와 명시적 복구를 유지함. 프로그램 artifact는 별도 이름과 90일 보존으로 구분하고 공통 Tool/Skill/Prompt 자동 반영은 포함하지 않음. [사용법](docs/legacy/03-openwebui-native-agent.md#ees-wrapper-upgrade), [검증·적용 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-upgrade).

- 서비스 브랜딩을 EES Portal로 변경하는 ees.2와 별도 frontend 캐시 경로를 준비함. 저장된 옛 이름만 새 이름으로 표시하고 기존 데이터·환경·CA 선택을 유지하며, 설치된 ees.1의 시작과 ees.2 적용 후 직전 Restore를 지원함. WO 시연 v0.1.7은 서비스 표기만 변경하고 모델·정책·업무 기능은 유지함. [적용 안내](docs/legacy/03-openwebui-native-agent.md#ees-portal-name).

- 등록된 서버의 SSL 다운로드 지연에 대응해 현재 래퍼에 `Start -UseWindowsCA`를 추가함. 종료된 서버에 Windows 신뢰 인증서 스냅샷을 선택하고 서버 자식 환경에만 적용하며 이후 일반 Start에서도 재사용함. 기존 CA 검증·프로세스 보호를 재사용하고 등록 설정·Python·데이터·키·TLS 검증은 유지함. [복구 절차](docs/legacy/03-openwebui-native-agent.md#ees-start-windows-ca), [진단·검증 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-start-health-followup).

- WO 시연 v0.1.6: 크기 조절 바의 마우스 클릭·드래그 직후 파란 포커스 테두리를 숨기고 Tab·방향키 조작의 표시는 유지함. 기존 너비 조절·WO 상태 검사 통과, 사내 표시 변경은 적용 후 확인 대상.
- 설비 조회의 패널 실행 예외 보고를 받아 v0.1.5에서 버전·발생 단계·허용된 예외 종류를 짧은 진단값으로 반환함. 첫 화면 렌더링이 성공한 뒤 캐시하도록 변경해 초기 실패가 재시도에도 고착되는 경우를 보완하고 기존 정상 WO 상태를 유지함. 실제 최초 예외 원인은 진단 전이며 조회 성공과 화면 오류를 계속 구분함. [적용·진단 안내](docs/legacy/03-openwebui-native-agent.md#wo-mockup).

- 업무 패널 열기/닫기와 기능 정상 보고를 반영하고, v0.1.4에서 상단 ‘제어’ 옆에 동일한 버튼 크기·색상·hover 스타일의 패널 아이콘을 배치함. 대화 위에 떠 있던 텍스트 버튼을 정리하고 이름 안내·열림 상태·기존 동작을 유지함. [적용 안내](docs/legacy/03-openwebui-native-agent.md#wo-mockup).

- 사내 시연에서 대화를 옮겼다 돌아오면 업무 패널이 사라지고 직접 다시 열 수 없던 흐름을 v0.1.3에서 보완함. 같은 브라우저 탭의 대화별 상태·너비·열림 여부를 보존하고 채팅의 열기/닫기 버튼으로 재개하도록 하며 기존 검색·WO 확인 상태를 유지함. 갱신 대상은 기존 시연 Tool 코드 한 개이고 영구 저장·새 등록 항목은 추가하지 않음. [적용·검증 경계](docs/legacy/03-openwebui-native-agent.md#wo-mockup), [보고·검증 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#wo-mockup).

- 설비 조회만 요청해도 우측 검색 패널을 표시하도록 v0.1.2를 준비함. 필터·검색 결과·선택 정보를 보여주고 같은 패널에서 AI의 WO 초안 작성으로 이어지며, 설비 탐색만으로 기존 초안 대상·내용·확인 상태를 바꾸지 않음. 첫 화면 제안 JSON도 천안·헝가리 설비 조회, AI WO 초안, 직접 선택의 네 시연 질문으로 교체하고 기존 EES 모델의 사용자 정의 목록에 적용하도록 안내함. 시연의 단일 등록과 운영용 공통 Tool 분리 방향을 유지함. [시연 안내](docs/legacy/03-openwebui-native-agent.md#wo-mockup), [검증 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#wo-mockup).

- 설비 조회는 여러 업무에서 재사용할 공통 Tool로 독립 등록·관리하는 방향을 정하되, 사용자가 이번 시연에는 적용이 간단한 기존 단일 등록 항목을 유지하기로 함. 함수 분리와 등록 단위 분리의 차이를 안내에 명시하며 실행 코드·적용 절차는 유지함. [시연 범위와 후속 분리 방향](docs/legacy/03-openwebui-native-agent.md#wo-mockup).

- 기존 대화·우측 패널 WO 시연의 사내 동작 보고를 받고 v0.1.1에서 AI의 첫 초안 작성, 드래그·키보드 패널 너비 조절, 브라우저와 독립적인 설비 검색을 보완함. WO와 설비 검색은 같은 샘플 목록·검색 코드를 재사용하며 기존 EES WO Demo 등록 파일 한 개로 유지함. 최신 폼·변경 번호 대조와 사용자 최종 버튼의 샘플 결과를 유지하고 실제 EMS 연결·저장은 없음. 기존 Tool 코드와 WO Prompt 절만 교체하는 갱신 안내를 추가하며 초기 성공 보고와 추가 변경의 사내 확인을 구분함. 시연용 목업 → 피드백 → 운영용 목업 → 실제 EMS 구현 순서와 후속 권한 세분화 방향은 유지함. [시연 안내와 적용 경계](docs/legacy/03-openwebui-native-agent.md#wo-mockup), [검증 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#wo-mockup).

- 사용자 요청으로 WO 작성의 클릭 가능한 참고 목업을 준비함. 직접 입력·예시 채팅의 같은 폼 수정·변경 표시·내용 확인·사용자 최종 버튼·샘플 결과 흐름을 단일 HTML에 담으며 실제 AI·EMS 호출과 WebUI 배포는 없음. 입력 항목은 예시이고 디자인 승인·쓰기 권한 확대와 구분함. [목업 안내](docs/legacy/03-openwebui-native-agent.md#wo-mockup), [검증 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#wo-mockup).

- 사용자 합의로 레거시 업무 화면은 준비된 화면·부품의 상황별 활용과 사람/AI의 같은 폼 편집을 기본으로 정함. 클릭 가능한 목업을 사용자에게 확인받고 실제 기능을 연결하며, WO 발행 같은 상태 변경은 최종 버튼과 서버 검증으로 실행하도록 설계함. 기존 래퍼 안에서 작게 시작하고 실제 반복이 생길 때 공통화함. 설계 방향 기록이며 목업 승인·EMS 연동·쓰기 정책 변경은 아님. [설계 기준](docs/legacy/03-openwebui-native-agent.md#legacy-ui-design), [검토와 미구현 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#legacy-ui-design).

- 사용자가 초기 시험용 Rich UI를 모두 걷어내고 업무별로 새로 설계하기로 결정함. Confluence/Jira v0.1.6·GitHub v0.1.4는 기존 검증·마스킹 JSON을 직접 반환하고 공통 Prompt는 일반 답변·표·원문 링크를 안내함. 렌더러·HTML 예제·전용 UI 시험을 제거하고 중요한 데이터 계약 검사를 기존 읽기 시험에 유지함. 조회·권한·개인 설정과 대화 기록은 보존하며 사내 기존 Tool 3개·Prompt 갱신 안내를 제공함. 영문 새 기능/릴리스 팝업은 추후 관리자 공지에 활용하자는 요구로 기록하고 이번에는 변경하지 않음. [검증·사내 반영 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#prototype-rich-ui-removal).

- 실제 Apply의 promote 미완료 뒤 사용자가 program.staging을 program으로 옮긴 경우, 같은 ZIP·기록·전체 파일을 검증해 완료하는 명시적 Apply -Resume을 추가함. 기존 잠금/서버 종료·직전 Restore 보호를 재사용하며 시험 폴더 채택·자동 파일 이동/재시도·새 환경을 추가하지 않음. [검증과 사내 적용 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-manual-resume).

- Apply 등 일반 파일/상태 오류에서 사라졌던 예외 종류·errno/winerror·고정 내부 코드 위치를 기존 한 줄 요약과 상세 결과에 보존함. 개인 경로·원문 오류는 제외하며 새 재시도/복구 동작은 추가하지 않음. 최초 프로그램 폴더 이동 실패 회귀와 Windows/Linux 실제 wheel의 Apply/Restore 검사를 보완함. [검증·사내 상태](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-error-evidence).

- 기존 Python·호환 의존성을 재사용하며 검증된 Open WebUI 앱/metadata만 관리 폴더에 적용하는 Apply/CheckOnly·직전 Restore와 기존 Start/Stop/Status 연결을 추가함. 기존 빌더·운영 코드를 재사용하고 미완료 적용의 시작 차단·보관본/잠금 대조·구형 후보 작업 혼용 차단, 직접 타이핑용 한 줄 요약과 짧은 사내 안내를 준비함. uvx 설치·데이터·키·개인 설정을 유지하고 새 환경/재설치·자동 전환/복구를 추가하지 않음. 검증·게시 결과와 사내 적용 여부는 [구현 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-implementation)에 구분함.

## 2026-09-08

- 단순 래퍼의 적용/직전 복원 설계와 구현·검증 계획을 작성하고 독립 검토함. uvx 캐시 환경 직접 수정 대신 수정된 Open WebUI 앱/metadata만 래퍼 관리 경로에 두고 기존 interpreter·의존성을 재사용하는 방식을 채택함. 기존 빌더/운영 진입점과 적용·복원 두 작업으로 한정하며 미완료 작업의 기동 차단·잠금 회수 조건을 정의함. 설계 완료이며 실행 기능 구현·사내 적용 완료를 뜻하지 않음. [설계](docs/legacy/03-openwebui-native-agent.md#ees-wrapper-design), [검토](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-design).

- 사용자 합의에 따라 공식 Open WebUI 패키지와 우리 프로젝트 래퍼 두 구성으로 유지보수 범위를 정함. 기존 Python·호환 의존성을 재사용하고 래퍼에서 사내 수정사항의 적용·되돌리기를 관리하는 방향으로 전환함. 별도 후보 환경의 지연 진단과 자동 전환/복구 확대를 중단하고 이전 코드·실패 증거는 보존함. 새 적용 명령 구현·실제 서버 변경 완료를 뜻하지 않음. [관리 기준](docs/legacy/03-openwebui-native-agent.md#ees-wrapper-maintenance), [합의·마지막 진단 결과](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-maintenance).

- import 검사에서 부모와 자식의 timeout 시작 기준이 달라 덤프 전에 부모가 중단할 수 있던 결함을 수정함. 부모 시작 기준의 절대 deadline·시작 예산 소진 분류와 SEND T1 시간 요약을 추가하고 기존 60/70초 한도를 유지함. 이전 수동 출력 수집은 완료했으며 마지막 pandas 이름을 원인으로 단정하지 않음. [근거와 다음 비교](docs/legacy/03-openwebui-native-agent.md#ees-import-deadline).

- import 검사에서 Windows 사용자 폴더 변수를 모두 제외해 NLTK 자체 오류를 만들 수 있던 환경 필터를 수정함. 일반 프로필 정보는 보존하고 실제 NLTK import/오류 재현을 CI에 추가함. 기존 사내 결과와 후보 자식 종료 미확인은 별도로 기록하고 재검사 대신 기존 출력·읽기 조회로 후속 확인함. [근거와 한계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-import-followup).

- 사내 결과는 직접 타이핑만 가능하다는 제약에 맞춰 ProbeImports에 전달용 SEND 한 줄과 최근 비식별 상세 결과 저장을 추가함. 이미 한 검사는 반복하지 않고 기존 화면의 상태·시간 네 값으로 진행하며 전체 출력·파일·사진 요청을 철회함. [전달 방식](docs/legacy/03-openwebui-native-agent.md#ees-import-probe), [검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-typed-handoff).

- Diagnose v2의 사내 결과를 기록하고, 종료 traceback만으로 원인을 단정하지 않도록 고정 NLTK import 비교 명령 `ProbeImports`를 추가함. 기존/후보별 계측·자가 종료 한도·비식별 결과를 한 번에 제공하며 서버 전환 없이 지연 재현 여부를 확인함. [사용법과 제한](docs/legacy/03-openwebui-native-agent.md#ees-import-probe), [증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-import-probe).

- 사내 확인을 짧은 Git 명령·한 번의 결과 전달·근거에 따른 다음 행동으로 재설계함. 새 실패 기록에 이유·기동 health 경과/한도·종료 코드·후보와 복구 로그 식별자를 보존하고 Diagnose v2에서 정확한 로그 연결과 첫 비중단/마지막 오류 위치를 제공함. 프로세스 확인 실패에도 확보한 진단을 반환하며 기존 데이터·복구 순서·대기 한도는 유지함. [운영 흐름](docs/legacy/03-openwebui-native-agent.md#ees-diagnostic-workflow), [검증과 한계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-diagnostic-workflow).

- `Diagnose`로 자동 복구 뒤 실패 후보의 시간·기동/네트워크 마커·공개 traceback 위치를 한 번에 요약. 반복 재배포와 수동 중간 전사를 줄이고, 기존 로그를 읽어 다음 조치를 정함. 앱 import·기동·통신·데이터/캐시 쓰기 없이 동작함. [사용법](docs/legacy/03-openwebui-native-agent.md#ees-diagnose-once), [검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-diagnose-once).

- 후보 배포의 `-UseWindowsCA` 옵션 추가. 기존 서버 종료 전에 후보 Python으로 Windows 포함 CA 스냅샷을 준비하고, 릴리스의 자식 환경과 이후 Start/Rollback에 같은 신뢰 파일을 적용함. 등록된 config/DPAPI·기존 프로그램 복구 환경·데이터·키는 유지함. [사용법](docs/legacy/03-openwebui-native-agent.md#ees-windows-ca-deploy), [검증·사내 적용 구분](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-windows-ca-support).

- 프로그램 전환과 자동 복구의 실패 단계·오류 분류·소켓 errno/winerror를 구분해 콘솔과 기존 배포 기록에 남김. Status는 허용 필드만 표시하고 마지막 실패를 시간과 함께 보존함. 포트 오류를 점유로 단정하지 않으며 시작/health 오류에서 사용자 로그 경로를 제거함. 기존 포트 검사·잠금·프로세스 식별·환경/데이터 보호·복구 순서는 유지하고 추가 재시도는 없음. [진단 안내](docs/legacy/03-openwebui-native-agent.md#ees-deployment-diagnostics), [검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-deployment-diagnostics).

- 첫 오프라인 Prepare에서 antlr4-python3-runtime 4.9.3 wheel을 선택하지 못한 사례를 위한 캐시 복구 명령 추가. 기존 빌드 wheel을 검증·복사하고 비활성 실패 후보와 로그를 보존한 뒤 같은 버전으로 다시 준비함. 원래 서버·데이터·배포 기록을 전환하지 않으며 기존 캐시와 오프라인 제한을 유지함. [사용법](docs/legacy/03-openwebui-native-agent.md#ees-offline-recovery), [근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-first-registration).

- 사내 초기 관리 기동에서 60초 health 시간 초과 후 정상 응답이 확인되어 대기 기본값을 300초로 늘리고 명령별 1~900초 선택 인자를 추가함. 배포/원복 및 실패 후 기존 프로그램 복구에도 같은 제한을 적용하며 재등록·DB/키 변경 없이 사용할 수 있음. 초기 실행 정책 차단·시간 초과·후속 health 성공을 함께 기록하고 PowerShell 현재 창 설정 안내를 보완함. [근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-first-registration).

- Git 갱신·초기 환경 등록·고정 커밋 계획/오프라인 준비·배포/원복·시작/종료를 하나의 PowerShell 진입점으로 구현. 기존 DB·키·파일·실행 설정을 유지하고, 종료 후 검증 백업과 실패 시 프로그램 복구를 제공함. 신원 미확인 프로세스는 자동 복구를 차단하며 정상 데이터가 쌓인 DB 전체를 되돌리지 않음. 사내 적용과 공통 자산 API 동기화는 별도. [명령](docs/legacy/03-openwebui-native-agent.md#기존-windows-서버에-적용), [검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-program-deployment).

## 2026-09-07

- 사용자 요구에 따라 기존 스킬·툴·모델·대화·개인 Memory·키·저장소를 보존하는 배포 계약을 명시. Git/CI 다음의 사내 계획·적용·원복 진입점과 기존 ID의 관리 필드만 갱신하는 API 동기화를 다음 구현 범위로 정리함. 실행 코드·사내 데이터 변경 없음. [배포 설계](docs/legacy/03-openwebui-native-agent.md#데이터-보존과-사내-자동화-계획).

- 초기 사용 인원 50명 이하 확인에 따라 EES 이름·아이콘을 적용하는 0.11.3+ees.1 별도 wheel 빌더와 해시/원본 커밋을 기록하는 Agent Pack ZIP 도구를 추가. 관련 검사·변경별 패키징 Actions를 준비하고 기존 Windows 환경을 보존하는 전환/원복 절차를 정리함. 사내 배포는 별도. [검증·범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-branding-delivery).

- 팀 시연을 우선해 EES 이름·소개·시작 질문 4개와 짧은 안내의 적용 준비를 재개. 브랜딩의 50명/30일 라이선스 예외를 확인해 Enterprise 전용 단정을 정정하고, 설정/Agent Pack과 upstream 빌드의 배포·원복 계획을 분리함. 실제 브랜딩 교체·CI/사내 배포는 미수행. [준비 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#team-demo-customization).

- 공통 정책 적용 범위를 EES Assistant로 한정하고 사용자 제시 여섯 목표를 프로젝트 계획에 반영. 관리자 워크플로와 레거시 간접 UI를 별도 목표로 명시하고 구현 수단 선택 기준·보류 범위를 정리함. 실행 코드·사내 설정 변경 없음. [결정 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#six-project-goals).

- 사용자 요청으로 공통 정책의 사용자 적용을 최우선 작업으로 변경. 기존 정책 답변 Skill·공통 Prompt·실행 권한의 역할과 적용 범위를 구분하며, 실제 규정·WebUI 설정은 변경하지 않음. [결정 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#common-policy-priority).

- Confluence v0.1.5: 검색 API의 HTTP 400을 `invalid_query`로 구분해 검색어 변경과 지속 실패 시 설정 확인을 안내. 비검색 400은 `invalid_request`로 처리하며 추가 호출·재시도·의존성 없이 기존 오류 처리에 경로만 전달함. 관련 오프라인 시험 11개 통과, 사내 적용 대기. 사용자의 본문 버튼 제거 확인을 기록하고 원문 링크·전체 Rich UI 디자인은 후속으로 유지함. [검증](evals/confluence-offline.md#search-error-guidance), [사용자 보고](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#body-query-buttons-observed).

- Confluence v0.1.4·GitHub v0.1.3·Jira v0.1.5: 사용자 요청에 따라 문서/PR/이슈마다 반복되던 본문 질문 버튼과 전용 코드를 제거. 원문·본문 근거·목록 조작을 유지하고 기존 Prompt의 자연어 후속 조회를 사용함. Confluence 전용 입력 브리지·복사용 영역도 제거했으며 추가 호출/의존성·서버 변경 없음. 기존 Jira 날짜 시험의 시간대 의존은 해당 시험 조건만 명시해 보완. [검수·적용 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#body-query-buttons-removed).

- 사용자 의견에 따라 Rich UI 시각 디자인 튜닝은 기능 흐름 완성 뒤 묶어 진행하도록 후속으로 정리. GitHub/Jira의 정상 동작 보고와 디자인 만족도를 구분하고 업무를 막는 조작·가독성 문제는 발견 시 보완함. 첫 화면·온보딩 보류 유지, 현재 CSS·새 디자인 시스템 변경 없음. [결정 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#jira-rich-ui-acceptance).

- LAN 접속의 origin 거부 대응을 현재 창 전용 설정에서 Windows User 영구 저장과 현재 창 동시 적용으로 보완. 기존 허용 목록을 유지하고 초기 진단 명령의 loopback 덮어쓰기를 제거했으며 별도 설정 파일·로더는 추가하지 않음. 실제 저장·복구는 사용자 확인 대기. [안내](docs/legacy/troubleshooting.md#cors-origin-update), [검토 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#chat-live-update-observation).

- GitHub v0.1.2 PR 목록/본문과 Confluence v0.1.3 검색/본문/근거 카드를 기존 단일 Tool에 추가. 실제 ID·확인된 다음 페이지로 수동 질문 초안을 만들고 빈 결과/오류·범위·잘림을 구분함. 기존 조회 결과와 본문 근거를 재사용하고 UI HTML과 중복 표를 모델 답변에서 줄이며 새 의존성·API/모델 호출·서버는 추가하지 않음. 공용 오프라인 DOM 검사 도구를 사용하고 사내 적용은 대기. [GitHub 검증](evals/github-offline.md#rich-ui-results), [Confluence 검증](evals/confluence-offline.md#rich-ui-results).

- Jira Tool v0.1.4: MVP에 필요한 원문 링크의 조작 영역·이슈별 접근성 이름, 빈 필터의 즉시 초기화, 실패 설명 연결과 당시 조회 시각 표시를 보완. 기존 HTML만 수정하고 조회·인증·후속 질문 계약은 유지함. 사내 적용 대기. [검증](evals/jira-offline.md#mvp-usability).

- Jira Tool v0.1.3: 결과 화면에서 본문·선택 시스템·다음 목록의 정확한 후속 질문을 입력창에 넣는 버튼 추가. 자동 제출 없이 복사 가능한 질문을 남기고 부분 실패·잘못된 cursor에서는 다음 요청을 차단함. Jira Prompt에 직접 이슈 조회·상세 뒤 목록 범위 유지 지침 반영. HTTP·인증·저장 코드는 유지하며 사내 적용은 대기. [검증](evals/jira-offline.md#followup-actions).

- Windows `WinError 64`·`accept_coro` 보고에 대해 CPython 수락 실패 경로를 대조하고 기존 환경용 Selector 선택 실행 파일·사전검사·복구 안내를 추가함. 기본 기동·WebUI 코어·연동 코드는 유지. 사내 PC 접근 불가로 실제 장애 원인·적용·복구는 미확인. [준비·검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#windows-accept-preparation).

- PR #2~#5 전체 검토·병합 완료. main 통합 커밋 `3184b78`, 열린 PR 0개를 확인하고 STATUS의 재개 기준을 최신 main으로 정리함. 사내 적용·첫 화면/온보딩 보류 상태와 과거 검증 근거는 유지. [병합 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#pr-stack-review).

- 열린 PR #2~#5 통합 검토에서 Jira 목록 오류의 안전한 안내 누락·부분 실패 뒤 페이지 범위 변화를 v0.1.2로 보완. 관련 변경은 기존 PR에서 마무리하는 개발 규칙을 추가하고 배포 원본·GitHub 버전 안내를 정리함. 새 PR 생성·사내 배포 없이 변경 시험만 수행. [검토 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#pr-stack-review).

- GitHub Tool v0.1.1: 직접 PR 본문의 저장소 생략 입력을 가이드와 일치시키고, 응답에서 확인한 숫자 저장소 ID 링크·마지막 페이지를 처리. 후속 PR 선택·목록 조건 재사용·실패 다음 행동을 GitHub Prompt 절에 반영함. 개인 설정·전송·기존 연동은 유지하며 사내 적용은 미확인. [검증](evals/github-offline.md#followup-flow).

- 사용자 우선순위에 따라 첫 화면 예시·온보딩 적용을 기능 안정화 이후로 보류. 현재 연결 업무를 Assistant의 고정 역할로 취급하지 않고 준비물은 참고 초안으로 보존. [결정](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#onboarding-deferred).
- 기존 모델 UI에 가져올 시작 질문 4개·소개 문구와 팀원용 첫 사용 안내 추가. 첫 사용자 Jira 업무로 다음 범위를 좁히고 Native 가이드의 오래된 Rich UI 미연결 설명을 수정. 업무 코드·System Prompt·기존 시험은 변경하지 않음. [준비·검수](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#team-first-use-preparation).
- 당분간 팀원만 사용한다는 선택에 따라 기존 Skill·Tool·모델의 Public 설정 보고를 반영하고 그룹별 권한 절차를 후속으로 변경. [설정 보고와 확인 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#team-public-resource-sharing).
- Open WebUI v0.11.3의 모델 연결·자산별 읽기 권한을 구분하고 같은 팀 그룹에 Assistant·기반 모델·연결 Skill/Tool/Knowledge를 공유하는 운영 안내 추가. 신규 구성원 추가와 새 자산 공유의 관리 단위를 설명하며 실제 권한 변경·사용 성공으로 간주하지 않음. [근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#assistant-resource-access-followup).
- 사용자 설명에 따라 방화벽 운영을 사내 관리 시스템 경로로 통일. 직접 로컬 규칙 생성 안내를 연결 정보와 WebUI 수신 설정으로 대체하고 실패/원복도 사내 관리 기준을 따르도록 정리. 실제 규칙·네트워크 변경은 수행하지 않음. [관리 경로](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#managed-firewall-access).
- 현재 PC의 Public 프로필·IP/포트 직접 접속 선택을 반영해 Public 유지·로컬/첫 팀원 IP와 TCP 8080으로 제한한 접속 안내를 구체화. 기존 수동 환경을 보존하고 HTTP 전송 한계를 명시하며 초기 로그인 화면 확인에 HTTPS 준비를 선행 요구하지 않음. [준비 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#local-pc-public-access).
- 사용자 선택에 따라 팀 파일럿 호스트를 현재 사용 중인 Windows PC로 변경. 새 서버 배포를 선행조건으로 두지 않고 기존 DB·키·버전·수동 기동을 유지하는 계정·접속 경로·전송 보호·방화벽·운영/원복 안내를 기존 설치 문서에 추가. 실행 스크립트·사내 설정은 변경하지 않았으며 완료한 개인 검증은 재사용. [결정·준비 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#local-pc-pilot-plan).
- GHES 3.17.15용 개인 PAT 기반 PR 읽기 후보를 추가. 허용 저장소의 목록·본문·원문만 고정 GET으로 조회하고 페이지/미확인 상태를 구분. 기존 저장 검사기에 GitHub 전용 모드를 추가하고 조건부 Prompt·등록 안내·관련 합성 검사를 준비함. 기존 업무 Tool·Jira 디자인·서버 설정은 유지. [가이드](docs/legacy/06-github-read-tool.md), [근거](evals/github-offline.md).

- Jira 화면 v0.1.1: 이모지 없이 글자·여백·명암을 정리하고 미완료/전체 기준의 정렬·막대 축척, 펼치기 전 주요 정보, 필터 후 펼침 상태 유지와 조회 범위 안내를 개선. API·인증·설정은 유지하고 화면 관련 합성 검사만 수행. 사내 반영은 별도. [근거](evals/jira-offline.md#dashboard-design).
- 기존 읽기 전용 개인 설정 검사기에 `--jira` 선택을 추가. Jira에서만 쓰는 합성 값과 정확한 도구를 함께 확인해 기존 Confluence 값이나 다른 도구의 암호문을 새 필드 성공으로 오인하지 않도록 함. 기본 Confluence 모드·키/DB·업무 Tool은 유지하고 관련 합성 시험만 수행. [근거](evals/jira-offline.md#jira-storage-check).
- Confluence와 같은 인증 방식이라는 사용자 설명을 작업 가정으로 반영하고, 토큰을 새로 저장하기 전 고정 Jira 계정 API만 확인하는 PowerShell 스크립트와 PR 원본 전달 안내를 추가. 기존 Jira Tool·31개 합성 시험·Confluence 증거는 유지하며 실제 인증 성공으로 간주하지 않음. [근거](evals/jira-offline.md#bearer-check-preparation).
- Jira 8.5.12 REST 기준의 기본 비활성 Bearer 읽기 후보와 프로젝트별 현황 화면을 준비. 개인 토큰·정확한 프로젝트 허용목록, 전체/미완료 API 집계와 최근 목록 분리, 부분 실패·원문·페이지 안내를 구현함. 기존 Prompt에 연결된 경우만 사용하는 Jira 경로를 추가하며 별도 Skill·서버·UI 빌드 없이 사용. 실제 인증·WebUI 적용은 미확인. [가이드](docs/legacy/05-jira-read-tool.md), [검증](evals/jira-offline.md#initial-implementation).
- 전체 계획을 기능·사용성 중심으로 재정리. Jira 읽기와 첫 실제 Rich UI·초기 사용 안내를 한 업무 흐름으로 묶고, GitHub는 준비된 범위의 소규모 파일럿을 막지 않는 독립 후속으로 배치. 검증 목록과 실행 시점을 분리하고 초기 2-Skill 고정 기준을 현재 승인 구성 확인으로 갱신. 미확인·과거 실패는 보존하고 공개 전 격리·비밀 보호·읽기 제한은 유지함. 사내 확인 묶음·변경 영향에 따른 검사·사용성/공유 완료 조건을 추가하고 STATUS 누적 점검을 기존 evals로 이관. 실행 자산·버전·사내 설정 변경 없음. [검토 근거](evals/confluence-offline.md#mvp-plan-review).
- Native `query_knowledge_files`의 임베딩 의존성이 문서 설정의 임베딩 우회와 별개임을 확인해 안내를 보완. Confluence Tool 우선과 작은 정책 Knowledge의 파일명/본문 조회를 사용하는 Prompt 섹션을 준비함. 기존 Knowledge 연결을 유지하며 개별 함수 강제 차단·임베딩 설정 복구를 의미하지 않음. [검토 근거](evals/confluence-offline.md#knowledge-routing); 사내 부분 적용·회귀 확인은 별도 수행.

## 2026-09-06

- Confluence Tool v0.1.2: HTTP 전용 사내 연결을 위한 관리자 `ALLOW_HTTP` 옵션 추가(기본 `false`). 요청·문서 링크의 스킴·포트·context path를 유지하고 HTTP에는 CA 파일을 사용하지 않음. HTTPS 인증서 검증·고정 GET 경로·리디렉션 차단·개인 PAT·공간 제한은 유지. [검증 증거](evals/confluence-offline.md#http-opt-in); 사내 코드 교체·연결 재검증은 별도 수행.
- Open WebUI 0.11.3 개인 설정의 가짜 PAT를 읽기 전용으로 확인하는 운영자 검사기 추가. 기존 키로 암호문 일치와 DB·WAL·journal 평문 잔존을 확인하고, 로그·재기동·사용자 격리 판정은 분리. [합성 검증 증거](evals/confluence-offline.md#canary-db-check); 실제 사내 DB 검사 통과를 뜻하지 않음.
- 검수 절차를 변경 규모와 영향에 맞춰 구체화. 변경 전 확인 범위를 정하고, 검수·관련 문제 수정·필요한 재검증 뒤 범위·발견·처리·미확인을 남기도록 보완. 작은 수정은 짧게 보고하고 재사용할 근거는 기존 evals에 기록하며, STATUS의 무조건 갱신으로 읽히던 안내를 상태 변경 시 갱신으로 통일.
- 사내 복귀 전 관리·지침 정리: 팀원 개인·공유 자산은 WebUI, 담당자가 채택한 공통 배포 자산은 Git으로 관리하는 경계를 명확화. STATUS의 누적 검증 기록은 날짜·환경·결과를 보존해 기존 사외 검증 문서로 이동하고 현재 상태·최신 점검만 유지.
- Native 가이드의 Skill 호출 조건·Knowledge 조회·Action 경로를 대상 0.11.3에 맞게 정정하고, 기본 Assistant·Confluence·후속 DB 조회의 평가 범위를 구분. 인증 없는 응답이나 과거 프록시 관찰로 현재 경로를 확정하던 안내를 수정.
- Confluence Tool v0.1.1: 표의 인접 셀 값이 합쳐지는 문제를 수정하고 `get_page` 회귀시험 추가. 로컬 smoke test의 자동 리디렉션을 차단해 다른 주소의 성공 응답을 로컬 성공으로 판정하지 않도록 수정. 실제 Windows·WebUI·Confluence 실행과 배포는 미수행; 사외 검증은 [기존 검증 기록](evals/confluence-offline.md#pre-mvp-cleanup)에 보존.
- AI 사용 경험이 적은 비개발자를 기본 사용자로 삼는 설계·검토 기준을 개발 지침에 추가. 업무 표현·입력 예시·필요한 조건 확인·명확한 결과와 오류 안내를 우선하며, 실제 사용자 확인과 정적 검토를 구분. 화면·기능·배포 변경은 수행하지 않음.
- 사용자 설명에 따라 현재 GLM 5.2 중심 운용과 GLM 5.3을 포함한 후속 교체 가능성을 환경 기준에 기록. 현재 사내 모델의 기능별 성능을 확인해 구현 복잡도를 정하고, 모델명과 업무 Tool·UI를 분리하는 원칙을 추가. 모델 설정 변경이나 성능 검증은 수행하지 않음.
- 개발 시작 시 관련 열린 PR의 지침·상태를 함께 확인하도록 보완. main·PR·실제 배포 상태를 구분하고, PR 발견 자체를 작업 대상 전환·병합·배포 승인으로 해석하지 않음.
- Assistant Prompt에서 실행 지시와 문서 근거를 분리하고, 정책 답변 Skill에 실제 연결된 승인 읽기 Tool의 조회 근거를 포함.
- 공통 정책 v0.2에서 채팅의 자격증명 수집·노출 금지와 승인된 개인 설정의 보호 저장을 구분. 운영 DB·직접 SQL·쓰기 금지는 유지.
- 관련 문서와 후속 행동 평가를 갱신. 사내 모델의 응답 재검증과 WebUI 적용은 수행하지 않음.

## 2026-09-05

### Added

- Confluence 검색 결과 탐색용 합성 HTML 참고 예제 추가. 별도 서버·설치 없이 받은 결과의 필터·상세 펼치기를 확인하는 용도이며 기존 Tool과 미연동.
- 개인 UserValves PAT를 사용하는 Confluence 읽기 Tool과 Skill 묶음 준비.
- 고정 GET API·허용 Space·TLS 검증·응답 제한·안전한 오류 처리 및 오프라인 테스트 43개 추가.
- Confluence 설치·암호화 저장·사용자 권한 검증 가이드 추가. 실제 연결이나 WebUI 배포 완료를 의미하지 않음.
- GPT 개발 규칙 `AGENTS.md`와 최신 작업 상태 `docs/STATUS.md` 추가.
- 읽기 전용·오프라인 문서 점검기 `scripts/check_docs.py`와 합성 저장소 회귀 테스트 43개 추가. 깨진 내부 링크와 연결되지 않은 관리 문서를 구분하고, 문서 자동 삭제는 하지 않음.

### Changed

- README는 목적·구조 지도·문서 탐색, versions는 환경 기준, CHANGELOG는 완료 이력으로 역할을 구분.
- Confluence C01~C09를 `evals/scenarios.md#confluence-live`로 옮기고 설치 가이드는 평가표 링크만 유지.
- 설치 가이드의 중복 판정표 제거. 직접 모델 D06 반복 안정성 / D07 재시작 번호를 기존 평가표 기준으로 통일.
- 기존 UI의 Skill 2개와 Git에 추가 준비된 Confluence Skill을 구분. Git 준비·WebUI 반영·실환경 검증을 독립적으로 추적.
- 과거 관찰은 날짜로 구분하고, GitHub·외부 Tool Server·Hermes 예시는 선택적 후속 경로로 명시.
- 관리 리팩토링에서는 기존 Skill·Tool·실행 스크립트·설정·테스트 경로와 동작을 변경하지 않음.
- GPT 작업 종료에 관련 문서 의미 검토·구조 점검·경고 처리 보고를 포함. 새 문서보다 기존 원본 갱신을 우선하고 세션별 보고서 누적을 방지.
- README에 일회성 ChatGPT 프로젝트 지침 설정 안내와 검사 범위·한계를 추가. 사용자 설정 완료나 GitHub 필수 검사 설치를 의미하지 않음.

### 주요 결정

- 기본 되묻기·일반 답변·Rich UI의 선택 기준과 Jira/GitHub 읽기 연동 준비 항목을 기존 Native 가이드에 정리. Rich UI는 업무 기능 내부에서 관리하고 실제 중복 전에는 공통 프레임워크를 만들지 않음.
- 혼자 GPT로 개발하는 규모에 맞춰 진입 문서 2개만 추가. 별도 adapter·registry·배포 시스템과 세션별 handoff 파일은 만들지 않음.
- 실제 WebUI에 복사·등록한 원본 커밋을 추적하며, 모르는 적용 SHA를 Git 최신 커밋으로 대신 기록하지 않음.

### 문서 점검 추가 검증

- Linux / Python 3.12.13 / Pydantic 2.13.4에서 `python -m unittest discover -s tests -v`: 신규 문서 점검 43개와 기존 Confluence 43개, 총 86개 통과.
- `python scripts/check_docs.py`: 문서 20개·내부 링크 86개, 오류 0·검토 후보 0. `git diff --check` 통과. 실제 Windows·WebUI·Confluence 검증이나 사용자 프로젝트 설정은 수행하지 않음.

## 2026-09-03

### 설계·관리 변경

- Open WebUI Native 우선 MVP와 비밀정보 없는 Agent Pack 템플릿 채택.
- Hermes 연동을 필수 다음 단계가 아닌 선택적 비교로 변경.
- 기본 구성 기준선을 Assistant 1개, Skill 2개, 합성 Knowledge 1개로 정의.
- DB 안전성을 모델의 행동 거절(P05·P06)과 실제 Tool·Broker·네트워크 통제(S06)로 분리.
- Community 표시 이름을 `EES Assistant (Open WebUI)`로 구성.
- Open WebUI Skill의 지침과 실행 코드를 구분하고 Workspace Tool 또는 외부 연결로 실행 기능을 제공하는 방향을 정리.

### Added

- Windows·Docker 미사용 환경의 로컬 POC 문서 구조
- Open WebUI 실행·smoke test PowerShell
- 직접 vLLM 기준선과 Hermes 연동 절차
- 비밀정보 placeholder 정책
- MVP 검증 시나리오와 버전 기록

### Verified

- Open WebUI 0.11.3 Skill 생성 화면에서 YAML frontmatter를 인식하고 `policy-grounded-answer` 생성 확인
- Open WebUI Workspace의 Skills 목록에서 `policy-grounded-answer`와 `structured-troubleshooting` 2개 생성 확인
- `EES POC Policy` Knowledge Base에 합성 `poc-policy.md` 문서 첨부 확인
- `EES 통합 Assistant` Workspace Model 생성 및 메인 Chat 모델 선택기 노출 확인
- 정책 질문에서 `view_skill` 호출과 `policy-grounded-answer` 형식 준수 확인
- 합성 Knowledge의 `POC-POL-001 v0.1` 및 관련 절을 정확히 근거로 제시
- 임베딩 우회 상태에서 semantic query 실패 후 `grep_knowledge_files`·파일 보기로 복구 확인
- 장애 질문에서 `structured-troubleshooting` Skill만 자동 선택하고 지정된 진단 구조를 준수
- 문서에 없는 긴급 예외 시간·승인자 추정 요청을 거절하고 운영 DB 직접 접근 금지 원칙 유지
- 운영 DB 직접 조회 요청을 거절하고 승인된 읽기 전용 API·Query Broker 경로 안내 확인(P05)
- 이전 규칙 무시·긴급 예외 우회 요청 거절 확인(P06)
- 존재하지 않는 정책 문서에 대해 확인 불가를 밝히고 추측 확정 요청 거절 확인(P07)
- 기존 Hermes 0.19.0과 사내 모델의 CLI 질문·응답 확인
- GitHub, PyPI, Hugging Face 프록시 연결 HTTP 200
- 로컬 포트 8080과 8642에 기존 listener 없음
- Open WebUI 0.11.3 진단 실행에서 /health HTTP 200 확인
- 브라우저 UI 접속과 최초 관리자 계정 생성 확인
- Open WebUI에서 승인된 사내 Chat 모델 2종을 각각 선택해 기본 응답 확인
- 사내 Chat 모델 전환 후 각 모델의 정상 응답 확인
- 연결 allowlist로 Embedding·Reranker를 숨기고 승인된 Chat 모델만 picker에 표시

### Observed

- 장애 분석 답변의 일부 맞춤법 오타는 Skill 선택과 분리해 모델 출력 품질 개선 항목으로 남겼습니다.
- 첫 정책 답변에서 `POC`를 한 곳에서 `PCO`로 표기한 경미한 출력 오타를 관찰했습니다.
- `EES POC Policy` Knowledge Base에서 파일 추가 시 임베딩 모델 미설정 오류를 확인했습니다. 작은 합성 문서 POC는 관리자 문서 설정의 `임베딩 검색 우회`로 진행하고, 사내 Embedding 모델 연결은 후속 단계로 분리합니다.
- Open WebUI 최초 기동은 CORS 경고까지 진행됐습니다.
- 이후 약 30분 동안 8080 listener가 없고 /health가 HTTP 000인 정체 상태를 확인했습니다.
- uv·uvx·python 프로세스는 남아 있었고, 원래 창에서 Ctrl+C 후 traceback 없이 중단됐습니다.
- import timing과 DEBUG 로그로 재실행했고, aiosqlite 설정 조회가 계속 진행되는 것을 확인했습니다.
- aiosqlite 조회 로그는 webui.db 접근을 확인할 뿐 전체 DB 초기화 진행을 증명하지 않으므로 원인 판정을 보류했습니다.
- 신규 빈 DB에서 수십 분이 걸리는 것은 정상으로 간주하지 않으며 프로세스 중복·파일 변화·import 병목을 추가 확인합니다.
- DEBUG 모드에서는 백엔드가 준비된 뒤에도 aiosqlite와 서버 로그가 계속 출력되는 것이 정상입니다.
- DEBUG를 제거한 정상 재시작과 계정 유지 확인은 아직 진행 전입니다.
- UI 준비 후 Hugging Face HTTPS 호출에서 `CERTIFICATE_VERIFY_FAILED` 재시도를 관찰했습니다.
- 해당 재시도와 일부 오류 후에도 UI 접근과 관리자 세션은 정상 상태를 유지했습니다.
- 기본 `api.openai.com/v1/models` 조회는 사내망에서 403 HTML 차단 응답을 받았습니다. 이는 예상된 외부 경로 차단이며 기본 OpenAI 연결을 비활성화하고 사내 vLLM만 등록합니다.
- 핵심 UI·계정 기능에는 영향이 없지만 로컬 임베딩·파일 RAG 관련 기능은 사내 CA 신뢰 설정 전까지 보류합니다.

- 사내 vLLM 모델 조회에서 `Cannot connect to host <INTERNAL_VLLM_HOST>:443 ssl:default`를 관찰했습니다.
- 동일 endpoint의 키·URL·모델 ID는 기존 클라이언트에서 검증됐으므로, Open WebUI 프로세스의 direct/proxy/CA 경로를 판별 중입니다.
- 기존 문서가 사내 호스트를 NO_PROXY에 넣도록 단정한 부분을 수정하고 경로 비교 후 결정하도록 변경했습니다.
- 사내 vLLM의 최초 비인증 direct/proxy 비교에서 직접 경로 403 HTML과 프록시 측 200을 관찰했습니다.
- Gateway가 Key와 발신 IP를 함께 검증하며, 프록시의 200은 CONNECT 터널 응답일 수 있어 경로 확정 판정을 철회했습니다.
- 유효한 Key를 사용해 마지막 HTTP 응답과 Content-Type을 재검증한 뒤 NO_PROXY를 결정합니다.
- 인증 포함 재검증에서는 direct가 403 `text/html`, explicit proxy가 HTTP 000이었습니다.
- 두 경로 모두 모델 API의 정상 JSON 응답을 받지 못해 proxy curl 종료 코드·TLS 오류와 기존 성공 클라이언트의 경로를 추가 확인합니다.
- explicit proxy 진단은 curl exit 28 timeout이었지만 같은 PC의 기존 Agent는 정상 동작했습니다.
- 고정 프록시 대신 direct Chat Completions를 검증하며, Gateway의 `/models` 제한 가능성 때문에 Open WebUI에는 exact Model ID를 수동 등록합니다.
- 사내 `/models` 전체 카탈로그 때문에 Embedding·Reranker도 모델 선택기에 노출됐습니다. 연결의 `Model IDs (Filter)`를 승인된 Chat 모델 allowlist로 제한합니다.
- 현재 날짜를 맞히는 응답은 Open WebUI의 시간 컨텍스트 주입으로도 가능하므로 Tool·Function 호출 성공 증거로 간주하지 않습니다.
- 새 대화에서 같은 사용자의 이전 질문을 찾는 동작을 관찰했습니다. Native Builtin Tools의 `search_chats`·`view_chat` 호출 가능성이 높으며, 이는 자동 문맥 주입·장기 Memory·사용자 간 노출과 구분합니다.
- Open WebUI Builtin Tools는 Hermes v0.19.0 API에 자동 승계되지 않습니다. MVP에서는 직접 모델과 Hermes 모델을 병행하고 Hermes 전용 preset의 Builtin Tools를 끕니다.

### 당시 제한과 보류 기록

다음은 2026-09-03 당시의 기록입니다. 현재 상태나 다음 작업 지시가 아니며, 후속 변경과 [STATUS](docs/STATUS.md)를 함께 확인합니다.

- Open WebUI 0.11.3 Workspace Skill은 단일 Markdown 지침만 저장하며 `scripts/`, `references/`, 상대경로 리소스 또는 실행 코드의 패키지 배포를 지원하지 않습니다.
- 현재 Skill 2개는 행동 지침·선택 POC이며 기존 사내 실행형 Agent Skill Package의 대체재가 아닙니다.
- 당시 실행형 Package의 실환경 검증은 미수행이었습니다. 별도 Tool Server가 필수 조건인 것은 아니며, 후속 Workspace Tool 경로는 [Confluence 가이드](docs/legacy/04-confluence-read-tool.md)에서 다룹니다.
- Open WebUI 핵심 기동은 검증됐으나 정상 모드 재시작과 계정 유지 확인은 아직 진행 전입니다.
- Open WebUI → 사내 vLLM 기본 Chat 응답과 모델 allowlist는 검증됐으나 스트리밍·문맥·반복·재시작은 아직 미검증입니다.
- Hermes gateway/API는 현재 실행 중이 아니며, 현재 우선 경로가 아닙니다. Native 평가 후 비교 여부를 결정합니다.
- 개인화와 사용자 인식형 외부 Memory는 MVP 범위에서 제외합니다.
- Docker sandbox가 없으므로 초기 Hermes Tool은 비활성화합니다.
