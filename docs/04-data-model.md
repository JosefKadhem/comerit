# Data model

## Prototype database

The [initial SQL migration](../database/migrations/001_initial.sql) creates three
tables for the new application. Each row in `time_entries` records work by one
consultant for one assignment in a particular week. The [demo script](../database/migrations/002_demo.sql)
supplies fictional entries for testing.

```mermaid
erDiagram
    assignments ||--o{ time_entries : has
    consultants ||--o{ time_entries : reports
    assignments {
        bigint id PK
        varchar name
        varchar customer_name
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
        bigint assignment_id FK
        bigint consultant_id FK
        date week_start
        bigint minutes
        bigint hourly_rate_ore
        bigint billable_amount_ore
        timestamptz created_at
    }
```

PostgreSQL requires `week_start` to be a Monday and generates `billable_amount_ore`
from the [entry's minutes and rate](03-assumptions.md#time-and-money).
The overview sums time entries when it reads an assignment. This avoids keeping
a second balance that could drift out of sync.

At startup the [migration runner](../backend/src/database.cpp) checks
`schema_migrations`. It applies each new SQL file in a transaction and records its
filename. A new migration will add courses to the prototype database while
preserving the entries already stored there.

## Proposed course model

```mermaid
erDiagram
    assignments ||--o{ courses : contains
    courses ||--o{ time_entries : has
    consultants ||--o{ time_entries : reports
    courses {
        bigint id PK
        bigint assignment_id FK
        varchar name
        bigint agreed_minutes
        bigint agreed_amount_ore
    }
```

In the target model, `time_entries.course_id` points to `courses.id`.
The course determines the assignment. A unique constraint on consultant and
week alone would reject valid work on a second course.

## Course allocation

The following steps describe the planned change from assignment-level entries
to course-level entries within the prototype. The [starting data](03-assumptions.md#starting-data)
stands in for hours already recorded before this change.

1. Add `courses` and a temporary nullable `time_entries.course_id`. Keep the old assignment reference during the transition. Require a course for new entries.
2. Show unallocated entries with their original assignment. Keep them in that assignment's consumption. Hold back the final invoice summary for an affected period until all relevant entries are allocated.
3. For each existing entry, select a course belonging to its original assignment. Validate the choice and update the row in a transaction. Never guess a course from the consultant or week.
4. Once every row passes the checks below, make `course_id` mandatory and remove the redundant assignment reference from `time_entries`.

## Migration checks

- Compare the original entry IDs and count before and after allocation.
- For each original ID, compare consultant, week, minutes, rate and billable amount. Check that the course belongs to the original assignment.
- Compare total minutes and billable amounts per assignment before and after the migration.
- Try a course from another assignment and confirm that the original entry remains unchanged.
- Repeat the migration and confirm that it creates no additional rows.
