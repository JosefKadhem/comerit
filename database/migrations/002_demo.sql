-- Fictional demo data for testing the original assignment-based model.
-- Preserve these rows when introducing courses in a later migration.
INSERT INTO assignments(name, customer_name, agreed_minutes, agreed_amount_ore) VALUES
    ('Software Development 2026', 'Example School', 12000, 20000000),
    ('Digital Skills', 'Demo High School', 3000, 5000000);

INSERT INTO consultants(name) VALUES ('Anna Example'), ('John Demo');

INSERT INTO time_entries(assignment_id, consultant_id, week_start, minutes, hourly_rate_ore) VALUES
    (1, 1, '2026-11-30', 1200, 100000),
    (1, 1, '2026-12-07', 1500, 100000),
    (1, 2, '2026-12-07', 1200, 100000),
    (2, 2, '2026-12-07', 2520, 100000);
