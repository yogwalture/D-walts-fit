-- Memberships brought across with the members.
--
-- The member importer creates a membership, an invoice and a payment for
-- every row whose file carries a plan and dates. The commit is batched and
-- resumable, so the running count has to live on the import record rather
-- than in the request: a file that times out at row 300 and resumes must
-- still report how many memberships it has created in total.
ALTER TABLE "member_imports"
  ADD COLUMN IF NOT EXISTS "membershipCount" INTEGER NOT NULL DEFAULT 0;
