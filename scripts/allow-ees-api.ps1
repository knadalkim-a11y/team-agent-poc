# A local operator grant. No token, URL or account is required on the command line.
[CmdletBinding()]
param(
    [string]$Config = (Join-Path $env:LOCALAPPDATA 'EES-Agent-POC\deployment\config.json'),
    [ValidateSet('GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS')][string]$Method = 'POST',
    [ValidateSet('service','personal','none')][string]$Scope = 'service',
    [switch]$Revoke
)
$ErrorActionPreference = 'Stop'
$settings = Get-Content -LiteralPath $Config -Raw -Encoding UTF8 | ConvertFrom-Json
if (!$settings.source_python -or !$settings.state_root) { throw 'Check the registered EES installation.' }
$data = Join-Path $settings.state_root 'workflow71\data'
$params = @('-I', '-B', '-X', 'utf8', (Join-Path $PSScriptRoot 'ees_allow_api.py'),
            '--data', $data, '--method', $Method.ToUpperInvariant(), '--scope', $Scope.ToLowerInvariant())
if ($Revoke) { $params += '--revoke' }
& $settings.source_python @params
if ($LASTEXITCODE -ne 0) { throw 'EES API permission was not changed. Check the message above.' }
