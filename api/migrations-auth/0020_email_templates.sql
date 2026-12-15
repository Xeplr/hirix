-- Email templates (the page at /email-templates, @xeplr/email's routes at
-- /api/email/email-templates): what the interview invitation says, a copy
-- per company once it is changed. @xeplr/email's own migrations-auth
-- (email_0001_templates_access.sql, in XEPLR_AUTH_MIGRATIONS before this
-- folder) makes the menu 'Email templates' and the rows — emails:view (the
-- list, one template) and emails:edit (save, remove, preview) — for Super
-- Admin, CompanyAdmin and Admin. Here: the RECRUITER, who sends the
-- invitations, gets both and the menu. A Candidate gets neither.
-- The list itself is a screen fed by a function (email_template_list,
-- emailTemplateRows): the generic "Get factory screen" / "List factory rows"
-- Recruiter already has (0009). Idempotent.

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r
JOIN "apis" a ON a."apiGroup" IN ('emails:view', 'emails:edit')
WHERE r.name = 'Recruiter'
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);

INSERT INTO "menuRolesMapping" (id, "menuId", "roleId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), m.id, r.id, true, '*', now(), now()
FROM "roles" r JOIN "menus" m ON m.name = 'Email templates'
WHERE r.name = 'Recruiter'
  AND NOT EXISTS (SELECT 1 FROM "menuRolesMapping" x WHERE x."roleId" = r.id AND x."menuId" = m.id);

-- In the Hiring group, after Interview rollouts (45); only if nobody ordered it.
UPDATE "menus" SET "sortOrder" = 47 WHERE name = 'Email templates' AND "sortOrder" IS NULL;
