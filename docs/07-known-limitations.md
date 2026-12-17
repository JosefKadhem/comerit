# Known limitations

## Local prototype

Comerit still manages [assignments and billing manually](01-plan.md#customer-problem).
The prototype saves assignments, courses and weekly time entries locally.
It has no connection to Comerit's Word documents or spreadsheet.

| Area | Effect on the user |
|---|---|
| Assignment management | Users can create and view assignments. Editing, archiving and deleting assignments are unavailable. |
| Course allocation (C4) | For entries outside the [demo mapping](04-data-model.md#course-allocation), someone must identify the correct course. The interface allows this choice once. Until then, those hours count only towards the assignment. |
| Weekly reporting (K2, C1, C3) | Each consultant can submit one total per course and week. The interface cannot edit or delete a saved report or split it across multiple rates. |
| Consultant names | Entering an existing name reuses that consultant, ignoring case. Two people with the same name need distinct labels in this demo. |
| Monthly billing (K4, C5) | The summary reflects current entries. Adding reports can change a past month's figures. The app does not lock a billing period or issue invoices. Unallocated hours appear in the totals and block the print button until assigned. |

The IDs refer to the [requirements register](02-requirements.md).

## Limits of the figures

The overview cannot establish what Comerit owes a consultant or how profitable
an assignment is. See [time and money](03-assumptions.md#time-and-money).
VAT and payment status are also outside the calculation. Weekly totals alone
cannot show the exact hours worked on each side of a month boundary. The
[billing rule](03-assumptions.md#billing-month) assigns the week to Monday's month.

## Before real customer use

- There is no login or access control. Anyone who can reach the local app can add assignments, courses and consultants, report time and allocate earlier entries. Use fictional data only.
- The demo database credentials need to be replaced with managed secrets.
- Backup, restore and monitoring procedures have not been verified for production use.
