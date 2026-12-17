-- The migration runner wraps this file and its schema_migrations record in one transaction.
CREATE TABLE courses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    assignment_id BIGINT NOT NULL REFERENCES assignments(id),
    name VARCHAR(160) NOT NULL CHECK (length(trim(name)) > 0),
    agreed_minutes BIGINT NOT NULL CHECK (agreed_minutes BETWEEN 1 AND 60000000),
    agreed_amount_ore BIGINT NOT NULL CHECK (agreed_amount_ore BETWEEN 1 AND 10000000000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX courses_assignment_name_idx ON courses(assignment_id, lower(trim(name)));

-- An entry has one owner. Only unresolved historical rows retain the old reference.
ALTER TABLE time_entries RENAME COLUMN assignment_id TO legacy_assignment_id;
ALTER TABLE time_entries
    ALTER COLUMN legacy_assignment_id DROP NOT NULL,
    ADD COLUMN course_id BIGINT REFERENCES courses(id),
    ADD CONSTRAINT time_entry_one_owner CHECK (num_nonnulls(course_id, legacy_assignment_id) = 1);
ALTER INDEX time_entries_assignment_idx RENAME TO time_entries_legacy_assignment_idx;
CREATE INDEX time_entries_course_idx ON time_entries(course_id);

-- Keep a snapshot for the final consistency check, including the original assignment.
CREATE TEMP TABLE before_course_migration ON COMMIT DROP AS
SELECT id, legacy_assignment_id AS assignment_id, consultant_id, week_start,
       minutes, hourly_rate_ore, billable_amount_ore, created_at
FROM time_entries;

-- These are explicit course budgets for the fictional assignments from 002 and 004.
INSERT INTO courses (assignment_id, name, agreed_minutes, agreed_amount_ore)
SELECT a.id, demo.course_name, demo.minutes, demo.amount_ore
FROM (VALUES
    (1, 'Math', 'Example School 1', 'Algebra', 3000, 5000000),
    (1, 'Math', 'Example School 1', 'Geometry', 9000, 15000000),
    (2, 'History', 'Example School 2', 'World History', 3000, 5000000)
) AS demo(assignment_id, subject, school, course_name, minutes, amount_ore)
JOIN assignments a ON a.id = demo.assignment_id
                  AND a.name = demo.subject AND a.customer_name = demo.school;

-- Only the original demo rows have an explicit mapping. Never infer a course from a week.
UPDATE time_entries t
SET course_id = c.id, legacy_assignment_id = NULL
FROM (VALUES
    (1, 1, 1, DATE '2026-11-30', 1200, 100000, 'Algebra'),
    (2, 1, 1, DATE '2026-12-07', 1500, 100000, 'Algebra'),
    (3, 1, 2, DATE '2026-12-07', 1200, 100000, 'Geometry'),
    (4, 2, 2, DATE '2026-12-07', 2520, 100000, 'World History')
) AS demo(entry_id, assignment_id, consultant_id, week_start, minutes, rate, course_name)
JOIN courses c ON c.assignment_id = demo.assignment_id AND c.name = demo.course_name
WHERE t.id = demo.entry_id AND t.legacy_assignment_id = demo.assignment_id
  AND t.consultant_id = demo.consultant_id AND t.week_start = demo.week_start
  AND t.minutes = demo.minutes AND t.hourly_rate_ore = demo.rate;

-- All new rows need a course. An old entry can be allocated once, within its original assignment.
CREATE FUNCTION check_time_entry_course() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.course_id IS NULL THEN
        RAISE EXCEPTION 'A course is required for a time entry' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF OLD.course_id IS NOT NULL AND NEW.course_id <> OLD.course_id THEN
            RAISE EXCEPTION 'Entry already allocated' USING ERRCODE = '23514';
        END IF;
        IF OLD.legacy_assignment_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM courses WHERE id = NEW.course_id AND assignment_id = OLD.legacy_assignment_id
        ) THEN
            RAISE EXCEPTION 'Course belongs to another assignment' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER time_entry_course_guard
BEFORE INSERT OR UPDATE OF course_id, legacy_assignment_id ON time_entries
FOR EACH ROW EXECUTE FUNCTION check_time_entry_course();

-- Every time entry contributes once, including rows still awaiting a course.
CREATE VIEW assignment_time_entries AS
SELECT t.id, COALESCE(c.assignment_id, t.legacy_assignment_id) AS assignment_id,
       t.course_id, t.consultant_id, t.week_start, t.minutes, t.hourly_rate_ore,
       t.billable_amount_ore, t.created_at
FROM time_entries t LEFT JOIN courses c ON c.id = t.course_id;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM before_course_migration b
        FULL JOIN assignment_time_entries a ON a.id = b.id
        WHERE (b.id, b.assignment_id, b.consultant_id, b.week_start,
               b.minutes, b.hourly_rate_ore, b.billable_amount_ore, b.created_at)
          IS DISTINCT FROM
              (a.id, a.assignment_id, a.consultant_id, a.week_start,
               a.minutes, a.hourly_rate_ore, a.billable_amount_ore, a.created_at)
    ) THEN
        RAISE EXCEPTION 'Time entry mismatch during course migration';
    END IF;
END;
$$;
