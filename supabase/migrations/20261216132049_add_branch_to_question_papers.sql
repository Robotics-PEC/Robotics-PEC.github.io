-- Add branch column to questionPapers and refresh admin view
ALTER TABLE "questionPapers"
ADD COLUMN IF NOT EXISTS branch text;

CREATE OR REPLACE VIEW question_papers_admin_view WITH (security_invoker = on) AS
SELECT *
FROM "questionPapers"
ORDER BY "isVerified" ASC, created_at DESC;

-- Backfill all branches based on courseCode --
UPDATE public."questionPapers"
SET branch = CASE
  WHEN "courseCode" LIKE 'ECN%' THEN 'Electronics & Communication Engineering'
  WHEN "courseCode" LIKE ANY (ARRAY['ES%', 'GS%', 'HS%', 'IEEE%', 'MA%', 'PY%', 'ED%', 'CH%', 'MHN%']) THEN 'All Branches'
  WHEN "courseCode" LIKE ANY (ARRAY['CSM%', 'CSO%']) THEN 'Computer Science & Engineering'
  WHEN "courseCode" LIKE 'EE%' THEN 'Electrical Engineering'
  ELSE NULL
END
WHERE branch IS NULL;
