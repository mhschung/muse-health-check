import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const contextSnapshots = sqliteTable("context_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  usedTokens: integer("used_tokens").notNull(),
  windowTokens: integer("window_tokens").notNull(),
  compactionTrigger: integer("compaction_trigger").notNull(),
  measuredAt: text("measured_at").notNull(),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const fixedFiles = sqliteTable("fixed_files", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  bytes: integer("bytes").notNull(),
  tag: text("tag", { enum: ["可整理", "特例排除"] }).notNull(),
  note: text("note").notNull().default(""),
  // 預估可釋放 bytes（助理評估、每次更新監測時更新）；特例排除為 null。
  estNextSavingBytes: integer("est_next_saving_bytes"),
  sortOrder: integer("sort_order").notNull().default(0),
  measuredAt: text("measured_at").notNull(),
});

export const exceptions = sqliteTable("exceptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  reason: text("reason").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const slimItems = sqliteTable("slim_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  category: text("category", { enum: ["A", "B", "C"] }).notNull(),
  estSavingBytes: integer("est_saving_bytes").notNull().default(0),
  actualSavingBytes: integer("actual_saving_bytes"),
  status: text("status", {
    enum: ["待盤點", "待核准", "已核准", "已完成", "不動"],
  })
    .notNull()
    .default("待核准"),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const historyRecords = sqliteTable("history_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  recordDate: text("record_date").notNull(),
  title: text("title").notNull(),
  beforeBytes: integer("before_bytes"),
  afterBytes: integer("after_bytes"),
  freedBytes: integer("freed_bytes"),
  backupPath: text("backup_path").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const anomalies = sqliteTable("anomalies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  status: text("status", { enum: ["open", "resolved"] })
    .notNull()
    .default("open"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
});
