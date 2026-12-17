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

This project develops a new application to help staff spot overruns while they
can still adjust bookings. In the local prototype, enter the school, assignment
name and agreed limits in hours and SEK. The overview shows usage and remaining
balances. It flags either limit at 80% and distinguishes a fully used budget
from an overrun.

Math and History use fictional time entries. Programming starts with its full
budget available. The SEK figures show the billable value of the recorded hours.
The prototype does not read Comerit's files or calculate subcontractor costs.

## Planned work

Staff should be able to record weekly hours by consultant and course, then use
those entries to prepare a monthly invoice summary. The
[revised plan](docs/09-revised-plan.md) explains how to preserve hours recorded
under the initial assignment model and show totals by course and assignment.
See [known limitations](docs/07-known-limitations.md) for what remains to be built.

## Run locally

Use Docker Compose with Linux containers. Docker Desktop includes the tools
needed to run the app. No local C++ compiler, Node.js or PostgreSQL installation
is required.

From the root of a fresh clone, where [compose.yaml](compose.yaml) is located, run

```sh
docker compose up
```

Open [http://localhost:5173](http://localhost:5173) once the services have started.
The first build may take a few minutes. The demo has no login, so use fictional
data only.

To rebuild after changing the source and run in the background, use
`docker compose up --build -d`.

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

Compare the overview with these figures from the [demo data](database/migrations/002_demo.sql)
and [sample assignments](database/migrations/004_demo_subjects.sql).

| Assignment | School | Agreed hours | Used hours | Remaining hours | Remaining amount | Expected status |
|---|---|---:|---:|---:|---:|---|
| Math | Example School 1 | 200 | 65 | 135 | SEK 135,000 | Within budget |
| History | Example School 2 | 50 | 42 | 8 | SEK 8,000 | Approaching budget |
| Programming | Example School 3 | 100 | 0 | 100 | SEK 100,000 | Within budget |

History has used 42 of 50 hours, or 84%, so the warning should be visible.

To check that the form saves data, create a fictional assignment with 100 hours
and SEK 100,000. Reload the page. The new assignment should still appear with
the full budget available. The [application walkthrough](docs/06-step-by-step.md)
shows how to follow the request from the browser to the database.

## Automated checks

Run the following commands from the repository root.

### Running application

The [PowerShell script](scripts/Test-App.ps1) checks the database connection,
demo totals, warning status and page HTML without changing any data. It does
not interact with the form.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Test-App.ps1
```

The execution policy flag applies only to this PowerShell process.

### Backend

The backend image build runs [nine C++ budget cases](backend/tests/budget_tests.cpp)
through CTest. To see the individual results, run

```sh
docker build --target build -f backend/Dockerfile -t comerit-backend-tests .
docker run --rm comerit-backend-tests ctest --test-dir /build -V
```

### Frontend

The [five conversion tests](frontend/src/format.test.js) check hours, SEK amounts
and invalid input. They run separately from the frontend build. To run them
with Docker, use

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
| [React interface](frontend/src/App.jsx) | Display assignments, collect form input and show feedback. |
| [C++ API](backend/src/main.cpp) | Validate requests, aggregate time entries and return assignment data. |
| [Budget rules](backend/include/comerit/budget.hpp) | Calculate balances and warnings using integer minutes and öre. |
| [Database access](backend/src/database.cpp) | Run parameterised queries and apply new SQL migrations at startup. |
| [SQL migrations](database/migrations) | Define the schema and load the fictional data. Add a new migration for changes to existing databases. |

## Project documentation

The [project overview](docs/01-plan.md) links to the [requirements](docs/02-requirements.md),
[assumptions](docs/03-assumptions.md) and [data model](docs/04-data-model.md).
The [original plan](docs/08-original-plan.md) and [revised plan](docs/09-revised-plan.md)
compare the two briefs available at setup and explain why course allocation
comes before the new time form.

## Technical references

- [cpp-httplib](https://github.com/yhirose/cpp-httplib)
- [PostgreSQL libpq and parameterised queries](https://www.postgresql.org/docs/17/libpq-exec.html)
- [Docker Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/)
