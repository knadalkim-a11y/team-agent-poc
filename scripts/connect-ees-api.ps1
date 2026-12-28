# Add a service to this operator's Workflow registry. No HTTP, restart or key entry.
[CmdletBinding()]
param (
    [Parameter(Mandatory)][ValidatePattern('^svc-[a-f0-9]{32}$')][string]$ServiceId,
    [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9_.-]{1,120}$')][string[]]$ActorId,
    [string[]]$FileReadPath = @(),
    [string[]]$ReadPostPath = @(),
    [switch]$SessionOnly
)

$ErrorActionPreference = 'Stop'
$key = 'EES_WORKFLOW_API_SERVICES'
$registry = [Environment]::GetEnvironmentVariable($key, 'Process')
if (-not $SessionOnly) {
    if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'Use the registered Windows operator.' }
    $saved = [Environment]::GetEnvironmentVariable($key, 'User')
    if ([Environment]::GetEnvironmentVariable($key, 'Machine') -or $registry -cne $saved) {
        throw 'Registry differs from the user setting. Check the operator session. No change made.'
    }
}
if (-not $registry) { $registry = '{}' }
try {
    $existing = $registry | ConvertFrom-Json
} catch {
    throw 'Invalid Workflow registry. No change made.'
}
if ($registry.TrimStart()[0] -ne '{' -or $null -eq $existing) {
    throw 'Expected a Workflow registry object. No change made.'
}
if ($existing.PSObject.Properties[$ServiceId]) {
    throw 'Service already configured. Existing address, users and credentials kept.'
}
$users = @($ActorId | Select-Object -Unique)
if (-not $users.Count) { throw 'At least one Workflow user ID is required.' }

$address = (Read-Host 'Allowed API base URL (include path prefix, no credentials or parameters)').Trim()
$uri = $null
if ($address -notmatch '^https?://[a-zA-Z0-9.-]+(:[0-9]+)?(/[a-zA-Z0-9._~-]+)*/?$' -or
    $address -match '/\.{1,2}(/|$)' -or
    -not [uri]::TryCreate($address, [UriKind]::Absolute, [ref]$uri) -or $uri.Port -le 0) {
    throw 'Use a valid HTTP(S) base URL with a fixed host and path prefix.'
}
$config = @{ base_url = $address; actor_ids = $users }
# POST is normally a change. Only a newly configured, specific read endpoint
# may receive originals, and only after confirmation in the workflow.
if ($FileReadPath.Count) {
    $paths = @()
    foreach ($path in $FileReadPath) {
        if ($path.Length -gt 2048 -or $path -cnotmatch '\A/[A-Za-z0-9_.~/-]+\z' -or
            $path -match '//|/\.{1,2}(/|$)' -or $path -cin $paths) {
            throw 'Use unique, fixed service-relative paths for read-only file analysis.'
        }
        $paths += $path
    }
    $config.file_read_paths = $paths
}
# JSON query endpoints are independent of confirmed file uploads.
if ($ReadPostPath.Count) {
    $paths = @()
    foreach ($path in $ReadPostPath) {
        if ($path.Length -gt 2048 -or $path -cnotmatch '\A/[A-Za-z0-9_.~/-]+\z' -or
            $path -match '//|/\.{1,2}(/|$)' -or $path -cin $paths -or $path -cin $FileReadPath) {
            throw 'Use unique, fixed service-relative paths for read-only JSON POST queries.'
        }
        $paths += $path
    }
    $config.post_read_paths = $paths
}
$header = (Read-Host 'Auth header name (Authorization or X-API-Key), or Enter if none. Never type a key').Trim()
if ($header) {
    if ($uri.Scheme -ne 'https' -or $header -notin @('Authorization', 'X-API-Key')) {
        throw 'Use HTTPS and a supported header name.'
    }
    $refs = @{}
    foreach ($user in $users) {
        $name = (Read-Host "Existing WORKFLOW_API_ environment variable NAME for $user (never the value)").Trim()
        if ($name -cnotmatch '^WORKFLOW_API_[A-Z0-9_]{1,80}$' -or
            -not [Environment]::GetEnvironmentVariable($name, 'Process') -or $name -in $refs.Values.$header) {
            throw 'Provide a distinct pre-provisioned variable name for each account.'
        }
        $refs[$user] = @{ $header = $name }
    }
    $config.user_credential_headers = $refs
}

# Append one property without reserializing other owners' settings or changing their types.
$entry = ConvertTo-Json -InputObject @{ $ServiceId = $config } -Depth 8 -Compress
$prior = $registry.Trim()
$separator = if ($prior -match '^\{\s*\}$') { '' } else { ',' }
$merged = $prior.Substring(0, $prior.Length - 1) + $separator + $entry.Substring(1)
if ($merged.Length -gt 32000) { throw 'Registry too large for a Windows environment variable.' }
if (-not $SessionOnly) {
    if ([Environment]::GetEnvironmentVariable($key, 'User') -cne $saved) { throw 'Registry changed. Try again.' }
    [Environment]::SetEnvironmentVariable($key, $merged, 'User')
}
[Environment]::SetEnvironmentVariable($key, $merged, 'Process')
Write-Output 'EES connection=added running=unchanged next=restart-workflow'
