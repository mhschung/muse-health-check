UPDATE context_snapshots SET measured_at = '2026-12-25 08:29' WHERE id = (SELECT MAX(id) FROM context_snapshots);
--> statement-breakpoint
UPDATE fixed_files SET measured_at = '2026-12-25 08:29';
