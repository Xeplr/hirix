-- "Interview rollouts": a sent rollout opens READ ONLY (screens/interview_rollout/
-- interview-rollout-view.screen.json, a details panel from rolloutDetails).
-- Its factory record routes, for the same roles as 0016: Recruiter, CompanyAdmin.

INSERT INTO "apis" (id, name, "apiGroup", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), op.name || ': ' || s.screen, op."group", true, '*', now(), now()
FROM (VALUES ('interview_rollout_view')) AS s(screen)
CROSS JOIN (VALUES ('List factory records', 'factory:view'), ('Get factory record', 'factory:view')) AS op(name, "group")
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a.name = op.name || ': ' || s.screen);

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE r.name IN ('Recruiter', 'CompanyAdmin')
  AND a.name ~ '^(List|Get) factory record(s)?: interview_rollout_view$'
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);
