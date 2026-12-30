<#
One operator entry point for the existing Windows EES instance.
Settings and data stay outside Git. ApplyDemo is retired and cannot register demo assets.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('InitWorkflow', 'Init', 'Update', 'UpdateWorkflow', 'Upgrade', 'ApplyDemo', 'Status', 'Diagnose', 'ProbeImports', 'Plan', 'Prepare', 'Deploy', 'Rollback', 'Start', 'Stop', 'Backup', 'Apply', 'Restore')]
    [string]$Action,
    [string]$Config = (Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'),
    [string]$SourcePython,
    [string]$WorkingDirectory,
    [string]$DataDirectory,
    [string]$ListenHost,
    [int]$Port,
    [string]$UvPath,
    [string]$Bundle,
    [string]$Commit,
    [string]$TrialCommit,
    [string]$ArtifactSha256,
    [string]$Wheelhouse,
    [ValidateRange(1, 900)]
    [int]$HealthTimeout,
    [switch]$UseWindowsCA,
    [switch]$CheckOnly,
    [switch]$Resume,
    [switch]$Summary,
    [switch]$Workflow,
    [switch]$LatestVerified,
    [switch]$UseExistingAddress,
    [switch]$TrustRegisteredIntranet,
    [switch]$RecoverNativeStop,
    [switch]$ReturnToNative,
    [switch]$ResetUpdateToken,
    [switch]$ResetDemoToken,
    [string]$WebUIUrl,
    [string]$EesModelId,
    [string]$WebUICaFile,
    [string]$GitProxy
)

