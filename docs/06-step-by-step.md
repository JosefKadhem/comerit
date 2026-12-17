# From agreement to invoice summary

This walkthrough uses fictional data. Start in **Budget overview** to compare
reported hours with a school agreement, then check the monthly figures in
**Invoice summary**.
The [README](../README.md) contains the startup instructions and test commands.

## 1. Open the overview

[React](../frontend/src/App.jsx) requests the assignment list through
[`getAssignments`](../frontend/src/api.js). [Nginx](../frontend/nginx.conf)
forwards `GET /api/assignments` to the [C++ API](../backend/src/main.cpp).

The API returns each assignment with its courses and recorded time entries.
An assignment with no courses still appears. If it has no time entries, the
overview shows zero usage and the full agreed budget.

## 2. Read a balance

The API passes agreed and used amounts to
[`calculate_budget`](../backend/include/comerit/budget.hpp).
The function subtracts usage from the agreement and returns the percentages
and a status. React displays these values in an assignment card.

Expand **Courses** under Teaching Agreement 2026 at Example School 1.
In the original demo data, the two Algebra entries total 45 hours.
Dividing 45 by the course limit of 50 gives 90%, which triggers a warning.
Geometry adds another 20 hours. The assignment has used 65 of 200 hours
(32.5%), so it remains within budget under the [same rules](03-assumptions.md#warning-rules).

## 3. Save an assignment

Enter the assignment name, school, hours and SEK limit as they would appear in
a Word agreement. The form [converts the inputs](../frontend/src/format.js) before sending
`POST /api/assignments`. For example, 1.5 hours becomes 90 minutes and
SEK 250.50 becomes 25,050 öre.

The API checks the names and limits again because a request can reach the API
without going through the form. It passes the values separately from the SQL
statement using [query parameters](../backend/src/database.cpp).
PostgreSQL saves the row and the API returns the new assignment with HTTP 201.

## 4. Check what persisted

In the browser's Network tab, compare the ID in the POST response with the ID
in the following GET response. Reload the page and find that ID again.
The browser has fetched a fresh copy from the database.

## 5. Add a course

Under the new assignment, open **Courses**, select **+ Add course**, fill in the name, hours
and amount, then select **Save course**. The [form](../frontend/src/CourseSection.jsx)
sends the assignment ID, course name, agreed minutes and amount in öre to `POST /api/courses`.
Reload and compare the two balances. Creating a course sets its limits without
using any of the assignment's hours.

## 6. Trace an earlier entry

Expand **Time entries** under Teaching Agreement 2026 and compare the rows with the
[demo mapping](04-data-model.md#course-allocation). If an earlier entry has
no course, select the correct course from its original assignment and choose
**Allocate**. This sends
`POST /api/time-entries/{entryId}/allocate`. The assignment total should stay
the same because the hours were already included.

## 7. Report one consultant's time on two courses

This example adds two reports to the local database. The figures assume unchanged
sample data at Example School 1. Check each report before saving because the
prototype has no edit or delete option.

1. Under **Teaching Agreement 2026**, select **+ Report time**. Choose Anna Example and Algebra.
2. Select 16 December 2026 and enter 6 hours at SEK 1,000 per hour. Save the report.
3. Open the form again. Pick Anna Example and Geometry for the same week. Save 4 hours at the same rate.
4. Reload the page. Expand the three sections and compare the results.

| Section | Expected result |
|---|---|
| Time entries | Two new rows for the week starting Monday 14 December, worth SEK 6,000 and SEK 4,000. |
| Consultants | Anna Example has 55 hours in total. John Demo still has 20. |
| Courses | Algebra exceeds its limit with 51 of 50 hours. Geometry has used 24 of 150 hours. |

Both breakdowns add up to **75 hours**. The assignment has **125 hours and
SEK 125,000 remaining**. The app should reject a second Algebra report for
Anna that week and leave the totals unchanged.

The form gets the consultant list from `GET /api/consultants`. Users can also
enter a new name. Each `POST /api/time-entries` request includes `courseId`,
either `consultantId` or `consultantName`, the Monday in `weekStart`, `minutes`
and `hourlyRateOre`. The course determines which assignment receives the hours.

## 8. Check a monthly invoice summary

Open **Invoice summary**. **Billing month** starts at the current month on
your device. Select December 2026. The summary updates automatically.

| Assignment and course | Original demo hours | Hours after step 7 |
|---|---:|---:|
| Teaching Agreement 2026 · Algebra | 25 | 31 |
| Teaching Agreement 2026 · Geometry | 20 | 24 |
| **Example School 1 subtotal** | **45** | **55** |
| Autumn Term 2026 · World History | 42 | 42 |
| **Example School 2 subtotal** | **42** | **42** |
| **December total** | **87** | **97** |

At SEK 1,000 per hour, the two additional reports increase December's total
from SEK 87,000 to SEK 97,000. The course rows explain each subtotal. Add
only the two assignment subtotals to check the month.

Switch to November 2026. The 20 hours of Algebra for the week beginning
30 November appear there under the [Monday rule](03-assumptions.md#billing-month).
This explains why the first agreement shows 75 hours across all weeks after
step 7 and 55 hours in December.

Select **Print summary** to print or save the selected month as a PDF through
the browser. If **Unallocated** appears, return to **Budget overview** and
follow step 6. The print button stays disabled until all entries for the
selected month have a course.
