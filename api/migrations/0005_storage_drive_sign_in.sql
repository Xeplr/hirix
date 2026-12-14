-- A Google Drive signed in to (@xeplr/connections' google_drive_account — a
-- person's own Drive, a Gmail account works) is a place for recordings too:
-- the "Store recordings in" dropdown (0004) lists it beside S3 buckets and
-- shared-drive folders. The same trigger function, with the third type.

CREATE OR REPLACE FUNCTION "storage_connections_sync"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE "storage_connections" SET "isActive" = false, "recordModifiedDate" = now() WHERE "id" = OLD."id";
    RETURN OLD;
  END IF;
  IF NEW."connectionType" IN ('s3', 'google_drive', 'google_drive_account') THEN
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

-- Ones saved before this migration (none, unless the type was offered early).
INSERT INTO "storage_connections" ("id", "name", "connectionType", "isActive", "mtId1", "mtId2", "mtId3", "mtId4")
SELECT "id", "label", "connectionType", COALESCE("isActive", true), "mtId1", "mtId2", "mtId3", "mtId4"
FROM "connection_info"
WHERE "connectionType" = 'google_drive_account'
ON CONFLICT ("id") DO NOTHING;
