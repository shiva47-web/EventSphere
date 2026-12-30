-- Read only. Inspect the table shape and aggregate counts before any production change.
PRAGMA table_info(registrations);
PRAGMA index_list(registrations);
SELECT name,type FROM sqlite_schema WHERE substr(name,1,3)='es_' OR (tbl_name='registrations' AND type='trigger');
SELECT event_id,count(*) AS registered FROM registrations GROUP BY event_id ORDER BY event_id;
SELECT count(*) AS total,
       count(*) FILTER (WHERE typeof(id)<>'integer' OR typeof(event_id)<>'integer' OR event_id NOT IN(1,2,3) OR name IS NULL OR email IS NULL) AS unexpected_rows,
       (SELECT count(*) FROM (SELECT 1 FROM registrations GROUP BY event_id,lower(trim(email)) HAVING count(*)>1)) AS duplicate_groups
FROM registrations;
