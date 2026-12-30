@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%SystemRoot%\System32" || exit /b 1
chcp 65001 >nul
title EES Workflow
echo EES Workflow 업데이트
echo 기존 주소를 유지합니다. 서버를 교체할 때 연결이 잠시 끊길 수 있습니다.
echo.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$global:LASTEXITCODE = 0;" ^
  "$timer = [Diagnostics.Stopwatch]::StartNew();" ^
  "$repo = Join-Path $env:USERPROFILE 'team-agent-poc';" ^
  "$manage = Join-Path $repo 'scripts\manage-ees.ps1';" ^
  "$marker = Join-Path $repo '.github\workflows\ees-workflow-zip.yml';" ^
  "$root = Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment';" ^
  "$step = '기존 71번 앱과 운영 계정 확인';" ^
  "try {" ^
  "  $active = Join-Path $root 'workflow71\active.json';" ^
  "  if (!(Get-Content -LiteralPath $active -Raw -Encoding UTF8 | ConvertFrom-Json).team) { throw 'not registered' };" ^
  "  $s = & $manage -Action Status | ConvertFrom-Json;" ^
  "  if ($LASTEXITCODE -ne 0 -or $s.phase -ne 'idle' -or $s.program_incomplete -ne $false -or $s.managed_process_running -ne $false) { throw 'not ready' };" ^
  "  if (!(Test-Path -LiteralPath $marker -PathType Leaf)) {" ^
  "    $step = '관리 도구 갱신';" ^
  "    Write-Host '처음 한 번만 관리 도구를 갱신합니다.';" ^
  "    & $manage -Action Update;" ^
  "    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $marker -PathType Leaf)) { throw 'update required' };" ^
  "  };" ^
  "  $step = '배포본 적용 및 기동 확인';" ^
  "  Write-Host '배포본을 확인하고 있습니다. 작업이 끝날 때까지 창을 닫지 마세요.';" ^
  "  $result = $null;" ^
  "  & $manage -Action Upgrade -Workflow -LatestVerified -HealthTimeout 120 -Summary | ForEach-Object { Write-Host $_; $result = $_ };" ^
  "  if ($LASTEXITCODE -ne 0 -or !$result -or $result -cnotmatch '^EES result=ok edition=71 commit=([a-f0-9]{12}) running=true address=existing main=([a-f0-9]{12}) changed=(true|false)( |$)') { throw 'missing confirmation' };" ^
  "  if ($Matches[1] -ne $Matches[2]) {" ^
  "    Write-Host '실행 중인 버전' $Matches[1] ' / 아직 반영되지 않은 main' $Matches[2] -ForegroundColor Yellow;" ^
  "    Write-Host '최신 배포본 준비가 끝난 뒤 다시 실행하세요.'; exit 2;" ^
  "  };" ^
  "  if ($Matches[3] -eq 'true') { Write-Host '업데이트 완료' $Matches[1] -ForegroundColor Green }" ^
  "  else { Write-Host '이미 최신 버전입니다.' $Matches[1] -ForegroundColor Green };" ^
  "} catch {" ^
  "  Write-Host '업데이트 중단' $step -ForegroundColor Red; Write-Host '기존 운영 계정과 위의 EES 결과를 확인하세요.'; exit 1;" ^
  "} finally { Write-Host 'PC 작업 시간' ([int]$timer.Elapsed.TotalSeconds) '초' }"
set "result=%errorlevel%"
echo.
pause
exit /b %result%
