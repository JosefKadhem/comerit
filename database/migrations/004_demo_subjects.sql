-- Match the original demo labels so that assignments created by users keep their names.
UPDATE assignments
SET name = 'Math', customer_name = 'Example School 1'
WHERE id = 1 AND name = 'Software Development 2026' AND customer_name = 'Example School';

UPDATE assignments
SET name = 'History', customer_name = 'Example School 2'
WHERE id = 2 AND name = 'Digital Skills' AND customer_name = 'Demo High School';

UPDATE assignments
SET name = 'Programming', customer_name = 'Example School 3'
WHERE id = 3 AND name = 'Verification Assignment (AI Test)' AND customer_name = 'O''Brien Test School';

-- A fresh install has only the two assignments from 002_demo.sql.
INSERT INTO assignments (name, customer_name, agreed_minutes, agreed_amount_ore)
SELECT 'Programming', 'Example School 3', 6000, 10000000
WHERE EXISTS (SELECT 1 FROM assignments WHERE id = 1 AND name = 'Math' AND customer_name = 'Example School 1')
  AND EXISTS (SELECT 1 FROM assignments WHERE id = 2 AND name = 'History' AND customer_name = 'Example School 2')
  AND NOT EXISTS (SELECT 1 FROM assignments WHERE id > 2);
