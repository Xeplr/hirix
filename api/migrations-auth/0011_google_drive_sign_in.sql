-- "Sign in with Google" for a Google Drive connection (routes/googleDrive.js,
-- /api/google-drive): its own permission, "Sign in to Google Drive" (group
-- googledrive:connect), for whoever manages the company's connections:
-- Super Admin and CompanyAdmin. Google's way back
-- (/api/google-drive-callback) is public: its signed state is the key.
-- Idempotent.

INSERT INTO "apis" (id, name, "apiGroup", "isPublic", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), 'Sign in to Google Drive', 'googledrive:connect', false, true, '*', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a."apiGroup" = 'googledrive:connect' AND a.name = 'Sign in to Google Drive');

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r
JOIN "apis" a ON a."apiGroup" = 'googledrive:connect'
WHERE r.name IN ('Super Admin', 'CompanyAdmin')
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);
