# Assumptions and decisions

These are project choices where the [brief](02-requirements.md) leaves details open.

## Starting data

The prototype uses fictional assignments and consultant hours. Staff would enter
the agreed limits from a school's Word document into the form. The brief does
not specify a file format for importing historical records, so the plan assumes
manual entry of agreement details and weekly hours.

The original time entries contain no course information. The course names,
limits and [mapping of the four demo entries](04-data-model.md#course-allocation)
are fictional examples chosen to illustrate the change. Other entries require
an explicit choice because a consultant can teach several courses in one week.

## Technology choice

The brief says to use the programme's stack and also names Java or .NET for the
backend. The chosen backend is C++ because this is a C/C++ programme. This is my
interpretation. React and PostgreSQL match the named
frontend and database.

## Weekly reporting

- Each report covers one consultant's total for one course in a Monday–Sunday week. Picking any day in that week selects the same Monday.
- A second report for the same consultant, course and week is rejected to prevent double counting. The consultant can report other courses in the same week.
- Hours are entered in quarter-hour increments. Across all courses and assignments, a consultant cannot report more than the 168 hours in a week.
- The form starts at SEK 1,000 per hour to match the demo data. The billable rate can range from SEK 0.01 to SEK 100,000 per hour.
- The prototype reuses a consultant when an entered name matches an existing one, ignoring case. This assumes distinct names in the demo.

## Time and money

- **Time.** Store whole minutes so that adding short entries does not introduce floating-point errors.
- **Money.** Store amounts in öre, with 100 öre to one SEK. The suffix `_ore` identifies those fields in the database.
- **Value used.** Compare billable value with the school's agreement. A consultant's purchase price may differ from the rate billed to the school. The overview therefore cannot measure profit.
- **Rates.** Keep the hourly rate on the entry so a later price change leaves earlier amounts intact.
- **Rounding.** Round each entry to the nearest öre, with half an öre rounded up. For positive values, the calculation uses integer division of `(minutes * hourly_rate_ore + 30) / 60`. Add the rounded entries so totals match the individual amounts.

## Warning rules

The chosen warning point leaves one fifth of the allowance for staff to act.
Check hours and money separately and display the more serious of the two results.

| Share used | Status |
|---|---|
| Below 80% | Within budget |
| At least 80% and below 100% | Approaching budget |
| Exactly 100% | Budget reached |
| Above 100% | Budget exceeded |

The form previews the effect of a report on both the course and assignment
before saving. It accepts work that exceeds the budget. The negative balance
stays visible so staff can see the full extent of the overrun.

## Billing month

The brief asks for weekly reports and monthly billing without specifying how to
split weeks across months. The app assigns all hours and their billable amount
to the month containing the Monday. For example, the week from 30 November
to 6 December 2026 counts in November.

This keeps every entry in exactly one month. An exact split would require daily
hours or an agreed way to divide a weekly total. The summary includes all
reported work, even if a course or assignment has exceeded its budget.

## Course budgets

Each course has its own limits. Their sum can differ from the assignment limits
because the school agreement remains the overall budget. Adding a course uses
no hours. Only recorded work counts towards usage. The same warning rules apply
at both levels, so one course can run out of hours while the assignment still
has time left.
