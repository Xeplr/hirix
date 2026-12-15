-- ROUNDS (2026-12-15): a candidate can be sent an interview many times; each
-- send is an invite (screens/interview_invite). The timeline is an invite's:
-- "inviteId" names it ("candidateId" stays beside it, for the person).
--
-- Entries written before rounds belonged to the candidate's one link, which
-- became that candidate's first invite WITH THE SAME ID (interviews
-- moveLinksToInvites) — so their inviteId is their candidateId.

ALTER TABLE "interview_events" ADD COLUMN IF NOT EXISTS "inviteId" varchar(25);
UPDATE "interview_events" SET "inviteId" = "candidateId" WHERE "inviteId" IS NULL;
CREATE INDEX IF NOT EXISTS "interview_events_invite" ON "interview_events" ("inviteId", "recordCreatedDate");
