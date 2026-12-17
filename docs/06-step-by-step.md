# How the assignment overview works

This walkthrough uses the local prototype and fictional data. It shows how staff
could compare the hours in a school agreement with the hours consultants report.
The [README](../README.md) contains the startup instructions and test commands.

## 1. Open the overview

[React](../frontend/src/App.jsx) requests the assignment list through
[`getAssignments`](../frontend/src/api.js). [Nginx](../frontend/nginx.conf)
forwards `GET /api/assignments` to the [C++ API](../backend/src/main.cpp).

The API joins each assignment to its time entries in PostgreSQL. A `LEFT JOIN`
keeps a new assignment visible even when it has no entries. `COALESCE` supplies
zero for the empty totals.

## 2. Read a balance

The API passes agreed and used amounts to
[`calculate_budget`](../backend/include/comerit/budget.hpp).
The function subtracts usage from the agreement and returns the percentages
and a status. React displays these values in an assignment card.

For example, History at Example School 2 has 50 agreed hours and 42 used.
That leaves 8 hours. Dividing 42 by 50 gives 84%, which explains the warning
under the [budget rules](03-assumptions.md#warning-rules).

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
