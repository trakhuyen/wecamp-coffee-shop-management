-- Per-staff permission set by the owner: change stock (in, out, adjust) and
-- add, edit or delete ingredients. Without it, staff can only view.
-- Owners can always do this, whatever the column says. Safe to run again.
-- 002 is taken by the recipes migration (#68).
ALTER TABLE users ADD COLUMN IF NOT EXISTS can_edit_inventory BOOLEAN NOT NULL DEFAULT FALSE;
