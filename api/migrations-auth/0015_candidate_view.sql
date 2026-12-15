-- THE CANDIDATE'S PAGE (2026-12-15): the candidate_view screen — the
-- candidate's tabs, details, mail and result; Edit opens candidate_edit.
--
-- Its record routes, mapped to Recruiter and CompanyAdmin like the other
-- hiring screens (0009_hiring_roles.sql). Its buttons, details and timeline
-- use the generic routes those roles already have. Idempotent.

INSERT INTO "apis" (id, name, "apiGroup", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), op.name || ': candidate_view', op."group", true, '*', now(), now()
FROM (VALUES ('List factory records', 'factory:view'), ('Get factory record', 'factory:view'),
             ('Save factory record', 'factory:write'), ('Delete factory record', 'factory:write')) AS op(name, "group")
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a.name = op.name || ': candidate_view');

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE r.name IN ('Recruiter', 'CompanyAdmin')
  AND a.name ~ '^(List|Get|Save|Delete) factory record(s)?: candidate_view$'
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);
