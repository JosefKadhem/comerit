-- Translate only the demo labels created by the AI-assisted setup.
-- The original labels appear only in match conditions so that user-edited data is preserved.
-- IDs, budgets, time entries, rates and monetary values remain unchanged.
-- Fresh databases already receive English labels from 002_demo.sql.

UPDATE assignments SET name = 'Software Development 2026'
WHERE id = 1 AND name = 'Systemutveckling 2026';

UPDATE assignments SET customer_name = 'Example School'
WHERE id = 1 AND customer_name = 'Exempelskolan';

UPDATE assignments SET name = 'Digital Skills'
WHERE id = 2 AND name = 'Digital kompetens';

UPDATE assignments SET customer_name = 'Demo High School'
WHERE id = 2 AND customer_name = 'Demogymnasiet';

UPDATE consultants SET name = 'Anna Example'
WHERE id = 1 AND name = 'Anna Exempel';

UPDATE consultants SET name = 'John Demo'
WHERE id = 2 AND name = 'Johan Demo';

UPDATE assignments SET name = 'Verification Assignment (AI Test)', customer_name = 'O''Brien Test School'
WHERE id = 3 AND name = 'Verifieringsuppdrag (AI-test)' AND customer_name = 'O''Brien testskola';
