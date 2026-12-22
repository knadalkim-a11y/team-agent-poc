& {
    $ErrorActionPreference = 'Stop'
    $manage = Join-Path $env:USERPROFILE 'team-agent-poc\scripts\manage-ees.ps1'
    $s = & $manage -Action Status | ConvertFrom-Json
    if ($s.phase -ne 'idle' -or $s.program_incomplete -ne $false) { throw 'Check EES status first.' }
    if (-not (Get-Command $manage).Parameters.ContainsKey('LatestVerified')) {
        & $manage -Action Update
    }
    & $manage -Action Upgrade -Workflow -LatestVerified -UseExistingAddress -TrustRegisteredIntranet -HealthTimeout 120 -Summary
}
