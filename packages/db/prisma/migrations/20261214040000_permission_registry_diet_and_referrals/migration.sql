-- Permission keys for diet plans and member referrals.
--
-- These six keys ship in prisma/seed-data/permissions.ts and have never
-- reached production, because the deploy applies migrations and never runs
-- the seed. The effect was not a hidden feature but a broken one: the
-- sidebar hid Diet plans because the acting role did not hold
-- fitness.diet.read, and anyone navigating straight to /fitness/diet-plans
-- met a server-side exception, because the permission guard throws inside a
-- server component. Referrals would have landed the same way.
--
-- So the keys travel as a migration, which does run on deploy. This is the
-- same decision the shared exercise library made for the same reason: the
-- permission registry is part of the product, not of a developer's machine.
--
-- Additive and idempotent on purpose. It inserts and never deletes, and
-- every statement is ON CONFLICT DO NOTHING, so running it against a
-- database that was seeded by hand changes nothing. Grants are written only
-- for the SYSTEM roles -- those with a NULL organizationId -- so a gym that
-- has built its own roles keeps them exactly as they are.
--
-- The seed remains the source of truth. These rows were read back out of a
-- freshly seeded database rather than retyped, so they agree with it.

-- --------------------------------------------------------- the registry --
INSERT INTO "permissions" (key, domain, resource, action, label, "isSensitive")
VALUES
  ('fitness.diet.read',    'fitness', 'diet',     'read',   'View diet plans',           false),
  ('fitness.diet.manage',  'fitness', 'diet',     'manage', 'Create and edit diet plans', false),
  ('fitness.diet.assign',  'fitness', 'diet',     'assign', 'Assign diet plans',          false),
  ('crm.referral.read',    'crm',     'referral', 'read',   'View member referrals',      false),
  ('crm.referral.create',  'crm',     'referral', 'create', 'Record member referrals',    false),
  ('crm.referral.reward',  'crm',     'referral', 'reward', 'Grant referral rewards',     false)
ON CONFLICT (key) DO NOTHING;

-- ------------------------------------------------------------- the grants --
-- Joined to roles by key rather than by id: system role ids are generated
-- per database, so an id written here would be wrong everywhere but the
-- machine it came from.
WITH grants (role_key, permission_key, scope) AS (
  VALUES
    ('GYM_OWNER',    'fitness.diet.read',   'ALL'),
    ('GYM_OWNER',    'fitness.diet.manage', 'ALL'),
    ('GYM_OWNER',    'fitness.diet.assign', 'ALL'),
    ('GYM_OWNER',    'crm.referral.read',   'ALL'),
    ('GYM_OWNER',    'crm.referral.create', 'ALL'),
    ('GYM_OWNER',    'crm.referral.reward', 'ALL'),

    ('GYM_MANAGER',  'fitness.diet.read',   'ALL'),
    ('GYM_MANAGER',  'fitness.diet.manage', 'BRANCH'),
    ('GYM_MANAGER',  'fitness.diet.assign', 'BRANCH'),
    ('GYM_MANAGER',  'crm.referral.read',   'BRANCH'),
    ('GYM_MANAGER',  'crm.referral.create', 'BRANCH'),
    ('GYM_MANAGER',  'crm.referral.reward', 'BRANCH'),

    -- Reception records a referral but cannot pay one out. Giving away free
    -- months is the owner's or the manager's call.
    ('RECEPTIONIST', 'crm.referral.read',   'BRANCH'),
    ('RECEPTIONIST', 'crm.referral.create', 'BRANCH'),

    -- A trainer writes diets for anyone but assigns only to their own
    -- members.
    ('TRAINER',      'fitness.diet.read',   'ALL'),
    ('TRAINER',      'fitness.diet.manage', 'ALL'),
    ('TRAINER',      'fitness.diet.assign', 'OWN')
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
