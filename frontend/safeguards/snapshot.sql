-- Run once after verifying the production binding and preflight results.
-- Name collision deliberately stops the command so no older copy can be overwritten.
CREATE TABLE es_before_passes_001 AS SELECT * FROM registrations;
