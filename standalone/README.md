# EES Workflow · 독립 실행판

**GSOP를 한 번 등록하면 업무 지도, 단계별 안내, 수행 화면과 실행 기록이 같은 절차를 가리킵니다.** 71번은 70번의 화면 구성을 이어받아 작업별 API 연결과 담당자 확인을 한곳에서 설정합니다. 이 폴더만으로 빌드하고 실행합니다.

| 들어갈 곳 | 하는 일 |
| --- | --- |
| 업무 지도 `/map` | 시스템별 게시 절차, 한 절차의 단계와 작업, API 사용과 결과 → 입력 연결을 봅니다. |
| 업무 절차 `/procedures` | 초안 작성·시험·게시, GSOP 읽기, 수행 준비, 작업 실행과 사람의 결과 확정을 진행합니다. |
| 실행 기록 `/records` | 해당 회차에서 사용한 게시 당시 버전, 작업별 시도와 근거, 실제 입력의 출처를 확인합니다. |
| 도구 `/tools` | API 명세, 입력·결과 필드, 시험 및 사용 절차와 변경 영향을 확인합니다. |

첫 접속 시 로그인 후 업무 지도가 열립니다. 계정 권한이 확인된 경우 선택한 절차나 작업의 링크로 직접 들어갈 수 있습니다. `Ctrl+K` 또는 `⌘K`로 절차·작업·API·기록을 찾습니다. 노드는 끌거나 방향키로 옮깁니다. 촘촘한 지도에서는 시스템 이름을 눌러 범위를 좁히거나 목록을 여세요. 즐겨찾기는 브라우저에 계정별 식별자로만 남습니다.

<a id="windows-workflow"></a>

## 사내 Windows에서 71번 배포

**기존 PC의 사내 IP와 포트를 71번에 넘깁니다.** 직원은 같은 주소에서 새 계정으로 로그인합니다. 전환 중 잠시 연결이 끊기므로 먼저 진행 중인 작업과 저장하지 않은 내용을 확인하세요.

### 기존 주소로 전환

