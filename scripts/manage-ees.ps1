<#
One operator entry point for the existing Windows EES instance.
Settings and data stay outside Git. Start, Stop and Restore require an explicit -Workflow.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('InitWorkflow', 'Update', 'UpdateWorkflow', 'Upgrade', 'Status', 'Start', 'Stop', 'Restore')]
    [string]$Action,
    [string]$Config = (Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'),
    [string]$SourcePython,
    [string]$ListenHost,
    [int]$Port,
    [string]$Commit,
    [ValidateRange(1, 900)]
    [int]$HealthTimeout,
    [switch]$Summary,
    [switch]$Workflow,
    [switch]$LatestVerified,
    [switch]$UseExistingAddress,
    [switch]$TrustRegisteredIntranet,
    [switch]$RecoverNativeStop,
    [switch]$ReturnToNative,
    [switch]$ResetUpdateToken,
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
        $allowed += @('Commit', 'LatestVerified', 'UseExistingAddress', 'TrustRegisteredIntranet', 'RecoverNativeStop', 'ResetUpdateToken')
    }
    if ($Action -eq 'Restore') {
        $allowed += 'ReturnToNative'
    }
    foreach ($key in $PSBoundParameters.Keys) {
        if ($key -notin $allowed) { throw 'This parameter is not supported with Workflow.' }
    }
}
if (!$Workflow -and $Action -notin @('Status','Update','UpdateWorkflow')) {
    throw 'Use -Workflow to operate Workflow 71. Previous product operations are archived.'
}
if ($Action -eq 'Update' -or (!$Workflow -and $Action -eq 'Status')) {
    $allowed = @('Action','Config')
    if ($Action -eq 'Update') { $allowed += 'GitProxy' }
    foreach ($key in $PSBoundParameters.Keys) {
        if ($key -notin $allowed) { throw 'Unsupported operator arguments.' }
    }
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

if (-not (Test-Path -LiteralPath $Config -PathType Leaf)) { throw 'Missing registration. Check the operating account and config path.' }
$localConfig = Get-Content -LiteralPath $Config -Raw -Encoding UTF8 | ConvertFrom-Json
$operatorPython = $localConfig.source_python
if (!$operatorPython -or -not (Test-Path -LiteralPath $operatorPython -PathType Leaf)) {
    throw 'Preserve the registered configuration and Python installation.'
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
    if ($ResetUpdateToken) { $workflowArgs += '--reset-update-token' }
    if ($RecoverNativeStop) { $workflowArgs += '--recover-native-stop' }
    if ($Commit) { $workflowArgs += @('--commit', $Commit) }
    if ($HealthTimeout) { $workflowArgs += @('--timeout', "$HealthTimeout") }
    if ($Summary) { $workflowArgs += '--summary' }
    & $operatorPython @workflowArgs
    if ($LASTEXITCODE -ne 0) { throw 'EES Workflow command failed; check the last EES summary.' }
    return
}

# Legacy deploy.ps1 reads these three values before the first handover.
& $operatorPython -I -B (Join-Path $PSScriptRoot 'ees_workflow_control.py') operator-status --config $Config
if ($LASTEXITCODE -ne 0) { throw 'EES operator status failed.' }
