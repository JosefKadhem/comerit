-- Agreements share a budget across all their courses and consultants.
-- Only rename the three original examples. Keep user-created assignments intact.
UPDATE assignments SET name = 'Teaching Agreement 2026'
WHERE id = 1 AND name = 'Math' AND customer_name = 'Example School 1';

UPDATE assignments SET name = 'Autumn Term 2026'
WHERE id = 2 AND name = 'History' AND customer_name = 'Example School 2';

WITH renamed AS (
    UPDATE assignments SET name = 'Spring Term 2027'
    WHERE id = 3 AND name = 'Programming' AND customer_name = 'Example School 3'
    RETURNING id, agreed_minutes, agreed_amount_ore
)
INSERT INTO courses (assignment_id, name, agreed_minutes, agreed_amount_ore)
SELECT id, 'Programming', agreed_minutes, agreed_amount_ore FROM renamed
WHERE NOT EXISTS (SELECT 1 FROM courses WHERE assignment_id = renamed.id);

-- A historical week can contain several rows. Preserve them all and check
-- new submissions under a consultant lock before inserting a weekly total.
CREATE INDEX time_entries_consultant_week_idx
    ON time_entries (consultant_id, week_start, course_id);
