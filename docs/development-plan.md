# EES Workflow 개발 개선 계획

개발 AI가 같은 파일을 다시 찾는 시간과 잘못된 전제로 만드는 시안, 병합 직후의 수정 PR을 줄인다. 기준은 2026-12-13의 [main 5b16c9b](https://github.com/knadalkim-a11y/team-agent-poc/commit/5b16c9bed0aa0e211e211596707e608794572414)다. 제품의 진행 순서는 [현재 상태](STATUS.md#delivery-plan)에 둔다.

## 먼저 적용할 것

| 순서 | 이번 변경 | 효과를 확인하는 방법 |
|---|---|---|
| 1. 시작 | [공통 지침](../AGENTS.md)은 짧게 두고 [상세 절차](ai-development-details.md)는 해당 작업에서만 읽는다. | 공통 지침이 Windows 줄바꿈에서도 32 KiB 이내인지 시험한다. 현재 상태는 ‘다음 하나’까지 먼저 읽고 관련 항목을 검색한다. 두 필수 문서의 기존 합계는 61,867바이트다. |
| 2. 설계 | 제품 입력부터 저장·조회까지 대표 사례 하나를 따라간다. 병렬 초안은 화면명과 판으로 구분한다. | [기한이 있다고 가정해 네 판을 다시 그린 사례](../evals/figma-product-parity-20261111.md#progress-board-deadline-premise-20261208)처럼 기존 기능으로 설명한 값을 실제로 얻을 수 있는지 확인한다. 새 제안은 표시한다. |
| 3. 구현 | 기능별 원본·시험을 함께 찾고, 변경 범위에 맞는 로컬 검사를 실행한다. | 분류하지 않은 코드나 공통 CSS가 섞이면 빠른 검사 전체로 돌아간다. PR 자동 검사와 사내 배포 전 전체 검사는 그대로 둔다. |
| 4. 병합 | 현재 PR의 마지막 커밋과 CI·리뷰가 가리키는 커밋을 대조한다. | [리뷰가 늦은 #162](https://github.com/knadalkim-a11y/team-agent-poc/pull/162)와 [이전 커밋을 검토한 #164](https://github.com/knadalkim-a11y/team-agent-poc/pull/164)를 재현한다. 병합 요청과 추가 검증은 별도로 확인한다. |

## 한 작업에서 쓰는 명령

저장소 루트에서 필요한 명령만 쓴다. 기존 Windows 서버 명령은 그대로다. 아래 네 명령은 서버를 설치·기동하지 않는다.

```shell
python scripts/dev_ees.py context tools
python scripts/dev_ees.py check --plan
python scripts/dev_ees.py check
python scripts/dev_ees.py mock progress
python scripts/dev_ees.py ready 174
```

- **context** 입력값은 `tools`, `authoring`, `execution`, `dashboard`, `dev`다. [경로와 시험 표](../scripts/ees_changes.py)가 탐색과 검사 선택에 함께 쓰인다. 의존성을 모두 추론하지 않으므로 표시한 추가 검증 조건도 확인한다.
- **check** 기본 기준은 로컬 `origin/main`과 HEAD의 공통 조상이다. 최신 원격을 먼저 확인하고 필요하면 `--base <참조>`를 쓴다. 커밋·스테이징·작업 트리·추적 전 파일을 고려한다. `--plan`은 실행 없이 범위를 보여 준다. 대시보드 목업 묶음이 바뀌면 해당 화면의 브라우저 검사도 실행한다. 검사에는 Git과 [시험 환경](../versions.md#독립-자동-시험-환경)이 필요하다. `dist/change-*/checks.json`에 선택 결과·실행 시간·종료 코드가 남는다. 성공은 명령의 종료 코드 기준이다. 건너뛴 Python 시험은 별도 집계한다. 실패 시 같은 폴더의 번호별 로그를 본다. 로그는 로컬에만 두고 PR에는 관련 결과와 미실행 범위만 적는다.
- **mock** [셋업 27번](mockups/ees-work/design-mock-src/27-progress.html)은 `progress`, [장애대응 28번](mockups/ees-work/design-mock-src/28-incident.html)은 `incident`다. Node Playwright와 Chromium으로 메타데이터에 등록된 원본과 HTML의 해시를 확인하고, 그 판의 HTML에서 화면 크기·검사 항목과 캡처 목록을 재검한다. 편집 중인 초안은 기존 빌더와 개별 화면 검사로 검토한다. `--wheel <고정 wheel>` 또는 `--fonts-dir <글꼴 폴더>`와 fontTools·Brotli가 있으면 별도로 빌드해 줄바꿈을 맞춘 뒤 HTML까지 대조한다. `dist/mock-*/`에서 캡처와 검사 결과를 확인한다. 승인된 판의 파일과 기존 증거는 덮어쓰지 않는다.
- **ready** 예시의 번호는 대상 PR 번호로 바꾼다. 이 저장소를 조회할 수 있는 GitHub CLI(`gh`)로 [병합 준비 상태](../scripts/ees_pr_ready.py)를 읽는다. `READY`(0)는 조회 당시의 조건 충족, `HOLD`(1)는 미완료·확인 필요, `CHECK_FAILED`(2)는 조회 실패다. 요약이 없거나 형식이 바뀌면 통과로 추정하지 않는다. 댓글 100개 이상 또는 한 페이지에 담기지 않는 정보는 직접 확인한다. GitHub 연결만 있는 환경에서는 마지막 커밋·빠른 검사·공식 리뷰 요약·미해결 대화를 PR에서 직접 대조한다. 병합 요청이 있으면 확인한 SHA를 병합 조건으로 전달한다. 이 명령은 브랜치 보호를 설정하거나 병합을 실행하지 않는다.

## 이번 시범과 다음 판단

[합성 셋업 5개 작업](../tests/fixtures/ees_progress_example.json)을 [제품 회귀 시험](../tests/test_ees_progress_example.py)과 다음 대시보드 설계에서 재사용한다. 한 작업은 적용 제외, 두 작업은 완료, 하나는 부분 결과 확인, 하나는 확인 대기다. 남은 작업 수는 사람이 부분 결과를 확인할 때 2에서 1로 줄고 완료 수는 2로 유지된다. 완료만 세면 50%, 확인한 부분 결과까지 세면 75%다. 두 값은 표시 후보이며 기존 목업과 집계 규칙은 유지한다.

다음 기능 변경에서 같은 종류의 PR끼리 **기존 값 오인으로 다시 그린 횟수, 최종 커밋 리뷰 누락, 병합 뒤 결함 수정, 로컬 검사 시간**을 비교한다. 검사 범위와 환경이 다르면 속도 개선으로 합산하지 않는다. 사용자 피드백에 따른 정상적인 시안 변경은 재작업에서 뺀다. 검증 결과는 기존 PR·CI와 로컬 보고서를 활용한다.

누락이 드러난 기능부터 경로 표와 사례를 보완한다. 추가 자동화는 반복 비용이 확인된 곳에 적용한다. 오래된 파일은 새 기록이 계속 붙는지, 코드·시험·문서가 참조하는지, 어떤 증거를 보존해야 하는지 먼저 검토한다. 기존 기록 삭제나 배포 자동화는 이번 범위에 없다.
