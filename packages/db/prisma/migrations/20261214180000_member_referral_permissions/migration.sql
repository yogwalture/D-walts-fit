-- Letting a member refer a friend themselves.
--
-- The referral engine already exists; what it had no key for was a member
-- doing it from their own app. Reception could write down "Anil sent his
-- brother"; Anil could not.
--
-- Two self.* keys, granted to MEMBER at ALL like every other self key: a
-- member's reach is bounded by their member identity, not by a scope. The
-- service checks the self key and then lends itself the staff-side key for
-- that one call, so the duplicate-phone and reward rules stay in one place.
--
-- Shipped as a migration rather than left to the seed, because the deploy
-- runs migrations and never runs the seed.

INSERT INTO "permissions" (key, domain, resource, action, label, "isSensitive")
VALUES
  ('self.referral.read',   'self', 'referral', 'read',   'View own referrals', false),
  ('self.referral.create', 'self', 'referral', 'create', 'Refer a friend',     false)
ON CONFLICT (key) DO NOTHING;

WITH grants (role_key, permission_key, scope) AS (
  VALUES
    ('MEMBER', 'self.referral.read',   'ALL'),
    ('MEMBER', 'self.referral.create', 'ALL')
)
INSERT INTO "role_permissions" (id, "organizationId", "roleId", "permissionKey", scope)
SELECT
  gen_random_uuid(),
  NULL,
  r.id,
  g.permission_key,
  g.scope
FROM grants g
JOIN "roles" r
  ON r.key = g.role_key
 AND r."organizationId" IS NULL
 AND r."deletedAt" IS NULL
ON CONFLICT ("roleId", "permissionKey") DO NOTHING;