$ErrorActionPreference = 'Stop'
if ($Action -eq 'InitWorkflow') {
    foreach ($key in $PSBoundParameters.Keys) {
        if ($key -notin @('Action','SourcePython','Config','ListenHost','Port','TrustRegisteredIntranet')) {
            throw 'Unsupported first registration option.'
        }
    }
    if (!$SourcePython -or !$ListenHost -or !$Port) { throw 'Provide Python 3.11, PC IPv4 and the desired port.' }
    $setup = @('-I','-B',(Join-Path $PSScriptRoot 'ees_workflow_control.py'),'init',
               '--config',$Config,'--host',$ListenHost,'--port',"$Port")
    if ($TrustRegisteredIntranet) { $setup += '--trust-registered-intranet' }
    & $SourcePython @setup
    if ($LASTEXITCODE -ne 0) { throw 'Workflow registration failed. Existing state was preserved.' }
    return
}
$updateWorkflow = $Action -eq 'UpdateWorkflow'
if ($updateWorkflow) {
    foreach ($key in $PSBoundParameters.Keys) {
        if ($key -notin @('Action', 'Config', 'HealthTimeout')) {
            throw 'UpdateWorkflow only accepts Config and HealthTimeout.'
        }
    }
    $timer = [Diagnostics.Stopwatch]::StartNew()
}
if ($LatestVerified -and (-not $Workflow -or $Action -ne 'Upgrade' -or $PSBoundParameters.ContainsKey('Commit'))) {
    throw 'LatestVerified requires Upgrade -Workflow without Commit.'
}
if ($UseExistingAddress -and (-not $Workflow -or $Action -ne 'Upgrade')) {
    throw 'UseExistingAddress requires Upgrade -Workflow.'
}
if ($TrustRegisteredIntranet -and -not $UseExistingAddress) {
    throw 'TrustRegisteredIntranet requires Upgrade -Workflow -UseExistingAddress.'
}
if ($RecoverNativeStop -and -not $TrustRegisteredIntranet) {
    throw 'RecoverNativeStop requires Upgrade -Workflow -UseExistingAddress -TrustRegisteredIntranet.'
}
if ($ReturnToNative -and (-not $Workflow -or $Action -ne 'Restore')) {
    throw 'ReturnToNative requires Restore -Workflow.'
}
if ($Workflow) {
    if ($Action -notin @('Upgrade', 'Status', 'Start', 'Stop', 'Restore')) {
        throw 'Workflow only supports Upgrade, Status, Start, Stop or Restore.'
    }
    $allowed = @('Action', 'Workflow', 'Config', 'Summary', 'HealthTimeout')
    if ($Action -eq 'Upgrade') {
        if (-not $LatestVerified -and $Commit -cnotmatch '\A[0-9a-f]{40}\z') {
            throw 'Workflow Upgrade requires LatestVerified or a full main SHA.'
        }
        $allowed += @('Commit', 'LatestVerified', 'UseExistingAddress', 'TrustRegisteredIntranet', 'RecoverNativeStop')
    }
    if ($Action -eq 'Restore') {
        $allowed += 'ReturnToNative'
    }
    foreach ($key in $PSBoundParameters.Keys) {
        if ($key -notin $allowed) { throw 'This parameter is not supported with Workflow.' }
    }
}
if ($PSBoundParameters.ContainsKey('TrialCommit') -and
    ($Action -notin @('Upgrade', 'ApplyDemo') -or $ResetUpdateToken -or $TrialCommit -cnotmatch '\A[0-9a-f]{40}\z')) {
    throw 'TrialCommit requires a full lowercase SHA with Upgrade or ApplyDemo and cannot reset GitHub credentials.'
}
if ($ResetUpdateToken -and $Action -notin @('Upgrade', 'ApplyDemo')) { throw 'ResetUpdateToken is supported only with Upgrade or ApplyDemo.' }
if (($ResetDemoToken -or $WebUIUrl -or $EesModelId -or $WebUICaFile) -and $Action -ne 'ApplyDemo') {
    throw 'Demo connection options are supported only with ApplyDemo.'
}
if ($Action -eq 'ApplyDemo' -and ($Bundle -or $Commit -or $Wheelhouse -or $GitProxy -or $HealthTimeout)) {
    throw 'ApplyDemo reuses the saved environment and verified main checkout; omit program deployment options.'
}
if ($ArtifactSha256 -and $Action -ne 'Upgrade') { throw 'ArtifactSha256 requires Upgrade.' }
if ($Action -eq 'Upgrade') {
    if ($Wheelhouse -or $GitProxy) { throw 'Upgrade reuses the registered environment and saved Git proxy.' }
    if ($Commit -and $Commit -cnotmatch '\A[0-9a-f]{40}\z') { throw 'Upgrade Commit requires a full lowercase SHA.' }
    if ($TrialCommit -and $Commit) { throw 'Use only TrialCommit or Commit.' }
    if (($Bundle -or $ArtifactSha256) -and
        (-not $Bundle -or $Commit -cnotmatch '\A[0-9a-f]{40}\z' -or
         $ArtifactSha256 -cnotmatch '\A[0-9a-f]{64}\z' -or $TrialCommit -or $ResetUpdateToken)) {
        throw 'Local Actions ZIP requires Bundle, full Commit and ArtifactSha256; omit TrialCommit/ResetUpdateToken.'
    }
}
if ($UseWindowsCA -and $Action -notin @('Deploy', 'Start')) {
    throw 'UseWindowsCA is supported only with Deploy or Start.'
}
if ($CheckOnly -and $Action -notin @('Apply', 'Start')) { throw 'CheckOnly is supported only with Apply or Start.' }
if ($CheckOnly -and $UseWindowsCA) { throw 'CheckOnly cannot change runtime trust.' }
if ($Resume -and $Action -ne 'Apply') { throw 'Resume is supported only with Apply.' }
if ($Summary -and $Action -notin @('Apply', 'Restore', 'Start', 'Stop', 'Backup', 'Status', 'Upgrade', 'ApplyDemo')) {
    throw 'Summary is supported with Apply/Restore/Start/Stop/Backup/Status/Upgrade/ApplyDemo only.'
}
$repoPath = Split-Path $PSScriptRoot -Parent

