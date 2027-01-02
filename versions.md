# EES Workflow 실행 환경

| 대상 | 기준 | 관리 원본 |
| --- | --- | --- |
| 서버 | CPython 3.11 x64, FastAPI 0.168.1, Uvicorn 0.58.0, SQLite, PyNaCl 1.6.2 | [요청 목록](standalone/requirements.in) · [고정 판](standalone/requirements.txt) |
| 웹 | Node.js 22.16.0으로 빌드, React 19.2.4, React Flow 12.12.1, TweetNaCl 1.0.3, PDF.js 6.5.438 | [선언](standalone/web/package.json) · [잠금 파일](standalone/web/package-lock.json) |
| 개발 | Python 검증 도구, Chromium 및 브라우저 시험 | [개발 의존성](standalone/requirements-dev.txt) · [검사 범위](docs/development-plan.md) |
| 사내 PC | Windows와 등록된 Python, Git, 사용자별 인증 | [기존 PC 갱신](standalone/README.md#workflow-update) · [새 PC](standalone/README.md#workflow-first-install) |
| 배포본 | 대상 운영체제 정보와 고정 의존성을 담은 SHA별 ZIP | [Windows 제작 환경](.github/workflows/ees-workflow-zip.yml) · [보호 검사](scripts/ees_workflow_archive.py) |

Windows용 ZIP에는 빌드한 React 화면과 Python 라이브러리가 들어갑니다. 설치 PC에 Node.js를 설치할 필요가 없습니다. 선택 사항인 [AI 검토](standalone/README.md#선택-사항인-ai-검토)는 허용한 모델 엔드포인트로 연결합니다.

## 변경 규칙

버전 변경은 선언과 잠금 파일을 함께 갱신합니다. 배포 해시, 기존 PC에서 사용하는 운영 명령과 복귀 가능 여부를 확인합니다. [이전 앱과 모델 환경의 버전 이력](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/versions.md)은 과거 설치를 확인할 때만 참고합니다.
