# EES Workflow · 독립 실행판

**GSOP를 한 번 등록하면 업무 지도, 단계별 안내, 수행 화면과 실행 기록이 같은 절차를 가리킵니다.** 63번의 네 메뉴와 색상, 사이드바, 작업 편집기, API 명세와 판정 화면을 유지했습니다. 이 폴더만으로 빌드하고 실행합니다.

| 들어갈 곳 | 하는 일 |
| --- | --- |
| 업무 지도 `/map` | 시스템별 게시 절차, 한 절차의 단계와 작업, API 사용과 결과 → 입력 연결을 봅니다. |
| 업무 절차 `/procedures` | 초안 작성·시험·게시, GSOP 읽기, 수행 준비, 작업 실행과 사람의 결과 확정을 진행합니다. |
| 실행 기록 `/records` | 해당 회차에서 사용한 게시 당시 버전, 작업별 시도와 근거, 실제 입력의 출처를 확인합니다. |
| 도구 `/tools` | API 명세, 입력·결과 필드, 시험 및 사용 절차와 변경 영향을 확인합니다. |

첫 접속 시 로그인 후 업무 지도가 열립니다. 계정 권한이 확인된 경우 선택한 절차나 작업의 링크로 직접 들어갈 수 있습니다. `Ctrl+K` 또는 `⌘K`로 절차·작업·API·기록을 찾습니다. 노드는 끌거나 방향키로 옮깁니다. 촘촘한 지도에서는 시스템 이름을 눌러 범위를 좁히거나 목록을 여세요. 즐겨찾기는 브라우저에 계정별 식별자로만 남습니다.

## 로컬에서 시작하기

Python 3.11과 최신 Chromium 계열 브라우저를 기준으로 확인합니다. **소스**를 받았다면 Node.js 22와 npm 10으로 웹 앱을 먼저 빌드합니다. 아래 명령은 PowerShell에서 이 문서가 있는 디렉터리를 기준으로 실행합니다. 한 단계가 실패하면 다음 단계로 넘어가기 전에 오류를 확인하세요.

```powershell
Push-Location .\web
try {
    npm ci
    if ($LASTEXITCODE) { throw "npm ci 실패" }
    npm run build
    if ($LASTEXITCODE) { throw "React 빌드 실패" }
} finally { Pop-Location }
```

**프로그램 ZIP**에는 빌드한 화면과 글꼴이 포함됩니다. 압축을 새 폴더에 풀고 여기부터 시작합니다. 실행 PC에는 Python과 의존 패키지만 필요합니다.

```powershell
py -3.11 -m venv .venv
$Python = ".\.venv\Scripts\python.exe"
& $Python -m pip install -r .\requirements.txt
if ($LASTEXITCODE) { throw "Python 의존성 설치 실패" }
$Data = Join-Path (Split-Path (Get-Location).Path -Parent) "ees-independent-data"
```

처음 사용할 때 아래 두 방법 중 하나를 선택합니다. `$Data`는 아직 없는 전용 폴더여야 합니다. 운영 DB가 있는 폴더나 웹 폴더 아래를 지정하지 마세요.

**빈 업무 공간을 만들 때** 관리자 이메일을 입력합니다. 비밀번호는 터미널에서 두 번 입력합니다. 길이는 12~256자입니다. 공용 기본 비밀번호, 예시 업무와 외부 호출은 없습니다.

```powershell
$Admin = Read-Host "새 관리자 이메일"
& $Python -m ees init --data $Data --admin-email $Admin
if ($LASTEXITCODE) { throw "새 저장소 생성 실패" }
```

