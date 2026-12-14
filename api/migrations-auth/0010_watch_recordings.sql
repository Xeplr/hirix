-- Watching a candidate's recording on their page (routes/recordings.js,
-- GET /api/recordings/:id/watch). Its own permission, "Watch an interview
-- recording" (group recordings:view), for whoever reviews candidates:
-- Super Admin, CompanyAdmin and Recruiter. A Candidate never gets it.
-- The video itself (/api/recording-play/:token) is public: the short-lived
-- signed address that this route answers is its key.
-- Idempotent.

INSERT INTO "apis" (id, name, "apiGroup", "isPublic", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), 'Watch an interview recording', 'recordings:view', false, true, '*', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a."apiGroup" = 'recordings:view' AND a.name = 'Watch an interview recording');

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r
JOIN "apis" a ON a."apiGroup" = 'recordings:view'
WHERE r.name IN ('Super Admin', 'CompanyAdmin', 'Recruiter')
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);
