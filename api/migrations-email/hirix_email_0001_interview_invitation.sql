-- hirix_email_0001_interview_invitation.sql — the INTERVIEW INVITATION every
-- company starts from (the product's own: mtId1 = mtId2 = '*'). Sent by an
-- interview rollout (screens/interview_rollout, sendRollout). A company that
-- changes it in Email templates gets its own copy (@xeplr/email 1.3); this
-- row stays everyone else's. Designed (document): its HTML is made from the
-- design when the mail goes. Named for this app (one ledger with
-- @xeplr/email's own files). Insert-if-absent, so a re-run adds nothing and
-- never puts back wording someone changed.

INSERT INTO "email_templates" (id, name, description, subject, variables, document, "isActive", "mtId1", "mtId2", "recordCreatedDate")
SELECT substr(md5(random()::text), 1, 24), 'Interview invitation', 'Sent to each candidate of an interview rollout, with their own link.',
  'Your interview with {{companyName}}',
  '[{"name":"name","description":"The candidate''s name","required":true},{"name":"companyName","description":"Your company''s name","required":true},{"name":"link","description":"The candidate''s own interview link","required":true},{"name":"validUntil","description":"The day the link stops working","required":true},{"name":"message","description":"The rollout''s message (may be empty)","required":false}]'::jsonb,
  '{"kind":"xeplr-email","version":1,"id":"interview_invitation","name":"Interview invitation","subject":"Your interview with {{companyName}}","preheader":"Your interview link is inside.","blocks":[{"id":"b1","type":"text","props":{"text":"Dear {{name}},"}},{"id":"b2","type":"text","props":{"text":"Thank you for applying. We are pleased to inform you that you have been selected to move forward to the next stage of our hiring process.\n\nPlease complete your interview using the link provided below within the specified validity period."}},{"id":"b2m","type":"text","props":{"text":"{{message}}"}},{"id":"b3","type":"button","props":{"label":"Start your interview","href":"{{link}}"}},{"id":"b4","type":"text","props":{"text":"This link is valid until {{validUntil}}."}},{"id":"b5","type":"text","props":{"text":"We look forward to learning more about you.\n\nBest regards,\n{{companyName}} Hiring Team"}}]}'::jsonb,
  true, '*', '*', now()
WHERE NOT EXISTS (SELECT 1 FROM "email_templates" WHERE name = 'Interview invitation' AND "mtId1" = '*' AND "mtId2" = '*' AND "isActive");
