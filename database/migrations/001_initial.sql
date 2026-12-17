-- Original requirements: time entries belong to assignments. Courses require a NEW migration.
CREATE TABLE assignments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(160) NOT NULL CHECK (length(trim(name)) > 0),
    customer_name VARCHAR(240) NOT NULL CHECK (length(trim(customer_name)) > 0),
    agreed_minutes BIGINT NOT NULL CHECK (agreed_minutes BETWEEN 1 AND 60000000),
    agreed_amount_ore BIGINT NOT NULL CHECK (agreed_amount_ore BETWEEN 1 AND 10000000000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE consultants (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(160) NOT NULL CHECK (length(trim(name)) > 0)
);

CREATE TABLE time_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    assignment_id BIGINT NOT NULL REFERENCES assignments(id),
    consultant_id BIGINT NOT NULL REFERENCES consultants(id),
    week_start DATE NOT NULL CHECK (EXTRACT(ISODOW FROM week_start) = 1),
    minutes BIGINT NOT NULL CHECK (minutes BETWEEN 1 AND 10080),
    hourly_rate_ore BIGINT NOT NULL CHECK (hourly_rate_ore BETWEEN 1 AND 10000000),
    -- Round positive amounts to the nearest SEK minor unit, half up, per time entry.
    billable_amount_ore BIGINT GENERATED ALWAYS AS ((minutes * hourly_rate_ore + 30) / 60) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX time_entries_assignment_idx ON time_entries(assignment_id);