1. 기존 프로그램을 관리하는 Windows 계정으로 [EES delivery](https://github.com/knadalkim-a11y/team-agent-poc/actions/workflows/ees-delivery.yml)의 해당 main 전체 실행이 성공했는지 확인합니다. 실행 요약에서 **71번 Windows 독립 앱을 기존 사내 주소에 적용** 블록만 복사합니다. 서비스 종료는 관리 도구가 처리합니다.
2. 관리 도구가 작업 중이면 중단합니다. `Update` 후 지정한 커밋과 로컬 main 및 origin/main이 일치해야 합니다. 변경한 파일은 보존하세요. `Upgrade -Workflow -UseExistingAddress`는 같은 실행의 두 배포물과 커밋을 대조하고 Windows용 71번을 내려받아 파일 목록과 해시를 검사합니다. 등록된 Python 3.11 x64와 기존 다운로드 설정을 사용합니다.
3. 기존 프로그램이 실행 중인 상태로 진행하세요. 특정 IPv4로 등록한 PC에서는 기존 주소를 자동으로 사용합니다. `0.0.0.0`으로 등록한 PC에서는 동료들이 쓰던 **PC의 사설 IPv4**를 첫 전환 때 입력합니다. 주소창의 `http://<IP>:<포트>/`도 입력할 수 있습니다. 포트는 등록값과 같아야 합니다. 주소는 관리 PC에서만 입력하세요.
4. 처음이면 관리자 이메일과 이 앱에서만 쓸 새 비밀번호를 입력합니다. 길이나 문자 조합을 제한하지 않습니다. 빈 값과 공백만으로 된 값은 사용할 수 없습니다. 두 번 입력한 값이 다르면 그 자리에서 다시 입력합니다. 71번은 관리 폴더의 `workflow71/data`에 빈 업무 공간을 만듭니다. 기존 관리 명령으로 8071에서 쓰던 71번이 있으면 그 계정과 자료를 유지합니다. 실습판, 기존 Open WebUI의 계정·업무 DB·대화·파일·키를 자동으로 옮기지 않습니다. [자료 이관 범위](#migration)를 확인하세요.
5. 검사가 끝난 뒤 등록된 기존 프로세스만 정상 종료하고 원래 자료와 설정을 백업·검증합니다. 71번이 기존 주소에서 정상 응답하고 판과 프로세스가 일치해야 성공입니다. 마지막 줄의 `result=ok edition=71`, 커밋 앞 12자리, `running=true address=existing`을 확인합니다.
6. 기존 주소를 다시 열어 **관리 설정 → 구성원 추가**에서 직원별 계정을 만듭니다. 임시 비밀번호는 각 당사자에게 안전한 경로로 전달합니다. 자동 복사가 제한되면 선택된 값을 Ctrl+C로 복사합니다. **업무 권한 → 업무 권한 추가**에서 사용자 또는 그룹에 담당 시스템·공장·역할을 지정합니다. 직원은 같은 주소에 접속해 첫 로그인 때 비밀번호를 변경하고 허용된 시스템이 보이는지 확인합니다.

### 사내망 범위 확인

**사내에서만 접근할 수 있는 기존 HTTP 주소에 한해 실행하세요.** HTTP는 암호와 세션을 전송 중 암호화하지 않습니다. IP의 숫자나 프로그램의 실행 상태만으로는 외부 접속 가능 여부를 판단할 수 없습니다.

- 일반 전환은 `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`을 사용합니다. `0.0.0.0` 등록에서 직접 선택할 수 있는 주소도 이 범위입니다.
- 실행 요약의 `-TrustRegisteredIntranet`은 사설 대역 밖에서 회사가 사내망 전용으로 쓰는 등록 주소도 허용합니다. 처음 전환할 때만 `-UseExistingAddress`와 함께 필요합니다. 등록된 IPv4와 포트가 같고, 이 PC에 할당된 주소에서 등록 프로세스의 신원과 정상 응답을 확인해야 합니다. 다른 IP를 입력하거나 등록 설정을 변경하는 기능은 없습니다.
- `workflow_registered_trust_required`는 위 옵션이 빠졌을 때, `workflow_registered_listener_required`는 기존 앱의 등록된 실행 정보가 없을 때 표시합니다. `native_health_unverified`는 기존 서비스의 정상 응답을 확인하지 못한 경우입니다. `workflow_registered_ipv4_invalid`는 루프백·링크 로컬·멀티캐스트 등 전환 대상이 아닌 주소입니다. 등록 파일을 수정하거나 다른 프로세스를 강제로 종료하지 마세요.

사내 통합 계정의 비밀번호를 재사용하지 마세요. 인터넷으로 공개하거나 포트 포워딩을 설정하지 마세요. 방화벽 규칙은 바꾸지 않습니다. 다른 PC에서 연결되지 않으면 같은 사내망인지, 운영 PC가 켜져 있는지, 기존 주소와 허용한 Windows 네트워크 프로필이 맞는지 확인하세요. 상시 운영 환경은 [HTTPS 접속](#접근-제어와-운영)을 권장합니다.

### 운영과 복구

기존 관리 계정의 PowerShell에서 상태를 확인합니다. `-Summary`를 빼면 운영 PC에서 실제 주소를 확인할 수 있습니다.

```powershell
$manage = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
& $manage -Action Status -Workflow -Summary
```

- 중지할 때는 `& $manage -Action Stop -Workflow -Summary`, 재부팅 후에는 `& $manage -Action Start -Workflow -Summary`를 사용합니다. 사내 주소를 저장하므로 재시작해도 유지됩니다. 기존 서비스가 동작 중이면 일반 Start로 서비스를 교체할 수 없습니다.
- API 허용 주소는 운영 계정의 `EES_WORKFLOW_API_SERVICES`에 지정하고 71번을 다시 시작합니다. 형식은 아래 `EES_WORK_API_SERVICES`와 같습니다. 기존 앱의 API 설정과 키를 복사하지 않습니다.
- 같은 판과 주소로 정상 실행 중이면 유지합니다. 다음 판으로 올리기 전에 71번 자료를 별도로 백업합니다. 같은 주소를 사용한 직전 71번 프로그램은 `& $manage -Action Restore -Workflow -Summary`로 복원합니다.
- **기존 Open WebUI로 돌아가려면** 아래 명령을 실행합니다. 71번을 멈추고 전용 자료를 백업한 뒤 원래 프로그램을 기존 주소에서 시작합니다. 두 앱의 DB는 각각 보존됩니다. 변경한 업무 자료와 외부 요청은 동기화되지 않으므로 중복 수행하지 마세요.

```powershell
$manage = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
& $manage -Action Restore -Workflow -ReturnToNative -HealthTimeout 120 -Summary
```

전환 도중 71번이 시작되지 않으면 이번 작업이 중지한 기존 서비스를 다시 기동합니다. `recovered=native` 또는 `recovered=both`는 기존 서비스 복구를 의미합니다. 실패 시 `stage`와 `code`를 확인합니다. `workflow_ip_not_on_pc`이면 현재 PC에 할당된 주소를 확인하고 `workflow_address_changed`이면 기존 IP와 포트를 대조합니다. `workflow_recovery_required`이면 두 앱의 상태를 확인하고 불명확한 프로세스를 강제로 종료하지 마세요.

처음부터 PC 안에서만 검증하려면 사내 주소로 전환하기 전에 `-UseExistingAddress`를 생략한 `Upgrade -Workflow`로 시작합니다. 이 경우에만 관리형 앱의 초기 주소가 `127.0.0.1:8071`입니다.

## 71번을 내 PC에서 실습하기

실습용 ZIP은 프로그램, 고정된 의존 패키지 23개, 연습 API 7개와 예시 절차 3개를 묶었습니다. Python 3.11 x64와 Chromium 계열 브라우저가 필요합니다. 기존 설치 폴더 밖의 **새 폴더**에 압축을 풀고 그 폴더에서 실행합니다. 기존 데이터 폴더나 운영 서버를 지정하는 옵션은 없습니다. 저장 기록을 보호하려면 처음 받은 원본 ZIP만 전달하세요.

Windows x64용 ZIP을 푼 폴더에서 PowerShell로 실행합니다.

```powershell
py -3.11 -I .\start_test.py --demo
```

Linux x86_64용 ZIP을 풀었다면 다음 명령을 사용합니다. CPython에 `venv`와 `ensurepip`가 포함되어 있어야 합니다.

```bash
python3.11 -I ./start_test.py --demo
```

첫 실행에서 실습 전용 비밀번호를 두 번 입력합니다. `http://127.0.0.1:8071/`에서 `tester@example.test`로 로그인하세요. 앱은 기본 8071, 합성 응답 서비스는 18771을 사용합니다. 다른 프로그램이 8071을 쓰면 `--port 8072`를 추가하세요. Ctrl+C로 종료하고 같은 경로에서 같은 명령으로 다시 시작합니다. `practice-71`은 실습 계정과 기록, `runtime-71`은 설치한 실행 환경입니다. 초기화가 필요하면 원본 ZIP을 다른 새 폴더에 풉니다.

| 시스템과 절차 | 확인할 흐름 |
| --- | --- |
| EMS · 검사 지그 예방 점검 | 1공장 12개 중 사용 횟수 500 이상 6개를 선별합니다. 지그별 이력 6회에서 11건을 받고 JIG-701의 이력이 비어 있는지 확인합니다. 확인 후 1.2에서 첫 API의 선별 결과를 재사용해 정밀 교정 3건을 찾습니다. |
| EMS · 설비 알람 장애 대응 | 8건에서 등급 3 이상 4건을 남깁니다. 같은 A01이라도 설비 ID가 다르면 서로 다른 조치가 조회됩니다. |
| APC · LOT별 공정 조건 검증 | 각 행의 온도와 허용 상·하한을 비교합니다. 범위를 벗어난 LOT 4건의 후속 조치를 조회합니다. |

실습판에서 직접 API를 추가하려면 **도구 → API 등록**에서 기존 `EMS · 연습용` 서비스를 선택하세요. 요청은 `GET http://127.0.0.1:18771/ems/status`, 입력은 없음, 예시 응답은 `{"status":"RUNNING","temperature":36.5,"available":true}`입니다. **결과 → 예시 응답에서 결과 찾기**에서 값을 고른 뒤 명세를 저장하세요. 인터넷이나 사내 시스템의 주소와 인증 정보는 필요하지 않습니다. 실습판은 재시작할 때 상속된 EES 연결 설정을 비우고 두 연습 서비스만 로컬 주소에 허용합니다.

## GSOP에서 API 연결하기

1. 사이드바에서 볼 시스템을 하나 이상 고릅니다. 사용자별 화면 선택은 이 브라우저에 남습니다. 변경 가능한 시스템과 자료는 로그인 권한으로 한 번 더 제한됩니다. 여러 시스템이 함께 쓰는 API의 사용처는 선택 범위만 보여 줍니다. 처음 연결할 수 있도록 아직 사용처가 없는 API도 남겨 둡니다.
2. **업무 절차 → 절차 등록**에서 절차 이름을 쓴 뒤 `[단계 이름]` 다음 줄부터 작업을 한 줄씩 붙여넣습니다. 엑셀에서는 단계, 작업, 수행 내용, 완료 기준 순으로 복사해도 됩니다. API 없이 직접 수행할 작업도 저장할 수 있습니다.
3. 작업을 선택하고 **API 연결**에서 조회 API를 찾습니다. 목록에 없으면 권한이 있는 담당자가 **새 API 등록**을 열어 같은 작업으로 돌아올 수 있습니다. 같은 API도 별개의 번호로 여러 번 연결할 수 있습니다. 입력값은 고정하거나, 실행할 때 받거나, 앞선 API 결과에서 고릅니다.
4. 결과를 선별하고 하나로 좁혀 전달하거나, 각 행에 한 번씩 조회하거나, 목록 입력에 한꺼번에 전달합니다. 여러 입력을 한 건씩 반복하면 같은 출처의 같은 행을 유지합니다. 예시와 입력의 대조 기준을 명세에 설정하면 편집 중 예상 건수를 계산합니다. 예시는 저장한 합성 응답으로 계산합니다. 시험 실행과 실제 수행은 허용된 API에 실제 요청을 보냅니다.
5. **담당자 확인**은 기본으로 켜집니다. 확인할 내용을 작성하고 필요하면 메모를 필수로 설정합니다. 모든 API 조회가 끝난 후 담당자가 결과를 확정해야 다음 작업으로 넘어갑니다. 확인을 끈 조회는 모두 성공해야 완료됩니다. **연속 조회**는 연달아 실행할 수 있는 조회 작업이 둘 이상일 때만 보입니다. 사용자가 범위를 승인한 후 시작하며, 담당자 확인·직접 입력·수동 작업·변경 요청·기존 시도·실패 앞에서 멈춥니다. 중단하면 진행 중인 작업까지만 마칩니다. 공장 조건이 맞지 않아 제외된 작업은 실행 순서에서 건너뜁니다. 공장 속성이 미확인이거나, 제외된 작업을 선행 작업이나 입력 출처로 직접 지정했다면 다음 작업을 실행할 수 없습니다.
6. 초안을 저장하고 **시험**에서 사용한 결과와 출처를 확인한 뒤 **게시**합니다. 시험 회차와 실제 회차는 분리됩니다. 게시 후 **수행 준비 → 업무 시작 → 연결된 API 실행**을 선택합니다. 실제 호출 전에는 요청을 보내지 않습니다. 기록에서 API별 결과와 요청별 빈 응답을 구분합니다. 한 건을 입력받는 API에 여러 건이 전달되는 등 다음 API의 입력을 정하지 못하면 해당 호출 전에 중단하고 앞서 성공한 요청과 결과는 기록에 남깁니다. 실패·불완전 응답은 성공으로 확정하거나 다음 입력으로 넘기지 않습니다.

### 결과 목록과 변경 요청

- 응답이 `{"equipment":[{"id":"EQ-01","alarms":[{"code":"A01"}]}]}`이면 결과 기준을 `equipment[].alarms[]`로 지정합니다. 상위 `equipment[].id`와 `equipment[].alarms[].code`를 같은 행에서 사용합니다. 서로 다른 형제 목록을 조합하지 않습니다. 모든 예시에 값이 없는 항목과 혼합 자료형은 자동 선택에서 제외합니다.
- 복수 연결은 조회용 GET·HEAD·OPTIONS에 한정합니다. 한 작업에 연결 16개, 실제 요청 100회, 최종 선별 1,000건, 증거 본문 480,000바이트까지입니다. 한 응답은 500행까지 펼칩니다. 초과할 때는 API 조건으로 범위를 먼저 좁히세요.
- 변경 API는 별도의 변경 요청 작업과 기존 승인·전송·효과 확인 절차를 사용합니다. 기존 단일 API 절차는 그대로 열립니다. 호환되는 조회 작업에서만 명시적으로 여러 API 연결로 바꿀 수 있습니다. 새 판을 게시해도 시작한 회차의 설정은 바뀌지 않습니다.

아래 일반 프로그램 절차는 실습 데이터 없이 별도의 업무 환경을 구성할 때 사용합니다.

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

**빈 업무 공간을 만들 때** 관리자 이메일을 입력합니다. 비밀번호는 터미널에서 두 번 입력합니다. 공백 외의 문자를 포함해야 합니다. 앞뒤 공백도 입력한 그대로 사용합니다. 공용 기본 비밀번호, 예시 업무와 외부 호출은 없습니다.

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
- 일반 실행의 기본 수신 주소는 루프백입니다. [관리 PC의 기존 주소 전환](#windows-workflow) 외에 팀에 공개할 경우 HTTPS 리버스 프록시를 같은 서버 앞에 두고 원래 `Host`를 보존합니다. `--origin https://호스트` 또는 `EES_PUBLIC_ORIGIN`을 브라우저 주소와 정확히 맞춥니다. 경로·끝 슬래시 없이 도메인 루트에서 제공합니다. TLS 종료 지점에 요청 크기와 접속 제한을 설정합니다. 앱은 전달받은 클라이언트 IP 헤더를 신뢰하지 않습니다. 직접 외부 포트를 열지 마세요.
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
- 도구 → API 등록에서 API 이름, 서비스, 주소와 메서드, 입력의 위치·이름·자료형, 결과 필드와 경로를 정합니다. 시험에서는 조회 API가 실제 시스템으로 나갈 수 있습니다. 변경용 API의 시험은 전송 내용을 미리 봅니다.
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

### 71번 실습판 재생성

프로그램 ZIP을 검증한 뒤 소스 트리에서 실행합니다. 대상 OS·CPU용 CPython 3.11로 의존 패키지를 별도의 **빈** 폴더에 준비합니다. 승인된 패키지 저장소에서 받으세요. 프로그램 ZIP에는 실습 API나 데이터가 들어가지 않습니다.

```bash
python -m pip download --only-binary=:all: -r requirements.txt -d release/wheels
python scripts/package_testkit.py --program release/ees-work.zip --wheels release/wheels --out release/ees-test-71.zip
```

압축을 푼 후 첫 실행에서 파일 목록과 내용을 검증하고 동봉한 wheel만 설치합니다. 배포 시 수신자가 원본 ZIP 전체의 SHA-256도 별도로 대조할 수 있도록 전달합니다. 운영용 설정이나 기존 백업을 실습 폴더에 추가하지 마세요.
