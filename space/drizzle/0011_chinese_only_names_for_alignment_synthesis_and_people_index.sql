UPDATE fixed_files SET name = '對齊綜述' WHERE name LIKE '對齊綜述%';
--> statement-breakpoint
UPDATE fixed_files SET name = '人物索引' WHERE name LIKE '人物索引%';
--> statement-breakpoint
UPDATE slim_items SET title = '清理 對齊綜述' WHERE title LIKE '清理 對齊綜述%';
--> statement-breakpoint
UPDATE slim_items SET title = '清理 人物索引' WHERE title LIKE '清理 人物索引%';
