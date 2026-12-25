import {
  defineAction,
  z,
  type ActionsModule,
  type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

// Owner-only as far as the platform allows: an identified non-owner viewer is
// blocked. Calls with no viewer information (e.g. the assistant acting for the
// owner through a schedule) cannot be distinguished, and the UI footer says so.
function assertOwner(ctx: Ctx) {
  if (ctx.viewer && !ctx.viewer.isOwner) {
    throw new Error("此監控中心僅供擁有者使用。");
  }
}

const okResponse = z.object({ ok: z.literal(true) });

const dashboardResponse = z.object({
  snapshot: z
    .object({
      id: z.number(),
      usedTokens: z.number(),
      windowTokens: z.number(),
      compactionTrigger: z.number(),
      measuredAt: z.string(),
      note: z.string(),
    })
    .nullable(),
  files: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      bytes: z.number(),
      tag: z.enum(["可整理", "特例排除"]),
      note: z.string(),
      estNextSavingBytes: z.number().nullable(),
      measuredAt: z.string(),
    }),
  ),
  exceptions: z.array(
    z.object({ id: z.number(), title: z.string(), reason: z.string() }),
  ),
  slimItems: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      category: z.enum(["A", "B", "C"]),
      estSavingBytes: z.number(),
      actualSavingBytes: z.number().nullable(),
      status: z.enum(["待盤點", "待核准", "已核准", "已完成", "不動"]),
      note: z.string(),
    }),
  ),
  history: z.array(
    z.object({
      id: z.number(),
      recordDate: z.string(),
      title: z.string(),
      beforeBytes: z.number().nullable(),
      afterBytes: z.number().nullable(),
      freedBytes: z.number().nullable(),
      backupPath: z.string(),
      note: z.string(),
      createdAt: z.string(),
    }),
  ),
  anomalies: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      detail: z.string(),
      status: z.enum(["open", "resolved"]),
      createdAt: z.string(),
    }),
  ),
});

