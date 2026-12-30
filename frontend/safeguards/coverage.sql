-- Require zero missing events, missing passes and orphaned passes.
SELECT (SELECT count(*) FROM registrations r LEFT JOIN es_events e ON e.id=r.event_id WHERE e.id IS NULL) AS missing_events,
       (SELECT count(*) FROM registrations r LEFT JOIN es_passes p ON p.registration_id=r.id WHERE p.registration_id IS NULL) AS missing_passes,
       (SELECT count(*) FROM es_passes p LEFT JOIN registrations r ON p.registration_id=r.id WHERE r.id IS NULL) AS orphaned_passes;
SELECT e.id,e.capacity,count(r.id) AS registered,count(p.code) AS passes,count(a.stamp) AS checked_in
FROM es_events e LEFT JOIN registrations r ON r.event_id=e.id
LEFT JOIN es_passes p ON p.registration_id=r.id
LEFT JOIN es_attendance a ON a.registration_id=r.id
GROUP BY e.id ORDER BY e.id;
