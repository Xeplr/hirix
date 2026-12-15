-- "Interview rollouts" — one interview sent to many candidates at once
-- (screens/interview_rollout). Same pattern as 0008 (menu) and 0009 (roles).
--
-- The menu name is the KEY: it must match ui/src/App.jsx's drawerItems `key`
-- EXACTLY. Who sees it and may use it: Recruiter, CompanyAdmin (and Super Admin).

-- ── the form's factory record routes ──
INSERT INTO "apis" (id, name, "apiGroup", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), op.name || ': ' || s.screen, op."group", true, '*', now(), now()
FROM (VALUES ('interview_rollout_edit'), ('interview_rollout_list')) AS s(screen)
CROSS JOIN (VALUES ('List factory records', 'factory:view'), ('Get factory record', 'factory:view'),
                   ('Save factory record', 'factory:write'), ('Delete factory record', 'factory:write')) AS op(name, "group")
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a.name = op.name || ': ' || s.screen);

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE r.name IN ('Recruiter', 'CompanyAdmin')
  AND a.name ~ '^(List|Get|Save|Delete) factory record(s)?: interview_rollout_(edit|list)$'
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);

-- ── the menu item ──
INSERT INTO "menus" (id, name, "menuGroup", "isPublic", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), 'Interview rollouts', '', false, true, '*', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "menus" WHERE name = 'Interview rollouts');

-- After Candidates (40), before Team (50); only where nobody chose an order.
UPDATE "menus" SET "sortOrder" = 45 WHERE name = 'Interview rollouts' AND "sortOrder" IS NULL;

INSERT INTO "menuRolesMapping" (id, "menuId", "roleId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), m.id, r.id, true, '*', now(), now()
FROM "menus" m JOIN "roles" r ON r.name IN ('Recruiter', 'CompanyAdmin', 'Super Admin')
WHERE m.name = 'Interview rollouts'
  AND NOT EXISTS (SELECT 1 FROM "menuRolesMapping" x WHERE x."menuId" = m.id AND x."roleId" = r.id);
