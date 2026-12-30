> **이전 환경 보관 문서** · 현재 제품의 [설치와 운영](../../standalone/README.md#windows-workflow) 및 [개발 명령](../development-plan.md)은 별도 안내를 따르세요.

# 01. Open WebUI 설치 및 기동

> 문서 역할: Windows 최초 설치·기동 및 기존 PC 팀 파일럿 절차
>
> 목표: Docker를 사용하지 않는 Windows PC에서 Open WebUI 0.11.3의 로그인 화면까지 확인한다.

최신 적용 상태는 [STATUS](../STATUS.md), 환경값은 [versions](../../versions.md), 기동 판정은 [평가표 A](../../evals/scenarios.md)에서 관리합니다.

이 단계에서는 사내 vLLM과 Hermes를 아직 연결하지 않습니다.

<a id="personal-windows-development"></a>

## 개인 Windows PC의 EES 개발 환경

회사 설치와 분리된 신규 개인 개발용이다. 아래 기존 초기 설치의 `start-openwebui.ps1`는 공식 Open WebUI를 실행하므로 EES 수정본의 실행 명령으로 사용하지 않는다. 최초 설치 기준은 main `0f4c905ea6cb277b0704af32c40dd198fab3f959`, 프로그램 `0.11.3+ees.14`다. 이후 #97 문서 병합과 Figma UI 개발본의 반영 상태는 [STATUS](../STATUS.md)를 따른다. 미병합 PR #94–96은 포함하지 않는다.

- checkout: 사용자 폴더의 `source/repos/team-agent-poc`, Python: 그 안의 `.venv/Scripts/python.exe`(3.11). 기존 시스템 Python/Node는 교체하지 않는다.
- 초기 공식 의존성은 `uv venv --python 3.11 --seed .venv`, `uv pip install --python .venv/Scripts/python.exe open-webui==0.11.3`으로 준비한다. 개인망에서는 사내 프록시·주소·인증값을 설정하지 않는다.
- 최초 프로그램은 해당 main의 성공한 EES delivery 실행 `38858836722` / artifact `12028799532`다. 바깥 ZIP의 SHA256 `45c8b0f589be342073b7048b16e569b7b988bfc66e3d5ff1d0ea489041ceded7`과 내부 manifest의 파일 해시를 검증한 뒤 `branding/manifest.json`과 wheel을 `dist/main-branding/`에 둔다. `install-main`은 이 준비된 고정본을 설치한다. 다른 커밋의 파일로 이 폴더를 덮어쓰지 않는다.
- 데이터·새 키는 `%LOCALAPPDATA%/EES-Workflow-Dev/`, 설치 영수증·프로세스 신원·로그는 checkout의 `runtime/local-dev/`에 보관한다. 둘 다 Git에 넣지 않는다. 사내 DB·키·PAT를 복사하지 않는다.
- 브라우저는 `http://localhost:8080` 또는 `http://127.0.0.1:8080`을 사용한다. 서버는 IPv4 loopback에만 바인드한다. 첫 계정은 새 개인 테스트 관리자다.

저장소 폴더의 PowerShell에서 실행한다.

```powershell
.\.venv\Scripts\python.exe scripts\dev_ees.py install-main
.\.venv\Scripts\python.exe scripts\dev_ees.py start
.\.venv\Scripts\python.exe scripts\dev_ees.py status
.\.venv\Scripts\python.exe scripts\dev_ees.py stop
```

`start`는 기존 프로세스 관리 코드를 사용하고 로그 경로를 먼저 출력한다. 첫 기동에는 Python import·새 DB 준비·기본 임베딩 모델 다운로드가 필요할 수 있어 최대 600초 기다린다. 시간 초과 뒤 프로세스가 남아 있으면 `status`의 `running`과 `healthy`, 출력된 로그를 확인한다. 같은 포트에 새 서버를 중복 실행하지 않는다. 종료는 기록한 실행 파일·생성 시각이 맞는 프로세스에만 정상 종료 신호를 보낸다.

### 소스 수정 반영

고정 빌드 도구는 `frontend/open-webui-source.json`의 Node 22.16.0/npm 10.9.2다. Node 공식 Windows ZIP과 SHA256을 확인하여 `dist/tools/node-v22.16.0-win-x64/`에 풀고, 고정 Open WebUI 소스 `2a960a59fe1dbbd35282f0556b3666d81102e781`을 `dist/open-webui-source/`에 준비한다. 공식 wheel은 다음 명령으로 준비하며 기존 빌더가 고정 해시를 다시 검증한다.

```powershell
.\.venv\Scripts\python.exe -m pip download --no-deps --only-binary=:all: --dest dist/upstream open-webui==0.11.3
.\.venv\Scripts\python.exe scripts\dev_ees.py stop
$env:EES_DEV_BUILD_ROOT = 'D:\EES-Workflow-Dev-Builds'
.\.venv\Scripts\python.exe scripts\dev_ees.py build
.\.venv\Scripts\python.exe scripts\dev_ees.py start
.\.venv\Scripts\python.exe scripts\dev_ees.py status
```

`EES_DEV_BUILD_ROOT`는 임시 소스·npm 의존성·빌드 산출물의 위치만 바꾼다. 이 PC에서는 C 드라이브 빌드 중 공간 부족이 발생해 여유 있는 D 드라이브를 사용한다. 다른 PC에서는 충분한 공간이 있는 폴더로 바꾸거나, 변수를 생략해 기본 `dist/local-builds`를 사용한다. 저장소·Python 실행 환경·사용자 데이터·키·로그 위치는 이동하지 않는다. 실패한 빌드 뒤 기존 실행본을 계속 쓰려면 `start`로 시작한다. 새 빌드가 검증되기 전에는 설치 영수증이 교체되지 않는다.

`build`는 새 원본 checkout에서 고정 npm lock 설치 → 기존 프런트엔드 빌드 → 기존 EES wheel 빌드 → 격리 환경에 의존성 재설치 없이 적용한다. 실패한 소스/로그를 지우지 않는다. 빌드 중 소스가 바뀌면 적용하지 않는다. 반복 빌드의 큰 산출물은 `dist/local-builds/`에 보존하므로 여유 공간을 확인한다.

UI는 `frontend/patches/`와 연결된 원본을 수정하며 생성된 JS나 `.venv`의 파일을 직접 고치지 않는다. 패치 변경 시 `frontend/open-webui-source.json`의 패치·패치 결과 해시도 함께 갱신해야 한다. 업무 Python 원본은 README의 서버 책임표를 따른다. 실행 중인 앱은 자동 reload하지 않는다. `status`는 설치한 커밋/dirty/wheel SHA와 현재 checkout을 별도로 표시한다. 수정 후 빌드를 건너뛰면 이전 실행본이며, 커밋하지 않은 개발본을 검증된 main으로 표시하지 않는다.

모델 API는 기본 비활성이다. 화면·가입·업무 작성/저장과 실제 모델 대화·Confluence/Jira/EMS 연동은 별도로 판정한다. 기본 임베딩 모델 다운로드는 사내 채팅 모델 연결 성공이 아니다. 사내 연결·회원·자동 시작·LAN 공개는 이 절차에 포함하지 않는다. 회사 운영용 `manage-ees.ps1`의 설정이나 배포 상태도 수정하지 않는다.

## 초기 설치 기록 (2026-09-03)

사용자 보고로 uv 설치, GitHub·PyPI·Hugging Face 프록시 접근 HTTP 200, Open WebUI 실행 명령 입력을 확인했습니다. 이 기록은 최초 설치 과정의 관찰이며 최신 기동 상태를 대신하지 않습니다.

## 1. PowerShell 세션 설정

실제 프록시와 내부 호스트는 Git에 저장하지 않습니다.

```powershell
$proxyUrl = "http://<CORPORATE_PROXY_HOST>:<PORT>"

$env:HTTP_PROXY = $proxyUrl
$env:HTTPS_PROXY = $proxyUrl
$env:NO_PROXY = "127.0.0.1,localhost,::1"
$env:UV_SYSTEM_CERTS = "true"
```

- 프록시 계정이나 비밀번호를 URL에 넣지 않습니다.
- 인증서 오류가 발생해도 TLS 검증을 끄지 않습니다.
- PowerShell을 새로 열면 세션 설정을 다시 적용합니다.
- 사내 모델 호스트는 [인증 포함 경로 확인](02-vllm-direct-test.md) 후 직접 연결이 검증된 경우에만 `NO_PROXY`에 추가합니다.

연결 확인:

```powershell
curl.exe -I --proxy $proxyUrl https://github.com
curl.exe -I --proxy $proxyUrl https://pypi.org/simple/open-webui/
curl.exe -I --proxy $proxyUrl https://huggingface.co
```

2026-09-03 초기 연결 시험에서는 세 주소 모두 HTTP 200을 확인했습니다. 이후 다른 PC·망에서 설치할 때는 다시 확인합니다.

## 2. 데이터 위치 고정

```powershell
$owuiRoot = Join-Path $env:LOCALAPPDATA "EES-Agent-POC\open-webui"
$owuiData = Join-Path $owuiRoot "data"

New-Item -ItemType Directory -Force -Path $owuiData | Out-Null
Set-Location $owuiRoot

$env:DATA_DIR = $owuiData
$env:ENABLE_OLLAMA_API = "False"
```

예상 위치:

```text
%LOCALAPPDATA%\EES-Agent-POC\open-webui\
├─ data\
└─ .webui_secret_key
```

data에는 계정·대화·첨부파일 등 민감한 상태가 저장될 수 있습니다. data와 .webui_secret_key는 Git에 올리지 않습니다. 같은 작업 디렉터리를 계속 사용해야 생성된 secret key가 유지됩니다.

## 3. 표시 이름 설정

Community 버전의 공식 `WEBUI_NAME` 환경 변수를 사용합니다.

```powershell
$env:WEBUI_NAME = "EES Portal"
```

공식 Open WebUI 0.11.3 배포본은 이름 설정에 다음처럼 원본 프로젝트명을 덧붙입니다.

```text
EES Portal (Open WebUI)
```

**표시 설정의 기술적 한계와 브랜딩 라이선스는 별개입니다.** [v0.11.3 LICENSE 4항](https://github.com/open-webui/open-webui/blob/v0.11.3/LICENSE)은 임의의 연속 30일 동안 앱에 직접 접근하는 최종 사용자가 50명을 넘지 않는 배포, 권리자의 사전 서면 허가, 명시적인 Enterprise 허가를 브랜딩 변경 예외로 둡니다. 따라서 로고·이름 교체가 무조건 Enterprise 전용이라는 종전 안내를 정정합니다. 2026-09-07 사용자가 초기 배포 인원 50명 이하를 확인했습니다. 이 범위의 EES 브랜딩 패키지를 준비하며, 이후 범위를 늘릴 때는 위 조건을 다시 확인합니다. 저작권·라이선스 고지의 보존 조건도 유지합니다. [공식 설명](https://docs.openwebui.com/license/).

| 바꾸려는 위치 | 준비 방식 |
|---|---|
| EES 선택 시 모델 이름·소개·빠른 제안 | 기존 Model의 메타데이터 편집. [첫 화면 적용 안내](03-openwebui-native-agent.md#first-use-entry) |
| 서비스 표시 이름 | EES 패키지의 기본값은 `EES Portal`, 자동 접미사는 제거함. 기존 `EES Assistant` 이름은 Portal로 호환 처리하고 다른 사용자 지정 이름은 유지함. [이름 변경 안내](03-openwebui-native-agent.md#ees-portal-name) |
| 로그인·사이드바·시작 로고·favicon·제목 | [EES 아이콘](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/assets/favicon.svg)과 이름을 넣은 프로그램. 배포물 버전은 [환경 기준](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/versions.md#open-webui-대상-환경), 적용은 기존 Python·의존성을 사용하는 [래퍼 방식](03-openwebui-native-agent.md#ees-wrapper-maintenance)을 따름 |

첫 화면의 모델 이름·프로필 이미지와 서비스 전체 로고는 서로 다른 위치입니다. 기존 모델의 프로필도 바꾸려면 편집 화면에 [favicon.png](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/assets/favicon.png)를 올립니다. 도움말·라이선스·출처 링크나 CLI의 upstream 이름까지 전부 지우는 패키지는 아닙니다. 사내망에서 외부 메타데이터를 조회하는 legacy `CUSTOM_NAME`은 사용하지 않습니다. uvx 캐시나 설치된 파일을 직접 덮어쓰는 대신 [Upgrade 업데이트](03-openwebui-native-agent.md#ees-wrapper-upgrade) 또는 [수동 Apply·Restore](03-openwebui-native-agent.md#ees-wrapper-apply)를 따릅니다. 현재 사내 적용본과 준비된 변경은 [STATUS](../STATUS.md)에서 구분합니다.

저장소의 `start-openwebui.ps1`는 초기 loopback 설치용이며 위 값을 기본 적용합니다. 현재 정상인 LAN 수동 실행을 이 스크립트로 교체하지 않습니다. 초기 설치에서 다른 이름으로 시험하려면 다음처럼 실행할 수 있습니다.

```powershell
.\scripts\start-openwebui.ps1 -WebUiName "<DISPLAY_NAME>"
```

이 값은 프로세스 시작 시 읽습니다. 현재 창의 `$env:`만 바꾸면 새 창에 영구 저장되지 않습니다. 실제 적용 시에는 기존 값과 User 범위 값을 기록하고 필요한 변수만 보존·반영한 뒤, 정한 적용 시점에 같은 작업 폴더·기존 명령으로 재기동합니다. 이번 시연 준비에서는 서버를 재시작하지 않으며 CORS·IP·포트·프록시·DATA_DIR·DB·키를 변경하지 않습니다.

공식 참고: https://docs.openwebui.com/reference/env-configuration/#webui_name

## 4. 고정 버전 실행

수동 실행:

```powershell
uvx --python 3.11 open-webui@0.11.3 serve --host 127.0.0.1 --port 8080
```

또는 저장소 스크립트:

```powershell
$env:CORP_PROXY_URL = "http://<CORPORATE_PROXY_HOST>:<PORT>"
$env:CORP_NO_PROXY = "127.0.0.1,localhost,::1"
.\scripts\start-openwebui.ps1
```

첫 실행에는 Python 패키지와 임베딩 모델 다운로드로 시간이 걸릴 수 있습니다. 모델 캐시가 없는 최초 실행에서는 OFFLINE_MODE나 HF_HUB_OFFLINE을 먼저 설정하지 않습니다.

기존 Windows 서버에서 `WinError 64`와 `IocpProactor.accept...accept_coro()`가 함께 나타나면 [접속 수락 오류 진단·선택 기동](troubleshooting.md#windows-accept-winerror64)을 따릅니다. 해당 준비본은 기존 구성의 조건부 대응이며 위 기본 기동 명령·스크립트를 자동 대체하지 않습니다.

## 5. 기동 확인

다음과 유사한 문구를 확인합니다.

```text
Uvicorn running on http://127.0.0.1:8080
```

브라우저에서 http://127.0.0.1:8080 을 엽니다. 별도 PowerShell에서는 다음 smoke test를 실행할 수 있습니다.

```powershell
.\scripts\smoke-test.ps1
```

이 점검은 지정한 loopback 주소의 응답만 확인하고 리디렉션은 따라가지 않습니다. HTTP 3xx는 실패로 처리하므로 기본 주소·경로와 로컬 서비스 응답을 확인합니다. 성공해도 사내 모델·Confluence 연결이나 사용자 권한 검증을 대신하지 않습니다.

첫 계정은 관리자 권한을 갖게 될 수 있으므로 POC 관리자 계정으로 생성하고, 비밀번호는 문서에 기록하지 않습니다.

## 6. 통과 조건

아래 체크 표시는 2026-09-03 초기 설치의 사용자 보고입니다. 최신 판정과 남은 시험은 [평가표 A](../../evals/scenarios.md)에서 확인합니다.

- [x] 프로세스가 오류 없이 유지된다.
- [x] http://127.0.0.1:8080 이 열린다.
- [x] 가입 또는 로그인 화면이 표시된다.
- [x] 관리자 계정을 생성할 수 있다.
- [ ] listener가 127.0.0.1:8080에만 열린다.
- [ ] 재시작 후 계정이 유지된다.

listener 확인:

```powershell
Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue |
    Select-Object LocalAddress, LocalPort, OwningProcess
```

`Get-NetTCPConnection`이 인식되지 않으면 WebUI 실행창을 유지하고 별도 PowerShell에서 아래 한 줄로 확인합니다. 모듈 설치·설정 변경·재시작은 필요하지 않습니다.

```powershell
netstat.exe -ano | findstr.exe LISTENING | findstr.exe /C:":8080 "
```

출력의 **왼쪽 로컬 주소**가 `127.0.0.1:8080`인 수신 행만 있어야 W02 기준에 맞습니다. 오른쪽 원격 주소의 `0.0.0.0:0`은 수신 주소 판정에 사용하지 않습니다. 다른 로컬 주소가 있거나 출력 없음·명령 오류면 해당 상태만 확인하며, 실제 사내 주소·전체 연결 목록은 공유하지 않습니다. `::1`은 IPv6 루프백이므로 다른 주소라는 이유만으로 외부 공개를 단정하지 않습니다. `-p tcp`로 IPv6 행을 제외하지 않고, 포트 뒤 공백까지 일치시켜 다른 포트를 섞지 않습니다. 이는 현재 8080 수신 주소의 확인이며 프로세스 소유·별도 프록시 구성까지 검증하는 것은 아닙니다. 옵션과 열 구분은 [Microsoft netstat](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netstat), 문자열 필터는 [Microsoft findstr](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/findstr)를 따릅니다.

## 7. 포트와 프록시

로컬 Open WebUI의 127.0.0.1:8080과 원격 사내 프록시의 8080은 충돌하지 않습니다.

```text
Open WebUI  = 내 PC의 127.0.0.1:8080에서 수신
사내 프록시 = 원격 <CORPORATE_PROXY_HOST>:8080으로 접속
```

## 다음 단계

위 통과 조건을 확인한 후 [02. 사내 vLLM 직접 연결](02-vllm-direct-test.md)로 진행합니다. 실패하면 Hermes를 건드리지 않고 [Troubleshooting](troubleshooting.md)에서 Open WebUI 문제부터 분리합니다.

<a id="local-pc-pilot"></a>

## 8. 현재 Windows PC에서 소규모 팀 파일럿

2026-09-07 사용자가 현재 설치해 사용하는 Windows PC를 팀원도 접속할 호스트로 선택했습니다. 위 최초 설치를 다시 실행하지 않습니다. 같은 작업 폴더·`DATA_DIR`·DB·키·버전·수동 기동과 확인한 Tool을 유지합니다. 전용 서버 이전·서비스 등록·자동 시작은 이후 운영 필요에 따라 정합니다. 이번 선택은 기존의 새 서버 우선 계획을 대체하며 [현재 단계와 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#local-pc-pilot-plan)를 따릅니다.

### 먼저 계정과 접속 경로 준비

기존 로컬 화면에서 관리자 설정 → Authentication → **New Sign Ups를 OFF**로 저장합니다. 팀원 계정은 관리자 Users → Add User에서 역할 **user**로 준비합니다. 기존 일반 테스트 계정 B가 있으면 첫 확인에 재사용하고, 관리자의 계정·PAT를 공유하지 않습니다. 비밀번호는 사내 전달 수단을 사용합니다. 각 팀원은 자신의 개인 PAT를 입력합니다. 공개 가입 OFF와 관리자 계정 추가는 별도 경로입니다. [v0.11.3 설정 UI](https://github.com/open-webui/open-webui/blob/v0.11.3/src/lib/components/admin/Settings/Authentication.svelte), [계정 추가 UI](https://github.com/open-webui/open-webui/blob/v0.11.3/src/lib/components/admin/Users/UserList/AddUserModal.svelte)

현재는 사용자가 팀원만 사용할 환경의 **기존 Skill·Tool·모델을 모두 Public으로 변경**했다고 보고했습니다. [그룹별 읽기 권한 설정](03-openwebui-native-agent.md#assistant-resource-access)은 사용 대상 확대나 자산별 제한이 필요할 때 적용하며 지금 다시 요구하지 않습니다. Knowledge 공개 여부·Read/Write 세부 값은 보고되지 않았습니다. 기존 [Model not found 복구](troubleshooting.md#user-model-not-found)를 반복하지 않고 일반 사용자 업무 흐름에서 실제 필요한 자산 접근을 확인합니다. 사용을 위한 공개 설정과 Python Tool 등록·수정 권한은 구분합니다.

현재 PC는 사용자 보고로 **Public 프로필**이며 우선 IP·포트 직접 접속을 선택했습니다. 방화벽은 사용자가 지정한 **사내 관리 시스템**을 통해 처리합니다. [최신 접속 경로 결정](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#managed-firewall-access)을 따르며 아래 프로필 확인을 반복하거나 Private으로 바꾸지 않습니다. Public은 Windows 네트워크 프로필 이름이며 인터넷 공개 여부나 공인 IP를 뜻하지 않습니다.

다른 환경에서는 WebUI를 실행한 창을 유지하고 **별도 PowerShell**에서 다음 읽기 전용 명령으로 사내 연결의 네트워크 프로필을 확인합니다. 어댑터가 여러 개라면 실제 사내망 연결을 골라 확인하며 VPN·가상 어댑터를 자동 선택하지 않습니다. 공유할 정보는 해당 연결의 `NetworkCategory`뿐입니다.

```powershell
Get-NetConnectionProfile | Select-Object InterfaceAlias, NetworkCategory
```

사내 접속용 PC 주소와 허용할 팀원 PC 주소는 해당 PC와 사내 관리 절차에서만 사용합니다. DHCP 주소가 바뀌면 바인딩·관리 시스템의 허용 범위·접속 주소도 함께 조정해야 하며, 임의 고정 IP를 먼저 설정하지 않습니다. 도구가 없거나 회사 정책으로 제한되면 오류 종류를 확인하고 프로필·방화벽을 우회하지 않습니다.

### 브라우저 접속과 전송 보호

`127.0.0.1`은 접속하는 사람 자신의 PC이므로 팀원용 주소로 배포하지 않습니다. 현재 초기 접속은 사용자 선택에 따라 `http://<PC_LAN_IPV4>:8080`을 사용합니다. 사내 HTTPS 경로·인증서 보유 여부는 별도 미확인으로 남기며 이 초기 연결 단계의 선행조건으로 요구하지 않습니다. 이후 같은 PC의 HTTPS 앞단을 사용할 경우 WebUI는 loopback을 유지할 수 있습니다.

현재 `open-webui serve`에는 `--host`·`--port`가 있지만 `--ssl-certfile`·`--ssl-keyfile` 옵션은 없습니다. 옵션만 붙여 HTTPS가 된다고 안내하지 않습니다. HTTPS가 필요하면 앞단에서 TLS를 처리하며 기존에 승인된 경로가 있는지부터 확인합니다. [v0.11.3 CLI 소스](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/__init__.py), [공식 HTTPS 안내](https://docs.openwebui.com/getting-started/advanced-topics/hardening/#https-and-tls)

직접 HTTP로 열면 로그인 비밀번호·세션·개인 PAT의 브라우저 전송이 암호화되지 않습니다. 기존 DB 암호화 PASS나 사내 접근 제어는 전송 보호를 대신하지 않습니다. 이 한계를 안내하고 첫 확인은 팀원 PC의 로그인 화면 도달성까지 진행합니다. 초기 HTTP 접속 성공을 전송 보호·공용 사용 전체 검증 완료로 처리하지 않습니다. 이 확인을 위해 인증을 끄거나 `WEBUI_AUTH=false`를 설정하지 않습니다.

### 사내 관리 시스템의 접속 범위와 LAN 수신

사내 방화벽 관리 시스템에서 다음 접속 범위를 확인하고 필요한 경우 해당 절차로 요청합니다. 이미 허용된 경로라면 다시 만들지 않습니다. 관리 시스템이 있다는 보고만으로 이 접속이 허용됐다고 판정하지 않으며, 실제 관리 방식·적용 상태는 아직 미확인입니다.

| 항목 | 접속 범위 |
|---|---|
| 출발지 | 파일럿 참여 팀원 PC의 사내 IPv4 |
| 목적지 | WebUI 실행 PC의 사내 IPv4 (`<PC_LAN_IPV4>`) |
| 프로토콜 | TCP |
| 목적지 포트 | 8080 |
| 방향 | WebUI 실행 PC로 들어오는 연결 |
| 용도 | Open WebUI 팀 파일럿 브라우저 접속 |

주소는 각 PC의 `ipconfig`에서 실제 사내망 어댑터의 IPv4를 사용하고 사내 관리 시스템에만 입력합니다. 이 접속 범위 확인에 PAT는 필요하지 않습니다. Public 프로필을 유지하며 로컬 PowerShell로 방화벽 규칙을 추가하지 않습니다. 앞서 안내한 수동 규칙을 이미 만들었다면 임의로 삭제·변경하지 않고 사내 관리 담당 절차에 따라 정리합니다.

이후 **원래 WebUI 실행 창**에서 `Ctrl+C`로 종료하고 기존 환경변수를 유지한 채 수신 주소를 바꿉니다. 아래는 확인했던 기존 경로·uvx 캐시를 사용하는 예시이며 캐시가 없으면 설치·업그레이드 대신 중단합니다. 저장소 시작 스크립트는 종료 시 `Pop-Location`하므로 같은 창이어도 폴더가 바뀔 수 있습니다. 기존 `DATA_DIR`와 비어 있지 않은 키 파일을 확인한 뒤 해당 폴더로 이동합니다. 경로가 다르면 이 예제로 강제 실행하지 않고 실제 기존 위치에 맞춥니다. `DATA_DIR`, `WEBUI_SECRET_KEY`, `ENABLE_VALVE_ENCRYPTION`, 모델/프록시 설정을 재설정하지 않습니다.

접속 주소를 처음 설정하거나 변경할 때 **같은 창에서 새 브라우저 주소를 `CORS_ALLOW_ORIGIN`에 영구 저장**합니다. [허용 주소 보완](troubleshooting.md#cors-origin-update)의 2번 블록에 예정한 `http://<PC_LAN_IPV4>:8080`을 실제 값으로 입력한 뒤 아래 기동 명령을 사용합니다. 현재 Windows 사용자 설정에 저장하므로 주소·실행 계정이 같으면 매번 입력하지 않습니다. 기존 명령에서 CORS를 loopback으로 덮어쓰는 줄은 제거합니다. 수신 IP만 바꾸고 이전 loopback origin만 허용하면 화면은 열려도 실시간 답변 연결이 거부될 수 있습니다. HTTPS 앞단을 쓰면 실제 브라우저의 HTTPS origin을 입력합니다.

```powershell
& {
    $ErrorActionPreference = "Stop"
    $eesRoot = Join-Path $env:LOCALAPPDATA "EES-Agent-POC\open-webui"
    $eesKey = Join-Path $eesRoot ".webui_secret_key"
    if ($env:DATA_DIR -ne (Join-Path $eesRoot "data") -or -not (Test-Path -LiteralPath $eesKey -PathType Leaf)) {
        throw "기존 데이터 경로·키를 확인할 수 없습니다. 원래 실행 창과 설치 위치를 확인하세요."
    }
    if ((Get-Item -LiteralPath $eesKey).Length -eq 0) { throw "기존 키 파일이 비어 있습니다." }
    Set-Location -LiteralPath $eesRoot
    uvx --offline --no-python-downloads --python 3.11 open-webui@0.11.3 serve --host "<PC_LAN_IPV4>" --port 8080
}
```

특정 사내 IP로만 수신하면 기존 loopback URL은 열리지 않으므로 본인과 팀원 모두 `http://<PC_LAN_IPV4>:8080`을 사용합니다. 현재 개인 PC 파일럿의 팀원 로그인 화면 도달성은 [사용자 보고로 확인](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#assistant-resource-access-followup)했으므로 이 접속 확인을 반복하지 않습니다. 아래 진단은 다른 환경이나 재발한 오류에 사용합니다. HTTPS 앞단 경로를 선택했다면 위 직접 HTTP 수신 변경을 그대로 적용하지 않고 그 경로의 바인딩·포트를 사용합니다. `0.0.0.0`은 접속 URL이 아니며 모든 인터페이스 수신을 기본안으로 사용하지 않습니다.

연결이 막히면 먼저 WebUI 실행창과 이 문서의 listener 확인 명령으로 호스트가 지정한 사내 IP의 8080에서 수신하는지 확인합니다. 수신 중인데 팀원 PC에서 접속되지 않으면 위 출발지·목적지·포트의 허용 상태와 팀원 PC 경로를 사내 관리 시스템·담당 절차로 확인합니다. 로컬 방화벽 변경으로 우회하거나 Git 프록시를 팀원 브라우저·내부 API 설정으로 복제하지 않습니다. 오류를 공유할 때는 실제 주소·계정·토큰을 제외합니다. 일반 사용자 로그인·EES Assistant 접근·개인 PAT/조회 권한과 HTTP 전송 보호 한계는 후속 공개 구성에 맞춰 확인합니다.

### 파일럿 운영과 원복

- [소개 문구·예시 질문](03-openwebui-native-agent.md#first-use-entry)과 [팀원용 안내](07-team-quickstart.md)는 사용자 요청으로 팀 시연 준비 대상으로 전환했습니다. 현재 UI 저장·팀원 전달은 미확인이며 완료한 설치·연동 검사를 다시 반복하지 않습니다.
- 처음에는 소수 팀원이 대표 조회를 사용합니다. 도구 실행은 이 Windows PC에서 이루어지고 LLM 요청은 기존 사내 서빙 경로로 전달됩니다. 사용 인원이 늘어났을 때의 동시 처리·응답 시간은 아직 측정하지 않았습니다.
- PC·WebUI 프로세스가 켜져 있고 사내망이 연결된 동안 사용할 수 있습니다. 화면 잠금과 절전은 구분하며 전원 정책 전체를 바꾸지 않고 이용 시간·재시작 시간을 팀 내에서 정합니다.
- 같은 DB·키의 완료한 저장/복구 시험은 반복하지 않습니다. 기존 백업 절차를 유지하고, 새 접속 경로와 일반 계정의 대화·파일·개인 PAT·조회 권한을 [공개 전 기준](03-openwebui-native-agent.md#4-공개-전-검증)에 맞춰 확인합니다. 파일럿 참여자 간 비공개 자산이 공유되지 않는지와 처음 쓰는 사람이 결과·오류·원문을 이해하는지 함께 봅니다.
- 직접 LAN 수신을 중단할 때는 원래 창에서 종료 후 기존 명령의 `--host 127.0.0.1 --port 8080`으로 되돌립니다. 파일럿 전용 허용 범위·앞단 경로가 있다면 사내 관리 절차로 종료하며 기존 공용 규칙이나 수동 규칙을 임의로 변경하지 않습니다. DB·키·계정·PAT를 삭제하지 않습니다.

이 절의 Windows 명령·실제 방화벽·수신 주소·HTTPS·계정 격리는 사외에서 직접 검사하지 않았습니다. 팀원 로그인 화면 접속은 사용자 보고 범위에서 확인했으며 일반 사용자의 연결 자산 권한·조회 성공은 별도 확인합니다.
