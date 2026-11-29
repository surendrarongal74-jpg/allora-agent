-- The original avatar set was renamed from 'rakazo' to 'allora' in the ALLORA rebrand.
-- Rename stored values so existing bots and accounts keep the same look.
UPDATE "bots" SET "avatarSet" = 'allora' WHERE "avatarSet" = 'rakazo';
UPDATE "user" SET "botAvatarSet" = 'allora' WHERE "botAvatarSet" = 'rakazo';
