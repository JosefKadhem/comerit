# Revised plan

[Project overview](01-plan.md) · [Original plan](08-original-plan.md) · [Course change](02-requirements.md#course-change)

## What changes

One school wants hours broken down by course. Under the original design, a
consultant teaching two courses within the same assignment in one week would
report a single total for that assignment. The school needs to see how those
hours were split.

The revised plan puts courses and allocation ahead of the time form. The prototype
can reuse its assignment overview, database connection and budget calculation.
The query must group hours by course as well as by assignment.

The [demo entries](03-assumptions.md#starting-data) let us test how hours recorded
under the original design would move to courses. Comerit still records hours in
a spreadsheet.

## Revised order of work

| Order | Work | Check before moving on |
|---|---|---|
| 1 | Introduce the course relationship (C1, C2). | Prepare two courses under one assignment and a third under a different assignment. |
| 2 | Allocate assignment entries to courses (C4). | Run the [migration checks](04-data-model.md#migration-checks) on a copy of the demo data. Resolve any differences before relying on totals. |
| 3 | Connect the time form to courses (K2, C1, C3). | Use one consultant and one week for both courses. Reload and check both entries. |
| 4 | Reuse the budget calculation at both levels (K1, K3, C2). | Bring one course to its limit while the other course and the assignment still have hours left. |
| 5 | Adapt monthly billing (K4, C5). | Check the selected month's figures by hand using the example below. |
| 6 | Review the delivery (T2–T4). | Check a new database and an existing volume, then update the [limitations](07-known-limitations.md). |

## How the risks change

The [original risks](08-original-plan.md#three-main-risks) still apply. The change
adds three ways the same figures could become unreliable.

| Risk | Likelihood | Impact | Response |
|---|---|---|---|
| 1. Existing hours are lost, copied or assigned to the wrong course. | High | High | Keep the original entry IDs and verify each allocation. An old entry contains no course information, so matching totals alone cannot prove the allocation is correct. |
| 2. A course overrun is hidden by the assignment balance. | Medium | High | Calculate the two levels independently. Test one exhausted course within an assignment that still has hours available. |
| 3. The monthly summary counts the same work twice. | Medium | High | Group each entry once and compare course subtotals with a separate sum of the original entries for that month. |

## Example for the billing check

The [weekly reporting test](../scripts/Test-WeeklyReporting.ps1) uses one
consultant working on two courses in the same week at SEK 1,000 per hour.

| Course | Hours | Billable amount |
|---|---:|---:|
| Programming | 6 | SEK 6,000 |
| Math | 4 | SEK 4,000 |
| **Assignment total** | **10** | **SEK 10,000** |

The assignment total summarises both courses. Adding that row to the two course
rows would wrongly bill the school for 20 hours.

## Work to be done

- [x] Link each time entry to a **course**. Determine the assignment through that course.
- [x] Allow multiple courses per assignment, each with its own agreed hours and budget in SEK.
- [x] Let a consultant report hours on multiple courses in the same week.
- [x] Transfer previously recorded hours to the correct courses without losing or duplicating any hours.
- [x] Show total hours and amounts in SEK for each assignment and each course in the monthly invoice summary.

### Verification checks

- [x] Run the [migration checks](04-data-model.md#migration-checks) on the demo entries.
- [x] Reload the page and verify that both weekly entries for the same consultant are still visible.
- [x] Check that a course can trigger a warning while the assignment is still within budget.
- [x] Use the [billing example](#example-for-the-billing-check) to check the course subtotals and assignment total for the selected month.
- [x] Test the course changes on a fresh database and a copy of the prototype database with demo entries.

### Results from the final checks

The [original plan](08-original-plan.md#goal-and-order-of-work) put weekly
reporting immediately after the assignment overview. The course requirement
made two tasks a prerequisite for that form. Each course needed an agreed
budget, and existing entries needed a way to keep their original assignment
until the correct course was known.

| What the check covered | Observed result |
|---|---|
| Preserve earlier hours (C4) | The four demo entries still totalled 107 hours and SEK 107,000. The [migration test](../scripts/Test-CourseMigration.ps1) also checked an entry without a known course. |
| Report hours on two courses (K2, C1, C3) | Both entries in the billing example remained after a reload. A duplicate submission was rejected. |
| Warn at either level (K1, K3, C2) | The first preview checked only the course. After the fix, entering 8 hours on a 10-hour assignment triggered a warning even when the course had 50 hours available. |
| Reconcile the month (K4, C5) | The example produced one assignment subtotal of 10 hours and SEK 10,000. In a separate [browser check](06-step-by-step.md#8-check-a-monthly-invoice-summary), December rose from 87 to 97 hours while November stayed at 20. |
