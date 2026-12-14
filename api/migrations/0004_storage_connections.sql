-- Where an interview's recordings may go: the saved connections (Settings →
-- Connections, @xeplr/connections) that are an S3 bucket or a Google Drive
-- folder. The interview form's "Store recordings in" dropdown reads this
-- table (a dropdown needs "id" and "name"); the logins stay sealed in
-- connection_info and are opened only by the API when it sends a recording.
--
-- A TABLE, not a view: the dropdown makes interviews."storageId" a foreign
-- key, and Postgres refuses a foreign key to a view. A trigger on
-- connection_info keeps it in step, so a connection added, renamed or removed
-- in Settings → Connections is in the dropdown at once. Removing a connection
-- never deletes its row here — it turns isActive off, so it leaves the
-- dropdown while interviews that name it stay valid (sending a recording then
-- says the connection was removed).

CREATE TABLE IF NOT EXISTS "storage_connections" (
  "id"                 varchar(25) PRIMARY KEY,
  "name"               varchar(255),
  "connectionType"     varchar(30),
  "isActive"           boolean DEFAULT true,
  "mtId1"              varchar(25),
  "mtId2"              varchar(25),
  "mtId3"              varchar(25),
  "mtId4"              varchar(25),
  "recordCreatedDate"  timestamp DEFAULT now(),
  "recordModifiedDate" timestamp DEFAULT now()
);

CREATE OR REPLACE FUNCTION "storage_connections_sync"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE "storage_connections" SET "isActive" = false, "recordModifiedDate" = now() WHERE "id" = OLD."id";
    RETURN OLD;
  END IF;
  IF NEW."connectionType" IN ('s3', 'google_drive') THEN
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

DROP TRIGGER IF EXISTS "storage_connections_sync" ON "connection_info";
CREATE TRIGGER "storage_connections_sync"
  AFTER INSERT OR UPDATE OR DELETE ON "connection_info"
  FOR EACH ROW EXECUTE FUNCTION "storage_connections_sync"();

-- The storage connections saved before this migration.
INSERT INTO "storage_connections" ("id", "name", "connectionType", "isActive", "mtId1", "mtId2", "mtId3", "mtId4")
SELECT "id", "label", "connectionType", COALESCE("isActive", true), "mtId1", "mtId2", "mtId3", "mtId4"
FROM "connection_info"
WHERE "connectionType" IN ('s3', 'google_drive')
ON CONFLICT ("id") DO NOTHING;
