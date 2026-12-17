# Comerit project plan

## Customer problem

Comerit AB sells teaching assignments to schools for an agreed number of hours.
It hires consultants by the hour or week to teach those classes. Staff have no
dedicated application to track the work.

| Task | How staff handle it today |
|---|---|
| Agree on an assignment with a school | Keep the agreement in a Word document. |
| Track consultant hours | Record the hours in a spreadsheet. |
| Prepare monthly billing | Compile the figures for each school's invoice by hand. |

Staff only see how much of the agreement they have used when the assignment ends.
Twice in the past year, a consultant's invoice revealed that Comerit had bought
more hours than it had sold. By then it was too late to adjust the bookings.

## Goal for the new application

Before booking more teaching hours, staff should be able to compare reported time
with the school's agreement, see what remains in hours and SEK and get an early
warning. At month end, the same time entries should supply the figures for billing.

## Two versions of the plan

1. [Original plan](08-original-plan.md) sets out the work for the original brief, where the assignment is the unit of reporting.
2. [Revised plan](09-revised-plan.md) explains how the course change affects priorities and risks.

Both plans describe the new application. The course change affects how it should
record and group hours.

## Scope

The priority is to track time against agreements and prepare monthly invoice summaries.
Sending invoices, collecting payments and connecting to accounting software are outside
the brief. The demo runs locally with fictional data, so public hosting and user accounts
are outside this delivery.

## Where to find each topic

| Document | What it covers |
|---|---|
| [Requirements](02-requirements.md) | Customer requirements, acceptance checks and technical delivery |
| [Assumptions](03-assumptions.md) | Business rules and technical choices where the brief leaves room for interpretation |
| [Data model](04-data-model.md) | Database structure, course allocation and migration checks |
| [Application walkthrough](06-step-by-step.md) | How an assignment moves between the browser, API and database |
| [Known limitations](07-known-limitations.md) | Gaps in the current version and their effect on users |

For setup and test commands, see the [project README](../README.md).
