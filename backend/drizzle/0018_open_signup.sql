ALTER TABLE "users" ADD COLUMN "is_admin" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- The account that already exists (the owner who set a password) becomes the admin.
UPDATE "users" SET "is_admin" = true WHERE "password_hash" IS NOT NULL;
