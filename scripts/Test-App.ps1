param([string]$BaseUrl = 'http://localhost:5173')

$ErrorActionPreference = 'Stop'

# This script is read-only. It does not create, change, or delete assignments.
$health = Invoke-RestMethod -Uri "$BaseUrl/api/health"
if ($health.status -ne 'ok' -or $health.database -ne 'connected') {
    throw 'The API cannot confirm the database connection.'
}
Write-Output 'PASS: Web -> C++ -> PostgreSQL responds.'

function Assert-ComeritBudget($Budget, $Entries) {
    $minutes = 0L
    $amount = 0L
    foreach ($entry in $Entries) {
        $minutes += $entry.minutes
        $amount += $entry.billableAmountOre
    }
    if ($Budget.usedMinutes -ne $minutes -or $Budget.usedAmountOre -ne $amount -or
        $Budget.remainingMinutes -ne ($Budget.agreedMinutes - $minutes) -or
        $Budget.remainingAmountOre -ne ($Budget.agreedAmountOre - $amount)) {
        throw "Wrong balance for $($Budget.name)."
    }
    $hoursUsed = [double]$minutes / $Budget.agreedMinutes
    $moneyUsed = [double]$amount / $Budget.agreedAmountOre
    $used = [Math]::Max($hoursUsed, $moneyUsed)
    $expected = if ($used -gt 1) { 'exceeded' }
                elseif ($used -eq 1) { 'exhausted' }
                elseif ($used -ge 0.8) { 'warning' }
                else { 'ok' }
    if ($Budget.warningLevel -ne $expected) { throw "Wrong warning level for $($Budget.name)." }
}

$assignments = Invoke-RestMethod -Uri "$BaseUrl/api/assignments"
$consultants = Invoke-RestMethod -Uri "$BaseUrl/api/consultants"
$seen = @{}
foreach ($assignment in $assignments) {
    # Unallocated entries count once here and never towards a course.
    Assert-ComeritBudget $assignment $assignment.timeEntries
    foreach ($entry in $assignment.timeEntries) {
        if ($seen.ContainsKey($entry.id)) { throw "Duplicate entry $($entry.id)." }
        $seen[$entry.id] = $true
        $person = @($consultants | Where-Object { $_.id -eq $entry.consultantId })
        if ($person.Count -ne 1 -or $person[0].name -ne $entry.consultantName) {
            throw "Unknown consultant for entry $($entry.id)."
        }
        if ($null -ne $entry.courseId -and $entry.courseId -notin $assignment.courses.id) {
            throw "Entry $($entry.id) references a course outside its assignment."
        }
    }
    foreach ($course in $assignment.courses) {
        $entries = @($assignment.timeEntries | Where-Object { $_.courseId -eq $course.id })
        Assert-ComeritBudget $course $entries
    }
}
Write-Output "PASS: Checked assignment and course balances, warnings and consultant links for $($seen.Count) time entries."

$page = Invoke-WebRequest -Uri $BaseUrl -UseBasicParsing
if ($page.StatusCode -ne 200 -or $page.Content -notmatch 'id="root"') {
    throw 'The React page HTML could not be retrieved.'
}
Write-Output 'PASS: The web server serves the React page HTML.'
Write-Output 'The check is complete. Also test the form manually in your browser.'
