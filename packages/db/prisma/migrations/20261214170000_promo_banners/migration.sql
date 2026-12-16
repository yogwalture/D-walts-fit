-- Promotional banners.
--
-- Not the same thing as an announcement. An announcement is a push a member
-- reads once and clears; a banner is an offer that sits on their home screen
-- for as long as the offer is live and then takes itself down. A gym running
-- "renew by the 31st and get a month free" needs the second, and until now
-- had to send the first one repeatedly.
--
-- No image. The app has no object storage and no credentials for any; the
-- gym logo went into the database as the single documented exception and
-- explicitly not as a precedent. A banner is a headline, a line of text and
-- a button, drawn in the gym's own accent colour.

-- ------------------------------------------------------------- the table --
CREATE TABLE "promo_banners" (
  "id"              UUID         NOT NULL,
  "organizationId"  UUID         NOT NULL,
  "branchId"        UUID,
  "title"           TEXT         NOT NULL,
  "body"            TEXT,
  "ctaLabel"        TEXT,
  "ctaUrl"          TEXT,
  "audience"        TEXT         NOT NULL DEFAULT 'all',
  "startsOn"        DATE         NOT NULL,
  "endsOn"          DATE         NOT NULL,
  "isActive"        BOOLEAN      NOT NULL DEFAULT true,
  "displayOrder"    INTEGER      NOT NULL DEFAULT 0,
  "createdAt"       TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMPTZ(3) NOT NULL,
  "deletedAt"       TIMESTAMPTZ(3),
  "createdByUserId" UUID,

  CONSTRAINT "promo_banners_pkey" PRIMARY KEY ("id"),

  -- The audience vocabulary is shared with the member list and with
  -- announcements, so "expiring" means the same set of people on every
  -- screen. Checked here as well as in the contract: a column that decides
  -- who sees an offer should not depend on one layer remembering to
  -- validate it.
  CONSTRAINT "promo_banners_audience_known" CHECK (
    "audience" IN ('all', 'active', 'expiring', 'expired', 'unpaid', 'lapsed', 'demo')
  ),

  -- A banner that ends before it starts is never shown and cannot be
  -- debugged from the screen, because the screen simply looks empty.
  CONSTRAINT "promo_banners_dates_ordered" CHECK ("endsOn" >= "startsOn"),

  -- An external link in a banner is a way to send a gym's whole membership
  -- to a site somebody else chose.
  CONSTRAINT "promo_banners_cta_is_internal" CHECK (
    "ctaUrl" IS NULL OR "ctaUrl" LIKE '/%'
  )
);

ALTER TABLE "promo_banners"
  ADD CONSTRAINT "promo_banners_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "promo_banners_organizationId_isActive_startsOn_endsOn_idx"
  ON "promo_banners" ("organizationId", "isActive", "startsOn", "endsOn");

-- ---------------------------------------------------------------- the RLS --
ALTER TABLE "promo_banners" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "promo_banners" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "promo_banners";
CREATE POLICY tenant_isolation ON "promo_banners"
  USING ("organizationId" = current_org_id())
  WITH CHECK ("organizationId" = current_org_id());

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gym_app') THEN
    RAISE NOTICE 'role gym_app does not exist; skipping grants';
    RETURN;
  END IF;
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON "promo_banners" TO gym_app';
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gym_jobs') THEN
    RAISE NOTICE 'role gym_jobs does not exist; skipping grants';
    RETURN;
  END IF;
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON "promo_banners" TO gym_jobs';
END $$;

-- -------------------------------------------------------- the permissions --
-- Shipped here rather than left to the seed, because the deploy runs
-- migrations and never runs the seed. A permission key that exists only in
-- the seed is a feature that is dead in production, which is how diet plans
-- shipped broken.
INSERT INTO "permissions" (key, domain, resource, action, label, "isSensitive")
VALUES
  ('crm.banner.read',   'crm', 'banner', 'read',   'View promotional banners',            false),
  ('crm.banner.manage', 'crm', 'banner', 'manage', 'Create and retire promotional banners', false)
ON CONFLICT (key) DO NOTHING;

WITH grants (role_key, permission_key, scope) AS (
  VALUES
    ('GYM_OWNER',    'crm.banner.read',   'ALL'),
    ('GYM_OWNER',    'crm.banner.manage', 'ALL'),

    ('GYM_MANAGER',  'crm.banner.read',   'ALL'),
    ('GYM_MANAGER',  'crm.banner.manage', 'BRANCH'),

    -- Reception can see what the members are being shown, so they can answer
    -- a question about an offer at the desk. Writing one is not their call.
    ('RECEPTIONIST', 'crm.banner.read',   'BRANCH')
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