if ($Action -eq 'Update') {
    # Registered Update shares the same lock as program operations. The
    # original Git-only bootstrap remains available before initial registration.
    if (Test-Path -LiteralPath $Config -PathType Leaf) {
        $updateConfig = Get-Content -LiteralPath $Config -Raw -Encoding UTF8 | ConvertFrom-Json
        $updatePython = $updateConfig.source_python
        if (-not $updatePython -or -not (Test-Path -LiteralPath $updatePython -PathType Leaf)) {
            throw 'The registered Python environment is unavailable; preserve the existing installation.'
        }
        $updateArgs = @('-I', '-B', (Join-Path $PSScriptRoot 'ees_workflow_git.py'), '--config', $Config, '--update-only')
        if ($GitProxy) { $updateArgs += @('--git-proxy', $GitProxy) }
        & $updatePython @updateArgs
        if ($LASTEXITCODE -ne 0) { throw 'EES update stopped; use the final EES summary.' }
        return
    }
    $gitArgs = @('-C', $repoPath)
    if ($GitProxy) { $gitArgs = @('-c', "http.proxy=$GitProxy") + $gitArgs }
    $branch = & git @gitArgs branch --show-current
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'main') { throw 'Update requires the existing main checkout.' }
    $changes = & git @gitArgs status --porcelain --untracked-files=no
    if ($LASTEXITCODE -ne 0 -or $changes) { throw 'Preserve and review tracked local edits before updating.' }
    & git @gitArgs fetch origin main
    if ($LASTEXITCODE -ne 0) { throw 'Git fetch failed; the server was not changed.' }
    & git @gitArgs merge --ff-only origin/main
    if ($LASTEXITCODE -ne 0) { throw 'Fast-forward update failed; no forced checkout was performed.' }
    return
}

if ($Action -eq 'Init') {
    if (-not $SourcePython -or -not $WorkingDirectory -or -not $DataDirectory -or -not $ListenHost -or -not $Port) {
        throw 'Init requires SourcePython, WorkingDirectory, DataDirectory, ListenHost and Port from the existing server.'
    }
    if (-not $UvPath) { $UvPath = (Get-Command uv -CommandType Application -ErrorAction Stop).Source }
    $operatorPython = $SourcePython
} else {
    if (-not (Test-Path -LiteralPath $Config -PathType Leaf)) { throw 'Register the existing environment with Init first.' }
    $localConfig = Get-Content -LiteralPath $Config -Raw -Encoding UTF8 | ConvertFrom-Json
    $operatorPython = $localConfig.source_python
}

