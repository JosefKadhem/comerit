# Comerit – assignment budgets

## How Comerit works today

Comerit AB agrees on a set number of teaching hours with each school and hires
subcontractors by the hour or week. Comerit has no dedicated application for
tracking these assignments. Staff keep agreements in Word, record hours in a
spreadsheet and prepare invoice summaries by hand every month.

Staff only see how much of an agreement they have used once the assignment ends.
Twice in the past year, a subcontractor's invoice was the first sign that Comerit
had bought more hours than it had sold.

## What the prototype shows

In **Budget overview**, each card shows one school's agreement and the budget
shared by the consultants working on it. Expand **Courses** to see each course's limits, **Consultants**
to see who worked on the assignment and **Time entries** to check individual
weekly reports.

Use **+ Report time** to record a consultant's hours on a course for a week.
The overview updates the course and assignment balances. It flags either hours
or SEK at 80% and distinguishes a fully used budget from an overrun.

The [course migration](database/migrations/005_courses.sql) preserves previously
recorded hours. If a course is unknown, the entry stays visible under its
original assignment until someone selects the correct course.

In **Invoice summary**, choose a **Billing month** to see hours and billable SEK
by course, assignment and month. **Print summary** opens the browser's print
dialog, where you can print or save a PDF. If any entries still need a course,
allocate them in **Budget overview** before printing.

The prototype does not read Comerit's files, calculate subcontractor costs or
send invoices. See [known limitations](docs/07-known-limitations.md).

## Run locally

Use Docker Compose with Linux containers. Docker Desktop includes the tools
needed to run the app. No local C++ compiler, Node.js or PostgreSQL installation
is required.

To start from a fresh clone, run

```sh
git clone https://github.com/JosefKadhem/comerit.git
cd comerit
docker compose up
```

If you already have the project, run the last command from the directory
containing [compose.yaml](compose.yaml).

