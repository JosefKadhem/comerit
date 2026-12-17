# Read only. Compare the summary with individual time entries, never budget totals.
param([string]$BaseUrl = 'http://localhost:5173')

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$endpoint = "$BaseUrl/api/invoice-summary"

function Assert-ComeritTotals($Row, $Entries, [string]$Label, [switch]$Course) {
    $minutes = 0L
    $amount = 0L
    $unallocated = 0
    foreach ($entry in $Entries) {
        $minutes += $entry.minutes
        $amount += $entry.billableAmountOre
        if ($null -eq $entry.courseId) { $unallocated++ }
    }
    if ($Row.entryCount -ne $Entries.Count -or $Row.minutes -ne $minutes -or
        $Row.billableAmountOre -ne $amount) {
        throw "$Label expected $($Entries.Count) entries, $minutes minutes and $amount ore."
    }
    if (-not $Course -and $Row.unallocatedCount -ne $unallocated) {
        throw "$Label expected $unallocated unallocated entries."
    }
}

foreach ($query in @('', '?month=', '?month=2026-1', '?month=2026-00', '?month=2026-13', '?month=2026-12-01')) {
    try {
        $null = Invoke-RestMethod -Uri "$endpoint$query" -TimeoutSec 10
    } catch {
        if ([int]$_.Exception.Response.StatusCode -eq 400) { continue }
        throw
    }
    throw "Expected HTTP 400 for $endpoint$query."
}
Write-Output 'PASS: Missing and invalid months rejected.'

$assignments = Invoke-RestMethod -Uri "$BaseUrl/api/assignments" -TimeoutSec 10
$entries = @($assignments | ForEach-Object { $_.timeEntries })
# The demo includes Monday 30 November. Include both sides of the year boundary
# and every other month represented in this database, plus a known empty month.
$usedMonths = @($entries | ForEach-Object { $_.weekStart.Substring(0, 7) })
$empty = [datetime]'2030-01-01'
while ($empty.ToString('yyyy-MM') -in $usedMonths) { $empty = $empty.AddMonths(1) }
$months = @('2026-11', '2026-12', '2027-01', $empty.ToString('yyyy-MM')) + $usedMonths

foreach ($month in ($months | Sort-Object -Unique)) {
    $summary = Invoke-RestMethod -Uri "${endpoint}?month=$month" -TimeoutSec 10
    if ($summary.month -ne $month -or $null -eq $summary.assignments) {
        throw "Expected a summary for $month with an assignments list."
    }
    $monthly = @($entries | Where-Object { $_.weekStart.StartsWith($month) })
    Assert-ComeritTotals $summary $monthly $month

    $expectedAssignments = 0
    foreach ($assignment in $assignments) {
        $rows = @($assignment.timeEntries | Where-Object { $_.weekStart.StartsWith($month) })
        if ($rows.Count -eq 0) { continue }
        $expectedAssignments++
        $match = @($summary.assignments | Where-Object { $_.id -eq $assignment.id })
        $label = "$month / assignment $($assignment.id)"
        if ($match.Count -ne 1 -or $match[0].name -ne $assignment.name -or
            $match[0].customerName -ne $assignment.customerName) {
            throw "$label is missing, repeated or incorrectly labelled."
        }
        $subtotal = $match[0]
        Assert-ComeritTotals $subtotal $rows $label

        # A null course ID groups earlier entries still awaiting allocation.
        $groups = @($rows | Group-Object courseId)
        if ($subtotal.courses.Count -ne $groups.Count) { throw "$label has the wrong number of courses." }
        foreach ($group in $groups) {
            $id = $group.Group[0].courseId
            $name = 'Unallocated'
            if ($null -ne $id) {
                $name = ($assignment.courses | Where-Object { $_.id -eq $id }).name
            }
            $course = @($subtotal.courses | Where-Object { $_.id -eq $id })
            if ($course.Count -ne 1 -or $course[0].name -ne $name) {
                throw "$label / $name is missing, repeated or incorrectly labelled."
            }
            Assert-ComeritTotals $course[0] $group.Group "$label / $name" -Course
        }
    }
    if ($summary.assignments.Count -ne $expectedAssignments) {
        throw "Expected $expectedAssignments assignments for $month."
    }
    Write-Output "PASS: $month matches $($monthly.Count) entries across $expectedAssignments assignments."
}
