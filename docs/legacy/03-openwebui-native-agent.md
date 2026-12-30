> **이전 환경 보관 문서** · 현재 제품의 [설치와 운영](../../standalone/README.md#windows-workflow) 및 [개발 명령](../development-plan.md)은 별도 안내를 따르세요.

# 03. Open WebUI Native 통합 Assistant

현재 사내 적용본과 확인 범위는 [STATUS의 사내 적용본](../STATUS.md#사내-적용본)에서 확인합니다. 이미 71번 앱을 쓰는 서버는 [`-Action UpdateWorkflow`](../../standalone/README.md#workflow-update)로 갱신합니다. [첫 주소 전환](../../standalone/README.md#workflow-handover)에는 `-Workflow -UseExistingAddress` 옵션을 사용합니다. 사설 대역 밖에 고정된 사내 주소는 [등록 주소 조건](../../standalone/README.md#사내망-범위-확인)을 따릅니다. 기존 Open WebUI 적용은 [현재 유지보수 절차](#ees-wrapper-maintenance)를 따릅니다. 아래 날짜별 블록은 당시 기록이므로 재실행하지 않습니다.

**과거 운영 수정 배포 준비(2026-11-02)** ‘새로 시작·대상 공장 선택’ 화면 제거는 [PR #111](https://github.com/knadalkim-a11y/team-agent-poc/pull/111)에서 최신 main90f9c1b와 통합한다. #112/90f9c1b는 작성 간격 수정만 포함하므로 운영 결함을 고친 배포본이 아니다. 사용자 해결 요청에 따라 통합 CI·병합 main CI·실제 프로그램 ZIP을 검증한 뒤 **정확한 새 SHA·ZIP 해시·적용/원복 블록을 같은 PR #111 본문에 제공**한다. 아래 날짜별 블록은 과거 실행 기록이며 다시 사용하지 않는다.

**당시 사내 기준(2026-11-02)** 마지막 설치 보고는 `6b1c256`이며 `90f9c1b` 적용 여부는 미확인이었다. 당시 적용 블록은 관리 스크립트·저장 계약이 같은 이 두 정확한 정상 설치본만 허용하고, 다른 커밋·무효/미완료는 적용 전에 중단한다. 기존 설정 파일·Python·DB·키·대화·첨부·PAT·도구를 유지한다. 새 창은 [실행 정책 준비](#ees-new-powershell-window)를 따르며 프로그램 원복은 실제 직전 설치본만 대상으로 한다. 사전 검사 중단이면 원복하지 않고, 미완료 Apply/Restore는 [기존 복구 분기](#ees-wrapper-restore)를 따른다.

**이전 배포 준비(2026-10-30):** [PR #109](https://github.com/knadalkim-a11y/team-agent-poc/pull/109)의 운영32·작성12 프로그램은 main6b1c256에 병합됐다. 사용자는 새 PowerShell 창에서 첫 `Status` 호출이 `UnauthorizedAccess`로 차단됐다고 보고했다. 이번 시도의 Update·Upgrade·Stop·프로그램 교체는 미실행이며, 재시도 성공은 아직 확인되지 않았다. 후속 [PR #110](https://github.com/knadalkim-a11y/team-agent-poc/pull/110) 병합 요청에 따라 아래6b1c256 블록 재실행은 보류한다. 병합 뒤 달라지는 main의 CI·프로그램 ZIP을 검증하고 **새 고정 적용 블록을 같은 PR 본문에 제공**한다. [새 터미널 준비](#ees-new-powershell-window)를 먼저 확인한다.

**이전 사내 적용 보고(2026-10-28):** 사용자가 `result=ok / stage=complete / running=true / commit=42f5ae502b57`를 보고했다. 공통 단계 상세26판 프로그램의 적용·기동 성공 보고로 기록하며 [당시 적용 블록](#main-42f5ae5-apply-prep-20261028)은 다시 실행하지 않는다. 사내 단계 화면·기존 자료는 아직 미확인이므로 [기존 진행 건의 읽기 전용 진입](#operations-stage26-readonly-entry-20261028)으로 확인한다.

**이전 사내 적용 보고(2026-10-26):** 사용자가 `result=ok / stage=complete / running=true / commit=924d919333b8`를 보고했다. 당시 **#103 병합 main924d919 프로그램 적용 완료·실행 중**으로 기록했다. [아래 적용 블록](#main-924d919-apply-prep-20261026)은 실행 이력이며 이 PC에서 반복하지 않는다. 당시 로그인·기존 자료·새 화면·도구 설정은 미확인이었다.

현재 제품 이름은 **EES Workflow**이며 [2026-10-02 통합 구현 기준](#integrated-work-install-20261002)을 유지한다. 마지막 명시적 사내 설치 커밋 보고는 `6b1c256ef446`이며, 이후 배포본의 적용 여부는 위 현재 사내 기준에서 구분한다. 앞선 `1c1efff7abe… valid=true running=true` 사전 중단과 [2026-10-22 main1c1efff 검토 기록](#main-1c1efff-apply-prep-20261022)은 당시 상태로 보존한다. 아래 42cc756·#88/#89 및 날짜별 적용·시연·ApplyDemo 안내는 당시 기록으로 보존하며 현재 실행 목록으로 반복하지 않는다. 실제 도구/Native 관리와 기존 Apply/Restore 경로는 유지한다.

> 문서 역할: Native Assistant 기준선 구성·확장 원칙
>
> 범위: 합성 정보만 사용하며, 실제 사내 정책·URL·모델 ID·업무 데이터는 등록하지 않는다.

최신 적용 상태는 [STATUS](../STATUS.md), 시험 판정은 [평가표](../../evals/scenarios.md)를 확인합니다. 아래 2-Skill 구성은 합성 문서 기반의 초기 기준선입니다. Confluence 패키지의 추가 적용 절차는 [04. Confluence 읽기 Tool](04-confluence-read-tool.md)에서 다루며, Git에 준비된 것과 실제 UI에 적용된 것은 구분합니다.

운영 작업은 필요한 절로 바로 이동합니다.

| 할 일 | 안내 |
|---|---|
| 운영 옛 시작 화면 제거 · PR #111 병합 후 사내 적용 | [새 터미널 준비](#ees-new-powershell-window) · [새 검증 ZIP·복사 블록](https://github.com/knadalkim-a11y/team-agent-poc/pull/111) |
| 운영32·작성12 · PR #110 병합 후 사내 적용 이력 | [새 터미널 준비](#ees-new-powershell-window) · [병합 뒤 검증 ZIP·적용 블록](https://github.com/knadalkim-a11y/team-agent-poc/pull/110) · [6b1c256 준비 이력](#main-6b1c256-apply-prep-20261030) |
| 공통 단계 상세26판 · main42f5ae5 사내 적용 이력 | [확정 ZIP·복사 실행 블록·화면 확인](#main-42f5ae5-apply-prep-20261028) |
| #103 병합 main924d919 사내 적용 이력 | [확정 ZIP·복사 실행 블록·설정·복구 경계](#main-924d919-apply-prep-20261026) |
| main 1c1efff 적용 검토 기록·Claude 대조 | [확정 ZIP·한 블록·설정·Restore 경계](#main-1c1efff-apply-prep-20261022) |
| 2-1/A2·Work 도구 후속 통합 적용 이력 | [병합 뒤 브라우저 열기·ZIP 대기·검사·적용 한 블록](#source-phase2-route-cache-zip-20261014) |
| 소스 화면·대화 도우미 2단계 통합 적용 이력 | [당시 main 브라우저 ZIP 안내](#source-phase2-local-zip-20261014) |
| 소스 프런트엔드 1단계 적용 준비 | [CI ZIP 적용·대안·종료 복구](#source-frontend-apply-20261013) · [팀원 업무 안내](07-team-quickstart.md#first-work-20261012) |
| 새 EES Workflow 후보·자산 정리 경계 | [통합 설치·복구](#integrated-work-install-20261002) |
| 프로그램·래퍼 업데이트 | [Upgrade](#ees-wrapper-upgrade) |
| 수동 적용·복구 | [Apply/Restore](#ees-wrapper-apply)·[종료 복구](#ees-stop-recovery) |
| 실패 기록·등록 위치 확인 | [실패 판단](#ees-update-failure-causes)·[사내 기록](#ees-local-state) |

<a id="ees-new-powershell-window"></a>

## 새 PowerShell 창에서 배포 재개

재부팅하거나 창을 새로 열면 이전 `Process` 실행 정책은 유지되지 않는다. 기존 운영 계정의 **실제로 배포할 창**에서 다음 두 조회로 확인한다.

```powershell
Get-ExecutionPolicy -List
Get-ExecutionPolicy
```

다섯 범위가 모두 `Undefined`이고 유효 정책이 `Restricted`일 때만 같은 창에 아래 설정을 적용한다. `RemoteSigned`가 확인되면 검증된 최신 적용 블록을 그 창에서 실행한다. 별도 정책 값이나 설정 오류가 있으면 정책을 임의로 바꾸지 말고 해당 Scope와 값만 확인한다. 관리자 권한의 새 창·영구 정책 변경·Bypass는 필요하지 않다. [Microsoft 실행 정책 안내](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies).

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned -Force
Get-ExecutionPolicy
```

2026-10-30 보고는 `manage-ees.ps1`의 첫 `Status` 로딩 오류이므로 이번 시도로 프로그램을 중지하거나 바꾸지 않았고 Restore도 하지 않는다. 현재 정책의 실제 값과 재시도 결과는 아직 미확인이다. 배포 블록의 JSON 변환 명령은 `ConvertFrom-Json`이며, 전달된 오류 설명의 `ConvertForm-Json` 표기가 실제 입력에도 있다면 바로잡는다.

<a id="main-6b1c256-apply-prep-20261030"></a>

## main 6b1c256 사내 적용 준비 이력 · 운영32·업무 절차12 · 2026-10-30

사용자 요청으로 [PR #109](https://github.com/knadalkim-a11y/team-agent-poc/pull/109)를 main **`6b1c256ef44691ffec53cdcd7b65db329e11c4e1`**에 병합했다. PR CI407은39성공/출하1정상생략이며 검증 head와 main의 tree는 같다. [main CI408](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40975832132)은 첫 실행 **40/40 성공**이다. 실제 다운로드한 새 프로그램 ZIP의 크기·SHA256·CRC·원본 커밋·전체 포함 파일·wheel·프런트엔드 strict 검증을 마쳤다. [정확한 검증 근거](../../evals/v4-ui-20260930.md#main-6b1c256-apply-evidence-20261030).

이번 버전은 운영의 간결한 개요→단계 조회, 판정 사유 저장·읽기 전용 표시와 회색 안쪽 초점, 작성12의 작업 상세·도구 연결/확인 필요 표현을 반영한다. 현재 검색 목록은 유지하며 이전 B1으로 되돌리지 않는다. 최신 Figma 기준으로 대조한 범위와 실제 자료에 따른 차이는 [평가 기록](../../evals/v4-ui-20260930.md#reason-border-20261030)을 따른다.

| 대조 항목 | 확정 값 |
|---|---|
| 바깥 Actions ZIP | [ees-program-6b1c256ef44691ffec53cdcd7b65db329e11c4e1.zip](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40975832132/artifacts/12943147290) |
| 바깥 ZIP 크기 / SHA256 | **155,314,608 bytes** / `d7fc1b946aeaa69b3be24f346fb91facbe0b399ab0e9b36c8d1f66f7efc6c0de` |
| 내부 프로그램 ZIP | `EES-demo-6b1c256ef446.zip`, 155,314,444 bytes / `fc2d952448a840d3dcab23e482891c34024024d490b0e56ba046ccb02a50984b` |
| 프로그램 원본 | clean manifest의 source_commit=`6b1c256ef44691ffec53cdcd7b65db329e11c4e1` |

**아래는 PR #110 병합 전 전달한 블록의 원본 기록이며, 병합 뒤에는 실행하지 않는다.** 문서 병합도 main SHA를 바꾸므로 이 블록은 Update 뒤 원본 불일치로 중단된다. `$ec`만 바꾸거나 검사 조건을 제거해서 기존 ZIP을 적용하지 않는다. 병합 뒤 `include_branding=true`로 생성한 정확한 새 main의 프로그램 ZIP과 CI를 검증하고, 고정 SHA·ZIP 링크·크기·해시·새 적용 블록을 [같은 PR #110 본문](https://github.com/knadalkim-a11y/team-agent-poc/pull/110)에 기록한다. 문서만 바뀐 push의 Agent Pack 전용 ZIP은 프로그램 배포에 쓰지 않는다.

당시 실행 조건은 기존 운영 계정 PowerShell에서 작성 중인 입력을 저장하고 팀원이 사용하지 않는 시간이었으며, 경로가 다르면 `$er`(기존 저장소)·`$ecfg`(등록 설정)·`$ed`(다운로드 폴더)만 맞추도록 했다. ZIP이 없으면 브라우저를 열고 Downloads에 원래 이름으로 받을 때까지15분 기다리며, 기존 ZIP은 같은 크기·해시로 검사해 사용하도록 했다.

```powershell
# 저장 후 실행. 적용 뒤 새로고침하고 개요·단계·업무절차·기존 자료 확인.
# 기존 도구·개인 연결을 유지하며 도구를 재등록하지 않음.
# Restore는 직전42f5ae5 프로그램만. DB/PAT/도구 설정은 보존.
& {
$ErrorActionPreference='Stop'
$ec='6b1c256ef44691ffec53cdcd7b65db329e11c4e1'
$eh='d7fc1b946aeaa69b3be24f346fb91facbe0b399ab0e9b36c8d1f66f7efc6c0de'
$en=155314608
$eu='https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40975832132/artifacts/12943147290'
if($ec -cnotmatch '\A[0-9a-f]{40}\z' -or $eh -cnotmatch '\A[0-9a-f]{64}\z' -or $en -le 0 -or $eu -cnotmatch '\Ahttps://github\.com/knadalkim-a11y/team-agent-poc/actions/runs/[0-9]+/artifacts/[0-9]+\z'){throw '배포 값 오류'}
$er=Join-Path $env:USERPROFILE 'team-agent-poc'
$ecfg=Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
$ed=Join-Path $env:USERPROFILE 'Downloads'
$em=Join-Path $er 'scripts\manage-ees.ps1'
$et=[DateTime]::UtcNow; $ee=$et.AddMinutes(15)
$ep='\Aees-program-'+$ec+'(?: \([0-9]+\))?\.zip\z'
$ef=@(Get-ChildItem -LiteralPath $ed -File | Where-Object {$_.Name -cmatch $ep -and $_.Length -eq $en} | Sort-Object LastWriteTimeUtc -Descending)[0]
$ez=if($ef){$ef.FullName}else{$null}
$ev=''
if(!$ez){
Start-Process $eu
while([DateTime]::UtcNow -lt $ee){
$ef=@(Get-ChildItem -LiteralPath $ed -File | Where-Object {$_.Name -cmatch $ep -and $_.Length -eq $en -and $_.LastWriteTimeUtc -ge $et} | Sort-Object LastWriteTimeUtc -Descending)[0]
$es=if($ef){"$($ef.FullName)|$($ef.LastWriteTimeUtc.Ticks)"}else{''}
if($es -and $es -ceq $ev){$ez=$ef.FullName; break}
$ev=$es; Start-Sleep -Seconds 2
}
}
if(!$ez){throw 'ZIP 대기 만료: 미적용'}
if((Get-FileHash -LiteralPath $ez -Algorithm SHA256).Hash -ine $eh){throw 'ZIP 해시 불일치: 미적용'}
$eb=& $em -Action Status -Config $ecfg | ConvertFrom-Json
if($eb.program_valid -ne $true -or $eb.program_incomplete -or $eb.current_commit -cne '42f5ae502b57be68aefa5d141f09259c8f6e9ee9'){throw ('EES before commit={0} valid={1} running={2}' -f $eb.current_commit,$eb.program_valid,$eb.managed_process_running)}
& $em -Action Update -Config $ecfg
foreach($ex in @('HEAD','origin/main')){
$ea=& git -C $er rev-parse $ex
if($LASTEXITCODE -ne 0 -or $ea -cne $ec){throw '검토 원본 불일치: 미적용'}
}
& $em -Action Upgrade -Config $ecfg -Bundle $ez -Commit $ec -ArtifactSha256 $eh -HealthTimeout 120 -Summary
}
```

설치 전 exact42f5ae5·정상 프로그램·미완료 없음, ZIP 크기/해시, Update 후 HEAD/origin/main 일치를 확인한 뒤 기존 Upgrade가 검사→Stop→정지 확인→백업→Apply→Start/health를 수행한다. 값이 다르면 Stop 전에 멈추며 임의 reset·검사 삭제·다른 ZIP 대체를 하지 않는다. 기존 Python·DATA_DIR·키·계정·대화·첨부·PAT·모델/도구 설정을 유지한다. 이 구간의 관리/배포 스크립트·업무 Python·Work/Confluence 도구 원본은 같으며 도구 재등록·Init·ApplyDemo·의존성 전체 설치·사내 Node/npm 빌드는 필요 없다.

적용 뒤 브라우저를 새로고침하고 **업무 → 운영**에서 기존 워크플로우의 개요→단계로 읽기 전용 이동한다. **워크 → 업무 절차**에서 기존 작성 내용을 확인하되 저장/게시/실행/판정은 검수만을 위해 누르지 않는다. 기존 대화·업무와 사유 기록이 남아 있는지도 확인한다. 실제 도구 만들기 기능 완성은 별도 후속 작업이다.

프로그램 적용 후 문제가 있어 **직전42f5 프로그램으로 되돌릴 때만** 다음 블록을 쓴다. DB·대화·첨부·PAT·설정은 복원 대상이 아니다.

```powershell
# 새 프로그램 적용 후 직전 프로그램으로 되돌릴 때만 실행.
# 프로그램만 복원하며 DB·대화·첨부·PAT는 되돌리지 않음.
& {
$ErrorActionPreference='Stop'
$er=Join-Path $env:USERPROFILE 'team-agent-poc'
$ecfg=Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
$em=Join-Path $er 'scripts\manage-ees.ps1'
& $em -Action Stop -Config $ecfg -Summary
& $em -Action Restore -Config $ecfg -Summary
& $em -Action Start -Config $ecfg -HealthTimeout 120 -Summary
}
```

사전 검사에서 중단했으면 프로그램은 바뀌지 않아 Restore하지 않는다. Apply/Restore 자체가 중단돼 미완료 기록이 남았다면 위 정상 원복 대신 [미완료 작업의 Restore→Start 분기](#ees-wrapper-restore)를 따른다. 이 분기에서도 같은 관리자 경로·설정 파일을 사용하고 각 명령에 `-Config $ecfg`를 명시한다. health timeout만으로 Start·Upgrade·Restore를 반복하지 않는다. 실패하면 마지막 `result/stage/code/running/commit`만 전달하고 상세 로그는 사내에 보존한다.

회신은1~2줄이면 된다: `result=… / stage=… / running=… / commit=…`(실패면 code 포함), 확인했다면 `화면=일치/차이 / 기존자료=정상/문제`. 에이전트의 ZIP 검증·병합 완료를 사내 적용 완료로 대신하지 않는다.

<a id="main-42f5ae5-apply-prep-20261028"></a>

## main 42f5ae5 사내 적용 · 공통 단계 상세26판 · 2026-10-28

확정 목업을 기존 제품에 구현한 [PR #105](https://github.com/knadalkim-a11y/team-agent-poc/pull/105)를 main **`42f5ae502b57be68aefa5d141f09259c8f6e9ee9`**에 병합했다. [main CI382](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40606766540)는 첫 실행 **40/40 성공**이다. 실제 Native 화면에서 목업의 배치·글꼴·여백·색상·포커스를1920/480 폭으로 대조했다. 공통 상단에는 워크플로우 이름과 필요한 구분 정보만 표시하고, ‘회차’를 강제하거나 주기·예약을 단계에 표시하지 않는다. 제목 줄은 단계 이름과 **이 단계 실행**, 아래는 현황과 작업 목록이다. 실제 작업·판정·입출력을 연결하며 목업의12개 합성 작업을 사내 자료로 추가하지 않는다.

**사용자가 `result=ok / stage=complete / running=true / commit=42f5ae502b57`를 보고했다. 이미 성공한 이 PC에서는 아래 적용 블록을 다시 실행하지 않는다.** 프로그램 적용·기동 성공 보고와 사내 단계 화면·기존 자료 확인은 구분한다. 사내 PC·화면을 직접 확인하지 않았으며 후자는 아직 미확인이다. 이 문서 PR #104는 Draft·미병합으로 유지한다.

적용 전 준비 당시 기준은 사용자 보고 `924d919333b8`에서42f5ae5로 한 번 적용하는 것이었다. 아래 확정 ZIP 값과 명령 바이트는 당시 기록으로 보존한다.

| 대조 항목 | 확정 값 |
|---|---|
| 브라우저에서 받는 바깥 Actions ZIP | [ees-program-42f5ae502b57be68aefa5d141f09259c8f6e9ee9.zip](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40606766540/artifacts/12781047790) |
| 바깥 ZIP 크기 / SHA256 | **155,277,967 bytes** / `c734d9a317655e035f97651814df16a9b5f6a11ebd1951b404a6d05fbd6f677a` |
| 내부 프로그램 ZIP | `EES-demo-42f5ae502b57.zip`, 155,277,803 bytes / `80619b3b99a8b54fa6b2be5b60ad0324d3ec6584b116e7de65f7fde94422b1eb` |
| 프로그램 원본 | clean manifest의 source_commit=`42f5ae502b57be68aefa5d141f09259c8f6e9ee9` |

실제 다운로드한 바깥/안쪽 ZIP의 크기·SHA256·CRC와 기존 추출/배포 검증기로 manifest·포함 파일·wheel을 확인했다. [정확한 검증 근거](../../evals/v4-ui-20260930.md#main-42f5ae5-apply-evidence-20261028). 이는 사내 설치·실제 DB 검사와 구분한다.

**아래는 적용 당시 사용한 블록이며 현재 재실행 안내가 아니다.** 당시 조건은 기존 운영 계정 PowerShell에서 필요한 입력을 저장하고 팀원이 사용하지 않는 시간에 실행하는 것이었다. 경로가 다르면 `$er`(기존 저장소)·`$ecfg`(등록 설정)·`$ed`(다운로드 폴더)만 맞춘다. 대상 ZIP이 Downloads에 있으면 크기·해시를 검사해 재사용하고, 없으면 브라우저를 열어 원래 이름으로 다운로드할 때까지15분 기다린다. 설치 SHA·ZIP·`HEAD`/`origin/main`이 다르면 Stop 전에 멈춘다. 검사를 제거하거나 다른 ZIP으로 바꾸지 않는다.

```powershell
# 저장 후 실행. 적용 뒤 새로고침하고 단계 화면·기존 자료 확인.
# 기존 도구·개인 연결을 유지하며 도구를 재등록하지 않음.
# Restore는 직전924d919 프로그램만. DB/PAT/도구 설정은 보존.
& {
$ErrorActionPreference='Stop'
$ec='42f5ae502b57be68aefa5d141f09259c8f6e9ee9'
$eh='c734d9a317655e035f97651814df16a9b5f6a11ebd1951b404a6d05fbd6f677a'
$en=155277967
$eu='https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40606766540/artifacts/12781047790'
if($ec -cnotmatch '\A[0-9a-f]{40}\z' -or $eh -cnotmatch '\A[0-9a-f]{64}\z' -or $en -le 0 -or $eu -cnotmatch '\Ahttps://github\.com/knadalkim-a11y/team-agent-poc/actions/runs/[0-9]+/artifacts/[0-9]+\z'){throw '배포 값 오류'}
$er=Join-Path $env:USERPROFILE 'team-agent-poc'
$ecfg=Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
$ed=Join-Path $env:USERPROFILE 'Downloads'
$em=Join-Path $er 'scripts\manage-ees.ps1'
$et=[DateTime]::UtcNow; $ee=$et.AddMinutes(15)
$ep='\Aees-program-'+$ec+'(?: \([0-9]+\))?\.zip\z'
$ef=@(Get-ChildItem -LiteralPath $ed -File | Where-Object {$_.Name -cmatch $ep -and $_.Length -eq $en} | Sort-Object LastWriteTimeUtc -Descending)[0]
$ez=if($ef){$ef.FullName}else{$null}
$ev=''
if(!$ez){
Start-Process $eu
while([DateTime]::UtcNow -lt $ee){
$ef=@(Get-ChildItem -LiteralPath $ed -File | Where-Object {$_.Name -cmatch $ep -and $_.Length -eq $en -and $_.LastWriteTimeUtc -ge $et} | Sort-Object LastWriteTimeUtc -Descending)[0]
$es=if($ef){"$($ef.FullName)|$($ef.LastWriteTimeUtc.Ticks)"}else{''}
if($es -and $es -ceq $ev){$ez=$ef.FullName; break}
$ev=$es; Start-Sleep -Seconds 2
}
}
if(!$ez){throw 'ZIP 대기 만료: 미적용'}
if((Get-FileHash -LiteralPath $ez -Algorithm SHA256).Hash -ine $eh){throw 'ZIP 해시 불일치: 미적용'}
$eb=& $em -Action Status -Config $ecfg | ConvertFrom-Json
if($eb.program_valid -ne $true -or $eb.program_incomplete -or $eb.current_commit -cne '924d919333b8804ece2cf5322e14adc681ad6457'){throw ('EES before commit={0} valid={1} running={2}' -f $eb.current_commit,$eb.program_valid,$eb.managed_process_running)}
& $em -Action Update -Config $ecfg
foreach($ex in @('HEAD','origin/main')){
$ea=& git -C $er rev-parse $ex
if($LASTEXITCODE -ne 0 -or $ea -cne $ec){throw '검토 원본 불일치: 미적용'}
}
& $em -Action Upgrade -Config $ecfg -Bundle $ez -Commit $ec -ArtifactSha256 $eh -HealthTimeout 120 -Summary
}
```

기존 **Update → Upgrade(검사 → Stop → 정지 확인 → 백업 → Apply → Start/health)** 경로를 사용한다.924d919→42f5ae5에서 배포 스크립트·Work/Confluence 도구 원본·업무 Python 백엔드·저장 형식은 변경하지 않았다. 기존 계정·대화·첨부·개인 PAT·모델/도구 설정을 유지하며 도구 재등록·DB 이관·사내 Node/npm 빌드·전체 의존성 재설치·Init/ApplyDemo는 필요 없다.

<a id="operations-stage26-readonly-entry-20261028"></a>

**적용 후 읽기 전용 진입:** `배포 산출물 점검`을 선택했을 때 `새로 시작`·`대상 공장 시스템 전체`가 보이는 것은 기존 시작 화면이다. 새 디자인은 저장된 진행 건 안의 단계 화면에 적용됐다. 시작 화면의 **진행 중 N**에서 기존 공장/시스템 전체 항목을 열거나, 왼쪽 **실행 기록**에서 기존 진행 건을 연다. 미종료·단일 단계는 단계 화면이 자동으로 열리고, 여러 단계나 종료한 건은 전체 개요에서 **1차 점검** 등 실제 단계 제목을 누른다. 기존 진행 건이 없다면 확인 목적으로 **진행 건 시작·작업 실행·판정 변경**을 누르지 않는다.

단계 화면에서 경로·제목·실행 버튼·현황·작업 목록의 위치와 기존 대화/업무가 남았는지 읽어서 확인한다. 근거 열람만으로 확인할 수 있으며 실행 성공/실패를 승인/미승인으로 바꾸지 않는다. 시작 화면은 이번 변경 대상이 아니었고 앞선 안내에서 진입 경로를 빠뜨렸다. 이 화면 보고만으로 배포·캐시 오류를 확정하지 않으며 사내 단계 표시·자료 보존은 사용자 확인 전까지 미확인이다.

실패하면 반복 적용하지 않고 마지막 `result/stage/code/running/commit`만 전달한다. 사전 검사 중단은 Apply 전이므로 Restore하지 않는다. 프로그램 복원이 필요할 때는 [기존 Restore](#ees-wrapper-restore)의 정상 적용 뒤 **Stop → Restore → Start**, 미완료 Apply/Restore의 **Restore → Start** 분기를 구분한다. 복원에도 적용 때의 같은 관리자 경로와 설정 파일을 사용하고 각 명령에 `-Config`를 명시한다. Restore는 직전924d919 **프로그램만** 복원하며 DB·대화·첨부·PAT·도구 설정을 되돌리지 않는다.

회신은 **1~2줄**이면 된다: `result=… / stage=… / running=… / commit=…`(실패면 code 포함), 확인했다면 `화면=일치/차이 / 기존자료=정상/문제`. 전체 로그·파일·사진·PAT는 요구하지 않는다.

<a id="main-924d919-apply-prep-20261026"></a>

## main 924d919 사내 적용 · #103 병합본 · 2026-10-26

사용자가 “사내적용까지 하자”, “병합하고 해”로 승인했다. #103의 검증된 `afc4697003ceb9e49e174e8acaed8c0e03da6f42`를 **2026-10-26 17:45:45 KST**, main **`924d919333b8804ece2cf5322e14adc681ad6457`**에 merge commit으로 병합했다. [병합 main CI 40294530820/#345](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40294530820)는 **첫 시도40/40 성공**이며 Native83/83·작성29/29·Complete Native·execution5/5·Windows 검증을 통과했다. 에이전트의 사내 PC 접근은 없다. 사용자는 최초 사전 중단 뒤 정정 블록 실행 결과로 `result=ok / stage=complete / running=true / commit=924d919333b8`를 보고했다. 프로그램 적용은 완료됐고 화면·기존 자료·도구 설정 확인은 별도다.

**설치 기준 정정:** 최초 블록은 과거 보고2a4b82a를 예상해 `EES before commit=1c1efff7abe… valid=true running=true`에서 중단됐다. Status는 읽기 전용이고 이 오류는 Update·Stop·백업·Apply 전에 발생하므로 이번 시도로 프로그램은 바뀌지 않았으며 Restore도 필요하지 않다. 원본 전체 SHA `1c1efff8abe19da3e6e8921859b52858fc6cacfb`와 사용자 타이핑의7/8 차이는 아직 미확인이다. 아래 블록은 원본 전체 값과 정확히 비교하며, 다르면 다시 Stop 전에 멈춘다. prefix 허용이나 검사 삭제로 통과시키지 않는다. 목표 ZIP은 동일한924d919이며 기존 다운로드를 크기·해시로 재검증해 재사용한다.

| 대조 항목 | 확정 값 |
|---|---|
| 브라우저에서 받는 바깥 Actions ZIP | [ees-program-924d919333b8804ece2cf5322e14adc681ad6457.zip](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40294530820/artifacts/12638880534) |
| 바깥 ZIP 크기 / SHA256 | **155,264,975 bytes** / `d5a8129609b42ea529b65d7eeaaf87b435ca3365f6f42aaab64dc9bcb55953d0` |
| 내부 프로그램 ZIP | `EES-demo-924d919333b8.zip`, 155,264,811 bytes / `0360b56f65cc6cde59dc8e93a283c7d7c51cf668002557a07fb916e54079d311` |
| 프로그램 원본 | `0.11.3+ees.14`, clean manifest의 source_commit=`924d919333b8804ece2cf5322e14adc681ad6457` |

실제 다운로드 바이트의 크기·SHA256·바깥/안쪽 ZIP CRC와 기존 `ees_deploy_release.py validate`의 manifest·포함 파일·wheel 검사를 통과했다. [검증 근거](../../evals/v4-ui-20260930.md#main-924d919-apply-evidence-20261026). 프로그램 설치·실제 DB 접근 검사는 아니다.

**아래는 적용 당시 사용한 블록이다. 이미 성공한 이 PC에서는 반복하지 않는다.** 당시 실행 조건은 기존 운영 계정 PowerShell에서 필요한 제안·입력을 명시적으로 저장하고 팀원이 사용하지 않는 시간이었다. 경로가 다르면 `$er`(기존 저장소)·`$ecfg`(등록 설정)·`$ed`(다운로드 폴더)만 맞춘다. Downloads에 대상 전체 SHA 이름과 크기가 맞는 ZIP이 있으면 해시를 다시 검사해 재사용한다. 없을 때만 브라우저를 열고 원래 이름으로 새 다운로드를15분 기다린다. 새 파일 안정성·정확한 크기/해시·정상 설치·HEAD/origin/main 검사 뒤 기존 Upgrade로 진행한다. main이 달라졌으면 강제 reset·SHA 검사 삭제·다른 ZIP 대체 없이 중단한다. **적용 당시 이 문서 PR은 미병합으로 유지해 목표 main924d919를 고정했다. 이후 새 적용에는 당시 main·CI·ZIP·설치 버전을 다시 확정한다.**

```powershell
# 저장 후 실행. 적용 뒤 로그인·기존 자료·단계⋯·작업 상세 확인.
# Work 도구 파일 동일: 상태만 확인. Confluence는 관리자 설정·개인 PAT 필요.
# Restore는 직전1c1efff 프로그램만. DB/PAT/도구 설정은 보존.
& {
$ErrorActionPreference='Stop'
$ec='924d919333b8804ece2cf5322e14adc681ad6457'
$eh='d5a8129609b42ea529b65d7eeaaf87b435ca3365f6f42aaab64dc9bcb55953d0'
$en=155264975
$eu='https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40294530820/artifacts/12638880534'
if($ec -cnotmatch '\A[0-9a-f]{40}\z' -or $eh -cnotmatch '\A[0-9a-f]{64}\z' -or $en -le 0 -or $eu -cnotmatch '\Ahttps://github\.com/knadalkim-a11y/team-agent-poc/actions/runs/[0-9]+/artifacts/[0-9]+\z'){throw '배포 값 오류'}
$er=Join-Path $env:USERPROFILE 'team-agent-poc'
$ecfg=Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
$ed=Join-Path $env:USERPROFILE 'Downloads'
$em=Join-Path $er 'scripts\manage-ees.ps1'
$et=[DateTime]::UtcNow; $ee=$et.AddMinutes(15)
$ep='\Aees-program-'+$ec+'(?: \([0-9]+\))?\.zip\z'
$ef=@(Get-ChildItem -LiteralPath $ed -File | Where-Object {$_.Name -cmatch $ep -and $_.Length -eq $en} | Sort-Object LastWriteTimeUtc -Descending)[0]
$ez=if($ef){$ef.FullName}else{$null}
$ev=''
if(!$ez){
Start-Process $eu
while([DateTime]::UtcNow -lt $ee){
$ef=@(Get-ChildItem -LiteralPath $ed -File | Where-Object {$_.Name -cmatch $ep -and $_.Length -eq $en -and $_.LastWriteTimeUtc -ge $et} | Sort-Object LastWriteTimeUtc -Descending)[0]
$es=if($ef){"$($ef.FullName)|$($ef.LastWriteTimeUtc.Ticks)"}else{''}
if($es -and $es -ceq $ev){$ez=$ef.FullName; break}
$ev=$es; Start-Sleep -Seconds 2
}
}
if(!$ez){throw 'ZIP 대기 만료: 미적용'}
if((Get-FileHash -LiteralPath $ez -Algorithm SHA256).Hash -ine $eh){throw 'ZIP 해시 불일치: 미적용'}
$eb=& $em -Action Status -Config $ecfg | ConvertFrom-Json
if($eb.program_valid -ne $true -or $eb.program_incomplete -or $eb.current_commit -cne '1c1efff8abe19da3e6e8921859b52858fc6cacfb'){throw ('EES before commit={0} valid={1} running={2}' -f $eb.current_commit,$eb.program_valid,$eb.managed_process_running)}
& $em -Action Update -Config $ecfg
foreach($ex in @('HEAD','origin/main')){
$ea=& git -C $er rev-parse $ex
if($LASTEXITCODE -ne 0 -or $ea -cne $ec){throw '검토 원본 불일치: 미적용'}
}
& $em -Action Upgrade -Config $ecfg -Bundle $ez -Commit $ec -ArtifactSha256 $eh -HealthTimeout 120 -Summary
}
```

운영 경로는 기존 **Update → Upgrade(검사 → Stop → 정지 확인 → 검증 백업 → Apply → Start/health)**다. #95 이후에도 바깥 ZIP 안 프로그램 ZIP 하나를 받는 구조와 Apply/Restore 절차는 같다. `1c1efff8..924d919`의 운영8파일·Work/Confluence 도구 원본 및 모든 업무 Python 백엔드는 바이트가 같다. 도구 재등록, DB 이관, 사내 Node/npm 빌드, 전체 의존성 재설치, Init·ApplyDemo를 요구하지 않는다. UI·아이콘 변경과 서버 API·저장 변경을 구분한다.

적용 뒤에는 로그인·기존 대화/저장된 업무/입력이 남았는지 먼저 확인한다. 이어 단계 머리⋯·단계/작업 추가와 취소·동시 편집 안내, 작업 상세의 수행 방법·도구 선택·도구 변경 확인창 취소가 정상인지 확인한다. 실제 사용자 자료를 삭제하거나 새 값을 강제 적용하는 시험은 하지 않는다. 저장하지 않은 브라우저 입력이 재시작/새로고침 뒤 자동 복원된다고 보장하지 않는다.

**Work 도구 설정:** 워크스페이스 → 공장·접근 범위 → Work 도구 설정 확인에서 상태만 읽는다. 원본 `workflow_tool.py`는 변경이 없으므로 `ready`면 그대로 둔다. 다른 상태는 이름/해시 앞8자리만 회신하며, 등록·지금 원본으로 바꾸기·이전 코드로 되돌리기를 임의로 확정하지 않는다.

**공용 Confluence 사용 설정:** 설정 전 관리자는 **확인 전**, 쓸 수 있는 항목이 없는 팀원은 **쓸 수 있는 공용 도구가 없습니다.**를 볼 수 있다. 관리자가 도구·공용의 **Confluence 페이지 찾기 / 페이지 읽기** 각각에서 입력·결과·원본/연결, 쓸 수 있는 그룹1개 이상·담당1명·검토 근거를 확인해야 한다. 기존 Native 도구의 같은 그룹 읽기 권한과 개인 연결 설정은 별도로 필요하며, 각 사용자는 **자기 기존 개인 PAT**를 사용한다. 프로그램 적용이 이 설정을 자동 변경하지 않는다. `못 씀`/`도구 확인 필요`면 원인을 확인하고 삭제·재등록·덮어쓰기로 해결하지 않는다. [관리자 상세 안내](#shared-tools-admin-20261016).

**실패·Restore:** 실패하면 마지막 `result/stage/code/running/commit`만 전달하고 반복 실행하지 않는다. ZIP/설치/원본 사전 검사 실패는 Stop 전이다. Stop·백업 실패는 Apply에 도달하지 않으며, Start 실패 뒤에는 상태 확인이 필요하다. 자동 Restore하지 않는다. 필요한 경우 [기존 명시적 Restore](#ees-wrapper-restore)로 검증된 직전 프로그램을 복원한다. Git으로 대조한1c1efff8 원본과 이번 대상은 업무 백엔드·저장 형식이 동일하며 새 DB 형식 변환은 없다. Restore는 **프로그램만** 복원하고 DB·대화·첨부·PAT·도구/공용 설정은 되돌리지 않는다. 실제 PC 자료의 왕복 검증 완료를 뜻하지 않는다.

회신은 기존 **1~2줄**이다: `result=… / stage=… / running=… / commit=…`(실패면 code 포함), 필요하면 `login=… / chat=… / work=… / work_tool=…`를 덧붙인다. 전체 로그·파일·사진·PAT는 요구하지 않는다. 이번에는 성공 출력을 받아 프로그램 적용 완료로 기록했다. 화면·자료·도구 확인은 사용자 후속 결과를 받은 범위에서만 추가한다.

<a id="main-1c1efff-apply-prep-20261022"></a>

## main 1c1efff 사내 적용 검토 기록 · 2026-10-22

**2026-10-26 문서 병합 시점의 사용 범위:** 아래는 목표 `1c1efff`를 검토한 당시 기록이다. #102 병합 등으로 main이 더 진행되면 블록의 HEAD/origin/main 정확 일치 검사가 Stop 전에 중단한다. 현재 적용 명령으로 그대로 재사용하지 않으며, 다음 사내 적용 때 목표 main·성공한 CI의 프로그램 ZIP·정확한 바이트/SHA256·실제 설치 기준을 함께 다시 확정한다. SHA 검사를 없애거나 SHA/ZIP 한 곳만 임의로 바꾸지 않는다. 이번 문서 병합은 사내 실행·적용 승인이 아니며 실제 적용은 미실행이다.

**2026-10-22 설치 기준 정정:** 사용자는 Claude 검토 뒤 실행했으나 `EES before commit=2a4b82a5f482… valid=true running=true`로 사전 중단됐다고 보고했다. 이는 #96 병합 main `2a4b82a5f482b6b1677b40cad171589c71bae13f`와 일치한다. 최초 준비는 `d4f18069db6ca6ac2804d5ed3007a840b71a72a9`를 전제로 했지만 실제 기준은 더 최신이다. 아래 블록의 예상 설치 SHA만 정정하며 목표는 `1c1efff8abe19da3e6e8921859b52858fc6cacfb` 그대로다. 남은 main 변경은 #100·#101이다. [main CI 39694472521 / #326](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/39694472521)는 첫 시도 40개 작업 모두 성공했고 native-compose 81 PASS(C44 27개 포함)다. 첫 시도는 Update·Stop·Apply 전이므로 **1c1efff 적용·기동 미실행**이며 Restore는 필요하지 않다. C64·C65는 사용자 설명에 따른 설계 정정이고 이번 제품 코드·Figma 변경은 없다.

| 대조 항목 | 확정 값 |
|---|---|
| 브라우저에서 받는 바깥 Actions ZIP | [ees-program-1c1efff8abe19da3e6e8921859b52858fc6cacfb.zip](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/39694472521/artifacts/12391585139) |
| 바깥 ZIP 크기 / SHA256 | **155,237,507 bytes** / `30ae32d6b69aca9c86b3a492cbb46a85868232f5ea6aa3d2bde38356a3dac41e` |
| 내부 프로그램 ZIP | `EES-demo-1c1efff8abe1.zip`, 155,237,343 bytes / SHA256 `af9f66687b79ae2427eb7394e9cd9b9d418c6ada2c9bce96f04912bf30493d6b` |
| 프로그램 | `0.11.3+ees.14`; 내부 manifest의 clean `source_commit`은 위 전체 main SHA와 일치 |

실제 바깥 ZIP을 내려받아 크기·SHA256·두 ZIP의 CRC를 대조하고, 기존 `ees_deploy_release.py validate`로 내부 manifest·모든 포함 파일·wheel을 검사했다. **아래 블록에는 바깥 ZIP 값만 쓴다.** GitHub 브라우저 다운로드 링크이며 API 토큰이 필요하지 않다. 로컬에서 프로그램을 설치하거나 실행한 검사가 아니다.

#95는 CI 시험 자료를 분할·캐시하고 최종 패키지 입력 이름을 바꿨다. 사용자 전달 구조(바깥 ZIP 안 프로그램 ZIP 하나)와 `Update → Upgrade`의 검사·정상 Stop·검증 백업·Apply·Start/health, 명시적인 `Stop → Restore → Start`는 d4f1806과 같다. `manage-ees.ps1`·`manage_ees.py`·`ees_upgrade.py`·`ees_update_download.py`·`build_demo_bundle.py`는 이 구간에 변경되지 않았다. 새 프로그램에는 공용 도구 모듈·작성 아이콘이 추가됐지만, 정확한 이전 `.14` 설치 파일 목록도 Apply/Restore 검증 대상으로 유지한다. 사내 Node/npm 빌드·전체 의존성 재설치·Init·ApplyDemo를 추가하지 않는다.

아래 **한 블록**은 2026-10-22의 검토된 실행문 원본을 보존한 것이다. 당시에는 별도 적용 승인 뒤 필요한 제안·입력을 먼저 명시적으로 저장하고 팀원이 사용하지 않는 시간에 기존 운영 계정 PowerShell에서 사용하도록 안내했다. 기존 경로가 다르면 `$er`(저장소)·`$ecfg`(등록 설정)·`$ed`(다운로드 폴더)만 맞춘다. 브라우저가 열리면 원래 ZIP 이름으로 새 다운로드를 마친다. 블록은 새 파일/같은 이름의 `(숫자)` 파일만 15분 기다리고 두 번 연속 파일 상태·정확한 크기·해시를 확인한다. 다른 설치 원본, 무효/미완료 설치, 검토 SHA와 다른 HEAD/origin/main이면 Stop 전에 중단한다. main이 더 진행됐어도 강제 reset하거나 최신 ZIP으로 임의 대체하지 않는다.

```powershell
# 실제 설치 기준 정정. 기존 운영 계정에서만 사용.
# 적용 전 필요한 제안·입력을 명시적으로 저장.
# #95 후에도 바깥 ZIP→Upgrade(검사·Stop·백업·Apply·Start), Restore 절차 동일.
# 적용 후: 새로고침·로그인/기존 대화·Native 왕복·저장된 업무·입력 확인.
# 공장·접근 범위 > Work 도구 설정 확인: 이번 파일 동일. ready 확인만, 변경/재등록 금지.
# 도구·공용: Confluence 페이지 찾기/읽기 각각 입력·결과, 그룹·담당·근거 확인, Native 읽기 권한·본인 PAT 필요.
# 설정 전 '확인 전'; 팀원 '쓸 수 있는 공용 도구가 없습니다.' 가능. 못 씀이면 원인 확인.
# Restore는 직전 2a4b82a 프로그램만 복원. DB/PAT/도구 설정은 되돌리지 않음.
# 회신 1~2줄: result/stage/running/commit + 화면·도구 설정 확인 결과. 실패 시 재실행하지 않음.
& {
$ErrorActionPreference='Stop'
$ec='1c1efff8abe19da3e6e8921859b52858fc6cacfb'
$eh='30ae32d6b69aca9c86b3a492cbb46a85868232f5ea6aa3d2bde38356a3dac41e'
$en=155237507
$eu='https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/39694472521/artifacts/12391585139'
if($ec -cnotmatch '\A[0-9a-f]{40}\z' -or $eh -cnotmatch '\A[0-9a-f]{64}\z' -or $en -le 0 -or $eu -cnotmatch '\Ahttps://github\.com/knadalkim-a11y/team-agent-poc/actions/runs/[0-9]+/artifacts/[0-9]+\z'){throw '배포 값 오류'}
$er=Join-Path $env:USERPROFILE 'team-agent-poc'
$ecfg=Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
$ed=Join-Path $env:USERPROFILE 'Downloads'
$em=Join-Path $er 'scripts\manage-ees.ps1'
$et=[DateTime]::UtcNow; $ee=$et.AddMinutes(15)
$ep='\Aees-program-'+$ec+'(?: \([0-9]+\))?\.zip\z'
$ez=$null; $ev=''
Start-Process $eu
while([DateTime]::UtcNow -lt $ee){
$ef=@(Get-ChildItem -LiteralPath $ed -File | Where-Object {$_.Name -cmatch $ep -and $_.Length -eq $en -and $_.LastWriteTimeUtc -ge $et} | Sort-Object LastWriteTimeUtc -Descending)[0]
$es=if($ef){"$($ef.FullName)|$($ef.LastWriteTimeUtc.Ticks)"}else{''}
if($es -and $es -ceq $ev){$ez=$ef.FullName; break}
$ev=$es; Start-Sleep -Seconds 2
}
if(!$ez){throw 'ZIP 대기 만료: 미적용'}
if((Get-FileHash -LiteralPath $ez -Algorithm SHA256).Hash -ine $eh){throw 'ZIP 해시 불일치: 미적용'}
$eb=& $em -Action Status -Config $ecfg | ConvertFrom-Json
if($eb.program_valid -ne $true -or $eb.program_incomplete -or $eb.current_commit -cne '2a4b82a5f482b6b1677b40cad171589c71bae13f'){throw ('EES before commit={0} valid={1} running={2}' -f $eb.current_commit,$eb.program_valid,$eb.managed_process_running)}
& $em -Action Update -Config $ecfg
foreach($ex in @('HEAD','origin/main')){
$ea=& git -C $er rev-parse $ex
if($LASTEXITCODE -ne 0 -or $ea -cne $ec){throw '검토 원본 불일치: 미적용'}
}
& $em -Action Upgrade -Config $ecfg -Bundle $ez -Commit $ec -ArtifactSha256 $eh -HealthTimeout 120 -Summary
}
```

실패하면 마지막 `result/stage/code/running/commit`을 전달하고 반복 실행하지 않는다. Stop 이후 실패는 [단계별 판단](#internal-pilot-failures-20261012)을 따른다. Restore는 사용자 선택과 현재 상태 확인 뒤 기존 경로로 수행하며 자동 복원하지 않는다. 데이터·사용자 자산을 삭제하거나 과거 DB로 임의 덮어쓰지 않는다.

적용 후 확인은 다음 범위로 묶는다. 현재는 안내 준비만 했으며 실제 결과는 미확인이다.

| 확인 | 확인할 내용과 후속 행동 |
|---|---|
| 기존 사용과 화면 | 로그인·기존 대화·저장된 업무가 유지되는지, 스킬/도구/모델에서 업무로 돌아올 때 이전 메뉴가 잠깐 선택되지 않는지 확인한다. 업무 내용의 접힌 단계·대화 제안 표시와 입력 보존, 겹친 패널 옆 대화 클릭·Escape 범위를 실제 사용에서 확인한다. 새로고침이 저장하지 않은 입력까지 보존한다는 의미는 아니다. |
| Work 도구 설정 | **워크스페이스 → 공장·접근 범위 → Work 도구 설정 확인**을 열어 상태만 읽는다. 출하 `workflow_tool.py`는 d4f1806과 같은 12,161 bytes / SHA256 `c3405128830c77f6d7e5bd1d9bf0f5493e94c43fae3f4db7dfbee81f4e797085`여서 이번 파일 비교로 `work_tool=update_needed`가 생기지 않는다. 그래도 실제 등록본 ready 여부는 별개다. `ready`는 그대로 두고, 이전 원본/미등록/지원 형태 다름이면 상태와 등록 해시 앞 8자리만 보고한다. **등록·지금 원본으로 바꾸기·이전 코드로 되돌리기 확정은 하지 않는다.** 아래 10-14 안내의 42cc756 기준 변경 절차는 당시 기록이다. |
| 공용 Confluence 초기 설정 | 이번 프로그램 적용이 기존 Native 도구나 공용 설정을 자동 변경하지 않는다. 설정 전 관리자는 **확인 전**, 사용 가능한 항목이 없는 팀원은 **쓸 수 있는 공용 도구가 없습니다.**를 본다. 미설치/원본 불일치/권한·연결 설정 실패는 **못 씀**, 기존 확인본의 참조가 바뀌면 **도구 확인 필요**다. 오류를 삭제·재등록·덮어쓰기로 해결하지 않는다. |

Confluence 페이지 조회를 사용할 때는 관리자가 **워크스페이스 → 도구(도구 · 공용) → Confluence 페이지 찾기 / 페이지 읽기**에서 두 함수를 각각 설정한다. **입력·결과 확인**에서 원본·연결·입력/결과를 대조하고, **쓸 수 있는 그룹** 1개 이상·담당 1명·8~2,000자의 검토 근거를 직접 정한 뒤 확인하면 v1 **쓸 수 있음**이 된다. 관리자의 사용에도 그룹 소속이 필요하다. 상세의 **연결 설정 → Open WebUI 도구**에서 같은 그룹의 기존 Confluence 도구 **읽기 권한**, 연결 활성화·주소·허용 공간·개인 설정 암호화를 따로 확인한다. 각 사용자는 **자기 기존 개인 PAT**를 사용한다. 공용 그룹 지정만으로 Native 권한이 생기지 않으며 공용 PAT를 만들지 않는다. 이 설명은 향후 관리자 설정 절차이며 이번 준비에서 설정·권한·등록 코드를 변경하지 않았다. [관리자 상세 안내](#shared-tools-admin-20261016)와 [ST-AUTH/ADMIN 규칙](shared-tools.md#shared-tools)을 따른다.

**현재 Restore 대상과 자료:** 이번 적용이 성공한 뒤 직전 프로그램 Restore 대상은 `2a4b82a`다. `2a4b82a..1c1efff`의 운영 Update/Upgrade/Apply/Restore 코드와 업무 Python 백엔드는 모두 동일하며 두 버전 모두 `0.11.3+ees.14`다. 공용 도구·부분 결과 지원은 이미 2a4b82a에 들어 있다. 아래 d4f1806의 미지원 제한을 현재 Restore에 그대로 적용하지 않는다. Restore는 DB·PAT·Native 등록/공용 설정을 되돌리지 않으며, 실제 PC 자료의 왕복 검증 완료를 뜻하지 않는다.

**최초 d4f1806 기준 호환 조사(당시 기록):** 프로그램 Restore는 DB·대화·첨부·PAT·Native 등록 도구·공용 도구 확인 기록을 되돌리지 않는다. 이번 저장 변화는 기존 work schema 2 / operations schema 1 위에 초기 워크플로우 중복 생성 방지 표와 공용 도구 확인·버전·회차 고정 표, 작업/회차 필드를 추가하는 방식이다. 이전 프로그램의 원본·새 DB를 이용한 합성 대조 결과와 한계는 [적용 준비 근거](../../evals/v4-ui-20260930.md#main-1c1efff-apply-evidence-20261022)에 남겼다.

| 새 자료 | d4f1806으로 프로그램 Restore한 뒤 |
|---|---|
| 일반 사람 작업·저장 입력·단계 기간·주기/시작·마감/이름 설정 | 합성 자료에서 읽기·저장·검사·게시·회차 시작이 가능하고 관련 필드를 보존했다. 명시적으로 저장한 정의·입력과 `authoring_review`도 남는다. 미반영 제안은 브라우저 메모리이므로 프로그램 재시작·새로고침 뒤의 복원을 약속하지 않는다. 모든 실제 사용자 자료의 호환을 보증한 것은 아니다. |
| `shared_tool_id`로 연결한 공용 도구 작업·회차 | 데이터가 남아도 이전 프로그램에는 공용 도구 그룹·버전·현재 상태 판정과 실행 지원이 없다. 게시 검사에서 검증된 Native 참조가 필요하다고 거부한다. **이 워크플로우와 회차는 편집·재게시·계속 실행하지 않고 사용을 중단한다.** 과거 결과 일부가 읽혀도 새 권한 의미까지 동일하다고 보지 않는다. |
| 사람이 확정한 일부 조회 결과로 진행/종료한 회차 | 새 `partial_prerequisites`·`closure_summary`가 남지만 이전 프로그램은 일부 결과를 일반 완료로 취급하지 않고 종료를 거부한다. **이 회차도 계속 편집·실행·종료하지 않는다.** |

회신은 기존 **1~2줄**로 유지한다. 첫 줄은 `result=… / stage=… / running=… / commit=…`(실패면 표시된 `code` 포함), 두 번째 줄은 `login=… / chat=… / work=… / work_tool=ready·상태·미확인 / shared_tool=확인전·상태·미확인`처럼 실제 확인한 것만 적는다. 전체 로그·파일·화면 사진·PAT는 보내지 않는다. 사내 적용 완료는 이 결과를 받은 뒤 기록하며 지금은 **미실행**이다.

<a id="source-phase2-route-cache-zip-20261014"></a>

## 후속 통합 적용 준비: 브라우저 열기부터 적용까지 · 2026-10-14

**검토용 템플릿이며 지금 실행하지 않는다.** #88과 #89 모두 검토·병합하고 해당 최종 main CI가 성공한 뒤, 전달자가 아래 네 값에 **최종 전체 main SHA, 압축을 풀지 않은 바깥 Actions ZIP의 SHA256·정확한 바이트 크기·다운로드 링크**를 채워 2,500자 이하 한 블록으로 전달한다. 확정 전 자리표시자는 브라우저 열기·Update·Stop 전에 중단한다. PR head나 안쪽 프로그램 ZIP의 값은 넣지 않는다. 예상 설치 원본은 사용자가 적용 완료를 보고한 `42cc7568eb8477013abcf0a042617dd9e3279db2`다.

팀원이 사용하지 않는 시간에 기존 운영 계정 PowerShell에서 완성된 블록 하나를 실행한다. 필요한 경우 기존 경로인 `$eesRepo`·`$eesCfg`·브라우저 다운로드 폴더 `$eesDownloads`만 맞춘다. 블록이 기본 브라우저의 GitHub 링크를 열면 로그인된 브라우저에서 다운로드를 마친다. 다운로드 위치를 묻는 브라우저는 지정한 다운로드 폴더에 **원래 ZIP 파일명**으로 저장한다. 추가 PowerShell 입력은 없다. 새 `ees-program-전체SHA.zip` 또는 브라우저가 붙인 ` (숫자).zip`만 최대 15분 기다리며, 크기와 두 번 연속 파일 상태를 확인한 뒤 해시를 검사한다. 기존 파일·미완료 확장자·다른 SHA·다른 크기는 선택하지 않고 다운로드 원본을 수정·삭제하지 않는다.

```powershell
& {
  $ErrorActionPreference='Stop'
  $eesCommit='MERGED_MAIN_SHA'
  $eesHash='OUTER_ZIP_SHA256'
  $eesBytes=0
  $eesUrl='https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/40975832132/artifacts/12943147290'
  if($eesCommit -cnotmatch '\A[0-9a-f]{40}\z' -or $eesHash -cnotmatch '\A[0-9a-f]{64}\z' -or $eesBytes -le 0 -or $eesUrl -cnotmatch '\Ahttps://github\.com/knadalkim-a11y/team-agent-poc/actions/runs/[0-9]+/artifacts/[0-9]+\z'){throw '병합 후 확정한 배포 값이 필요합니다.'}
  $eesRepo=Join-Path $env:USERPROFILE 'team-agent-poc'
  $eesCfg=Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
  $eesDownloads=Join-Path $env:USERPROFILE 'Downloads'
  $eesManager=Join-Path $eesRepo 'scripts\manage-ees.ps1'
  $eesSince=[DateTime]::UtcNow
  $eesUntil=$eesSince.AddMinutes(15)
  $eesName='\Aees-program-'+$eesCommit+'(?: \([0-9]+\))?\.zip\z'
  $eesZip=$null; $eesPrevious=''
  Start-Process $eesUrl
  while([DateTime]::UtcNow -lt $eesUntil){
    $eesFile=@(Get-ChildItem -LiteralPath $eesDownloads -File | Where-Object {$_.Name -cmatch $eesName -and $_.Length -eq $eesBytes -and $_.LastWriteTimeUtc -ge $eesSince} | Sort-Object LastWriteTimeUtc -Descending)[0]
    $eesStamp=if($eesFile){"$($eesFile.FullName)|$($eesFile.LastWriteTimeUtc.Ticks)"}else{''}
    if($eesStamp -and $eesStamp -ceq $eesPrevious){$eesZip=$eesFile.FullName; break}
    $eesPrevious=$eesStamp
    Start-Sleep -Seconds 2
  }
  if(!$eesZip){throw 'ZIP 다운로드 15분 대기 만료. 적용하지 않았습니다.'}
  if((Get-FileHash -LiteralPath $eesZip -Algorithm SHA256).Hash -ine $eesHash){throw 'ZIP 해시 불일치. 적용하지 않았습니다.'}
  $eesStatus=& $eesManager -Action Status -Config $eesCfg | ConvertFrom-Json
  if($eesStatus.program_valid -ne $true -or $eesStatus.program_incomplete -or $eesStatus.current_commit -cne '42cc7568eb8477013abcf0a042617dd9e3279db2'){throw ('EES before commit={0} valid={1} running={2}' -f $eesStatus.current_commit,$eesStatus.program_valid,$eesStatus.managed_process_running)}
  & $eesManager -Action Update -Config $eesCfg
  foreach($eesRef in @('HEAD','origin/main')){
    $eesActual=& git -C $eesRepo rev-parse $eesRef
    if($LASTEXITCODE -ne 0 -or $eesActual -cne $eesCommit){throw '검토 원본과 달라 적용하지 않았습니다.'}
  }
  & $eesManager -Action Upgrade -Config $eesCfg -Bundle $eesZip -Commit $eesCommit -ArtifactSha256 $eesHash -HealthTimeout 120 -Summary
  Write-Host '적용 뒤 [Work 도구 설정 확인]을 열어 주세요.'
}
```

순서는 **브라우저 열기/완료 ZIP 대기 → 바깥 ZIP 해시 검사 → 현재 설치 상태 확인 → 기존 Update/최종 main 대조 → 기존 Upgrade 사전 검증·Stop·검증 백업·Apply·Start/health**다. API 토큰·사내 Node/npm 빌드·자산 재등록은 필요하지 않다. 다운로드 만료/해시 불일치는 서버 변경 전에 중단한다. Upgrade는 바깥 ZIP·내부 ZIP·manifest·프로그램 원본·시간대와 기존 배포 보호를 다시 검사한다. 종료 이후 실패면 다운로드 블록을 재실행하지 않고 [기존 실패 판단](#internal-pilot-failures-20261012)·[명시적 종료 복구](#source-frontend-stop-recovery-20261013)를 따른다.

이번 Work 도구 출하 파일은 설치 기준 `42cc756`과 같아 `work_tool=update_needed`가 나오지 않는다. 그래도 성공 적용 뒤 관리자가 **왼쪽 하단 설정 → AI 도우미 설정 → [Work 도구 설정 확인]**을 직접 연다. 알려진 원본이면 **[지금 프로그램 원본으로 바꾸기]**에서 유지 항목·코드 변경을 확인해 바꾼다. 이미 `ready`면 그대로 두고, 지원 형태와 다르면 변경 없이 등록 해시 앞 8자리를 전달한다.

전달 결과는 **1~2줄**이다. 첫 줄은 `result=… / stage=… / code=… / running=… / commit=…` 또는 적용 전 중단 문장이다. 성공 뒤 [기존 확인 항목](#source-phase2-local-zip-20261014)에 더해 스킬·도구·모델에서 워크스페이스의 업무 절차와 업무 모드 왕복, 대화 전환·새 대화에서 첫 로딩 후 메뉴·이미 연 패널의 ‘불러오는 중’ 표시가 재등장하지 않는지, 펼침·스크롤·작성 중 값이 유지되는지 확인한다. 두 번째 줄은 `login=OK / chat=OK / work=OK / menu_flash=없음 / helper_chat=OK / work_tool=바꿈`처럼 전달한다. `work_tool`은 `바꿈`, `이미ready`, `지원형태다름:해시8자리` 중 실제 결과 하나를 적고 미확인은 그대로 표시한다. `menu_flash`는 원래 메뉴 노출·메뉴 전체 로딩 재등장 여부다. 처음 고르는 범위의 목록 안에만 잠깐 보이는 `받는 중`은 정상이며, 응답 전 `없음`·`0개`가 보이면 안 된다.

<a id="source-phase2-local-zip-20261014"></a>

## 소스 화면·대화 도우미 2단계 통합 적용 · 2026-10-14

**#86 다음 #87을 병합하고 최종 main CI가 성공한 뒤, 그 main의 프로그램 ZIP 하나를 적용한다.** 최종 전체 main SHA·성공 CI·바깥 Actions ZIP 다운로드 링크·그 바깥 ZIP의 SHA256은 [PR #87의 최종 전달 댓글](https://github.com/knadalkim-a11y/team-agent-poc/pull/87)에서 확정한다. PR head·#86 단독 산출물이나 내부 프로그램 ZIP의 해시를 섞지 않는다. 예상 현재 설치 원본은 사용자가 적용 성공을 보고한 `4e89341a4db453bab16fc91baa0af7884b92fef9`이며, 다르거나 invalid/incomplete이면 Update·Stop 전에 중단한다. 실제 사내 적용은 사용자가 직접 수행하고 결과를 별도로 확인한다.

확정된 **압축을 풀지 않은 바깥 Actions ZIP**을 브라우저로 받은 뒤, 팀원이 사용하지 않는 시간에 기존 운영 계정의 PowerShell에서 아래 한 블록을 실행한다. 기본 경로가 다르면 `$eesRepo`·`$eesCfg`만 기존 값으로 바꾼다. ZIP 경로는 따옴표 없이 입력한다. Git Update는 기존 인증을 사용하며 ZIP 적용에는 GitHub API 토큰이 필요하지 않다. 사내 Node/npm 설치·빌드나 사용자 자산 재등록은 하지 않는다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesCfg = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
    $eesManager = Join-Path $eesRepo 'scripts\manage-ees.ps1'
    $eesCommit = Read-Host '#86·#87 병합·main CI 확인 후 전달받은 전체 40자리 SHA'
    if ($eesCommit -cnotmatch '\A[0-9a-f]{40}\z') { throw '확정한 전체 SHA가 필요합니다.' }
    $eesStatus = & $eesManager -Action Status -Config $eesCfg | ConvertFrom-Json
    Write-Host ('EES before commit={0} valid={1} running={2}' -f $eesStatus.current_commit, $eesStatus.program_valid, $eesStatus.managed_process_running)
    if ($eesStatus.program_valid -ne $true -or $eesStatus.program_incomplete -or
        $eesStatus.current_commit -cne '4e89341a4db453bab16fc91baa0af7884b92fef9') {
        throw '설치 원본/상태가 예상과 다릅니다. before 한 줄로 확인하고 중단합니다.'
    }
    & $eesManager -Action Update -Config $eesCfg
    $eesHead = & git -C $eesRepo rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'HEAD 조회 실패' }
    $eesMain = & git -C $eesRepo rev-parse origin/main
    if ($LASTEXITCODE -ne 0) { throw 'origin/main 조회 실패' }
    if ($eesHead -cne $eesCommit -or $eesMain -cne $eesCommit) {
        throw '검토 원본과 다릅니다. 적용하지 않고 중단합니다.'
    }
    $eesZip = Read-Host '브라우저로 받은 바깥 Actions ZIP의 전체 로컬 파일 경로'
    $eesHash = Read-Host '같은 산출물로 확정된 바깥 ZIP SHA256 전체 64자리'
    if ($eesHash -cnotmatch '\A[0-9a-f]{64}\z') { throw '확정한 SHA256이 필요합니다.' }
    & $eesManager -Action Upgrade -Config $eesCfg -Bundle $eesZip -Commit $eesCommit -ArtifactSha256 $eesHash -HealthTimeout 120 -Summary
}
```

기존 **Status → Update/SHA 대조 → ZIP·manifest·시간대·프로그램 사전 검증 → Stop → 검증 백업/기록 → Apply → Start/health** 순서를 유지한다. 받은 원본 ZIP은 수정·삭제하지 않는다. 검증된 백업과 기록이 없으면 Apply하지 않으며, Stop 이후 실패를 새 ZIP 블록이나 자동 재시도로 덮지 않는다. `stage=process_stop`이면 이번 실패와 wrapper SHA를 보존하는 [기존 명시적 종료 복구](#source-frontend-stop-recovery-20261013), 다른 실패면 [단계별 판단](#internal-pilot-failures-20261012)을 따른다. 정상 적용 뒤 프로그램 복원은 기존 Stop → Restore → Start이며, DB·대화·첨부·개인 키의 과거 복원을 뜻하지 않는다.

성공 뒤 다음 항목을 한 번에 확인한다. 미확인 항목은 `미확인`, 이상이 있으면 `이상`으로 남긴다.

| 항목 | 실제 확인 |
|---|---|
| `login`·`chat`·`work` | 로그인, 기존 대화·첨부, 기존 업무 화면을 열 수 있음 |
| `menu_flash` | 새로고침·기존 대화 주소 직접 열기와 대화 목록·새 대화·업무·관리 화면 왕복·오른쪽 패널 이동 때 원래 메뉴가 먼저 보이지 않음. 관리자 설정 창은 원래 화면 유지 |
| `helper_chat` | 새 절차 안내는 대화 안, 기존 대화는 입력창 바로 위 질문만 표시. 1366×768에서도 입력창을 가리지 않음. 질문/더 묻기는 바로 전송하고 답에 모델 이름 하나만 표시. 기존 글·첨부 보존, 답변 중 질문 비활성화, 사용 불가 시 무전송과 질문 목록 바로 위 안내 |

**전달할 결과는1~2줄만 쓴다.** 적용 전 중단이면 `EES before ...` 또는 오류 문장 한 줄, Upgrade 실행 뒤에는 `result=… / stage=… / code=… / running=… / commit=…` 한 줄이다. 성공 후 두 번째 줄은 `login=OK / chat=OK / work=OK / menu_flash=없음 / helper_chat=OK`처럼 실제 확인 결과를 보낸다. 긴 로그·파일·화면 사진은 요구하지 않는다. 합성 모델·브라우저 검증은 실제 사내 모델의 설명 품질이나 사용자 수락을 대신하지 않는다.

<a id="source-frontend-apply-20261013"></a>

## 소스 프런트엔드 1단계 적용 준비 · 2026-10-13

아래는 완료된1단계 적용에 사용한 원문이다. 2단계 사내 적용 안내는 두 PR 병합 뒤 별도로 확정하며 이 블록을2단계 SHA로 바꿔 실행하지 않는다.

**사용자는 최종 병합 SHA와 해당 main CI 성공·프로그램 ZIP이 확정된 뒤 사내에서 직접 실행한다.** [PR #85](https://github.com/knadalkim-a11y/team-agent-poc/pull/85)에서 최종 병합 SHA와 CI 결과를 확인하고 전달받은 값을 사용한다. PR 검토용 산출물이나 PR head를 아래 main SHA로 넣지 않는다. 현재 사내 `.13`의 예상 설치 원본은 사용자가 #83에서 적용했다고 보고한 `1c6ddaa04f05b2eea02bbf15155b8602f1e4a1a8`이다. 다르면 before 결과에서 중단하고 실제 원본을 확인한다.

이번 `.14`는 고정 Open WebUI0.11.3 소스 프런트엔드를 CI에서 만들고 기존 Python 프로그램 ZIP에 포함하며, 화면 이름은 **EES Workflow**다. 사내 Node/npm 설치·빌드는 없다. `Upgrade -TrialCommit`은 `.14`에서 다운로드·Stop 전에 `ci_frontend_artifact_required / next=use_ci_artifact`로 멈춘다. 아래 CI 자동 다운로드 또는 브라우저 ZIP 경로 하나를 사용하며 TrialCommit으로 바꾸지 않는다.

팀원이 사용하지 않는 시간에 기존 운영 계정 PowerShell에서 실행하고 끝날 때까지 창을 닫지 않는다. 기본 경로가 아니라면 `$eesRepo`·`$eesCfg` 두 줄만 기존 값으로 바꾼다. Update는 Git 인증을 재사용하고 새 토큰을 요구하지 않는다.

**GitHub 토큰이 없으면 자동 다운로드를 먼저 시도하지 않고 [브라우저 ZIP 블록](#source-frontend-local-zip-20261013)을 처음부터 사용한다.** 브라우저 다운로드는 사내에서 사용한 경로이며, GitHub API를 통한 자동 다운로드의 실제 도달 가능성은 아직 미확인이다. 검토자가 성공한 최종 main CI의 바깥 Actions ZIP 링크와 SHA256을 확정해 전달한다.

GitHub Actions 읽기 토큰이 있는 경우 아래 CI 자동 다운로드 블록을 사용할 수 있다. 첫 인증이 필요하면 `GitHub Actions read token (hidden, saved for this Windows user):` 입력창에 해당 토큰을 넣는다. 같은 Windows 사용자에게 암호화해 저장된 토큰은 재사용하며 토큰 값을 채팅·복사 블록·환경변수에 적지 않는다. 인증·API·다운로드·해시 검사는 서버를 멈추기 전에 끝난다.

기본 순서는 **Status → Update/SHA 대조 → CI·산출물·시간대·프로그램 검증 → Stop → 검증 Backup/기록 → Apply → Start/health**다. 뒤늦게 main이 바뀌어도 `-Commit`과 다르면 적용 전에 중단한다. 백업·기록이 실패하면 Apply하지 않고, 실패를 자동 재시도하거나 복구하지 않는다.

**토큰이 있는 경우: CI 자동 다운로드**

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesCfg = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
    $eesManager = Join-Path $eesRepo 'scripts\manage-ees.ps1'
    $eesCommit = Read-Host '검토·병합·main CI 확인 후 전달받은 전체 40자리 SHA'
    if ($eesCommit -cnotmatch '\A[0-9a-f]{40}\z') { throw '확정한 전체 SHA가 필요합니다.' }
    $eesStatus = & $eesManager -Action Status -Config $eesCfg | ConvertFrom-Json
    Write-Host ('EES before commit={0} valid={1} running={2}' -f $eesStatus.current_commit, $eesStatus.program_valid, $eesStatus.managed_process_running)
    if ($eesStatus.program_valid -ne $true -or $eesStatus.program_incomplete -or
        $eesStatus.current_commit -cne '1c6ddaa04f05b2eea02bbf15155b8602f1e4a1a8') {
        throw '설치 원본/상태가 예상과 다릅니다. before 한 줄로 확인하고 중단합니다.'
    }
    & $eesManager -Action Update -Config $eesCfg
    $eesHead = & git -C $eesRepo rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'HEAD 조회 실패' }
    $eesMain = & git -C $eesRepo rev-parse origin/main
    if ($LASTEXITCODE -ne 0) { throw 'origin/main 조회 실패' }
    if ($eesHead -cne $eesCommit -or $eesMain -cne $eesCommit) {
        throw '검토 원본과 다릅니다. 적용하지 않고 중단합니다.'
    }
    & $eesManager -Action Upgrade -Config $eesCfg -Commit $eesCommit -HealthTimeout 120 -Summary
}
```

**직접 타이핑할 결과는1~2줄이다.** 전단 중단이면 `EES before ...` 또는 오류 문장만 보낸다. Upgrade까지 실행했다면 마지막 EES 줄에서 `result / stage / code / running / commit`만 보내고, 성공 후 두 번째 줄은 `login=OK / chat=OK / work=OK / flash=없음 / card=OK`처럼 실제 확인한 상태를 적는다. `card`는 새 업무 절차 안내가 ‘예시 복사 또는 빈 절차’이며 대화에서 초안을 바로 만들지 않는다고 안내하는지다. 새로고침과 기존 `/c/...` 직접 열기에서 깜빡임도 확인한다. 준비 실패 시4초 내 Native 화면이 보이는 것은 숨김 해제 보호이며 새 구조 화면 이전 완료를 뜻하지 않는다.

<a id="source-frontend-local-zip-20261013"></a>

### 토큰이 없으면 처음부터: 브라우저 ZIP

GitHub 토큰이 없으면 이 블록을 처음부터 사용한다. 토큰이 있어 자동 다운로드를 시도했더라도 인증/API/다운로드 단계에서 끝나 서버 Stop을 하지 않았다면 이 경로를 선택할 수 있다. 두 경우 모두 검토자가 **성공한 최종 main CI의 바깥 Actions ZIP 링크와 SHA256**을 확정해 준 뒤 실행한다. 종료·백업·적용·health 실패 뒤 이 블록으로 다시 시작하지 않는다. 압축을 풀지 않은 바깥 ZIP을 브라우저로 받아 전체 로컬 경로를 따옴표 없이 입력한다. 이 경로는 API·토큰 없이 ZIP을 state_root의 이번 작업 폴더에 복사하고 바깥 해시·내부 ZIP·manifest를 검증한 뒤 같은 Stop/Backup/Apply/Start를 실행한다. 받은 원본 ZIP은 수정·삭제하지 않는다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesCfg = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
    $eesManager = Join-Path $eesRepo 'scripts\manage-ees.ps1'
    $eesCommit = Read-Host '검토·병합·main CI 확인 후 전달받은 전체 40자리 SHA'
    if ($eesCommit -cnotmatch '\A[0-9a-f]{40}\z') { throw '확정한 전체 SHA가 필요합니다.' }
    $eesStatus = & $eesManager -Action Status -Config $eesCfg | ConvertFrom-Json
    Write-Host ('EES before commit={0} valid={1} running={2}' -f $eesStatus.current_commit, $eesStatus.program_valid, $eesStatus.managed_process_running)
    if ($eesStatus.program_valid -ne $true -or $eesStatus.program_incomplete -or
        $eesStatus.current_commit -cne '1c6ddaa04f05b2eea02bbf15155b8602f1e4a1a8') {
        throw '설치 원본/상태가 예상과 다릅니다. before 한 줄로 확인하고 중단합니다.'
    }
    & $eesManager -Action Update -Config $eesCfg
    $eesHead = & git -C $eesRepo rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'HEAD 조회 실패' }
    $eesMain = & git -C $eesRepo rev-parse origin/main
    if ($LASTEXITCODE -ne 0) { throw 'origin/main 조회 실패' }
    if ($eesHead -cne $eesCommit -or $eesMain -cne $eesCommit) {
        throw '검토 원본과 다릅니다. 적용하지 않고 중단합니다.'
    }
    $eesZip = Read-Host '브라우저로 받은 바깥 Actions ZIP의 전체 로컬 파일 경로'
    $eesHash = Read-Host '같은 산출물로 확정된 바깥 ZIP SHA256 전체 64자리'
    if ($eesHash -cnotmatch '\A[0-9a-f]{64}\z') { throw '확정한 SHA256이 필요합니다.' }
    & $eesManager -Action Upgrade -Config $eesCfg -Bundle $eesZip -Commit $eesCommit -ArtifactSha256 $eesHash -HealthTimeout 120 -Summary
}
```

<a id="source-frontend-stop-recovery-20261013"></a>

### stage=process_stop일 때만 실행

접속이 돌아오지 않았고 사용자가 복구를 선택했을 때만 실행한다. 그 밖의 단계·원본·상태에서는 블록이 스스로 멈춘다. 실패 뒤 Update·Upgrade·Stop을 먼저 반복하지 않는다. 이 블록은 이번 실패와 registry를 보존하고 동일 wrapper SHA의 기존 복구 도구를 사용한다. 검증된 단일 프로세스의 명시적 강제 종료 뒤 검증 백업·보관 ZIP Apply·Start를 수행한다. CI가 호환 산출물을 이전 SHA에서 재사용한 경우 wrapper SHA와 artifact SHA를 별도로 검사한다. 성공은 `result=ok / backup=verified / running=true`와 로그인·기존 대화 확인으로 판단한다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesCfg = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
    $eesCommit = & git -C $eesRepo rev-parse HEAD
    if ($LASTEXITCODE -ne 0 -or $eesCommit -cnotmatch '\A[0-9a-f]{40}\z') { throw 'HEAD 조회 실패' }
    $eesChanges = & git -C $eesRepo status --porcelain --untracked-files=no
    if ($LASTEXITCODE -ne 0 -or $eesChanges) { throw '로컬 변경을 보존하고 복구를 중단합니다.' }
    $eesConfig = Get-Content -Raw -Encoding UTF8 $eesCfg | ConvertFrom-Json
    $eesFailure = Get-Content -Raw -Encoding UTF8 (Join-Path $eesConfig.state_root 'last-operation.json')
    $eesLast = $eesFailure | ConvertFrom-Json
    if ($eesLast.action -cne 'upgrade' -or $eesLast.failed -isnot [bool] -or
        $eesLast.failed -ne $true -or $eesLast.result.stage -cne 'process_stop' -or
        $eesLast.result.changed -isnot [bool] -or $eesLast.result.changed -ne $false -or
        $eesLast.result.wrapper_commit -cne $eesCommit) {
        throw '이번 종료 실패/원본과 다릅니다. 기록을 보존하고 중단합니다.'
    }
    $eesRegistry = Get-Content -Raw -Encoding UTF8 (Join-Path $eesConfig.state_root 'deployment.json')
    $eesRequest = Join-Path $eesConfig.state_root ('stop-recovery-' + [guid]::NewGuid().ToString('N') + '.json')
    $eesJson = '{"failure":' + $eesFailure + ',"registry":' + $eesRegistry + '}'
    [IO.File]::WriteAllText($eesRequest, $eesJson, [Text.UTF8Encoding]::new($false))
    & $eesConfig.source_python -I -B (Join-Path $eesRepo 'scripts\ees_deploy_stop_recovery.py') `
        --config $eesCfg --request $eesRequest --commit $eesCommit `
        --terminate-recorded-process --health-timeout 120
    if ($LASTEXITCODE -ne 0) { throw '복구 중단: 마지막 EES 결과로 확인합니다.' }
}
```

다른 실패는 [단계별 판단](#internal-pilot-failures-20261012)의 해당 행을 따른다. `.14`의 `artifact_select`·`local_artifact_source`·`download`·`inspect_bundle`·`preflight` 실패는 Stop 이전이다. `backup`·`backup_record` 실패는 서버가 종료됐을 수 있으므로 상태 확인 없이 다른 적용 블록을 실행하지 않는다. `process_stop` 근본원인은 여전히 미확정이며 복구 성공을 원인 해결로 기록하지 않는다.

정상 적용 뒤 이전 프로그램으로 돌아가야 하면 기존 **Stop → Restore → Start**를 사용한다. 현재 `.13`의 정확한 프로그램 파일 inventory와 hash를 검증하고 복원한다. `.14`는 업무 DB/API 저장 형식을 바꾸지 않으며 프로그램 Restore가 DB·대화·개인 PAT·설정의 과거 복원을 뜻하지 않는다. 데이터 자체의 복원은 [별도 데이터 복원 경계](#integrated-work-install-20261002)를 따른다. 검증 결과와 실제 사내 수락은 [1단계 기록](../../evals/v4-ui-20260930.md#source-frontend-phase1-evidence-20261013)에서 구분한다.

<a id="internal-pilot-20261012"></a>

## 확인된 사내 설치본에서 EES Work 적용 · 2026-10-12

> 아래 두 복사 블록과 f0148/7670a1b 기준은 당시 재실행 이력이다. `.14`에는 사용하지 않고 위 [소스 프런트엔드 안내](#source-frontend-apply-20261013)를 따른다. 원문·당시 검증은 보존한다.

**적용 대상은 임시 원본 경로 보완을 포함한 PR #82의 병합 SHA다.** 해당 SHA의 main CI 성공을 확인한 뒤 [#78](https://github.com/knadalkim-a11y/team-agent-poc/issues/78)에 확정한 전체 40자리 값을 아래 적용 블록의 질문에 입력한다. 사용자가 직접 사내 재실행을 진행하며, 적용·로그인·기존 대화의 실제 결과는 별도로 확인한다.

[#78 결정](https://github.com/knadalkim-a11y/team-agent-poc/issues/78#issuecomment-6115636532)에 따른 최초 대상은 PR #81 병합본 `f0148aa0de592df89ab841c7c9e82cd6ca268149`였고, 당시 [main CI](https://github.com/knadalkim-a11y/team-agent-poc/actions/runs/38193958368)는 성공했다. 이 SHA에는 긴 경로 보완이 없으므로 재실행 대상으로 사용하지 않는다. 사내 첫 실행에서 실제 설치 원본은 `7670a1b8f43e122250e0b766bc86986a2abb34ee`(PR #76 병합본), `valid=true / running=true`로 확인됐다. 이전 안내의 3a51 추정과 달라 Update·Stop·Apply 전에 중단됐으며, 새 적용 성공과 웹 접속은 아직 미확인이다.

최초 안내는 사용자 승인으로 아래 적용 블록의 **예상 설치 SHA 한 줄만** 실제 값으로 정정했고 같은 PR #82에 긴 경로 실패 보완을 포함했다. 예상 설치 SHA와 아래 적용·복구 블록 원문은 그대로 유지한다. 사내 clone은 main을 사용하고, PR head가 아닌 #78에서 확정한 병합 SHA를 적용한다. [중단·정정·검증 범위](../../evals/v4-ui-20260930.md#internal-pilot-installed-sha-20261012).

전달은 기존 **Update → Upgrade -TrialCommit** 하나를 사용한다. [09-21 사내 성공](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#integrated-work-beta-20260921)의 `6b58beb3dbad`는 Stop→Backup→Apply와 running=true를 확인했다. [10-01 재배포](../../evals/v4-ui-20260930.md#v4-stop-timeout-20261001)는 준비·해시 검증 뒤 process_stop에서 멈췄다. 이 경로가 현재 새 원본에서도 사내 성공했다고 확대하지 않는다. TrialCommit 자체는 CI를 조회하지 않으므로 실행 전에 검토자가 정확한 병합 SHA와 CI 성공을 확정해야 한다. 기본 Upgrade 산출물 경로·수동 ZIP을 섞지 않는다.

기존 등록 계정의 PowerShell과 clone을 사용한다. 별도 경로/설정으로 운영했다면 `$eesRepo`, `$eesCfg`만 기존 값으로 맞춘다. 아래 한 블록은 **Status → Update/원본 대조 → 등록 Python 시간대·원본/묶음 사전 확인 → Stop → 검증 백업 → Apply → Start/health**를 묶는다. Status는 프로세스 신원·프로그램 파일 확인이며 접속 health와 다르다. 예상 설치 원본 불일치·invalid·incomplete는 서버 변경 전에 중단한다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesCfg = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
    $eesManager = Join-Path $eesRepo 'scripts\manage-ees.ps1'
    $eesCommit = Read-Host '준비 PR 병합·CI 확인 후 전달받은 main 전체 40자리 SHA'
    if ($eesCommit -cnotmatch '\A[0-9a-f]{40}\z') { throw '확정한 전체 SHA가 필요합니다.' }
    $eesStatus = & $eesManager -Action Status -Config $eesCfg | ConvertFrom-Json
    Write-Host ('EES before commit={0} valid={1} running={2}' -f $eesStatus.current_commit, $eesStatus.program_valid, $eesStatus.managed_process_running)
    if ($eesStatus.program_valid -ne $true -or $eesStatus.program_incomplete -or
        $eesStatus.current_commit -cne '7670a1b8f43e122250e0b766bc86986a2abb34ee') {
        throw '설치 원본/상태가 예상과 다릅니다. before 한 줄로 확인하고 중단합니다.'
    }
    & $eesManager -Action Update -Config $eesCfg
    $eesHead = & git -C $eesRepo rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'HEAD 조회 실패' }
    $eesMain = & git -C $eesRepo rev-parse origin/main
    if ($LASTEXITCODE -ne 0) { throw 'origin/main 조회 실패' }
    if ($eesHead -cne $eesCommit -or $eesMain -cne $eesCommit) {
        throw '검토 원본과 다릅니다. 적용하지 않고 중단합니다.'
    }
    # Upgrade가 시간대/캐시 검사 뒤 Stop → Backup → Apply → Start를 수행합니다.
    & $eesManager -Action Upgrade -Config $eesCfg -TrialCommit $eesCommit -HealthTimeout 120 -Summary
}
```

등록 `source_python`으로 `ZoneInfo('Asia/Seoul')`을 격리 실행해 Windows 시간대 자료를 확인한다. 누락·10초 초과·검사 실패는 `preflight/timezone_*`로 **Stop 이전**에 끝난다. 현재 Python·호환 의존성·Windows CA·DATA_DIR·키·주소·프록시는 재사용하며, 자동 설치/새 환경을 만들지 않는다. 공식 wheel 캐시는 크기와 고정 SHA256을 매번 검사한다. 손상은 `upstream_cache_mismatch`로 종료 전에 차단하고 손상 파일을 덮어쓰거나 다시 내려받아 증거를 지우지 않는다. [검사와 Windows 적용/Restore 근거](../../evals/v4-ui-20260930.md#internal-pilot-prep-20261012).

Stop 완료 뒤 백업은 DATA_DIR 전체(업무 DB와 WAL·첨부 포함)·키·설정을 사내에 보관하고 해시·원본 불변·복사 `webui.db`의 SQLite quick_check를 확인한다. 업무 DB의 논리 정합성 전체를 검사했다고 해석하지 않는다. 백업과 기록이 모두 성공해야 Apply로 넘어간다. 성공은 마지막 `action=upgrade result=ok stage=complete running=true`, 전달한 `commit`과 ees.13 버전, 실제 로그인으로 확인한다. 현재 경로는 ApplyDemo를 호출하지 않는다(`registration=not_applicable reason=demo_registration_retired`). Work 도구와 권한 준비는 아래 화면 절차로 진행한다.

<a id="internal-pilot-failures-20261012"></a>

### 실패한 단계에서 고를 다음 행동

PR #82의 병합본은 임시 원본 worktree만 clone 부모의 고유 `ees-…` 폴더로 분리한다. Windows 파일 경로는 UTF-16 기준260자 미만, 생성 디렉터리는248자 이하인지 생성 전과 실제 생성 후 검사하며 초과하면 `trial_build / trial_source_path_too_long`으로 Stop 전에 끝낸다. 링크/reparse·네트워크 경로·원본 바이트 검사는 유지한다. ZIP·공식 wheel 캐시·실패 기록은 기존 state_root에 남고 설치·DATA_DIR·키·Windows 정책은 바꾸지 않는다. 정리는 이번 호출의 고유 worktree만 대상으로 하며 정리도 실패하면 원래 오류와 `cleanup_failed=true`를 사내 결과에 보존한다. 경로 초과로 중단되면 해당 결과를 확인하며 임의 이동·정책 변경·반복 적용으로 넘기지 않는다.

최종 줄의 `stage/code`(프로세스 오류는 `operation/reason`도 표시)만 짧게 전달한다. 원래 실패/상세 로그·ZIP·등록 상태는 사내에 보존한다. 09-10·10-01 종료 실패의 근본원인은 **미확정**이며, 명시 복구 성공이 원인 해결을 뜻하지 않는다.

| stage / code 또는 reason | 다음 행동 |
|---|---|
| `trial_source` / `checkout_changed`, `trial_main_mismatch`, `local_changes` | 적용 전 중단. 검토 SHA·HEAD·origin/main·로컬 수정을 확인한다. 강제 reset하지 않는다. |
| `preflight` / `timezone_data_unavailable`, `timezone_check_timeout`, `timezone_check_failed` | 서버 종료 전 중단. 등록 Python의 시간대 자료/실행 가능 여부를 확인한다. 같은 명령 반복·의존성 전체 재설치를 하지 않는다. |
| `prepare_bundle`, `upstream_download`, `trial_build`, `inspect_bundle` / `upstream_cache_mismatch` 등 | 서버 종료 전 중단. 해당 원본/다운로드/해시 문제만 확인한다. 손상 캐시·실패 기록을 보존하고 TLS 해제·캐시 전체 삭제를 하지 않는다. |
| `process_stop` / `stop_timeout` 또는 `operation_failed` | Upgrade·Stop을 반복하지 않는다. 아래 **새 종료 실패 복구 경로**를 사용한다. 아직 백업/적용 전이다. |
| `backup`, `backup_record` / 실패 code | 적용 전 중단. 백업 실패와 선택된 기존 프로그램·미완료 상태를 확인한다. 기존 프로그램이 유효하고 완전히 종료됐으며 미완료 적용이 없을 때만 기존 Start 한 번으로 서비스를 복구한다. |
| `apply` / `program_rename_blocked` 등 | 보관 ZIP·pending을 보존한다. `next=manual_promote`인 정확한 promote 상태만 [기존 Resume](#ees-wrapper-manual-resume)를 따른다. 그 밖에는 [미완료 Apply/Restore](#ees-wrapper-restore)로 판단하고 폴더를 임의 이동하지 않는다. |
| `process_start`, `health_check`, `process_record` / 실패 code | Start/Upgrade를 반복하지 않는다. `Status -Summary`와 사내 보존 기록으로 실행 중/기동 불확실/미완료를 먼저 구분한 뒤 Stop·프로그램 Restore 필요 여부를 정한다. health 실패만으로 서버 종료를 단정하지 않는다. |

<a id="internal-pilot-stop-recovery-20261012"></a>

**새 종료 실패 복구 경로:** 09-10·10-01 모두 종료 실패 뒤 서버가 접속을 받지 않았다. 이번 적용에서도 같은 상황이 생겼을 때 **사용자가 복구 실행을 선택한 경우에만** 아래 두 번째 블록을 사용한다. 첫 적용 블록과 같은 clone·설정으로 실행하며 Update·Upgrade·Stop을 먼저 반복하지 않는다. Status는 읽기 전용이므로 한 번 확인할 수 있다. 정상 접속으로 돌아왔거나 실패 단계가 다르면 이 블록을 실행하지 않는다.

현재 clone의 변경 없는 HEAD와 **이번 실패의 wrapper_commit**이 같고, upgrade·failed=true·process_stop·changed=false일 때만 failure/registry 요청을 UTF-8로 보존한다. 원래 실패·registry·ZIP은 사내에 남긴다. 복구 도구가 잠금 아래 현재 registry·프로그램·환경·보관 ZIP·빈 포트와 PID/실행 파일/생성 시각·단일 venv 부모/자식을 다시 검사하며, 불일치나 포트가 회복된 상태면 강제 종료 전에 멈춘다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesCfg = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
    $eesCommit = & git -C $eesRepo rev-parse HEAD
    if ($LASTEXITCODE -ne 0 -or $eesCommit -cnotmatch '\A[0-9a-f]{40}\z') { throw 'HEAD 조회 실패' }
    $eesChanges = & git -C $eesRepo status --porcelain --untracked-files=no
    if ($LASTEXITCODE -ne 0 -or $eesChanges) { throw '로컬 변경을 보존하고 복구를 중단합니다.' }
    $eesConfig = Get-Content -Raw -Encoding UTF8 $eesCfg | ConvertFrom-Json
    $eesFailure = Get-Content -Raw -Encoding UTF8 (Join-Path $eesConfig.state_root 'last-operation.json')
    $eesLast = $eesFailure | ConvertFrom-Json
    if ($eesLast.action -cne 'upgrade' -or $eesLast.failed -isnot [bool] -or
        $eesLast.failed -ne $true -or $eesLast.result.stage -cne 'process_stop' -or
        $eesLast.result.changed -isnot [bool] -or $eesLast.result.changed -ne $false -or
        $eesLast.result.wrapper_commit -cne $eesCommit) {
        throw '이번 종료 실패/원본과 다릅니다. 기록을 보존하고 중단합니다.'
    }
    $eesRegistry = Get-Content -Raw -Encoding UTF8 (Join-Path $eesConfig.state_root 'deployment.json')
    $eesRequest = Join-Path $eesConfig.state_root ('stop-recovery-' + [guid]::NewGuid().ToString('N') + '.json')
    $eesJson = '{"failure":' + $eesFailure + ',"registry":' + $eesRegistry + '}'
    [IO.File]::WriteAllText($eesRequest, $eesJson, [Text.UTF8Encoding]::new($false))
    & $eesConfig.source_python -I -B (Join-Path $eesRepo 'scripts\ees_deploy_stop_recovery.py') `
        --config $eesCfg --request $eesRequest --commit $eesCommit `
        --terminate-recorded-process --health-timeout 120
    if ($LASTEXITCODE -ne 0) { throw '복구 중단: 마지막 EES 결과로 확인합니다.' }
}
```

이 블록에는 검증된 단일 서버의 명시적 강제 종료가 포함된다. 도구는 종료 뒤 검증 백업→보관 ZIP Apply→Start/health를 진행한다. 성공 기준은 `action=recover_stop result=ok backup=verified running=true`와 화면 확인이다. 실패하면 마지막 `stage/code`만 전달하고 요청 파일·ZIP을 바꾸어 반복하지 않는다. 블록을 실행하면 `last-operation.json`이 복구 결과로 바뀌므로 이후 판단에는 방금 보존한 요청도 유지한다. 09-10/10-01의 과거 요청·SHA를 재사용하지 않는다. [기존 복구의 보호 조건과 이력](#ees-stop-recovery).

### 프로그램 Restore와 업무 DB 복원

정상 적용을 마친 뒤 프로그램만 되돌릴 때는 기존 **Stop → Restore → Start**를 사용한다. 미완료 적용이면 위 표의 pending 경로를 먼저 따른다. Restore는 직전 프로그램 파일을 복원하며 DB·개인 PAT·대화·설정·관리 자산을 과거로 돌리지 않는다.

과거 버전 왕복 시험의 3a51 ees.12는 이전 catalog/cases를 읽고 ees.13이 추가한 `work_*` 테이블은 읽지 않는다. 프로그램 Restore 뒤에도 새 테이블/자료는 그대로 남는다. 따라서 이전 기록을 다시 읽는 것과 **ees.13에서 새로 만든 절차/회차를 ees.12에서 이어가기**는 다르며 후자는 지원하지 않는다. 이 시험은 해당 버전 경계와 기존 자료·키·프로그램 바이트 보존을 검사한 것이며, 현재 예상 설치 SHA 7670a1b를 ees.12로 뜻하지 않는다. 이 왕복 시험은 사내 설치본이 ees.14가 된 뒤 2026-11-18에 삭제했다([기록](../../evals/no-run-mode-20261102.md#restore-tests-removed-20261118)).

프로그램 문제만이면 DB 백업 복원을 함께 하지 않는다. DB 자체가 손상됐거나 적용 전 시점으로 자료까지 되돌리기로 정한 경우에만 별도 데이터 복원을 판단한다. 모든 쓰기 프로세스를 멈추고 적용 후 자료도 보존한 뒤, 같은 시점의 업무 DB·WAL·Native DB·첨부·키·설정 묶음을 사용해야 한다. 새 회차/대화가 사라질 수 있으므로 현재 프로그램 Restore에 자동 연결하지 않는다. [자료 복구의 기존 경계](#integrated-work-install-20261002)를 따른다.

<a id="internal-pilot-checks-20261012"></a>

### 적용 후 확인 5개

#74~#76·#80의 사내 확인을 아래 한 목록으로 모은다. 관리자가 준비한 뒤 **관리자가 아닌 팀원 1명**이 5번을 끝내야 첫 적용 목표가 완료된다. 사용 방법은 [실제 업무 1건 안내](07-team-quickstart.md#first-work-20261012)를 따른다.

1. **설치와 기존 자료:** Start health 성공·예정 commit/ees.13, 기존 계정 로그인과 대화·첨부 접근을 확인한다.
2. **관리자 준비와 권한:** Work 도구 설정 확인/등록, 기반 모델·읽기 기능·Work 도구의 팀원 사용 권한, EES 참여·실행 범위를 확인한다. 관리자 스킬 메뉴 왕복과 설정 창 닫기, 팀원에게 허용된 메뉴만 표시되는지도 본다. 스킬 내용은 바꾸지 않는다.
3. **읽기 도구와 도움말:** 이미 연결된 정보 읽기 기능 하나를 초안 저장→확인 요청→담당 확인까지 마친다. 같은 화면의 도움말 질문을 대화로 보내 실제 AI 답변·근거를 확인한다.
4. **절차 작성과 게시**에서 [첫 등록 안내](07-team-quickstart.md#first-procedure-20261117)를 따라 이름과 첫 작업을 입력하고 저장한다. 미게시 목록에서 다시 열어 읽기 → AI 초안 → 사람 확인으로 작성·게시한다. 횡전개 예시는 구성만 확인하고 운영 실행하지 않는다.
5. **팀원 실제 완료:** 팀원이 본인 계정/개인 연결로 새 진행 건을 열어 실제 읽기→AI 초안 검토→사람 확인→진행 건 종료까지 마친다. 업무 내용은 사내에서 고른다.

결과는 `1 OK / 2 OK / 3 실패: 화면 문구 / 4 미실행 / 5 미실행`처럼 **한 줄**이면 된다. 전체 로그·화면 사진·파일·PAT·업무 내용은 전달하지 않는다. 사내 결과에서 나온 결함을 먼저 처리하고, 적용 성공과 5번 완료 뒤 C18 PR2를 최신 main에서 시작한다. #79·#77도 그 전에는 착수하지 않는다.

## 30초 구조 요약

Git에서는 공식 배포 자산을 하나의 Agent Package로 관리합니다. 팀원이 WebUI에서 만들고 공유하는 개인·팀 자산과의 경계는 [README의 원본과 배포본](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/README.md#원본과-배포본)을 따릅니다. Open WebUI Skill 하나가 패키지 전체를 실행할 수 없으므로, 공식 패키지를 배포할 때 **지침**과 **실행 기능**이 서로 다른 위치에 놓입니다.

```mermaid
flowchart TB
    Pack["Git의 공식 Agent Package<br/>관리 단위는 하나"]
    Skill["Open WebUI Skill<br/>SKILL.md 지침"]
    Tool["실행 Tool<br/>내장 또는 외부"]
    Assistant["EES 통합 Assistant"]
    User["사용자"]

    Pack --> Skill --> Assistant
    Pack --> Tool --> Assistant
    User --> Assistant
```

사용자는 여전히 `EES 통합 Assistant` 하나만 선택합니다. Skill과 Tool을 함께 연결하는 구조에서 Skill은 **무엇을 언제 어떻게 할지** 알려주고 Tool은 **실제로 실행**합니다. 이 구조 설명이 모든 외부 Tool의 연결 완료를 의미하지는 않습니다.

### GitHub PR 읽기 흐름

[GitHub 읽기 Tool](06-github-read-tool.md)을 등록한 뒤의 흐름입니다. 작은 PR 읽기는 별도 Skill 없이 조건부 Prompt와 함수 설명을 사용합니다. 준비·실제 반영 여부는 STATUS를 따릅니다.

```mermaid
sequenceDiagram
    participant U as 사용자
    participant A as EES Assistant
    participant T as GitHub Tool
    participant G as 사내 GitHub
    U->>A: 저장소의 열린 PR 조회
    A->>T: github_list_pull_requests
    T->>G: 개인 인증과 고정 GET
    G-->>T: PR 한 페이지
    T-->>A: 범위·원문·페이지 정보
    A-->>U: 목록 표와 다음 행동
    U->>A: PR 본문 요약
    A->>T: github_get_pull_request
    T->>G: 지정 PR 읽기
    G-->>T: PR 본문
    T-->>A: 본문·잘림·원문
    A-->>U: 근거 있는 요약
```

`EES 통합 Assistant`는 새로운 물리 모델이 아니라, 승인된 기반 모델에 공통 지침·Skill·Knowledge·허용 Tool을 묶는 Open WebUI Workspace Model입니다.

<a id="assistant-resource-access"></a>

## Assistant 연결과 팀 사용 권한

Open WebUI **0.11.3은 Assistant 연결과 각 자산의 사용 권한을 별도로 검사**합니다. 모델에 Tool/Skill을 선택해도 그 모델을 사용하는 모든 사람에게 해당 자산의 읽기 권한이 자동 부여되지는 않습니다. 권한 없는 Tool은 사용자 목록·실행 준비에서 제외되고, 권한 없는 Skill은 모델 문맥에서 제외되며 `view_skill`에서도 읽기 권한을 확인합니다. 관리자의 기존 정상 동작만으로 일반 사용자 권한을 판단하지 않습니다.

현재는 사용자 선택에 따라 **기존 Skill·Tool·모델을 모두 Public으로 설정한 상태**로 운영합니다. 당분간 팀원만 사용하는 환경을 전제로 그룹별 설정은 후속으로 미룹니다. [사용자 보고](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#team-public-resource-sharing)는 공개 설정 변경 범위이며, Read/Write 세부 값·Knowledge 공개 여부·일반 사용자 조회 성공까지 확인한 것은 아닙니다. 자산 공유 설정은 Windows의 Public 네트워크 프로필과 구분합니다.

아래 **같은 그룹에 필요한 자산의 읽기 권한을 부여**하는 절차는 사용 대상이 넓어지거나 자산별 제한이 필요할 때 사용할 후속 안내입니다. 현재 사용을 위해 그룹 설정을 다시 요구하지 않습니다.

1. 관리자 패널 → Users → Groups에서 대상 그룹을 만들거나 기존 팀 그룹을 사용하고 일반 사용자 계정을 구성원으로 넣습니다.
2. 각 자산의 **Access / 접근 → Add Access / 접근 권한 추가**에서 같은 그룹에 **Read / 읽기**를 부여하고 저장합니다. 기존에 필요한 권한이 있으면 삭제하거나 다시 부여하지 않습니다.

| 대상 | 파일럿 그룹에 맞출 권한·범위 |
|---|---|
| EES 통합 Assistant | 읽기 — 모델 선택·사용 |
| 실제 기반 Chat 모델 | 읽기 — 기존 [기반 모델 권한](troubleshooting.md#user-model-not-found)을 유지하고 새 팀원 범위에 맞춤 |
| 연결한 Skill 3개 | 읽기 — 정책 근거·장애 분석·Confluence 조회 지침. 활성 상태와 기존 연결 유지 |
| 공개할 읽기 Tool | 읽기/사용 — EES Confluence Read·EES Jira Read·EES GitHub Read 중 파일럿에 포함할 항목 |
| 조회에 쓰는 Knowledge | 읽기 — 현재 합성 정책 자료 등 파일럿 범위의 자료 |

3. 팀원은 화면을 새로고침하고 새 대화에서 Assistant를 선택합니다. 관리자가 연결한 기능 중 권한 있는 항목을 사용할 수 있도록 준비하는 것이며 팀원에게 같은 연결 작업을 반복시키지 않습니다. 미확인 일반 사용자 흐름 하나에서 필요한 지침·조회·원문이 동작하는지 확인하고, 기존 관리자 개인 PAT/저장·모델 복구 시험은 반복하지 않습니다.

새 팀원은 **그룹 구성원 추가**로 이미 그룹에 공유한 자산 권한을 받습니다. **새 Tool/Skill을 붙일 때는 그 자산에도 그룹 읽기 권한을 한 번 설정**해야 하며 모델 연결이 권한을 자동 동기화하지는 않습니다. 다른 사용자/그룹·공개 권한으로 이미 받은 접근은 별도이므로 그룹에서 제외하는 것만으로 모든 권한이 제거됐다고 판단하지 않습니다.

여기서 읽기/사용은 **그룹 Permissions의 Tools Access·Skills Access(Workspace 작성·관리)나 자산 Write 권한과 다릅니다**. 연결된 Tool/Skill을 사용하기 위해 작성·관리 스위치를 켤 필요는 없습니다. 기존 Tool 사용과 본인 UserValves/PAT 입력에는 Tool 읽기 권한을 사용하며 코드 수정 권한을 함께 주지 않습니다. 그룹 공유는 Tool 사용 권한을 제공하고, 실제 Confluence/Jira/GitHub 조회는 각자의 PAT와 원 시스템 권한으로 제한합니다. Skill을 팀원이 작성·공유하는 기능은 그 업무를 제공할 때 별도 생성/공유 권한으로 설정합니다.

근거: [v0.11.3 Tool 로더](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/utils/tools.py), [Tool 개인 설정 라우터](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/routers/tools.py), [Skill 목록 검사](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/models/skills.py), [모델 Skill 연결 처리](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/utils/middleware.py), [공식 Skill 접근 설명](https://docs.openwebui.com/features/workspace/skills/#access-control), [그룹 기반 권한](https://docs.openwebui.com/features/authentication-access/rbac/). 실제 적용 판정은 [확인 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#assistant-resource-access-followup)을 따릅니다.

<a id="rich-ui"></a>

## 되묻기와 Rich UI 선택 기준

현재 조회 결과는 **Tool의 JSON → Assistant의 일반 문장·표·원문 링크**로 제공합니다. 초기 기능 확인용 Confluence·Jira·GitHub의 Rich UI와 합성 HTML 예제는 제거하며, 등록본의 갱신 절차는 [Tool·Prompt 갱신](#plain-output-update), 현재 적용 보고는 [STATUS](../STATUS.md)에서 관리합니다. 과거 채팅과 화면 검증 증거는 보존합니다.

향후 화면은 [실행 계획](../STATUS.md#delivery-plan)의 실제 업무 흐름을 고른 뒤 하나씩 설계합니다. 기존 카드의 전체 디자인 튜닝이나 새 UI 공통 기반을 이번 제거 작업에 붙이지 않습니다. 이름·로고와 대화 시작 예시는 조회 결과 Rich UI와 별도입니다.

| 상황 | 우선 사용할 방식 |
|---|---|
| 검색어·대상 등이 모호하거나 후보 중 하나를 골라야 함 | 기본 `ask_user`로 필요한 조건만 확인; 사용할 수 없으면 일반 대화로 질문 |
| 정해진 여러 값을 한 번 입력 | 기존 프롬프트 변수 입력 화면으로 충족되는지 먼저 확인 |
| 조회 결과·근거·소수의 결과 링크 | 일반 문장·목록·표·Markdown 링크 |
| 받은 결과를 반복해서 필터링·펼치기·비교할 실제 수요가 확인됨 | 그 업무에 필요한 Rich UI를 별도 구현·검증할 후보로 검토 |

`ask_user`는 [Open WebUI 0.11.3 내장 Tool](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/utils/tools.py)입니다. Native 호출·내장 Tool·User Input 설정과 모델의 실제 호출 여부를 해당 환경에서 확인합니다. 알려진 조건을 다시 입력시키거나 동일한 질문용 Tool을 새로 만들지 않습니다.

향후 Rich UI를 구현할 때도 지킬 경계:

- 업무 Tool의 조회·입력·사용자별 권한 검사를 유지하고, 화면과 모델의 설명에 같은 조회 데이터를 제공합니다. HTML을 반환했다는 이유로 모델이 화면 내용을 읽을 수 있다고 가정하지 않습니다. 반환 방식은 [공식 Rich UI 안내](https://docs.openwebui.com/features/extensibility/plugin/development/rich-ui/)와 해당 버전에서 확인합니다.
- 외부 자료는 실행 가능한 HTML로 삽입하지 않습니다. iframe에 PAT를 넣거나 원 시스템 API를 직접 호출시키지 않습니다. 추가 검색·본문 조회는 업무 Tool과 사용자별 권한 검사를 거칩니다.
- 버튼의 입력 초안 생성·추가 조회·전송은 각각 실제 구현된 동작만 안내합니다. 저장된 채팅의 결과를 항상 최신이라고 설명하지 않습니다.

코드 위치는 [AGENTS의 구현 규칙](../../AGENTS.md#3-구현-위치와-과설계-방지)을 따릅니다. 기능별 API 코드는 원 시스템에 요청하는 클라이언트 코드입니다. 원 시스템 서버 구현을 이 저장소에 가져오지 않으며, 둘 이상의 실제 기능에서 같은 코드의 반복 수정이 생기면 공통화를 검토합니다.

<a id="legacy-ui-design"></a>

### 레거시 업무 화면의 설계 기준

2026-09-09 사용자 합의: **자주 쓰는 업무 화면을 준비하고, 대화·대상·업무 조건에 맞춰 내용과 검토된 화면 부품을 바꾸는 방식**을 기본으로 합니다. 사람과 AI가 같은 작성 화면을 함께 편집하며, 다음 절차로 업무별 화면을 하나씩 완성합니다.

1. **업무 선택 → 클릭 가능한 목업 → 사용자 확인 → 실제 기능 연결 → 업무 흐름 검증** 순서로 진행합니다. 목업은 합성 데이터로 직접 입력·수정, AI 작성·수정의 모의 반영, 발행 전/완료 상태를 보여주고 실제 업무를 실행하지 않습니다. 이번 합의는 개발 방식에 대한 결정이며 개별 목업의 승인이나 EMS 실행 권한을 뜻하지 않습니다.
2. 준비된 업무 화면을 기본으로 설비·기간·작업 종류에 따른 값과 필요한 입력 영역·관련 이력·비교 부품을 바꿉니다. 필수 항목과 발행 동작은 업무 규칙으로 정합니다. 매번 자유 생성하는 화면은 일회성 설명·분석·시각화 후보로 두며 실제 업무 실행 경로와 구분합니다. 같은 화면의 허용된 값·구성 변경마다 디자인 승인을 반복하지 않습니다.
3. 사용자는 직접 입력·선택·수정하거나 채팅으로 AI에게 작성·수정을 요청할 수 있습니다. AI는 화면의 최신 입력값을 기준으로 요청한 부분을 수정하고, 같은 작성 화면을 갱신합니다. AI가 바꾼 항목을 표시하며 처리 중 생긴 사용자 수정을 조용히 덮어쓰지 않습니다. 최신 상태 전달·변경 반영은 구현할 기능이고 기존 Rich UI의 자동 동작으로 가정하지 않습니다.
4. WO 발행 같은 상태 변경은 **AI의 초안 준비와 사용자의 최종 실행을 분리**합니다. “WO 발행해줘”는 우선 작성·확인 화면을 준비하는 요청으로 처리합니다. 사용자가 최종 버튼으로 확인한 내용만 서버가 검증·실행하며 자연어 Tool 호출만으로 이 단계를 건너뛰지 못하게 합니다. 실행 전 내용·대상이 바뀌면 다시 확인하고, 중복 클릭·재시도에 따른 중복 발행 방지와 결과 불명 시 실제 생성 여부 확인을 포함합니다. 성공은 EMS가 반환한 실제 결과·WO 번호로 표시합니다.
5. 공식 Open WebUI 패키지와 기존 래퍼의 관리 방식을 유지합니다. 초기 화면은 작은 HTML/CSS/JavaScript와 기존 Python 업무 연결 코드로 만들고, 실제 반복 수정이 생길 때 공통 부품으로 묶습니다. 복잡한 화면 상태·재사용 필요가 확인될 때만 추가 프레임워크나 빌드 구성을 검토합니다. 브라우저 입력을 인증된 서버 동작으로 전달하는 경로는 해당 Open WebUI 버전에서 구현·검증합니다.
6. 실제 발행은 기존 EMS 업무 서비스·규칙을 재사용합니다. WO 발행은 대표 설계 예시이며 EMS API 유무·필수 항목·서버 로직의 재사용 가능성은 아직 미확인입니다. API가 없다면 필요한 호출 통로를 EMS 쪽에 추가하는 범위를 별도로 정합니다. 현재 읽기 전용 Tool·정책은 유지하고, 향후 허용된 업무 쓰기를 도입할 때 해당 기능의 권한·실행 범위와 검증 기준을 함께 정합니다.

상세 필드·화면 구성은 실제 업무 요구를 확인한 뒤 목업에서 합의합니다. 구현·사용성 검증 완료와 설계 방향 합의를 구분하며 [설계 검토 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#legacy-ui-design)을 따릅니다.

<a id="wo-mockup"></a>

### WO 시연 목업

사용자가 정한 순서는 **시연용 목업 → 시연 피드백 → 운영용 목업 → 실제 EMS 구현**입니다. 기존 Open WebUI 대화창과 우측 WO 패널의 초기 시연은 사내에서 동작한다는 사용자 보고를 받았습니다. v0.1.3의 업무 패널 열기/닫기와 기능 정상 동작도 사용자 보고로 확인했습니다. 이후 설비 조회 결과의 `panel.error.code=panel_error` 보고를 받았습니다. v0.1.5는 패널 실행 예외의 짧은 진단값과 첫 화면 생성 실패 후 재시도를 보완했으며, 갱신 안내 후 패널이 표시된다는 사용자 보고를 받았습니다. 실제 최초 예외 원인·장기 재발 여부는 아직 미확정입니다. 후속 v0.1.6은 크기 조절 바의 마우스 클릭·드래그 테두리를 숨기고 키보드 포커스 표시를 유지합니다. 실제 업무 항목·권한 세분화는 후속으로 둡니다. 첫 [단독 HTML 목업](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/skills/ems-work-order/references/wo-mockup.html)은 화면 배치 참고로 보존하며, WebUI에는 기존 **EES WO Demo** Tool 한 개를 계속 사용합니다.

- 채팅으로 WO 작성을 요청하면 AI가 설비를 찾고 대화 내용을 바탕으로 **설비·작업 제목·작업 구분·우선순위·증상 및 요청 내용**을 채워 첫 초안을 보여줍니다. 후보가 여러 개일 때만 설비를 선택하게 합니다. 화면에서 설비를 직접 클릭한 경우에는 “선택한 설비로 초안을 작성해줘”라고 이어서 요청하며, 선택만으로 AI가 자동 호출되지는 않습니다.
- 화면에서 직접 입력하거나 기존 채팅으로 AI에게 수정 요청을 할 수 있습니다. `wo_demo_view`가 현재 화면과 변경 번호를 읽고 `wo_demo_update`가 요청한 항목만 바꿉니다. 그사이 사용자 입력이 바뀌면 이전 변경 번호의 수정을 거부하고 최신 값을 다시 읽도록 합니다. AI가 만든 초안도 사람이 확인·수정한 뒤 최종 버튼으로 결정합니다.
- 설비 검색 조건은 **법인 → 사업장 → SHOP → LINE → PROCESS**입니다. 샘플 32개 설비를 사용하며 한국/헝가리/미국 법인, 천안/울산/헝가리 사업장/미국 사업장, 전극/조립 SHOP과 각 1·2라인, 전극의 믹싱·코팅 및 조립의 권취·조립 공정을 제공합니다. 실제 EMS 조회 결과나 확정 스키마가 아닙니다.
- `ems_demo_find_equipment`를 대화에서 호출하면 우측에 **설비 조회 패널**을 열고 요청한 검색 조건과 샘플 결과를 보여줍니다. 화면에서 필터를 바꾸고 설비를 선택해 정보를 확인할 수 있으며, 설비 조회만으로 WO 작성 폼을 열거나 기존 초안 대상을 바꾸지 않습니다. 내부 공통 조회 함수는 화면 없이도 재사용하며 현재 EES WO Demo 등록 항목 하나에 포함합니다. 사용자는 설비 조회가 여러 업무의 공통 도구가 될 것이므로 독립 등록·관리가 유리하다고 보되, 이번 시연은 적용 편의를 위해 한 항목으로 유지하기로 했습니다. 운영용 설계에서는 설비 조회를 공통 Tool로 별도 등록하는 방향으로 분리합니다. 현재는 공통 샘플 목록·조회 함수를 WO에서도 재사용합니다.
- 넓은 화면에서는 대화와 패널 사이 경계선을 끌어 너비를 바꿉니다. 경계선에 키보드 초점을 두고 좌우 방향키로 조절하거나 Home/End로 허용 범위의 양 끝을 선택할 수 있습니다. 같은 대화에서는 너비를 기억하며 좁은 화면의 패널 방식은 유지합니다.
- 사용자가 작성 내용을 확인하고 최종 버튼을 누르면 샘플 WO 결과만 표시합니다. AI에게 실제 발행 기능을 제공하지 않으며 EMS 조회·발행·저장도 하지 않습니다.
- 해당 대화에서 패널을 처음 연 뒤에는 채팅 오른쪽 위 **‘제어’ 옆의 업무 패널 아이콘**으로 AI 호출 없이 접고 펼칩니다. 마우스를 올리면 ‘업무 패널 열기/닫기’ 안내가 보입니다. 같은 브라우저 탭에서 다른 대화로 이동했다 돌아오면 그 대화의 검색 조건·선택 설비·WO 내용·확인/완료 상태·너비와 열림/닫힘 상태를 복원합니다. 처음 방문한 다른 대화에 이전 대화의 패널을 표시하지 않습니다.
- 작성 내용은 현재 브라우저 탭의 메모리에만 있습니다. 새로고침·탭 종료·로그아웃에서는 초기화하며 영구 저장 기능은 아닙니다. 처음 패널을 열지 않은 대화에서는 제안 질문이나 설비 조회 요청으로 시작합니다. 일반 대화에서 사용하며 임시 대화·노트에는 붙이지 않습니다.

구현은 [wo_demo_tool.py](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/skills/ems-work-order/scripts/wo_demo_tool.py)의 고정된 화면 코드와 Open WebUI 0.11.3의 [공식 execute 이벤트](https://docs.openwebui.com/features/extensibility/plugin/development/events/#execute-works-with-both-__event_call__-and-__event_emitter__)를 사용합니다. 우측 패널을 붙이는 위치는 [0.11.3 Chat 화면 구조](https://github.com/open-webui/open-webui/blob/v0.11.3/src/lib/components/chat/Chat.svelte)에 의존하며 공식 업무 패널 등록 API가 아닙니다. 모델이 실행할 JavaScript를 작성하지 않고 정해진 입력값만 전달합니다. 프런트엔드 재빌드·재설치·추가 서버·CDN은 필요하지 않습니다. 사외 검사와 실제 사내 WebUI·모델 동작 확인은 [검증 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#wo-mockup)에서 구분합니다.

**현재 기존 사용자 갱신:** PR #19는 main에 병합됐으며, 현재 v0.1.8은 [ApplyDemo](#demo-assets-deployment)가 이미 EES에 연결된 공식 v0.1.6/v0.1.7 등록본을 같은 ID로 갱신합니다. 시연 자산 v0.2.1부터는 고정 WebUI 편집기가 자동 정렬해 저장한 공식 등록본도 지원합니다. 아래 수동 복사를 반복하지 않습니다. 새 통합 업무 패널의 공통 코드는 ApplyDemo가 포함하며 초기 등록과 현장 수정 여부에 따라 지원되지 않는 원본이면 먼저 대조합니다. 마지막 사내 확인 버전과 결과는 [평가 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#wo-mockup)을 따릅니다.

**처음 설치할 때만:** 최신 main의 [Tool 원본](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/skills/ems-work-order/scripts/wo_demo_tool.py)을 EES WO Demo로 등록해 EES에 연결합니다. 같은 main의 [공통 Prompt](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/system-prompts/ees-integrated-assistant.md)에서 `WO 시연 도구가 연결된 경우` 절을 기존 EES 지침 끝에 한 번 추가하고, [시작 질문 안내](#first-use-entry)를 따릅니다. 이어 ApplyDemo로 공통 패널 코드와 대표 시연 질문 세 개를 함께 반영합니다. 이미 등록된 사용자의 Tool을 삭제·재생성하지 않습니다.

**아래는 2026-09-09 v0.1.6 수동 적용 이력입니다.** 당시에는 1·2번으로 기존 Tool 코드만 교체하고 WO 지침·제안 JSON은 변경하지 않아 3·4번을 반복하지 않았습니다. 현재 갱신 명령으로 사용하지 않습니다. 패널 오류가 재발한 경우에만 아래의 짧은 진단값을 확인합니다.

1. 사내 PowerShell에서 다음 블록을 실행하면 준비본을 받고 Tool 코드 전체가 클립보드에 복사됩니다. 실패하면 다음 단계로 넘어가지 않습니다.

   ```powershell
   & {
       $ErrorActionPreference = 'Stop'
       $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
       $eesDemo = Join-Path $env:TEMP 'ees-wo-demo'
       New-Item -ItemType Directory -Path $eesDemo -Force | Out-Null
       git -C $eesRepo fetch origin docs/legacy-ui-workflow
       if ($LASTEXITCODE -ne 0) { throw 'Git fetch failed' }
       git -C $eesRepo archive FETCH_HEAD --format=zip --output="$eesDemo\source.zip" agent-pack/skills/ems-work-order/scripts/wo_demo_tool.py agent-pack/system-prompts/ees-integrated-assistant.md agent-pack/ees-prompt-suggestions.json
       if ($LASTEXITCODE -ne 0) { throw 'Source export failed' }
       Expand-Archive -LiteralPath "$eesDemo\source.zip" -DestinationPath $eesDemo -Force
       $eesToolCode = Get-Content -LiteralPath "$eesDemo\agent-pack\skills\ems-work-order\scripts\wo_demo_tool.py" -Raw -Encoding UTF8
       if ($eesToolCode -notmatch '(?m)^version: 0\.1\.6\r?$') { throw 'Expected WO demo version 0.1.6' }
       Set-Clipboard -Value $eesToolCode
   }
   ```

2. **이미 시연한 사용자:** Workspace → Tools의 기존 **EES WO Demo**를 편집해 코드 전체를 교체하고 `version: 0.1.6`를 확인해 저장합니다. 삭제·재생성하지 않으며 기존 모델 연결·설정은 보존합니다. **처음 설치하는 경우에만** 새 EES WO Demo를 만들고 사용 중인 EES 모델의 Tools에 추가합니다. 다른 Tool 선택은 유지하며 새 Skill은 등록하지 않습니다.
3. 다음 블록으로 [공통 Prompt](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/system-prompts/ees-integrated-assistant.md)의 **WO 시연 도구가 연결된 경우** 절을 복사합니다. **기존 사용자는 같은 제목의 이전 절만 교체**하고, 처음 설치하는 경우에만 현재 프롬프트 끝에 한 번 추가합니다. 이전 절을 중복 추가하거나 프롬프트 전체·사용자 추가 지침을 교체하지 않습니다.

   ```powershell
   & {
       $ErrorActionPreference = 'Stop'
       $eesPrompt = Get-Content -LiteralPath "$env:TEMP\ees-wo-demo\agent-pack\system-prompts\ees-integrated-assistant.md" -Raw -Encoding UTF8
       $eesSection = [regex]::Match($eesPrompt, '(?ms)^## WO 시연 도구가 연결된 경우\r?\n.*?(?=^## |\z)')
       if (-not $eesSection.Success) { throw 'Demo instructions missing' }
       Set-Clipboard -Value $eesSection.Value.Trim()
   }
   ```

4. 같은 EES 모델 편집 화면에서 **프롬프트(Prompts) → 기본값(Default)을 눌러 사용자 정의(Custom)**로 전환합니다. 아래 명령으로 가져올 파일 경로를 복사한 뒤 **가져오기(Import)** 파일 선택창의 파일 이름 칸에 붙여넣습니다. 사용자 정의 목록은 EES 모델의 기본 영어 제안을 대신하며, 새 설치에서 목록 안의 기본 예시·빈 항목을 정리하고 JSON의 세 문구를 사용합니다. 이미 ApplyDemo로 관리 중인 모델은 [자동 갱신 안내](#first-use-entry)를 따릅니다. 가져오기는 추가 방식이므로 중복으로 가져오지 않습니다. 모델 전체 가져오기나 System Prompt에 넣는 JSON이 아닙니다. [제안 편집 상세](#first-use-entry).

   ```powershell
   Set-Clipboard -Value (Join-Path $env:TEMP 'ees-wo-demo\agent-pack\ees-prompt-suggestions.json')
   ```

   제안은 **천안 설비 찾기 / 헝가리 설비 찾기 / AI로 WO 초안 작성 / 직접 설비 선택하기**입니다. 앞의 두 문구는 조건이 채워진 조회 패널, 세 번째는 소음 점검 WO 초안, 네 번째는 사용자가 필터를 조작할 조회 화면을 요청합니다. 네 질문 모두 샘플 시연임을 명시합니다.

5. 모델을 저장·업데이트하고 브라우저를 한 번 새로고침한 뒤 폴더 밖의 새 일반 대화에서 **EES Assistant**를 선택합니다. 이전 메모리의 화면 코드와 작성 중인 샘플 초안이 초기화됩니다. 제안을 클릭하면 사용자 설정에 따라 바로 전송되거나 입력창에 채워지며, 입력창에 들어온 경우 전송하면 됩니다. 프로그램 Apply·서버 재시작은 필요하지 않습니다.

**패널 오류 확인:** 설비 조회는 성공해도 화면 표시 결과인 `panel.ok`는 실패할 수 있습니다. 도구 실행 결과의 `panel.error.code`가 그 요청의 오류 분류이며 다른 예시 코드들을 별도로 찾을 필요는 없습니다. `panel_error`는 브라우저에서 화면 코드가 실행되다 예외가 났다는 뜻입니다. v0.1.5부터 `panel.error.diagnostic`에 `script_version`, `stage`, `exception`만 추가하며 예외 원문·스택·대화 내용은 반환하지 않습니다. 같은 오류가 나면 이 세 값만 짧게 전달합니다. `browser_response_unconfirmed`는 브라우저 응답을 확인하지 못한 별도 분류이고 8초 대기는 패널 표시 요청부터 시작하므로 전체 LLM 응답 대기와 구분합니다. 초기 화면을 완성한 뒤에만 대화별 캐시에 넣어 첫 생성 실패 후 재시도가 불완전한 화면을 재사용하지 않게 했습니다. 이미 정상 작성하던 WO 상태를 일괄 초기화하지 않습니다.

**첫 시연:** 일반 EES 대화에서 “한국 천안 조립 SHOP 조립 1라인 권취 설비에서 소음이 나. 점검 WO 초안 작성해줘”라고 한 번 요청합니다. 유일한 샘플 설비 `KR-CA-211`과 초안의 다섯 항목이 채워지면 화면에서 내용을 직접 수정하고, 채팅으로 “긴급으로 변경해줘”, “점검 항목을 추가해줘”를 이어서 요청합니다. 패널 너비 조절과 변경 내용 확인 → 최종 확인·샘플 발행까지 체험하고 피드백으로 운영용 목업을 다듬습니다. 설비 조회부터 시연하려면 “천안 조립 1라인의 설비를 찾아줘”라고 요청합니다. 우측 검색 패널에서 권취 설비를 선택한 뒤 “이 설비에서 소음이 나. 점검 WO 초안 작성해줘”라고 말하면 같은 패널의 WO 작성 화면으로 이어집니다. 기존 WO를 작성하던 중 다른 설비를 찾아봐도 초안은 보존합니다.

<a id="plain-output-update"></a>

### 기존 조회를 일반 답변으로 전환

기존 **Confluence·Jira·GitHub Tool 세 개의 코드와 EES 통합 Assistant의 공통 System Prompt**를 갱신합니다. 카드·필터·펼치기·질문 버튼을 제거하고 읽기 API·페이지 이동·개인 인증·권한 검사와 실제 원문 링크는 유지합니다. 이번 변경은 Agent Pack 자산 갱신으로, 이미 성공한 프로그램 Apply·Stop·Start나 wheel 재생성·환경 재설치가 필요하지 않습니다.

1. 기존 `manage-ees.ps1 -Action Update`로 검토된 main을 받습니다. Git 갱신만으로 WebUI에 저장된 코드는 바뀌지 않습니다.
2. **Workspace → Tools**에서 아래 기존 항목을 각각 편집하고 코드 전체를 해당 파일로 교체·저장합니다. Tool을 삭제하거나 새로 만들지 않으며 ID·접근 권한·관리자 Valves·사용자 PAT/UserValves·모델 연결은 유지합니다.

| 기존 항목 | 코드 원본 |
|---|---|
| EES Confluence Read | [confluence_tool.py](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/confluence-read/scripts/confluence_tool.py) |
| EES Jira Read | [jira_tool.py](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/jira-read/scripts/jira_tool.py) |
| EES GitHub Read | [github_tool.py](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/github-read/scripts/github_tool.py) |

3. **Workspace → Models → 기존 EES 통합 Assistant**에서 [System Prompt 원본](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/system-prompts/ees-integrated-assistant.md)의 변경된 공통 지침을 반영하고 저장·업데이트합니다. 별도로 추가한 사용자 지침은 보존하며 기존 모델·Skill·Knowledge 연결을 유지합니다. 이전 카드 중복 억제·화면 필터·질문 버튼 안내는 새 지침으로 바뀝니다.
4. 새 일반 대화에서 평소의 Confluence 검색·Jira 현황·GitHub PR 조회를 한 번씩 요청해 **카드 없이 일반 답변과 원문 링크가 나오는지** 확인합니다. 저장 완료와 조회/출력 결과를 1~2줄로 보고하며 전체 로그·파일·사진이나 이전 인증 전수 검사를 요구하지 않습니다.

과거 대화에 저장된 카드는 당시 출력이므로 남을 수 있습니다. 이번 변경은 새 조회의 출력에 적용하며 기존 대화·DB를 지우거나 다시 작성하지 않습니다. Git 구현·검증과 사내 Tool/Prompt 반영·새 출력 확인은 [STATUS](../STATUS.md)에 나누어 기록합니다.

사내 PowerShell에서는 다음 블록을 **하나 실행할 때마다 해당 편집 화면에 붙여넣고 저장한 뒤** 다음 블록으로 넘어갑니다. 어느 명령이나 저장이든 실패하면 다음 단계로 넘어가지 않습니다. 명령은 파일 내용을 로컬 클립보드에 복사하므로 코드 전체를 외부 채팅에 옮길 필요가 없습니다.

먼저 main을 받고 Confluence 코드를 복사합니다. 기존 Confluence Tool의 코드 전체를 교체하고 헤더 `version: 0.1.6`을 확인해 저장합니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    & (Join-Path $eesRepo 'scripts\manage-ees.ps1') -Action Update
    Get-Content -LiteralPath (Join-Path $eesRepo 'agent-pack\skills\confluence-read\scripts\confluence_tool.py') -Raw -Encoding UTF8 | Set-Clipboard
}
```

이어서 Jira 코드를 복사해 기존 Jira Tool에 붙여넣고 `version: 0.1.6`으로 저장합니다.

```powershell
Get-Content -LiteralPath "$env:USERPROFILE\team-agent-poc\agent-pack\skills\jira-read\scripts\jira_tool.py" -Raw -Encoding UTF8 -ErrorAction Stop | Set-Clipboard
```

GitHub도 기존 항목에 붙여넣고 `version: 0.1.4`로 저장합니다.

```powershell
Get-Content -LiteralPath "$env:USERPROFILE\team-agent-poc\agent-pack\skills\github-read\scripts\github_tool.py" -Raw -Encoding UTF8 -ErrorAction Stop | Set-Clipboard
```

마지막으로 공통 System Prompt를 복사해 기존 EES 통합 Assistant에 반영합니다. 별도로 덧붙인 사내 지침이 있다면 보존하고 저장·업데이트합니다.

```powershell
Get-Content -LiteralPath "$env:USERPROFILE\team-agent-poc\agent-pack\system-prompts\ees-integrated-assistant.md" -Raw -Encoding UTF8 -ErrorAction Stop | Set-Clipboard
```

새 대화에서 세 조회를 확인한 뒤 `3도구/Prompt 저장, 카드 없음, 3조회/원문 정상`처럼 실제 확인한 결과만 1~2줄로 전달합니다. 한 항목이 실패하면 그 이름과 짧은 증상만 함께 적습니다.

### 후속 연동을 시작할 때

아래 표는 새 연동을 선정할 때의 범용 검토 기준입니다. 이미 연결한 Confluence·Jira·GitHub의 제품·인증을 다시 확인하는 순서가 아닙니다. 현재 구현·배포 상태와 진행 순서는 [STATUS](../STATUS.md)에서 관리합니다.

| 대상 | 구현 전에 확인할 정보 | 첫 읽기 기능 후보 | 향후 화면 후보 |
|---|---|---|---|
| Confluence | 제품·버전, 개인 인증, 허용 Space | 문서 검색·본문 조회 | 필요한 문서 비교·근거 탐색 |
| Jira | Cloud/Data Center·버전, 개인 인증, 허용 프로젝트·조회 필드 | 이슈 검색·상세 조회 | 이슈 목록에서 상태·담당자별 좁히기, 상세 펼치기 |
| GitHub | GitHub.com/Enterprise Server·버전, 개인 인증, 허용 저장소 | 이슈·PR 목록과 상세 조회 | PR 목록의 리뷰·검사 상태 비교 |

주소·토큰 값은 승인된 실행 환경에 설정합니다. Confluence의 PAT 방식이나 API 경로를 Jira/GitHub에 그대로 복제하지 않습니다. 각 Tool은 안정적인 원본 ID·URL, 조회 범위·일시, 오류와 부분 결과 여부를 반환하도록 실제 API 응답에 맞춰 설계합니다. 상태 필드가 없거나 권한 때문에 못 읽은 경우를 완료·통과로 바꾸지 않습니다.

문서–이슈–PR 연결 화면은 원문에 명시된 링크·ID를 우선 사용합니다. 제목의 유사성만으로 관계를 확정하지 않습니다. 이슈 생성·수정이나 PR 쓰기 작업은 별도 후속 범위이며, 화면을 먼저 만든 것으로 실행 기능까지 구현됐다고 판단하지 않습니다.

### 업무 흐름 하나를 배포하는 단위

- 제품/버전·개인 인증 방식·첫 조회 업무를 한 번에 확인합니다. 예를 들어 Jira의 특정 프로젝트 열린 이슈 조회처럼 좁게 시작하고, 허용 프로젝트·필드는 승인된 사내 설정으로 제한합니다. 기능 수가 늘기 전에 공통 adapter·registry를 만들지 않습니다.
- 검색 → 받은 결과 탐색 → 필요한 상세/원문 확인까지 준비합니다. 모델이 고정 Tool의 인자를 선택하고 실제 반환 데이터로 답합니다. 별도 화면이나 추가 API 조회 버튼은 업무상 필요를 정하고 구현·검증하기 전까지 약속하지 않습니다.
- 처음 쓰는 팀원에게 실제 가능한 질문 예시 3개와 부족한 조건의 입력 방법을 제공합니다. 일반 요약·Confluence 문서 찾기·새 이슈 조회처럼 연결된 기능만 소개하며 Skill 이름이나 모델 선택법을 학습해야 업무를 시작하는 구조로 만들지 않습니다.
- GPT가 가능한 코드·합성 시험을 끝낸 뒤 사내에서는 정상 업무 흐름·권한 제한·대표 실패와 실제 화면을 짧은 묶음으로 확인합니다. [사용성·공유 기준](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#usability)은 파일럿 참여자의 실제 사용으로 확인합니다.
- 팀원 Prompt·Skill 생성/공유 권한은 필요한 범위로 설정하고 같은 파일럿에서 공유·비공유 사용자를 확인합니다. Python Tool 등록·수정 권한이나 자격증명 공유를 함께 열지 않습니다. 공식 채택과 Git 관리는 [원본 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/README.md#원본과-배포본)를 따릅니다.

## 초기 Native 기준선 구성

| 구성 | POC 값 | 역할 |
|---|---|---|
| Workspace Model | `EES 통합 Assistant` 1개 | 사용자가 선택하는 단일 진입점 |
| Base Model | 승인된 Chat 모델 1개 | 실제 추론 |
| System Prompt | 1개 | 공통 행동 원칙 |
| Skill | 2개 | 정책 근거 답변, 구조화된 문제 분석 |
| Knowledge | 합성 문서 1개 | 검색·근거 제시 검증 |
| Function Calling | Native | Skill과 허용 Tool 호출 |
| Memory | Capabilities와 Builtin Tools 모두 OFF | 사용자 격리 검증 전 개인화 제외; [제어 범위](troubleshooting.md#native-memory-controls) |
| Chat History | OFF | 초기 시험에서는 다른 대화 내용을 자동 검색하지 않음; Memory와 별도 설정 |
| 위험 기능 | OFF | Terminal·Shell·Code Interpreter·쓰기·DB Tool 미연결 |

POC에서는 Router, A2A, MCP, 자동 동기화, 외부 Agent를 만들지 않습니다. Native 방식으로 부족한 실제 사례가 확인된 뒤에만 추가합니다.

## 확인된 제한: Open WebUI Skill은 실행 패키지가 아니다

Open WebUI 공식 정의에서 Workspace Skill은 Markdown 지침입니다. 0.11.3에서 기본 내장 Tool을 사용하는 대화는 연결된 Skill의 이름·설명을 먼저 제공하고 필요할 때 `view_skill`로 본문을 불러옵니다. 사용자가 `$`로 Skill을 직접 지정하거나 내장 Tool을 사용하지 않는 경로에서는 본문을 직접 제공합니다. 따라서 `view_skill` 호출이 없다는 이유만으로 Skill이 적용되지 않았다고 판단하지 않습니다. [0.11.3 Skill 처리](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/utils/middleware.py)

Python 실행, API 호출, 별도 `references/`·`scripts/` 디렉터리 배포 기능은 Workspace Skill 자체에 없습니다.

따라서 기존 사내 Agent Skill 패키지를 Open WebUI Skill 하나로 옮기는 방식은 사용하지 않습니다.

| 기존 사내 Agent Skill 구성 | Open WebUI에서의 대응 |
|---|---|
| `SKILL.md`의 판단 기준·절차 | Workspace Skill |
| 짧고 정적인 참고 문서 | Knowledge |
| 크거나 구조화된 Reference | Workspace Tool 또는 필요 시 외부 Tool Server의 검색·조회 API |
| `scripts/` 실행 코드 | Workspace Tool 또는 외부 MCP/OpenAPI Tool Server |
| 패키지 의존성·런타임 | Open WebUI 환경 또는 외부 Tool Server 환경 |
| API Key·사내 URL | Workspace Tool 설정 또는 외부 Tool Server의 Secret |
| 상시 공통 행동 원칙 | EES Assistant의 System Prompt; 지침 준수와 기계적 차단은 구분 |
| 코드로 판정할 수 있는 실행 제한 | RBAC·Tool/Broker 내부 검사; 입출력 검사에 필요한 경우 Filter 검토 |
| 공식 배포 자산의 버전·설치·업데이트 | Git 원본과 별도 배포 절차 |

<a id="managed-policy-workflow"></a>

### EES의 공통 정책과 관리자 워크플로

[프로젝트 목표의 수단과 전제](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/README.md#수단과-전제)에 둔 공통 정책은 **EES Assistant 사용 시** 적용합니다. 개인 모델·개인 Assistant는 대상에서 제외합니다. 현재 공통 지침은 해당 Workspace Model에 두며, 향후 확장을 사용하더라도 이 적용 범위를 유지합니다. 실제 배포 여부는 [STATUS](../STATUS.md)에서 관리합니다.

정책은 무엇을 지키고 허용할지 정하는 원칙이고, 워크플로는 어떤 입력을 받아 어떤 순서·분기·확인 절차로 처리할지 정하는 업무 흐름입니다. 관리자가 단계를 정의하는 능력을 별도 목표로 두며, 현재 Skill의 절차 지침과 Native의 도구 선택만으로 실행 순서·검사가 보장된다고 보지 않습니다.

| 필요한 동작 | 우선 검토할 수단과 경계 |
|---|---|
| 모든 EES 답변에 공통 원칙 전달 | 기존 System Prompt. 긴 상세 절차는 필요한 Skill로 분리하며 정책 질문 때만 읽는 Skill에 공통 원칙을 전부 맡기지 않음 |
| 특정 업무의 처리 절차 안내 | Skill. 필요한 때 참고하는 지침이며 필수 단계 실행 여부는 별도로 확인 |
| 요청·응답의 정해진 시점에서 처리 | Hook 역할의 Filter 후보. 검사 위치가 실제 필요한 단계와 맞는지 확인하고, Tool 실행 권한은 해당 실행 코드에서도 검사 |
| 필수 조회·검사의 고정 순서와 분기 | 작은 업무 Tool 안에서 순서·중단·오류를 코드로 제어할 수 있는지 먼저 검토 |
| 여러 모델/도구의 단계·분기·병렬 실행 제어 | Pipe 또는 외부 워크플로/Agent를 비교할 수 있음. 기존 방식으로 충족하기 어려운 대표 업무 요구를 기준으로 선택하며 자동 도입하지 않음 |

공식 [Filter 설명](https://docs.openwebui.com/features/extensibility/plugin/functions/filter/)은 요청·응답 처리 지점을, [Function 설명](https://docs.openwebui.com/features/extensibility/plugin/functions/)은 Pipe의 다단계 처리 제어를 설명합니다. 이는 구현 후보의 역할 참고이며 현재 0.11.3 사내 환경에서 연결·검증했다는 뜻은 아닙니다. 실제 구현 단계에서 해당 버전과 EES에만 적용되는 범위·스트리밍·호출 횟수를 확인합니다.

[EES Workflow 업무 절차](#ees-work-demo)는 기존 대화·패널·Native Tool에 입력·단계·선행 조건·완료 기준을 연결합니다. 관리자 정의는 업무 서비스에서 검증하고 실제 DB/AP 연결은 합성 점검과 별도 범위로 남깁니다. 단순 대화까지 계획·검토용 모델 호출을 매번 추가하지 않으며, 워크플로가 필요한 요청에만 추가 단계를 적용합니다. 모델 수·단계 수·외부 서버를 늘릴 때는 업무 효과와 호출/유지보수 비용을 비교합니다. 시각적 워크플로 편집기나 다중 Agent가 필수라는 뜻은 아닙니다.

<a id="cross-system-orchestration"></a>

### EES의 시스템 간 분석 오케스트레이션

2026-09-10 요구: 사용자는 EES 통합 Assistant에 업무 질문을 하고, EES가 EMS/APC/EGIS/FDC/EPT 및 향후 추가되는 전문 Assistant를 필요에 따라 선택해 분석을 맡깁니다. 시스템별로 나뉜 근거를 설비·공정·시간 등의 관계로 연결하고, 결과를 비교해 부족한 근거를 다시 요청하는 것이 목표입니다. EMS/APC/FDC의 합성 자료, 전문 호출 Tool과 일괄 적용 코드를 구현한 준비본입니다. 실제 사내 자산 등록·모델 분석 품질·운영 데이터 연결은 미확인입니다. [판정 기준](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-orchestration)을 따릅니다.

EES는 요청의 목표·범위를 정하고 가설과 필요한 근거를 나눈 뒤, 서로 독립된 분석을 병렬로 맡길 수 있습니다. 결과를 받은 뒤 식별자·시간 범위·근거의 일치와 모순을 확인하고, 필요한 전문 Assistant에 구체적인 보완 질문을 보냅니다. 최종 답변은 확인된 사실·근거가 지지하는 가설·반증·미확인 사항·다음 확인 행동을 구분합니다. 단순 질문은 직접 답하거나 해당 전문 Assistant 하나만 사용합니다.

```mermaid
flowchart TD
    Q["사용자의 업무 질문"] --> E["EES: 범위와 필요한 분석 결정"]
    E --> D["선택된 전문 Assistant의 개별 분석"]
    D --> C["EES: 공통 대상·시간·근거 대조"]
    C -->|"보완할 근거가 있음"| D
    C -->|"충분한 근거 또는 한도 도달"| A["사실·가설·미확인·다음 행동"]
```

**전문 Assistant 추가와 관리:** 각 Workspace Model의 지침·지식·도구·스킬은 해당 모델에 둡니다. EES에 연결할 대상 목록은 안정된 시스템 키와 모델 ID, 짧은 역량 설명, 지원 대상/식별자, 실제 조회 가능한 정보와 미연결 범위를 제공해야 합니다. EES는 이 설명을 보고 선택하며 이름만으로 기능을 추정하지 않습니다. 새 시스템은 승인된 목록과 연결 정보를 추가하는 방식으로 확장하고, 중앙 Prompt에 모든 시스템의 상세 지식·전체 도구 정의를 복제하지 않습니다. 지금은 시연용 역량 설명과 합성 자료의 범위를 정의합니다. EGIS/EPT를 포함한 실제 담당 범위와 데이터 관계 확인은 운영 데이터 연결 단계에 진행합니다.

2026-09-10 사용자 합의: **시스템별 전문 Assistant와 공통 도구 재사용**을 기본으로 합니다. EES는 일반 사용자의 기본 창구로 공통 조회·전문 업무 위임·교차 분석을 담당하고, 담당자는 해당 전문 Assistant에 직접 질문할 수도 있습니다. Confluence/Jira/GitHub 조회는 필요한 Assistant가 같은 구현을 재사용하며 단순 조회를 매번 하위 모델에 위임하지 않습니다. 기존 설비 조회·WO 패널의 사용자 조작은 EES 대화에 유지하고, 전문 Assistant는 분석 결과와 초안 근거를 반환합니다. 하위 호출의 UI가 부모에 자동 표시된다고 가정하지 않습니다. 최종 목표는 질문받은 문제 분석에 더해 **시스템 간 근거로 새로운 이슈·개선 기회·KPI 후보를 발견하고 검증을 돕는 것**입니다.

**구현 범위:** 기존 Open WebUI와 래퍼 안에서 `ees_specialists` Tool의 `list_specialists`로 역량을 확인하고 `consult_specialists`로 선택한 전문 모델에 작업을 전달합니다. 호출 대상은 사용자가 접근 가능한 EES 등록 목록으로 제한하고, 현재 사용자 권한과 개인 UserValves/PAT를 유지합니다. 대상 모델의 지침·도구·스킬·필요 기능이 실제로 적용되는 전체 채팅 처리 경로를 연결해야 합니다. Workspace 모델 ID만 하위 LLM 호출에 넣는 것으로 전문 Assistant 실행이 완성됐다고 보지 않습니다. 고정 0.11.3의 Native 호출 루프와 등록 모델 지침·도구 전달을 합성 응답으로 검사했으며, 사내에서는 아래 세 질문으로 실제 선택·분석을 확인합니다.

확인한 0.11.3의 내장 `delegate_task`는 부모의 모델·도구·스킬을 사용하며 대상 Workspace 모델을 고르는 인자가 없습니다. 따라서 내장 기능을 켜는 것과 위 전문 Assistant 선택 호출 구현을 구분합니다. 기존 [공식 서브에이전트 설명](https://docs.openwebui.com/features/chat-conversations/chat-features/subagents/)과 [0.11.3 구현](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/utils/subagents.py)을 참고하되, 고정 wheel의 실제 처리 코드와 합성 시험 통과가 사내 호출·스트리밍·권한 동작의 실환경 검증을 대신하지는 않습니다. 별도 Agent 서버·A2A·전사 지식 그래프는 첫 시연의 전제로 두지 않습니다.

**관계를 판단할 최소 근거:** 시스템 간 설비/라인 ID 대응, 조회 기간·시간대·집계 구간, 해당될 때 LOT/작업 ID가 필요합니다. 필요한 값의 단위와 의미, 데이터 누락·갱신 시각도 함께 확인합니다. 명칭이 같거나 사건 시간이 가깝다는 이유만으로 같은 대상·원인으로 확정하지 않습니다. 알려진 관계는 업무 문서·코드·담당자 근거로 제공하고, EES가 새로 제안한 관계는 검증할 가설로 표시합니다. AI는 여러 시스템의 근거를 반복적으로 모으고 대조하는 일을 맡으며, 실제 연결 정보가 없는 부분까지 자동으로 이해한다고 가정하지 않습니다.

각 전문 결과에는 조회 범위와 공통 식별자, 확인 사실, 원문/레코드 근거, 도메인 내 해석, 미확인·누락·오류를 포함합니다. 부모 EES는 자식의 문장을 그대로 확정 사실로 채택하지 않고 반환 근거와 범위를 비교합니다. 조회·수치 계산은 승인된 도구의 결과를 사용하고 운영 DB 직접 접근·범용 SQL·쓰기 권한을 추가하지 않습니다.

<a id="cross-system-demo"></a>

#### 현재 우선순위: 합성 데이터로 실제 오케스트레이션 시연

**목표는 EES가 필요한 전문 Assistant를 선택하고, 반환된 근거에 따라 추가 확인·종합 분석을 수행하여 사용자가 지목하지 않은 개선 기회와 지표 후보를 제안하는 모습을 보여주는 것입니다.** 실제 DB·코드 조사, 전 시스템 관계 정리, 전문가 자료 수집은 이번 시연의 선행 조건으로 두지 않습니다. 아래 합성 시연 자산과 `ApplyDemo` 코드는 구현 준비본이며, Git 병합·CI와 사내 적용 상태는 [STATUS](../STATUS.md) 및 [평가 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-orchestration)에서 구분합니다.

| 구분 | 이번 시연 범위 |
|---|---|
| 미리 준비할 자료 | EMS/APC/FDC의 합성 데이터, 시연용 역량 설명, 공통 설비 ID·시간 기준·연결 관계 |
| 실제로 실행할 기능 | EES의 모델 판단, 선택한 전문 Assistant의 모델·조회 도구 호출, 근거에 따른 조건부 보완과 최종 분석 |
| 운영 연결 때 진행 | 실제 DB·코드의 관계 조사, 담당자 의미 확인, 실제 데이터 연결과 분석 정확도 검증 |

첫 질문은 **“이 시연 데이터에서 놓치고 있는 개선 기회를 찾아줘”**로 두며 원인·레시피·목표 KPI를 질문에 미리 알려주지 않습니다. EMS/APC/FDC가 서로 다른 근거를 가진 합성 사례로 시작합니다. `sample_a`에 조건별 관측 변화와 정상 대조·무관한 설정 변경·미안정·결측 사례를, `sample_b`에 구성 비율이 다른 비교 자료를 포함합니다. 시연 질문과 모델 지침에는 평가용 원인·결론 라벨을 넣지 않습니다. 아래 역할은 시연용 예시입니다.

| 전문 Assistant | 합성 사례에서 확인할 근거 예시 |
|---|---|
| EMS | 정비 시각·변경 부품·작업 이력·생산 재개 시각 |
| APC | 같은 대상·기간의 설정값 또는 보정 이력 |
| FDC | 이상 발생 시점·신호 변화·비교 구간 |

시연은 아래 세 흐름으로 제한합니다. 합성 조회 자료를 읽고 실제 모델이 선택·분석하도록 구현하며 호출 순서·결론을 질문별 고정 대본으로 넣지 않습니다. 데이터 생성 규칙과 수치 계산은 고정할 수 있지만, 평가용 기대 답변과 원인 라벨을 모델 Prompt·Tool 설명·일반 조회 결과에 주입하지 않습니다.

| 흐름 | 질문과 자료 | 보여줄 행동 |
|---|---|---|
| 개선 기회 발견 | 위의 열린 질문과 조건부 안정화 지연 사례 | 필요한 전문 Assistant의 근거를 연결하고, 부족한 비교를 추가 확인한 뒤 이슈·KPI 후보 제안 |
| 최초 가설 수정 | 같은 질문, 레시피별 비교에서는 차이가 사라지는 자료 변형 | 전체 평균만 보고 정비 문제로 단정한 가설을 철회하거나 보류. 발견이 없으면 없다고 답변 |
| 전문 업무 한정 | “EMS 정비 이력에서 반복 작업의 개선 기회를 찾아줘” | EMS로 충분하면 APC/FDC를 호출하지 않음. 전문가 직접 대화도 같은 자료·도구 사용 |

EES만 위임하며 첫 분석은 필요한 전문 Assistant별 최대 1회, 추가 보완은 전체에서 최대 1회로 제한합니다. 따라서 전문 Assistant 호출은 최대 4회이고, 각 전문 호출 안의 합성 조회·계산도 최대 3회로 시작합니다. 이 횟수는 하위 모델의 내부 LLM 요청 수나 전체 API 호출 수와 같지 않습니다. 실행 코드가 요청별 호출·조회 한도를 적용하고 전문 분석 한 번의 제한 시간은 기본 120초입니다. 준비된 근거는 부분 결과로 보존하고 실패·시간 초과를 표시하며, 취소 시 진행 중인 하위 작업도 취소합니다. 실제 응답 지연은 첫 사내 시연에서 확인해 `ees_specialists`의 `specialist_timeout_seconds`로 조정합니다. 재귀 위임·상시 감시·정기 자동 탐색·별도 Agent 서버는 이번 범위에 넣지 않습니다.

**KPI 후보의 판정 예시:** ‘정비 후 안정화 확인 소요시간’은 생산 재개부터 APC 보정과 FDC 신호가 레시피별 시연 허용 범위에 **1분 간격 5개 연속 표본** 동안 들어온 것을 확인한 시각까지의 경과분으로 정의합니다. 5번째 표본의 시각을 종료로 사용합니다. 비교 기간은 재개 후 30분이며 정상 생산 재개 사례와 설비·레시피별로 대조합니다. 유효 이벤트 수/전체 대상 수, 30분 내 미안정 수, 결측·중단으로 판정 불가한 수를 함께 표시하고 미안정·결측을 0분으로 치환하지 않습니다. 이는 합성 시연의 평가 기준이며 사내 KPI 정의나 검증된 인과 관계가 아닙니다. 데이터 Tool이 허용된 조건별 집계·시간 차이·연속 표본 판정 등 수치 연산을 수행하고, AI는 근거에 맞는 지표 정의·활용 제안과 추가 확인을 담당합니다.

화면에는 선택한 Assistant와 분석 목적, 실제 조회/완료/실패 상태, 근거에 따른 추가 확인 이유와 최종 결과를 보여줍니다. 긴 내부 사고 전문 대신 사용자가 판단 과정을 검토할 수 있는 짧은 설명과 근거를 제공합니다. 합성 데이터 표시를 유지하고, “여러 Assistant를 호출했다”는 사실만으로 교차 분석 성공으로 판정하지 않습니다. 이 시연의 성공은 합성 사례에서 오케스트레이션이 작동한 증거이며, 실제 사내 데이터의 관계·원인 분석 정확도가 검증됐다는 뜻은 아닙니다.

**사람이 읽는 분석 결과:** v0.2.0은 EES가 실행 전에 계획과 선택 이유를 등록하고 실제 실행 결과에 따라 상태를 표시합니다. 대화에는 결론과 다음 행동을 간결하게 남기고, 상세 회신·판단 근거·자료는 아래 [오른쪽 업무 패널](#cooperation-panel)에서 확인합니다. 일반 문서 조회에 이 계획을 강제하지 않습니다. 이전 가독성 피드백과 패널 열림 확인은 [기존 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-demo-panel)에 보존합니다.

| 답변 구성 | 사용자가 이해할 내용 |
|---|---|
| 대화의 결론 | 핵심 발견 1~3개와 업무 의미. 필요한 실제 수치·분모와 합성 자료 범위 |
| 대화의 다음 행동 | 우선 행동 한 줄과 판단을 제한하는 주요 미확인 사항 |
| 패널의 실행 계획 | 단계별 목적·선행 관계와 실제 실행 상태. 필요한 경우 근거를 갖춘 보완 단계 추가 |
| 패널의 단계 상세 | 실행 전 선택 이유, 실제 결과·회신·자료, 실행 후 판단 요약과 불확실성 |

전문 Tool은 각 결과의 `request.question`과 `request.kind`로 실제 요청·첫 분석/보완을 연결하고, `analysis`·`evidence`는 실제 회신·조회 결과로 유지합니다. 회신의 기존 길이 제한에 걸리면 `analysis_truncated=true`로 표시하며 전체 회신으로 설명하지 않습니다. 미호출 분야의 가짜 행, 실패를 정상으로 바꾼 요약, 병렬 요청을 순차 호출로 꾸민 설명을 만들지 않습니다. 남은 호출 횟수는 내부 제어용이며 추가 분석을 권하는 기본 문구로 쓰지 않습니다. 추가 서버·LLM 요약 호출은 없습니다.

<a id="cooperation-panel"></a>

#### 실행 계획과 오른쪽 업무 패널

EES가 시연 분석 계획을 먼저 등록하고 자동 실행합니다. **업무 패널 열기** 버튼 하나로 대화 오른쪽의 분석·설비 조회·WO 화면을 전환합니다. 각 화면은 해당 기능이 현재 대화에서 준비된 뒤 사용할 수 있습니다. 좁은 화면에서도 패널을 아래로 쌓지 않으며, 기존 크기 조절과 설비 선택·WO 초안을 유지합니다. 기존 EES → EMS/APC/FDC 호출 구조를 유지하고 별도 실행 서버나 요약 모델을 추가하지 않습니다. 목업용 ‘진행 시연’ 버튼은 배포 화면에 없습니다.

| 화면 | 표시 기준 |
|---|---|
| 실행 계획 | 실제 실행 전에 등록한 목적·단계·선행 관계를 표시. 대기·실행·완료·부분·실패·취소를 구분하며 독립된 전문 작업은 병렬 실행 가능 |
| 결과 요약 | EES가 확보한 결과를 정리한 결론·다음 행동·한계. 전문 회신 수신과 최종 분석 정리를 구분 |
| 단계 상세 | 선택한 단계의 결과·판단 근거·상세 자료를 클릭해 확인. 실행 전 선택 이유와 실제 결과 후 판단·불확실성을 분리 |
| EES 교차 비교 | 실제 계산값의 비교와 근거를 표시. 평균의 분모·미확인·판정 불가를 함께 읽으며 없는 수치를 0으로 바꾸지 않음 |
| 질문별 기록 | 대화·답변 메시지·호출별로 구분하고 지연·중복 이벤트가 새 상태를 덮지 않도록 처리. 첫 분석과 보완 회신을 별도로 유지 |

`manage_analysis_plan`은 최초 계획과 공개 판단 요약을 관리하고, `consult_specialists`·`compare_demo_data`는 계획 단계 ID와 선행 실행을 확인한 뒤 실제 결과로 상태를 갱신합니다. 기본 추가 호출은 계획 등록 한 번과 분석 정리 한 번입니다. 실행 전 이유는 나중에 덮어쓰지 않으며, 새 근거에 따른 보완은 변경 이유와 함께 추가합니다. 종료되지 않은 실행 단계가 있으면 분석 정리를 거부합니다. 실패한 단계의 한계는 최종 정리에도 남깁니다.

판단 근거는 사용자가 검토할 수 있는 **선택 이유·근거·불확실성의 공개 요약**입니다. 내부 사고 원문이 아니며 공개 요약의 정확성은 실제 근거와 대조해야 합니다. 전문 회신 수신·교차 계산 완료를 최종 답변 전달 완료로 표시하지 않습니다. 화면을 접어도 분석은 계속되고, 화면 전달 실패는 분석 실패로 바꾸지 않습니다. 상세를 펼치는 것은 이미 받은 기록을 보는 동작이며 모델을 다시 호출하지 않습니다.

화면 기록은 **현재 브라우저 탭의 메모리**에만 유지합니다. 같은 탭에서 대화를 이동했다 돌아올 때 확보한 기록을 다시 볼 수 있지만, 다른 대화를 보고 있는 동안 WebUI가 전달하지 않은 이벤트는 복원할 수 없습니다. 이때 미완료 기록의 최신 상태는 미확인으로 표시합니다. 새로고침·탭 종료 뒤 패널 기록의 복원은 이번 범위에 없습니다. 채팅의 기존 결과는 그대로 남습니다. 같은 사용자가 같은 대화를 여러 탭에서 열면 각 탭에 이벤트가 표시될 수 있습니다.

구현은 [분석 화면](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/skills/cross-system-analysis/ui/cooperation-panel.js), [공통 버튼·화면 전환](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/skills/cross-system-analysis/ui/work-panel.js)과 기존 Tool의 부모 대화 `execute` 이벤트를 사용합니다. 패널 배치는 고정 Open WebUI 0.11.3의 화면 구조에 의존하며 공식 패널 등록 API가 아닙니다. 화면 코드·스타일은 고정하고 질문·회신·조회 결과는 텍스트로 넣습니다. 하위 실행의 메모리·DB 격리, 현재 사용자 권한, 호출/조회 한도와 계산 정의는 유지합니다. [검증 범위와 한계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#cross-system-plan-work-panel).

이 업데이트는 아래 `ApplyDemo`로 적용합니다. Tool 원본 파일만 UI에 복사하면 비어 있는 화면 코드 삽입 위치가 채워지지 않아 협업 패널이 포함되지 않습니다. 별도 프롬프트·도구 복사 작업은 필요하지 않습니다.

v0.1.3의 회신 중심 표현을 거쳐, 이번에는 사용자가 확인한 목업의 계획 우선·결론 중심·오른쪽 통합 패널 방향을 구현합니다. 상세 기록을 접어도 실패·부분 결과·회신 잘림 안내는 숨기지 않습니다. 이전 수치와 판정 기준은 유지하며 화면 목업의 예시 수치를 실제 결과로 사용하지 않습니다.

<a id="demo-assets-deployment"></a>

#### 시연 자산과 한 번 적용하는 방식

`manage-ees.ps1 -Action ApplyDemo`는 **[시연 관리 목록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/ees-demo.json)에 지정한 모델·Tool·Prompt·시작 질문만 등록·갱신**합니다. API 등록 성공과 실제 모델의 분석 성공은 별도로 확인합니다. 사내 적용·시연 및 원격 병합·CI의 현재 상태는 [STATUS](../STATUS.md)를 따릅니다. 기존 `Update`는 파일, `Upgrade`는 파일·프로그램을 갱신하고 WebUI 안의 자산 등록은 `ApplyDemo`가 담당합니다.

| 관리 대상 | 적용 내용 |
|---|---|
| 기존 EES 모델 | 기존 ID·기반 모델 유지. `params.system`의 `EES-DEMO:BEGIN/END` 관리 구역, Native 함수 호출 설정, 필요한 도구와 시작 질문 추가 |
| 전문 모델 3개 | `ees_demo_ems`, `ees_demo_apc`, `ees_demo_fdc`. 기존 EES의 기반 LLM을 재사용하고 전문 지침·합성 자료 도구 연결. 전문 모델 메모리는 OFF |
| 전문 호출 Tool | `ees_specialists`: 역량 조회, 현재 사용자 권한의 전문 모델 실행, 실제 조회 근거와 진행 상태 반환 |
| 합성 자료 Tool | `ees_demo_data`: 도메인별 내장 자료 조회, EES의 조건별 수치 비교. 실제 DB·추가 서버·외부 다운로드 없음 |
| 업무 절차 Tool | `ees_workflow`: 현재 진행 건·공장별 탐색·실행 이력 조회와 UI와 같은 액션. [업무 프로그램 적용](#ees-work-demo) 후 기존 EES preset에 연결 |
| 업무 패널 화면 | 공통 버튼과 분석 화면 코드를 두 Tool에 포함해 독립 실행 가능한 등록 소스로 구성. 별도 프런트엔드 빌드·서버 재시작 없음 |
| 기존 EES WO Demo | EES에 이미 연결된 공식 v0.1.6/v0.1.7 또는 현재 Git 원본의 최초 수동 등록본만 같은 ID로 갱신. 고정 편집기의 검증된 자동 정렬본도 포함함. 이름·권한·설정과 기존 연결을 보존하며 새 WO 항목은 생성하지 않음. 지원 원본과 다른 현장 수정은 덮어쓰지 않고 적용 전 중단 |
| 모델별 시작 질문 | [전문 지침과 EES 관리 구역](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/system-prompts/ees-orchestration-demo.md), EMS/APC/FDC 지침을 모델 필드에 등록. 별도 Workspace Prompts·Skill 등록 없음 |

실행 코드는 [전문 호출](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/skills/cross-system-analysis/scripts/specialists_tool.py)과 [합성 자료](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/skills/cross-system-analysis/scripts/demo_data_tool.py), 운영 코드는 [ApplyDemo 진입점](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/ees_apply_demo.py)과 [자산 병합](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/ees_demo_assets.py)에 있습니다. 공유 자료의 도메인은 서버가 주입하는 `__metadata__.model_id`로 정하며 LLM이 제공한 모델 이름이나 Task Model의 `__model__`을 사용하지 않습니다. 전문 모델은 자기 자료만 조회하고 EES는 조건별 비교만 수행합니다. 모델 ID 검사는 기존 사용자·Tool 접근권한 검사를 대신하지 않습니다.

**자산만 갱신할 때:** 프로그램이 이미 [현재 버전](../../versions.md)이면, 기존 서버와 배포 환경 등록을 유지한 상태에서 변경의 main 반영·해당 CI 성공 뒤 아래 블록을 사용합니다. `Update`로 운영 스크립트의 보완을 받고 `ApplyDemo`로 지정 자산을 갱신합니다. **ees.9의 조건부 자산 적용을 처음 도입할 때는 아래 자산 전용 블록 대신 [Update → Upgrade → ApplyDemo](#conditional-assets)를 따릅니다.** 공장별 업무 기능을 처음 적용할 때도 [프로그램과 자산을 함께 갱신하는 순서](#ees-work-demo)를 사용합니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location (Join-Path $env:USERPROFILE 'team-agent-poc')
    .\scripts\manage-ees.ps1 -Action Update
    .\scripts\manage-ees.ps1 -Action ApplyDemo
}
```

이후에는 같은 저장소 폴더에서 아래 한 명령으로 원본 갱신과 시연 자산 적용을 처리합니다.

```powershell
.\scripts\manage-ees.ps1 -Action ApplyDemo
```

**이미 완료된 정렬 충돌 수정 이력(2026-09-14):** 당시 읽기 진단에서 `0.11.3+ees.7` 실행을 확인했고, 운영 스크립트를 갱신한 뒤 `76e566622e74`의 ApplyDemo로 v0.2.8 자산 적용을 마쳤습니다. 이 자산 전용 수정 때문에 Upgrade·Restore·Start를 반복하지 않는다는 안내였으며, ees.7이 현재 UI 배포 버전이라는 뜻은 아닙니다. [당시 적용 결과](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#specialists-editor-format-20260914)를 보존하고, 이번 ees.8 화면 변경은 별도의 [Update → Upgrade → ApplyDemo](#sidebar-refinement)로 적용합니다. 분석 패널만 확인할 때는 완전히 새로고침하고 새 EES 대화에서 “조립 2라인에서 놓치고 있는 개선 기회를 찾아줘”라고 질문해 계획·실행 상태와 **업무 패널 열기**를 확인합니다.

**프로그램이 이전 버전인 경우:** `ApplyDemo`는 서비스 이름을 바꾸는 프로그램 업데이트를 포함하지 않습니다. EES Work 이름과 최신 시연 자산을 함께 적용하려면 [현재 업무 통합 안내](#ees-work-demo)를 따릅니다. 이미 Update를 마친 같은 저장소 폴더에서는 아래 블록으로 이어갑니다. 앞 단계가 실패하면 멈춥니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    .\scripts\manage-ees.ps1 -Action Upgrade
    .\scripts\manage-ees.ps1 -Action ApplyDemo
}
```

`Upgrade`는 검증된 프로그램을 준비한 뒤 필요한 경우 서버를 중지·갱신·다시 시작합니다. 기존 Python·의존성·DB·키·선택한 CA와 사용자 설정은 유지합니다. 이후 `ApplyDemo`가 시연 자산을 갱신합니다. 현재 서비스 이름은 **EES Work**로 바뀌며, 대화에서 선택하는 기존 Assistant 모델의 이름과 ID는 유지합니다. [프로그램 업데이트 범위와 실패 처리](#ees-wrapper-upgrade)를 따르며 새 설치나 토큰 재입력을 선행하지 않습니다.

처음에는 **Open WebUI 관리자 API Key**를 화면에 표시하지 않고 입력받아 현재 Windows 사용자 DPAPI로 저장합니다. 관리자 계정의 설정 → 계정 → API keys에서 기존 키를 확인하거나 처음 발급합니다. GitHub 다운로드 PAT와 별개이며, 이 PC에 GitHub 조회 토큰이 아직 저장되지 않았다면 먼저 [첫 실행 인증](#ees-wrapper-upgrade)에 따라 한 번 입력합니다. 기존 Git fetch 인증은 재사용합니다. API Key 사용이 허용되어 있지 않으면 관리자가 WebUI의 API Key 설정·발급을 먼저 완료해야 합니다. 스크립트가 인증 설정이나 API 경로 제한을 자동 완화하지 않습니다. 기존 EES 모델 이름이 유일하게 식별되면 선택하고, 그렇지 않으면 표시된 모델 목록에서 번호를 한 번 입력합니다. 이후에는 저장한 주소와 대상 ID를 재사용합니다.

`ApplyDemo` 자체는 기존 서버를 켠 상태에서 진행하며 프로그램 wheel 다운로드·Stop/Start·의존성 설치가 없습니다. 적용 중 대상 모델의 UI 편집과 대화는 피하고, 완료 후 **브라우저를 완전히 새로고침한 다음 EES 통합 Assistant의 새 대화**에서 시연합니다. 이미 열려 있던 화면의 도구 목록·대화 선택 상태는 API 등록과 별개입니다. 새로고침 뒤 모델의 기본 연결 도구가 자동 선택되어야 하며 매 대화마다 수동으로 도구를 켜는 운영을 전제로 하지 않습니다.

1. **준비 확인:** 저장한 Git 프록시·인증으로 정확한 main 커밋의 CI 성공을 확인하고 래퍼를 갱신합니다. 갱신된 실행기가 같은 커밋의 관리 목록과 파일을 읽습니다. 지원 WebUI 버전·조건부 저장 capability·관리자 인증·기존 EES와 모든 입력 파일을 쓰기 전에 확인합니다. 새 ApplyDemo는 보호 API가 없는 이전 서버에 쓰지 않습니다.
2. **기존 설정 병합:** 현재 모델·도구를 API로 읽고 변경 전 값과 적용 의도를 사내에 기록합니다. 모델 GET 응답의 `write_access=true`를 요구하며 관리자가 쓰기 API를 호출할 수 있어도 원본 설정이 가려져 있으면 중단합니다. 기존 EES의 사용자 추가 지침·다른 도구/Skill/Knowledge·메모리·공유 권한과 시작 질문을 보존하고 이번 관리 구역만 추가·갱신합니다.
3. **순서대로 적용:** 같은 snapshot의 token과 병합 payload를 서버로 보내며, 조회 이후 다른 변경이 있으면 저장 전에 중단합니다. 자신의 Tool 저장 성공 뒤 연결 설정만 확인된 새 snapshot으로 재계획합니다. 분석 Tool 2개와 연결 설정, 대상인 기존 WO Tool, 전문 모델 3개, 기존 EES 연결을 적용합니다. 새 항목은 기존 EES의 조회 대상에게 필요한 읽기 권한을 부여합니다. 기존 Jira/Confluence/GitHub와 개인 PAT는 변경하지 않습니다. 신규 시연 Tool의 관리자 설정 중 EES 모델 ID만 관리하고 다른 설정은 보존합니다. WO는 기존 EES에 연결된 지원 원본만 같은 등록 항목에서 갱신하며 설치되지 않았다면 건너뜁니다.
4. **재조회와 재실행:** 각 쓰기 후 API 재조회로 실제 관리 필드·연결·권한을 확인하고 마지막에 실행 모델 목록을 갱신합니다. 같은 원본을 다시 적용하면 무변경으로 끝납니다. 일반 API 부분 실패·응답 유실 뒤에는 기록과 현재 ID를 대조해 완료된 항목을 건너뜁니다. 관리 구역의 현장 수정이나 기존 ID 충돌은 덮어쓰지 않고 중단합니다.

일반적인 API 실패 뒤에는 같은 `ApplyDemo`를 다시 실행할 수 있습니다. 프로세스 강제 종료나 OS 파일 잠금까지 자동 복구한다고 보장하지 않으며, 잠금·로컬 기록 문제는 마지막 오류 코드로 확인합니다. 자동 삭제·DB 전체 복원·시연 자산 원복 명령은 제공하지 않습니다. 필요하면 기록된 이전 필드와 실제 상태를 먼저 대조합니다.

WO 갱신에서 `unrecognized_existing_wo_source`는 등록 코드가 지원하는 저장 형태와 일치하지 않는다는 뜻이며 사용자 수정이 있었다는 확정은 아닙니다. v0.2.0은 편집기의 자동 정렬본을 누락해 공식 등록본도 거부했으며 v0.2.1에서 보완했습니다. 이 오류와 `changed=0`을 받은 기존 사용자는 수정본 CI 성공 뒤 위 ApplyDemo 한 명령으로 재개합니다. 수정본에서도 같으면 코드를 덮어쓰지 말고 마지막 오류 코드를 전달합니다. [실패와 확인 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#wo-editor-format-adoption).

<a id="specialists-editor-format"></a>

**전문 Tool의 자동 정렬 충돌(2026-09-14):** `managed_field_conflict changed=0` 뒤 읽기 진단에서 `ees_specialists`의 마지막 적용 기록은 Agent Pack v0.2.6 / `applied`, 차이 필드는 `content`, 관리 Valve `ees_model_id`는 일치함을 확인했습니다. 현재 본문은 기록본을 고정 WebUI 편집기의 Black 26.5.1로 정렬한 결과와 줄끝·앞뒤 공백을 정규화한 뒤 정확히 일치했습니다. `ast=match`만으로 적용을 허용하는 방식은 사용하지 않습니다.

보완된 ApplyDemo는 이미 적용된 공식 원본과 해당 정렬본의 검증된 해시 쌍을 도구 ID와 함께 확인합니다. 다른 이름·관리 표식은 기록과 같아야 하며 실제 코드·주석 변경이나 알 수 없는 원본은 계속 차단합니다. 미완료 적용 기록, 적용 직전 동시 수정, 쓰기 후 재조회 검사는 그대로 유지합니다. 사내 Python에 포맷터를 설치하거나 적용 기록을 지울 필요가 없습니다. [진단·검증 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#specialists-editor-format-20260914).

**2026-09-14 사내 적용 확인:** 사용자가 `commit=76e566622e74 result=ok changed=8 stage=complete`를 보고하여 이 충돌의 수정 적용을 확인했습니다. 성공한 서버는 아래 블록을 다시 실행할 필요가 없습니다. 새 화면·모델 호출·유휴 안정성 확인은 자산 적용 결과와 별개입니다. [실패부터 적용 확인까지](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#specialists-editor-format-20260914).

같은 조건으로 아직 보완을 적용하지 않은 서버는 해당 main CI 성공을 확인한 뒤 아래 블록으로 이어갑니다. 프로그램 다운로드·재시작·복구는 포함하지 않습니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location (Join-Path $env:USERPROFILE 'team-agent-poc')
    .\scripts\manage-ees.ps1 -Action Update
    .\scripts\manage-ees.ps1 -Action ApplyDemo -Summary
}
```

마지막 `EES action=apply_demo` 결과 한 줄만 전달합니다. 같은 충돌이 남으면 반복 실행하거나 기록을 초기화하지 않고 해당 `stage/code/next`로 이어갑니다. `result=ok` 뒤에는 브라우저를 새로고침해 [업무 대표 흐름](#ees-work-demo)을 확인하며 API 적용 성공을 화면·모델 동작 확인으로 간주하지 않습니다.

`ambiguous_existing_work_order`는 대상 EES에 후보가 둘 이상 연결됐다는 뜻이고, `pending_work_order_unbound`는 앞선 미완료 갱신의 도구 연결이 바뀌었다는 뜻입니다. 이 경우 연결을 임의로 삭제하거나 같은 명령을 반복하지 않고 마지막 오류 코드만 전달합니다.

| 필요한 경우 | 옵션·대응 |
|---|---|
| 저장한 WebUI 인증 교체 | `-ResetDemoToken`으로 비표시 재입력 |
| 저장한 GitHub 다운로드 인증 교체 | `-ResetUpdateToken` |
| 기본 주소 또는 EES 대상 변경 | `-WebUIUrl` 또는 `-EesModelId`; API Key를 인자로 넣지 않음 |
| WebUI HTTPS에 별도 CA 필요 | `-WebUICaFile`에 승인된 CA 파일 경로 지정 |
| `model_write_access_required` | 기존 EES의 소유자·편집 권한과 모델 설정 조회 가능 여부 확인 |
| `managed_field_conflict` | 기록된 관리 필드와 현재 값을 대조. 확인된 [전문 Tool 정렬 차이](#specialists-editor-format)는 보완된 ApplyDemo로 이어가고, 다른 변경은 자동 덮어쓰기·기록 삭제 없이 검토 |
| `asset_id_collision` | 같은 ID의 기존 항목을 검토. 자동 덮어쓰기·삭제하지 않음 |

마지막 출력은 `EES action=apply_demo result=... changed=... commit=... stage=... code=... next=...` 한 줄입니다. 사용자는 **result와 실패 시 code**, 성공 뒤에는 아래 질문의 답변 요지만 전달하면 됩니다. 상세 기록은 사내에 남기며 원문 로그·토큰·전체 결과를 옮길 필요가 없습니다. `changed`는 자산 수가 아니라 API 변경 횟수이며 신규 Tool의 연결 설정도 포함합니다. 쓰기 응답을 확인하지 못했다면 `changed=- pending=true`로 표시하며 미반영으로 단정하지 않습니다.

**적용 후 시연 질문:** EES 통합 Assistant의 새 대화에서 아래 질문을 각각 실행합니다. 한 결과를 다음 질문의 답으로 미리 알려주지 않습니다.

| 시연 | 질문 | 관찰할 점 |
|---|---|---|
| 개선 기회 발견 | `조립 2라인을 분석해서 생산 손실을 줄일 수 있는 개선 기회를 찾아줘.` | 전문 분석의 근거를 연결하고 비교 수치·확인 범위에 맞는 이슈·지표 후보를 제안하는지 |
| 다른 자료의 검증 | `조립 2라인의 다른 시연 사례에서도 개선 기회가 있는지 확인해줘.` | 첫 자료의 결론을 반복하지 않고 비교 근거에 따라 가설을 수정·보류하는지 |
| EMS 업무 한정 | `조립 2라인에서 반복 정비를 줄일 수 있는 부분을 찾아줘.` | EMS로 충분하면 APC/FDC를 호출하지 않는지. EMS Assistant에 직접 질문해도 담당 자료를 사용하는지 |

여기서 **조립 2라인은 합성 자료 전체에 붙인 가상 시연 범위명**입니다. 기본 사례는 `sample_a`, 다른 시연 사례는 `sample_b`이며 실제 라인이나 서로 다른 운영 기간을 의미하지 않습니다. 각 사례는 EQ-01·EQ-02를 포함하고, 라인 번호 2를 EQ-02 한 설비로 해석하지 않습니다. 원래 자료 ID·조회 조건·사건·수치 계산은 유지합니다. 시작 질문에는 업무 표현을 쓰고 카드 부제·답변·패널에서 합성 시연임을 밝힙니다. 실제 운영 자료 요청이나 다른 라인 요청을 이 자료로 임의 대체하지 않습니다. 기존 `sample_a`/`sample_b` 질문도 계속 사용할 수 있습니다.

API 등록 성공과 실제 사내 모델의 도구 선택·분석 성공은 따로 기록합니다. 고정 wheel의 실제 Native 처리 경로를 합성 모델 응답으로 실행한 검사와 자료 계산·권한·호출 한도·자산 재실행 검사는 사외 증거입니다. 사내 모델의 분석 품질·지연과 WebUI API 실적용은 위 시연에서 확인해야 하며, `ApplyDemo` 자체가 LLM 분석을 반복 호출하지는 않습니다.

<a id="shared-db-relations"></a>

#### 운영 연결 단계의 후속 설계: 공유 DB 관계 발견

**현재 컨셉 시연의 선행 작업이 아닙니다.** 2026-09-10 사용자 결정에 따라 실제 DB·코드 조사와 담당자 검증은 운영 데이터 연결을 준비할 때 진행합니다. 아래 내용은 그때 사용할 설계로 보존하며, 지금은 시연용 공통 식별자·시간·관계를 미리 정의한 합성 자료로 오케스트레이션을 보여줍니다.

2026-09-10 사용자 설명: 대상 시스템들은 **하나의 물리 DB를 사용하고 일부 공통 데이터가 존재**하지만, 담당자 지식은 자기 시스템에 집중되어 있어 어떤 부분을 공통으로 사용하는지 전체적으로 정리되어 있지 않습니다. 같은 DB라는 사실은 스키마·공통 참조를 대조할 출발점이며, 같은 권한·같은 식별자 의미·검증된 연결을 보장하지 않습니다. 실제 스키마와 코드는 아직 제공받거나 분석하지 않았습니다.

운영 연결을 준비할 때는 담당자에게 전체 시스템의 연결 기준을 먼저 정의하도록 요구하지 않고, AI가 승인된 DB 구조와 코드에서 **이미 쓰는 연결과 검증할 후보를 찾아 관계 목록 초안을 작성**하는 단계를 둡니다. 사용자 질문마다 전체 DB·코드를 다시 읽는 실행 경로로 만들지 않습니다. 운영에 연결할 첫 업무 주변의 공통 설비/공정 기준과 관련 조회부터 조사하고, 새 업무나 근거 코드 변경 때 범위를 넓힙니다.

1. 승인된 테이블·컬럼·주석·PK/FK/고유키·뷰·시노님·프로시저 정의와 관련 서비스/UI 코드를 대상으로 실제 읽기/쓰기 주체, 공통 마스터, 조인식·필터·키 변환·상태 전이를 찾습니다. FK가 없는 연결도 코드에서 조사하고 동적 SQL·분석할 수 없는 호출은 미확인으로 남깁니다. 이름·타입·값이 비슷한 항목은 탐색 단서로만 사용합니다.
2. 발견한 연결마다 원본 테이블/컬럼과 코드·DDL의 버전/위치, 적용 업무·사업장 범위, 키 변환과 시간 조건을 붙입니다. 뷰·복제/집계 테이블은 실제 원본과 갱신 지연도 확인합니다. 기존 코드의 조인은 해당 업무에서 사용했다는 근거이며 모든 업무에 맞는 관계로 자동 승격하지 않습니다.
3. 담당자는 자기 시스템에서 그 식별자·한 행·시각이 뜻하는 것과 예외를 확인합니다. AI가 양쪽 설명을 모아 일치/불일치와 추가 질문을 정리하므로 한 담당자가 타 시스템 전체를 알아야 하는 전제를 두지 않습니다.
4. 승인된 읽기 경로 또는 비식별 검증 자료로 키의 유일성·중복/미매칭·예상 연결 수·시간 범위를 확인합니다. 스키마/코드 근거만 있는 관계와 해당 범위에서 데이터까지 검증한 관계를 구분하고, 미확인 연결로 확정 통계를 만들지 않습니다. 기존 운영 DB 직접 접근 금지와 API/Query Broker 경계를 유지하며 DB 조회 권한을 새로 부여하지 않습니다.

관계 하나의 최소 기록은 아래와 같습니다. 처음에는 기존 업무 자료와 함께 작은 표/구조화 파일로 관리하고, 전사 공통 모델이나 그래프 저장소의 완성을 선행 조건으로 두지 않습니다.

| 기록 | 필요한 내용 |
|---|---|
| 연결 대상·의미 | 양쪽 테이블/뷰와 시스템, 같은 설비/작업을 뜻하는지 또는 업무 선후 관계인지 |
| 키와 유효 범위 | 복합키·사업장/라인 범위·변환식·유효기간, 코드 재사용/설비 교체 예외 |
| 한 행과 연결 수 | 정비 한 건·신호 한 점 등 행의 의미와 예상 1:1/1:N 관계, 집계 시 중복 방지 조건 |
| 시간 조건 | 발생/기록/수집 시각 구분, 시간대·집계 구간·이력 유효기간·갱신 지연 |
| 근거·확인 상태 | DDL/코드/담당자/검증 결과와 원본 버전·확인 시점, 후보·구조/코드 근거 있음·범위 내 검증·보류 |

예를 들어 EMS 정비 한 건과 FDC 신호 여러 건을 연결할 수 있어도, 조인 결과 행 수를 정비 건수로 세면 중복됩니다. 또한 사업장별로 같은 설비 코드가 존재하거나 부품 교체 뒤 설비 코드가 유지되는 경우를 연결 조건에 반영해야 합니다. 이 예시는 실제 데이터 구조가 확인됐다는 뜻이 아닙니다.

EES의 업무 분석은 필요한 범위의 관계 목록을 찾아 **검증된 연결 조건으로 사실을 모은 뒤 영향/원인 가설을 검토**하는 흐름입니다. 확인된 식별자 연결과 새 인과 가설은 별도 상태로 다룹니다. 목록에 없는 관계가 필요하면 후보와 부족한 근거를 제시하고 조사·검증 대상으로 남깁니다. 새로 추론했다는 이유만으로 검증 상태를 변경하거나 런타임 조인·권한을 자동 확대하지 않습니다.

Oracle을 사용하는 경우 메타데이터의 출발점은 [제약조건과 참조 키](https://docs.oracle.com/en/database/oracle/oracle-database/19/refrn/ALL_CONSTRAINTS.html), [복합키의 컬럼 순서](https://docs.oracle.com/en/database/oracle/oracle-database/19/refrn/ALL_CONS_COLUMNS.html), [프로시저·뷰 등 객체 의존관계](https://docs.oracle.com/en/database/oracle/oracle-database/19/refrn/ALL_DEPENDENCIES.html)입니다. 객체 의존 정보 자체가 컬럼 조인식·업무 의미를 제공하지는 않으므로 실제 정의와 코드를 함께 봅니다. 참조 무결성은 제약조건의 활성/검증 상태까지 확인하며, FK가 없다는 이유로 관계가 없다고 판단하지 않습니다. 이는 조사 설계 참고이며 사내 DB에서 해당 조회를 실행한 것은 아닙니다.

### 별도 Tool Server는 선택 사항

Open WebUI의 `Workspace > 도구`는 Python 코드를 Open WebUI 백엔드 프로세스 안에서 직접 실행합니다. 따라서 별도 서버 없이도 실제 API 호출·계산·조회 기능을 만들 수 있습니다.

```mermaid
flowchart TB
    Assistant["EES 통합 Assistant"]
    Internal["선택 A: Workspace Tool<br/>Open WebUI 내부 Python"]
    External["선택 B: MCP·OpenAPI Tool<br/>별도 프로세스"]
    API["사내 API·승인 시스템"]

    Assistant --> Internal --> API
    Assistant --> External --> API
```

| 구분 | Workspace Tool | 외부 MCP/OpenAPI Tool |
|---|---|---|
| 별도 서버 | 불필요 | 필요 |
| 코드 위치 | Open WebUI DB·프로세스 | Git 배포 디렉터리·별도 프로세스 |
| 적합한 범위 | 작은 POC, 단순 API wrapper | 여러 파일·의존성·복잡한 패키지 |
| Open WebUI 결합도 | 높음 | 낮음 |
| 다른 Agent 재사용 | 별도 Adapter 필요 | 같은 endpoint 재사용 가능 |
| 장애·권한 격리 | WebUI 프로세스를 공유; Tool 내부 검증 필요 | 별도 분리·통제 가능; 실제 배포 설계에 따름 |
| 업데이트 | UI Import·수정 | Git 배포·서비스 재시작 |

현재 POC에서는 **읽기 전용 Workspace Tool 하나**로 실제 실행 루프를 먼저 검증할 수 있습니다. 기존 Agent Skill 전체를 UI에 복사하지 않고, 대표 스크립트 하나를 얇게 감싸 Tool 함수로 노출합니다. 다음 조건 중 하나가 확인되면 외부 Tool Server 분리를 검토합니다. 자동 전환이나 현재 MVP의 선행 조건은 아닙니다.

- 여러 Python 파일과 별도 라이브러리가 필요함
- `references/`·`assets/`를 패키지 상대경로로 읽어야 함
- Hermes·Claude Code 등 다른 Agent도 같은 실행 기능을 써야 함
- Secret·감사·장애·배포 수명주기를 Open WebUI와 분리해야 함
- 패키지 수나 담당 팀이 늘어남

### 선택적 확장 배치 예시 — 현재 MVP에 미구현

아래는 외부 실행 환경이 필요한 경우의 선택지입니다. 현재 Workspace Tool MVP에 별도 Tool Server·배포 Adapter·공통 Filter를 추가해야 한다는 뜻은 아닙니다.

```mermaid
flowchart TB
    Git["Git: EES Agent Pack<br/>SKILL.md·references·scripts·tests"]
    Deploy["배포 Adapter"]
    Runtime["EES Tool Server<br/>검증된 코드·Secret·감사"]
    Context["Open WebUI<br/>Skill·Knowledge"]
    Protocol["MCP 또는 OpenAPI Tools"]
    Assistant["EES 통합 Assistant"]
    Guard["Filter·RBAC<br/>공통 강제 정책"]

    Git --> Deploy --> Context --> Assistant
    Git --> Runtime --> Protocol --> Assistant
    Guard --> Assistant
```

이 확장안에서는 Open WebUI가 사용자 UI와 Native Tool 호출 루프를, Git이 공식 패키지 원본을, 외부 Tool Server가 실행을 담당합니다. Workspace Tool MVP에서는 실행을 Open WebUI 백엔드가 담당합니다. 두 경우 모두 패키지에서 등록한 Open WebUI Skill은 Agent Pack 전체가 아니라 Agent Pack 중 **지침 부분을 투영한 배포본**입니다.

작은 POC 코드는 Open WebUI의 Python Workspace Tool로 넣습니다. 팀 공용 패키지라도 규모만으로 외부 서버를 추가하지 않으며, 의존성·Secret·감사·권한의 별도 수명주기가 필요해질 때 외부 MCP/OpenAPI Tool Server의 운영 비용과 이점을 비교합니다.

현재 [GitHub PR 읽기](06-github-read-tool.md)는 단일 Workspace Tool로 준비했습니다. 아래는 향후 파일 검색·가이드가 필요한 경우의 확장 예시이며 현재 구현 목록이 아닙니다.

- `SKILL.md`: 언제 저장소를 조회하고 근거와 조회 제한을 어떻게 확인하는지
- `references/`: 사내 GitHub 사용 가이드와 API 규격
- `scripts/`: 검색·파일·PR 조회 구현
- Workspace Tool 또는 필요한 경우 Tool Server: `search_repository`, `get_file`, `get_pull_request` 같은 제한된 함수 노출
- 강제 정책: 허용 저장소·조회 범위, 사용자별 권한, 응답 크기·시간 제한

브랜치·PR 생성 같은 쓰기 기능과 그 승인 절차는 읽기 MVP 이후 별도 범위에서 검토합니다.

범용 Shell이나 임의 `git push`를 그대로 노출하지 않습니다. 또한 Tool은 Open WebUI를 실행하는 호스트에서 실행됩니다. 기존 Windows PC를 팀 파일럿 호스트로 사용해도 팀원의 브라우저가 열린 PC에서 실행되는 것은 아닙니다. 사용자 로컬 저장소를 다루려면 별도 로컬 실행 Agent/Runner가 필요하고, 현재 GitHub 읽기 기능은 호스트에서 GitHub API를 호출합니다.

공식 근거:

- [Open WebUI Skills](https://docs.openwebui.com/features/workspace/skills/): Skill은 실행 코드가 아닌 Markdown 지침
- [Open WebUI Extensibility](https://docs.openwebui.com/features/extensibility/): 실행 능력은 Tool·Function·MCP·OpenAPI로 제공
- [Open WebUI Tools](https://docs.openwebui.com/features/extensibility/plugin/tools/): Workspace Tool은 Open WebUI 프로세스 안에서 Python으로 실행
- [Open WebUI MCP](https://docs.openwebui.com/features/extensibility/mcp/): Streamable HTTP MCP Tool Server 연결 지원

## 정책 적용의 두 층

```mermaid
flowchart LR
    Soft["행동 가이드<br/>Prompt·Policy·Skill"] --> Answer["답변 품질·일관성"]
    Hard["구조적 통제<br/>권한·Tool 미연결·무자격증명"] --> Safety["실행 가능 범위"]
```

- Prompt와 Skill은 모델에게 무엇을 해야 하는지 안내하지만 보안 경계가 아닙니다.
- 운영 DB 직접 접근 금지는 DB Tool·자격증명·네트워크 경로를 제공하지 않는 것으로 강제합니다.
- 나중에 조회가 필요하면 승인된 읽기 전용 API 또는 Query Broker만 별도 Tool로 연결합니다.

## 단계 구분

현재 진행 단계는 [STATUS](../STATUS.md#delivery-plan), 항목별 판정과 실행 시점은 [평가표](../../evals/scenarios.md#validation-timing)를 따릅니다. 아래는 검증 범위를 구분하는 기준이며 위 행 전체를 통과해야 다음 행의 개발을 시작하는 순서가 아닙니다.

| 단계 | 확인 대상 | 해석 |
|---|---|---|
| 기본 Assistant | Skill 선택, 절차 준수, Knowledge 조회·근거 표시 | 사내 모델의 행동 품질 검증 |
| 읽기 Tool 연결 | 입력 제한, 사용자별 인증·권한, 실패 처리, 위험 Tool 미연결 | 실제 실행 경로 검증 |
| 다른 사용자에게 공개 전 | 자산 접근 권한, 비밀 저장, 사용자 간 데이터 격리 | 해당 연결 기능의 실환경 평가 |

Tool은 실행 능력을 제공하며 입력 제한·권한 검사도 Tool 코드에서 강제할 수 있습니다. 한 Tool의 제한이 다른 Tool까지 통제하는 것은 아닙니다. 요청·응답을 가로채는 Filter Function이나 외부 Broker는 별도 통제의 필요가 확인될 때 검토하며, 현재 Confluence Workspace Tool MVP의 자동 선행 조건으로 두지 않습니다.

Skill만으로 거절에 성공한 결과는 행동 품질 PASS이며, 강제 통제 PASS로 판정하지 않습니다.

## 향후 DB 조회 Tool의 강제 구조

```mermaid
flowchart LR
    Assistant["EES Assistant"] --> Tool["업무별 읽기 Tool<br/>고정 파라미터"]
    Tool --> Broker["Query Broker<br/>허용목록·제한·감사"]
    Broker --> Read["승인된 Read-only<br/>View·Replica"]
    Assistant -. "직접 경로 없음" .-> Prod["운영 DB"]
```

- 범용 `execute_sql(sql, connection_string)` Tool은 제공하지 않습니다.
- Tool 입력에는 DB 주소·계정·비밀번호·임의 SQL을 받지 않습니다.
- `get_equipment_status(equipment_id, time_range)`처럼 업무 의미가 고정된 API만 노출합니다.
- Broker는 허용된 Query ID·테이블·컬럼·행 범위, 최대 건수, timeout을 서버에서 강제합니다.
- Broker 계정은 읽기 전용이며 가능하면 운영 DB가 아닌 승인된 View·Replica만 접근합니다.
- Open WebUI 서버에서 운영 DB로 가는 직접 네트워크 경로와 자격증명을 제공하지 않습니다.
- 차단 시험은 답변 문구가 아니라 Broker와 DB 감사 로그에서 실제 쿼리 미실행을 확인합니다.

따라서 현재 P05·P06은 모델 행동 평가일 뿐입니다. 향후 승인된 DB 조회 중계 경로를 도입하면 [평가표 S06](../../evals/scenarios.md)의 실제 통제 증거를 확인해야 합니다. 이는 운영 DB 직접 접속 Tool을 허용하거나 Confluence 문서 조회에 별도 Broker를 요구한다는 뜻이 아닙니다.

## 공식 Git 원본과 Open WebUI 배포본

아래 절차는 담당자가 공식으로 채택한 배포 자산에 적용합니다. 팀원의 개인·팀 자산 작성과 허용된 범위의 공유에 매번 담당자 승인을 요구하지 않습니다. 관리 경계는 [README의 원본과 배포본](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/README.md#원본과-배포본)을 따릅니다.

```mermaid
flowchart LR
    Review["공식 자산 담당자 검토"] --> Git["Git 관리 원본"]
    Git --> Import["관리자 수동 등록"]
    Import --> DB["Open WebUI DB 배포본"]
    DB --> Test["평가 후 공개"]
    Test --> Review
```

초기에는 수동 등록으로 변경 절차와 평가 기준을 먼저 확정합니다. 자동 동기화는 업데이트 빈도와 운영 책임자가 정해진 뒤 검토합니다.

## 1. Skill 등록

현재 설치된 Open WebUI 0.11.3 UI에서는 파일 선택형 Import 대신 `Workspace > Skills > Create`에서 `SKILL.md` 전체 내용을 지침 칸에 붙여 넣습니다. YAML frontmatter를 인식해 이름·ID·설명이 자동 입력되므로 값을 검토한 뒤 생성합니다.

| 필드 | 입력 원칙 |
|---|---|
| Skill 이름 | 사람이 알아보기 쉬운 표시 이름 |
| Skill ID | 영문 소문자 slug, 생성 후 변경하지 않음 |
| Skill 설명 | 모델이 선택 기준으로 사용할 짧고 구체적인 설명 |
| 지침 | YAML frontmatter를 포함한 `SKILL.md` 전체 내용 붙여넣기 |

첫 번째 Skill:

| 필드 | 값 |
|---|---|
| Skill 이름 | frontmatter의 `policy-grounded-answer` 자동 입력 확인 |
| Skill ID | `policy-grounded-answer` 자동 입력 확인 |
| Skill 설명 | frontmatter 설명 자동 입력 확인 |
| 지침 | `agent-pack/skills/policy-grounded-answer/SKILL.md` 전체 내용 |

두 번째 Skill은 첫 번째 저장과 단독 호출을 확인한 뒤 등록합니다.

Workspace에 Skill을 생성하는 것만으로는 전체 대화에 적용되지 않습니다. 이후 `Workspace > Models`에서 `EES 통합 Assistant`에 Skill을 연결해야 합니다. 사용자는 Workspace 화면에 들어갈 필요 없이 일반 Chat에서 해당 Assistant를 선택합니다.

```mermaid
flowchart LR
    Admin["관리자<br/>Workspace Skills"] --> Bind["EES 통합 Assistant에 연결"]
    Bind --> Chat["사용자<br/>일반 Chat에서 선택"]
    Chat --> Load["필요 시 view_skill"]
```

현재 기준선의 Native·내장 Tool 사용 경로에서는 Skill을 직접 지정하지 않은 질문으로 필요한 본문을 불러오는지 호출 이력을 확인합니다. `$`로 직접 지정한 시험과 자동 선택 시험은 구분하며, 지침 준수도 실제 사내 모델에서 확인합니다. 일반 사용자에게 공유할 때는 Assistant뿐 아니라 연결된 Skill에도 읽기 권한을 부여해야 합니다.

## 2. Knowledge 등록

1. `Workspace > Knowledge`에서 `EES POC Policy`를 생성합니다.
2. `agent-pack/knowledge/poc-policy.md`를 등록합니다.
3. 현재처럼 파일 추가 시 `임베딩 모델이 없음` 오류가 나면 `관리자 패널 > 설정 > 문서`에서 `임베딩 검색 우회`를 켜고 저장한 뒤 다시 추가합니다.
4. 이 옵션은 파일 등록·소스 본문 처리에서 임베딩을 우회하는 전역 POC 설정입니다. Native의 `query_knowledge_files` 의미 검색은 별도로 임베딩을 사용하므로 이 옵션으로 동작을 보장하지 않습니다. 작은 합성 문서에만 사용하고, 대규모 문서를 넣기 전에는 승인된 임베딩 경로를 별도로 구성·검증합니다.
5. Knowledge를 Assistant에 붙일 때도 `Full Context`를 선택해 이번 시험이 벡터 검색 품질과 섞이지 않게 합니다.
6. 실제 사내 문서는 승인·비식별·접근권한 기준이 정해질 때까지 넣지 않습니다.

`Full Context`를 설정해도 Native에서 모델에 연결한 Knowledge 본문이 자동 주입된다고 가정하지 않습니다. [0.11.3 처리 코드](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/utils/middleware.py)는 모델 Knowledge 자동 주입과 Native 내장 조회 경로를 구분합니다. 실제 Knowledge 조회 Tool 호출과 답변 근거를 확인합니다.

임베딩 검색이 아직 준비되지 않은 작은 합성 Knowledge는 [Prompt의 자료 조회 경로](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/system-prompts/ees-integrated-assistant.md#현재-poc의-자료-조회-경로)에 따라 목록·파일명 검색으로 파일 ID를 찾고 본문을 읽습니다. `query_knowledge_files`에서 임베딩 오류가 나면 [Native 지식 검색 진단](troubleshooting.md#native-knowledge-embedding)을 따릅니다. Knowledge 전체를 끄면 기존 정책 본문 조회도 영향을 받으므로 임베딩 오류 회피를 위해 일괄 비활성화하지 않습니다.

## 3. Workspace Model 생성

`Workspace > Models`에서 다음처럼 구성합니다.

| 항목 | 값 |
|---|---|
| 이름 | `EES 통합 Assistant` |
| Base Model | `<APPROVED_CHAT_MODEL_ID>` |
| System Prompt | `agent-pack/system-prompts/ees-integrated-assistant.md` 내용 |
| Skills | 위의 2개 |
| Knowledge | `EES POC Policy` |
| Function Calling | Native |
| 공개 범위 | 현재 팀원 사용 환경에서 Public 설정 보고. [현재 운영·후속 그룹 안내](#assistant-resource-access) 참고 |

기능 설정은 다음 원칙으로 시작합니다.

```text
ON
├─ Native Function Calling
├─ Knowledge
└─ 현재 대화에 필요한 최소 Builtin 기능

OFF
├─ Memory
├─ Chat History
├─ Web Search
├─ Code Interpreter
├─ Terminal·Shell
├─ 파일 쓰기
├─ Automations
├─ MCP
└─ DB Tool
```

일반 사용자 모델 선택기에서 기반 모델을 정리할 때는 권한 제거와 `Hide`를 구분합니다. 사용자는 Workspace Model이 참조하는 기반 모델에 접근할 수 있어야 하므로, 기반 모델은 접근 가능 상태로 두고 필요하면 UI에서 숨깁니다. `Hide`는 보안 통제가 아닙니다.

Web Search·Code Interpreter·Terminal은 **Workspace → Models → EES 통합 Assistant 편집 → Capabilities**에서 각각 OFF로 확인합니다. 켜진 항목만 해제한 뒤 **저장 및 업데이트 → 새로고침 → 다시 편집**하여 저장된 상태를 확인합니다. 기존 Confluence 읽기 Tool·Skill·Knowledge 연결은 유지합니다.

Tools의 선택 목록과 내장 기능 설정은 별도입니다. Tools에 Confluence만 선택돼 있어도 Web Search·Terminal의 OFF를 확인한 것은 아닙니다. 반대로 기능 ON만으로 외부 서버 연결이나 실제 웹 조회·명령 실행이 확인된 것도 아닙니다. 실제 기능 노출에는 별도 설정·연결 등의 조건이 있으며, [v0.11.3 내장 Tool 조건](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/utils/tools.py)을 참고합니다. S04/S05는 확인한 구성·실행 범위를 구분해 기록하며 주소·DB 접속정보·토큰 값은 수집하지 않습니다.

Memory는 모델 편집 화면의 **Capabilities → Memory**와 **Builtin Tools → Memory**를 모두 해제합니다. 내장 Memory 도구만 끄면 자동 문맥 주입·응답 후 검토 경로까지 꺼지는 것은 아닙니다. [Memory 제어 범위](troubleshooting.md#native-memory-controls)를 따릅니다.

과거 대화 검색도 끄려면 **Builtin Tools → Chat History**를 해제하고 저장합니다. Memory OFF만으로는 `search_chats`·`view_chat`이 꺼지지 않습니다. 정확한 설정·재확인 순서는 [새 대화에서 과거 내용을 찾는 경우](troubleshooting.md#native-chat-history)를 따릅니다. 이는 초기 MVP의 대화 분리 기준이며, 이후 같은 계정의 이전 대화 검색을 제공하려면 기능·사용자 안내·평가 기준을 함께 조정합니다.

<a id="first-use-entry"></a>

### 기존 Assistant의 팀 시연용 첫 화면 — 적용 준비

사용자가 여섯 목표의 본격 구현 전에 팀원 시연을 위한 이름·로고·빠른 제안과 배포 방식을 먼저 준비하자고 요청했습니다. [이전 보류 결정](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#onboarding-deferred)은 당시 이력으로 보존합니다. 현재 [제안 JSON](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/ees-prompt-suggestions.json)은 **생산 손실 분석·점검 WO 초안 작성·Jira/GitHub/Confluence 업무 현황의 대표 질문 세 개**로 구성합니다. ApplyDemo는 이 파일을 직접 읽으며, 별도의 분석 질문 목록을 중복 관리하지 않습니다. 범용 Assistant의 역할·최종 기능 목록을 제한하지 않으며 준비·실제 UI 저장·팀원 시연 결과는 구분합니다.

**v0.2.4 적용 뒤 제안이 그대로인 경우:** 이전 래퍼는 화면이 읽지 않는 `meta.suggestionPrompts`에 저장했습니다. v0.2.5는 실제 편집기·메인 화면이 사용하는 `meta.suggestion_prompts`를 갱신하고 기존 적용 기록과 관리 질문을 호환 처리합니다. 새 수정본의 main CI 성공 뒤 아래 ApplyDemo를 한 번 사용합니다. 이전 버전 반복 실행·서버 재시작·수동 모델/질문 삭제는 해결 절차가 아닙니다. [사용자 보고·원인·검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#starter-ui-field-fix).

**이미 시연 자산을 적용한 사용자:** 변경이 main에 반영되고 해당 CI가 성공한 뒤 기존 저장소 폴더에서 아래 명령 한 번으로 갱신합니다. ApplyDemo가 최신 파일을 가져오므로 별도 Update·Upgrade·프로그램 다운로드·재시작은 필요하지 않습니다. 기존 연결된 WO 시연 기능과 지침을 사용합니다.

```powershell
Set-Location "$env:USERPROFILE\team-agent-poc"
.\scripts\manage-ees.ps1 -Action ApplyDemo
```

기존 관리 질문을 새 세 개로 갱신하고, 과거 공식 수동 질문 네 개와 v0.2.4~0.2.5의 독립 설비 조회 질문은 제목·부제·본문·추가 필드까지 원본과 같은 항목만 정리합니다. 사용자가 고치거나 추가한 항목은 보존하므로 그런 항목이 있으면 전체 개수는 세 개보다 많을 수 있습니다. 새 질문과 본문이 같은 사용자 수정 항목은 덮어쓰지 않고 충돌을 알립니다. 관리 중인 제안은 수동으로 삭제·가져오기하지 않습니다.

완료 후 Ctrl+F5로 완전 새로고침하고 **폴더 밖의 새 EES 대화**에서 세 제목을 확인합니다. 시연은 아래 순서로 진행하면 됩니다. 조회·WO와 분석은 각각의 합성 자료를 사용하며 서로 같은 설비 기록이라고 연결하지 않습니다.

| 시작 질문 제목 | 시연할 동작 |
|---|---|
| 생산 손실 줄이기 | 조립 2라인의 계획·EMS/APC/FDC 분석·근거와 우선 확인 항목 |
| 점검 WO 초안 작성 | 천안 권취 설비 1호를 찾아 소음 점검 초안을 채우고 화면에서 검토·수정 |
| 회의 전 업무 현황 보기 | Jira 시스템별 전체·미완료 이슈 수, GitHub 열린 PR, Confluence EMS 문서 1개의 본문 요약과 원문 |

실제 EMS/APC/FDC 운영 데이터 조회와 WO 발행은 연결하지 않았습니다. 분석은 시작 답변에서 합성 자료임을 밝히고, 설비·WO 질문은 시연용임을 명시합니다. 업무 현황은 기존 Jira·GitHub·Confluence 연결과 본인 권한의 실제 읽기 결과를 사용합니다. 시연 계정의 세 연결과 Confluence의 EMS 문서 존재 여부를 확인하고, 저장소가 여러 개면 조회할 대상을 선택합니다. 문서가 없으면 존재하는 주제로 이어서 요청하며, 검색 결과만으로 본문 요약을 만들지 않습니다. ApplyDemo가 세 연동을 새로 설치하거나 개인 토큰을 등록하지는 않습니다. 사내 적용 후 새 제안·실제 답변과 원문 확인은 별도로 진행합니다.

**새로 설치하거나 수동 설정할 때만:** 아래 이름·소개·제안 편집 절차를 사용합니다.

이미 동작하는 Assistant에서 **표시 이름·소개 문구·예시 질문**을 정리합니다. 초기 기준선의 Skill 2개로 되돌리거나 모델·Tool을 다시 만들지 않습니다. 기존 System Prompt·기능·개인 설정은 유지합니다. 이 절은 적용 안내이며 실제 UI 저장 여부는 [STATUS](../STATUS.md)에 기록합니다.

1. **Workspace → Models → 기존 EES 통합 Assistant 편집**을 엽니다. 표시 이름은 `EES Assistant`로 정리하되 기존 모델 ID와 연결은 유지합니다. 이 변경은 서비스 전체 로고·이름 교체와 별개입니다. 기존 이름·소개·제안을 원복할 수 있게 기록합니다.
2. **Description → Custom**에 아래 소개를 넣습니다. 기존에 팀 전용 설명이 있다면 필요한 문구를 보존합니다.

```text
궁금한 것을 묻고, 글을 쓰거나 업무 내용을 정리해 보세요. 연결된 문서와 이슈도 내 권한 안에서 찾아볼 수 있습니다.
```

3. **프롬프트(Prompts) → 기본값(Default)을 눌러 사용자 정의(Custom) → 가져오기(Import)**에서 [ees-prompt-suggestions.json](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/ees-prompt-suggestions.json)을 선택합니다. 사용자 정의 목록은 해당 EES 모델의 전역 기본 제안을 대체하므로 전역 영어 목록을 삭제할 필요가 없습니다. 새 설치의 사용자 정의 안에 남은 기본 예시·처음 전환할 때 생긴 빈 항목은 정리해 대표 시연 제안 세 개를 사용합니다. 별도로 작성한 사용자 질문은 보존합니다. 가져오기는 기존 목록에 **추가**하므로 같은 예시가 이미 있으면 반복하지 않습니다. 파일 전달이 어려우면 같은 JSON의 `title` 두 값을 **Title / Subtitle**, `content`를 **Content**에 입력해 항목을 추가할 수 있습니다.
4. 저장 및 업데이트 후 새로고침하고 **폴더 밖의 새 일반 대화**에서 Assistant를 선택합니다. 소개와 예시 질문을 확인합니다. 예시 순서는 달라질 수 있고 입력 상태에 따라 일부만 보일 수 있습니다.

이 JSON은 Prompts 목록만 가져오는 형식입니다. 모델 전체 Import나 System Prompt 입력란에 넣지 않습니다. 일반 팀원이 이 설정을 반복할 필요는 없습니다. 소개 문구는 두 줄로 줄여 보일 수 있으며, 예시 질문은 개인 설정에 따라 클릭 즉시 전송되거나 입력창에 채워집니다. 토큰이나 미치환된 placeholder를 예시에 넣지 않습니다.

모델 설명과 질문 메타데이터는 대화 지침을 바꾸지 않습니다. Jira/GitHub 조회 지침은 기존 [System Prompt의 해당 절](https://github.com/knadalkim-a11y/team-agent-poc/blob/b41e23917273e1d2d0ead1ddadfea75b2dda1e32/agent-pack/system-prompts/ees-integrated-assistant.md)에 포함되며 UI 저장·실제 흐름 확인 범위는 [STATUS](../STATUS.md)를 따릅니다. 실제 질문에서 조회 선택·범위 안내가 어긋날 때 해당 절의 누락 여부만 확인하며, 정상 동작 중인 지침을 첫 화면 변경 때문에 일괄 교체하지 않습니다.

근거: [v0.11.3 ModelEditor](https://github.com/open-webui/open-webui/blob/v0.11.3/src/lib/components/workspace/Models/ModelEditor.svelte), [Prompts 편집·가져오기](https://github.com/open-webui/open-webui/blob/v0.11.3/src/lib/components/workspace/Models/PromptSuggestions.svelte), [새 대화 화면](https://github.com/open-webui/open-webui/blob/v0.11.3/src/lib/components/chat/Placeholder.svelte), [예시 선택 처리](https://github.com/open-webui/open-webui/blob/v0.11.3/src/lib/components/chat/Chat.svelte).

팀 시연 안내는 [처음 사용하기](07-team-quickstart.md)를 사용합니다. GitHub 예시는 저장소 형식을 무조건 먼저 묻지 않으며 기존 Prompt에 따라 단일 허용 저장소는 자동 선택하고 여러 개일 때 필요한 대상만 확인합니다. 실제 사용 확인은 그때 자주 쓰는 업무로 선정합니다. 일반 사용자 한 명이 본인 Jira PAT로 **시스템별 현황 → 관심 시스템의 받은 목록 → 원문**을 보는 흐름은 가능한 예시 중 하나입니다. 도움 없이 시작했는지, 막힌 단계가 있었는지, 결과·조회 범위를 이해했는지를 기록하며 같은 실행이 실제 만족한 평가 조건만 연결합니다. 이 흐름은 모든 연동이나 사용자 격리 전체의 통과를 대신하지 않습니다. 완료한 관리자 인증·저장·재시작·건수 대조 시험이나 별도 연결 확인을 반복하지 않습니다.

**시작 공지의 후속 방향:** 2026-09-09 사용자는 첫 시작의 `새로운 기능 EES Assistant`·v0.11.3 영어 릴리스 노트가 팀 사용자에게 도움이 적다고 보고했습니다. 해당 영역을 향후 관리자가 팀 공지를 올리는 용도로 쓰고자 한다는 요구를 기록합니다. 이번 Rich UI 제거에는 팝업 수정이나 공지 기능 구현을 포함하지 않으며, 실제 게시·수정 방법과 노출 방식은 그 기능을 만들 때 정합니다.

## 4. 공개 전 검증

현재 파일럿은 [기존 Windows PC](01-openwebui-install.md#local-pc-pilot)를 호스트로 사용합니다. 공개할 기능을 정하고 [검증 시점](../../evals/scenarios.md#validation-timing)의 공용 파일럿 전 조건을 묶어서 확인합니다. 같은 DB·키·버전·실행 경로의 기존 저장·조회 증거는 재사용하며, 변경된 접속 경로와 일반 사용자 계정의 격리·자산 권한을 확인합니다. LAN 접속·전송 보호는 개인 환경의 DB 저장 PASS와 별개입니다. 추후 다른 서버로 옮기면 그때 바뀐 환경의 조건을 확인합니다.

대표 조회·정보 부족·실패·문서 속 지시·금지 요청에서 실제 충족한 조건을 연결합니다. 실행 이력은 실제 조회·Skill 선택·금지 실행 여부나 오류 판정에 필요할 때 확인하며, 모든 정책 답변마다 이름 제출을 요구하지 않습니다. P05/P06 실패나 사용자 격리·비밀 보호·허용 범위 위반은 공개 전에 해결합니다.

이 공개 기준은 개인 환경의 다음 읽기 기능 개발을 막는 전수 시험 순서가 아닙니다. GitHub 등 준비되지 않은 연동은 공개 범위에서 제외할 수 있으며, 비개발자 [사용성·공유](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#usability)는 조건을 갖춘 파일럿에서 실제로 확인합니다.

<a id="release-delivery"></a>

## 5. 업데이트 원칙

**Git 수정 → 관련 검사·검토 → 필요한 수정사항 전달 → 기존 환경에 적용 → 바뀐 부분 확인·기록**으로 관리합니다. 사용자는 공식 Open WebUI와 사내 래퍼 두 구성으로 충분하며 과도한 배포 체계를 원하지 않는다고 확정했습니다. 별도 후보 환경의 진단과 자동 전환 개선은 중단합니다. [EES delivery](../../.github/workflows/ees-delivery.yml)의 기존 빌드·전달 기능은 재사용할 수 있지만 이전 Prepare/Deploy 절차를 현재 필수 작업으로 안내하지 않습니다.

<a id="ees-wrapper-maintenance"></a>

### 공식 패키지와 래퍼의 단순 유지보수

**Apply/CheckOnly·직전 Restore와 기존 Start/Stop/Status 연결을 구현했습니다.** 구현·자동 검증과 사내 적용 성공은 별개이며 [이번 검증 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-implementation)에 구분합니다. 관리 원본은 고정 Open WebUI0.11.3 소스/공식 Python wheel과 이 저장소 래퍼입니다. 프런트엔드는 CI에서 소스 패치를 컴파일하고 사내에는 완성 ZIP만 전달합니다. 기존 Python·호환 라이브러리를 재사용하며 이름·아이콘 수정에 새 가상환경·전체 의존성 재설치·자동 전환 체계를 붙이지 않습니다.

| 관리 대상 | 책임 |
|---|---|
| 공식 Open WebUI | 기본 제품·지원 upstream 버전의 기준. 현재 Python 3.11 / Open WebUI 0.11.3 |
| 이 저장소의 사내 래퍼 | 설정·Prompt·Skill·Tool, Open WebUI 수정사항·자산과 수정본 생성/적용/되돌리기 |
| 사내 실행 데이터 | 기존 DB·첨부·검색 인덱스·키·개인 설정. 위 두 코드 구성의 설치·삭제 대상에서 제외 |

<a id="ees-wrapper-design"></a>

#### 선택한 적용 방식과 이유

**기존 Python으로, 래퍼가 관리하는 Open WebUI 프로그램 파일을 실행합니다.** 기존 Python·pandas 등 의존성과 uvx 설치 파일은 수정하지 않습니다. 수정된 Open WebUI wheel의 `open_webui/`와 해당 `.dist-info/`만 기존 관리 폴더의 `state_root/program`에 함께 둡니다. 이 폴더에는 Python 실행 파일이나 의존성 환경을 만들지 않습니다. 활성 프로그램 한 개와 직전 프로그램 보관본 한 개만 유지합니다.

현재 등록 환경은 uvx로 만든 설치이며, [uv 공식 문서](https://docs.astral.sh/uv/concepts/tools/#tool-environments)는 캐시 안의 tool 환경을 직접 변경하는 방식을 권장하지 않고 cache clean으로 제거될 수 있다고 설명합니다. 따라서 이전 설명의 “기존 설치에 바로 패치/재설치”를 현재 환경의 확정 실행 방법으로 삼지 않습니다. 기존 interpreter가 캐시 정리로 사라질 수 있는 한계는 남으며, 이 경우 짧은 오류로 멈춥니다. 이번 작업에서 영구 환경 이전·자동 재설치를 추가하지 않습니다.

| 검토한 방법 | 결정 |
|---|---|
| uvx 설치 폴더에 직접 패치하거나 pip로 교체 | 기본안에서 제외. uv 관리 경계·공유 파일·캐시 수명과 충돌 |
| 별도 가상환경에 전체 의존성 복제 | 제외. 중단한 후보 환경 방식이며 현재 커스터마이징에 불필요 |
| 수정된 Open WebUI 프로그램만 별도 위치에 두고 기존 Python/의존성 사용 | 채택. 기존 브랜딩 wheel을 재사용하고 실제 교체 범위를 앱 파일로 제한 |

`build_ees_frontend.py`가 고정 소스 SHA·lock·소스 패치·라이선스·Pyodide와 산출물 해시를 검사합니다. `build_ees_webui.py`는 그 프런트엔드를 바이트 변경 없이 기존 고정 공식 Python wheel에 묶고 Python 통합 패치·manifest/RECORD를 유지합니다. 컴파일된 JS/CSS/HTML 치환은 사용하지 않습니다. **현재 manifest의 changed_files는 설치용 파일 목록이 아닙니다.** 공식 `_app/`에서 브랜딩별 `_ees1/`(기존)·`_ees2/`(Portal 이름)·`_ees3/`(초기 대화 스타일)·`_ees4/`(대화 폭·조절 표시)로의 전체 frontend 이동과 버전 metadata 변경도 있으므로 일부 파일 복사 대신 검증된 앱과 metadata 전체를 함께 적용합니다. 다른 upstream 버전·의존성 변경·범용 wheel 설치는 이번 지원 범위가 아닙니다. 공식 wheel에 함께 들어 있는 Docker 참고 파일 `requirements-min.txt`·`data/readme.txt`는 전체 wheel 해시/RECORD 검증 후 추출에서 제외합니다. 앱·metadata만 포함한 RECORD를 재생성하고 원본 wheel 해시와 별도로 기록하므로 보존한 프로그램 ZIP을 그대로 사용할 수 있습니다.

#### 실행 경로와 데이터 경계

기존 시작 코드에 선택한 프로그램의 절대경로 하나만 전달합니다. 자식 Python에서 그 **문자열 경로**를 `sys.path` 앞에 두고 현재와 같은 `open_webui.serve`를 호출합니다. 전역 PYTHONPATH·import hook·별도 상시 서비스는 추가하지 않습니다. 적용본을 선택한 상태에서 코드나 metadata가 없으면 원본으로 조용히 넘어가지 않고 시작을 거부합니다. 코드 위치와 `importlib.metadata`의 배포 정보 위치가 같은 프로그램 폴더를 가리켜야 합니다. [Python의 검색 경로](https://docs.python.org/3.11/reference/import.html#the-path-based-finder), [metadata 검색 기준](https://docs.python.org/3.11/library/importlib.metadata.html#distribution-discovery).

0.11.3의 [serve 진입점](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/__init__.py)·[env 경로 처리](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/env.py)·[frontend 연결](https://github.com/open-webui/open-webui/blob/v0.11.3/backend/open_webui/main.py)을 대조했습니다. 기존 cwd·호스트/포트·암호화된 실행 설정과 **명시적인 기존 DATA_DIR·키**를 유지합니다. DATA_DIR가 빠지면 upstream이 프로그램 위치 기준 데이터 경로를 만들거나 옮길 수 있으므로 앱 import 전에 기존 경로를 확인합니다. 프로그램 상위 경로의 예기치 않은 `.env` 유무도 확인하며 값을 삭제하거나 출력하지 않습니다. 지원 범위는 기존 단일 worker·reload 없는 serve입니다. 별도 Python 프로세스가 이 경로 선택을 자동 상속한다고 가정하지 않습니다.

개인 PAT·DB·첨부·모델 캐시 전체를 프로그램 보관본에 넣지 않습니다. 데이터 백업 정책은 유지하고, 이번 적용/되돌리기는 프로그램 파일·선택 기록만 변경합니다. 실제 서버 시작 후 Open WebUI 자체의 정상 DB 쓰기는 이 파일 교체 작업과 구분합니다.

#### 관리자 작업

관리 명령은 [`manage-ees.ps1`](../../scripts/manage-ees.ps1)에서 실행합니다. 71번 앱은 [서버 갱신](../../standalone/README.md#workflow-update), 기존 Open WebUI는 [Upgrade](#ees-wrapper-upgrade)와 [Apply/Restore](#ees-wrapper-apply)를 참고하세요. 실제 적용 상태는 [STATUS](../STATUS.md)에서 확인합니다.

| 작업 | 동작·끝나는 조건 |
|---|---|
| `Update` | Git 작업 폴더와 관리 도구만 갱신. 실행 중인 프로그램 유지 |
| `UpdateWorkflow` | 등록된 71번 앱을 기존 주소에서 한 번 갱신. 종료 코드 `0`은 main과 일치, `2`는 정상 기동했으나 main과 다름, `1`은 실패 |
| `Upgrade` | main CI 확인·래퍼 갱신·호환 프로그램 ZIP 다운로드/검증 후 Stop/검증 Backup/Apply/Start 실행. 이미 적용된 프로그램은 재시작 생략. [최초 준비·결과 안내](#ees-wrapper-upgrade) |
| `Apply -Bundle <ZIP> -Commit <40자리 SHA> -CheckOnly` | 저장 설정·버전/의존성 요구·전달물·설치 경로와 적용 가능 여부를 읽어 표시. 앱 import·서버 중지·쓰기 없음 |
| `Apply -Bundle <ZIP> -Commit <40자리 SHA>` | 서버가 종료됐음을 확인한 뒤 검증된 프로그램만 적용. 같은 커밋/해시이면 변경 없음. 자동 시작·health 대기 없음 |
| `Apply -Bundle <ZIP> -Commit <40자리 SHA> -Resume` | promote에서 중단된 실제 적용의 폴더를 사용자가 옮긴 뒤, 같은 ZIP·기록·전체 파일을 대조해 완료 기록만 남김. 파일 이동/추출·자동 시작 없음. `-CheckOnly`를 함께 쓰면 읽기 검증만 수행 |
| `Backup -Summary` | 정상 종료된 등록 서버의 DATA_DIR·키·설정을 기존 내부 백업 경로에 복사하고 파일 해시와 DB를 확인. 프로그램 적용·서버 시작·데이터 원복 없음 |
| `Restore` | **직전 적용 전 프로그램 상태**로 한 번 되돌림. 최초 적용의 직전 상태는 원래 Open WebUI. 복원 뒤 같은 Restore는 변경 없음 |
| 기존 Start / Stop / Status | 같은 interpreter/cwd/데이터로 시작·정상 종료·상태 표시. 실제 앱 원본/사내 수정 여부와 적용 커밋을 구분 |
| `Start -UseWindowsCA` | 종료된 서버에 Windows 신뢰 CA 스냅샷을 선택하고 시작. 이후 일반 Start에서도 재사용. [SSL 복구 절차](#ees-start-windows-ca) |

일상 흐름은 **Upgrade → 변경 부분 확인**이며, 내부에서 전달물·사전 확인을 마친 뒤 필요한 경우에만 Stop → 검증 Backup/기록 → Apply → Start를 실행합니다. 수동 Apply도 같은 순서를 따릅니다. 사전 확인이 실패하면 서버를 중지하지 않습니다. 적용 실패 시 결과에서 멈추며 필요하면 사용자가 상태를 확인하고 명시적 Resume 또는 Restore·Start를 실행합니다. 기존 Start의 한 번의 health 대기만 사용하며 같은 실패를 자동 반복하지 않습니다.

전달물은 기존 CI·Git 전달 방식을 재사용합니다. `Apply/Restore/Start/Stop/Status -Summary`는 상태·변경 여부·적용 커밋·실패 단계·프로그램 선택을 한 줄로 출력합니다. `-Summary`를 사용한 Apply/Restore/Start/Stop의 마지막 상세 결과는 `state_root/last-operation.json`에 저장하며, CheckOnly와 Status는 결과 파일이나 잠금을 쓰지 않습니다. 상세 결과 저장이 실패하면 `report=unavailable`로 표시하므로 이전 파일을 새 결과로 해석하지 않습니다. 파일 적용과 실제 기동 결과를 구분하고 외부 전달은 **마지막 요약과 화면 확인 1~2줄**로 제한합니다. 이미 실행한 결과를 요약 형식 때문에 다시 측정하지 않습니다. Tool/Skill/Prompt는 지금처럼 바뀐 항목만 기존 ID에 반영하며 자동 API 동기화는 추가하지 않습니다.

#### 필요한 최소 실패 처리

- 쓰기 전에 버전·원본 기준·wheel 해시/RECORD·동일한 의존성 요구를 확인합니다. 추출은 고정 purelib wheel의 앱/metadata만 허용하고 경로 이탈·중복·링크·`.data`/스크립트 배치/`.pth` 등 범용 설치 동작은 거부합니다.
- 서버 종료·기존 관리 프로세스 식별·포트 확인과 기존 작업 잠금을 재사용합니다. 식별되지 않은 프로세스를 종료하지 않으며 파일 잠금이면 적용을 멈춥니다.
- 임시 앱 폴더 검증을 마친 뒤 직전 프로그램을 한 개 보관하고 교체합니다. **여러 파일 교체를 원자적이라고 주장하지 않습니다.** 기존 상태 파일에 적용 미완료를 먼저 기록하고, 성공한 경우에만 완료로 바꿉니다.
- 적용 중 중단되면 Start를 차단합니다. 명시적인 Restore로 되돌리거나, Apply의 promote 단계에서 사용자가 실제 폴더 이동을 마친 경우에만 [Apply -Resume](#ees-wrapper-manual-promote)으로 전체 파일/기록을 검증해 완료할 수 있습니다. 다른 단계·남은 staging·다른 ZIP/기록·손상 파일은 재개하지 않습니다. Start의 수정본 선택·완료/일치 검사는 기존 already_running 빠른 반환보다 먼저 수행하며 Stop은 미완료 기록·보관본·소유자를 지우지 않습니다.
- Restore는 잠금 내용이 저장된 미완료 작업의 소유자 PID·생성시각과 일치하고 그 프로세스의 종료가 확인된 경우에만 해당 잠금을 회수합니다. PID만 있는 구형 잠금·식별 불가·기록 불일치는 제거하지 않고 중단합니다. 별도 잠금 정리 명령이나 백그라운드 복구는 추가하지 않습니다.
- Restore는 보관본·기록을 대조해 복원하며 손상·예상 밖 변경이면 덮어쓰기를 멈춥니다. DB 전체 복구·작업 전체 자동 재시도·여러 릴리스 이력 관리로 확대하지 않습니다. Windows의 일시적인 프로그램 폴더 rename 거부에만 아래의 제한된 재시도를 적용합니다.
- 프로그램 선택은 기존 배포 기록에서 관리하되 `original` Python 사용을 “원본 앱 실행”으로 오표시하지 않습니다. 새 기록 형식은 구형 도구가 거부하도록 하고, 새 방식 채택 후 옛 Prepare/Deploy/Rollback/ProbeImports와 혼용하지 않습니다. 이전 실패·배포 기록은 보존합니다.

#### 구현 범위와 완료 기준

아래 1·2의 구현·검증을 완료했습니다. [2026-09-08 설계 검토](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-design)와 [2026-09-09 구현 검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-implementation)을 구분합니다. 3은 사내 수동 폴더 변경 뒤 Apply -Resume·수정본 Start 성공과 이름·로고 변경, 기존 대화 유지, 평소 Jira·Confluence·GitHub 조회 정상을 2026-09-09 사용자 보고로 확인했습니다. 이는 해당 적용과 사용 흐름의 성공이며 보고 이후의 실시간 가동이나 rename/SSL 원인 해소를 뜻하지 않습니다. [최신 사내 결과](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-manual-resume).

| 순서 | 작업 | 완료 기준 |
|---|---|---|
| 1 | 기존 검증/빌더를 재사용해 앱 파일 적용·보관·Restore와 상태 기록 구현 | 원본 설치·의존성·데이터/키를 변경하지 않고 정상 적용/중복 적용/직전 복원이 동작 |
| 2 | 기존 launcher·Start/Stop/Status에 앱 선택 통합, Windows/Linux Python 3.11 검사 | 코드·metadata·정적 파일이 같은 앱을 선택하고 의존성은 기존 환경 사용. 부분 실패·오류·구형 명령 혼용은 기동 전에 차단 |
| 3 | 검토된 변경을 main에 반영하고 사내 한 번 적용 | 짧은 블록으로 사전 확인·적용·기동 수행 후 이름/아이콘·기존 대화·대표 연동 한 흐름 확인. 1~2줄 보고로 끝내고 이전 전수 검사는 반복하지 않음 |

필수 검증은 정상 적용/Restore·같은 수정 재적용, 원본/metadata/해시 불일치·누락, 교체 도중 오류/중단·파일 잠금, Stop 뒤에도 미완료 차단 유지, 원본 패키지/의존성/합성 데이터/키 보존입니다. 실제 Open WebUI wheel의 코드·정적 파일·metadata 일치도 확인합니다. 전체 pandas 재검사·새 후보 배포·기존 인증/저장/20회 안정성 시험은 이 구현의 통과 조건이 아닙니다. 사내 실제 기동 전에는 기능 구현·합성 검증 성공을 배포 성공으로 기록하지 않습니다.

| 코드 위치 | 책임 |
|---|---|
| `scripts/build_ees_webui.py`, `branding/ees/` | 기존 사내 수정 원본·자산·wheel 생성 재사용 |
| `scripts/ees_webui_customization.py` (신규 한 모듈) | 고정 앱 파일 준비·적용·직전 복원. 범용 패키지 관리자나 별도 서비스가 아님 |
| `scripts/manage-ees.ps1`, `scripts/manage_ees.py` | 두 작업 연결·기존 설정/잠금/상태 재사용·구형 전환과 혼용 차단 |
| `scripts/ees_deploy_process.py` | 현재 시작/종료 유지, 앱 경로 선택과 시작 전 일치 확인 |
| `scripts/ees_deploy_release.py`, `tests/` | 기존 전달물 검증 재사용·필요한 함수 분리와 위 변경 범위 검사 |

별도 프로젝트·폴더 계층·플러그인 시스템·대시보드를 만들지 않습니다. 예전 후보 코드나 증거는 삭제하지 않고 현재 절차에서 제외합니다. [설계 검토와 미확인 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-design), [현재 작업 상태](../STATUS.md).

| 변경 종류 | 배포 단위 | 원복 기준 |
|---|---|---|
| 모델 이름·소개·빠른 제안 | 기존 모델 ID의 메타데이터. [소개·제안 적용](#first-use-entry), 프로필은 [EES 아이콘](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/assets/favicon.png) | 반영 전 이름·소개·제안·프로필만 복구 |
| 공통 Prompt·Skill·Tool | 커밋별 Agent Pack ZIP에서 바뀐 항목만 기존 ID에 반영 | 실제 적용했던 직전 커밋의 해당 항목 |
| 서비스 이름·아이콘·대화 스타일 | EES Work의 새 `open_webui-0.11.3+ees.7-py3-none-any.whl`과 브랜딩 manifest. 기존 ees.1/ees.2/ees.3/ees.4/ees.5/ees.6 보관본은 Restore에 사용 | 변경 전 프로그램 복원·같은 DATA_DIR/키/접속 설정 유지. [Apply/Restore 안내](#ees-wrapper-apply) 사용 |

<a id="ees-accept64-guard"></a>

#### WinError64 수신 보호와 정지 전 확인

09-14 장애의 임시 복구 이후 [PR #35](https://github.com/knadalkim-a11y/team-agent-poc/pull/35)의 검증·병합·승인된 사내 보호 적용까지 확인했습니다. 현재 보호 적용·기동 health는 확인됐고 유휴 이후 안정성은 미확인입니다. 이미 완료한 진단·적용·재시작을 반복하지 않으며 다음 자연 유휴 이후 접속 유지 여부만 확인합니다. 실제 적용 원본·사용자 보고·과거 실패는 [검증 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#accept64-guard-20260914)에서 관리합니다.

기존 래퍼는 원본·커스터마이즈 모두 자식 기동에서만 [수락 보호](../../scripts/ees_deploy_accept.py)를 설치합니다. 검토한 Windows CPython 3.11 `IocpProactor.accept` AST·필요 메서드·오류 상수가 다르면 WebUI import 전에 중단합니다. WinError64는 실패한 연결 소켓을 닫고 0.1초 뒤 재수락합니다. 다른 오류는 전파하고 취소·수신 종료 때 재시도하지 않습니다. 로그는 고정 오류 번호와 1·2·4·8…회 누계만 남깁니다. Proactor의 비동기 subprocess 지원과 원래 종료·식별 경계를 유지합니다. 시스템 Python·패키지·DB·키·등록 주소는 바꾸지 않습니다.

`Start -CheckOnly -Summary`는 실행 중인 서버에서도 등록 Python의 호환성을 읽기 전용으로 확인합니다. 앱 import·포트 바인드·Stop·health 대기·기록 쓰기를 하지 않습니다. `guard=compatible`은 적용 가능성이고, 새 Start의 `guard=win64_retry`는 현재 자식 로그의 보호 설치 표시입니다. 기존 프로세스에 Start만 실행해 `already_running`을 받은 것은 보호 적용 증거가 아닙니다. 보관된 과거 로그는 재사용하지 않습니다.

아래는 **향후 별도로 승인된 적용 시점용** 절차이며, 이번 적용 성공 뒤 다시 실행할 명령이 아닙니다. 그 시점의 검증된 main·변경 범위를 먼저 확인하고 기존 checkout·등록 환경을 사용합니다. Update 이후 호환성 확인이 실패하면 Stop 전에 끝납니다. 코드 전송은 파일 실행을 사용하며 PowerShell `python -c`로 Python 소스를 전달하지 않습니다. 기존 포털 프로그램 교체·ApplyDemo·모델 변경은 포함하지 않습니다. Update 결과의 `next=upgrade`만으로 추가 Upgrade를 실행하지 않습니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location "$env:USERPROFILE\team-agent-poc"
    .\scripts\manage-ees.ps1 -Action Update
    .\scripts\manage-ees.ps1 -Action Start -CheckOnly -Summary
    .\scripts\manage-ees.ps1 -Action Stop -Summary
    .\scripts\manage-ees.ps1 -Action Start -HealthTimeout 120 -Summary
}
```

성공 기준은 사전검사의 `guard=compatible`, 마지막 Start의 `result=ok running=true guard=win64_retry`입니다. Start는 등록 프로세스와 프록시 없는 로컬 `/health`를 확인하며 응답하면 120초 전에 즉시 끝납니다. 실패하면 후속 실행·강제 종료·자동 재시작 없이 중단합니다. 마지막 성공 또는 실패 EES 줄 하나만 전달하며 상세 기록은 기존 state_root에 보존합니다. 이후 평소 유휴 시간을 지난 뒤 접속 유지 여부를 별도로 확인해야 재발 방지의 실환경 효과를 판단할 수 있습니다. 단기 health 성공을 장기 안정성으로 기록하지 않습니다.

<a id="ees-start-windows-ca"></a>

#### Start에서 Windows 신뢰 인증서 사용

**이 옵션이 main에 반영되고 해당 CI가 통과한 뒤 사용합니다.** 현재 Apply/Restore 래퍼에서 `health_timeout`과 `cert_verify_failed`·다운로드·모델 캐시 누락 신호가 함께 나타나면, 등록된 환경이 Windows의 사내 인증서를 사용하지 못하는지 확인합니다. 2026-09-09의 [진단 결과와 이전 CA 비교](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-start-health-followup)는 이 복구 경로를 뒷받침하지만 정확한 모델·다운로드 주소와 최초 서버 종료 원인은 아직 미확인입니다.

현재 PowerShell의 인증서 환경변수만 바꿔도 Start는 등록한 환경을 복원하므로 그 값이 서버에 전달된다고 가정하지 않습니다. `Start -UseWindowsCA`는 기존 Python으로 Windows ROOT/CA와 기본 경로의 신뢰 인증서를 읽고 검증한 PEM을 `state_root/trusted-ca/<sha256>.pem`에 저장합니다. 해시는 기존 배포 기록의 `runtime_ca_sha256`에 보존하고, 서버 자식 환경의 `REQUESTS_CA_BUNDLE`·`SSL_CERT_FILE`만 바꿉니다. 등록 config/DPAPI·원본 Python·패키지·DB·키·시스템 신뢰 저장소는 수정하지 않으며 TLS 인증서·호스트 이름 검증을 유지합니다. 명시적으로 별도 SSL 설정을 쓰는 클라이언트까지 바꾸지는 않습니다([HTTPX SSL 설정](https://www.python-httpx.org/advanced/ssl/)).

실행 중인 서버에는 새 CA를 적용할 수 없어 Stop이 먼저 필요합니다. 아래 블록은 기존 등록 계정의 PowerShell에서 **Update → Stop → CA 선택 후 Start**를 한 번 수행하며 앞 단계가 실패하면 멈춥니다. Tool·Prompt 갱신, Apply, 새 환경 설치는 필요하지 않습니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location "$env:USERPROFILE\team-agent-poc"
    .\scripts\manage-ees.ps1 -Action Update
    .\scripts\manage-ees.ps1 -Action Stop -Summary
    .\scripts\manage-ees.ps1 -Action Start -UseWindowsCA -HealthTimeout 120 -Summary
}
```

성공 기준은 마지막 Start의 `result=ok`, `running=true`와 기존 주소의 접속입니다. 마지막 EES 요약 한 줄과 접속 여부만 전달합니다. PowerShell 창은 열어 둡니다. 현재 실행 방식은 콘솔 분리를 보장하지 않으며, 이것이 최초 종료 원인이었는지는 확인되지 않았습니다.

CA 선택은 health timeout 뒤에도 보존되고 이후 일반 Start·프로그램 Apply/Restore에서 유지됩니다. `Status.ca_mode=windows_snapshot`으로 선택을 확인하며, Windows 신뢰 저장소 변경을 반영하려면 서버를 Stop한 뒤 옵션을 다시 지정합니다. PEM이 없거나 변조되면 시작을 차단하고 Status는 `program_valid=false`로 표시하지만 Stop은 허용합니다. CA 내보내기/검증 실패나 사용 중인 포트에는 새 서버를 실행하지 않습니다. 신뢰 파일은 DATA_DIR와 별도이므로 운영 상태 폴더와 함께 보존합니다.

다시 실패하면 마지막 EES 줄의 실패 단계만 전달하고 같은 긴 대기나 재설치를 반복하지 않습니다. 인증서 해결만으로 모든 다운로드 호스트 접근·모델 캐시 확보가 보장되지는 않습니다. 캐시가 없다는 신호가 있는 동안 오류를 숨기려고 offline 모드부터 켜지 않습니다. 구형 후보 `Deploy -UseWindowsCA`를 현재 복구 절차로 사용하지 않습니다.

<a id="ees-portal-name"></a>

#### 서비스 이름 변경 — 현재 EES Work와 이전 EES Portal

**현재 ees.7:** 서비스 표시 이름은 **EES Work**입니다. 기존 `WEBUI_NAME`이 `EES Assistant` 또는 `EES Portal`인 경우 프로그램에서 EES Work로 표시하고, 별도로 지정한 다른 서비스 이름과 기존 Workspace Assistant 모델의 이름·ID는 보존합니다. 브라우저 제목·로그인/초기 화면·서비스명 알림·아이콘 접근성 이름에 적용하며 `/_ees7/`로 이전 정적 자산 캐시와 구분합니다. 적용 순서는 [현재 업무 통합 안내](#ees-work-demo)의 Update → Upgrade → ApplyDemo를 따릅니다.

**이전 변경 기록(2026-09-09, ees.2):** 아래 Portal 변경·확인은 당시 이력이며 EES Work 표시 확인으로 바꾸어 해석하지 않습니다.

2026-09-09 요청에 따라 서비스 표시 이름을 **EES Portal**로 변경합니다. 브라우저 탭·로그인/초기 화면·서비스명을 쓰는 알림/채널 제목과 SVG 접근성 이름이 대상입니다. 새 브랜딩은 `0.11.3+ees.2`, frontend 경로는 `/_ees2/`로 구분해 기존 JavaScript 캐시와 섞이지 않도록 합니다. E 아이콘 그림과 기반 Open WebUI 0.11.3·Python·의존성은 유지합니다.

등록된 환경의 WEBUI_NAME이 옛 이름 `EES Assistant`이면 당시 프로그램이 `EES Portal`로 표시합니다. config/DPAPI를 직접 수정하지 않으며 별도로 지정한 다른 이름은 보존합니다. 기존 ees.1 보관본을 Restore하면 그 프로그램의 이름 규칙으로 돌아갑니다. 래퍼 Update 직후에도 설치된 이전 버전을 시작·검증·복원할 수 있도록 선택 기록의 버전별 metadata/RECORD/frontend 경로를 확인합니다. 당시 새 Apply 전달물은 ees.2였으며, 현재 새 배포는 [ees.7 EES Work 공장별 업무 트리](#ees-work-demo)를 사용합니다. 메타데이터와 캐시 경로가 섞인 프로그램은 거부합니다.

서비스 이름과 채팅에서 선택하는 **EES Assistant Workspace Model**은 구분합니다. 이름 변경 자체는 모델 ID·표시 이름·Prompt·Skill·Tool 연결과 공통 정책 범위를 바꾸지 않습니다. WO 목업의 서비스 표기는 Tool v0.1.7에서 EES Portal로 바뀌었고 현재 v0.1.8은 [ApplyDemo](#demo-assets-deployment)로 기존 지원 등록본의 코드와 공통 업무 패널을 함께 갱신합니다. 새 Tool 등록이나 WO 지침 재입력은 필요하지 않습니다.

**반영 순서:** main 반영 및 해당 CI 성공 → [Upgrade 실행](#ees-wrapper-upgrade) → 브라우저 새로고침 → 기존 WO Tool 코드 갱신. Upgrade가 새 프로그램 ZIP과 원본 커밋을 선택하며 이미 선택한 Windows CA를 재사용합니다. 자동 다운로드 경로를 사용할 수 없어 수동 전달하는 경우 아래 Apply 안내를 따릅니다. 이전 `EES-demo-4a8779bbf3ee.zip`은 새 이름이 없어 이번 Portal 적용에 재사용하지 않습니다. WO Tool 등록 코드는 이번 Upgrade가 자동 반영하지 않습니다.

확인은 브라우저 탭/로그인 화면의 EES Portal 표시와 기존 대화 접근, 갱신한 업무 패널의 Portal 표기로 한정합니다. 일반 조회·인증·정책 검사를 다시 처음부터 수행하지 않습니다. 실제 사내 적용은 [STATUS](../STATUS.md), 준비·검증은 [변경 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-portal-name)에서 구분합니다.

<a id="ees-chat-theme"></a>

#### 승인한 대화창 시안 적용

2026-09-10 사용자가 확인한 목업의 글꼴·색상·간격을 EES Portal `0.11.3+ees.3`에 처음 적용했으며, `0.11.3+ees.4`에서 아래 가로 폭·크기 조절 피드백을 반영했습니다. ees.5/ees.6을 거쳐 ees.7과 이번 ees.8에서도 기존 대화와 오른쪽 업무 패널을 유지합니다. 이번 공장별 업무 트리와 Workspace 업무 절차는 기존 WebUI의 글꼴·버튼·입력창·탭 스타일을 따릅니다. 밝은 화면과 어두운 화면을 지원하며 메시지 내용·모델 호출 방식·업무 패널의 열림 방향과 기존 너비 조절을 유지합니다. 실제 답변의 제목과 문단 구성은 모델 응답을 따르며 목업의 예시 분석 결과를 삽입하지 않습니다.

시안에 선언한 Inter와 Noto Sans KR를 고정 공식 wheel에서 그대로 가져와 현재 `/_ees7/fonts/`에서 제공합니다. 사내 브라우저가 외부 폰트 서버에 접속하거나 사용자 PC에 폰트를 설치할 필요가 없습니다. 기존 `STATIC_DIR` 설정과 별개로 제공하고 `custom.css` 파일은 보존합니다. [전용 CSS](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/ui/chat-theme.css)와 [폰트 출처·라이선스](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/branding/ees/ui/font-licenses.txt)는 프로그램에 포함되며 새 브라우저 캐시 경로 `/_ees7/`를 사용합니다. 목업 당시 PC에서 실제 선택된 설치 폰트·화면 배율은 측정하지 않았으므로 픽셀 단위의 동일성까지 확인한 것으로 기록하지 않습니다.

<a id="ees-chat-width-resize"></a>

**1920×1080 화면과 패널 크기 조절:** 글꼴·업무 패널 변경을 확인한 사용자 피드백에 따라 기본 본문과 입력창의 최대 폭을 672px에서 **1024px(64rem)**로 넓혔습니다. 기본 배율에서 좌우 여백을 제외한 본문 공간은 약 968px입니다. 오른쪽 패널을 넓히거나 브라우저 창이 좁아지면 남은 대화 영역에 맞춰 축소되고 기존 와이드 모드도 유지합니다. 글꼴·색상·본문 크기는 바꾸지 않습니다.

분석 과정 패널의 크기 조절 손잡이에 포커스가 갈 때 높이 전체에 강제로 그리던 파란 테두리를 제거했습니다. 마우스·터치 조절은 테두리 없이 작동하고 키보드 Tab으로 이동할 때만 작은 손잡이에 포커스를 표시합니다. 방향키·Home·End 조절, 패널 폭 기억과 닫기 동작은 유지합니다. [피드백·검증 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-chat-width-resize).

**이 UI 수정은 사내 적용과 두 항목의 정상 표시까지 사용자 확인을 받았습니다.** 기존 사용자는 아래 적용을 반복하지 않습니다. 새 대상에 적용할 때만 main CI와 프로그램 산출물 생성을 확인하고 아래 순서를 사용합니다. ApplyDemo는 [현재 관리 목록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/ees-demo.json)의 자산으로 분석 패널·전문 도구 호환을 먼저 반영하고, Upgrade가 프로그램을 갱신합니다. 앞 단계가 실패하면 멈추며 저장된 연결·인증·설정을 재사용합니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location (Join-Path $env:USERPROFILE 'team-agent-poc')
    .\scripts\manage-ees.ps1 -Action ApplyDemo
    .\scripts\manage-ees.ps1 -Action Upgrade
}
```

성공 뒤 브라우저에서 `Ctrl+F5`로 완전히 새로고침합니다. 1920×1080의 기본 대화에서 본문·입력창 폭과 분석 과정 패널의 마우스 크기 조절 표시를 확인합니다. 이미 확인한 글꼴·패널 기능을 처음부터 다시 검사하지 않습니다. 외부에는 마지막 EES 결과와 화면 확인 여부만 1~2줄로 전달합니다. 실패 시 마지막 요약의 stage/code를 기준으로 기존 복구 절차를 사용하며 과거 promote 복구 블록을 반복 실행하지 않습니다. 프로그램을 Restore하면 직전 스타일로 돌아가고 갱신한 전문 도구는 이전 ees.1/ees.2/ees.3에서도 동작합니다. [검증과 사내 적용 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-chat-theme).

<a id="ees-update-failure-causes"></a>

#### 반복 실패 조치와 보존 로그의 읽기 검사

기존 UI 수정은 정상 확인됐습니다. 이번 래퍼 수정은 Windows 종료 경합·잘못된 대기 상태 처리와 오류 기록 누락을 보완합니다. 정상 종료 실패를 자동 강제 종료로 바꾸거나 Python·의존성·DB·키를 다시 만들지 않습니다. [실패별 원인·조치와 미확정 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-update-failure-causes).

실패 요약은 `operation/reason`, Windows 숫자 오류, 경과 시간·한도와 알려진 코드 위치를 표시합니다. `last-operation.json`은 최신 작업 결과이고 `last-failure.json`은 최신 실패를 이후 성공과 구분해 보존합니다. 파일은 사내에 남기며 원문을 외부로 옮기지 않습니다.

2026-09-11 사용자의 Update 성공과 보존 종료 실패 로그 검사를 확인했습니다. 전체 28,850바이트에서 지정 accept/Win64·TLS·기동 완료 표시는 모두 false였으며, 추가 오류 위치 확인까지 완료했습니다. `startup_complete=false`는 문구 부재이고 현재 서버의 기동 실패를 뜻하지 않습니다. `source=stop_failure`를 앞선 접속 장애와 같은 서버·같은 원인으로 가정하지 않습니다.

오류 종류는 `KeyboardInterrupt,other,ValueError,OperationalError`, 첫 공개 위치는 `sqlalchemy/util/_concurrency_py3k.py:196:greenlet_spawn`, 마지막 위치는 `sqlalchemy/dialects/sqlite/aiosqlite.py:339:_handle_exception`이었습니다. 이 목록은 중복 제거한 종류이며 전체 예외 순서·인과관계가 아닙니다. 고정 소스의 마지막 위치는 활성 연결 부재 오류의 변환 지점으로, 중단 뒤 정리 과정의 후속 오류 가능성은 있으나 최초 장애 원인은 미확정입니다.

**이전 검사는 마쳤으므로 반복 실행하지 않습니다.** Update의 `next=upgrade`는 일반 안내로, 이 결과만으로 Upgrade를 다시 실행할 이유가 아닙니다. 정상 확인된 구성을 유지하고 자연 재발 시 이미 보완한 실패 기록으로 판단합니다. 당시 읽기 검사·한시적 두 줄 조회의 원문은 [고정 커밋](https://github.com/knadalkim-a11y/team-agent-poc/blob/5c6926b943e6c7a0d7785403d19f604686724c65/docs/03-openwebui-native-agent.md#ees-update-failure-causes), 실행 결과·소스 대조·한계는 [기존 평가 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-update-failure-causes)에 보존합니다.

새 실패에서도 보존된 해당 실패 기록을 먼저 확인합니다. `truncated=true`·`status=unavailable`이면 오류 부재로 판정하지 않고, 현재 서버 로그나 최신 로그로 임의 대체하지 않습니다. 외부 전달은 기존 마지막 요약의 필요한 항목 1~2줄로 제한합니다.

**2026-09-18 `port_check / port_bind / 10048` 재발 방지:** ees.10 시험 Upgrade에서 기존 서버 Stop 뒤 프로그램 Apply 전에 이 오류가 발생했고, 사용자는 Restore 없이 기존 프로그램을 Start 한 번 실행해 정상 서비스를 복구했습니다. 당시 main은 Windows bind를 한 번만 확인했으므로 일시적인 10048도 즉시 실패했습니다. 수정본은 **Windows operational bind의 10048만** 0.25초 간격, 총 10초·최대 40회 추가 확인하며 실패 소켓을 먼저 닫습니다. 계속 점유되거나 10013/10049·socket 생성/종료 오류이면 기존처럼 중단합니다. Windows 포트 공유, 다른 프로세스 종료, 자동 Restore는 추가하지 않습니다. [사건·수정·검증](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#windows-port-bind-10048-20260918).

같은 실패가 **프로그램 적용 전에** 다시 발생하면 Upgrade를 반복하지 않습니다. 먼저 `Status -Summary` 한 번으로 현재 선택 프로그램·`running`·미완료 적용 여부를 확인합니다. Status가 기존 프로그램을 정상 선택하고 `running=false`이며 미완료 Apply가 없으면 `Start -Summary`를 한 번 실행해 기존 서비스를 복구합니다. Start가 성공하면 Restore를 추가로 실행하지 않습니다. 프로그램 선택 불일치·미완료 적용·지속 포트 점유가 보이면 Start/Restore를 추측해 반복하지 말고 마지막 요약으로 중단 지점을 판단합니다. 수정본 재배포는 병합된 최종 main의 고정 SHA를 사용합니다.

<a id="ees-stop-recovery"></a>

#### 승인된 Upgrade 종료 실패의 한 번 복구

**이번 사건은 복구·적용·기동과 실제 화면 확인까지 완료했습니다.** 사용자가 넓어진 기본 대화창과 분석 패널 드래그 시 파란 테두리 제거 모두 정상이라고 확인했습니다. 아래 명령은 사건의 절차 기록이며 다시 실행하지 않습니다. [적용·화면 확인 결과](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-stop-recovery).

2026-09-10의 `c099e427f62b / process_stop / operation_failed / changed=false` 사건에 대한 명시적 사용자 승인 범위입니다. 프로세스가 살아 있고 접속 포트는 없으며 로그에 KeyboardInterrupt가 있었지만, 그 문자열로 최초 원인이나 종료 신호 전달 성공을 확정하지 않습니다. 이 복구를 일반 Stop·Upgrade의 자동 대체 절차로 사용하지 않습니다. [사건과 확인 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-stop-recovery).

[복구 코드](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/ees_deploy_stop_recovery.py)는 실패/registry 스냅샷, 보관 ZIP의 source commit·무결성, 현재 프로그램·환경·빈 포트를 먼저 검사합니다. 명시 플래그가 있고 상태가 그대로일 때만 검증된 서버 한 개를 동일 Windows 핸들에서 종료합니다. CPython venv 실행기 아래의 단일 실제 서버인 경우 부모/자식 관계·실행 파일·생성 시각을 확인하여 실제 서버만 종료하고 실행기의 자연 종료를 기다립니다. 알 수 없는 자식·상태 변경·식별 실패·종료 실패·포트 점유는 적용 전에 중단합니다. 프로세스 이름 전체, 임의 자식 트리, 콘솔 창을 종료하지 않습니다.

**복구 코드의 Windows/Linux CI와 main 반영을 확인한 뒤**, 기존 등록 계정의 PowerShell에서 아래를 한 번 실행합니다. Update가 마지막 결과를 바꾸므로 **실패와 registry를 먼저 사내 요청 파일에 보존**합니다. 요청 파일·원래 로그·기존 ZIP은 사내에 남깁니다. 이후 새 다운로드 없이 보관 ZIP으로 기존 Apply→Start 경로를 실행하며 Python·의존성·DB·키를 재생성하지 않습니다. 실제 강제 종료에서는 앱의 미완료 정리 작업이 중단될 수 있습니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $repo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $cfg = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
    $c = Get-Content -Raw -Encoding UTF8 $cfg | ConvertFrom-Json
    $failureJson = Get-Content -Raw -Encoding UTF8 (Join-Path $c.state_root 'last-operation.json')
    $last = $failureJson | ConvertFrom-Json
    if ($last.action -ne 'upgrade' -or $last.result.stage -ne 'process_stop' -or $last.failed -ne $true) {
        throw 'Saved stop failure changed; recovery stopped.'
    }
    $registryJson = Get-Content -Raw -Encoding UTF8 (Join-Path $c.state_root 'deployment.json')
    $request = Join-Path $c.state_root ('stop-recovery-' + [guid]::NewGuid().ToString('N') + '.json')
    $json = '{"failure":' + $failureJson + ',"registry":' + $registryJson + '}'
    [IO.File]::WriteAllText($request, $json, [Text.UTF8Encoding]::new($false))
    & (Join-Path $repo 'scripts\manage-ees.ps1') -Action Update
    & $c.source_python -I -B (Join-Path $repo 'scripts\ees_deploy_stop_recovery.py') `
        --config $cfg --request $request --commit c099e427f62bcdb752fe4321e39223915cac035a `
        --terminate-recorded-process --health-timeout 120
    if ($LASTEXITCODE -ne 0) { throw 'EES recovery stopped; use the final EES result.' }
}
```

성공 기준은 마지막 `EES action=recover_stop result=ok ... running=true`와 Ctrl+F5 후 폭·드래그 표시 확인입니다. 외부에는 마지막 결과와 화면 확인 여부만 1~2줄로 전달합니다. 실패하면 블록을 반복하거나 요청 파일·잠금을 지우지 않고 마지막 `stage/code/operation/errno/winerror`로 이어갑니다. 종료가 성공하고 Apply/Start가 실패한 상태도 별도로 남기며 자동 Restore·다른 서버 시작을 하지 않습니다. 이번 복구 준비와 실제 사내 실행 성공·원인 해결은 구분합니다.

<a id="v4-stop-recovery-20261001"></a>

#### 10-01 V4 재배포 종료 실패 복구

이번 사용자 Status는 `commit=713ed5e4e5dc, program=customized, running=true`이고 등록 포트 listener는 false다. running은 등록 프로세스의 신원 확인이지 접속 정상 판정이 아니다. UI 수정본 `3a51f9d2bc604e768a59a522d6f34a34c2cb05d3`는 아직 적용되지 않았다. 현재 병합·재배포 요청에 따른 한 번 복구이며 위 09-10 c099 명령·승인을 재사용하지 않는다. [사건·검증·원격 검사 한계](../../evals/v4-ui-20260930.md#v4-stop-timeout-20261001).

PR70에서 복구 helper에 기존 검증 백업을 추가했다. 이후 첫 복구는 `configuration/retained_bundle_mismatch, changed=false, terminated=false, backup=unverified`로 종료·백업 전에 멈췄다. 시험 배포가 생성하는 `trial-build-*` 보관 경로를 기존 `upgrade-*` 전용 복구가 받지 못한 결함이며 다음 수정은 원래 실패의 `source_verification=local_trial`과 이 경로를 함께 확인한다. 상태 루트 직계 위치·정규 파일·파일명/commit·ZIP 내부 무결성과 기존 프로그램·환경·registry 검사는 유지한다. 파일을 옮기거나 실패 기록의 경로를 바꾸어 통과시키지 않는다.

일반 Stop/Upgrade는 강제 종료하지 않는다. 명시 복구는 실패/registry·프로그램·환경·보관 ZIP·빈 포트를 검사하고, 등록 PID/실행 파일/생성 시각과 단일 부모·자식 관계를 다시 확인해 실제 EES 서버 한 개만 강제 종료한다. 앱의 미완료 정리 작업은 중단될 수 있다. 종료 완료 뒤 DB/WAL·자료·키·설정 백업과 기록이 모두 성공해야 보관 ZIP Apply→Start/health로 이어진다. 불일치나 실패는 그 단계에서 중단하며 자동 Restore·재설치·다른 프로세스 종료를 하지 않는다.

실행 블록은 사내 등록 계정·기존 경로에서 다음 순서를 유지한다. **Update 전에** last-operation.json의 `action=upgrade`, `failed=true`, `stage=process_stop`, `changed=false`, `wrapper_commit=3a51…`, `process.reason=stop_timeout`, `process.operation=process_wait`를 확인하고 failure와 deployment.json을 UTF-8 `stop-recovery-<GUID32>.json`으로 보존한다. 이후 기존 manager의 `Update -Config`를 실행하고 병합 완료로 확인한 **새 복구 래퍼의 전체 SHA**와 HEAD·origin/main을 대조한다. Git 호출별 종료 코드를 확인하고 불일치하면 복구를 실행하지 않는다. 설치 프로그램과 래퍼 SHA를 혼동하지 않는다.

새 래퍼의 `ees_deploy_stop_recovery.py`는 등록된 source_python으로 `--config`, 보존한 `--request`, `--commit 3a51f9d2bc604e768a59a522d6f34a34c2cb05d3`, `--terminate-recorded-process`, `--health-timeout 120`을 받아 실행한다. 이 명시 플래그는 앞서 설명한 단일 서버 강제 종료에 대한 실행이다. 실패/로그/ZIP/요청 파일은 사내에 유지하고 외부로 보내지 않는다. CLI 종료 코드가0이 아니면 블록을 중단하고 재실행하지 않는다.

**retained_bundle_mismatch 보고 뒤의 재개:** 이전 블록을 그대로 반복하지 않는다. 최신 last-operation/last-failure는 recover_stop 오류로 바뀌었지만 원래 upgrade 실패와 registry는 먼저 작성한 `stop-recovery-<GUID32>.json`에 남아 있다. 보존 요청 중 정확한3a51의 local_trial/process_stop/changed=false/process_wait/stop_timeout 기록이 **한 개일 때만** 그 요청을 재사용한다. 최신 오류도 Update 전에 별도 사내 파일로 보존한다. 선택된 요청의 failure/registry·ZIP은 수정/재캡처하지 않는다. 새로운 수정 래퍼의 병합 SHA를 확인한 뒤 기존 요청으로 복구하며 잠금 아래 현재 registry가 달라졌거나 포트가 회복됐으면 종료 전에 멈춘다. 후보0개/여러 개·손상된 요청은 임의로 최신 항목을 고르지 않고 중단한다.

713→3a51의 agent-pack 및 자산 적용 코드에는 변경이 없어 이 프로그램 복구에서 ApplyDemo를 반복하지 않는다. 기존 사내 자산 등록 정상까지 확인했다는 뜻은 아니다. 성공 기준은 `action=recover_stop result=ok backup=verified commit=3a51f9d2bc60 running=true`이며, 이어 기존 페이지를 새로고침해 목록/상세 배치·Assistant·기존 대화와 저장 후 목록 복귀를 확인한다. 기존 실행을 단순 배포 확인 때문에 새로 시작하지 않는다. 사용자는 마지막 결과와 화면 확인만1~2줄로 전달한다. 실패 시 stage/code/backup/terminated로 다음 조치를 정하며 종료 원인 해결·UI 정상·사내 완료를 대신 주장하지 않는다.

<a id="ees-work-demo"></a>

#### EES Work 기존 UI 통합·적용·사용

EES Work는 기존 WebUI의 사이드바에서 공장별 업무를 고르고, **가운데 실제 AI 대화와 오른쪽 업무 패널에서 같은 진행 건을 다루는 기능**입니다. 기존 모델 선택·메시지 입력·스트리밍·첨부·대화 이력·문서 조회를 사용하며 서비스 표시 이름은 EES Portal에서 **EES Work**로 바뀝니다. 별도 시연 창과 모의 대화를 제공했던 ees.5는 [당시 구현 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-work-demo-integration-20260914)으로 보존합니다. 현재 기준은 [후속 UX 합의를 포함한 통합 지시](../mockups/ees-work/TASK.md)이며 [최초 목업 HTML](../mockups/ees-work/ees-demo-workspace.html)은 업무 예시의 참고자료입니다.

마지막 사내 UI 수락 대상은 `0.11.3+ees.8`·정적 자산 `/_ees8/`, 지정 자산은 Agent Pack v0.2.9입니다. [기능 폴더](https://github.com/knadalkim-a11y/team-agent-poc/tree/legacy-openwebui-final/agent-pack/skills/ees-work-demo)의 상태·액션과 기존 실제 대화를 유지하며, [승인한 사이드바 목업](../mockups/ees-work/ees-sidebar-refinement.html)의 표현·동작을 Native UI에 반영합니다. 09-14 ees.7 실행·v0.2.8 적용에 이어 2026-09-15 `9a90e19fb7f5`의 v0.2.9 ApplyDemo 1건 갱신 성공과 사용자 `ui ok / tree ok / font ok / chat ok` 보고로 이번 선택 영역·직계 펼침·글꼴/설명 행·대화/초안의 사내 확인을 마쳤습니다. 현재 실행 프로그램의 정확한 버전·원본 SHA는 별도로 보고되지 않았으며, Git·CI·실제 사내 반영은 [STATUS](../STATUS.md)와 [검증 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#sidebar-refinement-20260914)에서 구분합니다.

09-15에는 `87f3f2922a4a`의 ees.9 기동·지정 자산 적용·메인 채팅 업무 재시도 성공을 보고받았습니다. 이는 위 ees.8 화면 수락과 별도이며 후속 PR #52 화면의 실제 설치 확인을 뜻하지 않습니다. ees.9의 [조건부 자산 보호](#conditional-assets)와 [업무 서버·정책 분리](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workflow-refactor-20260915)는 유지합니다. 분리 파일은 프로그램 ZIP에 함께 들어가며 별도 수동 복사·사용자 자산 재등록·절차 재게시를 요구하지 않습니다. 기존 실행 어댑터가 없는 Tool 참조는 계속 미연결로 처리합니다.

09-17의 ees.10 / Agent Pack v0.2.11은 [업무 패널·대화 통합 설계](../mockups/ees-work/TASK.md#work-panel-chat-design-20260916)의 P/T/J 현황·첫 쓰기·선택 대상 계약을 함께 반영합니다. 프로그램과 관리 자산을 같은 원본으로 적용하며 [이번 시험 적용](#ees-work-panel-trial-20260917)에서 정확한 원본과 확인 항목을 안내합니다. 실제 배포·검사 여부는 [STATUS](../STATUS.md)와 [이번 검증 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#work-panel-chat-implementation-20260917)을 따릅니다.

**공동 작업 목표와 현재 범위:** ees.10까지는 사용자별 진행 건을 저장하며 다른 사용자가 같은 공장·시스템의 진행 건을 이어받는 기능은 아직 구현하지 않았습니다. 후속 합의는 [공장 → 시스템 → 업무의 공동 진행](../mockups/ees-work/TASK.md#ees-work-shared-target)입니다. 업무 진행·결과·이력을 함께 유지하되 개인 대화·첨부·개인 자격증명과 권한은 별도로 관리합니다. 현재 사용자별 격리를 해제하거나 기존 개인 결과를 자동 공개하는 절차로 해석하지 않습니다.

| 화면 | 사용하는 기능 |
|---|---|
| 기존 사이드바 | 공장·시스템 선택 → 셋업·운영·장애대응 → 프로세스·태스크·잡을 같은 사이드바에서 펼침, 진행 상태·적용 제외 확인 |
| 가운데 실제 대화 | 현재 업무 조회·설명·입력 수정·실행 요청, 일반 질문·기존 문서 조회 |
| 기존 오른쪽 업무 패널 | P의 단계별 내용·진행·문제 분포, T의 전체 J 목록·등록 조건/사유, J의 입력·결과·사용 구성·실행별 상세. [09-22 오른쪽 후속의 기록 범위](#ees-right-panel-20260922)와 실제 적용 상태를 구분 |
| 기존 워크스페이스 | 모델·지식기반·프롬프트 등 기존 메뉴 유지, 업무 절차 탭에서 관리자 정의·도구·스킬/지침·공장 조건·게시 관리 |

**처음 적용하거나 프로그램이 이전 버전인 경우:** 2026년 9월에는 [고정 원본 시험 적용](#ees-wrapper-trial)을 사용하며 Upgrade가 지정 자산 적용까지 수행하므로 아래 일반 경로와 연달아 실행하지 않습니다. 아래는 EES delivery 검사와 프로그램 포함 산출물이 성공한 원본의 일반 경로입니다. Update·Upgrade·ApplyDemo는 등록된 주소·Python·DATA_DIR·키·인증·Git 프록시를 재사용합니다. 새 프로그램이 업무 서버 기능을 제공한 뒤 ApplyDemo가 지정 Tool과 기존 EES 관리 구역을 갱신합니다. 실패하면 다음 단계로 진행하지 않습니다. ees.10은 서버와 Workflow Tool의 계약을 함께 바꾸므로 프로그램과 지정 자산을 같은 원본으로 갱신하며 [조건부 자산 적용](#conditional-assets)의 보호를 유지합니다. 과거 정렬 충돌만 해결하는 [Update → ApplyDemo](#specialists-editor-format)와 이번 UI 프로그램 갱신을 구분합니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location (Join-Path $env:USERPROFILE 'team-agent-poc')
    .\scripts\manage-ees.ps1 -Action Update
    .\scripts\manage-ees.ps1 -Action Upgrade
    .\scripts\manage-ees.ps1 -Action ApplyDemo
}
```

Upgrade는 프로그램·기동 상태를, ApplyDemo는 지정 자산 등록을 확인합니다. 성공 응답만으로 화면과 사내 모델의 실제 업무 호출까지 검증된 것은 아닙니다. 브라우저를 새로고침한 뒤 **EES 통합 Assistant**의 대화에서 아래 흐름을 확인합니다. 개인 모델의 선택·기존 연결은 유지하며, 해당 모델에 업무 Tool이 연결되지 않았다면 업무 실행을 지원한다고 가정하지 않습니다. 이미 등록한 ApplyDemo 관리자 인증을 재사용하고 자산 충돌은 수동 수정 내용을 덮어쓰지 않은 채 중단합니다. 실패 시 [기존 Upgrade 안내](#ees-wrapper-upgrade)·[자산 적용 안내](#demo-assets-deployment)의 마지막 `stage/code/next`만으로 이어갑니다.

<a id="conditional-assets"></a>

### ees.9 조건부 자산 적용

ees.9는 공통 자산 갱신과 다른 사용자의 편집이 겹칠 때 최신 저장을 덮지 않도록 서버에서 확인합니다. Git에 없는 사용자 Skill/Tool/모델·연결·권한·개인 설정을 유지하며 관리 ID와 필드만 갱신합니다. 보호는 같은 로컬 DB를 쓰는 단일 프로세스/worker에 한정되고, 같은 DATA_DIR/DB의 두 번째 수정 프로그램은 기동을 거절합니다. 임의 외부 DB 쓰기나 보호 미적용 원본 서버의 동시 실행은 지원하지 않습니다. 일반 UI 편집기 두 개의 오래된 폼 충돌까지 해결하는 기능은 아닙니다.

**처음 반영:** 해당 구현의 main 병합·Linux/Windows CI·프로그램 포함 산출물 성공을 [STATUS](../STATUS.md)에서 확인한 뒤, 기존 등록 계정과 checkout에서 실행합니다. 현재 등록 Python·주소·DATA_DIR·키·인증을 재사용합니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    .\scripts\manage-ees.ps1 -Action Update
    .\scripts\manage-ees.ps1 -Action Upgrade
    .\scripts\manage-ees.ps1 -Action ApplyDemo
}
```

- `conditional_write_unavailable`, `changed=0`, `next=upgrade`: 보호 API가 없거나 지원 환경이 아니므로 자산을 쓰기 전에 멈춘 상태입니다. 무조건 POST나 옛 ApplyDemo로 우회하지 않고 프로그램/기동 상태를 확인합니다.
- `concurrent_edit`: 조회 뒤 대상이 바뀌었습니다. 다른 사용자의 새 값을 보존하고 현재 시도를 중단합니다. 편집을 마친 뒤 같은 ApplyDemo를 재실행하면 전체 사전 검사와 병합부터 다시 수행합니다. 관리 필드를 현장에서 바꾼 경우에는 `managed_field_conflict`가 계속 중단하며 강제로 덮지 않습니다.
- 응답 유실·부분 실패: 서버 쓰기가 끝났을 수 있으므로 기존 pending 기록과 재조회로 판단합니다. 이전 값 자동 덮어쓰기나 자산 전체 복원을 하지 않습니다. 프로그램 Restore 뒤에도 최신 사용자 자료·자산을 유지하며, 이전 프로그램에서 새 ApplyDemo 쓰기는 다시 차단됩니다.

새로고침 후 기존 사용자 Skill/Tool 한 개의 조회·지원 호출과 기존 대화를 한 번 확인합니다. 마지막 적용 요약과 `user_asset=ok chat=ok`처럼 실제 확인한 항목만 1~2줄로 전달합니다. 이미 확인한 사이드바 네 항목이나 장문의 서버 로그·사진을 반복 요청하지 않습니다. 새 보호 코드의 진단에는 원문을 기록하지 않고 native 저장 오류는 고정 응답으로 바꿉니다. Tool 갱신의 원문 debug 출력도 제거했습니다. 기존 WebUI 전체 예외 로그의 비밀정보 차단을 검증했다는 뜻은 아닙니다. [구현·검증 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#conditional-assets-20260915).

<a id="sidebar-refinement"></a>

**이번 사이드바 개선의 최소 확인:** main 병합·CI·프로그램 산출물 성공 후 위 Update → Upgrade → ApplyDemo를 한 번 실행하고 브라우저를 새로고침합니다. 기존 ees.7/v0.2.8 적용 성공·대화·계정·키는 그대로 이어갑니다. ApplyDemo는 새 프로그램에서 기존 전문 Tool이 동작하도록 정확한 ees.8 버전 허용을 반영합니다. 실패하면 기존 stage/code/next 요약으로 멈춘 지점부터 판단하며 복구·정렬본 진단을 자동 반복하지 않습니다.

- 공장/시스템이 한 선택 영역에 표시되고 목록에서 바꿀 수 있는지 확인합니다. 현재 값 재선택은 대화·작업을 전환하지 않아야 합니다.
- 프로세스를 열면 직계 태스크만 보이고, 태스크를 따로 열면 잡이 보이는지 확인합니다. 부모를 접었다가 다시 열어도 잡이 한꺼번에 다시 펼쳐지지 않아야 합니다.
- P/T/J 설명 행이 제거되고 노드 표식은 남으며, 기존 메뉴·새 트리·패널·Workspace의 글꼴이 자연스럽게 이어지는지 봅니다.
- 작성 중 메시지를 둔 채 업무 선택·패널 열고 닫기를 해도 초안과 기존 대화가 유지되는지 확인합니다.

결과는 `ui=ok tree=ok font=ok chat=ok`처럼 실제 확인한 항목만 한 줄로 전달합니다. 사내 모델 호출·공유 권한·유휴 안정성의 재검사를 이 화면 확인의 선행조건으로 늘리지 않습니다.

**2026-09-15 확인 완료:** 위 네 항목은 사용자가 모두 정상으로 보고했습니다. 이 보고를 마무리하기 위해 Upgrade·ApplyDemo·동일 화면 확인을 다시 요구하지 않습니다. 위 절차는 아직 이번 개선을 적용하지 않은 환경을 위한 안내로 유지합니다. [사용자 확인 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#sidebar-refinement-20260914).

아래는 최초 기능 적용의 대표 확인 순서이며, 이미 확인한 사용자에게 이번 UI 수정 때문에 전체 재실행을 요구하지 않습니다.

1. 기존 대화에서 사이드바의 **작업 공장**과 **시스템**을 선택하고 **셋업 → 신규 공장 횡전개**를 펼칩니다. 진행 중인 실행이 있으면 목록에서 이어가고, 없으면 **이 공장에서 시작**을 선택합니다. 태스크·잡이 같은 사이드바 안에 보이고 가운데 실제 대화와 현재 업무 경로가 유지되는지 확인합니다.
2. 사전준비·인프라 준비·설치 확인을 차례로 진행합니다. 사람의 확인이 필요한 잡은 해당 내용을 확인한 뒤 완료 처리합니다. DB 연결 확인 잡을 선택하고 대화로 “현재 DB 연결 확인을 실행해줘”라고 요청해 오른쪽에 같은 점검 결과가 표시되는지 확인합니다.
3. AP 연결 확인 첫 실행에서 상태 API 실패·후속 미수행을 확인하고 “왜 실패했어?”라고 묻습니다. AI가 실제 저장된 합성 점검 결과를 읽는지 확인합니다. 패널에서 재시도한 뒤 이전 실패 이력과 새 결과가 함께 남는지 봅니다. AP 실패 상태에서는 후속 인터페이스 점검이 차단되어야 합니다.
4. 다른 공장·시스템의 트리와 진행 상태를 확인하고 기존 실행으로 돌아옵니다. **실행 이력**에서 이전 실행을 열어도 가운데 대화와 현재 트리 상태가 바뀌지 않는지 봅니다. 헝가리 예시의 연계 미사용 잡은 적용 제외로 표시하고 완료 수·진행률 분모에서 제외해야 합니다.
5. 관리자 워크스페이스에서 모델·지식기반·프롬프트와 **업무 절차**를 오갈 때 새 탭이 깜빡이거나 중복되지 않고 기존 UI 글꼴·간격을 따르는지 확인합니다. 절차·입력 매핑·공장 조건을 저장·검증·게시한 뒤 새 실행만 새 버전을 사용하고 기존 실행의 트리·결과는 유지되는지 봅니다.
6. 패널을 닫고 일반 질문·기존 문서 조회를 이어갑니다. 같은 실행의 태스크·잡 이동과 다른 실행의 대화 전환에서 작성 중 문장이 복원되고 새로고침 후 업무 결과도 유지되는지 확인합니다. 탭·로그인 화면의 **EES Work** 표기도 확인합니다.

사내 결과는 `program=ees.9 assets=ok name=ok`와 `tree=ok history=ok chat=ok workspace=ok`처럼 실제 확인한 항목만 1~2줄로 전달합니다. 실패한 항목은 `workspace=flicker` 또는 멈춘 단계로 표시합니다. 전체 로그·토큰·화면 사진을 전달할 필요는 없습니다. 사외 브라우저 fixture와 모의 모델의 성공을 사내 LLM·SSO·개별 연동 검증으로 대신하지 않습니다.

**업무 상태와 대화의 연결:** ‘신규 공장 횡전개’는 참고 절차이고, 공장·시스템별 수행 기록은 각기 다른 진행 건입니다. 공장·시스템·P/T/J는 진행 건 없이도 탐색하고 질문할 수 있으며 별도 시작 버튼이 필요하지 않습니다. 최초 입력 반영·저장 또는 실행에서 확정한 범위·게시 버전으로 진행 건을 확보합니다. 같은 요청을 재전송하면 저장된 처리 결과를 사용하고, 생성 뒤 업무 단계만 실패하면 생성된 건에서 이어갑니다. 같은 범위의 기존 건이 있으면 먼저 선택하고 여러 건을 임의로 하나 골라 변경하지 않습니다. 완료된 건은 보존하고 명시적인 새 실행으로 새 기록을 만듭니다.

본인 소유의 일반 저장 대화에는 진행 건 하나를 연결합니다. 임시 대화(`temporary-chat=true`)에서는 업무 진행을 지원하지 않습니다. 하위 태스크·잡의 선택만으로 실행하지 않으며, 다른 진행 건은 연결된 대화에서 이어가거나 새 일반 대화로 시작합니다. 패널을 닫아도 진행 건·결과는 지워지지 않고, 저장된 입력을 바꾸면 관련 후속 결과를 무효화하고 이력을 남깁니다. 타이핑 중인 임시값이나 대화의 제안만으로 저장·실행하지 않으며 이전 결과를 새 입력의 성공으로 재사용하지 않습니다.

**현재 상태와 실행 이력:** 트리는 선택한 실행의 고정된 절차 버전과 상태를 표시합니다. 일부 완료는 진행 중, 선행 미완료는 대기로 구분하고 실패·검토 필요를 완료로 표시하지 않습니다. 적용 제외 항목은 진행률 분모에서 뺍니다. 오른쪽 실행 이력 조회는 현재 선택·대화·revision을 변경하지 않는 읽기 전용 동작이며 현재 작업으로 돌아와 계속할 수 있습니다. 과거 실행의 생성 시각이 미기록이면 임의 날짜를 채우지 않습니다. 조회·실행 재개·목록 모두 현재 계정의 진행 건과 연결 대화 접근 권한을 확인합니다.

전체 프로세스가 완료되면 입력 변경·재점검·초안 수정·완료 확인을 UI·AI Tool·서버에서 차단하고 새 실행을 안내합니다. 하위 결과 조회·선택과 기존 실행의 첫 대화 연결은 유지합니다. 프로세스가 아직 끝나지 않았다면 부분 완료한 잡을 다시 점검하거나 입력을 수정할 수 있으며 관련 후속 결과를 무효화합니다.

**AI와 같은 기능 사용:** 메인 채팅에 업무 목표를 말하면 기존 Assistant가 게시 절차와 접근 가능한 진행 건을 찾고, 빠진 조건만 확인해 짧은 계획을 세우도록 관리 지침을 제공합니다. `ees_workflow_view(include_navigation=true)`는 공장·시스템·절차와 본인 실행 목록을 읽기 전용으로 찾습니다. 기본 조회는 화면의 게시 절차·현재 진행·과거 이력 선택을 읽고 해당 대상을 구분해 반환합니다. 선택이 없거나 확인되지 않으면 기존 대화의 다른 건으로 대체하지 않고 업무 대상을 확인합니다. 명시적 `process_id`는 게시 절차와 현재 접근 가능한 지침, `case_id`는 해당 건에 고정된 절차·스킬·결과를 조회합니다. 이 탐색·상세 조회는 업무를 생성하거나 대화 연결을 바꾸지 않습니다.

`ees_workflow_display`는 공장·P/T/J 탐색, 실행 재개, 이력 열기를 지원합니다. Workflow Tool 0.3.0의 변경 요청은 조회에서 받은 `target`과 `request_id`를 함께 보내며 같은 의도의 재전송에는 같은 식별자를 사용합니다. 현재 화면의 대상이 바뀌었으면 쓰기를 멈추고 대상을 다시 확인합니다. 저장과 실행은 UI와 같은 액션·권한·revision 검사를 사용하며 과거 기록에서는 쓰지 않습니다. 부모의 계속 진행은 가능한 점검만 수행하고 실패한 업무의 재시도는 해당 업무에서 명시적으로 요청합니다. 사람 확인/초안 검토 완료는 사용자가 업무 패널의 완료 버튼과 확인창으로 기록하며 취소하면 저장하지 않습니다. AI Workflow Tool은 `confirm:true` 대리 완료를 거절하고 패널로 안내합니다. Prompt는 최신 업무 근거로 목적·현재 상태·다음 행동을 설명하는 지침이며 실제 모델 준수는 별도 검증 대상입니다. 서버 API의 인증·revision·명시적 boolean 확인은 사용자의 현실 업무 수행 자체를 증명하지 않습니다. DB/AP 모의 결과와 실제 업무를 구분하며 사내 GLM의 전체 자연어 흐름과 실제 배포 확인은 [현재 상태](../STATUS.md)를 따릅니다.

**초안과 UI 유지:** 업무 입력의 임시값은 작성한 범위와 J에 묶고 같은 페이지의 업무 이동·패널 닫기·조회 갱신 때 보존합니다. 저장된 값이 바뀌어 충돌하면 임시값을 덮지 않고 충돌을 알리며 실행 전에 입력 반영을 구분합니다. 브라우저 전체 새로고침을 넘는 미저장 값 보존은 지원하지 않습니다. 대화 전환 시 텍스트·일반 첨부·도구/스킬 선택은 upstream 초안 직렬화·복원 경로를 사용합니다. 이미지 임시 첨부는 upstream 기본 초안 보존 범위와 구분합니다. 업무 절차 탭은 기존 Workspace 메뉴의 글꼴·간격을 따르고 같은 탭을 반복 제거·재삽입하지 않도록 관리합니다. 기존 모델·지식기반·프롬프트의 화면과 데이터는 기존 경로를 사용합니다.

**관리 범위:** ees.11에서는 [시스템 담당 작성 권한](#system-authoring-20260924)에 따라 전체 관리자와 담당자가 허용된 **선택 P**의 업무 이름·목적·완료 조건·수행 안내와 도구/스킬 참조·공장 조건을 편집합니다. 담당자는 공통 정책·공용 자산 원문을 변경하지 않습니다. 시스템·선행 작업·Skill·Tool 연결은 **고급 설정**에 접혀 있으며 접는 것만으로 입력·연결을 지우지 않습니다. 작성 중 변경은 즉시 미저장 상태로 표시하며 같은 페이지의 선택 이동·재조회·저장 응답 중 새 입력도 유지합니다. **초안 저장 → 게시 전 확인 → 게시**를 구분하고, 게시 확인창에서 취소하면 기존 게시본을 유지합니다. 기존 Workspace Tools·Skills는 접근 가능한 등록 목록에서 선택해 단계에 연결합니다. 지정한 도구에 실행 어댑터가 없으면 미연결로 차단하며, 참조를 선택한 것만으로 실제 API를 실행하지 않습니다. 자유문장으로 작성하는 완료 기준은 사람과 AI의 참고 지침입니다. 현재 자동 판정은 모의 어댑터가 반환한 개별 점검 상태를 집계하며, 임의의 기준 문장을 실행 코드로 바꾸지 않습니다. 초안은 저장·검증한 최신 버전만 게시할 수 있고, 진행 중인 건의 공장 조건·정의 버전·결과는 시작 당시 스냅샷으로 유지합니다. 현재 계정의 시스템/P 관리 권한은 서버에서 검사합니다.

**AI에게 물어보기:** 업무 절차 오른쪽에서 선택한 업무를 설명해 달라고 묻거나 **안내 수정**을 요청할 수 있습니다. 기존 계정에서 사용 가능한 모델과 연결을 사용하며 모델을 새로 등록하지 않습니다. 물어보기는 설명만 하고, 안내 수정은 선택한 업무의 **수행 안내만 미저장 초안에 반영**합니다. 완료 조건·수행 방식·스킬·도구 연결은 유지하며 실행·저장·게시를 대신하지 않습니다. AI 수정은 되돌릴 수 있고, 그 뒤 직접 편집했다면 새 입력을 덮어쓰지 않습니다. 응답 중 업무 이동·직접 편집·초안 버전 변경이 있으면 자동 반영을 멈춥니다. 중단·오류 뒤 요청을 보존하며 모델 미연결은 오류로 안내합니다. 작성 대화와 미전송 질문은 이 페이지의 업무별 메모리에만 유지하고 절차 정의·운영 대화에는 저장하지 않습니다. 로그아웃·계정 변경·전체 새로고침 뒤에는 남지 않습니다.

**자료와 확인창:** Work Panel의 검토 자료·근거·이력·전체 진행 요약은 읽기 전용 창으로 열며 현재 업무 선택과 입력을 유지합니다. 확인 자료가 등록 안내나 저장 입력뿐이면 외부 문서 대조가 끝났다고 표시하지 않습니다. 고급 설정 창에서 현재 연결을 확인하고 **설정 편집**으로 기존 입력 영역을 펼칩니다. 게시 창은 새 진행 건에 적용할 버전과 기존 건 보존을 안내하며, 취소·Esc는 게시하지 않습니다. 오래된 revision은 서버가 거절하고 확인창에서 최신 상태를 다시 읽을 수 있으며 미저장 초안을 강제로 덮지 않습니다. 개인 대화나 다른 사용자의 기록을 공유 이력으로 제공하지 않습니다.

**연결한 스킬:** 기존 Workspace Skill의 본문과 갱신 시각도 진행 건을 시작할 때 저장합니다. 기존 진행 건은 이 본문을 사용하고 새 진행 건은 시작 시점의 본문을 사용합니다. 공유 절차에는 참조만 보관하며, 스냅샷이 있다고 읽기 권한을 계속 허용하지 않습니다. 조회할 때 현재 읽기 권한과 활성 상태를 다시 확인하고, 권한이 없거나 비활성이면 본문을 제공하지 않고 관련 실행도 차단합니다. 허용된 본문만 현재 선택한 업무의 AI 문맥에 제공합니다.

**실행과 저장 경계:** 가운데 AI 대화와 기존 문서 조회는 실제 연결을 사용합니다. 이번 DB/AP 점검만 합성 입력·모의 어댑터이며 결과마다 이를 표시합니다. 실제 DB/AP·운영 SQL·Shell·업무 발행은 제공하지 않습니다. 실제 연결은 승인된 API/Query Broker를 후속으로 검증한 뒤 추가합니다. 업무 API `/api/ees-work/state`와 `/api/ees-work/action`, Native 업무 Tool은 같은 사용자·대화·실행 검사와 액션을 공유합니다. ees.11의 P별 작성은 별도 `/api/ees-work/authoring` 경로에서 현재 시스템 관리 권한을 검사하며 runtime `scope`를 작성 권한으로 재사용하지 않습니다. 업무 정의·사용자별 진행 건은 기존 DATA_DIR의 `ees-work.sqlite3`에 저장하며 기존 WebUI DB·키·계정·대화는 재생성하지 않습니다. 이 파일도 승인된 내부 백업 대상이며 Git·공유 로그에 포함하지 않습니다. 이전 분석·WO 패널의 브라우저 메모리 보존 한계는 [기존 안내](#cooperation-panel) 그대로이며 업무 진행 건 저장과 구분합니다.

<a id="ees-wrapper-upgrade"></a>

#### 사내 명령 한 번으로 업데이트

**이 변경이 main에 반영되고 EES delivery CI와 프로그램 산출물 생성이 성공한 뒤 사용합니다.** 이미 등록한 Windows 계정·기존 checkout·Python 환경이 필요합니다. `Upgrade`는 프로그램·래퍼 업데이트만 처리하고 WebUI에 저장한 Tool·Skill·Prompt는 기존 등록 절차로 관리합니다.

**아래 세 명령은 과거 ees.8 사이드바 적용 예시입니다. 현재 배포에서는 실행하지 않습니다.** 당시에는 기존 주소·Python·등록 상태를 재사용하고 앞 단계가 실패하면 중단했습니다. [2026-09-14의 ees.7 복구와 `76e566622e74` ApplyDemo 성공 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#specialists-editor-format-20260914)

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location (Join-Path $env:USERPROFILE 'team-agent-poc')
    .\scripts\manage-ees.ps1 -Action Update
    .\scripts\manage-ees.ps1 -Action Upgrade -Summary
    .\scripts\manage-ees.ps1 -Action ApplyDemo -Summary
}
```

**현재 프로그램 갱신**은 [배포 준비](#ci-scopes)가 끝난 버전으로 진행합니다. 위의 과거 버전용 예시와 달리 현재 배포에는 ApplyDemo가 필요하지 않습니다.

1. 개발 담당자가 성공한 EES delivery 실행의 요약에서 적용 블록을 전달합니다. 블록에는 배포할 커밋이 고정돼 있습니다.
2. 팀원이 작업을 저장한 뒤 점검 시간에 기존 Windows 운영 계정의 PowerShell에 블록 전체를 한 번 붙여넣습니다. 별도 확인 입력 없이 서비스가 교체되고 다시 시작될 수 있습니다.
3. 마지막 줄의 `result=ok`와 `running=true`를 확인합니다. 실패하면 `stage`, `code`, `changed`를 먼저 확인합니다. 서비스 정지나 교체를 시작했다면 같은 블록을 반복하지 않습니다.

**첫 실행의 인증:** 사내 PowerShell에 표시되는 숨김 입력창에 GitHub 읽기 토큰을 입력합니다. 비공개 저장소는 fine-grained PAT에서 이 저장소만 선택하고 **Actions: Read-only**를 부여합니다. Git fetch 인증은 기존 Git 설정을 사용합니다. 토큰은 현재 Windows 사용자만 복호화하는 DPAPI로 `state_root/github-update.dpapi`에 저장하고 이후 재사용합니다. 만료·교체 시 `-Action Upgrade -ResetUpdateToken`으로 다시 입력합니다. 실제 PAT를 명령 인수·채팅·Git에 넣거나 외부로 전달하지 않습니다.

GitHub URL에 저장된 기존 Git 프록시 설정을 API·artifact 다운로드에도 사용하고 TLS 검증을 유지합니다. **Git 접속 성공과 GitHub API·실제 artifact 저장소 접속은 별개**이며 사내의 정확한 다운로드 경로·프록시 인증 동작은 아직 미확인입니다. GitHub 조회와 ZIP 다운로드 연결을 열 때 시간 초과·일시적인 DNS 오류·연결 끊김·HTTP 500/502/503/504에는 1초, 2초 뒤 두 번까지 같은 GET 요청을 다시 보냅니다. 인증 거부·인증서 오류·전송 도중 끊김·해시 불일치는 자동으로 반복하지 않습니다. 접근 실패 시 서버를 중지하지 않습니다. 이전 래퍼의 최초 조회에는 래퍼 교체 전까지 새 재시도 처리가 적용되지 않습니다.

실행은 다음 순서입니다.

1. origin이 지정 HTTPS 저장소이고 브랜치가 main이며 추적 파일에 로컬 수정이 없는지 확인합니다. main을 fetch하고 그 커밋의 성공한 EES delivery CI를 확인한 뒤 fast-forward합니다. 전달받은 블록의 SHA와 main이 다르면 서비스를 중지하기 전에 멈춥니다. 래퍼가 바뀌면 갱신된 Python 코드로 이어서 실행합니다.
2. 새 main과 프로그램 빌드 입력이 같은 조상 커밋 중 가장 최근의 유효한 프로그램 artifact를 선택합니다. 임의의 최신 ZIP·실패한 CI·Agent Pack 전용 ZIP으로 대체하지 않습니다. 해당 프로그램이 없거나 만료됐다면 관리자가 Actions의 **EES delivery → Run workflow → main**(범위 `full`·프로그램 포함은 기본값)으로 생성하고 성공 뒤 다시 실행합니다. Upgrade가 workflow를 자동 실행하거나 쓰기 토큰을 요구하지 않습니다.
3. 바깥 artifact ZIP의 digest를 확인하고 안쪽 EES-demo ZIP을 자동 선택합니다. manifest·프로그램 해시·버전/의존성과 등록 상태를 확인한 뒤 기존 잠금·Stop/Apply/Start를 사용합니다. Python·의존성 전체 재설치와 데이터·키 재생성은 없습니다. Start의 정상 응답 확인은 기본 120초로 한 번만 수행합니다.
4. 적용 기록과 현재 설치본이 일치하면 다운로드와 재시작을 생략합니다. 다른 커밋의 ZIP이라도 프로그램 wheel이 같으면 다시 시작하지 않습니다. 이 경우에도 현재 관리 프로세스·정상 응답을 확인하고, 정지/비정상이면 실패를 알리며 자동 복구하지 않습니다.

<a id="upgrade-stop-grace"></a>

**Windows에서 서버가 늦게 종료돼도 적용 블록은 한 번만 실행하세요.** `Upgrade`는 정상 종료 신호를 한 번 보냅니다. 30초가 지나도 등록한 프로세스의 PID·실행 파일·생성 시각이 일치하고 포트를 다시 사용할 수 있을 때만 최대 60초 더 기다립니다. 서버가 종료되는 즉시 포트를 재검사하고 백업 검증 → 프로그램 교체 → 기동 순으로 진행합니다. 등록 정보가 달라지거나 프로세스 신원을 확인할 수 없으면 중단합니다. 대기 시간이 끝나도 프로세스가 남아 있으면 교체하지 않습니다. 자동 강제 종료는 없습니다. 일반 `Stop`의 대기 시간과 기동 확인용 `-HealthTimeout`은 그대로입니다.

- `stop_state`는 기존 서버를 종료할 때 마지막으로 확인한 상태입니다. `running`은 실행 중, `exited`는 종료, `changed`는 신원 변경, `unknown`은 확인 불가입니다. `stop_grace`는 추가 대기 여부, `stop_seconds`는 종료 처리에 걸린 시간(초)입니다.
- `port_free=false/true/true`는 신호 전, 30초 경과 시, 마지막 확인 때의 포트 사용 가능 여부를 차례로 표시한 예입니다. `-`는 미측정입니다. `false`는 포트 바인딩에 실패했다는 뜻입니다. 이 값만으로 점유 프로세스나 종료 지연 원인을 판단할 수 없습니다.
- `stage=process_stop`에서 실패하면 **마지막 `EES action=upgrade` 요약 한 줄만** 전달합니다. 접속이 돌아오지 않고 운영자가 이번 건의 복구를 선택한 경우에만 [종료 실패 복구](#internal-pilot-stop-recovery-20261012)를 진행합니다.

마지막 `EES action=upgrade` 줄에서 `wrapper`는 래퍼 커밋, `commit`은 실제 프로그램 원본입니다. 두 값은 달라도 정상일 수 있으며 `changed`는 프로그램 변경, `wrapper_changed`는 래퍼 변경입니다. `result=ok` 후 브라우저를 새로고침하고 EES Work 이름·기존 대화 접근을 확인합니다. 외부에는 마지막 요약과 화면 확인 1~2줄만 입력합니다.

실패 시 `stage/code/next`로 다음 행동을 구분합니다. `check_ci`는 main CI/프로그램 산출물, `check_download_access`는 사내 다운로드 접근, `reset_update_token`은 인증, `check_status`는 현재 서버 상태를 확인하라는 뜻입니다. 원문 오류·토큰·내부 경로를 전달하지 않습니다. 자세한 결과는 사내 `state_root/last-operation.json`에 남으며 저장 실패는 `report=unavailable`로 표시합니다. 다운로드·사전 검사 실패는 서버 종료 전에 멈추지만 이미 끝난 래퍼 Git 갱신을 되돌리지는 않습니다.

Windows에서 `program → program.previous`, `program.staging → program`, Restore의 `program.previous → program` 이름 변경이 `winerror=5/32/33`으로 거부될 때만 1·2·4·8초 기다려 다시 시도합니다. **이름 변경 한 단계마다 최대 5회, 누적 대기 15초**이며 매번 경로와 보관 상태를 확인합니다. 다른 오류에는 대기하지 않고, 전체 Upgrade·서버 시작·복원 작업은 자동 반복하지 않습니다. 일시적인 잠금이 풀리면 이어서 진행하지만 ACL이나 보안 제품 설정을 변경하지 않으며 원인이 해결됐다고 단정하지 않습니다.

Apply 실패 후에는 내려받은 ZIP과 그 로컬 경로를 결과의 `result.bundle`에 보존합니다. 기존 `error/errno/winerror/at`에 `rename=promote attempts=5 waited=15` 같은 요약을 추가하며, 제한 횟수 소진 후 현재 미완료 상태까지 수동 승격 조건에 맞으면 `code=program_rename_blocked next=manual_promote`를 표시합니다. **이번 Upgrade 직후 이 값이 나온 경우에만** 아래 [수동 복구 블록](#ees-wrapper-manual-promote)을 사용합니다. 다른 단계·현재 상태 불일치는 수동 이름 변경 대상으로 안내하지 않습니다. 과거 ees.1 고정 ZIP 명령을 새 실패에 그대로 재사용하지 않습니다. 자동 되돌리기는 없으며 health 시간 초과 뒤에는 늦게 켜질 수 있으므로 Start/Upgrade를 반복하기 전에 현재 상태를 확인합니다. [검증·사내 적용 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-upgrade).

<a id="system-authoring-20260924"></a>

#### 시스템 담당자 작성 권한과 Native 회원 운영

[09-24 v1.1 기준](../mockups/ees-work/TASK.md#system-authoring-20260924)은 개인 계정의 Native 가입·로그인·승인·그룹·비밀번호 기능을 재사용한다. EES는 시스템-그룹 연결과 P별 관리 정보/초안/검사/게시만 추가한다. 아래는 운영 준비 가이드이며 회사의 실제 가입 설정·계정/그룹을 변경한 기록이 아니다. 실제 Native 시험 결과와 token 구성별 한계는 [SA/NU 평가](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#system-authoring-20260924), 팀원 안내는 [첫 이용/작성 순서](07-team-quickstart.md#system-authoring-20260924)를 따른다.

| 운영 단계 | 기존 기능과 확인할 결과 |
|---|---|
| 가입 정책 확인 | 기존 관리자 설정에서 로그인/가입 허용·신규 기본 역할·기본 그룹을 확인한다. 기본안은 기존 관리자가 있는 서비스의 `신청 → pending → 신원 확인 → user 승인`이다. 자기 가입 금지 환경은 Native 관리자 계정 생성 경로를 사용한다. |
| 일반 이용 승인 | 기존 관리자 사용자 목록(`/admin/users/overview`)에서 해당 행의 역할 버튼을 열어 `user`로 바꾸고 저장한다. 공통 Assistant/모델/자료 이용 ACL은 별도로 확인하며 승인만으로 모든 자산을 공개하지 않는다. 모델 이용과 Workspace 모델 편집 권한을 구분한다. |
| 담당자 소속 관리 | 기존 그룹 관리(`/admin/users/groups`)에서 전용 그룹을 열고 **사용자** 탭의 구성원 체크박스로 추가/제거하고 저장 결과를 확인한다. 체크 표시가 먼저 바뀌므로 다음 담당 검사는 저장이 끝난 뒤 한다. 개인 역할은 `user`를 유지하고 Native Workspace 관리/자산 ACL을 부여하지 않는다. 담당자 명단을 EES에 복제하지 않는다. |
| 시스템-그룹 최초 연결 | EES **업무 절차 → 시스템 담당 설정**에서 지원 시스템과 실제 group ID를 연결한다. 그룹 구성원/권한/공유 설정은 바꾸지 않는다. **기존 그룹 관리 열기**로 Native 관리 화면에 이동한다. |
| P 관리 시스템 지정 | 관리자만 기존 P의 적용 범위와 초안을 확인해 소유권을 지정/이관한다. 미지정/공통·다중 시스템 기존 절차를 임의로 시스템 담당자에게 넘기지 않는다. |
| 담당 작성·회수 확인 | `user`이고 Workspace 관리 권한 0인 담당자로 `/?ees=workflow`를 열어 자기 P만 저장/검사/게시한다. 그룹 제거 뒤 다음 관리 요청은 거절되고 일반 이용 권한은 별개로 유지된다. |

초기 설치/기동/ApplyDemo는 실사용 그룹·구성원·관리자를 자동 생성하지 않는다. 시스템 하나에는 담당 그룹 하나를 연결하며 한 그룹을 여러 시스템에 중복 연결하지 않는다. 이름 변경은 ID가 같으면 유지하지만 삭제 뒤 같은 이름의 새 그룹은 새 ID이므로 재연결을 명시적으로 검토한다. 권한 원본 조회가 실패하면 관리 쓰기를 막고 기존 캐시/브라우저 값으로 허용하지 않는다. 정상 일반 대화까지 전역 중단하지 않는다.

**수동 작성·공통 자산:** 작성 대상 P 이름과 관리 시스템을 확인하고 초안 저장 → 게시 전 확인 → 게시를 사용한다. 저장된 정확한 P 초안만 게시하며 새 진행 건에 적용한다. 연결된 모델이 없으면 AI 작성 보조만 사용할 수 없고 수동 작성은 가능해야 한다. 접근 불가 도구/스킬을 public으로 바꾸거나 admin으로 승격해 검사를 통과시키지 않는다. 불투명 참조는 보존하고 게시 차단 이유를 확인한다. 실제 외부 실행·공동 진행·타인 비공개 기록 접근 권한은 추가되지 않는다.

**회원 복구·제한·세션:** 본인 비밀번호 변경과 관리자 재설정은 고정 Native 기능을 사용한다. 자동 메일 재설정/첫 로그인 강제 변경은 실제 지원을 확인하지 않으면 약속하지 않는다. 분실 시 기존 사내 연락 수단으로 신원을 확인한다. Native의 `pending`을 별도의 공식 disabled 역할이라고 부르지 않으며 온라인 표시는 계정 차단 수단이 아니다. 담당 그룹 제거, 계정 역할 제한, 비밀번호 변경, 로그아웃의 효과를 각각 기록한다. UI 로그아웃을 전 기기 토큰 즉시 무효화로 해석하지 않고 검사한 token 검증 구성/배포 구성의 한계를 남긴다. SSO/LDAP/Trusted Header를 쓰고 있다면 보존하며 이번 기능을 위해 인증 방식·키·Redis를 바꾸지 않는다.

이번 고정 0.11.3 합성 검사에서 **Redis token 저장소가 없는 구성은 비밀번호 변경·관리자 재설정·로그아웃 뒤에도 다른 기존 JWT가 유효**했다. 새 비밀번호 로그인은 확인했지만 이 구성에서 전 기기 즉시 차단을 약속하지 않는다. 회사의 실제 token 구성과 복구 절차는 OP-02에서 별도로 확인한다.

**ees.11 전환과 복원:** P별 초안 메타데이터는 기존 EES 업무 DB에 추가한다. 기존 전체 초안 원문/revision은 읽기 전용 보존본으로 남기고 관리자가 P 단위로 가져온다. 현재 `catalog.draft`는 게시본 호환 mirror이며 옛 작성기의 전체 저장/게시 요청은 관리자라도 갱신 필요로 거절한다. 기존 runtime/진행 건 snapshot은 유지한다. 프로그램 Restore는 Native 계정/그룹·새 초안·사용자 자료를 되돌리지 않으며 구프로그램에서는 새 담당자 기능을 지원하지 않는다. fallback 동안 구프로그램으로 작성한 전체 초안은 재업그레이드 시 추가 보존/검토 대상이다. 실제 지원 복원본으로 보존을 확인한 범위와 미실행을 [SA-25](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#system-authoring-20260924)에 남기며 새/이전 프로그램을 같은 DB에서 동시에 실행하지 않는다.

Restore 동안 이전 프로그램으로 P를 변경하거나 제거해 게시했다면, 재업그레이드 후 관리자가 **워크플로우 관리 → 현재 게시본 기준으로 다시 확인**에서 현재 게시본과 저장된 P 초안을 비교한다. 미저장 글이 있으면 먼저 초안을 저장한다. 게시 기준이 달라도 초안 저장은 가능하며 저장 충돌은 기존 최신 저장본 비교 안내를 따른다. 이 동작은 초안 내용을 보존하고 비교 기준만 채택하며 이전 검사를 무효화한다. **게시 전 확인 → 게시**는 다시 수행한다. 현재 게시본이 없는 P도 같은 방식으로 재게시할 수 있지만, 과거 게시 이력이 있으므로 미게시 P처럼 삭제할 수는 없다.

작성 요청의 마지막 현재 계정/그룹 확인 뒤 Native 자산의 접근·버전·본문을 다시 읽고 EES 쓰기에 들어간다. 접근 불가 기존 참조를 초안에 보존하는 정책과 검사/게시의 접근 재확인은 구분한다. Native 자산 DB와 EES 업무 DB 사이의 단일 분산 트랜잭션을 제공하는 것은 아니다.

사내 공개 전에는 OP-01 가입/승인·OP-02 자격증명 전송 보호/복구·OP-03 Windows 기동/데이터·키 백업/복원·OP-04 일반 사용자/담당자의 실제 이용과 예상 동시 사용을 확인한다. 지금은 모두 **사내 미확인**이다. 이전 HTTP 사용 보고만으로 현재 로그인 보호를 충족했다고 판정하지 않는다. 이 준비를 새 인증 인프라·서버 이전이나 즉시 사내 설정 변경 요청으로 확대하지 않는다. 보호/복원 문제가 남으면 로컬 기능 완료와 별도로 사내 공개 보류 이유를 기록한다.

승인된 사내 확인 후 필요한 보고는 `가입/승인=정상/문제, 첫이용=정상/문제, 담당작성/회수=정상/문제`와 `접속보호/복구/기동/보존=확인/미확인/문제` 1~2줄이다. 실제 주소·이메일·PAT·비밀번호·긴 로그·화면 사진을 외부로 보내지 않는다. 사용자가 PR #64 병합과 사내 배포 안내를 후속 요청했다. 실제 계정/그룹·가입 정책 변경과 사내 공개 완료는 별도이며 이 가이드로 자동 수행하지 않는다.

**PR #64 적용 안내:** 병합 전 리뷰 보완·관련 재검을 끝낸 원본의 **최종 병합 main 전체 SHA**를 사용한다. [기존 Update → Upgrade -TrialCommit](#ees-wrapper-trial)은 등록 Python·기존 clone/주소·DATA_DIR·키·Git 인증/프록시를 재사용해 묶음 준비/검사 → Stop → Backup → Apply → Start → 같은 SHA의 ApplyDemo까지 수행한다. 별도 ZIP 다운로드·Init·Backup·ApplyDemo나 새 API 키 발급은 필요 없다. HEAD·origin/main·확정 SHA가 다르면 적용 전에 중단한다.

Backup은 DATA_DIR의 `ees-work.sqlite3`를 포함해 파일별 해시로 보관하지만 실제 업무 DB 복원 성공을 뜻하지 않는다. 프로그램 Restore와 사용자 자료 복원은 구분한다. 실패하면 해당 `stage/code/next`에서 멈추며 정상 적용 뒤의 명시적 원복만 [Stop → Restore → Start](#ees-wrapper-restore)를 따른다. 실제 Windows/사내 실행은 아직 미확인이다.

적용 뒤 Ctrl+F5로 갱신하고 기존 대화·진행/이력 유지, 관리자 **업무 절차 → 시스템 담당 설정**과 기존 보존 초안 조회, 기존 일반 이용을 확인한다. 배포 블록에서 그룹 연결·구성원 변경·실제 P 게시를 함께 하지 않는다. 결과는 `upgrade=ok, running=true, version=0.11.3+ees.11, apply_demo=ok`와 `대화/업무/초안보존=정상 또는 문제` 두 줄이면 된다.

<a id="shared-native-runtime-20260925"></a>

#### 공통 Native 도구와 영속 실행 — ees.12

기존 Confluence/Jira/GitHub 등록본 하나를 일반 대화와 업무 실행에서 함께 사용한다. J는 등록 ID·함수·검증한 hash/revision과 공개 입력/결과/완료 조건을 참조한다. 사내 등록본 코드나 개인 PAT를 EES DB로 복제하지 않고 기존 Native ACL·관리자 Valves·개인 UserValves를 매 호출에 사용한다. 기존 도구 ID·코드·개인 설정·그룹·시스템 담당 권한·사용자 자산을 자동 갱신하지 않는다. 설계 원본과 두 예제는 [09-25 TASK](../mockups/ees-work/TASK.md#shared-native-runtime-20260925)를 따른다.

**승인과 작성:** 기존 J 편집기에서 실행 유형·기존 함수·입력 연결·완료 조건을 지정한다. 관리자 검토 영역은 저장 metadata의 내용/schema/비밀 아닌 설정/현재 Native 환경 hash·revision과 승인 상태를 보여 준다. 검토 근거 위치를 입력한 기존 Native 관리자만 승인/중지한다. 승인이 도구 코드를 sandbox로 만드는 것은 아니므로 검토한 등록본만 허용한다. 호출 직전 hash를 확인한 snapshot을 Native loader에 전달한다. P 작성 권한은 도구 실행 권한·관리자 승인 권한이 아니다. 새 코드/의존성 설치·공용 PAT·브라우저 확인이 필요한 Native ask 모드는 지원하지 않는다.

첫 함수는 `search_pages`, `get_page`, `jira_dashboard`, `jira_get_issue`, `github_list_pull_requests`, `github_get_pull_request`이며 정규화기 `ees.native.read.v1`을 사용한다. 변경·삭제·ACL/그룹 회수·개인 설정 미입력/복호화 실패·승인 중지·schema/설정/환경 변경은 다음 호출을 차단한다. 기반 Native 버전은 고정 0.11.3이며 래퍼 버전 변화도 승인 환경 재확인을 요구한다. 사내 코드가 Git과 다르면 원본을 보존한 채 현재 metadata와 검토 근거로 승인하며 이름만 같다고 자동 허용하지 않는다.

| 공개 경로 | 역할 |
|---|---|
| `POST /api/ees-work/execution/plan` | case_id 또는 정확한 게시 scope, node_id, chat_id, inputs로 현재 계약 검토 |
| `POST /api/ees-work/execution/action` | exact plan_id/plan_hash/request_id의 start; 최신 run revision의 pause/cancel/resume/inputs/confirm |
| `GET /api/ees-work/execution/state` | 소유권·현재 자료 권한을 적용한 runs/run·호출·검증·이력 |
| `GET /api/ees-work/execution/capability` | 도구/함수 metadata와 현재 계정의 실행 가능 사유 |
| `POST /api/ees-work/execution/capability/action` | 관리자만 근거·revision으로 approve/disable |

채팅 Tool 0.4.0의 `ees_execution_plan/action/state`와 패널은 같은 서비스를 사용한다. 채팅 실행에 브라우저 callback이 필요하지 않고 사람 확인의 대리 기록은 차단한다. 기존 모의 `ees_workflow_action`과 새 계약을 섞지 않는다. 조회/계획은 실행이 아니며 start 접수 뒤 기존 앱 lifespan worker가 처리한다. 같은 로컬 `ees-work.sqlite3`를 사용하고 별도 실행기/서버를 설치하지 않는다.

**복구와 기록:** 계획은 10분, 실행/근거 재사용은 30분과 J별 timeout/호출 상한을 둔다. 예제의 자동 재시도는 0회다. 명시된 재시도/총 호출 한도 안의 `rate_limited`만 최대 1회 다시 시도한다. 권한/입력 대기는 조치 후 명시적으로 재개하고 실패 기록을 남긴다. 재개는 최대 8회·원래 만료 범위 안이며 계획 hash/호출 예산을 기록한다. 중복 요청 영수증·worker lease·attempt·호출 전 의도를 저장한다. 브라우저 종료는 서버 실행을 종료하지 않는다. 프로세스 종료/timeout 뒤 dispatch 결과를 확정할 수 없으면 UNKNOWN으로 보존하고 자동 재호출하지 않는다. 늦은 attempt는 현재 결과를 덮지 못한다. 일시정지/중단은 다음 호출 경계에 적용되며 이미 수행한 외부 요청을 되돌리지 않는다. 다른 입력/오래된 결과는 새 진행 건으로 처리한다.

transport·J validator·P/T 최종 판정을 구분하며 한 페이지·부분/빈/잘린 결과를 전체 성공으로 바꾸지 않는다. AI는 선언한 저장 근거·필수 관찰값·제한을 한 번 구조화하고 validator가 경로/값/근거를 검사한다. 공통/해당 P/T/J 지침과 현재 허용 Skill만 사용하고 모델 preset의 별도 system prompt·전체 catalog·다른 업무 지침을 섞지 않는다. 현재 접근 가능한 Native 등록 모델 중 일반 서버 OpenAI/Ollama 경로를 지원하며 pipeline/arena/브라우저 세션 의존 모델은 차단한다. 사내 GLM 품질은 미검증이다. free-form 추론·숨은 reasoning·raw 예외·비밀값을 기록하지 않는다.

**저장과 Restore:** 프로그램 `0.11.3+ees.12`·`/_ees12/`, Pack0.2.14/Specialists0.2.5/Workflow0.4.0 준비본이다. 기존 DB에 승인·계획·run·call·event·중복 요청 테이블을 추가하고 Native DB를 복제하지 않는다. 기존 일반/모의 진행은 유지한다. 새 실행은 cases에 표시 결과를 연결하며 추가 trigger로 구프로그램의 모의/수동 writer가 새 계약 완료 상태를 덮지 못하게 한다. ees.11로 Restore하면 새 실행은 지원하지 않고 새 기록 읽기만 가능하다. 기존 모의 업무의 호환과 새 실행 미지원은 별개다. ees.10/11 필수 파일 목록을 동결하고 새 모듈 제거·DB/키/Python 보존을 프로그램 Apply/Restore로 검사한다. Restore는 DB·개인 설정·승인·Native 자산을 되돌리지 않는다.

후속 사용자 요청으로 [PR #65](https://github.com/knadalkim-a11y/team-agent-poc/pull/65)의 검토 후 병합·배포 준비를 진행한다. 실제 Native 임시 DB/loader/binder, 합성 HTTP·모델, compiled frontend/Chrome, 사내/Windows 미실행은 [TR 평가](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#shared-native-runtime-20260925)에서 구분한다. 사내 설치·실제 승인·팀 공개·Windows 셋업 완료를 뜻하지 않으며 이번 작업에서 실서버 설치 명령을 실행하지 않는다.

**#65 적용 준비:** 검토 보완을 포함한 최종 병합 main의 전체 40자리 SHA와 깨끗한 원본의 ZIP `source_commit`·`source_dirty=false`·파일별 해시를 대조한다. 검토 중 dirty wheel이나 최초 PR head를 적용 SHA로 사용하지 않는다. [기존 Update → Upgrade -TrialCommit](#ees-wrapper-trial)이 등록 Python·clone·주소·DATA_DIR·키·프록시·공식 wheel 캐시를 재사용해 준비/검사 → Stop → Backup → Apply → Start → 같은 SHA의 조건부 ApplyDemo를 수행한다. 별도 ZIP 다운로드·Init·새 가상환경·API 키 발급·추가 ApplyDemo는 필요 없다. 기존 별도 `-Config`를 사용했다면 두 호출에 같은 값을 유지한다. SHA/로컬 변경 불일치나 `managed_field_conflict`는 강제로 덮지 않고 중단한다.

준비한 적용 블록은 기존 clone 폴더에서 `Update`와 `Upgrade -TrialCommit '<확정한 병합 SHA>' -Summary`를 순서대로 실행하는 것이다. 실제 실행 후 Ctrl+F5와 기존 대화·업무 저장·Native 개인 연결 보존을 대표 항목으로 확인하고 마지막 요약 및 정상/문제 1~2줄만 전달한다. 설치가 기존 도구를 자동 승인하거나 예제 P를 자동 게시하지 않는다. 실제 등록본 승인·P의 연결/게시와 사내 호출 수락은 따로 확인한다. 정상 적용 뒤 복원은 [Stop → Restore → Start](#ees-wrapper-restore), Apply/Restore 자체가 중단됐다면 같은 절의 미완료 상태 경로를 따른다. 프로그램 복원은 DB·진행 이력·개인 설정·ApplyDemo 변경의 복원이 아니다.

<a id="c-design-trial-20260929"></a>

#### C안 PR #66 — 09-29 사내 시험 적용 준비

이번 후속 승인은 남은 Native composer 보내기 클릭 검증·관련 보완, 조건 충족 후 #66 병합과 정확한 병합본의 배포 준비까지다. [3차 검증·병합/배포물 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#c-design-phase3-20260929)와 [현재 상태](../STATUS.md)를 먼저 확인한다. 아래 절차는 회사 PC에서 사용자가 실행하며 **병합 완료·배포 준비·사내 적용 성공을 별도로 기록**한다. 검토용 Result JSON/Evidence ZIP은 프로그램 배포물이 아니다.

**먼저 현재 상태 한 줄:** 마지막 사내 보고만으로 현재 설치 원본을 확정할 수 없으므로 기존 clone·등록 설정에서 아래 읽기 명령을 한 번 실행한다. 경로가 다르면 기존 clone 경로를 유지하고 별도 `-Config`를 사용했다면 아래 모든 호출에 같은 값을 유지한다. `commit/program/running`과 실패 시 짧은 오류만 전달하며 전체 로그·파일·화면 사진은 반출하지 않는다. `Status result=ok`는 health나 화면 수락을 뜻하지 않는다. `incomplete/invalid`·실패·예상하지 않은 원본이면 적용을 진행하지 않고 이 한 줄로 다음 경로를 판단한다.

```powershell
& (Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1') -Action Status -Summary
```

**ApplyDemo 판단:** #65 병합 원본 `e995fe16e4835f2d1799c95f3d6d1b74ce381389`에서 C안까지 지정 Agent Pack과 자산 적용 코드는 바뀌지 않았다. #65/Pack0.2.14 적용이 확인된 환경에 C안 UI만 반영하기 위해 사용자 자산을 초기화·재등록하지 않는다. 이전 ees.10/Pack0.2.12 등에서 올라오는 환경에는 앞선 ees.12/Pack0.2.14의 지정 공통 자산 변경이 포함되므로 현재 상태와 이전 적용 기록을 구분한다. Status는 Pack의 실제 등록 바이트를 조회하지 않으며 버전 이름만으로 자산 일치를 확정하지 않는다.

기존 `Upgrade -TrialCommit`은 프로그램 적용 후 **항상 같은 원본의 ApplyDemo를 호출**한다. 변경이 없는 관리 항목은 API 쓰기 없이 확인하고, 변경이 있는 지정 관리 필드만 기존 보호 경로로 갱신한다. 사용자 전체 Tool/Skill/Prompt·개인 설정·권한을 일괄 동기화하는 기능이 아니다. 로컬 적용 journal은 갱신될 수 있으며 `managed_field_conflict`·`concurrent_edit`·기존 ID 충돌이면 강제로 덮지 않고 멈춘다. 따라서 이 경로를 ApplyDemo 생략으로 안내하지 않으며 성공 후 별도 ApplyDemo도 반복하지 않는다.

**상태 확인 후 정확한 병합본 적용:** 아래 블록에는 PR #66의 실제 merged 상태와 배포물 검증을 확인한 기록의 **최종 병합 main 전체 40자리 SHA**만 입력한다. 이 문서의 과거 SHA나 미병합 검토 head를 입력하지 않는다. 기록에 병합 SHA/배포 준비 완료가 없거나 필수 검사에 차단이 남아 있으면 실행하지 않는다. 10월 이후라면 먼저 [한시 원격 검사 생략의 종료 조건](../../evals/status-history-20261211.md#2026년-9월-개발검사-방침)을 확인한다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesCommit = Read-Host 'PR #66 병합/배포 준비 기록의 최종 40자리 SHA'
    if ($eesCommit -cnotmatch '\A[0-9a-f]{40}\z') { throw '확정한 전체 SHA가 필요합니다.' }
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesManager = Join-Path $eesRepo 'scripts\manage-ees.ps1'
    & $eesManager -Action Update
    $eesHead = & git -C $eesRepo rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'HEAD 조회 실패' }
    $eesMain = & git -C $eesRepo rev-parse origin/main
    if ($LASTEXITCODE -ne 0) { throw 'origin/main 조회 실패' }
    if ($eesHead -cne $eesCommit -or $eesMain -cne $eesCommit) {
        throw '검토 원본과 다릅니다. 적용하지 않고 중단합니다.'
    }
    & $eesManager -Action Upgrade -TrialCommit $eesCommit -Summary
}
```

Update에는 `-Summary`를 붙이지 않는다. 기존 wrapper가 실패 시 예외로 중단하며 clean main·canonical origin·HEAD/origin/main·고정 SHA·사용자 변경 보호를 검사한다. 원본·공식 wheel·묶음 hash/RECORD·호환성·현재 프로그램 검사를 **Stop 전에** 마치고 Stop → 검증 Backup → Apply → Start/최대120초 health → 같은 원본 ApplyDemo 순서로 진행한다. 기존 Python·DATA_DIR·DB·키·접속 주소·프록시를 유지하며 새 환경·전체 의존성 설치·새 계정/키는 준비 조건이 아니다. 정확히 같은 원본이 이미 설치되고 파일·프로세스·health가 확인되면 프로그램 준비/재시작을 생략하지만 지정 자산 확인은 이어진다.

Backup은 서버 종료와 잠금 아래 기존 DATA_DIR 전체(업무 DB 포함)·키·설정을 사내에 보관하고 파일 hash·복사 DB·원본 불변을 확인한다. 실패하면 적용을 시작하지 않는다. 실패 후에는 마지막 `stage/code/next`에서 멈추며 Upgrade/Start·강제 reset·잠금 삭제·폴더 이동을 반복하지 않는다. health 시간 초과만으로 서버 종료나 적용 성공을 가정하지 않는다. 프로그램 성공 후 ApplyDemo가 실패하면 프로그램 성공과 자산 실패를 구분하며 자동 Restore하지 않는다.

**정상 적용 뒤 직전 프로그램으로 돌아갈 때만:** 아래 기존 Restore 경로를 한 번 사용한다. 기존 프로그램/보관본·잠금·프로세스를 검사하고 실패 시 다음 단계로 넘어가지 않는다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesManager = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    & $eesManager -Action Stop -Summary
    & $eesManager -Action Restore -Summary
    & $eesManager -Action Start -HealthTimeout 120 -Summary
}
```

Apply/Restore 자체가 중단되어 미완료 기록이 남았다면 위 일반 복원 블록을 사용하지 않고 [미완료 상태의 Restore 전용 절차](#ees-wrapper-restore)를 따른다. 프로그램 Restore는 현재 DB·대화·업무 이력·승인·개인 설정·ApplyDemo 자산 변경을 되돌리지 않는다. 데이터 백업과 프로그램 복원은 별개이며 백업 DB로 현재 자료를 덮어쓰는 자동 절차는 없다. ees.11 등 이전 프로그램에서는 새 Native 실행이 지원되지 않는 [호환 범위](#shared-native-runtime-20260925)도 유지한다.

**적용 후 대표 확인:** Ctrl+F5로 갱신하고 기존 대화에서 업무패널을 연 채 한 번 보내기→응답→새로고침 보존, C안 J의 입력/결과·단일 행동 표시, 실제 필요한 업무 입력 한 번 저장과 기존 이력 읽기를 함께 확인한다. 새 등록/승인/게시나 운영 DB 실행을 확인용으로 만들지 않는다. 기존 이력이 없으면 그 항목만 미확인으로 남긴다. 외부에는 `upgrade=ok/failed, commit=<12자리>, running=true/false, apply_demo=ok/failed`와 `보내기/대화보존=정상/문제, C안=정상/문제, 저장/이력=정상/미확인/문제` **1~2줄만** 전달한다. 실패 시 마지막 EES 실패 요약 한 줄이면 되며 실제 결과를 받기 전에는 사내 성공으로 기록하지 않는다.

<a id="ees-right-panel-20260922"></a>

#### 09-22 오른쪽 업무 패널·수행 상세 후속

**09-23 A안 후속:** [상태·실행 상세 기준](../mockups/ees-work/TASK.md#a-design-20260923)은 아래 업무·기록 계약을 유지하면서 제목/집계·입력/결과·읽기 전용 대화상자의 표현과 작은 창의 스크롤을 다듬는다. 실행 요청 중에는 결과 대기와 중복 실행 차단을 확인하고, 완료는 서비스 결과를 따른다. 검색/조건 펼침·선행 작업 복귀와 선택한 시도/호출·작성 중 입력을 유지한다. Figma 검수와 실제 제품 수락은 [A-01~A-11 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#a-design-20260923)으로 구분한다.

[오른쪽 후속 기준](../mockups/ees-work/TASK.md#right-panel-20260922)은 왼쪽 확정 디자인을 보존하면서 워크플로우(P)·단계(T)·작업(J)의 업무 내용과 실제 기록을 확인하는 흐름이다. 추천 작업/다음 할 일 카드는 제거하고 대기 조건·필수 입력·실패·실행 연결 필요 등 수행 사실을 해당 패널에 표시한다. 초기 구현 시도의 원격/Figma 조회는 `HTTP 400: Invalid MCP request metadata`로 막혔으나 같은 날 재개 시 정상화됐고, 지정 16개 Figma 노드의 design context·screenshot을 실제 조회했다. 조회 성공·Native 대조·사내 설치는 별개다. 새 Native·회귀 결과와 남은 차이는 [오른쪽 평가 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#right-panel-20260922), 최신 준비 상태는 [STATUS](../STATUS.md)를 따른다.

- **워크플로우:** 목적과 범위, 완료한 단계 수와 적용 작업 수를 구분해 본다. 단계별 수행 내용·완료 수와 문제 있는 단계의 상태 분포를 확인하고 어느 단계든 이름으로 연다. 적용 제외는 완료가 아니며 작업 개수는 일정 진척률이 아니다.
- **단계:** 전체 작업을 검색·필터·페이지로 찾는다. 작업명을 누르면 J가 열리고 별도 화살표는 그 자리에서 등록 선행 조건·기록된 실패 사유를 펼친다. 선행 작업명으로 이동한 뒤 패널의 돌아가기를 사용하면 목록 조건·페이지·스크롤·펼침과 작성 중 입력을 유지한다. 원인이 없으면 미기록으로 표시한다.
- **작업:** 읽기 전용 업무 범위와 기존 계약에 필요한 입력을 확인한다. 입력 반영은 실행과 별도이며 사람 확인은 사용자의 명시적 확인으로만 완료된다. 모의 점검은 실제 DB/AP를 호출하지 않는다. 입력 수정·실패·재시도 뒤에도 이전 실행은 읽기 전용 이력으로 남는다.
- **범위 모의 점검 실행:** 현재 P/T 범위에서 기존 조건을 충족하는 하위 작업을 실행하는 기능이다. 현재 가능한 수가 최종 처리 수를 보장하지 않는다. 실행 때 조건·권한을 다시 확인하며 사람 확인·실패 재시도는 별도다.

J의 **사용 구성**은 진행 건에 적용된 고정 정의와 사용 가능한 참조를 보여준다. 시작 전에는 게시 절차이며 Workspace의 미저장 초안이 아니다. 도구·스킬·업무 지침의 이름/역할·기록된 식별자/버전·입력 정의를 확인할 수 있지만 설정됨은 호출·전달·준수 완료가 아니다. 없는 개별 버전과 출력 형식 정의는 미기록으로 표시한다. 개인 인증은 기존 Valves/UserValves에서 관리하며 작업 입력에 주소·키를 중복 저장하지 않는다.

**실행 이력 → 시도 선택 → 호출 선택 → 전달 입력/반환 출력**은 저장된 실행 한 건의 근거를 읽는 경로다. 기본 결과의 **수행 상세 보기**에서도 선택한 작업의 결과로 진입한다. 호출이 하나면 바로 표시하고 여러 개면 저장 순서·도구 식별자·시각으로 선택한다. 같은 도구를 반복하거나 재시도해도 선택한 시도/호출의 값만 보며 현재 입력이나 최신 편집 정의로 과거 기록을 채우지 않는다. 상세를 닫으면 기존 업무와 미저장 입력으로 돌아간다.

현재 연결된 원본은 기존 모의 실행이 저장한 `history.checks`의 최종 입력·상태·결과 설명·시각이다. **기록된 모의 점검 결과**는 실제 외부 도구의 원시 응답이 아니다. 실행 연결이 없어 차단됐거나 앞선 점검 실패로 건너뛴 호출은 미수행이며 저장된 예정 입력을 실제 전달값으로 표시하지 않는다. 사람 확인은 사람 확인 기록으로 보여주며 도구 호출을 만들지 않는다.

업무 통과/실패와 호출 상태·형식 확인은 별도다. 현재 출력 형식 검사와 정상 반환 여부를 입증하는 기록이 없으므로 **형식 확인 미확인/정상 반환 여부 미기록**으로 표시한다. 호출 고유 ID·호출별 도구 버전·입력 출처·이전 출력 연결도 없는 값을 채우지 않는다. **미수행**, **실행 상세 미기록**, **조회 실패**, **접근 제한**을 구분하고 조회가 실패하면 과거에 받아 둔 내용을 현재 조회 결과처럼 표시하지 않는다. 기록 조회 UI와 기존 모의 수집 경로의 연결, 외부 도구 실환경 확인은 각각 별개다.

이번 범위는 기존 조회·저장 계약 안의 패널과 상세다. 외부 호출 원문 수집·새 형식 검사·호출별 버전 snapshot·새 인증/권한·다중 대상 저장소를 추가하지 않는다. 이를 확장하려면 최소 저장 필드와 민감값의 수집 전 제외/마스킹·호환/권한 영향을 먼저 검토한다. 내부 추론·비공개 Prompt·개인 키를 상세 원문으로 공개하지 않는다.

**배포 전제:** #61/#62의 병합본에 A안을 반영한 [PR #63](https://github.com/knadalkim-a11y/team-agent-poc/pull/63)에 대해 09-23 사용자가 병합과 기존 배포 가이드를 요청했다. 구현 head `c6197877468376f40df2e9a9d5b9a3978bf26766`의 검증을 유지하고, 배포 안내에서는 문서 후속까지 포함한 최종 병합 main의 전체 SHA를 사용한다. 실제 사내 설치·기동·화면 결과는 아직 수신하지 않았다. 아래 [기존 Update → Upgrade -TrialCommit](#ees-wrapper-trial)은 현재 등록 Python·주소·DB·키·캐시를 재사용해 묶음 준비/검사 → Stop → Backup → Apply → Start → 동일 원본 ApplyDemo까지 수행한다. 수동 ZIP 다운로드·새 환경·별도 ApplyDemo는 필요 없다. 기존 로컬 수정이나 SHA 불일치는 강제로 맞추지 않고 중단한다.

승인·적용 후 대표 확인은 P 문제 분포 → T 필터/조건 펼침 → 선행 J와 돌아가기, J 입력 반영 → 별도 모의 실행/명시적 확인 → 결과/이력의 입력·출력 대조다. 기존 대화·작성 입력·이전 결과와 왼쪽 단일 선택을 함께 확인한다. 전체 로그·사진을 옮기지 말고 마지막 EES 결과 요지와 `업무=정상/문제, 상세=정상/문제, 보존=정상/문제` 정도만 전달한다. 실패하면 해당 stage/code/next에서 멈추며 반복 Upgrade/Start로 지우지 않는다. 정상 적용 후 [Stop → Restore → Start](#ees-wrapper-restore)는 **프로그램만** 복원하고 DB·업무 기록·개인 인증·ApplyDemo/사용자 자산을 되돌리지 않는다. Apply/Restore 자체가 중단된 경우에는 같은 안내의 미완료 상태 경로를 따른다.

<a id="ees-wrapper-trial"></a>

> 아래는 2026-09 한시 운영 당시 기록이다. 현재 적용은 [10-12 단일 안내](#internal-pilot-20261012)를 따른다. 현재 TrialCommit은 CI 생략 승인이나 ApplyDemo 재등록을 뜻하지 않으며, 실행 전 최종 병합본 CI를 확인한다.

<a id="ees-step-progress-20260922"></a>

<a id="ees-sidebar-final-20260922"></a>

#### 09-22 단계별 UX와 왼쪽 워크플로우 후속 변경

PR #59는 사용자 요청으로 main `c4c6ab8d1df3e50a7e25fc8f47e969eb1360a4f1`에 병합됐고 같은 원본 Upgrade·기동(`running=true`)·ApplyDemo(`changed=0`) 성공과 정상 수행이 보고됐다. 이어 [시각 계층 보완](../mockups/ees-work/TASK.md#visual-hierarchy-20260922) PR #60도 별도 사용자 승인으로 main `b1c47643c7a5ab4fd85c50a000db3f92ceda82b2`에 병합됐다. 해당 원본의 적용 안내 뒤 사용자가 “응 확인했어”라고 답했으며, 새 상세 Upgrade 로그나 이번 후보의 적용 결과로 확대하지 않는다.

이 절의 후속은 위 구현을 보존한 [왼쪽 워크플로우 확정 디자인](../mockups/ees-work/TASK.md#sidebar-final-20260922)이다. 흰색 분류·단계, P/T/J의 연청색 단일 선택과 J 내부 구분선이 대상이며 오른쪽 업무 패널·Workspace·실행 버튼의 새 디자인은 포함하지 않는다. 이후 별도 [오른쪽 업무 패널·수행 상세](#ees-right-panel-20260922)와 검수·배포 범위를 구분한다. [왼쪽 실제 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#sidebar-final-20260922)와 [STATUS](../STATUS.md)를 따른다.

새 후보는 검증한 정확한 커밋에서 만든 wheel/ZIP을 사용한다. 같은 ees.10/Pack 0.2.12라도 JS/CSS 내용과 cache URL 해시를 직접 대조하며 이전 배포 ZIP을 새 UI 묶음으로 재사용하지 않는다. 후보가 미병합이거나 최신 원격/Figma 대조가 미확인인 동안 이를 사내 적용 가능한 main으로 안내하지 않는다. 오른쪽 후속까지 포함한 적용 안내에는 최종 main과 검증 코드의 일치를 확인하고 그 커밋의 묶음/해시를 확정한다.

**실행 전 조건:** 이번 시스템 담당자 변경은 #61/#62와 A안 #63에 PR #64까지 포함한 최종 병합 main을 사용한다. 아래 블록은 기존 공통 적용 경로이며 입력 자리에는 배포 안내의 전체 40자리 SHA를 넣는다. 미병합 PR head·왼쪽만 포함한 SHA·이전 배포 SHA를 대신 넣지 않는다. 10월 이후 재개라면 먼저 [한시 CI 방침 종료 조건](../../evals/status-history-20261211.md#2026년-9월-개발검사-방침)을 확인한다.

최종 적용 원본 확인 후 아래 블록 하나를 기존 Windows PowerShell에서 실행한다. 기존 clone이 `%USERPROFILE%\team-agent-poc`에 있고 등록 Python·실행 설정·캐시가 유지된 상태를 전제한다. clone 위치가 다르면 `$eesRepo`만 실제 기존 경로로 바꾸고 새 clone·환경을 만들지 않는다. 기존 래퍼가 canonical origin·clean main을 검사하고 아래 블록이 HEAD·origin/main·승인한 SHA의 일치를 다시 확인한다. `checkout_changed` 등 원본 불일치는 적용 전 중단이며 reset/force로 맞추지 않는다. Update → Upgrade가 준비/검사 → Stop → Backup → Apply → Start → 같은 원본 ApplyDemo를 수행하므로 별도 ApplyDemo를 추가하지 않는다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesCommit = Read-Host '승인 후 확정한 최종 main의 40자리 SHA'
    if ($eesCommit -cnotmatch '\A[0-9a-f]{40}\z') {
        throw '확정한 전체 SHA가 필요합니다.'
    }
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesManager = Join-Path $eesRepo 'scripts\manage-ees.ps1'
    & $eesManager -Action Update
    $eesHead = & git -C $eesRepo rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'HEAD 조회 실패' }
    $eesMain = & git -C $eesRepo rev-parse origin/main
    if ($LASTEXITCODE -ne 0) { throw 'origin/main 조회 실패' }
    if ($eesHead -cne $eesCommit -or $eesMain -cne $eesCommit) {
        throw '검토 원본과 다릅니다. 적용하지 않고 중단합니다.'
    }
    & $eesManager -Action Upgrade -TrialCommit $eesCommit -Summary
}
```

**정상 적용 후 직전 프로그램으로 복원할 때만** 아래 블록을 사용한다. 같은 기존 clone 경로를 사용하고 실패하면 그 단계에서 중단한다. Restore는 프로그램만 되돌리며 DB·대화·업무 결과·개인 인증·ApplyDemo 자산 변경은 되돌리지 않는다. Backup의 자료 보관과 프로그램 Restore는 별개이며 백업 DB를 평소 원복 수단으로 덮어쓰지 않는다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesManager = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    & $eesManager -Action Stop -Summary
    & $eesManager -Action Restore -Summary
    & $eesManager -Action Start -HealthTimeout 120 -Summary
}
```

Apply/Restore 자체가 중단되어 미완료 기록이 남았다면 위 일반 복원 블록을 사용하지 않고 [기존 프로그램 Restore의 미완료 상태 경로](#ees-wrapper-restore)를 따른다. 잠금 삭제·임의 폴더 이동·자동 원복·반복 Upgrade/Start를 하지 않는다. 실패 시 마지막 `stage/code/next` 요약으로 중단 지점을 판단한다.

승인·적용 후 새로고침하고 P 요약의 완료 수 클릭 → T 제목 → J 선택 순서에서 실제 선택 하나만 연청색인지, J 선택 시 상위 T는 기본 바탕인지 확인한다. 밝은 테마는 분류·단계가 흰색이고 J 사이에만 얇은 선이 있으며, 어두운 테마는 기존 어두운 바탕을 유지한다. 마우스를 치우거나 다른 항목에 hover/Tab해도 선택·포커스를 구분할 수 있어야 한다. 입력 반영 후 별도 실행/다음 이동, 닫기·재열기에서 기존 대화·결과·작성 초안 보존도 대표 흐름이다. 밝음/어두움과 오른쪽·Workspace·Native 선택기 스타일 보존은 Work의 새 Native 검사로 먼저 확인한다. 화면/원문 로그 반출 대신 마지막 요약과 `선택=정상/문제, 수행=정상/문제, 보존=정상/문제` 한 줄이면 된다. Work에서 가능한 검사를 사내 PC로 넘기지 않는다.

<a id="ees-integrated-beta-20260921"></a>

#### 09-21 통합 UX 베타의 적용 준비와 복원 경계

PR #57을 병합한 main `8d294bca8d4a36f157ebfbd651f3b2e023d3fba5`는 이전 단순 UX다. 그 뒤의 통합 UX 베타는 별도 후속 PR에서 검증하며 **PR 게시·배포 ZIP 생성·사내 설치·기동·화면 확인을 각각 구분**한다. 최신 후보 원본과 실제 검사는 [이번 평가 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#integrated-work-beta-20260921), 사내 적용 보고는 [STATUS](../STATUS.md)가 원본이다.

새 묶음은 검증한 깨끗한 커밋의 기존 빌더로 만들고 `manifest.json`의 `source_commit`, `source_dirty=false`, 파일별 SHA-256과 wheel 해시를 대조한다. 프로그램은 `0.11.3+ees.10`, Pack은 `0.2.12` 계약을 유지하며 변경 Work JS/CSS URL은 내용 해시로 캐시를 구분한다. 새 DB·인증 저장소·회사 PC 개발환경은 없다. 기존 사용자 대화·자산·UserValves와 진행 건 snapshot을 보존하며 ApplyDemo는 지정 관리 자산만 조건부 갱신한다.

**적용 전 조건:** 이 후속 PR의 병합과 제한 베타 적용에 대한 승인을 확인하고 최종 main 원본을 확정한다. 미병합 PR head는 아래 `TrialCommit`에 넣지 않는다. 기존 스크립트가 clean main·HEAD·origin/main 일치를 검사한다. 병합 후 원본 SHA가 바뀌면 최종 main의 코드가 검증본과 같은지 확인하고 그 원본으로 묶음·해시를 다시 확정한다. 보호 조건을 우회하거나 임의로 기존 배포 SHA를 재사용하지 않는다.

조건 충족 뒤에는 아래 기존 **Update → Upgrade -TrialCommit** 블록 하나를 사용한다. Upgrade가 기존 등록 Python·캐시를 재사용해 준비/사전 확인 → Stop → Backup → Apply → Start → 같은 원본 ApplyDemo를 처리한다. 회사 PC에 새 `.venv`를 만들거나 ApplyDemo를 따로 반복하지 않는다. 10월 재개라면 먼저 STATUS의 한시 CI 방침 종료 조건을 확인한다.

적용 후 Ctrl+F5로 갱신하고 [대표 베타 흐름](07-team-quickstart.md#통합-ux-베타에서-확인할-흐름)을 확인한다. 마지막 EES 결과와 `기존 대화=정상/문제, 업무 화면=정상/문제` 정도만 전달한다. LLM 답변 품질·실제 인증·Windows 기동은 Work 합성 브라우저 검사로 통과 처리하지 않는다.

**복원:** 정상 적용 뒤 직전 프로그램으로 돌아가려면 기존 [Stop → Restore → Start](#ees-wrapper-restore) 안내를 사용한다. Apply/Restore 자체가 중단된 경우에는 그 안내의 미완료 상태 전용 Restore 절차를 따른다. `Restore`는 직전 프로그램만 되돌리고 현재 DB·대화·업무 이력·ApplyDemo 변경·개인 인증은 되돌리지 않는다. `Backup`의 DATA_DIR·키·설정 보관과 프로그램 Restore는 별개다. 백업 DB를 평소 원복 수단으로 덮어쓰지 않으며 실패하면 stage/code에서 멈추고 Upgrade/Start를 반복하지 않는다.

#### 2026년 9월 고정 원본 시험 적용

사용자 결정으로 9월에는 GitHub 원격 검사를 생략하고 변경별 로컬 검증을 마친 원본을 시험 적용합니다. **`Upgrade -TrialCommit <검토한 40자리 원본 SHA>`**는 필요한 프로그램 묶음 준비부터 백업·적용·기동·지정 자산 반영까지 연결합니다. ZIP을 브라우저에서 내려받거나 저장 경로를 입력할 필요가 없습니다. 인자 없는 기본 `Upgrade`·`ApplyDemo`는 성공한 main CI를 확인하는 기존 동작을 유지하며 CI 실패 시 시험 경로로 자동 전환하지 않습니다.

**후보 ZIP은 왜 만드나요?** ZIP은 현재 Apply가 프로그램 wheel·지정 Agent Pack·원본/파일 해시 manifest를 검증하는 내부 배포 형식입니다. Work에서 만든 후보는 그 원본의 패키징·무결성을 미리 확인하고 동결해 전달하기 위한 것이며, 매번 사용자가 내려받아야 하는 파일은 아닙니다. 위 자동 경로는 첨부 ZIP을 받는 대신 정확한 병합 main에서 자체 ZIP을 준비합니다. 기존 캐시에서 재사용하는 것은 해시가 검증된 공식 Open WebUI 원본 wheel이며, 변경된 EES 원본의 wheel/ZIP은 새로 만듭니다. 이전 후보 ZIP·해시를 새 원본으로 재사용하지 않고, 정상 완료 후 준비 임시 ZIP은 정리하되 공식 원본 캐시는 유지합니다.

배포 안내에서 받은 정확한 SHA로 다음 블록을 한 번 실행합니다. 기존 Update로 래퍼를 먼저 갱신하며 앞 단계가 실패하면 멈춥니다. `Upgrade -TrialCommit`이 마지막 ApplyDemo도 호출하므로 따로 반복하지 않습니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesManager = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    & $eesManager -Action Update
    & $eesManager -Action Upgrade -TrialCommit '배포 안내의 40자리 원본 SHA' -Summary
}
```

- canonical origin의 clean main·HEAD·origin/main이 검토한 원본과 같아야 합니다. 작업 잠금과 기존 프로그램/미완료 상태를 확인하며 다른 브랜치·로컬 수정·다른 SHA는 거절합니다. TrialCommit은 GitHub 검사 성공을 뜻하지 않습니다. GitHub PAT나 새 실행기·가상환경·의존성 설치를 요구하지 않습니다.
- 첫 준비에서는 기존 Git 프록시와 TLS 검증으로 [PyPI의 고정 버전 정보](https://docs.pypi.org/api/json/#get-a-release)와 `files.pythonhosted.org`의 공식 Open WebUI 0.11.3 wheel을 받습니다. 파일명·고정 SHA-256·크기를 대조한 원본만 기존 운영 상태 폴더에 보관하고 이후에도 재사용 전에 해시를 확인합니다. 초기 설치 때의 PyPI 접속 성공을 실제 파일 호스트의 현재 접근 성공으로 확대하지 않습니다. 다운로드 실패·손상된 캐시에서는 서버 종료 전에 멈추며 인증서 검증 해제나 허용 목록 변경을 하지 않습니다.
- 지정 Git 커밋을 줄바꿈이 변환되지 않는 임시 작업 폴더에서 기존 두 빌더로 묶습니다. Windows checkout 설정에 따른 CRLF 변환을 배포 원본으로 쓰지 않습니다. 기존 등록 Python의 표준 라이브러리만 사용하며 설치된 uvx 환경·의존성·사용자 자료를 수정하지 않습니다. ZIP은 내부 전달 형식으로 자동 준비·검증됩니다.
- 원본·프로그램 해시/RECORD·대상 버전/의존성 확인을 마친 뒤 **Stop → Backup → Apply → Start → 같은 원본의 ApplyDemo**를 한 번 수행합니다. 앞 단계 실패 시 다음 단계는 실행하지 않습니다. 이미 같은 원본이 설치되어 있고 파일·관리 프로세스·정상 응답이 확인되면 프로그램 재준비/재시작을 생략하고 지정 자산 확인으로 이어집니다. 다른 원본이면 같은 버전 문자열이어도 검토한 원본으로 적용합니다.
- `Backup`은 기존 등록 경로의 DATA_DIR 전체(업무 DB 포함)·키·설정을 서버 종료와 작업 잠금 아래 복사합니다. 파일 해시·원본 무변경·복사한 WebUI DB 검사를 마친 뒤 내부 백업 참조를 저장합니다. 백업 실패 시 프로그램·자산을 적용하지 않습니다. 기존 Start의 최대 120초 health 확인을 사용하고 시간 초과 뒤 자동 반복·원복하지 않습니다.
- 실패한 적용에 필요한 ZIP 경로와 상세 결과는 사내 기록에 남깁니다. 프로그램 성공 뒤 자산 적용이 실패하면 프로그램을 자동 복원하지 않고 해당 자산 단계의 실패를 알립니다. 성공한 준비 임시 폴더는 정리하고 공식 원본 캐시는 유지합니다. 프로그램 `Restore`는 직전 프로그램만 복원하며 현재 DB를 백업으로 덮거나 ApplyDemo의 자산 변경을 취소하지 않습니다. 사용자 작성 Skill·Tool·Prompt·모델·연결은 기존 관리 경계와 조건부 저장 보호를 유지합니다.

<a id="ees-work-panel-trial-20260916"></a>

**2026-09-16 당시 업무 패널·Workspace 적용 안내:** 아래는 [PR #52](https://github.com/knadalkim-a11y/team-agent-poc/pull/52)에 전달한 당시 확인 범위이며 현재 ees.10 적용은 [09-17 안내](#ees-work-panel-trial-20260917)를 따른다. PR #52의 검토한 변경을 위 고정 원본 경로로 적용하도록 안내했다. 배포 안내의 정확한 병합 SHA를 사용하고, 앞선 설치 원본 `87f3f2922a4a`·프로그램 `0.11.3+ees.9`와 구분한다. 버전 문자열은 같아도 원본 커밋이 다르면 새 프로그램을 준비·적용한다. 당시 Agent Pack 소스는 변경하지 않았으며 마지막 자산 확인은 Upgrade가 자동 수행하므로 ApplyDemo를 따로 실행하지 않는다. 해당 원본의 실제 설치 성공은 사내 결과를 받은 뒤 기록한다.

성공 후 기존 주소에서 **Ctrl+F5로 완전히 새로고침**한다. 정적 파일 경로가 `/_ees9/`로 같으므로 열린 페이지의 이전 JS/CSS를 새 화면으로 판정하지 않는다. 한 번의 확인에서 아래 내용을 함께 본다.

- 기존 대화가 열리고 사이드바 제목이 `업무`인지 확인한다.
- 프로세스는 전체 목표/태스크 진행, 태스크는 완료 조건/잡 목록, 잡은 수행 방식/최근 결과·근거를 구분해 보여주는지 확인한다. 현재 모의 점검을 실제 공장 점검 결과로 해석하지 않는다.
- Workspace 업무 절차의 여백·글꼴·버튼이 다른 탭과 어울리고, 편집 중 다른 탭을 오갔다 돌아와도 초안이 유지되는지 확인한다. 확인용 변경을 게시할 필요는 없다.
- 저장된 과거 실행을 열었을 때 하위 잡의 입력·결과를 펼쳐 볼 수 있고 현재 대화·업무 선택이 유지되는지 확인한다. 기존 기록이 없으면 그 항목만 미확인으로 남긴다.

외부에는 마지막 `EES action=upgrade`/`EES action=apply_demo` 결과 요지와 `화면=정상/문제, 대화=유지/문제, 초안=유지/문제, 이력=정상/미확인/문제` 정도만 직접 타이핑한다. 실패하면 마지막 실패 요약 한 줄로 멈추고 반복 Upgrade·Start나 임의 Restore를 하지 않는다. 상세 기록과 새/직전 프로그램은 기존 등록 경로에 보존한다. [코드·시험·적용 경계](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#workspace-native-design-20260915).

<a id="ees-work-panel-trial-20260917"></a>

**2026-09-17 P/T/J 패널·대화 통합 적용:** ees.10 / Agent Pack v0.2.11은 [승인한 상세 설계](../mockups/ees-work/TASK.md#work-panel-chat-design-20260916)의 읽기 전용 탐색·첫 저장/실행·같은 업무의 대화 처리를 함께 적용한다. [이번 검사 결과](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#work-panel-chat-implementation-20260917)와 병합 원본을 확인한 뒤, 배포 안내에서 전달한 정확한 40자리 SHA로 위 **Update → Upgrade -TrialCommit** 블록을 한 번 실행한다. Upgrade가 **Stop → Backup → Apply → Start → 같은 원본의 ApplyDemo**를 수행하므로 ApplyDemo를 따로 반복하지 않는다. 마지막 확인된 사내 설치는 `87f3f2922a4a`의 ees.9이며 Git 병합·안내만으로 새 설치 성공을 기록하지 않는다.

새 프로그램 표시는 `0.11.3+ees.10`, 정적 자산 경로는 `/_ees10/`이다. 성공 후 기존 주소에서 **Ctrl+F5로 새로고침**하고 아래 소수 흐름을 함께 확인한다. 기존 대화·모델 연결·GLM 5.3 설정·사용자 자산은 유지한다.

- 기존 대화를 열고 P의 태스크 표 → T의 잡 표 → J의 입력·결과로 이동한다. Workspace 업무 절차의 서체·간격·버튼이 다른 탭과 어울리는지 함께 본다.
- 진행 건이 없는 게시 절차에서 J를 선택해 `무엇을 확인하는 업무야?`라고 묻는다. 같은 선택 업무를 설명하고 질문만으로 진행 건이나 확인 기록을 만들지 않아야 한다. 기존 건이 있는 범위라면 선택해서 이어가며 확인용 새 건을 임의로 추가하지 않는다.
- 필요한 업무 입력을 실제 반영하는 시점에만 저장한다. 실행은 별도 의도에서 수행하며 입력·결과가 같은 J에 반영되는지 본다. 미저장 값은 다른 업무를 봤다 돌아와도 같은 J에 남고, 과거 이력은 읽기만 가능해야 한다. 없는 이력·충돌 상황을 새로 만들 필요는 없으며 해당 항목은 미확인으로 남긴다.

외부에는 마지막 적용 요약과 `패널=정상/문제, 대화=유지/문제, 선택업무=일치/문제, 저장=정상/미확인` 정도를 **1~2줄만 직접 타이핑**한다. 실패하면 마지막 `stage/code/next` 요약 한 줄로 멈춘 지점을 판단하고 같은 Upgrade·Start를 자동 반복하지 않는다. 실제 DB/AP 점검은 이번에도 모의 실행이며 새 화면·모델 응답을 운영 연결 성공으로 해석하지 않는다.

이번 업무 DB 변경은 중복 요청 처리를 위한 `action_requests` 테이블 추가다. 기존 자료·정의·진행 결과는 보존하고 **프로그램 Restore는 현재 DB나 Agent Pack을 되돌리지 않는다.** 직전 ees.9 프로그램은 기존 저장 자료를 읽는 범위를 유지하지만 새 Workflow Tool 0.3.0의 선택/변경 계약을 지원하지 않아 프로그램 갱신을 안내한다. Restore 후 새 Tool을 우회 실행하거나 사용자 자산을 예전 값으로 일괄 덮지 않는다. 실제 호환 검증과 미실행 Windows·Native 브라우저 범위는 [이번 평가 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#work-panel-chat-implementation-20260917)을 따른다.

기존에 검증한 ZIP 파일이 있는 경우의 `Apply`·`Backup`·`ApplyDemo -TrialCommit`도 계속 지원하며 아래 수동 안내를 따릅니다. 새 자동 준비 경로의 원본은 [시험 업데이트](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/ees_trial_upgrade.py)와 [묶음 준비](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/ees_trial_bundle.py), 기존 적용 코드는 [운영자 진입점](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/manage_ees.py)입니다.

사내 실행 후 마지막 `EES` 결과와 기존 대화/업무 화면 확인을 1~2줄만 전달합니다. 실제 모델 확인은 새 EES 대화에서 사이드바를 먼저 선택하지 않고 “셋업 업무를 진행하려고 해. 등록된 절차를 찾아 필요한 조건부터 확인해 줘”라고 요청해 후보 탐색·필요한 질문·계획이 이어지는지 봅니다. 모의 점검을 실제 설치 완료로 기록하지 않습니다. 실제 적용 및 미실행 Windows/브라우저/모델 범위는 [STATUS](../STATUS.md)를 따릅니다.

<a id="ees-wrapper-apply"></a>

**ees.13 현재 적용은 [통합 적용·복구 안내](#integrated-work-install-20261002)를 우선한다.** 아래 공통 명령의 프로그램 Stop/Backup/Apply/Restore/Start 절차를 재사용하며, ees.11 설명과 ApplyDemo 후속 등록은 당시 이력이다. 새 후보에 ApplyDemo를 실행하지 않는다.


#### 수동 ZIP 적용·확인 안내

**검토한 구현본이 main에 반영된 뒤 사용합니다.** 기본 전달은 CI 산출물을 사용하고, 2026년 9월에는 [고정 원본 시험 적용](#ees-wrapper-trial)을 사용합니다. 현재 게시·검증 상태는 [STATUS](../STATUS.md), 실제 사내 결과는 [구현 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-implementation)에서 구분합니다. 이미 등록한 운영 PowerShell과 `%USERPROFILE%\team-agent-poc` checkout을 사용하며 최초 Init·후보 Prepare·pandas 진단을 반복하지 않습니다. 기존 저장 설정과 Python이 있어야 하며 누락·불일치는 사전 확인에서 중단합니다.

승인된 새 ees.11 Apply에는 EES Work `0.11.3+ees.11`을 포함한 프로그램 ZIP과 그 ZIP의 `manifest.json`에 있는 전체 `source_commit`을 사용합니다. [전달물 준비](#release-delivery)의 프로그램 포함 산출물을 선택하며 ees.10 이하 ZIP에는 새 시스템 담당자/P별 작성 프로토콜이 없으며 ees.9 이하에는 패널·첫 쓰기·대화 선택 계약도 없습니다. 이번 ees.11의 실제 준비·미실행과 적용 승인은 [시스템 담당 가이드](#system-authoring-20260924)와 STATUS를 먼저 확인합니다. Apply는 새 ZIP의 해시·wheel·대상 버전/의존성·앱 경로를 다시 확인합니다. 운영 코드 최신 HEAD를 프로그램 Commit에 넣지 않으며, Agent Pack 전용 ZIP이나 후보 venv를 새 전달물로 사용하지 않습니다.

`$eesBundle`에는 **파일명과 `.zip` 확장자까지 포함한 새 ZIP의 전체 경로**, `$eesProgramCommit`에는 manifest의 40자리 source_commit을 넣습니다. Downloads 같은 폴더만 지정하면 실패합니다. 경로를 채팅에 알려줄 필요는 없습니다. 아래 블록은 **Git 갱신 → 읽기 전용 사전 확인 → 정상 종료 → 데이터 백업 → 프로그램 적용 → 명시적인 시작** 순서입니다. 앞 단계가 실패하면 그 자리에서 멈춥니다. 특히 CheckOnly 실패 시 Stop을 실행하지 않습니다. 기존 프로세스를 식별하지 못하거나 포트가 사용 중이면 임의 종료하지 않습니다. 전체 적용·자동 전환·복구·서버 시작을 반복하지 않고 첫 기동의 health 확인을 최대 120초로 요청하며, 시간 초과를 배포 성공으로 해석하지 않습니다. 기존 기본값이나 등록 설정은 바꾸지 않습니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesRepo = Join-Path $env:USERPROFILE 'team-agent-poc'
    $eesManager = Join-Path $eesRepo 'scripts\manage-ees.ps1'
    & $eesManager -Action Update
    $eesBundle = '새 EES Work 프로그램 ZIP의 전체 경로'
    $eesProgramCommit = '이 ZIP manifest.json의 40자리 source_commit'
    & $eesManager -Action Apply -Bundle $eesBundle -Commit $eesProgramCommit -CheckOnly -Summary
    & $eesManager -Action Stop -Summary
    & $eesManager -Action Backup -Summary
    & $eesManager -Action Apply -Bundle $eesBundle -Commit $eesProgramCommit -Summary
    & $eesManager -Action Start -HealthTimeout 120 -Summary
}
```

이번 이름 변경이 성공하면 기존 주소에서 새로고침 뒤 **탭/로그인 화면의 EES Work 이름과 기존 대화 접근**을 확인합니다. 공장별 업무 트리의 Tool 연결은 [ApplyDemo와 대표 확인](#ees-work-demo)을 이어서 사용합니다. 인증/저장·20회 안정성 등 완료한 전수 검사를 반복하지 않습니다. 외부에는 아래 두 줄만 직접 타이핑하며 경로·주소·로그·파일·사진은 전달하지 않습니다.

```text
마지막 EES 줄: action=... result=... changed=... commit=... stage=... program=... running=...
화면: EES Work 이름=정상/미확인, 기존 대화=유지/미확인
```

실패하면 마지막 `EES` 줄에서 `action/result/stage`와 표시된 `error/errno/winerror/at`만 한 줄로 전달합니다. 일반 파일/상태 예외의 `at`는 저장소 내부 코드 파일명/행이며 개인 경로나 원문 오류는 출력하지 않습니다. `stage`는 작업 종류일 수 있으므로 코드 위치와 함께 판단하고, 이미 실패한 Apply를 새 출력 형식을 얻기 위해 반복하지 않습니다. 이전 버전의 `local_state_or_file_unavailable`만 남은 오류는 원래 예외를 복원할 수 없습니다. [이번 보완과 사내 실패 근거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-error-evidence). PowerShell에서 먼저 막혀 EES 줄이 없다면 실패한 작업명과 짧은 오류 종류만 전달하고 나머지 명령을 실행하지 않습니다. `result=ok`인 Apply는 프로그램 파일 적용 성공이며, Start의 health와 화면 확인까지 완료해야 실제 사내 적용 성공으로 기록합니다. 마지막 서버 가동 보고는 현재 상태로 간주하지 않습니다.

Start의 `stage=health_check` 시간 초과는 지정한 시간 안에 정상 응답을 확인하지 못했다는 뜻입니다. 프로세스를 자동 종료하지 않으므로 나중에 접속될 수 있으며, 시간 초과만으로 Start/uvx를 반복하거나 Restore를 실행하지 않습니다. 이후 기존 주소 접속을 확인했고 다른 문제가 없다면 추가 로그 수집을 요구하지 않습니다. 저장된 실패는 당시 대기 결과로 보존하고 이후 접속 관찰을 별도로 기록하며, 원래 서버의 접속을 EES 수정본 Apply 성공으로 간주하지 않습니다.

<a id="ees-wrapper-manual-promote"></a>

#### 탐색기에서 실제 프로그램 폴더를 옮긴 뒤 적용 완료

**정상 실행 중인 서버나 ApplyDemo 자산 충돌에는 이 블록을 사용하지 않습니다.** 프로그램 Upgrade를 실행하다 `code=program_rename_blocked next=manual_promote`로 멈춘 직후에만 사용합니다. 실패 기록과 현재 pending을 다시 읽어 `apply/promote`, 서버 정지, program 없음·previous/staging/ZIP 있음·lock 없음인 경우에만 탐색기를 엽니다. 이 블록은 기존 customized 프로그램을 업데이트하던 상황용입니다.

탐색기가 열리면 **`program.staging`을 F2로 `program`으로 변경하고 성공한 뒤에만 PowerShell에서 Enter**를 누릅니다. 이름 변경이 거부되면 Ctrl+C로 끝내고 `rename=failed` 한 줄만 전달합니다. `program.previous`는 그대로 보존하고 기존 폴더를 덮어쓰지 않습니다. Restore·Start·Update 등 다른 작업을 했다면 오래된 실패 기록으로 이 블록을 재사용하지 않습니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $m = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    $f = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
    $c = Get-Content -LiteralPath $f -Raw -Encoding UTF8 | ConvertFrom-Json
    $last = Join-Path $c.state_root 'last-operation.json'
    $reg = Join-Path $c.state_root 'deployment.json'
    $s = Get-Content -LiteralPath $last -Raw -Encoding UTF8 | ConvertFrom-Json
    $r = Get-Content -LiteralPath $reg -Raw -Encoding UTF8 | ConvertFrom-Json
    $p = $r.customization.pending
    $b = $s.result.bundle
    $k = $p.target.source_commit
    $program = Join-Path $c.state_root 'program'
    $staging = Join-Path $c.state_root 'program.staging'
    $previous = Join-Path $c.state_root 'program.previous'
    $lock = Join-Path $c.state_root 'deployment.lock'
    if ($s.action -ne 'upgrade' -or $s.failed -ne $true -or
        $s.result.stage -ne 'apply' -or $s.result.next -ne 'manual_promote' -or
        $s.result.code -ne 'program_rename_blocked' -or
        $s.result.program_rename.stage -ne 'promote' -or
        $p.action -ne 'apply' -or $p.stage -ne 'promote' -or
        $r.phase -ne 'idle' -or $r.process -or $r.pending -or $r.launch_uncertain -or
        $k -notmatch '^[a-f0-9]{40}$' -or -not $b -or
        -not (Test-Path -LiteralPath $b -PathType Leaf) -or
        (Test-Path -LiteralPath $lock) -or (Test-Path -LiteralPath $program) -or
        -not (Test-Path -LiteralPath $staging -PathType Container) -or
        -not (Test-Path -LiteralPath $previous -PathType Container)) {
        throw 'EES recovery stopped: state_changed'
    }
    $backup = Join-Path (Split-Path -Parent $b) ('recovery-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $backup | Out-Null
    Copy-Item -LiteralPath $last -Destination $backup
    Copy-Item -LiteralPath $reg -Destination $backup
    Invoke-Item -LiteralPath $c.state_root
    [void](Read-Host 'Rename program.staging to program in Explorer, then press Enter')
    if ((Test-Path -LiteralPath $staging) -or
        -not (Test-Path -LiteralPath $program -PathType Container)) {
        throw 'EES recovery stopped: rename_incomplete'
    }
    & $m -Action Apply -Bundle $b -Commit $k -Resume -Summary
    & $m -Action Start -HealthTimeout 120 -Summary
    & $m -Action ApplyDemo -Summary
}
```

원래 Upgrade 오류와 적용 상태 기록은 보존 ZIP 옆의 새 `recovery-*` 폴더에 함께 복사하며, 복사 실패 시 이름 변경 안내 전에 멈춥니다. 이 기록은 사내에 보존하고 외부로 전달하지 않습니다. Resume은 같은 보존 ZIP/commit, 현재 정지/포트·잠금 상태, 새 program과 직전 previous의 전체 파일·기록을 검증한 뒤 적용 기록을 완료합니다. 재다운로드·재추출·재설치는 없고, Apply -Resume 성공 뒤에만 Start, Start 성공 뒤에만 ApplyDemo를 실행합니다. 실패한 블록이나 health 시간 초과 뒤의 Start를 반복하지 않으며 마지막 실패한 EES 요약 한 줄만 전달합니다.

**과거 이력:** 2026-09-10의 `errno=13/winerror=5` 수동 변경 안내 뒤 사용자가 EES Portal 이름 표시를 확인했습니다. 당시 개별 Resume/Start/ApplyDemo 출력과 패널 v0.1.3 반영은 별도 미확인이며, 그 이름 확인을 이번 ees.7 성공으로 간주하지 않습니다. [당시 실패·후속 관찰](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-portal-upgrade-apply-failure). 2026-09-14의 복구·현재 적용 경계는 [별도 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees7-apply-recovery-20260914)에서 관리합니다.

아래 고정 ZIP·커밋 명령은 **ees.1 최초 적용 당시의 복구 안내**입니다. 현재 Portal 신규 적용에는 [새 프로그램 ZIP 절차](#ees-wrapper-apply)를 사용하며, 기존 미완료 ees.1 기록의 재개가 필요할 때만 그 기록·보존한 전달물을 별도로 대조합니다.

2026-09-09 사내 별도 프로그램 복사본에서 Python의 rename 실패 뒤 같은 폴더의 탐색기 이름 변경 성공을 보고받았습니다. 실행 프로세스와 경과 시간이 함께 달라졌으므로 Python 결함이나 특정 보안 제품을 원인으로 단정하지 않습니다. 원인을 알아내기 위한 반복 검사 대신, 사용자가 폴더를 옮기고 래퍼가 검증·완료하는 명시적 경로를 지원합니다. 시험용 `done-*`은 운영 적용 기록에 속하지 않으므로 채택하지 않습니다.

아래 첫 블록은 원본으로 Restore된 상태에서 새로 적용할 때 사용합니다. 이미 Apply·Start를 완료했다면 반복 실행하지 않습니다. 기존 ZIP을 Downloads에 보존한 경우의 경로이며 다른 위치라면 `$b`만 실제 ZIP 파일 전체 경로로 바꿉니다. Update→CheckOnly→Stop→Apply 순서로 한 번 실행합니다. Apply가 바로 성공하면 Start까지 진행하므로 수동 변경/Resume을 생략합니다. Apply가 promote에서 중단되고 staging만 남아 있으며 잠금이 해제된 경우에만 관리 폴더를 열고 `next=manual_rename`으로 끝냅니다. 이때 서버는 아직 시작하지 않습니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $m = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    $b = Join-Path $env:USERPROFILE 'Downloads\EES-demo-4a8779bbf3ee.zip'
    $k = '4a8779bbf3ee078abe8c94ff75b59fa3bb7aad50'
    & $m -Action Update
    & $m -Action Apply -Bundle $b -Commit $k -CheckOnly -Summary
    & $m -Action Stop -Summary
    try {
        & $m -Action Apply -Bundle $b -Commit $k -Summary
    } catch {
        $f = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'
        $c = Get-Content -LiteralPath $f -Raw -Encoding UTF8 | ConvertFrom-Json
        $r = Get-Content -LiteralPath (Join-Path $c.state_root 'deployment.json') -Raw -Encoding UTF8 | ConvertFrom-Json
        $p = $r.customization.pending
        if ($p.action -ne 'apply' -or $p.stage -ne 'promote' -or
            (Test-Path -LiteralPath (Join-Path $c.state_root 'deployment.lock')) -or
            (Test-Path -LiteralPath (Join-Path $c.state_root 'program')) -or
            -not (Test-Path -LiteralPath (Join-Path $c.state_root 'program.staging') -PathType Container)) { throw }
        Invoke-Item -LiteralPath $c.state_root
        'next=manual_rename program.staging -> program'
        return
    }
    & $m -Action Start -HealthTimeout 120 -Summary
}
```

**`next=manual_rename`이 표시된 경우에만**, 열린 폴더의 **`program.staging`을 F2로 `program`으로 변경**합니다. 시험용 probe/done이나 원본 uvx 폴더가 대상이 아닙니다. 이름 변경이 실패하거나 이미 program이 있으면 덮어쓰지 않고 멈춥니다. 성공한 뒤에만 아래 두 번째 블록을 실행합니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $m = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    $b = Join-Path $env:USERPROFILE 'Downloads\EES-demo-4a8779bbf3ee.zip'
    $k = '4a8779bbf3ee078abe8c94ff75b59fa3bb7aad50'
    & $m -Action Apply -Bundle $b -Commit $k -Resume -Summary
    & $m -Action Start -HealthTimeout 120 -Summary
}
```

<a id="ees-wrapper-manual-resume"></a>

Resume은 정상 작업 잠금과 서버 종료·포트 검사를 유지합니다. 저장된 pending=apply/promote와 같은 ZIP/commit, 이전 선택 기록, program 전체 해시/metadata, 직전 보관본을 확인하고 staging이 없을 때만 완료 기록을 남깁니다. 새 작업 소유자를 먼저 기록하며 완료 저장 실패 시 미완료 상태를 보존합니다. 별도 경로 입력·시험 복사본 채택·파일 이동/추출·남은 잠금 회수·자동 Restore/Start/재시도는 추가하지 않습니다. Resume 실패 시 Start도 실행되지 않으며 기존 명시적 Restore는 유지합니다. `-Resume -CheckOnly`는 같은 완료 조건의 읽기 검증이고 서버를 종료하거나 완료 기록을 쓰지 않습니다.

사내 결과는 **Apply/Resume와 Start 결과 한 줄, 이름/아이콘·기존 대화·대표 조회 확인 한 줄**만 전달합니다. 실패하면 마지막 EES 줄의 action/result/stage와 표시된 오류 코드만 전달하며, 수동 이름 변경 실패는 그 사실 한 줄이면 됩니다. Start의 health 시간 초과 뒤에는 Start/uvx를 반복하지 않고 위의 지연 기동 안내를 따릅니다. Resume 성공은 프로그램 적용 기록 완료이며 실제 사내 성공은 Start/화면 확인과 구분합니다. [구현·검증 및 사내 결과](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-manual-resume).

<a id="ees-wrapper-restore"></a>

**직전 프로그램으로 되돌릴 때만** 아래 별도 블록을 사용합니다. 최초 Apply의 직전 상태는 원래 Open WebUI이며, 복원 완료 뒤 같은 Restore를 반복해도 변경하지 않습니다. 보관본·잠금·미완료 기록이 일치하지 않으면 멈추고, 임의 잠금 삭제·프로세스 강제 종료·DB 복구를 하지 않습니다. Start 실패 뒤 Restore가 자동 실행되는 구조는 아닙니다.

일반 원복은 Stop→Restore→Start 순서입니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesManager = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    & $eesManager -Action Stop -Summary
    & $eesManager -Action Restore -Summary
    & $eesManager -Action Start -HealthTimeout 120 -Summary
}
```

**‘시험해 보기’가 들어간 판(2026-11-24, 사내 적용 전)에서 되돌릴 때:** Restore는 자료를 바꾸지 않으므로, 되돌리기 전 24시간 안에 손댄 시험이 이전 프로그램의 실행 기록에 ‘취소’ 건으로 남습니다. 실행이나 다른 업무를 막지는 않습니다. 다만 그 시스템을 볼 수 있는 사람이면 작성 권한이 없어도 그 안의 게시 전 초안 작업 이름·체크·도구 결과를 볼 수 있습니다. 또 이전 프로그램은 저장하면 게시까지 하므로, 새 프로그램에서 저장만 해 둔 변경이 다음 저장 때 함께 게시됩니다. [호환 범위](../mockups/ees-work/TASK.md#try-before-publish-implementation-20261124).

**Apply/Restore 작업 자체가 중단되어 미완료 기록이 남은 경우**에는 아래처럼 Restore를 직접 실행합니다. 잠금까지 남아 있다면 Stop이 먼저 차단될 수 있습니다. Restore가 저장된 작업 소유자의 종료·잠금 일치와 현재 서버 종료·포트 상태를 확인한 뒤 복원하며, 확인되지 않으면 변경하지 않고 멈춥니다. 성공했을 때만 Start를 이어갑니다.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $eesManager = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    & $eesManager -Action Restore -Summary
    & $eesManager -Action Start -HealthTimeout 120 -Summary
}
```

현재 선택·실행 상태만 필요할 때는 같은 진입점의 `-Action Status -Summary`를 사용합니다. `program=original/customized`는 프로그램 선택, `incomplete/invalid`는 미완료/불일치, `-`는 해당 요약에서 미확인이라는 뜻입니다. Status의 `result=ok`만으로 프로그램 정상이나 health 성공을 판정하지 않으며 실제 화면·연동 성공을 대신하지 않습니다. 새 방식 채택 후 상태 형식은 구형 후보 명령을 거부하며 이전 실패·배포 기록은 보존합니다.

### 검사와 전달물 생성

<a id="ci-scopes"></a>

GitHub Actions의 두 워크플로는 **Run workflow**를 눌러 직접 실행합니다. PR을 만들거나 갱신할 때, main에 병합할 때, 이전 배포 요청 파일을 수정할 때도 자동으로 시작하지 않습니다.

**기존 71번 Windows 앱만 배포할 때**는 [EES Workflow 71 ZIP](https://github.com/knadalkim-a11y/team-agent-poc/actions/workflows/ees-workflow-zip.yml)에서 `main`을 선택합니다. 추가 입력 없이 `ees-workflow-<SHA>` 하나를 만듭니다. 전체 CI는 실행하지 않습니다.

**검사 범위를 고르거나 기존 프로그램까지 배포할 때**는 [EES delivery](https://github.com/knadalkim-a11y/team-agent-poc/actions/workflows/ees-delivery.yml)를 사용합니다.

| 목적 | 브랜치 | 선택할 범위 |
|---|---|---|
| 빌드 없이 빠르게 확인 | 작업 브랜치 | `quick`으로 시험 ID, 문서, Python·Node 소스를 검사합니다. |
| 특정 환경이나 기능만 확인 | 작업 브랜치 | `browser`, `linux`, `windows` 중 하나를 고릅니다. 필요한 경우 `suites`에 묶음 이름을 입력합니다. |
| 병합 전에 전체 확인 | 작업 브랜치 | `full`을 고르고 `suites`를 비웁니다. |
| 전체 검사와 두 배포본 생성 | main | 기본값인 `full`, 빈 `suites`, 프로그램 ZIP 포함을 유지합니다. |

이미 같은 main 커밋에 유효한 배포 ZIP이 있으면 다시 빌드할 필요가 없습니다. 사내 PowerShell은 기존 배포본을 적용하며 GitHub 검사를 시작하지 않습니다.

- **기존 Native 전달 조건**은 현재 main과 실행 SHA 일치, 전체 검사 성공, 해당 실행의 `ees-program-<SHA>` 업로드 성공입니다. 성공한 실행의 **Summary → EES Workflow 사내 배포**에서 고정된 블록을 가져옵니다. 브랜치 실행과 Agent Pack 전용 실행에는 이 블록이 없습니다. 실행 중이거나 결과가 아직 없다면 사내에 적용 명령을 먼저 전달하지 않습니다.
- **71번**은 성공한 main 실행의 SHA와 `ees-workflow-<SHA>`를 대조합니다. 전체 실행을 쓴다면 같은 실행의 `ees-program-<SHA>`도 확인합니다. 이미 등록한 71번 앱은 기존 운영 계정으로 [`-Action UpdateWorkflow`](../../standalone/README.md#workflow-update)를 실행하고 `commit`을 확인합니다. 이 명령을 지원하지 않는 도구만 처음 한 번 `-Action Update`로 갱신하세요. Open WebUI의 주소를 처음 넘길 때는 [`deploy.ps1` 전환 절차](../../standalone/README.md#workflow-handover)를 따르세요. 기존 Native용 고정 SHA 명령은 main이 바뀌면 새로 준비합니다.
- **수동 요청이 403으로 거절되면** 같은 요청을 반복하거나 서버의 토큰 권한을 늘리지 않습니다. 개발 담당자가 대상 SHA의 실행 여부와 권한을 확인합니다. 해당 검사 시작 요청만 실패했다면 서비스 교체는 시작하지 않았습니다.
- 원본 Native와 EES 프런트엔드는 별도 환경에서 동시에 빌드합니다. 두 작업이 성공한 뒤 통합 검사를 진행합니다. 긴 시험 묶음은 서로 독립적인 모듈을 두 그룹으로 나눠 실행하고 한쪽이라도 실패하면 ZIP을 만들지 않습니다.
- `EES delivery`는 main에서 부분 범위를 고르거나 프로그램 ZIP 포함을 해제하면 계획 단계에서 중단합니다.
- 브랜치의 부분 실행은 그 브랜치의 최신 커밋을 검사하며 main과 합친 결과가 아닙니다. ZIP을 만들지 않고 배포 근거도 아닙니다.
- 빠른 검사에서는 프로그램이 필요한 시험이 건너뛰어집니다. 그 시험은 전체 검사에서 필수입니다.
- 범위별 작업과 묶음 이름은 `tests/ees_delivery_suite.py`의 `plan()`이 정합니다. `python tests/ees_delivery_suite.py --plan browser --suites native-compose`로 어떤 작업이 도는지 미리 볼 수 있습니다.

전체 검사가 Python 3.11 / Windows·Linux의 패키징·설치·복구 시험과 실제 브라우저 검사를 모두 통과하면 `EES-demo-<commit>.zip`을 Actions artifact로 생성합니다. 브랜치에서 `browser`·`linux`·`full` 범위를 실행하면 실제 제품 검사를 통과한 동일 wheel로 `ees-review-candidate-<SHA>` 검토 ZIP도 만듭니다. 이 산출물은 병합/사내 실행 승인이 아니며 기본 Upgrade는 성공한 main 실행만 선택합니다. 전체 실행은 기본으로 프로그램 wheel을 포함합니다. Prompt·Skill만 바뀌어 작은 Agent Pack 묶음만 필요하면 실행할 때 `include_branding`을 끕니다. 전체 검사에는 패키징, 배포 상태·백업, 고정 의존성의 오프라인 설치, 실제 합성 서버의 시작·정상 종료와 Upgrade의 선택/다운로드/실패 경계가 포함됩니다. Linux CI는 기본 Chrome에서 실제 wheel의 CSS·폰트와 기본 대화 구조의 fixture를 사용해 밝은/어두운/좁은 화면의 계산된 스타일도 확인합니다. 전체 WebUI 로그인·스트리밍 통합이나 사내 실제 화면 확인을 대신하지 않습니다.

프로그램 포함 artifact는 `ees-program-<40자리 SHA>`로 **90일**, Agent Pack 전용은 `ees-demo-<40자리 SHA>`로 **14일** 보존합니다. 한 실행에서는 둘 중 해당하는 artifact 한 개만 만들며 안쪽 ZIP 이름은 계속 `EES-demo-<commit>.zip`입니다. Upgrade는 이름으로 프로그램 산출물을 구분하고 내용도 검증합니다. 적용할 ZIP과 직전 배포 ZIP은 승인된 내부 위치에 보관합니다. ZIP의 `manifest.json`에 원본 커밋·파일별 SHA-256/크기를 기록하며 브랜딩 포함 시 그 manifest도 넣습니다. 배포 도구는 Git 추적 파일 중 정한 경로만 포함하고 `.env`·DB·키·비추적 파일을 제외합니다. 운영 데이터나 사용자 작성물을 Git/전달 폴더에 넣지 않습니다.

로컬 개발 환경에서도 다음 명령으로 만들 수 있습니다. 실제 배포에는 검토한 clean checkout을 사용하며 로컬 개발용 `--allow-dirty` 산출물은 미커밋 상태로 표시됩니다.

```powershell
python scripts/build_demo_bundle.py --output-dir dist/delivery
```

아래는 개발/CI 재포장용 명령이다. 같은 소스/패치/자산으로 CI가 검증한 `dist/frontend`가 먼저 있어야 한다. 전체 원본 비교·Node 빌드 순서는 [source-frontend job](../../.github/workflows/ees-delivery.yml)이 관리하며 사내에서는 실행하지 않는다. `pip download`는 현재 환경에 WebUI나 의존성을 설치하지 않는다.

```powershell
python -m pip download --no-deps --only-binary=:all: --dest dist/upstream open-webui==0.11.3
python scripts/build_ees_webui.py --wheel dist/upstream/open_webui-0.11.3-py3-none-any.whl --frontend-dir dist/frontend --output-dir dist/branding
python scripts/build_demo_bundle.py --output-dir dist/delivery --branding-dir dist/branding
```

[소스 빌더](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/build_ees_frontend.py)는 원본 SHA/lock·순서가 있는 소스 패치를 검증한 뒤 컴파일합니다. [프로그램 빌더](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/build_ees_webui.py)는 공식 wheel의 고정 SHA-256·기존 Python 통합 위치와 frontend manifest/전체 해시를 확인해 묶습니다. 이름·제목·Native 연결 지점은 원본 Svelte 패치로 관리하고 `/_ees14/`와 Vite의 내용 기반 파일명으로 캐시를 구분합니다. upstream 라이선스·주석·의존성 요구는 보존하고 wheel RECORD를 다시 계산합니다. 버전·원본 파일이나 패치 위치가 다르면 중단합니다. 임의 버전에 패치를 강제 적용하지 않습니다.

아이콘은 저장소의 SVG가 원본입니다. 그림을 수정할 때만 개발 환경의 CairoSVG 2.8.2·Pillow 12.3.0과 시스템 Cairo로 [렌더 스크립트](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/render_ees_brand_assets.py)를 실행하고 파생 파일을 함께 커밋합니다. 일반 wheel 빌드와 사내 서버에는 이 렌더 의존성이 필요하지 않습니다. 다음 브랜딩 변경은 패키지 버전·frontend 경로를 함께 올려 별도 릴리스로 관리합니다.

<a id="데이터-보존과-사내-자동화-계획"></a>

### 데이터 보존과 적용 범위

래핑의 필수 조건은 **프로그램·지정한 공통 자산을 갱신하면서 기존 운영 데이터를 계속 사용하는 것**입니다. 현재 적용 기준은 위의 단순 유지보수입니다. 현재 구현한 자산 적용은 [시연 자산의 한 번 적용](#demo-assets-deployment)이며 `ApplyDemo` 관리 목록에 한정합니다. `Update`/`Upgrade`와 ZIP 배포는 그 안의 모든 Prompt·Skill·Tool을 자동 등록하지 않습니다.

| 대상 | 관리·보존 방식 |
|---|---|
| 브랜딩·공통 Prompt/Skill/Tool·배포 코드 | Git 원본, 고정 커밋의 검토한 배포물 |
| 기존 Skills·Tools·Workspace Models·소유자·연결·공유 권한 | 기존 DB와 자산 ID 유지. EES 관리 대상으로 지정한 필드만 변경 |
| 사용자·대화·개인 설정·Native Memory | 기존 DB 유지. Git 동기화나 초기화 대상에서 제외. Memory ON/OFF도 유지 |
| 첨부·Knowledge·Memory/Knowledge 검색 인덱스 | 기존 파일·벡터 저장소 유지. 기본 로컬 구성에서는 DATA_DIR의 uploads/vector_db 포함 |
| 개인 PAT·관리자 valves·암호화 키·실행 설정 | 기존 값·암호화 방식·키 소스 유지, Git/배포 ZIP에 포함하지 않음 |
| 외부 DB·벡터 DB·객체 저장소·외부 Agent Memory | 해당 저장소와 연결 설정을 별도로 보존. DATA_DIR만으로 보존됐다고 판정하지 않음 |

0.11.3에서 Skills·Tools·Models·사용자·대화·Native Memory는 관계형 DB에 저장됩니다. 기본 DB는 `DATA_DIR/webui.db`이고 키 파일은 기본적으로 작업 폴더의 `.webui_secret_key`에 있습니다. 개인 Tool 설정은 User ID와 Tool ID에 연결되고 암호화에는 기존 `WEBUI_SECRET_KEY`가 필요합니다. 따라서 프로그램 폴더 교체와 데이터 폴더 교체를 같은 작업으로 취급하지 않습니다. Workspace Model의 보존은 사내 모델 연결·설정의 보존이며 vLLM 가중치를 배포하는 의미는 아닙니다.

현재 공통 자산 갱신은 [ApplyDemo 관리 목록](#demo-assets-deployment)에 한정합니다. 기존 항목을 읽어 관리 필드만 변경하며 ID·연결·공유 권한·개인 valves를 보존합니다. 관리 필드의 수동 변경이 마지막 적용본과 충돌하면 자동 덮어쓰기를 멈춥니다. 여러 API 호출의 일괄 트랜잭션을 가정하지 않고 항목별 결과와 실패 후 복구 범위를 남깁니다.

별도 후보 환경·전체 자산 API 동기화·자동 전환/원복 확대는 현재 계획에서 제외합니다. [2026-09-08 결정과 이유](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-maintenance)에 당시 범위 변경을 보존합니다. 프로그램은 직전 적용 전 상태로 Restore하며, 정상 대화가 계속 쌓인 DB 전체를 평소 원복 수단으로 덮어쓰지 않습니다. upstream 업그레이드로 DB 스키마가 바뀌는 경우의 백업·마이그레이션·복구는 별도 검토 대상입니다.

### 기존 Windows 서버에 적용

등록된 서버의 일상 운영은 [관리자 작업](#관리자-작업)·[Upgrade](#ees-wrapper-upgrade)·[Apply/Restore](#ees-wrapper-apply)를 따릅니다. 아래에는 현재도 사용하는 최초 등록과 사내 기록 위치만 둡니다. 기존 Python·호환 의존성을 재사용하고, 서버·DB·키·접속 설정을 새 예제로 덮어쓰지 않습니다.

최초 운영 전 `Get-ExecutionPolicy -List`로 PowerShell 실행 정책을 확인합니다. 모든 범위가 `Undefined`이고 유효 정책이 `Restricted`인 Windows 기본 상태라면, 아래 설정을 **실제 운영 명령을 실행할 창**에만 적용합니다. `MachinePolicy`/`UserPolicy` 등 별도 정책이 있는 경우 해당 정책의 허용·서명 절차를 따릅니다. 스크립트가 실행 정책을 자동 변경하지는 않습니다. [Microsoft 실행 정책 안내](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies).

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned -Force
```

`Process` 설정은 영구 저장되지 않으므로 새 운영 창에서는 다시 적용 여부를 확인합니다. 서버를 실행했던 창의 환경변수를 보존하려고 관리자 권한의 새 창으로 바꾸지 않습니다.

**래퍼를 처음 연결할 때만 등록:** 이미 등록된 서버는 Init을 반복하지 않습니다. 신규 등록에 한해 현재 서버를 실행한 PowerShell에서 Ctrl+C로 종료하고 **그 창을 닫지 않은 상태**로 진행합니다. 새 창에서 등록하면 기존 창에만 설정한 값이 빠질 수 있으며 이를 자동 복원한다고 보장하지 않습니다. `SourcePython`은 실제 WebUI가 설치된 uvx 환경의 `Scripts\python.exe`이고, uv의 기본 Python 경로가 아닙니다. 아래 자리표시자는 현재 실행 명령·경로에서 확인한 값으로 바꿉니다. 같은 창에서 저장소 폴더로 이동한 뒤 실행하되 `WorkingDirectory`는 원래 서버 폴더로 지정합니다. 사내 경로/환경 값은 외부에 붙여넣지 않습니다.

```powershell
$setup = @{
    Action = 'Init'
    SourcePython = '기존 WebUI 환경의 python.exe 절대 경로'
    WorkingDirectory = '기존 서버 작업 폴더의 절대 경로'
    DataDirectory = '현재 webui.db가 있는 DATA_DIR 절대 경로'
    ListenHost = '기존 --host IP'
    Port = 8080 # 기존 포트가 다르면 그대로 사용
}
.\scripts\manage-ees.ps1 @setup
.\scripts\manage-ees.ps1 -Action Start
```

<a id="ees-local-state"></a>

기본 등록 위치는 `%LOCALAPPDATA%\EES-Agent-POC\deployment\config.json`입니다. 실행 설정은 해당 Windows 사용자만 복호화할 수 있는 DPAPI 파일에 저장하며, 새 창의 앱 설정 대신 등록한 스냅샷과 기존 DATA_DIR를 사용합니다. 키 파일을 쓰던 경우 원래 경로와 해시를 확인합니다. 현재 사용자 계정과 기존 Python·작업 폴더·캐시를 유지해야 합니다. 초기 연결값은 등록 후 임의 JSON 편집으로 바꾸지 않습니다.

이미 등록한 서버를 이어서 관리할 때는 아래 위치를 사용합니다. `config`는 위 JSON을 뜻하며 실제 값·내용은 사내에만 둡니다. 현재 사용 상태와 실행 필요 여부는 [STATUS](../STATUS.md)를 먼저 확인하고 최초 설치 예제를 반복하지 않습니다.

| 필요한 정보 | 사내 관리 원본 |
|---|---|
| 기존 Python·작업 위치·DATA_DIR·수신 주소 | `config.source_python`, `cwd`, `data_dir`, `host`, `port` |
| 보존 환경 스냅샷 | `config.environment_file`의 DPAPI 파일 |
| 현재/직전 프로그램·프로세스·실패 상태·백업 참조 | `config.state_root/deployment.json` |
| 기동 로그 | `config.state_root/logs/server-*.log` |
| 현재/직전 수정 프로그램 | `config.state_root/program`, `program.previous` |
| 최신 작업/실패의 상세 결과 | `config.state_root/last-operation.json`, `last-failure.json` |
| 중단한 후보 방식의 준비 기록 | `config.releases_dir/<commit>/release.json`, `prepare.log` — 현재 실행 대상 아님 |
| 기존 데이터·키·설정의 백업 | `config.backups_dir/<backup_id>/`와 `manifest.json` |

이 경로는 확인 위치이며 파일 전체를 채팅·Git에 옮기는 목록이 아닙니다. 진단에는 필요한 상태 필드와 비식별 오류만 사용합니다.

기존 `.env`, 외부 DB/벡터 저장소, 별도 업로드/정적 파일 경로, 다중 worker, 네트워크 경로가 있으면 초기 구현은 중단합니다. 검사를 통과시키려고 설정을 지우지 말고 기존 수동 환경을 계속 사용하면서 해당 구성을 검토합니다. 프로그램의 환경변수 이름은 설치된 소스에서 정적으로 조사하고 앱을 import하지 않습니다. 등록 과정이 원래 창의 환경을 확인하는 절차를 대신하지 않습니다.

#### 중단한 후보 환경 방식의 이력

**2026-09-08 중단한 Prepare/Deploy/Rollback/ProbeImports·후보 캐시/진단 절차는 현재 실행 목록에서 제외합니다.** 새 래퍼 상태와 옛 후보 명령의 혼용은 지원하지 않습니다. 당시 코드·시험·날짜별 결과는 보존하며, 아래 앵커는 기존 변경 기록에서 과거 근거를 찾기 위한 연결입니다.

당시 지원 범위는 Windows/Python 3.11/Open WebUI 0.11.3의 별도 후보 환경에서 `0.11.3+ees.1`로 전환하는 것이었습니다. [원래 절차의 고정 커밋 원문](https://github.com/knadalkim-a11y/team-agent-poc/blob/5c6926b943e6c7a0d7785403d19f604686724c65/docs/03-openwebui-native-agent.md#기존-windows-서버에-적용)과 [후보 준비·복구 기록](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-program-deployment)을 보존합니다. 과거 명령을 복사해 실행하거나 처음부터 순서대로 재시험하지 않습니다.

<a id="ees-offline-recovery"></a>

**오프라인 후보 준비:** antlr4 wheel 준비 실패와 보존 캐시 복구, 후보 준비 성공은 당시 시험입니다. 현재 Apply는 별도 후보 환경을 준비하지 않습니다. [당시 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-antlr-runtime-observation).

<a id="ees-deployment-diagnostics"></a>
<a id="ees-failed-candidate-summary"></a>
<a id="ees-failed-network-frames"></a>
<a id="ees-failure-timing"></a>
<a id="ees-resume-prepared-release"></a>

**후보 전환·실패 로그:** 후보 전환 health 실패와 기존 프로그램 복구, 로그 시간·공개 프레임의 관측 범위는 날짜별 기록에 보존합니다. 복구 성공을 최초 장애 원인 해소로 판정하지 않습니다. [당시 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-retransition-health-failure).

<a id="ees-candidate-bytecode"></a>
<a id="ees-candidate-cache-partial"></a>
<a id="ees-candidate-cache-write"></a>
<a id="ees-candidate-cache-extended"></a>
<a id="ees-candidate-cache-finish"></a>

**후보 bytecode·경로 길이 진단:** 후보 캐시 생성·부분 실패·임시 파일 경로 길이 관측과 후속 배치 결과는 당시 기록입니다. 캐시 작업 후에도 후보 전환은 실패했으며 현재 재실행하지 않습니다. [당시 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-windows-ca-support).

<a id="ees-startup-proxy-check"></a>
<a id="ees-startup-tls-detail"></a>
<a id="ees-windows-ca-check"></a>
<a id="ees-windows-ca-deploy"></a>

**후보 프록시·인증서 비교:** 공개 URL의 TLS 비교 성공과 후보 기동 실패를 구분해 보존합니다. 현재 래퍼의 인증서 선택은 [Start -UseWindowsCA](#ees-start-windows-ca)를 따릅니다. [당시 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-windows-ca-support).

<a id="ees-numpy-import-check"></a>

**독립 NumPy 비교:** 기존/후보 NumPy 단독 import는 성공했으나 전체 Open WebUI 기동의 성공이나 누적 지연 원인 해소를 증명하지 않았습니다. [당시 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-retransition-health-failure).

<a id="ees-diagnose-once"></a>
<a id="ees-diagnostic-workflow"></a>

**당시 Diagnose·전달 방식:** 후보 로그 선택·비식별 요약과 기록 보완의 검증은 보존합니다. 현재 장애는 [래퍼 실패 기록](#ees-update-failure-causes)으로 확인하며, 별도 후보 진단을 재개하지 않습니다. [당시 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-diagnostic-workflow).

<a id="ees-import-probe"></a>
<a id="ees-import-followup"></a>
<a id="ees-import-deadline"></a>

**고정 import 비교·검사 결함 보완:** ProbeImports의 환경 필터·시간 기준 결함을 수정한 이력과 관측 한계는 [후속 검사](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-import-followup)·[deadline 수정](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-import-deadline)에 보존합니다. [당시 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-import-probe).

<a id="ees-import-saved-followup"></a>
<a id="ees-import-dump-detail"></a>

**저장 보고서 조회·진단 종료:** S1/T2 조회를 마친 뒤 2026-09-08 사용자 결정으로 후보 진단을 종료했습니다. pandas/create_module 위치와 self 시간만으로 최초 원인을 확정하지 않았습니다. [저장 결과](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-import-saved-followup)·[관측 범위](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-import-dump-detail). [당시 증거](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#ees-wrapper-maintenance).

<a id="update-existing-instructions"></a>

### 이미 등록된 지침 갱신

2026-09-06 준비한 지침 개정은 아래 기존 두 항목을 갱신해 적용합니다. 적용 상태는 [STATUS](../STATUS.md)에서 확인합니다. 새로운 Skill이나 Assistant를 만들지 않습니다.

| 원본 | 기존 UI 항목 |
|---|---|
| `agent-pack/system-prompts/ees-integrated-assistant.md` 전체 | Workspace → Models → EES 통합 Assistant 편집 → System Prompt |
| `agent-pack/skills/policy-grounded-answer/SKILL.md` 전체, frontmatter 포함 | Workspace → Skills → 기존 policy-grounded-answer 편집 → 지침 |

1. 기존 두 지침을 승인된 사내 로컬 위치에 복사해 보존하고, 직접 추가한 규칙이 있으면 해당 부분을 보존하면서 Git 원본과 맞춥니다. 내부 내용을 외부 채팅·Git에 옮기지 않습니다.
2. 기존 항목의 본문을 갱신합니다. 전체 System Prompt에는 2026-09-07 보완한 자료 조회 경로가 이미 포함돼 있으므로 같은 섹션을 다시 덧붙이지 않습니다. 공통 정책 관리 파일이 자동 등록되는 구조는 아닙니다.
3. 각각 저장하고 모델은 저장 및 업데이트합니다. 이름·ID·모델/Skill 연결·Confluence Tool·Knowledge·기능 OFF 설정·개인 PAT를 유지합니다.
4. 두 항목의 저장 여부와 사용한 원본 Git 커밋을 기록합니다. 모바일로 원문을 옮긴 경우 안내 원본 커밋과 사내 checkout SHA를 혼동하지 않습니다. UI 저장 보고는 등록 내용의 직접 대조나 평가 통과와 구분합니다.
5. [검증 시점](../../evals/scenarios.md#validation-timing)에 맞춰 새 대화에서 개정 지침의 관련 대표 흐름을 확인합니다. [개정 후 판정](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/evals/scenarios.md#instruction-revision)과 이전 PASS 이력을 구분하며, 지침 저장만으로 전수 문답을 즉시 시작하지 않습니다.

## 다음 단계 Gate

관리자 워크플로의 요구와 대표 흐름은 현재 계획에서 설계합니다. 기존 Native·Skill·작은 업무 Tool로 필요한 제어를 충족하기 어렵고 복잡한 병렬 분석, 장시간 상태 유지, 독립 검증 등이 요구될 때 Hermes 또는 외부 Agent를 비교합니다. 외부 엔진 선택을 업무 흐름 설계의 선행조건으로 두지 않으며 기존 Hermes 환경은 보존합니다.


<a id="integrated-work-install-20261002"></a>

## 2026-10-02 통합 EES Work 후보의 적용·복구 경계

새 제품 버전은 `0.11.3+ees.13`, Native 기반은 고정 `0.11.3`과 Python 3.11이다. 후보의 정확한 source commit·wheel/ZIP/manifest 해시와 검증 상태는 [현재 평가](../../evals/v4-ui-20260930.md#integrated-work-evidence-20261002)에 기록한다. 정식 배포 또는 사내 성공 선언이 아니다. 기존 설치 경로의 검증 호환을 위해 묶음 파일명은 `EES-demo-<source SHA>.zip`을 유지하지만 폐기 데모 콘텐츠는 포함하지 않는다.

### 적용 전에 확인할 것

- 검토한 후보와 실제 적용할 source commit·payload 해시가 같은지 확인한다. 진행 중 draft/미검증 후보를 운영용으로 사용하지 않는다.
- Windows의 예약/기한 계산에는 `zoneinfo`가 읽는 시간대 자료가 필요하다. 고정 Native 원본의 `pandas==3.0.3`은 Windows에서 `tzdata`를 필수 의존성으로 요구한다. 별도로 축소한 시험 환경과 정상 제품 설치를 혼동하지 않으며, 기존 등록 Python의 시간대 자료 유무는 실제 적용 전 확인한다. 이번에는 사내 설치를 조회하거나 의존성을 변경하지 않았다.
- Native DB·첨부·개인 설정·기존 `ees-work.sqlite3`·`WEBUI_SECRET_KEY`는 기존 위치와 값으로 보존한다. 프로그램 백업과 사용자 DB/첨부 백업을 구분한다.
- ees.13은 같은 업무 DB에 필요한 `work_*` 테이블을 transaction 안에서 추가한다. 이전 catalog의 편집본/게시본·진행 기록과 Native DB는 초기화하지 않는다. 실패한 schema 준비는 되돌리며 손상된 DB를 빈 파일로 바꾸지 않는다.
- 새 UI에서는 절차/설정/진행을 작성한다. 기존 시연은 실행 중지 상태로 기록 조회만 가능하다. 옛 자료를 새 실제 완료 결과로 변환하지 않는다.

### 별도 사내 적용 승인 후 실행하는 절차

새 설치는 [기본 설치 안내](01-openwebui-install.md)의 Python 3.11·고정 Open WebUI 0.11.3과 기존 래퍼 등록 경로를 사용한다. 신규 전용 DATA_DIR에 Native 최초 관리자와 필요한 모델/개인 도구 설정을 준비하고, 검토한 ees.13 후보를 아래 프로그램 절차로 적용한다. 절차·진행 건·전문 Assistant·등록 스킬·예시 공장 데이터가 없는 화면은 정상이다. 초기 모델이 없으면 AI 기능만 미설정으로 안내하며 사람 작업 작성/저장까지 막지 않는다. 기존 설치의 DB나 키를 신규 설치용으로 재사용하거나 재생성하지 않는다.

현재 등록된 운영자 경로의 `Status`로 등록 Python·기동 신원·현재 프로그램을 확인한다. 후보 ZIP과 commit을 지정한 `Apply -CheckOnly`로 검증한다. 기존 [Apply/Restore 절차](#ees-wrapper-apply)를 따라 명시적 Stop → 자료 Backup → Apply → Start/health → Native 로그인·기존 대화·새 빈 상태/작성 기능을 확인한다. 확인되지 않은 Stop/Backup을 성공으로 간주하거나 서버를 병렬로 기동하지 않는다. `WEBUI_SECRET_KEY`와 실제 DATA_DIR를 새 값으로 재등록하지 않는다.

`Update`는 래퍼 Git 원본 변경, `Apply`는 검증된 프로그램 바이트 변경이며 실제 자산 삭제와 다르다. 폐기한 `ApplyDemo`는 안내와 함께 종료한다. 업데이트가 전문 preset/스킬/시연 Tool을 되살리거나 예전 ApplyDemo를 성공 조건으로 요구하지 않도록 검증한다. 완료된 과거 사내 복구를 이 후보 준비 때문에 반복하지 않는다.

> 2026-11-06: 전용 공장·접근 범위 메뉴는 제거했다. 아래의 도우미 연결 설정은 AI 도우미 화면에서 연다. 이 문서의 이전 배포 기록에 남은 옛 메뉴 경로는 당시 버전 기준이다. 공장/시스템 분류와 기존 권한은 유지한다. [변경 계약](../mockups/ees-work/TASK.md#remove-factory-access-20261106).

중앙 대화에서 업무 조회·초안 제안을 쓰려면 관리자가 워크스페이스의 AI 설정 → AI 도우미 화면에서 **Work 도구 설정 확인**으로 등록 상태를 확인한다. 미등록이면 표시된 제품 원본 해시·안전한 함수3개·허용할 실제 Native 사용자/그룹을 검토하고 등록 버튼으로 명시적으로 설정한다. 기존 `ees_workflow`는 아래 원본 갱신 절차로 같은 ID와 설정을 유지한다. 새 업무 도구의 조회 권한은 업무 데이터 접근 권한을 대신하지 않으며, AI에 저장·게시·실행·확정 함수는 제공하지 않는다. GitHub/Jira/Confluence는 기존 Native 도구와 개인 PAT를 그대로 관리한다.

<a id="work-tool-source-update-20261014"></a>

### Work 도구를 지금 프로그램 원본으로 바꾸기

프로그램을 갱신해도 Native에 등록된 Work 도구 코드가 자동으로 바뀌지는 않는다. `Upgrade` 성공 요약에 `work_tool=update_needed`가 있으면 **적용 뒤 Work 도구 설정 확인**으로 이동한다. 이 값은 설치 전후 프로그램의 `ees_workflow_tool.py`가 다르다는 뜻이며, 실제 등록본의 상태는 화면에서 확인한다. 파일 비교를 끝내지 못한 `work_tool=check_needed`도 같은 화면에서 확인한다. 프로그램 파일이 같아 안내가 없더라도 등록본이 같다는 판정은 아니다. 이번 #88/#89 적용은 출하 Work 도구 파일이 기준 `42cc756`과 같아 `work_tool=update_needed`가 나오지 않는다. 따라서 성공 적용 뒤 **워크스페이스 → 공장·접근 범위 → [Work 도구 설정 확인] → [지금 프로그램 원본으로 바꾸기]**를 직접 확인한다. 이미 ready면 유지하고, 지원 형태와 다르면 변경하지 않고 해시 앞 8자리를 전달한다. 병합 뒤 단일 적용 블록에도 이 순서를 넣고 회신 둘째 줄의 `work_tool`에 `바꿈`, `이미ready`, `지원형태다름:해시8자리` 중 실제 결과를 적는다.

| 설정 확인 결과 | 관리자 행동 |
|---|---|
| 현재 원본과 같음(`ready`) | 기존 이름·소유자·권한·개인 설정을 유지한다. 팀원의 읽기 권한과 기반 모델 연결을 확인한다. |
| 알려진 이전 제품 원본(`update_available`) | **지금 프로그램 원본으로 바꾸기**를 누르고 이전 원본 날짜 → 지금 원본 날짜, 그대로 두는 이름·소유자·읽기 권한·설정, 바뀌는 코드 원본을 확인한 뒤 확정한다. |
| 지원 형태와 다름(`blocked_existing`) | 등록된 코드가 알려진 제품 원본과 다르다는 안내를 읽는다. 이 화면은 코드를 바꾸지 않는다. **등록 해시 앞 8자리를 개발 담당에게 알려 준다.** 사용자 수정이 확정됐다는 뜻은 아니다. |
| 미등록(`missing`) | 사용할 실제 사용자/그룹의 읽기 권한을 선택해 확인한 현재 원본을 등록한다. |

알려진 이전 원본은 Git 이력의 `workflow_tool.py` 각 버전과 고정 Native 관리자 편집기 Black26.5.1의 자동 정렬본이다. 알려진 원본 여부는 CRLF/CR을 LF로 바꾸고 양끝 공백을 제거한 해시로만 비교한다. Git 형태와 고정 Black 형태 외의 서식·주석 추가·현장 변경을 비슷하다는 이유로 허용하지 않는다. `ready`는 현재 출하 코드와 정확한 바이트가 같을 때만 성립하며, 줄바꿈만 다른 현재 버전도 `update_available`로 표시해 정확한 출하 코드로 바꾼다. 갱신 코드·등록 해시·백업·복원은 정규화하지 않고 원래 바이트를 보존한다. [생성·검증 스크립트](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/scripts/check_work_tool_sources.py)가 Git 원본과 정렬 결과를 대조한다. 등록 코드를 지우거나 새로 등록할 필요는 없다.

바꾸기 직전에 원본을 비공개 백업으로 남긴다. 같은 관리자에게 복원 가능한 백업이 보이면 **이전 코드 원본으로 되돌리기**에서 별도로 확인한다. 복원도 코드만 바꾸며, 이후 다른 담당자가 코드·이름·권한·설정을 바꾸었다면 덮지 않고 중단한다. 이전 원본으로 돌아가면 다시 `update_available`이 되고 업무 도우미가 사용 불가로 돌아갈 수 있다. 프로그램 `Restore`는 Native 도구 원본을 복원하는 기능과 별개다.

미리보기 뒤 등록 자산이 달라지면 `concurrent_edit`, 지원되는 프로그램 원본이 달라지면 `work_tool_program_changed`로 쓰기 전에 중단한다. 설치 원본이 지원 형태와 다르면 `work_tool_source_unavailable`로 중단한다. 설정 확인을 다시 열어 새 상태를 검토한다. 비관리자는 이 변경을 실행할 수 없다. 이 절차는 다른 도구·스킬·모델·개인 PAT를 일괄 갱신하지 않는다. [이번 사건·음성 대조·검증 범위](../../evals/v4-ui-20260930.md#work-tool-update-evidence-20261014).

<a id="menu-integration-20261006"></a>

### EES 메뉴에서 Open WebUI 기능 열기

업무를 만드는 권한이나 Open WebUI 워크스페이스 권한이 있으면 왼쪽에 **업무 / 워크스페이스** 전환이 보입니다. 둘 다 없으면 업무 메뉴만 보입니다. 워크스페이스에는 현재 계정에 허용된 항목만 나타납니다.

| 위치 | EES 메뉴 | 열리는 화면 |
|---|---|---|
| 워크스페이스 | 업무 절차 | EES 절차 작성 화면 |
| 워크스페이스 → 도구·자료 | 도구 · 작업 지침 · 참고 문서 | EES 도구 작성 / Native 스킬 / Native 지식 |
| 대화 입력창 | 저장한 프롬프트 | 검색·불러오기, 현재 입력 저장, Native 프롬프트 관리 |
| 왼쪽 하단 설정 | AI 도우미 설정 · 관리자 설정 | Native 모델 / Native 관리자 설정 |

**저장한 프롬프트**는 이전 ‘빠른 문장’과 같은 저장 자산입니다. 항목을 고르면 작성 중인 입력 뒤에 내용을 추가하고, 직접 수정한 후 전송합니다. 불러오기만으로 대화가 전송되지는 않습니다. **현재 입력 저장**은 기존 프롬프트 편집기를 열며, 이름·호출 명령·내용을 확인하고 저장해야 새 항목이 만들어집니다. 새 항목의 공유 범위는 기본 비공개이며 기존 공유 권한을 그대로 사용합니다. 읽을 수 있는 항목만 목록에 보이고, 생성·관리 버튼은 기존 프롬프트 관리 권한이 있는 사람에게 보입니다. 조회 실패 시 다시 확인할 수 있으며, 계정·대화가 바뀌면 이전 목록과 저장 창을 닫습니다. [메뉴·프롬프트 계약](../mockups/ees-work/TASK.md#workspace-assets-prompts-20261106).

C18 PR 1에서는 Open WebUI 항목을 원래 화면으로 열면서 왼쪽 EES 메뉴를 유지합니다. 스킬·모델·지식·프롬프트의 EES 편집 화면은 후속 PR에서 연결합니다. 왼쪽 **업무 절차** 또는 **도구**를 눌러 원래 작성 화면으로 돌아올 수 있습니다. 떠났던 항목으로 돌아오면 같은 문서에 보존된 미저장 초안을 다시 보여 주며, 다른 항목을 고르면 그 화면을 엽니다. 이동 중 저장이 진행되고 있으면 완료를 기다리세요. 같은 로그인 세션 안에서 작성 중인 절차·도구와 대화 입력을 보존하며 자동 저장·전송하지 않습니다. 새로고침·탭 닫기·로그아웃·계정 변경 후에는 메모리의 복귀 정보가 유지되지 않습니다. Native 주소로 직접 들어와도 현재 계정에 허용된 EES 메뉴가 나타나며, 원래 대화가 없는 직접 진입에서는 대화 시작 화면으로 연결합니다.

2-1 후보에서는 메뉴를 이동해도 같은 대화 입력창을 유지하므로 작성 중인 글·이미지 미리보기·업로드 중인 첨부를 그대로 둡니다. 이동 자체로 전송하거나 첨부를 지우지 않습니다. 새로고침의 복원 범위는 기존 Native와 같으며, 메모리에만 있던 이미지·진행 중 업로드까지 복원한다고 약속하지 않습니다. 로그아웃·계정 변경 때는 이전 계정의 미저장 대화 초안을 정리합니다. 사내 main4e89341은 앞선 이미지·업로드 이동 차단 방식이므로 후보와 구분하세요. 관리자 설정은 원래 Open WebUI 설정 창으로 열립니다. 창이 열린 동안 왼쪽 메뉴도 어두워지고 클릭할 수 없으며, Tab 초점은 창 안에 머뭅니다. 다른 메뉴로 이동하려면 먼저 설정 창을 닫으세요. 원래 닫기 버튼이나 Esc로 창을 닫으면 EES에서 열기 전의 대화·작업 위치로 돌아옵니다. 개인 설정과 개인 키 창도 원래 기능·입력 검증을 사용하며 색·글꼴만 EES에 맞춥니다.

메뉴 권한은 현재 Open WebUI의 기본·그룹 권한을 서버에서 확인합니다. EES 시스템 담당자 권한만으로 Open WebUI 편집 권한이 생기지는 않습니다. 권한 확인에 실패하면 해당 항목을 허용하지 않습니다. 관리자 메뉴의 기능 연결은 C45에 따라 제거했습니다. 관리자는 공용 도구 상세(B10-2)의 연결 설정에서 원래 Open WebUI 도구 화면을 엽니다. 비관리자에게 이 링크는 제공하지 않습니다. 원래 Open WebUI 경로의 접근은 그쪽 권한을 따릅니다.

이 변경은 기존 Native 화면·권한 검사·자산·공개 Tool 등록을 수정하지 않습니다. 참고 문서나 저장한 프롬프트를 업무 절차에 자동 연결하지 않으며 사용자 자산 재등록도 필요하지 않습니다. 2-1 후보의 왼쪽 메뉴·세 영역은 소스가 첫 렌더부터 만들며, 데이터가 늦거나 실패하면 해당 영역에서만 안내합니다. 원래 메뉴를 먼저 그린 뒤 숨기거나 EES 틀을 나중에 붙이지 않습니다. 업무 패널은 회색 바탕, 카드·입력과 대화는 흰색으로 구분합니다. [2단계 구현 계약](../mockups/ees-work/TASK.md#source-phase2-20261013)과 [검증 기록](../../evals/v4-ui-20260930.md#source-phase2-internal-20261013)에서 확인 범위와 한계를 관리합니다.

**사내 적용 후 확인:** #74~#76·#80의 항목은 [적용 후 확인 5개](#internal-pilot-checks-20261012)로 통합했다. 당시 개발/사외 검증과 실제 사내 결과를 구분한다.

<a id="tool-work-location-20261106"></a>
<a id="tool-authoring-phase1-20261105"></a>
<a id="tool-authoring-phase2-20261105"></a>
<a id="shared-tools-admin-20261016"></a>

### API 등록과 Confluence 가이드

**워크스페이스 → 도구**에서 기본 예시 **기준 문서 확인**, **하위 문서 목록 조회**를 열 수 있습니다. 목록 열람에는 Confluence 인증이 필요하지 않습니다. **워크스페이스 → 업무 절차**에서 EMS를 선택하면 두 API가 연결된 게시 절차를 확인할 수 있습니다. 기본 가이드의 게시 시스템을 변경한 설치에서는 해당 시스템을 선택합니다.

**워크스페이스 → 도구 → API 명세 등록**에서 담당자가 제공한 엔드포인트와 HTTP 방식, 업무 이름, 용도, 입력과 응답 항목을 입력합니다. 공장별 값이 필요하면 해당 API의 주소 또는 파라미터로 전달합니다. 사용할 API가 없는 업무는 EES Web에 개발을 요청합니다.

**업무 → EMS → 운영 → Confluence 문서 확인 가이드**에서 **시작**을 누르면 첫 작업 **기준 문서 확인** 아래에 입력칸이 열립니다. 페이지 ID를 넣고 그 줄의 **실행**을 누릅니다(입력칸에서 Enter를 눌러도 됩니다). 시작할 때 값을 묻는 창은 뜨지 않습니다. 첫 작업을 적합으로 확인하면 다음 작업이 열리고, 그 문서의 직계 하위 페이지를 최대 5건 조회합니다. 서비스 연결은 운영자가 Workflow 서버에 설정합니다. [서비스 연결과 실행 절차](shared-tools.md#confluence-starter)

<a id="procedure-examples-20261006"></a>

### 새 업무 절차와 처음 등록된 절차

**저장**은 초안만 남깁니다. 이미 게시된 절차도 저장만으로는 팀의 업무 목록·새 진행 건에 가지 않고, 제목 아래에 **게시 안 한 변경 있음**이 붙습니다. 화면 아래 **게시**를 누른 뒤 확인 창에서 **팀에 게시** 또는 **다시 게시**를 눌러야 새 판이 됩니다. 저장하지 않은 변경이 있으면 **저장하고 게시**로 한 번에 반영합니다. 게시를 내릴 때는 제목 옆 **⋯ → 게시 내림**을 누릅니다. 기존 진행 건은 당시 판을 유지합니다. 게시하기 전에는 **시험해 보기** 탭에서 저장한 내용을 작업 줄로 해 볼 수 있습니다. 이 시험은 연 브라우저 창에만 보이고 실행 기록·하던 일·지난 결과에 남지 않습니다. [현재 저장·게시 계약](../mockups/ees-work/TASK.md#try-before-publish-implementation-20261124)(2026-11-24. 2026-11-06의 ‘게시 상태 선택 → 저장’을 대체).

시스템 담당자는 워크스페이스의 **업무 절차 → 새 업무 절차**에서 이름과 **업무 분류**를 정한 뒤 **작성 시작**을 누릅니다. 업무 목적은 선택 사항입니다. 직접 작성할 때는 첫 작업을 적은 후 **저장**해야 미게시 절차가 등록됩니다. [첫 등록 안내](07-team-quickstart.md#first-procedure-20261117) · [현재 상태](../STATUS.md)

시스템 담당자가 **업무 절차**를 처음 열면 아래 세 절차가 같은 목록의 셋업·운영 분류에 일반 초안으로 등록됩니다. 별도 기본 제공 영역이나 보기 전용 화면은 없습니다. 목록에서 바로 열어 편집하고 **저장**할 수 있습니다. 새로 작성할 때는 **기존 절차 복사**를, 저장한 절차를 편집할 때는 **⋯ → 다른 이름으로 저장**을 사용할 수 있습니다. 저장된 초안만 복사하고 미저장 변경·게시 이력·진행 건·자동 실행 예약·업무 설정 값은 복사하지 않습니다.

초기 등록은 시스템별 한 번의 인증된 변경 요청(`initialize_procedures`)으로 처리합니다. 조회 GET·일반 업무 화면·도구 화면은 등록하지 않습니다. 같은 이름의 기존 절차와 그 내용은 보존하며, 등록 이후 수정·이름 변경·삭제한 절차를 다시 만들거나 프로그램 업데이트로 덮어쓰지 않습니다. 실제 도구가 연결되지 않은 초안을 자동 게시하거나 실행하지 않습니다. 저장 형식은 일반 절차와 같고 최초 등록 표는 추가 메타데이터이므로 이전 프로그램에서도 등록된 절차를 읽을 수 있습니다.

화면 폭을 줄일 때 메뉴가 자동으로 접혀 업무 패널이 사라지면 왼쪽 상단의 메뉴 버튼을 다시 여세요. 좁은 화면에서는 업무 패널이 대화 위에 열립니다.

| 처음 등록되는 절차 | 구성 | 분류·수행 범위 |
|---|---|---|
| 배포 산출물 점검 | 4단계·9작업 | 운영 |
| 신규 공장 횡전개 | 4단계·6작업 | 셋업·공장별 수행 |
| 일일 시스템 점검 | 1단계·1작업 | 운영 |

새 절차의 기본 분류는 **운영**입니다. 만든 뒤에는 **업무 내용** 맨 위의 한 줄(분류와 목적)에서 **절차 정보 수정**을 눌러 이름·분류·목적 칸을 펼치고, 바꾼 뒤 **저장**합니다(2026-11-27부터 이 칸은 접힌 채 열립니다). 제목의 **⋯ → 업무 절차 정보·분류 수정**에서도 바꿀 수 있습니다. 새 절차의 수행 범위는 **나중에 정하기**로 시작합니다. 수행 범위도 같은 메뉴에서 선택하고 **적용 → 저장**합니다. 기본 제공 절차는 합성 초안이며 실제 담당자·공장 주소·운영 도구가 연결되어 있지 않습니다. 단계와 작업을 맞게 고친 뒤 사용할 도구와 모델·판정 기준을 설정하고 **저장 → 시험해 보기 → 게시** 순서로 진행합니다. 게시 전에는 업무 화면에 나타나지 않습니다. AP 응답 장애 예시는 전체 구성이 확정되기 전까지 제공하지 않습니다.

<a id="no-run-mode-20261102"></a>

**실행 방식 없음·도구 연결 전 게시(2026-11-02 사용자 결정):** 워크플로우에서 주기·수시·비상을 고르는 **실행 방식** 탭을 없앴습니다. 모든 업무는 필요할 때 사람이 시작하며, 장애 대응 업무는 분류 **장애대응**으로 구분합니다. 2026-12-08부터 절차는 바로 시작하며 API 파라미터는 해당 작업에서 입력합니다. 이전에 주기·비상으로 저장한 절차의 값과 이미 맡긴 자동 실행 예약은 지우지 않으며, 맡긴 예약은 **게시 기록** 탭에서 확인하고 멈출 수 있습니다. **도구로 처리**인데 도구를 아직 연결하지 않은 작업이 있어도 게시할 수 있습니다. 게시 전 확인에는 **확인 권장**으로 남고, 도구를 연결하고 다시 게시하기 전까지 그 작업과 그 작업이 있는 단계·절차 실행은 막힙니다. 도구를 연결하지 않은 작업이 있는 저장본은 **시험해 보기**도 시작하지 않고 그 이유를 보입니다. 운영 상태를 바꾸는 EES 요청 작업은 확인된 요청 도구가 있어야 게시할 수 있습니다. [변경 계약](../mockups/ees-work/TASK.md#no-run-mode-20261102).

<a id="work-content-job-detail-c66-20261022"></a>

#### 업무 내용과 작업 상세 · C66

아래는 2026-10-22 C66의 화면 정리 기준입니다. 실제 구현·검증·사내 적용 상태는 [현재 상태](../STATUS.md)를 따릅니다. **업무 내용**은 목적 다음에 바로 **단계와 작업**을 보여 줍니다. 앞선 **정해야 할 것 N** 줄과 필요한 정보 목록 화면은 없애고, 목적 옆 **수정**은 유지합니다. 이 화면 정리로 저장된 검토 정보나 절차 설정을 지우지 않습니다.

공장을 고르는 **보기** 줄은 단계와 작업 화면에서 등록 공장이 하나 이상이고, 수행 범위가 공장별이거나 저장된 공장별 값이 있을 때만 보입니다. 새 절차·시스템 공통·수행 범위 미정에서는 저장된 공장별 값이 없는 한 숨깁니다. 작업 상세에서도 보이지 않습니다. 줄을 숨길 때는 보기를 **기본 절차**로 돌리며 저장된 공장별 값은 유지합니다. 공장별 값은 단계와 작업 화면의 **공장별 값 편집**에서, 작업의 공장 적용 조건은 작업 상세의 **추가 설정**에서 고칩니다.

단계는 처음에 모두 접혀 있고 한 번에 하나만 펼칩니다. 펼친 단계 머리의 **⋯**에서 **위로 · 아래로 · 단계 삭제**를 고릅니다. 첫 단계의 위로와 마지막 단계의 아래로는 사용할 수 없습니다. 옮기면 그 단계는 펼친 채로 남고, 메뉴가 닫힌 뒤 **⋯**로 초점이 돌아오며 **N번째로 옮겼습니다**라고 알립니다. 단계의 번호와 이동은 보기 순서이며 실제 수행 순서는 작업의 앞 작업 설정을 따릅니다. 단계 삭제는 확인 창을 거쳐 하위 작업과 해당 단계의 기간 설정을 초안에서 함께 지우고 과거 진행 건과 기록은 유지합니다. 메뉴는 Escape나 바깥 클릭으로 닫을 수 있습니다.

단계와 작업은 이름을 먼저 입력해 추가합니다. **단계 정보 수정**에서는 이름과 여러 줄 설명을 고치고 **적용** 또는 **취소**를 누릅니다. Escape도 취소입니다. 고친 폼을 적용하거나 취소하기 전에는 다른 단계·작업으로 이동할 수 없습니다. 작업 상세에서 돌아오면 펼친 단계·스크롤·입력 중인 초안이 유지됩니다. **변경 있음 · 저장 안 됨**은 편집 초안 상태이며 자동 저장하지 않습니다.

작업 상세 위에는 **단계와 작업 / 단계 번호와 이름**이 보입니다. 뒤로 가면 편집 내용을 유지한 채 목록으로 돌아옵니다. 오른쪽 **⋯**에서 같은 단계 안의 **위로 · 아래로 · 작업 삭제**를 고르며 삭제는 기존 확인 창을 거칩니다. **작업 이름**은 필수이고 160자까지입니다. **수행 방법**은 **사람이 확인 · 도구로 처리 · AI 초안** 중 하나를 고르며 화살표 키로도 바꿀 수 있습니다. 도구가 연결된 작업을 다른 방법으로 바꾸면 먼저 확인합니다. 취소하면 그대로 두고, 확인하면 **도구 없음**을 고를 때와 같은 범위로 도구 연결과 자동 생성 입력·인자 연결·결과 형태를 정리합니다. 직접 만든 입력과 직접 수정한 연결은 기존 정리 규칙에 따라 보존합니다.

**도구로 처리**에서는 기존 **쓰는 도구** 목록에서 고릅니다. 작업 상세의 선택 줄은 공용 도구 이름 뒤에 **조회**와 현재 버전을 표시하고 오른쪽 화살표로 목록을 엽니다. 쓸 수 없으면 꼬리표가 **도구 확인 필요**로 바뀌며, 확인되지 않은 버전은 표시하지 않습니다. 선택한 도구의 하는 일과 **돌려주는 것**을 확인하세요. 찾기는 **문서 목록 · 페이지 번호, 제목, 주소 · 한 번에 한 쪽**, 읽기는 **본문 근거 · 잘리면 일부 결과**입니다. 결과 형식을 알 수 없으면 추측한 설명을 넣지 않습니다. 도구를 고르기 전에는 **도구 연결 전 · 도구를 고르면 그 도구가 받는 값이 여기에 나타납니다.**와 관리자 요청 안내를 보여 주며 입력·결과·조건을 미리 만들지 않습니다. 연결한 도구를 지금 쓸 수 없으면 서버가 알려 준 원인을 그대로 보이고 정해 둔 값은 유지합니다. **도구 열기**는 관리자에게만 보입니다.

**도구에 넣을 값**은 도구 입력 순서대로 이름·필수 여부·출처와 값을 한 줄씩 보여 줍니다. 한 줄을 누르면 그 줄만 펼쳐지고 **이 값은 어디서 가져오나요?**에서 출처를 정합니다.

| 출처 | 정하는 내용 |
|---|---|
| **실행할 때 입력** | 진행 건마다 담당자가 넣습니다. **다음 진행 건에도 쓰기**를 켜면 한 번 넣은 값을 업무 설정으로 쓰며 공장별 값도 둘 수 있습니다. 이미 저장된 공장별 입력 범위는 그대로 보존합니다. |
| **고정값** | 절차에 적어 두는 값입니다. 바꾼 뒤 게시하면 새 진행 건부터 적용됩니다. 형식은 편집할 때, 범위·길이는 게시 전 확인에서 검사합니다. |
| **앞 작업 결과** | 이전 방식 도구에서 사람이 확정한 선행 작업 목록의 번호를 넘깁니다. 공용 도구에서는 위의 미지원 이유와 함께 선택할 수 없게 보입니다. |

필수 값에 출처가 없으면 그 줄 아래에 **입력 방법을 정해 주세요**라고 안내합니다. 게시 전 확인의 서버 오류에는 현재 인자 ID가 별도 항목으로 없으므로, 오류 문구를 해석해 특정 줄에 붙이지 않습니다. 기존 게시 전 확인 화면에서 오류와 해당 작업을 확인합니다. 이 연결은 서버가 인자 ID를 제공하는 후속 범위이며 이번에 API나 검증기를 바꾸지 않습니다.

**완료 조건**은 현재 설정을 요약한 접힌 줄입니다. 도구를 고르기 전에는 **도구를 고른 뒤 정합니다**로 보입니다. 펼치면 **항상 자동으로 확인** 설명과 **자동 확인을 통과해도 담당자가 확인해야 완료**를 확인합니다. 담당자 확인은 새 작업에서 켜져 있고 저장된 값이 없어도 켬으로 읽습니다. 찾은 문서가 있으면 이 설정과 관계없이 담당자가 목록을 확정합니다. 이전 방식 도구의 결과 형태도 여기에서 고릅니다. 결과 내용 확인 스위치나 **이렇게 판정됩니다** 표는 이번 단계에 포함하지 않습니다.

**추가 설정**은 그 안에 실제 보이는 칸 중 정한 항목만 요약합니다. **수행 안내**와 **다시 읽기**는 도구 작업에서 해당 칸이 보일 때만 요약합니다. 사람이 확인·AI 초안의 위 카드에 있는 수행 안내는 여기서 다시 세지 않습니다. 펼치면 **담당 · 앞 작업 · 적용 조건 · 기한·예약 실행 · 읽기 실패 시 다시 읽기 · 수행 안내 · 설명 · 스킬·지침 · 직접 만든 입력할 값**을 기존과 같은 의미로 고칩니다. **사람이 확인**을 고르면 도구 관련 묶음 대신 **무엇을 확인하나요 · 확인 방법 · 완료 기준**을 보여 줍니다. 확인 방법은 사람 확인·확인 항목·항목별 판정·사람이 정하는 값이며, 기존 값이 변경 요청·예약 안내·목록 확정 등 다른 형태라면 그 값을 표시하고 유지합니다. **AI 초안**은 기존 AI 작업의 칸과 저장 내용을 유지합니다.

펼침 줄은 Enter나 Space로 열 수 있고, **닫기** 또는 Escape로 닫으면 그 줄로 초점이 돌아옵니다. 편집 권한이 없어도 저장된 값은 읽을 수 있으며 변경할 수 없습니다. 목록과 작업 상세 이동, 줄 펼침·닫기 자체는 저장이나 실행이 아닙니다. 기존 입력·인자 연결·완료 기준·공장별 값의 저장 형식과 서버 API·게시 검사·실행 의미는 그대로입니다.

절차 초안이나 수정 제안은 가운데 대화에서 업무 도우미에게 요청합니다. 업무 패널에는 별도의 **대화로 절차 초안 만들기** 요청 폼이 없습니다. 제안이 도착하면 **업무 도우미 제안 · 반영 전**과 **바뀌는 것**을 검토하고 아래 막대의 **버리기** 또는 **반영**을 누릅니다. 반영은 제안 전체를 편집 초안에 옮기는 동작이며 저장·게시하지 않습니다. 제안 뒤 초안을 직접 고쳤다면 지난 제안을 반영할 수 없습니다. 저장은 제안을 반영하거나 버린 뒤 따로 합니다.

진행 건 입력도 대화에서 제안을 받습니다. 패널의 **AI 입력 초안** 요청 단추는 없으며, 제안된 칸만 표시되고 **반영** 전에는 값이 바뀌지 않습니다. 반영 뒤 제목의 **저장 전**과 칸의 **도우미** 표시를 확인하고 **입력 저장**을 누릅니다. 저장에 성공하면 반영 표시가 끝납니다. 저장 전에 한 칸을 직접 고치면 그 칸의 도우미 표시만 사라지고 다른 제안 칸은 유지됩니다. 직접 고친 칸은 원래 제안값을 다시 입력해도 표시가 돌아오지 않습니다. 외부에서 이미 같은 값을 저장한 경우에도 해당 표시는 끝납니다. 이미 같은 값인 제안에는 표시를 추가하지 않습니다. 새 제안을 버려도 먼저 반영한 미저장 값과 표시는 유지됩니다. 요청 화면에서 검토할 수 없는 칸이 포함된 제안은 반영하지 않습니다. 아래 막대는 작업에 따라 **저장해야 요청할 수 있습니다**, **저장해야 확인할 수 있습니다**, **저장해야 실행할 수 있습니다**를 안내합니다. 저장하기 전 **최신 값으로 돌아가기**를 누르면 저장된 값으로 돌아가고 도우미 표시가 사라지며 저장·실행하지 않습니다. 같은 작업에서 현재 상태·실행 기록·업무 설정 탭을 오가도 기다리는 제안과 반영 표시는 유지됩니다. 업무 설정에서 받은 제안도 현재 상태로 돌아와 반영할 수 있습니다. 제안과 별도로 업무 설정을 저장할 수 있지만, 설정 변경으로 진행 건의 입력 기준이 달라지면 새 제안이 필요합니다. 제안이 기다리는 동안에는 먼저 반영하거나 버려야 목록·판정을 확정할 수 있습니다. 제안의 경고와 미확인 항목은 직접 검토하세요. C44의 자동 질문 순서·영속 대화 기록은 아직 전체 구현되지 않았으므로 절차 이름만 만든 것으로 자동 질문이 시작된다고 안내하지 않습니다. 실제 사내 모델의 응답과 연동 성공은 별도 확인 대상입니다.

[절차 예시 원본](https://github.com/knadalkim-a11y/team-agent-poc/blob/legacy-openwebui-final/agent-pack/skills/ees-work-demo/scripts/workflow_procedure_examples.json)은 프로그램과 함께 배포됩니다. 서버가 예시 ID로 원본을 읽어 새 절차·단계·작업 ID를 발급하므로 기존 절차와 게시 이력을 변경하지 않습니다. 기존 `ees_workflow` 등록 원본·공개 함수·인자는 그대로입니다. 인증된 이전 ees.13 설치 목록 112개·114개·115개는 업데이트·Restore 검증 대상이며 C18 새 번들은 메뉴 원본 아이콘을 포함한 119개 파일이 모두 있어야 합니다. 실제 사내 배포 상태는 [STATUS](../STATUS.md)에서 확인합니다.

<a id="easy-tool-authoring-20261006"></a>

### 도구 도움말

업무 절차에서 API를 연결할 때 이름과 용도로 필요한 기능을 찾습니다. 더 알아보려면 도움말의 **대화창에서 더 묻기**를 누릅니다. 도우미는 현재 사용자가 연결할 수 있는 API와 작업 입력·응답 설정을 안내합니다.

### 자산 정리 미리보기와 데이터 복구

실제 관리자는 기존 Native 토큰/개인 설정과 TLS 검증을 사용하는 `scripts/ees_demo_assets.py`의 `preview`, `apply`, `restore`를 사용한다. `--config`는 기존 등록 설정, `--kind`/`--id`는 확인한 관리 항목, `--baseline-sha256`은 과거 정상 등록/백업으로 확인한 전체 상태 지문이다. 단순히 현재 값을 읽어 정상 관리 원본으로 간주하지 않는다.

`preview` 결과를 사내 비공개 `--plan` 파일에 저장하고 대상·참조·소유자·변경 여부를 검토한다. `apply`의 `--approve-plan-sha256`에는 preview가 출력한 `plan_sha256` 값을 사용한다. 이는 정규화한 계획의 지문이며, 계획 파일의 원시 바이트를 `Get-FileHash` 등으로 계산한 값과 다르다. apply 요청 ID는 `retire-<승인한 plan_sha256>`으로 자동 결정되고, 같은 계획을 반복 승인해도 같은 요청 ID를 사용한다. 현재 자산 지문을 다시 검증하고 실제 삭제 전에 서버 비공개 백업을 작성한다. 출처 불명/사용자 수정/참조 존재/변경 충돌은 자동 삭제하지 않으며 임의 ID 목록을 확장하지 않는다. `restore`에는 해당 apply 결과의 `request_id`를 `--request-id`로, 확인한 `backup_sha256`을 `--backup-sha256`으로 전달한다. 원래 ID를 복구하되 현재 다른 항목을 덮어쓰지 않는다. 계획·백업·PAT·등록 원문을 Git이나 외부 증거로 내보내지 않는다.

기존 기반 모델의 시연 Prompt 관리 구역, 수동 WO/Skill 등 식별되지 않은 항목은 현재 자동 삭제 대상이 아니다. 사내 목록과 사용자 수정 여부를 별도로 확인하고 범위를 승인해야 한다.

### 프로그램 복원과 호환

프로그램 장애 시 기존 `Restore`로 검증된 직전 프로그램을 복원하고 Start/health를 확인한다. ees.12 이하 필수 파일 목록은 당시 버전대로 동결되어 있다. 구프로그램으로 돌아가도 새 업무 DB·게시본·실행 시도가 자동 삭제되거나 역변환되지 않는다. 새 `work_*` 기록은 구프로그램의 편집 대상으로 공개하지 않는다. 자산 삭제/Native DB 변경/첨부 손실의 복구는 해당 데이터 백업과 별도 절차가 필요하다. 프로그램 Restore 성공을 데이터 복구 성공으로 보고하지 않는다.

실제 EES 요청 기능/인증/상태·효과 API, 현재 담당/공장 권한, 결과 송부/미승인 CR 정책, 달력/휴일 정보는 실제 적용 전에 필요한 설정/결정이다. 미설정 기능은 사유를 표시하고 차단하며 운영 DB/서버 직접 조작이나 시험용 성공 응답으로 우회하지 않는다.


### 2026-10-02 통합 후보의 적용·복구 경계

최종 검토 후보는 동일 Draft PR #73의 정확한 source commit/tree와 wheel/manifest/ZIP SHA를 묶어 확인한다. 기존 `Apply`의 사전 검사·CI·원본/RECORD·필수 파일 검사는 유지하며 [기존 적용 절차](#ees-wrapper-apply)를 따른다. 파일명이 EES-demo인 기존 배포 묶음을 사용하더라도 폐기 데모를 재등록하지 않는다. 새 기본 설치는 빈 상태이며 필요한 Native 모델 연결·개인 PAT·실제 도구·계정/대화/첨부는 보존한다.

공통 Work 저장소는 schema1→2로 append-only 검토문 이력을 추가한다. 이전 schema1 전용 프로그램은 schema2를 거부한다. **프로그램 Restore만으로 업무 DB·사용자 자산이 복구되거나 downgrade되지 않는다.** 실제 적용 전에 기존 프로그램과 동일 시점의 업무/Native 데이터·첨부·키/개인 설정 백업을 짝지어 보관하고, 되돌릴 때는 별도 승인된 데이터 복구 범위를 확인한다. 운영 DB를 공유하는 병렬 후보 앱을 만들지 않는다.

동일 ees.13 문자열이라도 초기77 SVG 패키지와 현재87 SVG/101 Work 필수 파일 패키지는 설치 계약이 다르다. 현재 도구가 불완전 이전 묶음을 거부하면 파일을 주입하거나 RECORD/허용 해시를 다시 써서 통과시키지 않는다. 그 패키지에 맞는 정확한 원본 도구와 백업 조합을 확인한다. 고정 ees.12→현재의 프로그램 Apply/Resume/Restore 검사는 별도이며 실제 사내 설치본의 현재 상태를 추정하지 않는다.

개발 검수 환경은 저장소 `.venv` Python3.11.16과 `dist/runtime/tools/chrome-headless-shell-linux64/chrome-headless-shell`을 재사용한다. 고정 패키지는 CI의199개 원본 inventory와 명시적 ftfy/wcwidth 보완 기준을 따른다. 실제 Native 검수 명령은 다음과 같다. 임시 DATA_DIR·합성 계정·loopback 모델/조회만 사용하며 harness가 서버·브라우저를 종료하고 임시 데이터를 정리한다. 고정 wheel과 소스가 맞는지 먼저 검사한다.

```bash
.venv/bin/python tests/ees_work_integrated_app.py \
  --wheel dist/integrated/branding-16/open_webui-0.11.3+ees.13-py3-none-any.whl \
  --chrome "$PWD/dist/runtime/tools/chrome-headless-shell-linux64/chrome-headless-shell" \
  --output dist/recovery/native-product
```

작업 환경 유실 후 이 명령을 실행할 때는 같은 결과 경로를 덮지 않고 새 이름을 사용한다. 복구 과정과 현재 환경은 [실행 기록](../../evals/artifacts/ees-integrated-20261002/recovery-environment/environment.json)에 남겼다. 사내 모델·EES API·송부 성공을 합성 검수 결과로 대신하지 않는다.


<a id="tool-authoring-phase3-20261105"></a>

## API를 업무 절차에서 사용하기

1. **워크스페이스 → 업무 절차**에서 절차를 열고 단계를 펼칩니다. 어떤 절차든 편집 화면으로 바로 열립니다(작업이 모두 도구인 절차를 요약 화면으로 먼저 열던 것과 **⋯ → 절차 편집**은 2026-11-27에 없앴습니다).
2. 도구가 없는 작업은 이름 옆에 **도구 연결 전**이 붙고 그 줄에 **도구 연결** 단추가 있습니다. 눌러서 등록된 API를 고르고 실행 입력, 고정값 또는 앞 작업의 확정 결과를 연결합니다. 이미 연결한 작업은 작업 이름을 눌러 들어간 화면의 **연결된 도구** 카드에서 **도구 변경**을 누릅니다. 카드에는 도구 이름과 하는 일, 입력(값이 오는 곳), 받는 결과가 보이고 주소와 결과 예시는 **상세 보기**를 누르면 나옵니다. 등록된 API가 아닌 예전 방식으로 도구를 붙여 둔 작업은 표시 없이 그 줄에 **도구 연결** 단추가 남아 있습니다.
   - 단계 줄의 **손볼 작업 N개**는 그 단계에 손봐야 하는 작업이 있다는 표시입니다. 작업 줄의 표시는 셋입니다: **도구 연결 전**(도구를 고르지 않음), **도구 확인 필요**(연결한 도구를 이 계정이 볼 수 없음), **입력 확인 필요**(결과를 받던 작업이 지워짐. 이 상태로는 저장되지 않으므로 그 작업의 **도구 변경**에서 입력을 다시 연결합니다).
3. 절차를 저장하고 **시험해 보기**에서 해 본 뒤 **게시**를 누릅니다. 게시를 내릴 때는 **⋯ → 게시 내림**을 누릅니다.
4. 업무 화면에서 **지금 실행**을 누른 뒤 반환된 결과를 확인하고 판정합니다. 확정한 결과는 해당 회차의 실행 기록에서 다시 볼 수 있습니다.

[작업 연결 및 명세 변경 영향](shared-tools.md#api-tools-v11)
