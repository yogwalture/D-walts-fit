-- The permission for replacing a gym's whole member list.
--
-- Separate from members.member.delete on purpose. Removing one member who
-- left and archiving every member in the gym are not the same decision, and
-- an owner who later delegates the first should not be handing over the
-- second by accident.
--
-- Granted to GYM_OWNER only. No manager, receptionist or trainer scope.
--
-- Shipped as a migration rather than left to the seed, because the deploy
-- applies migrations and never runs the seed: a key that exists only in the
-- seed is a feature that is dead in production.

INSERT INTO "permissions" (key, domain, resource, action, label, "isSensitive")
VALUES
  ('members.member.purge', 'members', 'member', 'purge', 'Replace the whole member list', false)
ON CONFLICT (key) DO NOTHING;

WITH grants (role_key, permission_key, scope) AS (
  VALUES
    ('GYM_OWNER', 'members.member.purge', 'ALL')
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