if (-not $operatorPython -or -not (Test-Path -LiteralPath $operatorPython -PathType Leaf)) {
    throw 'The registered Python environment is unavailable. Preserve its uv cache and inspect the existing installation.'
}
$pythonOptions = @('-I', '-B')
if ($updateWorkflow) {
    # The controller checks the saved team under the deployment lock, including after reloading.
    $options = $pythonOptions + @((Join-Path $PSScriptRoot 'ees_workflow_control.py'), 'upgrade',
        '--config', $Config, '--latest-verified', '--existing-only', '--summary')
    if ($HealthTimeout) { $options += @('--timeout', "$HealthTimeout") }
    $result = $null
    & $operatorPython @options | ForEach-Object { $result = $_ }
    $code = $LASTEXITCODE
    # An interpreter or argument error can also exit 2. Only a confirmed deployment is pending.
    $expected = @{0='ok'; 2='pending'}
    $confirmed = ' edition=71 commit=[0-9a-f]{12} running=true address=existing main=[0-9a-f]{12} changed=(true|false)( |$)'
    if (!$expected.ContainsKey($code) -or $result -cnotmatch ('^EES result=' + $expected[$code] + $confirmed)) {
        $code = 1
        if (!$result -or $result -cnotmatch '^EES result=failed edition=71 ') {
            $result = 'EES result=failed edition=71 stage=operator code=missing_confirmation'
        }
    }
    Write-Output "$result elapsed_ms=$($timer.ElapsedMilliseconds)"
    exit $code
}
if ($Workflow) {
    $workflowAction = if ($ReturnToNative) { 'return-native' } else { $Action.ToLowerInvariant() }
    $workflowArgs = $pythonOptions + @((Join-Path $PSScriptRoot 'ees_workflow_control.py'), $workflowAction, '--config', $Config)
    if ($LatestVerified) { $workflowArgs += '--latest-verified' }
    if ($UseExistingAddress) { $workflowArgs += '--use-existing-address' }
    if ($TrustRegisteredIntranet) { $workflowArgs += '--trust-registered-intranet' }
    if ($RecoverNativeStop) { $workflowArgs += '--recover-native-stop' }
    if ($Commit) { $workflowArgs += @('--commit', $Commit) }
    if ($HealthTimeout) { $workflowArgs += @('--timeout', "$HealthTimeout") }
    if ($Summary) { $workflowArgs += '--summary' }
    & $operatorPython @workflowArgs
    if ($LASTEXITCODE -ne 0) { throw 'EES Workflow command failed; check the last EES summary.' }
    return
}
if ($Action -eq 'ApplyDemo') {
    $demoArgs = $pythonOptions + @((Join-Path $PSScriptRoot 'ees_apply_demo.py'), '--config', $Config)
    if ($TrialCommit) { $demoArgs += @('--trial-commit', $TrialCommit) }
    if ($ResetDemoToken) { $demoArgs += '--reset-token' }
    if ($ResetUpdateToken) { $demoArgs += '--reset-update-token' }
    if ($WebUIUrl) { $demoArgs += @('--webui-url', $WebUIUrl) }
    if ($EesModelId) { $demoArgs += @('--ees-model-id', $EesModelId) }
    if ($WebUICaFile) { $demoArgs += @('--ca-file', $WebUICaFile) }
    & $operatorPython @demoArgs
    if ($LASTEXITCODE -ne 0) { throw 'EES demo apply stopped; use the final EES summary.' }
    return
}
if ($Action -eq 'Upgrade') {
    $upgradeScript = if ($PSBoundParameters.ContainsKey('TrialCommit')) { 'ees_trial_upgrade.py' } else { 'ees_upgrade.py' }
    $upgradeArgs = $pythonOptions + @((Join-Path $PSScriptRoot $upgradeScript), '--config', $Config)
    if ($PSBoundParameters.ContainsKey('TrialCommit')) { $upgradeArgs += @('--trial-commit', $TrialCommit) }
    if ($PSBoundParameters.ContainsKey('HealthTimeout')) { $upgradeArgs += @('--health-timeout', "$HealthTimeout") }
    if ($ResetUpdateToken) { $upgradeArgs += '--reset-token' }
    if ($Bundle) { $upgradeArgs += @('--local-artifact', $Bundle, '--artifact-commit', $Commit, '--artifact-sha256', $ArtifactSha256) }
    elseif ($Commit) { $upgradeArgs += @('--expected-commit', $Commit) }
    & $operatorPython @upgradeArgs
    if ($LASTEXITCODE -ne 0) { throw 'EES upgrade stopped; use the final EES summary.' }
    return
}
if ($Action -in @('Diagnose', 'ProbeImports')) { $pythonOptions += @('-S', '-B') }
$pythonAction = $Action.ToLowerInvariant()
if ($Action -eq 'ProbeImports') { $pythonAction = 'probe-imports' }
$operationArgs = $pythonOptions + @((Join-Path $PSScriptRoot 'manage_ees.py'), $pythonAction, '--config', $Config)
if ($Action -eq 'Init') {
    $operationArgs += @('--source-python', $SourcePython, '--cwd', $WorkingDirectory,
        '--data-dir', $DataDirectory, '--listen-host', $ListenHost, '--port', "$Port", '--uv', $UvPath)
}
if ($Bundle) { $operationArgs += @('--bundle', $Bundle) }
if ($Commit) { $operationArgs += @('--commit', $Commit) }
if ($Wheelhouse) { $operationArgs += @('--wheelhouse', $Wheelhouse) }
if ($PSBoundParameters.ContainsKey('HealthTimeout')) {
    $operationArgs += @('--health-timeout', "$HealthTimeout")
}
if ($UseWindowsCA) { $operationArgs += '--use-windows-ca' }
if ($CheckOnly) { $operationArgs += '--check-only' }
if ($Resume) { $operationArgs += '--resume' }
if ($Summary) { $operationArgs += '--summary' }
& $operatorPython @operationArgs
if ($LASTEXITCODE -ne 0) { throw "EES operation stopped (exit $LASTEXITCODE)." }
