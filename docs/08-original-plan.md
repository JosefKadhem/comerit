# Original plan

[Project overview](01-plan.md) · [Requirements](02-requirements.md) · [Revised plan](09-revised-plan.md)

## Goal and order of work

Build a new application for Comerit's [manual workflow](01-plan.md#customer-problem).
Start by bringing the agreed limits from Word and the hours staff currently
record in a spreadsheet into one view. Staff should be able to check the balance
before booking more teaching hours and use the same figures for monthly billing.

| Order | Work | Why it comes here |
|---|---|---|
| 1 | Build an assignment form and overview backed by PostgreSQL (K1, T1, T2). | Staff need a place to enter the agreed limits from the school's contract. |
| 2 | Add a weekly time form (K2). | Recording hours against the assignment lets staff compare them with the agreed limits without checking a separate spreadsheet. |
| 3 | Check balances and warning behaviour using saved entries (K3, T3). | An early warning addresses the problem that prompted the project. |
| 4 | Group entries for billing (K4). | Staff can then use the monthly figures without compiling them by hand. |
| 5 | Verify the full flow and review the documentation (T2–T4). | A second person should be able to start the app and reproduce the results. |

## Three main risks

| Risk | Likelihood | Impact | How to reduce it |
|---|---|---|---|
| 1. An entry is saved twice. | Medium | High | Validate hours and guard against repeated submissions. Submit the same form twice in quick succession and check the stored total. |
| 2. A calculation hides an overrun. | Medium | High | Check a known amount by hand. Test the warning boundaries for time and money separately, including a rate that requires rounding. |
| 3. A week is billed twice or missed. | Medium | High | Use one [billing rule](03-assumptions.md#billing-month) throughout. Check adjacent months and the turn of the year. |

All three can affect a school's invoice. The first two can also give staff a
misleading balance while they are still scheduling hours.

## Work to be done

- [ ] Review the brief, start the app and trace one assignment from the browser to PostgreSQL.
- [ ] Save a consultant's hours for one assignment and week. Reload the page and check the entry.
- [ ] Check the remaining hours and SEK balance. Test each warning threshold separately.
- [ ] Prepare a monthly invoice summary and check that a week spanning two months is billed once.

See the [revised checklist](09-revised-plan.md#work-to-be-done) for the changes introduced by course reporting.

### Delivery checks

- [ ] Run the automated tests and check the full workflow from a fresh clone.
- [ ] Update the README, data model and known limitations to match the app.
- [ ] Write and review the reflection PDF.
- [ ] Rehearse and record the demo, then check the video and sound.
- [ ] Verify access to the repository and recording, resolve any upload issues and submit the materials.
