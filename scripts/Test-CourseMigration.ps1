# Run against the local Compose database. All test objects and rows are rolled back.
$ErrorActionPreference = 'Stop'
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$root = Split-Path -Parent $PSScriptRoot
$schema = 'course_test_' + [guid]::NewGuid().ToString('N')

function Read-ComeritMigration([string]$name) {
    Get-Content -LiteralPath (Join-Path $root "database/migrations/$name") -Raw -Encoding UTF8
}

$sql = @(
    "BEGIN; CREATE SCHEMA $schema; SET LOCAL search_path TO $schema;"
    Read-ComeritMigration '001_initial.sql'
    Read-ComeritMigration '002_demo.sql'
    Read-ComeritMigration '003_translate_demo_labels.sql'
    Read-ComeritMigration '004_demo_subjects.sql'
    @'
-- An extra assignment with the same name must not receive the demo courses.
INSERT INTO assignments (name, customer_name, agreed_minutes, agreed_amount_ore)
VALUES ('History', 'Another school', 7500, 10000000);

-- Even the same consultant, assignment and week cannot determine the course.
INSERT INTO time_entries (assignment_id, consultant_id, week_start, minutes, hourly_rate_ore)
VALUES (1, 1, '2026-12-07', 45, 99875);
CREATE TEMP TABLE original_entries AS SELECT * FROM time_entries;
'@
    Read-ComeritMigration '005_courses.sql'
    @'
DO $test$
DECLARE
    algebra BIGINT;
    geometry BIGINT;
    history BIGINT;
BEGIN
    SELECT id INTO STRICT algebra FROM courses WHERE assignment_id = 1 AND name = 'Algebra'
        AND agreed_minutes = 3000 AND agreed_amount_ore = 5000000;
    SELECT id INTO STRICT geometry FROM courses WHERE assignment_id = 1 AND name = 'Geometry'
        AND agreed_minutes = 9000 AND agreed_amount_ore = 15000000;
    SELECT id INTO STRICT history FROM courses WHERE assignment_id = 2 AND name = 'World History'
        AND agreed_minutes = 3000 AND agreed_amount_ore = 5000000;

    IF (SELECT count(*) FROM courses) <> 3 OR NOT EXISTS (
        SELECT 1 FROM assignments WHERE id = 4 AND customer_name = 'Another school'
    ) THEN
        RAISE EXCEPTION 'Unexpected changes to user assignments or course count';
    END IF;

    -- Identical rows and count also prove that totals per assignment are unchanged.
    IF (SELECT count(*) FROM assignment_time_entries) <> 5 OR EXISTS (
        SELECT * FROM original_entries
        EXCEPT ALL
        SELECT id, assignment_id, consultant_id, week_start, minutes, hourly_rate_ore,
               billable_amount_ore, created_at FROM assignment_time_entries
    ) THEN
        RAISE EXCEPTION 'An original entry changed, disappeared or was duplicated';
    END IF;

    IF (SELECT array_agg(course_id ORDER BY id) FROM time_entries)
        IS DISTINCT FROM ARRAY[algebra, algebra, geometry, history, NULL::BIGINT] THEN
        RAISE EXCEPTION 'Incorrect course mapping or missing unresolved entry';
    END IF;

    BEGIN
        INSERT INTO time_entries (legacy_assignment_id, consultant_id, week_start, minutes, hourly_rate_ore)
        VALUES (1, 1, '2026-12-14', 60, 100000);
        RAISE EXCEPTION 'A new entry without a course was accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    BEGIN
        UPDATE time_entries SET course_id = history, legacy_assignment_id = NULL WHERE id = 5;
        RAISE EXCEPTION 'A course from another assignment was accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    UPDATE time_entries SET course_id = geometry, legacy_assignment_id = NULL WHERE id = 5;
    IF NOT EXISTS (
        SELECT 1 FROM assignment_time_entries WHERE id = 5 AND assignment_id = 1
            AND course_id = geometry AND minutes = 45 AND hourly_rate_ore = 99875
    ) THEN
        RAISE EXCEPTION 'Manual allocation failed';
    END IF;

    BEGIN
        UPDATE time_entries SET course_id = algebra WHERE id = 5;
        RAISE EXCEPTION 'A second allocation was accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    INSERT INTO time_entries (course_id, consultant_id, week_start, minutes, hourly_rate_ore)
    VALUES (algebra, 1, '2026-12-14', 60, 100000), (geometry, 1, '2026-12-14', 90, 100000);
    IF NOT (SELECT count(DISTINCT course_id) = 2 AND sum(minutes) = 150
                   AND sum(billable_amount_ore) = 250000
            FROM assignment_time_entries
            WHERE assignment_id = 1 AND consultant_id = 1 AND week_start = '2026-12-14') THEN
        RAISE EXCEPTION 'Incorrect weekly total for one consultant on two courses';
    END IF;
END;
$test$;
ROLLBACK;
'@
)

$sql -join [Environment]::NewLine | docker compose -f (Join-Path $root 'compose.yaml') exec -T db psql -X -q -U comerit -d comerit -v ON_ERROR_STOP=1
if ($LASTEXITCODE -ne 0) { throw 'Course migration checks failed.' }
Write-Output 'PASS: Course budgets, preserved entries, allocation rules and weekly totals. Test data rolled back.'
