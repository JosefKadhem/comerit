# Assumptions and decisions

These are project choices where the [brief](02-requirements.md) leaves details open.

## Starting data

The prototype uses fictional assignments and consultant hours. Staff would enter
the agreed limits from a school's Word document into the form. The brief does
not specify a file format for importing historical records, so the plan assumes
manual entry of agreement details and weekly hours.

For the course change, the demo entries represent hours already recorded against
assignments in the first version of the new application.

## Technology choice

The brief says to use the programme's stack and also names Java or .NET for the
backend. The chosen backend is C++ because this is a C/C++ programme. This is my
interpretation. React and PostgreSQL match the named
frontend and database.

## Time and money

- **Time.** Store whole minutes so that adding short entries does not introduce floating-point errors.
- **Money.** Store amounts in öre, with 100 öre to one SEK. The suffix `_ore` identifies those fields in the database.
- **Value used.** Compare billable value with the school's agreement. A consultant's purchase price may differ from the rate billed to the school. The overview therefore cannot measure profit.
- **Rates.** Keep the hourly rate on the entry so a later price change leaves earlier amounts intact.
- **Rounding.** Round each entry to the nearest öre, with half an öre rounded up. For positive values, the calculation uses integer division of `(minutes * hourly_rate_ore + 30) / 60`. Add the rounded entries so totals match the individual amounts.

## Warning rules

The proposed warning point leaves one fifth of the allowance for staff to act.
Check hours and money separately and display the more serious of the two results.

| Share used | Status |
|---|---|
| Below 80% | Within budget |
| At least 80% and below 100% | Approaching budget |
| Exactly 100% | Budget reached |
| Above 100% | Budget exceeded |

Keep a negative balance visible after an overrun. The planned time form should
still accept actual work so that the overview reflects what was delivered.

## Billing month

Use Monday to identify a reporting week. For monthly billing, the proposed rule
assigns all hours to the month containing that Monday. For example, a week starting
on 30 November belongs to November even if most days fall in December.

This gives each weekly entry one billing month. Splitting it precisely would require
daily hours or an agreed way to divide the week.

## Course budgets

In the proposed model, the assignment keeps its own agreed limits. Adding a course
does not increase the school's overall agreement. Apply the same warning rules to
each course and to the assignment as a whole. A course can run out of hours while
the assignment still has time left.

The [data model](04-data-model.md#course-allocation) explains how to handle older
entries when the correct course is unknown.
