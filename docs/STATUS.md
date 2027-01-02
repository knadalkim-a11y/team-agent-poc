# EES Workflow 현재 상태

## 사내 적용본

기존 Windows PC에서 71번을 사용한다는 보고가 있다. [전환 당시 기록](../evals/standalone-71-20261220.md#native-stop)과 [이전 확인 이력](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/docs/STATUS.md)을 보존한다. 서버 PC 재부팅 후 운영자가 현재 버전 `bd1ad994df79`를 확인했다. 이전 배포에서 기존 앱이 종료되지 않은 원인은 미확인이다.

## 다음 하나

[기존 갱신 명령](../standalone/README.md#workflow-update)의 `commit`을 대상 ZIP 및 **내 계정**에서 확인한다. 실행 중이던 절차에서 [같은 작업과 API 결과가 열리는지](../standalone/README.md#resume-procedure) 확인한다. 재호출이 생기지 않아야 한다.

<a id="delivery-plan"></a>

## 실행 계획

| 우선순위 | 실제 확인할 흐름 | 로컬 근거 |
| --- | --- | --- |
| 1. GSOP 작성 | 새 작업을 배치하고 조건·합류·담당자 확인 설정 | [등록](../evals/standalone-105-20261229.md) |
| 2. 도구 등록 | 다른 PC에서 호출 허용, 개인 인증과 최초 파일 시험 | [팀 서버 검증 기준](../evals/standalone-http109-20261229.md#team-registration) |
| 3. 연결과 수행 | 실제 API 응답을 다음 작업과 연결하고 기록 보존 | [초안](../evals/standalone-direct-execution-20261230.md) · [이어서 수행](../evals/standalone-resume-20261230.md) · [삭제](../evals/standalone-procedure-delete-20261230.md) |
| 4. 현황 | 공장·시스템과 표준 절차의 관계, 셋업·운영·장애대응 | 범위 결정 전 |
| 5. AI와 절차 간 실행 | 사람이 검토하는 초안과 여러 GSOP의 인계 규칙 | [장기 설계](specs/workflow-knowledge.md#graph-execution) |

## 진행 중인 화면 일

[116-3 카드와 116-4 상세 패널](../standalone/README.md#cards-114)은 두 보기에서 선택한 항목의 패널을 공유한다. [로컬 검증](../evals/standalone-cards114.md#materials-116)과 별도로 사내 갱신 후 기존 절차에서 입력·API·산출물 선택과 엑셀 및 PDF 표시를 확인한다.

[115-6 도구 등록](../standalone/README.md#http-109)은 시험값과 업무 절차 표시 설정을 같은 행에서 편집한다. [로컬 확인](../evals/standalone-http109-20261229.md#tools-115)과 별도로 사내 갱신 후 새 판을 연결해 선택한 입력과 엑셀 산출물만 표시 이름으로 나오는지 확인한다.

[114-10 작업 카드](../standalone/README.md#cards-114)의 게시본에서 응답 항목과 복원 파일이 따로 표시되던 문제를 고쳤다. [합성 파일 대조](../evals/standalone-cards114.md#visual-114)와 별도로 갱신 후 사내 게시본의 최근 결과에서 확인한다.

[통합 시안과 구현 범위](mockups/ees-work/unified-20261216/README.md)를 구분한다. [파일 입출력](../standalone/README.md#files-113), [공통 결과 패널](../standalone/README.md#exchange-111), [실행 중인 절차 열기](../standalone/README.md#resume-procedure)는 현재 앱에서 확인할 수 있다. 새 업무 절차는 [116-3 작업 카드](../standalone/README.md#cards-114)에서 시작한다. [합성 검증](../evals/standalone-cards114.md)과 사내 적용을 구분한다.

## 결정 필요

공장별 변형과 표준 절차의 관계, 대시보드 집계 단위, 여러 절차를 자동으로 잇는 권한은 [기존 검토 내용](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/docs/STATUS.md#결정-필요)을 참고한다. 추가 구현은 별도로 정한다.

## 미해결

현장별 외부 서비스의 권한과 응답은 합성 시험으로 판정할 수 없다. 문제가 재현되면 [실패 색인](../evals/scenarios.md#evidence-index)에서 단계와 오류 코드를 먼저 대조한다.

## 미확인

회사 환경의 실제 호출·파일 수신과 저장된 자격증명은 검증하지 않았다. 이미 사용 중인 업무를 삭제하거나 쓰기 API를 반복 호출해 점검하지 않는다.

## 최근 점검

[변경별 검사와 빌드 재사용](../evals/current-development.md#focused-checks) · [배포 검증](../evals/current-development.md#operator-71) · [제품 검증 기록](../evals/scenarios.md) · [이전 설치의 보존 지점](https://github.com/knadalkim-a11y/team-agent-poc/tree/legacy-openwebui-final)
