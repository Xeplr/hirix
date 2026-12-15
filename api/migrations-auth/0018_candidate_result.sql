-- A candidate's result popup (screens/candidate_result): opened from a sent
-- rollout's Results tab; its buttons (setCandidateResult) save the result on
-- the candidate. Reading it needs its factory record routes, for the same
-- roles as the candidates: Recruiter, CompanyAdmin. (Pressing a button is the
-- generic "Press factory button", which they have — 0009.)

INSERT INTO "apis" (id, name, "apiGroup", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), op.name || ': ' || s.screen, op."group", true, '*', now(), now()
FROM (VALUES ('candidate_result')) AS s(screen)
CROSS JOIN (VALUES ('List factory records', 'factory:view'), ('Get factory record', 'factory:view')) AS op(name, "group")
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a.name = op.name || ': ' || s.screen);

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE r.name IN ('Recruiter', 'CompanyAdmin')
  AND a.name ~ '^(List|Get) factory record(s)?: candidate_result$'
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);
