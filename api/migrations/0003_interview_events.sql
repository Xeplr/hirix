-- What happened during each candidate's interview — the timeline on the
-- candidate's page (candidateTimeline). Written by the API, never by a screen:
-- the recorder logs every question it shows and everything it noticed (left
-- the page, left full screen, a second screen, the camera lost), with its
-- offset into the video so a reviewer can jump to it; the API adds what it
-- did (sent to storage, a new link).
--
-- A table of its own, not a screen's: nobody types these rows.

CREATE TABLE IF NOT EXISTS "interview_events" (
  "id"                varchar(25) PRIMARY KEY,
  "candidateId"       varchar(25) NOT NULL,
  "kind"              varchar(40) NOT NULL,
  "atMs"              integer,
  "detail"            jsonb,
  "flag"              boolean NOT NULL DEFAULT false,
  "mtId1"             varchar(25),
  "recordCreatedDate" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "interview_events_candidate" ON "interview_events" ("candidateId", "recordCreatedDate");