Open [http://localhost:5173](http://localhost:5173) once the services have started.
The first build may take a few minutes. The demo has no login, so use fictional
data only.

To update an existing installation, run `docker compose up --build -d`.
The backend applies pending migrations at startup using the same database volume.

### Check the connection

Open [the health endpoint](http://localhost:5173/api/health) in your browser or
run these commands in a second PowerShell terminal from the project root.

```powershell
docker compose ps
Invoke-RestMethod http://localhost:5173/api/health
```

The response should include `status: ok` and `database: connected`. If the check
fails, inspect the backend output with `docker compose logs --tail=80 backend`.

### Stop and restart

Run `docker compose down` to stop the services. Run `docker compose up -d` to
start them again. PostgreSQL keeps the data in the `comerit_comerit_data` volume.

**Avoid `docker compose down -v` if you want to keep your data.** The `-v` flag
removes the database volume.

## Check the demo

Before recording new hours, compare the [demo data](database/migrations/002_demo.sql)
and [current assignment names](database/migrations/006_weekly_reporting.sql) with the overview.

| Assignment | School | Agreed hours | Used hours | Remaining hours | Remaining amount | Expected status |
|---|---|---:|---:|---:|---:|---|
| Teaching Agreement 2026 | Example School 1 | 200 | 65 | 135 | SEK 135,000 | Within budget |
| Autumn Term 2026 | Example School 2 | 50 | 42 | 8 | SEK 8,000 | Approaching budget |
| Spring Term 2027 | Example School 3 | 100 | 0 | 100 | SEK 100,000 | Within budget |

At Example School 1, Algebra has used 45 of 50 hours (90%) and Geometry has used
20 of 150 hours. Algebra should show a warning even though the agreement has used
only 65 of 200 hours (32.5%). The same 65 hours appear under **Consultants** as
45 hours for Anna Example and 20 for John Demo. These are two views of the same work.

In **Invoice summary**, select December 2026. Example School 1 accounts for
45 hours and Example School 2 for 42 hours, giving **87 hours and SEK 87,000**.
Switch to November 2026 to see the other 20 hours. The [billing rule](docs/03-assumptions.md#billing-month)
counts the week beginning 30 November only in November.

To check that the form saves data, create a fictional assignment with 100 hours
and SEK 100,000. Add a course with 30 hours and SEK 30,000, then reload the page.
The course should still appear, and the assignment should still have its full
100 hours available. The [application walkthrough](docs/06-step-by-step.md)
also shows how to report hours on two courses in the same week and check the totals.

## Automated checks

Run the following commands from the repository root.

### Running application

The [PowerShell script](scripts/Test-App.ps1) checks the database connection,
the consistency of the current totals and the page HTML without changing any
data. It does not interact with the form.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Test-App.ps1
```

The execution policy flag applies only to this PowerShell process.

### Monthly invoice summary

The [read-only check](scripts/Test-InvoiceSummary.ps1) compares the selected
months' course, assignment and overall totals with the saved time entries.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Test-InvoiceSummary.ps1
```

### Weekly reporting

The [weekly reporting test](scripts/Test-WeeklyReporting.ps1) **writes test data**.
Run it only against a disposable copy of the API and database. Pass the copy's
local URL with `-BaseUrl`, replacing `<port>` with its published port.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Test-WeeklyReporting.ps1 -BaseUrl "http://127.0.0.1:<port>"
```

### Course migration

The [migration check](scripts/Test-CourseMigration.ps1) uses an isolated schema
in the running PostgreSQL service. It checks the demo mapping, preservation of
unallocated hours and one consultant working on two courses in the same week.
It rolls back the transaction when finished.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Test-CourseMigration.ps1
```

### Backend

The backend image build runs [C++ budget tests](backend/tests/budget_tests.cpp)
through CTest. To see the individual results, run

```sh
docker build --target build -f backend/Dockerfile -t comerit-backend-tests .
docker run --rm comerit-backend-tests ctest --test-dir /build -V
```

### Frontend

The [conversion tests](frontend/src/format.test.js) check hours, SEK amounts
and invalid input. The [weekly tests](frontend/src/weekly.test.js) cover date
boundaries, rounding and totals per consultant. Run both with Docker using

```sh
docker build --target build -t comerit-frontend-tests ./frontend
docker run --rm comerit-frontend-tests npm test
```

Alternatively, with Node.js and npm installed, run `npm ci`, `npm test` and
`npm run build` from the `frontend` directory.

## How it works

Nginx serves the React app on port 5173 and forwards `/api` requests to the C++
backend. The API reads and writes PostgreSQL data and returns JSON. The web
and API ports (5173 and 8080) bind to `127.0.0.1`. PostgreSQL has no published
host port.

| Source | Responsibility |
|---|---|
| [React interface](frontend/src/App.jsx) | Show assignment budgets, collect weekly reports and display a printable monthly summary. |
| [C++ API](backend/src/main.cpp) | Validate and save weekly time entries and calculate balances. |
| [Invoice summary](backend/src/invoice_summary.cpp) | Group the selected month's entries by course and assignment and calculate totals. |
| [Budget rules](backend/include/comerit/budget.hpp) | Calculate balances and warnings using integer minutes and öre. |
| [Database access](backend/src/database.cpp) | Run parameterised queries and apply new SQL migrations at startup. |
| [SQL migrations](database/migrations) | Define the schema and load the fictional data. Add a new migration for changes to existing databases. |

## Project documentation

The [project overview](docs/01-plan.md) links to the [requirements](docs/02-requirements.md),
[assumptions](docs/03-assumptions.md) and [data model](docs/04-data-model.md).
The [original plan](docs/08-original-plan.md) and [revised plan](docs/09-revised-plan.md)
compare the two briefs and explain why course allocation comes before weekly reporting.

## Technical references

- [cpp-httplib](https://github.com/yhirose/cpp-httplib)
- [PostgreSQL libpq and parameterised queries](https://www.postgresql.org/docs/17/libpq-exec.html)
- [Docker Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/)
