ALTER TABLE slim_items ADD COLUMN actual_saving_bytes integer;
--> statement-breakpoint
UPDATE slim_items SET actual_saving_bytes = 1298 WHERE title = '清理 MEMORY.md' AND status = '已完成' AND actual_saving_bytes IS NULL;
--> statement-breakpoint
UPDATE slim_items SET actual_saving_bytes = 2150 WHERE title = '清理 AGENTS.md' AND status = '已完成' AND actual_saving_bytes IS NULL;
--> statement-breakpoint
UPDATE slim_items SET note = '' WHERE status = '已完成';
