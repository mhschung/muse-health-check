ALTER TABLE fixed_files ADD COLUMN est_next_saving_bytes integer;
--> statement-breakpoint
UPDATE fixed_files SET note = '', est_next_saving_bytes = 1000 WHERE name = 'MEMORY.md';
--> statement-breakpoint
UPDATE fixed_files SET est_next_saving_bytes = 50 WHERE name = 'AGENTS.md';
--> statement-breakpoint
UPDATE fixed_files SET est_next_saving_bytes = 150 WHERE name = 'USER.md';
--> statement-breakpoint
UPDATE fixed_files SET est_next_saving_bytes = 300 WHERE name = 'TOOLS.md';
--> statement-breakpoint
UPDATE fixed_files SET est_next_saving_bytes = 100 WHERE name = 'IDENTITY.md';
