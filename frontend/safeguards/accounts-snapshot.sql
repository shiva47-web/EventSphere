-- Once only on the verified 001 database. Keep this private in D1.
CREATE TABLE es_before_accounts_002 AS SELECT r.*,p.code AS pass_code,a.stamp AS attended_at,a.staff AS by_role FROM registrations r LEFT JOIN es_passes p ON p.registration_id=r.id LEFT JOIN es_attendance a ON a.registration_id=r.id;
