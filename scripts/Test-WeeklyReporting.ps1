# Only run against a disposable local API and database. This creates test data
# and leaves it there so that the saved rows can be inspected after the test.
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^http://(localhost|127\.0\.0\.1):[0-9]+/?$')]
    [string]$BaseUrl
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')

function Submit-ComeritTest([string]$Route, [hashtable]$Fields, [int]$Expected = 201) {
    try {
        $reply = Invoke-WebRequest -Method Post -Uri "$BaseUrl/api/$Route" -UseBasicParsing -TimeoutSec 10 `
            -ContentType 'application/json' -Body ($Fields | ConvertTo-Json -Compress)
    } catch {
        if ($Expected -ge 400 -and [int]$_.Exception.Response.StatusCode -eq $Expected) { return }
        throw
    }
    if ($reply.StatusCode -ne $Expected) { throw "Expected $Expected from $Route, received $($reply.StatusCode)." }
    return ($reply.Content | ConvertFrom-Json)
}

$suffix = [guid]::NewGuid().ToString('N').Substring(0, 10)
$assignment = Submit-ComeritTest 'assignments' @{
    name = "Test agreement $suffix"; customerName = 'Test school'; agreedMinutes = 1200; agreedAmountOre = 2000000
}
$first = Submit-ComeritTest 'courses' @{
    assignmentId = $assignment.id; name = 'Programming'; agreedMinutes = 360; agreedAmountOre = 600000
}
$second = Submit-ComeritTest 'courses' @{
    assignmentId = $assignment.id; name = 'Math'; agreedMinutes = 840; agreedAmountOre = 1400000
}

# Report six hours under a new name, then select that same consultant by ID.
$name = "Consultant $suffix"
$week = '2026-12-14'
$programming = @{
    consultantName = $name; courseId = $first.id; weekStart = $week; minutes = 360; hourlyRateOre = 100000
}
$saved = Submit-ComeritTest 'time-entries' $programming
$people = Invoke-RestMethod -Uri "$BaseUrl/api/consultants"
$person = @($people | Where-Object { $_.name -eq $name })
if ($person.Count -ne 1 -or $person[0].id -ne $saved.consultantId) { throw 'New consultant not found.' }
Submit-ComeritTest 'time-entries' $programming 409

$math = @{
    consultantId = $saved.consultantId; courseId = $second.id; weekStart = $week; minutes = 240; hourlyRateOre = 100000
}
foreach ($change in @(
    @{minutes = 0}, @{minutes = -15}, @{minutes = 17}, @{minutes = 10095},
    @{hourlyRateOre = 0}, @{hourlyRateOre = 10000001}, @{weekStart = '2026-12-15'},
    @{weekStart = '2026-02-30'}, @{consultantName = $name}, @{courseId = 0}
)) {
    $invalid = $math.Clone()
    foreach ($key in $change.Keys) { $invalid[$key] = $change[$key] }
    Submit-ComeritTest 'time-entries' $invalid 400
}
$unknown = $math.Clone()
$unknown.courseId = 999999999
Submit-ComeritTest 'time-entries' $unknown 404
$tooLong = $math.Clone()
$tooLong.minutes = 163 * 60  # Together with the six saved hours, this exceeds 168.
Submit-ComeritTest 'time-entries' $tooLong 409
$other = Submit-ComeritTest 'time-entries' $math
Submit-ComeritTest 'time-entries' $math 409
Write-Output 'PASS: Invalid, duplicate and excessive weekly totals rejected.'

$all = Invoke-RestMethod -Uri "$BaseUrl/api/assignments"
$loaded = $all | Where-Object { $_.id -eq $assignment.id }
$rows = @($loaded.timeEntries | Where-Object { $_.consultantId -eq $saved.consultantId -and $_.weekStart -eq $week })
if ($loaded.timeEntries.Count -ne 2 -or $rows.Count -ne 2 -or
    $saved.id -notin $rows.id -or $other.id -notin $rows.id -or
    $loaded.usedMinutes -ne 600 -or $loaded.usedAmountOre -ne 1000000 -or
    $loaded.remainingMinutes -ne 600 -or $loaded.remainingAmountOre -ne 1000000 -or
    $loaded.warningLevel -ne 'ok') { throw 'Expected two entries totalling 10 hours and SEK 10,000.' }
$a = $loaded.courses | Where-Object { $_.id -eq $first.id }
$b = $loaded.courses | Where-Object { $_.id -eq $second.id }
if ($a.usedMinutes -ne 360 -or $a.usedAmountOre -ne 600000 -or $a.warningLevel -ne 'exhausted' -or
    $b.usedMinutes -ne 240 -or $b.usedAmountOre -ne 400000 -or $b.warningLevel -ne 'ok') {
    throw 'Course totals or warning levels are incorrect.'
}
Write-Output 'PASS: One consultant, two courses in the same week, correct balances after reload.'
