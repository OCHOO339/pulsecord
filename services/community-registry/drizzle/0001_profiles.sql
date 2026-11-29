ALTER TABLE installations ADD COLUMN profile_json TEXT;
--> statement-breakpoint
ALTER TABLE installations ADD COLUMN profile_updated_at INTEGER NOT NULL DEFAULT 0;
