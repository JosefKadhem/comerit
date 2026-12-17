# Data model

## Prototype database

The [initial model](../database/migrations/001_initial.sql) linked each time entry
directly to an assignment. The [course migration](../database/migrations/005_courses.sql)
adds one level. Each new database entry identifies the consultant and course,
and the course identifies the assignment.

```mermaid
erDiagram
    assignments ||--o{ courses : contains
    courses |o--o{ time_entries : receives
    assignments |o--o{ time_entries : "pending allocation only"
    consultants ||--o{ time_entries : reports
    assignments {
        bigint id PK
        varchar name
        varchar customer_name
        bigint agreed_minutes
        bigint agreed_amount_ore
        timestamptz created_at
    }
    courses {
        bigint id PK
        bigint assignment_id FK
        varchar name
        bigint agreed_minutes
        bigint agreed_amount_ore
        timestamptz created_at
    }
    consultants {
        bigint id PK
        varchar name
    }
    time_entries {
        bigint id PK
        bigint course_id FK
        bigint legacy_assignment_id FK
        bigint consultant_id FK
        date week_start
        bigint minutes
        bigint hourly_rate_ore
        bigint billable_amount_ore
        timestamptz created_at
    }
```

Each assignment can have several courses with [independent limits](03-assumptions.md#course-budgets).
Course names are unique within an assignment, ignoring case. A consultant can
have entries for different courses in the same week.

Each time entry uses exactly one of these two references.

| Entry | `course_id` | `legacy_assignment_id` | Where the hours count |
|---|---|---|---|
| New or allocated | Course ID | `NULL` | The course and its parent assignment |
| Earlier entry awaiting allocation | `NULL` | Original assignment ID | The original assignment only |

PostgreSQL requires a course on new entries and a Monday for `week_start`.
It calculates `billable_amount_ore` from the [entry's minutes and rate](03-assumptions.md#time-and-money).
The `assignment_time_entries` view finds the parent assignment through the
course, falling back to the original assignment for unallocated entries. The
overview sums the rows in this view once per assignment.

At startup the [migration runner](../backend/src/database.cpp) checks
`schema_migrations`. It applies each new SQL file in a transaction and records its
filename. Restarting the backend skips migrations already recorded there.

## Weekly time entries

The [weekly reporting migration](../database/migrations/006_weekly_reporting.sql)
renames the three demo assignments to distinguish agreements from subjects.
It adds Programming at Example School 3 if that assignment has no courses yet.
The four original entries still total 107 hours.

A report links a consultant to a course through `time_entries`. An index on
`consultant_id`, `week_start` and `course_id` helps the API find earlier reports.
The API locks the consultant's row while checking for a duplicate report and
verifying the [weekly limit](03-assumptions.md#weekly-reporting). Simultaneous
submissions for that consultant wait their turn.
Consultant totals on each card group that assignment's entries by consultant ID.
They do not consume additional budget.

## Monthly invoice summary

`GET /api/invoice-summary?month=2026-12` reads entries with a `week_start`
on or after 1 December 2026 and before 1 January 2027, following the
[Monday rule](03-assumptions.md#billing-month). The summary uses the existing
entries and has no separate invoice table.

The API groups minutes and stored `billable_amount_ore` by assignment ID and
course ID. Each course contributes once to the assignment total and each
assignment once to the monthly total. Groups without entries are omitted.
An earlier entry with a missing course appears under **Unallocated** within
its original assignment. Choosing a course changes the breakdown and preserves
the assignment and month totals.

## Course allocation

The original records could not identify a course. The migration uses an explicit
example mapping for the [four fictional entries](../database/migrations/002_demo.sql).

| Assignment at migration 005 | Original entry IDs | Course | Recorded hours | Agreed hours | Agreed amount |
|---|---|---|---:|---:|---:|
| Math | 1 and 2 | Algebra | 20 + 25 | 50 | SEK 50,000 |
| Math | 3 | Geometry | 20 | 150 | SEK 150,000 |
| History | 4 | World History | 42 | 50 | SEK 50,000 |

The migration checks the original assignment, consultant, week, minutes and
rate as well as each entry ID. Other entries remain under their original
assignment until a user selects one of its courses. Allocation sets `course_id`
and clears `legacy_assignment_id` on the same row. A database trigger rejects
allocation to a different assignment or a second course.

## Migration checks

Before committing, the migration compares a temporary snapshot with the new
view, matching by entry ID. A missing, extra or changed row causes a rollback.
The [migration test](../scripts/Test-CourseMigration.ps1) and the following
checks cover this transition.

- Compare the original entry IDs and count before and after allocation.
- For each original ID, compare consultant, week, minutes, rate and billable amount. Check that the course belongs to the original assignment.
- Compare total minutes and billable amounts per assignment before and after the migration.
- Try a course from another assignment and confirm that the original entry remains unchanged.
- Restart the backend and confirm that the migration runner creates no additional rows.

## After all entries have been allocated

Once every earlier entry has a course, a later migration could make `course_id`
mandatory for all rows and remove `legacy_assignment_id`.
