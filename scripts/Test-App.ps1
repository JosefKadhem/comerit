param([string]$BaseUrl = 'http://localhost:5173')

$ErrorActionPreference = 'Stop'

# This script is read-only. It does not create, change, or delete assignments.
$health = Invoke-RestMethod -Uri "$BaseUrl/api/health"
if ($health.status -ne 'ok' -or $health.database -ne 'connected') {
    throw 'The API cannot confirm the database connection.'
}
Write-Output 'PASS: Web -> C++ -> PostgreSQL responds.'

$assignments = Invoke-RestMethod -Uri "$BaseUrl/api/assignments"
$first = $assignments | Where-Object { $_.id -eq 1 }
$second = $assignments | Where-Object { $_.id -eq 2 }
if (-not $first -or -not $second) { throw 'An example assignment with demo hours is missing.' }
if ($first.usedMinutes -ne 3900 -or $first.usedAmountOre -ne 6500000) {
    throw 'The first example assignment consumption does not match its demo hours.'
}
if ($second.hourPercentage -ne 84 -or $second.warningLevel -ne 'warning') {
    throw 'The warning at 84 percent is missing.'
}
Write-Output 'PASS: Demo hours are totalled and the budget warning works.'

$page = Invoke-WebRequest -Uri $BaseUrl -UseBasicParsing
if ($page.StatusCode -ne 200 -or $page.Content -notmatch 'id="root"') {
    throw 'The React page HTML could not be retrieved.'
}
Write-Output 'PASS: The web server serves the React page HTML.'
Write-Output 'The check is complete. Also test the form manually in your browser.'
