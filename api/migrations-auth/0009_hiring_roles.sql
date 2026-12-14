-- The roles of a hiring app, and what each may use.
--
--   Super Admin   runs the whole install (seeded by @xeplr/auth).
--   CompanyAdmin  given to whoever CREATES A COMPANY, in that company only
--                 (routes/tenants.js: a membership row with this role). Every
--                 factory API already (@xeplr/factory 0001), plus what a
--                 recruiter has, plus Settings → Connections (where recordings
--                 go) and the people of their company (auth's Admin pages,
--                 AUTH_TENANT_HEADER=x-company-id).
--   Recruiter     the RECRUITER API: interviews, their questions, candidates
--                 — list, open, save, delete, the candidate's buttons, details
--                 and timeline. Given in a company by its admin (a membership
--                 row with this role). How: the company admin adds them on
--                 Team (the team_member form) — invited by email if they
--                 have no account — or Admin → Users → a company role.
--   Candidate     the CANDIDATE API: the interviews they were invited to
--                 (My interviews — matched by their signed-in, activated
--                 email, across companies) and nothing of any company's.
--                 What a self-registered account gets: AUTH_REGISTER_ROLES.
--                 Taking an interview needs no account at all (the link).
--
-- Roles are generic (mtId1 '*') so each can be held in any company, and so
-- AUTH_REGISTER_ROLES may name Candidate (it must be a generic role).
-- Idempotent.

INSERT INTO "roles" (id, name, "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), v.name, true, '*', now(), now()
FROM (VALUES ('Recruiter'), ('Candidate'), ('CompanyAdmin')) AS v(name)
WHERE NOT EXISTS (SELECT 1 FROM "roles" r WHERE r.name = v.name);

-- ── the recruiter API: the factory's record routes, for these forms only ──
-- (@xeplr/factory README "One form's records": "<name>: <screen key>").
INSERT INTO "apis" (id, name, "apiGroup", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), op.name || ': ' || s.screen, op."group", true, '*', now(), now()
FROM (VALUES ('interview_edit'), ('interview_list'), ('interview_question_edit'), ('interview_question_list'),
             ('candidate_edit'), ('candidate_list')) AS s(screen)
CROSS JOIN (VALUES ('List factory records', 'factory:view'), ('Get factory record', 'factory:view'),
                   ('Save factory record', 'factory:write'), ('Delete factory record', 'factory:write')) AS op(name, "group")
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a.name = op.name || ': ' || s.screen);

-- Recruiter: those, and what every screen needs to draw and run — the
-- screen itself, dropdown options, a control's function (details, timeline,
-- rows) and the candidate's buttons. CompanyAdmin gets the per-form ones too
-- (it has the generic ones already).
INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE (
    (r.name IN ('Recruiter', 'CompanyAdmin') AND a.name ~ '^(List|Get|Save|Delete) factory record(s)?: (interview|interview_question|candidate)_(edit|list)$')
    OR (r.name = 'Recruiter' AND a.name IN ('List factory screens', 'Get factory screen', 'List factory options', 'List factory rows', 'Press factory button'))
  )
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);

-- ── the candidate API ──
-- My interviews is a screen (my_interview_list) whose rows a function works
-- out (myInterviews): drawing it needs the screen, its rows the rows route.
-- The function answers only the caller's own invitations, so the generic
-- rows route opens nothing else (every other function reads a company, and a
-- candidate names none).
INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE r.name = 'Candidate'
  AND a.name IN ('Get factory screen', 'List factory rows')
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);

-- ── their own account, as every base role has it ──
-- /me (what they may see — without it the app cannot even load), the
-- profile, the password, the second step: auth's account:view and
-- account:edit groups.
INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE r.name IN ('Recruiter', 'Candidate')
  AND a."apiGroup" IN ('account:view', 'account:edit')
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);

-- ── the menu: who sees which item ──
INSERT INTO "menus" (id, name, "menuGroup", "isPublic", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), v.name, '', false, true, '*', now(), now()
FROM (VALUES ('My interviews'), ('Team')) AS v(name)
WHERE NOT EXISTS (SELECT 1 FROM "menus" WHERE name = v.name);
UPDATE "menus" SET "sortOrder" = 15 WHERE name = 'My interviews' AND "sortOrder" IS NULL;
UPDATE "menus" SET "sortOrder" = 50 WHERE name = 'Team' AND "sortOrder" IS NULL;

-- Interviews and Candidates: recruiters and company admins; Team (adding
-- recruiters — the team_member form): company admins; none public.
UPDATE "menus" SET "isPublic" = false WHERE name IN ('Interviews', 'Candidates', 'My interviews', 'Team');

INSERT INTO "menuRolesMapping" (id, "menuId", "roleId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), m.id, r.id, true, '*', now(), now()
FROM "menus" m JOIN "roles" r ON
     (m.name IN ('Interviews', 'Candidates') AND r.name IN ('Recruiter', 'CompanyAdmin', 'Super Admin'))
  OR (m.name = 'Team' AND r.name IN ('CompanyAdmin', 'Super Admin'))
  OR (m.name = 'My interviews' AND r.name = 'Candidate')
WHERE NOT EXISTS (SELECT 1 FROM "menuRolesMapping" x WHERE x."menuId" = m.id AND x."roleId" = r.id);

-- Settings → Connections (where recordings go) already shows to CompanyAdmin
-- (@xeplr/connections' own migration).
