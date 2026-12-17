# Known limitations

## Local prototype

Comerit still manages [assignments and billing manually](01-plan.md#customer-problem).
The prototype saves assignment details entered in the form and shows balances
using fictional time entries. It has no connection to Comerit's Word documents
or spreadsheet.

| Area | Effect on the user |
|---|---|
| Assignment management | Users can create and view assignments. Editing, archiving and deleting assignments are unavailable. |
| Course allocation (C1, C2, C4) | Demo entries point directly to assignments. Course balances and the [proposed migration](04-data-model.md#course-allocation) are unavailable. |
| Weekly reporting (K2, C3) | Users cannot add consultant hours through the app. A new assignment therefore starts and stays at zero usage in the interface. |
| Monthly billing (K4, C5) | The overview shows all recorded time. It cannot produce a selected month's invoice summary. |

The IDs refer to the [requirements register](02-requirements.md).

## Limits of the figures

The overview cannot establish what Comerit owes a consultant or how profitable
an assignment is. See [time and money](03-assumptions.md#time-and-money).
VAT and payment status are also outside the calculation. Weekly totals alone
cannot show the exact hours worked on each side of a month boundary.

## Before real customer use

- There is no login or access control. Anyone who can reach the local app can view and create assignments. Use fictional data only.
- The demo database credentials need to be replaced with managed secrets.
- Backup, restore and monitoring procedures have not been verified for production use.