**기존 자료를 가져올 때** 아래 [이관 범위](#migration)를 먼저 확인합니다. 동일한 시점에 확보한 업무·계정 DB의 오프라인 SQLite 백업 사본과 기존 활성 관리자 이메일을 사용합니다. 독립 앱에서 쓸 새 비밀번호를 입력합니다.

```powershell
$Admin = Read-Host "백업에 있는 활성 관리자 이메일"
$WorkCopy = Read-Host "ees-work.sqlite3 백업 사본의 전체 경로"
$AccountCopy = Read-Host "webui.db 백업 사본의 전체 경로"
& $Python -m ees migrate --data $Data --work-backup $WorkCopy --accounts-backup $AccountCopy --admin-email $Admin
if ($LASTEXITCODE) { throw "이관 실패. 기존 앱과 백업을 유지하세요." }
```

두 경우 모두 다음으로 검사하고 시작합니다. 이후 기동 때는 `$Python`과 `$Data`만 다시 지정한 뒤 이 블록을 사용합니다.

```powershell
& $Python -m ees verify --data $Data
if ($LASTEXITCODE) { throw "저장소 확인 실패" }
& $Python -m ees serve --data $Data --port 8080
```

[로컬 업무 지도](http://127.0.0.1:8080/map)에서 로그인합니다. 서버 상태 확인은 `GET /api/health`를 사용합니다. 새 관리자는 **관리 설정 → 구성원 → 그룹 → 공장 → 업무 권한**에서 담당자와 업무 범위를 정합니다.

Linux에서도 같은 디렉터리에서 아래처럼 실행할 수 있습니다. 소스 빌드가 필요한 경우 먼저 `(cd web && npm ci && npm run build)`를 실행합니다.

```bash
python3.11 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
export EES_DATA="$(dirname "$PWD")/ees-independent-data"
read -r -p "관리자 이메일 " ADMIN
.venv/bin/python -m ees init --admin-email "$ADMIN" &&
.venv/bin/python -m ees verify &&
.venv/bin/python -m ees serve
```

<a id="migration"></a>

## 이관 범위와 원복

- 기존 서비스, 코드, 환경 변수와 데이터 폴더를 유지합니다. **같은 실제 업무를 양쪽에서 중복 수행하지 마세요.** 운영 전환 시 먼저 쓰기를 멈추고 외부 요청·대기 작업을 확인한 뒤 동일 시점의 백업을 다시 확보합니다.
- 이관 입력은 이전 업무 저장 형식 `work_schema=2`, `work_operations_schema=1`과 계정 저장소의 `user`, `auth`, `group`, `group_member`입니다. 원본 파일을 변경하지 않습니다. `-wal`, `-shm`, `-journal`이 남은 파일은 거부합니다. 보조 파일을 지우지 마세요. SQLite 백업 기능으로 완결된 사본을 준비합니다.
- 업무 DB를 비공개 임시 폴더에 복제하고, 무결성·필수 테이블·버전·테이블별 행 수 및 내용 해시를 대조합니다. 두 입력 파일의 SHA-256도 재검사합니다. 검사가 끝난 뒤 새 경로로 옮깁니다. 기존 경로에는 덮어쓰지 않습니다.
- 기존 계정의 ID·이메일·이름·역할·활성 상태와 그룹·소속을 새 계정 DB로 옮깁니다. 이전 비밀번호 해시, 로그인 세션, 대화, 첨부, 개인 설정, 모델 키는 원래 서비스에 보존됩니다. 지정 관리자만 새 암호로 먼저 로그인합니다. 관리자는 본인 확인 후 다른 구성원의 임시 비밀번호를 발급합니다. 첫 로그인 시 비밀번호 변경이 필요합니다.
- 초안, 게시 버전, 공장과 권한, 설정, API 명세와 호출 판, 회차·시도·판정·원문·수정 이력은 복제본에 남습니다. 원본 사용자 ID나 API 권한을 확인할 수 없는 실행 근거는 공개하지 않습니다. 외부 연결과 인증은 별도로 구성합니다.
- 과거의 코드 도구, 스킬, 도구로 채우던 선택지, 예약·백그라운드 실행과 대화 연결을 자동 재개하지 않습니다. 필요한 작업을 초안에서 다시 연결하고 검토한 뒤 새로 게시합니다. 이전 실행본의 연결은 바뀌지 않습니다. 실행 중 중단된 작업은 새 서버가 결과 미확인으로 표시할 수 있습니다. 외부 시스템에서 접수·효과를 먼저 확인합니다.
- 첫 로그인 후 계정별 시스템·공장 범위, 게시 절차 수와 버전, 대표 실행의 원본 결과와 사용 작업, API 허용 범위를 대조합니다. 권한과 승인 조건 확인 전에는 실제 변경 요청을 보내지 않습니다.
- 원복 시 독립 서버를 종료하고 그동안 새로 쓴 기록과 외부 효과를 대조합니다. 원래 앱은 기존 저장소로 다시 시작할 수 있습니다. 두 DB 간 자동 역이관이나 동기화는 없습니다. 새 앱이 만든 자료와 서버 밖의 변경 결과는 별도로 보존해야 합니다.

## 접근 제어와 운영

- 조회·수행·절차 관리·변경 요청·승인을 구성원 또는 그룹에 시스템·공장별로 부여합니다. 기존 시스템 그룹 매핑도 유지됩니다. 절차 관리는 전체 공장 범위가 필요합니다. 관리자는 계정·그룹·공장·권한·API 서비스와 명세를 관리합니다.
- FastAPI가 웹 화면과 `/api/*`를 같은 출처에서 제공합니다. 세션은 임의의 값으로 만들고 서버에는 해시만 보관합니다. 로그인 쿠키에는 `HttpOnly`, `SameSite=Strict`가 적용됩니다. HTTPS에서는 `Secure`와 `__Host-` 접두사도 사용합니다. 로그인 유효 시간은 12시간입니다. 암호는 Argon2id로 해시합니다.
- 기본 수신 주소는 루프백입니다. 팀에 공개할 경우 HTTPS 리버스 프록시를 같은 서버 앞에 두고 원래 `Host`를 보존합니다. `--origin https://호스트` 또는 `EES_PUBLIC_ORIGIN`을 브라우저 주소와 정확히 맞춥니다. 경로·끝 슬래시 없이 도메인 루트에서 제공합니다. TLS 종료 지점에 요청 크기와 접속 제한을 설정합니다. 앱은 전달받은 클라이언트 IP 헤더를 신뢰하지 않습니다. 직접 외부 포트를 열지 마세요.
- 한 데이터 폴더에 서버 프로세스 한 개를 사용합니다. 로컬 디스크와 OS 접근 권한으로 보호합니다. Windows에서는 폴더 ACL을 서비스 운영 계정만 읽도록 설정합니다. SQLite 파일과 백업에는 업무 근거와 비밀번호 해시가 들어 있습니다. 서버 비밀값은 OS의 보호된 저장소에서 실행 프로세스에 주입합니다.
- **서버를 중지한 뒤** `python -m ees backup --data <데이터> --out <새_백업_경로>`로 독립 앱의 업무·계정을 함께 백업합니다. 업무·계정·그룹·감사 기록을 테이블별로 대조합니다. 로그인 세션과 실패 횟수는 백업에 남기지 않습니다. 새 경로에서 `verify`로 검사합니다. 복원할 때는 백업 폴더를 새 전용 경로에 한 번 더 복제한 뒤 그 경로로 시작합니다. 관리자 비밀번호 복구는 중지 상태에서 `python -m ees recover --data <데이터> --admin-email <활성_관리자_이메일>`로 합니다. 해당 관리자의 이전 세션은 종료됩니다.

## 실제 API 연결

관리 설정 → 서비스 연결에서 서비스를 저장한 다음 서비스 ID를 복사합니다. 구성원 편집 화면에서 사용자 ID를 확인합니다. 서버의 `EES_WORK_API_SERVICES`에 아래 형태의 JSON을 넣고 재시작합니다. 예시 호스트와 ID는 모두 가상입니다.

```json
{
  "service-id": {
    "base_url": "https://api.example.test/maintenance",
    "actor_ids": ["user-id"],
    "user_credential_headers": {
      "user-id": { "Authorization": "EES_EXAMPLE_USER_AUTH" }
    }
  }
}
```

- `base_url`은 사용할 수 있는 출처와 경로의 범위입니다. 사용자별 인증 환경 변수에는 해당 사용자의 전체 인증 헤더 값을 보관합니다. 필요한 경우 인증 방식의 접두사까지 포함합니다. 앱 화면, API 명세, JSON 설정, Git에 실제 키를 적지 않습니다. TLS 인증서 검증을 유지합니다.
- `actor_ids`를 생략하면 서비스 자체의 사용자 제한이 없습니다. 실제 업무에서는 권한 있는 ID를 나열하세요. 사용자별 헤더가 설정된 서비스는 해당 사용자의 설정이 없을 때 거부합니다. 관리자 계정도 연결 권한을 건너뛰지 않습니다.
- 도구 → 도구 등록에서 API 이름, 서비스, 주소와 메서드, 입력의 위치·이름·자료형, 결과 필드와 경로를 정합니다. 시험에서는 조회 API가 실제 시스템으로 나갈 수 있습니다. 변경용 API의 시험은 전송 내용을 미리 봅니다.
- 업무 절차 → 절차 등록에서 단계와 작업을 추가합니다. 예를 들어 1.1 ‘관리 번호 조회’의 결과 `code`를 선택하고 1.2 ‘최근 보전 상태 확인’의 입력 `id` 출처를 그 결과로 지정합니다. 게시하고 수행하면 1.1의 확정된 시도·필드와 실제 값이 1.2의 실행 근거에 남습니다.
- 변경 요청은 별도 승인 인원, 전송 의사 확인, 상태 조회와 효과 검증을 거칩니다. 상태 확인이 필요한 서비스는 위 객체에 아래처럼 `observations`를 추가합니다. `operation-id`는 변경 API의 작업 ID입니다. `{id}`는 `identifier`에 지정한 요청 추적 값으로 대체됩니다. 상태 값과 효과 기준은 실제 서비스 계약에 맞춰야 합니다.

```json
{
  "observations": {
    "operation-id": {
      "correlation_header": "X-Request-ID",
      "status": {
        "url": "https://api.example.test/maintenance/requests/{id}",
        "identifier": "correlation_id",
        "field": "status",
        "states": {"WAIT": "accepted", "RUN": "running", "DONE": "reported_complete"}
      },
      "effect": {
        "url": "https://api.example.test/maintenance/results/{id}",
        "identifier": "correlation_id",
        "field": "applied",
        "criterion": {"check": "보전 이력 반영"},
        "equals": true
      }
    }
  }
}
```

작업의 ‘효과 확인 기준’과 `criterion.check`가 같아야 합니다. 접수·완료 보고와 실제 반영을 구분합니다. 응답이 불명확한 요청은 중복 전송하지 않고 기존 요청의 상태를 대조합니다.

## 선택 사항인 AI 검토

모델을 설정하지 않아도 절차 작성·수행과 API 연결을 사용할 수 있습니다. AI 검토를 허용할 경우 승인된 Chat Completions 호환 모델을 서버에 연결합니다.

| 환경 변수 | 설정 |
| --- | --- |
| `EES_LLM_ENDPOINT` | 전체 HTTPS 주소. 예를 들면 `https://model.example.test/v1/chat/completions`입니다. 로컬 시험만 루프백 HTTP를 허용합니다. |
| `EES_LLM_MODEL` | 서버가 제공할 모델 ID 한 개 |
| `EES_LLM_ACTORS` | 허용한 사용자 ID를 쉼표로 구분합니다. `*`는 모든 사용자에게 모델 접근을 허용하므로 범위를 먼저 확인합니다. |
| `EES_LLM_API_KEY` | 인증이 필요할 때 서버에 주입할 키 |

AI 검토를 실행하면 작업 지시문, 입력과 필요한 선행 근거가 모델 서버로 전달됩니다. 허용한 자료만 사용하세요. 보고서 초안은 JSON의 `proposal` 문자열로 받습니다. 원문, 사람의 수정 이력과 판정을 분리합니다. 범용 대화 에이전트, 자동 판정, 여러 절차를 넘는 자동 실행은 제공하지 않습니다.

## 개발과 검증

소스 폴더 기준입니다. Windows에서는 `python`을 가상 환경의 `$Python`으로 바꿉니다. Python 3.11용 실행 의존성은 `requirements.txt`, 개발 검사는 `requirements-dev.txt`에 고정했습니다.

```bash
python -m pip install -r requirements-dev.txt
(cd web && npm ci && npm run format:check && npm test && npm run build)
python -m ruff format --check ees tests scripts
python -m ruff check ees tests scripts
EES_CHROMIUM="$(command -v chromium)" python -W error::EncodingWarning -X warn_default_encoding -m pytest -q
```

브라우저 시험은 설치된 Chromium의 실행 경로를 `EES_CHROMIUM`으로 지정합니다. 경로와 `chromium` 명령이 모두 없으면 브라우저 시험은 건너뜁니다. 자동 접근성 검사는 실제 브라우저에서 axe-core를 실행합니다. 수동 접근성 평가도 별도로 필요합니다.

개발할 때는 `python -m ees serve --api-only --origin http://127.0.0.1:5173 --data <전용_개발_경로>`와 `web` 폴더의 `npm run dev`를 함께 실행합니다. 전체 앱 검증에는 일반 `serve`를 사용합니다.

```bash
python scripts/package.py --out release/ees-work.zip
python scripts/package.py --verify release/ees-work.zip
```

패키지 스크립트는 잠금 파일로 웹 의존성을 설치하고 화면 검사·빌드 후 새 ZIP을 만듭니다. 실행 모듈, 새 웹 산출물, 안내, 의존성 목록과 웹 라이선스만 포함합니다. 내부 `SHA256SUMS`는 내용 일치 검사에 사용합니다. 배포 시 신뢰할 수 있는 별도 경로로 전달받은 ZIP의 SHA-256도 확인하세요. 인터넷 연결이 없는 PC에는 같은 OS·아키텍처·Python 버전의 연결된 PC에서 `python -m pip download --only-binary=:all: -r requirements.txt -d wheels`로 준비한 파일도 전달합니다. 설치는 `python -m pip install --no-index --find-links wheels -r requirements.txt`로 진행합니다.
