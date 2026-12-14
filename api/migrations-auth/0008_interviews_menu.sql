-- "Interviews" and "Candidates" — the drawer items of the video interviews.
--
-- The names are the KEYS: they must match ui/src/App.jsx's drawerItems `key`
-- EXACTLY (@xeplr/ui-account drops unknown names silently). What people read
-- is the label, changed in Configure UI → Menu. Who sees them: 0009 (Recruiter,
-- CompanyAdmin).
--
-- The candidate's own page (/interview/:token) is not in the menu and needs
-- no sign-in: its API (/api/interview-session) is in app.js publicPaths, the
-- token in the link being the permission.

INSERT INTO "menus" (id, name, "menuGroup", "isPublic", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), 'Interviews', '', false, true, '*', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "menus" WHERE name = 'Interviews');

INSERT INTO "menus" (id, name, "menuGroup", "isPublic", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), 'Candidates', '', false, true, '*', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "menus" WHERE name = 'Candidates');

-- After Tasks (20), before Flows (90); only where nobody chose an order.
UPDATE "menus" SET "sortOrder" = 30 WHERE name = 'Interviews' AND "sortOrder" IS NULL;
UPDATE "menus" SET "sortOrder" = 40 WHERE name = 'Candidates' AND "sortOrder" IS NULL;
