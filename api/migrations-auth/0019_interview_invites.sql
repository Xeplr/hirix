-- Interview rounds (screens/interview_invite): each interview sent to a
-- candidate is an invite with its own link, video and result. A round opens
-- in the interview_invite_view popup (the candidate's Interviews list, a
-- rollout's Results tab); reading it needs its factory record routes, for the
-- same roles as the candidates: Recruiter, CompanyAdmin. Its buttons are the
-- generic "Press factory button" (0009). It replaces candidate_result (0018).

INSERT INTO "apis" (id, name, "apiGroup", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), op.name || ': ' || s.screen, op."group", true, '*', now(), now()
FROM (VALUES ('interview_invite_view')) AS s(screen)
CROSS JOIN (VALUES ('List factory records', 'factory:view'), ('Get factory record', 'factory:view')) AS op(name, "group")
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a.name = op.name || ': ' || s.screen);

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE r.name IN ('Recruiter', 'CompanyAdmin')
  AND a.name ~ '^(List|Get) factory record(s)?: interview_invite_view$'
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);
