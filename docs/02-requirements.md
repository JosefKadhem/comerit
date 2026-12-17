# Requirements and acceptance checks

These checks describe the intended application for Comerit's [manual workflow](01-plan.md#customer-problem).
The [original plan](08-original-plan.md) and [revised plan](09-revised-plan.md)
use the same IDs to show the order of work. See [known limitations](07-known-limitations.md)
for the current state of the prototype.

## Original brief

| ID | Customer need | Acceptance check |
|---|---|---|
| K1 | See each assignment and its agreed limits. | The overview shows the school, assignment, agreed hours and agreed amount in SEK, even when no time has been reported. |
| K2 | Record weekly hours for each consultant. | Save a consultant's hours for a chosen week, reload and confirm that the time is still there. Reject zero or negative hours. |
| K3 | See what has been used and get an early warning. | Compare used and remaining hours and SEK against both limits. A warning appears before either limit is reached. |
| K4 | Prepare an invoice summary for a selected month. | Changing the month changes the entries included. The summary shows the period, hours and amount for each assignment. |

## Course change

The change published on 7 December reflects one school's request for a breakdown
by course. The four workflows above remain in scope. C4 covers hours already
recorded against an assignment when course reporting is introduced.

| ID | Change | Acceptance check |
|---|---|---|
| C1 | Record time against a course. | A new entry requires a course. Its assignment follows from that course. |
| C2 | Allow several courses per assignment, each with its own limits. | Two courses under one assignment can have different agreed hours and SEK budgets. Usage is visible at both levels. |
| C3 | Allow the same consultant to work on several courses in one week. | Save two entries for the same consultant and week on different courses. Both remain visible and contribute once to their respective totals. |
| C4 | Allocate previously recorded hours to the correct course without loss or duplication. | Each entry in the original model can be traced to one course in its original assignment. The [migration checks](04-data-model.md#migration-checks) pass. |
| C5 | Break the monthly summary down by course and assignment. | For each assignment, the course subtotals add up to its hours and SEK total for the selected month. |

## Technical delivery

| ID | Delivery condition | Acceptance check |
|---|---|---|
| T1 | Start from an empty repository and use the programme stack. | The [technology choice](03-assumptions.md#technology-choice) explains the backend interpretation, React frontend and PostgreSQL database. |
| T2 | Make the application reproducible. | From a fresh clone, `docker compose up` starts the app without installing local development tools or preparing a database manually. |
| T3 | Automate checks of consumption against agreement limits. | The tests cover the remaining budget and warning boundaries independently for time and money. |
| T4 | Document the delivery. | The README, data model, assumptions and known limitations match the version being submitted. |


