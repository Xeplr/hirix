-- A CANDIDATE'S DETAILS (2026-12-15), brought back after the rounds work: the
-- candidate_profile form, filled in by the candidate from their interview
-- link BEFORE the video (routes/candidateForm.js — that link's own gate
-- allows its save; nothing here is for the candidate), and read by the
-- company on the candidate's page ("Details they sent").
--
-- The factory's record routes for these two screens only (@xeplr/factory
-- README "One form's records"), mapped to Recruiter and CompanyAdmin like the
-- other hiring forms (0009_hiring_roles.sql). The same rows as the earlier
-- 0012_candidate_profiles.sql, which a server may already have run: every
-- insert is insert-if-absent, so running both adds nothing twice.

INSERT INTO "apis" (id, name, "apiGroup", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), op.name || ': ' || s.screen, op."group", true, '*', now(), now()
FROM (VALUES ('candidate_profile_edit'), ('candidate_profile_list')) AS s(screen)
CROSS JOIN (VALUES ('List factory records', 'factory:view'), ('Get factory record', 'factory:view'),
                   ('Save factory record', 'factory:write'), ('Delete factory record', 'factory:write')) AS op(name, "group")
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a.name = op.name || ': ' || s.screen);

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE r.name IN ('Recruiter', 'CompanyAdmin')
  AND a.name ~ '^(List|Get|Save|Delete) factory record(s)?: candidate_profile_(edit|list)$'
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);
