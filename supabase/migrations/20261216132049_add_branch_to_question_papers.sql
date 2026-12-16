-- Add branch column to questionPapers and refresh admin view
ALTER TABLE "questionPapers"
ADD COLUMN IF NOT EXISTS branch text;

CREATE OR REPLACE VIEW question_papers_admin_view WITH (security_invoker = on) AS
SELECT *
FROM "questionPapers"
ORDER BY "isVerified" ASC, created_at DESC;

