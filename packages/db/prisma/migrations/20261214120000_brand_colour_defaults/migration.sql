-- The default brand colours.
--
-- The app's own palette moved from green to the crimson read off the
-- Spartans logo, so the column defaults follow it. Without this a gym
-- created tomorrow is stamped with the old green and renders green,
-- whatever the stylesheet says.
ALTER TABLE "org_branding" ALTER COLUMN "primaryColor" SET DEFAULT '#0B0807';
ALTER TABLE "org_branding" ALTER COLUMN "accentColor" SET DEFAULT '#BF0F0B';

-- Existing gyms that never chose a colour.
--
-- Only the rows still holding the OLD DEFAULT are moved. A gym that picked
-- green on purpose has the same value as a gym that was handed it, and
-- these two cases cannot be told apart after the fact -- so this is the one
-- and only moment the distinction can be drawn cheaply, before anybody has
-- been offered a colour picker at all. No gym has yet been shown one: the
-- branding fields have never appeared in the interface, which is what makes
-- this safe today and would make it wrong a week from now.
UPDATE "org_branding" SET "primaryColor" = '#0B0807' WHERE "primaryColor" = '#0F172A';
UPDATE "org_branding" SET "accentColor" = '#BF0F0B' WHERE "accentColor" = '#16A34A';
