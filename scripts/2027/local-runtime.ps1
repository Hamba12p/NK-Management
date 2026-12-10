param([ValidateSet('Start', 'Stop', 'Status')][string]$Action = 'Status')
$ErrorActionPreference = 'Stop'
$runtimeRoot = Join-Path $env:LOCALAPPDATA 'NK-Management-tests'
$clusterPath = Join-Path $runtimeRoot 'r02-pg18'

foreach ($command in @('initdb', 'pg_ctl', 'psql')) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
        throw "Install PostgreSQL and add its bin directory to PATH; missing $command."
    }
}

if ($Action -eq 'Start') {
    New-Item -ItemType Directory -Force $runtimeRoot | Out-Null
    if (-not (Test-Path -LiteralPath $clusterPath)) {
        # Synthetic local data only; bound to IPv4 loopback below.
        & initdb -D $clusterPath -U postgres --encoding=UTF8 --locale=C --auth=trust
        if ($LASTEXITCODE -ne 0) { throw 'Local cluster initialisation failed.' }
    }
    & pg_ctl status -D $clusterPath
    if ($LASTEXITCODE -ne 0) {
        & pg_ctl start -D $clusterPath -l (Join-Path $runtimeRoot 'r02-pg18.log') -o '-p 55439 -h 127.0.0.1' -w -t 30
        if ($LASTEXITCODE -ne 0) { throw 'Local cluster startup failed. Inspect the local log; do not repair a live data directory by hand.' }
    }
} elseif ($Action -eq 'Stop') {
    & pg_ctl stop -D $clusterPath -m fast -w -t 30
    if ($LASTEXITCODE -ne 0) { throw 'Local cluster shutdown failed.' }
} else {
    & pg_ctl status -D $clusterPath
    exit $LASTEXITCODE
}