export const Actions = {
  getDashboard: defineAction({
    description:
      "讀取監控中心全部資料：上下文快照、固定載入檔案、特例排除、精簡項目、歷史紀錄與異常清單。",
    request: z.object({}),
    response: dashboardResponse,
    async handler(ctx): Promise<z.infer<typeof dashboardResponse>> {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [snapshots, files, exceptions, slimItems, history, anomalies] =
        await Promise.all([
          db
            .select()
            .from(schema.contextSnapshots)
            .orderBy(desc(schema.contextSnapshots.id))
            .limit(1),
          db
            .select()
            .from(schema.fixedFiles)
            .orderBy(asc(schema.fixedFiles.sortOrder)),
          db
            .select()
            .from(schema.exceptions)
            .orderBy(asc(schema.exceptions.sortOrder)),
          db
            .select()
            .from(schema.slimItems)
            .orderBy(desc(schema.slimItems.id)),
          db
            .select()
            .from(schema.historyRecords)
            .orderBy(desc(schema.historyRecords.recordDate), desc(schema.historyRecords.id)),
          db
            .select()
            .from(schema.anomalies)
            .orderBy(desc(schema.anomalies.id)),
        ]);
      const snapshot = snapshots[0];
      return {
        snapshot: snapshot
          ? {
              id: snapshot.id,
              usedTokens: snapshot.usedTokens,
              windowTokens: snapshot.windowTokens,
              compactionTrigger: snapshot.compactionTrigger,
              measuredAt: snapshot.measuredAt,
              note: snapshot.note,
            }
          : null,
        files: files.map((f) => ({
          id: f.id,
          name: f.name,
          bytes: f.bytes,
          tag: f.tag,
          note: f.note,
          estNextSavingBytes: f.estNextSavingBytes,
          measuredAt: f.measuredAt,
        })),
        exceptions: exceptions.map((e) => ({
          id: e.id,
          title: e.title,
          reason: e.reason,
        })),
        slimItems: slimItems.map((s) => ({
          id: s.id,
          title: s.title,
          category: s.category,
          estSavingBytes: s.estSavingBytes,
          actualSavingBytes: s.actualSavingBytes,
          status: s.status,
          note: s.note,
        })),
        history: history.map((h) => ({
          id: h.id,
          recordDate: h.recordDate,
          title: h.title,
          beforeBytes: h.beforeBytes,
          afterBytes: h.afterBytes,
          freedBytes: h.freedBytes,
          backupPath: h.backupPath,
          note: h.note,
          createdAt: h.createdAt.toISOString(),
        })),
        anomalies: anomalies.map((a) => ({
          id: a.id,
          title: a.title,
          detail: a.detail,
          status: a.status,
          createdAt: a.createdAt.toISOString(),
        })),
      };
    },
  }),

  seedInitialData: defineAction({
    description:
      "首次載入 2026-12-25 實測的監控中心種子資料（僅在資料庫為空時寫入，重複呼叫不會覆蓋既有資料）。",
    request: z.object({}),
    response: z.object({ seeded: z.boolean() }),
    async handler(ctx) {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ id: schema.contextSnapshots.id })
        .from(schema.contextSnapshots)
        .limit(1);
      if (existing.length > 0) return { seeded: false };

      const measuredAt = "2026-12-25 08:29";
      await db.batch([
        db.insert(schema.contextSnapshots).values({
          usedTokens: 148367,
          windowTokens: 350000,
          compactionTrigger: 272000,
          measuredAt,
          note: "主聊天室快照（建置時量測），非即時數據；由助理後續更新。",
        }),
        db.insert(schema.fixedFiles).values([
          { name: "對齊綜述 ALIGNMENT_SYNTHESIS.md", bytes: 20836, tag: "特例排除", note: "背景系統每晚自動產生", sortOrder: 1, measuredAt },
          { name: "MEMORY.md", bytes: 17300, tag: "可整理", note: "", estNextSavingBytes: 1000, sortOrder: 2, measuredAt },
          { name: "人物索引（people/INDEX.md）", bytes: 9356, tag: "特例排除", note: "僅載入前段；系統維護", sortOrder: 3, measuredAt },
          { name: "AGENTS.md", bytes: 4683, tag: "可整理", note: "規則本體，去重為主", estNextSavingBytes: 50, sortOrder: 4, measuredAt },
          { name: "SOUL.md", bytes: 1522, tag: "特例排除", note: "已精簡，不需動", sortOrder: 5, measuredAt },
          { name: "USER.md", bytes: 455, tag: "可整理", note: "", estNextSavingBytes: 150, sortOrder: 6, measuredAt },
          { name: "TOOLS.md", bytes: 337, tag: "可整理", note: "", estNextSavingBytes: 300, sortOrder: 7, measuredAt },
          { name: "IDENTITY.md", bytes: 258, tag: "可整理", note: "", estNextSavingBytes: 100, sortOrder: 8, measuredAt },
        ]),
        db.insert(schema.exceptions).values([
          { title: "對齊綜述（ALIGNMENT_SYNTHESIS）", reason: "背景系統每晚依對話重新產生並覆蓋—手改只能影響來源，不能直接整理。", sortOrder: 1 },
          { title: "技能描述", reason: "由系統目錄產生，不寫在技能檔裡。", sortOrder: 2 },
          { title: "人物／群組索引", reason: "系統自動維護，不手動整理。", sortOrder: 3 },
          { title: "SOUL.md", reason: "本來就精簡（1,522 bytes），整理收益趨近於零。", sortOrder: 4 },
        ]),
        db.insert(schema.historyRecords).values({
          recordDate: "2026-12-25 07:20",
          title: "MEMORY.md 精簡",
          beforeBytes: 21149,
          afterBytes: 17300,
          freedBytes: 3849,
          backupPath: "workspace/MEMORY-backup-範例.md",
          note: "範例紀錄：核准後執行，排除項目不動。",
        }),
      ]);
      ctx.invalidateQueries();
      return { seeded: true };
    },
  }),

  updateContextSnapshot: defineAction({
    description:
      "更新主聊天室上下文用量快照（助理量測後寫入；measuredAt 用 YYYY-MM-DD HH:MM 含時間，頁面顯示 MM-DD HH:MM）。",
    request: z.object({
      usedTokens: z.number().int().min(0).max(10000000),
      windowTokens: z.number().int().min(1).max(10000000),
      compactionTrigger: z.number().int().min(0).max(10000000),
      measuredAt: z.string().trim().min(1).max(30),
      note: z.string().trim().max(300).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.contextSnapshots).values(args);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateFileSize: defineAction({
    description:
      "更新某個固定載入檔案的大小量測（bytes 與量測時間，measuredAt 用 YYYY-MM-DD HH:MM，頁面顯示 MM-DD HH:MM）；可一併更新預估可釋放 bytes（estNextSavingBytes，助理評估、每次更新監測時更新）。",
    request: z.object({
      id: z.number().int().positive(),
      bytes: z.number().int().min(0).max(100000000),
      measuredAt: z.string().trim().min(1).max(30),
      estNextSavingBytes: z
        .number()
        .int()
        .min(0)
        .max(100000000)
        .nullable()
        .optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.fixedFiles)
        .set({
          bytes: args.bytes,
          measuredAt: args.measuredAt,
          ...(args.estNextSavingBytes !== undefined
            ? { estNextSavingBytes: args.estNextSavingBytes }
            : {}),
        })
        .where(eq(schema.fixedFiles.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  requestCleanup: defineAction({
    description:
      "使用者在監控中心對某個可整理檔案按下「排入清理」：排入一筆待核准的清理請求到精簡清單（同檔案已有未結案請求時不重複建立）；助理盤點後列 A/B/C 清單，使用者核准前不動檔案。",
    request: z.object({
      fileId: z.number().int().positive(),
    }),
    response: z.object({
      created: z.boolean(),
      itemId: z.number(),
      title: z.string(),
    }),
    async handler(ctx, args) {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [file] = await db
        .select()
        .from(schema.fixedFiles)
        .where(eq(schema.fixedFiles.id, args.fileId))
        .limit(1);
      if (!file) throw new Error("找不到這個檔案，無法排入清理。");
      if (file.tag !== "可整理") {
        throw new Error(`${file.name} 是特例排除，不進清理清單。`);
      }
      const title = `清理 ${file.name}`;
      const existing = await db
        .select()
        .from(schema.slimItems)
        .where(eq(schema.slimItems.title, title));
      const active = existing.find(
        (i) =>
          i.status === "待盤點" ||
          i.status === "待核准" ||
          i.status === "已核准",
      );
      if (active) return { created: false, itemId: active.id, title };
      const [row] = await db
        .insert(schema.slimItems)
        .values({
          title,
          category: "B",
          estSavingBytes: 0,
          status: "待盤點",
          note: "",
        })
        .returning({ id: schema.slimItems.id });
      if (!row) throw new Error("排入清理失敗，請再試一次。");
      ctx.invalidateQueries();
      return { created: true, itemId: row.id, title };
    },
  }),

  addSlimItem: defineAction({
    description: "新增一項精簡清單項目（A 可刪／B 待確認／C 保留，含預估釋放量）。",
    request: z.object({
      title: z.string().trim().min(1).max(200),
      category: z.enum(["A", "B", "C"]),
      estSavingBytes: z.number().int().min(0).max(10000000).default(0),
      note: z.string().trim().max(300).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.slimItems)
        .values({ ...args, status: "待核准" })
        .returning({ id: schema.slimItems.id });
      if (!row) throw new Error("新增精簡項目失敗。");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateSlimItemStatus: defineAction({
    description:
      "更新精簡項目狀態（待核准／已核准／已完成／不動）；標記已完成時可一併寫入實際釋放 bytes，監控中心完成列只顯示實際成果。",
    request: z.object({
      id: z.number().int().positive(),
      status: z.enum(["待盤點", "待核准", "已核准", "已完成", "不動"]),
      actualSavingBytes: z
        .number()
        .int()
        .min(0)
        .max(100000000)
        .nullable()
        .optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.slimItems)
        .set({
          status: args.status,
          ...(args.actualSavingBytes !== undefined
            ? { actualSavingBytes: args.actualSavingBytes }
            : {}),
        })
        .where(eq(schema.slimItems.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteSlimItem: defineAction({
    description:
      "刪除一項尚未開始清理的待核准精簡項目；已核准／已完成／不動的項目不可刪除（完成紀錄保留）。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db
        .select()
        .from(schema.slimItems)
        .where(eq(schema.slimItems.id, args.id))
        .limit(1);
      if (!item) throw new Error("找不到這個項目。");
      if (item.status !== "待盤點" && item.status !== "待核准") {
        throw new Error("只有待核准、尚未開始清理的項目可以刪除。");
      }
      await db
        .delete(schema.slimItems)
        .where(eq(schema.slimItems.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addHistoryRecord: defineAction({
    description:
      "新增一筆精簡／整理歷史紀錄（recordDate 用 YYYY-MM-DD HH:MM 含時間、整理前後大小、實際釋放量、備份路徑）。",
    request: z.object({
      recordDate: z.string().trim().min(1).max(30),
      title: z.string().trim().min(1).max(200),
      beforeBytes: z.number().int().min(0).max(100000000).nullable().default(null),
      afterBytes: z.number().int().min(0).max(100000000).nullable().default(null),
      freedBytes: z.number().int().min(0).max(100000000).nullable().default(null),
      backupPath: z.string().trim().max(300).default(""),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      const freed =
        args.freedBytes ??
        (args.beforeBytes != null && args.afterBytes != null
          ? Math.max(0, args.beforeBytes - args.afterBytes)
          : null);
      const [row] = await db
        .insert(schema.historyRecords)
        .values({ ...args, freedBytes: freed })
        .returning({ id: schema.historyRecords.id });
      if (!row) throw new Error("新增歷史紀錄失敗。");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  addAnomaly: defineAction({
    description: "新增一筆已查證的異常到異常清單。",
    request: z.object({
      title: z.string().trim().min(1).max(200),
      detail: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.anomalies)
        .values({ ...args, status: "open" })
        .returning({ id: schema.anomalies.id });
      if (!row) throw new Error("新增異常失敗。");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  resolveAnomaly: defineAction({
    description: "將一筆異常標記為已處理。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.anomalies)
        .set({ status: "resolved", resolvedAt: new Date() })
        .where(eq(schema.anomalies.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
