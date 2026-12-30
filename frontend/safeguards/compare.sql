-- Compare all columns without displaying personal information.
-- New registrations after the snapshot are allowed. The last value must be zero.
SELECT (SELECT count(*) FROM es_before_passes_001) AS original_count,
       (SELECT count(*) FROM registrations) AS current_count,
       (SELECT count(*) FROM (SELECT * FROM es_before_passes_001 EXCEPT SELECT * FROM registrations)) AS missing_or_changed;
