UPDATE fixed_files SET tag = '可整理', est_next_saving_bytes = 1000, note = '去重：刪 MEMORY/AGENTS 已有規則、保留相處觀察；背景系統每晚自動產生' WHERE name LIKE '對齊綜述%';
--> statement-breakpoint
UPDATE fixed_files SET tag = '可整理', est_next_saving_bytes = 500, note = '摘要壓一行、不刪人；僅載入前段' WHERE name LIKE '人物索引%';
--> statement-breakpoint
DELETE FROM exceptions WHERE title IN ('對齊綜述（ALIGNMENT_SYNTHESIS）', '人物／群組索引');
