-- "Store recordings in" also lists Google Drive connections a person signed
-- in to (connectionType 'google_drive_personal',
-- interviews/googleDrivePersonal.js), beside S3 and the shared-drive Google
-- Drive.
--
-- The same trigger as 0004_storage_connections.sql, with the new type added to
-- its list. 0004's version, for reference:
--   IF NEW."connectionType" IN ('s3', 'google_drive') THEN
-- Idempotent.

CREATE OR REPLACE FUNCTION "storage_connections_sync"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE "storage_connections" SET "isActive" = false, "recordModifiedDate" = now() WHERE "id" = OLD."id";
    RETURN OLD;
  END IF;
  IF NEW."connectionType" IN ('s3', 'google_drive', 'google_drive_personal') THEN
    INSERT INTO "storage_connections" ("id", "name", "connectionType", "isActive", "mtId1", "mtId2", "mtId3", "mtId4")
    VALUES (NEW."id", NEW."label", NEW."connectionType", COALESCE(NEW."isActive", true), NEW."mtId1", NEW."mtId2", NEW."mtId3", NEW."mtId4")
    ON CONFLICT ("id") DO UPDATE SET
      "name" = EXCLUDED."name", "connectionType" = EXCLUDED."connectionType", "isActive" = EXCLUDED."isActive",
      "mtId1" = EXCLUDED."mtId1", "mtId2" = EXCLUDED."mtId2", "mtId3" = EXCLUDED."mtId3", "mtId4" = EXCLUDED."mtId4",
      "recordModifiedDate" = now();
  ELSE
    -- No longer a storage connection: out of the dropdown.
    UPDATE "storage_connections" SET "isActive" = false, "recordModifiedDate" = now() WHERE "id" = NEW."id";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Any saved before this migration.
INSERT INTO "storage_connections" ("id", "name", "connectionType", "isActive", "mtId1", "mtId2", "mtId3", "mtId4")
SELECT "id", "label", "connectionType", COALESCE("isActive", true), "mtId1", "mtId2", "mtId3", "mtId4"
FROM "connection_info"
WHERE "connectionType" = 'google_drive_personal'
ON CONFLICT ("id") DO NOTHING;
