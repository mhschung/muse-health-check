UPDATE context_snapshots SET note = REPLACE(note, '健檢台', '監控中心');
--> statement-breakpoint
UPDATE fixed_files SET name = REPLACE(name, '健檢台', '監控中心'), note = REPLACE(note, '健檢台', '監控中心');
--> statement-breakpoint
UPDATE exceptions SET title = REPLACE(title, '健檢台', '監控中心'), reason = REPLACE(reason, '健檢台', '監控中心');
--> statement-breakpoint
UPDATE slim_items SET title = REPLACE(title, '健檢台', '監控中心'), note = REPLACE(note, '健檢台', '監控中心');
--> statement-breakpoint
UPDATE history_records SET title = REPLACE(title, '健檢台', '監控中心'), note = REPLACE(note, '健檢台', '監控中心');
--> statement-breakpoint
UPDATE anomalies SET title = REPLACE(title, '健檢台', '監控中心'), detail = REPLACE(detail, '健檢台', '監控中心');
