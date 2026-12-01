-- Add granular permissions without changing existing users.
ALTER TABLE "User" ADD COLUMN "permissions" TEXT NOT NULL DEFAULT '[]';
